"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { FormAlert } from "@/components/auth/ui";
import { Avatar } from "@/components/avatar";
import { naira } from "@/lib/pricing";
import type { BundleSize } from "@/types/database";
import { startCheckout } from "./actions";

type Bundle = { classes: BundleSize; totalNgn: number; perClassNgn: number; savingNgn: number };
type StudentOption = { id: string; first_name: string; is_self: boolean };

export function BundlePicker({
  slug,
  teacher,
  bundles,
  students,
}: {
  slug: string;
  teacher: { fullName: string; firstName: string; photoUrl: string | null; subjects: string[] };
  bundles: Bundle[];
  students: StudentOption[];
}) {
  // "Most chosen": the middle bundle when there are three, else the 8-class one if offered.
  const popular = bundles.length === 3 ? bundles[1].classes : bundles.find((b) => b.classes === 8)?.classes;
  const [selected, setSelected] = useState<BundleSize>(popular ?? bundles[0].classes);
  const [studentId, setStudentId] = useState(students[0]?.id ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const bundle = bundles.find((b) => b.classes === selected) ?? bundles[0];
  const student = students.find((s) => s.id === studentId);
  const forWhom = student ? (student.is_self ? "your" : `${student.first_name}'s`) : "your";
  const title = `Choose ${forWhom} classes with ${teacher.firstName}`;

  function pay() {
    setError("");
    if (!student) {
      setError("Please choose who the classes are for.");
      return;
    }
    start(async () => {
      const res = await startCheckout(slug, student.id, bundle.classes).catch(() => ({
        error: "We couldn't start the payment. Check your connection and try again.",
      }));
      // On success the server redirects to Paystack, so we only get here on an error.
      if (res?.error) setError(res.error);
    });
  }

  return (
    <main className="mx-auto box-border flex max-w-[1200px] flex-wrap items-start gap-7 px-6 py-10 max-sm:px-4 max-sm:py-7">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="m-0 text-[clamp(26px,3.6vw,34px)] font-medium tracking-[-0.02em]">{title}</h1>
          <p className="m-0 text-base text-muted">
            Each class is 60 minutes, live in the browser. Book times that suit you after paying.
          </p>
        </div>

        {students.length > 1 && (
          <div className="flex flex-col gap-2">
            <p id="for-label" className="m-0 text-sm font-semibold">
              Who are these classes for?
            </p>
            <div role="radiogroup" aria-labelledby="for-label" className="flex flex-wrap gap-2">
              {students.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={s.id === studentId}
                  onClick={() => setStudentId(s.id)}
                  className={`min-h-11 cursor-pointer rounded-full border px-4 text-[15px] ${
                    s.id === studentId ? "border-brand bg-sky-tint font-semibold text-brand-dark" : "border-line-strong bg-white font-medium"
                  }`}
                >
                  {s.is_self ? `${s.first_name} (me)` : s.first_name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div role="radiogroup" aria-label="Bundle" className="flex flex-col gap-3">
          {bundles.map((b) => {
            const on = b.classes === selected;
            return (
              <button
                key={b.classes}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setSelected(b.classes)}
                className={`flex cursor-pointer items-center gap-4 rounded-2xl border bg-white px-5 py-4 text-left text-ink ${
                  on ? "border-brand shadow-[0_0_0_1px_var(--color-brand),0_8px_24px_rgba(17,128,159,0.12)]" : "border-line hover:border-line-strong"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`box-border flex size-[22px] flex-none items-center justify-center rounded-full border-2 ${
                    on ? "border-brand" : "border-line-strong"
                  }`}
                >
                  {on && <span className="size-2.5 rounded-full bg-brand" />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                    {b.classes} classes
                    {b.classes === popular && (
                      <span className="rounded-full bg-sky px-2.5 py-0.5 text-xs font-semibold text-ink">Most chosen</span>
                    )}
                  </span>
                  <span className="text-sm text-muted">
                    {naira(b.perClassNgn)} per class{b.savingNgn > 0 ? ` · you save ${naira(b.savingNgn)}` : ""}
                  </span>
                </span>
                <span className="flex-none text-[clamp(18px,2.4vw,22px)] font-semibold tabular-nums">{naira(b.totalNgn)}</span>
              </button>
            );
          })}
        </div>

        <p className="m-0 flex items-start gap-3 rounded-2xl bg-white px-5 py-4 text-[15px] leading-[1.55] text-ink">
          <span aria-hidden="true" className="mt-0.5 flex size-[18px] flex-none items-center justify-center rounded-full border-[1.5px] border-brand text-[11px] font-bold text-brand">
            i
          </span>
          <span>
            Your classes don&apos;t expire. Cancel 24 hours or more before a class and it goes back into your bundle. From 1 to 24
            hours before, you can reschedule. Missed classes count as used.
          </span>
        </p>
      </div>

      <aside className="sticky top-6 flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-3xl bg-white p-6 shadow-[0_12px_32px_rgba(16,24,40,0.06)] max-[960px]:static">
        <h2 className="m-0 text-xl font-semibold">Summary</h2>
        <div className="flex items-center gap-3 border-b border-line pb-4">
          <Avatar url={teacher.photoUrl} name={teacher.fullName} size={48} />
          <div className="min-w-0">
            <p className="m-0 truncate font-semibold">{teacher.fullName}</p>
            <p className="m-0 truncate text-sm text-muted">
              {[teacher.subjects.slice(0, 2).join(" and "), student && !student.is_self ? `for ${student.first_name}` : ""]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <dl className="m-0 flex flex-col gap-2 border-b border-line pb-4 text-[15px]">
          <div className="flex justify-between gap-3">
            <dt>
              {bundle.classes} classes × {naira(bundle.perClassNgn)}
            </dt>
            <dd className="m-0 tabular-nums">{naira(bundle.totalNgn)}</dd>
          </div>
          {bundle.savingNgn > 0 && (
            <div className="flex justify-between gap-3 text-brand-dark">
              <dt>Bundle saving included</dt>
              <dd className="m-0 tabular-nums">{naira(bundle.savingNgn)}</dd>
            </div>
          )}
        </dl>
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-semibold">Total</span>
          <span className="text-[clamp(26px,3.4vw,32px)] font-bold tabular-nums">{naira(bundle.totalNgn)}</span>
        </div>
        {error && <FormAlert error={error} />}
        <button
          type="button"
          onClick={pay}
          disabled={pending}
          className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border-0 bg-brand px-5 text-base font-semibold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          {pending ? "Opening Paystack…" : `Pay ${naira(bundle.totalNgn)}`}
        </button>
        <p className="m-0 text-center text-[13px] leading-[1.5] text-muted">
          You&apos;ll pay on Paystack&apos;s secure page by card, bank transfer or USSD.
        </p>
        <Link href={`/t/${slug}`} className="text-center text-sm font-semibold text-brand-dark underline-offset-2 hover:underline">
          Back to {teacher.firstName}&apos;s page
        </Link>
      </aside>
    </main>
  );
}
