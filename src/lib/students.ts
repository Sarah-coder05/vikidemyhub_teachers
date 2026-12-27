// The teacher's Students page: who counts as a student, their status, and what happened to each class.
// Pure functions (no I/O) so the pages and tests share them. The data comes from src/lib/students-data.ts.

import { LOW_AT } from "./learner-rules";
import { addDays, mondayOf, zonedToUtc } from "./slots";
import { todayIn } from "./availability";

const DAY_MS = 86_400_000;
/** A student shows a "New" tag for this long after their first payment. */
export const NEW_FOR_DAYS = 7;

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export type StudentStatus = "active" | "running_low" | "nothing_booked" | "out";

export const STATUS_LABEL: Record<StudentStatus, string> = {
  active: "Active",
  running_low: "Running low",
  nothing_booked: "Nothing booked",
  out: "Out of class credits",
};

/** Filter tabs, in order. */
export const STATUS_FILTERS: StudentStatus[] = ["active", "running_low", "nothing_booked", "out"];

/**
 * Checked in this order:
 * - Out of class credits: nothing to book and nothing booked.
 * - Running low: 2 class credits or fewer in total (to book + booked), but not 0.
 * - Nothing booked: class credits to book, but no upcoming class.
 * - Active: everything else.
 */
export function studentStatus(toBook: number, booked: number): StudentStatus {
  const total = toBook + booked;
  if (total <= 0) return "out";
  if (total <= LOW_AT) return "running_low";
  if (booked === 0) return "nothing_booked";
  return "active";
}

/**
 * Next class soonest first, then students with nothing booked, then those out of class credits.
 * Ties go by name.
 */
export function sortStudents<T extends { nextClassAt: string | null; toBook: number; name: string }>(list: T[]): T[] {
  const group = (s: T) => (s.nextClassAt ? 0 : s.toBook > 0 ? 1 : 2);
  return [...list].sort((a, b) => {
    const g = group(a) - group(b);
    if (g) return g;
    if (a.nextClassAt && b.nextClassAt && a.nextClassAt !== b.nextClassAt) return a.nextClassAt < b.nextClassAt ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function isNewStudent(firstPaidAt: string | null, now: Date) {
  if (!firstPaidAt) return false;
  const age = now.getTime() - new Date(firstPaidAt).getTime();
  return age >= 0 && age < NEW_FOR_DAYS * DAY_MS;
}

/**
 * Class credits for one student with one teacher.
 * `purchased` and `used` come from credit_balances (booking a class uses a credit straight away);
 * `booked` is how many booked classes haven't ended yet.
 */
export function creditSummary(purchased: number, used: number, booked: number) {
  const toBook = Math.max(0, purchased - used);
  return { total: purchased, toBook, booked, used: Math.max(0, used - booked) };
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

/** This week, Monday 00:00 to the next Monday 00:00, in the teacher's time zone. */
export function weekBounds(zone: string, now: Date) {
  const monday = mondayOf(todayIn(zone, now));
  return { from: zonedToUtc(monday, 0, zone), to: zonedToUtc(addDays(monday, 7), 0, zone) };
}

/** Whole calendar days from today to the class's day, in the zone (0 = today). */
export function daysUntil(iso: string, zone: string, now: Date) {
  const a = Date.parse(`${todayIn(zone, now)}T00:00:00Z`);
  const b = Date.parse(`${todayIn(zone, new Date(iso))}T00:00:00Z`);
  return Math.round((b - a) / DAY_MS);
}

/** "Today", "Tomorrow", "In 3 days". */
export function inDaysLabel(days: number) {
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

/** "Lagos time (WAT)", falling back to "Lagos time" when there's no short name. */
export function zoneLabel(zone: string, now = new Date()) {
  const city = (zone.split("/").pop() ?? zone).replaceAll("_", " ");
  let abbr = "";
  for (const locale of ["en-US", "en-NG", "en-GB"]) {
    try {
      const name =
        new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "short" }).formatToParts(now).find((p) => p.type === "timeZoneName")
          ?.value ?? "";
      if (name && !/^(GMT|UTC)[+\-−]/.test(name)) {
        abbr = name;
        break;
      }
    } catch {
      return city;
    }
  }
  return abbr ? `${city} time (${abbr})` : `${city} time`;
}

// ---------------------------------------------------------------------------
// Past classes: what happened, and to the class credit
// ---------------------------------------------------------------------------

export type PastClassInput = {
  status: "booked" | "cancelled";
  cancelledBy: "learner" | "teacher" | null;
  creditReturned: boolean;
  learnerJoined: boolean;
  teacherJoined: boolean;
  moved: boolean;
};

export type PastTone = "done" | "missed" | "cancelled";
export type PastOutcome = { chip: string; tone: PastTone; line: string };

/**
 * `student` is the student's first name, `payer` the first name of whoever manages the account
 * (the parent, or the adult learner themselves).
 * - The teacher joined: the class is done, whether or not the learner came (class credit used, teacher paid).
 * - The learner joined but the teacher didn't: the class credit goes back to the learner
 *   (return_credits_for_teacher_absences, a few minutes after the room closes).
 * - Neither joined: missed, class credit used.
 */
export function pastClassOutcome(c: PastClassInput, student: string, payer: string): PastOutcome {
  const movedNote = c.moved ? ` ${payer} moved this class.` : "";
  if (c.status === "cancelled") {
    if (c.cancelledBy === "teacher") return { chip: "You cancelled", tone: "cancelled", line: `Class credit returned to ${student}.` };
    return {
      chip: `Cancelled by ${payer}`,
      tone: "cancelled",
      line: c.creditReturned ? `Class credit returned to ${student}.` : "Cancelled late, so the class credit was used.",
    };
  }
  if (c.teacherJoined)
    return {
      chip: "Done",
      tone: "done",
      line: c.learnerJoined ? `Class credit used.${movedNote}` : `${student} didn't join. Class credit used, and you were paid.${movedNote}`,
    };
  if (c.learnerJoined)
    return {
      chip: "You didn't join",
      tone: "missed",
      line: c.creditReturned
        ? `${student} joined but you didn't, so the class credit went back to ${student}.${movedNote}`
        : `${student} joined but you didn't. The class credit goes back to ${student} shortly.${movedNote}`,
    };
  return { chip: "Missed", tone: "missed", line: `Neither of you joined. Class credit used.${movedNote}` };
}

/** "Classes done · n missed": classes the teacher joined are done; any other class that went ahead is missed. */
export function classCounts(past: PastClassInput[]) {
  const held = past.filter((c) => c.status === "booked");
  const done = held.filter((c) => c.teacherJoined).length;
  return { done, missed: held.length - done };
}

/** "5.0" from 2 ratings, or null with none. */
export function averageRating(ratings: number[]) {
  if (!ratings.length) return null;
  return { average: (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1), count: ratings.length };
}

/** "12 bought · 3 used · 4 booked · 5 to book" */
export function creditLine(c: { total: number; used: number; booked: number; toBook: number }) {
  return `${c.total} bought · ${c.used} used · ${c.booked} booked · ${c.toBook} to book`;
}
