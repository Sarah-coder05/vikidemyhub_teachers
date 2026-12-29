import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoLoader } from "@/components/loading";
import { createClient } from "@/lib/supabase/server";
import { ConsentButtons } from "./consent-buttons";

/**
 * Supabase Auth (OAuth 2.1 server) sends a tutor here when Claude or ChatGPT asks to connect to Vikidemy Teachers.
 * The tutor must be signed in; this page shows who is asking and lets them allow or deny.
 * Supabase dashboard: Authentication → OAuth Server, authorization path /oauth/consent.
 */

const LOGIN_PATH = "/login";

export const metadata = { title: "Connect an app — Vikidemy Teachers", robots: { index: false, follow: false } };

async function decide(formData: FormData) {
  "use server";
  const authorizationId = String(formData.get("authorization_id") ?? "");
  const approve = formData.get("decision") === "approve";
  const supabase = await createClient();

  const { data, error } = approve
    ? await supabase.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
    : await supabase.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });

  if (error || !data) redirect(`/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}&error=1`);
  redirect(data.redirect_url);
}

export default function OAuthConsentPage({ searchParams }: { searchParams: Promise<{ authorization_id?: string; error?: string }> }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-surface text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1100px] items-center px-6 py-3 max-sm:px-4">
          <Link href="/" aria-label="Vikidemy Teachers home" className="inline-flex min-h-11 items-center">
            <Image src="/landing/logo.svg" alt="" width={34} height={29} className="h-[29px] w-[34px]" />
          </Link>
        </div>
      </header>
      <main className="mx-auto box-border flex w-full max-w-[480px] flex-1 flex-col px-6 py-12 max-sm:px-4 max-sm:py-8">
        <Suspense fallback={<LogoLoader status="Loading the request…" />}>
          <Consent searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

const card = "flex flex-col gap-5 rounded-[28px] bg-white p-[clamp(22px,4vw,32px)]";

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={card}>
      <h1 className="m-0 text-[22px] font-semibold tracking-[-0.01em]">{title}</h1>
      <div className="text-[15px] leading-[1.6] text-muted">{children}</div>
    </section>
  );
}

async function Consent({ searchParams }: { searchParams: Promise<{ authorization_id?: string; error?: string }> }) {
  const { authorization_id: authorizationId, error: failed } = await searchParams;
  if (!authorizationId) {
    return (
      <Message title="Missing connection request">
        <p className="m-0">Start again from Claude or ChatGPT.</p>
      </Message>
    );
  }

  const supabase = await createClient();
  const back = `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`;
  // Ask Supabase, not just the cookie: a sign-in that was ended elsewhere still has a valid-looking token
  // for up to an hour, and Supabase then refuses the request with "session_not_found".
  const { data: auth, error: authError } = await supabase.auth.getUser();
  const userId = auth?.user?.id;
  if (!userId) {
    // A stale sign-in: clear it first, or the log-in page would treat the visitor as still signed in.
    redirect(authError ? `/auth/signout?next=${encodeURIComponent(back)}` : `${LOGIN_PATH}?next=${encodeURIComponent(back)}`);
  }

  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
  if (error?.code === "session_not_found") redirect(`/auth/signout?next=${encodeURIComponent(back)}`);
  if (error || !data) {
    return (
      <Message title="This request has expired">
        <p className="m-0">Start the connection again from Claude or ChatGPT.</p>
      </Message>
    );
  }

  // Already approved before: go straight back to the app that asked.
  if (!("authorization_id" in data)) redirect(data.redirect_url);

  // Only tutor accounts can connect (RLS: a teacher can only read their own row).
  const { data: teacher } = await supabase.from("teachers").select("full_name").eq("id", userId).maybeSingle();
  if (!teacher) {
    return (
      <Message title="Only tutors can connect">
        <p className="m-0">
          You&apos;re signed in as <strong className="text-ink">{auth.user?.email}</strong>, which isn&apos;t a tutor account. Only Vikidemy
          Teachers tutor accounts can connect to Claude or ChatGPT.
        </p>
        {/* A plain link (not next/link) so it's never prefetched: opening it signs this account out. */}
        <a href={`/auth/signout?next=${encodeURIComponent(back)}`} className="mt-4 inline-block font-semibold text-brand hover:text-brand-dark">
          Sign in with a tutor account
        </a>
      </Message>
    );
  }

  const app = data.client.name;
  return (
    <section className={card}>
      <div>
        <h1 className="m-0 text-[24px] leading-[1.25] font-semibold tracking-[-0.01em]">Connect {app} to Vikidemy Teachers?</h1>
        <p className="mt-2 mb-0 text-[15px] text-muted">
          Signed in as <strong className="text-ink">{data.user.email}</strong>.
        </p>
      </div>

      {failed && (
        <p role="alert" className="m-0 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-sm font-medium text-[#B42318]">
          That didn&apos;t go through. Please try again, or start again from {app}.
        </p>
      )}

      <div className="flex flex-col gap-2.5">
        <p className="m-0 text-[15px] font-semibold">{app} will be able to:</p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[15px] leading-[1.5]">
          {["See your class schedule, students and their class credits left", "See your earnings and reviews", "Accept or decline class requests when you ask it to"].map((t) => (
            <li key={t} className="flex items-start gap-2.5">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="mt-[3px] flex-none text-brand">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
              {t}
            </li>
          ))}
        </ul>
      </div>

      <p className="m-0 rounded-xl bg-surface px-4 py-3 text-sm leading-[1.55] text-muted">
        It can&apos;t take payments, change prices or cancel classes. You can disconnect it any time from {app}&apos;s settings.
      </p>

      <form action={decide}>
        <input type="hidden" name="authorization_id" value={data.authorization_id} />
        <ConsentButtons />
      </form>
    </section>
  );
}
