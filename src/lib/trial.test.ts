import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { quoteBundle } from "./pricing";
import { bundleAvailable, bundleHeldNote, inTrial, quoteAt, trialDaysLeft, trialEmailDue, trialState, trialWindow, type TrialDates } from "./trial";

const DAY = 86_400_000;
const started = new Date("2026-12-01T10:00:00Z");
const { endsAt } = trialWindow(started);
const running: TrialDates = { trialStartedAt: started.toISOString(), trialEndsAt: endsAt.toISOString() };
const notStarted: TrialDates = { trialStartedAt: null, trialEndsAt: null };
const at = (ms: number) => new Date(endsAt.getTime() + ms);
const quote = quoteBundle(20_000, 8, 5); // ₦152,000

describe("free month: starts on the first payment only", () => {
  it("lasts 30 days from the first successful payment", () => assert.equal(endsAt.toISOString(), "2026-12-31T10:00:00.000Z"));
  it("hasn't started before any payment, and payments then have no fee", () => {
    assert.equal(trialState(notStarted, new Date("2030-01-01")), "not_started");
    assert.equal(inTrial(notStarted, new Date("2030-01-01")), true);
  });
  it("is not restarted by later payments: the end date comes from the first payment", () => {
    // A later payment (day 20) is still judged against the end set by the first one.
    assert.equal(trialState(running, new Date(started.getTime() + 20 * DAY)), "active");
    assert.equal(trialState(running, new Date(started.getTime() + 31 * DAY)), "ended");
  });
});

describe("free month: payments either side of trial_ends_at", () => {
  it("has no Vikidemy fee 1 ms before the end", () => {
    const r = quoteAt(quote, running, at(-1));
    assert.equal(r.trial, true);
    assert.equal(r.quote.vikidemyFeeKobo, 0);
    // The teacher gets everything minus Paystack's charge.
    assert.equal(r.quote.teacherReceivesKobo, quote.totalNgn * 100 - quote.paystackFeeKobo);
  });
  it("has the normal 5% exactly at the end", () => {
    const r = quoteAt(quote, running, at(0));
    assert.equal(r.trial, false);
    assert.equal(r.quote.vikidemyFeeKobo, 760_000); // 5% of ₦152,000
  });
  it("has the normal 5% 1 ms after the end", () => {
    const r = quoteAt(quote, running, at(1));
    assert.equal(r.trial, false);
    assert.equal(r.quote.vikidemyFeeKobo, quote.vikidemyFeeKobo);
    assert.equal(r.quote.teacherReceivesKobo, quote.teacherReceivesKobo);
  });
  it("never changes what the learner pays", () => assert.equal(quoteAt(quote, running, at(-1)).quote.totalNgn, quote.totalNgn));
});

describe("free month: bundle cap", () => {
  it("allows 4 and 8 class credits during the free month", () => {
    assert.equal(bundleAvailable(4, running, at(-1)), true);
    assert.equal(bundleAvailable(8, running, at(-1)), true);
  });
  it("holds back 12 class credits during the free month", () => {
    assert.equal(bundleAvailable(12, running, at(-1)), false);
    assert.equal(bundleAvailable(12, notStarted, new Date()), false);
  });
  it("allows 12 class credits once it ends", () => assert.equal(bundleAvailable(12, running, at(0)), true));
});

describe("free month: days left", () => {
  it("counts whole days, rounding up", () => {
    assert.equal(trialDaysLeft(running, started), 30);
    assert.equal(trialDaysLeft(running, at(-DAY - 1)), 2);
    assert.equal(trialDaysLeft(running, at(-1)), 1);
  });
  it("is null before it starts and after it ends", () => {
    assert.equal(trialDaysLeft(notStarted, started), null);
    assert.equal(trialDaysLeft(running, at(0)), null);
  });
});

describe("free month: reminder emails", () => {
  it("sends nothing more than 7 days out", () => assert.equal(trialEmailDue(running, null, at(-8 * DAY)), null));
  it("sends the 7-day email, then not again", () => {
    assert.equal(trialEmailDue(running, null, at(-7 * DAY)), "7d");
    assert.equal(trialEmailDue(running, "7d", at(-3 * DAY)), null);
  });
  it("sends the 1-day email", () => assert.equal(trialEmailDue(running, "7d", at(-DAY)), "1d"));
  it("sends the ended email on the day it ends", () => assert.equal(trialEmailDue(running, "1d", at(0)), "ended"));
  it("skips straight to the latest one due", () => assert.equal(trialEmailDue(running, null, at(-60_000)), "1d"));
  it("never sends twice or for a long-ended month", () => {
    assert.equal(trialEmailDue(running, "ended", at(DAY)), null);
    assert.equal(trialEmailDue(running, null, at(3 * DAY)), null);
  });
  it("sends nothing before the month starts", () => assert.equal(trialEmailDue(notStarted, null, new Date()), null));
});

describe("free month: what learners see on a held-back bundle", () => {
  it("says the bundle opens after the teacher's first month", () =>
    assert.equal(bundleHeldNote(12, running, at(-DAY), "Ada"), "Available after Ada's first month"));
  it("says the same before the month has started", () =>
    assert.equal(bundleHeldNote(12, notStarted, new Date(), "Ada"), "Available after Ada's first month"));
  it("shows nothing for bundles that can be bought", () => {
    assert.equal(bundleHeldNote(8, running, at(-DAY), "Ada"), null);
    assert.equal(bundleHeldNote(12, running, at(0), "Ada"), null);
  });
});
