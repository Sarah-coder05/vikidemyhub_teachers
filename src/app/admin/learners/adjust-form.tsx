"use client";

import { useActionState } from "react";
import { ButtonSpinner } from "@/components/loading";
import { adjustCredits } from "../actions";

/** Add or remove class credits by hand. The reason is required and saved in the credit history with the admin's name. */
export function AdjustForm({ studentId, teacherId, idSuffix }: { studentId: string; teacherId: string; idSuffix: string }) {
  const [state, action, pending] = useActionState(adjustCredits, undefined);
  return (
    <form action={action} className="flex flex-col gap-3 rounded-xl border border-line p-4">
      <p className="m-0 text-sm font-semibold">Adjust class credits</p>
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="teacherId" value={teacherId} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`direction-${idSuffix}`} className="text-xs font-semibold text-muted">
            Add or remove
          </label>
          <select id={`direction-${idSuffix}`} name="direction" className="rounded-xl border border-line-strong bg-white px-3 py-2 text-sm">
            <option value="add">Add</option>
            <option value="remove">Remove</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`amount-${idSuffix}`} className="text-xs font-semibold text-muted">
            Class credits
          </label>
          <input id={`amount-${idSuffix}`} name="amount" type="number" min={1} max={100} step={1} defaultValue={1} required className="w-24 rounded-xl border border-line-strong px-3 py-2 text-sm" />
        </div>
        <div className="flex min-w-[220px] flex-1 flex-col gap-1">
          <label htmlFor={`reason-${idSuffix}`} className="text-xs font-semibold text-muted">
            Reason (required, saved in the credit history)
          </label>
          <input id={`reason-${idSuffix}`} name="reason" required minLength={3} maxLength={500} placeholder="e.g. Teacher missed the 3 Dec class" className="rounded-xl border border-line-strong px-3 py-2 text-sm" />
        </div>
        <button type="submit" disabled={pending} className="rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-navy disabled:opacity-60">
          <ButtonSpinner pending={pending} pendingLabel="Saving…">
            Save
          </ButtonSpinner>
        </button>
      </div>
      {state && (
        <p role={state.ok ? "status" : "alert"} className={`m-0 text-sm ${state.ok ? "text-[#067647]" : "text-danger"}`}>
          {state.ok ? state.message : state.error}
        </p>
      )}
    </form>
  );
}
