import "server-only";
import { emailLearnerAboutPayment, emailTeacherAboutPayment, paymentMethodLabel } from "./payment-email";
import { isTeachersTransaction, listSuccessfulTransactions, readMetadata, TEACHERS_REFERENCE_PREFIX, verifyTransaction } from "./paystack";
import { createAdminClient } from "./supabase/admin";
import type { PaymentStatus } from "@/types/database";

/**
 * Payment confirmation without a webhook (the Paystack account's one webhook belongs to Vikidemy Hub).
 * We ask Paystack directly whether a payment went through:
 *  - when the learner comes back from Paystack's page,
 *  - when the learner opens their dashboard, or the teacher opens Earnings or their dashboard,
 *  - every 15 minutes from the reconciliation job (reconcilePaystack), and once a day as a backup.
 * Class credits are only added when Paystack says "success", the transaction carries the Teachers
 * tags (reference "VKT-…", metadata app "vikidemy-teachers" and this purchase's id), the amount and
 * currency match, and the money went to the right teacher's subaccount.
 * Adding class credits is idempotent on the reference: confirm_payment only moves a payment to
 * "success" once, and the database allows one "bought" credit-history row per payment.
 */

export { newPaymentReference } from "./paystack-tags";

export type SettleOutcome = { status: PaymentStatus | null; added: boolean; note?: string };

/** After this long without paying, a checkout counts as abandoned. */
const ABANDON_AFTER_MS = 2 * 60 * 60 * 1000;

export async function settlePayment(reference: string): Promise<PaymentStatus | null> {
  return (await settlePaymentDetailed(reference)).status;
}

export async function settlePaymentDetailed(reference: string): Promise<SettleOutcome> {
  // Only Teachers payments: anything else in the shared Paystack account belongs to Vikidemy Hub.
  if (!reference.startsWith(TEACHERS_REFERENCE_PREFIX)) return { status: null, added: false, note: "not a Teachers reference" };
  const admin = createAdminClient();
  const { data: payment } = await admin.from("payments").select("*").eq("reference", reference).maybeSingle();
  if (!payment) return { status: null, added: false, note: "no matching purchase" };
  if (payment.status === "success" || payment.status === "failed" || payment.status === "reversed") {
    return { status: payment.status, added: false, note: payment.status === "success" ? "already added" : `already ${payment.status}` };
  }

  const tx = await verifyTransaction(reference);
  const now = new Date().toISOString();

  if (tx?.status === "success") {
    const amountOk = tx.amount === payment.amount_kobo && tx.currency === "NGN";
    const subaccount = tx.subaccount?.subaccount_code;
    const subaccountOk = !subaccount || subaccount === payment.paystack_subaccount_code;
    const tagged = isTeachersTransaction(tx) && readMetadata(tx.metadata).purchase_id === payment.id;
    if (!amountOk || !subaccountOk || !tagged) {
      // Never add class credits for a payment that doesn't match what we asked for.
      console.error("Payment mismatch", { reference, amountOk, subaccountOk, tagged });
      await admin.from("payments").update({ last_checked_at: now }).eq("reference", reference);
      return { status: "pending", added: false, note: `mismatch (${[!amountOk && "amount", !subaccountOk && "subaccount", !tagged && "tags"].filter(Boolean).join(", ")})` };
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
    return { status: "success", added: confirmedNow === true, note: confirmedNow === true ? "class credits added" : "already added" };
  }

  let status: PaymentStatus = "pending";
  if (tx?.status === "failed") status = "failed";
  else if (tx?.status === "reversed") status = "reversed";
  else if (Date.now() - new Date(payment.created_at).getTime() > ABANDON_AFTER_MS) status = "abandoned";

  await admin
    .from("payments")
    .update({ status, last_checked_at: now })
    .eq("reference", reference)
    .eq("status", payment.status);
  return { status, added: false, note: tx ? `Paystack says ${tx.status}` : "not found on Paystack yet" };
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

// ---------------------------------------------------------------------------
// Reconciliation (no webhook: the Paystack account's single webhook belongs to Vikidemy Hub)
// ---------------------------------------------------------------------------

const RECONCILE_LOOKBACK_MS = 3 * 24 * 60 * 60 * 1000;
type RunDetail = { reference: string; outcome: "added" | "skipped" | "error"; note: string };

/**
 * Lists recent successful transactions in the shared Paystack account, keeps the Teachers ones
 * ("VKT-" + app tag), verifies each and adds class credits for any not yet recorded. Also re-checks
 * our own unfinished payments (so failed / reversed / abandoned are updated). Logs every run.
 */
export async function reconcilePaystack(trigger: "schedule" | "daily" | "admin") {
  const admin = createAdminClient();
  const { data: run } = await admin.from("reconciliation_runs").insert({ trigger }).select("id").single();
  const details: RunDetail[] = [];
  let failure: string | null = null;

  try {
    const since = new Date(Date.now() - RECONCILE_LOOKBACK_MS);
    const listed = (await listSuccessfulTransactions(since)).filter(isTeachersTransaction);
    const { data: unfinished } = await admin
      .from("payments")
      .select("reference")
      .in("status", ["pending", "abandoned"])
      .like("reference", `${TEACHERS_REFERENCE_PREFIX}%`)
      .gte("created_at", since.toISOString())
      .limit(200);
    const refs = [...new Set([...listed.map((t) => t.reference), ...(unfinished ?? []).map((p) => p.reference)])];

    for (const reference of refs) {
      try {
        const r = await settlePaymentDetailed(reference);
        const isError = r.note?.startsWith("mismatch") || r.note === "no matching purchase";
        details.push({ reference, outcome: r.added ? "added" : isError ? "error" : "skipped", note: r.note ?? String(r.status) });
      } catch (e) {
        details.push({ reference, outcome: "error", note: e instanceof Error ? e.message.slice(0, 200) : "unknown error" });
      }
    }
  } catch (e) {
    failure = e instanceof Error ? e.message.slice(0, 300) : "unknown error";
  }

  const summary = {
    checked: details.length,
    added: details.filter((d) => d.outcome === "added").length,
    skipped: details.filter((d) => d.outcome === "skipped").length,
    errors: details.filter((d) => d.outcome === "error").length + (failure ? 1 : 0),
  };
  console.log("[reconcile]", trigger, JSON.stringify(summary), failure ?? "");
  if (run) {
    await admin
      .from("reconciliation_runs")
      .update({ ...summary, finished_at: new Date().toISOString(), details: details.slice(0, 300), error: failure })
      .eq("id", run.id);
  }
  return { runId: run?.id ?? null, ...summary, error: failure };
}
