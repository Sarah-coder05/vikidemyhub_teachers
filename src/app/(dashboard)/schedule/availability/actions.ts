"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { profileTag } from "@/lib/profile";
import { getUserId } from "@/lib/auth/dal";
import { cleanAvailability, isValidTimezone, todayIn, type AvailabilityValue } from "@/lib/availability";

export type AvailabilityResult = { ok: true } | { ok: false; error: string };

export async function saveAvailability(input: AvailabilityValue & { timezone: string }): Promise<AvailabilityResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");

  if (!isValidTimezone(input?.timezone)) return { ok: false, error: "Please choose your time zone." };
  const cleaned = cleanAvailability(input);
  if ("error" in cleaned) return { ok: false, error: cleaned.error };
  const v = cleaned.value;
  // Days off that have already ended don't matter any more.
  const today = todayIn(input.timezone);
  const daysOff = v.daysOff.filter((d) => d.to >= today);

  const { data: teacher } = await supabase.from("teachers").select("timezone, public_slug").eq("id", userId).maybeSingle();
  if (!teacher) redirect("/login");
  if (teacher.timezone !== input.timezone) {
    const { error } = await supabase.from("teachers").update({ timezone: input.timezone }).eq("id", userId);
    if (error) return { ok: false, error: "We couldn't save your time zone. Please try again." };
  }

  const { error } = await supabase.from("teacher_availability").upsert(
    {
      teacher_id: userId,
      weekly: v.weekly,
      min_notice_hours: v.minNoticeHours,
      book_ahead_weeks: v.bookAheadWeeks,
      break_minutes: v.breakMinutes,
      days_off: daysOff,
    },
    { onConflict: "teacher_id" },
  );
  if (error) {
    console.warn("Saving availability failed", error.message);
    return { ok: false, error: "We couldn't save. Please try again." };
  }
  // The public page only takes payments while there are hours to book, so refresh it now.
  if (teacher.public_slug) updateTag(profileTag(teacher.public_slug));
  return { ok: true };
}
