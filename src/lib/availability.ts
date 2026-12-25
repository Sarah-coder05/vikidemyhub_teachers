// Teacher availability: weekly hours, booking rules and days off.
// Shared by the browser (availability page) and the server (saving, and later booking).

/** Classes are always 60 minutes. */
export const CLASS_MINUTES = 60;

/** 1 = Monday … 7 = Sunday (ISO weekday). */
export const DAYS = [
  { day: 1, name: "Monday", short: "M" },
  { day: 2, name: "Tuesday", short: "T" },
  { day: 3, name: "Wednesday", short: "W" },
  { day: 4, name: "Thursday", short: "T" },
  { day: 5, name: "Friday", short: "F" },
  { day: 6, name: "Saturday", short: "S" },
  { day: 7, name: "Sunday", short: "S" },
] as const;

/** Start and end of a range, in minutes from midnight. */
export type Range = [number, number];
/** Keyed by ISO weekday as a string ("1"…"7"). A missing or empty day = not available. */
export type Weekly = Partial<Record<string, Range[]>>;
export type DayOff = { from: string; to: string };

/**
 * True when at least one weekday has a real range of hours. Without that nobody can book,
 * so a teacher's page doesn't take payments (see src/lib/offers.ts).
 */
export function hasWeeklyHours(weekly: unknown): boolean {
  if (!weekly || typeof weekly !== "object") return false;
  return Object.values(weekly as Record<string, unknown>).some(
    (ranges) =>
      Array.isArray(ranges) &&
      ranges.some((r) => Array.isArray(r) && typeof r[0] === "number" && typeof r[1] === "number" && r[1] > r[0]),
  );
}

export const NOTICE_HOURS = [2, 6, 12, 24] as const;
export const AHEAD_WEEKS = [2, 4, 8] as const;
export const BREAK_MINUTES = [0, 15, 30] as const;

export type AvailabilityValue = {
  weekly: Weekly;
  minNoticeHours: number;
  bookAheadWeeks: number;
  breakMinutes: number;
  daysOff: DayOff[];
};

export const DEFAULT_AVAILABILITY: AvailabilityValue = {
  weekly: {},
  minNoticeHours: 12,
  bookAheadWeeks: 4,
  breakMinutes: 0,
  daysOff: [],
};

/** Times on offer in the pickers: every hour from 6 AM to 11 PM. */
export const FIRST_HOUR = 6;
export const LAST_HOUR = 23;
export const TIME_OPTIONS = Array.from({ length: LAST_HOUR - FIRST_HOUR + 1 }, (_, i) => (FIRST_HOUR + i) * 60);

/** The range a day gets when it's switched on, or when more hours are added. */
export const DEFAULT_RANGE: Range = [16 * 60, 20 * 60];

export const MAX_RANGES_PER_DAY = 4;
export const MAX_DAYS_OFF = 60;

/** 960 → "4:00 PM" */
export function timeLabel(minutes: number) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** How many 60-minute classes fit in a range, keeping the break free after each class. */
export function slotsInRange([start, end]: Range, breakMinutes: number) {
  const length = end - start;
  if (length < CLASS_MINUTES) return 0;
  return Math.floor((length + breakMinutes) / (CLASS_MINUTES + breakMinutes));
}

export function slotsInDay(ranges: Range[] | undefined, breakMinutes: number) {
  return (ranges ?? []).reduce((n, r) => n + slotsInRange(r, breakMinutes), 0);
}

/** Start times of the classes in a range (minutes from midnight). */
export function slotStarts([start, end]: Range, breakMinutes: number) {
  const out: number[] = [];
  for (let t = start; t + CLASS_MINUTES <= end; t += CLASS_MINUTES + breakMinutes) out.push(t);
  return out;
}

/** A sensible next range for "+ Add more hours": straight after the last one, if there's room. */
export function nextRange(ranges: Range[]): Range | null {
  const lastEnd = Math.max(...ranges.map((r) => r[1]), 0);
  const start = Math.max(lastEnd, FIRST_HOUR * 60);
  if (start + CLASS_MINUTES > LAST_HOUR * 60) return null;
  return [start, Math.min(start + 2 * 60, LAST_HOUR * 60)];
}

/** What's wrong with a day's ranges, if anything. */
export function rangeProblem(ranges: Range[]): string | null {
  for (const [s, e] of ranges) {
    if (e <= s) return "The end time must be after the start time.";
    if (e - s < CLASS_MINUTES) return "Each block needs at least one hour.";
  }
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i][0] < sorted[i - 1][1]) return "These hours overlap.";
  }
  return null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(s: unknown): s is string {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** "Thu 25 Dec" */
function shortDate(s: string, withYear = false) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  }).format(new Date(`${s}T00:00:00Z`));
}

