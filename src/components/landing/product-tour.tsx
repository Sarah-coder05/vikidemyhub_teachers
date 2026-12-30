"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { PlayIcon } from "@/components/icons";
import { track } from "@/lib/analytics/client";

/**
 * A 24-second tour drawn in CSS (no video file): seven scenes, from sharing your page to chat,
 * with the 24-second class voice track. It starts paused; play, pause and the loop move the
 * pictures and the sound together. It pauses itself when scrolled out of view or when the tab
 * is hidden. With reduced motion, the scenes switch one at a time with nothing moving.
 */
const LENGTH = 24;
const SCENES = 7;
const DRIFT = 0.15; // seconds the pictures may be off the sound before they're put back in step

function mmss(s: number) {
  return `00:${String(Math.floor(s)).padStart(2, "0")}`;
}

export function ProductTour() {
  const stageRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [starting, setStarting] = useState(false); // play pressed, sound still loading
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0); // seconds into the tour, 0–24
  const startRef = useRef(0); // performance.now() when the current play began, minus time already played
  const trackedRef = useRef(false); // tour_played already sent
  const soundRef = useRef(false); // true once the sound is actually playing (it can be blocked or fail to load)

  // The clock under the tour. While the sound plays, it is the clock, and the CSS animations are
  // kept on it, so a slow start (the file still loading) or a loop never pulls them apart.
  useEffect(() => {
    if (!playing) return;
    startRef.current = performance.now() - elapsed * 1000;
    const tick = () => {
      const audio = audioRef.current;
      const t = soundRef.current && audio ? audio.currentTime % LENGTH : ((performance.now() - startRef.current) / 1000) % LENGTH;
      if (soundRef.current) startRef.current = performance.now() - t * 1000; // carries on smoothly if the sound stops
      for (const a of stageRef.current?.getAnimations({ subtree: true }) ?? []) {
        if (a.effect?.getTiming().duration !== LENGTH * 1000) continue;
        const at = (Number(a.currentTime ?? 0) / 1000) % LENGTH;
        const off = Math.abs(at - t);
        if (Math.min(off, LENGTH - off) > DRIFT) a.currentTime = t * 1000;
      }
      setElapsed(t);
    };
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart the clock only on play/pause
  }, [playing]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setPlaying(false);
  }, []);

  // Start the pictures when the sound starts, so they begin together even on a slow connection.
  const play = () => {
    // Counted once per visit to the page (only with cookie consent).
    if (!trackedRef.current) {
      trackedRef.current = true;
      void track("tour_played");
    }
    const audio = audioRef.current;
    soundRef.current = false;
    if (!audio) return setPlaying(true);
    setStarting(true);
    audio.currentTime = elapsed;
    audio
      .play()
      .then(() => (soundRef.current = true))
      .catch(() => {
        // Sound blocked or not supported: the pictures still play, on their own clock.
      })
      .finally(() => {
        setStarting(false);
        setPlaying(true);
      });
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

  const scene = Math.min(SCENES - 1, Math.floor((elapsed / LENGTH) * SCENES));
  const on = (i: number) => (i === scene ? { "data-on": "" } : {});
  const toggle = () => (playing ? pause() : starting ? undefined : play());
  const toggleMute = () => {
    const next = !muted;
    if (audioRef.current) audioRef.current.muted = next;
    setMuted(next);
  };

  return (
    <div
      ref={stageRef}
      className={`vt-stage relative aspect-video overflow-hidden rounded-[28px] bg-night shadow-[0_30px_80px_rgba(0,0,0,0.35)] max-sm:rounded-[20px]`}
    >
      <div
        className={`vt-u absolute inset-0 bg-night ${playing ? "" : "vt-paused"}`}
        role="img"
        aria-label="A 24-second tour: share your page, get paid upfront, students book, teach live, assignments, quizzes that mark themselves, and chat and feedback"
      >
        <div aria-hidden="true" className="absolute top-[-30%] right-[-12%] aspect-square w-[60%] rounded-full bg-[#11809F] opacity-[.18] blur-[80px]" />

        <Scene n={1} title="Share your page" body="One link with your photo, subjects, prices and house rules." {...on(0)}>
          <div className="vt-card">
            <div className="rounded-[.7em] bg-[#F3F4F6] px-[.9em] py-[.55em] text-[.9em] text-[#4A5565]">teachers.vikidemyhub.com/t/ngozi-okafor</div>
            <div className="relative h-[4.2em] rounded-[1em] bg-[#C2410C]">
              <span className="absolute bottom-[-1.6em] left-[1.2em] flex size-[3.4em] items-center justify-center rounded-full border-[.25em] border-white bg-[#FDE7D3] text-[1.1em] font-bold">N</span>
            </div>
            <div className="pt-[1.4em]">
              <p className="m-0 text-[1.35em] font-semibold">Ngozi Okafor</p>
              <p className="mt-[.2em] mb-0 text-[#4A5565]">English and Maths · Primary 4 – 6</p>
            </div>
            <div className="vt-p0-6 flex flex-wrap gap-[.6em]">
              <span className="vt-pill">4 class credits</span>
              <span className="vt-pill !bg-[#FFF1E8] !text-[#9A3412]">8 class credits · Most chosen</span>
              <span className="vt-pill">12 class credits</span>
            </div>
            <span className="vt-p0-12 self-start rounded-[.7em] bg-[#C2410C] px-[1.4em] py-[.75em] font-semibold text-white">Book with Ngozi</span>
          </div>
        </Scene>

        <Scene n={2} title="Get paid upfront" body="Parents pay online. Your share goes straight to your bank." {...on(1)}>
          <div className="vt-card">
            <p className="m-0 text-[.95em] font-semibold text-[#4A5565]">Checkout</p>
            <div className="flex justify-between text-[1.15em]">
              <span>8 class credits with Ngozi</span>
              <strong>₦76,000</strong>
            </div>
            <div className="flex gap-[.6em]">
              <span className="vt-pill">Card</span>
              <span className="vt-pill">Bank transfer</span>
              <span className="vt-pill">USSD</span>
            </div>
            <span className="rounded-[.7em] bg-[#101828] p-[.8em] text-center font-semibold text-white">Pay ₦76,000</span>
            <div className="vt-p1-11 flex items-center gap-[.8em] rounded-[1em] border border-[#ABEFC6] bg-[#ECFDF3] px-[1em] py-[.9em]">
              <span className="flex size-[2.2em] flex-none items-center justify-center rounded-full bg-[#067647] font-bold text-white">✓</span>
              <div>
                <p className="m-0 font-bold text-[#067647]">You&apos;ve been paid</p>
                <p className="mt-[.1em] mb-0 text-[.9em] text-[#4A5565]">Mei Lin bought 8 class credits for Grace</p>
              </div>
            </div>
          </div>
        </Scene>

        <Scene n={3} title="Students book your free times" body="Set your hours once. Class credits are used as they book." {...on(2)}>
          <div className="vt-card">
            <div className="grid grid-cols-5 gap-[.5em] text-center text-[.9em] font-bold text-[#4A5565]">
              {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="grid grid-cols-5 gap-[.5em]">
              {["3:00 PM", "4:00 PM", "5:00 PM"].flatMap((t) =>
                [0, 1, 2, 3, 4].map((d) => (
                  <span key={t + d} className={`vt-slotbox ${t === "4:00 PM" && d === 3 ? "vt-book" : ""}`}>
                    {t}
                  </span>
                )),
              )}
            </div>
            <div className="vt-p2-16 rounded-[1em] bg-[#E8F6FB] px-[1em] py-[.8em] font-semibold text-[#0C6E8C]">
              Class booked: Thu 14 Jan, 4:00 PM · 7 class credits left
            </div>
          </div>
        </Scene>

        <Scene n={4} title="Teach live in the browser" body="No app and no links. Students click Join from their dashboard." {...on(3)}>
          <div className="vt-card vt-photo relative self-stretch overflow-hidden !bg-night !p-0">
            <Image src="/landing/classroom.jpg" alt="" fill sizes="(max-width: 1200px) 70vw, 800px" className="object-cover" />
            <span className="absolute top-[1em] left-[1em] inline-flex items-center gap-[.5em] rounded-full bg-[rgba(11,18,32,.75)] px-[.8em] py-[.4em] text-[.85em] font-bold text-white">
              <span className="vt-blink size-[.6em] rounded-full bg-[#F04438]" />
              LIVE
            </span>
            <div className="vt-p3-8 absolute top-[1em] right-[1em] max-w-[13em] rounded-[.9em_.9em_.9em_.3em] bg-white/95 px-[.8em] py-[.6em] text-[.85em]">
              <strong className="block text-[#11809F]">Grace</strong>
              Which page are we on?
            </div>
            <div className="absolute right-[1em] bottom-[1em] aspect-[4/5] w-[22%] overflow-hidden rounded-[.9em] border-[.2em] border-sky">
              <Image src="/landing/student-video.jpg" alt="" fill sizes="180px" className="object-cover" />
            </div>
          </div>
        </Scene>

        <Scene n={5} title="Set and mark assignments" body="Students hand in a photo of their work. You send back a score." {...on(4)}>
          <div className="vt-card">
            <div className="flex items-center justify-between gap-[.6em]">
              <p className="m-0 text-[1.15em] font-semibold">Comprehension: the main idea</p>
              <span className="vt-pill !bg-[#FFF4E5] !text-[#B54708]">Handed in</span>
            </div>
            <p className="m-0 text-[#4A5565]">Grace Lin · English · due today, 4:00 PM</p>
            <div className="flex gap-[.8em]">
              {[0, 1].map((p) => (
                <span key={p} className="flex h-[7em] flex-1 flex-col gap-[.7em] rounded-[.8em] border border-[#E5E7EB] bg-[#FFFDF7] p-[1em]">
                  {[70, 92, 84, 88, 60, 90].map((w, i) => (
                    <span key={i} className="block h-[.25em] rounded-[2px] bg-[#B6BEC9]" style={{ width: `${w}%` }} />
                  ))}
                </span>
              ))}
            </div>
            <div className="vt-p4-13 flex items-center gap-[.8em] rounded-[1em] bg-[#ECFDF3] px-[1em] py-[.8em]">
              <strong className="text-[1.3em] text-[#067647]">9/10</strong>
              <span>“Clear main ideas. Watch your spelling of necessary.”</span>
            </div>
          </div>
        </Scene>

        <Scene n={6} title="Quizzes that mark themselves" body="Type, paste or upload questions. Scores come back the moment they submit." {...on(5)}>
          <div className="vt-card">
            <div className="flex items-center justify-between">
              <span className="text-[.9em] font-semibold text-[#9A3412]">Question 1</span>
              <span className="font-bold">1/5</span>
            </div>
            <p className="m-0 text-[1.4em] font-semibold">What is 3/4 + 1/8?</p>
            {[
              ["A", "4/12"],
              ["B", "7/8"],
              ["C", "1"],
            ].map(([l, t]) => (
              <span key={l} className={`vt-choice ${l === "B" ? "vt-right" : ""}`}>
                <span className="inline-flex size-[1.8em] items-center justify-center rounded-full bg-[#F3F4F6] text-[.85em] font-bold">{l}</span>
                {t}
                {l === "B" && <strong className="vt-p5-13 ml-auto text-[#067647]">✓ Right</strong>}
              </span>
            ))}
            <div className="vt-p5-20 self-start rounded-full bg-[#ECFDF3] px-[1em] py-[.45em] font-bold text-[#067647]">Score: 4 out of 5</div>
          </div>
        </Scene>

        <Scene n={7} title="Chat and feedback" body="Message each student between classes, with parents kept in the loop." {...on(6)}>
          <div className="vt-card">
            <p className="m-0 text-[.9em] font-semibold text-[#4A5565]">Grace Lin · Mei Lin can read this</p>
            <div className="vt-p6-2 max-w-[75%] self-start rounded-[1em_1em_1em_.3em] bg-[#F3F4F6] px-[.9em] py-[.65em] text-[.95em] leading-[1.45]">
              <strong className="block text-[.85em]">Grace</strong>I finished the passage, but question 4 is hard.
            </div>
            <div className="vt-p6-8 max-w-[75%] self-end rounded-[1em_1em_.3em_1em] bg-[#11809F] px-[.9em] py-[.65em] text-[.95em] leading-[1.45] text-white">
              <strong className="block text-[.85em]">You</strong>Look at paragraph 2 again. What happened first?
            </div>
            {/* Parents rate classes, not children. */}
            <div className="vt-p6-15 flex items-center gap-[.8em] rounded-[1em] border border-[#E5E7EB] px-[1em] py-[.8em]">
              <span className="text-[1.2em] tracking-[.1em] text-[#F79009]">★★★★★</span>
              <span className="text-[#4A5565]">Mei Lin rated today&apos;s class · “Clear explanations”</span>
            </div>
          </div>
        </Scene>
      </div>

      {/* The class voice track, 24 seconds like the tour. Loaded only when someone presses play. */}
      <audio ref={audioRef} src="/landing/class-audio.mp4" loop preload="none" />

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
            {starting ? "Starting…" : elapsed > 0 ? "Carry on watching" : "Watch the 24-second tour"}
          </button>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center gap-3.5 px-5 pt-3.5 pb-[18px] max-sm:px-3.5 max-sm:pb-3.5">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause the tour" : "Play the tour"}
          className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-white text-ink"
        >
          {playing ? (
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          ) : (
            <PlayIcon size={16} />
          )}
        </button>
        <div className={`relative h-[5px] flex-1 overflow-hidden rounded-full bg-white/20 ${playing ? "" : "vt-paused"}`} aria-hidden="true">
          <div
            className="vt-progress vt-tour-bar h-full rounded-full bg-sky"
            style={{ "--vt-done": `${((scene + 1) / SCENES) * 100}%` } as React.CSSProperties}
          />
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <span key={i} className="absolute inset-y-0 w-[2px] bg-[rgba(11,18,32,.9)]" style={{ left: `${(i / SCENES) * 100}%` }} />
          ))}
        </div>
        <span className="flex-none text-sm font-semibold text-on-dark tabular-nums">
          {mmss(elapsed)} / {mmss(LENGTH)}
        </span>
        <button
          type="button"
          onClick={toggleMute}
          aria-label="Mute the tour"
          aria-pressed={muted}
          className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-white/15 text-white hover:bg-white/25"
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5 6 9H2v6h4l5 4V5z" />
            {muted ? (
              <path d="m23 9-6 6M17 9l6 6" />
            ) : (
              <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
            )}
          </svg>
        </button>
      </div>
    </div>
  );
}

function Scene({ n, title, body, children, ...rest }: { n: number; title: string; body: string; children: React.ReactNode; "data-on"?: string }) {
  return (
    <div className={`vt-scene vt-s${n - 1}`} {...rest}>
      <div className="vt-cap">
        <span className="text-[.9em] font-bold tracking-[.08em] text-sky-light">
          {n} / {SCENES}
        </span>
        <h3 className="m-0 text-[2.3em] leading-[1.1] font-semibold tracking-[-0.02em]">{title}</h3>
        <p className="m-0 text-[1.05em] leading-[1.5] text-on-dark">{body}</p>
      </div>
      {children}
    </div>
  );
}
