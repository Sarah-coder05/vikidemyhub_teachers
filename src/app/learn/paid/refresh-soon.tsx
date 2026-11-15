"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** While a payment is still being confirmed, check again every few seconds (up to about a minute). */
export function RefreshSoon() {
  const router = useRouter();
  const tries = useRef(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (++tries.current > 15) return clearInterval(id);
      router.refresh();
    }, 4000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
