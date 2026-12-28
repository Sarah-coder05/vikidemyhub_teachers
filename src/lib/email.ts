import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { siteConfig } from "./site-config";

/**
 * Sends one email. Two ways, picked by environment variables:
 * - Gmail (GMAIL_USER + GMAIL_APP_PASSWORD set): sent from that Gmail account, so Gmail shows its
 *   profile photo (the Vikidemy Teachers logo) next to the sender. Free Gmail sends about 500 a day.
 * - Otherwise Resend's HTTP API (RESEND_API_KEY), from EMAIL_FROM.
 * Returns false (and sends nothing) when neither is set, so features that email still work without it.
 */
type Attachment = { filename: string; content: string; contentType: string };

/** True when email can be sent (Gmail or Resend is set up). */
export function emailConfigured() {
  return Boolean((process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) || process.env.RESEND_API_KEY);
}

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
  attachments?: Attachment[];
}) {
  // Replies go to the teacher when the email sets one, otherwise to Vikidemy Teachers support.
  const reply = replyTo ?? siteConfig.contactEmail;
  const gmail = gmailTransport();
  // If Gmail refuses (wrong app password, daily limit), send through Resend instead so no email is lost.
  if (gmail && (await sendWithGmail(gmail, { to, subject, html, reply, attachments }))) return true;
  return sendWithResend({ to, subject, html, reply, attachments });
}

// ---------------------------------------------------------------------------
// Gmail (SMTP with an app password)
// ---------------------------------------------------------------------------

let transport: Transporter | null = null;

function gmailTransport() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) return null;
  transport ??= nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  return transport;
}

async function sendWithGmail(
  t: Transporter,
  m: { to: string; subject: string; html: string; reply: string; attachments?: Attachment[] },
) {
  const user = process.env.GMAIL_USER as string;
  try {
    await t.sendMail({
      from: { name: process.env.EMAIL_FROM_NAME || "Vikidemy Teachers", address: user },
      to: m.to,
      subject: m.subject,
      html: m.html,
      replyTo: m.reply === user ? undefined : m.reply,
      attachments: m.attachments?.map((a) => ({ filename: a.filename, content: a.content, contentType: a.contentType })),
    });
    return true;
  } catch (e) {
    console.warn("Gmail refused email", e instanceof Error ? e.message : e);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Resend (HTTP API)
// ---------------------------------------------------------------------------

async function sendWithResend(m: { to: string; subject: string; html: string; reply: string; attachments?: Attachment[] }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn("Email not sent: neither Gmail (GMAIL_USER, GMAIL_APP_PASSWORD) nor RESEND_API_KEY is set");
    return false;
  }
  const from = process.env.EMAIL_FROM || "Vikidemy Teachers <no-reply@vikidemyhub.com>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: m.to,
        subject: m.subject,
        html: m.html,
        reply_to: m.reply,
        attachments: m.attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString("base64"), content_type: a.contentType })),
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
