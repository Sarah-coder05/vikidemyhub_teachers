"use client";

import Link from "next/link";
import { useState } from "react";
import { BankIcon } from "@/components/dashboard/nav-icons";
import { VIKIDEMY_PERCENT } from "@/lib/pricing";

export type EarningsRow = {
  id: string;
  date: string;
  student: string;
  subjects: string[];
  payer: string | null;
  credits: number;
  paid: string;
  paystackFee: string;
  vikidemyFee: string;
  /** Paid during the teacher's free month: no Vikidemy fee. */
  freeMonth: boolean;
  receives: string;
  paidOut: boolean;
  arrives: string;
};

function StatusPill({ paidOut }: { paidOut: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap ${
        paidOut ? "bg-surface text-ink" : "bg-warn-tint text-[#93370D]"
      }`}
    >
      {paidOut ? "Paid out" : "Pending"}
    </span>
  );
}

export function EarningsView({ rows, bank, publicSlug }: { rows: EarningsRow[]; bank: string | null; publicSlug: string | null }) {
  const [selectedId, setSelectedId] = useState(rows[0]?.id ?? null);
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  if (!rows.length) {
    return (
      <section className="flex flex-col items-start gap-3 rounded-3xl bg-white p-[clamp(20px,3vw,32px)]">
        <h2 className="m-0 text-xl font-semibold">No payments yet</h2>
        <p className="m-0 max-w-[560px] text-[15px] leading-[1.6] text-muted">
          When a learner buys class credits from your page, it shows here with exactly what you receive and when it reaches your bank.
        </p>
        {publicSlug ? (
          <Link href={`/t/${publicSlug}`} target="_blank" className="text-[15px] font-semibold text-brand-dark underline underline-offset-2">
            View your page
          </Link>
        ) : (
          <Link href="/settings/profile" className="text-[15px] font-semibold text-brand-dark underline underline-offset-2">
            Make your profile public so learners can find you
          </Link>
        )}
      </section>
    );
  }

  return (
    <div className="flex flex-wrap items-start gap-5">
      <section aria-labelledby="payments-heading" className="min-w-0 flex-[999_1_560px] overflow-hidden rounded-3xl bg-white">
        <h2 id="payments-heading" className="m-0 px-6 pt-6 pb-3 text-xl font-semibold">
          Payments
        </h2>

        {/* Wide screens: table */}
        <table className="w-full border-collapse text-[15px] max-md:hidden">
          <thead>
            <tr className="text-left text-[13px] text-muted">
              <th className="px-6 pb-3 font-semibold">Date</th>
              <th className="px-3 pb-3 font-semibold">Learner</th>
              <th className="px-3 pb-3 font-semibold">Bundle</th>
              <th className="px-3 pb-3 text-right font-semibold">Paid</th>
              <th className="px-3 pb-3 text-right font-semibold">You receive</th>
              <th className="px-6 pb-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const on = r.id === selectedId;
              return (
                <tr
                  key={r.id}
                  onClick={() => setSelectedId(r.id)}
                  className={`cursor-pointer border-t border-line ${on ? "bg-sky-tint" : "hover:bg-surface"}`}
                >
                  <td className="px-6 py-4 whitespace-nowrap">{r.date}</td>
                  <td className="px-3 py-4">
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSelectedId(r.id)}
                      className="cursor-pointer border-0 bg-transparent p-0 text-left text-[15px] font-semibold text-brand-dark"
                    >
                      {r.student}
                    </button>
                  </td>
                  <td className="px-3 py-4 whitespace-nowrap">{r.credits} class credits</td>
                  <td className="px-3 py-4 text-right tabular-nums">{r.paid}</td>
                  <td className="px-3 py-4 text-right font-semibold tabular-nums">{r.receives}</td>
                  <td className="px-6 py-4">
                    <StatusPill paidOut={r.paidOut} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Phones: list */}
        <ul className="m-0 hidden list-none flex-col p-0 max-md:flex">
          {rows.map((r) => {
            const on = r.id === selectedId;
            return (
              <li key={r.id} className="border-t border-line">
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelectedId(r.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 border-0 px-5 py-4 text-left text-ink ${
                    on ? "bg-sky-tint" : "bg-white"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-brand-dark">{r.student}</span>
                    <span className="block text-[13px] text-muted">
                      {r.date} · {r.credits} credits · paid {r.paid}
                    </span>
                  </span>
                  <span className="flex flex-none flex-col items-end gap-1">
                    <span className="font-semibold tabular-nums">{r.receives}</span>
                    <StatusPill paidOut={r.paidOut} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {selected && (
        <aside
          aria-labelledby="breakdown-heading"
          aria-live="polite"
          className="sticky top-6 flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-3xl bg-white p-6 shadow-[0_12px_32px_rgba(16,24,40,0.06)] max-[960px]:static"
        >
          <div className="flex items-start justify-between gap-3">
            <h2 id="breakdown-heading" className="m-0 text-xl font-semibold">
              Payment breakdown
            </h2>
            <StatusPill paidOut={selected.paidOut} />
          </div>
          <div>
            <p className="m-0 font-semibold">
              {selected.payer && selected.payer.split(" ")[0] !== selected.student
                ? `${selected.payer} bought ${selected.credits} class credits for ${selected.student}`
                : `${selected.student} bought ${selected.credits} class credits`}
            </p>
            <p className="m-0 text-sm text-muted">
              For {selected.student} · {selected.date}
            </p>
            {selected.subjects.length > 0 && (
              <p className="mt-1.5 mb-0 text-sm">
                <span className="text-muted">Classes for:</span> <span className="font-semibold">{selected.subjects.join(", ")}</span>
              </p>
            )}
          </div>
          <dl className="m-0 flex flex-col gap-2.5 rounded-2xl bg-surface p-4 text-[15px]">
            <div className="flex justify-between gap-3">
              <dt>Learner paid</dt>
              <dd className="m-0 font-semibold tabular-nums">{selected.paid}</dd>
            </div>
            <div className="flex justify-between gap-3 text-muted">
              <dt>Paystack fee</dt>
              <dd className="m-0 tabular-nums">− {selected.paystackFee}</dd>
            </div>
            <div className="flex justify-between gap-3 text-muted">
              <dt>{selected.freeMonth ? "Vikidemy (free month)" : `Vikidemy (${VIKIDEMY_PERCENT}%)`}</dt>
              <dd className="m-0 tabular-nums">{selected.freeMonth ? "No fee" : `− ${selected.vikidemyFee}`}</dd>
            </div>
            <div className="mt-1 flex items-end justify-between gap-3 border-t border-line pt-3">
              <dt className="font-semibold">You receive</dt>
              <dd className="m-0 text-[28px] leading-none font-bold text-brand tabular-nums">{selected.receives}</dd>
            </div>
          </dl>
          <p className="m-0 flex items-center gap-2 text-sm text-muted">
            <span className="text-brand">
              <BankIcon size={18} />
            </span>
            {selected.paidOut ? "Paid" : "Arrives"} {bank ? `in ${bank}` : ""} {selected.paidOut ? `around ${selected.arrives}` : `on ${selected.arrives}`}
          </p>
          <Link
            href={`/earnings/receipt/${selected.id}`}
            target="_blank"
            className="flex min-h-12 items-center justify-center rounded-[12px] border border-line-strong bg-white text-[15px] font-semibold text-ink hover:border-ink"
          >
            Download receipt (PDF)
          </Link>
        </aside>
      )}
    </div>
  );
}
