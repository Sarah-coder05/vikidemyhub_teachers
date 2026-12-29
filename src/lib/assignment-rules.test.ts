import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkMark, checkNewAssignment, isLate, lateBy, reminderDue, studentChip, teacherChip } from "./assignment-rules";

const LAGOS = "Africa/Lagos";
const now = new Date("2027-01-12T10:00:00Z");
const base = { studentIds: ["s1"], title: "Essay", instructions: "Write 300 words.", dueDate: "2027-01-14", dueTime: "16:00", scoreOutOf: 10, allowFiles: true, allowText: false };

describe("new assignment", () => {
  it("turns the teacher's local due time into the real moment", () => {
    const r = checkNewAssignment(base, LAGOS, now);
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.dueAt.toISOString(), "2027-01-14T15:00:00.000Z"); // 4 PM Lagos = 3 PM UTC
  });
  it("needs a student, a title, instructions and a hand-in method", () => {
    assert.equal(checkNewAssignment({ ...base, studentIds: [] }, LAGOS, now).ok, false);
    assert.equal(checkNewAssignment({ ...base, title: "  " }, LAGOS, now).ok, false);
    assert.equal(checkNewAssignment({ ...base, title: "x".repeat(121) }, LAGOS, now).ok, false);
    assert.equal(checkNewAssignment({ ...base, instructions: "" }, LAGOS, now).ok, false);
    assert.equal(checkNewAssignment({ ...base, allowFiles: false, allowText: false }, LAGOS, now).ok, false);
  });
  it("needs a due time in the future", () => {
    assert.equal(checkNewAssignment({ ...base, dueDate: "2027-01-12", dueTime: "10:00" }, LAGOS, now).ok, false); // 9 AM UTC, already past
    assert.equal(checkNewAssignment({ ...base, dueDate: "2027-01-12", dueTime: "12:00" }, LAGOS, now).ok, true);
  });
  it("allows comment-only work (no score)", () => assert.equal(checkNewAssignment({ ...base, scoreOutOf: null }, LAGOS, now).ok, true));
});

describe("handing in", () => {
  it("is late only after the due time", () => {
    assert.equal(isLate("2027-01-14T15:00:00Z", new Date("2027-01-14T14:59:00Z")), false);
    assert.equal(isLate("2027-01-14T15:00:00Z", new Date("2027-01-14T15:01:00Z")), true);
  });
  it("says how late", () => {
    assert.equal(lateBy("2027-01-14T15:00:00Z", "2027-01-15T15:00:00Z"), "a day late");
    assert.equal(lateBy("2027-01-14T15:00:00Z", "2027-01-14T18:00:00Z"), "3 hours late");
    assert.equal(lateBy("2027-01-14T15:00:00Z", "2027-01-14T14:00:00Z"), null);
  });
});

describe("reminders", () => {
  const due = "2027-01-13T09:00:00Z"; // 23 hours after `now`
  it("goes only to students who haven't handed in, once, in the last day", () => {
    assert.equal(reminderDue({ status: "set", reminder_sent_at: null }, due, now), true);
    assert.equal(reminderDue({ status: "handed_in", reminder_sent_at: null }, due, now), false);
    assert.equal(reminderDue({ status: "marked", reminder_sent_at: null }, due, now), false);
    assert.equal(reminderDue({ status: "set", reminder_sent_at: "2027-01-12T09:00:00Z" }, due, now), false);
    assert.equal(reminderDue({ status: "set", reminder_sent_at: null }, "2027-01-14T15:00:00Z", now), false); // more than a day away
    assert.equal(reminderDue({ status: "set", reminder_sent_at: null }, "2027-01-12T09:00:00Z", now), false); // already past
  });
});

describe("marking", () => {
  it("takes a score in range and/or a comment", () => {
    assert.deepEqual(checkMark({ score: "8.5", comment: " Good " }, 10), { ok: true, score: 8.5, comment: "Good" });
    assert.deepEqual(checkMark({ score: "", comment: "Well done" }, 10), { ok: true, score: null, comment: "Well done" });
    assert.equal(checkMark({ score: "11", comment: "" }, 10).ok, false);
    assert.equal(checkMark({ score: "-1", comment: "" }, 10).ok, false);
    assert.equal(checkMark({ score: "8.25", comment: "" }, 10).ok, false);
    assert.equal(checkMark({ score: "", comment: "" }, 10).ok, false);
    assert.equal(checkMark({ score: "5", comment: "" }, null).ok, false);
  });
  it("shows the right chips", () => {
    assert.equal(teacherChip({ status: "handed_in", late: true, score: null }, 10).label, "To mark · late");
    assert.equal(teacherChip({ status: "set", late: false, score: null }, 10).label, "Not handed in");
    assert.equal(teacherChip({ status: "marked", late: false, score: 8 }, 10).label, "Marked 8/10");
    assert.equal(studentChip({ status: "handed_in", score: null }, 10, "Ngozi").label, "Waiting for Ngozi");
    assert.equal(studentChip({ status: "marked", score: null }, null, "Ngozi").label, "Marked");
  });
});
