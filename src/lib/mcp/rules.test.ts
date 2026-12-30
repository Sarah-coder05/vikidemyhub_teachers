import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { answersReleased, assignmentStatusLabel, matchStudent, mostMissed, preview, scoreText, unreadByChat } from "./rules";

const students = [
  { id: "11111111-1111-1111-1111-111111111111", name: "Grace Okafor" },
  { id: "22222222-2222-2222-2222-222222222222", name: "David Okafor" },
  { id: "33333333-3333-3333-3333-333333333333", name: "Grace Bello" },
];

describe("matchStudent", () => {
  it("finds by id", () => assert.deepEqual(matchStudent(students, students[1].id), { student: students[1] }));
  it("finds by full name, any case", () => assert.deepEqual(matchStudent(students, "grace okafor"), { student: students[0] }));
  it("finds by a unique first name", () => assert.deepEqual(matchStudent(students, "David"), { student: students[1] }));
  it("asks which one when a name matches two", () => {
    const r = matchStudent(students, "Grace");
    assert.ok("error" in r && r.error.includes("More than one") && r.error.includes(students[2].id));
  });
  it("says when nobody matches", () => assert.ok("error" in matchStudent(students, "Tobi")));
  it("never matches another teacher's student id", () => assert.ok("error" in matchStudent(students, "44444444-4444-4444-4444-444444444444")));
});

describe("assignment wording", () => {
  it("labels each status", () => {
    assert.equal(assignmentStatusLabel("set", false), "set, not handed in yet");
    assert.equal(assignmentStatusLabel("handed_in", true), "handed in late, waiting to be marked");
    assert.equal(assignmentStatusLabel("marked", false), "marked");
  });
  it("formats scores", () => {
    assert.equal(scoreText(8, 10), "8/10");
    assert.equal(scoreText(7.5, 10), "7.5/10");
    assert.equal(scoreText(6, null), "6");
    assert.equal(scoreText(null, 10), null);
  });
});

describe("mostMissed", () => {
  const qs = [
    { position: 1, text: "2 + 2", correct: 1, marks: 1 },
    { position: 2, text: "Half of 10", correct: 0, marks: 1 },
    { position: 3, text: "Not marked yet", correct: null, marks: 1 },
  ];
  it("ranks the questions most students got wrong, counting blanks", () => {
    const subs: { answers: Record<string, number>; submitted_at: string | null }[] = [
      { answers: { "1": 1, "2": 3 }, submitted_at: "2026-12-29T10:00:00Z" },
      { answers: { "1": 0 }, submitted_at: "2026-12-29T11:00:00Z" },
      { answers: { "1": 0, "2": 2 }, submitted_at: null }, // not submitted: ignored
    ];
    assert.deepEqual(mostMissed(qs, subs), [
      { position: 2, text: "Half of 10", missed: 2, of: 2 },
      { position: 1, text: "2 + 2", missed: 1, of: 2 },
    ]);
  });
  it("is empty before anyone submits", () => assert.deepEqual(mostMissed(qs, [{ answers: {}, submitted_at: null }]), []));
});

describe("answersReleased", () => {
  it("immediate: once submitted", () => assert.equal(answersReleased("immediate", { submitted_at: "x", released_at: null }), true));
  it("manual: only once released", () => {
    assert.equal(answersReleased("manual", { submitted_at: "x", released_at: null }), false);
    assert.equal(answersReleased("manual", { submitted_at: "x", released_at: "y" }), true);
  });
});

describe("unreadByChat", () => {
  const me = "teacher";
  const m = (conversation_id: string, at: string, from = "student", role = "student", body = "hi") => ({
    conversation_id,
    sender_user_id: from,
    sender_role: role,
    body,
    attachment_name: null,
    created_at: at,
  });
  it("counts other people's messages after my last read, newest chat first", () => {
    const msgs = [
      m("a", "2026-12-29T09:00:00Z"),
      m("a", "2026-12-29T10:00:00Z", "student", "student", "latest in a"),
      m("a", "2026-12-29T11:00:00Z", me, "teacher"), // mine
      m("b", "2026-12-29T12:00:00Z", null as unknown as string, "system"), // system note
      m("c", "2026-12-29T08:00:00Z"), // read already
      m("d", "2026-12-29T13:00:00Z"),
    ];
    const reads = new Map([
      ["a", "2026-12-29T08:30:00Z"],
      ["c", "2026-12-29T08:30:00Z"],
    ]);
    assert.deepEqual(unreadByChat(msgs, reads, me), [
      { conversationId: "d", count: 1, at: "2026-12-29T13:00:00Z", preview: "hi" },
      { conversationId: "a", count: 2, at: "2026-12-29T10:00:00Z", preview: "latest in a" },
    ]);
  });
  it("previews 140 characters, or the file name", () => {
    assert.equal(preview({ body: "x".repeat(200), attachment_name: null }), `${"x".repeat(140)}…`);
    assert.equal(preview({ body: "  ", attachment_name: "photo.jpg" }), "[file: photo.jpg]");
  });
});
