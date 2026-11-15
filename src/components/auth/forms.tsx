"use client";

// Plain, unstyled placeholder forms. Real designs replace the markup later;
// the server actions they call stay the same.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import {
  type FormState,
  forgotPassword,
  logIn,
  resendConfirmation,
  resetPassword,
  signInWithGoogle,
  signUp,
} from "@/app/(auth)/actions";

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

export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, undefined);
  return (
    <form action={action}>
      <Status state={state} />
      <p>
        <label>
          Full name <input name="full_name" autoComplete="name" required />
        </label>
      </p>
      <p>
        <label>
          Email <input name="email" type="email" autoComplete="email" required />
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
            Email <input name="email" type="email" autoComplete="email" required />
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
