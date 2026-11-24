"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isValidTimezone } from "@/lib/availability";
import { getUserId } from "@/lib/auth/dal";
import { bookingError, loadTeacherSchedule, openSlots } from "@/lib/bookings";
import { creditCounts, classPeople, emailClassCancelled, emailClassesBooked, emailClassesMovedToSibling, emailClassMoved } from "@/lib/class-emails";
import { changeRule } from "@/lib/learner-rules";
import { createAdminClient } from "@/lib/supabase/admin";

async function requireLearner() {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");
  const { data: learner } = await supabase.from("learners").select("id, timezone").eq("id", userId).maybeSingle();
  if (!learner) redirect("/login");
  return { supabase, learner };
}

/** Remember the learner's time zone (from their device) so emails show their times. */
async function rememberTimezone(learnerId: string, current: string | null, zone: unknown) {
  if (isValidTimezone(zone) && zone !== current) {
    await createAdminClient().from("learners").update({ timezone: zone }).eq("id", learnerId);
  }
}

export type BookResult = { ok: true; starts: string[] } | { ok: false; error: string; refresh?: boolean };

export async function bookClasses(studentId: string, teacherId: string, starts: string[], timezone: string): Promise<BookResult> {
  const { supabase, learner } = await requireLearner();
  if (typeof studentId !== "string" || typeof teacherId !== "string" || !Array.isArray(starts)) {
    return { ok: false, error: "Something didn't look right. Please refresh and try again." };
  }
  const picked = [...new Set(starts.filter((s): s is string => typeof s === "string"))];
  if (!picked.length) return { ok: false, error: "Pick at least one time." };
  if (picked.length > 60) return { ok: false, error: "That's too many at once." };

  // RLS: only finds the learner's own student and balance.
  const [{ data: student }, { data: balance }] = await Promise.all([
    supabase.from("students").select("id").eq("id", studentId).eq("learner_id", learner.id).maybeSingle(),
    supabase.from("credit_balances").select("*").eq("student_id", studentId).eq("teacher_id", teacherId).maybeSingle(),
  ]);
  if (!student || !balance) return { ok: false, error: "We couldn't find those classes. Please refresh and try again." };
  const left = balance.credits_purchased - balance.credits_used;
  if (picked.length > left) return { ok: false, error: `You have ${left} ${left === 1 ? "class credit" : "class credits"} left, so you can book up to ${left} ${left === 1 ? "class" : "classes"}.` };

  // Check every time against the teacher's availability right now (never trust the browser).
  const now = new Date();
  const schedule = await loadTeacherSchedule(teacherId, now);
  if (!schedule) return { ok: false, error: "We couldn't find this teacher." };
  const open = new Set(openSlots(schedule, now).filter((s) => !s.tooSoon).map((s) => s.start));
  const normalised = picked.map((s) => {
    const t = Date.parse(s);
    return Number.isNaN(t) ? "" : new Date(t).toISOString();
  });
  if (normalised.some((s) => !open.has(s))) {
    return { ok: false, refresh: true, error: "One of those times was just taken or is no longer free. Please pick again." };
  }

  const admin = createAdminClient();
  const { data: rows, error } = await admin.rpc("book_classes", {
    p_learner_id: learner.id,
    p_student_id: studentId,
    p_teacher_id: teacherId,
    p_starts: normalised.sort(),
  });
  if (error) {
    console.warn("book_classes failed", error.code, error.hint, error.message);
    return { ok: false, refresh: error.code === "23P01", error: bookingError(error) };
  }

  await rememberTimezone(learner.id, learner.timezone, timezone);
  const booked = (rows ?? []).map((r) => r.starts_at);
  const people = await classPeople({ teacher_id: teacherId, learner_id: learner.id, student_id: studentId });
  if (people) {
    await emailClassesBooked(people, booked.length ? booked : normalised, (rows ?? []).map((r) => r.id)).catch((e: unknown) =>
      console.warn("Booking emails failed", e instanceof Error ? e.message : e),
    );
  }
  revalidatePath("/learn", "layout");
  return { ok: true, starts: booked.length ? booked : normalised };
}

export type ChangeResult = { ok: true } | { ok: false; error: string; refresh?: boolean };

