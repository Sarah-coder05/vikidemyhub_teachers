import Link from "next/link";
import Image from "next/image";
import { learnerTheme } from "@/lib/branding";
import { UnreadBadge } from "@/components/chat/unread-badge";
import { AssignmentIcon, CardIcon, HomeIcon, LogOutIcon, MessageIcon, ScheduleIcon, UserIcon } from "@/components/dashboard/nav-icons";
import { logOut } from "@/app/(auth)/actions";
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

/** The learner area frame: a side bar on wide screens; a slim header and bottom tab bar under 960px. */
export function LearnerShell({ ctx, current, children }: { ctx: LearnerContext; current: LearnerTab; children: React.ReactNode }) {
  const child = ctx.viewer === "child";
  // A child signed in as themselves never sees payments or the switcher between brothers and sisters.
  const tabs = child ? TABS.filter((t) => t.key !== "payments") : TABS;
  const initial = (child ? (ctx.selected?.first_name ?? "?") : ctx.learner.full_name || ctx.learner.email).trim().charAt(0).toUpperCase();
  const signedInAs = child ? (ctx.selected?.first_name ?? "") : ctx.learner.full_name || ctx.learner.email;
  const switcherStudents = ctx.students.map((s) => ({
    id: s.id,
    name: s.is_self ? `${s.first_name} (me)` : s.first_name,
    subject: s.subject || (s.teacher ? `with ${s.teacher.firstName}` : ""),
    creditsLeft: s.creditsLeft,
    booked: s.booked,
    hasBundle: Boolean(s.balance),
  }));

  const switcher = (inSidebar: boolean) =>
    ctx.selected && !child ? <LearnerSwitcher students={switcherStudents} selectedId={ctx.selected.id} inSidebar={inSidebar} /> : null;

  return (
    <div className="flex min-h-screen w-full bg-surface text-ink" style={learnerTheme(ctx.selected?.teacher?.brandColor)}>
      {/* Wide screens: side bar. The learner area shows only the VDH mark; "Vikidemy Hub Teachers" is the teacher side. */}
      <nav
        aria-label="Main"
        className="sticky top-0 flex h-screen w-[260px] flex-none flex-col gap-6 border-r border-line bg-white px-4 py-6 max-[960px]:hidden"
      >
        <div className="px-1.5">
          <Link href="/" aria-label="Vikidemy Hub, home" className="inline-flex text-ink">
            <Image src="/landing/logo.svg" alt="" width={44} height={37} priority className="block h-[37px] w-11" />
          </Link>
        </div>
        {switcher(true)}
        <div className="flex flex-col gap-1">
          {tabs.map(({ key, label, href, Icon }) => (
            <Link
              key={key}
              href={href}
              aria-current={current === key ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3.5 text-[15px] hover:bg-surface ${
                current === key ? "bg-sky-tint font-semibold text-brand-dark" : "font-medium text-muted"
              }`}
            >
              <Icon />
              {label}
              {key === "messages" && <UnreadBadge className="ml-auto" />}
            </Link>
          ))}
        </div>
        <div className="mt-auto flex flex-col gap-3">
          <div className="flex items-center gap-3 px-3.5">
            <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-full bg-ink text-sm font-semibold text-white">
              {initial}
            </span>
            <span className="min-w-0 truncate text-sm text-muted">{signedInAs}</span>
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

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Narrower screens: a slim header (logo, learner switcher, log out) and a bottom tab bar. */}
        <header className="sticky top-0 z-20 hidden border-b border-line bg-white max-[960px]:block">
          <div className="flex items-center justify-between gap-3 px-6 py-3 max-sm:px-4">
            <Link href="/" aria-label="Vikidemy Hub, home" className="inline-flex min-h-11 items-center text-ink">
              <Image src="/landing/logo.svg" alt="" width={34} height={29} priority className="block h-[29px] w-[34px]" />
            </Link>
            <div className="flex items-center gap-2">
              {switcher(false)}
              <form action={logOut}>
                <button
                  type="submit"
                  aria-label="Log out"
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-line bg-white px-3 text-sm font-medium text-ink"
                >
                  <LogOutIcon size={18} />
                  <span className="max-[420px]:hidden">Log out</span>
                </button>
              </form>
            </div>
          </div>
        </header>

        <div className="max-[960px]:pb-[72px]">{children}</div>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 hidden h-14 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] max-[960px]:grid"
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
