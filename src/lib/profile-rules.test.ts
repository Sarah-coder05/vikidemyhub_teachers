import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compressGrades, gradesFromLegacyLevels } from "./grades";
import {
  HOUSE_RULES_BLOCKED_MESSAGE,
  HOUSE_RULES_MAX,
  hasBlockedWords,
  houseRulesVersion,
  snapshotHouseRules,
  validateHouseRules,
} from "./house-rules";

describe("grade range compression", () => {
  it("joins a run within one stage", () => assert.deepEqual(compressGrades(["Primary 4", "Primary 5", "Primary 6"]), ["Primary 4 – 6"]));
  it("shows a single grade on its own", () => assert.deepEqual(compressGrades(["SS 2"]), ["SS 2"]));
  it("joins two in a row", () => assert.deepEqual(compressGrades(["JSS 1", "JSS 2"]), ["JSS 1 – 2"]));
  it("doesn't join across stages", () =>
    assert.deepEqual(compressGrades(["Primary 6", "JSS 1", "JSS 2", "JSS 3"]), ["Primary 6", "JSS 1 – 3"]));
  it("splits at a gap", () =>
    assert.deepEqual(compressGrades(["Primary 1", "Primary 2", "Primary 4", "Primary 5", "Primary 6"]), ["Primary 1 – 2", "Primary 4 – 6"]));
  it("sorts, removes repeats and ignores unknown values", () =>
    assert.deepEqual(compressGrades(["JAMB", "SS 3", "SS 1", "Nursery", "SS 2", "SS 1", "Grade 9"]), ["Nursery", "SS 1 – 3", "JAMB"]));
  it("never joins exams, Nursery or Adults", () =>
    assert.deepEqual(compressGrades(["WAEC / NECO", "JAMB", "IGCSE", "A level", "Adults"]), ["WAEC / NECO", "JAMB", "IGCSE", "A level", "Adults"]));
  it("handles none", () => assert.deepEqual(compressGrades([]), []));
  it("maps the old broad levels", () =>
    assert.deepEqual(compressGrades(gradesFromLegacyLevels(["Junior secondary", "Early years", "Exam prep (WAEC, JAMB, IGCSE)"])), [
      "Nursery",
      "JSS 1 – 3",
      "WAEC / NECO",
      "JAMB",
      "IGCSE",
    ]));
});

describe("house rules limit", () => {
  const six = Array.from({ length: HOUSE_RULES_MAX }, (_, i) => `Rule number ${i + 1}`);
  it("allows 6 of each kind", () => assert.ok("rules" in validateHouseRules({ do: six, dont: six })));
  it("rejects a 7th do", () => assert.ok("error" in validateHouseRules({ do: [...six, "One more"], dont: [] })));
  it("rejects a 7th don't", () => assert.ok("error" in validateHouseRules({ do: [], dont: [...six, "One more"] })));
  it("doesn't count empty rows or repeats", () => {
    const r = validateHouseRules({ do: [...six, "", "  ", "rule NUMBER 1"], dont: [] });
    assert.ok("rules" in r && r.rules.do.length === 6);
  });
  it("rejects rules over 100 characters", () => assert.ok("error" in validateHouseRules({ do: ["x".repeat(101)] })));
});

describe("blocked words", () => {
  for (const text of [
    "No refunds for missed classes",
    "Cancellations need 48 hours notice",
    "Cancel early please",
    "A late fee applies",
    "You will be charged for lateness",
    "Pay before class",
    "Payment is due on Monday",
    "Missed classes are paid in full",
    "Penalty for lateness",
    "Late joiners will be fined",
  ]) {
    it(`blocks "${text}"`, () => {
      assert.equal(hasBlockedWords(text), true);
      assert.deepEqual(validateHouseRules({ dont: [text] }), { error: HOUSE_RULES_BLOCKED_MESSAGE });
    });
  }
  for (const text of ["Keep your camera on", "Join from a quiet place", "Eat during class", "Message me after 9 PM", "Bring a pencil and exercise book"]) {
    it(`allows "${text}"`, () => assert.equal(hasBlockedWords(text), false));
  }
});

describe("checkout snapshot", () => {
  const rules = { do: ["Keep your camera on"], dont: ["Eat during class"] };
  const at = new Date("2026-11-23T10:00:00Z");
  it("copies the rules the learner saw", () => {
    const r = snapshotHouseRules(rules, houseRulesVersion(rules), at);
    assert.deepEqual(r, { snapshot: { ...rules, version: houseRulesVersion(rules), agreed_at: "2026-11-23T10:00:00.000Z" } });
  });
  it("is a copy, so later edits don't change it", () => {
    const live = { do: [...rules.do], dont: [...rules.dont] };
    const r = snapshotHouseRules(live, houseRulesVersion(live), at);
    live.do.push("Bring a notebook");
    assert.ok("snapshot" in r && r.snapshot?.do.length === 1);
  });
  it("refuses if the rules changed after the page loaded", () => {
    const seen = houseRulesVersion(rules);
    const edited = { ...rules, dont: ["Eat during class", "Message me after 9 PM"] };
    assert.ok("error" in snapshotHouseRules(edited, seen, at));
  });
  it("saves nothing when the teacher has no rules", () => assert.deepEqual(snapshotHouseRules({ do: [], dont: [] }, null, at), { snapshot: null }));
  it("gives different versions for different rules", () =>
    assert.notEqual(houseRulesVersion(rules), houseRulesVersion({ do: rules.dont, dont: rules.do })));
});
