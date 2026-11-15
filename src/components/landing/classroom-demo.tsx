"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { MicIcon, PauseIcon, PenIcon, PlayIcon, ScreenIcon, VideoIcon } from "@/components/icons";
import { formatClock } from "./live-clock";

const chat = [
  { cls: "vt-chat-a", from: "Grace", text: "Good evening, ma!" },
  { cls: "vt-chat-b", from: "Grace", text: "Which page are we on?" },
  { cls: "vt-chat-c", from: "Ms. Adaeze", text: "Page 24. Look at the picture with me.", tutor: true },
  { cls: "vt-chat-d", from: "Grace", text: "They are digging for bones!" },
];

/** Illustrated "video" of a live class. Animations and audio run only while playing. */
export function ClassroomDemo() {
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setPlaying(false);
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (playing) {
      pause();
      return;
    }
    audio?.play().catch(() => {
      /* autoplay blocked or no audio support: keep the visual demo running */
    });
    setPlaying(true);
  };

  // Elapsed timer while playing
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [playing]);

  // Pause when scrolled mostly out of view or the tab is hidden
  useEffect(() => {
    if (!playing) return;
    const el = frameRef.current;
    let observer: IntersectionObserver | undefined;
    if (el && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => entries.forEach((e) => e.intersectionRatio < 0.35 && pause()),
        { threshold: [0, 0.35] },
      );
      observer.observe(el);
    }
    const onVisibility = () => document.hidden && pause();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [playing, pause]);

  return (
    <div
      ref={frameRef}
      className={`relative aspect-video overflow-hidden rounded-[28px] bg-night shadow-[0_30px_80px_rgba(0,0,0,0.35)] max-sm:aspect-[4/5] max-sm:rounded-[20px] ${
        playing ? "" : "vt-paused"
      }`}
    >
      <Image
        src="/landing/classroom.jpg"
        alt="A tutor holding up a book while teaching a live online class"
        fill
        sizes="(max-width: 1200px) 100vw, 1152px"
        className="object-cover"
      />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,18,32,0.45)_0%,rgba(11,18,32,0)_22%,rgba(11,18,32,0)_70%,rgba(11,18,32,0.7)_100%)]" />

      {/* Annotation drawn on the book */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 675"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full max-sm:hidden"
      >
        <path
          className="vt-draw"
          d="M780 300 C 850 270, 925 330, 930 425 C 935 520, 880 575, 815 565 C 745 555, 730 450, 750 360 C 758 325, 770 308, 785 298"
          fill="none"
          stroke="#2EB6DC"
          strokeWidth={6}
          strokeLinecap="round"
        />
      </svg>

      {/* Top bar */}
      <div className="absolute top-5 right-5 left-5 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2.5 rounded-full bg-night/70 px-3.5 py-2 text-sm font-semibold">
          <span className="vt-blink size-2.5 rounded-full bg-live" />
          LIVE
          <span className="font-medium text-on-dark">{formatClock(elapsed)}</span>
        </span>
        <span className="rounded-full bg-night/70 px-3.5 py-2 text-sm text-line max-[820px]:hidden">
          English Literature · Ms. Adaeze
        </span>
      </div>

      {/* Speaking indicator */}
      <div className="absolute bottom-[92px] left-5 inline-flex items-center gap-2.5 rounded-full bg-night/70 px-3.5 py-2 text-sm font-semibold">
        <span className="inline-flex h-4 items-end gap-[3px]" aria-hidden="true">
          {[0, 0.2, 0.4, 0.1].map((d) => (
            <span
              key={d}
              className="vt-bar h-4 w-[3px] rounded-[2px] bg-sky-light"
              style={{ animationDelay: `${d}s` }}
            />
          ))}
        </span>
        Ms. Adaeze
      </div>

      {/* Chat */}
      <div className="absolute top-[76px] right-5 flex w-[250px] flex-col gap-2 max-[820px]:hidden" aria-hidden="true">
        {chat.map((m) => (
          <div
            key={m.text}
            className={`${m.cls} px-3 py-2.5 text-[13px] leading-[1.4] text-ink ${
              m.tutor ? "self-end rounded-[14px_14px_4px_14px] bg-sky" : "rounded-[14px_14px_14px_4px] bg-white/95"
            }`}
          >
            <strong className={`block text-xs ${m.tutor ? "" : "text-brand"}`}>{m.from}</strong>
            {m.text}
          </div>
        ))}
      </div>

      <audio ref={audioRef} src="/landing/class-audio.mp4" loop preload="none" />

      {/* Student picture-in-picture */}
      <div className="vt-speak absolute right-5 bottom-[92px] aspect-[4/5] w-[clamp(110px,14%,170px)] overflow-hidden rounded-2xl">
        <Image
          src="/landing/student-video.jpg"
          alt="Student on the call"
          fill
          sizes="170px"
          className="object-cover"
        />
        <span className="absolute bottom-2 left-2 rounded-full bg-night/70 px-2 py-1 text-xs font-semibold">
          Grace
        </span>
      </div>

      {/* Big play overlay */}
      {!playing && (
        <div className="absolute inset-0 flex items-center justify-center bg-night/35">
          <button
            type="button"
            onClick={toggle}
            className="inline-flex cursor-pointer items-center gap-3.5 rounded-full border-0 bg-white py-3.5 pr-[26px] pl-3.5 text-[17px] font-semibold text-ink shadow-[0_16px_40px_rgba(0,0,0,0.35)] hover:scale-[1.02] max-sm:text-[15px]"
          >
            <span className="vt-pulse flex size-[52px] items-center justify-center rounded-full bg-sky text-ink">
              <PlayIcon size={20} />
            </span>
            Watch a class, with sound
          </button>
        </div>
      )}

      {/* Control bar */}
      <div className="absolute right-0 bottom-0 left-0 flex flex-col gap-3 px-5 pt-4 pb-5">
        <div className="h-1 overflow-hidden rounded-full bg-white/20">
          <div className="vt-progress h-full rounded-full bg-sky" />
        </div>
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? "Pause the class preview" : "Play the class preview with sound"}
            className="flex size-11 cursor-pointer items-center justify-center rounded-full border-0 bg-white text-ink"
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <div className="flex gap-2.5" aria-hidden="true">
            <ControlDot>
              <MicIcon />
            </ControlDot>
            <ControlDot>
              <VideoIcon />
            </ControlDot>
            <ControlDot hideSmall>
              <ScreenIcon />
            </ControlDot>
            <ControlDot hideSmall>
              <PenIcon />
            </ControlDot>
            <span className="flex h-11 items-center rounded-full bg-danger px-[18px] text-sm font-semibold text-white">
              Leave
            </span>
          </div>
          <span className="w-11 max-[820px]:hidden" />
        </div>
      </div>
    </div>
  );
}

function ControlDot({ children, hideSmall = false }: { children: React.ReactNode; hideSmall?: boolean }) {
  return (
    <span
      className={`flex size-11 items-center justify-center rounded-full bg-white/15 text-white ${
        hideSmall ? "max-[820px]:hidden" : ""
      }`}
    >
      {children}
    </span>
  );
}
