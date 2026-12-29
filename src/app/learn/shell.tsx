import Link from "next/link";
import Image from "next/image";
import { learnerTheme } from "@/lib/branding";
import { UnreadBadge } from "@/components/chat/unread-badge";
import { AssignmentIcon, CardIcon, HomeIcon, MessageIcon, ScheduleIcon, UserIcon } from "@/components/dashboard/nav-icons";
import type { LearnerContext } from "@/lib/learner-context";
import { LearnerSwitcher } from "./learner-switcher";

export type LearnerTab = "home" | "classes" | "assignments" | "messages" | "payments" | "account" | null;

const TABS = [
  { key: "home", label: "Home", href: "/learn", Icon: HomeIcon },
  { key: "classes", label: "Classes", href: "/learn/classes", Icon: ScheduleIcon },
  { key: "assignments", label: "Assignments", short: "Work", href: "/learn/assignments", Icon: AssignmentIcon },
  { key: "messages", label: "Messages", href: "/learn/messages", Icon: MessageIcon },
  { key: "payments", label: "Payments", href: "/learn/payments", Icon: CardIcon },
  { key: "account", label: "Account", href: "/learn/settings", Icon: UserIcon },
] as const;

/** The learner area frame: header (nav, learner switcher, account) and, on phones, a bottom tab bar. */
export function LearnerShell({ ctx, current, children }: { ctx: LearnerContext; current: LearnerTab; children: React.ReactNode }) {
  const child = ctx.viewer === "child";
  // A child signed in as themselves never sees payments or the switcher between brothers and sisters.
  const tabs = child ? TABS.filter((t) => t.key !== "payments") : TABS;
  const desktopTabs = tabs.filter((t) => t.key !== "account");
  const initial = (child ? (ctx.selected?.first_name ?? "?") : ctx.learner.full_name || ctx.learner.email).trim().charAt(0).toUpperCase();
  const switcherStudents = ctx.students.map((s) => ({
    id: s.id,
    name: s.is_self ? `${s.first_name} (me)` : s.first_name,
    subject: s.subject || (s.teacher ? `with ${s.teacher.firstName}` : ""),
    creditsLeft: s.creditsLeft,
    booked: s.booked,
    hasBundle: Boolean(s.balance),
  }));

  return (
    <div className="min-h-screen w-full bg-surface text-ink" style={learnerTheme(ctx.selected?.teacher?.brandColor)}>
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-6 py-3 max-sm:px-4">
          <Link href="/" aria-label="Vikidemy Hub, home" className="inline-flex min-h-11 items-center text-ink">
            <Image src="/landing/logo.svg" alt="" width={34} height={29} priority className="block h-[29px] w-[34px]" />
          </Link>
          <nav aria-label="Main" className="flex gap-1 max-sm:hidden">
            {desktopTabs.map((t) => (
              <Link
                key={t.key}
                href={t.href}
                aria-current={current === t.key ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-[10px] px-3.5 text-[15px] ${
                  current === t.key ? "bg-sky-tint font-semibold text-brand-dark" : "font-medium text-muted hover:text-ink"
                }`}
              >
                {t.label}
                {t.key === "messages" && <UnreadBadge className="ml-1.5" />}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2.5">
            {ctx.selected && !child && <LearnerSwitcher students={switcherStudents} selectedId={ctx.selected.id} />}
            <Link
              href="/learn/settings"
              aria-label="Account settings"
              aria-current={current === "account" ? "page" : undefined}
              className={`flex size-11 items-center justify-center rounded-full text-base font-semibold text-white max-sm:hidden ${
                current === "account" ? "bg-brand" : "bg-ink"
              }`}
            >
              {initial}
            </Link>
          </div>
        </div>
      </header>

      <div className="max-sm:pb-[72px]">{children}</div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 hidden h-14 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] max-sm:grid"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((t) => {
          const { key, label, href, Icon } = t;
          const short = "short" in t ? t.short : label;
          return (
          <Link
            key={key}
            href={href}
            aria-current={current === key ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 text-xs ${current === key ? "font-semibold text-brand-dark" : "font-medium text-muted"}`}
          >
            <span className="relative">
              <Icon size={22} />
              {key === "messages" && <UnreadBadge className="absolute -top-1.5 -right-3 min-w-[18px] text-[11px]" />}
            </span>
            {short}
          </Link>
          );
        })}
      </nav>
    </div>
  );
}
