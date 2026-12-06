import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";

/**
 * Paystack (the same Paystack business as Vikidemy Hub).
 * Each teacher gets a Paystack "subaccount" pointing at their own bank account. At checkout
 * the payment is split by Paystack itself: the teacher's share settles straight to their bank
 * (next working day) and Vikidemy's 5% to Vikidemy. Vikidemy never holds teachers' money.
 */

const API = "https://api.paystack.co";

import { isTeachersTransaction, readMetadata, TEACHERS_APP_TAG, TEACHERS_REFERENCE_PREFIX } from "./paystack-tags";

export { isTeachersTransaction, readMetadata, TEACHERS_APP_TAG, TEACHERS_REFERENCE_PREFIX };

export type PaystackMode = "test" | "live";

function secretKey() {
  return process.env.PAYSTACK_SECRET_KEY || null;
}

/** "test" for sk_test_ keys, "live" for sk_live_ keys, null when Paystack isn't set up. */
export function paystackMode(): PaystackMode | null {
  const key = secretKey();
  if (!key) return null;
  return key.startsWith("sk_live_") ? "live" : "test";
}

/** Payout setup needs Paystack and the server-only Supabase key (to save the checked account). */
export function payoutsConfigured() {
  return Boolean(secretKey() && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

type PaystackResponse<T> = { status: boolean; message: string; data: T };

class PaystackError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number,
  ) {
    super(message);
  }
}

async function paystack<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const key = secretKey();
  if (!key) throw new PaystackError("Paystack isn't set up", 0);
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => null)) as PaystackResponse<T> | null;
  if (!res.ok || !json?.status) {
    throw new PaystackError(json?.message || `Paystack request failed (${res.status})`, res.status);
  }
  return json.data;
}

export type Bank = { code: string; name: string };

