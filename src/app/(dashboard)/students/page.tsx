import Link from "next/link";
import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { getTeacherOffer } from "@/lib/offers";
import { settleTeacherPayments } from "@/lib/payments";
import { paystackMode } from "@/lib/paystack";
import { hasWeeklyHours } from "@/lib/availability";
import { daysUntil } from "@/lib/students";
import { loadStudentList } from "@/lib/students-data";
import { createClient } from "@/lib/supabase/server";
import { CopyLinkButton, LinkShare } from "./copy-link";
import StudentsLoading from "./loading";
import { StudentsView, type ListRow } from "./students-view";
import { StatCard, dayLabel, nextClassLabel } from "./ui";

export const metadata = { title: "Students — Vikidemy Teachers" };

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://teachers.vikidemyhub.com").replace(/\/$/, "");

export default function StudentsPage() {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<StudentsLoading />}>
        <Students />
      </Suspense>
    </div>
  );
}

async function Students() {
  const teacher = await getCurrentTeacher("/dashboard");
  // Confirm anything paid but not yet checked, so a new student shows up straight away.
  await settleTeacherPayments(teacher.id).catch(() => {});
  const now = new Date();
  const { rows, stats } = await loadStudentList(teacher.id, teacher.timezone, now);
  const link = teacher.public_slug ? `${APP_URL}/t/${teacher.public_slug}` : null;
  const zone = teacher.timezone;

  const list: ListRow[] = rows.map((r) => ({
    ...r,
    next: r.nextClassAt ? nextClassLabel(r.nextClassAt, zone, daysUntil(r.nextClassAt, zone, now)) : null,
    last: r.lastClassAt ? dayLabel(r.lastClassAt, zone) : null,
  }));

  return (
    <div className="flex min-h-screen">
      <Sidebar current="/students" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/students" />
        <main className="box-border flex flex-col gap-[22px] px-[clamp(20px,3vw,44px)] pt-7 pb-10">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">
                Students
                {rows.length > 0 && <span className="ml-2 text-lg font-medium text-muted sm:hidden">{rows.length}</span>}
              </h1>
              <p className="mt-1 mb-0 text-[15px] text-muted">Everyone who has bought class credits from you. New students join through your link.</p>
            </div>
            {rows.length > 0 && link && <CopyLinkButton url={link} />}
          </header>

          {rows.length === 0 ? (
            <EmptyState teacher={teacher} link={link} />
          ) : (
            <>
              <div className="flex flex-wrap gap-4 max-sm:hidden">
                <StatCard label="Students" value={stats.students} />
                <StatCard label="Classes this week" value={stats.classesThisWeek} />
                <StatCard label="Running low" value={stats.runningLow} tone={stats.runningLow ? "warn" : undefined} />
                <StatCard label="Class credits not booked" value={stats.notBooked} />
              </div>
              <StudentsView rows={list} />
            </>
          )}
        </main>
      </div>
    </div>
  );
}

type TeacherForSteps = Awaited<ReturnType<typeof getCurrentTeacher>>;

/** What the teacher still has to do before their page takes payments, or null when it does. */
async function nextStep(teacher: TeacherForSteps) {
  if (teacher.is_public && teacher.public_slug && (await getTeacherOffer(teacher.public_slug))) return null;
  const supabase = await createClient();
  const [{ data: payout }, { data: availability }] = await Promise.all([
    supabase.from("teacher_payout_accounts").select("paystack_mode").eq("teacher_id", teacher.id).maybeSingle(),
    supabase.from("teacher_availability").select("weekly").eq("teacher_id", teacher.id).maybeSingle(),
  ]);
  if (!payout || payout.paystack_mode !== paystackMode() || !teacher.class_price_ngn)
    return { title: "Add your bank and price first", body: "Learners can buy class credits once you've added your bank account and price.", href: "/settings/payments", action: "Set up payments" };
  if (!hasWeeklyHours(availability?.weekly))
    return { title: "Set your hours first", body: "Your page takes payments once learners have hours they can book.", href: "/schedule/availability", action: "Set hours" };
  if (!teacher.is_public)
    return { title: "Make your profile public first", body: "Add a headline, bio and photo, then make your page public.", href: "/settings/profile", action: "Edit profile" };
  return { title: "Switch on a bundle first", body: "Learners need at least one class credit bundle to choose from.", href: "/settings/payments", action: "Set up bundles" };
}

async function EmptyState({ teacher, link }: { teacher: TeacherForSteps; link: string | null }) {
  const step = await nextStep(teacher);
  const steps = [
    { n: 1, title: "Share your link", body: "By WhatsApp, text or your status." },
    { n: 2, title: "They buy class credits", body: "And book times from your hours." },
    { n: 3, title: "They appear here", body: "With their classes and class credits." },
  ];
  return (
    <section className="flex flex-col items-center gap-5 rounded-3xl bg-white px-6 py-14 text-center max-sm:py-10">
      <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-2xl bg-sky-tint text-brand">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
          <path d="M19 8v6M16 11h6" />
        </svg>
      </span>
      <div className="flex max-w-[460px] flex-col gap-2">
        <h2 className="m-0 text-[22px] font-semibold">No students yet</h2>
        <p className="m-0 text-[15px] leading-[1.55] text-muted">
          A student shows up here as soon as they, or their parent, buy class credits from your page. Send your link to the families you already teach.
        </p>
      </div>

      {step || !link ? (
        <div className="flex w-full max-w-[460px] flex-col items-center gap-2 rounded-2xl border border-line p-5">
          <p className="m-0 text-base font-semibold">{step?.title ?? "Make your profile public first"}</p>
          <p className="m-0 text-sm text-muted">{step?.body ?? "Your link appears once your page is public."}</p>
          <Link
            href={step?.href ?? "/settings/profile"}
            className="mt-1 inline-flex min-h-11 items-center rounded-[10px] bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark"
          >
            {step?.action ?? "Edit profile"}
          </Link>
        </div>
      ) : (
        <LinkShare url={link} />
      )}

      <ol className="m-0 grid w-full max-w-[640px] list-none grid-cols-3 gap-3 p-0 text-left max-sm:grid-cols-1">
        {steps.map((s) => (
          <li key={s.n} className="flex flex-col gap-1 rounded-2xl border border-line p-4">
            <span className="text-[13px] font-semibold text-brand-dark">{s.n}</span>
            <span className="text-[15px] font-semibold">{s.title}</span>
            <span className="text-sm text-muted">{s.body}</span>
          </li>
        ))}
      </ol>

      <p className="m-0 text-sm text-muted">
        Someone asked for a class but hasn&apos;t paid? Their request is on your{" "}
        <Link href="/dashboard" className="font-semibold text-brand-dark underline">
          Home
        </Link>{" "}
        page.
      </p>
    </section>
  );
}
