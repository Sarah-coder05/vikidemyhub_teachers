import Link from "next/link";
import { Skeleton } from "@/components/loading";
import { BrandLogo } from "@/components/brand-logo";
import { LogOutIcon } from "@/components/dashboard/nav-icons";
import { logOut } from "@/app/(auth)/actions";

const TABS = [
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/monthly", label: "Monthly summary" },
  { href: "/admin/teachers", label: "Teachers" },
  { href: "/admin/learners", label: "Learners" },
  { href: "/admin/reconciliation", label: "Reconciliation" },
  { href: "/admin/reports", label: "Chat reports" },
] as const;

/** Admin pages: a plain top bar and tabs. Content is passed in (and checks the admin role itself). */
export function AdminShell({ current, children }: { current: (typeof TABS)[number]["href"]; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-[clamp(16px,3vw,40px)] py-4">
          <Link href="/admin/payments" className="flex items-center gap-3 no-underline">
            <BrandLogo compact />
            <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-semibold tracking-wide text-white uppercase">Admin</span>
          </Link>
          <div className="flex items-center gap-4">
            <p className="m-0 text-sm text-muted max-sm:hidden">Vikidemy Teachers · payments run through Vikidemy Hub&apos;s Paystack account</p>
            <form action={logOut}>
              <button
                type="submit"
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-line bg-white px-3.5 text-sm font-medium text-ink hover:bg-surface"
              >
                <LogOutIcon size={18} />
                Log out
              </button>
            </form>
          </div>
        </div>
        <nav aria-label="Admin" className="mx-auto flex max-w-[1400px] gap-1 overflow-x-auto px-[clamp(16px,3vw,40px)]">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={t.href === current ? "page" : undefined}
              className={`border-b-2 px-3 py-3 text-sm font-semibold whitespace-nowrap no-underline ${t.href === current ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto flex max-w-[1400px] flex-col gap-5 px-[clamp(16px,3vw,40px)] py-7">{children}</main>
    </div>
  );
}

export function AdminLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-4">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}

export function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white p-5">
      <p className="m-0 text-sm text-muted">{label}</p>
      <p className="mt-1 mb-0 text-[26px] font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-1 mb-0 text-xs text-muted">{sub}</p>}
    </div>
  );
}

const PILL: Record<string, string> = {
  success: "bg-[#ecfdf3] text-[#067647]",
  pending: "bg-warn-tint text-[#b54708]",
  abandoned: "bg-surface text-muted",
  failed: "bg-[#fef3f2] text-danger",
  reversed: "bg-[#fef3f2] text-danger",
};

export function StatusPill({ status }: { status: string }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${PILL[status] ?? "bg-surface text-muted"}`}>{status}</span>;
}
