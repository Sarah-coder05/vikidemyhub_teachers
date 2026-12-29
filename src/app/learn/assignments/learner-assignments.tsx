"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { WorkFiles, WorksheetLink, type WorkFileView } from "@/components/assignments/work-files";
import { ButtonSpinner } from "@/components/loading";
import { addWorkFile, handIn, removeWorkFile, startWorkUpload } from "@/lib/assignment-actions";
import { MAX_FILES, type Chip } from "@/lib/assignment-rules";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { createClient } from "@/lib/supabase/client";
import type { AssignmentStatus } from "@/types/database";

export type LearnerItem = {
  id: string;
  status: AssignmentStatus;
  title: string;
  whenLabel: string;
  chip: Chip;
  instructions: string;
  worksheetName: string | null;
  files: WorkFileView[];
  text: string | null;
  note: string | null;
  allowFiles: boolean;
  allowText: boolean;
  scoreLabel: string | null;
  comment: string | null;
  markedLabel: string | null;
  updatedLabel: string | null;
};

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";
const chipClass: Record<Chip["tone"], string> = {
  warn: "bg-[#FEF0C7] text-[#93370D]",
  muted: "bg-surface text-muted",
  good: "bg-[#ECFDF3] text-[#067647]",
  brand: "bg-[var(--accent-soft)] text-brand-dark",
};

/** The student's (or, read-only, the parent's) assignments: cards on the left, the open one on the right. */
export function LearnerAssignments({ items, openId, readOnly, teacherFirst }: { items: LearnerItem[]; openId: string | null; readOnly: boolean; teacherFirst: string }) {
  const cur = items.find((i) => i.id === openId) ?? null;
  return (
    <div className="flex flex-wrap items-start gap-5">
      <section aria-label="Assignments" className={`box-border flex min-w-0 flex-[1_1_320px] flex-col gap-2.5 lg:max-w-[400px] ${cur ? "max-sm:hidden" : ""}`}>
        {items.map((it) => (
          <Link
            key={it.id}
            href={`/learn/assignments/${it.id}`}
            aria-current={cur?.id === it.id ? "page" : undefined}
            className={`flex flex-col gap-2 rounded-2xl bg-white p-4 text-ink no-underline ${cur?.id === it.id ? "ring-2 ring-brand" : "hover:ring-1 hover:ring-line-strong"}`}
          >
            <span className="flex items-start justify-between gap-3">
              <span className="text-[15px] font-semibold">{it.title}</span>
              <span className={`flex-none rounded-full px-2.5 py-1 text-xs font-semibold ${chipClass[it.chip.tone]}`}>{it.chip.label}</span>
            </span>
            <span className="text-[13px] text-muted">{it.whenLabel}</span>
          </Link>
        ))}
      </section>
      {cur ? (
        <Detail key={cur.id} it={cur} readOnly={readOnly} teacherFirst={teacherFirst} />
      ) : (
        <p className="m-0 min-w-0 flex-[999_1_480px] rounded-3xl bg-white p-6 text-[15px] text-muted max-sm:hidden">Choose an assignment to see it.</p>
      )}
    </div>
  );
}

