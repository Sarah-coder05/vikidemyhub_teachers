import Link from "next/link";
import Image from "next/image";
import { brandColorOrDefault, shade, tint } from "@/lib/branding";
import { CardIcon, HomeIcon, ScheduleIcon, UserIcon } from "@/components/dashboard/nav-icons";
import type { LearnerContext } from "@/lib/learner-context";
import { LearnerSwitcher } from "./learner-switcher";

export type LearnerTab = "home" | "classes" | "payments" | "account" | null;

const TABS = [
  { key: "home", label: "Home", href: "/learn", Icon: HomeIcon },
  { key: "classes", label: "Classes", href: "/learn/classes", Icon: ScheduleIcon },
  { key: "payments", label: "Payments", href: "/learn/payments", Icon: CardIcon },
  { key: "account", label: "Account", href: "/learn/settings", Icon: UserIcon },
] as const;

/** The learner area frame: header (nav, learner switcher, account) and, on phones, a bottom tab bar. */
export function LearnerShell({ ctx, current, children }: { ctx: LearnerContext; current: LearnerTab; children: React.ReactNode }) {
  const initial = (ctx.learner.full_name || ctx.learner.email).trim().charAt(0).toUpperCase();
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
            {TABS.slice(0, 3).map((t) => (
              <Link
                key={t.key}
                href={t.href}
                aria-current={current === t.key ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-[10px] px-3.5 text-[15px] ${
                  current === t.key ? "bg-sky-tint font-semibold text-brand-dark" : "font-medium text-muted hover:text-ink"
                }`}
              >
                {t.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2.5">
            {ctx.selected && <LearnerSwitcher students={switcherStudents} selectedId={ctx.selected.id} />}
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
        className="fixed inset-x-0 bottom-0 z-20 hidden h-14 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] max-sm:grid max-sm:grid-cols-4"
      >
        {TABS.map(({ key, label, href, Icon }) => (
          <Link
            key={key}
            href={href}
            aria-current={current === key ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 text-xs ${current === key ? "font-semibold text-brand-dark" : "font-medium text-muted"}`}
          >
            <Icon size={22} />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/**
 * The learner pages use the teacher's colour in place of our teal (the website colour if they haven't picked one):
 * buttons, links, active tabs and soft tints for chips and bars. Warnings and danger stay red.
 */
export function learnerTheme(color: string | null | undefined): React.CSSProperties {
  const c = brandColorOrDefault(color);
  return {
    "--accent": c,
    "--accent-strong": shade(c),
    "--accent-tint": tint(c, 0.12),
    "--accent-soft": tint(c, 0.3),
    "--color-brand": c,
    "--color-brand-dark": shade(c),
    "--color-sky": c,
    "--color-sky-light": tint(c, 0.5),
    "--color-sky-tint": tint(c, 0.12),
    "--color-surface": "#F7F5F2",
  } as React.CSSProperties;
}
