import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { ShieldCheckIcon } from "@/components/dashboard/nav-icons";
import { getTeacherOffer } from "@/lib/offers";
import { createClient } from "@/lib/supabase/server";
import { BundlePicker } from "./bundle-picker";

export const metadata: Metadata = { title: "Choose your classes — Vikidemy Teachers", robots: { index: false } };

export default function BuyPage({ params }: PageProps<"/t/[slug]/buy">) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-6 py-3 max-sm:px-4">
          <Link href="/learn" className="inline-flex text-ink">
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
      <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
        <Buy params={params} />
      </Suspense>
    </div>
  );
}

async function Buy({ params }: { params: PageProps<"/t/[slug]/buy">["params"] }) {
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
        <p className="mt-2 mb-6 text-muted">To buy classes, log out and create a learner account.</p>
        <Link href={`/t/${slug}`} className="font-semibold text-brand-dark underline">
          Back to {offer.firstName}&apos;s page
        </Link>
      </main>
    );
  }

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
      bundles={offer.bundles.map((b) => ({
        classes: b.classes,
        totalNgn: b.totalNgn,
        perClassNgn: b.perClassNgn,
        savingNgn: b.savingNgn,
      }))}
      students={students ?? []}
    />
  );
}
