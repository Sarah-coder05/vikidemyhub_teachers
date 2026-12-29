"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { LearnerAvatar } from "@/app/learn/learner-switcher";
import { WorkFiles, WorksheetLink, type WorkFileView } from "@/components/assignments/work-files";
import { ButtonSpinner } from "@/components/loading";
import { markAssignment } from "@/lib/assignment-actions";
import type { Chip } from "@/lib/assignment-rules";
import type { AssignmentStatus } from "@/types/database";

export type TeacherRow = {
  id: string;
  status: AssignmentStatus;
  title: string;
  studentName: string;
  studentFirst: string;
  parentFirst: string | null;
  subject: string | null;
  dueLabel: string;
  handedLabel: string | null;
  chip: Chip;
  instructions: string;
  worksheetName: string | null;
  files: WorkFileView[];
  text: string | null;
  note: string | null;
  outOf: number | null;
  score: number | null;
  comment: string | null;
  markedLabel: string | null;
  updatedLabel: string | null;
};

const TABS = [
  { key: "handed_in", label: "To mark" },
  { key: "set", label: "Not handed in" },
  { key: "marked", label: "Marked" },
] as const;

export const chipClass: Record<Chip["tone"], string> = {
  warn: "bg-[#FEF0C7] text-[#93370D]",
  muted: "bg-surface text-muted",
  good: "bg-[#ECFDF3] text-[#067647]",
  brand: "bg-sky-tint text-brand-dark",
};

