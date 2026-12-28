import Link from "next/link";
import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { dayMonth, expectedPayoutDay, isPaidOut, summarise, teacherReceivesKobo, weekdayDayMonth } from "@/lib/earnings";
import { settleTeacherPayments } from "@/lib/payments";
import { nairaFromKobo } from "@/lib/pricing";
import { inTrial } from "@/lib/trial";
import { createClient } from "@/lib/supabase/server";
import type { Payment } from "@/types/database";
import { EarningsView, type EarningsRow } from "./earnings-view";
import EarningsLoading from "./loading";

export const metadata = { title: "Earnings — Vikidemy Teachers" };

export default function EarningsPage() {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<EarningsLoading />}>
        <Earnings />
      </Suspense>
    </div>
  );
}

/** Kept out of the component body: "now" is read once per request. */
function buildView(payments: Payment[], trial: { trialStartedAt: string | null; trialEndsAt: string | null }) {
  const now = new Date();
  const summary = summarise(payments, now);
  // What the big "Earned in …" number has had taken off it.
  const feeNote = inTrial(trial, now)
    ? "After Paystack fees. No Vikidemy fee in your free month"
    : payments.some((p) => p.trial && p.paid_at && new Date(p.paid_at).getUTCMonth() === now.getUTCMonth())
      ? "After Paystack fees and Vikidemy's 5% (none in your free month)"
      : "After Paystack fees and Vikidemy's 5%";
  const rows: EarningsRow[] = payments
    .filter((p) => p.paid_at)
    .map((p) => ({
      id: p.id,
      date: dayMonth(p.paid_at as string),
      student: p.student_name,
      subjects: p.subjects ?? [],
      payer: p.payer_name,
      credits: p.credits,
      paid: nairaFromKobo(p.amount_kobo),
      paystackFee: nairaFromKobo(p.paystack_fee_kobo),
      vikidemyFee: nairaFromKobo(p.vikidemy_fee_kobo),
      freeMonth: p.trial,
      receives: nairaFromKobo(teacherReceivesKobo(p)),
      paidOut: isPaidOut(p.paid_at as string, now),
      arrives: weekdayDayMonth(expectedPayoutDay(p.paid_at as string)),
    }));
  return { summary, rows, feeNote };
}

async function Earnings() {
  const teacher = await getCurrentTeacher("/dashboard");
  // Confirm anything paid but not yet checked (e.g. the parent closed Paystack's page early).
  await settleTeacherPayments(teacher.id).catch(() => {});
  const supabase = await createClient();
  const [{ data: payments }, { data: payout }] = await Promise.all([
    supabase
      .from("payments")
      .select("*")
      .eq("teacher_id", teacher.id)
      .eq("status", "success")
      .order("paid_at", { ascending: false })
      .limit(200),
    supabase.from("teacher_payout_accounts").select("bank_name, account_last4").eq("teacher_id", teacher.id).maybeSingle(),
  ]);
  const { summary, rows, feeNote } = buildView(payments ?? [], { trialStartedAt: teacher.trial_started_at, trialEndsAt: teacher.trial_ends_at });
  const bank = payout ? `${payout.bank_name} ••••${payout.account_last4}` : null;

  const stat = "box-border flex min-w-0 flex-[1_1_240px] flex-col gap-1.5 rounded-3xl p-6";
  return (
    <div className="flex min-h-screen">
      <Sidebar current="/earnings" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/earnings" />
        <main className="box-border flex flex-col gap-[22px] px-[clamp(20px,3vw,44px)] pt-7 pb-10">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="m-0 text-sm text-muted">{bank ? `Paid to ${bank}` : "No bank account yet"}</p>
              <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">Earnings</h1>
            </div>
            <Link
              href="/settings/payments"
              className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold text-ink hover:border-ink"
            >
              Prices and bank
            </Link>
          </header>

          <div className="flex flex-wrap gap-4">
            <div className={`${stat} bg-ink text-white`}>
              <p className="m-0 text-sm text-on-dark">Earned in {summary.monthName}</p>
              <p className="m-0 text-[clamp(28px,3.4vw,36px)] leading-tight font-semibold tabular-nums">
                {nairaFromKobo(summary.earnedThisMonthKobo)}
              </p>
              <p className="m-0 text-[13px] text-sky-light">{feeNote}</p>
            </div>
            <div className={`${stat} bg-white`}>
              <p className="m-0 text-sm text-muted">Next payout</p>
              <p className="m-0 text-[clamp(28px,3.4vw,36px)] leading-tight font-semibold tabular-nums">
                {nairaFromKobo(summary.nextPayoutKobo)}
              </p>
              <p className="m-0 text-[13px] text-muted">
                {summary.nextPayoutDay ? `Arrives ${weekdayDayMonth(summary.nextPayoutDay)}` : "Nothing on the way"}
              </p>
            </div>
            <div className={`${stat} bg-white`}>
              <p className="m-0 text-sm text-muted">Total since you joined</p>
              <p className="m-0 text-[clamp(28px,3.4vw,36px)] leading-tight font-semibold tabular-nums">
                {nairaFromKobo(summary.totalKobo)}
              </p>
              <p className="m-0 text-[13px] text-muted">
                {summary.paymentCount} {summary.paymentCount === 1 ? "payment" : "payments"}
              </p>
            </div>
          </div>

          <EarningsView rows={rows} bank={bank} publicSlug={teacher.is_public ? teacher.public_slug : null} />
        </main>
      </div>
    </div>
  );
}
