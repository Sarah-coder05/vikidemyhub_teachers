"use server";

import { getUserId } from "@/lib/auth/dal";
import { emailChatReport } from "@/lib/class-emails";
import {
  adminCanReadChat,
  ALLOWED_TYPES,
  CHAT_BUCKET,
  chatPeople,
  chatRole,
  isUuid,
  markRead,
  otherSideReadAt,
  MAX_FILE_BYTES,
  RATE_LIMIT_PER_MINUTE,
  signedFileUrl,
  toChatMessage,
  type ChatMessage,
} from "@/lib/chat";
import { CHAT_REPORT_REASONS, cleanMessage, safeFileName, sniffType, type ChatReportReason } from "@/lib/chat-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyChatMessage } from "@/lib/push";
import type { AttachmentType } from "@/types/database";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const SITE = process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ? process.env.NEXT_PUBLIC_APP_URL : "https://teachers.vikidemyhub.com";

/** The signed-in person and their role in this chat. Only "teacher" and "learner" may send. */
async function member(conversationId: unknown) {
  const { userId } = await getUserId();
  if (!userId || !isUuid(conversationId)) return null;
  const role = await chatRole(conversationId, userId);
  return role ? { userId, role, conversationId } : null;
}

/** Step 1 of sending a photo or PDF: a one-time upload link for a private path inside this chat. */
export async function startChatUpload(conversationId: string, file: { name: string; type: string; size: number }): Promise<{ ok: true; path: string; token: string } | Fail> {
  const m = await member(conversationId);
  if (!m || m.role === "parent") return fail("You can't send files in this chat.");
  if (!(file?.type in ALLOWED_TYPES)) return fail("Send a photo (JPG, PNG, WebP or HEIC) or a PDF.");
  if (typeof file.size !== "number" || file.size <= 0) return fail("That file is empty.");
  if (file.size > MAX_FILE_BYTES) return fail("That file is over 10 MB. Try a smaller photo or PDF.");
  const path = `${conversationId}/${crypto.randomUUID()}-${safeFileName(String(file.name ?? "file"))}`;
  const { data, error } = await createAdminClient().storage.from(CHAT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return fail("We couldn't start the upload. Please try again.");
  return { ok: true, path, token: data.token };
}

/** Sends a message (text, and optionally a file uploaded with startChatUpload). */
export async function sendChatMessage(
  conversationId: string,
  input: { body: string; file?: { path: string; name: string } | null },
): Promise<{ ok: true; message: ChatMessage } | Fail> {
  const m = await member(conversationId);
  if (!m) return fail("We couldn't find this chat. Please refresh.");
  if (m.role === "parent") return fail("Parents can read this chat but not send messages.");
  const text = cleanMessage(input?.body, Boolean(input?.file));
  if (!text.ok) return text;

  const admin = createAdminClient();
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await admin.from("messages").select("id", { count: "exact", head: true }).eq("sender_user_id", m.userId).gt("created_at", since);
  if ((count ?? 0) >= RATE_LIMIT_PER_MINUTE) return fail("You're sending messages very quickly. Wait a minute, then try again.");

  let attachment: { attachment_path: string; attachment_name: string; attachment_type: AttachmentType; attachment_size: number } | null = null;
  if (input.file) {
    const path = String(input.file.path ?? "");
    // The file must be one uploaded into this chat's own folder.
    if (!path.startsWith(`${conversationId}/`) || path.includes("..")) return fail("That file didn't upload properly. Please try again.");
    const { data: blob, error } = await admin.storage.from(CHAT_BUCKET).download(path);
    if (error || !blob) return fail("That file didn't upload properly. Please try again.");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const type = sniffType(bytes.subarray(0, 16));
    const refuse = async (msg: string) => {
      await admin.storage.from(CHAT_BUCKET).remove([path]);
      return fail(msg);
    };
    if (!type) return refuse("Send a photo (JPG, PNG, WebP or HEIC) or a PDF.");
    if (bytes.byteLength > MAX_FILE_BYTES) return refuse("That file is over 10 MB. Try a smaller photo or PDF.");
    attachment = { attachment_path: path, attachment_name: String(input.file.name ?? "file").slice(0, 200), attachment_type: type, attachment_size: bytes.byteLength };
  }

  const { data: row, error } = await admin
    .from("messages")
    .insert({ conversation_id: conversationId, sender_user_id: m.userId, sender_role: m.role, body: text.body, ...attachment })
    .select("*")
    .single();
  if (error || !row) return fail("We couldn't send that. Please try again.");
  await markRead(conversationId, m.userId);
  // A notification on the other side's browser (if they turned them on). Waited for, but never fails the send.
  await Promise.race([
    notifyChatMessage({ conversationId, senderRole: m.role, body: text.body, hasFile: Boolean(attachment) }),
    new Promise((r) => setTimeout(r, 6000)),
  ]);
  return { ok: true, message: toChatMessage(row) };
}

/** The reader has seen the chat up to now (clears the unread count). */
export async function markChatRead(conversationId: string) {
  const m = await member(conversationId);
  if (m) await markRead(conversationId, m.userId);
}

/** For "✓✓ Seen": when the other side last read this chat (null: not yet, or nobody whose reading counts). */
export async function chatSeenAt(conversationId: string): Promise<{ seenAt: string | null; counts: boolean }> {
  const m = await member(conversationId);
  if (!m || m.role === "parent") return { seenAt: null, counts: false };
  const seenAt = await otherSideReadAt(conversationId, m.role);
  return { seenAt, counts: true };
}

/** A 5-minute link to a photo or PDF in a chat the reader belongs to (or, for admins, a reported chat). */
export async function chatFileUrl(conversationId: string, messageId: string, download = false): Promise<{ ok: true; url: string } | Fail> {
  const { userId } = await getUserId();
  if (!userId || !isUuid(conversationId) || !isUuid(messageId)) return fail("Please log in again.");
  const admin = createAdminClient();
  const allowed = (await chatRole(conversationId, userId)) || (await adminCanReadChat(userId, conversationId));
  if (!allowed) return fail("You can't open this file.");
  const { data: msg } = await admin.from("messages").select("attachment_path").eq("id", messageId).eq("conversation_id", conversationId).maybeSingle();
  if (!msg?.attachment_path) return fail("We couldn't find that file.");
  const url = await signedFileUrl(msg.attachment_path, download);
  return url ? { ok: true, url } : fail("We couldn't open that file. Please try again.");
}

/** "Tell Vikidemy" (student, parent) or "Report" (teacher): saved with a link to the chat, and the admin is emailed. */
export async function reportChat(conversationId: string, input: { reason: string; note?: string }): Promise<{ ok: true } | Fail> {
  const m = await member(conversationId);
  if (!m) return fail("We couldn't find this chat. Please refresh.");
  if (!(input?.reason in CHAT_REPORT_REASONS)) return fail("Choose what's wrong.");
  const reason = input.reason as ChatReportReason;
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 1000) || null : null;
  const admin = createAdminClient();
  const since = new Date(Date.now() - 60 * 60_000).toISOString();
  const { count } = await admin.from("chat_reports").select("id", { count: "exact", head: true }).eq("reporter_user_id", m.userId).gt("created_at", since);
  if ((count ?? 0) >= 5) return fail("You've sent several reports in the last hour. We'll look at them soon.");

  const { data: report, error } = await admin
    .from("chat_reports")
    .insert({ conversation_id: conversationId, reporter_user_id: m.userId, reporter_role: m.role, reason, note })
    .select("id")
    .single();
  if (error || !report) return fail("We couldn't send your report. Please try again.");

  const to = process.env.ADMIN_EMAIL;
  if (to) {
    const people = await chatPeople(conversationId);
    const reporter =
      m.role === "teacher" ? (people?.teacher?.full_name ?? "The teacher") : m.role === "parent" ? (people?.parent?.full_name ?? "The parent") : (people?.conversation.student_name ?? "The student");
    await emailChatReport({
      to,
      reporter,
      role: m.role === "learner" ? "student" : m.role,
      reason: CHAT_REPORT_REASONS[reason],
      note,
      chat: `${people?.conversation.student_name ?? "A student"} and ${people?.conversation.teacher_name ?? "a teacher"}`,
      href: `${SITE}/admin/reports/${report.id}`,
    }).catch((e) => console.error("Report email failed", e instanceof Error ? e.message : e));
  }
  return { ok: true };
}
