/**
 * Analytics rules shared by the browser code and the tests (no browser APIs here).
 *
 * Google Analytics runs only on public pages, only after the visitor presses Accept, and never receives names,
 * emails or phone numbers: every page address is rebuilt from the path plus the campaign tags below, so things
 * like /check-email?email=… or ?next=/oauth/… never reach Google.
 */

/** Campaign tags kept on the page address and carried from the landing page through to sign-up. */
export const CAMPAIGN_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "gbraid", "wbraid"] as const;

/** Name of the cookie that stores the visitor's choice ("granted" or "denied"). */
export const CONSENT_COOKIE = "vk_consent";
/** Set by the server when something worth counting happened before a page load (e.g. an account was created). */
export const EVENT_COOKIE = "vk_ev";

/** GA4 Measurement IDs look like G-ABC123XYZ. */
export function validMeasurementId(id: string | undefined | null): string | null {
  const v = (id ?? "").trim().toUpperCase();
  return /^G-[A-Z0-9]{4,20}$/.test(v) ? v : null;
}

/**
 * Public pages where analytics may run: landing, Terms, Privacy, sign-up, log-in, teacher pages, and the two
 * sign-up steps in between (check your email, accept the terms) so a sign-up can be counted.
 * Never /learn, /admin, the classroom or the teacher's logged-in pages.
 */
export function isTrackedPath(path: string): boolean {
  if (["/", "/privacy", "/terms", "/signup", "/login", "/check-email", "/accept-terms"].includes(path)) return true;
  // /t/{slug}, /t/{slug}/buy and /t/{slug}/join (public teacher pages; the classroom lives elsewhere).
  return /^\/t\/[a-z0-9-]{1,60}(\/(buy|join))?\/?$/.test(path);
}

/** A teacher's public page itself (not buy/join). */
export function isTeacherPage(path: string): boolean {
  return /^\/t\/[a-z0-9-]{1,60}\/?$/.test(path);
}

/** The campaign tags in a query string, in a fixed order. Other parameters (emails, tokens, ids) are dropped. */
export function campaignParams(search: string): URLSearchParams {
  const from = new URLSearchParams(search);
  const out = new URLSearchParams();
  for (const k of CAMPAIGN_KEYS) {
    const v = from.get(k);
    if (v) out.set(k, v.slice(0, 150));
  }
  return out;
}

/** The address Google is told about: origin + path + campaign tags only. */
export function safePageLocation(origin: string, path: string, search: string): string {
  const q = campaignParams(search).toString();
  return `${origin}${path}${q ? `?${q}` : ""}`;
}

/** Page titles that could contain a person's name are replaced with a plain label. */
export function safePageTitle(path: string, title: string): string {
  if (path.startsWith("/t/")) return path.endsWith("/buy") ? "Teacher page: buy" : path.endsWith("/join") ? "Teacher page: join" : "Teacher page";
  return title.slice(0, 100);
}

/** Events the server can leave in EVENT_COOKIE for the browser to send. */
export const SERVER_EVENTS = ["teacher_signed_up.email", "teacher_signed_up.google"] as const;
export type ServerEvent = (typeof SERVER_EVENTS)[number];

export function parseServerEvent(v: string | undefined | null): { name: "teacher_signed_up"; method: "email" | "google" } | null {
  if (v === "teacher_signed_up.email") return { name: "teacher_signed_up", method: "email" };
  if (v === "teacher_signed_up.google") return { name: "teacher_signed_up", method: "google" };
  return null;
}

/** A learner payment as an ecommerce purchase: naira, the payment reference as the id, no names. */
export function purchaseParams(p: { reference: string; amountKobo: number; credits: number }) {
  const value = Math.round(p.amountKobo) / 100;
  return {
    transaction_id: p.reference,
    value,
    currency: "NGN",
    items: [{ item_id: `credits_${p.credits}`, item_name: `${p.credits} class credits`, price: value, quantity: 1 }],
  };
}
