import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { getPayoutBanks, payoutsConfigured, paystackMode, type Bank } from "@/lib/paystack";
import { BUNDLE_SIZES, DEFAULT_DISCOUNT } from "@/lib/pricing";
import { createClient } from "@/lib/supabase/server";
import { PaymentsForm, type BundleValue } from "./payments-form";
import PaymentSettingsLoading from "./loading";

export const metadata = { title: "Get paid — Vikidemy Teachers" };

export default function PaymentsSettingsPage() {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<PaymentSettingsLoading />}>
        <PaymentsSettings />
      </Suspense>
    </div>
  );
}

async function PaymentsSettings() {
  const teacher = await getCurrentTeacher("/dashboard");
  const supabase = await createClient();
  const [{ data: bundleRows }, { data: payout }] = await Promise.all([
    supabase.from("teacher_bundles").select("*").eq("teacher_id", teacher.id),
    supabase.from("teacher_payout_accounts").select("*").eq("teacher_id", teacher.id).maybeSingle(),
  ]);

  const bundles: BundleValue[] = BUNDLE_SIZES.map((credits) => {
    const row = bundleRows?.find((b) => b.credits === credits);
    return {
      credits,
      discountPercent: row?.discount_percent ?? DEFAULT_DISCOUNT[credits],
      enabled: row?.enabled ?? true,
    };
  });

  const configured = payoutsConfigured();
  let banks: Bank[] = [];
  let banksFailed = false;
  if (configured) {
    try {
      banks = await getPayoutBanks();
    } catch (e) {
      banksFailed = true;
      console.warn("Loading Paystack banks failed", e instanceof Error ? e.message : e);
    }
  }
  // An account set up with test keys doesn't exist in live mode (and the other way round).
  const mode = paystackMode();
  const usablePayout = payout && payout.paystack_mode === mode ? payout : null;

  return (
    <div className="flex min-h-screen">
      <Sidebar current="/settings/payments" plan={teacher.plan} studentCount={0} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/settings/payments" />
        <PaymentsForm
          initialPrice={teacher.class_price_ngn}
          initialBundles={bundles}
          payout={usablePayout}
          needsReconfirm={Boolean(payout && !usablePayout && configured)}
          banks={banks}
          payoutsEnabled={configured && !banksFailed}
          testMode={mode === "test"}
          publicSlug={teacher.public_slug}
          teacherName={teacher.full_name ?? ""}
        />
      </div>
    </div>
  );
}