/** "Thu 25 – Fri 26 Dec", "Thu 1 Jan", "Wed 30 Dec – Fri 1 Jan" */
export function dayOffLabel({ from, to }: DayOff) {
  if (from === to) return shortDate(from);
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  if (sameMonth) {
    const f = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(
      new Date(`${from}T00:00:00Z`),
    );
    return `${f} – ${shortDate(to)}`;
  }
  return `${shortDate(from)} – ${shortDate(to)}`;
}

/** Today's date ("2026-11-16") in a time zone. */
export function todayIn(zone: string, now = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function isValidTimezone(zone: unknown): zone is string {
  if (typeof zone !== "string" || zone.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks and tidies availability sent from the browser. Returns the clean value or an error.
 * Never trust the browser: every number must be one we offer.
 */
export function cleanAvailability(input: unknown): { value: AvailabilityValue } | { error: string } {
  const bad = { error: "Something didn't look right. Please refresh and try again." };
  if (!input || typeof input !== "object") return bad;
  const v = input as Record<string, unknown>;

  if (!NOTICE_HOURS.includes(v.minNoticeHours as never)) return bad;
  if (!AHEAD_WEEKS.includes(v.bookAheadWeeks as never)) return bad;
  if (!BREAK_MINUTES.includes(v.breakMinutes as never)) return bad;

  const weekly: Weekly = {};
  const rawWeekly = v.weekly;
  if (!rawWeekly || typeof rawWeekly !== "object" || Array.isArray(rawWeekly)) return bad;
  for (const [key, ranges] of Object.entries(rawWeekly as Record<string, unknown>)) {
    const day = DAYS.find((d) => String(d.day) === key);
    if (!day || !Array.isArray(ranges)) return bad;
    if (ranges.length > MAX_RANGES_PER_DAY) return { error: `${day.name}: up to ${MAX_RANGES_PER_DAY} blocks of hours a day.` };
    const clean: Range[] = [];
    for (const r of ranges) {
      if (!Array.isArray(r) || r.length !== 2) return bad;
      const [s, e] = r;
      if (!TIME_OPTIONS.includes(s) || !TIME_OPTIONS.includes(e)) return bad;
      clean.push([s, e]);
    }
    const problem = rangeProblem(clean);
    if (problem) return { error: `${day.name}: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}` };
    if (clean.length) weekly[key] = clean.sort((a, b) => a[0] - b[0]);
  }

  if (!Array.isArray(v.daysOff) || v.daysOff.length > MAX_DAYS_OFF) return bad;
  const daysOff: DayOff[] = [];
  for (const d of v.daysOff) {
    const { from, to } = (d ?? {}) as Record<string, unknown>;
    if (!isRealDate(from) || !isRealDate(to) || to < from) return bad;
    daysOff.push({ from, to });
  }
  daysOff.sort((a, b) => a.from.localeCompare(b.from));

  return {
    value: {
      weekly,
      minNoticeHours: v.minNoticeHours as number,
      bookAheadWeeks: v.bookAheadWeeks as number,
      breakMinutes: v.breakMinutes as number,
      daysOff,
    },
  };
}

/** Database row → value for the page (days off that have already ended are dropped). */
export function availabilityFromRow(
  row: { weekly: unknown; min_notice_hours: number; book_ahead_weeks: number; break_minutes: number; days_off: unknown } | null,
  today: string,
): AvailabilityValue {
  if (!row) return DEFAULT_AVAILABILITY;
  const cleaned = cleanAvailability({
    weekly: row.weekly,
    minNoticeHours: row.min_notice_hours,
    bookAheadWeeks: row.book_ahead_weeks,
    breakMinutes: row.break_minutes,
    daysOff: row.days_off,
  });
  if ("error" in cleaned) return DEFAULT_AVAILABILITY;
  return { ...cleaned.value, daysOff: cleaned.value.daysOff.filter((d) => d.to >= today) };
}

/** "Lagos, WAT (UTC+1)" */
export function zoneChipLabel(zone: string, now = new Date()) {
  const city = (zone.split("/").pop() ?? zone).replaceAll("_", " ");
  const part = (locale: string, style: "short" | "shortOffset") => {
    try {
      return (
        new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: style })
          .formatToParts(now)
          .find((p) => p.type === "timeZoneName")?.value ?? ""
      );
    } catch {
      return "";
    }
  };
  const offset = part("en-GB", "shortOffset").replace(/^GMT$/, "GMT+0").replace("GMT", "UTC").replace("-", "−");
  const abbr = ["en-US", "en-NG", "en-GB"].map((l) => part(l, "short")).find((n) => n && !/^(GMT|UTC)[+\-−]/.test(n));
  return `${city}, ${abbr ? `${abbr} (${offset})` : offset}`;
}
