"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ButtonSpinner } from "@/components/loading";

type State = "idle" | "starting" | "on" | "blocked" | "none";

/** Camera preview and a microphone level bar, all in the browser. Stops the camera on leave. */
export function DeviceCheck() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<State>("idle");
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);

  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  async function start() {
    setState("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      stream.current = s;
      if (video.current) video.current.srcObject = s;
      setState("on");
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(s).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!stream.current?.active) return void ctx.close();
        analyser.getByteTimeDomainData(data);
        const peak = data.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0) / 128;
        setLevel(peak);
        if (peak > 0.12) setHeard(true);
        requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {
      setState(e instanceof DOMException && e.name === "NotFoundError" ? "none" : "blocked");
    }
  }

  return (
    <>
      <div>
        <Link href="/learn" className="text-[15px] font-semibold text-brand-dark underline underline-offset-2">
          Back to home
        </Link>
        <h1 className="mt-4 mb-1 text-[28px] font-medium tracking-[-0.02em]">Test your camera and sound</h1>
        <p className="m-0 text-[15px] text-muted">Check everything works before class. Nothing is recorded or sent anywhere.</p>
      </div>

      <div className="relative aspect-video overflow-hidden rounded-3xl bg-ink">
        <video ref={video} autoPlay playsInline muted aria-label="Your camera" className={`size-full -scale-x-100 object-cover ${state === "on" ? "" : "hidden"}`} />
        {state !== "on" && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-[15px] text-on-dark">
            {state === "blocked"
              ? "Your browser blocked the camera or microphone. Allow them in the address bar, then try again."
              : state === "none"
                ? "We couldn't find a camera or microphone on this device."
                : "Your camera will show here."}
          </div>
        )}
      </div>

      {state === "on" ? (
        <div className="flex flex-col gap-2.5 rounded-3xl bg-white p-5">
          <p className="m-0 text-base font-semibold">Say something</p>
          <div
            role="meter"
            aria-label="Microphone level"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(level * 100)}
            className="h-3 overflow-hidden rounded-full bg-sky-tint"
          >
            <div className="h-full rounded-full bg-brand transition-[width] duration-75" style={{ width: `${Math.min(100, level * 160)}%` }} />
          </div>
          <p role="status" className="m-0 text-[15px] text-muted">
            {heard ? "We can hear you. Your camera and microphone are ready for class." : "The bar moves when we can hear you."}
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={start}
          disabled={state === "starting"}
          aria-busy={state === "starting"}
          className="flex min-h-12 cursor-pointer items-center justify-center rounded-[12px] border-0 bg-brand px-5 text-base font-semibold text-white hover:bg-brand-dark disabled:opacity-80"
        >
          <ButtonSpinner pending={state === "starting"} pendingLabel="Starting…">
            {state === "blocked" || state === "none" ? "Try again" : "Start the test"}
          </ButtonSpinner>
        </button>
      )}
    </>
  );
}
