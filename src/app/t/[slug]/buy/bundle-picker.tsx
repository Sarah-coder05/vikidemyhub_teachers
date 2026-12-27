"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormAlert } from "@/components/auth/ui";
import { Avatar } from "@/components/avatar";
import { AddChip, Chip, toggle } from "@/components/chips";
import { MAX_BUNDLE_SUBJECTS, SUBJECT_GROUPS } from "@/lib/learner-options";
import { naira } from "@/lib/pricing";
import type { BundleSize } from "@/types/database";
import { startCheckout } from "./actions";
import { ButtonSpinner } from "@/components/loading";

/** `held`: shown but can't be bought yet, e.g. "Available after Ada's first month". */
type Bundle = { credits: BundleSize; totalNgn: number; perClassNgn: number; savingNgn: number; held: string | null };
type StudentOption = { id: string; first_name: string; is_self: boolean };

export function BundlePicker({
  slug,
  teacher,
  bundles,
  students,
  houseRulesVersion,
}: {
  slug: string;
  teacher: { fullName: string; firstName: string; photoUrl: string | null; subjects: string[] };
  /** Fingerprint of the house rules shown on the teacher's page; null if they have none. */
  houseRulesVersion: string | null;
  bundles: Bundle[];
  students: StudentOption[];
}) {
  const router = useRouter();
  // "Most chosen": the middle bundle when there are three, else the 8-class credit one if offered.
  const popular = bundles.length === 3 ? bundles[1].credits : bundles.find((b) => b.credits === 8)?.credits;
  const buyable = bundles.filter((b) => !b.held);
  const [selected, setSelected] = useState<BundleSize>(
    buyable.some((b) => b.credits === popular) ? (popular as BundleSize) : (buyable.at(-1) ?? bundles[0]).credits,
  );
  const [studentId, setStudentId] = useState(students[0]?.id ?? "");
  // What the classes are for. With a one-subject teacher, that subject is picked already.
  const [subjects, setSubjects] = useState<string[]>(teacher.subjects.length === 1 ? [...teacher.subjects] : []);
  const [showAll, setShowAll] = useState(false);
  const [subjectError, setSubjectError] = useState(false);
  const [error, setError] = useState("");
  const [ack, setAck] = useState(false);
  const [pending, start] = useTransition();

  const bundle = bundles.find((b) => b.credits === selected) ?? bundles[0];
  const student = students.find((s) => s.id === studentId);
  const forWhom = student ? (student.is_self ? "your" : `${student.first_name}'s`) : "your";
  const title = `Buy class credits for ${forWhom} classes with ${teacher.firstName}`;

  function pick(v: string) {
    setSubjectError(false);
    setError("");
    setSubjects((list) => (list.includes(v) || list.length < MAX_BUNDLE_SUBJECTS ? toggle(list, v) : list));
  }
  const custom = subjects.filter((v) => !teacher.subjects.includes(v) && !SUBJECT_GROUPS.some((g) => g.options.includes(v)));

  function pay() {
    setError("");
    if (!student) {
      setError("Please choose who the classes are for.");
      return;
    }
    if (!subjects.length) {
      setSubjectError(true);
      setError("Please choose what the classes are for.");
      document.getElementById("subjects")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!ack) {
      setError("Please tick the box to confirm you understand payments are non-refundable.");
      return;
    }
    start(async () => {
      const res = await startCheckout(slug, student.id, bundle.credits, subjects, ack, houseRulesVersion).catch(() => ({
        error: "We couldn't start the payment. Check your connection and try again.",
        rulesChanged: false,
      }));
      // On success the server redirects to Paystack, so we only get here on an error.
      if (res?.error) setError(res.error);
      // The teacher changed their house rules: show the new ones and ask again.
      if (res && "rulesChanged" in res && res.rulesChanged) {
        setAck(false);
        router.refresh();
      }
    });
  }

  return (
    <main className="mx-auto box-border flex max-w-[1200px] flex-wrap items-start gap-7 px-6 py-10 max-sm:px-4 max-sm:py-7">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="m-0 text-[clamp(26px,3.6vw,34px)] font-medium tracking-[-0.02em]">{title}</h1>
          <p className="m-0 text-base text-muted">
            1 class credit = 1 hour of class, live in the browser. Book times that suit you after paying.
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

        <fieldset
          id="subjects"
          className={`m-0 flex flex-col gap-3.5 rounded-2xl border bg-white p-5 ${subjectError ? "border-[#F79009]" : "border-line"}`}
        >
          <legend className="sr-only">What are these classes for?</legend>
          <div>
            <p aria-hidden="true" className="m-0 text-lg font-semibold">
              What are these classes for?
            </p>
            <p className="mt-0.5 mb-0 text-sm text-muted">
              Pick up to {MAX_BUNDLE_SUBJECTS}, so {teacher.firstName} can plan the first class.
              {subjects.length > 0 && <span className="font-semibold text-ink"> {subjects.length} chosen.</span>}
            </p>
          </div>

          {teacher.subjects.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="m-0 text-[13px] font-semibold tracking-[0.04em] text-muted uppercase">{teacher.firstName} teaches</p>
              <div className="flex flex-wrap gap-2">
                {teacher.subjects.map((v) => (
                  <Chip key={v} label={v} on={subjects.includes(v)} onToggle={() => pick(v)} />
                ))}
              </div>
            </div>
          )}

          {custom.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {custom.map((v) => (
                <Chip key={v} label={v} on onToggle={() => pick(v)} />
              ))}
            </div>
          )}

          {showAll ? (
            SUBJECT_GROUPS.map((g) => {
              const options = g.options.filter((o) => !teacher.subjects.includes(o));
              return (
                <div key={g.label} className="flex flex-col gap-2">
                  <p className="m-0 text-[13px] font-semibold tracking-[0.04em] text-muted uppercase">{g.label}</p>
                  <div className="flex flex-wrap gap-2">
                    {options.map((v) => (
                      <Chip key={v} label={v} on={subjects.includes(v)} onToggle={() => pick(v)} />
                    ))}
                    {g.label === "Exams" && <AddChip onAdd={pick} placeholder="Something else" />}
                  </div>
                </div>
              );
            })
          ) : (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="cursor-pointer self-start border-0 bg-transparent p-0 text-[15px] font-semibold text-brand-dark underline underline-offset-2"
            >
              {teacher.subjects.length ? "Something else? See all subjects, languages and exams" : "See subjects, languages and exams"}
            </button>
          )}
          {subjects.length >= MAX_BUNDLE_SUBJECTS && (
            <p className="m-0 text-[13px] text-muted">That&apos;s the most you can pick. Tap one to remove it.</p>
          )}
        </fieldset>

        <div role="radiogroup" aria-label="Bundle" className="flex flex-col gap-3">
          {bundles.map((b) => {
            const on = b.credits === selected && !b.held;
            return (
              <button
                key={b.credits}
                type="button"
                role="radio"
                aria-checked={on}
                aria-disabled={b.held ? true : undefined}
                disabled={Boolean(b.held)}
                onClick={() => setSelected(b.credits)}
                className={`flex items-center gap-4 rounded-2xl border bg-white px-5 py-4 text-left text-ink ${
                  b.held
                    ? "cursor-not-allowed border-dashed border-line opacity-70"
                    : on
                      ? "cursor-pointer border-brand shadow-[0_0_0_1px_var(--color-brand),0_8px_24px_rgba(17,128,159,0.12)]"
                      : "cursor-pointer border-line hover:border-line-strong"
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
                    {b.credits} class credits
                    {b.held && <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted">{b.held}</span>}
                    {b.credits === popular && !b.held && (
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
            Class credits never expire while {teacher.firstName}&apos;s account is open, and you can move unused class credits to another child on
            your account. Cancel a class 24 hours or more before and you get the class credit back. From 1 to 24 hours before, you can
            reschedule. Missed classes still use the class credit.{" "}
            <Link href="/terms#class-rules" target="_blank" className="font-semibold text-brand-dark underline underline-offset-2">
              Read the class rules
            </Link>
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
              {bundle.credits} credits × {naira(bundle.perClassNgn)}
            </dt>
            <dd className="m-0 tabular-nums">{naira(bundle.totalNgn)}</dd>
          </div>
          {subjects.length > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted">For</dt>
              <dd className="m-0 text-right">{subjects.join(", ")}</dd>
            </div>
          )}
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
        <p className="m-0 flex gap-2.5 rounded-xl bg-[#FFFAEB] px-3.5 py-3 text-sm leading-[1.5]">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#B54708" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-px flex-none">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4" />
            <path d="M12 16h.01" />
          </svg>
          <span>
            <strong>All payments for class credits are final and non-refundable.</strong> There are no cash refunds, but your class credits never
            expire.
          </span>
        </p>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm leading-[1.5]">
          <input
            type="checkbox"
            checked={ack}
            onChange={(e) => {
              setAck(e.target.checked);
              setError("");
            }}
            className="mt-0.5 size-5 flex-none accent-brand"
          />
          <span>
            I understand this payment is non-refundable, and I agree to the{" "}
            <Link href="/terms#class-rules" target="_blank" className="font-semibold text-brand-dark underline underline-offset-2">
              class rules
            </Link>
            {houseRulesVersion ? (
              <>
                {" "}
                and{" "}
                <Link
                  href={`/t/${slug}#house-rules`}
                  target="_blank"
                  className="font-semibold text-brand-dark underline underline-offset-2"
                >
                  {teacher.firstName}&apos;s house rules
                </Link>
              </>
            ) : null}
            .
          </span>
        </label>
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
          <ButtonSpinner pending={pending} pendingLabel="Opening Paystack…">
            {`Pay ${naira(bundle.totalNgn)}`}
          </ButtonSpinner>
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
