import type { Metadata } from "next";
import { Suspense } from "react";
import {
  adminDateTime,
  filtersToQuery,
  koboToNaira,
  loadAdminPayments,
  PAYMENT_ROW_LIMIT,
  readPaymentFilters,
  requireAdmin,
  STATUSES,
} from "@/lib/admin";
import { AdminLoading, AdminShell, StatTile, StatusPill } from "../admin-shell";

export const metadata: Metadata = { title: "Payments · Admin", robots: { index: false, follow: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function AdminPaymentsPage({ searchParams }: { searchParams: SP }) {
  return (
    <AdminShell current="/admin/payments">
      <Suspense fallback={<AdminLoading label="Loading payments" />}>
        <Payments searchParams={searchParams} />
      </Suspense>
    </AdminShell>
  );
}

async function Payments({ searchParams }: { searchParams: SP }) {
  const { supabase } = await requireAdmin("/admin/payments");
  const f = readPaymentFilters(await searchParams);
  const [{ list, totals, truncated }, { data: teachers }] = await Promise.all([
    loadAdminPayments(supabase, f),
    supabase.from("teachers").select("id, full_name").order("full_name"),
  ]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-[28px] font-semibold">Payments</h1>
          <p className="m-0 text-sm text-muted">Every Vikidemy Teachers payment, newest first. Dates and times are Lagos time.</p>
        </div>
        <a href={`/admin/payments/export?${filtersToQuery(f)}`} className="rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white no-underline hover:bg-navy">
          Export to CSV
        </a>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4">
        <Field label="From" htmlFor="from">
          <input id="from" name="from" type="date" defaultValue={f.from} className={input} />
        </Field>
        <Field label="To" htmlFor="to">
          <input id="to" name="to" type="date" defaultValue={f.to} className={input} />
        </Field>
        <Field label="Teacher" htmlFor="teacher">
          <select id="teacher" name="teacher" defaultValue={f.teacher} className={input}>
            <option value="">All teachers</option>
            {(teachers ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.full_name ?? "Unnamed"}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status" htmlFor="status">
          <select id="status" name="status" defaultValue={f.status} className={input}>
            <option value="">Any status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-center gap-2 pb-2.5 text-sm">
          <input type="checkbox" name="test" value="1" defaultChecked={f.test} /> Include test payments
        </label>
        <button type="submit" className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark">
          Apply
        </button>
      </form>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <StatTile label="Total paid" value={koboToNaira(totals.paidKobo)} sub={`${totals.count} successful ${totals.count === 1 ? "payment" : "payments"}`} />
        <StatTile
          label="Vikidemy 5%"
          value={koboToNaira(totals.vikidemyKobo)}
          sub={totals.trialCount ? `${totals.trialCount} free-month ${totals.trialCount === 1 ? "payment" : "payments"} had no fee` : "Stays in Vikidemy Hub's Paystack balance"}
        />
        <StatTile label="To teachers" value={koboToNaira(totals.teachersKobo)} sub={`After Paystack fees of ${koboToNaira(totals.paystackFeeKobo)}`} />
      </section>
      <p className="m-0 -mt-2 text-xs text-muted">
        Totals count successful payments only{f.test ? ", including test-mode payments (not real money)" : ", live mode"}.
      </p>

      <div className="overflow-x-auto rounded-2xl bg-white">
        <table className="w-full min-w-[1250px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs tracking-wide text-muted uppercase">
              {["Date", "Learner", "Payer", "Teacher", "Credits", "Paid", "Paystack fee", "Vikidemy 5%", "Teacher's share", "Reference", "Status", "Class credits added"].map((h) => (
                <th key={h} scope="col" className="border-b border-line px-3 py-3 font-semibold whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className="border-b border-line last:border-0">
                <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{adminDateTime(p.date)}</td>
                <td className="px-3 py-2.5">{p.learner}</td>
                <td className="px-3 py-2.5">
                  {p.payer}
                  <span className="block text-xs text-muted">{p.payerEmail}</span>
                </td>
                <td className="px-3 py-2.5">{p.teacher}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{p.credits}</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{koboToNaira(p.paidKobo)}</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{koboToNaira(p.paystackFeeKobo)}</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">
                  {p.trial ? <span className="rounded bg-sky-tint px-1.5 py-0.5 text-xs font-semibold text-brand-dark">Trial, no fee</span> : koboToNaira(p.vikidemyKobo)}
                </td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{koboToNaira(p.teacherShareKobo)}</td>
                <td className="px-3 py-2.5 font-mono text-xs">
                  {p.reference}
                  {p.mode === "test" && <span className="ml-1.5 rounded bg-warn-tint px-1.5 py-0.5 font-sans font-semibold text-[#b54708]">Test</span>}
                </td>
                <td className="px-3 py-2.5">
                  <StatusPill status={p.status} />
                </td>
                <td className="px-3 py-2.5">{p.creditsAdded ? "Yes" : p.status === "success" ? <span className="font-semibold text-danger">No</span> : "—"}</td>
              </tr>
            ))}
            {!list.length && (
              <tr>
                <td colSpan={12} className="px-3 py-10 text-center text-muted">
                  No payments match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {truncated && <p className="m-0 text-sm text-muted">Showing the newest {PAYMENT_ROW_LIMIT}. Narrow the dates to see older ones.</p>}
    </>
  );
}

const input = "rounded-xl border border-line-strong bg-white px-3 py-2 text-sm";

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-xs font-semibold text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}
