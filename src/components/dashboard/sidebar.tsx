import Link from "next/link";
import { CountBadge } from "@/components/chat/count-badge";
import { UnreadBadge } from "@/components/chat/unread-badge";
import type { ComponentType, SVGProps } from "react";
import { logOut } from "@/app/(auth)/actions";
import { BrandLogo } from "@/components/brand-logo";
import { TRIAL_DAYS, trialDaysLeft, trialState } from "@/lib/trial";
import {
  ClassroomIcon,
  EarningsIcon,
  HomeIcon,
  LogOutIcon,
  ScheduleIcon,
  SessionsIcon,
  SettingsIcon,
  AssessmentIcon,
  AssignmentIcon,
  MessageIcon,
  StudentsIcon,
} from "./nav-icons";

type NavItem = { label: string; href?: string; section?: string; Icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }> };

// Items without an href are sections that haven't been built yet ("Soon").
const NAV: NavItem[] = [
  { label: "Home", href: "/dashboard", Icon: HomeIcon },
  { label: "Students", href: "/students", section: "/students", Icon: StudentsIcon },
  { label: "Messages", href: "/messages", section: "/messages", Icon: MessageIcon },
  { label: "Assignments", href: "/assignments", section: "/assignments", Icon: AssignmentIcon },
  { label: "Assessments", href: "/assessments", section: "/assessments", Icon: AssessmentIcon },
  { label: "Schedule", href: "/schedule", section: "/schedule", Icon: ScheduleIcon },
  { label: "Sessions", Icon: SessionsIcon },
  { label: "Classroom", Icon: ClassroomIcon },
  { label: "Earnings", href: "/earnings", section: "/earnings", Icon: EarningsIcon },
  { label: "Settings", href: "/settings/profile", section: "/settings", Icon: SettingsIcon },
];

type TrialTeacher = { trial_started_at: string | null; trial_ends_at: string | null; timezone: string };

export function Sidebar({ current, teacher }: { current: string; teacher?: TrialTeacher }) {

  return (
    <nav
      aria-label="Main"
      className="sticky top-0 flex h-screen w-[260px] flex-none flex-col gap-7 border-r border-line bg-white px-4 py-6 max-[960px]:hidden"
    >
      <div className="px-1.5">
        <Link href="/" aria-label="Vikidemy Teachers home" className="inline-flex text-ink">
          <BrandLogo />
        </Link>
      </div>

      <div className="flex flex-col gap-1">
        {NAV.map(({ label, href, section, Icon }) => {
          const active = href === current || current.startsWith(section ?? "\0");
          const cls = `flex min-h-11 items-center gap-3 rounded-[10px] px-3.5 text-[15px] ${
            active ? "bg-sky-tint font-semibold text-brand-dark" : "font-medium text-muted"
          }`;
          return href ? (
            <Link key={label} href={href} aria-current={active ? "page" : undefined} className={`${cls} hover:bg-surface`}>
              <Icon />
              {label}
              {href === "/messages" && <UnreadBadge className="ml-auto" />}
              {href === "/assignments" && <CountBadge src="/api/assignments/to-mark" label="to mark" className="ml-auto" />}
            </Link>
          ) : (
            <span key={label} aria-disabled="true" title="Coming soon" className={`${cls} cursor-default opacity-80`}>
              <Icon />
              {label}
              <span className="ml-auto rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted">Soon</span>
            </span>
          );
        })}
      </div>

      <div className="mt-auto flex flex-col gap-3">
        {teacher && <FreeMonthCard teacher={teacher} />}
        <form action={logOut}>
          <button
            type="submit"
            className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] border-0 bg-transparent px-3.5 text-[15px] font-medium text-muted hover:bg-surface hover:text-ink"
          >
            <LogOutIcon />
            Log out
          </button>
        </form>
      </div>
    </nav>
  );
}

/**
 * The teacher's free month (src/lib/trial.ts): before the first payment, while it runs, and gone after.
 * Rendered per request (it reads the clock), inside each page's Suspense boundary.
 */
function FreeMonthCard({ teacher }: { teacher: TrialTeacher }) {
  const now = new Date();
  const dates = { trialStartedAt: teacher.trial_started_at, trialEndsAt: teacher.trial_ends_at };
  const state = trialState(dates, now);
  if (state === "ended") return null;
  const label = <p className="m-0 text-xs font-semibold tracking-[0.06em] text-sky-light uppercase">Free month</p>;
  const box = "flex flex-col gap-2 rounded-2xl bg-navy p-4 text-white";
  if (state === "not_started") {
    return (
      <div className={box}>
        {label}
        <p className="m-0 text-[15px] font-semibold">Starts with your first payment</p>
        <p className="m-0 text-[13px] leading-[1.45] text-on-dark">For 30 days you keep every payment except Paystack&apos;s charge.</p>
      </div>
    );
  }
  const left = trialDaysLeft(dates, now) ?? 0;
  const ends = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: teacher.timezone }).format(new Date(teacher.trial_ends_at as string));
  const used = Math.min(1, Math.max(0, (TRIAL_DAYS - left) / TRIAL_DAYS));
  return (
    <div className={box}>
      {label}
      <p className="m-0 text-[15px] font-semibold">
        {left} {left === 1 ? "day" : "days"} left
      </p>
      <div className="h-1.5 rounded-full bg-white/15" role="progressbar" aria-label="Free month used" aria-valuemin={0} aria-valuemax={TRIAL_DAYS} aria-valuenow={TRIAL_DAYS - left}>
        <div className="h-full rounded-full bg-sky" style={{ width: `${used * 100}%` }} />
      </div>
      <p className="m-0 text-[13px] leading-[1.45] text-on-dark">You keep every payment except Paystack&apos;s charge until {ends}.</p>
    </div>
  );
}

/** Compact header for screens narrower than the sidebar breakpoint. */
export function MobileTopBar({ current = "/dashboard" }: { current?: string }) {
  const links = [
    { label: "Home", href: "/dashboard", Icon: HomeIcon },
    { label: "Students", href: "/students", Icon: StudentsIcon },
    { label: "Messages", href: "/messages", Icon: MessageIcon },
    { label: "Assignments", href: "/assignments", Icon: AssignmentIcon },
    { label: "Assessments", href: "/assessments", Icon: AssessmentIcon },
    { label: "Schedule", href: "/schedule", Icon: ScheduleIcon },
    { label: "Earnings", href: "/earnings", Icon: EarningsIcon },
    { label: "Profile", href: "/settings/profile", Icon: SettingsIcon },
  ];
  return (
    <div className="hidden flex-col gap-2 border-b border-line bg-white px-5 py-3 max-[960px]:flex max-sm:px-4">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" aria-label="Vikidemy Teachers home" className="inline-flex text-ink">
          <BrandLogo />
        </Link>
        <form action={logOut}>
          <button
            type="submit"
            aria-label="Log out"
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-line bg-white px-3.5 text-sm font-medium text-ink"
          >
            <LogOutIcon size={18} />
            <span className="max-[380px]:hidden">Log out</span>
          </button>
        </form>
      </div>
      <nav aria-label="Main" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
        {links.map(({ label, href, Icon }) => {
          const active = current === href || ((href === "/students" || href === "/messages" || href === "/assignments" || href === "/assessments") && current.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-[10px] px-3 text-[15px] ${
                active ? "bg-sky-tint font-semibold text-brand-dark" : "font-medium text-muted"
              }`}
            >
              <Icon size={18} />
              {label}
              {href === "/messages" && <UnreadBadge />}
              {href === "/assignments" && <CountBadge src="/api/assignments/to-mark" label="to mark" />}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