/** Learner cancels: only 24 hours or more ahead, and they get the class credit back. */
export async function cancelClass(bookingId: string, reason?: string): Promise<ChangeResult & { creditsLeft?: number }> {
  const { supabase, learner } = await requireLearner();
  const { data: booking } = await supabase.from("bookings").select("*").eq("id", bookingId).eq("learner_id", learner.id).maybeSingle();
  if (!booking || booking.status !== "booked") return { ok: false, refresh: true, error: "That class has already been cancelled." };
  if (changeRule(booking.starts_at, new Date()) !== "cancel_or_move") {
    return { ok: false, error: "Too late to cancel. Classes can be cancelled 24 hours or more before they start. You can still move it up to 1 hour before." };
  }
  const message = typeof reason === "string" ? reason.trim().slice(0, 500) : "";
  const { error } = await createAdminClient().rpc("cancel_booking", { p_booking_id: bookingId, p_by: "learner", p_return: true, p_message: message || null });
  if (error) return { ok: false, refresh: true, error: bookingError(error) };

  const people = await classPeople(booking);
  if (people) await emailClassCancelled(people, booking.starts_at, "learner", message || null).catch(() => {});
  const counts = await creditCounts(booking.student_id, booking.teacher_id);
  revalidatePath("/learn", "layout");
  return { ok: true, creditsLeft: counts.creditsLeft };
}

/** Learner moves a class: up to 1 hour before it starts, to any free time the teacher offers. */
export async function rescheduleClass(bookingId: string, newStart: string, timezone: string, reason?: string): Promise<ChangeResult> {
  const { supabase, learner } = await requireLearner();
  const { data: booking } = await supabase.from("bookings").select("*").eq("id", bookingId).eq("learner_id", learner.id).maybeSingle();
  if (!booking || booking.status !== "booked") return { ok: false, refresh: true, error: "That class has been cancelled." };
  const now = new Date();
  if (changeRule(booking.starts_at, now) === "locked") {
    return { ok: false, error: "Classes can be moved up to 1 hour before they start." };
  }
  const t = Date.parse(newStart);
  if (Number.isNaN(t)) return { ok: false, error: "Please pick a new time." };
  const target = new Date(t).toISOString();

  const schedule = await loadTeacherSchedule(booking.teacher_id, now);
  if (!schedule) return { ok: false, error: "We couldn't find this teacher." };
  const open = openSlots(schedule, now, { ignoreBookingId: booking.id }).some((s) => s.start === target && !s.tooSoon);
  if (!open) return { ok: false, refresh: true, error: "That time was just taken or is no longer free. Please pick another." };

  // One update: the class keeps its place in the bundle and simply gets the new time.
  const { error } = await createAdminClient().rpc("reschedule_booking", { p_booking_id: bookingId, p_starts_at: target });
  if (error) return { ok: false, refresh: true, error: bookingError(error) };

  await rememberTimezone(learner.id, learner.timezone, timezone);
  const people = await classPeople(booking);
  if (people) await emailClassMoved(people, booking.starts_at, target, "learner", typeof reason === "string" ? reason.slice(0, 500) : null).catch(() => {});
  revalidatePath("/learn", "layout");
  return { ok: true };
}

export type SimpleResult = { ok: true } | { ok: false; error: string };

/** Moves unused (not booked) classes with one teacher from one of the learner's students to another. */
export async function moveClasses(fromStudent: string, toStudent: string, teacherId: string, count: number): Promise<SimpleResult> {
  const { learner } = await requireLearner();
  if (![fromStudent, toStudent, teacherId].every((v) => typeof v === "string") || !Number.isInteger(count) || count < 1 || count > 100) {
    return { ok: false, error: "Something didn't look right. Please refresh and try again." };
  }
  const { error } = await createAdminClient().rpc("move_credits", {
    p_learner_id: learner.id,
    p_from_student: fromStudent,
    p_to_student: toStudent,
    p_teacher_id: teacherId,
    p_count: count,
  });
  if (error) {
    return {
      ok: false,
      error: error.hint === "balance" ? "There aren't that many unused class credits to move. Only class credits not yet booked can move." : "We couldn't move the class credits. Please try again.",
    };
  }
  const admin = createAdminClient();
  const [{ data: kids }, { data: teacher }, { data: me }] = await Promise.all([
    admin.from("students").select("id, first_name").in("id", [fromStudent, toStudent]),
    admin.from("teachers").select("email, full_name").eq("id", teacherId).maybeSingle(),
    admin.from("learners").select("full_name").eq("id", learner.id).maybeSingle(),
  ]);
  const nameOf = (id: string) => kids?.find((k) => k.id === id)?.first_name ?? "another child";
  if (teacher) await emailClassesMovedToSibling(teacher, me?.full_name ?? null, nameOf(fromStudent), nameOf(toStudent), count).catch(() => {});
  revalidatePath("/learn", "layout");
  return { ok: true };
}
