import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { changeRule, ledgerLines, planMove, shouldWarnRunningLow, type LedgerEntry } from "./learner-rules";

const H = 3_600_000;
const now = new Date("2026-11-16T12:00:00Z");
const at = (ms: number) => new Date(now.getTime() + ms);

describe("cancel / reschedule rules", () => {
  it("allows cancel or move at exactly 24 hours", () => assert.equal(changeRule(at(24 * H), now), "cancel_or_move"));
  it("is move only just under 24 hours", () => assert.equal(changeRule(at(24 * H - 1), now), "move_only"));
  it("still allows moving at exactly 1 hour", () => assert.equal(changeRule(at(H), now), "move_only"));
  it("locks just under 1 hour", () => assert.equal(changeRule(at(H - 1), now), "locked"));
  it("locks a class that has started", () => assert.equal(changeRule(at(-5 * 60_000), now), "locked"));
});

describe("ledger running total", () => {
  const fmt = (o: Intl.DateTimeFormatOptions) => (iso: string) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(iso));
  const day = fmt({ weekday: "short", day: "numeric", month: "short" }); // "Mon 2 Nov"
  const dayNum = fmt({ day: "numeric", month: "short" }); // "2 Nov"
  const e = (id: number, createdAt: string, change: number, reason: LedgerEntry["reason"], classTimes: string[] = [], otherName?: string): LedgerEntry => ({
    id,
    createdAt,
    change,
    reason,
    classTimes,
    otherName,
    teacherFirst: "Ngozi",
  });
  const lines = ledgerLines(
    [
      e(1, "2026-11-01T09:00:00Z", 4, "bought"),
      e(2, "2026-11-01T09:05:00Z", -4, "booked", ["2026-11-02T15:00:00Z", "2026-11-05T15:00:00Z", "2026-11-09T15:00:00Z", "2026-11-12T15:00:00Z"]),
      e(3, "2026-11-01T10:00:00Z", 1, "teacher_cancelled", ["2026-11-02T15:00:00Z"]),
      e(4, "2026-11-16T09:00:00Z", 8, "bought"),
      e(5, "2026-11-16T09:01:00Z", -2, "moved_to_sibling", [], "David"),
    ],
    day,
    dayNum,
  );

  it("keeps a running to-book total", () => assert.deepEqual(lines.map((l) => l.toBook), [4, 0, 1, 9, 7]));
  it("groups a booking action into one line", () => assert.equal(lines[1].text, "Booked 4 classes (2, 5, 9, 12 Nov)"));
  it("says who cancelled", () => assert.equal(lines[2].text, "Ngozi cancelled Mon 2 Nov, class returned"));
  it("describes moves", () => assert.equal(lines[4].text, "Moved 2 classes to David"));
  it("sorts oldest first even if given out of order", () => {
    const shuffled = ledgerLines([e(9, "2026-11-02T00:00:00Z", -1, "booked", ["2026-11-03T00:00:00Z"]), e(8, "2026-11-01T00:00:00Z", 2, "bought")], day, dayNum);
    assert.deepEqual(shuffled.map((l) => l.toBook), [2, 1]);
  });
});

describe("moving classes", () => {
  it("works out the numbers after", () => assert.deepEqual(planMove(4, 0, 2), { ok: true, fromAfter: 2, toAfter: 2 }));
  it("refuses more than the unbooked classes", () => assert.equal(planMove(1, 0, 2).ok, false));
  it("refuses zero", () => assert.equal(planMove(4, 0, 0).ok, false));
});

describe("running-low email", () => {
  const base = { purchased: 8, toBook: 0, bookedUpcoming: 2, warnedAtPurchased: null as number | null };
  it("sends at 2 or fewer left", () => assert.equal(shouldWarnRunningLow(base), true));
  it("doesn't send with 3 left", () => assert.equal(shouldWarnRunningLow({ ...base, toBook: 1 }), false));
  it("sends only once per bundle", () => assert.equal(shouldWarnRunningLow({ ...base, warnedAtPurchased: 8 }), false));
  it("sends again after buying more and running low again", () =>
    assert.equal(shouldWarnRunningLow({ ...base, purchased: 16, warnedAtPurchased: 8 }), true));
  it("never sends with nothing bought", () => assert.equal(shouldWarnRunningLow({ ...base, purchased: 0 }), false));
});
