"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ArrowRightIcon } from "@/components/dashboard/nav-icons";
import { planMove } from "@/lib/learner-rules";
import { moveClasses } from "../actions";
import { ButtonSpinner } from "@/components/loading";

type Kid = { id: string; name: string; creditsLeft: number };

/** "Move unused class credits" button and its dialog. Only class credits not yet booked move, between children on this account, same teacher. */
export function MoveClassesButton({ from, others, teacherId, teacherFirst }: { from: Kid; others: Kid[]; teacherId: string; teacherFirst: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [toId, setToId] = useState(others[0]?.id ?? "");
  const [count, setCount] = useState(1);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [pending, start] = useTransition();
  const to = others.find((o) => o.id === toId) ?? others[0];
  const plan = planMove(from.creditsLeft, to?.creditsLeft ?? 0, count);

  function openDialog() {
    setCount((c) => Math.min(Math.max(1, c), Math.max(1, from.creditsLeft)));
    setError("");
    setDone("");
    dialog.current?.showModal();
  }

  function move() {
    if (!to || !plan.ok) return;
    setError("");
    start(async () => {
      const res = await moveClasses(from.id, to.id, teacherId, count).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      if (res.ok) {
        setDone(`Moved ${count} ${count === 1 ? "class credit" : "class credits"} to ${to.name}. We've let ${teacherFirst} know.`);
        dialog.current?.close();
        router.refresh();
      } else setError(res.error);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border border-line-strong bg-white px-4 text-[15px] font-semibold text-ink hover:border-ink"
      >
        <ArrowRightIcon size={18} />
        Move unused class credits
      </button>
      {done && (
        <p role="status" className="m-0 w-full text-sm font-semibold text-[#067647]">
          {done}
        </p>
      )}
      <dialog
        ref={dialog}
        aria-labelledby={`move-title-${from.id}`}
        className="m-auto w-[min(440px,calc(100vw-32px))] rounded-3xl border-0 p-0 backdrop:bg-ink/50"
      >
        <div className="flex flex-col gap-4 p-6">
          <h2 id={`move-title-${from.id}`} className="m-0 text-xl font-semibold">
            Move unused class credits to another child
          </h2>
          <p className="m-0 text-sm text-muted">Only class credits not yet booked can move, to another child on your account, for classes with {teacherFirst}.</p>

          <div className="flex items-end gap-3">
            <div className="flex-1">
              <p className="m-0 mb-2 text-sm font-semibold">From</p>
              <p className="m-0 flex min-h-12 items-center rounded-[12px] bg-surface px-4 text-[15px] font-semibold">{from.name}</p>
            </div>
            <span aria-hidden="true" className="mb-3.5 text-muted">
              <ArrowRightIcon size={20} />
            </span>
            <div className="flex-1">
              <label htmlFor={`move-to-${from.id}`} className="mb-2 block text-sm font-semibold">
                To
              </label>
              <select
                id={`move-to-${from.id}`}
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                className="box-border min-h-12 w-full rounded-[12px] border border-line-strong bg-white px-3 text-[15px]"
              >
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p id={`move-count-${from.id}`} className="m-0 mb-2 text-sm font-semibold">
              How many class credits
            </p>
            <div role="group" aria-labelledby={`move-count-${from.id}`} className="inline-flex items-center gap-2">
              <button
                type="button"
                aria-label="One fewer"
                disabled={count <= 1}
                onClick={() => setCount((c) => Math.max(1, c - 1))}
                className="size-11 cursor-pointer rounded-full border border-line-strong bg-white text-xl disabled:opacity-40"
              >
                −
              </button>
              <output aria-live="polite" className="min-w-10 text-center text-2xl font-semibold tabular-nums">
                {count}
              </output>
              <button
                type="button"
                aria-label="One more"
                disabled={count >= from.creditsLeft}
                onClick={() => setCount((c) => Math.min(from.creditsLeft, c + 1))}
                className="size-11 cursor-pointer rounded-full border border-line-strong bg-white text-xl disabled:opacity-40"
              >
                +
              </button>
              <span className="text-sm text-muted">of {from.creditsLeft} unbooked</span>
            </div>
          </div>

          {plan.ok && to && (
            <dl className="m-0 grid grid-cols-2 gap-3 rounded-2xl bg-surface p-4 text-sm">
              <div>
                <dt className="text-muted">{from.name} after</dt>
                <dd className="m-0 text-lg font-semibold">{plan.fromAfter} {plan.fromAfter === 1 ? "class credit" : "class credits"}</dd>
              </div>
              <div>
                <dt className="text-muted">{to.name} after</dt>
                <dd className="m-0 text-lg font-semibold">{plan.toAfter} {plan.toAfter === 1 ? "class credit" : "class credits"}</dd>
              </div>
            </dl>
          )}
          {(error || (!plan.ok && plan.error)) && (
            <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
              {error || (!plan.ok ? plan.error : "")}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={move}
              disabled={pending || !plan.ok || !to}
              className="inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-[12px] border-0 bg-brand px-4 text-[15px] font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              <ButtonSpinner pending={pending} pendingLabel="Moving…">
                {`Move ${count} ${count === 1 ? "class credit" : "class credits"} to ${to?.name ?? ""}`}
              </ButtonSpinner>
            </button>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="inline-flex min-h-12 cursor-pointer items-center rounded-[12px] border border-line-strong bg-white px-4 text-[15px] font-semibold"
            >
              Cancel
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
