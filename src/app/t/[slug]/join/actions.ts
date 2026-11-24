"use server";

import { redirect } from "next/navigation";
import { getSiteUrl } from "@/lib/auth/site-url";
import { GRADES } from "@/lib/grades";
import { STUDENT_NAME_MAX } from "@/lib/learner-options";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal";
import { getTeacherOffer } from "@/lib/offers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type JoinState = { error?: string; fields?: Record<string, string> } | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const CONSENT_REQUIRED = "Please agree to the Terms of Service and Privacy Policy to continue.";
const NOT_BOOKABLE = "This teacher isn't taking new learners right now.";

type Who = "me" | "child";

function text(fd: FormData, name: string) {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

/** The learner details shared by email and Google sign-up. Returns an error message or the clean values. */
function readLearner(
  input: { who: string; fullName: string; childName: string; level: string },
  /** The teacher's grades; the learner's grade must be one of them. */
  teacherGrades: readonly string[],
): { error: string } | { who: Who; fullName: string; studentName: string; level: string } {
  const who: Who = input.who === "me" ? "me" : "child";
  const fullName = input.fullName.slice(0, 80);
  const childName = input.childName.slice(0, STUDENT_NAME_MAX);
  const allowed: readonly string[] = teacherGrades.length ? teacherGrades : GRADES;
  const level = allowed.includes(input.level) ? input.level : "";
  if (!fullName) return { error: who === "child" ? "Please enter your name." : "Please enter your full name." };
  if (who === "child" && !childName) return { error: "Please enter your child's first name." };
  if (!level) return { error: "Please choose a grade." };
  const studentName = who === "child" ? childName : fullName.split(" ")[0].slice(0, STUDENT_NAME_MAX);
  return { who, fullName, studentName, level };
}

/** Email + password sign-up from a teacher's page. */
export async function signUpLearner(slug: string, _prev: JoinState, fd: FormData): Promise<JoinState> {
  const fields = {
    who: text(fd, "who"),
    full_name: text(fd, "full_name"),
    child_name: text(fd, "child_name"),
    level: text(fd, "level"),
    email: text(fd, "email").toLowerCase(),
  };
  const offer = await getTeacherOffer(slug);
  if (!offer) return { error: NOT_BOOKABLE, fields };

  const learner = readLearner(
    { who: fields.who, fullName: fields.full_name, childName: fields.child_name, level: fields.level },
    offer.grades,
  );
  if ("error" in learner) return { error: learner.error, fields };
  if (!EMAIL_RE.test(fields.email)) return { error: "Please enter a valid email address.", fields };
  const password = fd.get("password");
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    return { error: `Password must be at least ${MIN_PASSWORD} characters.`, fields };
  }
  if (fd.get("accept_terms") !== "on") return { error: CONSENT_REQUIRED, fields };

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { error } = await supabase.auth.signUp({
    email: fields.email,
    password,
    options: {
      // The database trigger creates the learner and their first student from this.
      data: {
        account_type: "learner",
        full_name: learner.fullName,
        student_first_name: learner.studentName,
        student_level: learner.level,
        student_is_self: learner.who === "me",
        join_slug: slug,
        terms_accepted: true,
        terms_version: TERMS_VERSION,
        privacy_version: PRIVACY_VERSION,
        marketing_opt_in: fd.get("marketing_opt_in") === "on",
      },
      emailRedirectTo: `${siteUrl}/auth/callback?next=/t/${slug}/buy`,
    },
  });
  if (error) return { error: error.message, fields };
  redirect(`/check-email?email=${encodeURIComponent(fields.email)}`);
}

export type ClaimInput = {
  who: string;
  fullName: string;
  childName: string;
  level: string;
  accepted: boolean;
  marketing: boolean;
};

/**
 * After "Continue with Google" on a teacher's page. Google sign-ups arrive with no learner
 * details, so the database makes them a (blank) teacher by default; this turns a brand-new
 * account into a learner. An existing learner just carries on; an existing teacher is refused.
 */
export async function claimLearnerAccount(slug: string, input: ClaimInput): Promise<{ error: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return { error: "Google sign-in didn't finish. Please try again." };
  const email = String(claims?.claims?.email ?? "");
  const meta = (claims?.claims?.user_metadata ?? {}) as { full_name?: string; name?: string };

  const offer = await getTeacherOffer(slug);
  if (!offer) return { error: NOT_BOOKABLE };

  const admin = createAdminClient();
  const { data: existingLearner } = await admin.from("learners").select("id").eq("id", userId).maybeSingle();
  if (existingLearner) redirect(`/t/${slug}/buy`);

  const learner = readLearner({
    who: String(input?.who ?? ""),
    fullName: String(input?.fullName ?? "").trim().replace(/\s+/g, " ") || (meta.full_name ?? meta.name ?? "").trim(),
    childName: String(input?.childName ?? "").trim().replace(/\s+/g, " "),
    level: String(input?.level ?? ""),
  }, offer.grades);
  if ("error" in learner) return { error: learner.error };
  if (input?.accepted !== true) return { error: CONSENT_REQUIRED };

  // Only a teacher row the database made moments ago for this Google sign-in may be replaced.
  const { data: teacher } = await admin
    .from("teachers")
    .select("id, created_at, onboarding_completed, public_slug, terms_accepted_at")
    .eq("id", userId)
    .maybeSingle();
  if (teacher) {
    const fresh = Date.now() - new Date(teacher.created_at).getTime() < 30 * 60 * 1000;
    const { count: payouts } = await admin
      .from("teacher_payout_accounts")
      .select("teacher_id", { count: "exact", head: true })
      .eq("teacher_id", userId);
    if (!fresh || teacher.onboarding_completed || teacher.public_slug || teacher.terms_accepted_at || payouts) {
      return {
        error:
          "This Google account is already a teacher account on Vikidemy Teachers. Please use a different Google account, or sign up with your email.",
      };
    }
    const { error } = await admin.from("teachers").delete().eq("id", userId);
    if (error) return { error: "We couldn't set up your account. Please try again." };
  }

  const now = new Date().toISOString();
  const marketing = input.marketing === true;
  const { error: learnerError } = await admin.from("learners").insert({
    id: userId,
    email,
    full_name: learner.fullName,
    terms_accepted_at: now,
    terms_version: TERMS_VERSION,
    privacy_version: PRIVACY_VERSION,
    cross_border_consent_at: now,
    marketing_opt_in: marketing,
    marketing_opt_in_at: marketing ? now : null,
  });
  if (learnerError) return { error: "We couldn't set up your account. Please try again." };
  await admin.from("students").insert({
    learner_id: userId,
    first_name: learner.studentName,
    level: learner.level,
    is_self: learner.who === "me",
  });
  // Mark the account as a learner's, so email links and future sign-ins treat it that way.
  await admin.auth.admin.updateUserById(userId, { user_metadata: { account_type: "learner", join_slug: slug } });
  // One clean move to choosing a bundle (handled by Next.js, no client-side race).
  redirect(`/t/${slug}/buy`);
}
