import "server-only";
import { expectedPayoutDay, teacherReceivesKobo, weekdayDayMonth } from "./earnings";
import { escapeHtml, sendEmail } from "./email";
import { nairaFromKobo, VIKIDEMY_PERCENT } from "./pricing";
import { createAdminClient } from "./supabase/admin";
import type { Payment } from "@/types/database";

const SITE = process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ? process.env.NEXT_PUBLIC_APP_URL : "https://teachers.vikidemyhub.com";

/**
 * "You've been paid" email to the teacher, sent once when a payment is first confirmed.
 * Pass the confirmed payment as it is now (status "success", paid_at set).
 * Best effort: a failed email never affects the payment. Skipped until RESEND_API_KEY is set.
 */
export async function emailTeacherAboutPayment(p: Payment) {
  if (!process.env.RESEND_API_KEY) {
    console.warn("Payment email skipped: RESEND_API_KEY is not set");
    return false;
  }
  // The caller passes the just-confirmed payment. (Re-reading it here could return the copy
  // fetched earlier in the same request, still marked "pending".)
  if (p.status !== "success" || !p.teacher_id || !p.paid_at) {
    console.warn("Payment email skipped: payment not ready", { status: p.status, teacher: Boolean(p.teacher_id), paidAt: Boolean(p.paid_at) });
    return false;
  }
  const admin = createAdminClient();

  const [{ data: teacher }, { data: payout }] = await Promise.all([
    admin.from("teachers").select("email, full_name").eq("id", p.teacher_id).maybeSingle(),
    admin.from("teacher_payout_accounts").select("bank_name, account_last4").eq("teacher_id", p.teacher_id).maybeSingle(),
  ]);
  if (!teacher?.email) {
    console.warn("Payment email skipped: teacher has no email");
    return false;
  }

  const { subject, html } = buildPaymentEmail({ ...p, paid_at: p.paid_at }, teacher.full_name, payout);
  return sendEmail({ to: teacher.email, subject, html });
}

