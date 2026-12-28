import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { publicOrigin } from "./public-origin";

const req = (url: string, headers: Record<string, string> = {}) => new NextRequest(url, { headers });

describe("publicOrigin", () => {
  it("uses the host the visitor asked for behind Cloud Run (not the container's 0.0.0.0:8080)", () =>
    assert.equal(
      publicOrigin(req("https://0.0.0.0:8080/auth/callback", { host: "vikidemy-teachers-test-1.europe-west2.run.app", "x-forwarded-proto": "https" })),
      "https://vikidemy-teachers-test-1.europe-west2.run.app",
    ));
  it("prefers x-forwarded-host", () =>
    assert.equal(publicOrigin(req("https://internal/x", { host: "internal", "x-forwarded-host": "teachers.vikidemyhub.com" })), "https://teachers.vikidemyhub.com"));
  it("keeps http for localhost", () => assert.equal(publicOrigin(req("http://localhost:3001/x", { host: "localhost:3001" })), "http://localhost:3001"));
  it("falls back to the configured site when the only host is the container's own", () => {
    const before = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = "https://teachers.vikidemyhub.com/";
    try {
      assert.equal(publicOrigin(req("https://0.0.0.0:8080/x", { host: "0.0.0.0:8080" })), "https://teachers.vikidemyhub.com");
    } finally {
      process.env.NEXT_PUBLIC_APP_URL = before;
    }
  });
});
