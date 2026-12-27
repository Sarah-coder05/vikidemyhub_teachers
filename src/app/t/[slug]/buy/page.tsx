import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { ShieldCheckIcon } from "@/components/dashboard/nav-icons";
import { getTeacherOffer } from "@/lib/offers";
import { bundleHeldNote } from "@/lib/trial";
import { createClient } from "@/lib/supabase/server";
import { hasHouseRules, houseRulesVersion } from "@/lib/house-rules";
import { BundlePicker } from "./bundle-picker";
import { Skeleton, SkeletonRegion } from "@/components/loading";

export const metadata: Metadata = { title: "Buy class credits — Vikidemy Teachers", robots: { index: false } };

export default function BuyPage({ params }: PageProps<"/t/[slug]/buy">) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-6 py-3 max-sm:px-4">
          <Link href="/" className="inline-flex text-ink">
            <BrandLogo />
          </Link>
          <span className="inline-flex items-center gap-2 text-sm text-muted">
            <span className="text-brand">
              <ShieldCheckIcon size={18} />
            </span>
            <span className="max-[420px]:hidden">Secure payment by</span> Paystack
          </span>
        </div>
      </header>
      <Suspense fallback={<BuySkeleton />}>
        <Buy params={params} />
      </Suspense>
    </div>
  );
}

async function Buy({ params }: { params: PageProps<"/t/[slug]/buy">["params"] }) {
  // Per-person page: render at request time so the clock and session reads never run while prerendering.
  await connection();
  const { slug } = await params;
  const offer = await getTeacherOffer(slug);
  if (!offer) notFound();

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect(`/t/${slug}/join`);

  const { data: learner } = await supabase.from("learners").select("id").eq("id", userId).maybeSingle();
  if (!learner) {
    return (
      <main className="mx-auto max-w-[560px] px-6 py-16 text-center">
        <h1 className="m-0 text-2xl font-semibold">You&apos;re logged in as a teacher</h1>
        <p className="mt-2 mb-6 text-muted">To buy class credits, log out and create a learner account.</p>
        <Link href={`/t/${slug}`} className="font-semibold text-brand-dark underline">
          Back to {offer.firstName}&apos;s page
        </Link>
      </main>
    );
  }

  // During the teacher's free month, bundles over 8 class credits are shown but held back.
  const now = new Date();
  const { data: students } = await supabase
    .from("students")
    .select("id, first_name, is_self")
    .eq("learner_id", userId)
    .order("created_at");

  return (
    <BundlePicker
      slug={slug}
      teacher={{
        fullName: offer.fullName,
        firstName: offer.firstName,
        photoUrl: offer.photoUrl,
        subjects: offer.subjects,
      }}
      houseRulesVersion={hasHouseRules(offer.houseRules) ? houseRulesVersion(offer.houseRules) : null}
      bundles={offer.bundles.map((b) => ({
        credits: b.credits,
        totalNgn: b.totalNgn,
        perClassNgn: b.perClassNgn,
        savingNgn: b.savingNgn,
        held: bundleHeldNote(b.credits, offer, now, offer.firstName),
      }))}
      students={students ?? []}
    />
  );
}

function BuySkeleton() {
  return (
    <SkeletonRegion label="Loading class credit bundles" className="mx-auto box-border flex max-w-[1200px] flex-wrap items-start gap-7 px-6 py-10 max-sm:px-4 max-sm:py-7">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
        <Skeleton className="h-9 w-full max-w-[560px]" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <div className="flex gap-2.5">
          <Skeleton className="h-11 w-20 rounded-full" />
          <Skeleton className="h-11 w-20 rounded-full" />
        </div>
        <Skeleton className="h-[212px] w-full rounded-2xl" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[84px] w-full rounded-2xl" />
        ))}
      </div>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-3xl bg-white p-6">
        <Skeleton className="h-6 w-28" />
        <div className="flex items-center gap-3">
          <Skeleton className="size-12 rounded-full" />
          <Skeleton className="h-4 w-40" />
        </div>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-[52px] w-full rounded-xl" />
      </div>
    </SkeletonRegion>
  );
}
