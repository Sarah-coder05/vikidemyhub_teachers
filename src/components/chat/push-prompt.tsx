"use client";

import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription } from "@/lib/push-actions";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const DISMISSED = "vt-push-dismissed";

type State = "loading" | "hidden" | "iphone" | "ask" | "on" | "blocked";

function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const isIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function dismissed() {
  try {
    return localStorage.getItem(DISMISSED) === "1";
  } catch {
    return false;
  }
}

/**
 * On Messages: offers browser notifications for new messages. iPhones only allow them once the site
 * is added to the home screen, so there it explains how. Says when they're on, with a way to stop.
 */
export function PushPrompt() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let stop = false;
    (async () => {
      if (!KEY) return setState("hidden");
      if (!supported()) return setState(isIphone() && !isInstalled() && !dismissed() ? "iphone" : "hidden");
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      if (Notification.permission === "granted" && sub) {
        // Keep the server's copy up to date (and tied to whoever is signed in now).
        await savePushSubscription(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }, navigator.userAgent).catch(() => {});
        if (!stop) setState("on");
        return;
      }
      if (!stop) setState(dismissed() ? "hidden" : "ask");
    })().catch(() => !stop && setState("hidden"));
    return () => {
      stop = true;
    };
  }, []);

  const turnOn = async () => {
    setBusy(true);
    setError("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setState(permission === "denied" ? "blocked" : "ask");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) }));
      const r = await savePushSubscription(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }, navigator.userAgent);
      if (!r.ok) return setError(r.error);
      setState("on");
    } catch {
      setError("We couldn't turn notifications on in this browser.");
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("ask");
    } finally {
      setBusy(false);
    }
  };

  const notNow = () => {
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {}
    setState("hidden");
  };

  if (state === "loading" || state === "hidden") return null;

  if (state === "on") {
    return (
      <p className="m-0 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
        <span>Notifications are on in this browser.</span>
        <button type="button" onClick={turnOff} disabled={busy} className="cursor-pointer border-0 bg-transparent p-0 text-[13px] font-semibold text-brand underline-offset-2 hover:underline">
          Turn off
        </button>
      </p>
    );
  }

  if (state === "blocked") {
    return (
      <p className="m-0 rounded-2xl bg-[#F3F4F6] px-4 py-3 text-[13px] leading-[1.5] text-muted">
        Notifications are blocked for this site. To get them, allow notifications for teachers.vikidemyhub.com in your browser&apos;s site settings.
      </p>
    );
  }

  return (
    <section aria-labelledby="push-heading" className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white px-4 py-3.5">
      <div className="flex flex-col gap-1">
        <h2 id="push-heading" className="m-0 text-[15px] font-semibold">
          Get a notification when a message arrives
        </h2>
        <p className="m-0 text-[13px] leading-[1.5] text-muted">
          {state === "iphone"
            ? "On iPhone: tap Share, then Add to Home Screen. Open Vikidemy from your home screen and turn notifications on there."
            : "It pops up on this device even when the site is closed. We also email you if a message stays unread."}
        </p>
      </div>
      {error && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[#B42318]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {state === "ask" && (
          <button
            type="button"
            onClick={turnOn}
            disabled={busy}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-full border-0 bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {busy ? "Turning on…" : "Turn on notifications"}
          </button>
        )}
        <button type="button" onClick={notNow} className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line-strong bg-white px-4 text-sm font-semibold text-ink">
          {state === "iphone" ? "Got it" : "Not now"}
        </button>
      </div>
    </section>
  );
}
