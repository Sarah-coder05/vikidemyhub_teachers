import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasWeeklyHours } from "./availability";

describe("hasWeeklyHours", () => {
  it("is false with no availability saved", () => {
    assert.equal(hasWeeklyHours(null), false);
    assert.equal(hasWeeklyHours(undefined), false);
    assert.equal(hasWeeklyHours({}), false);
  });
  it("is false when every day is empty", () => assert.equal(hasWeeklyHours({ "1": [], "3": [] }), false));
  it("is false for broken or zero-length ranges", () => {
    assert.equal(hasWeeklyHours({ "1": [[600, 600]] }), false);
    assert.equal(hasWeeklyHours({ "1": [[700, 600]] }), false);
    assert.equal(hasWeeklyHours({ "1": [["9", "17"]] }), false);
    assert.equal(hasWeeklyHours({ "1": "9-17" }), false);
  });
  it("is true with hours on at least one day", () => {
    assert.equal(hasWeeklyHours({ "1": [], "2": [[960, 1200]] }), true);
    assert.equal(hasWeeklyHours({ "5": [[0, 60], [600, 600]] }), true);
  });
});
