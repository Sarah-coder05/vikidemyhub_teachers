import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkFeedback, classClock, classIcs, roomState, untilLabel } from "./classroom-rules";

const booking = { status: "booked", starts_at: "2026-11-24T16:00:00Z", ends_at: "2026-11-24T17:00:00Z" };
const at = (iso: string) => new Date(iso);

describe("when the room is open", () => {
  it("is early 11 minutes before", () => assert.equal(roomState(booking, at("2026-11-24T15:49:00Z")), "early"));
  it("opens exactly 10 minutes before", () => assert.equal(roomState(booking, at("2026-11-24T15:50:00Z")), "open"));
  it("is open during the class", () => assert.equal(roomState(booking, at("2026-11-24T16:30:00Z")), "open"));
  it("stays open 15 minutes after the end", () => assert.equal(roomState(booking, at("2026-11-24T17:15:00Z")), "open"));
  it("closes after that", () => assert.equal(roomState(booking, at("2026-11-24T17:15:01Z")), "ended"));
  it("never opens for a cancelled class", () => assert.equal(roomState({ ...booking, status: "cancelled" }, at("2026-11-24T16:30:00Z")), "cancelled"));
});

describe("labels", () => {
  it("counts down in hours and minutes", () => assert.equal(untilLabel(at("2026-11-24T13:36:00Z"), at("2026-11-24T15:50:00Z")), "2 h 14 min"));
  it("counts down in minutes", () => assert.equal(untilLabel(at("2026-11-24T15:36:00Z"), at("2026-11-24T15:50:00Z")), "14 min"));
  it("shows the class clock", () => assert.equal(classClock(booking.starts_at, at("2026-11-24T16:34:12Z")), "34:12"));
  it("shows 00:00 before the start", () => assert.equal(classClock(booking.starts_at, at("2026-11-24T15:55:00Z")), "00:00"));
});

describe("feedback", () => {
  it("needs a star", () => assert.ok("error" in checkFeedback({ rating: 0 })));
  it("keeps only known tags", () => assert.deepEqual(checkFeedback({ rating: 5, tags: ["Fun", "Rude", "Fun"] }), { rating: 5, tags: ["Fun"] }));
});

describe("calendar file", () => {
  it("has the class times", () => {
    const ics = classIcs({ id: "b1", startsAt: booking.starts_at, endsAt: booking.ends_at, title: "English, with Ngozi", url: "https://x/learn/class/b1" });
    assert.match(ics, /DTSTART:20261124T160000Z/);
    assert.match(ics, /DTEND:20261124T170000Z/);
    assert.match(ics, /SUMMARY:English\\, with Ngozi/);
  });
});
