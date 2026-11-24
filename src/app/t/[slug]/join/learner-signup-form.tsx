"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ConsentBox, useConsent } from "@/components/auth/consent";
import { GoogleSignInButton } from "@/components/auth/google-button";
import { FormAlert, OrDivider, fieldClass, inputClass, labelClass, primaryButtonClass } from "@/components/auth/ui";
import { PasswordInput } from "@/components/auth/forms";
import { Avatar } from "@/components/avatar";
import { LEARNER_LEVELS, STUDENT_NAME_MAX } from "@/lib/learner-options";
import { signInWithGoogle } from "@/app/(auth)/actions";
import { claimLearnerAccount, signUpLearner } from "./actions";

type Who = "me" | "child";

export function LearnerSignupForm({
  slug,
  teacher,
  grades,
}: {
  slug: string;
  teacher: { fullName: string; photoUrl: string | null };
  /** The teacher's grades; only these are offered. Empty → every grade. */
  grades: string[];
}) {
  const options: readonly string[] = grades.length ? grades : LEARNER_LEVELS;
  const [state, action, pending] = useActionState(signUpLearner.bind(null, slug), undefined);
  const consent = useConsent();
  const [who, setWho] = useState<Who>(state?.fields?.who === "me" ? "me" : "child");
  const [fullName, setFullName] = useState(state?.fields?.full_name ?? "");
  const [childName, setChildName] = useState(state?.fields?.child_name ?? "");
  const [level, setLevel] = useState(() => {
    const kept = state?.fields?.level;
    if (kept && options.includes(kept)) return kept;
    return options.includes("Primary 5") ? "Primary 5" : options[0];
  });

  // After "Continue with Google": signed in, but the learner details/consent may still be missing.
  const [googleDone, setGoogleDone] = useState(false);
  const [claimError, setClaimError] = useState("");
  const [claiming, startClaim] = useTransition();
  const values = useRef({ who, fullName, childName, level, accepted: consent.accepted, marketing: consent.marketing });
  useEffect(() => {
    values.current = { who, fullName, childName, level, accepted: consent.accepted, marketing: consent.marketing };
  }, [who, fullName, childName, level, consent.accepted, consent.marketing]);

  async function claim() {
    const res = await claimLearnerAccount(slug, values.current).catch(() => ({
      error: "Something went wrong. Please try again.",
    }));
    // On success the server sends the learner on to choosing a bundle, so we only get here on an error.
    if (res?.error) setClaimError(res.error);
  }

  const onGoogle = async () => {
    setGoogleDone(true);
    await claim();
  };

  const guard = (e: React.MouseEvent) => {
    if (!consent.guard()) e.preventDefault();
  };
  const busy = pending || claiming;
  const error = googleDone ? claimError : state?.error;

  return (
    <>
      <div className="inline-flex items-center gap-2.5 self-start rounded-full bg-surface py-1.5 pr-4 pl-1.5">
        <Avatar url={teacher.photoUrl} name={teacher.fullName} size={30} />
        <span className="text-sm font-semibold">Learning with {teacher.fullName}</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[clamp(28px,4vw,34px)] font-medium tracking-[-0.02em]">Create your account</h1>
        <p className="m-0 text-base text-muted">Then choose a bundle and book your first class.</p>
      </div>

      <div>
        <p id="who-label" className={labelClass}>
          Who&apos;s learning?
        </p>
        <div role="radiogroup" aria-labelledby="who-label" className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
          {(["me", "child"] as const).map((w) => (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={who === w}
              onClick={() => setWho(w)}
              className={`min-h-11 cursor-pointer rounded-[10px] border-0 text-[15px] ${
                who === w ? "bg-white font-semibold text-ink shadow-[0_1px_3px_rgba(16,24,40,0.12)]" : "bg-transparent font-medium text-muted"
              }`}
            >
              {w === "me" ? "Me" : "My child"}
            </button>
          ))}
        </div>
      </div>

      {!googleDone && (
        <>
          <GoogleSignInButton context="signup" fallbackAction={signInWithGoogle} onSignedIn={onGoogle} />
          <OrDivider />
        </>
      )}

      <form
        action={googleDone ? () => startClaim(claim) : action}
        className="flex flex-col gap-[18px]"
      >
        {error && <FormAlert error={error} />}
        {googleDone && !claimError && claiming && <FormAlert message="Setting up your account…" />}
        <input type="hidden" name="who" value={who} />

        <div>
          <label htmlFor="lj-name" className={labelClass}>
            {who === "child" ? "Your name (parent or guardian)" : "Your full name"}
          </label>
          <input
            id="lj-name"
            name="full_name"
            autoComplete="name"
            placeholder="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required={!googleDone}
            maxLength={80}
            className={inputClass}
          />
        </div>

        <div>
          <div className="flex flex-wrap gap-3">
            {who === "child" && (
              <div className="min-w-0 flex-[1_1_160px]">
                <label htmlFor="lj-child" className={labelClass}>
                  Child&apos;s first name
                </label>
                <input
                  id="lj-child"
                  name="child_name"
                  autoComplete="off"
                  placeholder="e.g. Grace"
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  required
                  maxLength={STUDENT_NAME_MAX}
                  className={inputClass}
                />
              </div>
            )}
            <div className="min-w-0 flex-[1_1_160px]">
              <label htmlFor="lj-level" className={labelClass}>
                {who === "child" ? "Grade" : "Your grade"}
              </label>
              <select
                id="lj-level"
                name="level"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className={`${fieldClass} w-full cursor-pointer`}
              >
                {options.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {who === "child" && (
            <p className="mt-1.5 mb-0 text-[13px] text-muted">You can add more children later from your dashboard.</p>
          )}
        </div>

        {!googleDone && (
          <>
            <div>
              <label htmlFor="lj-email" className={labelClass}>
                Email
              </label>
              <input
                id="lj-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                defaultValue={state?.fields?.email}
                required
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="lj-pw" className={labelClass}>
                Password
              </label>
              <PasswordInput id="lj-pw" name="password" autoComplete="new-password" placeholder="At least 8 characters" />
            </div>
          </>
        )}

        <ConsentBox consent={consent} marketingLabel="Send me learning tips and product news (optional)" />

        <button
          type="submit"
          onClick={guard}
          disabled={busy}
          className={`${primaryButtonClass} ${consent.accepted ? "" : "opacity-55"}`}
        >
          {busy ? "Please wait…" : "Continue"}
        </button>
      </form>

      <p className="m-0 text-center text-[15px] text-muted">
        Already have an account?{" "}
        <Link href={`/login?next=${encodeURIComponent(`/t/${slug}/buy`)}`} className="font-semibold text-brand hover:text-brand-dark">
          Log in
        </Link>
      </p>
    </>
  );
}
