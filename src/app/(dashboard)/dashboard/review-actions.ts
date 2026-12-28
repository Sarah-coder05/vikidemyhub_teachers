"use server";

import { getUserId } from "@/lib/auth/dal";
import { sendEmail, escapeHtml, emailConfigured } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

/** A teacher reports a review as unfair. It stays up until Vikidemy checks it; teachers can't delete reviews. */
export async function reportReview(bookingId: string, reason: string): Promise<{ ok: true } | { error: string }> {
  const { userId } = await getUserId();
  if (!userId) return { error: "Please log in again." };
  const why = String(reason ?? "").trim().slice(0, 500);
  if (why.length < 5) return { error: "Please tell us briefly why this review is unfair." };
  const admin = createAdminClient();
  const { data: f } = await admin.from("class_feedback").select("booking_id, teacher_id, review, rating, reported_at").eq("booking_id", bookingId).maybeSingle();
  if (!f || f.teacher_id !== userId) return { error: "We couldn't find that review." };
  if (f.reported_at) return { ok: true };
  const { error } = await admin.from("class_feedback").update({ reported_at: new Date().toISOString(), report_reason: why }).eq("booking_id", bookingId);
  if (error) return { error: "Couldn't send your report. Please try again." };
  const to = process.env.ADMIN_EMAIL;
  if (to && emailConfigured()) {
    await sendEmail({
      to,
      subject: "A teacher reported a review",
      html: `<p>Booking ${escapeHtml(bookingId)} · ${f.rating}★</p><p><strong>Review:</strong> ${escapeHtml(f.review ?? "(no text)")}</p><p><strong>Reason:</strong> ${escapeHtml(why)}</p><p>To remove it, set hidden_at on public.class_feedback for this booking.</p>`,
    }).catch(() => {});
  }
  return { ok: true };
}
