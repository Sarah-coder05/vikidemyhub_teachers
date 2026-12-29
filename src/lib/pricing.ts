import type { BundleSize } from "@/types/database";

/**
 * Prices and how a payment splits. Learners buy class credits in bundles; 1 class credit = 1 hour of class,
 * and teachers set their price per class. Shared by the teacher's "Get paid" page and
 * (later) checkout, so what a teacher is shown is exactly what Paystack is asked to do.
 * Amounts are worked out in kobo (₦1 = 100 kobo) to avoid rounding drift.
 */

export const BUNDLE_SIZES: readonly BundleSize[] = [4, 8, 12];
export const DEFAULT_DISCOUNT: Record<BundleSize, number> = { 4: 0, 8: 5, 12: 10 };
export const DISCOUNT_STEP = 5;
export const DISCOUNT_MAX = 30;

// TEMPORARY (2026-12-29): ₦125 so a 4-credit bundle costs ₦500 for the first real test payment.
// Put back to 1_000 afterwards, with the database check (teachers_class_price_range).
export const PRICE_MIN_NGN = 125;
export const PRICE_MAX_NGN = 200_000;

/** Vikidemy's share of each payment. */
export const VIKIDEMY_PERCENT = 5;

/** Paystack (Nigeria, local cards and transfers): 1.5% + ₦100, ₦100 waived under ₦2,500, capped at ₦2,000. */
export const PAYSTACK_FEE_LABEL = "Paystack fee (1.5% + ₦100, max ₦2,000)";

export function paystackFeeKobo(amountKobo: number) {
  const fee = amountKobo * 0.015 + (amountKobo >= 250_000 ? 10_000 : 0);
  return Math.min(Math.round(fee), 200_000);
}

export type BundleQuote = {
  /** How many class credits the bundle gives (1 class credit = 1 hour of class). */
  credits: BundleSize;
  discountPercent: number;
  /** What the learner pays, in whole naira. */
  totalNgn: number;
  perClassNgn: number;
  savingNgn: number;
  paystackFeeKobo: number;
  vikidemyFeeKobo: number;
  teacherReceivesKobo: number;
};

export function quoteBundle(priceNgn: number, credits: BundleSize, discountPercent: number): BundleQuote {
  const full = priceNgn * credits;
  const totalNgn = Math.round((full * (100 - discountPercent)) / 100);
  const totalKobo = totalNgn * 100;
  const paystack = paystackFeeKobo(totalKobo);
  const vikidemy = Math.round((totalKobo * VIKIDEMY_PERCENT) / 100);
  return {
    credits,
    discountPercent,
    totalNgn,
    perClassNgn: Math.round(totalNgn / credits),
    savingNgn: full - totalNgn,
    paystackFeeKobo: paystack,
    vikidemyFeeKobo: vikidemy,
    teacherReceivesKobo: totalKobo - paystack - vikidemy,
  };
}

/** "₦56,748" or "₦912.75". Fixed locale so the server and every browser print the same thing. */
export function naira(amountNgn: number) {
  return `₦${amountNgn.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function nairaFromKobo(kobo: number) {
  return naira(kobo / 100);
}

export function isValidPrice(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= PRICE_MIN_NGN && n <= PRICE_MAX_NGN;
}

export function isValidDiscount(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= DISCOUNT_MAX && n % DISCOUNT_STEP === 0;
}
