"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isValidTimezone } from "@/lib/availability";
import { getUserId } from "@/lib/auth/dal";
import { getSiteUrl } from "@/lib/auth/site-url";
import { emailAccountClosed } from "@/lib/class-emails";
import { LEARNER_LEVELS } from "@/lib/learner-options";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteConfig } from "@/lib/site-config";

export type Result = { ok: true; message?: string } | { ok: false; error: string };

async function requireLearner() {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");
  const { data: learner } = await supabase.from("learners").select("*").eq("id", userId).maybeSingle();
  if (!learner) redirect("/login");
  return { supabase, learner };
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

// --- Your details ---------------------------------------------------------------------------------

export async function saveDetails(input: { fullName: string; email: string; phone: string; timezone: string }): Promise<Result> {
  const { supabase, learner } = await requireLearner();
  const fullName = clean(input?.fullName, 80);
  if (fullName.length < 2) return { ok: false, error: "Please enter your full name." };
  const phone = clean(input?.phone, 30);
  if (phone && !/^\+?[0-9 ()-]{7,30}$/.test(phone)) return { ok: false, error: "That phone number doesn't look right." };
  if (!isValidTimezone(input?.timezone)) return { ok: false, error: "Please choose your time zone." };

  const { error } = await supabase.from("learners").update({ full_name: fullName, phone: phone || null, timezone: input.timezone }).eq("id", learner.id);
  if (error) return { ok: false, error: "We couldn't save your details. Please try again." };

  let message = "Saved.";
  const email = clean(input?.email, 254).toLowerCase();
  if (email && email !== learner.email.toLowerCase()) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That email address doesn't look right." };
    const site = await getSiteUrl();
    const { error: e } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${site}/auth/callback?next=/learn/settings` });
    if (e) return { ok: false, error: e.message.includes("already") ? "Another account already uses that email." : "We couldn't change your email. Please try again." };
    message = `Saved. We've sent a link to ${email}. Your email changes once you click it.`;
  }
  revalidatePath("/learn", "layout");
  return { ok: true, message };
}

// --- Learners -------------------------------------------------------------------------------------

type StudentInput = { firstName: string; lastName?: string; age?: number | null; level?: string; subject?: string };

function cleanStudent(input: StudentInput) {
  const firstName = clean(input?.firstName, 40);
  if (!firstName) return { error: "Please enter their first name." } as const;
  const age = input?.age == null || (input.age as unknown) === "" ? null : Number(input.age);
  if (age !== null && (!Number.isInteger(age) || age < 3 || age > 120)) return { error: "Please enter an age between 3 and 120." } as const;
  const level = typeof input?.level === "string" && LEARNER_LEVELS.includes(input.level as never) ? input.level : null;
  return { value: { first_name: firstName, last_name: clean(input?.lastName, 40) || null, age, level, subject: clean(input?.subject, 60) || null } } as const;
}

export async function addChild(input: StudentInput & { consent: boolean }): Promise<Result> {
  const { supabase, learner } = await requireLearner();
  if (input?.consent !== true) return { ok: false, error: "Please tick the box to confirm you're their parent or guardian." };
  const c = cleanStudent(input);
  if ("error" in c) return { ok: false, error: c.error as string };
  const { error } = await supabase
    .from("students")
    .insert({ learner_id: learner.id, ...c.value, is_self: false, guardian_consent_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.hint === "too_many_students" ? "You can add up to 10 learners." : "We couldn't add them. Please try again." };
  revalidatePath("/learn", "layout");
  return { ok: true };
}

export async function updateChild(studentId: string, input: StudentInput): Promise<Result> {
  const { supabase, learner } = await requireLearner();
  const c = cleanStudent(input);
  if ("error" in c) return { ok: false, error: c.error as string };
  // RLS: only the account's own learners can be changed.
  const { data, error } = await supabase.from("students").update(c.value).eq("id", studentId).eq("learner_id", learner.id).select("id");
  if (error || !data?.length) return { ok: false, error: "We couldn't save that. Please try again." };
  revalidatePath("/learn", "layout");
  return { ok: true };
}

// --- Emails and classroom -----------------------------------------------------------------------------

const PREFS = ["email_day_before", "email_hour_before", "email_summaries", "email_running_low", "save_data_default", "marketing", "email_messages", "email_child_messages", "email_schoolwork", "email_child_schoolwork"] as const;
export type Pref = (typeof PREFS)[number];

export async function setPreference(pref: Pref, on: boolean): Promise<Result> {
  const { supabase, learner } = await requireLearner();
  if (!PREFS.includes(pref) || typeof on !== "boolean") return { ok: false, error: "Something didn't look right." };
  const update =
    pref === "marketing"
      ? { marketing_opt_in: on, marketing_opt_in_at: on ? new Date().toISOString() : null }
      : ({ [pref]: on } as Partial<Record<Exclude<Pref, "marketing">, boolean>>);
  const { error } = await supabase.from("learners").update(update).eq("id", learner.id);
  if (error) return { ok: false, error: "We couldn't save that. Please try again." };
  return { ok: true };
}

// --- Sign-in --------------------------------------------------------------------------------------

export async function changePassword(password: string): Promise<Result> {
  const { supabase } = await requireLearner();
  if (typeof password !== "string" || password.length < 8) return { ok: false, error: "Use at least 8 characters." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, error: error.message.includes("different") ? "Choose a password you haven't used before." : "We couldn't change your password. Please try again." };
  return { ok: true, message: "Password changed." };
}

// --- Delete account ----------------------------------------------------------------------------------

/**
 * Deletes the account: future classes are cancelled (teachers are told), then the login, account,
 * learners, bookings and ledger are deleted. Payment records stay (the law requires them), without the link to the account.
 */
export async function deleteAccount(confirm: string): Promise<Result> {
  const { supabase, learner } = await requireLearner();
  if (confirm !== "DELETE") return { ok: false, error: "Type DELETE to confirm." };
  const admin = createAdminClient();

  const { data: future } = await admin
    .from("bookings")
    .select("*")
    .eq("learner_id", learner.id)
    .eq("status", "booked")
    .gt("starts_at", new Date().toISOString())
    .order("starts_at");
  for (const b of future ?? []) {
    await admin.rpc("cancel_booking", { p_booking_id: b.id, p_by: "learner", p_return: false, p_message: "Account closed" });
  }
  // One email per teacher listing the cancelled classes.
  const byTeacher = new Map<string, typeof future>();
  for (const b of future ?? []) byTeacher.set(b.teacher_id, [...(byTeacher.get(b.teacher_id) ?? []), b]);
  const { data: kids } = await admin.from("students").select("id, first_name").eq("learner_id", learner.id);
  for (const [teacherId, list] of byTeacher) {
    await emailAccountClosed(teacherId, learner.full_name, (list ?? []).map((b) => ({ startsAt: b.starts_at, name: kids?.find((k) => k.id === b.student_id)?.first_name ?? "A learner" }))).catch(() => {});
  }

  // Children's own sign-ins go with the account.
  const { data: childLogins } = await admin.from("students").select("user_id").eq("learner_id", learner.id).not("user_id", "is", null);
  for (const c of childLogins ?? []) if (c.user_id) await admin.auth.admin.deleteUser(c.user_id).catch(() => {});

  const { error } = await admin.auth.admin.deleteUser(learner.id);
  if (error) {
    console.error("Deleting account failed", error.message);
    return { ok: false, error: `We couldn't delete your account. Please email ${siteConfig.contactEmail} and we'll do it for you.` };
  }
  await supabase.auth.signOut().catch(() => {});
  redirect("/?account=deleted");
}
