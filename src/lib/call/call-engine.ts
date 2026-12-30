// A one-to-one video call over Cloudflare Realtime (SFU), with Supabase presence to find the other person.
// Plain TypeScript (no React) so the test room and, later, the classroom can share it.
//
// Flow: each person publishes "mic" and "camera" to their own Cloudflare session, announces that session id
// in a Supabase presence channel, and pulls the other person's tracks. All SFU calls go through /api/realtime,
// which holds the secret.

import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

export type Quality = "normal" | "saver" | "audio";
export const QUALITY: Record<Exclude<Quality, "audio">, { width: number; height: number; fps: number; kbps: number }> = {
  normal: { width: 960, height: 540, fps: 24, kbps: 800 },
  saver: { width: 640, height: 360, fps: 15, kbps: 350 },
};
export const QUALITY_LABEL: Record<Quality, string> = { normal: "Normal", saver: "Data saver", audio: "Audio only" };

export type CallStats = {
  sentRes: string;
  sentFps: number | null;
  recvRes: string;
  recvFps: number | null;
  kbpsIn: number;
  kbpsOut: number;
  lossPct: number;
  rttMs: number | null;
  mbTotal: number;
};

export type Peer = { key: string; name: string; sessionId: string; sharing: boolean; role?: string };
/** "lost": reconnecting failed for 2 minutes; the page shows a Rejoin button. */
export type CallStatus = "idle" | "joining" | "connected" | "reconnecting" | "lost";
/** A class chat message: text, or a photo (a JPEG data URL, sent in pieces and never saved). */
export type ChatMessage = { id: string; from: string; text: string; at: number; mine: boolean; image?: string };

/** Photos in the class chat: at most this many characters (about 1 MB), sent in pieces under the broadcast size limit. */
export const CHAT_IMAGE_MAX = 1_400_000;
const CHAT_IMAGE_PART = 100_000;
const IMAGE_PREFIX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** How the connection is doing, for the badge and the "video paused" notice. */
export type Health = "good" | "weak";

type TracksResponse = {
  requiresImmediateRenegotiation?: boolean;
  sessionDescription?: RTCSessionDescriptionInit;
  tracks?: { trackName?: string; mid?: string; errorCode?: string; errorDescription?: string }[];
  errorDescription?: string;
};

const RECONNECT_AFTER_MS = 6_000;
const STATS_EVERY_MS = 2_000;
const GIVE_UP_AFTER_MS = 2 * 60_000;
/** Auto quality: this many bad readings in a row pause incoming video; this many good ones bring it back. */
const BAD_READINGS = 5;
const GOOD_READINGS = 8;
/** Ignore the first readings after connecting: the start of a call is always bumpy. */
const SETTLE_MS = 20_000;

let bookingIdForApi: string | null = null;

