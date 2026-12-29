import { connection } from "next/server";
import { Suspense } from "react";
import { AcceptTermsForm } from "@/components/auth/forms";
import { AuthShell } from "@/components/auth/shell";
import { createClient } from "@/lib/supabase/server";
import { Skeleton, SkeletonRegion } from "@/components/loading";

export const metadata = { title: "Agree to terms — Vikidemy Teachers" };

// Shown before onboarding to teachers who haven't accepted the current Terms and Privacy Policy
// (e.g. a first Google sign-in from the log-in page, or after either document is updated).
export default function AcceptTermsPage() {
  return (
    <AuthShell>
      <Suspense fallback={<SkeletonRegion label="Loading your details"><Skeleton className="h-[70px] w-full rounded-[14px]" /></SkeletonRegion>}>
        <AccountCard />
      </Suspense>
      <Suspense fallback={<Intro returning={false} />}>
        <IntroForViewer />
      </Suspense>
      <AcceptTermsForm />
    </AuthShell>
  );
}

/** New teachers are setting up; teachers who agreed before are here because the terms changed. */
function Intro({ returning }: { returning: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="m-0 text-[32px] leading-[1.15] font-medium tracking-[-0.02em]">
        {returning ? "We’ve updated our terms" : "One last thing"}
      </h1>
      <p className="m-0 text-base leading-[1.6] text-muted">
        {returning
          ? "Please read and agree to the updated terms to keep using your account."
          : "Before we set up your account, please read and agree to our terms."}
      </p>
    </div>
  );
}

async function IntroForViewer() {
  await connection(); // per visitor: reads their sign-in
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return <Intro returning={false} />;
  const { data: teacher } = await supabase.from("teachers").select("terms_accepted_at").eq("id", id).maybeSingle();
  return <Intro returning={!!teacher?.terms_accepted_at} />;
}

/** Which account is about to accept: photo, name, email and how they signed in. */
async function AccountCard() {
  await connection(); // per visitor: reads their sign-in
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return null;

  const { data: teacher } = await supabase
    .from("teachers")
    .select("full_name, email, photo_url")
    .eq("id", claims.sub)
    .maybeSingle();
  if (!teacher) return null;

  const provider = (claims.app_metadata as { provider?: string } | undefined)?.provider;
  const via = provider === "google" ? "Google" : "Email";
  const name = teacher.full_name || teacher.email;
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex items-center gap-3.5 rounded-[14px] border border-line px-3.5 py-3">
      {teacher.photo_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- photo from Google or Supabase Storage
        <img src={teacher.photo_url} alt="" className="size-11 rounded-full object-cover" />
      ) : (
        <span className="flex size-11 flex-none items-center justify-center rounded-full bg-ink text-sm font-semibold text-white">
          {initials}
        </span>
      )}
      <span className="flex min-w-0 flex-col leading-[1.35]">
        <span className="truncate text-[15px] font-semibold">{name}</span>
        <span className="truncate text-sm text-muted">
          {teacher.email} · {via}
        </span>
      </span>
    </div>
  );
}
