import "server-only";

// Cloudflare Realtime (SFU + TURN). Server only: the App Secret and TURN token never reach the browser.
// Docs: https://developers.cloudflare.com/realtime/sfu/api/

const BASE = "https://rtc.live.cloudflare.com/v1";

export function realtimeConfigured() {
  return Boolean(
    process.env.CF_REALTIME_APP_ID && process.env.CF_REALTIME_APP_SECRET && process.env.CF_TURN_KEY_ID && process.env.CF_TURN_KEY_API_TOKEN,
  );
}

export function testRoomEnabled() {
  return process.env.ENABLE_TEST_ROOM === "true" && realtimeConfigured();
}

export class RealtimeError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call<T>(method: "GET" | "POST" | "PUT", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}/apps/${process.env.CF_REALTIME_APP_ID}${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.CF_REALTIME_APP_SECRET}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) throw new RealtimeError(`Cloudflare Realtime ${res.status}: ${text.slice(0, 300)}`, res.status);
  return (text ? JSON.parse(text) : {}) as T;
}

/** Cloudflare session ids are hex strings. */
const SESSION_RE = /^[a-f0-9]{16,128}$/i;
export const isSessionId = (s: unknown): s is string => typeof s === "string" && SESSION_RE.test(s);

export type SessionDescription = { type: "offer" | "answer"; sdp: string };

export function newSession() {
  return call<{ sessionId: string }>("POST", "/sessions/new");
}

export function newTracks(sessionId: string, body: unknown) {
  return call<{
    requiresImmediateRenegotiation?: boolean;
    sessionDescription?: SessionDescription;
    tracks?: { trackName?: string; mid?: string; sessionId?: string; errorCode?: string; errorDescription?: string }[];
    errorCode?: string;
    errorDescription?: string;
  }>("POST", `/sessions/${sessionId}/tracks/new`, body);
}

export function renegotiate(sessionId: string, sessionDescription: SessionDescription) {
  return call<Record<string, unknown>>("PUT", `/sessions/${sessionId}/renegotiate`, { sessionDescription });
}

export function closeTracks(sessionId: string, body: unknown) {
  return call<Record<string, unknown>>("PUT", `/sessions/${sessionId}/tracks/close`, body);
}

/** Short-lived TURN + STUN servers for the browser. */
export async function iceServers(ttlSeconds = 2 * 60 * 60) {
  const res = await fetch(`${BASE}/turn/keys/${process.env.CF_TURN_KEY_ID}/credentials/generate-ice-servers`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.CF_TURN_KEY_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ttl: ttlSeconds }),
    cache: "no-store",
  });
  if (!res.ok) throw new RealtimeError(`TURN ${res.status}`, res.status);
  const data = (await res.json()) as { iceServers?: RTCIceServer[] };
  return data.iceServers ?? [{ urls: "stun:stun.cloudflare.com:3478" }];
}
