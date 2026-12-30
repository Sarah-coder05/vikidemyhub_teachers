"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { track } from "@/lib/analytics/client";
import { inputClass, labelClass } from "@/components/auth/ui";
import { requestClass } from "./actions";
import { ButtonSpinner } from "@/components/loading";

export function ShareButton({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href.split("#")[0];
    if (navigator.share) {
      try {
        await navigator.share({ title: `${name} on Vikidemy Teachers`, url });
        return;
      } catch {
        // Cancelled or unsupported: fall back to copying.
      }
    }
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex min-h-[50px] cursor-pointer items-center gap-2.5 rounded-[10px] border border-line-strong bg-white px-5 text-base font-semibold text-ink hover:border-ink"
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.6 13.5 6.8 4" />
        <path d="m15.4 6.5-6.8 4" />
      </svg>
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}

export function IntroVideo({ src, poster, name, duration }: { src: string; poster: string; name: string; duration: string | null }) {
  const [playing, setPlaying] = useState(false);
  if (playing) {
    return (
      <video
        src={src}
        poster={poster}
        controls
        autoPlay
        playsInline
        className="absolute inset-0 size-full bg-ink object-contain"
      />
    );
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary frame */}
      <img src={poster} alt="" className="absolute inset-0 size-full object-cover object-[40%_35%]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(16,24,40,0)_50%,rgba(16,24,40,0.75)_100%)]" />
      <button
        type="button"
        onClick={() => setPlaying(true)}
        aria-label={`Play ${name}'s introduction video`}
        className="vt-pulse absolute top-1/2 left-1/2 flex size-[84px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-white text-ink shadow-[0_16px_40px_rgba(0,0,0,0.35)]"
      >
        <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="currentColor">
          <path d="M7 4v16l13-8z" />
        </svg>
      </button>
      {duration && (
        <span className="absolute right-5 bottom-4 rounded-full bg-ink/70 px-2.5 py-1 text-sm font-semibold text-white">
          {duration}
        </span>
      )}
    </>
  );
}

export function RequestForm({
  teacherId,
  firstName,
  subjects,
  grades,
}: {
  teacherId: string;
  firstName: string;
  subjects: string[];
  /** Only the grades this teacher teaches. */
  grades: string[];
}) {
  const [state, action, pending] = useActionState(requestClass, undefined);
  const [agreed, setAgreed] = useState(false);
  const f = state?.fields;
  // Counted in Google Analytics (with cookie consent only). No name or email: just that a request was sent.
  useEffect(() => {
    if (state?.sent) void track("class_request_sent");
  }, [state]);

  if (state?.sent) {
    return (
      <div role="status" className="vt-in flex flex-col items-center gap-2.5 rounded-[18px] bg-sky-tint p-[22px] text-center">
        <span className="flex size-[52px] items-center justify-center rounded-full bg-brand text-white">
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
        <p className="m-0 text-[17px] font-semibold">Request sent</p>
        <p className="m-0 text-[15px] leading-[1.5] text-muted">
          {firstName} will reply by email. If {firstName} accepts, you&apos;ll get an invite to set up your student login.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3.5">
      <input type="hidden" name="teacher_id" value={teacherId} />
      {/* Honeypot: hidden from people, tempting for bots */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state?.error && (
        <p role="alert" className="m-0 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-sm font-medium text-[#B42318]">
          {state.error}
        </p>
      )}
      <div>
        <label htmlFor="rq-name" className={labelClass}>
          Your name
        </label>
        <input id="rq-name" name="name" required maxLength={100} autoComplete="name" placeholder="Parent or student name" defaultValue={f?.name} className={inputClass} />
      </div>
      <div>
        <label htmlFor="rq-email" className={labelClass}>
          Email
        </label>
        <input id="rq-email" name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" defaultValue={f?.email} className={inputClass} />
      </div>
      {(subjects.length > 0 || grades.length > 0) && (
        <div className="grid grid-cols-2 gap-2.5">
          {subjects.length > 0 && (
            <div className={grades.length ? "" : "col-span-2"}>
              <label htmlFor="rq-sub" className={labelClass}>
                Subject
              </label>
              <select id="rq-sub" name="subject" defaultValue={f?.subject} className={`${inputClass} pr-2`}>
                {subjects.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
          )}
          {grades.length > 0 && (
            <div className={subjects.length ? "" : "col-span-2"}>
              <label htmlFor="rq-lvl" className={labelClass}>
                Grade
              </label>
              <select id="rq-lvl" name="level" defaultValue={f?.level} className={`${inputClass} pr-2`}>
                {grades.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
      <div>
        <label htmlFor="rq-msg" className={labelClass}>
          Message <span className="font-medium text-muted">(optional)</span>
        </label>
        <textarea
          id="rq-msg"
          name="message"
          rows={3}
          maxLength={1000}
          placeholder="e.g. My son is in JSS2 and struggles with fractions."
          defaultValue={f?.message}
          className={`${inputClass} h-auto resize-y py-3`}
        />
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-[1.5] text-muted">
        <input
          type="checkbox"
          name="agree"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="m-0 size-5 flex-none accent-brand"
        />
        <span>
          I agree to the{" "}
          <Link href="/terms" target="_blank" className="text-brand underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" className="text-brand underline">
            Privacy Policy
          </Link>{" "}
          and to {firstName} contacting me about lessons.
        </span>
      </label>
      <button
        type="submit"
        disabled={!agreed || pending}
        className={`min-h-[52px] w-full rounded-[10px] border-0 text-base font-semibold ${
          agreed ? "cursor-pointer bg-brand text-white hover:bg-brand-dark" : "cursor-not-allowed bg-line text-muted"
        } disabled:opacity-90`}
      >
        <ButtonSpinner pending={pending} pendingLabel="Sending…">
          Send request
        </ButtonSpinner>
      </button>
    </form>
  );
}
