"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PlayIcon } from "@/components/icons";
import { track } from "@/lib/analytics/client";

/**
 * The 24-second product tour (public/landing/tour.mp4, with sound). Nothing is downloaded until
 * someone presses play; until then the poster frame shows. It pauses itself when scrolled out of
 * view or when the tab is hidden. The video draws its own progress bar, so the only controls here
 * are play/pause (the big button, or a tap on the video) and mute.
 */
export function ProductTour() {
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [starting, setStarting] = useState(false); // play pressed, video still loading
  const [started, setStarted] = useState(false); // played at least once ("Carry on watching")
  const [muted, setMuted] = useState(false);
  const trackedRef = useRef(false); // tour_played already sent

  const pause = useCallback(() => videoRef.current?.pause(), []);

  const play = () => {
    // Counted once per visit to the page (only with cookie consent).
    if (!trackedRef.current) {
      trackedRef.current = true;
      void track("tour_played");
    }
    const v = videoRef.current;
    if (!v) return;
    setStarting(true);
    v.play()
      .catch(async () => {
        // Sound blocked by the browser: play without it rather than not at all.
        v.muted = true;
        setMuted(true);
        await v.play().catch(() => {});
      })
      .finally(() => setStarting(false));
  };

  // Pause when less than a third is on screen, or when the tab is hidden.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => entry.intersectionRatio < 0.35 && pause(), { threshold: [0, 0.35] });
    observer.observe(el);
    const onHide = () => document.hidden && pause();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [pause]);

  const toggle = () => (playing ? pause() : starting ? undefined : play());
  const toggleMute = () => {
    const next = !muted;
    if (videoRef.current) videoRef.current.muted = next;
    setMuted(next);
  };

  return (
    <div ref={stageRef} className="relative aspect-video overflow-hidden rounded-[28px] bg-night shadow-[0_30px_80px_rgba(0,0,0,0.35)] max-sm:rounded-[20px]">
      <video
        ref={videoRef}
        src="/landing/tour.mp4"
        poster="/landing/tour-poster.jpg"
        preload="none"
        playsInline
        loop
        onClick={toggle}
        onPlay={() => {
          setPlaying(true);
          setStarted(true);
        }}
        onPause={() => setPlaying(false)}
        aria-label="A 24-second tour: share your page, get paid upfront, students book, teach live, assignments, quizzes that mark themselves, and chat and feedback"
        className={`block size-full object-cover ${playing ? "cursor-pointer" : ""}`}
      />

      {!playing && (
        <div className="absolute inset-0 flex items-center justify-center bg-[rgba(11,18,32,0.55)]">
          <button
            type="button"
            onClick={toggle}
            className="inline-flex cursor-pointer items-center gap-3.5 rounded-full border-0 bg-white py-3.5 pr-[26px] pl-3.5 text-[17px] font-semibold text-ink shadow-[0_16px_40px_rgba(0,0,0,0.35)] hover:scale-[1.02] max-sm:py-2.5 max-sm:pr-5 max-sm:pl-2.5 max-sm:text-[15px]"
          >
            <span className="vt-pulse flex size-[52px] items-center justify-center rounded-full bg-sky text-ink max-sm:size-10">
              <PlayIcon size={20} />
            </span>
            {starting ? "Starting…" : started ? "Carry on watching" : "Watch the 24-second tour"}
          </button>
        </div>
      )}

      {playing && (
        <div className="absolute top-4 right-4 flex gap-2 max-sm:top-2.5 max-sm:right-2.5">
          <button
            type="button"
            onClick={pause}
            aria-label="Pause the tour"
            className="flex size-11 cursor-pointer items-center justify-center rounded-full border-0 bg-[rgba(11,18,32,0.6)] text-white hover:bg-[rgba(11,18,32,0.8)]"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label="Mute the tour"
            aria-pressed={muted}
            className="flex size-11 cursor-pointer items-center justify-center rounded-full border-0 bg-[rgba(11,18,32,0.6)] text-white hover:bg-[rgba(11,18,32,0.8)]"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H2v6h4l5 4V5z" />
              {muted ? <path d="m23 9-6 6M17 9l6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />}
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
