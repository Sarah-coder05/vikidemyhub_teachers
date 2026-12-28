import { pastClassOutcome } from "@/lib/students";
import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { availabilityFromRow, todayIn } from "@/lib/availability";
import { subjectLine } from "@/lib/bookings";
import { addDays, availabilityBands, colourFor, computeSlots, mondayOf, zonedToUtc } from "@/lib/slots";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CalendarView, type CalendarClass } from "./calendar-view";
import ScheduleLoading from "./loading";

export const metadata = { title: "Schedule — Vikidemy Teachers" };

export default function SchedulePage(props: PageProps<"/schedule">) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<ScheduleLoading />}>
        <Schedule {...props} />
      </Suspense>
    </div>
  );
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function Schedule({ searchParams }: PageProps<"/schedule">) {
  const teacher = await getCurrentTeacher("/dashboard");
  const sp = await searchParams;
  const tz = teacher.timezone;
  const now = new Date();
  const today = todayIn(tz, now);
  const asked = typeof sp.week === "string" && DATE_RE.test(sp.week) && !Number.isNaN(Date.parse(sp.week)) ? sp.week : today;
  const week = mondayOf(asked);
  const weekStart = zonedToUtc(week, 0, tz);
  const weekEnd = zonedToUtc(addDays(week, 7), 0, tz);

  const supabase = await createClient();
  const [{ data: row }, { data: weekBookings }, { data: futureBusy }, { data: balances }, { data: payments }] = await Promise.all([
    supabase.from("teacher_availability").select("*").eq("teacher_id", teacher.id).maybeSingle(),
    supabase
      .from("bookings")
      .select("id, starts_at, ends_at, student_id, learner_id, credit_returned, rescheduled_at")
      .eq("teacher_id", teacher.id)
      .eq("status", "booked")
      .gte("starts_at", weekStart.toISOString())
      .lt("starts_at", weekEnd.toISOString())
      .order("starts_at"),
    supabase
      .from("bookings")
      .select("id, starts_at, ends_at")
      .eq("teacher_id", teacher.id)
      .eq("status", "booked")
      .gte("ends_at", now.toISOString())
      .lte("starts_at", new Date(now.getTime() + 70 * 86_400_000).toISOString()),
    supabase.from("credit_balances").select("student_id, credits_purchased, credits_used").eq("teacher_id", teacher.id),
    supabase
      .from("payments")
      .select("student_id, subjects, paid_at")
      .eq("teacher_id", teacher.id)
      .eq("status", "success")
      .order("paid_at", { ascending: false })
      .limit(300),
  ]);
  const availability = availabilityFromRow(row, today);

  // Names and time zones of the learners in this week (teachers can't read those tables directly).
  const studentIds = [...new Set((weekBookings ?? []).map((b) => b.student_id))];
  const learnerIds = [...new Set((weekBookings ?? []).map((b) => b.learner_id))];
  const admin = createAdminClient();
  const [{ data: students }, { data: learners }] = studentIds.length
    ? await Promise.all([
        admin.from("students").select("id, first_name").in("id", studentIds),
        admin.from("learners").select("id, full_name, timezone").in("id", learnerIds),
      ])
    : [{ data: [] }, { data: [] }];
  const studentById = new Map((students ?? []).map((s) => [s.id, s]));
  // Who joined each class that has ended, so "Done" only means the class really happened.
  const endedIds = (weekBookings ?? []).filter((b) => b.ends_at <= now.toISOString()).map((b) => b.id);
  const { data: attendance } = endedIds.length
    ? await supabase.from("class_attendance").select("booking_id, role").eq("event", "joined").in("booking_id", endedIds)
    : { data: [] as { booking_id: string; role: string }[] };
  const joined = (id: string, role: "teacher" | "learner") => Boolean(attendance?.some((a) => a.booking_id === id && a.role === role));
  const learnerById = new Map((learners ?? []).map((l) => [l.id, l]));
  const balanceByStudent = new Map((balances ?? []).map((b) => [b.student_id, b]));
  const subjectsByStudent = new Map<string, string[]>();
  for (const p of payments ?? []) if (p.student_id && !subjectsByStudent.has(p.student_id)) subjectsByStudent.set(p.student_id, p.subjects ?? []);

  const classes: CalendarClass[] = (weekBookings ?? []).map((b) => {
    const bal = balanceByStudent.get(b.student_id);
    const learner = learnerById.get(b.learner_id);
    return {
      id: b.id,
      startsAt: b.starts_at,
      endsAt: b.ends_at,
      studentName: studentById.get(b.student_id)?.first_name ?? "Learner",
      payerName: learner?.full_name ?? null,
      learnerTz: learner?.timezone ?? null,
      subject: subjectLine(subjectsByStudent.get(b.student_id) ?? []),
      creditsLeft: bal ? bal.credits_purchased - bal.credits_used : 0,
      creditsBought: bal?.credits_purchased ?? 0,
      colour: colourFor(b.student_id),
      ended: endedIds.includes(b.id)
        ? (({ chip, line }) => ({ chip, line }))(
            pastClassOutcome(
              {
                status: "booked",
                cancelledBy: null,
                creditReturned: b.credit_returned,
                learnerJoined: joined(b.id, "learner"),
                teacherJoined: joined(b.id, "teacher"),
                moved: Boolean(b.rescheduled_at),
              },
              studentById.get(b.student_id)?.first_name ?? "The learner",
              (learner?.full_name ?? "").trim().split(/\s+/)[0] || "the parent",
            ),
          )
        : undefined,
    };
  });

  // Free times learners can still book this week, and every free time the teacher could move a class to.
  const busy = futureBusy ?? [];
  const learnerSlots = computeSlots({ availability, timezone: tz, busy, now });
  const freeThisWeek = learnerSlots.filter((s) => !s.tooSoon && s.start >= weekStart.toISOString() && s.start < weekEnd.toISOString()).length;
  const moveSlots = computeSlots({ availability, timezone: tz, busy, now, minNoticeHours: 0 }).map((s) => s.start);

  return (
    <div className="flex min-h-screen">
      <Sidebar current="/schedule" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/schedule" />
        <CalendarView
          key={week}
          week={week}
          today={today}
          timezone={tz}
          nowIso={now.toISOString()}
          bands={availabilityBands(availability, tz, week, 7)}
          classes={classes}
          freeThisWeek={freeThisWeek}
          moveSlots={moveSlots}
          hasAvailability={Object.keys(availability.weekly).length > 0}
        />
      </div>
    </div>
  );
}
