"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getUserId } from "@/lib/auth/dal";
import { STUDENT_COOKIE } from "@/lib/learner-context";

/** Remember which learner the account holder is looking at. */
export async function selectStudent(studentId: string) {
  const { supabase, userId } = await getUserId();
  if (!userId || typeof studentId !== "string") return;
  // RLS: only the account's own learners are found.
  const { data } = await supabase.from("students").select("id").eq("id", studentId).maybeSingle();
  if (!data) return;
  (await cookies()).set(STUDENT_COOKIE, studentId, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/learn", "layout");
}
