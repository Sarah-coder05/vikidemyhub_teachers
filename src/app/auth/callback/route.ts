import type { EmailOtpType } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { CONSENT_COOKIE, PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal";
import { safeNextPath } from "@/lib/auth/site-url";
import { createClient } from "@/lib/supabase/server";

/**
 * Lands here from:
 * - Google sign-in and default email links:   ?code=...                 (PKCE)
 * - Email templates using the token hash:     ?token_hash=...&type=...  (works across devices)
 * Then continues to ?next= (e.g. /onboarding, /reset-password, /dashboard).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNextPath(searchParams.get("next"));

  if (searchParams.get("error")) {
    return NextResponse.redirect(`${origin}/login?error=link`);
  }

  const supabase = await createClient();
  let signedIn = false;

  if (tokenHash && type) {
    signedIn = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  } else if (code) {
    signedIn = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }

  if (!signedIn) {
    // Usually the link was opened in a different browser from the one used to sign up,
    // or it expired. For sign-up links the email is already confirmed, so logging in works.
    const reason = next === "/reset-password" ? "reset-link" : "link";
    return NextResponse.redirect(`${origin}/login?error=${reason}`);
  }

  await saveGoogleSignupConsent(supabase);
  return NextResponse.redirect(`${origin}${next}`);
}

/** Consent ticked on the sign-up page before "Continue with Google" travels here in a short-lived cookie. */
async function saveGoogleSignupConsent(supabase: Awaited<ReturnType<typeof createClient>>) {
  const cookieStore = await cookies();
  const raw = cookieStore.get(CONSENT_COOKIE)?.value;
  if (!raw) return;
  cookieStore.delete(CONSENT_COOKIE);

  let marketing = false;
  try {
    marketing = JSON.parse(raw)?.marketing === true;
  } catch {
    return;
  }
  // If this fails the proxy simply sends the teacher to /accept-terms.
  await supabase.rpc("accept_terms", {
    p_terms_version: TERMS_VERSION,
    p_privacy_version: PRIVACY_VERSION,
    p_marketing_opt_in: marketing,
  });
}
