"use client";

import { useEffect, useRef, useState } from "react";
import { CallEngine, QUALITY_LABEL, videoConstraints, type CallStats, type CallStatus, type Peer, type Quality } from "@/lib/call/call-engine";
import { createClient } from "@/lib/supabase/client";
import { ButtonSpinner, LogoLoader } from "@/components/loading";

const SAVE_EVERY_MS = 10_000;

export function TestRoom({ room, userId, name }: { room: string; userId: string; name: string }) {
  const [network, setNetwork] = useState("");
  const [quality, setQuality] = useState<Quality>("normal");
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [status, setStatus] = useState<CallStatus>("idle");
  const [peer, setPeer] = useState<Peer | null>(null);
  const [stats, setStats] = useState<CallStats | null>(null);
  const [error, setError] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [needsTap, setNeedsTap] = useState(false);

  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const engine = useRef<CallEngine | null>(null);
  const latest = useRef<{ stats: CallStats | null; network: string; quality: Quality }>({ stats: null, network: "", quality: "normal" });

  const inCall = status !== "idle" && status !== "joining";

  // Camera + mic preview, and the call engine (created once).
  useEffect(() => {
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: videoConstraints("normal"),
      })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        if (localVideo.current) localVideo.current.srcObject = s;
      })
      .catch((e) =>
        setMediaError(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Please allow the camera and microphone in your browser settings, then reload."
            : "We couldn't start your camera or microphone.",
        ),
      );

    engine.current = new CallEngine(createClient(), `test-room:${room}`, { name }, () => stream.current, {
      onStatus: setStatus,
      onPeer: setPeer,
      onStats: (s) => {
        latest.current.stats = s;
        setStats(s);
      },
      onError: setError,
      onRemoteStream: (s) => {
        const v = remoteVideo.current;
        if (!v) return;
        if (v.srcObject !== s) v.srcObject = s;
        v.play().then(
          () => setNeedsTap(false),
          () => setNeedsTap(true),
        );
      },
    });
    return () => {
      cancelled = true;
      void engine.current?.leave();
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, [room, name]);

  // Save a stats row every 10 seconds while in the call.
  useEffect(() => {
    if (!inCall) return;
    const supabase = createClient();
    const t = setInterval(() => {
      const { stats: s, network: n, quality: q } = latest.current;
      if (!s) return;
      void supabase.from("test_call_stats").insert({
        room,
        user_id: userId,
        network: n.trim().slice(0, 60) || null,
        quality: q,
        rtt_ms: s.rttMs,
        loss_pct: s.lossPct,
        kbps_in: s.kbpsIn,
        kbps_out: s.kbpsOut,
        mb_total: s.mbTotal,
      }).then(({ error: e }) => {
        if (e) console.warn("Saving call stats failed:", e.message);
      });
    }, SAVE_EVERY_MS);
    return () => clearInterval(t);
  }, [inCall, room, userId]);

  async function join() {
    setError("");
    latest.current.network = network;
    try {
      await engine.current?.join(quality, { network });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't join.");
    }
  }

  async function leave() {
    await engine.current?.leave();
    setStats(null);
  }

  function toggleMic() {
    const next = !micOn;
    stream.current?.getAudioTracks().forEach((t) => (t.enabled = next));
    setMicOn(next);
  }

  function toggleCam() {
    const next = !camOn;
    stream.current?.getVideoTracks().forEach((t) => (t.enabled = next));
    setCamOn(next);
  }

  async function changeQuality(q: Quality) {
    if (q === quality) return;
    setQuality(q);
    latest.current.quality = q;
    const s = stream.current;
    if (q === "audio") {
      // Turn the camera off completely to save data and battery.
      s?.getVideoTracks().forEach((t) => {
        t.stop();
        s.removeTrack(t);
      });
    } else if (s && !s.getVideoTracks().length) {
      const v = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(q) }).catch(() => null);
      const cam = v?.getVideoTracks()[0];
      if (cam) {
        cam.enabled = camOn;
        s.addTrack(cam);
        if (localVideo.current) localVideo.current.srcObject = s;
        await engine.current?.replaceCamera(cam);
      }
    }
    await engine.current?.setQuality(q);
  }

  const btn = "min-h-11 cursor-pointer rounded-[12px] border px-4 text-[15px] font-semibold";
  const toggleCls = (on: boolean) => `${btn} ${on ? "border-white/30 bg-white/10 text-white" : "border-[#F04438] bg-[#F04438] text-white"}`;
  const statusText =
    status === "reconnecting" ? "Reconnecting…" : status === "joining" ? "Joining…" : peer ? `Connected with ${peer.name}` : "Waiting for the other person…";

  return (
    <main className="box-border flex min-h-screen flex-col gap-4 bg-ink px-4 py-4 text-white sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="m-0 text-[13px] font-semibold tracking-[0.06em] text-sky-light uppercase">Call test room</p>
          <h1 className="m-0 text-xl font-semibold">{room}</h1>
        </div>
        {status !== "idle" && (
          <p
            role="status"
            className={`m-0 rounded-full px-3 py-1 text-sm font-semibold ${
              status === "reconnecting" ? "bg-[#F79009]/20 text-[#FEC84B]" : "bg-[#12B76A]/20 text-[#6CE9A6]"
            }`}
          >
            {statusText}
          </p>
        )}
      </header>

      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-black sm:aspect-video">
        <video ref={remoteVideo} playsInline autoPlay className={`size-full object-cover ${inCall && peer ? "" : "hidden"}`} />
        {inCall && !peer && (
          <p className="absolute inset-0 m-0 flex items-center justify-center p-6 text-center text-[15px] text-on-dark">
            Waiting for the other person. Open this same link on the second phone and tap Join.
          </p>
        )}
        {(status === "joining" || status === "reconnecting") && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-ink/85">
            <LogoLoader tone="dark" status={status === "joining" ? "Connecting to your class…" : "Reconnecting to your class…"} />
          </div>
        )}
        {needsTap && (
          <button
            type="button"
            onClick={() => remoteVideo.current?.play().then(() => setNeedsTap(false), () => {})}
            className={`${btn} absolute inset-x-6 bottom-6 border-0 bg-sky text-ink`}
          >
            Tap to hear the call
          </button>
        )}
        <video
          ref={localVideo}
          playsInline
          autoPlay
          muted
          aria-label="Your camera"
          className={`-scale-x-100 object-cover ${
            inCall ? "absolute top-3 right-3 aspect-[3/4] w-[28%] max-w-[180px] rounded-xl border-2 border-white/40" : "absolute inset-0 size-full"
          } ${quality === "audio" || !camOn ? "opacity-0" : ""}`}
        />
        {!inCall && quality === "audio" && (
          <p className="absolute inset-0 m-0 flex items-center justify-center text-[15px] text-on-dark">Audio only: your camera is off</p>
        )}
      </div>

      {[mediaError, error].filter(Boolean).map((m) => (
        <p key={m} role="alert" className="m-0 rounded-xl bg-[#F04438]/20 px-4 py-3 text-[15px] text-[#FDA29B]">
          {m}
        </p>
      ))}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={!micOn} onClick={toggleMic} className={toggleCls(micOn)}>
          {micOn ? "Mic on" : "Mic off"}
        </button>
        <button type="button" aria-pressed={!camOn} onClick={toggleCam} disabled={quality === "audio"} className={`${toggleCls(camOn)} disabled:opacity-40`}>
          {camOn ? "Camera on" : "Camera off"}
        </button>
        <div role="group" aria-label="Video quality" className="flex flex-wrap gap-1 rounded-[14px] bg-white/10 p-1">
          {(["normal", "saver", "audio"] as const).map((q) => (
            <button
              key={q}
              type="button"
              aria-pressed={quality === q}
              onClick={() => void changeQuality(q)}
              className={`min-h-11 cursor-pointer rounded-[10px] border-0 px-3 text-sm font-semibold ${quality === q ? "bg-white text-ink" : "bg-transparent text-white"}`}
            >
              {QUALITY_LABEL[q]}
            </button>
          ))}
        </div>
      </div>

      {!inCall ? (
        <div className="flex flex-col gap-3">
          <label htmlFor="network" className="text-sm font-semibold">
            Your network <span className="font-normal text-on-dark">(saved with the call stats)</span>
          </label>
          <input
            id="network"
            value={network}
            onChange={(e) => setNetwork(e.target.value)}
            placeholder="e.g. MTN 4G, Airtel 3G, Wi-Fi"
            maxLength={60}
            className="box-border min-h-12 w-full rounded-[12px] border border-white/30 bg-white/10 px-4 text-base text-white placeholder:text-white/50"
          />
          <button
            type="button"
            onClick={() => void join()}
            disabled={status === "joining" || Boolean(mediaError)}
            aria-busy={status === "joining"}
            className="min-h-[52px] cursor-pointer rounded-[12px] border-0 bg-sky text-base font-semibold text-ink disabled:cursor-wait disabled:opacity-60"
          >
            <ButtonSpinner pending={status === "joining"} pendingLabel="Joining…">
              {error ? "Try again" : "Join"}
            </ButtonSpinner>
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => void leave()} className={`${btn} self-start border-0 bg-[#F04438] text-white`}>
          Leave
        </button>
      )}

      {inCall && (
        <section aria-label="Call stats" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Sending", stats ? `${stats.sentRes}${stats.sentFps != null ? ` · ${stats.sentFps} fps` : ""}` : "…"],
            ["Receiving", stats ? `${stats.recvRes}${stats.recvFps != null && stats.recvRes !== "–" ? ` · ${stats.recvFps} fps` : ""}` : "…"],
            ["Bitrate in / out", stats ? `${stats.kbpsIn} / ${stats.kbpsOut} kbps` : "…"],
            ["Packet loss", stats ? `${stats.lossPct}%` : "…"],
            ["Round trip", stats?.rttMs != null ? `${stats.rttMs} ms` : "…"],
            ["Data used", stats ? `${stats.mbTotal} MB` : "…"],
            ["Quality", QUALITY_LABEL[quality]],
            ["Network", network || "not set"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-white/10 px-3 py-2">
              <p className="m-0 text-xs text-on-dark">{label}</p>
              <p className="m-0 text-[15px] font-semibold tabular-nums">{value}</p>
            </div>
          ))}
          <p className="col-span-full m-0 text-xs text-on-dark">Updated every 2 seconds. A row is saved every 10 seconds.</p>
        </section>
      )}
    </main>
  );
}
