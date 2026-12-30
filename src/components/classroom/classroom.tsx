"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { HangUpIcon, MicIcon, ScreenIcon, VideoIcon } from "@/components/icons";
import { ButtonSpinner, LogoLoader } from "@/components/loading";
import { learnerTheme } from "@/lib/branding";
import { CallEngine, CHAT_IMAGE_MAX, videoConstraints, type CallStatus, type ChatMessage, type Health, type Peer } from "@/lib/call/call-engine";
import type { Classroom as Room } from "@/lib/classroom";
import { classClock, FEEDBACK_TAGS, roomClosesAt, roomOpensAt } from "@/lib/classroom-rules";
import { isRunningLow } from "@/lib/learner-rules";
import { createClient } from "@/lib/supabase/client";
import { REVIEW_MAX_LENGTH, reviewerName } from "@/lib/reviews";
import { sendClassFeedback } from "./actions";

type Links = { dashboard: string; book: string; buy: string | null; terms: string };
type Phase = "lobby" | "in" | "done";
type Facing = "user" | "environment";

/** Computers can share their screen from the browser; phones and tablets (iPad, Android) can't. */
const browserCanShareScreen = () => typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";

/** A photo or screenshot made small enough for the class chat, as a JPEG data URL. */
async function photoForChat(file: File): Promise<string> {
  const src = URL.createObjectURL(file);
  try {
    const img = new window.Image();
    img.src = src;
    await img.decode();
    let side = 1600;
    let quality = 0.8;
    for (;;) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length <= CHAT_IMAGE_MAX) return url;
      if (side <= 500) throw new Error("too big");
      if (quality > 0.55) quality -= 0.15;
      else side = Math.round(side * 0.75);
    }
  } finally {
    URL.revokeObjectURL(src);
  }
}

const timeFmt = (iso: string | Date, zone: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: zone }).format(new Date(iso)).replace(/\s?([ap])m/i, (_, a) => ` ${a.toUpperCase()}M`);

