import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { nextStepPath, STEP_COLUMNS, type StepPath } from "./steps";

/**
 * The signed-in teacher's row. Redirects to /login if nobody is signed in.
 * Pass `step` to also make sure the teacher belongs on that page (terms → onboarding → dashboard);
 * the proxy only guards page loads, not pages rendered straight after a Server Action redirect.
 * Reads cookies, so call it inside a <Suspense> boundary (Cache Components).
 */
export async function getCurrentTeacher(step?: StepPath) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: teacher, error } = await supabase.from("teachers").select("*").eq("id", userId).single();
  if (error || !teacher) redirect("/login");

  if (step) {
    const expected = nextStepPath(teacher);
    if (expected !== step) redirect(expected);
  }
  return teacher;
}

/** The signed-in user's id for Server Actions, or null. */
export async function getUserId() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub ?? null };
}

/** Where the signed-in teacher should go next. For redirects at the end of Server Actions. */
export async function getNextStepPath(): Promise<StepPath | "/login"> {
  const { supabase, userId } = await getUserId();
  if (!userId) return "/login";
  const { data } = await supabase.from("teachers").select(STEP_COLUMNS).eq("id", userId).maybeSingle();
  return nextStepPath(data);
}
