// The teachers' free month. Pure functions (no I/O) so checkout, pages, emails, admin and tests share them.
//
// - 30 days with no Vikidemy fee, starting at the teacher's first successful live learner payment
//   (the database sets trial_started_at / trial_ends_at then; see confirm_payment).
// - Before that first payment the teacher is also on the free month (it hasn't started counting yet).
// - Decided by the payment's time: a checkout started before trial_ends_at has no Vikidemy fee; one
//   started at or after it has the normal 5%. (Paystack fixes the split when the checkout starts.)
// - During the free month learners can buy bundles of up to 8 class credits.

import type { BundleQuote } from "./pricing";

export const TRIAL_DAYS = 30;
export const TRIAL_MAX_CREDITS = 8;
const DAY_MS = 86_400_000;

export type TrialDates = { trialStartedAt: string | null; trialEndsAt: string | null };
export type TrialState = "not_started" | "active" | "ended";

export function trialState(t: TrialDates, at: Date): TrialState {
  if (!t.trialEndsAt) return "not_started";
  return at.getTime() < new Date(t.trialEndsAt).getTime() ? "active" : "ended";
}

/** True while a payment made at `at` should carry no Vikidemy fee. */
export function inTrial(t: TrialDates, at: Date) {
  return trialState(t, at) !== "ended";
}

/** The free month a first successful payment at `paidAt` would start. */
export function trialWindow(paidAt: Date) {
  return { startedAt: paidAt, endsAt: new Date(paidAt.getTime() + TRIAL_DAYS * DAY_MS) };
}

/** Whole days left, rounded up ("1 day left" on the last day). Null unless the free month is running. */
export function trialDaysLeft(t: TrialDates, now: Date): number | null {
  if (trialState(t, now) !== "active") return null;
  return Math.max(1, Math.ceil((new Date(t.trialEndsAt as string).getTime() - now.getTime()) / DAY_MS));
}

/** Whether a bundle can be bought at `at`: during the free month, only up to 8 class credits. */
export function bundleAvailable(credits: number, t: TrialDates, at: Date) {
  return !inTrial(t, at) || credits <= TRIAL_MAX_CREDITS;
}

/** A bundle quote with no Vikidemy fee: the teacher gets everything minus Paystack's charge. */
export function freeMonthQuote(q: BundleQuote): BundleQuote {
  return { ...q, vikidemyFeeKobo: 0, teacherReceivesKobo: q.teacherReceivesKobo + q.vikidemyFeeKobo };
}

/** The quote that applies to a payment made at `at`. */
export function quoteAt(q: BundleQuote, t: TrialDates, at: Date): { quote: BundleQuote; trial: boolean } {
  return inTrial(t, at) ? { quote: freeMonthQuote(q), trial: true } : { quote: q, trial: false };
}

export type TrialEmail = "7d" | "1d" | "ended";
const ORDER: TrialEmail[] = ["7d", "1d", "ended"];

/**
 * Which free-month email is due now, if any: 7 days before the end, 1 day before, and when it ends.
 * Each is sent once, in order; a late run sends only the latest one due (never a stale "7 days left").
 * Nothing is sent more than 2 days after the end (e.g. for a teacher whose month ended long ago).
 */
export function trialEmailDue(t: TrialDates, lastSent: TrialEmail | null, now: Date): TrialEmail | null {
  if (!t.trialEndsAt) return null;
  const left = new Date(t.trialEndsAt).getTime() - now.getTime();
  let due: TrialEmail | null = null;
  if (left <= 0) due = left > -2 * DAY_MS ? "ended" : null;
  else if (left <= DAY_MS) due = "1d";
  else if (left <= 7 * DAY_MS) due = "7d";
  if (!due) return null;
  if (lastSent && ORDER.indexOf(lastSent) >= ORDER.indexOf(due)) return null;
  return due;
}

/**
 * What a learner sees on a bundle held back during the teacher's free month: "Available from 31 Dec",
 * or "Available soon" before the month has started. Null when the bundle can be bought now.
 * Learners never see anything about fees.
 */
export function bundleHeldNote(credits: number, t: TrialDates, now: Date, zone = "Africa/Lagos"): string | null {
  if (bundleAvailable(credits, t, now)) return null;
  if (!t.trialEndsAt) return "Available soon";
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: zone, day: "numeric", month: "short" }).format(new Date(t.trialEndsAt));
  return `Available from ${day}`;
}
