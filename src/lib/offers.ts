import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { hasWeeklyHours } from "./availability";
import { sortGrades } from "./grades";
import type { HouseRules } from "./house-rules";
import { paystackMode } from "./paystack";
import { BUNDLE_SIZES, isValidPrice, quoteBundle, type BundleQuote } from "./pricing";
import { profileTag } from "./profile";
import { createAdminClient } from "./supabase/admin";

/**
 * What a public teacher sells: their price and the bundles they've switched on.
 * Only "bookable" teachers have an offer: public profile, a price, at least one bundle on,
 * a confirmed bank account for the current Paystack mode, and weekly hours learners can book
 * (so nobody pays for classes they can't book).
 * Cached per teacher page and cleared whenever the teacher saves their profile, prices or hours.
 */
export type TeacherOffer = {
  teacherId: string;
  slug: string;
  fullName: string;
  firstName: string;
  photoUrl: string | null;
  subjects: string[];
  grades: string[];
  houseRules: HouseRules;
  priceNgn: number;
  /** Every bundle the teacher has on, at the normal split. Apply the free month with src/lib/trial.ts at the payment's time. */
  bundles: BundleQuote[];
  /** The teacher's free month (null until their first live payment). */
  trialStartedAt: string | null;
  trialEndsAt: string | null;
};

export async function getTeacherOffer(slug: string): Promise<TeacherOffer | null> {
  "use cache";
  cacheTag(profileTag(slug));
  cacheLife("hours");
  return loadTeacherOffer(slug);
}

/** Uncached, straight from the database. Checkout uses this so a learner always pays today's price. */
export async function loadTeacherOffer(slug: string): Promise<TeacherOffer | null> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const mode = paystackMode();
  if (!mode) return null;

  // Server-only read: the payout table isn't visible to visitors.
  const admin = createAdminClient();
  const { data: t } = await admin
    .from("teachers")
    .select("id, full_name, photo_url, subjects, grades, class_price_ngn, public_slug, is_public, suspended_at, trial_started_at, trial_ends_at")
    .eq("public_slug", slug)
    .eq("is_public", true)
    .maybeSingle();
  // A suspended teacher's page stops taking payments (see the admin area).
  if (!t || t.suspended_at || !isValidPrice(t.class_price_ngn)) return null;

  const [{ data: payout }, { data: rows }, { data: availability }, houseRules] = await Promise.all([
    admin.from("teacher_payout_accounts").select("paystack_mode").eq("teacher_id", t.id).maybeSingle(),
    admin.from("teacher_bundles").select("credits, discount_percent, enabled").eq("teacher_id", t.id),
    admin.from("teacher_availability").select("weekly").eq("teacher_id", t.id).maybeSingle(),
    loadHouseRules(admin, t.id),
  ]);
  if (!payout || payout.paystack_mode !== mode) return null;
  if (!hasWeeklyHours(availability?.weekly)) return null;

  const defaults = { 4: 0, 8: 5, 12: 10 } as const;
  const bundles = BUNDLE_SIZES.map((credits) => {
    const row = rows?.find((r) => r.credits === credits);
    return { credits, discount: row?.discount_percent ?? defaults[credits], enabled: row?.enabled ?? true };
  })
    .filter((b) => b.enabled)
    .map((b) => quoteBundle(t.class_price_ngn as number, b.credits, b.discount));
  if (!bundles.length) return null;

  const fullName = t.full_name?.trim() || "Your tutor";
  return {
    teacherId: t.id,
    slug,
    fullName,
    firstName: fullName.split(/\s+/)[0],
    photoUrl: t.photo_url,
    subjects: t.subjects,
    grades: sortGrades(t.grades),
    houseRules,
    priceNgn: t.class_price_ngn as number,
    bundles,
    trialStartedAt: t.trial_started_at,
    trialEndsAt: t.trial_ends_at,
  };
}

/** A teacher's house rules in display order. Works with any client allowed to read them. */
export async function loadHouseRules(
  client: { from: ReturnType<typeof createAdminClient>["from"] },
  teacherId: string,
): Promise<HouseRules> {
  const { data } = await client
    .from("teacher_house_rules")
    .select("kind, text, position")
    .eq("teacher_id", teacherId)
    .order("position", { ascending: true });
  const rows = data ?? [];
  return { do: rows.filter((r) => r.kind === "do").map((r) => r.text), dont: rows.filter((r) => r.kind === "dont").map((r) => r.text) };
}
