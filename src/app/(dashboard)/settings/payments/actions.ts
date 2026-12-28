"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getUserId } from "@/lib/auth/dal";
import {
  getPayoutBanks,
  payoutsConfigured,
  paystackMode,
  readBankCheck,
  resolveAccount,
  saveSubaccount,
  signBankCheck,
} from "@/lib/paystack";
import { BUNDLE_SIZES, isValidDiscount, isValidPrice, PRICE_MAX_NGN, PRICE_MIN_NGN, naira } from "@/lib/pricing";
import { profileTag } from "@/lib/profile";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BundleSize, PayoutAccount } from "@/types/database";

async function requireTeacher() {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");
  return { supabase, userId };
}

/** Live check while the teacher types: whose name is this account in? */
export async function checkBankAccount(
  bankCode: string,
  accountNumber: string,
): Promise<{ accountName: string; proof: string } | { error: string }> {
  const { userId } = await requireTeacher();
  if (!payoutsConfigured()) return { error: "Bank payouts are being set up. Please try again later." };
  if (typeof bankCode !== "string" || typeof accountNumber !== "string") return { error: "Please choose your bank." };
  const number = accountNumber.replace(/\D/g, "");
  const res = await resolveAccount(bankCode, number);
  if ("error" in res) return res;
  return { accountName: res.accountName, proof: signBankCheck(userId, bankCode, number, res.accountName) };
}

export type PaymentsInput = {
  priceNgn: number | null;
  bundles: { credits: BundleSize; discountPercent: number; enabled: boolean }[];
  /** Only sent when the teacher is adding or changing their bank account. */
  bank?: { bankCode: string; accountNumber: string; proof?: string };
};

export type PaymentsResult = { ok: true; payout: PayoutAccount | null } | { ok: false; error: string; field?: "bank" | "price" };

export async function savePayments(input: PaymentsInput): Promise<PaymentsResult> {
  const { supabase, userId } = await requireTeacher();

  // --- Validate everything before changing anything --------------------------------------
  const price = input?.priceNgn ?? null;
  if (price !== null && !isValidPrice(price)) {
    return {
      ok: false,
      field: "price",
      error: `Please set a price between ${naira(PRICE_MIN_NGN)} and ${naira(PRICE_MAX_NGN)} per class.`,
    };
  }
  const bundles = Array.isArray(input?.bundles) ? input.bundles : [];
  const rows = BUNDLE_SIZES.map((credits) => {
    const b = bundles.find((x) => x?.credits === credits);
    return b && isValidDiscount(b.discountPercent) && typeof b.enabled === "boolean"
      ? { teacher_id: userId, credits, discount_percent: b.discountPercent, enabled: b.enabled }
      : null;
  });
  if (rows.some((r) => r === null)) return { ok: false, error: "Something didn't look right. Please refresh and try again." };

  // --- Bank account (checked with the bank again here; never trust the browser) ----------
  let payout: PayoutAccount | null = null;
  if (input.bank) {
    const mode = paystackMode();
    if (!payoutsConfigured() || !mode) {
      return { ok: false, field: "bank", error: "Bank payouts are being set up. Please try again later." };
    }
    const bankCode = String(input.bank.bankCode ?? "");
    const accountNumber = String(input.bank.accountNumber ?? "").replace(/\D/g, "");

    let bankName: string | undefined;
    try {
      bankName = (await getPayoutBanks()).find((b) => b.code === bankCode)?.name;
    } catch {
      return { ok: false, field: "bank", error: "We couldn't load the list of banks. Please try again shortly." };
    }
    if (!bankName) return { ok: false, field: "bank", error: "Please choose your bank from the list." };

    // Reuse the signed result of the live check when it's for this exact account; ask the bank only if not.
    const provenName = readBankCheck(input.bank.proof, userId, bankCode, accountNumber);
    const resolved = provenName ? { accountName: provenName } : await resolveAccount(bankCode, accountNumber);
    if ("error" in resolved) return { ok: false, field: "bank", error: resolved.error };

    const admin = createAdminClient();
    const [{ data: existing }, { data: teacher }] = await Promise.all([
      admin.from("teacher_payout_accounts").select("*").eq("teacher_id", userId).maybeSingle(),
      admin.from("teachers").select("full_name, email").eq("id", userId).single(),
    ]);
    // Test-mode and live-mode subaccounts don't mix, so make a new one after switching keys.
    const reuse = existing && existing.paystack_mode === mode ? existing.paystack_subaccount_code : null;

    const sub = await saveSubaccount({
      existingCode: reuse,
      businessName: teacher?.full_name?.trim() || resolved.accountName,
      bankCode,
      accountNumber,
      teacherId: userId,
    });
    if ("error" in sub) return { ok: false, field: "bank", error: sub.error };

    const { data: saved, error } = await admin
      .from("teacher_payout_accounts")
      .upsert({
        teacher_id: userId,
        bank_code: bankCode,
        bank_name: bankName,
        account_last4: accountNumber.slice(-4),
        account_name: resolved.accountName,
        paystack_subaccount_code: sub.code,
        paystack_mode: mode,
      })
      .select("*")
      .single();
    if (error || !saved) {
      console.error("Saving payout account failed", error?.message);
      return { ok: false, field: "bank", error: "We confirmed your account but couldn't save it. Please try again." };
    }
    payout = saved;
  } else {
    const { data } = await supabase.from("teacher_payout_accounts").select("*").eq("teacher_id", userId).maybeSingle();
    payout = data;
  }

  // --- Price and bundles (the teacher's own rows; RLS applies) ---------------------------
  const { error: priceError } = await supabase.from("teachers").update({ class_price_ngn: price }).eq("id", userId);
  if (priceError) return { ok: false, field: "price", error: "We couldn't save your price. Please try again." };

  const { error: bundleError } = await supabase
    .from("teacher_bundles")
    .upsert(rows as NonNullable<(typeof rows)[number]>[], { onConflict: "teacher_id,credits" });
  if (bundleError) {
    console.warn("Saving bundles failed", bundleError.message);
    return { ok: false, error: "We couldn't save your bundles. Please try again." };
  }

  // Show the new prices on the teacher's public page straight away.
  const { data: me } = await supabase.from("teachers").select("public_slug").eq("id", userId).single();
  if (me?.public_slug) updateTag(profileTag(me.public_slug));

  return { ok: true, payout };
}
