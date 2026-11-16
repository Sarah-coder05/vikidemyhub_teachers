import "server-only";
import { randomBytes } from "node:crypto";
import { emailLearnerAboutPayment, emailTeacherAboutPayment, paymentMethodLabel } from "./payment-email";
import { verifyTransaction } from "./paystack";
import { createAdminClient } from "./supabase/admin";
import type { PaymentStatus } from "@/types/database";

/**
 * Payment confirmation without a webhook (the Paystack account's one webhook belongs to Vikidemy Hub).
 * We ask Paystack directly whether a payment went through:
 *  - when the learner comes back from Paystack's page,
 *  - when the learner opens their dashboard, or the teacher opens Earnings or their dashboard,
 *  - once a day from a scheduled job, for anything still pending.
 * Classes are only added when Paystack says "success", the amount and currency match, and the
 * money went to the right teacher's subaccount. Confirming twice is harmless.
 */

/** A unique, unguessable payment reference. */
export function newPaymentReference() {
  return `vt_${Date.now().toString(36)}_${randomBytes(9).toString("base64url")}`;
}

/** After this long without paying, a checkout counts as abandoned. */
const ABANDON_AFTER_MS = 2 * 60 * 60 * 1000;

export async function settlePayment(reference: string): Promise<PaymentStatus | null> {
  const admin = createAdminClient();
  const { data: payment } = await admin.from("payments").select("*").eq("reference", reference).maybeSingle();
  if (!payment) return null;
  if (payment.status === "success" || payment.status === "failed") return payment.status;

  const tx = await verifyTransaction(reference);
  const now = new Date().toISOString();

  if (tx?.status === "success") {
    const amountOk = tx.amount === payment.amount_kobo && tx.currency === "NGN";
    const subaccount = tx.subaccount?.subaccount_code;
    const subaccountOk = !subaccount || subaccount === payment.paystack_subaccount_code;
    if (!amountOk || !subaccountOk) {
      // Never add classes for a payment that doesn't match what we asked for.
      console.error("Payment mismatch", { reference, amountOk, subaccountOk });
      await admin.from("payments").update({ last_checked_at: now }).eq("reference", reference);
      return "pending";
    }
    const { data: confirmedNow } = await admin.rpc("confirm_payment", {
      p_reference: reference,
      p_transaction_id: tx.id,
      p_channel: tx.channel,
      p_paid_at: tx.paid_at,
      p_paystack_fee_kobo: typeof tx.fees === "number" ? tx.fees : null,
    });
    // Keep the card's last 4 digits for receipts (never the full number; Paystack doesn't share it).
    const last4 = tx.authorization?.last4;
    if (tx.channel === "card" && last4 && /^\d{4}$/.test(last4)) {
      await admin
        .from("payments")
        .update({ card_last4: last4, card_type: tx.authorization?.card_type?.trim().slice(0, 30) || null })
        .eq("reference", reference);
    }
    // Only the call that actually confirmed it sends the teacher's email (so it's sent once).
    if (confirmedNow === true) {
      const confirmed = {
        ...payment,
        status: "success" as const,
        paid_at: tx.paid_at ?? now,
        paystack_fee_kobo: typeof tx.fees === "number" ? tx.fees : payment.paystack_fee_kobo,
      };
      await Promise.all([
        emailTeacherAboutPayment(confirmed).catch((e) => console.warn("Payment email failed", e instanceof Error ? e.message : e)),
        emailLearnerAboutPayment(confirmed, paymentMethodLabel(tx.channel, tx.authorization?.last4)).catch((e) =>
          console.warn("Learner payment email failed", e instanceof Error ? e.message : e),
        ),
      ]);
    }
    return "success";
  }

  let status: PaymentStatus = "pending";
  if (tx?.status === "failed" || tx?.status === "reversed") status = "failed";
  else if (Date.now() - new Date(payment.created_at).getTime() > ABANDON_AFTER_MS) status = "abandoned";

  await admin
    .from("payments")
    .update({ status, last_checked_at: now })
    .eq("reference", reference)
    .eq("status", payment.status);
  return status;
}

/** Re-checks a learner's recent unfinished payments (e.g. they closed Paystack's page early). */
export async function settleLearnerPayments(learnerId: string) {
  const admin = createAdminClient();
  const since = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await admin
    .from("payments")
    .select("reference")
    .eq("learner_id", learnerId)
    .in("status", ["pending", "abandoned"])
    .gte("created_at", since)
    .limit(10);
  await Promise.all((data ?? []).map((p) => settlePayment(p.reference)));
}

/** Re-checks a teacher's recent unfinished payments (e.g. the parent paid but never came back). */
export async function settleTeacherPayments(teacherId: string) {
  const admin = createAdminClient();
  const since = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await admin
    .from("payments")
    .select("reference")
    .eq("teacher_id", teacherId)
    .in("status", ["pending", "abandoned"])
    .gte("created_at", since)
    .limit(10);
  await Promise.all((data ?? []).map((p) => settlePayment(p.reference)));
}

/** The daily backup check for every unfinished payment from the last two days. */
export async function settleAllRecentPayments() {
  const admin = createAdminClient();
  const since = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await admin
    .from("payments")
    .select("reference")
    .in("status", ["pending", "abandoned"])
    .gte("created_at", since)
    .limit(200);
  let confirmed = 0;
  for (const p of data ?? []) if ((await settlePayment(p.reference)) === "success") confirmed++;
  return { checked: data?.length ?? 0, confirmed };
}
