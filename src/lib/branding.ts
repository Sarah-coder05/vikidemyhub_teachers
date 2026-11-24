/**
 * A teacher's banner and colour. Pure helpers shared by the editor (browser), the upload action and the pages.
 */

/** Colours a teacher can pick. Every one passes 4.5:1 contrast with white text. */
export const BRAND_COLORS = [
  { hex: "#C2410C", name: "Coral" },
  { hex: "#11809F", name: "Teal" },
  { hex: "#6D28D9", name: "Purple" },
  { hex: "#15803D", name: "Green" },
  { hex: "#1F2A44", name: "Navy" },
  { hex: "#BE185D", name: "Pink" },
] as const;

/** The website's own colour, used when a teacher hasn't picked one. */
export const DEFAULT_BRAND_COLOR = "#11809F";

export function isBrandColor(value: unknown): value is (typeof BRAND_COLORS)[number]["hex"] {
  return typeof value === "string" && BRAND_COLORS.some((c) => c.hex === value.toUpperCase());
}

/** The teacher's colour if it's on the list, else the website colour. */
export function brandColorOrDefault(value: string | null | undefined): string {
  return isBrandColor(value) ? value.toUpperCase() : DEFAULT_BRAND_COLOR;
}

/** Mixes a colour with white: `amount` 0.12 → a soft 12% tint for chips and bars. */
export function tint(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c * amount + 255 * (1 - amount));
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0").toUpperCase()}`;
}

/** Darker shade for hover/pressed states. */
export function shade(hex: string, amount = 0.15): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c * (1 - amount)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0").toUpperCase()}`;
}

/** CSS variables for a teacher's theme, set on the learner layout and the teacher's profile page. */
export function accentVars(color: string | null | undefined): Record<string, string> {
  const c = brandColorOrDefault(color);
  return { "--accent": c, "--accent-strong": shade(c), "--accent-tint": tint(c, 0.12), "--accent-soft": tint(c, 0.3) };
}

// ---------------------------------------------------------------------------
// Banner
// ---------------------------------------------------------------------------

export const BANNER = { width: 1600, height: 440, smallWidth: 800, smallHeight: 220 } as const;
export const BANNER_MAX_BYTES = 5 * 1024 * 1024;
export const BANNER_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Checks an upload before it's sent (browser) and again before it's processed (server). */
export function checkBannerFile(file: { type: string; size: number }): string | null {
  if (!(BANNER_TYPES as readonly string[]).includes(file.type)) return "Please choose a JPG, PNG or WebP image.";
  if (file.size > BANNER_MAX_BYTES) return "Please choose an image under 5 MB.";
  if (file.size === 0) return "That file is empty. Please choose another image.";
  return null;
}

/** Full-size banners are saved as …-1600.webp with a …-800.webp copy for phones. */
export function bannerSmallUrl(url: string): string {
  return url.replace(/-1600\.webp$/, "-800.webp");
}

export type BannerTeacher = {
  banner_url: string | null;
  full_name: string | null;
  photo_url: string | null;
  subjects: string[];
  gradesLine: string;
};

/** What a banner shows: the teacher's own image, or the automatic one built from their profile. */
export type Banner =
  | { kind: "image"; src: string; srcSmall: string }
  | { kind: "auto"; title: string; line: string; photoUrl: string | null };

export function bannerFor(t: BannerTeacher): Banner {
  if (t.banner_url?.trim()) return { kind: "image", src: t.banner_url, srcSmall: bannerSmallUrl(t.banner_url) };
  const first = t.full_name?.trim().split(/\s+/)[0] || "your teacher";
  const subjects = t.subjects.slice(0, 3).join(", ");
  return {
    kind: "auto",
    title: `Learn with ${first}`,
    line: [subjects, t.gradesLine].filter(Boolean).join(" · "),
    photoUrl: t.photo_url,
  };
}

/**
 * The learner pages use the teacher's colour in place of our teal (the website colour if they haven't picked one):
 * buttons, links, active tabs and soft tints for chips and bars. Warnings and danger stay red.
 */
export function learnerTheme(color: string | null | undefined): Record<string, string> {
  const c = brandColorOrDefault(color);
  return {
    "--accent": c,
    "--accent-strong": shade(c),
    "--accent-tint": tint(c, 0.12),
    "--accent-soft": tint(c, 0.3),
    "--color-brand": c,
    "--color-brand-dark": shade(c),
    "--color-sky": c,
    "--color-sky-light": tint(c, 0.5),
    "--color-sky-tint": tint(c, 0.12),
    "--color-surface": "#F7F5F2",
  };
}
