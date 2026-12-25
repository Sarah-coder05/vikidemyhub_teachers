import Link from "next/link";
import { Suspense } from "react";
import { BellIcon, CalendarPlusIcon, CheckIcon } from "@/components/dashboard/nav-icons";
import { ProfileMenu } from "@/components/dashboard/profile-menu";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { settleTeacherPayments } from "@/lib/payments";
import { hasWeeklyHours, todayIn } from "@/lib/availability";
import { TRIAL_MAX_CREDITS, trialDaysLeft, trialState } from "@/lib/trial";
import { paystackMode } from "@/lib/paystack";
import { zonedToUtc } from "@/lib/slots";
import { createClient } from "@/lib/supabase/server";
import type { ClassFeedback, ClassRequest, Teacher } from "@/types/database";
import { ReportReview } from "./report-review";
import DashboardLoading from "./loading";

export default function DashboardPage() {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<DashboardLoading />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}

async function Dashboard() {
  const teacher = await getCurrentTeacher("/dashboard");
  await settleTeacherPayments(teacher.id).catch(() => {});
  const supabase = await createClient();
  // "Today" is the teacher's own calendar day, in their time zone.
  const today = todayIn(teacher.timezone);
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const dayStart = zonedToUtc(today, 0, teacher.timezone).toISOString();
  const dayEnd = zonedToUtc(tomorrow, 0, teacher.timezone).toISOString();
  const [{ data: requests }, { data: payout }, { data: availability }, { data: feedback }, { count: classesToday }, { count: students }] = await Promise.all([
    supabase.from("class_requests").select("*").eq("teacher_id", teacher.id).order("created_at", { ascending: false }).limit(5),
    supabase.from("teacher_payout_accounts").select("paystack_mode").eq("teacher_id", teacher.id).maybeSingle(),
    supabase.from("teacher_availability").select("weekly").eq("teacher_id", teacher.id).maybeSingle(),
    supabase
      .from("class_feedback")
      .select("booking_id, rating, tags, review, reviewer_name, is_public, reported_at, hidden_at, created_at")
      .eq("teacher_id", teacher.id)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("teacher_id", teacher.id)
      .eq("status", "booked")
      .gte("starts_at", dayStart)
      .lt("starts_at", dayEnd),
    // A student is anyone who has bought class credits with this teacher.
    supabase.from("credit_balances").select("student_id", { count: "exact", head: true }).eq("teacher_id", teacher.id),
  ]);
  const studentCount = students ?? 0;
  const paymentsDone = Boolean(payout && payout.paystack_mode === paystackMode() && teacher.class_price_ngn);
  const availabilityDone = hasWeeklyHours(availability?.weekly);

  return (
    <div className="flex min-h-screen">
      <Sidebar current="/dashboard" plan={teacher.plan} studentCount={studentCount} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar />
        <main className="flex flex-col gap-6 px-[clamp(20px,3vw,44px)] py-7">
          <Header teacher={teacher} />
          <FreeMonth teacher={teacher} />
          {!(teacher.is_public && paymentsDone && availabilityDone) && (
            <GettingStarted profileDone={teacher.is_public} paymentsDone={paymentsDone} availabilityDone={availabilityDone} />
          )}
          {requests && requests.length > 0 && <ClassRequests requests={requests} timezone={teacher.timezone} />}
          {feedback && feedback.length > 0 && <Feedback items={feedback} slug={teacher.is_public ? teacher.public_slug : null} />}
          <Stats classesToday={classesToday ?? 0} studentCount={studentCount} limit={null} />
          <UpcomingSessions />
        </main>
      </div>
    </div>
  );
}

