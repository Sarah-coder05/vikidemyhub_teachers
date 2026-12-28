"use client";

import { useTransition } from "react";
import { ButtonSpinner } from "@/components/loading";
import { setReportStatus } from "./actions";

export function StatusButton({ reportId, status }: { reportId: string; status: "open" | "closed" }) {
  const [pending, start] = useTransition();
  const next = status === "open" ? "closed" : "open";
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => void (await setReportStatus(reportId, next)))}
      className={`min-h-11 cursor-pointer rounded-[10px] px-4 text-[15px] font-semibold ${status === "open" ? "border-0 bg-brand text-white hover:bg-brand-dark" : "border border-line-strong bg-white text-ink"}`}
    >
      <ButtonSpinner pending={pending} pendingLabel="Saving…">
        {status === "open" ? "Mark as dealt with" : "Open again"}
      </ButtonSpinner>
    </button>
  );
}
