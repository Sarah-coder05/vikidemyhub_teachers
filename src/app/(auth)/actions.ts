"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { isUsername, normaliseUsername } from "@/lib/child-sign-in";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { EVENT_COOKIE } from "@/lib/analytics/rules";
import { getNextStepPath } from "@/lib/auth/dal";
import { getSiteUrl, safeNextPath } from "@/lib/auth/site-url";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal";
import { createClient } from "@/lib/supabase/server";

export type FormState =
  | {
      error?: string;
      message?: string;
      unconfirmedEmail?: string;
      /** Submitted values (never passwords), so fields keep them after React resets the form. */
      fields?: Record<string, string>;
    }
  | undefined;

const MIN_PASSWORD = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function field(formData: FormData, name: string) {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
}

const CONSENT_REQUIRED = "Please agree to the Terms of Service and Privacy Policy to continue.";

/** Reads the two consent checkboxes. Never trust the browser's `required`. */
function readConsent(formData: FormData) {
  return {
    accepted: formData.get("accept_terms") === "on",
    marketing: formData.get("marketing_opt_in") === "on",
  };
}

/** Leaves "an account was just created" for the browser's analytics to send (see src/lib/analytics). */
async function markSignedUp(value: "teacher_signed_up.email") {
  (await cookies()).set(EVENT_COOKIE, value, { path: "/", maxAge: 30 * 60, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const fullName = field(formData, "full_name");
  const email = field(formData, "email").toLowerCase();
  const password = formData.get("password");
  const fields = { full_name: fullName, email };

  if (!fullName) return { error: "Please enter your name.", fields };
  if (!EMAIL_RE.test(email)) return { error: "Please enter a valid email address.", fields };
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    return { error: `Password must be at least ${MIN_PASSWORD} characters.`, fields };
  }
  const consent = readConsent(formData);
  if (!consent.accepted) return { error: CONSENT_REQUIRED, fields };

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // The database trigger records consent (with its own timestamps) from this metadata.
      data: {
        full_name: fullName,
        terms_accepted: true,
        terms_version: TERMS_VERSION,
        privacy_version: PRIVACY_VERSION,
        marketing_opt_in: consent.marketing,
      },
      emailRedirectTo: `${siteUrl}/auth/callback?next=/onboarding`,
    },
  });

  if (error) return { error: error.message, fields };
  // Counted as a sign-up (a Google Ads conversion) by the next public page, only if the visitor accepted cookies.
  await markSignedUp("teacher_signed_up.email");
  // Supabase deliberately doesn't reveal whether the email already exists,
  // so every successful call goes to the same page.
  redirect(`/check-email?email=${encodeURIComponent(email)}`);
}

export async function logIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email").toLowerCase();
  const password = formData.get("password");
  const fields = { email };
  if (!email || typeof password !== "string" || !password) {
    return { error: "Please enter your email (or username) and password.", fields };
  }

  const supabase = await createClient();
  // A child signs in with the username their parent set up (no "@"). Look up the private address behind it;
  // an unknown username gets the same answer as a wrong password, so nobody can test which usernames exist.
  let loginEmail = email;
  if (isUsername(email)) {
    const { data: child } = await createAdminClient().from("students").select("user_id").eq("username", normaliseUsername(email)).maybeSingle();
    const user = child?.user_id ? (await createAdminClient().auth.admin.getUserById(child.user_id)).data.user : null;
    if (!user?.email) return { error: "Incorrect username or password.", fields };
    loginEmail = user.email;
  }
  const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password });

  if (error) {
    if (loginEmail !== email) return { error: "Incorrect username or password.", fields };
    if (error.code === "email_not_confirmed") {
      return {
        error: "Please confirm your email first. Check your inbox for the link.",
        unconfirmedEmail: email,
        fields,
      };
    }
    if (error.code === "invalid_credentials") return { error: "Incorrect email or password.", fields };
    return { error: error.message, fields };
  }
  // Straight to the right step: Server Action redirects bypass the proxy.
  // People who are fully set up go back to where they were (?next=, our own site only): a learner choosing a
  // bundle, or a tutor connecting Claude/ChatGPT on /oauth/consent. Teachers who still have a step to do
  // (accept the terms, onboarding) do that first.
  const dest = await getNextStepPath();
  const next = field(formData, "next");
  if (dest === "/learn" || dest === "/dashboard") redirect(safeNextPath(next, dest));
  // Updated terms come first, but keep ?next= (e.g. /oauth/consent?authorization_id=…) for after.
  if (dest === "/accept-terms" && next) redirect(`/accept-terms?next=${encodeURIComponent(safeNextPath(next))}`);
  if (dest === "/onboarding" && safeNextPath(next, "").startsWith("/oauth/")) redirect(safeNextPath(next));
  redirect(dest);
}

async function startGoogle(errorPath: string, next = "/dashboard") {
  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    // The callback checks ?next= again (our own site only); the proxy then sends anyone with a step to do there first.
    options: { redirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(safeNextPath(next))}` },
  });
  if (error || !data.url) redirect(`${errorPath}?error=google`);
  redirect(data.url);
}

/**
 * "Continue with Google" on the log-in and sign-up pages. Teachers who haven't accepted
 * the current Terms yet (every new Google account) are sent to /accept-terms afterwards.
 */
export async function signInWithGoogle(formData?: FormData) {
  const next = formData?.get("next");
  await startGoogle("/login", typeof next === "string" ? next : undefined);
}

export async function signUpWithGoogle() {
  await startGoogle("/signup");
}

/** /accept-terms: first Google sign-in from the log-in page, or a new Terms/Privacy version. */
export async function acceptTerms(_prev: FormState, formData: FormData): Promise<FormState> {
  const consent = readConsent(formData);
  if (!consent.accepted) return { error: CONSENT_REQUIRED };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  const { error } = await supabase.rpc("accept_terms", {
    p_terms_version: TERMS_VERSION,
    p_privacy_version: PRIVACY_VERSION,
    p_marketing_opt_in: consent.marketing,
  });
  if (error) return { error: "Couldn't save. Please try again." };
  const dest = await getNextStepPath();
  const next = field(formData, "next");
  // Back to ?next= once set up; a Claude/ChatGPT connection request (/oauth/…) needs only the terms.
  const back = next ? safeNextPath(next) : "";
  redirect(back && (dest === "/dashboard" || (dest === "/onboarding" && back.startsWith("/oauth/"))) ? back : dest);
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function resendConfirmation(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email").toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Please enter a valid email address." };

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${siteUrl}/auth/callback?next=/onboarding` },
  });
  if (error) return { error: error.message };
  return { message: `We sent a new confirmation link to ${email}.` };
}

export async function forgotPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email").toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Please enter a valid email address." };

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/callback?next=/reset-password`,
  });
  // Rate-limit errors are worth showing; anything else would leak whether the account exists.
  if (error && error.status === 429) return { error: "Too many requests. Please wait a minute and try again." };
  return { message: "If an account exists for that email, we've sent a link to reset your password." };
}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = formData.get("password");
  const confirm = formData.get("confirm_password");
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    return { error: `Password must be at least ${MIN_PASSWORD} characters.` };
  }
  if (!/\d/.test(password)) return { error: "Password must include a number." };
  if (password !== confirm) return { error: "Passwords don't match." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return { error: "Your reset link has expired. Please request a new one from Forgot password." };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "Please choose a different password from your current one." };
    return { error: error.message };
  }
  redirect(await getNextStepPath());
}