/** The email itself (separate so it can be previewed without sending). */
export function buildPaymentEmail(
  p: Pick<Payment, "student_name" | "payer_name" | "classes" | "amount_kobo" | "paystack_fee_kobo" | "vikidemy_fee_kobo"> & {
    paid_at: string;
    subjects?: string[];
  },
  teacherName: string | null,
  payout: { bank_name: string; account_last4: string } | null,
) {
  const first = escapeHtml(teacherName?.trim().split(/\s+/)[0] || "there");
  const student = escapeHtml(p.student_name);
  const payer = escapeHtml(p.payer_name?.trim() || "A parent");
  const receives = nairaFromKobo(teacherReceivesKobo(p));
  const arrives = weekdayDayMonth(expectedPayoutDay(p.paid_at));
  const bank = payout ? `${escapeHtml(payout.bank_name)} account ending ${escapeHtml(payout.account_last4)}` : "bank account";
  const who = p.payer_name && p.payer_name.split(" ")[0] !== p.student_name ? `${payer} bought ${p.classes} classes for ${student}.` : `${student} bought ${p.classes} classes.`;

  const row = (label: string, value: string, strong = false) =>
    `<tr><td style="padding:6px 0;color:${strong ? "#101828" : "#4a5565"};font-size:15px">${label}</td><td align="right" style="padding:6px 0;font-size:15px;color:${strong ? "#101828" : "#4a5565"};${strong ? "font-weight:600" : ""}">${value}</td></tr>`;

  const html = `<!doctype html><html><body style="margin:0;background:#f3f4f6;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#101828">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:552px;background:#ffffff;border-radius:16px">
<tr><td style="padding:24px 32px;border-bottom:1px solid #e5e7eb">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:10px"><img src="${SITE}/email/logo-mark.png" alt="" width="44" height="37" style="display:block"></td>
    <td style="line-height:1.15"><span style="font-size:15px;font-weight:600;color:#101828">Vikidemy Hub</span><br><span style="font-size:11px;font-weight:700;letter-spacing:1.2px;color:#11809f">TEACHERS</span></td>
  </tr></table>
</td></tr>
<tr><td style="padding:28px 32px 32px">
  <p style="margin:0 0 6px;font-size:15px;color:#4a5565">Hi ${first},</p>
  <h1 style="margin:0 0 10px;font-size:28px;line-height:1.25;font-weight:500">You've been paid <span style="color:#11809f">${receives}</span></h1>
  <p style="margin:0 0 20px;font-size:16px;line-height:1.6;color:#4a5565">${who} Here's how the payment breaks down.</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:12px;padding:12px 18px">
    ${row("Learner paid", nairaFromKobo(p.amount_kobo), true)}
    ${row("Paystack fee", `− ${nairaFromKobo(p.paystack_fee_kobo)}`)}
    ${row(`Vikidemy (${VIKIDEMY_PERCENT}%)`, `− ${nairaFromKobo(p.vikidemy_fee_kobo)}`)}
    <tr><td colspan="2" style="border-top:1px solid #e5e7eb;padding-top:10px"></td></tr>
    <tr><td style="font-size:15px;font-weight:600">You receive</td><td align="right" style="font-size:24px;font-weight:700;color:#11809f">${receives}</td></tr>
  </table>
  <p style="margin:20px 0;font-size:15px;line-height:1.6">It will arrive in your <strong>${bank}</strong> on <strong>${arrives}</strong>.</p>
  <a href="${SITE}/earnings" style="display:block;background:#11809f;color:#ffffff;text-align:center;text-decoration:none;font-weight:600;font-size:16px;padding:15px 20px;border-radius:12px">View earnings</a>
  ${p.subjects?.length ? `<p style="margin:0 0 20px;font-size:15px;line-height:1.6">Classes for: <strong>${p.subjects.map(escapeHtml).join(", ")}</strong></p>` : ""}
  <p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:#4a5565">${student} now has ${p.classes} more classes with you.</p>
</td></tr></table>
<p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#4a5565;text-align:center">Vikidemy Hub · Lagos, Nigeria<br>You're getting this because you teach on Vikidemy Teachers. Payment emails can't be turned off.</p>
</td></tr></table></body></html>`;

  return { subject: `You've been paid ${receives} for ${p.classes} classes`, html };
}

/** "Card •••• 4421", "Bank transfer", "USSD"… */
export function paymentMethodLabel(channel: string | null | undefined, last4?: string | null) {
  if (channel === "card") return last4 && /^\d{4}$/.test(last4) ? `Card •••• ${last4}` : "Card";
  if (channel === "bank_transfer") return "Bank transfer";
  if (channel === "bank") return "Bank account";
  if (channel === "ussd") return "USSD";
  if (channel === "mobile_money") return "Mobile money";
  if (channel === "qr") return "QR code";
  return channel ? channel.replaceAll("_", " ") : "";
}

/**
 * "Payment confirmed" receipt to the parent (or adult learner), sent once with the teacher's email.
 * Best effort: a failed email never affects the payment.
 */
