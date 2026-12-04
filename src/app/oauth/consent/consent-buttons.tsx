"use client";

import { useFormStatus } from "react-dom";
import { primaryButtonClass, secondaryButtonClass } from "@/components/auth/ui";
import { ButtonSpinner } from "@/components/loading";

/** Allow / Deny: both disabled while the answer is sent, with a spinner on the one pressed. */
export function ConsentButtons() {
  const { pending, data } = useFormStatus();
  const choice = data?.get("decision");
  return (
    <div className="flex flex-col gap-2.5">
      <button type="submit" name="decision" value="approve" disabled={pending} aria-busy={pending && choice === "approve"} className={primaryButtonClass}>
        <ButtonSpinner pending={pending && choice === "approve"} pendingLabel="Connecting…">
          Allow
        </ButtonSpinner>
      </button>
      <button type="submit" name="decision" value="deny" disabled={pending} aria-busy={pending && choice === "deny"} className={secondaryButtonClass}>
        <ButtonSpinner pending={pending && choice === "deny"} pendingLabel="Declining…">
          Deny
        </ButtonSpinner>
      </button>
    </div>
  );
}
