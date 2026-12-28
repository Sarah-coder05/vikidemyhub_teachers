import "server-only";
import { chatSummaries, ensureConversation, type ChatSummary } from "./chat";
import { createAdminClient } from "./supabase/admin";

export type TeacherChatRow = ChatSummary & {
  student: { id: string; firstName: string; fullName: string; level: string | null; subject: string | null; isSelf: boolean; parentFirst: string | null };
};

/**
 * A teacher's chats: one per student who has paid them (made on first visit), newest message first,
 * then students with no messages yet.
 */
export async function teacherChats(teacherId: string): Promise<TeacherChatRow[]> {
  const admin = createAdminClient();
  const [{ data: paid }, { data: existing }] = await Promise.all([
    admin.from("payments").select("student_id").eq("teacher_id", teacherId).eq("status", "success"),
    admin.from("conversations").select("student_id").eq("teacher_id", teacherId),
  ]);
  const studentIds = [...new Set((paid ?? []).map((p) => p.student_id).filter((id): id is string => Boolean(id)))];
  const have = new Set((existing ?? []).map((c) => c.student_id));
  await Promise.all(studentIds.filter((id) => !have.has(id)).map((id) => ensureConversation(teacherId, id)));
  const [summaries, { data: students }] = await Promise.all([
    chatSummaries(teacherId, { teacherId }),
    studentIds.length ? admin.from("students").select("id, first_name, last_name, level, subject, is_self, learner_id").in("id", studentIds) : Promise.resolve({ data: [] }),
  ]);
  const learnerIds = [...new Set((students ?? []).filter((s) => !s.is_self).map((s) => s.learner_id))];
  const { data: parents } = learnerIds.length ? await admin.from("learners").select("id, full_name").in("id", learnerIds) : { data: [] };
  const parentFirst = new Map((parents ?? []).map((p) => [p.id, p.full_name?.trim().split(/\s+/)[0] ?? "Their parent"]));
  const byId = new Map((students ?? []).map((s) => [s.id, s]));
  return summaries.flatMap((c) => {
    const s = c.studentId ? byId.get(c.studentId) : null;
    if (!s) return [];
    return [
      {
        ...c,
        student: {
          id: s.id,
          firstName: s.first_name,
          fullName: [s.first_name, s.last_name].filter(Boolean).join(" "),
          level: s.level,
          subject: s.subject,
          isSelf: s.is_self,
          parentFirst: s.is_self ? null : (parentFirst.get(s.learner_id) ?? "Their parent"),
        },
      },
    ];
  });
}

/** "You: See you Thursday" / "Class booked: …" / "Photo" for the chat list. */
export function lastLine(c: ChatSummary, eventText: (e: NonNullable<ChatSummary["last"]>) => string) {
  if (!c.last) return "No messages yet";
  if (c.last.event) return eventText(c.last);
  const text = c.last.body || (c.last.file ? `Sent ${c.last.file}` : "");
  return c.last.mine ? `You: ${text}` : text;
}