/** The live class: waiting room → in class → finished. One-to-one, teacher and learner. */
export function Classroom({ room, zone, nextClass, links }: { room: Room; zone: string; nextClass: string | null; links: Links }) {
  const teacher = room.role === "teacher";
  const other = teacher ? { name: room.student.fullName || room.student.firstName, first: room.student.firstName, photo: null } : { name: room.teacher.fullName, first: room.teacher.firstName, photo: room.teacher.photoUrl };
  const title = `${room.subject} with ${other.name}`;
  const when = `${new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: zone }).format(new Date(room.startsAt))} · ${timeFmt(room.startsAt, zone)} – ${timeFmt(room.endsAt, zone)}`;

  const [phase, setPhase] = useState<Phase>("lobby");
  const [status, setStatus] = useState<CallStatus>("idle");
  const [peer, setPeer] = useState<Peer | null>(null);
  const [peerSeen, setPeerSeen] = useState(false);
  const [droppedAt, setDroppedAt] = useState<Date | null>(null);
  const [health, setHealth] = useState<{ h: Health; paused: boolean }>({ h: "good", paused: false });
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [saveData, setSaveData] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [canShare, setCanShare] = useState(browserCanShareScreen);
  /** Which camera is on: the front one, or the back one for "Show my work" (phones and tablets). */
  const [facing, setFacing] = useState<Facing>("user");
  const [joinedAt, setJoinedAt] = useState<number | null>(null);
  const [minutes, setMinutes] = useState(0);
  const [needsTap, setNeedsTap] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [camId, setCamId] = useState("");
  const [micId, setMicId] = useState("");
  const [speakerId, setSpeakerId] = useState("");
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [peerInLobby, setPeerInLobby] = useState(false);
  /** Whether the waiting room's look at the room is live yet (until then we don't say who's there). */
  const [lobbyLive, setLobbyLive] = useState(false);
  /** Bumped after a failed join, so the waiting room starts watching the room again. */
  const [lobbyTry, setLobbyTry] = useState(0);
  /** Set when leaving before the class time is up: show "You left the class" with Rejoin instead of "Class ended". */
  const [canRejoin, setCanRejoin] = useState(false);

  const stream = useRef<MediaStream | null>(null);
  const engine = useRef<CallEngine | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const chatOpenRef = useRef(false);
  /** The waiting room's look-only view of the room; let go of it before joining (same channel). */
  const lobbyWatch = useRef<(() => Promise<unknown>) | null>(null);
  const micOnRef = useRef(true);
  const camOnRef = useRef(true);

  // Camera + mic (and again whenever a different camera or mic is picked).
  const startMedia = useCallback(async (cam?: string, mic?: string) => {
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(mic ? { deviceId: { exact: mic } } : {}) },
        video: { ...videoConstraints("normal"), ...(cam ? { deviceId: { exact: cam } } : {}) },
      });
      const old = stream.current;
      next.getAudioTracks().forEach((t) => (t.enabled = micOnRef.current));
      next.getVideoTracks().forEach((t) => (t.enabled = camOnRef.current));
      stream.current = next;
      setLocalStream(next);
      await engine.current?.replaceCamera(next.getVideoTracks()[0] ?? null);
      old?.getTracks().forEach((t) => t.stop());
      setMediaError("");
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list);
      setCamId(next.getVideoTracks()[0]?.getSettings().deviceId ?? "");
      setFacing(next.getVideoTracks()[0]?.getSettings().facingMode === "environment" ? "environment" : "user");
      setMicId(next.getAudioTracks()[0]?.getSettings().deviceId ?? "");
    } catch (e) {
      setMediaError(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Please allow the camera and microphone in your browser (the icon in the address bar), then reload."
          : "We couldn't start your camera or microphone. Close other apps using them, or try Chrome.",
      );
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(() => void startMedia(), 0);
    const supabase = createClient();
    engine.current = new CallEngine(
      supabase,
      `class:${room.bookingId}`,
      { name: room.myName },
      () => stream.current,
      {
        onStatus: setStatus,
        onPeer: (p) => {
          setPeer(p);
          if (p) {
            setPeerSeen(true);
            setDroppedAt(null);
          } else setDroppedAt((d) => d ?? new Date());
        },
        onRemoteStream: (s) => setRemoteStream(new MediaStream(s.getTracks())),
        onScreenStream: (s) => setScreen(s ? new MediaStream(s.getTracks()) : null),
        onStats: () => {},
        onError: setError,
        onHealth: (h, paused) => setHealth({ h, paused }),
        onChat: (m) => {
          setChat((c) => [...c, m]);
          if (!m.mine && !chatOpenRef.current) setUnread((u) => u + 1);
        },
      },
      { bookingId: room.bookingId, role: room.role, autoQuality: true },
    );
    return () => {
      clearTimeout(first);
      void engine.current?.leave();
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, [room.bookingId, room.myName, room.role, startMedia]);

  // Waiting room: is the other person already in? (Watched without joining.)
  useEffect(() => {
    if (phase !== "lobby") return;
    const supabase = createClient();
    const ch = supabase.channel(`class:${room.bookingId}`);
    ch.on("presence", { event: "sync" }, () => setPeerInLobby(Object.keys(ch.presenceState()).length > 0)).subscribe((s) => {
      if (s === "SUBSCRIBED") setLobbyLive(true);
      else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") setLobbyLive(false);
    });
    const stop = () => supabase.removeChannel(ch);
    lobbyWatch.current = stop;
    return () => {
      if (lobbyWatch.current === stop) lobbyWatch.current = null;
      setLobbyLive(false);
      void stop();
    };
  }, [phase, room.bookingId, lobbyTry]);

  useEffect(() => {
    if (!canRejoin) return;
    const t = setTimeout(() => setCanRejoin(false), Math.max(0, new Date(room.endsAt).getTime() - Date.now()));
    return () => clearTimeout(t);
  }, [canRejoin, room.endsAt]);

  // Minutes in class (for "Class ended · 56 minutes").
  useEffect(() => {
    if (!joinedAt) return;
    const t = setInterval(() => setMinutes(Math.round((Date.now() - joinedAt) / 60_000)), 15_000);
    return () => clearInterval(t);
  }, [joinedAt]);

  async function join() {
    setError("");
    try {
      await lobbyWatch.current?.();
      lobbyWatch.current = null;
      await engine.current?.join(saveData ? "saver" : "normal");
      setJoinedAt((j) => j ?? Date.now());
      setPhase("in");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't join the class. Please try again.");
      setLobbyTry((n) => n + 1);
    }
  }

  async function leave() {
    setCanRejoin(Date.now() < new Date(room.endsAt).getTime());
    if (joinedAt) setMinutes(Math.max(1, Math.round((Date.now() - joinedAt) / 60_000)));
    await engine.current?.stopScreenShare();
    await engine.current?.leave();
    setSharing(false);
    stream.current?.getTracks().forEach((t) => t.stop());
    setPhase("done");
  }

  /** After Leave/End class, while the room is still open: back to the waiting room, camera and mic restarted. */
  function rejoinAfterLeaving() {
    setError("");
    setPeer(null);
    setScreen(null);
    setRemoteStream(null);
    void startMedia(camId || undefined, micId || undefined);
    setPhase("lobby");
  }

  function toggleMic() {
    const next = !micOn;
    micOnRef.current = next;
    stream.current?.getAudioTracks().forEach((t) => (t.enabled = next));
    setMicOn(next);
  }

  function toggleCam() {
    const next = !camOn;
    camOnRef.current = next;
    stream.current?.getVideoTracks().forEach((t) => (t.enabled = next));
    setCamOn(next);
  }

  async function toggleSaveData() {
    const next = !saveData;
    setSaveData(next);
    if (phase === "in") await engine.current?.setQuality(next ? "saver" : "normal");
  }

  /** "Show my work": swap to the back camera so the other person sees the page, and back again. */
  async function toggleWorkCamera() {
    const want: Facing = facing === "environment" ? "user" : "environment";
    const old = stream.current;
    // Phones and tablets often can't open two cameras at once, so the old one stops first.
    old?.getVideoTracks().forEach((t) => t.stop());
    const constraints = (f: MediaTrackConstraints["facingMode"]) => ({ video: { ...videoConstraints(saveData ? "saver" : "normal"), facingMode: f } });
    try {
      const got = await navigator.mediaDevices.getUserMedia(constraints({ exact: want })).catch(() => navigator.mediaDevices.getUserMedia(constraints(want)));
      const track = got.getVideoTracks()[0];
      if (!track) throw new Error("no camera");
      camOnRef.current = true;
      setCamOn(true);
      track.enabled = true;
      const next = new MediaStream([...(old?.getAudioTracks() ?? []), track]);
      stream.current = next;
      setLocalStream(next);
      await engine.current?.replaceCamera(track);
      setFacing(track.getSettings().facingMode === "environment" ? "environment" : want);
      setCamId(track.getSettings().deviceId ?? "");
    } catch {
      setError(want === "environment" ? "Couldn't switch to the back camera." : "Couldn't switch back to the front camera.");
      await startMedia(undefined, micId || undefined);
    }
  }

  async function toggleShare() {
    const e = engine.current;
    if (!e) return;
    if (e.isSharing) {
      await e.stopScreenShare();
      setSharing(false);
      return;
    }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 10, max: 15 } }, audio: false });
      const track = s.getVideoTracks()[0];
      track.addEventListener("ended", () => setSharing(false));
      await e.startScreenShare(track);
      setSharing(true);
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotAllowedError") return;
      if (err instanceof TypeError || (err instanceof DOMException && err.name === "NotSupportedError")) {
        setCanShare(false);
        setError("This device can't share its screen. Use Show my work, or send a screenshot in the chat.");
        return;
      }
      setError(err instanceof Error ? err.message : "Couldn't share your screen.");
    }
  }

  const theme = useMemo(() => (teacher ? undefined : learnerTheme(room.teacher.brandColor)), [teacher, room.teacher.brandColor]);

  if (phase === "done") {
    return (
      <div style={theme} className="min-h-screen w-full bg-surface text-ink">
        <TopBar dashboard={links.dashboard} />
        {canRejoin ? (
          <LeftClass title={title} until={timeFmt(room.endsAt, zone)} rejoin={rejoinAfterLeaving} dashboard={links.dashboard} teacher={teacher} />
        ) : teacher ? (
          <TeacherFinished room={room} title={title} minutes={minutes} links={links} />
        ) : (
          <LearnerFinished room={room} title={title} minutes={minutes} links={links} zone={zone} nextClass={nextClass} />
        )}
      </div>
    );
  }

  if (phase === "lobby") {
    return (
      <div style={theme} className="min-h-screen w-full bg-surface text-ink">
        <TopBar dashboard={links.dashboard} />
        <Lobby
          room={room}
          zone={zone}
          title={title}
          when={when}
          other={other}
          localStream={localStream}
          mediaError={mediaError}
          error={error}
          micOn={micOn}
          camOn={camOn}
          toggleMic={toggleMic}
          toggleCam={toggleCam}
          saveData={saveData}
          toggleSaveData={toggleSaveData}
          joining={status === "joining"}
          join={join}
          devices={devices}
          camId={camId}
          micId={micId}
          speakerId={speakerId}
          setCam={(id) => void startMedia(id, micId)}
          setMic={(id) => void startMedia(camId, id)}
          setSpeaker={setSpeakerId}
          peerIn={peerInLobby}
          peerKnown={lobbyLive}
          links={links}
        />
      </div>
    );
  }

  return (
    <InClass
      room={room}
      zone={zone}
      title={title}
      when={when}
      other={other}
      status={status}
      peer={peer}
      peerSeen={peerSeen}
      droppedAt={droppedAt}
      health={health}
      remoteStream={remoteStream}
      screen={screen}
      localStream={localStream}
      micOn={micOn}
      camOn={camOn}
      saveData={saveData}
      sharing={sharing}
      speakerId={speakerId}
      needsTap={needsTap}
      setNeedsTap={setNeedsTap}
      toggleMic={toggleMic}
      toggleCam={toggleCam}
      toggleSaveData={toggleSaveData}
      toggleShare={toggleShare}
      canShare={canShare}
      facing={facing}
      toggleWorkCamera={() => void toggleWorkCamera()}
      leave={leave}
      rejoin={() => void engine.current?.rejoin().catch((e) => setError(e instanceof Error ? e.message : "Couldn't rejoin."))}
      resumeVideo={() => void engine.current?.resumeVideo()}
      chat={chat}
      unread={unread}
      onChatOpen={(open) => {
        chatOpenRef.current = open;
        if (open) setUnread(0);
      }}
      sendChat={(t) => void engine.current?.sendChat(t)}
      sendImage={async (url) => {
        if (!engine.current) throw new Error("You're not in the class yet.");
        await engine.current.sendChatImage(url);
      }}
      error={error}
      theme={theme}
    />
  );
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

