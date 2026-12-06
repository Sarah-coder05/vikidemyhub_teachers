import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { expectedPayoutDay, longDate, teacherReceivesKobo, weekdayDayMonth } from "@/lib/earnings";
import { nairaFromKobo, VIKIDEMY_PERCENT } from "@/lib/pricing";
import { createClient } from "@/lib/supabase/server";
import { PrintButton } from "./print-button";
import ReceiptLoading from "./loading";

export const metadata = { title: "Payment receipt — Vikidemy Teachers", robots: { index: false } };

/** A printable receipt for one payment. "Save as PDF" from the print dialog makes the PDF. */
export default function ReceiptPage({ params }: PageProps<"/earnings/receipt/[id]">) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink print:bg-white">
      <Suspense fallback={<ReceiptLoading />}>
        <Receipt params={params} />
      </Suspense>
    </div>
  );
}

async function Receipt({ params }: { params: PageProps<"/earnings/receipt/[id]">["params"] }) {
  const teacher = await getCurrentTeacher("/dashboard");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  // RLS: a teacher only sees payments for their own classes.
  const supabase = await createClient();
  const [{ data: p }, { data: payout }] = await Promise.all([
    supabase.from("payments").select("*").eq("id", id).eq("teacher_id", teacher.id).eq("status", "success").maybeSingle(),
    supabase.from("teacher_payout_accounts").select("bank_name, account_last4").eq("teacher_id", teacher.id).maybeSingle(),
  ]);
  if (!p || !p.paid_at) notFound();

  const rows: [string, string, boolean?][] = [
    ["Learner paid", nairaFromKobo(p.amount_kobo), true],
    ["Paystack fee", `− ${nairaFromKobo(p.paystack_fee_kobo)}`],
    p.trial ? ["Vikidemy (free month)", "No fee"] : [`Vikidemy (${VIKIDEMY_PERCENT}%)`, `− ${nairaFromKobo(p.vikidemy_fee_kobo)}`],
  ];
  const meta: [string, string][] = [
    ["Date paid", longDate(p.paid_at)],
    ["Teacher", teacher.full_name ?? teacher.email],
    ["Learner", p.student_name],
    ["Paid by", p.payer_name ?? p.payer_email],
    ["Bundle", `${p.credits} class credits${p.discount_percent ? ` (${p.discount_percent}% bundle discount)` : ""}`],
    ...(p.subjects?.length ? ([["Classes for", p.subjects.join(", ")]] as [string, string][]) : []),
    ["Payment method", p.channel ? `${p.channel[0].toUpperCase()}${p.channel.slice(1).replace(/_/g, " ")} via Paystack` : "Paystack"],
    ["Reference", p.reference],
    ["Payout", `${payout ? `${payout.bank_name} ••••${payout.account_last4}, ` : ""}expected ${weekdayDayMonth(expectedPayoutDay(p.paid_at))}`],
  ];

  return (
    <main className="mx-auto box-border flex max-w-[720px] flex-col gap-6 px-6 py-10 max-sm:px-4 print:max-w-none print:p-0">
      <div className="flex justify-end print:hidden">
        <PrintButton />
      </div>
      <article className="flex flex-col gap-7 rounded-3xl bg-white p-[clamp(24px,4vw,44px)] print:rounded-none print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
          <BrandLogo />
          <div className="text-right">
            <h1 className="m-0 text-2xl font-semibold">Payment receipt</h1>
            <p className="m-0 text-sm text-muted">Earnings statement for the teacher</p>
          </div>
        </header>

        <dl className="m-0 grid grid-cols-[minmax(120px,auto)_1fr] gap-x-6 gap-y-2.5 text-[15px] max-sm:grid-cols-1 max-sm:gap-y-1">
          {meta.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted max-sm:mt-2">{k}</dt>
              <dd className="m-0 font-medium break-words">{v}</dd>
            </div>
          ))}
        </dl>

        <dl className="m-0 flex flex-col gap-3 rounded-2xl bg-surface p-5 text-[15px] print:border print:border-line print:bg-white">
          {rows.map(([k, v, strong]) => (
            <div key={k} className={`flex justify-between gap-3 ${strong ? "font-semibold" : "text-muted"}`}>
              <dt>{k}</dt>
              <dd className="m-0 tabular-nums">{v}</dd>
            </div>
          ))}
          <div className="mt-1 flex items-end justify-between gap-3 border-t border-line pt-3">
            <dt className="font-semibold">You receive</dt>
            <dd className="m-0 text-[28px] leading-none font-bold text-brand tabular-nums">
              {nairaFromKobo(teacherReceivesKobo(p))}
            </dd>
          </div>
        </dl>

        <p className="m-0 text-[13px] leading-[1.6] text-muted">
          Payments are processed by Paystack and split automatically: the teacher&apos;s share is settled directly to the
          teacher&apos;s bank account. Vikidemy never holds the teacher&apos;s money. Vikidemy Hub · Lagos, Nigeria ·
          teachers.vikidemyhub.com
        </p>
      </article>
    </main>
  );
}
