import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { profileTag } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { ratingSummary } from "@/lib/reviews";
import type { HouseRules } from "@/lib/house-rules";
import { loadHouseRules } from "@/lib/offers";
import { PUBLIC_TEACHER_COLUMNS, type Certification, type PublicTeacher } from "@/types/database";

export type PublicCertification = Pick<Certification, "id" | "title" | "issuer" | "year" | "file_url" | "file_name">;
export type PublicReview = { id: string; rating: number; review: string | null; reviewer: string; createdAt: string };
export type PublicProfile = {
  teacher: PublicTeacher;
  certifications: PublicCertification[];
  houseRules: HouseRules;
  /** "WAT", "GMT"… for the teacher's time zone, worked out with the profile (never while prerendering). */
  timezoneAbbr: string;
  rating: { average: string; count: number } | null;
  reviews: PublicReview[];
};

/** Public reviews (stars + written review, first name only). Never the private "what stood out" choices. */
async function loadReviews(teacherId: string) {
  const { data } = await createAdminClient()
    .from("class_feedback")
    .select("booking_id, rating, review, reviewer_name, created_at")
    .eq("teacher_id", teacherId)
    .eq("is_public", true)
    .is("hidden_at", null)
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = data ?? [];
  return {
    rating: ratingSummary(rows.map((r) => r.rating)),
    reviews: rows.slice(0, 20).map((r) => ({
      id: r.booking_id,
      rating: r.rating,
      review: r.review,
      reviewer: r.reviewer_name ?? "A learner",
      createdAt: r.created_at,
    })),
  };
}

/**
 * A public profile as a logged-out visitor sees it. Cached and tagged so
 * saving in the editor (updateTag) shows changes straight away.
 */
export async function getPublicProfile(slug: string): Promise<PublicProfile | null> {
  "use cache";
  cacheTag(profileTag(slug));
  cacheLife("hours");

  const supabase = createPublicClient();
  const { data: teacher } = await supabase
    .from("teachers")
    .select(PUBLIC_TEACHER_COLUMNS)
    .eq("public_slug", slug)
    .eq("is_public", true)
    .maybeSingle<PublicTeacher>();
  if (!teacher) return null;

  const { data: certifications } = await supabase
    .from("teacher_certifications")
    .select("id, title, issuer, year, file_url, file_name")
    .eq("teacher_id", teacher.id)
    .order("year", { ascending: false, nullsFirst: false });
  const [houseRules, reviews] = await Promise.all([loadHouseRules(supabase, teacher.id), loadReviews(teacher.id)]);

  return { teacher, certifications: certifications ?? [], houseRules, timezoneAbbr: timezoneAbbreviation(teacher.timezone), ...reviews };
}

/** Lets a teacher preview their own page before it's public. Reads the session, so never cached. */
export async function getOwnDraftProfile(slug: string): Promise<PublicProfile | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: teacher } = await supabase
    .from("teachers")
    .select(PUBLIC_TEACHER_COLUMNS)
    .eq("id", userId)
    .eq("public_slug", slug)
    .maybeSingle<PublicTeacher>();
  if (!teacher) return null;

  const { data: certifications } = await supabase
    .from("teacher_certifications")
    .select("id, title, issuer, year, file_url, file_name")
    .eq("teacher_id", userId)
    .order("year", { ascending: false, nullsFirst: false });
  const [houseRules, reviews] = await Promise.all([loadHouseRules(supabase, userId), loadReviews(userId)]);

  return { teacher, certifications: certifications ?? [], houseRules, timezoneAbbr: timezoneAbbreviation(teacher.timezone), ...reviews };
}

/** "WAT", "GMT", "EST"… falling back to the UTC offset. */
export function timezoneAbbreviation(zone: string) {
  let fallback = "";
  for (const locale of ["en-US", "en-NG", "en-GB"]) {
    try {
      const name =
        new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "short" })
          .formatToParts(new Date())
          .find((p) => p.type === "timeZoneName")?.value ?? "";
      if (!fallback) fallback = name;
      if (name && !/^GMT[+-−]/.test(name)) return name;
    } catch {
      return "";
    }
  }
  return fallback.replace("GMT", "UTC");
}
