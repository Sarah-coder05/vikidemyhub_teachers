"use client";

import { useState } from "react";
import { ButtonSpinner } from "@/components/loading";
import { reportReview } from "./review-actions";

/** "Report" on a public review: tell us why it's unfair. Reviews stay up until Vikidemy checks them. */
export function ReportReview({ bookingId, reported }: { bookingId: string; reported: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">(reported ? "sent" : "idle");
  const [error, setError] = useState("");

  if (state === "sent") return <span className="text-[13px] font-semibold text-muted">Reported. We&apos;ll check it.</span>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 cursor-pointer border-0 bg-transparent px-2 text-sm font-semibold text-muted underline underline-offset-2 hover:text-ink">
        Report
      </button>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        setState("sending");
        const res = await reportReview(bookingId, reason).catch(() => ({ error: "Couldn't send your report. Please try again." }));
        if ("error" in res) {
          setError(res.error);
          setState("idle");
        } else setState("sent");
      }}
      className="flex w-full flex-col gap-2"
    >
      <label htmlFor={`rr-${bookingId}`} className="text-sm font-semibold">
        Why is this review unfair?
      </label>
      <textarea
        id={`rr-${bookingId}`}
        rows={2}
        maxLength={500}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        className="box-border w-full rounded-[10px] border border-line-strong px-3 py-2 text-[15px]"
      />
      {error && (
        <p role="alert" className="m-0 text-sm text-[#B42318]">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={state === "sending"} aria-busy={state === "sending"} className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-ink px-4 text-sm font-semibold text-white disabled:opacity-70">
          <ButtonSpinner pending={state === "sending"} pendingLabel="Sending…">
            Send report
          </ButtonSpinner>
        </button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-11 cursor-pointer rounded-[10px] border border-line-strong bg-white px-4 text-sm font-semibold text-ink">
          Cancel
        </button>
      </div>
      <p className="m-0 text-[13px] text-muted">Reviews stay up while we check them. We remove reviews that are abusive, false or not about your teaching.</p>
    </form>
  );
}
