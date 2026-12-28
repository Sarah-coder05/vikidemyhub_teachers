import "server-only";
import { emailNewMessage } from "./class-emails";
import { shouldEmailNow } from "./chat-rules";
import { createAdminClient } from "./supabase/admin";

const SITE = process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ? process.env.NEXT_PUBLIC_APP_URL : "https://teachers.vikidemyhub.com";
const LOOK_BACK_MS = 3 * 24 * 60 * 60_000;
const deliverable = (email: string | null | undefined): email is string => Boolean(email) && !email!.endsWith(".invalid");
const first = (n: string | null | undefined, fallback: string) => n?.trim().split(/\s+/)[0] || fallback;

type Recipient = {
  userId: string;
  email: string;
  name: string | null;
  zone: string;
  audience: "teacher" | "learner" | "parent";
  /** Whose messages count for this person: the other side of the chat. */
  from: "teacher" | "learner";
  href: string;
  fromName: string;
  context?: string;
};

/**
 * "New message" emails, run every 5 minutes. For each person in a recently active chat: if their oldest
 * unread message from the other side is at least 15 minutes old, they haven't had an email about this chat
 * in 3 hours, it isn't 10 PM to 7 AM where they are, and they haven't turned these emails off, send one.
 * Parents only get them if they turned "Email me when my child gets a message" on.
 */
export async function sendDueMessageEmails(now = new Date()) {
  const admin = createAdminClient();
  const { data: convs } = await admin
    .from("conversations")
    .select("*")
    .gt("last_message_at", new Date(now.getTime() - LOOK_BACK_MS).toISOString());
  let sent = 0;
  let checked = 0;

  for (const c of convs ?? []) {
    if (!c.teacher_id || !c.student_id) continue;
    const [{ data: t }, { data: s }] = await Promise.all([
      admin.from("teachers").select("id, full_name, email, timezone, email_messages").eq("id", c.teacher_id).maybeSingle(),
      admin.from("students").select("*").eq("id", c.student_id).maybeSingle(),
    ]);
    if (!t || !s) continue;
    const { data: l } = await admin.from("learners").select("id, full_name, email, timezone, email_messages, email_child_messages").eq("id", s.learner_id).maybeSingle();
    if (!l) continue;
    const learnerZone = l.timezone || t.timezone;
    const studentFirst = s.first_name;
    const teacherFirst = first(t.full_name, "Your teacher");
    const recipients: Recipient[] = [];

    if (t.email_messages && deliverable(t.email)) {
      recipients.push({ userId: t.id, email: t.email, name: t.full_name, zone: t.timezone, audience: "teacher", from: "learner", href: `${SITE}/messages/${c.id}`, fromName: studentFirst });
    }
    if (s.is_self) {
      if (l.email_messages && deliverable(l.email)) {
        recipients.push({ userId: l.id, email: l.email, name: l.full_name, zone: learnerZone, audience: "learner", from: "teacher", href: `${SITE}/learn/messages/${c.id}`, fromName: teacherFirst });
      }
    } else {
      // A child with their own sign-in: only if it has a real email (usernames have none).
      if (s.user_id && s.email_messages) {
        const { data: u } = await admin.auth.admin.getUserById(s.user_id);
        if (deliverable(u.user?.email)) {
          recipients.push({ userId: s.user_id, email: u.user!.email!, name: s.first_name, zone: learnerZone, audience: "learner", from: "teacher", href: `${SITE}/learn/messages/${c.id}`, fromName: teacherFirst });
        }
      }
      if (l.email_child_messages && deliverable(l.email)) {
        recipients.push({
          userId: l.id,
          email: l.email,
          name: l.full_name,
          zone: learnerZone,
          audience: "parent",
          from: "teacher",
          href: `${SITE}/learn/messages/${c.id}`,
          fromName: teacherFirst,
          context: `In ${studentFirst}'s chat with ${teacherFirst}:`,
        });
      }
    }

    for (const r of recipients) {
      checked++;
      const [{ data: read }, { data: mail }] = await Promise.all([
        admin.from("message_reads").select("last_read_at").eq("conversation_id", c.id).eq("user_id", r.userId).maybeSingle(),
        admin.from("message_emails").select("last_sent_at").eq("conversation_id", c.id).eq("user_id", r.userId).maybeSingle(),
      ]);
      // Unread = from the other side, after they last read the chat and after the last email about it.
      const after = [read?.last_read_at, mail?.last_sent_at].filter((x): x is string => Boolean(x)).sort().at(-1);
      let q = admin.from("messages").select("body, attachment_name, created_at").eq("conversation_id", c.id).eq("sender_role", r.from).order("created_at", { ascending: true });
      if (after) q = q.gt("created_at", after);
      const { data: unread } = await q.limit(50);
      if (!unread?.length) continue;
      if (!shouldEmailNow({ oldestUnreadAt: unread[0].created_at, lastSentAt: mail?.last_sent_at ?? null, now, zone: r.zone })) continue;

      const latest = unread.at(-1)!;
      const preview = latest.body || (latest.attachment_name ? `Sent a file: ${latest.attachment_name}` : "New message");
      const ok = await emailNewMessage({ to: r.email, toName: r.name, from: r.fromName, preview, href: r.href, audience: r.audience, context: r.context }).catch(() => false);
      if (ok) {
        sent++;
        await admin.from("message_emails").upsert({ conversation_id: c.id, user_id: r.userId, last_sent_at: now.toISOString() }, { onConflict: "conversation_id,user_id" });
      }
    }
  }
  return { chats: convs?.length ?? 0, checked, sent };
}

/** Deletes chats (with their photos, PDFs and reports) 2 years after the teacher's or student's account was closed. */
export async function purgeClosedChats() {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("purge_closed_chats");
  if (error) throw new Error(error.message);
  const paths = (data ?? []).map((r) => r.attachment_path).filter(Boolean);
  for (let i = 0; i < paths.length; i += 100) await admin.storage.from("chat-files").remove(paths.slice(i, i + 100));
  return paths.length;
}
