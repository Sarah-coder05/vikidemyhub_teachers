"use client";

import { useEffect, useState } from "react";

export function formatClock(totalSeconds: number) {
  const mm = Math.floor(totalSeconds / 60);
  const ss = totalSeconds % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

/** A ticking mm:ss timer that starts at `startSeconds`. */
export function LiveClock({ startSeconds = 0 }: { startSeconds?: number }) {
  const [secs, setSecs] = useState(startSeconds);

  useEffect(() => {
    const id = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  return <span suppressHydrationWarning>{formatClock(secs)}</span>;
}
