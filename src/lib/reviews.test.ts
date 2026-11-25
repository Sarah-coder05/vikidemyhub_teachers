import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REVIEW_MAX_LENGTH, cleanReview, ratingSummary, reviewerName } from "./reviews";

describe("written reviews", () => {
  it("is optional", () => assert.deepEqual(cleanReview("   "), { review: null }));
  it("tidies spacing", () => assert.deepEqual(cleanReview("  Very   patient.\r\n\n\n\nGrace loves it  "), { review: "Very patient.\n\nGrace loves it" }));
  it("allows the maximum length", () => assert.ok("review" in cleanReview("x".repeat(REVIEW_MAX_LENGTH))));
  it("refuses longer reviews", () => assert.ok("error" in cleanReview("x".repeat(REVIEW_MAX_LENGTH + 1))));
});

describe("reviewer name", () => {
  it("shows a parent's first name only", () => assert.equal(reviewerName("Funmi Bello", false), "Funmi · Parent"));
  it("shows an adult learner as Learner", () => assert.equal(reviewerName("Ada Obi", true), "Ada · Learner"));
  it("copes with no name", () => assert.equal(reviewerName(null, false), "A · Parent"));
});

describe("rating summary", () => {
  it("averages to one decimal", () => assert.deepEqual(ratingSummary([5, 5, 4, 5]), { average: "4.8", count: 4 }));
  it("shows whole numbers with .0", () => assert.deepEqual(ratingSummary([5]), { average: "5.0", count: 1 }));
  it("is empty with no ratings", () => assert.equal(ratingSummary([]), null));
  it("ignores bad values", () => assert.deepEqual(ratingSummary([4, 0, 9, 2.5]), { average: "4.0", count: 1 }));
});
