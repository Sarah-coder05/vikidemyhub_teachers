import "server-only";
import { availabilityFromRow, todayIn, type AvailabilityValue } from "./availability";
import { escapeHtml, sendEmail } from "./email";
import { addDays, classTime, clock, computeSlots, type Slot } from "./slots";
import { createAdminClient } from "./supabase/admin";
import type { Booking } from "@/types/database";

const SITE = process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ? process.env.NEXT_PUBLIC_APP_URL : "https://teachers.vikidemyhub.com";

export type TeacherSchedule = {
  teacher: { id: string; full_name: string | null; email: string; photo_url: string | null; timezone: string; public_slug: string | null };
  availability: AvailabilityValue;
  /** Booked (not cancelled) classes that haven't ended, plus the window ahead. */
  busy: Pick<Booking, "id" | "starts_at" | "ends_at">[];
};

/** A teacher's availability and taken times. Server-only (uses the service role). */
export async function loadTeacherSchedule(teacherId: string, now: Date): Promise<TeacherSchedule | null> {
  const admin = createAdminClient();
  const [{ data: teacher }, { data: row }, { data: busy }] = await Promise.all([
    admin.from("teachers").select("id, full_name, email, photo_url, timezone, public_slug").eq("id", teacherId).maybeSingle(),
    admin.from("teacher_availability").select("*").eq("teacher_id", teacherId).maybeSingle(),
    admin
      .from("bookings")
      .select("id, starts_at, ends_at")
      .eq("teacher_id", teacherId)
      .eq("status", "booked")
      .gte("ends_at", new Date(now.getTime() - 3_600_000).toISOString())
      .lte("starts_at", new Date(now.getTime() + 70 * 86_400_000).toISOString()),
  ]);
  if (!teacher) return null;
  return { teacher, availability: availabilityFromRow(row, todayIn(teacher.timezone, now)), busy: busy ?? [] };
}

export function openSlots(s: TeacherSchedule, now: Date, opts: { minNoticeHours?: number; ignoreBookingId?: string } = {}): Slot[] {
  return computeSlots({ availability: s.availability, timezone: s.teacher.timezone, busy: s.busy, now, ...opts });
}

