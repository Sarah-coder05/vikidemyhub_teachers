import "server-only";
import { headers } from "next/headers";

/**
 * The origin the current request came from (localhost, a Vercel preview, or
 * production), so auth emails and OAuth send people back to the same site.
 * Supabase only honours redirect URLs on its allow-list, so a spoofed host
 * falls back to the project's Site URL.
 */
export async function getSiteUrl() {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;

  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) {
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return process.env.NEXT_PUBLIC_APP_URL ?? "https://teachers.vikidemyhub.com";
}

/** Only allow same-site relative paths as post-auth destinations. */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
