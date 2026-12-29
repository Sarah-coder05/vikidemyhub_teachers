"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useEffect, useState } from "react";
import {
  type FormState,
  acceptTerms,
  forgotPassword,
  logIn,
  logOut,
  resendConfirmation,
  resetPassword,
  signInWithGoogle,
  signUp,
  signUpWithGoogle,
} from "@/app/(auth)/actions";
import { ButtonSpinner } from "@/components/loading";
import { ConsentBox, useConsent } from "./consent";
import { GoogleSignInButton } from "./google-button";
import {
  CheckMark,
  FormAlert,
  OrDivider,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "./ui";

function Heading({ title, intro }: { title: string; intro?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="m-0 text-[32px] leading-[1.15] font-medium tracking-[-0.02em]">{title}</h1>
      {intro && <p className="m-0 text-base leading-[1.6] text-muted">{intro}</p>}
    </div>
  );
}

export function PasswordInput({
  id,
  name,
  autoComplete,
  placeholder,
  value,
  onChange,
}: {
  id: string;
  name: string;
  autoComplete: string;
  placeholder?: string;
  value?: string;
  onChange?: (v: string) => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required
        value={value}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        className={`${inputClass} pr-[76px]`}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute top-1.5 right-1.5 h-[38px] cursor-pointer border-0 bg-transparent px-3 text-sm font-semibold text-brand"
      >
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sign up
// ---------------------------------------------------------------------------

/**
 * Google goes straight through; new Google accounts agree to the Terms on
 * /accept-terms afterwards. Email sign-up needs the terms box ticked here
 * (nudged in the browser, checked again on the server).
 */
export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, undefined);
  const consent = useConsent();
  const guard = (e: React.MouseEvent) => {
    if (!consent.guard()) e.preventDefault();
  };

  return (
    <>
      <Heading title="Create your free account" intro="Free to join, no monthly fees. We only earn when you do." />
      <GoogleSignInButton context="signup" fallbackAction={signUpWithGoogle} />
      <OrDivider />
      {!state && (
        <Suspense>
          <LinkError />
        </Suspense>
      )}
      <form action={action} className="flex flex-col gap-6">
        {state?.error && <FormAlert error={state.error} />}
        <div className="flex flex-col gap-[18px]">
          <div>
            <label htmlFor="su-name" className={labelClass}>
              Full name
            </label>
            <input
              id="su-name"
              name="full_name"
              autoComplete="name"
              placeholder="e.g. Ngozi Okafor"
              defaultValue={state?.fields?.full_name}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="su-email" className={labelClass}>
              Email
            </label>
            <input
              id="su-email"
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
            <label htmlFor="su-pw" className={labelClass}>
              Password
            </label>
            <PasswordInput id="su-pw" name="password" autoComplete="new-password" placeholder="At least 8 characters" />
          </div>
          <ConsentBox consent={consent} />
          <button
            type="submit"
            onClick={guard}
            disabled={pending}
            className={`${primaryButtonClass} ${consent.accepted ? "" : "opacity-55"}`}
          >
            <ButtonSpinner pending={pending} pendingLabel="Creating account…">Create account</ButtonSpinner>
          </button>
        </div>
      </form>
      <p className="m-0 text-center text-[15px] text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-brand hover:text-brand-dark">
          Log in
        </Link>
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// Log in
// ---------------------------------------------------------------------------

const LOGIN_ERRORS: Record<string, string> = {
  link: "That link has expired or was opened in a different browser. If you just confirmed your email, please log in.",
  "reset-link": "That reset link has expired or was opened in a different browser. Please request a new one.",
  google: "Google sign-in didn't work. Please try again.",
};

/** ?error= from /auth/callback. Isolated in its own Suspense so the rest of the form prerenders. */
function LinkError() {
  const message = LOGIN_ERRORS[useSearchParams().get("error") ?? ""];
  return message ? <FormAlert error={message} /> : null;
}

/** Carries ?next= through the log-in form (learners return to where they were). */
function NextField() {
  const next = useSearchParams().get("next");
  return next ? <input type="hidden" name="next" value={next} /> : null;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(logIn, undefined);

  return (
    <>
      <Heading title="Welcome back" intro="Log in to see today's classes." />
      <GoogleSignInButton context="signin" fallbackAction={signInWithGoogle} />
      <OrDivider />
      {!state && (
        <Suspense>
          <LinkError />
        </Suspense>
      )}
      {state?.error && <FormAlert error={state.error} />}
      {state?.unconfirmedEmail && <ResendButton email={state.unconfirmedEmail} cooldown={0} />}
      <form action={action} className="flex flex-col gap-[18px]">
        <Suspense>
          <NextField />
        </Suspense>
        <div>
          <label htmlFor="li-email" className={labelClass}>
            Email or username
          </label>
          <input
            id="li-email"
            name="email"
            type="text"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="username"
            placeholder="you@example.com"
            defaultValue={state?.fields?.email}
            required
            className={inputClass}
          />
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="li-pw" className={labelClass}>
              Password
            </label>
            <Link href="/forgot-password" className="text-sm font-semibold text-brand hover:text-brand-dark">
              Forgot password?
            </Link>
          </div>
          <PasswordInput id="li-pw" name="password" autoComplete="current-password" placeholder="Your password" />
        </div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          <ButtonSpinner pending={pending} pendingLabel="Logging in…">Log in</ButtonSpinner>
        </button>
      </form>
      <p className="m-0 text-center text-[15px] text-muted">
        New to Vikidemy Teachers?{" "}
        <Link href="/signup" className="font-semibold text-brand hover:text-brand-dark">
          Create a free account
        </Link>
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// Check your email
// ---------------------------------------------------------------------------

/** Resend the confirmation email, with a countdown so people don't hammer it. */
export function ResendButton({ email, cooldown = 45 }: { email: string; cooldown?: number }) {
  const [remaining, setRemaining] = useState(cooldown);
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await resendConfirmation(prev, fd);
    if (!result?.error) setRemaining(60);
    return result;
  }, undefined);

  useEffect(() => {
    if (remaining <= 0) return;
    const id = setTimeout(() => setRemaining((r) => r - 1), 1000);
    return () => clearTimeout(id);
  }, [remaining]);

  const waiting = remaining > 0;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="email" value={email} />
      <button
        type="submit"
        disabled={pending || waiting}
        className={`${secondaryButtonClass} disabled:cursor-default ${waiting ? "text-muted" : ""}`}
      >
        <ButtonSpinner pending={pending} pendingLabel="Sending…">
          {waiting
            ? `Resend email in ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`
            : "Resend confirmation email"}
        </ButtonSpinner>
      </button>
      <FormAlert error={state?.error} message={state?.message} />
    </form>
  );
}

const WEBMAIL: [RegExp, string, string][] = [
  [/@(gmail|googlemail)\.com$/i, "Open Gmail", "https://mail.google.com"],
  [/@(outlook|hotmail|live|msn)\.[a-z.]+$/i, "Open Outlook", "https://outlook.live.com/mail"],
  [/@(yahoo|ymail)\.[a-z.]+$/i, "Open Yahoo Mail", "https://mail.yahoo.com"],
  [/@(icloud|me|mac)\.com$/i, "Open iCloud Mail", "https://www.icloud.com/mail"],
];

export function CheckEmailNotice() {
  const email = useSearchParams().get("email") ?? "";
  const webmail = WEBMAIL.find(([re]) => re.test(email));

  return (
    <>
      <span className="vt-pulse flex size-[72px] items-center justify-center rounded-full bg-sky-tint text-brand">
        <svg
          aria-hidden="true"
          width="34"
          height="34"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      </span>
      <div className="flex flex-col gap-2.5">
        <h1 className="m-0 text-[32px] leading-[1.15] font-medium tracking-[-0.02em]">Check your email</h1>
        <p className="m-0 text-base leading-[1.6] text-muted">
          We sent a confirmation link to {email ? <strong className="text-ink">{email}</strong> : "your email"}. Click
          it to finish setting up your account.
        </p>
      </div>
      {webmail && (
        <a href={webmail[2]} target="_blank" rel="noopener noreferrer" className={primaryButtonClass}>
          {webmail[1]}
        </a>
      )}
      {email && <ResendButton email={email} />}
      <div className="flex gap-3 rounded-xl bg-surface px-4 py-3.5 text-sm leading-[1.55] text-muted">
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#11809F"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="mt-px flex-none"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8h.01" />
          <path d="M11 12h1v4h1" />
        </svg>
        <span>Can&apos;t find it? Check your spam or promotions folder. The link expires in 1 hour.</span>
      </div>
      <p className="m-0 text-center text-[15px] text-muted">
        Wrong email?{" "}
        <Link href="/signup" className="font-semibold text-brand hover:text-brand-dark">
          Start again
        </Link>
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// Agree to terms (first Google sign-in from /login, or new Terms/Privacy versions)
// ---------------------------------------------------------------------------

export function AcceptTermsForm() {
  const [state, action, pending] = useActionState(acceptTerms, undefined);
  const consent = useConsent();
  return (
    <>
      <form action={action} className="flex flex-col gap-[18px]">
        <Suspense>
          <NextField />
        </Suspense>
        {state?.error && <FormAlert error={state.error} />}
        <ConsentBox consent={consent} />
        <button
          type="submit"
          disabled={pending}
          onClick={(e) => {
            if (!consent.guard()) e.preventDefault();
          }}
          className={`${primaryButtonClass} ${consent.accepted ? "" : "opacity-55"}`}
        >
          <ButtonSpinner pending={pending} pendingLabel="Saving…">
            Continue
          </ButtonSpinner>
        </button>
      </form>
      <form action={logOut} className="text-center text-[15px] text-muted">
        Not you?{" "}
        <button
          type="submit"
          className="cursor-pointer border-0 bg-transparent p-0 text-[15px] font-semibold text-brand hover:text-brand-dark"
        >
          Use another account
        </button>
      </form>
    </>
  );
}

// ---------------------------------------------------------------------------
// Forgot / reset password
// ---------------------------------------------------------------------------

function BackToLogin() {
  return (
    <Link
      href="/login"
      className="inline-flex items-center gap-2 self-start text-[15px] font-semibold text-brand hover:text-brand-dark"
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M19 12H5" />
        <path d="m11 18-6-6 6-6" />
      </svg>
      Back to log in
    </Link>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(forgotPassword, undefined);
  const sent = Boolean(state?.message);
  return (
    <>
      <BackToLogin />
      <Heading
        title="Reset your password"
        intro="Enter the email you signed up with. We'll send you a link to set a new password."
      />
      {sent ? (
        <div role="status" className="vt-in flex gap-3 rounded-xl bg-sky-tint p-4 text-[15px] leading-[1.55] text-ink">
          <span className="mt-0.5 flex-none text-brand">
            <CheckMark />
          </span>
          <span>If an account exists for that email, a reset link is on its way. It expires in 1 hour.</span>
        </div>
      ) : (
        <form action={action} className="flex flex-col gap-[18px]">
          {state?.error && <FormAlert error={state.error} />}
          <div>
            <label htmlFor="fp-email" className={labelClass}>
              Email
            </label>
            <input
              id="fp-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={pending} className={primaryButtonClass}>
            <ButtonSpinner pending={pending} pendingLabel="Sending…">
              Send reset link
            </ButtonSpinner>
          </button>
        </form>
      )}
    </>
  );
}

const STRENGTH_LABELS = ["Too short", "Weak", "Okay", "Good password", "Strong password"];

function passwordStrength(pw: string) {
  if (pw.length < 8) return 0;
  let score = 1;
  if (/\d/.test(pw)) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (pw.length >= 12 || /[^A-Za-z0-9]/.test(pw)) score++;
  return score;
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  const [password, setPassword] = useState("");
  const score = passwordStrength(password);
  const rules = [
    { label: "At least 8 characters", ok: password.length >= 8 },
    { label: "Includes a number", ok: /\d/.test(password) },
  ];

  return (
    <>
      <Heading title="Set a new password" intro="Choose something you haven't used here before." />
      <form action={action} className="flex flex-col gap-[18px]">
        {state?.error && <FormAlert error={state.error} />}
        <div>
          <label htmlFor="rp-pw" className={labelClass}>
            New password
          </label>
          <PasswordInput
            id="rp-pw"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
          />
          {password && (
            <>
              <div aria-hidden="true" className="mt-2.5 grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} className={`h-[5px] rounded-full ${i <= score ? "bg-brand" : "bg-line"}`} />
                ))}
              </div>
              <p className={`mt-2 mb-0 text-[13px] font-semibold ${score >= 3 ? "text-brand-dark" : "text-muted"}`}>
                {STRENGTH_LABELS[score]}
              </p>
            </>
          )}
        </div>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm text-muted">
          {rules.map((r) => (
            <li key={r.label} className="flex items-center gap-2">
              <span className={r.ok ? "text-brand" : "text-line-strong"}>
                <CheckMark />
              </span>
              {r.label}
              <span className="sr-only">{r.ok ? " (done)" : ""}</span>
            </li>
          ))}
        </ul>
        <div>
          <label htmlFor="rp-pw2" className={labelClass}>
            Confirm new password
          </label>
          <input
            id="rp-pw2"
            name="confirm_password"
            type="password"
            autoComplete="new-password"
            placeholder="Type it again"
            required
            className={inputClass}
          />
        </div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          <ButtonSpinner pending={pending} pendingLabel="Saving…">
            Save new password
          </ButtonSpinner>
        </button>
      </form>
    </>
  );
}
