"use client";

/**
 * Google Analytics 4 in the browser, with Google Consent Mode v2.
 *
 * - Nothing from Google loads until the visitor presses Accept. Decline means gtag.js is never loaded, so no
 *   tracking cookies are set and nothing is sent.
 * - Consent defaults to "denied" for everything, then Accept grants analytics and ad measurement (so Google Ads
 *   can count sign-ups). Ad personalisation (remarketing) stays denied, and Google signals are off.
 * - The Measurement ID comes from the server (GA_MEASUREMENT_ID on Cloud Run), so it can be changed without a rebuild.
 * - Off public pages, `ga-disable-<id>` is set, so nothing is sent from /learn, /admin, the classroom or the
 *   teacher's own pages, even after moving there without a page reload.
 */

import { CONSENT_COOKIE, EVENT_COOKIE, isTrackedPath, parseServerEvent, safePageLocation, safePageTitle, validMeasurementId } from "./rules";

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

export type Consent = "granted" | "denied" | null;

const YEAR = 60 * 60 * 24 * 365;

function readCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function writeCookie(name: string, value: string, maxAge: number) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function getConsent(): Consent {
  const v = readCookie(CONSENT_COOKIE);
  return v === "granted" || v === "denied" ? v : null;
}

const listeners = new Set<() => void>();
export function onConsentChange(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function setConsent(choice: "granted" | "denied") {
  const before = getConsent();
  writeCookie(CONSENT_COOKIE, choice, YEAR);
  if (choice === "denied" && before === "granted") {
    // Withdrawn: tell Google, remove its cookies, and reload so its script is gone from the page.
    window.gtag?.("consent", "update", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    clearGoogleCookies();
    location.reload();
    return;
  }
  listeners.forEach((fn) => fn());
}

/** Forget the choice so the banner asks again (the "Cookie settings" link). */
export function resetConsent() {
  const was = getConsent();
  writeCookie(CONSENT_COOKIE, "", 0);
  if (was === "granted") {
    clearGoogleCookies();
    location.reload();
    return;
  }
  listeners.forEach((fn) => fn());
}

function clearGoogleCookies() {
  const host = location.hostname;
  const domains = ["", host, `.${host}`, `.${host.split(".").slice(-2).join(".")}`];
  for (const c of document.cookie.split("; ")) {
    const name = c.split("=")[0];
    if (!/^(_ga|_gid|_gat|_gcl_)/.test(name)) continue;
    for (const d of domains) document.cookie = `${name}=; Path=/; Max-Age=0${d ? `; Domain=${d}` : ""}`;
  }
}

// --- The Measurement ID (asked once per page load) ---

let idPromise: Promise<string | null> | null = null;
export function measurementId(): Promise<string | null> {
  idPromise ??= fetch("/api/analytics", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { id: null }))
    .then((j: { id?: string | null }) => validMeasurementId(j.id))
    .catch(() => null);
  return idPromise;
}

// --- Loading gtag.js (only after Accept) ---

let loaded: string | null = null;

function disable(id: string, off: boolean) {
  (window as unknown as Record<string, boolean>)[`ga-disable-${id}`] = off;
}

/** Loads gtag.js once, consent first. Returns the ID, or null if analytics can't run (no ID, or no consent). */
async function ensureGtag(): Promise<string | null> {
  if (getConsent() !== "granted") return null;
  const id = await measurementId();
  if (!id) return null;
  if (loaded === id) return id;

  window.dataLayer = window.dataLayer ?? [];
  // gtag must push the arguments object itself, as Google's snippet does.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  const gtag = window.gtag;
  gtag("consent", "default", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  gtag("consent", "update", { analytics_storage: "granted", ad_storage: "granted", ad_user_data: "granted", ad_personalization: "denied" });
  gtag("js", new Date());
  // Page views are sent by hand (with a cleaned-up address), never automatically.
  gtag("config", id, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  disable(id, !isTrackedPath(location.pathname));

  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
  loaded = id;
  return id;
}

let debug = false;
/** ?debug_mode=1 on any page shows this tab's events in GA4's DebugView, also after Google or Paystack redirects. */
function checkDebug() {
  try {
    if (new URLSearchParams(location.search).has("debug_mode")) sessionStorage.setItem("vk_debug", "1");
    debug = sessionStorage.getItem("vk_debug") === "1";
  } catch {
    debug = new URLSearchParams(location.search).has("debug_mode");
  }
}
let lastView = ""; // the public page a page view was last sent for

/** The clean address and title, set for every event Google sends from this page (its own ones included). */
function setPage(path: string) {
  const page = { page_location: safePageLocation(location.origin, path, location.search), page_title: safePageTitle(path, document.title) };
  window.gtag!("set", page);
  return page;
}

/** After moving to another page, Next.js sets the new title a moment later. */
function nextTitle(before: string): Promise<void> {
  return new Promise((resolve) => {
    const start = Date.now();
    const check = () => ((document.title && document.title !== before) || Date.now() - start > 2000 ? resolve() : setTimeout(check, 50));
    setTimeout(check, 50);
  });
}

let previousTitle = "";

/** Called on every page change by <Analytics>: switches sending on for public pages and off everywhere else. */
export async function pageChanged(path: string): Promise<void> {
  checkDebug();
  const tracked = isTrackedPath(path);
  if (loaded) disable(loaded, !tracked);
  if (!tracked || path !== lastView) lastView = "";
  const titleBefore = previousTitle;
  previousTitle = document.title;
  if (!tracked) return;
  const id = await ensureGtag();
  if (!id || location.pathname !== path) return;
  if (titleBefore && (!document.title || document.title === titleBefore)) await nextTitle(titleBefore);
  previousTitle = document.title;
  if (location.pathname !== path) return;
  disable(id, false);
  const page = setPage(path);
  // One page view per visit to a page, even if this runs twice for it.
  if (lastView === path) return;
  lastView = path;
  window.gtag!("event", "page_view", { ...page, ...(debug ? { debug_mode: true } : {}) });
}

/** Sends one event from a public page. Does nothing without consent, or off public pages. */
export async function track(name: string, params: Record<string, unknown> = {}): Promise<void> {
  if (!isTrackedPath(location.pathname)) return;
  const id = await ensureGtag();
  if (!id) return;
  window.gtag!("event", name, { ...params, ...setPage(location.pathname), ...(debug ? { debug_mode: true } : {}) });
}

/**
 * Sends one event from a private page (the learner's "payment confirmed" page), with consent only.
 * Sending is switched on just for this event, then off again, and the page address is replaced by a fixed one
 * so the ids in the real address never reach Google.
 */
export async function trackPrivate(name: string, fixedPath: string, params: Record<string, unknown>): Promise<void> {
  checkDebug();
  const id = await ensureGtag();
  if (!id) return;
  disable(id, false);
  let done = false;
  const close = () => {
    if (done) return;
    done = true;
    if (!isTrackedPath(location.pathname)) disable(id, true);
  };
  const page = { page_location: `${location.origin}${fixedPath}`, page_title: "Payment confirmed" };
  window.gtag!("set", page);
  window.gtag!("event", name, {
    ...params,
    ...page,
    event_callback: close,
    event_timeout: 3000,
    ...(debug ? { debug_mode: true } : {}),
  });
  setTimeout(close, 4000);
}

/** Sends an event the server left in a cookie (e.g. "an account was just created"), once, then clears it. */
export async function flushServerEvent(): Promise<void> {
  const ev = parseServerEvent(readCookie(EVENT_COOKIE));
  if (!ev) return;
  const consent = getConsent();
  if (consent === null) return; // wait for the visitor's choice (the cookie lasts 30 minutes)
  writeCookie(EVENT_COOKIE, "", 0);
  if (consent === "granted") await track(ev.name, { method: ev.method });
}

/** Leaves an event for the next public page to send (used after Google's pop-up sign-in creates an account). */
export function queueServerEvent(value: "teacher_signed_up.google" | "teacher_signed_up.email") {
  writeCookie(EVENT_COOKIE, value, 30 * 60);
}
