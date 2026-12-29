import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { TeacherBanner } from "@/components/teacher-banner";
import { subjectLine } from "@/lib/bookings";
import { bannerFor } from "@/lib/branding";
import { compressGrades } from "@/lib/grades";
import { getLearnerContext, possessive } from "@/lib/learner-context";
import { isRunningLow } from "@/lib/learner-rules";
import { settleLearnerPayments } from "@/lib/payments";
import { clock, utcToZoned } from "@/lib/slots";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { scoreLabel } from "@/lib/assignment-rules";
import { studentCopies } from "@/lib/assignments";
import { studentAssessmentCopies } from "@/lib/assessments";
import { dueLabel } from "@/lib/assignment-view";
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

const card = "box-border flex min-w-0 flex-col gap-4 rounded-3xl bg-white p-[clamp(18px,3vw,26px)]";
const JOIN_OPENS_MIN = 10;

async function Home() {
  const first = await getLearnerContext();
  const child = first.viewer === "child";
  // Catch payments where the learner closed Paystack's page before coming back (the parent's job, not a child's).
  const settled = child ? false : await settleLearnerPayments(first.learner.id).then(() => true).catch(() => false);
  const ctx = settled ? await getLearnerContext() : first;
  const { learner, selected: s, zone, now } = ctx;
  const payerFirst = (child ? s?.first_name : learner.full_name?.split(" ")[0]) ?? "there";

  if (!s) {
    return (
      <LearnerShell ctx={ctx} current="home">
        <main className="mx-auto box-border flex max-w-[1120px] flex-col gap-5 px-6 py-8 max-sm:px-4">
          <h1 className="m-0 text-[clamp(26px,3.6vw,32px)] font-medium tracking-[-0.02em]">Hi {payerFirst}</h1>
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
  const [{ data: upcoming }, { data: payments }, { count: classesDone }, { count: ruleCount }] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, starts_at, ends_at")
      .eq("student_id", s.id)
      .eq("status", "booked")
      .gt("ends_at", now.toISOString())
      .order("starts_at")
      .limit(4),
    teacher
      ? // A child can't read payments; they only need the subjects and the first date (never amounts), read on the server.
        (child ? createAdminClient() : supabase)
          .from("payments")
          .select("subjects, paid_at")
          .eq("student_id", s.id)
          .eq("teacher_id", teacher.id)
          .eq("status", "success")
          .order("paid_at", { ascending: true })
      : Promise.resolve({ data: [] as { subjects: string[]; paid_at: string | null }[] }),
    teacher
      ? supabase
          .from("bookings")
          .select("id", { count: "exact", head: true })
          .eq("student_id", s.id)
          .eq("teacher_id", teacher.id)
          .eq("status", "booked")
          // A class the teacher missed gave the class credit back, so it doesn't count as done.
          .eq("credit_returned", false)
          .lte("ends_at", now.toISOString())
      : Promise.resolve({ count: 0 }),
    teacher
      ? createAdminClient().from("teacher_house_rules").select("id", { count: "exact", head: true }).eq("teacher_id", teacher.id)
      : Promise.resolve({ count: 0 }),
  ]);

  const latestPayment = payments?.[payments.length - 1];
  const subject = s.subject || subjectLine(latestPayment?.subjects ?? []) || "Class";
  const since = payments?.[0]?.paid_at
    ? new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: zone }).format(new Date(payments[0].paid_at))
    : null;
  const next = upcoming?.[0] ?? null;
  const later = (upcoming ?? []).slice(next ? 1 : 0, 4);
  const today = utcToZoned(now, zone).date;
  const isToday = (iso: string) => utcToZoned(new Date(iso), zone).date === today;
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: zone }).format(new Date(iso));
  const range = (b: { starts_at: string; ends_at: string }) => `${clock(b.starts_at, zone)} – ${clock(b.ends_at, zone)}`;
  const total = s.creditsLeft + s.booked;
  // Only the parent books classes or buys class credits.
  const bookHref = teacher && !child ? `/learn/book/${s.id}/${teacher.id}` : null;
  const buyHref = !child && teacher?.slug && teacher.isPublic ? `/t/${teacher.slug}/buy` : null;
  const profileHref = teacher?.slug && teacher.isPublic ? `/t/${teacher.slug}` : null;
  const greeting = s.is_self || child ? `Hi ${payerFirst}, here's your week` : `Hi ${payerFirst}, here's ${s.first_name}'s week`;

  return (
    <LearnerShell ctx={ctx} current="home">
      <main className="mx-auto box-border flex max-w-[1180px] flex-col gap-5 px-6 py-7 max-sm:gap-4 max-sm:px-4 max-sm:py-4">
        {teacher && (
          <section aria-label={`${teacher.fullName}, your teacher`} className="overflow-hidden rounded-[24px] bg-white max-sm:rounded-[18px]">
            <TeacherBanner
              priority
              name={teacher.fullName}
              color={teacher.brandColor}
              flatBottom
              banner={bannerFor({
                banner_url: teacher.bannerUrl,
                full_name: teacher.fullName,
                photo_url: teacher.photoUrl,
                subjects: teacher.subjects,
                gradesLine: compressGrades(teacher.grades).join(", "),
              })}
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-[clamp(16px,2.5vw,28px)] pb-4">
              <span className="relative z-10 -mt-7 flex-none rounded-full border-4 border-white bg-white max-sm:-mt-5">
                <Avatar url={teacher.photoUrl} name={teacher.fullName} size={64} />
              </span>
              <div className="min-w-0 flex-[1_1_200px] pt-2">
                <p className="m-0 text-[17px] font-semibold">{teacher.fullName}</p>
                <p className="m-0 text-sm text-muted">
                  {teacher.subjects.length ? `${subjectLine(teacher.subjects.slice(0, 3))} · ` : ""}your teacher
                </p>
              </div>
              {profileHref && (
                <div className="flex flex-wrap gap-2.5 pt-2">
                  {(ruleCount ?? 0) > 0 && (
                    <Link href={`${profileHref}#house-rules`} className={outlineButton}>
                      House rules
                    </Link>
                  )}
                  <Link href={profileHref} className={outlineButton}>
                    View profile
                  </Link>
                </div>
              )}
            </div>
          </section>
        )}

        <h1 className="m-0 text-[clamp(24px,3.2vw,30px)] font-medium tracking-[-0.02em]">{greeting}</h1>

        <div className="grid grid-cols-3 items-start gap-4 max-[1000px]:grid-cols-2 max-sm:grid-cols-1">
          {/* Next class */}
          <section aria-labelledby="next-heading" className="box-border flex min-w-0 flex-col gap-4 rounded-3xl bg-navy p-[clamp(18px,3vw,26px)] text-white">
            {next ? (
              <>
                <div>
                  <h2 id="next-heading" className="m-0 text-[13px] font-semibold tracking-[0.06em] text-sky-light uppercase">
                    Next class · {isToday(next.starts_at) ? "Today" : fmt(next.starts_at, { weekday: "short", day: "numeric", month: "short" })}
                  </h2>
                  <p className="mt-2 mb-0 text-[clamp(24px,2.6vw,30px)] leading-[1.15] font-semibold tabular-nums">{range(next)}</p>
                  <p className="mt-1 mb-0 text-[15px] text-on-dark">
                    {subject}
                    {teacher ? ` with ${teacher.firstName}` : ""}
                  </p>
                </div>
                {(() => {
                  const opensAt = new Date(Date.parse(next.starts_at) - JOIN_OPENS_MIN * 60_000);
                  return now >= opensAt ? (
                    <Link
                      href={`/learn/class/${next.id}`}
                      className="flex min-h-[52px] items-center justify-center rounded-[12px] bg-brand px-4 text-base font-semibold text-white hover:bg-brand-dark"
                    >
                      Join class
                    </Link>
                  ) : (
                    <p className="m-0 rounded-[12px] bg-white/10 px-4 py-3.5 text-center text-base font-semibold">
                      Join opens at {clock(opensAt.toISOString(), zone)}
                      {isToday(next.starts_at) ? "" : `, ${fmt(next.starts_at, { weekday: "short", day: "numeric", month: "short" })}`}
                    </p>
                  );
                })()}
                <Link href="/learn/check" className="self-start text-sm font-semibold text-sky-light underline underline-offset-2">
                  Test your camera and sound
                </Link>
              </>
            ) : (
              <>
                <h2 id="next-heading" className="m-0 text-[13px] font-semibold tracking-[0.06em] text-sky-light uppercase">
                  Next class
                </h2>
                <p className="m-0 text-lg font-semibold">No class booked yet</p>
                {s.creditsLeft > 0 && bookHref && (
                  <Link href={bookHref} className="flex min-h-12 items-center justify-center rounded-[12px] bg-brand text-base font-semibold text-white hover:bg-brand-dark">
                    Book a class
                  </Link>
                )}
              </>
            )}
          </section>

          {/* Class credits */}
          <section aria-labelledby="credits-heading" className={card}>
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="credits-heading" className="m-0 text-lg font-semibold">
                Class credits
              </h2>
              {latestPayment?.paid_at && !child && <span className="text-[13px] text-muted">bought {fmt(latestPayment.paid_at, { day: "numeric", month: "short" })}</span>}
            </div>
            {s.balance ? (
              <>
                <p className="m-0 text-[15px]">
                  <span className="text-[34px] leading-none font-semibold tabular-nums">{s.creditsLeft}</span> left to book ·{" "}
                  <span className="font-semibold tabular-nums">{s.booked}</span> booked
                </p>
                <div aria-hidden="true" className="flex h-2 gap-1 overflow-hidden rounded-full">
                  {s.booked > 0 && <div className="h-full rounded-full bg-brand" style={{ flex: s.booked }} />}
                  {s.creditsLeft > 0 && <div className="h-full rounded-full bg-[var(--accent-soft)]" style={{ flex: s.creditsLeft }} />}
                  {total === 0 && <div className="h-full flex-1 rounded-full bg-line" />}
                </div>
                {isRunningLow(s.creditsLeft) && (
                  <p className="m-0 rounded-xl bg-warn-tint px-3.5 py-2.5 text-sm text-[#93370D]">
                    {child
                      ? `${s.creditsLeft === 0 ? "No class credits left" : `Running low: ${s.creditsLeft} left`}. Let your parent know.`
                      : s.creditsLeft === 0
                      ? `No class credits left. Buy more class credits so ${s.is_self ? "you don't" : `${s.first_name} doesn't`} miss a week.`
                      : `Running low: ${s.creditsLeft} ${s.creditsLeft === 1 ? "class credit" : "class credits"} left.`}
                  </p>
                )}
                <div className="flex flex-wrap gap-2.5">
                  {s.creditsLeft > 0 && bookHref && (
                    <Link href={bookHref} className="inline-flex min-h-11 items-center rounded-[10px] bg-brand px-4 text-[15px] font-semibold text-white hover:bg-brand-dark">
                      Book classes
                    </Link>
                  )}
                  {buyHref && (
                    <Link href={buyHref} className={s.creditsLeft > 0 ? outlineButton : "inline-flex min-h-11 items-center rounded-[10px] bg-brand px-4 text-[15px] font-semibold text-white hover:bg-brand-dark"}>
                      Buy more
                    </Link>
                  )}
                </div>
              </>
            ) : (
              <p className="m-0 text-[15px] text-muted">No class credits yet for {s.is_self ? "you" : s.first_name}.</p>
            )}
          </section>

          {/* Coming up */}
          <section aria-labelledby="coming-heading" className={`${card} max-[1000px]:col-span-2 max-sm:col-span-1`}>
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="coming-heading" className="m-0 text-lg font-semibold">
                Coming up
              </h2>
              <Link href="/learn/classes" className="text-[15px] font-semibold text-brand-dark underline underline-offset-2">
                All classes
              </Link>
            </div>
            {later.length ? (
              <ul className="m-0 flex list-none flex-col p-0">
                {later.map((b) => (
                  <li key={b.id} className="flex items-center gap-3.5 border-t border-line py-3 first:border-t-0 first:pt-0">
                    <span className="flex w-11 flex-none flex-col items-center rounded-xl bg-sky-tint py-1 text-brand-dark">
                      <span className="text-xs font-medium">{fmt(b.starts_at, { weekday: "short" })}</span>
                      <span className="text-lg leading-tight font-semibold tabular-nums">{fmt(b.starts_at, { day: "numeric" })}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold tabular-nums">{range(b)}</span>
                      <span className="block text-sm text-muted">{subject}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-[15px] text-muted">{next ? "No other classes booked yet." : "No classes booked yet."}</p>
            )}
          </section>
        </div>

        <HomeAssignments studentId={s.id} zone={zone} now={now} whose={s.is_self || child ? "Your" : `${s.first_name}'s`} />
        <HomeAssessments studentId={s.id} parent={!(s.is_self || child)} name={s.first_name} />

        {teacher && (
          <div className="grid grid-cols-2 items-start gap-4 max-[800px]:grid-cols-1">
            <section aria-labelledby="latest-heading" className={card}>
              <div className="flex items-center gap-3">
                <Avatar url={teacher.photoUrl} name={teacher.fullName} size={40} />
                <h2 id="latest-heading" className="m-0 text-lg font-semibold">
                  Latest from {teacher.firstName}
                </h2>
              </div>
              <p className="m-0 text-[15px] leading-[1.6] text-muted">
                After each class, {teacher.firstName}&apos;s summary and homework will appear here.
              </p>
            </section>

            <section aria-labelledby="progress-heading" className={card}>
              <h2 id="progress-heading" className="m-0 text-lg font-semibold">
                {child ? "Your" : possessive(s)} progress
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-surface p-4">
                  <p className="m-0 text-sm text-muted">Classes done</p>
                  <p className="mt-1 mb-0 text-[26px] font-semibold tabular-nums">{classesDone ?? 0}</p>
                </div>
                <div className="rounded-2xl bg-surface p-4">
                  <p className="m-0 text-sm text-muted">With {teacher.firstName} since</p>
                  <p className="mt-1 mb-0 text-[26px] font-semibold max-sm:text-[20px]">{since ?? "—"}</p>
                </div>
              </div>
            </section>
          </div>
        )}

        <p className="m-0 mt-2 flex items-center gap-2 text-[13px] text-muted">
          <Image src="/landing/logo.svg" alt="" width={20} height={17} className="h-[17px] w-5" />
          Classes run on Vikidemy Hub
        </p>
      </main>
    </LearnerShell>
  );
}

const outlineButton =
  "inline-flex min-h-11 items-center rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold text-ink hover:border-ink";

/** The next assignment due, and work marked in the last week. Nothing when there's neither. */
async function HomeAssignments({ studentId, zone, now, whose }: { studentId: string; zone: string; now: Date; whose: string }) {
  const copies = await studentCopies(studentId);
  const next = copies.find((c) => c.recipient.status === "set");
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60_000;
  const marked = copies.filter((c) => c.recipient.status === "marked" && Date.parse(c.recipient.marked_at ?? "") > weekAgo).slice(0, 3);
  if (!next && !marked.length) return null;
  return (
    <section aria-labelledby="assignments-heading" className={card}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="assignments-heading" className="m-0 text-lg font-semibold">
          {whose} assignments
        </h2>
        <Link href="/learn/assignments" className="text-[15px] font-semibold text-brand-dark underline underline-offset-2">
          All assignments
        </Link>
      </div>
      {next && (
        <Link href={`/learn/assignments/${next.recipient.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--accent-tint)] px-4 py-3 text-ink no-underline">
          <span className="flex min-w-0 flex-col">
            <span className="text-[13px] font-semibold text-brand-dark">Next due</span>
            <span className="truncate text-[15px] font-semibold">{next.assignment.title}</span>
          </span>
          <span className="text-sm text-muted">{dueLabel(next.assignment.due_at, zone)}</span>
        </Link>
      )}
      {marked.map((c) => (
        <Link key={c.recipient.id} href={`/learn/assignments/${c.recipient.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3 text-ink no-underline">
          <span className="flex min-w-0 flex-col">
            <span className="text-[13px] font-semibold text-[#067647]">Marked</span>
            <span className="truncate text-[15px] font-semibold">{c.assignment.title}</span>
          </span>
          <span className="text-sm font-semibold">{scoreLabel(c.recipient.score === null ? null : Number(c.recipient.score), c.assignment.score_out_of) ?? "See the comment"}</span>
        </Link>
      ))}
    </section>
  );
}

/** Assessments to do, and recent scores. Nothing when there are none. */
async function HomeAssessments({ studentId, parent, name }: { studentId: string; parent: boolean; name: string }) {
  const list = (await studentAssessmentCopies(studentId)).slice(0, 4);
  if (!list.length) return null;
  const todo = list.filter((x) => !x.copy.submitted_at);
  return (
    <section aria-labelledby="assessments-heading" className={card}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="assessments-heading" className="m-0 text-lg font-semibold">
          {parent ? `${name}'s assessments` : "Assessments"}
          {todo.length > 0 && !parent && <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-white">{todo.length} to do</span>}
        </h2>
        <Link href="/learn/assessments" className="text-[15px] font-semibold text-brand-dark underline underline-offset-2">
          All assessments
        </Link>
      </div>
      {list.map(({ copy: c, assessment: a }) => (
        <Link key={c.id} href={`/learn/assessments/${c.id}`} className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-ink no-underline ${c.submitted_at ? "border border-line" : "bg-[var(--accent-tint)]"}`}>
          <span className="flex min-w-0 flex-col">
            <span className={`text-[13px] font-semibold ${c.submitted_at ? "text-[#067647]" : "text-brand-dark"}`}>{c.submitted_at ? "Score" : parent ? "Not taken yet" : "To do"}</span>
            <span className="truncate text-[15px] font-semibold">{a.title}</span>
          </span>
          <span className="text-sm font-semibold">{c.submitted_at ? `${c.score} out of ${c.total}` : parent ? "" : "Start"}</span>
        </Link>
      ))}
    </section>
  );
}
