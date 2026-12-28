import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getLearnerContext } from "@/lib/learner-context";
import { settlePayment } from "@/lib/payments";
import { nairaFromKobo } from "@/lib/pricing";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { LearnerShell } from "../shell";
import { ConfirmingPayment } from "./refresh-soon";
import PaidLoading from "./loading";

export const metadata = { title: "Payment — Vikidemy Teachers", robots: { index: false } };

/** Where Paystack sends the learner back after paying (it adds ?reference=...). */
export default function PaidPage({ searchParams }: PageProps<"/learn/paid">) {
  return (
    <Suspense fallback={<PaidLoading />}>
      <Paid searchParams={searchParams} />
    </Suspense>
  );
}

async function Paid({ searchParams }: { searchParams: PageProps<"/learn/paid">["searchParams"] }) {
  // Per-person page: render at request time so the clock and session reads never run while prerendering.
  await connection();
  const ctx = await getLearnerContext();
  // Payments and booking are the parent's; a child signed in as themselves goes home.
  if (ctx.viewer === "child") redirect("/learn");
  const sp = await searchParams;
  const reference = String(sp.reference ?? sp.trxref ?? "").slice(0, 100);

  // RLS: only this learner's own payment is found.
  const supabase = await createClient();
  const { data: payment } = reference
    ? await supabase.from("payments").select("*").eq("reference", reference).maybeSingle()
    : { data: null };

  let status = payment?.status ?? null;
  if (payment) status = (await settlePayment(payment.reference).catch(() => null)) ?? payment.status;

  // Paid: straight on to picking class times.
  if (payment && status === "success" && payment.student_id && payment.teacher_id) {
    redirect(`/learn/book/${payment.student_id}/${payment.teacher_id}?paid=${encodeURIComponent(payment.reference)}`);
  }

  const { data: teacher } = payment?.teacher_id
    ? await createAdminClient().from("teachers").select("full_name, public_slug").eq("id", payment.teacher_id).maybeSingle()
    : { data: null };
  const teacherName = teacher?.full_name ?? "your teacher";

  const pending = Boolean(payment && status === "pending");
  let icon = "…";
  let title = "We're confirming your payment";
  let body = "This usually takes a few seconds. You can leave this page; your class credits will appear on your dashboard once Paystack confirms.";
  let tone = "bg-sky-tint text-brand";
  if (!payment) {
    title = "We couldn't find that payment";
    body = "If you were charged, it will show on your dashboard shortly.";
    icon = "?";
    tone = "bg-surface text-muted";
  } else if (status === "success") {
    icon = "✓";
    title = "Payment received";
    body = `${payment.student_name} now has ${payment.credits} more class credits for classes with ${teacherName}.`;
    tone = "bg-[#ECFDF3] text-[#067647]";
  } else if (status === "failed" || status === "abandoned") {
    icon = "!";
    title = "The payment didn't go through";
    body = "You haven't been charged. You can try again.";
    tone = "bg-warn-tint text-[#B54708]";
  }

  return (
    <LearnerShell ctx={ctx} current="payments">
      <main className="mx-auto box-border flex max-w-[560px] flex-col items-center gap-4 px-6 py-16 text-center max-sm:px-4">
        {pending ? (
          <ConfirmingPayment />
        ) : (
          <span aria-hidden="true" className={`flex size-16 items-center justify-center rounded-full text-3xl font-bold ${tone}`}>
            {icon}
          </span>
        )}
        <h1 role={pending ? undefined : "status"} className="m-0 text-[28px] font-medium tracking-[-0.02em]">
          {title}
        </h1>
        <p className="m-0 text-base text-muted">{body}</p>
        {payment && (
          <p className="m-0 text-[15px]">
            {payment.credits} credits · {nairaFromKobo(payment.amount_kobo)}
          </p>
        )}
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Link
            href="/learn"
            className="inline-flex min-h-12 items-center rounded-[12px] bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark"
          >
            Go to my classes
          </Link>
          {(status === "failed" || status === "abandoned") && teacher?.public_slug && (
            <Link
              href={`/t/${teacher.public_slug}/buy`}
              className="inline-flex min-h-12 items-center rounded-[12px] border border-line-strong bg-white px-5 text-[15px] font-semibold text-ink"
            >
              Try again
            </Link>
          )}
        </div>
      </main>
    </LearnerShell>
  );
}
