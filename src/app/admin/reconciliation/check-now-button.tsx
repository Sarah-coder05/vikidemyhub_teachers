"use client";

import { useTransition } from "react";
import { ButtonSpinner } from "@/components/loading";
import { checkPaystackNow } from "../actions";

export function CheckNowButton() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => checkPaystackNow())}
      className="rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy disabled:opacity-60"
    >
      <ButtonSpinner pending={pending} pendingLabel="Checking Paystack…">
        Check Paystack now
      </ButtonSpinner>
    </button>
  );
}
