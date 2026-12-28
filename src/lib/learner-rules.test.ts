import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { changeRule, isRunningLow, ledgerLines, planMove, shouldWarnRunningLow, type LedgerEntry } from "./learner-rules";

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

describe("credit ledger balance", () => {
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
  // Buy 8 → book 4 → cancel one in time → teacher cancels one → move 2 to a sibling.
  const lines = ledgerLines(
    [
      e(1, "2026-11-16T09:00:00Z", 8, "bought"),
      e(2, "2026-11-16T09:05:00Z", -4, "booked", ["2026-11-17T15:00:00Z", "2026-11-19T15:00:00Z", "2026-11-23T15:00:00Z", "2026-11-26T15:00:00Z"]),
      e(3, "2026-11-16T10:00:00Z", 1, "cancelled_returned", ["2026-11-23T15:00:00Z"]),
      e(4, "2026-11-16T11:00:00Z", 1, "teacher_cancelled", ["2026-11-19T15:00:00Z"]),
      e(5, "2026-11-16T12:00:00Z", -2, "moved_to_sibling", [], "David"),
    ],
    day,
    dayNum,
  );

  it("after buying 8 credits", () => assert.equal(lines[0].balance, 8));
  it("after booking 4 classes", () => assert.equal(lines[1].balance, 4));
  it("after cancelling in time (credit back)", () => assert.equal(lines[2].balance, 5));
  it("after the teacher cancels (credit back)", () => assert.equal(lines[3].balance, 6));
  it("after moving 2 credits to a sibling", () => assert.equal(lines[4].balance, 4));

  it("says Bought N class credits", () => assert.equal(lines[0].text, "Bought 8 class credits"));
  it("groups a booking action into one line of classes", () => assert.equal(lines[1].text, "Booked 4 classes (17, 19, 23, 26 Nov)"));
  it("lists a day once when two classes are on it", () =>
    assert.equal(
      ledgerLines([e(9, "2026-12-28T09:00:00Z", -2, "booked", ["2026-12-28T15:00:00Z", "2026-12-28T16:00:00Z"])], day, dayNum)[0].text,
      "Booked 2 classes (28 Dec)",
    ));
  it("says when the teacher didn't join", () =>
    assert.equal(ledgerLines([e(10, "2026-12-28T10:20:00Z", 1, "teacher_absent", ["2026-12-28T08:05:00Z"])], day, dayNum)[0].text.startsWith("Ngozi didn't join"), true));
  it("says the credit came back", () => assert.equal(lines[2].text, "Cancelled Mon 23 Nov, class credit returned"));
  it("says who cancelled", () => assert.equal(lines[3].text, "Ngozi cancelled Thu 19 Nov, class credit returned"));
  it("describes moves in credits", () => assert.equal(lines[4].text, "Moved 2 class credits to David"));
  it("sorts oldest first even if given out of order", () => {
    const shuffled = ledgerLines([e(9, "2026-11-02T00:00:00Z", -1, "booked", ["2026-11-03T00:00:00Z"]), e(8, "2026-11-01T00:00:00Z", 2, "bought")], day, dayNum);
    assert.deepEqual(shuffled.map((l) => l.balance), [2, 1]);
  });
});

describe("moving credits", () => {
  it("works out the numbers after", () => assert.deepEqual(planMove(4, 0, 2), { ok: true, fromAfter: 2, toAfter: 2 }));
  it("refuses more than the unbooked credits", () => assert.equal(planMove(1, 0, 2).ok, false));
  it("refuses zero", () => assert.equal(planMove(4, 0, 0).ok, false));
});

describe("running-low email", () => {
  const base = { purchased: 8, creditsLeft: 2, warnedAtPurchased: null as number | null };
  it("sends at exactly 2 unbooked credits", () => assert.equal(shouldWarnRunningLow(base), true));
  it("doesn't send at 3 unbooked credits", () => assert.equal(shouldWarnRunningLow({ ...base, creditsLeft: 3 }), false));
  it("sends at 0 credits left", () => assert.equal(shouldWarnRunningLow({ ...base, creditsLeft: 0 }), true));
  it("sends only once per purchase", () => assert.equal(shouldWarnRunningLow({ ...base, warnedAtPurchased: 8 }), false));
  it("sends again after buying more and running low again", () =>
    assert.equal(shouldWarnRunningLow({ ...base, purchased: 16, warnedAtPurchased: 8 }), true));
  it("never sends with nothing bought", () => assert.equal(shouldWarnRunningLow({ ...base, purchased: 0 }), false));
  it("shows the orange warning at 2 or fewer", () => assert.deepEqual([3, 2, 1, 0].map(isRunningLow), [false, true, true, true]));
});
