import "server-only";
import { createAdminClient } from "./supabase/admin";
import type { Assignment, AssignmentFile, AssignmentRecipient } from "@/types/database";

/**
 * Assignments: a teacher sets work for one or more of their students; each student has their own copy
 * (an assignment_recipients row) and hands in separately. The paying parent reads everything but can't
 * hand in. All writes happen on the server after checking who is asking.
 */

export const ASSIGNMENT_BUCKET = "assignment-files";
export const SIGNED_URL_SECONDS = 300;
export type AssignmentRole = "teacher" | "learner" | "parent";

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export async function assignmentRole(recipientId: string, userId: string): Promise<AssignmentRole | null> {
  if (!isUuid(recipientId)) return null;
  const { data } = await createAdminClient().rpc("assignment_role", { p_recipient: recipientId, p_user: userId });
  return (data as AssignmentRole | null) ?? null;
}

export type WorkFile = { id: string; name: string; type: AssignmentFile["type"]; size: number };

export type AssignmentCopy = {
  recipient: AssignmentRecipient;
  assignment: Assignment;
  student: { id: string; firstName: string; fullName: string; isSelf: boolean; subject: string | null; learnerId: string };
  files: WorkFile[];
};

/** Copies with their assignment, student and files. */
async function withDetails(recipients: AssignmentRecipient[]): Promise<AssignmentCopy[]> {
  if (!recipients.length) return [];
  const admin = createAdminClient();
  const aIds = [...new Set(recipients.map((r) => r.assignment_id))];
  const sIds = [...new Set(recipients.map((r) => r.student_id))];
  const [{ data: assignments }, { data: students }, { data: files }] = await Promise.all([
    admin.from("assignments").select("*").in("id", aIds),
    admin.from("students").select("id, first_name, last_name, is_self, subject, learner_id").in("id", sIds),
    admin.from("assignment_files").select("id, recipient_id, name, type, size").in("recipient_id", recipients.map((r) => r.id)).order("uploaded_at"),
  ]);
  const aById = new Map((assignments ?? []).map((a) => [a.id, a]));
  const sById = new Map((students ?? []).map((s) => [s.id, s]));
  return recipients.flatMap((r) => {
    const a = aById.get(r.assignment_id);
    const s = sById.get(r.student_id);
    if (!a || !s) return [];
    return [
      {
        recipient: r,
        assignment: a,
        student: { id: s.id, firstName: s.first_name, fullName: [s.first_name, s.last_name].filter(Boolean).join(" "), isSelf: s.is_self, subject: s.subject, learnerId: s.learner_id },
        files: (files ?? []).filter((f) => f.recipient_id === r.id).map((f) => ({ id: f.id, name: f.name, type: f.type, size: f.size })),
      },
    ];
  });
}

/** Every copy of every assignment a teacher has set (optionally for one student), newest due first. */
export async function teacherCopies(teacherId: string, studentId?: string): Promise<AssignmentCopy[]> {
  const admin = createAdminClient();
  const { data: mine } = await admin.from("assignments").select("id").eq("teacher_id", teacherId);
  const ids = (mine ?? []).map((a) => a.id);
  if (!ids.length) return [];
  let q = admin.from("assignment_recipients").select("*").in("assignment_id", ids);
  if (studentId) q = q.eq("student_id", studentId);
  const { data } = await q;
  const copies = await withDetails(data ?? []);
  return copies.sort((a, b) => b.assignment.due_at.localeCompare(a.assignment.due_at));
}

/** One student's copies (for the student or their parent), soonest due first for to-dos. */
export async function studentCopies(studentId: string): Promise<AssignmentCopy[]> {
  const { data } = await createAdminClient().from("assignment_recipients").select("*").eq("student_id", studentId);
  const copies = await withDetails(data ?? []);
  return copies.sort((a, b) => a.assignment.due_at.localeCompare(b.assignment.due_at));
}

export async function loadCopy(recipientId: string): Promise<AssignmentCopy | null> {
  if (!isUuid(recipientId)) return null;
  const { data } = await createAdminClient().from("assignment_recipients").select("*").eq("id", recipientId).maybeSingle();
  return data ? ((await withDetails([data]))[0] ?? null) : null;
}

export async function signedUrl(path: string) {
  const { data } = await createAdminClient().storage.from(ASSIGNMENT_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  return data?.signedUrl ?? null;
}

/** How many copies are waiting to be marked (the sidebar badge). */
export async function toMarkCount(teacherId: string) {
  const admin = createAdminClient();
  const { data: mine } = await admin.from("assignments").select("id").eq("teacher_id", teacherId);
  const ids = (mine ?? []).map((a) => a.id);
  if (!ids.length) return 0;
  const { count } = await admin.from("assignment_recipients").select("id", { count: "exact", head: true }).in("assignment_id", ids).eq("status", "handed_in");
  return count ?? 0;
}

/** The teacher's students who can be set work: those who have paid them. */
export async function assignableStudents(teacherId: string) {
  const admin = createAdminClient();
  const { data: paid } = await admin.from("payments").select("student_id").eq("teacher_id", teacherId).eq("status", "success");
  const ids = [...new Set((paid ?? []).map((p) => p.student_id).filter((x): x is string => Boolean(x)))];
  if (!ids.length) return [];
  const { data } = await admin.from("students").select("id, first_name, last_name, is_self, learner_id").in("id", ids).order("first_name");
  return (data ?? []).map((s) => ({ id: s.id, firstName: s.first_name, fullName: [s.first_name, s.last_name].filter(Boolean).join(" "), isSelf: s.is_self, learnerId: s.learner_id }));
}
