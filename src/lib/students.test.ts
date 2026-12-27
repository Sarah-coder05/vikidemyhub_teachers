import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  averageRating,
  classCounts,
  creditLine,
  creditSummary,
  daysUntil,
  inDaysLabel,
  isNewStudent,
  pastClassOutcome,
  sortStudents,
  studentStatus,
  weekBounds,
  type PastClassInput,
} from "./students";

describe("student status", () => {
  it("is out of class credits with 0 to book and 0 booked", () => assert.equal(studentStatus(0, 0), "out"));
  it("is running low with 2 class credits left in total, booked or not", () => {
    assert.equal(studentStatus(2, 0), "running_low");
    assert.equal(studentStatus(0, 2), "running_low");
    assert.equal(studentStatus(1, 1), "running_low");
    assert.equal(studentStatus(0, 1), "running_low");
  });
  it("is nothing booked with 3 to book and 0 booked", () => assert.equal(studentStatus(3, 0), "nothing_booked"));
  it("is active otherwise", () => {
    assert.equal(studentStatus(2, 6), "active");
    assert.equal(studentStatus(0, 3), "active");
    assert.equal(studentStatus(5, 4), "active");
  });
});

describe("sorting the list", () => {
  it("puts the soonest next class first, then nothing booked, then out of class credits", () => {
    const list = [
      { name: "Ibrahim", nextClassAt: null, toBook: 0 },
      { name: "Kelechi", nextClassAt: null, toBook: 3 },
      { name: "David", nextClassAt: "2027-01-13T16:00:00Z", toBook: 0 },
      { name: "Tobi", nextClassAt: "2027-01-12T15:00:00Z", toBook: 2 },
      { name: "Grace", nextClassAt: "2027-01-11T16:00:00Z", toBook: 5 },
    ];
    assert.deepEqual(
      sortStudents(list).map((s) => s.name),
      ["Grace", "Tobi", "David", "Kelechi", "Ibrahim"],
    );
  });
});

describe("new students", () => {
  const now = new Date("2027-01-11T12:00:00Z");
  it("are new for 7 days after their first payment", () => {
    assert.equal(isNewStudent("2027-01-05T12:00:00Z", now), true);
    assert.equal(isNewStudent("2027-01-04T12:00:00Z", now), false);
    assert.equal(isNewStudent(null, now), false);
  });
});

describe("class credits", () => {
  it("splits bought into used, booked and to book", () => {
    const c = creditSummary(12, 7, 4);
    assert.deepEqual(c, { total: 12, toBook: 5, booked: 4, used: 3 });
    assert.equal(creditLine(c), "12 bought · 3 used · 4 booked · 5 to book");
  });
});

describe("this week uses the teacher's time zone", () => {
  const now = new Date("2027-01-11T03:00:00Z"); // Mon 04:00 in Lagos, Sun 22:00 in New York
  it("starts on Monday at midnight in Lagos", () => {
    const w = weekBounds("Africa/Lagos", now);
    assert.equal(w.from.toISOString(), "2027-01-10T23:00:00.000Z");
    assert.equal(w.to.toISOString(), "2027-01-17T23:00:00.000Z");
  });
  it("is still the previous week in New York", () => {
    const w = weekBounds("America/New_York", now);
    assert.equal(w.from.toISOString(), "2027-01-04T05:00:00.000Z");
    assert.equal(w.to.toISOString(), "2027-01-11T05:00:00.000Z");
  });
});

describe("days until a class", () => {
  const now = new Date("2027-01-11T20:00:00Z"); // Mon 9 PM in Lagos
  it("counts calendar days in the zone", () => {
    assert.equal(daysUntil("2027-01-11T22:00:00Z", "Africa/Lagos", now), 0);
    assert.equal(daysUntil("2027-01-11T23:30:00Z", "Africa/Lagos", now), 1); // 00:30 Tuesday in Lagos
    assert.equal(daysUntil("2027-01-14T15:00:00Z", "Africa/Lagos", now), 3);
  });
  it("labels them", () => {
    assert.equal(inDaysLabel(0), "Today");
    assert.equal(inDaysLabel(1), "Tomorrow");
    assert.equal(inDaysLabel(7), "In 7 days");
  });
});

describe("past classes", () => {
  const base: PastClassInput = { status: "booked", cancelledBy: null, creditReturned: false, learnerJoined: true, teacherJoined: true, moved: false };
  it("is done when both joined", () => assert.deepEqual(pastClassOutcome(base, "Grace", "Mei"), { chip: "Done", tone: "done", line: "Class credit used." }));
  it("is done when the teacher joined and the learner didn't", () =>
    assert.deepEqual(pastClassOutcome({ ...base, learnerJoined: false }, "Grace", "Mei"), {
      chip: "Done",
      tone: "done",
      line: "Grace didn't join. Class credit used, and you were paid.",
    }));
  it("gives the class credit back when the learner joined and the teacher didn't", () => {
    const c = { ...base, teacherJoined: false };
    assert.equal(pastClassOutcome(c, "Grace", "Mei").chip, "You didn't join");
    assert.equal(pastClassOutcome(c, "Grace", "Mei").line, "Grace joined but you didn't. The class credit goes back to Grace shortly.");
    assert.equal(pastClassOutcome({ ...c, creditReturned: true }, "Grace", "Mei").line, "Grace joined but you didn't, so the class credit went back to Grace.");
  });
  it("is missed when neither joined", () =>
    assert.deepEqual(pastClassOutcome({ ...base, learnerJoined: false, teacherJoined: false }, "Grace", "Mei"), {
      chip: "Missed",
      tone: "missed",
      line: "Neither of you joined. Class credit used.",
    }));
  it("cancelled by the teacher", () =>
    assert.deepEqual(pastClassOutcome({ ...base, status: "cancelled", cancelledBy: "teacher", creditReturned: true }, "Grace", "Mei"), {
      chip: "You cancelled",
      tone: "cancelled",
      line: "Class credit returned to Grace.",
    }));
  it("cancelled by the parent, in time and late", () => {
    const c = { ...base, status: "cancelled" as const, cancelledBy: "learner" as const };
    assert.equal(pastClassOutcome({ ...c, creditReturned: true }, "Grace", "Mei").chip, "Cancelled by Mei");
    assert.equal(pastClassOutcome({ ...c, creditReturned: true }, "Grace", "Mei").line, "Class credit returned to Grace.");
    assert.equal(pastClassOutcome(c, "Grace", "Mei").line, "Cancelled late, so the class credit was used.");
  });
  it("says when a class was moved", () => assert.equal(pastClassOutcome({ ...base, moved: true }, "Grace", "Mei").line, "Class credit used. Mei moved this class."));
  it("counts classes the teacher joined as done, leaving out cancelled ones", () =>
    assert.deepEqual(
      classCounts([
        base,
        { ...base, learnerJoined: false },
        { ...base, teacherJoined: false },
        { ...base, learnerJoined: false, teacherJoined: false },
        { ...base, status: "cancelled", cancelledBy: "teacher" },
      ]),
      { done: 2, missed: 2 },
    ));
});

describe("ratings", () => {
  it("averages to one decimal", () => assert.deepEqual(averageRating([5, 4]), { average: "4.5", count: 2 }));
  it("is empty with none", () => assert.equal(averageRating([]), null));
});
