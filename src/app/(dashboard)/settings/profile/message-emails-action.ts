"use server";

import { getUserId } from "@/lib/auth/dal";

/** Teacher email switches: "a student sent a message" and the 7 AM summary of work to mark. */
export async function setTeacherEmailSetting(setting: "email_messages" | "email_daily_summary", on: boolean) {
  const { supabase, userId } = await getUserId();
  if (!userId || typeof on !== "boolean" || (setting !== "email_messages" && setting !== "email_daily_summary")) return { ok: false as const };
  // RLS: teachers update only their own row.
  const { error } = await supabase.from("teachers").update(setting === "email_messages" ? { email_messages: on } : { email_daily_summary: on }).eq("id", userId);
  return { ok: !error };
}
