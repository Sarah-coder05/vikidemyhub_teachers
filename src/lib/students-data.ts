import "server-only";
import { createClient } from "./supabase/server";
import {
  averageRating,
  classCounts,
  creditSummary,
  isNewStudent,
  pastClassOutcome,
  sortStudents,
  studentStatus,
  weekBounds,
  type PastOutcome,
  type StudentStatus,
} from "./students";
import type { Booking, ClassFeedback, Payment, Student, StudentPayer } from "@/types/database";

/**
 * Everything on the teacher's Students pages. Every read uses the teacher's own session, so the
 * database decides what they may see (row level security): only students who have paid this
 * teacher, and only their own notes. Numbers are worked out from payments, bookings and the
 * credit balances, never stored.
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type StudentRow = {
  id: string;
  name: string;
  firstName: string;
  /** "Child of Mei Lin" or "Adult learner". */
  who: string;
  subject: string | null;
  grade: string | null;
  toBook: number;
  booked: number;
  nextClassAt: string | null;
  lastClassAt: string | null;
  status: StudentStatus;
  isNew: boolean;
};

const fullName = (s: Pick<Student, "first_name" | "last_name">) => [s.first_name, s.last_name].filter(Boolean).join(" ");
const firstWord = (name: string | null | undefined, fallback: string) => name?.trim().split(/\s+/)[0] || fallback;

/** Subject from the student's own details, else what the latest payment was for. */
function subjectOf(student: Student, payments: Pick<Payment, "subjects">[]) {
  if (student.subject?.trim()) return student.subject.trim();
  const latest = payments.find((p) => p.subjects?.length);
  return latest ? latest.subjects.slice(0, 2).join(", ") : null;
}

async function payers(supabase: Supabase) {
  const { data } = await supabase.rpc("teacher_student_payers");
  return new Map(((data ?? []) as StudentPayer[]).map((p) => [p.id, p]));
}

export async function loadStudentList(teacherId: string, timezone: string, now: Date) {
  const supabase = await createClient();
  const [{ data: payments }, { data: balances }, { data: bookings }, payerById] = await Promise.all([
    supabase
      .from("payments")
      .select("student_id, learner_id, paid_at, subjects")
      .eq("teacher_id", teacherId)
      .eq("status", "success")
      .order("paid_at", { ascending: false }),
    supabase.from("credit_balances").select("student_id, credits_purchased, credits_used").eq("teacher_id", teacherId),
    supabase.from("bookings").select("student_id, starts_at, ends_at").eq("teacher_id", teacherId).eq("status", "booked").order("starts_at"),
    payers(supabase),
  ]);

  const paid = (payments ?? []).filter((p) => p.student_id);
  // Everyone with class credits with this teacher, including credits moved over from a sibling.
  const ids = [...new Set([...paid.map((p) => p.student_id as string), ...(balances ?? []).map((b) => b.student_id)])];
  const { data: students } = ids.length ? await supabase.from("students").select("*").in("id", ids) : { data: [] as Student[] };

  const nowIso = now.toISOString();
  const week = weekBounds(timezone, now);
  const classesThisWeek = (bookings ?? []).filter((b) => b.starts_at >= week.from.toISOString() && b.starts_at < week.to.toISOString()).length;

  const rows: StudentRow[] = (students ?? []).map((s) => {
    const mine = paid.filter((p) => p.student_id === s.id);
    const bal = balances?.find((b) => b.student_id === s.id);
    const theirs = (bookings ?? []).filter((b) => b.student_id === s.id);
    const upcoming = theirs.filter((b) => b.ends_at > nowIso);
    const past = theirs.filter((b) => b.ends_at <= nowIso);
    const c = creditSummary(bal?.credits_purchased ?? 0, bal?.credits_used ?? 0, upcoming.length);
    const payer = payerById.get(s.learner_id);
    const firstPaid = mine.map((p) => p.paid_at).filter(Boolean).sort()[0] ?? null;
    return {
      id: s.id,
      name: fullName(s),
      firstName: s.first_name,
      who: s.is_self ? "Adult learner" : `Child of ${payer?.full_name?.trim() || "their parent"}`,
      subject: subjectOf(s, mine),
      grade: s.level,
      toBook: c.toBook,
      booked: c.booked,
      nextClassAt: upcoming[0]?.starts_at ?? null,
      lastClassAt: past.at(-1)?.starts_at ?? null,
      status: studentStatus(c.toBook, c.booked),
      isNew: isNewStudent(firstPaid, now),
    };
  });

  const sorted = sortStudents(rows);
  return {
    rows: sorted,
    stats: {
      students: sorted.length,
      classesThisWeek,
      runningLow: sorted.filter((r) => r.status === "running_low").length,
      notBooked: sorted.reduce((n, r) => n + r.toBook, 0),
    },
  };
}

export type UpcomingClass = { id: string; startsAt: string; endsAt: string };
export type PastClass = {
  id: string;
  startsAt: string;
  endsAt: string;
  outcome: PastOutcome;
  rating: { stars: number; tags: string[] } | null;
};
export type BoughtPayment = { id: string; credits: number; amountKobo: number; paidAt: string; discount: number; freeMonth: boolean };

