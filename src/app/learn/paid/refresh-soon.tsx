"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LoadError, LogoLoader } from "@/components/loading";

const EVERY_MS = 4000;
const MAX_TRIES = 15; // about a minute

/**
 * While a payment is still being confirmed: the brand loader, checking again every few seconds.
 * If Paystack still hasn't confirmed after about a minute, a short message and "Try again".
 */
export function ConfirmingPayment() {
  const router = useRouter();
  const tries = useRef(0);
  const [round, setRound] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    tries.current = 0;
    const id = setInterval(() => {
      if (++tries.current > MAX_TRIES) {
        clearInterval(id);
        setGaveUp(true);
        return;
      }
      router.refresh();
    }, EVERY_MS);
    return () => clearInterval(id);
  }, [router, round]);

  if (gaveUp) {
    return (
      <LoadError
        className="py-6"
        message="Paystack is taking longer than usual to confirm your payment. If you were charged, your class credits will still arrive."
        onRetry={() => {
          setGaveUp(false);
          setRound((r) => r + 1);
          router.refresh();
        }}
      />
    );
  }
  return <LogoLoader status="Confirming your payment…" className="py-4" />;
}
