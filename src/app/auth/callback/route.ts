import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/site-url";
import { createClient } from "@/lib/supabase/server";
import { publicOrigin } from "@/lib/public-origin";
import { EVENT_COOKIE } from "@/lib/analytics/rules";

/**
 * Lands here from:
 * - Google sign-in and default email links:   ?code=...                 (PKCE)
 * - Email templates using the token hash:     ?token_hash=...&type=...  (works across devices)
 * Then continues to ?next= (e.g. /onboarding, /reset-password, /dashboard).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const origin = publicOrigin(request);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  let next = safeNextPath(searchParams.get("next"));

  if (searchParams.get("error")) {
    return NextResponse.redirect(`${origin}/login?error=link`);
  }

  const supabase = await createClient();
  let signedIn = false;

  if (tokenHash && type) {
    signedIn = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
    // If an email template uses the wrong link (e.g. a reset email with a "confirm" link),
    // try the other kind so the person isn't locked out, and send them to the matching page.
    if (!signedIn && (type === "email" || type === "recovery")) {
      const other: EmailOtpType = type === "email" ? "recovery" : "email";
      signedIn = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type: other })).error;
      if (signedIn) next = other === "recovery" ? "/reset-password" : next === "/reset-password" ? "/dashboard" : next;
    }
  } else if (code) {
    signedIn = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }

  if (!signedIn) {
    // Usually the link was opened in a different browser from the one used to sign up,
    // or it expired. For sign-up links the email is already confirmed, so logging in works.
    const reason = next === "/reset-password" ? "reset-link" : "link";
    return NextResponse.redirect(`${origin}/login?error=${reason}`);
  }

  // Learners (the email template always says next=/onboarding) go back to the teacher they
  // were joining, or to their own area. New Google teachers are sent to /accept-terms by the proxy.
  const { data } = await supabase.auth.getClaims();
  const meta = (data?.claims?.user_metadata ?? {}) as { account_type?: string; join_slug?: string };
  if (meta.account_type === "learner" && next !== "/reset-password") {
    const slug = typeof meta.join_slug === "string" && /^[a-z0-9-]{3,40}$/.test(meta.join_slug) ? meta.join_slug : null;
    return NextResponse.redirect(`${origin}${slug ? `/t/${slug}/buy` : "/learn"}`);
  }
  const res = NextResponse.redirect(`${origin}${next}`);
  // A brand-new Google account (created by this sign-in): counted as a teacher sign-up by the next public page,
  // only if the visitor accepted cookies.
  if (code && meta.account_type !== "learner") {
    const { data: u } = await supabase.auth.getUser();
    const created = Date.parse(u.user?.created_at ?? "");
    const signedIn = Date.parse(u.user?.last_sign_in_at ?? "");
    if (u.user?.app_metadata?.provider === "google" && Math.abs(signedIn - created) < 60_000) {
      res.cookies.set(EVENT_COOKIE, "teacher_signed_up.google", { path: "/", maxAge: 30 * 60, sameSite: "lax", secure: origin.startsWith("https:") });
    }
  }
  return res;
}
