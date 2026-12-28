"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { logOut } from "@/app/(auth)/actions";
import { inputClass, labelClass } from "@/components/auth/ui";
import { ButtonSpinner } from "@/components/loading";
import { normaliseUsername, usernameError } from "@/lib/child-sign-in";
import { changeChildPassword, removeChildSignIn, resetChildPassword, setUpChildSignIn } from "./child-actions";

const card = "box-border flex flex-col gap-4 rounded-3xl bg-white p-[clamp(18px,2.4vw,28px)]";
const primary =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[10px] border-0 bg-brand px-4 text-[15px] font-semibold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-60";
const secondary =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold text-ink hover:border-ink";
const offline = { ok: false as const, error: "Check your connection and try again." };

function Status({ ok, text }: { ok: boolean; text: string }) {
  if (!text) return null;
  return (
    <p role={ok ? "status" : "alert"} className={`m-0 text-sm font-semibold ${ok ? "text-[#067647]" : "text-[#B42318]"}`}>
      {text}
    </p>
  );
}

/** Under each child in the parent's Learners list: set up, reset or remove the child's own sign-in. */
export function ChildSignIn({ studentId, firstName, username }: { studentId: string; firstName: string; username: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "setup" | "reset" | "remove">("view");
  const [name, setName] = useState(firstName.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState({ ok: true, text: "" });
  const [pending, start] = useTransition();

  function run(action: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>) {
    setMsg({ ok: true, text: "" });
    start(async () => {
      const res = await action().catch(() => offline);
      setMsg(res.ok ? { ok: true, text: res.message ?? "Saved." } : { ok: false, text: res.error });
      if (res.ok) {
        setPw("");
        setMode("view");
        router.refresh();
      }
    });
  }

  const nameProblem = mode === "setup" && name ? usernameError(normaliseUsername(name)) : null;

  return (
    <div className="flex basis-full flex-col gap-3 rounded-xl bg-surface px-4 py-3">
      {mode === "view" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="m-0 text-sm">
            {username ? (
              <>
                {firstName} signs in with the username <strong>{username}</strong>
              </>
            ) : (
              `${firstName} doesn't have their own sign-in. With one, ${firstName} can join classes and message their teacher. You can read every message.`
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {username ? (
              <>
                <button type="button" onClick={() => setMode("reset")} className={secondary}>
                  New password
                </button>
                <button type="button" onClick={() => setMode("remove")} className={`${secondary} text-[#B42318] hover:border-[#B42318]`}>
                  Remove sign-in
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setMode("setup")} className={secondary}>
                Set up a sign-in for {firstName}
              </button>
            )}
          </div>
        </div>
      )}

      {mode === "setup" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(() => setUpChildSignIn(studentId, { username: name, password: pw }));
          }}
          className="flex flex-col gap-3"
        >
          <p className="m-0 text-sm text-muted">
            {firstName} signs in with a username and password, so no email is needed. {firstName} sees their own classes and chat only, never payments, and can&apos;t book or cancel
            classes.
          </p>
          <div>
            <label htmlFor={`un-${studentId}`} className={labelClass}>
              Username
            </label>
            <input
              id={`un-${studentId}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              required
              minLength={3}
              maxLength={30}
              aria-describedby={`un-help-${studentId}`}
              className={inputClass}
            />
            <p id={`un-help-${studentId}`} className={`mt-1 mb-0 text-[13px] ${nameProblem ? "text-[#B42318]" : "text-muted"}`}>
              {nameProblem ?? "Letters and numbers, at least 3. Usernames are lowercase."}
            </p>
          </div>
          <div>
            <label htmlFor={`pw-${studentId}`} className={labelClass}>
              Password
            </label>
            <input id={`pw-${studentId}`} type="password" minLength={8} required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputClass} />
            <p className="mt-1 mb-0 text-[13px] text-muted">At least 8 characters. Write it down for {firstName}; you can set a new one any time.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending || Boolean(nameProblem)} className={primary}>
              <ButtonSpinner pending={pending} pendingLabel="Setting up…">
                Set up sign-in
              </ButtonSpinner>
            </button>
            <button type="button" onClick={() => setMode("view")} className={secondary}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {mode === "reset" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(() => resetChildPassword(studentId, pw));
          }}
          className="flex flex-col gap-3"
        >
          <label htmlFor={`npw-${studentId}`} className={labelClass}>
            New password for {firstName}
          </label>
          <input id={`npw-${studentId}`} type="password" minLength={8} required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputClass} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={primary}>
              <ButtonSpinner pending={pending} pendingLabel="Saving…">
                Save password
              </ButtonSpinner>
            </button>
            <button type="button" onClick={() => setMode("view")} className={secondary}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {mode === "remove" && (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-sm">
            Remove {firstName}&apos;s sign-in? {firstName} won&apos;t be able to sign in. Their classes and messages stay, and you can set up a new sign-in later.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => run(() => removeChildSignIn(studentId))} className={`${primary} bg-[#B42318] hover:bg-[#912018]`}>
              <ButtonSpinner pending={pending} pendingLabel="Removing…">
                Remove sign-in
              </ButtonSpinner>
            </button>
            <button type="button" onClick={() => setMode("view")} className={secondary}>
              Keep it
            </button>
          </div>
        </div>
      )}
      <Status {...msg} />
    </div>
  );
}

/** Settings for a child signed in as themselves: who they are, their password, and signing out. */
export function ChildAccountSettings({ firstName, username, parentFirst }: { firstName: string; username: string; parentFirst: string }) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState({ ok: true, text: "" });
  const [pending, start] = useTransition();

  return (
    <div className="flex max-w-[640px] flex-col gap-5">
      <section aria-labelledby="me-heading" className={card}>
        <h2 id="me-heading" className="m-0 text-xl font-semibold">
          You
        </h2>
        <p className="m-0 text-[15px]">
          {firstName} · username <strong>{username}</strong>
        </p>
        <p className="m-0 text-sm text-muted">
          {parentFirst} looks after your account: booking and moving classes, payments, and your details. Ask {parentFirst} if something needs changing.
        </p>
      </section>
      <section aria-labelledby="pw-heading" className={card}>
        <h2 id="pw-heading" className="m-0 text-xl font-semibold">
          Password
        </h2>
        {open ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await changeChildPassword(pw).catch(() => offline);
                setMsg(res.ok ? { ok: true, text: res.message ?? "Password changed." } : { ok: false, text: res.error });
                if (res.ok) {
                  setPw("");
                  setOpen(false);
                }
              });
            }}
            className="flex flex-col gap-3"
          >
            <label htmlFor="child-new-pw" className={labelClass}>
              New password
            </label>
            <input id="child-new-pw" type="password" minLength={8} required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputClass} />
            <div className="flex gap-2">
              <button type="submit" disabled={pending} className={primary}>
                <ButtonSpinner pending={pending} pendingLabel="Saving…">
                  Save password
                </ButtonSpinner>
              </button>
              <button type="button" onClick={() => setOpen(false)} className={secondary}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className={`${secondary} self-start`}>
            Change password
          </button>
        )}
        <p className="m-0 text-sm text-muted">Forgot it? {parentFirst} can set a new one from their account.</p>
        <Status {...msg} />
      </section>
      <form action={logOut}>
        <button type="submit" className={secondary}>
          Log out
        </button>
      </form>
    </div>
  );
}