/** One student, or null when they have no class credits with this teacher (the page shows 404). */
export async function loadStudent(teacherId: string, studentId: string, now: Date) {
  const supabase = await createClient();
  const { data: student } = await supabase.from("students").select("*").eq("id", studentId).maybeSingle();
  if (!student) return null;

  const [{ data: payments }, { data: balance }, { data: bookings }, { data: note }, payerById] = await Promise.all([
    supabase
      .from("payments")
      .select("*")
      .eq("teacher_id", teacherId)
      .eq("student_id", studentId)
      .eq("status", "success")
      .order("paid_at", { ascending: false }),
    supabase.from("credit_balances").select("*").eq("teacher_id", teacherId).eq("student_id", studentId).maybeSingle(),
    supabase.from("bookings").select("*").eq("teacher_id", teacherId).eq("student_id", studentId).order("starts_at"),
    supabase.from("teacher_student_notes").select("body, updated_at").eq("teacher_id", teacherId).eq("student_id", studentId).maybeSingle(),
    payers(supabase),
  ]);
  // A teacher's own learner account, or a family with no class credits with this teacher, isn't their student.
  if (!payments?.length && !balance) return null;
  const paid = payments ?? [];

  const all = (bookings ?? []) as Booking[];
  const ids = all.map((b) => b.id);
  const [{ data: attendance }, { data: feedback }] = ids.length
    ? await Promise.all([
        supabase.from("class_attendance").select("booking_id, role").eq("event", "joined").in("booking_id", ids),
        supabase.from("class_feedback").select("booking_id, rating, tags").eq("teacher_id", teacherId).in("booking_id", ids),
      ])
    : [{ data: [] as { booking_id: string; role: string }[] }, { data: [] as Pick<ClassFeedback, "booking_id" | "rating" | "tags">[] }];
  const joined = (id: string, role: "teacher" | "learner") => Boolean(attendance?.some((a) => a.booking_id === id && a.role === role));

  const nowIso = now.toISOString();
  const upcoming: UpcomingClass[] = all
    .filter((b) => b.status === "booked" && b.ends_at > nowIso)
    .map((b) => ({ id: b.id, startsAt: b.starts_at, endsAt: b.ends_at }));

  const payer = payerById.get(student.learner_id) ?? null;
  const payerFirst = student.is_self ? student.first_name : firstWord(payer?.full_name, "their parent");
  const ratingFor = new Map(((feedback ?? []) as Pick<ClassFeedback, "booking_id" | "rating" | "tags">[]).map((f) => [f.booking_id, f]));

  const pastBookings = all.filter((b) => (b.status === "booked" ? b.ends_at <= nowIso : b.starts_at <= nowIso)).reverse();
  const pastInputs = pastBookings.map((b) => ({
    status: b.status,
    cancelledBy: b.cancelled_by,
    creditReturned: b.credit_returned,
    learnerJoined: joined(b.id, "learner"),
    teacherJoined: joined(b.id, "teacher"),
    moved: Boolean(b.rescheduled_at),
  }));
  const past: PastClass[] = pastBookings.map((b, i) => {
    const f = ratingFor.get(b.id);
    return {
      id: b.id,
      startsAt: b.starts_at,
      endsAt: b.ends_at,
      outcome: pastClassOutcome(pastInputs[i], student.first_name, payerFirst),
      rating: f ? { stars: f.rating, tags: f.tags ?? [] } : null,
    };
  });

  const credits = creditSummary(balance?.credits_purchased ?? 0, balance?.credits_used ?? 0, upcoming.length);
  const ratings = past.flatMap((p) => (p.rating ? [p.rating.stars] : []));

  // Other learners on the same account who have class credits with this teacher.
  const { data: siblings } = await supabase.from("students").select("id, first_name, last_name, subject").eq("learner_id", student.learner_id).neq("id", studentId);
  const siblingIds = (siblings ?? []).map((s) => s.id);
  const [{ data: siblingCredits }, { data: siblingPayments }] = siblingIds.length
    ? await Promise.all([
        supabase.from("credit_balances").select("student_id").eq("teacher_id", teacherId).in("student_id", siblingIds),
        supabase.from("payments").select("student_id, subjects").eq("teacher_id", teacherId).eq("status", "success").in("student_id", siblingIds),
      ])
    : [{ data: [] as { student_id: string }[] }, { data: [] as Pick<Payment, "student_id" | "subjects">[] }];
  const alsoPaysFor = (siblings ?? [])
    .filter((s) => siblingCredits?.some((c) => c.student_id === s.id) || siblingPayments?.some((p) => p.student_id === s.id))
    .map((s) => ({
      id: s.id,
      name: s.first_name,
      subject: s.subject?.trim() || siblingPayments?.find((p) => p.student_id === s.id && p.subjects?.length)?.subjects[0] || null,
    }));

  const sorted = [...paid].sort((a, b) => (a.paid_at ?? "").localeCompare(b.paid_at ?? ""));
  const first = sorted[0];
  return {
    student: {
      id: student.id,
      name: fullName(student),
      firstName: student.first_name,
      isSelf: student.is_self,
      subject: subjectOf(student, paid),
      grade: student.level,
    },
    payer: payer
      ? { name: payer.full_name?.trim() || payerFirst, firstName: payerFirst, email: payer.email, phone: payer.phone, timezone: payer.timezone }
      : null,
    alsoPaysFor,
    since: first?.paid_at ?? first?.created_at ?? null,
    status: studentStatus(credits.toBook, credits.booked),
    credits,
    counts: classCounts(pastInputs),
    rating: averageRating(ratings),
    upcoming,
    past,
    payments: paid.map(
      (p): BoughtPayment => ({ id: p.id, credits: p.credits, amountKobo: p.amount_kobo, paidAt: p.paid_at ?? p.created_at, discount: p.discount_percent, freeMonth: p.trial }),
    ),
    learningFor: first?.subjects ?? [],
    note: note ? { body: note.body, updatedAt: note.updated_at } : null,
  };
}

export type StudentDetail = NonNullable<Awaited<ReturnType<typeof loadStudent>>>;
