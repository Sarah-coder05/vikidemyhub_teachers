"use client";

import { useState, useTransition } from "react";
import { setTeacherEmailSetting } from "./message-emails-action";

/** Settings → Profile: the teacher's email switches. */
export function MessageEmailSetting({ messages, dailySummary }: { messages: boolean; dailySummary: boolean }) {
  return (
    <section aria-labelledby="teacher-emails-heading" className="box-border flex flex-col gap-1 rounded-3xl bg-white p-6">
      <h2 id="teacher-emails-heading" className="m-0 mb-2 text-xl font-semibold">
        Emails
      </h2>
      <Switch
        setting="email_messages"
        initial={messages}
        title="Email me when a student sends a message"
        body="If you haven't read it after 15 minutes. At most one email per chat every 3 hours, and none between 10 PM and 7 AM."
      />
      <Switch setting="email_daily_summary" initial={dailySummary} title="Morning summary at 7 AM" body="Work waiting to be marked and assessments submitted. Not sent when there's nothing new." />
    </section>
  );
}

function Switch({ setting, initial, title, body }: { setting: "email_messages" | "email_daily_summary"; initial: boolean; title: string; body: string }) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const id = `teacher-${setting}`;
  return (
    <div className="flex flex-col gap-1 border-t border-line py-4 first-of-type:border-0">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p id={id} className="m-0 font-semibold">
            {title}
          </p>
          <p className="m-0 text-sm text-muted">{body}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={id}
          disabled={pending}
          onClick={() => {
            const next = !on;
            setOn(next);
            setError("");
            start(async () => {
              const r = await setTeacherEmailSetting(setting, next).catch(() => ({ ok: false as const }));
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
    </div>
  );
}
