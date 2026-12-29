/** Pure rules for assignments (shared by the server, the browser and tests). */
import { zonedToUtc } from "./slots";
import type { AssignmentStatus } from "@/types/database";

export const MAX_TITLE = 120;
export const MAX_INSTRUCTIONS = 3000;
export const MAX_FILES = 10;
export const MAX_TEXT_ANSWER = 10000;
export const MAX_NOTE = 1000;
export const MAX_COMMENT = 3000;
export const REMINDER_WINDOW_MS = 24 * 60 * 60_000;
/** Photos are shrunk in the browser before upload: longest side and JPEG quality. */
export const PHOTO_MAX_SIDE = 2000;
export const PHOTO_QUALITY = 0.8;

export type NewAssignmentInput = {
  studentIds: string[];
  title: string;
  instructions: string;
  /** "2027-01-14" and "16:00", in the teacher's time zone. */
  dueDate: string;
  dueTime: string;
  scoreOutOf: number | null;
  allowFiles: boolean;
  allowText: boolean;
};

/** Checks the New assignment form. Returns the due moment, or the first problem to show. */
export function checkNewAssignment(input: NewAssignmentInput, zone: string, now: Date): { ok: true; dueAt: Date } | { ok: false; error: string } {
  const ids = Array.isArray(input?.studentIds) ? input.studentIds.filter((x) => typeof x === "string") : [];
  if (!ids.length) return { ok: false, error: "Pick at least one student." };
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) return { ok: false, error: "Give the assignment a title." };
  if (title.length > MAX_TITLE) return { ok: false, error: `Keep the title to ${MAX_TITLE} characters or fewer.` };
  const instructions = typeof input.instructions === "string" ? input.instructions.trim() : "";
  if (!instructions) return { ok: false, error: "Write the instructions." };
  if (instructions.length > MAX_INSTRUCTIONS) return { ok: false, error: `Keep the instructions to ${MAX_INSTRUCTIONS.toLocaleString()} characters or fewer.` };
  if (!input.allowFiles && !input.allowText) return { ok: false, error: "Choose how they hand it in." };
  if (input.scoreOutOf !== null && (!Number.isInteger(input.scoreOutOf) || input.scoreOutOf < 1 || input.scoreOutOf > 1000)) {
    return { ok: false, error: "The score should be a whole number from 1 to 1,000, or empty for a comment only." };
  }
  const d = /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate ?? "") ? input.dueDate : null;
  const t = /^(\d{2}):(\d{2})$/.exec(input.dueTime ?? "");
  if (!d || !t) return { ok: false, error: "Choose the due date and time." };
  const dueAt = zonedToUtc(d, Number(t[1]) * 60 + Number(t[2]), zone);
  if (Number.isNaN(dueAt.getTime())) return { ok: false, error: "Choose the due date and time." };
  if (dueAt.getTime() <= now.getTime()) return { ok: false, error: "The due date has to be in the future." };
  return { ok: true, dueAt };
}

/** Handed in after the due time. */
export const isLate = (dueAt: string, handedInAt: Date) => handedInAt.getTime() > Date.parse(dueAt);

/** "a day late", "3 hours late", "2 days late". */
export function lateBy(dueAt: string, handedInAt: string) {
  const ms = Date.parse(handedInAt) - Date.parse(dueAt);
  if (ms <= 0) return null;
  const hours = Math.round(ms / 3_600_000);
  if (hours < 24) return hours <= 1 ? "an hour late" : `${hours} hours late`;
  const days = Math.round(hours / 24);
  return days === 1 ? "a day late" : `${days} days late`;
}

/** Does this student's copy get the "due tomorrow" reminder now? Only if not handed in, once, within 24 hours of the due time. */
export function reminderDue(r: { status: AssignmentStatus; reminder_sent_at: string | null }, dueAt: string, now: Date) {
  if (r.status !== "set" || r.reminder_sent_at) return false;
  const left = Date.parse(dueAt) - now.getTime();
  return left > 0 && left <= REMINDER_WINDOW_MS;
}

/** "8/10", "8.5/10", or "Marked" for a comment-only assignment. */
export function scoreLabel(score: number | null, outOf: number | null) {
  if (score === null || outOf === null) return null;
  return `${Number(score)}/${outOf}`;
}

export type Chip = { label: string; tone: "warn" | "muted" | "good" | "brand" };

/** The teacher's chip: To mark, To mark · late, Not handed in, Marked 8/10. */
export function teacherChip(r: { status: AssignmentStatus; late: boolean; score: number | null }, outOf: number | null): Chip {
  if (r.status === "handed_in") return { label: r.late ? "To mark · late" : "To mark", tone: "warn" };
  if (r.status === "set") return { label: "Not handed in", tone: "muted" };
  const s = scoreLabel(r.score, outOf);
  return { label: s ? `Marked ${s}` : "Marked", tone: "good" };
}

/** The student's chip: To do, Waiting for <teacher>, Marked 8/10. */
export function studentChip(r: { status: AssignmentStatus; score: number | null }, outOf: number | null, teacherFirst: string): Chip {
  if (r.status === "set") return { label: "To do", tone: "brand" };
  if (r.status === "handed_in") return { label: `Waiting for ${teacherFirst}`, tone: "muted" };
  const s = scoreLabel(r.score, outOf);
  return { label: s ? `Marked ${s}` : "Marked", tone: "good" };
}

/** Checks a mark: an optional score within range and/or a comment (at least one). */
export function checkMark(input: { score: string | number | null; comment: string }, outOf: number | null): { ok: true; score: number | null; comment: string | null } | { ok: false; error: string } {
  const comment = typeof input?.comment === "string" ? input.comment.trim() : "";
  if (comment.length > MAX_COMMENT) return { ok: false, error: `Keep the comment to ${MAX_COMMENT.toLocaleString()} characters or fewer.` };
  let score: number | null = null;
  const raw = typeof input?.score === "number" ? String(input.score) : typeof input?.score === "string" ? input.score.trim() : "";
  if (raw !== "") {
    if (outOf === null) return { ok: false, error: "This assignment is comment only." };
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || Math.round(n * 10) !== n * 10) return { ok: false, error: "Enter the score as a number, like 8 or 8.5." };
    if (n > outOf) return { ok: false, error: `The score can't be more than ${outOf}.` };
    score = n;
  }
  if (score === null && !comment) return { ok: false, error: outOf === null ? "Write a comment." : "Enter a score or a comment." };
  return { ok: true, score, comment: comment || null };
}
