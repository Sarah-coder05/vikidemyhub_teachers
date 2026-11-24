"use client";

import { useEffect, useRef, useState } from "react";
import { PlayIcon } from "@/components/icons";

/**
 * A one-minute screen recording of the real app, with an original background beat.
 * Plays silently on a loop as a preview; "Watch with sound" restarts it with sound and controls.
 */
export function ProductTour() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [withSound, setWithSound] = useState(false);

  // The silent preview only plays while on screen (and not for people who prefer less motion).
  useEffect(() => {
    const video = videoRef.current;
    const el = frameRef.current;
    if (!video || !el) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio < 0.35) video.pause();
        else if (!reduceMotion || !video.muted) video.play().catch(() => {});
      },
      { threshold: [0, 0.35] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const playWithSound = () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    video.muted = false;
    video.loop = false;
    setWithSound(true);
    video.play().catch(() => {});
  };

  return (
    <div
      ref={frameRef}
      className="relative aspect-[16/10] overflow-hidden rounded-[28px] bg-night shadow-[0_30px_80px_rgba(0,0,0,0.35)] max-sm:rounded-[20px]"
    >
      <video
        ref={videoRef}
        src="/landing/product-tour.mp4"
        poster="/landing/product-tour-poster.jpg"
        muted
        loop
        playsInline
        preload="metadata"
        controls={withSound}
        onEnded={() => {
          // Back to the silent loop once the full tour has played.
          const video = videoRef.current;
          if (!video) return;
          video.muted = true;
          video.loop = true;
          setWithSound(false);
          video.play().catch(() => {});
        }}
        aria-label="A one-minute tour of Vikidemy Teachers: your booking page, buying class credits, booking classes, your calendar, teaching hours, earnings and the live classroom"
        className="block size-full object-cover"
      />

      {!withSound && (
        <div className="absolute inset-0 flex items-center justify-center bg-night/30">
          <button
            type="button"
            onClick={playWithSound}
            className="inline-flex cursor-pointer items-center gap-3.5 rounded-full border-0 bg-white py-3.5 pr-[26px] pl-3.5 text-[17px] font-semibold text-ink shadow-[0_16px_40px_rgba(0,0,0,0.35)] hover:scale-[1.02] max-sm:py-2.5 max-sm:pr-5 max-sm:pl-2.5 max-sm:text-[15px]"
          >
            <span className="vt-pulse flex size-[52px] items-center justify-center rounded-full bg-sky text-ink max-sm:size-10">
              <PlayIcon size={20} />
            </span>
            Watch the tour, with sound
          </button>
        </div>
      )}
    </div>
  );
}
