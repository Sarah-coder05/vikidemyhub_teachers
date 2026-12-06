import type { Metadata } from "next";
import { Suspense } from "react";
import { adminDateTime, requireAdmin } from "@/lib/admin";
import { paystackMode } from "@/lib/paystack";
import { AdminLoading, AdminShell } from "../admin-shell";
import { CheckNowButton } from "./check-now-button";

export const metadata: Metadata = { title: "Reconciliation · Admin", robots: { index: false, follow: false } };

export default function AdminReconciliationPage() {
  return (
    <AdminShell current="/admin/reconciliation">
      <Suspense fallback={<AdminLoading label="Loading reconciliation runs" />}>
        <Runs />
      </Suspense>
    </AdminShell>
  );
}

const TRIGGER = { schedule: "Every 15 min", daily: "Daily backup", admin: "Check now" } as const;

async function Runs() {
  const { supabase } = await requireAdmin("/admin/reconciliation");
  const { data: runs } = await supabase.from("reconciliation_runs").select("*").order("started_at", { ascending: false }).limit(20);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-[28px] font-semibold">Reconciliation</h1>
          <p className="m-0 max-w-[70ch] text-sm text-muted">
            Every 15 minutes we list the last 3 days of successful transactions in the Paystack account ({paystackMode() ?? "not set up"} mode), keep the ones
            tagged &ldquo;VKT-&rdquo;, verify each and add class credits for any not yet recorded. A payment can never add class credits twice.
          </p>
        </div>
        <CheckNowButton />
      </div>
      <div className="overflow-x-auto rounded-2xl bg-white">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs tracking-wide text-muted uppercase">
              {["Started", "Run by", "Checked", "Added", "Skipped", "Errors", "Details"].map((h) => (
                <th key={h} scope="col" className="border-b border-line px-3 py-3 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(runs ?? []).map((r) => (
              <tr key={r.id} className="border-b border-line align-top last:border-0">
                <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                  {adminDateTime(r.started_at)}
                  {!r.finished_at && <span className="block text-xs text-[#b54708]">Didn&apos;t finish</span>}
                </td>
                <td className="px-3 py-2.5">{TRIGGER[r.trigger]}</td>
                <td className="px-3 py-2.5 tabular-nums">{r.checked}</td>
                <td className={`px-3 py-2.5 tabular-nums ${r.added ? "font-semibold text-[#067647]" : ""}`}>{r.added}</td>
                <td className="px-3 py-2.5 tabular-nums">{r.skipped}</td>
                <td className={`px-3 py-2.5 tabular-nums ${r.errors ? "font-semibold text-danger" : ""}`}>{r.errors}</td>
                <td className="px-3 py-2.5">
                  {r.error && <p className="m-0 text-danger">{r.error}</p>}
                  {r.details.length ? (
                    <details>
                      <summary className="cursor-pointer text-brand-dark">{r.details.length} transactions</summary>
                      <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-xs">
                        {r.details.map((d) => (
                          <li key={d.reference}>
                            <span className="font-mono">{d.reference}</span>: <strong>{d.outcome}</strong> ({d.note})
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    !r.error && <span className="text-muted">No Teachers transactions</span>
                  )}
                </td>
              </tr>
            ))}
            {!runs?.length && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-muted">
                  No runs yet. The first scheduled run happens within 15 minutes, or press &ldquo;Check Paystack now&rdquo;.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