/** "Free month: X days left" while the teacher's 30 days without a Vikidemy fee are running. */
function FreeMonth({ teacher }: { teacher: Teacher }) {
  const dates = { trialStartedAt: teacher.trial_started_at, trialEndsAt: teacher.trial_ends_at };
  const now = new Date();
  const state = trialState(dates, now);
  if (state === "ended") return null;
  const days = trialDaysLeft(dates, now);
  const ends = teacher.trial_ends_at
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: teacher.timezone }).format(new Date(teacher.trial_ends_at))
    : null;
  return (
    <section aria-label="Free month" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sky-tint px-5 py-4">
      <div>
        <p className="m-0 text-[17px] font-semibold">
          {state === "active" ? `Free month: ${days} ${days === 1 ? "day" : "days"} left` : "Your free month starts with your first payment"}
        </p>
        <p className="m-0 text-sm text-muted">
          {state === "active"
            ? `No Vikidemy fee until ${ends}: you keep everything except Paystack's charge. Learners can buy up to ${TRIAL_MAX_CREDITS} class credits at a time until then.`
            : `For 30 days from your first learner payment there's no Vikidemy fee: you keep everything except Paystack's charge.`}
        </p>
      </div>
    </section>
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
        <ProfileMenu
          name={teacher.full_name ?? ""}
          email={teacher.email}
          photoUrl={teacher.photo_url}
          publicSlug={teacher.public_slug}
          isPublic={teacher.is_public}
        />
      </div>
    </header>
  );
}

type Step = { title: string; body: string; done?: boolean; action?: string; href?: string; primary?: boolean };

function GettingStarted({ profileDone, paymentsDone, availabilityDone }: { profileDone: boolean; paymentsDone: boolean; availabilityDone: boolean }) {
  const STEPS: Step[] = [
    { title: "Create your account", body: "Your account is set up.", done: true },
    {
      title: "Add your bank and price",
      body: paymentsDone ? "Learners can pay you, straight to your bank." : "Add your bank account, price per class and class credit bundles. Needed before anyone can book.",
      action: "Set up payments",
      href: "/settings/payments",
      done: paymentsDone,
    },
    {
      title: "Set your availability",
      body: availabilityDone
        ? "Learners can book your free hours."
        : "Choose the hours learners can book. Your page takes payments once you have, so nobody pays for classes they can't book.",
      action: "Set hours",
      href: "/schedule/availability",
      done: availabilityDone,
    },
    {
      title: "Make your profile public and share your link",
      body: profileDone ? "Your page is live. Share the link with learners." : "Add a headline, bio and photo, then share your link with learners.",
      action: "Edit profile",
      href: "/settings/profile",
      done: profileDone,
    },
  ];
  const firstOpen = STEPS.findIndex((x) => !x.done);
  STEPS.forEach((x, i) => (x.primary = i === firstOpen));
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

function Feedback({ items, slug }: { items: Pick<ClassFeedback, "booking_id" | "rating" | "tags" | "review" | "reviewer_name" | "is_public" | "reported_at" | "hidden_at" | "created_at">[]; slug: string | null }) {
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-white p-[clamp(20px,3vw,32px)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-semibold">Reviews and feedback</h2>
        {slug && (
          <Link href={`/t/${slug}#reviews`} className="text-sm font-semibold text-brand">
            See them on your profile
          </Link>
        )}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {items.map((f) => (
          <li key={f.booking_id} className="flex flex-col gap-2 rounded-2xl border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[15px] font-semibold">
                <span aria-label={`${f.rating} out of 5 stars`} className="text-[#F79009]">
                  {"★".repeat(f.rating)}
                </span>
                <span aria-hidden="true" className="text-line-strong">
                  {"★".repeat(5 - f.rating)}
                </span>
                <span className="ml-2 text-sm font-normal text-muted">
                  {f.reviewer_name ?? "A learner"} · {day.format(new Date(f.created_at))}
                  {f.hidden_at ? " · removed" : f.is_public ? " · on your profile" : " · private"}
                </span>
              </span>
              {f.is_public && !f.hidden_at && <ReportReview bookingId={f.booking_id} reported={Boolean(f.reported_at)} />}
            </div>
            {f.review && <p className="m-0 text-[15px] leading-[1.55] whitespace-pre-line">{f.review}</p>}
            {f.tags.length > 0 && (
              <p className="m-0 text-sm text-muted">
                <span className="font-semibold">Only you see this:</span> {f.tags.join(", ")}
              </p>
            )}
          </li>
        ))}
      </ul>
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

function Stats({ classesToday, studentCount, limit }: { classesToday: number; studentCount: number; limit: number | null }) {
  return (
    <section className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
      <StatCard label="Classes today" value={classesToday} />
      <StatCard
        label="Students"
        value={studentCount}
        suffix={limit ? <span className="text-base font-medium text-muted">of {limit}</span> : null}
      />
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
