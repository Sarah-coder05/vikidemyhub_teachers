import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { adminDateTime, requireAdmin } from "@/lib/admin";
import { CHAT_REPORT_REASONS } from "@/lib/chat-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminLoading, AdminShell } from "../admin-shell";

export const metadata: Metadata = { title: "Chat reports · Admin", robots: { index: false, follow: false } };

export default function AdminReportsPage() {
  return (
    <AdminShell current="/admin/reports">
      <Suspense fallback={<AdminLoading label="Loading reports" />}>
        <Reports />
      </Suspense>
    </AdminShell>
  );
}

const ROLE = { teacher: "Teacher", learner: "Student", parent: "Parent" } as const;

async function Reports() {
  await requireAdmin("/admin/reports");
  const admin = createAdminClient();
  const { data: reports } = await admin.from("chat_reports").select("*").order("created_at", { ascending: false }).limit(300);
  const convIds = [...new Set((reports ?? []).map((r) => r.conversation_id))];
  const { data: convs } = convIds.length ? await admin.from("conversations").select("id, teacher_name, student_name").in("id", convIds) : { data: [] };
  const conv = new Map((convs ?? []).map((c) => [c.id, c]));
  const open = (reports ?? []).filter((r) => r.status === "open");
  const closed = (reports ?? []).filter((r) => r.status === "closed");

  const table = (rows: typeof open) => (
    <div className="overflow-x-auto rounded-2xl bg-white">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line text-muted">
            <th className="px-4 py-3 font-semibold">Reported</th>
            <th className="px-4 py-3 font-semibold">Chat</th>
            <th className="px-4 py-3 font-semibold">By</th>
            <th className="px-4 py-3 font-semibold">Reason</th>
            <th className="px-4 py-3 font-semibold">Note</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = conv.get(r.conversation_id);
            return (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 whitespace-nowrap">
                  <Link href={`/admin/reports/${r.id}`} className="font-semibold text-brand-dark underline">
                    {adminDateTime(r.created_at)}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  {c?.student_name ?? "?"} and {c?.teacher_name ?? "?"}
                </td>
                <td className="px-4 py-3">{ROLE[r.reporter_role]}</td>
                <td className="px-4 py-3">{CHAT_REPORT_REASONS[r.reason]}</td>
                <td className="max-w-[360px] truncate px-4 py-3 text-muted">{r.note ?? ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <div>
        <h1 className="m-0 text-[28px] font-semibold">Chat reports</h1>
        <p className="m-0 text-sm text-muted">Admins can read a chat only through a report about it. Messages can&apos;t be edited or deleted, even here.</p>
      </div>
      <h2 className="m-0 text-lg font-semibold">Open ({open.length})</h2>
      {open.length ? table(open) : <p className="m-0 text-sm text-muted">No open reports.</p>}
      {closed.length > 0 && (
        <>
          <h2 className="m-0 text-lg font-semibold">Dealt with ({closed.length})</h2>
          {table(closed)}
        </>
      )}
    </>
  );
}
