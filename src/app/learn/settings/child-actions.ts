"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUserId } from "@/lib/auth/dal";
import { childLoginEmail, MIN_CHILD_PASSWORD, normaliseUsername, usernameError } from "@/lib/child-sign-in";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Result } from "./actions";

/** The parent (account holder) and one of their children who isn't the account holder themselves. */
async function requireParentOf(studentId: unknown) {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");
  const { data: learner } = await supabase.from("learners").select("id").eq("id", userId).maybeSingle();
  if (!learner) return null;
  if (typeof studentId !== "string") return null;
  // RLS: only the parent's own children come back.
  const { data: student } = await supabase.from("students").select("id, first_name, is_self, user_id, username").eq("id", studentId).eq("learner_id", learner.id).maybeSingle();
  if (!student || student.is_self) return null;
  return { learner, student };
}

const passwordError = (p: unknown) => (typeof p !== "string" || p.length < MIN_CHILD_PASSWORD ? `Use at least ${MIN_CHILD_PASSWORD} characters.` : p.length > 72 ? "Use 72 characters or fewer." : null);

/** The parent sets up a sign-in for a child: a username and password, no email needed. */
export async function setUpChildSignIn(studentId: string, input: { username: string; password: string }): Promise<Result> {
  const ctx = await requireParentOf(studentId);
  if (!ctx) return { ok: false, error: "We couldn't find that child on your account." };
  if (ctx.student.user_id) return { ok: false, error: `${ctx.student.first_name} already has a sign-in.` };
  const username = normaliseUsername(input?.username);
  const bad = usernameError(username) ?? passwordError(input?.password);
  if (bad) return { ok: false, error: bad };

  const admin = createAdminClient();
  const { data: taken } = await admin.from("students").select("id").eq("username", username).maybeSingle();
  if (taken) return { ok: false, error: "That username is taken. Try adding a number." };

  const { data: created, error } = await admin.auth.admin.createUser({
    email: childLoginEmail(username, ctx.student.id),
    password: input.password,
    email_confirm: true,
    user_metadata: { account_type: "child", full_name: ctx.student.first_name, parent_id: ctx.learner.id },
  });
  if (error || !created.user) {
    console.error("Child sign-in: createUser failed", error?.message);
    return { ok: false, error: "We couldn't set up the sign-in. Please try again." };
  }
  const { error: linkError } = await admin.from("students").update({ user_id: created.user.id, username }).eq("id", ctx.student.id).is("user_id", null);
  if (linkError) {
    await admin.auth.admin.deleteUser(created.user.id).catch(() => {});
    return { ok: false, error: linkError.code === "23505" ? "That username is taken. Try adding a number." : "We couldn't set up the sign-in. Please try again." };
  }
  revalidatePath("/learn/settings");
  return { ok: true, message: `${ctx.student.first_name} can now sign in with the username ${username}.` };
}

/** The parent sets a new password for a child (for when they forget it). */
export async function resetChildPassword(studentId: string, password: string): Promise<Result> {
  const ctx = await requireParentOf(studentId);
  if (!ctx?.student.user_id) return { ok: false, error: "We couldn't find that sign-in." };
  const bad = passwordError(password);
  if (bad) return { ok: false, error: bad };
  const { error } = await createAdminClient().auth.admin.updateUserById(ctx.student.user_id, { password });
  if (error) return { ok: false, error: "We couldn't change the password. Please try again." };
  return { ok: true, message: `New password set for ${ctx.student.first_name}.` };
}

/** The parent removes a child's sign-in. The child's classes and chat stay; they just can't sign in. */
export async function removeChildSignIn(studentId: string): Promise<Result> {
  const ctx = await requireParentOf(studentId);
  if (!ctx?.student.user_id) return { ok: false, error: "We couldn't find that sign-in." };
  const admin = createAdminClient();
  await admin.from("students").update({ user_id: null, username: null }).eq("id", ctx.student.id);
  await admin.auth.admin.deleteUser(ctx.student.user_id).catch(() => {});
  revalidatePath("/learn/settings");
  return { ok: true, message: `${ctx.student.first_name}'s sign-in was removed.` };
}

/** A child signed in as themselves changes their own password. */
export async function changeChildPassword(password: string): Promise<Result> {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");
  const { data: me } = await supabase.from("students").select("id").eq("user_id", userId).maybeSingle();
  if (!me) return { ok: false, error: "Please sign in again." };
  const bad = passwordError(password);
  if (bad) return { ok: false, error: bad };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, error: error.message.includes("different") ? "Choose a password you haven't used before." : "We couldn't change your password. Please try again." };
  return { ok: true, message: "Password changed." };
}
