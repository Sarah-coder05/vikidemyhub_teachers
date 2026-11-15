import Link from "next/link";
import { Suspense } from "react";
import { BellIcon, CalendarPlusIcon, CheckIcon } from "@/components/dashboard/nav-icons";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { PLAN_STUDENT_LIMIT } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import type { ClassRequest, Teacher } from "@/types/database";

export default function DashboardPage() {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}

async function Dashboard() {
  const teacher = await getCurrentTeacher("/dashboard");
  // TODO: count from the students / sessions tables once they exist.
  const studentCount = 0;
  const sessionsToday = 0;
  const logsToWrite = 0;
  const supabase = await createClient();
  const { data: requests } = await supabase
    .from("class_requests")
    .select("*")
    .eq("teacher_id", teacher.id)
    .order("created_at", { ascending: false })
    .limit(5);

  return (
    <div className="flex min-h-screen">
      <Sidebar current="/dashboard" plan={teacher.plan} studentCount={studentCount} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar />
        <main className="flex flex-col gap-6 px-[clamp(20px,3vw,44px)] py-7">
          <Header teacher={teacher} />
          <GettingStarted profileDone={teacher.is_public} />
          {requests && requests.length > 0 && <ClassRequests requests={requests} timezone={teacher.timezone} />}
          <Stats
            sessionsToday={sessionsToday}
            studentCount={studentCount}
            limit={PLAN_STUDENT_LIMIT[teacher.plan]}
            logsToWrite={logsToWrite}
          />
          <UpcomingSessions />
        </main>
      </div>
    </div>
  );
}

function Header({ teacher }: { teacher: Teacher }) {
  const firstName = teacher.full_name?.trim().split(/\s+/)[0] || "there";
  // "Monday, 16 November" in the teacher's own timezone.
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: teacher.timezone })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  );
  const today = `${parts.weekday}, ${parts.day} ${parts.month}`;
  const initials =
    (teacher.full_name || teacher.email)
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";

  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="m-0 text-sm text-muted">{today}</p>
        <h1 className="mt-1 mb-0 text-[30px] font-medium tracking-[-0.02em] max-sm:text-[26px]">
          Welcome to Vikidemy, {firstName}
        </h1>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Notifications (coming soon)"
          disabled
          className="flex size-11 items-center justify-center rounded-full border border-line bg-white text-ink"
        >
          <BellIcon />
        </button>
        {teacher.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- user photo from Supabase Storage or Google
          <img src={teacher.photo_url} alt="Your profile" className="size-11 rounded-full object-cover" />
        ) : (
          <span
            role="img"
            aria-label="Your profile"
            className="flex size-11 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white"
          >
            {initials}
          </span>
        )}
      </div>
    </header>
  );
}

type Step = { title: string; body: string; done?: boolean; action?: string; href?: string; primary?: boolean };

const BASE_STEPS: Step[] = [
  { title: "Create your account", body: "Your profile is set up.", done: true },
  {
    title: "Add your first student",
    body: "Free plan includes 1 student. They'll get an invite by email.",
    action: "Add student",
    primary: true,
  },
  { title: "Set your availability", body: "Choose the hours students can book.", action: "Set hours" },
  { title: "Test your camera and mic", body: "A 30-second check before your first live class.", action: "Test now" },
];