/** What the student's classes with this teacher are for (from their latest bundle). */
export async function subjectsFor(studentId: string, teacherId: string) {
  const { data } = await createAdminClient()
    .from("payments")
    .select("subjects")
    .eq("student_id", studentId)
    .eq("teacher_id", teacherId)
    .eq("status", "success")
    .order("paid_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.subjects ?? [];
}

/** "English" / "English and Maths" / "English, Maths and Physics" */
export function subjectLine(subjects: string[]) {
  if (subjects.length <= 1) return subjects[0] ?? "";
  return `${subjects.slice(0, -1).join(", ")} and ${subjects[subjects.length - 1]}`;
}

/** Monday of the week shown first on the learner's booking page (in the teacher's zone; the browser re-groups). */
export function bookingWindowEnd(s: TeacherSchedule, now: Date) {
  return addDays(todayIn(s.teacher.timezone, now), s.availability.bookAheadWeeks * 7);
}

// ---------------------------------------------------------------------------
// Emails (best effort: a failed email never undoes a booking)
// ---------------------------------------------------------------------------

function layout(body: string, footer: string) {
  return `<!doctype html><html><body style="margin:0;background:#f3f4f6;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#101828">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:552px;background:#ffffff;border-radius:16px">
<tr><td style="padding:24px 32px;border-bottom:1px solid #e5e7eb">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:10px"><img src="${SITE}/email/logo-mark.png" alt="" width="44" height="37" style="display:block"></td>
    <td style="line-height:1.15"><span style="font-size:15px;font-weight:600;color:#101828">Vikidemy Hub</span><br><span style="font-size:11px;font-weight:700;letter-spacing:1.2px;color:#11809f">TEACHERS</span></td>
  </tr></table>
</td></tr>
<tr><td style="padding:28px 32px 32px">${body}</td></tr></table>
<p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#4a5565;text-align:center">Vikidemy Hub · Lagos, Nigeria<br>${footer}</p>
</td></tr></table></body></html>`;
}

const p = (html: string, extra = "") => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#4a5565;${extra}">${html}</p>`;
const h1 = (html: string) => `<h1 style="margin:0 0 10px;font-size:26px;line-height:1.25;font-weight:500;color:#101828">${html}</h1>`;
const button = (href: string, label: string) =>
  `<a href="${href}" style="display:block;background:#11809f;color:#ffffff;text-align:center;text-decoration:none;font-weight:600;font-size:16px;padding:15px 20px;border-radius:12px;margin-top:8px">${label}</a>`;
const timeList = (items: string[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:12px;padding:10px 18px;margin:0 0 20px">${items
    .map((t) => `<tr><td style="padding:6px 0;font-size:15px;font-weight:600;color:#101828">${escapeHtml(t)}</td></tr>`)
    .join("")}</table>`;

const LEARNER_FOOTER = "You're getting this because you booked classes on Vikidemy Teachers.";
const TEACHER_FOOTER = "You're getting this because you teach on Vikidemy Teachers. Class emails can't be turned off.";

type People = {
  teacher: { email: string; full_name: string | null; timezone: string };
  learner: { email: string; full_name: string | null; timezone: string | null };
  studentName: string;
};

const first = (name: string | null | undefined, fallback = "there") => escapeHtml(name?.trim().split(/\s+/)[0] || fallback);
const zoneNote = (zone: string) => `Times are in ${escapeHtml((zone.split("/").pop() ?? zone).replaceAll("_", " "))} time.`;

/** Looks up the people on a booking, for emails. */
export async function bookingPeople(b: Pick<Booking, "teacher_id" | "learner_id" | "student_id">): Promise<People | null> {
  const admin = createAdminClient();
  const [{ data: teacher }, { data: learner }, { data: student }] = await Promise.all([
    admin.from("teachers").select("email, full_name, timezone").eq("id", b.teacher_id).maybeSingle(),
    admin.from("learners").select("email, full_name, timezone").eq("id", b.learner_id).maybeSingle(),
    admin.from("students").select("first_name").eq("id", b.student_id).maybeSingle(),
  ]);
  if (!teacher || !learner || !student) return null;
  return { teacher, learner, studentName: student.first_name };
}

export async function emailClassesBooked(people: People, starts: string[], subjects: string[]) {
  const { teacher, learner, studentName } = people;
  const student = escapeHtml(studentName);
  const n = starts.length;
  const classes = `${n} ${n === 1 ? "class" : "classes"}`;
  const learnerZone = learner.timezone || teacher.timezone;
  const subject = subjects.length ? ` (${escapeHtml(subjectLine(subjects))})` : "";

  await Promise.all([
    sendEmail({
      to: teacher.email,
      subject: `${studentName} booked ${classes} with you`,
      html: layout(
        `${p(`Hi ${first(teacher.full_name)},`, "font-size:15px;margin-bottom:6px")}${h1(`${student} booked ${classes}`)}${p(
          `${student}'s classes${subject} are in your calendar. ${zoneNote(teacher.timezone)}`,
        )}${timeList(starts.map((s) => classTime(s, teacher.timezone)))}${button(`${SITE}/schedule`, "Open my calendar")}`,
        TEACHER_FOOTER,
      ),
    }),
    sendEmail({
      to: learner.email,
      subject: `${classes} booked for ${studentName} with ${teacher.full_name?.split(" ")[0] ?? "your teacher"}`,
      html: layout(
        `${p(`Hi ${first(learner.full_name)},`, "font-size:15px;margin-bottom:6px")}${h1(`${classes} booked for ${student}`)}${p(
          `With ${escapeHtml(teacher.full_name ?? "your teacher")}. ${zoneNote(learnerZone)}`,
        )}${timeList(starts.map((s) => classTime(s, learnerZone)))}${p(
          "Need to change a time? Cancel 24 hours or more before a class and it goes back into your bundle. From 1 to 24 hours before, you can reschedule.",
          "font-size:14px",
        )}${button(`${SITE}/learn`, "See my classes")}`,
        LEARNER_FOOTER,
      ),
    }),
  ]);
}

/** Tells the other side that a class was cancelled. */
export async function emailClassCancelled(people: People, startsAt: string, by: "learner" | "teacher", returned: boolean) {
  const { teacher, learner, studentName } = people;
  const student = escapeHtml(studentName);
  const teacherFirst = first(teacher.full_name, "Your teacher");
  if (by === "teacher") {
    const zone = learner.timezone || teacher.timezone;
    await sendEmail({
      to: learner.email,
      subject: `${teacher.full_name?.split(" ")[0] ?? "Your teacher"} cancelled ${studentName}'s class`,
      html: layout(
        `${p(`Hi ${first(learner.full_name)},`, "font-size:15px;margin-bottom:6px")}${h1(`${teacherFirst} cancelled a class`)}${p(
          `${student}'s class on <strong>${escapeHtml(classTime(startsAt, zone, { weekday: "long" }))}</strong> won't go ahead. The class is back in ${student}'s bundle, so you can book another time. ${zoneNote(zone)}`,
        )}${button(`${SITE}/learn`, "Book another time")}`,
        LEARNER_FOOTER,
      ),
    });
  } else {
    await sendEmail({
      to: teacher.email,
      subject: `${studentName} cancelled a class`,
      html: layout(
        `${p(`Hi ${first(teacher.full_name)},`, "font-size:15px;margin-bottom:6px")}${h1(`${student} cancelled a class`)}${p(
          `The class on <strong>${escapeHtml(classTime(startsAt, teacher.timezone, { weekday: "long" }))}</strong> is cancelled and the time is free again. ${
            returned ? `It went back into ${student}'s bundle.` : ""
          } ${zoneNote(teacher.timezone)}`,
        )}${button(`${SITE}/schedule`, "Open my calendar")}`,
        TEACHER_FOOTER,
      ),
    });
  }
}

