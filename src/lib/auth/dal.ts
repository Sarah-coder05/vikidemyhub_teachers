import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Learner, Student } from "@/types/database";
import { nextStepPath, STEP_COLUMNS, type StepPath } from "./steps";

/**
 * The signed-in teacher's row. Redirects to /login if nobody is signed in.
 * Pass `step` to also make sure the teacher belongs on that page (terms → onboarding → dashboard);
 * the proxy only guards page loads, not pages rendered straight after a Server Action redirect.
 * Reads cookies, so call it inside a <Suspense> boundary (Cache Components).
 */
export async function getCurrentTeacher(step?: StepPath) {
  // Signed-in pages are per person: render at request time, so the clock (free month, "today") never runs while prerendering.
  await connection();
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

/** Where the signed-in person should go next (teachers: their next step; learners: /learn). */
export async function getNextStepPath(): Promise<StepPath | "/learn" | "/login"> {
  const { supabase, userId } = await getUserId();
  if (!userId) return "/login";
  const { data } = await supabase.from("teachers").select(STEP_COLUMNS).eq("id", userId).maybeSingle();
  if (data) return nextStepPath(data);
  const { data: learner } = await supabase.from("learners").select("id").eq("id", userId).maybeSingle();
  if (learner) return "/learn";
  const { data: child } = await supabase.from("students").select("id").eq("user_id", userId).maybeSingle();
  if (child) return "/learn";
  return nextStepPath(null);
}

/**
 * The signed-in learner's row. Sends teachers to their dashboard and everyone else to /login.
 * Reads cookies, so call it inside a <Suspense> boundary.
 */
export async function getCurrentLearner() {
  await connection();
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: learner } = await supabase.from("learners").select("*").eq("id", userId).maybeSingle();
  if (learner) return learner;
  // A child signed in as themselves: these pages (payments, booking, receipts) are the parent's.
  const { data: child } = await supabase.from("students").select("id").eq("user_id", userId).maybeSingle();
  if (child) redirect("/learn");
  const { data: teacher } = await supabase.from("teachers").select("id").eq("id", userId).maybeSingle();
  redirect(teacher ? "/dashboard" : "/login");
}

export type LearnerViewer =
  | { kind: "parent"; userId: string; learner: Learner }
  /** A child signed in as themselves. `learner` is their parent's account (server use only: never send it to the browser whole). */
  | { kind: "child"; userId: string; learner: Learner; student: Student };

/**
 * Who is using the learner area: the account holder (a parent or an adult learner), or a child with their own sign-in.
 * Sends teachers to their dashboard and everyone else to /login. Reads cookies, so call it inside <Suspense>.
 */
export async function getLearnerViewer(): Promise<LearnerViewer> {
  await connection();
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: learner } = await supabase.from("learners").select("*").eq("id", userId).maybeSingle();
  if (learner) return { kind: "parent", userId, learner };
  const { data: student } = await supabase.from("students").select("*").eq("user_id", userId).maybeSingle();
  if (student) {
    const { data: parent } = await createAdminClient().from("learners").select("*").eq("id", student.learner_id).single();
    if (parent) return { kind: "child", userId, learner: parent, student };
  }
  const { data: teacher } = await supabase.from("teachers").select("id").eq("id", userId).maybeSingle();
  redirect(teacher ? "/dashboard" : "/login");
}
