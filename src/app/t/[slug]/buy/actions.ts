"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { getSiteUrl } from "@/lib/auth/site-url";
import { snapshotHouseRules } from "@/lib/house-rules";
import { MAX_BUNDLE_SUBJECTS, SUBJECT_MAX_LENGTH } from "@/lib/learner-options";
import { loadTeacherOffer } from "@/lib/offers";
import { newPaymentReference } from "@/lib/payments";
import { initializeTransaction, paystackMode } from "@/lib/paystack";
import { bundleAvailable, quoteAt, TRIAL_MAX_CREDITS } from "@/lib/trial";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** "Pay": records the payment as pending, then sends the learner to Paystack's secure page. */
export async function startCheckout(
  slug: string,
  studentId: string,
  credits: number,
  subjectsInput: string[],
  acceptedRefundTerms: boolean,
  /** Fingerprint of the house rules the learner was shown (null if none). */
  seenHouseRulesVersion: string | null = null,
): Promise<{ error: string; rulesChanged?: boolean }> {
  if (acceptedRefundTerms !== true) return { error: "Please tick the box to confirm you understand payments are non-refundable." };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect(`/t/${slug}/join`);

  // RLS: a learner only sees their own account and students.
  const [{ data: learner }, { data: student }] = await Promise.all([
    supabase.from("learners").select("id, email, full_name").eq("id", userId).maybeSingle(),
    supabase.from("students").select("id, first_name").eq("id", String(studentId)).maybeSingle(),
  ]);
  if (!learner) return { error: "Please log in with your learner account to buy class credits." };
  if (!student) return { error: "Please choose who the classes are for." };

  const subjects = [
    ...new Set(
      (Array.isArray(subjectsInput) ? subjectsInput : [])
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim().replace(/\s+/g, " ").slice(0, SUBJECT_MAX_LENGTH))
        .filter(Boolean),
    ),
  ].slice(0, MAX_BUNDLE_SUBJECTS);
  if (!subjects.length) return { error: "Please choose what the classes are for." };

  const offer = await loadTeacherOffer(slug);
  if (!offer) return { error: "This teacher isn't taking new bookings right now." };
  const bundle = offer.bundles.find((b) => b.credits === credits);
  if (!bundle) return { error: "That bundle isn't available any more. Please choose another." };
  // The free month is decided by the payment's time: now, when Paystack's split is fixed.
  const paidAt = new Date();
  if (!bundleAvailable(credits, offer, paidAt)) {
    return { error: `For now you can buy up to ${TRIAL_MAX_CREDITS} class credits at a time. Please choose a smaller bundle.` };
  }
  const { quote, trial } = quoteAt(bundle, offer, paidAt);

  // Keep a copy of exactly the house rules the learner agreed to, so later edits can't change it.
  const agreedAt = new Date();
  const houseRules = snapshotHouseRules(offer.houseRules, seenHouseRulesVersion, agreedAt);
  if ("error" in houseRules) return { error: houseRules.error, rulesChanged: true };

  const mode = paystackMode();
  const admin = createAdminClient();
  const { data: payout } = await admin
    .from("teacher_payout_accounts")
    .select("paystack_subaccount_code, paystack_mode")
    .eq("teacher_id", offer.teacherId)
    .maybeSingle();
  if (!mode || !payout || payout.paystack_mode !== mode) return { error: "This teacher isn't taking new bookings right now." };

  const reference = newPaymentReference();
  const purchaseId = randomUUID();
  const { error } = await admin.from("payments").insert({
    id: purchaseId,
    reference,
    learner_id: learner.id,
    student_id: student.id,
    teacher_id: offer.teacherId,
    student_name: student.first_name,
    subjects,
    payer_name: learner.full_name,
    payer_email: learner.email,
    credits: quote.credits,
    discount_percent: quote.discountPercent,
    amount_kobo: quote.totalNgn * 100,
    paystack_fee_kobo: quote.paystackFeeKobo,
    vikidemy_fee_kobo: quote.vikidemyFeeKobo,
    teacher_share_kobo: quote.teacherReceivesKobo,
    paystack_subaccount_code: payout.paystack_subaccount_code,
    paystack_mode: mode,
    trial,
    refund_terms_accepted_at: agreedAt.toISOString(),
    house_rules_snapshot: houseRules.snapshot,
  });
  if (error) {
    if (error.hint === "suspended") return { error: "This teacher isn't taking new bookings right now." };
    console.error("Creating payment failed", error.message);
    return { error: "We couldn't start the payment. Please try again." };
  }

  const siteUrl = await getSiteUrl();
  const checkout = await initializeTransaction({
    email: learner.email,
    amountKobo: quote.totalNgn * 100,
    reference,
    subaccountCode: payout.paystack_subaccount_code,
    vikidemyFeeKobo: quote.vikidemyFeeKobo,
    // Paystack adds ?reference=... when it sends the learner back.
    callbackUrl: `${siteUrl}/learn/paid`,
    description: `${quote.credits} class credits · ${offer.fullName} · ${student.first_name}`,
    tags: { teacher_id: offer.teacherId, learner_id: learner.id, purchase_id: purchaseId },
    metadata: { student: student.first_name, teacher: offer.fullName, credits: quote.credits, subjects: subjects.join(", ") },
  });
  if ("error" in checkout) {
    // Nothing was charged and the learner never saw a payment page: don't keep it as a "payment".
    await admin.from("payments").delete().eq("reference", reference).eq("status", "pending");
    return { error: checkout.error };
  }
  redirect(checkout.url);
}
