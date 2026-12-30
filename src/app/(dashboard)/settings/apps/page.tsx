import Link from "next/link";
import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { SettingsTabs } from "@/components/dashboard/settings-tabs";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { disconnectApp } from "./actions";
import { ConnectorAddress } from "./connector-address";
import AppsSettingsLoading from "./loading";

export const metadata = { title: "Connect an app — Vikidemy Teachers" };

const GUIDE_URL = "https://claude.ai/artifact/BPJMz8foFyvTqYdNcHh2Ls";
const EXAMPLES = [
  "What classes do I have this week?",
  "Which students are running low on class credits?",
  "What work is waiting for me to mark?",
  "How did everyone do on the fractions quiz, and which questions did most get wrong?",
  "Do I have any unread messages?",
  "Give me an overview of Grace.",
  "How much have I earned this month?",
];

export default function AppsSettingsPage() {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<AppsSettingsLoading />}>
        <AppsSettings />
      </Suspense>
    </div>
  );
}

const section = "box-border flex flex-col gap-5 rounded-3xl bg-white p-[clamp(20px,3vw,32px)]";

async function AppsSettings() {
  const teacher = await getCurrentTeacher("/dashboard");
  const supabase = await createClient();
  const { data: grants, error } = await supabase.auth.oauth.listGrants();
  const site = (process.env.NEXT_PUBLIC_APP_URL || "https://teachers.vikidemyhub.com").replace(/\/$/, "");
  const connectorUrl = `${site}/mcp`;
  const apps = [...(grants ?? [])].sort((a, b) => (a.granted_at < b.granted_at ? 1 : -1));

  return (
    <div className="flex min-h-screen">
      <Sidebar current="/settings/apps" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/settings/apps" />
        <main className="box-border flex flex-col gap-[22px] px-[clamp(20px,3vw,44px)] pt-7 pb-8">
          <header className="flex flex-col gap-3.5">
            <p className="m-0 text-sm text-muted">
              <Link href="/settings/profile" className="text-muted underline underline-offset-2 hover:text-ink">
                Settings
              </Link>{" "}
              / Connect an app
            </p>
            <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">Use with Claude or ChatGPT</h1>
            <SettingsTabs current="/settings/apps" />
          </header>

          <div className="flex max-w-[1120px] flex-col gap-[18px]">
            <section aria-labelledby="connect-heading" className={section}>
              <div className="flex flex-col gap-2">
                <h2 id="connect-heading" className="m-0 text-xl font-semibold">
                  Connect Claude or ChatGPT
                </h2>
                <p className="m-0 text-[15px] leading-[1.6] text-muted">Ask Claude or ChatGPT about your classes, students and earnings in plain words.</p>
              </div>

              <div className="flex flex-col gap-2">
                <p className="m-0 text-sm font-semibold">Connector address</p>
                <ConnectorAddress url={connectorUrl} />
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <h3 className="m-0 text-base font-semibold">In Claude</h3>
                  <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5 text-[15px] leading-[1.55]">
                    <li>Open Settings, then Connectors.</li>
                    <li>Choose Add custom connector.</li>
                    <li>Paste the address above and add it.</li>
                    <li>Click Connect, sign in to Vikidemy Teachers, then Allow.</li>
                  </ol>
                </div>
                <div className="flex flex-col gap-2">
                  <h3 className="m-0 text-base font-semibold">In ChatGPT</h3>
                  <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5 text-[15px] leading-[1.55]">
                    <li>Open Settings, then Apps &amp; Connectors (turn on Developer mode under Advanced if you don&apos;t see Create).</li>
                    <li>Choose Create, give it a name and paste the address above.</li>
                    <li>Pick OAuth for sign-in and create it.</li>
                    <li>Sign in to Vikidemy Teachers, then Allow.</li>
                  </ol>
                </div>
              </div>

              <p className="m-0 rounded-xl bg-surface px-4 py-3 text-sm leading-[1.55] text-muted">
                If nothing seems to happen after Connect, look for a new browser tab or window: the Vikidemy sign-in opens there.
              </p>

              <div className="flex flex-col gap-2">
                <h3 className="m-0 text-base font-semibold">Things to ask</h3>
                <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[15px] leading-[1.55]">
                  {EXAMPLES.map((q) => (
                    <li key={q}>&ldquo;{q}&rdquo;</li>
                  ))}
                </ul>
              </div>

              <a href={GUIDE_URL} target="_blank" rel="noopener noreferrer" className="w-fit text-[15px] font-semibold text-brand-dark underline underline-offset-2">
                Step-by-step guide with pictures
              </a>
            </section>

            <section aria-labelledby="connected-heading" className={section}>
              <h2 id="connected-heading" className="m-0 text-xl font-semibold">
                Connected apps
              </h2>
              {error ? (
                <p className="m-0 text-[15px] text-muted">We couldn&apos;t load your connected apps just now. Please refresh the page.</p>
              ) : apps.length ? (
                <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
                  {apps.map((g) => (
                    <li key={g.client.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                      <div className="min-w-0">
                        <p className="m-0 text-[15px] font-semibold">{g.client.name || "An app"}</p>
                        <p className="m-0 text-sm text-muted">
                          Connected{" "}
                          {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: teacher.timezone }).format(new Date(g.granted_at))}
                        </p>
                      </div>
                      <form action={disconnectApp}>
                        <input type="hidden" name="client_id" value={g.client.id} />
                        <button
                          type="submit"
                          className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold text-ink hover:border-ink"
                        >
                          Disconnect
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0 text-[15px] text-muted">No apps connected yet.</p>
              )}
              <p className="m-0 text-sm leading-[1.55] text-muted">
                It can read your schedule, students, earnings, reviews, assignments, quiz results and messages. It can&apos;t take payments, change prices,
                cancel classes, or send messages for you. It can accept or decline a class request, but only when you ask it to.
              </p>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
