import "server-only";
import { availabilityFromRow, todayIn, type AvailabilityValue } from "./availability";
import { addDays, computeSlots, type Slot } from "./slots";
import { createAdminClient } from "./supabase/admin";
import type { Booking } from "@/types/database";


export type TeacherSchedule = {
  teacher: { id: string; full_name: string | null; email: string; photo_url: string | null; timezone: string; public_slug: string | null; suspended_at: string | null };
  availability: AvailabilityValue;
  /** Booked (not cancelled) classes that haven't ended, plus the window ahead. */
  busy: Pick<Booking, "id" | "starts_at" | "ends_at">[];
};

/** A teacher's availability and taken times. Server-only (uses the service role). */
export async function loadTeacherSchedule(teacherId: string, now: Date): Promise<TeacherSchedule | null> {
  const admin = createAdminClient();
  const [{ data: teacher }, { data: row }, { data: busy }] = await Promise.all([
    admin.from("teachers").select("id, full_name, email, photo_url, timezone, public_slug, suspended_at").eq("id", teacherId).maybeSingle(),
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

/** Friendly message for errors from the booking functions. */
export function bookingError(e: { code?: string; hint?: string | null; message?: string } | null) {
  if (!e) return "Something went wrong. Please try again.";
  if (e.code === "23P01") return "Someone just booked one of those times. Please pick again.";
  if (e.hint === "balance") return "There aren't enough class credits left for all those times.";
  if (e.hint === "not_booked") return "That class has already been cancelled.";
  if (e.hint === "suspended") return "This teacher isn't taking new bookings right now. Your classes already booked stay as they are.";
  return "We couldn't book that. Please try again.";
}
