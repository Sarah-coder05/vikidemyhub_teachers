import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import { nextStepPath, STEP_COLUMNS } from "@/lib/auth/steps";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { redirectWithCookies, updateSession } from "@/lib/supabase/proxy";

/** Pages that need a signed-in teacher. */
const PROTECTED_PREFIXES = ["/accept-terms", "/onboarding", "/dashboard", "/settings", "/earnings", "/schedule", "/classroom", "/students", "/messages", "/assignments", "/assessments"];
/** The learner area (parents and adult learners). */
const LEARNER_PREFIXES = ["/learn"];
/** The admin area. Signed-in only; the pages themselves check the admin role (and show a 404 to anyone else). */
const ADMIN_PREFIXES = ["/admin"];
/** Pages a signed-in teacher who is fully set up is sent away from. */
const GUEST_ONLY = ["/login", "/signup"];
/** Always reachable, whatever state the teacher is in. */
const ALWAYS_ALLOWED = ["/auth", "/terms", "/privacy", "/reset-password", "/t"];

function matches(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Public pages anyone can open, signed in or not, whatever step they're on. */
function isPublicPage(pathname: string) {
  return pathname === "/" || pathname === "/robots.txt" || pathname === "/sitemap.xml" || matches(pathname, ALWAYS_ALLOWED);
}

/**
 * The call-quality test room. Off unless ENABLE_TEST_ROOM is exactly "true" (never set in Production).
 * /api/realtime isn't blocked here: the live classroom uses it, and the route itself only serves the
 * test room when it's switched on (classroom requests must name a booking the person is on).
 */
const TEST_ROOM_PREFIXES = ["/dev"];

export async function proxy(request: NextRequest) {
  // A real 404 before anything renders, so the test room can't be reached or even seen.
  if (process.env.ENABLE_TEST_ROOM !== "true" && matches(request.nextUrl.pathname, TEST_ROOM_PREFIXES)) {
    return new NextResponse("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" } });
  }
  if (!hasSupabaseEnv()) {
    // Keep the public site up if env vars are missing; protected pages will error instead.
    console.error("Supabase env vars are missing; skipping auth proxy.");
    return NextResponse.next();
  }

  const { supabase, userId, getResponse } = await updateSession(request);
  const { pathname } = request.nextUrl;
  const to = (path: string) => redirectWithCookies(request, getResponse(), path);

  // Only redirect page navigations. Server Actions (POST) check auth themselves,
  // so logging out or saving a form is never interrupted by a redirect.
  if (request.method !== "GET" && request.method !== "HEAD") return getResponse();

  if (!userId) {
    if (matches(pathname, ADMIN_PREFIXES)) return to(`/login?next=${encodeURIComponent(pathname)}`);
    return matches(pathname, PROTECTED_PREFIXES) || matches(pathname, LEARNER_PREFIXES) ? to("/login") : getResponse();
  }
  // Admins may also be learners or teachers: never run them through the teacher steps here.
  if (matches(pathname, ADMIN_PREFIXES)) return getResponse();

  // /reset-password stays open so a teacher at any stage can recover their account.
  if (isPublicPage(pathname)) return getResponse();

  const { data: teacher } = await supabase
    .from("teachers")
    .select(STEP_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (!teacher) {
    // Learners have their own area and never see the teacher pages.
    const { data: learner } = await supabase.from("learners").select("id").eq("id", userId).maybeSingle();
    // A child with their own sign-in (set up by their parent) belongs in the learner area too.
    const child = learner ? null : (await supabase.from("students").select("id").eq("user_id", userId).maybeSingle()).data;
    if (learner || child) {
      if (matches(pathname, LEARNER_PREFIXES)) return getResponse();
      return matches(pathname, PROTECTED_PREFIXES) || matches(pathname, GUEST_ONLY) ? to("/learn") : getResponse();
    }
  }

  // Terms first (e.g. a first Google sign-in from /login, or a newer Terms/Privacy version),
  // then onboarding, then the app.
  const step = nextStepPath(teacher);
  if (step !== "/dashboard") {
    if (pathname === step) return getResponse();
    // Connecting Claude/ChatGPT: agree to the updated terms first, then come back to the same request.
    // Connecting only needs the terms, not a finished profile.
    if (matches(pathname, ["/oauth"])) {
      if (step === "/accept-terms") return to(`/accept-terms?next=${encodeURIComponent(pathname + request.nextUrl.search)}`);
      return getResponse();
    }
    return to(step);
  }
  // A teacher who is already signed in and set up goes straight on to ?next= (e.g. /oauth/consent).
  if (matches(pathname, GUEST_ONLY) && request.nextUrl.searchParams.get("next")) {
    return to(safeNextPath(request.nextUrl.searchParams.get("next")));
  }
  if (
    matches(pathname, GUEST_ONLY) ||
    matches(pathname, LEARNER_PREFIXES) ||
    pathname === "/onboarding" ||
    pathname === "/accept-terms"
  ) {
    return to("/dashboard");
  }
  return getResponse();
}

export const config = {
  matcher: [
    // Everything except Next.js internals, static files, the Claude/ChatGPT connector (/mcp, /.well-known: token auth, no cookies)
    // and the analytics ID (/api/analytics: public, no session needed).
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|landing/|mcp$|mcp/|\\.well-known/|api/analytics$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|woff2?)$).*)",
  ],
};