export async function emailLearnerAboutPayment(p: Payment, method: string) {
  if (!process.env.RESEND_API_KEY || p.status !== "success" || !p.teacher_id || !p.paid_at) return false;
  const admin = createAdminClient();
  const [{ data: teacher }, { data: student }] = await Promise.all([
    admin.from("teachers").select("email, full_name").eq("id", p.teacher_id).maybeSingle(),
    p.student_id ? admin.from("students").select("is_self").eq("id", p.student_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const { subject, html } = buildLearnerPaymentEmail({
    ...p,
    paid_at: p.paid_at,
    teacherName: teacher?.full_name ?? "your teacher",
    isSelf: Boolean(student?.is_self),
    method,
    bookUrl: p.student_id ? `${SITE}/learn/book/${p.student_id}/${p.teacher_id}` : `${SITE}/learn`,
  });
  return sendEmail({ to: p.payer_email, subject, html, replyTo: teacher?.email ?? undefined });
}

export function buildLearnerPaymentEmail(p: {
  payer_name: string | null;
  student_name: string;
  classes: number;
  subjects?: string[] | null;
  amount_kobo: number;
  reference: string;
  paid_at: string;
  teacherName: string;
  isSelf: boolean;
  method: string;
  bookUrl: string;
}) {
  const first = escapeHtml(p.payer_name?.trim().split(/\s+/)[0] || "there");
  const student = escapeHtml(p.student_name);
  const teacher = escapeHtml(p.teacherName);
  const teacherFirst = escapeHtml(p.teacherName.trim().split(/\s+/)[0] || "your teacher");
  const subjects = (p.subjects ?? []).map(escapeHtml);
  const subjectText = subjects.length <= 1 ? (subjects[0] ?? "") : `${subjects.slice(0, -1).join(", ")} and ${subjects[subjects.length - 1]}`;
  const paidOn = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" }).format(
    new Date(p.paid_at),
  );
  const total = nairaFromKobo(p.amount_kobo);
  const row = (label: string, value: string, strong = false) =>
    `<tr><td style="padding:7px 0;color:#4a5565;font-size:15px;vertical-align:top">${label}</td><td align="right" style="padding:7px 0 7px 12px;font-size:${strong ? "18px" : "15px"};color:#101828;${strong ? "font-weight:700" : "font-weight:600"}">${value}</td></tr>`;

  const html = `<!doctype html><html><body style="margin:0;background:#f3f4f6;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#101828">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:552px;background:#ffffff;border-radius:16px">
<tr><td style="padding:24px 32px;border-bottom:1px solid #e5e7eb">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:10px"><img src="${SITE}/email/logo-mark.png" alt="" width="44" height="37" style="display:block"></td>
    <td style="line-height:1.15"><span style="font-size:15px;font-weight:600;color:#101828">Vikidemy Hub</span><br><span style="font-size:11px;font-weight:700;letter-spacing:1.2px;color:#11809f">TEACHERS</span></td>
  </tr></table>
</td></tr>
<tr><td style="padding:28px 32px 32px">
  <p style="margin:0 0 6px;font-size:15px;color:#4a5565">Hi ${first},</p>
  <h1 style="margin:0 0 10px;font-size:28px;line-height:1.25;font-weight:500">Payment confirmed</h1>
  <p style="margin:0 0 20px;font-size:16px;line-height:1.6;color:#4a5565">You've bought ${p.classes} classes with ${teacher}${p.isSelf ? "" : ` for ${student}`}. Pick your class times now so you get the slots you want.</p>
  <a href="${p.bookUrl}" style="display:block;background:#11809f;color:#ffffff;text-align:center;text-decoration:none;font-weight:600;font-size:16px;padding:15px 20px;border-radius:12px">${p.isSelf ? "Book your classes" : `Book ${student}'s classes`}</a>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 0;border-top:1px solid #e5e7eb;padding-top:8px">
    ${row("Bundle", `${p.classes} classes${subjectText ? ` · ${subjectText}` : ""}`)}
    ${row("Teacher", teacher)}
    ${row("Paid on", `${paidOn}${p.method ? ` · ${escapeHtml(p.method)}` : ""}`)}
    ${row("Reference", escapeHtml(p.reference))}
    <tr><td colspan="2" style="border-top:1px solid #e5e7eb;padding-top:4px"></td></tr>
    ${row("Total paid", total, true)}
  </table>
  <p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:#4a5565;background:#f9fafb;border-radius:12px;padding:14px 16px">Your classes never expire. Cancel 24 hours or more before a class and it goes back into your bundle. Payments are final and non-refundable. <a href="${SITE}/terms#class-rules" style="color:#11809f">Class rules</a></p>
</td></tr></table>
<p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#4a5565;text-align:center">Vikidemy Teachers · payments processed securely by Paystack<br>Questions about your classes? Reply to reach ${teacherFirst}.</p>
</td></tr></table></body></html>`;

  return { subject: `Payment confirmed: ${p.classes} classes with ${p.teacherName.split(" ")[0]}`, html };
}
