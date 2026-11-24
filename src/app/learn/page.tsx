import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { subjectLine } from "@/lib/bookings";
import { getLearnerContext, possessive } from "@/lib/learner-context";
import { isRunningLow } from "@/lib/learner-rules";
import { settleLearnerPayments } from "@/lib/payments";
import { clock, utcToZoned } from "@/lib/slots";
import { createClient } from "@/lib/supabase/server";
import { LearnerShell } from "./shell";
import LearnerHomeLoading from "./loading";

export const metadata = { title: "Your classes — Vikidemy Teachers" };

export default function LearnPage() {
  return (
    <Suspense fallback={<LearnerHomeLoading />}>
      <Home />
    </Suspense>
  );
}

const card = "box-border flex flex-col gap-4 rounded-3xl bg-white p-[clamp(18px,3vw,26px)]";
const JOIN_OPENS_MIN = 10;

async function Home() {
  const first = await getLearnerContext();
  // Catch payments where the learner closed Paystack's page before coming back.
  const settled = await settleLearnerPayments(first.learner.id).then(() => true).catch(() => false);
  const ctx = settled ? await getLearnerContext() : first;
  const { learner, selected: s, zone, now } = ctx;
  const firstName = learner.full_name?.split(" ")[0] ?? "there";

  if (!s) {
    return (
      <LearnerShell ctx={ctx} current="home">
        <main className="mx-auto box-border flex max-w-[1120px] flex-col gap-5 px-6 py-8 max-sm:px-4">
          <h1 className="m-0 text-[clamp(26px,3.6vw,32px)] font-medium tracking-[-0.02em]">Hi {firstName}</h1>
          <section className={card}>
            <p className="m-0 text-[15px] text-muted">Add a learner in your account settings to get started.</p>
            <Link href="/learn/settings#learners" className="self-start font-semibold text-brand-dark underline">
              Add a child
            </Link>
          </section>
        </main>
      </LearnerShell>
    );
  }

  const supabase = await createClient();
  const teacher = s.teacher;
  const [{ data: upcoming }, { data: payment }] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, starts_at, ends_at")
      .eq("student_id", s.id)
      .eq("status", "booked")
      .gt("ends_at", now.toISOString())
      .order("starts_at")
      .limit(3),
    teacher
      ? supabase.from("payments").select("subjects").eq("student_id", s.id).eq("teacher_id", teacher.id).eq("status", "success").order("paid_at", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const subject = s.subject || subjectLine(payment?.subjects ?? []) || "Class";
  const next = upcoming?.[0] ?? null;
  const later = (upcoming ?? []).slice(next ? 1 : 0, next ? 3 : 2);
  const today = utcToZoned(now, zone).date;
  const dayLabel = (iso: string) => {
    const d = utcToZoned(new Date(iso), zone).date;
    if (d === today) return "Today";
    return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: zone }).format(new Date(iso));
  };
  const total = s.creditsLeft + s.booked;
  const bookHref = teacher ? `/learn/book/${s.id}/${teacher.id}` : null;
  const buyHref = teacher?.slug && teacher.isPublic ? `/t/${teacher.slug}/buy` : null;

  return (
    <LearnerShell ctx={ctx} current="home">
      <main className="mx-auto box-border flex max-w-[1120px] flex-col gap-4 px-6 py-8 max-sm:px-4 max-sm:py-5">
        <h1 className="m-0 text-[clamp(26px,3.6vw,32px)] font-medium tracking-[-0.02em]">Hi {firstName}</h1>

        <div className="flex flex-wrap items-start gap-4">
          <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-4">
            {/* Next class */}
            {next ? (
              <section aria-label="Next class" className="flex flex-col gap-4 rounded-3xl bg-ink p-[clamp(18px,3vw,26px)] text-white">
                <div className="flex items-center gap-3.5">
                  {teacher && (
                    <span className="rounded-full ring-2 ring-[#1FA5C9]">
                      <Avatar url={teacher.photoUrl} name={teacher.fullName} size={52} />
                    </span>
                  )}
                  <div>
                    <p className="m-0 text-[13px] font-semibold tracking-[0.06em] text-sky-light uppercase">Next class · {dayLabel(next.starts_at)}</p>
                    <p className="m-0 text-xl font-semibold">
                      {subject} · {clock(next.starts_at, zone)}
                    </p>
                  </div>
                </div>
                {(() => {
                  const opensAt = new Date(Date.parse(next.starts_at) - JOIN_OPENS_MIN * 60_000);
                  return now >= opensAt ? (
                    <p className="m-0 rounded-[12px] bg-[#1FA5C9] px-4 py-3.5 text-center text-base font-semibold text-ink">
                      Class time! The online classroom is coming soon.
                    </p>
                  ) : (
                    <p className="m-0 rounded-[12px] bg-white/10 px-4 py-3.5 text-center text-base font-semibold">
                      Join opens at {clock(opensAt.toISOString(), zone)}
                      {dayLabel(next.starts_at) !== "Today" ? `, ${dayLabel(next.starts_at)}` : ""}
                    </p>
                  );
                })()}
              </section>
            ) : null}

            {/* Class credits */}
            <section aria-labelledby="bundle-heading" className={card}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="bundle-heading" className="m-0 text-base font-medium text-muted">
                  {possessive(s)} class credits{teacher ? ` with ${teacher.firstName}` : ""}
                </h2>
                <p className="m-0 text-[15px]">
                  <span className="text-[22px] font-semibold tabular-nums">{s.creditsLeft}</span> {s.creditsLeft === 1 ? "class credit" : "class credits"} left ·{" "}
                  <span className="font-semibold tabular-nums">{s.booked}</span> {s.booked === 1 ? "class" : "classes"} booked
                </p>
              </div>
              {s.balance ? (
                <>
                  <div aria-hidden="true" className="flex h-2 gap-1 overflow-hidden rounded-full">
                    {s.booked > 0 && <div className="h-full rounded-full bg-brand" style={{ flex: s.booked }} />}
                    {s.creditsLeft > 0 && <div className="h-full rounded-full bg-[#A5DDEE]" style={{ flex: s.creditsLeft }} />}
                    {total === 0 && <div className="h-full flex-1 rounded-full bg-line" />}
                  </div>
                  {isRunningLow(s.creditsLeft) && (
                    <p className="m-0 rounded-xl bg-warn-tint px-3.5 py-2.5 text-sm text-[#93370D]">
                      {s.creditsLeft === 0
                        ? `No class credits left. Buy more class credits so ${s.is_self ? "you don't" : `${s.first_name} doesn't`} miss a week.`
                        : `Running low: ${s.creditsLeft} ${s.creditsLeft === 1 ? "class credit" : "class credits"} left. Buy more class credits so ${s.is_self ? "you don't" : `${s.first_name} doesn't`} miss a week.`}
                    </p>
                  )}
                  {s.creditsLeft > 0 && bookHref && (
                    <Link href={bookHref} className="flex min-h-12 items-center justify-center rounded-[12px] bg-brand text-base font-semibold text-white hover:bg-brand-dark">
                      Book classes
                    </Link>
                  )}
                  {isRunningLow(s.creditsLeft) && buyHref && (
                    <Link
                      href={buyHref}
                      className={`flex min-h-12 items-center justify-center rounded-[12px] text-base font-semibold ${
                        s.creditsLeft > 0 ? "border border-line-strong bg-white text-ink hover:border-ink" : "bg-brand text-white hover:bg-brand-dark"
                      }`}
                    >
                      Buy more class credits
                    </Link>
                  )}
                </>
              ) : (
                <p className="m-0 text-[15px] text-muted">No class credits yet for {s.is_self ? "you" : s.first_name}.</p>
              )}
            </section>
          </div>

          <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
            <section aria-labelledby="coming-heading" className={card}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="coming-heading" className="m-0 text-lg font-semibold">
                  Coming up
                </h2>
                <Link href="/learn/classes" className="text-[15px] font-semibold text-brand-dark underline underline-offset-2">
                  See all
                </Link>
              </div>
              {later.length ? (
                <ul className="m-0 flex list-none flex-col p-0">
                  {later.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-3 border-t border-line py-3.5 first:border-t-0 first:pt-0">
                      <span className="text-[15px]">
                        <span className="font-semibold">{dayLabel(b.starts_at)}</span> · {clock(b.starts_at, zone)}
                      </span>
                      <span className="text-[15px] text-muted">{subject}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0 text-[15px] text-muted">{next ? "No other classes booked yet." : "No classes booked yet."}</p>
              )}
            </section>

            {teacher && (
              <section aria-labelledby="latest-heading" className={card}>
                <h2 id="latest-heading" className="m-0 text-lg font-semibold">
                  Latest from {teacher.firstName}
                </h2>
                <p className="m-0 text-[15px] leading-[1.6] text-muted">
                  After each class, {teacher.firstName}&apos;s summary and homework will appear here.
                </p>
              </section>
            )}
          </div>
        </div>
      </main>
    </LearnerShell>
  );
}