async function api<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const payload = bookingIdForApi ? { ...body, bookingId: bookingIdForApi } : body;
  const res = await fetch("/api/realtime", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Call service error ${res.status}`);
  return data as T;
}

export function videoConstraints(q: Exclude<Quality, "audio">): MediaTrackConstraints {
  const s = QUALITY[q];
  return { width: { ideal: s.width }, height: { ideal: s.height }, frameRate: { ideal: s.fps, max: s.fps }, facingMode: "user" };
}

export type CallEvents = {
  onStatus: (s: CallStatus) => void;
  onPeer: (p: Peer | null) => void;
  onRemoteStream: (s: MediaStream) => void;
  onStats: (s: CallStats) => void;
  onError: (message: string) => void;
  /** The other person's shared screen (null when they stop). */
  onScreenStream?: (s: MediaStream | null) => void;
  onChat?: (m: ChatMessage) => void;
  /** Auto quality: "weak" means incoming video is paused to keep the sound clear. */
  onHealth?: (h: Health, videoPaused: boolean) => void;
};

/** Options for the real classroom (the test room uses the defaults). */
export type CallOptions = { bookingId?: string; role?: "teacher" | "learner"; autoQuality?: boolean };

export class CallEngine {
  private pc: RTCPeerConnection | null = null;
  private sessionId: string | null = null;
  private videoSender: RTCRtpSender | null = null;
  private pulled: { peerSession: string; mids: Record<string, string> } | null = null;
  private channel: RealtimeChannel | null = null;
  private presenceKey = "";
  private queue: Promise<unknown> = Promise.resolve();
  private inCall = false;
  private reconnecting = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private statsPrev: { t: number; inB: number; outB: number; lost: number; recv: number } | null = null;
  private bytesBase = 0;
  private lastBytes = 0;
  readonly remote = new MediaStream();
  readonly screen = new MediaStream();
  quality: Quality = "normal";
  /** mid → incoming track, so tracks can be sorted into camera/mic vs screen once their names are known. */
  private tracksByMid = new Map<string, MediaStreamTrack>();
  private screenSender: RTCRtpSender | null = null;
  private screenMid: string | null = null;
  private sharing = false;
  private peerSharing = false;
  private lostSince: number | null = null;
  private bad = 0;
  private good = 0;
  private videoPaused = false;
  private health: Health = "good";
  private settledAt = 0;

  constructor(
    private supabase: SupabaseClient,
    private channelName: string,
    private me: { name: string },
    private local: () => MediaStream | null,
    private events: CallEvents,
    private options: CallOptions = {},
  ) {
    this.onOnline = this.onOnline.bind(this);
    this.onPageHide = this.onPageHide.bind(this);
    bookingIdForApi = options.bookingId ?? null;
  }

  // --- Public ---------------------------------------------------------------------------------

  async join(quality: Quality, extra: Record<string, unknown> = {}) {
    this.quality = quality;
    this.events.onStatus("joining");
    this.presenceKey = crypto.randomUUID();
    const ch = this.supabase.channel(this.channelName, { config: { presence: { key: this.presenceKey } } });
    this.channel = ch;
    this.extra = extra;
    ch.on("presence", { event: "sync" }, () => this.syncPeers());
    ch.on("broadcast", { event: "chat" }, ({ payload }) => {
      const m = payload as { id?: string; from?: string; text?: string; at?: number };
      if (typeof m.text === "string" && m.text.trim()) {
        this.events.onChat?.({ id: m.id ?? crypto.randomUUID(), from: String(m.from ?? ""), text: m.text.slice(0, 1000), at: Number(m.at) || Date.now(), mine: false });
      }
    });
    ch.on("broadcast", { event: "chat-image" }, ({ payload }) => this.receiveImagePart(payload));
    try {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error("Couldn't reach the room. Check your connection.")), 15_000);
        ch.subscribe((s) => {
          if (s === "SUBSCRIBED") {
            clearTimeout(t);
            resolve();
          } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
            clearTimeout(t);
            reject(new Error("Couldn't reach the room. Check your connection."));
          }
        });
      });
    } catch (e) {
      // Couldn't reach the room: let go of the half-open channel so "Join class" can be pressed again.
      this.channel = null;
      await ch.unsubscribe().catch(() => {});
      this.events.onStatus("idle");
      throw e;
    }
    this.inCall = true;
    try {
      await this.connect();
    } catch (e) {
      await this.leave();
      throw e;
    }
    if (quality === "audio") await this.videoSender?.replaceTrack(null);
    window.addEventListener("online", this.onOnline);
    window.addEventListener("pagehide", this.onPageHide);
    this.bytesBase = 0;
    this.settledAt = Date.now() + SETTLE_MS;
    this.startStats();
    this.events.onStatus("connected");
    this.syncPeers();
    if (this.options.bookingId) void api({ action: "attend", event: "joined" }).catch(() => {});
  }

  /** After "lost": start again with a fresh connection. */
  async rejoin() {
    const q = this.quality;
    await this.leave();
    await this.join(q, this.extra);
  }

  async sendChat(text: string) {
    const clean = text.trim().slice(0, 1000);
    if (!clean || !this.channel) return;
    const m = { id: crypto.randomUUID(), from: this.me.name, text: clean, at: Date.now() };
    await this.channel.send({ type: "broadcast", event: "chat", payload: m });
    this.events.onChat?.({ ...m, mine: true });
  }

  /** Sends a photo (a JPEG data URL) to the class chat, in pieces small enough for the room's messages. */
  async sendChatImage(dataUrl: string) {
    if (!this.channel) throw new Error("You're not in the class yet.");
    if (dataUrl.length > CHAT_IMAGE_MAX || !IMAGE_PREFIX.test(dataUrl)) throw new Error("That photo is too big to send.");
    const id = crypto.randomUUID();
    const at = Date.now();
    const n = Math.ceil(dataUrl.length / CHAT_IMAGE_PART);
    for (let i = 0; i < n; i++) {
      const res = await this.channel.send({
        type: "broadcast",
        event: "chat-image",
        payload: { id, from: this.me.name, at, i, n, part: dataUrl.slice(i * CHAT_IMAGE_PART, (i + 1) * CHAT_IMAGE_PART) },
      });
      if (res !== "ok") throw new Error("Couldn't send the photo. Check your connection and try again.");
    }
    this.events.onChat?.({ id, from: this.me.name, text: "", at, mine: true, image: dataUrl });
  }

  private incoming = new Map<string, { parts: (string | null)[]; got: number; from: string; at: number; started: number }>();

  private receiveImagePart(payload: unknown) {
    const p = payload as { id?: unknown; from?: unknown; at?: unknown; i?: unknown; n?: unknown; part?: unknown };
    const maxParts = Math.ceil(CHAT_IMAGE_MAX / CHAT_IMAGE_PART);
    if (typeof p.id !== "string" || typeof p.part !== "string" || typeof p.i !== "number" || typeof p.n !== "number") return;
    if (!Number.isInteger(p.n) || p.n < 1 || p.n > maxParts || !Number.isInteger(p.i) || p.i < 0 || p.i >= p.n || p.part.length > CHAT_IMAGE_PART) return;
    // Drop photos that never finished arriving.
    for (const [k, v] of this.incoming) if (Date.now() - v.started > 120_000) this.incoming.delete(k);
    let entry = this.incoming.get(p.id);
    if (!entry) {
      if (this.incoming.size >= 5) return;
      entry = { parts: new Array(p.n).fill(null), got: 0, from: String(p.from ?? "").slice(0, 100), at: Number(p.at) || Date.now(), started: Date.now() };
      this.incoming.set(p.id, entry);
    }
    if (entry.parts.length !== p.n || entry.parts[p.i] !== null) return;
    entry.parts[p.i] = p.part;
    entry.got++;
    if (entry.got < p.n) return;
    this.incoming.delete(p.id);
    const image = entry.parts.join("");
    if (image.length > CHAT_IMAGE_MAX || !IMAGE_PREFIX.test(image)) return;
    this.events.onChat?.({ id: p.id, from: entry.from, text: "", at: entry.at, mine: false, image });
  }

  /** Share a screen (or window) track with the other person. */
  async startScreenShare(track: MediaStreamTrack) {
    await this.serial(async () => {
      const pc = this.pc;
      if (!pc || !this.sessionId) throw new Error("You're not in the class yet.");
      const t = pc.addTransceiver(track, { direction: "sendonly" });
      this.screenSender = t.sender;
      await pc.setLocalDescription(await pc.createOffer());
      const res = await api<TracksResponse>({
        action: "tracks",
        sessionId: this.sessionId,
        body: { sessionDescription: pc.localDescription, tracks: [{ location: "local", mid: t.mid, trackName: "screen" }] },
      });
      if (!res.sessionDescription) throw new Error(res.errorDescription || "Couldn't share your screen.");
      await pc.setRemoteDescription(res.sessionDescription);
      this.screenMid = t.mid;
      const params = t.sender.getParameters();
      if (!params.encodings?.length) params.encodings = [{}];
      params.encodings[0].maxBitrate = 1_200_000;
      params.encodings[0].maxFramerate = 10;
      await t.sender.setParameters(params).catch(() => {});
    });
    this.sharing = true;
    track.addEventListener("ended", () => void this.stopScreenShare());
    await this.announce();
  }

  async stopScreenShare() {
    if (!this.sharing) return;
    this.sharing = false;
    const mid = this.screenMid;
    this.screenMid = null;
    await this.screenSender?.replaceTrack(null).catch(() => {});
    this.screenSender = null;
    if (mid && this.sessionId) await this.serial(() => api({ action: "close", sessionId: this.sessionId, body: { tracks: [{ mid }] } }).catch(() => {}));
    await this.announce();
  }

  get isSharing() {
    return this.sharing;
  }

  /** Auto quality: bring incoming video back (the "Try video again" button). */
  async resumeVideo() {
    this.bad = 0;
    this.good = 0;
    this.setHealth("good", false);
    if (this.pulled && this.quality !== "audio") await this.pull(this.pulled.peerSession, ["camera"]);
  }

  /** Closing the tab counts as leaving: save the leave time even though the page is going away. */
  private onPageHide() {
    if (!this.inCall || !this.options.bookingId) return;
    const body = JSON.stringify({ action: "attend", event: "left", bookingId: this.options.bookingId });
    navigator.sendBeacon?.("/api/realtime", new Blob([body], { type: "application/json" }));
    this.inCall = false;
  }

  async leave() {
    window.removeEventListener("pagehide", this.onPageHide);
    if (this.inCall && this.options.bookingId) {
      const body = JSON.stringify({ action: "attend", event: "left", bookingId: this.options.bookingId });
      if (!navigator.sendBeacon?.("/api/realtime", new Blob([body], { type: "application/json" }))) void api({ action: "attend", event: "left" }).catch(() => {});
    }
    this.inCall = false;
    this.sharing = false;
    this.screenMid = null;
    this.screenSender = null;
    window.removeEventListener("online", this.onOnline);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.statsTimer) clearInterval(this.statsTimer);
    const ch = this.channel;
    this.channel = null;
    await ch?.untrack().catch(() => {});
    await ch?.unsubscribe().catch(() => {});
    this.teardown();
    this.clearRemote();
    this.events.onPeer(null);
    this.events.onStatus("idle");
  }

  /** Change what we send (and, for audio only, stop receiving video too). */
  async setQuality(q: Quality) {
    const prev = this.quality;
    this.quality = q;
    const stream = this.local();
    if (q === "audio") {
      await this.videoSender?.replaceTrack(null);
      if (this.inCall) await this.serial(() => this.closePulled(["camera"]));
    } else {
      const cam = stream?.getVideoTracks()[0] ?? null;
      if (cam) {
        await cam.applyConstraints(videoConstraints(q)).catch(() => {});
        await this.videoSender?.replaceTrack(cam);
      }
      await this.applySendQuality();
      if (prev === "audio" && this.inCall && this.pulled) await this.pull(this.pulled.peerSession, ["camera"]);
    }
    void this.announce();
  }

  /** After the camera track changes (e.g. turned back on). */
  async replaceCamera(track: MediaStreamTrack | null) {
    await this.videoSender?.replaceTrack(this.quality === "audio" ? null : track);
    await this.applySendQuality();
  }

  // --- Connection ---------------------------------------------------------------------------------

  private extra: Record<string, unknown> = {};

  private async announce() {
    await this.channel
      ?.track({ name: this.me.name, sessionId: this.sessionId, quality: this.quality, sharing: this.sharing, role: this.options.role, ...this.extra })
      .catch(() => {});
  }

  private async connect() {
    const stream = this.local();
    if (!stream) throw new Error("Camera and microphone aren't ready.");
    const { iceServers } = await api<{ iceServers: RTCIceServer[] }>({ action: "ice" });
    const pc = new RTCPeerConnection({ iceServers, bundlePolicy: "max-bundle" });
    this.pc = pc;
    this.pulled = null;
    this.clearRemote();

    pc.ontrack = (e) => {
      const mid = e.transceiver?.mid;
      if (mid) this.tracksByMid.set(mid, e.track);
      this.route();
    };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      const s = pc.connectionState;
      if (s === "connected") {
        this.reconnecting = false;
        this.lostSince = null;
        this.events.onStatus("connected");
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
      } else if (s === "disconnected" || s === "failed") {
        this.events.onStatus("reconnecting");
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => void this.reconnect(), s === "failed" ? 0 : RECONNECT_AFTER_MS);
      }
    };

    const { sessionId } = await api<{ sessionId: string }>({ action: "session" });
    this.sessionId = sessionId;
    const mic = stream.getAudioTracks()[0];
    const cam = stream.getVideoTracks()[0];
    const audioT = pc.addTransceiver(mic ?? "audio", { direction: "sendonly", streams: [stream] });
    const videoT = pc.addTransceiver(cam ?? "video", { direction: "sendonly", streams: [stream] });
    this.videoSender = videoT.sender;
    await pc.setLocalDescription(await pc.createOffer());
    const res = await api<TracksResponse>({
      action: "tracks",
      sessionId,
      body: {
        sessionDescription: pc.localDescription,
        tracks: [
          { location: "local", mid: audioT.mid, trackName: "mic" },
          { location: "local", mid: videoT.mid, trackName: "camera" },
        ],
      },
    });
    if (!res.sessionDescription) throw new Error(res.errorDescription || "Couldn't publish your camera and mic.");
    await pc.setRemoteDescription(res.sessionDescription);
    if (this.quality === "audio") await videoT.sender.replaceTrack(null);
    await this.applySendQuality();
    await this.announce();
  }

  private teardown() {
    if (this.pc) {
      this.bytesBase += this.lastBytes;
      this.lastBytes = 0;
      this.statsPrev = null;
      this.pc.ontrack = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
    }
    this.pc = null;
    this.sessionId = null;
    this.videoSender = null;
    this.pulled = null;
    this.screenSender = null;
    this.screenMid = null;
    this.tracksByMid.clear();
    this.queue = Promise.resolve();
  }

  private async reconnect() {
    if (!this.inCall || this.reconnecting) return;
    this.reconnecting = true;
    this.lostSince ??= Date.now();
    this.events.onStatus("reconnecting");
    for (let attempt = 0; this.inCall; attempt++) {
      // After 2 minutes, stop and let the person tap Rejoin (no need to find the link again).
      if (Date.now() - (this.lostSince ?? Date.now()) > GIVE_UP_AFTER_MS) {
        this.reconnecting = false;
        this.teardown();
        this.events.onStatus("lost");
        return;
      }
      try {
        this.teardown();
        await this.connect();
        this.reconnecting = false;
        this.lostSince = null;
        this.settledAt = Date.now() + SETTLE_MS;
        this.syncPeers();
        return;
      } catch {
        await new Promise((r) => setTimeout(r, Math.min(2_000 * (attempt + 1), 10_000)));
      }
    }
    this.reconnecting = false;
  }

  private onOnline() {
    if (this.inCall && this.pc?.connectionState !== "connected") void this.reconnect();
  }

  private async applySendQuality() {
    const sender = this.videoSender;
    if (!sender || this.quality === "audio") return;
    const params = sender.getParameters();
    if (!params.encodings?.length) params.encodings = [{}];
    params.encodings[0].maxBitrate = QUALITY[this.quality].kbps * 1000;
    params.encodings[0].maxFramerate = QUALITY[this.quality].fps;
    await sender.setParameters(params).catch(() => {});
  }

  // --- The other person -----------------------------------------------------------------------

  private serial<T>(fn: () => Promise<T>) {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => {});
    return next;
  }

  private clearRemote() {
    this.remote.getTracks().forEach((t) => this.remote.removeTrack(t));
    if (this.screen.getTracks().length) {
      this.screen.getTracks().forEach((t) => this.screen.removeTrack(t));
      this.events.onScreenStream?.(null);
    }
  }

  /** Sorts incoming tracks into the camera/mic stream and the screen stream by their pulled names. */
  private route() {
    const p = this.pulled;
    if (!p) return;
    const want = (name: string) => (p.mids[name] ? this.tracksByMid.get(p.mids[name]) : undefined);
    const place = (stream: MediaStream, tracks: (MediaStreamTrack | undefined)[]) => {
      const keep = tracks.filter((t): t is MediaStreamTrack => Boolean(t && t.readyState === "live"));
      let changed = false;
      stream.getTracks().forEach((t) => {
        if (!keep.includes(t)) {
          stream.removeTrack(t);
          changed = true;
        }
      });
      keep.forEach((t) => {
        if (!stream.getTracks().includes(t)) {
          stream.addTrack(t);
          changed = true;
        }
      });
      return changed;
    };
    if (place(this.remote, [want("mic"), want("camera")])) this.events.onRemoteStream(this.remote);
    if (place(this.screen, [want("screen")])) this.events.onScreenStream?.(this.screen.getTracks().length ? this.screen : null);
  }

  private async closePulled(names?: string[]) {
    const p = this.pulled;
    if (!p || !this.sessionId) return;
    const which = names ?? Object.keys(p.mids);
    const mids = which.map((n) => p.mids[n]).filter(Boolean);
    which.forEach((n) => delete p.mids[n]);
    mids.forEach((m) => this.tracksByMid.delete(m));
    this.route();
    if (mids.length) await api({ action: "close", sessionId: this.sessionId, body: { tracks: mids.map((mid) => ({ mid })) } }).catch(() => {});
  }

  private pull(peerSession: string, names: string[], attempt = 0): Promise<void> {
    return this.serial(async () => {
      const pc = this.pc;
      if (!pc || !this.sessionId || !names.length) return;
      const res = await api<TracksResponse>({
        action: "tracks",
        sessionId: this.sessionId,
        body: { tracks: names.map((trackName) => ({ location: "remote", sessionId: peerSession, trackName })) },
      });
      if (res.requiresImmediateRenegotiation && res.sessionDescription) {
        await pc.setRemoteDescription(res.sessionDescription);
        await pc.setLocalDescription(await pc.createAnswer());
        await api({ action: "renegotiate", sessionId: this.sessionId, sessionDescription: pc.localDescription });
      }
      if (!this.pulled || this.pulled.peerSession !== peerSession) this.pulled = { peerSession, mids: {} };
      const failed: string[] = [];
      for (const t of res.tracks ?? []) {
        if (t.errorCode || !t.mid || !t.trackName) failed.push(t.trackName ?? "");
        else this.pulled.mids[t.trackName] = t.mid;
      }
      this.route();
      // The other person may still be publishing: try again shortly.
      if (failed.filter(Boolean).length && attempt < 5) setTimeout(() => void this.pull(peerSession, failed.filter(Boolean), attempt + 1), 2_000);
    }).catch((e) => {
      if (attempt < 5) setTimeout(() => void this.pull(peerSession, names, attempt + 1), 2_000);
      else this.events.onError(e instanceof Error ? e.message : "Couldn't connect to the other person.");
    });
  }

  private syncPeers() {
    const ch = this.channel;
    if (!ch || !this.inCall) return;
    const state = ch.presenceState<{ name: string; sessionId: string | null; sharing?: boolean; role?: string }>();
    const others: Peer[] = Object.entries(state)
      .filter(([key]) => key !== this.presenceKey)
      .flatMap(([key, metas]) => {
        const m = metas[metas.length - 1];
        return m?.sessionId ? [{ key, name: m.name, sessionId: m.sessionId, sharing: Boolean(m.sharing), role: m.role }] : [];
      });
    const other = others[0] ?? null; // one-to-one
    this.events.onPeer(other);
    const current = this.pulled?.peerSession;
    if (!other) {
      if (current) void this.serial(() => this.closePulled()).then(() => (this.pulled = null));
      return;
    }
    if (other.sessionId !== current) {
      // New person, or they reconnected with a new session: drop old tracks, pull the new ones.
      this.peerSharing = other.sharing;
      void this.serial(() => this.closePulled()).then(() => {
        this.pulled = { peerSession: other.sessionId, mids: {} };
        this.clearRemote();
        const names = this.quality === "audio" || this.videoPaused ? ["mic"] : ["mic", "camera"];
        return this.pull(other.sessionId, other.sharing ? [...names, "screen"] : names);
      });
    } else if (other.sharing !== this.peerSharing) {
      // They started or stopped sharing their screen.
      this.peerSharing = other.sharing;
      if (other.sharing) void this.pull(other.sessionId, ["screen"]);
      else void this.serial(() => this.closePulled(["screen"]));
    }
  }

  private setHealth(h: Health, paused: boolean) {
    if (h === this.health && paused === this.videoPaused) return;
    this.health = h;
    this.videoPaused = paused;
    this.events.onHealth?.(h, paused);
  }

  /** Auto quality: when the connection can't carry video, drop the incoming video first and keep the voice. */
  private autoQuality(lossPct: number, rttMs: number | null) {
    if (!this.options.autoQuality || this.quality === "audio" || Date.now() < this.settledAt) return;
    const bad = lossPct > 15 || (rttMs ?? 0) > 1000;
    const good = lossPct < 3 && (rttMs ?? 0) < 400;
    this.bad = bad ? this.bad + 1 : 0;
    this.good = good ? this.good + 1 : 0;
    if (!this.videoPaused && this.bad >= BAD_READINGS) {
      this.setHealth("weak", true);
      if (this.pulled?.mids.camera) void this.serial(() => this.closePulled(["camera"]));
    } else if (this.videoPaused && this.good >= GOOD_READINGS) {
      void this.resumeVideo();
    } else if (!this.videoPaused) {
      this.setHealth(lossPct > 8 || (rttMs ?? 0) > 600 ? "weak" : "good", false);
    }
  }

  // --- Stats ----------------------------------------------------------------------------------

  private startStats() {
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.statsTimer = setInterval(() => void this.readStats(), STATS_EVERY_MS);
  }

  private async readStats() {
    const pc = this.pc;
    if (!pc) return;
    const report = await pc.getStats();
    let pairId = "";
    report.forEach((s) => {
      if (s.type === "transport" && s.selectedCandidatePairId) pairId = s.selectedCandidatePairId;
    });
    let rtt: number | null = null;
    let inB = 0;
    let outB = 0;
    let lost = 0;
    let recv = 0;
    let sentRes = "–";
    let sentFps: number | null = null;
    let recvRes = "–";
    let recvFps: number | null = null;
    report.forEach((s) => {
      if (s.type === "candidate-pair" && (s.id === pairId || (!pairId && s.nominated && s.state === "succeeded"))) {
        if (typeof s.currentRoundTripTime === "number") rtt = Math.round(s.currentRoundTripTime * 1000);
        inB += s.bytesReceived ?? 0;
        outB += s.bytesSent ?? 0;
      }
      if (s.type === "outbound-rtp" && s.kind === "video" && s.frameWidth) {
        sentRes = `${s.frameWidth}×${s.frameHeight}`;
        sentFps = Math.round(s.framesPerSecond ?? 0);
      }
      if (s.type === "inbound-rtp") {
        lost += Math.max(0, s.packetsLost ?? 0);
        recv += s.packetsReceived ?? 0;
        if (s.kind === "video" && s.frameWidth) {
          recvRes = `${s.frameWidth}×${s.frameHeight}`;
          recvFps = Math.round(s.framesPerSecond ?? 0);
        }
      }
    });
    const now = performance.now();
    const prev = this.statsPrev;
    this.statsPrev = { t: now, inB, outB, lost, recv };
    this.lastBytes = inB + outB;
    if (!prev) return;
    const secs = (now - prev.t) / 1000;
    const dLost = Math.max(0, lost - prev.lost);
    const dRecv = Math.max(0, recv - prev.recv);
    const lossPctNow = dLost + dRecv > 0 ? Math.round((dLost / (dLost + dRecv)) * 1000) / 10 : 0;
    this.autoQuality(lossPctNow, rtt);
    this.events.onStats({
      sentRes: this.quality === "audio" ? "audio only" : sentRes,
      sentFps: this.quality === "audio" ? null : sentFps,
      recvRes,
      recvFps,
      kbpsIn: Math.max(0, Math.round(((inB - prev.inB) * 8) / 1000 / secs)),
      kbpsOut: Math.max(0, Math.round(((outB - prev.outB) * 8) / 1000 / secs)),
      lossPct: dLost + dRecv > 0 ? Math.round((dLost / (dLost + dRecv)) * 1000) / 10 : 0,
      rttMs: rtt,
      mbTotal: Math.round(((this.bytesBase + inB + outB) / 1_000_000) * 10) / 10,
    });
  }
}
