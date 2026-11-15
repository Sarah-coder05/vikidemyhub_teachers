import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/shell";
import { Avatar } from "@/components/avatar";
import { getTeacherOffer, type TeacherOffer } from "@/lib/offers";
import { createClient } from "@/lib/supabase/server";
import { LearnerSignupForm } from "./learner-signup-form";

export async function generateMetadata({ params }: PageProps<"/t/[slug]/join">): Promise<Metadata> {
  const { slug } = await params;
  const offer = await getTeacherOffer(slug);
  return {
    title: offer ? `Learn with ${offer.fullName} — Vikidemy Teachers` : "Create your account — Vikidemy Teachers",
    robots: { index: false },
  };
}

export default function JoinPage({ params }: PageProps<"/t/[slug]/join">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" aria-busy="true" />}>
      <Join params={params} />
    </Suspense>
  );
}

async function Join({ params }: { params: PageProps<"/t/[slug]/join">["params"] }) {
  const { slug } = await params;
  const offer = await getTeacherOffer(slug);
  if (!offer) notFound();

  // Already signed in as a learner: straight to choosing a bundle.
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (claims?.claims?.sub) {
    const { data: learner } = await supabase.from("learners").select("id").eq("id", claims.claims.sub).maybeSingle();
    if (learner) redirect(`/t/${slug}/buy`);
  }
  return (
    <AuthShell aside={<TeacherPanel offer={offer} />}>
      <LearnerSignupForm
        slug={slug}
        teacher={{ fullName: offer.fullName, photoUrl: offer.photoUrl }}
      />
    </AuthShell>
  );
}

function TeacherPanel({ offer }: { offer: TeacherOffer }) {
  const subline = [offer.subjects.slice(0, 3).join(" and "), offer.levels.slice(0, 3).join(", ")].filter(Boolean).join(" · ");
  return (
    <aside className="box-border min-w-0 flex-[1_1_560px] p-4 max-[960px]:hidden">
      <div className="sticky top-4 h-[calc(100vh-32px)] min-h-[600px] overflow-hidden rounded-[32px_32px_32px_8px] bg-navy">
        <Image
          src="/landing/tutor-headset.jpg"
          alt=""
          fill
          preload
          sizes="(max-width: 960px) 0px, 50vw"
          className="object-cover object-[40%_30%]"
        />
        <Link
          href={`/t/${offer.slug}`}
          className="absolute right-12 bottom-12 left-12 flex items-center gap-4 rounded-[20px] bg-white p-4 text-ink no-underline shadow-[0_18px_40px_rgba(16,24,40,0.25)] hover:shadow-[0_18px_48px_rgba(16,24,40,0.35)]"
        >
          <Avatar url={offer.photoUrl} name={offer.fullName} size={60} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-lg font-semibold">{offer.fullName}</span>
            {subline && <span className="truncate text-sm text-muted">{subline}</span>}
          </span>
        </Link>
      </div>
    </aside>
  );
}
