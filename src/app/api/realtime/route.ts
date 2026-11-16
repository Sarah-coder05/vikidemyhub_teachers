import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/lib/auth/dal";
import {
  closeTracks,
  iceServers,
  isSessionId,
  newSession,
  newTracks,
  RealtimeError,
  renegotiate,
  testRoomEnabled,
  type SessionDescription,
} from "@/lib/realtime";

/**
 * Proxy to Cloudflare Realtime for the test room (signed-in users only).
 * The browser says what it wants; this route adds the secret and talks to Cloudflare.
 *   { action: "ice" }                                    → TURN/STUN servers
 *   { action: "session" }                                → new Cloudflare session
 *   { action: "tracks", sessionId, body }                → publish local / pull remote tracks
 *   { action: "renegotiate", sessionId, sessionDescription }
 *   { action: "close", sessionId, body }                 → close tracks
 * The real classroom (later) will also check that the user is on that booking.
 */
export async function POST(req: NextRequest) {
  if (!testRoomEnabled()) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const { userId } = await getUserId();
  if (!userId) return NextResponse.json({ error: "Please log in" }, { status: 401 });

  let input: Record<string, unknown>;
  try {
    input = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  try {
    switch (input.action) {
      case "ice":
        return NextResponse.json({ iceServers: await iceServers() });
      case "session":
        return NextResponse.json(await newSession());
      case "tracks":
        if (!isSessionId(input.sessionId) || !isPlainObject(input.body)) break;
        return NextResponse.json(await newTracks(input.sessionId, pickTracksBody(input.body)));
      case "renegotiate": {
        const sd = input.sessionDescription as SessionDescription | undefined;
        if (!isSessionId(input.sessionId) || !sd || sd.type !== "answer" || typeof sd.sdp !== "string") break;
        return NextResponse.json(await renegotiate(input.sessionId, { type: "answer", sdp: sd.sdp }));
      }
      case "close":
        if (!isSessionId(input.sessionId) || !isPlainObject(input.body)) break;
        return NextResponse.json(await closeTracks(input.sessionId, pickCloseBody(input.body)));
    }
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  } catch (e) {
    console.warn("Realtime call failed", e instanceof Error ? e.message : e);
    const status = e instanceof RealtimeError && e.status < 500 ? 400 : 502;
    return NextResponse.json({ error: "The call service didn't respond. Please try again." }, { status });
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

/** Only pass on the fields Cloudflare expects. */
function pickTracksBody(b: Record<string, unknown>) {
  const tracks = Array.isArray(b.tracks) ? b.tracks.slice(0, 10) : [];
  const clean = tracks.filter(isPlainObject).map((t) => ({
    location: t.location === "remote" ? "remote" : "local",
    ...(typeof t.mid === "string" ? { mid: t.mid } : {}),
    ...(typeof t.trackName === "string" ? { trackName: t.trackName.slice(0, 64) } : {}),
    ...(isSessionId(t.sessionId) ? { sessionId: t.sessionId } : {}),
    ...(isPlainObject(t.simulcast) ? { simulcast: t.simulcast } : {}),
  }));
  const sd = isPlainObject(b.sessionDescription) ? b.sessionDescription : null;
  return {
    tracks: clean,
    ...(sd && (sd.type === "offer" || sd.type === "answer") && typeof sd.sdp === "string"
      ? { sessionDescription: { type: sd.type, sdp: sd.sdp } }
      : {}),
  };
}

function pickCloseBody(b: Record<string, unknown>) {
  const tracks = (Array.isArray(b.tracks) ? b.tracks : []).filter(isPlainObject).flatMap((t) => (typeof t.mid === "string" ? [{ mid: t.mid }] : []));
  return { tracks, force: true };
}
