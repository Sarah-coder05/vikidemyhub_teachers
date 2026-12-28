import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { childLoginEmail, isUsername, normaliseUsername, usernameError } from "./child-sign-in";

describe("child sign-ins", () => {
  it("normalises what the parent or child types", () => assert.equal(normaliseUsername("  Grace.Lin "), "grace.lin"));
  it("accepts simple usernames", () => {
    for (const u of ["grace", "grace.lin", "tobi_2", "ada-ok"]) assert.equal(usernameError(u), null, u);
  });
  it("refuses short, long or odd usernames", () => {
    for (const u of ["gr", "a".repeat(31), ".grace", "grace lin", "grace@x", "gráce"]) assert.notEqual(usernameError(u), null, u);
  });
  it("treats anything without @ as a username at login", () => {
    assert.equal(isUsername("grace.lin"), true);
    assert.equal(isUsername("mei@example.com"), false);
  });
  it("hides the child behind an undeliverable address", () => {
    const e = childLoginEmail("grace", "6bf70f09-5bf0-47c6-aed5-c0dfbffeac94");
    assert.match(e, /^grace\.6bf70f09@children\.vikidemy\.invalid$/);
  });
});
