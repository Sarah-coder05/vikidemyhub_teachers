import "server-only";

/**
 * Sends email through Resend's HTTP API. Does nothing (returns false) until
 * RESEND_API_KEY is set, so features that email still work without it.
 */
export async function sendEmail({
  to,
  subject,
  html,
  replyTo,
}: {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const from = process.env.EMAIL_FROM || "Vikidemy Teachers <no-reply@vikidemyhub.com>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, html, reply_to: replyTo }),
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Escapes text for safe use inside an HTML email. */
export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
