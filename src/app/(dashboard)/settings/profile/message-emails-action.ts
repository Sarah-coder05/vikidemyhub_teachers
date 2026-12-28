"use server";

import { getUserId } from "@/lib/auth/dal";

export async function setTeacherMessageEmails(on: boolean) {
  const { supabase, userId } = await getUserId();
  if (!userId || typeof on !== "boolean") return { ok: false as const };
  // RLS: teachers update only their own row.
  const { error } = await supabase.from("teachers").update({ email_messages: on }).eq("id", userId);
  return { ok: !error };
}
