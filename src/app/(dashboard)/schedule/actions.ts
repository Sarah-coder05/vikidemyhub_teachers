"use server";

import { redirect } from "next/navigation";
import { getUserId } from "@/lib/auth/dal";
import { bookingError, loadTeacherSchedule, openSlots } from "@/lib/bookings";
import { classPeople, emailClassCancelled, emailClassMoved } from "@/lib/class-emails";
import { createAdminClient } from "@/lib/supabase/admin";

export type TeacherChangeResult = { ok: true } | { ok: false; error: string };

async function ownBooking(bookingId: string) {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");
  if (typeof bookingId !== "string") return null;
  // RLS: only the teacher's own classes.
  const { data } = await supabase.from("bookings").select("*").eq("id", bookingId).eq("teacher_id", userId).maybeSingle();
  return data;
}

/** The teacher cancels a class that hasn't started. It always goes back into the learner's bundle. */
export async function teacherCancelClass(bookingId: string, message?: string): Promise<TeacherChangeResult> {
  const booking = await ownBooking(bookingId);
  if (!booking || booking.status !== "booked") return { ok: false, error: "That class has already been cancelled." };
  if (Date.parse(booking.starts_at) <= Date.now()) return { ok: false, error: "This class has already started." };

  const note = typeof message === "string" ? message.trim().slice(0, 500) : "";
  const { error } = await createAdminClient().rpc("cancel_booking", { p_booking_id: booking.id, p_by: "teacher", p_return: true, p_message: note || null });
  if (error) return { ok: false, error: bookingError(error) };

  const people = await classPeople(booking);
  if (people) await emailClassCancelled(people, booking.starts_at, "teacher", note || null).catch(() => {});
  return { ok: true };
}

/** The teacher moves a class that hasn't started to another free time in their availability. */
export async function teacherRescheduleClass(bookingId: string, newStart: string): Promise<TeacherChangeResult> {
  const booking = await ownBooking(bookingId);
  if (!booking || booking.status !== "booked") return { ok: false, error: "That class has been cancelled." };
  const now = new Date();
  if (Date.parse(booking.starts_at) <= now.getTime()) return { ok: false, error: "This class has already started." };
  const t = Date.parse(newStart);
  if (Number.isNaN(t)) return { ok: false, error: "Please pick a new time." };
  const target = new Date(t).toISOString();

  const schedule = await loadTeacherSchedule(booking.teacher_id, now);
  if (!schedule) return { ok: false, error: "Something went wrong. Please try again." };
  const free = openSlots(schedule, now, { minNoticeHours: 0, ignoreBookingId: booking.id }).some((s) => s.start === target);
  if (!free) return { ok: false, error: "That time isn't free any more. Please pick another." };

  const { error } = await createAdminClient().rpc("reschedule_booking", { p_booking_id: booking.id, p_starts_at: target });
  if (error) return { ok: false, error: bookingError(error) };

  const people = await classPeople(booking);
  if (people) await emailClassMoved(people, booking.starts_at, target, "teacher").catch(() => {});
  return { ok: true };
}
