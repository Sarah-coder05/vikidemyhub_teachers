"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { flushServerEvent, getConsent, measurementId, onConsentChange, pageChanged, resetConsent, setConsent, track } from "@/lib/analytics/client";
import { campaignParams, isTeacherPage, isTrackedPath } from "@/lib/analytics/rules";

const CAMPAIGN_STORE = "vk_campaign";

/**
 * Keeps the campaign tags (utm_source, utm_medium, utm_campaign, and Google Ads' gclid) from the page someone
 * arrived on, for this browser tab only, and puts them back on /signup so Google Analytics credits the sign-up to
 * LinkedIn, an ad, etc. Stored in sessionStorage (gone when the tab closes); nothing is sent anywhere without consent.
 */
function carryCampaign(path: string) {
  try {
    const here = campaignParams(location.search);
    if (here.size) {
      sessionStorage.setItem(CAMPAIGN_STORE, here.toString());
      return;
    }
    if (path !== "/signup") return;
    const saved = sessionStorage.getItem(CAMPAIGN_STORE);
    if (!saved) return;
    const url = new URL(location.href);
    for (const [k, v] of new URLSearchParams(saved)) url.searchParams.set(k, v);
    history.replaceState(history.state, "", url);
  } catch {
    // Storage blocked: the tags just aren't carried over.
  }
}

/** Mounted once in the root layout. Sends page views on public pages and shows the cookie banner there. */
export function Analytics() {
  const pathname = usePathname();
  const [banner, setBanner] = useState(false);
  const [version, setVersion] = useState(0); // bumped when the visitor makes a choice

  useEffect(() => onConsentChange(() => setVersion((v) => v + 1)), []);

  useEffect(() => {
    let cancelled = false;
    const tracked = isTrackedPath(pathname);
    if (tracked) carryCampaign(pathname);
    void (async () => {
      const ask = tracked && getConsent() === null && Boolean(await measurementId());
      if (cancelled) return;
      setBanner(ask);
      await pageChanged(pathname);
      if (cancelled || !tracked) return;
      void flushServerEvent(); // sends a waiting sign-up with consent, drops it after Decline
      if (getConsent() !== "granted") return;
      if (pathname === "/signup") void track("sign_up_started");
      if (isTeacherPage(pathname)) void track("teacher_page_viewed");
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname, version]);

  if (!banner) return null;
  return <CookieBanner onChoice={(c) => setConsent(c)} />;
}

function CookieBanner({ onChoice }: { onChoice: (c: "granted" | "denied") => void }) {
  return (
    <div
      role="region"
      aria-label="Cookies"
      className="fixed bottom-4 left-4 z-50 box-border flex w-[380px] max-w-[calc(100vw-32px)] flex-col gap-3 rounded-2xl border border-line bg-white p-4 text-ink shadow-[0_16px_40px_rgba(16,24,40,0.18)]"
    >
      <p className="m-0 text-[15px] leading-[1.5]">
        We use cookies to see how people find and use the site.{" "}
        <Link href="/privacy#cookies" className="font-semibold text-brand-dark underline underline-offset-2">
          Privacy Policy
        </Link>
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onChoice("denied")}
          className="min-h-11 flex-1 cursor-pointer rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold text-ink hover:bg-surface"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => onChoice("granted")}
          className="min-h-11 flex-1 cursor-pointer rounded-[10px] border-0 bg-brand px-4 text-[15px] font-semibold text-white hover:bg-brand-dark"
        >
          Accept
        </button>
      </div>
    </div>
  );
}

/** "Cookie settings": forgets the choice so the banner asks again. */
export function CookieSettingsButton({ className = "" }: { className?: string }) {
  return (
    <button type="button" onClick={() => resetConsent()} className={`cursor-pointer border-0 bg-transparent p-0 font-semibold underline underline-offset-2 ${className}`}>
      Cookie settings
    </button>
  );
}
