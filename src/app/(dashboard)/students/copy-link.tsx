"use client";

import { useState } from "react";

function useCopy(url: string) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard blocked: the link is still on screen to copy by hand.
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return { copied, copy };
}

function CopyIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </svg>
  );
}

/** "Copy your link" in the page header. */
export function CopyLinkButton({ url }: { url: string }) {
  const { copied, copy } = useCopy(url);
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border-0 bg-brand px-4 text-[15px] font-semibold text-white hover:bg-brand-dark"
    >
      <CopyIcon />
      <span aria-live="polite">
        {copied ? "Link copied" : <><span className="sm:hidden">Copy link</span><span className="max-sm:hidden">Copy your link</span></>}
      </span>
    </button>
  );
}

/** The empty state's link: a read-only field, "Copy link" and "Share on WhatsApp". */
export function LinkShare({ url }: { url: string }) {
  const { copied, copy } = useCopy(url);
  const text = `Book classes with me on Vikidemy Teachers: ${url}`;
  return (
    <div className="flex w-full max-w-[460px] flex-col items-center gap-3">
      <div className="flex w-full gap-2 max-sm:flex-col">
        <label htmlFor="your-link" className="sr-only">
          Your link
        </label>
        <input
          id="your-link"
          readOnly
          value={url.replace(/^https?:\/\//, "")}
          onFocus={(e) => e.currentTarget.select()}
          className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-line-strong bg-white px-3.5 text-[15px] text-ink"
        />
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-11 flex-none cursor-pointer items-center justify-center rounded-[10px] border-0 bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark"
        >
          <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
        </button>
      </div>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm font-semibold text-brand-dark underline"
      >
        Share on WhatsApp
      </a>
    </div>
  );
}
