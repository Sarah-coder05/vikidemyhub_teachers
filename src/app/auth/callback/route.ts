import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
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

  // New Google accounts are sent on to /accept-terms by the proxy.
  return NextResponse.redirect(`${origin}${next}`);
}
