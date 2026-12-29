import { Suspense } from "react";
import { zoneChipLabel } from "@/lib/availability";
import { getLearnerContext } from "@/lib/learner-context";
import { createClient } from "@/lib/supabase/server";
import { LearnerShell } from "../shell";
import { ChildAccountSettings } from "./child-sign-in-forms";
import { AccountSettings } from "./settings-forms";
import LearnerSettingsLoading from "./loading";

export const metadata = { title: "Account settings — Vikidemy Teachers" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<LearnerSettingsLoading />}>
      <Settings />
    </Suspense>
  );
}

const COMMON_ZONES = ["Africa/Lagos", "Europe/London", "America/New_York", "America/Toronto", "Europe/Dublin", "Asia/Dubai", "Africa/Accra", "Africa/Johannesburg"];

async function Settings() {
  const ctx = await getLearnerContext();
  if (ctx.viewer === "child" && ctx.selected) {
    const me = ctx.selected;
    return (
      <LearnerShell ctx={ctx} current="account">
        <main className="mx-auto box-border flex max-w-[1240px] flex-col gap-5 px-6 py-8 max-sm:px-4 max-sm:py-5">
          <h1 className="m-0 text-[clamp(26px,3.4vw,32px)] font-medium tracking-[-0.02em]">Your account</h1>
          <ChildAccountSettings firstName={me.first_name} username={me.username ?? ""} parentFirst={ctx.learner.full_name?.split(" ")[0] || "Your parent"} />
        </main>
      </LearnerShell>
    );
  }
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const providers = (auth.user?.identities ?? []).map((i) => i.provider);
  const hasPassword = providers.includes("email");

  const all = Intl.supportedValuesOf("timeZone");
  const current = ctx.learner.timezone || ctx.zone;
  const zones = [
    ...COMMON_ZONES.map((z) => ({ value: z, label: zoneChipLabel(z) })),
    ...(COMMON_ZONES.includes(current) ? [] : [{ value: current, label: zoneChipLabel(current) }]),
    ...all.filter((z) => !COMMON_ZONES.includes(z) && z !== current).map((z) => ({ value: z, label: z.replaceAll("_", " ") })),
  ];

  const isParent = ctx.students.some((s) => !s.is_self);
  return (
    <LearnerShell ctx={ctx} current="account">
      <main className="mx-auto box-border flex max-w-[1240px] flex-col gap-5 px-6 py-8 max-sm:px-4 max-sm:py-5">
        <header>
          <h1 className="m-0 text-[clamp(26px,3.4vw,32px)] font-medium tracking-[-0.02em]">Account settings</h1>
          <p className="m-0 text-[15px] text-muted">
            {ctx.learner.full_name ?? ctx.learner.email} · {isParent ? "parent account" : "learner account"}
          </p>
        </header>
        <AccountSettings
          learner={{
            fullName: ctx.learner.full_name ?? "",
            email: ctx.learner.email,
            phone: ctx.learner.phone ?? "",
            timezone: current,
            prefs: {
              email_day_before: ctx.learner.email_day_before,
              email_hour_before: ctx.learner.email_hour_before,
              email_summaries: ctx.learner.email_summaries,
              email_running_low: ctx.learner.email_running_low,
              save_data_default: ctx.learner.save_data_default,
              marketing: ctx.learner.marketing_opt_in,
              email_messages: ctx.learner.email_messages,
              email_child_messages: ctx.learner.email_child_messages,
              email_schoolwork: ctx.learner.email_schoolwork,
              email_child_schoolwork: ctx.learner.email_child_schoolwork,
            },
          }}
          students={ctx.students.map((s) => ({
            id: s.id,
            firstName: s.first_name,
            lastName: s.last_name ?? "",
            age: s.age,
            level: s.level ?? "",
            subject: s.subject ?? "",
            isSelf: s.is_self,
            teacherFirst: s.teacher?.firstName ?? null,
            creditsLeft: s.creditsLeft,
            booked: s.booked,
            username: s.username,
          }))}
          teacherFirst={ctx.selected?.teacher?.firstName ?? null}
          zones={zones}
          hasPassword={hasPassword}
          google={providers.includes("google")}
        />
      </main>
    </LearnerShell>
  );
}
