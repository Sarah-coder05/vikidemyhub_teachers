"use client";

// Plain, unstyled placeholder forms. Real designs replace the markup later;
// the server actions they call stay the same.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import {
  type FormState,
  acceptTerms,
  forgotPassword,
  logIn,
  resendConfirmation,
  resetPassword,
  signInWithGoogle,
  signUp,
  signUpWithGoogle,
} from "@/app/(auth)/actions";

/**
 * Required terms + optional marketing checkboxes. The server re-checks `accept_terms`.
 * Controlled, so the ticks survive React resetting the form after an action returns an error.
 */
function ConsentCheckboxes({ onAcceptedChange }: { onAcceptedChange?: (accepted: boolean) => void }) {
  const [accepted, setAccepted] = useState(false);
  const [marketing, setMarketing] = useState(false);
  return (
    <>
      <p>
        <label>
          <input
            type="checkbox"
            name="accept_terms"
            required
            checked={accepted}
            onChange={(e) => {
              setAccepted(e.target.checked);
              onAcceptedChange?.(e.target.checked);
            }}
          />{" "}
          I agree to the{" "}
          <Link href="/terms" target="_blank">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank">
            Privacy Policy
          </Link>
          , including my data being stored on secure servers outside Nigeria
        </label>
      </p>
      <p>
        <label>
          <input
            type="checkbox"
            name="marketing_opt_in"
            checked={marketing}
            onChange={(e) => setMarketing(e.target.checked)}
          />{" "}
          Send me teaching tips and product news
        </label>
      </p>
    </>
  );
}

function Status({ state }: { state: FormState }) {
  if (state?.error) return <p role="alert">{state.error}</p>;
  if (state?.message) return <p role="status">{state.message}</p>;
  return null;
}

export function GoogleButton() {
  return (
    <form action={signInWithGoogle}>
      <button type="submit">Continue with Google</button>
    </form>
  );
}

/**
 * Sign-up: the consent boxes sit in the same form as both buttons, so
 * "Continue with Google" submits them too and can't proceed until the terms box is ticked.
 */
export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, undefined);
  const [googleState, googleAction, googlePending] = useActionState(signUpWithGoogle, undefined);
  const [accepted, setAccepted] = useState(false);
  return (
    <form action={action}>
      <Status state={googleState ?? state} />
      <ConsentCheckboxes onAcceptedChange={setAccepted} />
      <p>
        {/* formNoValidate: Google doesn't need the name/email/password fields; the server checks the terms box. */}
        <button type="submit" formAction={googleAction} formNoValidate disabled={!accepted || googlePending}>
          {googlePending ? "Opening Google…" : "Continue with Google"}
        </button>
        {!accepted && <small> Tick the box above to continue with Google.</small>}
      </p>
      <p>or sign up with email</p>
      <p>
        <label>
          Full name <input name="full_name" autoComplete="name" defaultValue={state?.fields?.full_name} required />
        </label>
      </p>
      <p>
        <label>
          Email{" "}
          <input name="email" type="email" autoComplete="email" defaultValue={state?.fields?.email} required />
        </label>
      </p>
      <p>
        <label>
          Password <input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </label>
      </p>
      <button type="submit" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}

const LOGIN_ERRORS: Record<string, string> = {
  link: "That link has expired or was opened in a different browser. If you just confirmed your email, please log in.",
  "reset-link": "That reset link has expired or was opened in a different browser. Please request a new one.",
  google: "Google sign-in didn't work. Please try again.",
};

export function LoginForm() {
  const [state, action, pending] = useActionState(logIn, undefined);
  const linkError = LOGIN_ERRORS[useSearchParams().get("error") ?? ""];
  return (
    <>
      {linkError && !state && <p role="alert">{linkError}</p>}
      <form action={action}>
        <Status state={state} />
        <p>
          <label>
            Email{" "}
            <input name="email" type="email" autoComplete="email" defaultValue={state?.fields?.email} required />
          </label>
        </p>
        <p>
          <label>
            Password <input name="password" type="password" autoComplete="current-password" required />
          </label>
        </p>
        <button type="submit" disabled={pending}>
          {pending ? "Logging in…" : "Log in"}
        </button>
      </form>
      {state?.unconfirmedEmail && <ResendConfirmation email={state.unconfirmedEmail} />}
      <p>
        <Link href="/forgot-password">Forgot password?</Link>
      </p>
    </>
  );
}

export function ResendConfirmation({ email }: { email: string }) {
  const [state, action, pending] = useActionState(resendConfirmation, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="email" value={email} />
      <Status state={state} />
      <button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Resend confirmation email"}
      </button>
    </form>
  );
}

export function CheckEmailNotice() {
  const email = useSearchParams().get("email") ?? "";
  return (
    <>
      <p>
        We sent a confirmation link to {email ? <strong>{email}</strong> : "your email"}. Click it to activate your
        account, then come back here.
      </p>
      {email && <ResendConfirmation email={email} />}
    </>
  );
}

export function AcceptTermsForm() {
  const [state, action, pending] = useActionState(acceptTerms, undefined);
  return (
    <form action={action}>
      <Status state={state} />
      <ConsentCheckboxes />
      <button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Continue"}
      </button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(forgotPassword, undefined);
  return (
    <form action={action}>
      <Status state={state} />
      <p>
        <label>
          Email <input name="email" type="email" autoComplete="email" required />
        </label>
      </p>
      <button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  return (
    <form action={action}>
      <Status state={state} />
      <p>
        <label>
          New password <input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </label>
      </p>
      <p>
        <label>
          Confirm new password{" "}
          <input name="confirm_password" type="password" autoComplete="new-password" minLength={8} required />
        </label>
      </p>
      <button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
