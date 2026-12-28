import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatThread } from "@/components/chat/chat-thread";
import { adminDateTime, requireAdmin } from "@/lib/admin";
import { chatPeople, isUuid, loadMessages } from "@/lib/chat";
import { CHAT_REPORT_REASONS } from "@/lib/chat-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminLoading, AdminShell } from "../../admin-shell";
import { StatusButton } from "../status-button";

export const metadata: Metadata = { title: "Chat report · Admin", robots: { index: false, follow: false } };

export default function AdminReportPage({ params }: { params: Promise<{ reportId: string }> }) {
  return (
    <AdminShell current="/admin/reports">
      <Suspense fallback={<AdminLoading label="Loading report" />}>
        <Report params={params} />
      </Suspense>
    </AdminShell>
  );
}

const ROLE = { teacher: "the teacher", learner: "the student", parent: "the parent" } as const;

async function Report({ params }: { params: Promise<{ reportId: string }> }) {
  const { reportId } = await params;
  const { userId } = await requireAdmin(`/admin/reports/${reportId}`);
  if (!isUuid(reportId)) notFound();
  const admin = createAdminClient();
  const { data: r } = await admin.from("chat_reports").select("*").eq("id", reportId).maybeSingle();
  if (!r) notFound();
  // The chat is read only because this report exists.
  const [people, messages, { data: others }] = await Promise.all([
    chatPeople(r.conversation_id),
    loadMessages(r.conversation_id, 1000),
    admin.from("chat_reports").select("id, created_at, reason, status").eq("conversation_id", r.conversation_id).neq("id", r.id).order("created_at", { ascending: false }),
  ]);
  const c = people?.conversation;
  const zone = "Africa/Lagos";

  return (
    <>
      <Link href="/admin/reports" className="self-start text-[15px] font-semibold text-brand-dark">
        ← Chat reports
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="m-0 text-[28px] font-semibold">
            {c?.student_name ?? "A student"} and {c?.teacher_name ?? "a teacher"}
          </h1>
          <p className="m-0 text-sm text-muted">
            Reported by {ROLE[r.reporter_role]} on {adminDateTime(r.created_at)} · {CHAT_REPORT_REASONS[r.reason]} · {r.status === "open" ? "Open" : `Dealt with ${r.closed_at ? adminDateTime(r.closed_at) : ""}`}
          </p>
          {r.note && <p className="mt-3 mb-0 max-w-[720px] rounded-2xl bg-white px-4 py-3 text-[15px] whitespace-pre-line">{r.note}</p>}
        </div>
        <StatusButton reportId={r.id} status={r.status} />
      </div>
      <div className="grid gap-3 rounded-2xl bg-white p-4 text-sm sm:grid-cols-3">
        <p className="m-0">
          <span className="text-muted">Teacher</span>
          <br />
          {people?.teacher ? (
            <>
              {people.teacher.full_name} · <a href={`mailto:${people.teacher.email}`}>{people.teacher.email}</a>
            </>
          ) : (
            "Account deleted"
          )}
        </p>
        <p className="m-0">
          <span className="text-muted">Student</span>
          <br />
          {people?.student ? `${[people.student.first_name, people.student.last_name].filter(Boolean).join(" ")}${people.student.is_self ? " (adult learner)" : people.student.user_id ? " (child, own sign-in)" : " (child)"}` : "Account deleted"}
        </p>
        <p className="m-0">
          <span className="text-muted">{people?.student?.is_self ? "Account holder" : "Parent"}</span>
          <br />
          {people?.parent ? (
            <>
              {people.parent.full_name} · <a href={`mailto:${people.parent.email}`}>{people.parent.email}</a>
            </>
          ) : (
            "Account deleted"
          )}
        </p>
      </div>
      {others && others.length > 0 && (
        <p className="m-0 text-sm text-muted">
          Other reports on this chat:{" "}
          {others.map((o, i) => (
            <span key={o.id}>
              {i > 0 && ", "}
              <Link href={`/admin/reports/${o.id}`} className="text-brand-dark underline">
                {adminDateTime(o.created_at)}
              </Link>{" "}
              ({CHAT_REPORT_REASONS[o.reason]}, {o.status === "open" ? "open" : "dealt with"})
            </span>
          ))}
        </p>
      )}
      <section aria-label="The chat (read only)" className="flex h-[70vh] min-h-[420px] flex-col overflow-hidden rounded-3xl bg-white">
        <p className="m-0 border-b border-line px-5 py-3 text-[13px] font-semibold text-muted">Read only. Times in Lagos time.</p>
        <ChatThread
          conversationId={r.conversation_id}
          viewer={{ userId, role: "parent" }}
          initial={messages}
          zone={zone}
          nowIso={new Date().toISOString()}
          teacherFirst={c?.teacher_name?.split(" ")[0] || "Teacher"}
          studentFirst={c?.student_name?.split(" ")[0] || "Student"}
        />
      </section>
    </>
  );
}
