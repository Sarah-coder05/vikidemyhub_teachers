import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { profileTag } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import type { HouseRules } from "@/lib/house-rules";
import { loadHouseRules } from "@/lib/offers";
import { PUBLIC_TEACHER_COLUMNS, type Certification, type PublicTeacher } from "@/types/database";

export type PublicCertification = Pick<Certification, "id" | "title" | "issuer" | "year" | "file_url" | "file_name">;
export type PublicProfile = { teacher: PublicTeacher; certifications: PublicCertification[]; houseRules: HouseRules };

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
  const houseRules = await loadHouseRules(supabase, teacher.id);

  return { teacher, certifications: certifications ?? [], houseRules };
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
  const houseRules = await loadHouseRules(supabase, userId);

  return { teacher, certifications: certifications ?? [], houseRules };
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
