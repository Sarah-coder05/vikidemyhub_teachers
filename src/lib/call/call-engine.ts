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

export type Peer = { key: string; name: string; sessionId: string };
export type CallStatus = "idle" | "joining" | "connected" | "reconnecting";

type TracksResponse = {
  requiresImmediateRenegotiation?: boolean;
  sessionDescription?: RTCSessionDescriptionInit;
  tracks?: { trackName?: string; mid?: string; errorCode?: string; errorDescription?: string }[];
  errorDescription?: string;
};

const RECONNECT_AFTER_MS = 6_000;
const STATS_EVERY_MS = 2_000;

async function api<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/realtime", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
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
};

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
  quality: Quality = "normal";

  constructor(
    private supabase: SupabaseClient,
    private channelName: string,
    private me: { name: string },
    private local: () => MediaStream | null,
    private events: CallEvents,
  ) {
    this.onOnline = this.onOnline.bind(this);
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
    this.inCall = true;
    try {
      await this.connect();
    } catch (e) {
      await this.leave();
      throw e;
    }
    if (quality === "audio") await this.videoSender?.replaceTrack(null);
    window.addEventListener("online", this.onOnline);
    this.bytesBase = 0;
    this.startStats();
    this.events.onStatus("connected");
    this.syncPeers();
  }

  async leave() {
    this.inCall = false;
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
    await this.channel?.track({ name: this.me.name, sessionId: this.sessionId, quality: this.quality, ...this.extra }).catch(() => {});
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
      this.remote.getTracks().forEach((t) => t.kind === e.track.kind && this.remote.removeTrack(t));
      this.remote.addTrack(e.track);
      this.events.onRemoteStream(this.remote);
    };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      const s = pc.connectionState;
      if (s === "connected") {
        this.reconnecting = false;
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
    this.queue = Promise.resolve();
  }

  private async reconnect() {
    if (!this.inCall || this.reconnecting) return;
    this.reconnecting = true;
    this.events.onStatus("reconnecting");
    for (let attempt = 0; this.inCall; attempt++) {
      try {
        this.teardown();
        await this.connect();
        this.reconnecting = false;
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
  }

  private async closePulled(names?: string[]) {
    const p = this.pulled;
    if (!p || !this.sessionId) return;
    const which = names ?? Object.keys(p.mids);
    const mids = which.map((n) => p.mids[n]).filter(Boolean);
    which.forEach((n) => delete p.mids[n]);
    const kinds: string[] = which.map((n) => (n === "mic" ? "audio" : "video"));
    this.remote.getTracks().forEach((t) => kinds.includes(t.kind) && this.remote.removeTrack(t));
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
    const state = ch.presenceState<{ name: string; sessionId: string | null }>();
    const others: Peer[] = Object.entries(state)
      .filter(([key]) => key !== this.presenceKey)
      .flatMap(([key, metas]) => {
        const m = metas[metas.length - 1];
        return m?.sessionId ? [{ key, name: m.name, sessionId: m.sessionId }] : [];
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
      void this.serial(() => this.closePulled()).then(() => {
        this.pulled = { peerSession: other.sessionId, mids: {} };
        this.clearRemote();
        return this.pull(other.sessionId, this.quality === "audio" ? ["mic"] : ["mic", "camera"]);
      });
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
