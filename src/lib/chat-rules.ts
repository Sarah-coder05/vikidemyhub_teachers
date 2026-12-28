import type { AttachmentType } from "@/types/database";

/** Pure rules for chat (shared by the server, the browser and tests). */

export const UNREAD_BEFORE_EMAIL_MS = 15 * 60_000;
export const EMAIL_GAP_MS = 3 * 60 * 60_000;
export const QUIET_FROM_HOUR = 22;
export const QUIET_UNTIL_HOUR = 7;

/** The hour (0–23) right now in a time zone. */
export function hourIn(zone: string, now: Date) {
  try {
    const h = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(now);
    return Number(h) % 24;
  } catch {
    return now.getUTCHours();
  }
}

/** 10 PM to 7 AM in the reader's time zone: no message emails (they go out at 7 AM instead). */
export const isQuietHours = (zone: string, now: Date) => {
  const h = hourIn(zone, now);
  return h >= QUIET_FROM_HOUR || h < QUIET_UNTIL_HOUR;
};

/**
 * Should the reader get a "New message" email now?
 * `oldestUnreadAt`: their oldest message they haven't read that arrived after the last email.
 */
export function shouldEmailNow(p: { oldestUnreadAt: string | null; lastSentAt: string | null; now: Date; zone: string }) {
  if (!p.oldestUnreadAt) return false;
  const now = p.now.getTime();
  if (now - Date.parse(p.oldestUnreadAt) < UNREAD_BEFORE_EMAIL_MS) return false;
  if (p.lastSentAt && now - Date.parse(p.lastSentAt) < EMAIL_GAP_MS) return false;
  return !isQuietHours(p.zone, p.now);
}

/** "Yesterday", "Today", or "Mon 12 Jan" (and the year when it isn't this year), in the reader's time zone. */
export function dayLabel(iso: string, now: Date, zone: string) {
  const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: zone }).format(d);
  const day = key(new Date(iso));
  if (day === key(now)) return "Today";
  if (day === key(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  const sameYear = day.slice(0, 4) === key(now).slice(0, 4);
  const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: zone }).formatToParts(new Date(iso));
  const part = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return [part("weekday"), part("day"), part("month"), sameYear ? "" : part("year")].filter(Boolean).join(" ");
}

/** "Class booked: Thu 14 Jan, 4:00 PM" in the reader's time zone. */
export function eventLine(event: "booked" | "moved" | "cancelled", startsAt: string | null, zone: string) {
  const what = event === "booked" ? "Class booked" : event === "moved" ? "Class moved to" : "Class cancelled";
  if (!startsAt) return what;
  const d = new Date(startsAt);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: zone }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }).format(d);
  return `${what}${event === "moved" ? " " : ": "}${day}, ${time}`;
}

/** A message that is fine to send: trimmed, not empty (unless there's a file), at most 2,000 characters. */
export function cleanMessage(body: unknown, hasFile: boolean): { ok: true; body: string } | { ok: false; error: string } {
  const text = typeof body === "string" ? body.replace(/\r\n/g, "\n").trim() : "";
  if (!text && !hasFile) return { ok: false, error: "Write a message first." };
  if (text.length > 2000) return { ok: false, error: `That's ${text.length} characters. Keep messages to 2,000 or fewer.` };
  return { ok: true, body: text };
}

export const CHAT_REPORT_REASONS = {
  unkind: "Unkind or inappropriate",
  off_platform: "Asking to pay or meet outside Vikidemy",
  other: "Something else",
} as const;
export type ChatReportReason = keyof typeof CHAT_REPORT_REASONS;

/** What the file really is, from its first bytes (never trust the name or the browser's label). */
export function sniffType(head: Uint8Array): AttachmentType | null {
  const b = (i: number) => head[i] ?? -1;
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "image/png";
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) return "image/webp";
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46) return "application/pdf";
  // HEIC/HEIF: "ftyp" at byte 4, then a heic-family brand.
  if (b(4) === 0x66 && b(5) === 0x74 && b(6) === 0x79 && b(7) === 0x70) {
    const brand = String.fromCharCode(b(8), b(9), b(10), b(11));
    if (["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1"].includes(brand)) return "image/heic";
  }
  return null;
}

/** "homework page 22.JPG" → "homework-page-22.jpg" (safe for a storage path). */
export function safeFileName(name: string) {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase()
    .slice(-80);
  return cleaned.replace(/^[.-]+/, "") || "file";
}

