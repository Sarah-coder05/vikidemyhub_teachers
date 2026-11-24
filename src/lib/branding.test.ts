import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BANNER_MAX_BYTES,
  BRAND_COLORS,
  DEFAULT_BRAND_COLOR,
  accentVars,
  bannerFor,
  bannerSmallUrl,
  brandColorOrDefault,
  checkBannerFile,
  isBrandColor,
  tint,
} from "./branding";

describe("colour allow-list", () => {
  it("has the six colours", () => assert.deepEqual(BRAND_COLORS.map((c) => c.hex), ["#C2410C", "#11809F", "#6D28D9", "#15803D", "#1F2A44", "#BE185D"]));
  it("accepts a listed colour", () => assert.equal(isBrandColor("#6D28D9"), true));
  it("accepts lower case", () => assert.equal(isBrandColor("#6d28d9"), true));
  for (const bad of ["#FF0000", "red", "", "#11809F; background:url(x)", null, 42]) {
    it(`rejects ${JSON.stringify(bad)}`, () => assert.equal(isBrandColor(bad), false));
  }
  it("falls back to the website colour when none is picked", () => assert.equal(brandColorOrDefault(null), DEFAULT_BRAND_COLOR));
  it("falls back when the value isn't allowed", () => assert.equal(brandColorOrDefault("#123456"), DEFAULT_BRAND_COLOR));
  it("uses the teacher's colour", () => assert.equal(accentVars("#C2410C")["--accent"], "#C2410C"));
  it("mixes a soft tint with white", () => assert.equal(tint("#000000", 0.1), "#E6E6E6"));
});

describe("banner upload checks", () => {
  it("accepts JPG, PNG and WebP under 5 MB", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) assert.equal(checkBannerFile({ type, size: 1_000_000 }), null);
  });
  it("accepts exactly 5 MB", () => assert.equal(checkBannerFile({ type: "image/png", size: BANNER_MAX_BYTES }), null));
  it("rejects over 5 MB", () => assert.match(checkBannerFile({ type: "image/png", size: BANNER_MAX_BYTES + 1 })!, /under 5 MB/));
  for (const type of ["image/gif", "image/svg+xml", "application/pdf", ""]) {
    it(`rejects ${type || "no type"}`, () => assert.match(checkBannerFile({ type, size: 1000 })!, /JPG, PNG or WebP/));
  }
  it("rejects an empty file", () => assert.ok(checkBannerFile({ type: "image/png", size: 0 })));
});

describe("fallback banner", () => {
  const base = { full_name: "Ngozi Okafor", photo_url: "https://x/p.jpg", subjects: ["Maths", "English"], gradesLine: "Primary 4 – 6" };
  it("uses the automatic banner when banner_url is empty", () =>
    assert.deepEqual(bannerFor({ ...base, banner_url: null }), {
      kind: "auto",
      title: "Learn with Ngozi",
      line: "Maths, English · Primary 4 – 6",
      photoUrl: "https://x/p.jpg",
    }));
  it("treats a blank banner_url as empty", () => assert.equal(bannerFor({ ...base, banner_url: "  " }).kind, "auto"));
  it("still works with no subjects or grades", () =>
    assert.deepEqual(bannerFor({ ...base, banner_url: null, subjects: [], gradesLine: "" }), {
      kind: "auto",
      title: "Learn with Ngozi",
      line: "",
      photoUrl: "https://x/p.jpg",
    }));
  it("uses the uploaded banner and its phone copy", () =>
    assert.deepEqual(bannerFor({ ...base, banner_url: "https://s/banners/t/banner-1-1600.webp" }), {
      kind: "image",
      src: "https://s/banners/t/banner-1-1600.webp",
      srcSmall: "https://s/banners/t/banner-1-800.webp",
    }));
  it("names the phone copy", () => assert.equal(bannerSmallUrl("https://s/a-1600.webp"), "https://s/a-800.webp"));
});
