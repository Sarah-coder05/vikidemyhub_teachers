"use server";

import { getUserId } from "@/lib/auth/dal";
import { createAdminClient } from "@/lib/supabase/admin";

type Fail = { ok: false; error: string };

/** Push services browsers use; anything else isn't a real browser subscription. */
const PUSH_HOSTS = [
  /\.googleapis\.com$/,
  /\.push\.apple\.com$/,
  /\.notify\.windows\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /^push\.services\.mozilla\.com$/,
];

/** Remembers this browser so new messages can pop up here (after the person said yes). */
export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent: string): Promise<{ ok: true } | Fail> {
  const { userId } = await getUserId();
  if (!userId) return { ok: false, error: "Please log in again." };
  let host = "";
  try {
    const u = new URL(String(sub?.endpoint ?? ""));
    if (u.protocol !== "https:") throw new Error("not https");
    host = u.hostname;
  } catch {
    return { ok: false, error: "This browser didn't give us a notification address." };
  }
  if (!PUSH_HOSTS.some((r) => r.test(host))) return { ok: false, error: "This browser didn't give us a notification address." };
  const p256dh = String(sub?.keys?.p256dh ?? "");
  const auth = String(sub?.keys?.auth ?? "");
  if (!p256dh || !auth || p256dh.length > 200 || auth.length > 100 || sub.endpoint.length > 1000) return { ok: false, error: "This browser didn't give us a notification address." };
  const { error } = await createAdminClient()
    .from("push_subscriptions")
    .upsert({ endpoint: sub.endpoint, user_id: userId, p256dh, auth, user_agent: String(userAgent ?? "").slice(0, 300) || null }, { onConflict: "endpoint" });
  return error ? { ok: false, error: "We couldn't turn notifications on. Please try again." } : { ok: true };
}

/** Stops notifications in this browser. */
export async function removePushSubscription(endpoint: string): Promise<{ ok: true } | Fail> {
  const { userId } = await getUserId();
  if (!userId) return { ok: false, error: "Please log in again." };
  await createAdminClient().from("push_subscriptions").delete().eq("endpoint", String(endpoint ?? "")).eq("user_id", userId);
  return { ok: true };
}
