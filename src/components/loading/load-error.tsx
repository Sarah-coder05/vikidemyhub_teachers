"use client";

import { useState } from "react";
import { ButtonSpinner } from "./button-spinner";

/** Shown in place of a loader when loading fails: a short message and "Try again". */
export function LoadError({
  message = "We couldn't load this page.",
  onRetry,
  tone = "light",
  className = "",
}: {
  message?: string;
  onRetry: () => void | Promise<void>;
  tone?: "light" | "dark";
  className?: string;
}) {
  const [retrying, setRetrying] = useState(false);
  const dark = tone === "dark";
  return (
    <div role="alert" className={`flex flex-col items-center justify-center gap-4 px-6 py-16 text-center ${className}`}>
      <p className={`m-0 max-w-[420px] text-base leading-[1.6] ${dark ? "text-on-dark" : "text-muted"}`}>
        {message} Check your connection and try again.
      </p>
      <button
        type="button"
        disabled={retrying}
        aria-busy={retrying}
        onClick={async () => {
          setRetrying(true);
          try {
            await onRetry();
          } finally {
            setRetrying(false);
          }
        }}
        className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark disabled:cursor-default disabled:opacity-80"
      >
        <ButtonSpinner pending={retrying} pendingLabel="Trying again…">
          Try again
        </ButtonSpinner>
      </button>
    </div>
  );
}
