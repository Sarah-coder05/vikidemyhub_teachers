"use client";

import { useEffect, useState } from "react";
import { ButtonSpinner } from "@/components/loading";

/** How long "All changes saved" stays on screen after a save. */
const SAVED_VISIBLE_MS = 30_000;

/**
 * The dark bar at the bottom of a settings page.
 * Hidden until something changes. After a save it says so for 30 seconds, with an Undo button
 * that puts back what was there before; if Undo isn't clicked, the bar slides away.
 * Discarding unsaved changes hides it straight away.
 */
export function SaveBar({
  dirty,
  pending,
  savedAt,
  text,
  error,
  onDiscard,
  onUndo,
  onSave,
  saveLabel = "Save changes",
}: {
  dirty: boolean;
  pending: boolean;
  /** Date.now() of the last successful save, or null. */
  savedAt: number | null;
  /** Override the default text (e.g. an error, or a more specific success message). */
  text?: string;
  error?: boolean;
  onDiscard: () => void;
  /** Puts back what was saved before the last save. Offered for 30 seconds after saving. */
  onUndo?: () => void;
  /** Leave out to make Save a form submit button. */
  onSave?: () => void;
  saveLabel?: string;
}) {
  const [expired, setExpired] = useState<number | null>(null);
  useEffect(() => {
    if (!savedAt) return;
    const t = setTimeout(() => setExpired(savedAt), SAVED_VISIBLE_MS);
    return () => clearTimeout(t);
  }, [savedAt]);

  const recentlySaved = savedAt !== null && expired !== savedAt;
  const visible = dirty || pending || Boolean(error) || recentlySaved;
  const message = text ?? (dirty ? "You have unsaved changes" : "All changes saved");
  const canUndo = !dirty && !pending && recentlySaved && Boolean(onUndo);

  return (
    <div
      inert={!visible}
      aria-hidden={!visible || undefined}
      className={`sticky bottom-4 z-[5] flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink py-3 pr-3 pl-5 text-white shadow-[0_16px_40px_rgba(16,24,40,0.3)] transition-[opacity,translate] duration-300 max-sm:gap-2 max-sm:py-2.5 max-sm:pl-4 motion-reduce:transition-none ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"
      }`}
    >
      <span role="status" className={`text-[15px] ${error ? "font-semibold text-[#FDA29B]" : ""}`}>
        {visible ? message : ""}
      </span>
      <div className="flex gap-2">
        {canUndo ? (
          <button
            type="button"
            onClick={onUndo}
            className="min-h-11 cursor-pointer rounded-[10px] border border-white/30 bg-transparent px-4 text-[15px] font-semibold text-white hover:border-white"
          >
            Undo
          </button>
        ) : (
          <button
            type="button"
            onClick={onDiscard}
            disabled={!dirty || pending}
            className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-transparent px-4 text-[15px] font-semibold text-line disabled:cursor-default disabled:opacity-50"
          >
            Discard
          </button>
        )}
        <button
          type={onSave ? "button" : "submit"}
          onClick={onSave}
          disabled={!dirty || pending}
          className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-sky px-[22px] text-[15px] font-semibold text-ink disabled:cursor-default disabled:opacity-60"
        >
          <ButtonSpinner pending={pending} pendingLabel="Saving…">
            {saveLabel}
          </ButtonSpinner>
        </button>
      </div>
    </div>
  );
}
