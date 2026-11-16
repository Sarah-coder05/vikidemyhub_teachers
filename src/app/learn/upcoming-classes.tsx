"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { classTime, learnerOptions } from "@/lib/slots";
import { useDeviceTimeZone } from "@/lib/use-time-zone";
import { cancelClass } from "./actions";

export type UpcomingClass = { id: string; startsAt: string; studentId: string; teacherId: string };

/** A student's booked classes with one teacher, with Reschedule and Cancel (following the class rules). */
export function UpcomingClasses({ classes, nowIso }: { classes: UpcomingClass[]; nowIso: string }) {
  const zone = useDeviceTimeZone();
  const router = useRouter();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  if (!classes.length) return null;
  if (!zone) return <div aria-busy="true" className="h-12" />;
  const now = new Date(nowIso);

  function cancel(id: string) {
    setError("");
    start(async () => {
      const res = await cancelClass(id).catch(() => ({ ok: false as const, error: "We couldn't cancel. Check your connection and try again." }));
      if (res.ok) setConfirming(null);
      else setError(res.error);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-[13px] font-semibold tracking-[0.04em] text-muted uppercase">Booked</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {classes.map((c) => {
          const { canCancel, canReschedule } = learnerOptions(c.startsAt, now);
          const isConfirming = confirming === c.id;
          return (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl bg-surface px-4 py-2.5">
              <span className="text-[15px] font-semibold">{classTime(c.startsAt, zone, { weekday: "short" })}</span>
              {isConfirming ? (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm">Cancel this class? It goes back into the bundle.</span>
                  <button
                    type="button"
                    onClick={() => cancel(c.id)}
                    disabled={pending}
                    className="min-h-10 cursor-pointer rounded-[10px] border-0 bg-[#B42318] px-3.5 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {pending ? "Cancelling…" : "Yes, cancel"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(null)}
                    className="min-h-10 cursor-pointer rounded-[10px] border border-line-strong bg-white px-3.5 text-sm font-semibold"
                  >
                    Keep it
                  </button>
                </span>
              ) : (
                <span className="flex flex-wrap items-center gap-2">
                  {canReschedule ? (
                    <Link
                      href={`/learn/book/${c.studentId}/${c.teacherId}?move=${c.id}`}
                      className="inline-flex min-h-10 items-center rounded-[10px] border border-line-strong bg-white px-3.5 text-sm font-semibold text-ink hover:border-ink"
                    >
                      Reschedule
                    </Link>
                  ) : (
                    <span className="text-[13px] text-muted">Starts within the hour</span>
                  )}
                  {canCancel ? (
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setConfirming(c.id);
                      }}
                      className="min-h-10 cursor-pointer rounded-[10px] border border-line-strong bg-white px-3.5 text-sm font-semibold text-[#B42318] hover:border-[#B42318]"
                    >
                      Cancel
                    </button>
                  ) : (
                    canReschedule && <span className="text-[13px] text-muted">Too late to cancel</span>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
    </div>
  );
}