function GettingStarted({ profileDone }: { profileDone: boolean }) {
  const STEPS: Step[] = [
    ...BASE_STEPS,
    {
      title: "Complete your profile",
      body: profileDone
        ? "Your public profile is live."
        : "Add a headline, bio, intro video and certificates so parents trust you.",
      action: "Edit profile",
      href: "/settings/profile",
      done: profileDone,
    },
  ];
  const done = STEPS.filter((s) => s.done).length;
  return (
    <section className="vt-in flex flex-wrap gap-7 rounded-[28px_28px_28px_6px] bg-white p-[clamp(20px,3vw,32px)]">
      <div className="flex flex-[1_1_260px] flex-col gap-3.5">
        <h2 className="m-0 text-2xl leading-[1.2] font-medium tracking-[-0.01em]">
          Let&apos;s get your first class booked
        </h2>
        <p className="m-0 text-[15px] leading-[1.6] text-muted">
          A few quick steps and your first student can book a slot.
        </p>
        <div className="flex items-center gap-3">
          <div aria-hidden="true" className="h-2 flex-1 rounded-full bg-line">
            <div className="h-full rounded-full bg-brand" style={{ width: `${(done / STEPS.length) * 100}%` }} />
          </div>
          <span className="text-sm font-semibold">
            {done} of {STEPS.length} done
          </span>
        </div>
      </div>

      <ol className="m-0 flex flex-[2_1_420px] list-none flex-col gap-2 p-0">
        {STEPS.map((s) => (
          <li
            key={s.title}
            className={`flex flex-wrap items-center gap-4 rounded-2xl p-4 ${s.primary ? "vt-pulse bg-sky-tint" : ""}`}
          >
            {s.done ? (
              <span className="flex size-8 flex-none items-center justify-center rounded-full bg-brand text-white">
                <CheckIcon size={18} />
              </span>
            ) : (
              <span aria-hidden="true" className="box-border size-8 flex-none rounded-full border-2 border-line-strong" />
            )}
            <div className="min-w-0 flex-[1_1_220px]">
              <p className={`m-0 text-base font-semibold ${s.done ? "text-muted line-through" : "text-ink"}`}>
                {s.title}
                {s.done && <span className="sr-only"> (done)</span>}
              </p>
              <p className="mt-0.5 mb-0 text-sm text-muted">{s.body}</p>
            </div>
            {s.done ? (
              <span className="text-sm font-semibold text-brand-dark">Done</span>
            ) : s.href ? (
              <Link
                href={s.href}
                className={`inline-flex min-h-11 items-center rounded-[10px] px-[18px] text-[15px] font-semibold whitespace-nowrap ${
                  s.primary ? "bg-brand text-white hover:bg-brand-dark" : "border border-line-strong bg-white text-ink hover:border-ink"
                }`}
              >
                {s.action}
              </Link>
            ) : (
              // Students, availability and the camera check aren't built yet.
              <span
                aria-disabled="true"
                title="Coming soon"
                className={`inline-flex min-h-11 cursor-default items-center rounded-[10px] px-[18px] text-[15px] font-semibold whitespace-nowrap ${
                  s.primary ? "bg-brand text-white" : "border border-line-strong bg-white text-ink"
                }`}
              >
                {s.action}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function ClassRequests({ requests, timezone }: { requests: ClassRequest[]; timezone: string }) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: timezone,
  });
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-white p-[clamp(20px,3vw,32px)]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-semibold">Class requests</h2>
        <span className="text-sm text-muted">From your public profile</span>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start gap-4 rounded-2xl border border-line p-4">
            <div className="min-w-0 flex-[1_1_260px]">
              <p className="m-0 text-base font-semibold">
                {r.name}
                {r.status === "new" && (
                  <span className="ml-2 rounded-full bg-sky-tint px-2 py-0.5 align-middle text-xs font-semibold text-brand-dark">
                    New
                  </span>
                )}
              </p>
              <p className="mt-0.5 mb-0 text-sm text-muted">
                {[r.subject, r.level, fmt.format(new Date(r.created_at))].filter(Boolean).join(" · ")}
              </p>
              {r.message && <p className="mt-2 mb-0 text-[15px] leading-[1.55] whitespace-pre-line">{r.message}</p>}
            </div>
            <a
              href={`mailto:${r.email}?subject=${encodeURIComponent("Your class request on Vikidemy Teachers")}`}
              className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong bg-white px-[18px] text-[15px] font-semibold whitespace-nowrap text-ink hover:border-ink"
            >
              Reply by email
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Stats({
  sessionsToday,
  studentCount,
  limit,
  logsToWrite,
}: {
  sessionsToday: number;
  studentCount: number;
  limit: number | null;
  logsToWrite: number;
}) {
  return (
    <section className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
      <StatCard label="Sessions today" value={sessionsToday} />
      <StatCard
        label="Students"
        value={studentCount}
        suffix={limit ? <span className="text-base font-medium text-muted">of {limit}</span> : null}
      />
      <StatCard label="Logs to write" value={logsToWrite} />
    </section>
  );
}

function StatCard({ label, value, suffix }: { label: string; value: number; suffix?: React.ReactNode }) {
  return (
    <div className="rounded-[20px] bg-white p-5">
      <p className="m-0 text-sm text-muted">{label}</p>
      <p className="mt-1.5 mb-0 text-[30px] font-semibold">
        {value} {suffix}
      </p>
    </div>
  );
}

function UpcomingSessions() {
  return (
    <section className="flex flex-col gap-5 rounded-3xl bg-white p-[clamp(20px,3vw,32px)]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-semibold">Upcoming sessions</h2>
        <span aria-disabled="true" title="Coming soon" className="text-sm font-semibold text-brand">
          Open schedule
        </span>
      </div>
      <div className="flex flex-col items-center gap-3.5 rounded-[18px] border-[1.5px] border-dashed border-line-strong px-6 py-10 text-center">
        <div
          aria-hidden="true"
          className="vt-float flex size-[88px] items-center justify-center rounded-3xl bg-sky-tint text-brand"
        >
          <CalendarPlusIcon size={44} />
        </div>
        <p className="m-0 text-[17px] font-semibold">No sessions yet</p>
        <p className="m-0 max-w-[380px] text-[15px] leading-[1.6] text-muted">
          When a student books one of your free slots, the class shows up here with a Join button.
        </p>
      </div>
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex min-h-screen" aria-busy="true">
      <div className="w-[260px] flex-none border-r border-line bg-white max-[960px]:hidden" />
      <main className="flex flex-1 flex-col gap-6 px-[clamp(20px,3vw,44px)] py-7">
        <div className="h-[66px] w-72 max-w-full animate-pulse rounded-xl bg-line" />
        <div className="h-64 animate-pulse rounded-[28px_28px_28px_6px] bg-white" />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[104px] animate-pulse rounded-[20px] bg-white" />
          ))}
        </div>
      </main>
    </div>
  );
}
