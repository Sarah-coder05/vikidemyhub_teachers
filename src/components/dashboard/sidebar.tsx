import Link from "next/link";
import type { ComponentType, SVGProps } from "react";
import { logOut } from "@/app/(auth)/actions";
import { BrandLogo } from "@/components/brand-logo";
import { PLAN_LABEL, PLAN_STUDENT_LIMIT } from "@/lib/plans";
import type { Plan } from "@/types/database";
import {
  ClassroomIcon,
  EarningsIcon,
  HomeIcon,
  LogOutIcon,
  ScheduleIcon,
  SessionsIcon,
  SettingsIcon,
  StudentsIcon,
} from "./nav-icons";

type NavItem = { label: string; href?: string; section?: string; Icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }> };

// Items without an href are sections that haven't been built yet.
const NAV: NavItem[] = [
  { label: "Home", href: "/dashboard", Icon: HomeIcon },
  { label: "Students", Icon: StudentsIcon },
  { label: "Schedule", href: "/schedule/availability", section: "/schedule", Icon: ScheduleIcon },
  { label: "Sessions", Icon: SessionsIcon },
  { label: "Classroom", Icon: ClassroomIcon },
  { label: "Settings", href: "/settings/profile", section: "/settings", Icon: SettingsIcon },
  { label: "Earnings", href: "/earnings", section: "/earnings", Icon: EarningsIcon },
];

export function Sidebar({ current, plan, studentCount }: { current: string; plan: Plan; studentCount: number }) {
  const limit = PLAN_STUDENT_LIMIT[plan];
  // Keep a sliver of bar visible at zero, as in the design.
  const percent = limit ? Math.max(4, Math.min(100, (studentCount / limit) * 100)) : 4;

  return (
    <nav
      aria-label="Main"
      className="sticky top-0 flex h-screen w-[260px] flex-none flex-col gap-7 border-r border-line bg-white px-4 py-6 max-[960px]:hidden"
    >
      <div className="px-1.5">
        <Link href="/dashboard" className="inline-flex text-ink">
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
            </Link>
          ) : (
            <span key={label} aria-disabled="true" title="Coming soon" className={`${cls} cursor-default opacity-80`}>
              <Icon />
              {label}
            </span>
          );
        })}
      </div>

      <div className="mt-auto flex flex-col gap-3">
        <div className="flex flex-col gap-3 rounded-[18px] bg-navy p-[18px] text-white">
          <p className="m-0 text-[13px] font-semibold tracking-[0.06em] text-sky-light uppercase">{PLAN_LABEL[plan]}</p>
          <p className="m-0 text-[15px]">
            {limit ? `${studentCount} of ${limit} ${limit === 1 ? "student" : "students"}` : `${studentCount} students`}
          </p>
          <div aria-hidden="true" className="h-1.5 rounded-full bg-navy-raised">
            <div className="h-full rounded-full bg-sky" style={{ width: `${percent}%` }} />
          </div>
          {plan !== "pro" && (
            <Link href="/#pricing" className="text-sm font-semibold text-white underline hover:text-sky-light">
              Upgrade for more students
            </Link>
          )}
        </div>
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

/** Compact header for screens narrower than the sidebar breakpoint. */
export function MobileTopBar({ current = "/dashboard" }: { current?: string }) {
  const links = [
    { label: "Home", href: "/dashboard", Icon: HomeIcon },
    { label: "Schedule", href: "/schedule/availability", Icon: ScheduleIcon },
    { label: "Profile", href: "/settings/profile", Icon: SettingsIcon },
    { label: "Earnings", href: "/earnings", Icon: EarningsIcon },
  ];
  return (
    <div className="hidden flex-col gap-2 border-b border-line bg-white px-5 py-3 max-[960px]:flex max-sm:px-4">
      <div className="flex items-center justify-between gap-3">
        <Link href="/dashboard" className="inline-flex text-ink">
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
          const active = current === href;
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
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
