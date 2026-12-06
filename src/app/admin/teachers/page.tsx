import type { Metadata } from "next";
import { Suspense } from "react";
import { adminDateTime, koboToNaira, requireAdmin } from "@/lib/admin";
import { paystackMode } from "@/lib/paystack";
import { AdminLoading, AdminShell } from "../admin-shell";
import { setTeacherSuspended } from "../actions";

export const metadata: Metadata = { title: "Teachers · Admin", robots: { index: false, follow: false } };

export default function AdminTeachersPage() {
  return (
    <AdminShell current="/admin/teachers">
      <Suspense fallback={<AdminLoading label="Loading teachers" />}>
        <Teachers />
      </Suspense>
    </AdminShell>
  );
}

async function Teachers() {
  const { supabase } = await requireAdmin("/admin/teachers");
  const mode = paystackMode();
  const [{ data: teachers }, { data: payouts }, { data: payments }, { data: balances }, { data: bookings }] = await Promise.all([
    supabase.from("teachers").select("id, full_name, email, public_slug, is_public, suspended_at, suspended_by, created_at").order("created_at"),
    supabase.from("teacher_payout_accounts").select("teacher_id, paystack_mode, bank_name, account_last4, paystack_subaccount_code"),
    supabase.from("payments").select("teacher_id, amount_kobo, vikidemy_fee_kobo, paystack_fee_kobo, paystack_mode").eq("status", "success"),
    supabase.from("credit_balances").select("teacher_id, student_id"),
    supabase.from("bookings").select("teacher_id, status, ends_at").neq("status", "cancelled"),
  ]);
  const now = new Date().getTime();

  return (
    <>
      <div>
        <h1 className="m-0 text-[28px] font-semibold">Teachers</h1>
        <p className="m-0 text-sm text-muted">
          Paystack is in <strong>{mode ?? "no"}</strong> mode. A teacher whose bank details were saved in another mode must re-save them on Settings → Get paid
          before their page takes payments. Suspending stops new bookings, payments and class requests; classes already booked stay.
        </p>
      </div>
      <div className="overflow-x-auto rounded-2xl bg-white">
        <table className="w-full min-w-[1050px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs tracking-wide text-muted uppercase">
              {["Teacher", "Subaccount", "Total earned (live)", "Learners", "Classes (taught / upcoming)", "Status", ""].map((h) => (
                <th key={h || "action"} scope="col" className="border-b border-line px-3 py-3 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(teachers ?? []).map((t) => {
              const payout = payouts?.find((p) => p.teacher_id === t.id);
              const live = (payments ?? []).filter((p) => p.teacher_id === t.id && p.paystack_mode === "live");
              const earned = live.reduce((s, p) => s + p.amount_kobo - p.vikidemy_fee_kobo - p.paystack_fee_kobo, 0);
              const testCount = (payments ?? []).filter((p) => p.teacher_id === t.id && p.paystack_mode === "test").length;
              const learners = new Set((balances ?? []).filter((b) => b.teacher_id === t.id).map((b) => b.student_id)).size;
              const theirs = (bookings ?? []).filter((b) => b.teacher_id === t.id);
              const taught = theirs.filter((b) => Date.parse(b.ends_at) < now).length;
              const upcoming = theirs.length - taught;
              return (
                <tr key={t.id} className="border-b border-line align-top last:border-0">
                  <td className="px-3 py-3">
                    <span className="font-semibold">{t.full_name ?? "Unnamed"}</span>
                    <span className="block text-xs text-muted">{t.email}</span>
                    {t.public_slug && t.is_public && (
                      <a href={`/t/${t.public_slug}`} className="text-xs text-brand-dark">
                        /t/{t.public_slug}
                      </a>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {!payout ? (
                      <span className="text-muted">No bank details</span>
                    ) : payout.paystack_mode === mode ? (
                      <span className="font-semibold text-[#067647]">Ready ({payout.paystack_mode})</span>
                    ) : (
                      <span className="font-semibold text-[#b54708]">Saved in {payout.paystack_mode} mode: needs re-saving</span>
                    )}
                    {payout && (
                      <span className="block text-xs text-muted">
                        {payout.bank_name} ····{payout.account_last4} · <span className="font-mono">{payout.paystack_subaccount_code}</span>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 tabular-nums">
                    {koboToNaira(earned)}
                    <span className="block text-xs text-muted">
                      {live.length} live {live.length === 1 ? "payment" : "payments"}
                      {testCount ? `, ${testCount} test` : ""}
                    </span>
                  </td>
                  <td className="px-3 py-3 tabular-nums">{learners}</td>
                  <td className="px-3 py-3 tabular-nums">
                    {taught} / {upcoming}
                  </td>
                  <td className="px-3 py-3">
                    {t.suspended_at ? (
                      <>
                        <span className="rounded-full bg-[#fef3f2] px-2.5 py-0.5 text-xs font-semibold text-danger">Suspended</span>
                        <span className="mt-1 block text-xs text-muted">
                          {adminDateTime(t.suspended_at)}
                          {t.suspended_by ? ` by ${t.suspended_by}` : ""}
                        </span>
                      </>
                    ) : (
                      <span className="rounded-full bg-[#ecfdf3] px-2.5 py-0.5 text-xs font-semibold text-[#067647]">Active</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <form action={setTeacherSuspended}>
                      <input type="hidden" name="teacherId" value={t.id} />
                      <input type="hidden" name="suspend" value={t.suspended_at ? "0" : "1"} />
                      <button
                        type="submit"
                        role="switch"
                        aria-checked={Boolean(t.suspended_at)}
                        className={`rounded-xl px-3 py-2 text-sm font-semibold whitespace-nowrap ${t.suspended_at ? "bg-surface text-ink hover:bg-line" : "bg-[#fef3f2] text-danger hover:bg-[#fee4e2]"}`}
                      >
                        {t.suspended_at ? "Unsuspend teacher" : "Suspend teacher"}
                      </button>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