function Detail({ it, readOnly, teacherFirst }: { it: LearnerItem; readOnly: boolean; teacherFirst: string }) {
  const router = useRouter();
  const [files, setFiles] = useState(it.files);
  const [text, setText] = useState(it.text ?? "");
  const [note, setNote] = useState(it.note ?? "");
  const [status, setStatus] = useState(it.status);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [pending, start] = useTransition();
  const cameraRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  const locked = readOnly || status === "marked";
  const photoCount = files.length;

  async function add(list: FileList | null) {
    setError("");
    const chosen = [...(list ?? [])];
    for (const raw of chosen) {
      if (files.length >= MAX_FILES) return setError(`You can add up to ${MAX_FILES} files.`);
      if (!ACCEPT.split(",").includes(raw.type)) {
        setError("Add a photo (JPG, PNG, WebP or HEIC) or a PDF.");
        continue;
      }
      setBusy(`Adding ${raw.name}…`);
      try {
        const f = await shrinkPhoto(raw);
        if (f.size > 10 * 1024 * 1024) {
          setError(`${raw.name} is over 10 MB. Try a smaller photo or PDF.`);
          continue;
        }
        const ticket = await startWorkUpload(it.id, { name: f.name, type: f.type, size: f.size });
        if (!ticket.ok) {
          setError(ticket.error);
          continue;
        }
        const { error: upErr } = await createClient().storage.from("assignment-files").uploadToSignedUrl(ticket.path, ticket.token, f, { contentType: f.type });
        if (upErr) {
          setError("A file didn't upload. Check your connection and try again.");
          continue;
        }
        const saved = await addWorkFile(it.id, { path: ticket.path, name: raw.name });
        if (!saved.ok) setError(saved.error);
        else setFiles((x) => [...x, saved.file]);
      } catch {
        setError("Check your connection and try again.");
      }
    }
    setBusy("");
    if (cameraRef.current) cameraRef.current.value = "";
    if (pickRef.current) pickRef.current.value = "";
  }

  return (
    <section aria-label={it.title} className="box-border flex min-w-0 flex-[999_1_480px] flex-col gap-4 rounded-3xl bg-white p-[clamp(16px,2.6vw,28px)] max-sm:rounded-none max-sm:pb-28">
      <Link href="/learn/assignments" className="hidden min-h-11 items-center gap-1 self-start text-[15px] font-semibold text-brand-dark no-underline max-sm:inline-flex">
        ‹ Assignments
      </Link>
      <span className={`self-start rounded-full px-2.5 py-1 text-[13px] font-semibold ${chipClass[it.chip.tone]}`}>{it.whenLabel}</span>
      <h2 className="m-0 text-[22px] leading-tight font-semibold">{it.title}</h2>
      <p className="m-0 text-[15px] leading-[1.55] whitespace-pre-line text-muted">{it.instructions}</p>
      {it.worksheetName && <WorksheetLink recipientId={it.id} name={it.worksheetName} />}

      {status === "marked" && (
        <div className="flex flex-col gap-1.5 rounded-2xl bg-[#ECFDF3] p-4">
          <p className="m-0 text-xl font-semibold text-[#067647]">{it.scoreLabel ? `${it.scoreLabel}` : "Marked"}</p>
          {it.comment && <p className="m-0 text-[15px] leading-[1.6] whitespace-pre-line">&ldquo;{it.comment}&rdquo;</p>}
          <p className="m-0 text-[13px] text-muted">
            From {teacherFirst}
            {it.markedLabel ? `, ${it.markedLabel}` : ""}
            {it.updatedLabel ? ` · Updated ${it.updatedLabel}` : ""}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-[20px] border border-line p-4">
        <h3 className="m-0 text-[15px] font-semibold">{readOnly ? "Their work" : "Your work"}</h3>
        <WorkFiles
          recipientId={it.id}
          files={files}
          onRemove={
            locked
              ? undefined
              : (id) =>
                  start(async () => {
                    const r = await removeWorkFile(it.id, id);
                    if (r.ok) setFiles((x) => x.filter((f) => f.id !== id));
                    else setError(r.error);
                  })
          }
        />
        {readOnly && !files.length && !it.text && <p className="m-0 text-sm text-muted">Nothing handed in yet.</p>}
        {!locked && it.allowFiles && (
          <>
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => add(e.target.files)} />
            <input ref={pickRef} type="file" accept={ACCEPT} multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => add(e.target.files)} />
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              disabled={Boolean(busy)}
              className="hidden min-h-[52px] cursor-pointer items-center justify-center gap-2.5 rounded-xl border-0 bg-[var(--accent-tint)] text-[15px] font-semibold text-brand-dark max-sm:flex"
            >
              Take a photo
            </button>
            <button
              type="button"
              onClick={() => pickRef.current?.click()}
              disabled={Boolean(busy)}
              className="min-h-12 cursor-pointer rounded-xl border border-line-strong bg-white text-[15px] font-semibold text-ink disabled:opacity-60"
            >
              <span className="max-sm:hidden">Add a photo or PDF</span>
              <span className="hidden max-sm:inline">Choose a photo or PDF</span>
            </button>
            {busy && <p className="m-0 text-sm text-muted">{busy}</p>}
            <p className="m-0 text-[13px] leading-[1.5] text-muted">Take one photo per page, in good light, with the whole page in view.</p>
          </>
        )}
        {it.allowText &&
          (locked ? (
            it.text && <div className="rounded-xl bg-[#FCFBF9] px-3.5 py-3 text-[15px] leading-[1.6] whitespace-pre-line">{it.text}</div>
          ) : (
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Your answer
              <textarea rows={6} maxLength={10000} value={text} onChange={(e) => setText(e.target.value)} className="box-border w-full resize-y rounded-xl border border-line-strong px-3.5 py-2.5 text-[15px] leading-[1.5] font-normal" />
            </label>
          ))}
        {locked ? (
          it.note && (
            <p className="m-0 text-sm text-muted">
              {readOnly ? "Their note" : "Your note"}: &ldquo;{it.note}&rdquo;
            </p>
          )
        ) : (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            <span>
              A note for {teacherFirst} <span className="font-medium text-muted">(optional)</span>
            </span>
            <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="box-border w-full resize-y rounded-xl border border-line-strong px-3.5 py-2.5 text-[15px] font-normal" />
          </label>
        )}
        {!locked && <p className="m-0 text-[13px] text-muted">Until {teacherFirst} marks it, you can add or swap photos.</p>}
      </div>

      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
      {status === "handed_in" && !readOnly && (
        <p role="status" className="m-0 rounded-xl bg-[#ECFDF3] px-4 py-3 text-[15px] font-semibold text-[#067647]">
          Handed in. {teacherFirst} will mark it and send it back to you.
        </p>
      )}
      {!locked && (
        <div className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-14 max-sm:z-10 max-sm:border-t max-sm:border-line max-sm:bg-white max-sm:px-4 max-sm:py-3">
          <button
            type="button"
            disabled={pending || Boolean(busy)}
            onClick={() =>
              start(async () => {
                setError("");
                const r = await handIn(it.id, { text, note }).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
                if (!r.ok) return setError(r.error);
                setStatus("handed_in");
                router.refresh();
              })
            }
            className="min-h-[52px] w-full cursor-pointer rounded-xl border-0 bg-brand text-base font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            <ButtonSpinner pending={pending} pendingLabel="Handing in…">
              {status === "handed_in" ? "Update what I handed in" : photoCount > 0 && it.allowFiles && !text ? `Hand in ${photoCount} ${photoCount === 1 ? "file" : "files"}` : "Hand in"}
            </ButtonSpinner>
          </button>
        </div>
      )}
    </section>
  );
}
