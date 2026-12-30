"use client";

import { useEffect } from "react";
import { trackPrivate } from "@/lib/analytics/client";
import { purchaseParams } from "@/lib/analytics/rules";

/**
 * Sends one GA4 "purchase" when a learner's payment is confirmed: value in naira and the payment reference only
 * (no names, emails or which child). Only with cookie consent, and only once per payment in this browser.
 */
export function TrackPurchase({ reference, amountKobo, credits }: { reference: string; amountKobo: number; credits: number }) {
  useEffect(() => {
    const key = `vk_purchase_${reference}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      // Storage blocked: send anyway (GA4 also drops repeats of the same transaction_id).
    }
    void trackPrivate("purchase", "/learn/payment-confirmed", purchaseParams({ reference, amountKobo, credits }));
  }, [reference, amountKobo, credits]);
  return null;
}
