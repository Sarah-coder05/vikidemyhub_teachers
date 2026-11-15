import type { Teacher } from "@/types/database";

export const HEADLINE_MAX = 80;

/** Intro video limits, shared by the browser check and the server check. */
export const VIDEO_MAX_MB = 50;
export const VIDEO_MAX_BYTES = VIDEO_MAX_MB * 1024 * 1024;
export const VIDEO_TOO_BIG = `Please choose a video under ${VIDEO_MAX_MB} MB. Tip: record at 720p, or trim it to the best part.`;
export const ABOUT_MAX = 1000;
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** "Ngozi Okafor" → "ngozi-okafor" (lowercase letters, numbers and hyphens). */
export function slugify(input: string) {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function isValidSlug(slug: string) {
  return slug.length >= 3 && slug.length <= 40 && SLUG_RE.test(slug);
}

type PublishFields = Pick<Teacher, "photo_url" | "headline" | "about" | "subjects">;

/** What's still missing before a profile can go public (same rule as the database). */
export function missingForPublic(t: PublishFields) {
  const missing: string[] = [];
  if (!t.photo_url) missing.push("a photo");
  if (!t.headline?.trim()) missing.push("a headline");
  if (!t.about?.trim()) missing.push("About me");
  if (!t.subjects.length) missing.push("at least one subject");
  return missing;
}

/** Profile strength items, in the order the editor shows them. */
export function strengthItems(
  t: PublishFields & { hasVideo: boolean; certificationCount: number },
): { label: string; done: boolean }[] {
  return [
    { label: "Photo", done: Boolean(t.photo_url) },
    { label: "Headline", done: Boolean(t.headline?.trim()) },
    { label: "About me", done: Boolean(t.about?.trim()) },
    { label: "Subjects", done: t.subjects.length > 0 },
    { label: "Intro video", done: t.hasVideo },
    { label: "Certifications", done: t.certificationCount > 0 },
  ];
}

export function formatDuration(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
}

export function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024 ? `${Math.round(bytes / (1024 * 1024))} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function profileTag(slug: string) {
  return `teacher-profile:${slug}`;
}