function TopBar({ dashboard }: { dashboard: string }) {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-6 py-3 max-sm:px-4">
        <Link href={dashboard} aria-label="Vikidemy Hub, back to your dashboard" className="inline-flex min-h-11 items-center">
          <Image src="/landing/logo.svg" alt="" width={34} height={29} className="h-[29px] w-[34px]" />
        </Link>
        <Link href={dashboard} className="text-[15px] font-semibold text-brand-dark underline underline-offset-2">
          Back to dashboard
        </Link>
      </div>
    </header>
  );
}

/** A <video> that plays a stream (muted for your own camera). */
function StreamVideo({
  stream,
  muted = false,
  mirror = false,
  sinkId,
  className = "",
  label,
  onBlocked,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirror?: boolean;
  sinkId?: string;
  className?: string;
  label: string;
  onBlocked?: (blocked: boolean) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (v.srcObject !== stream) v.srcObject = stream;
    if (stream) v.play().then(() => onBlocked?.(false), () => onBlocked?.(true));
  }, [stream, onBlocked]);
  useEffect(() => {
    const v = ref.current as (HTMLVideoElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (v && sinkId && v.setSinkId) void v.setSinkId(sinkId).catch(() => {});
  }, [sinkId]);
  return <video ref={ref} aria-label={label} playsInline autoPlay muted={muted} className={`${mirror ? "-scale-x-100" : ""} ${className}`} />;
}

function useMicLevel(stream: MediaStream | null) {
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    const track = stream?.getAudioTracks()[0];
    if (!track) return;
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(new MediaStream([track])).connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    let raf = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      const peak = data.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0) / 128;
      setLevel(peak);
      if (peak > 0.12) setHeard(true);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      void ctx.close();
    };
  }, [stream]);
  return { level, heard };
}

function RoundButton({
  label,
  on = true,
  onClick,
  children,
  danger = false,
  active = false,
  badge = 0,
  disabled = false,
}: {
  label: string;
  on?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  danger?: boolean;
  active?: boolean;
  badge?: number;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={danger ? undefined : !on || active}
        aria-label={label}
        className={`relative flex size-[52px] cursor-pointer items-center justify-center rounded-full border-0 text-white disabled:cursor-not-allowed disabled:opacity-50 max-sm:size-12 ${
          !on ? "bg-[#D92D20]" : active ? "bg-brand" : "bg-white/12 hover:bg-white/20"
        }`}
      >
        {children}
        {!on && <span aria-hidden="true" className="absolute h-[2px] w-7 rotate-45 rounded bg-white" />}
        {badge > 0 && (
          <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-[#D92D20] text-[11px] font-bold">{badge}</span>
        )}
      </button>
      <span className="text-xs text-on-dark max-sm:hidden">{label.replace(/^(Turn (on|off) )|( on| off)$/g, "")}</span>
    </div>
  );
}

function LeafIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14z" />
      <path d="M5 19l7-7" />
    </svg>
  );
}
function WorkCameraIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <path d="M9 13.5l2 2 4-4" />
    </svg>
  );
}
function PhotoIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M21 16l-5-5-8 8" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 5h16v11H9l-5 4z" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Waiting room
// ---------------------------------------------------------------------------

