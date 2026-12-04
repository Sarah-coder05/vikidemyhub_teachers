import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { safeNextPath } from "./next-path";

describe("safe ?next= after sign-in", () => {
  it("keeps a path on our site", () => assert.equal(safeNextPath("/schedule"), "/schedule"));
  it("keeps the query string (the OAuth consent link)", () =>
    assert.equal(safeNextPath("/oauth/consent?authorization_id=abc-123"), "/oauth/consent?authorization_id=abc-123"));
  for (const bad of [
    "https://evil.example",
    "//evil.example",
    "///evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/x\nhttps://evil.example",
    "javascript:alert(1)",
    "evil.example",
    "",
  ]) {
    it(`refuses ${JSON.stringify(bad)}`, () => assert.equal(safeNextPath(bad, "/dashboard"), "/dashboard"));
  }
  it("keeps encoded characters encoded (still a path on our site)", () => assert.equal(safeNextPath("/%0d%0aevil"), "/%0d%0aevil"));
  it("uses the fallback when missing", () => assert.equal(safeNextPath(null, "/learn"), "/learn"));
});
