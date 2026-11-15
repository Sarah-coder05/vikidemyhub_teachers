"use client";

import Link from "next/link";
import { useRef, useState } from "react";

/**
 * State for the Terms + marketing checkboxes. `guard()` is called before
 * submitting: if the terms box isn't ticked it highlights and shakes the box
 * and returns false. The server still re-checks `accept_terms`.
 */
export function useConsent() {
  const [accepted, setAccepted] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [nudged, setNudged] = useState(false);
  const [shaking, setShaking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function guard() {
    if (accepted) return true;
    setNudged(true);
    setShaking(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShaking(false), 500);
    return false;
  }

  return { accepted, setAccepted, marketing, setMarketing, nudge: nudged && !accepted, shaking, guard };
}

export type Consent = ReturnType<typeof useConsent>;

const checkboxClass = "mt-px size-5 flex-none cursor-pointer accent-brand";

export function ConsentBox({
  consent,
  marketingLabel = "Send me teaching tips and product news (optional)",
}: {
  consent: Consent;
  marketingLabel?: string;
}) {
  const { accepted, setAccepted, marketing, setMarketing, nudge, shaking } = consent;
  return (
    <div
      className={`flex flex-col gap-3 rounded-xl p-4 ${shaking ? "vt-shake" : ""} ${
        nudge ? "border-[1.5px] border-[#F79009] bg-[#FFFAEB]" : "border border-line bg-[#F9FAFB]"
      }`}
    >
      <label className="flex cursor-pointer items-start gap-3 text-sm leading-[1.55] text-ink">
        <input
          type="checkbox"
          name="accept_terms"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          aria-invalid={nudge || undefined}
          className={checkboxClass}
        />
        <span>
          I agree to the{" "}
          <Link href="/terms" target="_blank" className="text-brand underline hover:text-brand-dark">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" className="text-brand underline hover:text-brand-dark">
            Privacy Policy
          </Link>
          , including my data being stored on secure servers outside Nigeria.
        </span>
      </label>
      <label className="flex cursor-pointer items-start gap-3 text-sm leading-[1.55] text-muted">
        <input
          type="checkbox"
          name="marketing_opt_in"
          checked={marketing}
          onChange={(e) => setMarketing(e.target.checked)}
          className={checkboxClass}
        />
        <span>{marketingLabel}</span>
      </label>
      {nudge && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B54708]">
          Please agree to the Terms and Privacy Policy to continue.
        </p>
      )}
    </div>
  );
}
