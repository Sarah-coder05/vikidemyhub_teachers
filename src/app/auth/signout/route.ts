import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/site-url";
import { publicOrigin } from "@/lib/public-origin";
import { createClient } from "@/lib/supabase/server";

/**
 * Signs this browser out, then goes to the log-in page with ?next= (our own site only).
 * Used by /oauth/consent when the sign-in has ended elsewhere, or to switch to a tutor account.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  const next = safeNextPath(request.nextUrl.searchParams.get("next"), "/login");
  const dest = next === "/login" ? "/login" : `/login?next=${encodeURIComponent(next)}`;
  const res = NextResponse.redirect(`${publicOrigin(request)}${dest}`);
  res.headers.set("Cache-Control", "no-store");
  // Belt and braces: drop any Supabase auth cookies the sign-out call couldn't clear (e.g. a dead session).
  for (const c of request.cookies.getAll()) if (c.name.startsWith("sb-")) res.cookies.delete(c.name);
  return res;
}
