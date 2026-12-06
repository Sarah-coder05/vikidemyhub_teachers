/**
 * When a class room is open, shared by the server (who may connect) and the pages (what to show).
 * The room opens 10 minutes before the start and closes 15 minutes after the end.
 */

export const ROOM_OPENS_BEFORE_MIN = 10;
export const ROOM_CLOSES_AFTER_MIN = 15;
/** How long the page keeps trying to reconnect before showing a Rejoin button. */
export const REJOIN_AFTER_MS = 2 * 60_000;

export type RoomState = "early" | "open" | "ended" | "cancelled";

export function roomOpensAt(startsAt: string | Date) {
  return new Date(new Date(startsAt).getTime() - ROOM_OPENS_BEFORE_MIN * 60_000);
}

export function roomClosesAt(endsAt: string | Date) {
  return new Date(new Date(endsAt).getTime() + ROOM_CLOSES_AFTER_MIN * 60_000);
}

export function roomState(b: { status: string; starts_at: string; ends_at: string }, now: Date): RoomState {
  if (b.status !== "booked") return "cancelled";
  if (now < roomOpensAt(b.starts_at)) return "early";
  if (now > roomClosesAt(b.ends_at)) return "ended";
  return "open";
}

/** "2 h 14 min", "14 min", "under a minute". */
export function untilLabel(from: Date, to: Date) {
  const mins = Math.ceil((to.getTime() - from.getTime()) / 60_000);
  if (mins <= 1) return "under a minute";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "34:12": time since the class started (negative before the start shows 00:00). */
export function classClock(startsAt: string | Date, now: Date) {
  const s = Math.max(0, Math.floor((now.getTime() - new Date(startsAt).getTime()) / 1000));
  const mm = Math.floor(s / 60);
  return `${String(mm).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Things a learner can say stood out, after class. */
export const FEEDBACK_TAGS = ["Clear explanations", "Fun", "Patient", "Too fast", "Too slow", "Connection problems"] as const;

export function checkFeedback(input: { rating?: unknown; tags?: unknown }): { rating: number; tags: string[] } | { error: string } {
  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Please tap a star." };
  const tags = [...new Set((Array.isArray(input.tags) ? input.tags : []).filter((t): t is string => (FEEDBACK_TAGS as readonly string[]).includes(t as string)))];
  return { rating, tags };
}

/** A calendar file for one class (Add to calendar). */
export function classIcs(c: IcsClass) {
  return classesIcs([c]);
}

type IcsClass = { id: string; startsAt: string; endsAt: string; title: string; url: string };

/** One .ics calendar file holding several classes (e.g. everything booked in one go). */
export function classesIcs(list: IcsClass[]) {
  const stamp = (d: string | Date) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const now = stamp(new Date());
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vikidemy Teachers//Classes//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...list.flatMap((c) => [
    "BEGIN:VEVENT",
    `UID:${c.id}@teachers.vikidemyhub.com`,
    `DTSTAMP:${now}`,
    `DTSTART:${stamp(c.startsAt)}`,
    `DTEND:${stamp(c.endsAt)}`,
    `SUMMARY:${esc(c.title)}`,
    `DESCRIPTION:${esc(`Join here: ${c.url}`)}`,
    `URL:${c.url}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(c.title)}`,
    "END:VALARM",
    "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
