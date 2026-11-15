import { NextResponse, type NextRequest } from "next/server";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { redirectWithCookies, updateSession } from "@/lib/supabase/proxy";

/** Pages that need a signed-in teacher. */
const PROTECTED_PREFIXES = ["/onboarding", "/dashboard"];
/** Pages a signed-in, onboarded teacher is sent away from. */
const GUEST_ONLY = ["/login", "/signup"];
/**
 * Pages a signed-in teacher can still use before finishing onboarding.
 * /reset-password is here so a teacher who never onboarded can still recover their account.
 */
const ONBOARDING_EXEMPT_PREFIXES = ["/onboarding", "/auth", "/reset-password"];

function matches(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function proxy(request: NextRequest) {
  if (!hasSupabaseEnv()) {
    // Keep the public site up if env vars are missing; protected pages will error instead.
    console.error("Supabase env vars are missing; skipping auth proxy.");
    return NextResponse.next();
  }

  const { supabase, userId, getResponse } = await updateSession(request);
  const { pathname } = request.nextUrl;

  // Only redirect page navigations. Server Actions (POST) check auth themselves,
  // so logging out or saving a form is never interrupted by a redirect.
  if (request.method !== "GET" && request.method !== "HEAD") return getResponse();

  if (!userId) {
    if (matches(pathname, PROTECTED_PREFIXES)) {
      return redirectWithCookies(request, getResponse(), "/login");
    }
    return getResponse();
  }

  if (pathname.startsWith("/auth/")) return getResponse();

  const { data: teacher } = await supabase
    .from("teachers")
    .select("onboarding_completed")
    .eq("id", userId)
    .maybeSingle();
  const onboarded = teacher?.onboarding_completed ?? false;

  if (!onboarded) {
    if (!matches(pathname, ONBOARDING_EXEMPT_PREFIXES)) {
      return redirectWithCookies(request, getResponse(), "/onboarding");
    }
    return getResponse();
  }

  if (matches(pathname, GUEST_ONLY) || matches(pathname, ["/onboarding"])) {
    return redirectWithCookies(request, getResponse(), "/dashboard");
  }

  return getResponse();
}

export const config = {
  matcher: [
    // Everything except Next.js internals and static files.
    "/((?!_next/static|_next/image|favicon.ico|landing/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|woff2?)$).*)",
  ],
};
