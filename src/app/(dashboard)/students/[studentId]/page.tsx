import Link from "next/link";
import { ensureConversation } from "@/lib/chat";
import { teacherCopies } from "@/lib/assignments";
import { studentAssessmentCopies } from "@/lib/assessments";
import { USE_AS } from "@/lib/assessment-rules";
import { teacherChip } from "@/lib/assignment-rules";
import { classTime } from "@/lib/slots";
import { dueLabel } from "@/lib/assignment-view";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { roomOpensAt } from "@/lib/classroom-rules";
import { nairaFromKobo } from "@/lib/pricing";
import { creditLine, daysUntil, inDaysLabel, zoneLabel } from "@/lib/students";
import { loadStudent, type StudentDetail } from "@/lib/students-data";
import { OutcomeChip, StatCard, StatusChip, StudentAvatar, dayLabel, timeRange } from "../ui";
import StudentLoading from "./loading";
import { StudentNotes } from "./notes";

export const metadata = { title: "Student — Vikidemy Teachers", robots: { index: false } };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function StudentPage({ params }: PageProps<"/students/[studentId]">) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<StudentLoading />}>
        <Student params={params} />
      </Suspense>
    </div>
  );
}

async function Student({ params }: { params: PageProps<"/students/[studentId]">["params"] }) {
  const teacher = await getCurrentTeacher("/dashboard");
  const { studentId } = await params;
  if (!UUID_RE.test(studentId)) notFound();
  const now = new Date();
  // Only a student who has paid this teacher is found (the database enforces it); anyone else is a 404.
  const s = await loadStudent(teacher.id, studentId, now);
  if (!s) notFound();
  const zone = teacher.timezone;
  const chatId = await ensureConversation(teacher.id, studentId);

  return (
    <div className="flex min-h-screen">
      <Sidebar current="/students" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/students" />
        <main className="box-border flex flex-col gap-5 px-[clamp(20px,3vw,44px)] pt-7 pb-10">
          <Link href="/students" className="inline-flex items-center gap-1.5 self-start text-[15px] font-semibold text-brand-dark">
            <span aria-hidden="true">‹</span> Students
          </Link>

          <TopCard s={s} zone={zone} chatId={chatId} />

          <div className="flex flex-wrap gap-4">
            <StatCard label="Class credits to book" value={s.credits.toBook} />
            <StatCard label="Classes booked" value={s.credits.booked} />
            <StatCard label="Classes done" value={s.counts.done} suffix={s.counts.missed ? `· ${s.counts.missed} missed` : undefined} />
            <StatCard
              label={`${s.student.firstName}'s ratings of your classes`}
              value={s.rating?.average ?? "—"}
              suffix={s.rating ? `from ${s.rating.count}` : "No ratings yet"}
            />
          </div>

          <div className="flex flex-wrap items-start gap-5">
            <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-5">
              <Upcoming s={s} zone={zone} now={now} />
              <Past s={s} zone={zone} />
              <StudentAssignments teacherId={teacher.id} studentId={s.student.id} firstName={s.student.firstName} zone={zone} />
              <StudentAssessments teacherId={teacher.id} studentId={s.student.id} firstName={s.student.firstName} zone={zone} />
            </div>
            <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
              <StudentNotes studentId={s.student.id} firstName={s.student.firstName} isSelf={s.student.isSelf} initial={s.note?.body ?? null} />
              <Bought s={s} zone={zone} />
              <LearningFor s={s} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

const card = "flex flex-col gap-3 rounded-3xl bg-white p-6";

const chipTone = { warn: "bg-[#FEF0C7] text-[#93370D]", muted: "bg-surface text-muted", good: "bg-[#ECFDF3] text-[#067647]", brand: "bg-sky-tint text-brand-dark" } as const;

/** The student's assignments, newest due first, with a button that opens the form with them chosen. */
async function StudentAssignments({ teacherId, studentId, firstName, zone }: { teacherId: string; studentId: string; firstName: string; zone: string }) {
  const copies = await teacherCopies(teacherId, studentId);
  return (
    <section aria-labelledby="assignments-heading" className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="assignments-heading" className="m-0 text-lg font-semibold">
          Assignments
        </h2>
        <Link href={`/assignments/new?student=${studentId}`} className="inline-flex min-h-10 items-center rounded-[10px] border border-line-strong px-3.5 text-sm font-semibold text-ink no-underline hover:border-ink">
          Set an assignment
        </Link>
      </div>
      {copies.length === 0 ? (
        <p className="m-0 text-[15px] text-muted">No assignments for {firstName} yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {copies.map(({ recipient: r, assignment: a }) => {
            const chip = teacherChip(r, a.score_out_of);
            return (
              <li key={r.id} className="border-t border-line first:border-0">
                <Link href={`/assignments?id=${r.id}`} className="flex items-center justify-between gap-3 py-3 text-ink no-underline hover:text-brand-dark">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[15px] font-semibold">{a.title}</span>
                    <span className="text-[13px] text-muted">{dueLabel(a.due_at, zone)}</span>
                  </span>
                  <span className={`flex-none rounded-full px-2.5 py-1 text-xs font-semibold ${chipTone[chip.tone]}`}>{chip.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TopCard({ s, zone, chatId }: { s: StudentDetail; zone: string; chatId: string | null }) {
  const since = s.since ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: zone }).format(new Date(s.since)) : null;
  const facts = [s.student.subject, s.student.grade, s.payer?.timezone ? zoneLabel(s.payer.timezone) : null].filter(Boolean).join(" · ");
  return (
    <section className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-white p-6">
      <div className="flex min-w-0 items-center gap-4">
        <StudentAvatar id={s.student.id} name={s.student.name} size={64} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="m-0 text-[28px] leading-tight font-medium tracking-[-0.02em]">{s.student.name}</h1>
            {chatId && (
              <Link
                href={`/messages/${chatId}`}
                className="inline-flex min-h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-white px-3.5 text-[15px] font-semibold text-ink no-underline hover:border-ink"
              >
                Message {s.student.name.split(" ")[0]}
              </Link>
            )}
          </div>
          {facts && <p className="m-0 text-[15px] text-muted">{facts}</p>}
          <div className="flex flex-wrap gap-2">
            <StatusChip status={s.status} />
            {since && <span className="inline-flex rounded-full bg-surface px-2.5 py-1 text-[13px] font-semibold text-muted">Student since {since}</span>}
          </div>
        </div>
      </div>
      {s.payer && (
        <div className="flex min-w-[240px] flex-[0_1_340px] flex-col gap-1 rounded-2xl border border-line p-4 text-[15px]">
          <p className="m-0 text-[13px] text-muted">{s.student.isSelf ? "Account holder" : "Parent who pays"}</p>
          <p className="m-0 font-semibold">{s.payer.name}</p>
          <a href={`mailto:${s.payer.email}`} className="break-all text-brand-dark underline">
            {s.payer.email}
          </a>
          {s.payer.phone && (
            <a href={`tel:${s.payer.phone.replace(/[^\d+]/g, "")}`} className="text-brand-dark underline">
              {s.payer.phone}
            </a>
          )}
          {s.alsoPaysFor.length > 0 && (
            <p className="m-0 mt-1 text-[13px] text-muted">
              Also pays for{" "}
              {s.alsoPaysFor.map((o, i) => (
                <span key={o.id}>
                  {i > 0 && ", "}
                  <Link href={`/students/${o.id}`} className="font-semibold text-brand-dark underline">
                    {o.name}
                  </Link>
                  {o.subject && ` (${o.subject})`}
                </span>
              ))}
              .
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function Upcoming({ s, zone, now }: { s: StudentDetail; zone: string; now: Date }) {
  const [next, ...rest] = s.upcoming;
  const dayWithDate = (iso: string) => {
    const d = daysUntil(iso, zone, now);
    const date = dayLabel(iso, zone);
    return d === 0 ? `Today, ${date}` : d === 1 ? `Tomorrow, ${date}` : date;
  };
  const opens = (iso: string) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }).format(roomOpensAt(iso));
  return (
    <section aria-labelledby="upcoming-heading" className={card}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="upcoming-heading" className="m-0 text-lg font-semibold">
          Upcoming classes
        </h2>
        <Link href="/schedule" className="text-sm font-semibold text-brand-dark underline">
          Open schedule
        </Link>
      </div>
      {!next ? (
        <p className="m-0 text-[15px] text-muted">
          Nothing booked.{" "}
          {s.credits.toBook > 0
            ? `${s.student.firstName} has ${s.credits.toBook} class ${s.credits.toBook === 1 ? "credit" : "credits"} to book.`
            : `${s.student.firstName} has no class credits left.`}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sky-tint p-4">
            <div>
              <p className="m-0 font-semibold">
                {dayWithDate(next.startsAt)} · {timeRange(next.startsAt, next.endsAt, zone)}
              </p>
              <p className="m-0 text-[13px] text-brand-dark">
                {Date.parse(next.startsAt) <= now.getTime() ? "Happening now" : `Classroom opens at ${opens(next.startsAt)}`}
              </p>
            </div>
            <Link
              href={`/classroom/${next.id}`}
              className="inline-flex min-h-11 items-center rounded-[10px] bg-brand px-4 text-[15px] font-semibold text-white hover:bg-brand-dark"
            >
              Go to classroom
            </Link>
          </div>
          {rest.length > 0 && (
            <ul className="m-0 flex list-none flex-col p-0">
              {rest.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 border-b border-line px-1 py-3 text-[15px] last:border-0">
                  <span>
                    {dayLabel(c.startsAt, zone)} · {timeRange(c.startsAt, c.endsAt, zone)}
                  </span>
                  <span className="text-sm text-muted">{inDaysLabel(daysUntil(c.startsAt, zone, now))}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span aria-label={`${value} out of 5 stars`} className="tracking-[0.05em] text-[#F5A623]">
      {"★".repeat(value)}
      <span className="text-line-strong">{"★".repeat(Math.max(0, 5 - value))}</span>
    </span>
  );
}

function Past({ s, zone }: { s: StudentDetail; zone: string }) {
  return (
    <section aria-labelledby="past-heading" className={card}>
      <h2 id="past-heading" className="m-0 text-lg font-semibold">
        Past classes
      </h2>
      {s.past.length === 0 ? (
        <p className="m-0 text-[15px] text-muted">No classes yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {s.past.map((c) => (
            <li key={c.id} className="flex flex-col gap-1 border-b border-line px-1 py-3.5 last:border-0">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[15px] font-semibold">
                  {dayLabel(c.startsAt, zone)} · {timeRange(c.startsAt, c.endsAt, zone)}
                </span>
                <OutcomeChip label={c.outcome.chip} tone={c.outcome.tone} />
              </div>
              {c.rating && (
                <p className="m-0 text-sm">
                  <Stars value={c.rating.stars} />
                  {c.rating.tags.length > 0 && <span className="text-muted"> · {c.rating.tags.join(", ")}</span>}
                </p>
              )}
              <p className="m-0 text-sm text-muted">{c.outcome.line}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="m-0 text-[13px] text-muted">Notes and reports for each class will live in Sessions. Writing them is up to you.</p>
    </section>
  );
}

function Bought({ s, zone }: { s: StudentDetail; zone: string }) {
  return (
    <section aria-labelledby="bought-heading" className={card}>
      <h2 id="bought-heading" className="m-0 text-lg font-semibold">
        Class credits bought
      </h2>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {s.payments.map((p) => (
          <li key={p.id} className="flex flex-col gap-0.5">
            <div className="flex justify-between gap-3 text-[15px] font-semibold">
              <span>{p.credits} class credits</span>
              <span className="tabular-nums">{nairaFromKobo(p.amountKobo)}</span>
            </div>
            <p className="m-0 text-[13px] text-muted">
              {[dayLabel(p.paidAt, zone), p.discount > 0 ? `${p.discount}% off` : null, p.freeMonth ? "Free month, no Vikidemy fee" : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </li>
        ))}
      </ul>
      <p className="m-0 border-t border-line pt-3 text-[13px] text-muted">{creditLine(s.credits)}</p>
      <Link href="/earnings" className="text-sm font-semibold text-brand-dark underline">
        See these payments in Earnings
      </Link>
    </section>
  );
}

function LearningFor({ s }: { s: StudentDetail }) {
  if (!s.learningFor.length) return null;
  const from = s.student.isSelf ? `From ${s.student.firstName}'s first payment.` : `From ${s.payer?.firstName ?? "their parent"}'s first payment.`;
  return (
    <section aria-labelledby="for-heading" className={card}>
      <h2 id="for-heading" className="m-0 text-lg font-semibold">
        What {s.student.firstName} is learning for
      </h2>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {s.learningFor.map((v) => (
          <li key={v} className="rounded-full bg-sky-tint px-3 py-1 text-sm font-semibold text-brand-dark">
            {v}
          </li>
        ))}
      </ul>
      <p className="m-0 text-[13px] text-muted">{from}</p>
    </section>
  );
}

/** The student's assessment scores over time, newest first. */
async function StudentAssessments({ teacherId, studentId, firstName, zone }: { teacherId: string; studentId: string; firstName: string; zone: string }) {
  const list = (await studentAssessmentCopies(studentId)).filter((x) => x.assessment.teacher_id === teacherId);
  return (
    <section aria-labelledby="student-assessments-heading" className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="student-assessments-heading" className="m-0 text-lg font-semibold">
          Assessments
        </h2>
        <Link href={`/assessments/new?student=${studentId}`} className="inline-flex min-h-10 items-center rounded-[10px] border border-line-strong px-3.5 text-sm font-semibold text-ink no-underline hover:border-ink">
          New assessment
        </Link>
      </div>
      {list.length === 0 ? (
        <p className="m-0 text-[15px] text-muted">No assessments for {firstName} yet. A baseline shows you where they start.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {list.map(({ copy: c, assessment: a }) => (
            <li key={c.id} className="border-t border-line first:border-0">
              <Link href={`/assessments/${a.id}?student=${c.id}`} className="flex items-center justify-between gap-3 py-3 text-ink no-underline hover:text-brand-dark">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[15px] font-semibold">{a.title}</span>
                  <span className="text-[13px] text-muted">
                    {USE_AS[a.use_as]}
                    {c.submitted_at ? ` · ${classTime(c.submitted_at, zone, { weekday: "short" })}` : " · not taken yet"}
                  </span>
                </span>
                {c.submitted_at && c.total ? (
                  <span className="flex-none rounded-full bg-surface px-2.5 py-1 text-xs font-semibold tabular-nums">
                    {c.score}/{c.total} · {Math.round(((c.score ?? 0) / c.total) * 100)}%
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}