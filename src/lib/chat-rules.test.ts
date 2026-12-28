import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanMessage, dayLabel, eventLine, isQuietHours, safeFileName, shouldEmailNow, sniffType } from "./chat-rules";

const at = (iso: string) => new Date(iso);
const LAGOS = "Africa/Lagos"; // UTC+1

describe("message emails", () => {
  const base = { lastSentAt: null, zone: LAGOS };
  it("waits until a message has been unread for 15 minutes", () => {
    assert.equal(shouldEmailNow({ ...base, oldestUnreadAt: "2027-01-12T10:00:00Z", now: at("2027-01-12T10:14:00Z") }), false);
    assert.equal(shouldEmailNow({ ...base, oldestUnreadAt: "2027-01-12T10:00:00Z", now: at("2027-01-12T10:15:00Z") }), true);
  });
  it("sends nothing when everything is read", () => assert.equal(shouldEmailNow({ ...base, oldestUnreadAt: null, now: at("2027-01-12T12:00:00Z") }), false));
  it("sends at most one email per chat every 3 hours", () => {
    const p = { ...base, oldestUnreadAt: "2027-01-12T11:00:00Z" };
    assert.equal(shouldEmailNow({ ...p, lastSentAt: "2027-01-12T09:30:00Z", now: at("2027-01-12T12:00:00Z") }), false);
    assert.equal(shouldEmailNow({ ...p, lastSentAt: "2027-01-12T09:00:00Z", now: at("2027-01-12T12:00:00Z") }), true);
  });
  it("keeps quiet from 10 PM to 7 AM in the reader's time zone, then sends at 7", () => {
    const p = { ...base, oldestUnreadAt: "2027-01-12T20:00:00Z" };
    assert.equal(shouldEmailNow({ ...p, now: at("2027-01-12T21:00:00Z") }), false); // 10 PM Lagos
    assert.equal(shouldEmailNow({ ...p, now: at("2027-01-13T05:59:00Z") }), false); // 6:59 AM Lagos
    assert.equal(shouldEmailNow({ ...p, now: at("2027-01-13T06:00:00Z") }), true); // 7 AM Lagos
    assert.equal(shouldEmailNow({ ...p, now: at("2027-01-12T20:59:00Z") }), true); // 9:59 PM Lagos
  });
  it("uses each reader's own zone", () => {
    assert.equal(isQuietHours("Europe/London", at("2027-01-12T22:30:00Z")), true);
    assert.equal(isQuietHours("America/New_York", at("2027-01-12T22:30:00Z")), false); // 5:30 PM there
  });
});

describe("chat layout", () => {
  const now = at("2027-01-14T15:00:00Z");
  it("labels days", () => {
    assert.equal(dayLabel("2027-01-14T09:00:00Z", now, LAGOS), "Today");
    assert.equal(dayLabel("2027-01-13T09:00:00Z", now, LAGOS), "Yesterday");
    assert.equal(dayLabel("2027-01-11T09:00:00Z", now, LAGOS), "Mon 11 Jan");
    assert.equal(dayLabel("2026-12-30T09:00:00Z", now, LAGOS), "Wed 30 Dec 2026");
  });
  it("writes class events in the reader's zone", () => {
    assert.equal(eventLine("booked", "2027-01-14T15:00:00Z", LAGOS), "Class booked: Thu 14 Jan, 4:00 PM");
    assert.equal(eventLine("moved", "2027-01-15T15:00:00Z", LAGOS), "Class moved to Fri 15 Jan, 4:00 PM");
    assert.equal(eventLine("cancelled", "2027-01-14T15:00:00Z", "Europe/London"), "Class cancelled: Thu 14 Jan, 3:00 PM");
  });
});

describe("sending", () => {
  it("trims and limits messages", () => {
    assert.deepEqual(cleanMessage("  hi  ", false), { ok: true, body: "hi" });
    assert.equal(cleanMessage("   ", false).ok, false);
    assert.equal(cleanMessage("", true).ok, true);
    assert.equal(cleanMessage("a".repeat(2000), false).ok, true);
    assert.equal(cleanMessage("a".repeat(2001), false).ok, false);
  });
  it("recognises photos and PDFs by their bytes, not their names", () => {
    assert.equal(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), "image/png");
    assert.equal(sniffType(new TextEncoder().encode("%PDF-1.7")), "application/pdf");
    assert.equal(sniffType(new TextEncoder().encode("RIFF....WEBPVP8 ")), "image/webp");
    assert.equal(sniffType(new TextEncoder().encode("\0\0\0\x18ftypheic")), "image/heic");
    assert.equal(sniffType(new TextEncoder().encode("<html><script>")), null);
    assert.equal(sniffType(new TextEncoder().encode("MZ\x90\0")), null); // a Windows program
  });
  it("makes safe file names", () => {
    assert.equal(safeFileName("Homework page 22.JPG"), "homework-page-22.jpg");
    assert.equal(safeFileName("../../etc/passwd"), "etcpasswd");
    assert.equal(safeFileName("???"), "file");
  });
});
