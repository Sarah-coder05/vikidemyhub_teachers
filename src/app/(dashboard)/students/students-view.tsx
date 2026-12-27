"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { STATUS_FILTERS, STATUS_LABEL, type StudentStatus } from "@/lib/students";
import type { StudentRow } from "@/lib/students-data";
import { StatusChip, StudentAvatar } from "./ui";

/** A row with its dates already written out in the teacher's time zone (by the server). */
export type ListRow = StudentRow & { next: string | null; last: string | null };

type Filter = "all" | StudentStatus;

export function StudentsView({ rows }: { rows: ListRow[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: rows.length, active: 0, running_low: 0, nothing_booked: 0, out: 0 };
    for (const r of rows) c[r.status] += 1;
    return c;
  }, [rows]);

  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => (filter === "all" || r.status === filter) && (!q || r.name.toLowerCase().includes(q)));
  const tabs: { key: Filter; label: string }[] = [{ key: "all", label: "All" }, ...STATUS_FILTERS.map((s) => ({ key: s, label: STATUS_LABEL[s] }))];

  return (
    <section aria-label="Your students" className="flex flex-col gap-4 rounded-3xl bg-white p-[clamp(16px,2.4vw,24px)] max-sm:bg-transparent max-sm:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filter students" className="flex gap-2 overflow-x-auto [scrollbar-width:none] max-sm:-mx-4 max-sm:px-4">
          {tabs.map((t) => {
            const on = filter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setFilter(t.key)}
                className={`inline-flex min-h-10 flex-none cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-semibold ${
                  on ? "border-ink bg-ink text-white" : "border-line-strong bg-white text-ink hover:border-ink"
                }`}
              >
                {t.label}
                <span className={`rounded-full px-1.5 text-xs ${on ? "bg-white/20" : "bg-surface text-muted"}`}>{counts[t.key]}</span>
              </button>
            );
          })}
        </div>
        <label className="relative flex min-w-[220px] flex-[0_1_280px] max-sm:flex-1">
          <span className="sr-only">Search by name</span>
          <svg aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name"
            className="min-h-10 w-full rounded-[10px] border border-line-strong bg-white pr-3 pl-9 text-[15px]"
          />
        </label>
      </div>

      {shown.length === 0 ? (
        <p className="m-0 rounded-2xl bg-surface p-6 text-center text-[15px] text-muted">
          {q ? `No students match "${query.trim()}".` : `No students are ${STATUS_LABEL[filter as StudentStatus]?.toLowerCase() ?? "here"} right now.`}
        </p>
      ) : (
        <>
          <table className="w-full border-collapse text-left text-[15px] max-[900px]:hidden">
            <thead>
              <tr className="text-[13px] text-muted">
                <th className="border-b border-line py-2.5 pr-3 font-semibold">Student</th>
                <th className="border-b border-line py-2.5 pr-3 font-semibold">Subject</th>
                <th className="border-b border-line py-2.5 pr-3 font-semibold">Class credits</th>
                <th className="border-b border-line py-2.5 pr-3 font-semibold">Next class</th>
                <th className="border-b border-line py-2.5 pr-3 font-semibold">Last class</th>
                <th className="border-b border-line py-2.5 pr-3 font-semibold">Status</th>
                <th className="border-b border-line py-2.5">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-3">
                      <StudentAvatar id={r.id} name={r.name} />
                      <div className="min-w-0">
                        <p className="m-0 flex items-center gap-2 font-semibold">
                          {r.name}
                          {r.isNew && <span className="rounded-full bg-sky-tint px-2 py-0.5 text-xs font-semibold text-brand-dark">New</span>}
                        </p>
                        <p className="m-0 text-[13px] text-muted">{r.who}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-3">
                    <p className="m-0">{r.subject ?? "—"}</p>
                    {r.grade && <p className="m-0 text-[13px] text-muted">{r.grade}</p>}
                  </td>
                  <td className="py-3 pr-3">
                    <p className="m-0 font-semibold">{r.toBook} to book</p>
                    <p className="m-0 text-[13px] text-muted">{r.booked} booked</p>
                  </td>
                  <td className="py-3 pr-3">{r.next ?? <span className="text-muted">Not booked</span>}</td>
                  <td className="py-3 pr-3">{r.last ?? <span className="text-muted">No classes yet</span>}</td>
                  <td className="py-3 pr-3">
                    <StatusChip status={r.status} />
                  </td>
                  <td className="py-3 text-right">
                    <Link
                      href={`/students/${r.id}`}
                      aria-label={`Open ${r.name}`}
                      className="inline-flex min-h-10 items-center rounded-[10px] border border-line-strong px-3.5 text-sm font-semibold text-ink hover:border-ink"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="m-0 hidden list-none flex-col gap-3 p-0 max-[900px]:flex">
            {shown.map((r) => (
              <li key={r.id}>
                <Link href={`/students/${r.id}`} className="flex flex-col gap-2.5 rounded-2xl bg-white p-4 text-ink shadow-[0_1px_2px_rgba(16,24,40,0.06)] max-sm:border max-sm:border-line">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <StudentAvatar id={r.id} name={r.name} />
                      <div className="min-w-0">
                        <p className="m-0 flex items-center gap-2 font-semibold">
                          {r.name}
                          {r.isNew && <span className="rounded-full bg-sky-tint px-2 py-0.5 text-xs font-semibold text-brand-dark">New</span>}
                        </p>
                        <p className="m-0 text-[13px] text-muted">{[r.subject, r.grade].filter(Boolean).join(" · ") || r.who}</p>
                      </div>
                    </div>
                    <StatusChip status={r.status} />
                  </div>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="font-semibold">
                      {r.toBook} to book · {r.booked} booked
                    </span>
                    <span className="text-muted">{r.next ?? "Not booked"}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="m-0 text-[13px] text-muted">
        Running low means 2 class credits or fewer left, booked or not. Parents get one reminder email; you don&apos;t need to chase them.
      </p>
    </section>
  );
}
