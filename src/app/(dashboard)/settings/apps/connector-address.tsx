"use client";

import { useState } from "react";

/** The connector address in a read-only field, with a Copy button. */
export function ConnectorAddress({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard blocked: the address is still on screen to copy by hand.
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="flex w-full max-w-[560px] gap-2 max-sm:flex-col">
      <label htmlFor="connector-url" className="sr-only">
        Connector address
      </label>
      <input
        id="connector-url"
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-line-strong bg-surface px-3.5 font-mono text-[15px] text-ink"
      />
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-11 flex-none cursor-pointer items-center justify-center rounded-[10px] border-0 bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark"
      >
        <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
}
