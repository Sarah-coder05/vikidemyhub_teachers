// Turning a teacher's availability into bookable class times.
// Pure functions (no I/O), shared by the server (checking bookings) and the browser (calendars).

import { CLASS_MINUTES, slotStarts, todayIn, type AvailabilityValue } from "./availability";

const DAY_MS = 86_400_000;
const MIN_MS = 60_000;

/** "2026-11-16" + n days. */
export function addDays(date: string, n: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** ISO weekday of a date string: 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: string) {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** The Monday on or before a date. */
export function mondayOf(date: string) {
  return addDays(date, 1 - isoWeekday(date));
}

/** How far a zone is ahead of UTC at an instant, in minutes. */
function offsetMinutes(zone: string, at: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - at.getTime()) / MIN_MS);
}

/** Wall-clock time in a zone ("2026-11-16", 960 = 4 PM) → the real instant. */
export function zonedToUtc(date: string, minutes: number, zone: string) {
  const guess = Date.parse(`${date}T00:00:00Z`) + minutes * MIN_MS;
  let t = guess - offsetMinutes(zone, new Date(guess)) * MIN_MS;
  // Second pass handles days when the clocks change.
  t = guess - offsetMinutes(zone, new Date(t)) * MIN_MS;
  return new Date(t);
}

/** An instant → its date ("2026-11-16") and minutes from midnight in a zone. */
export function utcToZoned(at: Date, zone: string) {
  const local = new Date(at.getTime() + offsetMinutes(zone, at) * MIN_MS);
  return { date: local.toISOString().slice(0, 10), minutes: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

export type Busy = { starts_at: string; ends_at: string };
export type Slot = { start: string; tooSoon: boolean };

/**
 * Every class time a teacher offers from now until the booking window closes, minus taken times
 * and days off. Times inside the minimum notice are included with tooSoon = true (shown greyed out).
 * Pass minNoticeHours = 0 for the teacher's own view (they can move a class to any free time).
 */
export function computeSlots({
  availability,
  timezone,
  busy,
  now,
  minNoticeHours = availability.minNoticeHours,
  ignoreBookingId,
}: {
  availability: AvailabilityValue;
  timezone: string;
  busy: (Busy & { id?: string })[];
  now: Date;
  minNoticeHours?: number;
  /** When moving a class, its own time doesn't count as taken. */
  ignoreBookingId?: string;
}): Slot[] {
  const today = todayIn(timezone, now);
  const lastDay = addDays(today, availability.bookAheadWeeks * 7);
  const gap = availability.breakMinutes * MIN_MS;
  const taken = busy
    .filter((b) => !ignoreBookingId || b.id !== ignoreBookingId)
    .map((b) => [Date.parse(b.starts_at) - gap, Date.parse(b.ends_at) + gap] as const);
  const offDay = (d: string) => availability.daysOff.some((o) => d >= o.from && d <= o.to);
  const earliest = now.getTime() + minNoticeHours * 60 * MIN_MS;

  const out: Slot[] = [];
  for (let d = today; d <= lastDay; d = addDays(d, 1)) {
    if (offDay(d)) continue;
    const ranges = availability.weekly[String(isoWeekday(d))] ?? [];
    for (const r of ranges) {
      for (const m of slotStarts(r, availability.breakMinutes)) {
        const start = zonedToUtc(d, m, timezone).getTime();
        if (start <= now.getTime()) continue;
        const end = start + CLASS_MINUTES * MIN_MS;
        if (taken.some(([s, e]) => start < e && end > s)) continue;
        out.push({ start: new Date(start).toISOString(), tooSoon: start < earliest });
      }
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** Free time bands for a teacher's calendar: each available range on each date, as instants. */
export function availabilityBands(availability: AvailabilityValue, timezone: string, from: string, days: number) {
  const out: { date: string; start: number; end: number }[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    if (availability.daysOff.some((o) => d >= o.from && d <= o.to)) continue;
    for (const [s, e] of availability.weekly[String(isoWeekday(d))] ?? []) out.push({ date: d, start: s, end: e });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Class rules (the same for everyone)
// ---------------------------------------------------------------------------

/** Cancel this far ahead and the learner gets the class credit back. */
export const CANCEL_HOURS = 24;
/** Up to this close to the start, a class can still be moved. */
export const RESCHEDULE_HOURS = 1;

export type ClassChange = { canCancel: boolean; canReschedule: boolean };

/** What a learner may do with a booked class right now. */
export function learnerOptions(startsAt: string, now: Date): ClassChange {
  const hoursLeft = (Date.parse(startsAt) - now.getTime()) / 3_600_000;
  return { canCancel: hoursLeft >= CANCEL_HOURS, canReschedule: hoursLeft >= RESCHEDULE_HOURS };
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/** "Tue 17 Nov, 5:00 PM" in a zone. */
export function classTime(iso: string, zone: string, opts: { weekday?: "short" | "long"; year?: boolean } = {}) {
  try {
    const d = new Date(iso);
    const date = new Intl.DateTimeFormat("en-GB", {
      weekday: opts.weekday ?? "short",
      day: "numeric",
      month: "short",
      year: opts.year ? "numeric" : undefined,
      timeZone: zone,
    }).format(d);
    return `${date}, ${clock(iso, zone)}`;
  } catch {
    return iso;
  }
}

/** "5:00 PM" in a zone. */
export function clock(iso: string, zone: string) {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }).format(new Date(iso));
}

/** Colours for learners on the teacher's calendar (picked by student id, so each keeps theirs). */
export const LEARNER_COLOURS = [
  { bg: "#1EA8D1", fg: "#101828" },
  { bg: "#F5A623", fg: "#101828" },
  { bg: "#6941C6", fg: "#FFFFFF" },
  { bg: "#101828", fg: "#FFFFFF" },
  { bg: "#12B76A", fg: "#101828" },
  { bg: "#EE46BC", fg: "#101828" },
  { bg: "#2E90FA", fg: "#101828" },
  { bg: "#B54708", fg: "#FFFFFF" },
];

export function colourFor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return LEARNER_COLOURS[h % LEARNER_COLOURS.length];
}
