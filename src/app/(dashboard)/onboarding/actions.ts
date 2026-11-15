"use server";

import { redirect } from "next/navigation";
import { getUserId } from "@/lib/auth/dal";
import { toE164 } from "@/lib/phone";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { CURRICULA, LEVELS } from "@/lib/teacher-options";

export type StepState = { error?: string; ok?: boolean } | undefined;

const MAX_ITEMS = 30;
const MAX_LEN = 60;

function text(formData: FormData, name: string) {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
}

function list(formData: FormData, name: string) {
  return formData
    .getAll(name)
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean);
}

function unique(values: string[]) {
  return [...new Set(values)];
}

/** Step 1: name, photo, optional phone. */
export async function saveAboutYou(_prev: StepState, formData: FormData): Promise<StepState> {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");

  const fullName = text(formData, "full_name");
  if (!fullName) return { error: "Please enter your name." };
  if (fullName.length > 120) return { error: "That name is too long." };

  const rawPhone = text(formData, "phone");
  const phone = rawPhone ? toE164(rawPhone) : null;
  if (rawPhone && !phone) {
    return { error: "Please enter a valid phone number, e.g. 0801 234 5678 or +44 7700 900123." };
  }

  // Only accept photos from this teacher's own folder in our avatars bucket,
  // or an existing photo URL we already stored (e.g. from Google).
  const photoUrl = text(formData, "photo_url") || null;
  const { data: current } = await supabase.from("teachers").select("photo_url").eq("id", userId).single();
  const ownAvatarPrefix = `${getSupabaseEnv().url}/storage/v1/object/public/avatars/${userId}/`;
  if (photoUrl && !photoUrl.startsWith(ownAvatarPrefix) && photoUrl !== current?.photo_url) {
    return { error: "Please upload your photo again." };
  }

  const { error } = await supabase
    .from("teachers")
    .update({ full_name: fullName, phone, photo_url: photoUrl })
    .eq("id", userId);
  if (error) return { error: "Couldn't save. Please try again." };
  return { ok: true };
}

/** Step 2: subjects, levels, curricula. */
export async function saveTeaching(_prev: StepState, formData: FormData): Promise<StepState> {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");

  const otherSubjects = text(formData, "other_subjects")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const subjects = unique([...list(formData, "subjects"), ...otherSubjects]);
  const levels = unique(list(formData, "levels")).filter((l) => (LEVELS as readonly string[]).includes(l));
  const curricula = unique(list(formData, "curricula")).filter((c) => (CURRICULA as readonly string[]).includes(c));

  if (subjects.length === 0) return { error: "Please choose at least one subject." };
  if (levels.length === 0) return { error: "Please choose at least one level." };
  if (subjects.length > MAX_ITEMS || subjects.some((s) => s.length > MAX_LEN)) {
    return { error: "Please shorten your subject list." };
  }

  const { error } = await supabase.from("teachers").update({ subjects, levels, curricula }).eq("id", userId);
  if (error) return { error: "Couldn't save. Please try again." };
  return { ok: true };
}

function isValidTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Step 3: timezone, then finish onboarding. */
export async function completeOnboarding(_prev: StepState, formData: FormData): Promise<StepState> {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");

  const timezone = text(formData, "timezone");
  if (!timezone || !isValidTimezone(timezone)) return { error: "Please choose your timezone." };

  const { error } = await supabase
    .from("teachers")
    .update({ timezone, onboarding_completed: true })
    .eq("id", userId);
  if (error) return { error: "Couldn't save. Please try again." };
  redirect("/dashboard");
}
