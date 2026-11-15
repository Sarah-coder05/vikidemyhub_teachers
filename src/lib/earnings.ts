import type { Payment } from "@/types/database";

/**
 * Earnings maths for teachers. Dates are in Lagos time (UTC+1 all year, no daylight saving),
 * done by hand so the server and every browser print exactly the same thing.
 */

const LAGOS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A Date shifted so its UTC fields read as Lagos wall-clock time. */
function lagos(d: Date | string) {
  return new Date(new Date(d).getTime() + LAGOS_OFFSET_MS);
}

/** "16 Nov" */
export function dayMonth(d: Date | string) {
  const l = lagos(d);
  return `${l.getUTCDate()} ${MONTHS[l.getUTCMonth()]}`;
}

/** "Tue 17 Nov" */
export function weekdayDayMonth(d: Date | string) {
  const l = lagos(d);
  return `${WEEKDAYS[l.getUTCDay()]} ${l.getUTCDate()} ${MONTHS[l.getUTCMonth()]}`;
}

/** "16 November 2026" */
export function longDate(d: Date | string) {
  const l = lagos(d);
  return `${l.getUTCDate()} ${MONTHS_LONG[l.getUTCMonth()]} ${l.getUTCFullYear()}`;
}

export function monthName(d: Date | string) {
  return MONTHS_LONG[lagos(d).getUTCMonth()];
}

function sameLagosMonth(a: Date | string, b: Date | string) {
  const x = lagos(a);
  const y = lagos(b);
  return x.getUTCFullYear() === y.getUTCFullYear() && x.getUTCMonth() === y.getUTCMonth();
}

/**
 * When Paystack is expected to pay the teacher: the next working day after the payment
 * (Mon–Fri; public holidays can add a day). Returned as midnight Lagos time of that day.
 */
export function expectedPayoutDay(paidAt: Date | string) {
  const l = lagos(paidAt);
  let day = Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()) + DAY_MS;
  while ([0, 6].includes(new Date(day).getUTCDay())) day += DAY_MS;
  return new Date(day - LAGOS_OFFSET_MS);
}

/** Paid out once the expected payout day has ended. */
export function isPaidOut(paidAt: Date | string, now: Date) {
  return now.getTime() >= expectedPayoutDay(paidAt).getTime() + DAY_MS;
}

/** What the teacher actually gets: the payment minus Paystack's real fee and Vikidemy's share. */
export function teacherReceivesKobo(p: Pick<Payment, "amount_kobo" | "paystack_fee_kobo" | "vikidemy_fee_kobo">) {
  return p.amount_kobo - p.paystack_fee_kobo - p.vikidemy_fee_kobo;
}

export type EarningsSummary = {
  monthName: string;
  earnedThisMonthKobo: number;
  nextPayoutKobo: number;
  nextPayoutDay: Date | null;
  totalKobo: number;
  paymentCount: number;
};

export function summarise(payments: Pick<Payment, "amount_kobo" | "paystack_fee_kobo" | "vikidemy_fee_kobo" | "paid_at">[], now: Date): EarningsSummary {
  let earnedThisMonthKobo = 0;
  let totalKobo = 0;
  let nextPayoutKobo = 0;
  let nextPayoutDay: Date | null = null;
  for (const p of payments) {
    if (!p.paid_at) continue;
    const share = teacherReceivesKobo(p);
    totalKobo += share;
    if (sameLagosMonth(p.paid_at, now)) earnedThisMonthKobo += share;
    if (!isPaidOut(p.paid_at, now)) {
      const day = expectedPayoutDay(p.paid_at);
      if (!nextPayoutDay || day < nextPayoutDay) {
        nextPayoutDay = day;
        nextPayoutKobo = 0;
      }
      if (day.getTime() === nextPayoutDay.getTime()) nextPayoutKobo += share;
    }
  }
  return {
    monthName: monthName(now),
    earnedThisMonthKobo,
    nextPayoutKobo,
    nextPayoutDay,
    totalKobo,
    paymentCount: payments.filter((p) => p.paid_at).length,
  };
}
