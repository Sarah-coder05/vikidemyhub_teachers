import "server-only";
import { siteConfig } from "./site-config";

/**
 * Sends email through Resend's HTTP API. Does nothing (returns false) until
 * RESEND_API_KEY is set, so features that email still work without it.
 */
export async function sendEmail({
  to,
  subject,
  html,
  replyTo,
  attachments,
}: {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
  /** Files to attach, e.g. a calendar file: { filename: "classes.ics", content: "BEGIN:VCALENDAR…", contentType: "text/calendar" }. */
  attachments?: { filename: string; content: string; contentType: string }[];
}) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn("Email not sent: RESEND_API_KEY is not set");
    return false;
  }
  const from = process.env.EMAIL_FROM || "Vikidemy Teachers <no-reply@vikidemyhub.com>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to,
        subject,
        html,
        // Replies go to the teacher when the email sets one, otherwise to Vikidemy Teachers support.
        reply_to: replyTo ?? siteConfig.contactEmail,
        attachments: attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString("base64"), content_type: a.contentType })),
      }),
      cache: "no-store",
    });
    if (!res.ok) console.warn("Resend refused email", res.status, (await res.text().catch(() => "")).slice(0, 300));
    return res.ok;
  } catch (e) {
    console.warn("Resend request failed", e instanceof Error ? e.message : e);
    return false;
  }
}

/** Escapes text for safe use inside an HTML email. */
export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