/** Tells the other side that a class moved. */
export async function emailClassMoved(people: People, from: string, to: string, by: "learner" | "teacher") {
  const { teacher, learner, studentName } = people;
  const student = escapeHtml(studentName);
  if (by === "teacher") {
    const zone = learner.timezone || teacher.timezone;
    await sendEmail({
      to: learner.email,
      subject: `${studentName}'s class has a new time`,
      html: layout(
        `${p(`Hi ${first(learner.full_name)},`, "font-size:15px;margin-bottom:6px")}${h1(`${student}'s class has a new time`)}${p(
          `${escapeHtml(teacher.full_name ?? "Your teacher")} moved the class from ${escapeHtml(classTime(from, zone))} to <strong>${escapeHtml(
            classTime(to, zone, { weekday: "long" }),
          )}</strong>. ${zoneNote(zone)}`,
        )}${p("If the new time doesn't work, you can reschedule it from your classes.", "font-size:14px")}${button(`${SITE}/learn`, "See my classes")}`,
        LEARNER_FOOTER,
      ),
    });
  } else {
    await sendEmail({
      to: teacher.email,
      subject: `${studentName} moved a class`,
      html: layout(
        `${p(`Hi ${first(teacher.full_name)},`, "font-size:15px;margin-bottom:6px")}${h1(`${student} moved a class`)}${p(
          `From ${escapeHtml(classTime(from, teacher.timezone))} to <strong>${escapeHtml(classTime(to, teacher.timezone, { weekday: "long" }))}</strong>. ${zoneNote(
            teacher.timezone,
          )}`,
        )}${button(`${SITE}/schedule`, "Open my calendar")}`,
        TEACHER_FOOTER,
      ),
    });
  }
}

/** "Your class starts in about an hour" to the learner and the teacher. */
export async function emailClassReminder(people: People, startsAt: string, subjects: string[]) {
  const { teacher, learner, studentName } = people;
  const student = escapeHtml(studentName);
  const teacherName = escapeHtml(teacher.full_name ?? "your teacher");
  const learnerZone = learner.timezone || teacher.timezone;
  const subject = subjects.length ? `${escapeHtml(subjectLine(subjects))} with ` : "Class with ";
  await Promise.all([
    sendEmail({
      to: learner.email,
      subject: `Reminder: ${studentName}'s class starts at ${clock(startsAt, learnerZone)}`,
      html: layout(
        `${p(`Hi ${first(learner.full_name)},`, "font-size:15px;margin-bottom:6px")}${h1(`${student}'s class starts in about an hour`)}${p(
          `${subject}${teacherName}, <strong>${escapeHtml(classTime(startsAt, learnerZone, { weekday: "long" }))}</strong>. ${zoneNote(learnerZone)}`,
        )}${p("Find a quiet spot with good internet, and have a notebook ready. It's too late to reschedule now, but you can still join a few minutes late.", "font-size:14px")}${button(`${SITE}/learn`, "See my classes")}`,
        LEARNER_FOOTER,
      ),
    }),
    sendEmail({
      to: teacher.email,
      subject: `Reminder: class with ${studentName} at ${clock(startsAt, teacher.timezone)}`,
      html: layout(
        `${p(`Hi ${first(teacher.full_name)},`, "font-size:15px;margin-bottom:6px")}${h1(`Class with ${student} in about an hour`)}${p(
          `${subjects.length ? `${escapeHtml(subjectLine(subjects))}, ` : ""}<strong>${escapeHtml(classTime(startsAt, teacher.timezone, { weekday: "long" }))}</strong>. ${zoneNote(teacher.timezone)}`,
        )}${button(`${SITE}/schedule`, "Open my calendar")}`,
        TEACHER_FOOTER,
      ),
    }),
  ]);
}

/**
 * Sends reminders for classes starting within the next 70 minutes that haven't had one.
 * Each booking is claimed first (reminder_sent_at set), so two runs never email twice.
 */
export async function sendDueReminders(now = new Date()) {
  const admin = createAdminClient();
  const { data: due, error } = await admin
    .from("bookings")
    .update({ reminder_sent_at: now.toISOString() })
    .eq("status", "booked")
    .is("reminder_sent_at", null)
    .gt("starts_at", now.toISOString())
    .lte("starts_at", new Date(now.getTime() + 70 * 60_000).toISOString())
    .select("*");
  if (error) throw new Error(error.message);
  let sent = 0;
  for (const b of due ?? []) {
    const people = await bookingPeople(b);
    if (!people) continue;
    await emailClassReminder(people, b.starts_at, await subjectsFor(b.student_id, b.teacher_id))
      .then(() => sent++)
      .catch((e) => console.warn("Reminder email failed", b.id, e instanceof Error ? e.message : e));
  }
  return { due: due?.length ?? 0, sent };
}

/** Friendly message for errors from the booking functions. */
export function bookingError(e: { code?: string; hint?: string | null; message?: string } | null) {
  if (!e) return "Something went wrong. Please try again.";
  if (e.code === "23P01") return "Someone just booked one of those times. Please pick again.";
  if (e.hint === "balance") return "There aren't enough classes left in this bundle for all those times.";
  if (e.hint === "not_booked") return "That class has already been cancelled.";
  return "We couldn't book that. Please try again.";
}
