// Learner-side rules and wording. Pure functions (no I/O) so pages, emails and tests share them.

import { CANCEL_HOURS, RESCHEDULE_HOURS } from "./slots";
import type { LedgerReason } from "@/types/database";

// ---------------------------------------------------------------------------
// What can be changed, and when
// ---------------------------------------------------------------------------

export type ChangeRule = "cancel_or_move" | "move_only" | "locked";

/**
 * 24 hours or more before: cancel (class goes back) or move.
 * From 1 hour up to 24 hours before: move only.
 * Less than 1 hour before: no changes.
 * Exactly 24 hours counts as "24 hours or more"; exactly 1 hour still allows moving.
 */
export function changeRule(startsAt: string | Date, now: Date): ChangeRule {
  const ms = new Date(startsAt).getTime() - now.getTime();
  if (ms >= CANCEL_HOURS * 3_600_000) return "cancel_or_move";
  if (ms >= RESCHEDULE_HOURS * 3_600_000) return "move_only";
  return "locked";
}

export const RULE_LABEL: Record<ChangeRule, string> = {
  cancel_or_move: "Can cancel or move",
  move_only: "Move only",
  locked: "Starting soon",
};

/** "Today, in 6 hours", "Tomorrow", "In 2 days", "In 3 hours", "In 25 minutes" */
export function relativeTime(startsAt: string | Date, now: Date, sameDay: boolean) {
  const ms = new Date(startsAt).getTime() - now.getTime();
  const mins = Math.round(ms / 60_000);
  const hours = Math.round(ms / 3_600_000);
  const days = Math.round(ms / 86_400_000);
  if (ms <= 0) return "Now";
  if (mins < 60) return `In ${mins} ${mins === 1 ? "minute" : "minutes"}`;
  if (sameDay) return `Today, in ${hours} ${hours === 1 ? "hour" : "hours"}`;
  if (hours < 24) return `In ${hours} ${hours === 1 ? "hour" : "hours"}`;
  if (days <= 1) return "Tomorrow";
  return `In ${days} days`;
}

// ---------------------------------------------------------------------------
// Credit ledger: plain words and a running balance (credits left)
// ---------------------------------------------------------------------------

export type LedgerEntry = {
  id: number;
  createdAt: string;
  change: number;
  reason: LedgerReason;
  /** Class times for booked / cancelled rows (ISO), already in order. */
  classTimes: string[];
  otherName?: string | null;
  /** The reason given for an admin adjustment. */
  note?: string | null;
  teacherFirst: string;
};

export type LedgerLine = { id: number; createdAt: string; text: string; change: number; balance: number };

/** Oldest first. Each line carries the running balance (credits left) after it. */
export function ledgerLines(entries: LedgerEntry[], day: (iso: string) => string, dayNum: (iso: string) => string): LedgerLine[] {
  let total = 0;
  return [...entries]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id)
    .map((e) => {
      total += e.change;
      const n = Math.abs(e.change);
      const credits = `${n} ${n === 1 ? "class credit" : "class credits"}`;
      const classes = `${n} ${n === 1 ? "class" : "classes"}`;
      let text: string;
      switch (e.reason) {
        case "bought":
          text = `Bought ${credits}`;
          break;
        case "booked":
          text =
            e.classTimes.length === 1
              ? `Booked ${day(e.classTimes[0])}`
              : `Booked ${classes}${e.classTimes.length ? ` (${listDays(e.classTimes, dayNum)})` : ""}`;
          break;
        case "cancelled_returned":
          text = `Cancelled ${e.classTimes[0] ? day(e.classTimes[0]) : "a class"}, class credit returned`;
          break;
        case "teacher_cancelled":
          text = `${e.teacherFirst} cancelled ${e.classTimes[0] ? day(e.classTimes[0]) : "a class"}, class credit returned`;
          break;
        case "teacher_absent":
          text = `${e.teacherFirst} didn't join ${e.classTimes[0] ? day(e.classTimes[0]) : "a class"}, class credit returned`;
          break;
        case "moved_to_sibling":
          text = `Moved ${credits} to ${e.otherName ?? "another child"}`;
          break;
        case "moved_from_sibling":
          text = `${credits.charAt(0).toUpperCase()}${credits.slice(1)} moved from ${e.otherName ?? "another child"}`;
          break;
        case "admin_added":
          text = `${credits.charAt(0).toUpperCase()}${credits.slice(1)} added by Vikidemy${e.note ? `: ${e.note}` : ""}`;
          break;
        case "admin_removed":
          text = `${credits.charAt(0).toUpperCase()}${credits.slice(1)} removed by Vikidemy${e.note ? `: ${e.note}` : ""}`;
          break;
      }
      return { id: e.id, createdAt: e.createdAt, text, change: e.change, balance: total };
    });
}

/** "17, 19, 23, 26 Nov" or "30 Nov, 2, 4 Dec". Two classes on one day list that day once. */
function listDays(isos: string[], dayNum: (iso: string) => string) {
  const parts = [...new Set(isos.map((i) => dayNum(i)))].map((d) => d.split(" ")); // ["17", "Nov"]
  const out: string[] = [];
  parts.forEach(([d, m], i) => {
    const next = parts[i + 1];
    out.push(next && next[1] === m ? d : `${d} ${m}`);
  });
  return out.join(", ");
}

// ---------------------------------------------------------------------------
// Running low and moving class credits
// ---------------------------------------------------------------------------

export const LOW_AT = 2;

/** Orange "running low" warnings: 2 or fewer unbooked class credits left. */
export const isRunningLow = (creditsLeft: number) => creditsLeft <= LOW_AT;

/**
 * Send the running-low email when a learner's unbooked class credits drop to 2 or fewer, once per purchase:
 * we remember the purchased total it was sent for, so buying more class credits resets it.
 */
export function shouldWarnRunningLow(b: { purchased: number; creditsLeft: number; warnedAtPurchased: number | null }) {
  if (b.purchased <= 0) return false;
  return isRunningLow(b.creditsLeft) && b.warnedAtPurchased !== b.purchased;
}

/** Checks a move and works out the numbers after it. */
export function planMove(fromLeft: number, toLeft: number, count: number) {
  if (!Number.isInteger(count) || count < 1) return { ok: false as const, error: "Choose how many class credits to move." };
  if (count > fromLeft) return { ok: false as const, error: "Only class credits not yet booked can move." };
  return { ok: true as const, fromAfter: fromLeft - count, toAfter: toLeft + count };
}