export function TeacherAssignments({ rows, initialId }: { rows: TeacherRow[]; initialId: string | null }) {
  const start = rows.find((r) => r.id === initialId);
  const [tab, setTab] = useState<AssignmentStatus>(start?.status ?? (rows.some((r) => r.status === "handed_in") ? "handed_in" : rows.some((r) => r.status === "set") ? "set" : "marked"));
  const list = useMemo(() => rows.filter((r) => r.status === tab), [rows, tab]);
  const [selectedId, setSelectedId] = useState<string | null>(start?.id ?? list[0]?.id ?? null);
  const cur = rows.find((r) => r.id === selectedId && r.status === tab) ?? list[0] ?? null;

  return (
    <div className="flex flex-wrap items-start gap-5">
      <section aria-label="Assignments" className="box-border flex min-w-0 flex-[1_1_340px] flex-col gap-3 rounded-3xl bg-white p-4 lg:max-w-[420px]">
        <div role="tablist" aria-label="Which work" className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
          {TABS.map((t) => {
            const n = rows.filter((r) => r.status === t.key).length;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => {
                  setTab(t.key);
                  setSelectedId(null);
                }}
                className={`min-h-10 flex-1 cursor-pointer rounded-full border-0 px-3 text-sm font-semibold whitespace-nowrap ${tab === t.key ? "bg-white text-ink shadow-sm" : "bg-transparent text-muted"}`}
              >
                {t.label} <span className="tabular-nums">{n}</span>
              </button>
            );
          })}
        </div>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {list.map((r, i) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setSelectedId(r.id)}
                aria-current={cur?.id === r.id ? "true" : undefined}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border-0 px-3 py-3 text-left ${cur?.id === r.id ? "bg-sky-tint" : "bg-transparent hover:bg-surface"}`}
              >
                <LearnerAvatar name={r.studentName} index={i} size={40} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-semibold text-ink">{r.title}</span>
                  <span className="truncate text-[13px] text-muted">
                    {r.studentName} · {r.dueLabel}
                  </span>
                </span>
                <span className={`flex-none rounded-full px-2.5 py-1 text-xs font-semibold ${chipClass[r.chip.tone]}`}>{r.chip.label}</span>
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Nothing here right now.</li>}
        </ul>
      </section>
      {cur && (
        <Detail
          key={cur.id}
          r={cur}
          onMarked={() => {
            // Follow the work into the Marked tab, so the teacher sees what they sent.
            setTab("marked");
            setSelectedId(cur.id);
          }}
        />
      )}
    </div>
  );
}

function Detail({ r, onMarked }: { r: TeacherRow; onMarked: () => void }) {
  const router = useRouter();
  const [score, setScore] = useState(r.score === null ? "" : String(Number(r.score)));
  const [comment, setComment] = useState(r.comment ?? "");
  const [editing, setEditing] = useState(r.status !== "marked");
  const [msg, setMsg] = useState({ ok: true, text: "" });
  const [pending, start] = useTransition();
  const seenBy = r.parentFirst ? `${r.studentFirst} and ${r.parentFirst} will see the score and your comment.` : `${r.studentFirst} will see the score and your comment.`;

  return (
    <section aria-label={`${r.title}, ${r.studentName}`} className="box-border flex min-w-0 flex-[999_1_480px] flex-col gap-5 rounded-3xl bg-white p-[clamp(18px,2.6vw,28px)]">
      <div className="flex flex-col gap-1.5">
        <p className="m-0 text-sm text-muted">
          {r.studentName}
          {r.subject ? ` · ${r.subject}` : ""}
        </p>
        <h2 className="m-0 text-2xl font-semibold tracking-[-0.01em]">{r.title}</h2>
        <p className="m-0 text-sm text-muted">
          {r.dueLabel}
          {r.handedLabel ? ` · ${r.handedLabel}` : ""}
        </p>
        <span className={`self-start rounded-full px-2.5 py-1 text-xs font-semibold ${chipClass[r.chip.tone]}`}>{r.chip.label}</span>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="m-0 text-[15px] font-semibold">Your instructions</h3>
        <p className="m-0 text-[15px] leading-[1.6] whitespace-pre-line text-muted">{r.instructions}</p>
        {r.worksheetName && <WorksheetLink recipientId={r.id} name={r.worksheetName} />}
      </div>

      {r.status === "set" ? (
        <p className="m-0 rounded-2xl bg-surface px-4 py-3 text-[15px]">
          {r.studentFirst} hasn&apos;t handed this in yet. We&apos;ll remind them the day before it&apos;s due.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <h3 className="m-0 text-[15px] font-semibold">{r.studentFirst}&apos;s work</h3>
          <WorkFiles recipientId={r.id} files={r.files} />
          {r.text && <div className="rounded-2xl border border-line bg-[#FCFBF9] px-4 py-3 text-[15px] leading-[1.6] whitespace-pre-line">{r.text}</div>}
          {r.note && (
            <p className="m-0 text-sm text-muted">
              {r.studentFirst} wrote: &ldquo;{r.note}&rdquo;
            </p>
          )}
        </div>
      )}

      {r.status !== "set" &&
        (editing ? (
          <form
            className="flex flex-col gap-3 rounded-2xl border border-line p-4"
            onSubmit={(e) => {
              e.preventDefault();
              setMsg({ ok: true, text: "" });
              start(async () => {
                const res = await markAssignment(r.id, { score, comment }).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
                if (!res.ok) return setMsg({ ok: false, text: res.error });
                setEditing(false);
                setMsg({ ok: true, text: r.status === "marked" ? "Updated. They'll see the new mark." : `Sent back to ${r.studentFirst}.` });
                onMarked();
                router.refresh();
              });
            }}
          >
            <h3 className="m-0 text-[15px] font-semibold">{r.status === "marked" ? "Change the mark" : "Mark it"}</h3>
            {r.outOf !== null && (
              <label className="flex items-center gap-2 text-[15px] font-semibold">
                Score
                <input
                  inputMode="decimal"
                  value={score}
                  onChange={(e) => setScore(e.target.value)}
                  className="box-border h-11 w-20 rounded-[10px] border border-line-strong px-3 text-center text-base font-normal"
                  aria-describedby={`out-of-${r.id}`}
                />
                <span id={`out-of-${r.id}`} className="font-normal text-muted">
                  out of {r.outOf}
                </span>
              </label>
            )}
            <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
              Comment for {r.studentFirst}
              <textarea
                rows={4}
                maxLength={3000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="box-border w-full resize-y rounded-xl border border-line-strong px-3.5 py-2.5 text-[15px] leading-[1.5] font-normal"
              />
            </label>
            <p className="m-0 text-[13px] text-muted">{seenBy}</p>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={pending} className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark disabled:opacity-60">
                <ButtonSpinner pending={pending} pendingLabel="Sending…">
                  {r.status === "marked" ? "Save the change" : `Send back to ${r.studentFirst}`}
                </ButtonSpinner>
              </button>
              {r.status === "marked" && (
                <button type="button" onClick={() => setEditing(false)} className="min-h-11 cursor-pointer rounded-[10px] border border-line-strong bg-white px-5 text-[15px] font-semibold">
                  Cancel
                </button>
              )}
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-2 rounded-2xl bg-[#ECFDF3] p-4">
            <p className="m-0 text-lg font-semibold text-[#067647]">
              {r.score !== null && r.outOf !== null ? `Marked: ${Number(r.score)}/${r.outOf}` : "Marked"}
            </p>
            {r.comment && <p className="m-0 text-[15px] leading-[1.6] whitespace-pre-line">{r.comment}</p>}
            <p className="m-0 text-[13px] text-muted">
              {r.markedLabel ? `Sent back ${r.markedLabel}` : ""}
              {r.updatedLabel ? ` · Updated ${r.updatedLabel}` : ""}
            </p>
            <button type="button" onClick={() => setEditing(true)} className="cursor-pointer self-start border-0 bg-transparent p-0 text-sm font-semibold text-brand-dark underline">
              Correct the score or comment
            </button>
          </div>
        ))}
      {msg.text && (
        <p role={msg.ok ? "status" : "alert"} className={`m-0 text-sm font-semibold ${msg.ok ? "text-[#067647]" : "text-[#B42318]"}`}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
