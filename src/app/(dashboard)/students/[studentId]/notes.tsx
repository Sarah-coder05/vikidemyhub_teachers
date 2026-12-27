"use client";

import { useState, useTransition } from "react";
import { ButtonSpinner } from "@/components/loading";
import { saveStudentNote } from "./actions";

const NOTE_MAX = 5000;

export function StudentNotes({ studentId, firstName, isSelf, initial }: { studentId: string; firstName: string; isSelf: boolean; initial: string | null }) {
  const [body, setBody] = useState(initial ?? "");
  const [saved, setSaved] = useState(initial ?? "");
  const [everSaved, setEverSaved] = useState(initial !== null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = body !== saved;

  function save() {
    setError(null);
    start(async () => {
      const r = await saveStudentNote(studentId, body);
      if (r.ok) {
        setSaved(body);
        setEverSaved(true);
      } else setError(r.error);
    });
  }

  const status = error ? error : dirty ? "Not saved yet" : everSaved ? "Saved" : "Not saved yet";
  return (
    <section aria-labelledby="notes-heading" className="flex flex-col gap-3 rounded-3xl bg-white p-6">
      <div>
        <h2 id="notes-heading" className="m-0 text-lg font-semibold">
          Your notes on {firstName}
        </h2>
        <p className="mt-1 mb-0 text-[13px] text-muted">
          Only you can see these. {isSelf ? `${firstName} can't.` : `${firstName} and their parent can't.`}
        </p>
      </div>
      <label htmlFor="student-notes" className="sr-only">
        Your notes on {firstName}
      </label>
      <textarea
        id="student-notes"
        value={body}
        maxLength={NOTE_MAX}
        rows={6}
        onChange={(e) => setBody(e.target.value)}
        placeholder={`What ${firstName} enjoys, what to work on, exam dates…`}
        className="min-h-[140px] w-full resize-y rounded-xl border border-line-strong p-3 text-[15px] leading-[1.5]"
      />
      <div className="flex items-center justify-between gap-3">
        <p aria-live="polite" className={`m-0 text-[13px] ${error ? "text-danger" : "text-muted"}`}>
          {status}
        </p>
        <button
          type="button"
          onClick={save}
          disabled={pending || !dirty}
          aria-busy={pending}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-line-strong bg-white px-4 text-sm font-semibold text-ink hover:border-ink disabled:cursor-default disabled:opacity-60"
        >
          <ButtonSpinner pending={pending} pendingLabel="Saving…">
            Save notes
          </ButtonSpinner>
        </button>
      </div>
    </section>
  );
}
