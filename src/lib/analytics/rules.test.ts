import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { campaignParams, isTeacherPage, isTrackedPath, parseServerEvent, purchaseParams, safePageLocation, safePageTitle, validMeasurementId } from "./rules";

describe("where analytics runs", () => {
  it("runs on the public pages", () => {
    for (const p of ["/", "/privacy", "/terms", "/signup", "/login", "/check-email", "/accept-terms", "/t/ngozi-okafor", "/t/ngozi-okafor/buy", "/t/ngozi-okafor/join"]) {
      assert.equal(isTrackedPath(p), true, p);
    }
  });
  it("never runs in the learner area, admin, classroom or teacher pages", () => {
    for (const p of ["/learn", "/learn/paid", "/learn/book/a/b", "/admin", "/admin/payments", "/classroom/123", "/dashboard", "/settings/apps", "/onboarding", "/messages", "/oauth/consent", "/t/x/y/z"]) {
      assert.equal(isTrackedPath(p), false, p);
    }
  });
  it("knows a teacher page from its buy and join pages", () => {
    assert.equal(isTeacherPage("/t/ngozi-okafor"), true);
    assert.equal(isTeacherPage("/t/ngozi-okafor/buy"), false);
  });
});

describe("nothing personal reaches Google", () => {
  it("keeps only campaign tags in the page address", () => {
    assert.equal(
      safePageLocation("https://teachers.vikidemyhub.com", "/check-email", "?email=ada%40example.com&utm_source=linkedin"),
      "https://teachers.vikidemyhub.com/check-email?utm_source=linkedin",
    );
    assert.equal(
      safePageLocation("https://x.test", "/accept-terms", "?next=%2Foauth%2Fconsent%3Fauthorization_id%3Dabc"),
      "https://x.test/accept-terms",
    );
  });
  it("keeps utm tags and Google Ads click ids in a fixed order", () => {
    assert.equal(campaignParams("?gclid=abc&utm_campaign=test&utm_medium=cpc&utm_source=google&phone=0801").toString(), "utm_source=google&utm_medium=cpc&utm_campaign=test&gclid=abc");
  });
  it("replaces teacher page titles (they contain names)", () => {
    assert.equal(safePageTitle("/t/ngozi-okafor", "Ngozi Okafor — Vikidemy Teachers"), "Teacher page");
    assert.equal(safePageTitle("/t/ngozi-okafor/buy", "Buy credits with Ngozi"), "Teacher page: buy");
    assert.equal(safePageTitle("/signup", "Create your account — Vikidemy Teachers"), "Create your account — Vikidemy Teachers");
  });
  it("a purchase carries naira and the payment reference only", () => {
    const p = purchaseParams({ reference: "VKT-abc123", amountKobo: 7_600_000, credits: 8 });
    assert.deepEqual(p, {
      transaction_id: "VKT-abc123",
      value: 76000,
      currency: "NGN",
      items: [{ item_id: "credits_8", item_name: "8 class credits", price: 76000, quantity: 1 }],
    });
  });
});

describe("settings", () => {
  it("accepts only GA4 Measurement IDs", () => {
    assert.equal(validMeasurementId(" g-abc123xyz "), "G-ABC123XYZ");
    assert.equal(validMeasurementId("UA-12345-1"), null);
    assert.equal(validMeasurementId(""), null);
    assert.equal(validMeasurementId(undefined), null);
  });
  it("reads only known server events", () => {
    assert.deepEqual(parseServerEvent("teacher_signed_up.google"), { name: "teacher_signed_up", method: "google" });
    assert.equal(parseServerEvent("purchase"), null);
  });
});