/** Nigerian banks that can receive payouts. Cached for a day; the list rarely changes. */
export async function getBanks(): Promise<Bank[]> {
  "use cache";
  cacheTag("paystack-banks");
  cacheLife("days");
  const data = await paystack<{ name: string; code: string; active: boolean; is_deleted: boolean; currency: string }[]>(
    "/bank?country=nigeria&currency=NGN&perPage=500",
  );
  const seen = new Set<string>();
  return data
    .filter((b) => b.active && !b.is_deleted && b.code)
    .filter((b) => (seen.has(b.code) ? false : (seen.add(b.code), true)))
    .map((b) => ({ code: b.code, name: b.name.trim() }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

/** Banks a teacher can choose. (Paystack's test bank "001" passes the account check but is
 * refused when creating a subaccount, so it isn't offered.) */
export async function getPayoutBanks(): Promise<Bank[]> {
  return getBanks();
}

export type ResolveResult = { accountName: string } | { error: string };

/** Asks the bank (through Paystack) whose name an account number is in. */
export async function resolveAccount(bankCode: string, accountNumber: string): Promise<ResolveResult> {
  if (!/^\d{10}$/.test(accountNumber)) return { error: "Account numbers are 10 digits." };
  if (!/^[0-9A-Za-z-]{2,12}$/.test(bankCode)) return { error: "Please choose your bank." };
  try {
    const data = await paystack<{ account_name: string; account_number: string }>(
      `/bank/resolve?account_number=${accountNumber}&bank_code=${encodeURIComponent(bankCode)}`,
    );
    const name = data.account_name?.replace(/\s+/g, " ").trim();
    if (!name) return { error: "We couldn't confirm that account. Check the number and bank." };
    return { accountName: name };
  } catch (e) {
    const status = e instanceof PaystackError ? e.httpStatus : 0;
    if (status === 422 || status === 400 || status === 404) {
      return { error: "We couldn't find that account. Check the number and the bank." };
    }
    if (status === 429) {
      const message = e instanceof Error ? e.message : "";
      console.warn("Paystack account check rate-limited:", message);
      if (/daily limit/i.test(message)) {
        return {
          error:
            "Paystack test mode only checks 3 bank accounts a day, and today's are used up. Please try again tomorrow.",
        };
      }
      return { error: "Too many checks just now. Please wait a minute, then press Check again." };
    }
    console.warn("Paystack account check failed", status, e instanceof Error ? e.message : e);
    return { error: "We couldn't reach the bank to check this account. Please try again shortly." };
  }
}

/** Creates the teacher's subaccount, or points their existing one at a new bank account. */
export async function saveSubaccount(input: {
  existingCode: string | null;
  businessName: string;
  bankCode: string;
  accountNumber: string;
  teacherId: string;
}): Promise<{ code: string } | { error: string }> {
  const body = {
    business_name: input.businessName.slice(0, 100),
    settlement_bank: input.bankCode,
    account_number: input.accountNumber,
    // 0%: Vikidemy's share is always sent per payment as transaction_charge (5%, or 0 during the
    // teacher's free month), so a charge of 0 can never fall back to a default split.
    percentage_charge: 0,
    description: "Vikidemy Teachers payout",
    metadata: JSON.stringify({ app: "vikidemy-teachers", teacher_id: input.teacherId }),
  };
  try {
    if (input.existingCode) {
      const data = await paystack<{ subaccount_code: string }>(`/subaccount/${encodeURIComponent(input.existingCode)}`, {
        method: "PUT",
        body,
      });
      return { code: data.subaccount_code || input.existingCode };
    }
    const data = await paystack<{ subaccount_code: string }>("/subaccount", { method: "POST", body });
    if (!data.subaccount_code) return { error: "Paystack didn't return an account. Please try again." };
    return { code: data.subaccount_code };
  } catch (e) {
    const status = e instanceof PaystackError ? e.httpStatus : 0;
    console.warn("Paystack subaccount save failed", status, e instanceof Error ? e.message : e);
    if (status === 400 || status === 422) {
      return { error: "Paystack couldn't use that bank account. Check the details and try again." };
    }
    return { error: "We couldn't reach Paystack. Please try again shortly." };
  }
}

// ---------------------------------------------------------------------------
// Proof of a bank check. The live check hands the browser a short-lived, signed note of
// what the bank said, so Save can reuse it instead of asking the bank again (Paystack
// rate-limits account checks). The signature means the browser can't invent a name.
// ---------------------------------------------------------------------------

const PROOF_TTL_MS = 30 * 60 * 1000;

function proofKey() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || secretKey();
  if (!secret) throw new Error("No signing secret");
  return createHmac("sha256", secret).update("vikidemy-teachers:bank-check:v1").digest();
}

type Proof = { t: string; b: string; a: string; n: string; e: number };

export function signBankCheck(teacherId: string, bankCode: string, accountNumber: string, accountName: string) {
  const body = Buffer.from(
    JSON.stringify({ t: teacherId, b: bankCode, a: accountNumber, n: accountName, e: Date.now() + PROOF_TTL_MS } satisfies Proof),
  ).toString("base64url");
  const sig = createHmac("sha256", proofKey()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

/** The account name from a valid proof for exactly this teacher, bank and number; otherwise null. */
export function readBankCheck(token: unknown, teacherId: string, bankCode: string, accountNumber: string): string | null {
  if (typeof token !== "string" || token.length > 2000) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", proofKey()).update(body).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as Proof;
    if (p.t !== teacherId || p.b !== bankCode || p.a !== accountNumber || !(p.e > Date.now())) return null;
    return typeof p.n === "string" && p.n ? p.n : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Checkout. The learner pays on Paystack's page; the payment is split by Paystack:
// Vikidemy gets `transaction_charge`, the teacher's subaccount gets the rest minus Paystack's fee
// (bearer: subaccount), settled to the teacher's bank the next working day.
// ---------------------------------------------------------------------------

export async function initializeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  subaccountCode: string;
  /** Vikidemy's share in kobo; 0 during the teacher's free month. Always sent, even when 0. */
  vikidemyFeeKobo: number;
  callbackUrl: string;
  /** Shown on Paystack's dashboard and the payer's receipt, e.g. "8 class credits · Ngozi Okafor · Grace". */
  description: string;
  /** The tags every Teachers payment carries (see TEACHERS_APP_TAG). */
  tags: { teacher_id: string; learner_id: string; purchase_id: string };
  metadata: Record<string, string | number>;
}): Promise<{ url: string } | { error: string }> {
  if (!input.reference.startsWith(TEACHERS_REFERENCE_PREFIX)) return { error: "We couldn't open the payment page. Please try again." };
  try {
    const data = await paystack<{ authorization_url: string; reference: string }>("/transaction/initialize", {
      method: "POST",
      body: {
        email: input.email,
        amount: input.amountKobo,
        currency: "NGN",
        reference: input.reference,
        subaccount: input.subaccountCode,
        transaction_charge: input.vikidemyFeeKobo,
        bearer: "subaccount",
        callback_url: input.callbackUrl,
        metadata: {
          ...input.metadata,
          description: input.description,
          custom_fields: [{ display_name: "Purchase", variable_name: "purchase", value: input.description }],
          ...input.tags,
          app: TEACHERS_APP_TAG,
        },
      },
    });
    if (!data.authorization_url?.startsWith("https://")) return { error: "Paystack didn't return a payment page." };
    return { url: data.authorization_url };
  } catch (e) {
    console.warn("Paystack initialize failed", e instanceof PaystackError ? e.httpStatus : 0, e instanceof Error ? e.message : e);
    return { error: "We couldn't open the payment page. Please try again in a moment." };
  }
}

export type VerifiedTransaction = {
  status: string;
  reference: string;
  amount: number;
  currency: string;
  id: number;
  channel: string | null;
  paid_at: string | null;
  fees: number | null;
  subaccount: { subaccount_code?: string } | null;
  metadata?: unknown;
  authorization?: { last4?: string | null; card_type?: string | null; bank?: string | null; channel?: string | null } | null;
};

/** Paystack's own record of a payment (never trust the browser's redirect alone). Null if unknown. */
export async function verifyTransaction(reference: string): Promise<VerifiedTransaction | null> {
  try {
    return await paystack<VerifiedTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
  } catch (e) {
    const status = e instanceof PaystackError ? e.httpStatus : 0;
    if (status !== 400 && status !== 404) console.warn("Paystack verify failed", status, e instanceof Error ? e.message : e);
    return null;
  }
}

export type ListedTransaction = { id: number; status: string; reference: string; amount: number; paid_at: string | null; metadata?: unknown };

/**
 * Successful transactions in the whole Paystack account (Hub and Teachers) since `from`, newest first.
 * Callers must filter with isTeachersTransaction. Stops after `maxPages` pages of 100.
 */
export async function listSuccessfulTransactions(from: Date, maxPages = 10): Promise<ListedTransaction[]> {
  const out: ListedTransaction[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const q = new URLSearchParams({ status: "success", from: from.toISOString(), perPage: "100", page: String(page) });
    const rows = await paystack<ListedTransaction[]>(`/transaction?${q}`);
    out.push(...rows);
    if (rows.length < 100) break;
  }
  return out;
}
