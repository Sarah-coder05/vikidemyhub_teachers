/**
 * Where to send someone after signing in (?next=). Only paths on our own site are allowed, never outside URLs,
 * so a link like /login?next=https://evil.example can't be used to bounce people elsewhere.
 * Pure (no server imports), so the browser and the tests can use it too.
 */
const BASE = "https://vikidemy-teachers.invalid";

export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.length > 2000) return fallback;
  // Backslashes and control characters are treated as slashes or stripped by browsers: refuse them outright.
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  let url: URL;
  try {
    url = new URL(next, BASE);
  } catch {
    return fallback;
  }
  // "//evil.example" and similar parse to another host.
  if (url.origin !== BASE) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
