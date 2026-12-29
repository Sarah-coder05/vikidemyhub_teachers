import "server-only";
import { createAdminClient } from "./supabase/admin";
import type { AttachmentType, Message } from "@/types/database";
export { safeFileName, sniffType } from "./chat-rules";

/**
 * Chat outside class. One chat per student and teacher, made once the learner has paid that teacher.
 * Only the teacher and the student send. The paying parent reads. Messages are permanent (the database
 * refuses every edit and delete). Everything here runs on the server after checking who is asking.
 */

export type ChatRole = "teacher" | "learner" | "parent";
export const CHAT_BUCKET = "chat-files";
export const MAX_MESSAGE = 2000;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const RATE_LIMIT_PER_MINUTE = 30;
export const SIGNED_URL_SECONDS = 300;
export const ALLOWED_TYPES: Record<AttachmentType, string> = {
  "image/jpeg": "photo",
  "image/png": "photo",
  "image/webp": "photo",
  "image/heic": "photo",
  "application/pdf": "PDF",
};

export async function chatRole(conversationId: string, userId: string): Promise<ChatRole | null> {
  if (!isUuid(conversationId)) return null;
  const { data } = await createAdminClient().rpc("chat_role", { p_conversation: conversationId, p_user: userId });
  return (data as ChatRole | null) ?? null;
}

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** The chat between a teacher and a student, made if they're the teacher's student (paid at least once). */
export async function ensureConversation(teacherId: string, studentId: string): Promise<string | null> {
  const { data } = await createAdminClient().rpc("ensure_conversation", { p_teacher: teacherId, p_student: studentId });
  return (data as string | null) ?? null;
}

export type ChatSummary = {
  id: string;
  teacherId: string | null;
  studentId: string | null;
  teacherName: string;
  studentName: string;
  last: { body: string; mine: boolean; at: string; file: string | null; event: Message["event"]; eventAt: string | null } | null;
  unread: number;
};

/**
 * The chats `userId` can open (as teacher, student or parent), newest first, with the last message and
 * how many messages they haven't read. `scope` narrows it (a teacher's chats, or one student's chats).
 */
export async function chatSummaries(userId: string, scope: { teacherId: string } | { studentIds: string[] }): Promise<ChatSummary[]> {
  if ("studentIds" in scope && !scope.studentIds.length) return [];
  // One query for every chat's last message and unread count (see the chat_overview migration).
  const { data } = await createAdminClient().rpc("chat_overview", {
    p_user: userId,
    p_teacher: "teacherId" in scope ? scope.teacherId : null,
    p_students: "studentIds" in scope ? scope.studentIds : null,
  });
  return (data ?? []).map((r) => ({
    id: r.id,
    teacherId: r.teacher_id,
    studentId: r.student_id,
    teacherName: r.teacher_name,
    studentName: r.student_name,
    last: r.last_at
      ? { body: r.last_body ?? "", mine: r.last_sender === userId, at: r.last_at, file: r.last_file, event: r.last_event as Message["event"], eventAt: r.last_event_at }
      : null,
    unread: r.unread ?? 0,
  }));
}

/** How many chats have unread messages, for the Messages badge. */
export async function unreadChats(userId: string, scope: { teacherId: string } | { studentIds: string[] }) {
  const list = await chatSummaries(userId, scope);
  return list.filter((c) => c.unread > 0).length;
}

export type ChatMessage = {
  id: string;
  role: Message["sender_role"];
  senderUserId: string | null;
  body: string;
  file: { name: string; type: AttachmentType; size: number | null } | null;
  event: Message["event"];
  eventAt: string | null;
  at: string;
};

export const toChatMessage = (m: Message): ChatMessage => ({
  id: m.id,
  role: m.sender_role,
  senderUserId: m.sender_user_id,
  body: m.body,
  file: m.attachment_path && m.attachment_type ? { name: m.attachment_name ?? "file", type: m.attachment_type, size: m.attachment_size } : null,
  event: m.event,
  eventAt: m.event_starts_at,
  at: m.created_at,
});

/** The latest messages in a chat, oldest first (call only after checking the reader's role). */
export async function loadMessages(conversationId: string, limit = 300): Promise<ChatMessage[]> {
  const { data } = await createAdminClient()
    .from("messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []).reverse().map(toChatMessage);
}

export async function markRead(conversationId: string, userId: string) {
  await createAdminClient()
    .from("message_reads")
    .upsert({ conversation_id: conversationId, user_id: userId, last_read_at: new Date().toISOString() }, { onConflict: "conversation_id,user_id" });
}

/**
 * When the other side last read this chat, for "Seen" on your own messages. Only the student's own
 * reading counts on the student side (a child's sign-in, or an adult learner): a parent reading the
 * chat doesn't. Null when there's nobody whose reading counts (a parent viewer, or a child with no sign-in).
 */
export async function otherSideReadAt(conversationId: string, viewerRole: "teacher" | "learner" | "parent"): Promise<string | null> {
  if (viewerRole === "parent") return null;
  const admin = createAdminClient();
  const { data: c } = await admin.from("conversations").select("teacher_id, student_id").eq("id", conversationId).maybeSingle();
  if (!c) return null;
  let readerId: string | null = null;
  if (viewerRole === "learner") readerId = c.teacher_id;
  else if (c.student_id) {
    const { data: s } = await admin.from("students").select("user_id, is_self, learner_id").eq("id", c.student_id).maybeSingle();
    readerId = s?.user_id ?? (s?.is_self ? s.learner_id : null);
  }
  if (!readerId) return null;
  const { data: r } = await admin.from("message_reads").select("last_read_at").eq("conversation_id", conversationId).eq("user_id", readerId).maybeSingle();
  return r?.last_read_at ?? null;
}

/** A short-lived link to a chat file (call only after checking the reader may see that chat). */
export async function signedFileUrl(path: string, download = false) {
  const { data } = await createAdminClient().storage.from(CHAT_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS, download ? { download: true } : undefined);
  return data?.signedUrl ?? null;
}

/** People in a chat, for headers, emails and "<Parent> can read this". */
export async function chatPeople(conversationId: string) {
  const admin = createAdminClient();
  const { data: c } = await admin.from("conversations").select("*").eq("id", conversationId).maybeSingle();
  if (!c) return null;
  const [{ data: t }, { data: s }] = await Promise.all([
    c.teacher_id ? admin.from("teachers").select("id, full_name, email, photo_url, timezone, email_messages, public_slug, is_public, subjects, brand_color").eq("id", c.teacher_id).maybeSingle() : Promise.resolve({ data: null }),
    c.student_id ? admin.from("students").select("*").eq("id", c.student_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const { data: l } = s ? await admin.from("learners").select("id, full_name, email, timezone, email_messages, email_child_messages").eq("id", s.learner_id).maybeSingle() : { data: null };
  return { conversation: c, teacher: t, student: s, parent: l };
}

/** Admins read a chat only through a report about it. */
export async function adminCanReadChat(userId: string, conversationId: string) {
  const admin = createAdminClient();
  const [{ data: isAdmin }, { count }] = await Promise.all([
    admin.from("admins").select("user_id").eq("user_id", userId).maybeSingle(),
    admin.from("chat_reports").select("id", { count: "exact", head: true }).eq("conversation_id", conversationId),
  ]);
  return Boolean(isAdmin) && (count ?? 0) > 0;
}
