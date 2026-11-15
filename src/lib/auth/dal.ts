import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in teacher's row. Redirects to /login if nobody is signed in.
 * Reads cookies, so call it inside a <Suspense> boundary (Cache Components).
 */
export async function getCurrentTeacher() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: teacher, error } = await supabase.from("teachers").select("*").eq("id", userId).single();
  if (error || !teacher) redirect("/login");

  return teacher;
}

/** The signed-in user's id for Server Actions, or null. */
export async function getUserId() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub ?? null };
}