function Lobby(props: {
  room: Room;
  zone: string;
  title: string;
  when: string;
  other: { name: string; first: string; photo: string | null };
  localStream: MediaStream | null;
  mediaError: string;
  error: string;
  micOn: boolean;
  camOn: boolean;
  toggleMic: () => void;
  toggleCam: () => void;
  saveData: boolean;
  toggleSaveData: () => void;
  joining: boolean;
  join: () => void;
  devices: MediaDeviceInfo[];
  camId: string;
  micId: string;
  speakerId: string;
  setCam: (id: string) => void;
  setMic: (id: string) => void;
  setSpeaker: (id: string) => void;
  peerIn: boolean;
  /** False until the waiting room can see the room; then we don't guess who's there. */
  peerKnown: boolean;
  links: Links;
}) {
  const { room, zone, other, localStream } = props;
  const { level, heard } = useMicLevel(localStream);
  const [net, setNet] = useState<"checking" | "good" | "ok" | "slow">("checking");
  useEffect(() => {
    // A quick round trip to our own server: a rough guide to whether video will work.
    const t0 = performance.now();
    fetch(`/landing/logo.svg?check=${Date.now()}`, { cache: "no-store" })
      .then(() => {
        const ms = performance.now() - t0;
        setNet(ms < 400 ? "good" : ms < 1200 ? "ok" : "slow");
      })
      .catch(() => setNet("slow"));
  }, []);
  const cams = props.devices.filter((d) => d.kind === "videoinput");
  const mics = props.devices.filter((d) => d.kind === "audioinput");
  const speakers = props.devices.filter((d) => d.kind === "audiooutput");
  const camWorks = Boolean(localStream?.getVideoTracks()[0]?.readyState === "live");
  const select = "box-border min-h-12 w-full rounded-[12px] border border-line-strong bg-white px-3 text-[15px]";
  const ok = "font-semibold text-[#067647]";
  const youName = room.role === "teacher" ? `${room.teacher.firstName} (you)` : `${room.student.isSelf ? room.student.firstName : room.student.firstName} (you)`;

  function testSound() {
    const audio = new Audio(beepWav());
    const a = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    (props.speakerId && a.setSinkId ? a.setSinkId(props.speakerId) : Promise.resolve()).finally(() => void audio.play().catch(() => {}));
  }

  return (
    <main className="mx-auto box-border flex max-w-[1240px] flex-col gap-5 px-6 py-7 max-sm:px-4 max-sm:py-5">
      <div>
        <p className="m-0 text-sm text-muted">Before you join</p>
        <h1 className="mt-1 mb-0 text-[clamp(26px,3.4vw,32px)] font-medium tracking-[-0.02em]">Check your camera and sound</h1>
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          <div className="relative aspect-video overflow-hidden rounded-[24px] bg-ink">
            <StreamVideo stream={localStream} muted mirror label="Your camera" className={`size-full object-cover ${props.camOn && camWorks ? "" : "invisible"}`} />
            {(!props.camOn || !camWorks) && (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-[15px] text-on-dark">
                {props.mediaError || (props.camOn ? "Starting your camera…" : "Your camera is off")}
              </div>
            )}
            <span className="absolute top-4 left-4 rounded-full bg-ink/70 px-3 py-1.5 text-sm font-semibold text-white">{youName}</span>
            <div className="absolute inset-x-0 bottom-4 flex justify-center gap-3">
              <button
                type="button"
                onClick={props.toggleMic}
                aria-pressed={!props.micOn}
                aria-label={props.micOn ? "Turn microphone off" : "Turn microphone on"}
                className={`flex size-[52px] cursor-pointer items-center justify-center rounded-full border-0 ${props.micOn ? "bg-white text-ink" : "bg-[#D92D20] text-white"}`}
              >
                <MicIcon size={22} />
              </button>
              <button
                type="button"
                onClick={props.toggleCam}
                aria-pressed={!props.camOn}
                aria-label={props.camOn ? "Turn camera off" : "Turn camera on"}
                className={`flex size-[52px] cursor-pointer items-center justify-center rounded-full border-0 ${props.camOn ? "bg-white text-ink" : "bg-[#D92D20] text-white"}`}
              >
                <VideoIcon size={22} />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4 rounded-[24px] bg-white p-5 max-[800px]:grid-cols-1">
            <div className="flex flex-col gap-2">
              <label htmlFor="cr-cam" className="text-sm font-semibold">
                Camera
              </label>
              <select id="cr-cam" value={props.camId} onChange={(e) => props.setCam(e.target.value)} className={select}>
                {cams.length === 0 && <option value="">No camera found</option>}
                {cams.map((d, i) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Camera ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="cr-mic" className="text-sm font-semibold">
                Microphone
              </label>
              <select id="cr-mic" value={props.micId} onChange={(e) => props.setMic(e.target.value)} className={select}>
                {mics.length === 0 && <option value="">No microphone found</option>}
                {mics.map((d, i) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Microphone ${i + 1}`}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2.5">
                <div role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)} className="h-2 w-20 flex-none overflow-hidden rounded-full bg-sky-tint">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, level * 160)}%` }} />
                </div>
                <span className="text-[13px] leading-[1.3] text-muted">{heard ? "We can hear you." : "Say something to test."}</span>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="cr-spk" className="text-sm font-semibold">
                Speaker
              </label>
              {speakers.length > 0 ? (
                <select id="cr-spk" value={props.speakerId} onChange={(e) => props.setSpeaker(e.target.value)} className={select}>
                  {speakers.map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Speaker ${i + 1}`}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="m-0 flex min-h-12 items-center text-sm text-muted">Your device&apos;s speaker</p>
              )}
              <button type="button" onClick={testSound} className="inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-full border border-line-strong bg-white px-4 text-sm font-semibold text-ink hover:border-ink">
                Play test sound
              </button>
            </div>
          </div>
        </div>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-3">
          <section className="flex flex-col gap-4 rounded-[24px] bg-white p-6">
            <div className="flex items-center gap-3">
              <Avatar url={other.photo} name={other.name} size={52} />
              <div className="min-w-0">
                <p className="m-0 text-lg leading-[1.25] font-semibold">{props.title}</p>
                <p className="m-0 text-sm text-muted">{props.when}</p>
              </div>
            </div>
            <p role="status" className={`m-0 rounded-xl px-4 py-3 text-[15px] font-semibold ${props.peerIn ? "bg-[#ECFDF3] text-[#067647]" : "bg-surface text-muted"}`}>
              {props.peerIn ? `${other.first} is in the class and waiting for you` : props.peerKnown ? `${other.first} hasn't joined yet` : `Checking if ${other.first} is here…`}
            </p>
            <dl className="m-0 flex flex-col gap-2.5 text-[15px]">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Camera</dt>
                <dd className={`m-0 ${camWorks ? ok : "text-muted"}`}>{camWorks ? "Working" : "Not working"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Microphone</dt>
                <dd className={`m-0 ${heard ? ok : "text-muted"}`}>{heard ? "Hearing you" : "Say something"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Internet</dt>
                <dd className={`m-0 ${net === "good" || net === "ok" ? ok : "text-[#B54708]"}`}>
                  {net === "checking" ? "Checking…" : net === "good" ? "Good for video" : net === "ok" ? "OK for video" : "Slow. Try Save data"}
                </dd>
              </div>
            </dl>
            <label className="flex cursor-pointer items-start gap-3 border-t border-line pt-4">
              <input type="checkbox" role="switch" checked={props.saveData} onChange={props.toggleSaveData} className="mt-1 size-5 flex-none accent-brand" />
              <span>
                <span className="block text-[15px] font-semibold">Save data</span>
                <span className="block text-[13px] text-muted">{props.saveData ? "On. Lower video quality to use less data." : "Off. Video quality adjusts to your connection."}</span>
              </span>
            </label>
            {props.error && (
              <p role="alert" className="m-0 rounded-xl bg-[#FEF3F2] px-4 py-3 text-sm font-medium text-[#B42318]">
                {props.error}
              </p>
            )}
            <button
              type="button"
              onClick={props.join}
              disabled={props.joining || Boolean(props.mediaError)}
              aria-busy={props.joining}
              className="flex min-h-[52px] cursor-pointer items-center justify-center rounded-[12px] border-0 bg-brand text-base font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ButtonSpinner pending={props.joining} pendingLabel="Joining…">
                Join class
              </ButtonSpinner>
            </button>
            <p className="m-0 text-center text-[13px] text-muted">
              The room opened at {timeFmt(roomOpensAt(room.startsAt), zone)} and closes at {timeFmt(roomClosesAt(room.endsAt), zone)}.
            </p>
          </section>
          {room.role === "learner" && (
            <p className="m-0 px-2 text-[13px] leading-[1.55] text-muted">
              Trouble joining? Close other apps using your camera, or try Chrome. Problems with your own internet or device still use the class credit.{" "}
              <Link href={props.links.terms} className="font-semibold text-brand-dark underline">
                Class rules
              </Link>
            </p>
          )}
        </aside>
      </div>
    </main>
  );
}

/** A short beep as a WAV data URL, for "Play test sound". */
function beepWav() {
  const rate = 22050;
  const n = Math.floor(rate * 0.6);
  const buf = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  buf.setUint32(4, 36 + n * 2, true);
  str(8, "WAVEfmt ");
  buf.setUint32(16, 16, true);
  buf.setUint16(20, 1, true);
  buf.setUint16(22, 1, true);
  buf.setUint32(24, rate, true);
  buf.setUint32(28, rate * 2, true);
  buf.setUint16(32, 2, true);
  buf.setUint16(34, 16, true);
  str(36, "data");
  buf.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / 600, (n - i) / 600);
    buf.setInt16(44 + i * 2, Math.sin((2 * Math.PI * 660 * i) / rate) * 9000 * env, true);
  }
  let bin = "";
  new Uint8Array(buf.buffer).forEach((b) => (bin += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

// ---------------------------------------------------------------------------
// In class
// ---------------------------------------------------------------------------

function InClass(props: {
  room: Room;
  zone: string;
  title: string;
  when: string;
  other: { name: string; first: string; photo: string | null };
  status: CallStatus;
  peer: Peer | null;
  peerSeen: boolean;
  droppedAt: Date | null;
  health: { h: Health; paused: boolean };
  remoteStream: MediaStream | null;
  screen: MediaStream | null;
  localStream: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
  saveData: boolean;
  sharing: boolean;
  speakerId: string;
  needsTap: boolean;
  setNeedsTap: (b: boolean) => void;
  toggleMic: () => void;
  toggleCam: () => void;
  toggleSaveData: () => void;
  toggleShare: () => void;
  canShare: boolean;
  facing: Facing;
  toggleWorkCamera: () => void;
  leave: () => void;
  rejoin: () => void;
  resumeVideo: () => void;
  chat: ChatMessage[];
  unread: number;
  onChatOpen: (open: boolean) => void;
  sendChat: (text: string) => void;
  sendImage: (dataUrl: string) => Promise<void>;
  error: string;
  theme: Record<string, string> | undefined;
}) {
  const { room, zone, other, peer, health } = props;
  const teacher = room.role === "teacher";
  const [now, setNow] = useState(() => new Date());
  const [chatOpen, setChatOpen] = useState(teacher);
  const [peerBig, setPeerBig] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => props.onChatOpen(chatOpen), [chatOpen, props]);

  const remoteHasVideo = Boolean(props.remoteStream?.getVideoTracks().some((t) => t.readyState === "live")) && !health.paused;
  const showScreen = Boolean(props.screen) && !peerBig;
  const lost = props.status === "lost";
  const reconnecting = props.status === "reconnecting";
  const ago = props.droppedAt ? Math.max(0, Math.floor((now.getTime() - props.droppedAt.getTime()) / 1000)) : 0;
  const pronounObj = "them";

  const remoteTile = (compact: boolean) => (
    <div className={`relative size-full overflow-hidden bg-[#0B1220] ${compact ? "rounded-[14px] border-2 border-white/30" : "rounded-[20px]"}`}>
      <StreamVideo
        stream={props.remoteStream}
        sinkId={props.speakerId}
        onBlocked={props.setNeedsTap}
        label={`${other.name}'s camera`}
        className={`size-full object-cover ${remoteHasVideo ? "" : "invisible"}`}
      />
      {peer && !remoteHasVideo && compact && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-2 text-center text-white">
          <Avatar url={other.photo} name={other.name} size={44} />
          <p className="m-0 text-xs text-on-dark">{health.paused ? "Video paused" : "Camera off"}</p>
        </div>
      )}
      {peer && !remoteHasVideo && !compact && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
          <Avatar url={other.photo} name={other.name} size={88} />
          <p className="m-0 text-base font-semibold">{health.paused ? `${other.first}'s video is paused` : `${other.first}'s camera is off`}</p>
          {health.paused && <p className="m-0 text-sm text-[#6CE9A6]">You can still hear {pronounObj}</p>}
        </div>
      )}
      {!peer && compact && (
        <div className="absolute inset-0 flex items-center justify-center p-2 text-center text-xs text-on-dark">{other.first} left</div>
      )}
      {!peer && !compact && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
          <Avatar url={other.photo} name={other.name} size={88} />
          {props.peerSeen && props.droppedAt ? (
            <>
              <p className="m-0 text-lg font-semibold">
                {other.first}&apos;s internet dropped at {timeFmt(props.droppedAt, zone)}
              </p>
              <p className="m-0 text-sm text-on-dark">
                Waiting for {pronounObj} to rejoin · {Math.floor(ago / 60)}:{String(ago % 60).padStart(2, "0")}
              </p>
            </>
          ) : (
            <p className="m-0 text-lg font-semibold">Waiting for {other.first} to join…</p>
          )}
          <button type="button" onClick={() => setChatOpen(true)} className="mt-1 min-h-11 cursor-pointer rounded-full border border-white/30 bg-transparent px-4 text-sm font-semibold text-white">
            Message {other.first}
          </button>
        </div>
      )}
      {health.paused && peer && !compact && (
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-3 rounded-xl bg-[#FEF0C7] px-4 py-2.5 text-sm font-semibold text-ink">
          Weak connection
          <button type="button" onClick={props.resumeVideo} className="min-h-9 cursor-pointer rounded-lg border-0 bg-ink px-3 text-sm font-semibold text-white">
            Try video again
          </button>
        </div>
      )}
      {peer && (
        <span className={`absolute rounded-full bg-ink/70 font-semibold text-white ${compact ? "bottom-1.5 left-1.5 px-2 py-0.5 text-xs" : "bottom-3 left-3 px-3 py-1.5 text-sm"}`}>
          {compact ? other.first : other.name}
        </span>
      )}
    </div>
  );

  const selfTile = (
    <div className="relative size-full overflow-hidden rounded-[14px] border-2 border-white/30 bg-[#0B1220]">
      <StreamVideo stream={props.localStream} muted mirror={props.facing === "user"} label="Your camera" className={`size-full object-cover ${props.camOn ? "" : "invisible"}`} />
      {!props.camOn && <div className="absolute inset-0 flex items-center justify-center text-xs text-on-dark">Camera off</div>}
      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-ink/70 px-2 py-0.5 text-xs font-semibold text-white">{props.facing === "environment" ? "Your work" : "You"}</span>
    </div>
  );

  return (
    <div style={props.theme} className="flex h-dvh w-full flex-col bg-[#0E1626] text-white">
      {/* Top bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 max-sm:px-3">
        <div className="flex min-w-0 items-center gap-3">
          <Image src="/landing/logo-on-dark.svg" alt="" width={34} height={29} className="h-[29px] w-[34px] flex-none" />
          <div className="min-w-0">
            <p className="m-0 truncate text-[15px] font-semibold">{props.title}</p>
            <p className="m-0 text-[13px] text-on-dark max-sm:hidden">{props.when}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/8 px-3 py-1.5 text-sm font-semibold tabular-nums">
            <span aria-hidden="true" className="size-2 rounded-full bg-[#F04438]" />
            {classClock(room.startsAt, now)} · ends {timeFmt(room.endsAt, zone)}
          </span>
          <span role="status" className={`inline-flex items-center rounded-full bg-white/8 px-3 py-1.5 text-sm font-semibold max-sm:hidden ${health.h === "good" && !reconnecting ? "text-[#6CE9A6]" : "text-[#FEC84B]"}`}>
            {reconnecting || lost ? "Reconnecting" : health.h === "good" ? "Good connection" : "Weak connection"}
          </span>
        </div>
      </header>

      {/* Stage */}
      <div className="flex min-h-0 flex-1 gap-4 px-5 max-sm:px-3">
        <div className="relative min-w-0 flex-1">
          {showScreen ? (
            <div className="flex size-full flex-col overflow-hidden rounded-[20px] bg-[#16213A]">
              <p className="m-0 flex items-center gap-2 px-4 py-2.5 text-sm font-semibold">
                <ScreenIcon size={18} /> {other.first} is sharing their screen
                {health.paused && (
                  <button type="button" onClick={props.resumeVideo} className="ml-auto min-h-9 cursor-pointer rounded-lg border-0 bg-[#FEF0C7] px-3 text-sm font-semibold text-ink">
                    Weak connection · Try video again
                  </button>
                )}
              </p>
              <div className="relative min-h-0 flex-1 bg-white">
                <StreamVideo stream={props.screen} muted label={`${other.first}'s shared screen`} className="size-full object-contain" />
                <button type="button" onClick={() => setPeerBig(true)} className="absolute bottom-3 left-3 min-h-10 cursor-pointer rounded-full border-0 bg-ink/80 px-4 text-sm font-semibold text-white">
                  Show {other.first} big
                </button>
              </div>
              <div className="absolute top-14 right-3 aspect-video w-[min(240px,28%)]">{remoteTile(true)}</div>
            </div>
          ) : (
            <>
              {remoteTile(false)}
              {props.screen && (
                <button type="button" onClick={() => setPeerBig(false)} className="absolute top-3 right-3 min-h-10 cursor-pointer rounded-full border-0 bg-ink/80 px-4 text-sm font-semibold text-white">
                  Show the shared screen
                </button>
              )}
            </>
          )}
          <div className="absolute right-3 bottom-3 aspect-video w-[min(220px,30%)] max-sm:aspect-[3/4] max-sm:w-[28%]">{selfTile}</div>

          {(reconnecting || lost) && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 rounded-[20px] bg-[#0E1626]/92 p-6 text-center">
              {lost ? (
                <>
                  <p className="m-0 text-lg font-semibold">We lost the connection</p>
                  <p className="m-0 max-w-[340px] text-sm text-on-dark">Check your internet, then rejoin. The class timer keeps running.</p>
                  <button type="button" onClick={props.rejoin} className="min-h-12 cursor-pointer rounded-[12px] border-0 bg-brand px-6 text-base font-semibold text-white">
                    Rejoin
                  </button>
                </>
              ) : (
                <LogoLoader tone="dark" status="Reconnecting… Stay on this page. The class timer keeps running." />
              )}
            </div>
          )}
          {props.needsTap && peer && (
            <button type="button" onClick={() => document.querySelectorAll("video").forEach((v) => void v.play().catch(() => {}))} className="absolute inset-x-6 bottom-6 z-10 min-h-12 cursor-pointer rounded-[12px] border-0 bg-brand text-base font-semibold text-white">
              Tap to hear the class
            </button>
          )}
        </div>

        {chatOpen && (
          <ChatPanel
            messages={props.chat}
            other={other.first}
            send={props.sendChat}
            sendImage={props.sendImage}
            close={() => setChatOpen(false)}
          />
        )}
      </div>

      {props.error && (
        <p role="alert" className="mx-5 mt-3 mb-0 rounded-xl bg-[#F04438]/20 px-4 py-2.5 text-sm text-[#FDA29B]">
          {props.error}
        </p>
      )}

      {/* Controls */}
      <footer className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 py-4 max-sm:grid-cols-[auto_1fr] max-sm:px-3 max-sm:py-3">
        <p className="m-0 text-sm text-on-dark max-sm:hidden">
          {teacher
            ? `${room.student.firstName} has ${room.creditsLeft} ${room.creditsLeft === 1 ? "class credit" : "class credits"} left`
            : `Video quality: ${props.saveData ? "Save data" : "Auto"}`}
        </p>
        <div className="flex items-start justify-center gap-4 max-sm:justify-start max-sm:gap-2">
          <RoundButton label={props.micOn ? "Mic" : "Turn mic on"} on={props.micOn} onClick={props.toggleMic}>
            <MicIcon size={22} />
          </RoundButton>
          <RoundButton label={props.camOn ? "Camera" : "Turn camera on"} on={props.camOn} onClick={props.toggleCam}>
            <VideoIcon size={22} />
          </RoundButton>
          {props.canShare ? (
            <RoundButton label={props.sharing ? "Stop sharing" : "Share screen"} active={props.sharing} onClick={props.toggleShare}>
              <ScreenIcon size={22} />
            </RoundButton>
          ) : (
            <RoundButton label="Show my work" active={props.facing === "environment"} onClick={props.toggleWorkCamera}>
              <WorkCameraIcon />
            </RoundButton>
          )}
          {!teacher && (
            <RoundButton label="Save data" active={props.saveData} onClick={props.toggleSaveData}>
              <LeafIcon />
            </RoundButton>
          )}
          <RoundButton label="Chat" active={chatOpen} badge={chatOpen ? 0 : props.unread} onClick={() => setChatOpen((o) => !o)}>
            <ChatIcon />
          </RoundButton>
        </div>
        <div className="flex justify-end">
          <button type="button" onClick={props.leave} className="inline-flex min-h-[52px] cursor-pointer items-center gap-2 rounded-full border-0 bg-[#F04438] px-6 text-base font-semibold text-white hover:bg-[#D92D20] max-sm:min-h-12 max-sm:px-4">
            <HangUpIcon size={20} />
            <span className="max-[420px]:sr-only">{teacher ? "Leave class" : "Leave"}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}

function ChatPanel({
  messages,
  other,
  send,
  sendImage,
  close,
}: {
  messages: ChatMessage[];
  other: string;
  send: (t: string) => void;
  sendImage: (dataUrl: string) => Promise<void>;
  close: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [sendingPhoto, setSendingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [viewing, setViewing] = useState<ChatMessage | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoError("");
    if (!file.type.startsWith("image/")) {
      setPhotoError("Please choose a photo or screenshot.");
      return;
    }
    setSendingPhoto(true);
    try {
      let url: string;
      try {
        url = await photoForChat(file);
      } catch {
        throw new Error("Couldn't open that photo. Try another one.");
      }
      await sendImage(url);
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : "Couldn't send the photo.");
    } finally {
      setSendingPhoto(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length]);
  return (
    <aside
      aria-label="Chat"
      className="flex w-[340px] flex-none flex-col gap-3 rounded-[20px] bg-[#16213A] p-4 max-[900px]:absolute max-[900px]:inset-x-3 max-[900px]:top-16 max-[900px]:bottom-24 max-[900px]:z-20 max-[900px]:w-auto"
    >
      <div className="flex items-center justify-between">
        <h2 className="m-0 text-base font-semibold">Chat</h2>
        <button type="button" onClick={close} aria-label="Close chat" className="flex size-11 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-on-dark hover:text-white">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <ol ref={list} aria-live="polite" className="m-0 flex min-h-0 flex-1 list-none flex-col gap-2 overflow-y-auto p-0">
        {messages.length === 0 && (
          <li className="text-sm text-on-dark">Messages and photos to {other} show here. Send a photo of your work or a screenshot with the photo button. Nothing here is saved after the class.</li>
        )}
        {messages.map((m) => (
          <li key={m.id} className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] leading-[1.45] ${m.mine ? "self-end bg-brand text-white" : "self-start bg-white/10"}`}>
            {!m.mine && <span className="block text-xs font-semibold text-on-dark">{m.from}</span>}
            {m.image ? (
              <button type="button" onClick={() => setViewing(m)} aria-label={m.mine ? "Open your photo" : `Open ${m.from}'s photo`} className="mt-1 block cursor-zoom-in border-0 bg-transparent p-0">
                {/* eslint-disable-next-line @next/next/no-img-element -- a photo sent in this class, held only in memory */}
                <img src={m.image} alt="" className="block max-h-48 max-w-full rounded-xl" />
              </button>
            ) : (
              m.text
            )}
          </li>
        ))}
        {sendingPhoto && <li className="self-end text-sm text-on-dark">Sending photo…</li>}
      </ol>
      {photoError && (
        <p role="alert" className="m-0 rounded-xl bg-[#F04438]/20 px-3 py-2 text-sm text-[#FDA29B]">
          {photoError}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          send(draft);
          setDraft("");
        }}
        className="flex gap-2"
      >
        <input ref={fileInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void pickPhoto(e.target.files?.[0])} />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={sendingPhoto}
          aria-label="Send a photo or screenshot"
          title="Send a photo or screenshot"
          className="flex min-h-11 min-w-11 flex-none cursor-pointer items-center justify-center rounded-[12px] border border-white/20 bg-white/5 text-white hover:bg-white/10 disabled:cursor-wait disabled:opacity-50"
        >
          {sendingPhoto ? <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <PhotoIcon />}
        </button>
        <label htmlFor="cr-chat" className="sr-only">
          Message {other}
        </label>
        <input
          id="cr-chat"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={1000}
          placeholder={`Message ${other}`}
          autoComplete="off"
          className="box-border min-h-11 min-w-0 flex-1 rounded-[12px] border border-white/20 bg-white/5 px-3 text-[15px] text-white placeholder:text-white/50"
        />
        <button type="submit" className="min-h-11 cursor-pointer rounded-[12px] border-0 bg-brand px-4 text-[15px] font-semibold text-white">
          Send
        </button>
      </form>
      {viewing?.image && (
        <div role="dialog" aria-modal="true" aria-label={viewing.mine ? "Your photo" : `${viewing.from}'s photo`} className="fixed inset-0 z-50 flex flex-col bg-black/92 p-4 max-sm:p-3">
          <div className="flex items-center justify-between gap-3 pb-3">
            <p className="m-0 truncate text-[15px] font-semibold text-white">{viewing.mine ? "Your photo" : `Photo from ${viewing.from}`}</p>
            <div className="flex gap-2">
              <a href={viewing.image} download="class-photo.jpg" className="inline-flex min-h-11 items-center rounded-[12px] border border-white/30 px-4 text-[15px] font-semibold text-white no-underline">
                Save
              </a>
              <button type="button" autoFocus onClick={() => setViewing(null)} className="min-h-11 cursor-pointer rounded-[12px] border-0 bg-white px-4 text-[15px] font-semibold text-ink">
                Close
              </button>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- a photo sent in this class, held only in memory */}
          <img src={viewing.image} alt={viewing.mine ? "Your photo" : `Photo from ${viewing.from}`} className="min-h-0 flex-1 object-contain" />
        </div>
      )}
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Finished
// ---------------------------------------------------------------------------

/** Left before the class time was up: rejoin any time until then. */
function LeftClass({ title, until, rejoin, dashboard, teacher }: { title: string; until: string; rejoin: () => void; dashboard: string; teacher: boolean }) {
  return (
    <main className="mx-auto box-border flex max-w-[560px] flex-col px-6 py-12 max-sm:px-4 max-sm:py-8">
      <section className="flex flex-col gap-4 rounded-[28px] bg-white p-[clamp(22px,4vw,36px)]">
        <h1 className="m-0 text-[28px] font-medium tracking-[-0.02em]">You left the class</h1>
        <p className="m-0 text-[15px] leading-[1.6] text-muted">
          {title} runs until {until}. You can rejoin any time before then.
        </p>
        <button type="button" onClick={rejoin} className="flex min-h-[52px] cursor-pointer items-center justify-center rounded-[12px] border-0 bg-brand text-base font-semibold text-white hover:bg-brand-dark">
          Rejoin class
        </button>
        <Link href={dashboard} className="flex min-h-12 items-center justify-center rounded-[12px] border border-line-strong bg-white text-base font-semibold text-ink hover:border-ink">
          {teacher ? "Back to your schedule" : "Back to dashboard"}
        </Link>
      </section>
    </main>
  );
}

function LearnerFinished({
  room,
  title,
  minutes,
  links,
  zone,
  nextClass,
}: {
  room: Room;
  title: string;
  minutes: number;
  links: Links;
  zone: string;
  nextClass: string | null;
}) {
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [review, setReview] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const name = room.student.isSelf ? "You" : room.student.firstName;
  const low = isRunningLow(room.creditsLeft);

  async function send() {
    setSending(true);
    setError("");
    const res = await sendClassFeedback(room.bookingId, { rating, tags, review }).catch(() => ({ error: "Couldn't send your feedback. Please try again." }));
    setSending(false);
    if ("error" in res) setError(res.error);
    else setSent(true);
  }

  return (
    <main className="mx-auto box-border flex max-w-[1100px] flex-wrap items-start gap-5 px-6 py-10 max-sm:px-4 max-sm:py-6">
      <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-5 rounded-[28px] bg-white p-[clamp(22px,4vw,36px)]">
        <div className="flex items-center gap-4">
          <Avatar url={room.teacher.photoUrl} name={room.teacher.fullName} size={64} />
          <div>
            <h1 className="m-0 text-[28px] font-medium tracking-[-0.02em]">Class ended</h1>
            <p className="m-0 text-[15px] text-muted">
              {title}
              {minutes > 0 ? ` · ${minutes} ${minutes === 1 ? "minute" : "minutes"}` : ""}
            </p>
          </div>
        </div>
        {room.isChild ? (
          <p className="m-0 text-[15px] leading-[1.6] text-muted">Well done today. {room.teacher.firstName} will send a summary of the class soon.</p>
        ) : sent ? (
          <p role="status" className="m-0 rounded-xl bg-[#ECFDF3] px-4 py-3 text-[15px] font-semibold text-[#067647]">
            Thanks! Your rating is now on {room.teacher.firstName}&apos;s profile, and {room.teacher.firstName} will see your feedback.
          </p>
        ) : (
          <>
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 p-0 text-base font-semibold">How was today&apos;s class?</legend>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={rating === n}
                    aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
                    onClick={() => setRating(n)}
                    className="flex size-11 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent"
                  >
                    <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill={n <= rating ? "#F79009" : "#98A2B3"}>
                      <path d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2L2.9 9.4l6.3-.9z" />
                    </svg>
                  </button>
                ))}
              </div>
              <p className="m-0 text-sm text-muted">{rating ? `${rating} of 5` : "Tap a star"}</p>
            </fieldset>
            <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
              <legend className="mb-2.5 p-0 text-base font-semibold">
                What stood out? <span className="font-normal text-muted">(optional, only {room.teacher.firstName} sees these)</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {FEEDBACK_TAGS.map((t) => {
                  const on = tags.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setTags((x) => (on ? x.filter((y) => y !== t) : [...x, t]))}
                      className={`min-h-11 cursor-pointer rounded-full border px-4 text-[15px] font-semibold ${on ? "border-brand bg-sky-tint text-brand-dark" : "border-line-strong bg-white text-ink"}`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="cr-review" className="text-base font-semibold">
                  Write a review <span className="font-normal text-muted">(optional)</span>
                </label>
                <span className="text-[13px] text-muted">{review.length} / {REVIEW_MAX_LENGTH}</span>
              </div>
              <textarea
                id="cr-review"
                rows={3}
                maxLength={REVIEW_MAX_LENGTH}
                value={review}
                onChange={(e) => setReview(e.target.value)}
                placeholder={`What would you tell other parents about ${room.teacher.firstName}?`}
                className="box-border w-full resize-y rounded-[12px] border border-line-strong bg-white px-4 py-3 text-[15px] leading-[1.55]"
              />
            </div>
            {error && (
              <p role="alert" className="m-0 text-sm font-medium text-[#B42318]">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={send}
              disabled={!rating || sending}
              aria-busy={sending}
              className="min-h-12 cursor-pointer self-start rounded-[12px] border-0 bg-brand px-6 text-base font-semibold text-white disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
            >
              <ButtonSpinner pending={sending} pendingLabel="Sending…">
                Send feedback
              </ButtonSpinner>
            </button>
            <p className="m-0 text-[13px] leading-[1.5] text-muted">
              Your stars and review appear on {room.teacher.firstName}&apos;s profile with your first name ({reviewerName(room.learner.firstName, room.student.isSelf)}), so other
              parents know what to expect.
            </p>
          </>
        )}
      </section>

      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4 rounded-[28px] bg-white p-6">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="m-0 text-lg font-semibold">{room.student.isSelf ? "Your" : `${room.student.firstName}'s`} class credits</h2>
          <span className={`text-sm font-semibold ${low ? "text-[#B54708]" : "text-muted"}`}>{room.creditsLeft} left</span>
        </div>
        {low && room.isChild && <p className="m-0 text-sm text-muted">Running low. Let your parent know.</p>}
        {low && !room.isChild && (
          <p className="m-0 text-sm text-muted">
            Running low. Buy more now so {name === "You" ? "you don't" : `${name} doesn't`} miss a week with {room.teacher.firstName}.
          </p>
        )}
        {links.buy && (
          <Link href={links.buy} className={`flex min-h-12 items-center justify-center rounded-[12px] text-base font-semibold ${low ? "bg-brand text-white hover:bg-brand-dark" : "border border-line-strong bg-white text-ink hover:border-ink"}`}>
            Buy more class credits
          </Link>
        )}
        <div className="border-t border-line pt-4">
          <p className="m-0 text-sm text-muted">Next class</p>
          {nextClass ? (
            <p className="m-0 text-base font-semibold">
              {new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: zone }).format(new Date(nextClass))} · {timeFmt(nextClass, zone)}
            </p>
          ) : room.isChild ? (
            <p className="m-0 text-sm text-muted">None booked yet. Ask your parent to book one.</p>
          ) : (
            <Link href={links.book} className="font-semibold text-brand-dark underline">
              Book the next class
            </Link>
          )}
        </div>
      </aside>
    </main>
  );
}

function TeacherFinished({ room, title, minutes, links }: { room: Room; title: string; minutes: number; links: Links }) {
  return (
    <main className="mx-auto box-border flex max-w-[640px] flex-col gap-5 px-6 py-10 max-sm:px-4">
      <section className="flex flex-col gap-4 rounded-[28px] bg-white p-[clamp(22px,4vw,36px)]">
        <h1 className="m-0 text-[28px] font-medium tracking-[-0.02em]">Class ended</h1>
        <p className="m-0 text-[15px] text-muted">
          {title}
          {minutes > 0 ? ` · ${minutes} ${minutes === 1 ? "minute" : "minutes"}` : ""}
        </p>
        <p className="m-0 rounded-xl bg-surface px-4 py-3 text-[15px]">
          {room.student.firstName} has <strong>{room.creditsLeft} {room.creditsLeft === 1 ? "class credit" : "class credits"}</strong> left
          {isRunningLow(room.creditsLeft) ? ". We'll remind them to buy more." : "."}
        </p>
        <p className="m-0 text-sm text-muted">Join and leave times are saved, so there&apos;s a record if anyone asks about this class.</p>
        <Link href={links.dashboard} className="flex min-h-12 items-center justify-center rounded-[12px] bg-brand text-base font-semibold text-white hover:bg-brand-dark">
          Back to your schedule
        </Link>
      </section>
    </main>
  );
}
