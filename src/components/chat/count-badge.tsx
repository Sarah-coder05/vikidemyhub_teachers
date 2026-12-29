"use client";

import { useEffect, useState } from "react";

/** A small count loaded from `src` (e.g. work to mark). Hidden when zero. */
export function CountBadge({ src, label, className = "" }: { src: string; label: string; className?: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let stop = false;
    fetch(src, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { count: 0 }))
      .then((d: { count: number }) => !stop && setCount(d.count))
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [src]);
  if (!count) return null;
  return (
    <span className={`inline-flex min-w-5 items-center justify-center rounded-full bg-[#B54708] px-1.5 text-xs font-semibold text-white tabular-nums ${className}`}>
      {count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}
