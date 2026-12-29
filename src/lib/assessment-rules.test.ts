import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { answersVisible, cleanAnswers, csvRows, deadline, isOverTime, mark, parseQuestionText, questionIssues, questionsFromRows, timeLeftLabel } from "./assessment-rules";

describe("marking", () => {
  const qs = [
    { position: 1, correct: 1, marks: 1 },
    { position: 2, correct: 2, marks: 2 },
    { position: 3, correct: 0, marks: 1 },
  ];
  it("right gets the marks, wrong and blank get 0, nothing is taken away", () => {
    const r = mark(qs, { "1": 1, "2": 0 }); // right, wrong, blank
    assert.equal(r.score, 1);
    assert.equal(r.total, 4);
    assert.deepEqual(r.perQuestion, { 1: "right", 2: "wrong", 3: "blank" });
  });
  it("uses each question's marks", () => assert.equal(mark(qs, { "1": 1, "2": 2, "3": 0 }).score, 4));
  it("never goes below zero", () => assert.equal(mark(qs, { "1": 0, "2": 0, "3": 1 }).score, 0));
  it("a changed answer key changes the score", () => {
    const before = mark(qs, { "2": 0 }).score;
    const after = mark([qs[0], { ...qs[1], correct: 0 }, qs[2]], { "2": 0 }).score;
    assert.equal(before, 0);
    assert.equal(after, 2);
  });
  it("ignores answers to questions or options that don't exist", () => {
    const q = [{ position: 1, options: ["a", "b"] }];
    assert.deepEqual(cleanAnswers({ "1": 1, "2": 0, x: 1 }, q), { "1": 1 });
    assert.deepEqual(cleanAnswers({ "1": 5 }, q), {});
    assert.deepEqual(cleanAnswers({ "1": "1" }, q), {});
  });
});

describe("reading pasted questions", () => {
  const sample = `1. What is 3/4 + 1/8?
A. 4/12
B. 7/8
C. 1
D. 4/8
Answer: B

2. Which fraction is the same as 0.25?
A. 1/2
B. 1/3
C. 1/4
D. 2/5`;
  it("reads the sample layout", () => {
    const q = parseQuestionText(sample);
    assert.equal(q.length, 2);
    assert.equal(q[0].text, "What is 3/4 + 1/8?");
    assert.deepEqual(q[0].options, ["4/12", "7/8", "1", "4/8"]);
    assert.equal(q[0].correct, 1);
  });
  it("flags a question with no answer", () => {
    const q = parseQuestionText(sample);
    assert.equal(q[1].correct, null);
    assert.deepEqual(questionIssues(q), [{ position: 2, problem: "has no right answer yet" }]);
  });
  it("reads options on one line, as typed past papers often have them", () => {
    const q = parseQuestionText("1. Simplify 2/3 + 3/4 − 1/2\n  A. 11/12   B. 7/12   C. 5/6   D. 1 1/12\n2. If 3x − 5 = 16, find x. A. 3 B. 5 C. 7 D. 11");
    assert.equal(q.length, 2);
    assert.deepEqual(q[0].options, ["11/12", "7/12", "5/6", "1 1/12"]);
    assert.equal(q[1].text, "If 3x − 5 = 16, find x.");
    assert.deepEqual(q[1].options, ["3", "5", "7", "11"]);
  });
  it("flags fewer than 2 options", () => {
    const q = parseQuestionText("1. Only one?\nA. yes\nAnswer: A");
    assert.ok(questionIssues(q).some((i) => i.problem === "needs at least 2 options"));
  });
  it("joins a question that runs onto a second line", () => {
    const q = parseQuestionText("1. The angles of a triangle are in the ratio 2 : 3 : 4.\nFind the largest angle.\nA. 40°\nB. 80°\nAnswer: b");
    assert.equal(q[0].text, "The angles of a triangle are in the ratio 2 : 3 : 4. Find the largest angle.");
    assert.equal(q[0].correct, 1);
  });
});

describe("CSV and Excel columns", () => {
  it("reads question, A, B, C, D, answer with a header", () => {
    const rows = csvRows('question,A,B,C,D,answer\n"What is 2, plus 2?",3,4,5,6,B\nCapital of Nigeria?,Lagos,Abuja,,,b\n');
    const q = questionsFromRows(rows);
    assert.equal(q.length, 2);
    assert.equal(q[0].text, "What is 2, plus 2?");
    assert.deepEqual(q[0].options, ["3", "4", "5", "6"]);
    assert.equal(q[0].correct, 1);
    assert.deepEqual(q[1].options, ["Lagos", "Abuja"]);
    assert.equal(q[1].correct, 1);
  });
  it("leaves the answer empty when the column is blank or points at a missing option", () => {
    const q = questionsFromRows(csvRows("question,A,B,C,D,answer\nX?,1,2,,,\nY?,1,2,,,D"));
    assert.equal(q[0].correct, null);
    assert.equal(q[1].correct, null);
  });
});

describe("timer and answers", () => {
  it("keeps the deadline from the saved start time", () => {
    assert.equal(deadline("2027-01-12T10:00:00Z", 20)?.toISOString(), "2027-01-12T10:20:00.000Z");
    assert.equal(deadline("2027-01-12T10:00:00Z", null), null);
  });
  it("is over time only after the limit (with a little grace)", () => {
    assert.equal(isOverTime("2027-01-12T10:00:00Z", 20, new Date("2027-01-12T10:20:05Z")), false);
    assert.equal(isOverTime("2027-01-12T10:00:00Z", 20, new Date("2027-01-12T10:21:00Z")), true);
    assert.equal(isOverTime("2027-01-12T10:00:00Z", null, new Date("2030-01-01T00:00:00Z")), false);
  });
  it("shows the time left", () => {
    assert.equal(timeLeftLabel(14 * 60_000 + 32_000), "14:32");
    assert.equal(timeLeftLabel(65 * 60_000), "1:05:00");
  });
  it("shows answers straight after, or only once released", () => {
    assert.equal(answersVisible({ reveal: "immediate" }, { submitted_at: "x", released_at: null }), true);
    assert.equal(answersVisible({ reveal: "manual" }, { submitted_at: "x", released_at: null }), false);
    assert.equal(answersVisible({ reveal: "manual" }, { submitted_at: "x", released_at: "y" }), true);
    assert.equal(answersVisible({ reveal: "immediate" }, { submitted_at: null, released_at: null }), false);
  });
});
