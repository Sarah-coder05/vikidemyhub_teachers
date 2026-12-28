import type { NextRequest } from "next/server";

/**
 * The site's public address (e.g. https://teachers.vikidemyhub.com) for redirects from route handlers.
 * Behind a proxy such as Google Cloud Run, request.nextUrl.origin is the container's own address
 * (https://0.0.0.0:8080), so use the host the visitor actually asked for, then the configured site URL.
 */
export function publicOrigin(request: NextRequest) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (host && !/^(0\.0\.0\.0|127\.0\.0\.1|\[::\])(:|$)/.test(host)) {
    const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
}
