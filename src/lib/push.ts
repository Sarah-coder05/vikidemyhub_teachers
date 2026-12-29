import "server-only";
import webpush from "web-push";
import { isQuietHours } from "./chat-rules";
import { createAdminClient } from "./supabase/admin";

/**
 * Browser notifications (web push) for new chat messages. People turn them on per browser from
 * Messages; each "yes" is a row in push_subscriptions. Sent straight away, except 10 PM to 7 AM in
 * the reader's time zone (the 7 AM message email covers those). Who gets one:
 *  - the teacher, when the student writes;
 *  - the student's own sign-in (a child's, or an adult learner), when the teacher writes; if the
 *    child has no sign-in of their own, their parent instead.
 */

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY ?? "";
// Who push services can contact about these notifications (must be https: or mailto:, also on a laptop).
const CONTACT = "https://teachers.vikidemyhub.com";
const DEFAULT_ZONE = "Africa/Lagos";
const PREVIEW = 90;

let ready = false;
function setUp() {
  if (ready) return true;
  if (!PUBLIC_KEY || !PRIVATE_KEY) return false;
  webpush.setVapidDetails(CONTACT, PUBLIC_KEY, PRIVATE_KEY);
  ready = true;
  return true;
}

export type PushPayload = { title: string; body: string; url: string; tag: string };

/** Sends to every browser this person turned notifications on in. Gone browsers are forgotten. */
export async function pushToUser(userId: string, payload: PushPayload) {
  if (!setUp()) return 0;
  const admin = createAdminClient();
  const { data: subs } = await admin.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", userId);
  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
          TTL: 60 * 60,
          urgency: "high",
          topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32),
          timeout: 5000,
        });
        sent++;
        await admin.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("endpoint", s.endpoint);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        // 404/410: the browser unsubscribed or the person cleared site data.
        if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        else console.error("push failed", code ?? (e as Error).message);
      }
    }),
  );
  return sent;
}

const firstName = (full: string | null | undefined, fallback: string) => full?.trim().split(/\s+/)[0] || fallback;

/** A new chat message: notify the other side (see the rules at the top). Never throws. */
export async function notifyChatMessage(input: {
  conversationId: string;
  senderRole: "teacher" | "learner";
  body: string;
  hasFile: boolean;
  now?: Date;
}) {
  try {
    if (!setUp()) return;
    const now = input.now ?? new Date();
    const admin = createAdminClient();
    const { data: c } = await admin.from("conversations").select("teacher_id, student_id").eq("id", input.conversationId).maybeSingle();
    if (!c?.teacher_id || !c.student_id) return;
    const [{ data: t }, { data: s }] = await Promise.all([
      admin.from("teachers").select("id, full_name, timezone").eq("id", c.teacher_id).maybeSingle(),
      admin.from("students").select("id, first_name, user_id, is_self, learner_id").eq("id", c.student_id).maybeSingle(),
    ]);
    if (!t || !s) return;
    const { data: parent } = await admin.from("learners").select("id, timezone").eq("id", s.learner_id).maybeSingle();

    const text = input.body.trim();
    const preview = text ? (text.length > PREVIEW ? `${text.slice(0, PREVIEW - 1)}…` : text) : input.hasFile ? "Sent a photo or file" : "New message";

    if (input.senderRole === "learner") {
      if (isQuietHours(t.timezone || DEFAULT_ZONE, now)) return;
      await pushToUser(t.id, {
        title: `New message from ${s.first_name}`,
        body: preview,
        url: `/messages/${input.conversationId}`,
        tag: `chat-${input.conversationId}`,
      });
      return;
    }

    // The teacher wrote: the student's own sign-in, else the parent.
    const readerId = s.user_id ?? s.learner_id;
    if (!readerId) return;
    if (isQuietHours(parent?.timezone || t.timezone || DEFAULT_ZONE, now)) return;
    const forParent = !s.user_id && !s.is_self;
    await pushToUser(readerId, {
      title: forParent ? `${firstName(t.full_name, "Your teacher")} sent ${s.first_name} a message` : `New message from ${firstName(t.full_name, "your teacher")}`,
      body: preview,
      url: `/learn/messages/${input.conversationId}`,
      tag: `chat-${input.conversationId}`,
    });
  } catch (e) {
    console.error("notifyChatMessage", (e as Error).message);
  }
}
