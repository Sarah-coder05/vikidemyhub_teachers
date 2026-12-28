"use client";

import { useState, useTransition } from "react";
import { setTeacherMessageEmails } from "./message-emails-action";

/** Settings → Profile: "Email me about new messages" (on by default). */
export function MessageEmailSetting({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <section aria-labelledby="msg-emails-heading" className="box-border flex flex-col gap-3 rounded-3xl bg-white p-6">
      <h2 id="msg-emails-heading" className="m-0 text-xl font-semibold">
        Message emails
      </h2>
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="m-0 font-semibold">Email me when a student sends a message</p>
          <p className="m-0 text-sm text-muted">If you haven&apos;t read it after 15 minutes. At most one email per chat every 3 hours, and none between 10 PM and 7 AM.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="msg-emails-heading"
          disabled={pending}
          onClick={() => {
            const next = !on;
            setOn(next);
            setError("");
            start(async () => {
              const r = await setTeacherMessageEmails(next).catch(() => ({ ok: false as const }));
              if (!r.ok) {
                setOn(!next);
                setError("We couldn't save that. Please try again.");
              }
            });
          }}
          className={`relative h-7 w-12 flex-none cursor-pointer rounded-full border-0 transition-colors ${on ? "bg-brand" : "bg-line-strong"}`}
        >
          <span className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
        </button>
      </div>
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
    </section>
  );
}
