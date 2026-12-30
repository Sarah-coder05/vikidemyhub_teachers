"use client";

import { useRouter } from "next/navigation";
import Script from "next/script";
import { safeNextPath } from "@/lib/auth/next-path";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { queueServerEvent } from "@/lib/analytics/client";
import { FormAlert, GoogleIcon, secondaryButtonClass } from "./ui";
import { ButtonSpinner } from "@/components/loading";

/**
 * "Continue with Google" using Google Identity Services on our own domain.
 * Google's sign-in screen then names teachers.vikidemyhub.com (or "Vikidemy Teachers"
 * once Google verifies the branding) instead of the Supabase project address.
 *
 * Google returns an ID token; Supabase verifies it (with a one-time nonce) and signs the
 * teacher in. If the Google script can't load, or no client ID is configured, we fall back
 * to the redirect flow through Supabase.
 */

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

type CredentialResponse = { credential: string };
type GoogleId = {
  initialize(config: {
    client_id: string;
    callback: (r: CredentialResponse) => void;
    nonce: string;
    context?: "signin" | "signup";
    ux_mode?: "popup";
    use_fedcm_for_button?: boolean;
    itp_support?: boolean;
  }): void;
  renderButton(
    el: HTMLElement,
    options: {
      type: "standard";
      theme: "outline";
      size: "large";
      text: "continue_with" | "signin_with" | "signup_with";
      shape: "rectangular";
      logo_alignment: "center";
      width: number;
    },
  ): void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

function randomNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/[^a-zA-Z0-9]/g, "");
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function GoogleSignInButton({
  context,
  fallbackAction,
  onSignedIn,
}: {
  context: "signin" | "signup";
  /** Runs after a successful Google sign-in instead of going to the teacher dashboard. */
  onSignedIn?: () => void | Promise<void>;
  /** Server action for the redirect flow, used if Google's script isn't available. */
  fallbackAction: (formData: FormData) => Promise<void>;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const router = useRouter();
  // Latest handler without re-rendering Google's button whenever the parent re-renders.
  const onSignedInRef = useRef(onSignedIn);
  useEffect(() => {
    onSignedInRef.current = onSignedIn;
  }, [onSignedIn]);
  // Bumped after a failed attempt so the button re-renders with a fresh nonce.
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "signing-in" | "fallback">(
    CLIENT_ID ? "loading" : "fallback",
  );
  const [error, setError] = useState("");

  const render = useCallback(async () => {
    const google = window.google;
    if (!CLIENT_ID || !google || !slot.current) return;

    // A fresh nonce per render: Google signs the hashed value into the ID token,
    // Supabase checks it against the raw value, so a captured token can't be replayed.
    const nonce = randomNonce();
    const hashedNonce = await sha256Hex(nonce);

    google.accounts.id.initialize({
      client_id: CLIENT_ID,
      nonce: hashedNonce,
      context,
      ux_mode: "popup",
      use_fedcm_for_button: true,
      itp_support: true,
      callback: async ({ credential }) => {
        setError("");
        setState("signing-in");
        const { data, error } = await createClient().auth.signInWithIdToken({
          provider: "google",
          token: credential,
          nonce,
        });
        if (error) {
          setError("Google sign-in didn't work. Please try again.");
          setState("ready");
          setAttempt((a) => a + 1);
          return;
        }
        if (onSignedInRef.current) {
          await onSignedInRef.current();
          setState("ready");
          return;
        }
        // A brand-new teacher account: counted as a sign-up on the next public page (with cookie consent only).
        const created = Date.parse(data.user?.created_at ?? "");
        if (Math.abs(Date.parse(data.user?.last_sign_in_at ?? "") - created) < 60_000) queueServerEvent("teacher_signed_up.google");
        // Back to ?next= (our own site only), else the dashboard. The proxy (and the pages themselves) send new
        // teachers to /accept-terms, then onboarding, first.
        router.replace(safeNextPath(new URLSearchParams(window.location.search).get("next")));
        router.refresh();
      },
    });

    slot.current.replaceChildren();
    google.accounts.id.renderButton(slot.current, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      logo_alignment: "center",
      // Google's button is between 200 and 400px wide.
      width: Math.max(200, Math.min(400, Math.floor(slot.current.offsetWidth))),
    });
    setState((s) => (s === "loading" ? "ready" : s));
  }, [context, router]);

  // Connecting Claude/ChatGPT (?next=/oauth/…), often from a fresh incognito window: use the full-page
  // Google redirect. Google's pop-up/FedCM button can fail there without any message.
  useEffect(() => {
    if (safeNextPath(new URLSearchParams(window.location.search).get("next"), "").startsWith("/oauth/")) {
      setState("fallback"); // eslint-disable-line react-hooks/set-state-in-effect -- reads the URL, browser only
    }
  }, []);

  // If the script was already loaded by an earlier page, render straight away.
  useEffect(() => {
    if (window.google) void render();
  }, [render, attempt]);

  // Give up on the Google script after a while (blocked by an extension, offline, etc.).
  useEffect(() => {
    if (state !== "loading") return;
    const id = setTimeout(() => setState((s) => (s === "loading" ? "fallback" : s)), 8000);
    return () => clearTimeout(id);
  }, [state]);

  if (state === "fallback") return <FallbackButton action={fallbackAction} />;

  return (
    <div className="flex flex-col gap-3">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={() => void render()}
        onError={() => setState("fallback")}
      />
      {error && <FormAlert error={error} />}
      <div className="relative flex min-h-11 justify-center">
        {/* Google draws its button into this slot */}
        <div ref={slot} className="flex w-full justify-center" aria-busy={state !== "ready"} />
        {state === "loading" && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 mx-auto h-11 max-w-[400px] animate-pulse rounded-[4px] border border-line bg-surface"
          />
        )}
        {state === "signing-in" && (
          <div
            role="status"
            className="absolute inset-0 flex items-center justify-center rounded-[10px] bg-white/90 text-[15px] font-semibold text-ink"
          >
            Signing you in…
          </div>
        )}
      </div>
    </div>
  );
}

/** The original redirect-based button (goes via Supabase's own domain). */
function FallbackButton({ action }: { action: (formData: FormData) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        setPending(true);
        // Carry ?next= through Google and back (checked again on the server).
        const next = new URLSearchParams(window.location.search).get("next");
        if (next) e.currentTarget.next.value = next;
      }}
    >
      <input type="hidden" name="next" defaultValue="" />
      <button type="submit" disabled={pending} className={secondaryButtonClass}>
        <GoogleIcon />
        <ButtonSpinner pending={pending} pendingLabel="Opening Google…">
          Continue with Google
        </ButtonSpinner>
      </button>
    </form>
  );
}
