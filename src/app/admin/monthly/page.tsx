import type { Metadata } from "next";
import { Suspense } from "react";
import { ADMIN_ZONE, koboToNaira, requireAdmin } from "@/lib/admin";
import { AdminLoading, AdminShell, StatTile } from "../admin-shell";

export const metadata: Metadata = { title: "Monthly summary · Admin", robots: { index: false, follow: false } };

export default function AdminMonthlyPage() {
  return (
    <AdminShell current="/admin/monthly">
      <Suspense fallback={<AdminLoading label="Loading monthly summary" />}>
        <Monthly />
      </Suspense>
    </AdminShell>
  );
}

async function Monthly() {
  const { supabase } = await requireAdmin("/admin/monthly");
  // Successful live payments only: what Teachers has earned inside Vikidemy Hub's Paystack account.
  const { data } = await supabase
    .from("payments")
    .select("amount_kobo, vikidemy_fee_kobo, paystack_fee_kobo, paid_at, created_at")
    .eq("status", "success")
    .eq("paystack_mode", "live")
    .order("paid_at", { ascending: false })
    .limit(20000);

  const monthKey = new Intl.DateTimeFormat("en-CA", { timeZone: ADMIN_ZONE, year: "numeric", month: "2-digit" });
  const monthName = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" });
  const months = new Map<string, { paid: number; vikidemy: number; fees: number; count: number }>();
  for (const p of data ?? []) {
    const key = monthKey.format(new Date(p.paid_at ?? p.created_at)).slice(0, 7);
    const m = months.get(key) ?? { paid: 0, vikidemy: 0, fees: 0, count: 0 };
    m.paid += p.amount_kobo;
    m.vikidemy += p.vikidemy_fee_kobo;
    m.fees += p.paystack_fee_kobo;
    m.count += 1;
    months.set(key, m);
  }
  const rows = [...months.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const all = rows.reduce((s, [, m]) => ({ paid: s.paid + m.paid, vikidemy: s.vikidemy + m.vikidemy, count: s.count + m.count }), { paid: 0, vikidemy: 0, count: 0 });

  return (
    <>
      <div>
        <h1 className="m-0 text-[28px] font-semibold">Monthly summary</h1>
        <p className="m-0 text-sm text-muted">
          Successful live payments by month (Lagos time). Vikidemy&apos;s 5% is what Teachers has earned inside Vikidemy Hub&apos;s Paystack account.
        </p>
      </div>
      <section className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <StatTile label="Total paid, all time" value={koboToNaira(all.paid)} />
        <StatTile label="Vikidemy 5%, all time" value={koboToNaira(all.vikidemy)} />
        <StatTile label="Payments, all time" value={String(all.count)} />
      </section>
      <div className="overflow-x-auto rounded-2xl bg-white">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs tracking-wide text-muted uppercase">
              {["Month", "Total paid", "Vikidemy 5%", "Paystack fees", "Payments"].map((h, i) => (
                <th key={h} scope="col" className={`border-b border-line px-4 py-3 font-semibold ${i ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([key, m]) => (
              <tr key={key} className="border-b border-line last:border-0">
                <th scope="row" className="px-4 py-3 text-left font-semibold">
                  {monthName.format(new Date(`${key}-01T00:00:00Z`))}
                </th>
                <td className="px-4 py-3 text-right tabular-nums">{koboToNaira(m.paid)}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{koboToNaira(m.vikidemy)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{koboToNaira(m.fees)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{m.count}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  No live payments yet. Test-mode payments aren&apos;t counted here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
