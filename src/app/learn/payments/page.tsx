import { redirect } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { DownloadIcon, WarningIcon } from "@/components/dashboard/nav-icons";
import { subjectLine } from "@/lib/bookings";
import { getLearnerContext, possessive } from "@/lib/learner-context";
import { isRunningLow, ledgerLines, type LedgerEntry } from "@/lib/learner-rules";
import { methodLabel } from "@/lib/payment-method";
import { nairaFromKobo } from "@/lib/pricing";
import { createClient } from "@/lib/supabase/server";
import { LearnerShell } from "../shell";
import { LearnerAvatar } from "../learner-switcher";
import { MoveClassesButton } from "./move-classes";
import LearnerPaymentsLoading from "./loading";

export const metadata = { title: "Payments — Vikidemy Teachers" };

export default function PaymentsPage() {
  return (
    <Suspense fallback={<LearnerPaymentsLoading />}>
      <Payments />
    </Suspense>
  );
}

const card = "box-border flex flex-col gap-4 rounded-3xl bg-white p-[clamp(18px,2.4vw,28px)]";

async function Payments() {
  const ctx = await getLearnerContext();
  // Payments and booking are the parent's; a child signed in as themselves goes home.
  if (ctx.viewer === "child") redirect("/learn");
  const { learner, students, selected, zone } = ctx;
  const supabase = await createClient();
  const [{ data: payments }, { data: ledger }] = await Promise.all([
    supabase.from("payments").select("*").eq("learner_id", learner.id).eq("status", "success").order("paid_at", { ascending: false }).limit(100),
    selected?.balance
      ? supabase.from("credit_ledger").select("*").eq("student_id", selected.id).eq("teacher_id", selected.balance.teacher_id).order("created_at").limit(500)
      : Promise.resolve({ data: [] }),
  ]);

  // Class times for the ledger's booked / cancelled lines.
  const bookingIds = [...new Set((ledger ?? []).flatMap((l) => l.booking_ids))];
  const { data: ledgerBookings } = bookingIds.length ? await supabase.from("bookings").select("id, starts_at").in("id", bookingIds) : { data: [] };
  const startOf = new Map((ledgerBookings ?? []).map((b) => [b.id, b.starts_at]));
  const nameOf = new Map(students.map((s) => [s.id, s.first_name]));
  const fmt = (o: Intl.DateTimeFormatOptions) => (iso: string) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: zone }).format(new Date(iso));
  const lines = ledgerLines(
    (ledger ?? []).map(
      (l): LedgerEntry => ({
        id: l.id,
        createdAt: l.created_at,
        change: l.change,
        reason: l.reason,
        classTimes: l.booking_ids.map((id) => startOf.get(id)).filter((x): x is string => Boolean(x)).sort(),
        otherName: l.other_student_id ? (nameOf.get(l.other_student_id) ?? null) : null,
        note: l.note,
        teacherFirst: selected?.teacher?.firstName ?? "Your teacher",
      }),
    ),
    fmt({ weekday: "short", day: "numeric", month: "short" }),
    fmt({ day: "numeric", month: "short" }),
  );

  const withBundles = students.filter((s) => s.balance);
  const teacherNames = [...new Set(withBundles.map((s) => s.teacher?.fullName).filter(Boolean))];
  const lastBought = (studentId: string) => (payments ?? []).find((p) => p.student_id === studentId);

  return (
    <LearnerShell ctx={ctx} current="payments">
      <main className="mx-auto box-border flex max-w-[1240px] flex-col gap-5 px-6 py-8 max-sm:px-4 max-sm:py-5">
        <header>
          <h1 className="m-0 text-[clamp(26px,3.4vw,32px)] font-medium tracking-[-0.02em]">Payments and class credits</h1>
          <p className="m-0 text-[15px] text-muted">
            Everything you&apos;ve bought{teacherNames.length === 1 ? ` from ${teacherNames[0]}` : ""}, for each {students.length > 1 ? "child" : "learner"}.
          </p>
        </header>

        <section aria-labelledby="bundles-heading" className={card}>
          <h2 id="bundles-heading" className="m-0 text-xl font-semibold">
            Class credits
          </h2>
          {withBundles.length === 0 ? (
            <p className="m-0 text-[15px] text-muted">No class credits bought yet.</p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] gap-4">
              {withBundles.map((s) => {
                const idx = students.findIndex((x) => x.id === s.id);
                const t = s.teacher;
                const bought = lastBought(s.id);
                const subject = s.subject || subjectLine(bought?.subjects ?? []);
                const total = s.used + s.booked + s.creditsLeft;
                const others = students.filter((o) => o.id !== s.id).map((o) => ({ id: o.id, name: o.first_name, creditsLeft: o.balance?.teacher_id === t?.id ? o.creditsLeft : 0 }));
                return (
                  <article key={s.id} className="flex flex-col gap-4 rounded-2xl border border-line p-5">
                    <div className="flex items-center gap-3">
                      <LearnerAvatar name={s.first_name} index={idx} size={44} />
                      <div className="min-w-0">
                        <h3 className="m-0 text-lg font-semibold">
                          {s.first_name}
                          {bought ? ` · ${bought.credits}-credit bundle` : ""}
                        </h3>
                        <p className="m-0 truncate text-sm text-muted">
                          {[subject, t ? `with ${t.firstName}` : "", bought?.paid_at ? `bought ${fmt({ day: "numeric", month: "short" })(bought.paid_at)}` : ""].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </div>
                    <div aria-hidden="true" className="flex h-2 gap-1 overflow-hidden rounded-full">
                      {s.used > 0 && <div className="h-full rounded-full bg-[#98A2B3]" style={{ flex: s.used }} />}
                      {s.booked > 0 && <div className="h-full rounded-full bg-brand" style={{ flex: s.booked }} />}
                      {s.creditsLeft > 0 && <div className="h-full rounded-full bg-[var(--accent-soft)]" style={{ flex: s.creditsLeft }} />}
                      {total === 0 && <div className="h-full flex-1 rounded-full bg-line" />}
                    </div>
                    <dl className="m-0 grid grid-cols-3 gap-2">
                      {[
                        ["Used", s.used, "bg-[#98A2B3]"],
                        ["Booked", s.booked, "bg-brand"],
                        ["Left", s.creditsLeft, "bg-[var(--accent-soft)]"],
                      ].map(([label, n, dot]) => (
                        <div key={label as string}>
                          <dt className="flex items-center gap-1.5 text-sm text-muted">
                            <span aria-hidden="true" className={`size-2.5 rounded-[3px] ${dot}`} />
                            {label}
                          </dt>
                          <dd className="m-0 text-xl font-semibold tabular-nums">{n}</dd>
                        </div>
                      ))}
                    </dl>
                    {isRunningLow(s.creditsLeft) && (
                      <p className="m-0 flex items-center gap-2.5 rounded-xl bg-warn-tint px-3.5 py-2.5 text-sm text-[#93370D]">
                        <WarningIcon size={18} />
                        {s.creditsLeft === 0
                          ? `No class credits left. Buy more class credits so ${s.is_self ? "you don't" : `${s.first_name} doesn't`} miss a week.`
                          : `${s.creditsLeft} ${s.creditsLeft === 1 ? "class credit" : "class credits"} left. Buy more class credits so ${s.is_self ? "you don't" : `${s.first_name} doesn't`} miss a week.`}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2.5">
                      {t && s.creditsLeft > 0 && (
                        <Link href={`/learn/book/${s.id}/${t.id}`} className="inline-flex min-h-12 items-center rounded-[12px] bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark">
                          Book classes
                        </Link>
                      )}
                      {isRunningLow(s.creditsLeft) && t?.slug && t.isPublic && (
                        <Link
                          href={`/t/${t.slug}/buy`}
                          className={`inline-flex min-h-12 items-center rounded-[12px] px-5 text-[15px] font-semibold ${
                            s.creditsLeft > 0 ? "border border-line-strong bg-white text-ink hover:border-ink" : "bg-brand text-white hover:bg-brand-dark"
                          }`}
                        >
                          Buy more class credits
                        </Link>
                      )}
                      {t && s.creditsLeft > 0 && others.length > 0 && (
                        <MoveClassesButton from={{ id: s.id, name: s.first_name, creditsLeft: s.creditsLeft }} others={others} teacherId={t.id} teacherFirst={t.firstName} />
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <div className="flex flex-wrap items-start gap-5">
          <section aria-labelledby="payments-heading" className={`${card} min-w-0 flex-[999_1_620px]`}>
            <h2 id="payments-heading" className="m-0 text-xl font-semibold">
              Payments
            </h2>
            {(payments ?? []).length === 0 ? (
              <p className="m-0 text-[15px] text-muted">No payments yet.</p>
            ) : (
              <div className="-mx-1 overflow-x-auto px-1">
                <table className="w-full min-w-[720px] border-collapse text-[15px]">
                  <thead>
                    <tr className="text-left text-[13px] text-muted">
                      {["Date", "For", "Bundle", "Paid", "Method", "Reference", ""].map((h, i) => (
                        <th key={i} scope="col" className="px-2.5 pb-3 font-semibold">
                          {h || <span className="sr-only">Receipt</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(payments ?? []).map((p) => (
                      <tr key={p.id} className="border-t border-line align-middle">
                        <td className="px-2.5 py-3.5 whitespace-nowrap">{fmt({ day: "numeric", month: "short", year: "numeric" })(p.paid_at ?? p.created_at)}</td>
                        <td className="px-2.5 py-3.5">{p.student_name}</td>
                        <td className="px-2.5 py-3.5">
                          {p.credits} credits{p.subjects?.length ? ` · ${subjectLine(p.subjects)}` : ""}
                        </td>
                        <td className="px-2.5 py-3.5 font-semibold whitespace-nowrap tabular-nums">{nairaFromKobo(p.amount_kobo)}</td>
                        <td className="px-2.5 py-3.5 whitespace-nowrap">{methodLabel(p.channel, p.card_last4) || "Paystack"}</td>
                        <td className="max-w-[150px] px-2.5 py-3.5 text-[13px] break-all text-muted">{p.reference}</td>
                        <td className="px-2.5 py-3.5 text-right">
                          <a
                            href={`/learn/payments/receipt/${p.id}`}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-line-strong bg-white px-3 text-sm font-semibold whitespace-nowrap text-ink hover:border-ink"
                          >
                            <DownloadIcon size={16} />
                            Receipt
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="m-0 text-sm leading-[1.6] text-muted">
              All payments for class credits are final and non-refundable. Class credits never expire while {teacherNames.length === 1 ? `${withBundles[0]?.teacher?.firstName}'s` : "the teacher's"} account is
              open. Charged twice by mistake? Email us and we&apos;ll fix it through Paystack.{" "}
              <Link href="/terms#class-rules" className="font-semibold text-brand-dark underline underline-offset-2">
                Class rules
              </Link>
            </p>
          </section>

          {selected?.balance && (
            <section aria-labelledby="history-heading" className={`${card} min-w-0 flex-[1_1_360px]`}>
              <div>
                <h2 id="history-heading" className="m-0 text-xl font-semibold">
                  {possessive(selected)} class credit history
                </h2>
                <p className="mt-1 mb-0 text-sm text-muted">Every class credit added or used, so the numbers always add up.</p>
              </div>
              {lines.length === 0 ? (
                <p className="m-0 text-[15px] text-muted">Nothing yet.</p>
              ) : (
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-[13px] text-muted">
                      <th scope="col" className="pb-2.5 font-semibold">Date</th>
                      <th scope="col" className="pb-2.5 font-semibold">What happened</th>
                      <th scope="col" className="pb-2.5 text-right font-semibold">Change</th>
                      <th scope="col" className="pb-2.5 text-right font-semibold">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.id} className="border-t border-line align-top">
                        <td className="py-3 pr-2 whitespace-nowrap text-muted">{fmt({ day: "numeric", month: "short" })(l.createdAt)}</td>
                        <td className="py-3 pr-2">{l.text}</td>
                        <td className={`py-3 text-right font-semibold tabular-nums ${l.change > 0 ? "text-[#067647]" : ""}`}>
                          {l.change > 0 ? `+${l.change}` : `−${Math.abs(l.change)}`}
                        </td>
                        <td className="py-3 text-right font-semibold tabular-nums">{l.balance}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
        </div>
      </main>
    </LearnerShell>
  );
}
