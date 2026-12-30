import Link from "next/link";

const TABS = [
  { label: "Profile", href: "/settings/profile" },
  { label: "Payments", href: "/settings/payments" },
  { label: "Connect an app", href: "/settings/apps" },
  { label: "Account" },
  { label: "Time zone" },
];

/** The tab row under each Settings page title. Tabs without an href aren't built yet. */
export function SettingsTabs({ current }: { current: string }) {
  return (
    <nav aria-label="Settings" className="flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
      {TABS.map(({ label, href }) =>
        href ? (
          <Link
            key={label}
            href={href}
            aria-current={href === current ? "page" : undefined}
            className={`-mb-px inline-flex min-h-11 flex-none items-center border-b-2 px-3.5 text-[15px] ${
              href === current
                ? "border-brand font-semibold text-brand-dark"
                : "border-transparent font-medium text-muted hover:text-ink"
            }`}
          >
            {label}
          </Link>
        ) : (
          <span
            key={label}
            aria-disabled="true"
            title="Coming soon"
            className="inline-flex min-h-11 flex-none cursor-default items-center px-3.5 text-[15px] font-medium text-muted opacity-70"
          >
            {label}
          </span>
        ),
      )}
    </nav>
  );
}
