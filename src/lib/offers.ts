import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { paystackMode } from "./paystack";
import { BUNDLE_SIZES, isValidPrice, quoteBundle, type BundleQuote } from "./pricing";
import { profileTag } from "./profile";
import { createAdminClient } from "./supabase/admin";

/**
 * What a public teacher sells: their price and the bundles they've switched on.
 * Only "bookable" teachers have an offer: public profile, a price, at least one bundle on,
 * and a confirmed bank account for the current Paystack mode.
 * Cached per teacher page and cleared whenever the teacher saves their profile or prices.
 */
export type TeacherOffer = {
  teacherId: string;
  slug: string;
  fullName: string;
  firstName: string;
  photoUrl: string | null;
  subjects: string[];
  levels: string[];
  priceNgn: number;
  bundles: BundleQuote[];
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
    .select("id, full_name, photo_url, subjects, levels, class_price_ngn, public_slug, is_public")
    .eq("public_slug", slug)
    .eq("is_public", true)
    .maybeSingle();
  if (!t || !isValidPrice(t.class_price_ngn)) return null;

  const [{ data: payout }, { data: rows }] = await Promise.all([
    admin.from("teacher_payout_accounts").select("paystack_mode").eq("teacher_id", t.id).maybeSingle(),
    admin.from("teacher_bundles").select("credits, discount_percent, enabled").eq("teacher_id", t.id),
  ]);
  if (!payout || payout.paystack_mode !== mode) return null;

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
    levels: t.levels,
    priceNgn: t.class_price_ngn as number,
    bundles,
  };
}
