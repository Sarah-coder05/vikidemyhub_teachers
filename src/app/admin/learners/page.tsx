import type { Metadata } from "next";
import { Suspense } from "react";
import { adminDateTime, requireAdmin } from "@/lib/admin";
import type { LedgerReason } from "@/types/database";
import { AdminLoading, AdminShell } from "../admin-shell";
import { AdjustForm } from "./adjust-form";

export const metadata: Metadata = { title: "Learners · Admin", robots: { index: false, follow: false } };

export default function AdminLearnersPage() {
  return (
    <AdminShell current="/admin/learners">
      <Suspense fallback={<AdminLoading label="Loading learners" />}>
        <Learners />
      </Suspense>
    </AdminShell>
  );
}

const REASON: Record<LedgerReason, string> = {
  bought: "Bought",
  booked: "Booked",
  cancelled_returned: "Cancelled, returned",
  teacher_cancelled: "Teacher cancelled, returned",
  teacher_absent: "Teacher didn't join, returned",
  moved_to_sibling: "Moved to another child",
  moved_from_sibling: "Moved from another child",
  admin_added: "Added by admin",
  admin_removed: "Removed by admin",
};

async function Learners() {
  const { supabase } = await requireAdmin("/admin/learners");
  const [{ data: balances }, { data: students }, { data: learners }, { data: teachers }, { data: ledger }] = await Promise.all([
    supabase.from("credit_balances").select("*").order("updated_at", { ascending: false }),
    supabase.from("students").select("id, first_name, last_name, learner_id, is_self"),
    supabase.from("learners").select("id, full_name, email"),
    supabase.from("teachers").select("id, full_name"),
    supabase.from("credit_ledger").select("*").order("created_at", { ascending: false }).limit(5000),
  ]);
  const student = new Map((students ?? []).map((s) => [s.id, s]));
  const learner = new Map((learners ?? []).map((l) => [l.id, l]));
  const teacher = new Map((teachers ?? []).map((t) => [t.id, t.full_name ?? "Unnamed"]));

  return (
    <>
      <div>
        <h1 className="m-0 text-[28px] font-semibold">Learners</h1>
        <p className="m-0 text-sm text-muted">Each learner with each teacher: class credits left, the credit history, and hand adjustments.</p>
      </div>
      <div className="flex flex-col gap-3">
        {(balances ?? []).map((b) => {
          const s = student.get(b.student_id);
          const payer = s ? learner.get(s.learner_id) : undefined;
          const left = b.credits_purchased - b.credits_used;
          const history = (ledger ?? []).filter((l) => l.student_id === b.student_id && l.teacher_id === b.teacher_id);
          const key = `${b.student_id}-${b.teacher_id}`;
          return (
            <details key={key} className="group rounded-2xl bg-white">
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-4">
                <span>
                  <span className="font-semibold">{s ? [s.first_name, s.last_name].filter(Boolean).join(" ") : "Deleted learner"}</span>
                  <span className="block text-sm text-muted">
                    with {teacher.get(b.teacher_id) ?? "deleted teacher"}
                    {payer && !s?.is_self ? ` · paid by ${payer.full_name ?? payer.email}` : payer ? ` · ${payer.email}` : ""}
                  </span>
                </span>
                <span className="text-right">
                  <span className={`text-xl font-semibold tabular-nums ${left <= 2 ? "text-[#b54708]" : ""}`}>{left}</span>
                  <span className="block text-xs text-muted">
                    class credits left · {b.credits_used} used of {b.credits_purchased}
                  </span>
                </span>
              </summary>
              <div className="flex flex-col gap-4 border-t border-line px-5 py-4">
                <AdjustForm studentId={b.student_id} teacherId={b.teacher_id} idSuffix={key} />
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-sm">
                    <caption className="pb-2 text-left text-sm font-semibold">Credit history (newest first)</caption>
                    <thead>
                      <tr className="text-left text-xs tracking-wide text-muted uppercase">
                        {["Date", "What happened", "Change", "Reason / by"].map((h) => (
                          <th key={h} scope="col" className="border-b border-line px-2 py-2 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((l) => (
                        <tr key={l.id} className="border-b border-line last:border-0">
                          <td className="px-2 py-2 whitespace-nowrap tabular-nums">{adminDateTime(l.created_at)}</td>
                          <td className="px-2 py-2">{REASON[l.reason] ?? l.reason}</td>
                          <td className={`px-2 py-2 font-semibold tabular-nums ${l.change > 0 ? "text-[#067647]" : "text-danger"}`}>
                            {l.change > 0 ? `+${l.change}` : l.change}
                          </td>
                          <td className="px-2 py-2 text-muted">{l.note ? `${l.note}${l.admin_name ? ` (${l.admin_name})` : ""}` : "—"}</td>
                        </tr>
                      ))}
                      {!history.length && (
                        <tr>
                          <td colSpan={4} className="px-2 py-4 text-muted">
                            No history yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          );
        })}
        {!balances?.length && <p className="m-0 rounded-2xl bg-white px-5 py-10 text-center text-muted">No learners have class credits yet.</p>}
      </div>
    </>
  );
}
