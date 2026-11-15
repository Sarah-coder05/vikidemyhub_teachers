import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { VIKIDEMY_PERCENT } from "./pricing";

/**
 * Paystack (the same Paystack business as Vikidemy Hub).
 * Each teacher gets a Paystack "subaccount" pointing at their own bank account. At checkout
 * the payment is split by Paystack itself: the teacher's share settles straight to their bank
 * (next working day) and Vikidemy's 5% to Vikidemy. Vikidemy never holds teachers' money.
 */

const API = "https://api.paystack.co";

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

export type ResolveResult = { accountName: string } | { error: string };

/** Asks the bank (through Paystack) whose name an account number is in. */
export async function resolveAccount(bankCode: string, accountNumber: string): Promise<ResolveResult> {
  if (!/^\d{10}$/.test(accountNumber)) return { error: "Account numbers are 10 digits." };
  if (!/^[0-9A-Za-z-]{2,12}$/.test(bankCode)) return { error: "Please choose your bank." };
  try {
    const data = await paystack<{ account_name: string; account_number: string }>(
      `/bank/resolve?account_number=${accountNumber}&bank_code=${encodeURIComponent(bankCode)}`,
    );
    const name = data.account_name?.trim();
    if (!name) return { error: "We couldn't confirm that account. Check the number and bank." };
    return { accountName: name };
  } catch (e) {
    const status = e instanceof PaystackError ? e.httpStatus : 0;
    if (status === 422 || status === 400 || status === 404) {
      return { error: "We couldn't find that account. Check the number and the bank." };
    }
    if (status === 429) return { error: "Too many checks just now. Please wait a minute and try again." };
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
    percentage_charge: VIKIDEMY_PERCENT,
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
