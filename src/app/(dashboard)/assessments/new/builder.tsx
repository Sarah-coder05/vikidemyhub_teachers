"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { LearnerAvatar } from "@/app/learn/learner-switcher";
import { PaperclipIcon } from "@/components/dashboard/nav-icons";
import { ButtonSpinner } from "@/components/loading";
import { createAssessment, readQuestionFile, startAssessmentUpload, teacherImageUrl } from "@/lib/assessment-actions";
import { LETTERS, MAX_OPTIONS, MIN_OPTIONS, parseQuestionText, questionIssues, TIME_LIMITS, USE_AS, type Question, type UseAs } from "@/lib/assessment-rules";
import { createClient } from "@/lib/supabase/client";

type Mode = "type" | "paste" | "pdf" | "sheet";
type Draft = Question & { key: string; imagePath?: string | null; imageUrl?: string | null };

const MODES: { key: Mode; label: string; hint: string }[] = [
  { key: "type", label: "Type questions", hint: "Write each question and tick the right answer." },
  { key: "paste", label: "Paste or upload", hint: "From Word, Excel or a note you already have." },
  { key: "pdf", label: "Upload a PDF", hint: "A test or past paper typed on a computer." },
  { key: "sheet", label: "Past paper + answer sheet", hint: "A scanned or photographed paper, used as it is." },
];

let n = 0;
const blank = (position: number): Draft => ({ key: `q${++n}`, position, text: "", options: ["", "", "", ""], correct: null, marks: 1, explanation: "" });
const input = "box-border h-11 w-full rounded-[10px] border border-line-strong px-3 text-[15px] font-normal focus:border-brand focus:outline-2 focus:outline-offset-1 focus:outline-brand";

async function upload(kind: Parameters<typeof startAssessmentUpload>[0], file: File) {
  const ticket = await startAssessmentUpload(kind, { name: file.name, type: file.type || (file.name.endsWith(".csv") ? "text/csv" : ""), size: file.size });
  if (!ticket.ok) return ticket;
  const { error } = await createClient().storage.from("assessment-files").uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: ticket.contentType });
  return error ? { ok: false as const, error: "The file didn't upload. Check your connection and try again." } : { ok: true as const, path: ticket.path };
}

export function AssessmentBuilder({ students, preselected }: { students: { id: string; fullName: string; firstName: string }[]; preselected: string[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("type");
  const [qs, setQs] = useState<Draft[]>([blank(1)]);
  const [found, setFound] = useState<string>("");
  const [pasted, setPasted] = useState("");
  const [paper, setPaper] = useState<{ path: string; name: string } | null>(null);
  const [count, setCount] = useState(10);
  const [key, setKey] = useState<(number | null)[]>(Array(10).fill(null));
  const [title, setTitle] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set(preselected.length ? preselected : students.length === 1 ? [students[0].id] : []));
  const [useAs, setUseAs] = useState<UseAs>("practice");
  const [limit, setLimit] = useState<number | null>(null);
  const [reveal, setReveal] = useState<"immediate" | "manual">("immediate");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const paperRef = useRef<HTMLInputElement>(null);

  const chosen = students.filter((s) => picked.has(s.id));
  const issues = mode === "sheet" ? [] : questionIssues(qs.map((q) => ({ ...q, options: trimOptions(q.options) })));
  const sheetMissing = key.filter((k) => k === null).length;
  const canSend = chosen.length > 0 && title.trim() && (mode === "sheet" ? paper && sheetMissing === 0 : qs.length > 0 && issues.length === 0);
  const sendLabel = chosen.length > 1 ? `Send to ${chosen.length} students` : chosen.length === 1 ? `Send to ${chosen[0].firstName}` : "Send";

  function setQ(k: string, patch: Partial<Draft>) {
    setQs((list) => list.map((q) => (q.key === k ? { ...q, ...patch } : q)));
  }
  function loaded(list: Question[], note: string) {
    setQs(list.map((q, i) => ({ ...q, key: `q${++n}`, position: i + 1, explanation: q.explanation ?? "", options: q.options.length < MIN_OPTIONS ? [...q.options, ...Array(MIN_OPTIONS - q.options.length).fill("")] : q.options })));
    const missing = list.filter((q) => q.correct === null).length;
    setFound(`We found ${list.length} ${list.length === 1 ? "question" : "questions"}. ${note}${missing && note === "" ? `${missing} ${missing === 1 ? "has" : "have"} no answer yet. Tick ${missing === 1 ? "it" : "them"} below, then check every question before you send.` : ""}`);
    setMode("type");
  }

  async function importFile(f: File | undefined, kind: "docx" | "xlsx" | "csv" | "pdf") {
    if (!f) return;
    setError("");
    setBusy(`Reading ${f.name}…`);
    try {
      const up = await upload(kind === "pdf" ? "pdf-import" : kind, f);
      if (!up.ok) return setError(up.error);
      const r = await readQuestionFile(up.path, kind);
      if (!r.ok) return setError(r.error);
      loaded(r.questions, kind === "pdf" ? "The PDF doesn't say which answers are right, so tick the right answer for each one before you send. Check every question too, especially ones with fractions or diagrams. " : "");
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setBusy("");
      for (const r of [fileRef, pdfRef]) if (r.current) r.current.value = "";
    }
  }

  function send() {
    setError("");
    start(async () => {
      const res = await createAssessment({
        title,
        studentIds: [...picked],
        useAs,
        timeLimit: limit,
        reveal,
        kind: mode === "sheet" ? "answer_sheet" : "questions",
        questions: qs.map((q) => ({ text: q.text, options: trimOptions(q.options), correct: q.correct, marks: q.marks, explanation: q.explanation ?? "", imagePath: q.imagePath ?? null })),
        paper,
        answerKey: key,
      }).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      if (!res.ok) return setError(res.error);
      router.push(`/assessments/${res.id}`);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
        <section className="flex flex-col gap-3 rounded-3xl bg-white p-6 max-sm:p-4">
          <h2 className="m-0 text-lg font-semibold">How do you want to add questions?</h2>
          <div role="radiogroup" aria-label="How to add questions" className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-2.5">
            {MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                role="radio"
                aria-checked={mode === m.key}
                onClick={() => {
                  setMode(m.key);
                  setError("");
                }}
                className={`flex cursor-pointer flex-col gap-1 rounded-2xl p-4 text-left ${mode === m.key ? "border-[1.5px] border-brand bg-sky-tint" : "border border-line bg-white hover:border-line-strong"}`}
              >
                <span className="text-[15px] font-semibold text-ink">{m.label}</span>
                <span className="text-[13px] leading-[1.45] text-muted">{m.hint}</span>
              </button>
            ))}
          </div>
        </section>

        {mode === "paste" && (
          <section className="flex flex-col gap-3 rounded-3xl bg-white p-6 max-sm:p-4">
            <p className="m-0 text-[15px] leading-[1.55] text-muted">
              Paste your questions, or upload a Word or Excel file. We turn them into questions like the ones you type, so students see them the same way. Put each option on its own line and
              add &ldquo;Answer:&rdquo; after each question.
            </p>
            <label className="flex flex-col gap-2 text-sm font-semibold">
              Your questions
              <textarea
                rows={10}
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder={"1. What is 3/4 + 1/8?\nA. 4/12\nB. 7/8\nC. 1\nD. 4/8\nAnswer: B"}
                className="box-border w-full resize-y rounded-xl border border-line-strong px-3.5 py-3 font-mono text-[14px] leading-[1.5] font-normal"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const list = parseQuestionText(pasted);
                  if (!list.length) return setError("We couldn't find any questions. Check the layout matches the example.");
                  setError("");
                  loaded(list, "");
                }}
                className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark"
              >
                Read my questions
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".docx,.xlsx,.csv,text/csv"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const ext = f.name.toLowerCase().split(".").pop();
                  importFile(f, ext === "docx" ? "docx" : ext === "xlsx" ? "xlsx" : "csv");
                }}
              />
              <button type="button" onClick={() => fileRef.current?.click()} disabled={Boolean(busy)} className="min-h-11 cursor-pointer rounded-[10px] border border-line-strong bg-white px-5 text-[15px] font-semibold">
                Upload Word or Excel
              </button>
            </div>
            <p className="m-0 text-[13px] text-muted">
              Templates:{" "}
              <a href="/templates/vikidemy-questions-template.docx" download className="font-semibold">
                Word
              </a>
              {" · "}
              <a href="/templates/vikidemy-questions-template.xlsx" download className="font-semibold">
                Excel
              </a>
              {" · "}
              <a href="/templates/vikidemy-questions-template.csv" download className="font-semibold">
                CSV
              </a>
              . For Excel or CSV, use the columns question, A, B, C, D, answer.
            </p>
          </section>
        )}

        {mode === "pdf" && (
          <section className="flex flex-col gap-3 rounded-3xl bg-white p-6 max-sm:p-4">
            <p className="m-0 text-[15px] leading-[1.55] text-muted">
              Upload a test or past paper as a PDF. We read the questions and options out of it and turn them into questions like the ones you type, so students see them the same way.
            </p>
            <input ref={pdfRef} type="file" accept="application/pdf" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => importFile(e.target.files?.[0], "pdf")} />
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => pdfRef.current?.click()}
              className="flex min-h-[72px] cursor-pointer items-center justify-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed border-line-strong bg-[#F9FAFB] text-[15px] font-semibold text-ink"
            >
              <PaperclipIcon />
              Choose a PDF, up to 20 MB
            </button>
            <p className="m-0 text-[13px] text-muted">The PDF must be typed on a computer, for example in Word and saved as PDF. Scanned or photographed pages can&apos;t be read yet.</p>
          </section>
        )}

        {mode === "sheet" && (
          <section className="flex flex-col gap-4 rounded-3xl bg-white p-6 max-sm:p-4">
            <p className="m-0 text-[15px] leading-[1.55] text-muted">For a scanned or photographed paper. Students read your PDF and tap their answers on an answer sheet beside it. You give the answer key.</p>
            <input
              ref={paperRef}
              type="file"
              accept="application/pdf"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setError("");
                setBusy(`Uploading ${f.name}…`);
                const up = await upload("pdf-paper", f).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
                setBusy("");
                if (!up.ok) return setError(up.error);
                setPaper({ path: up.path, name: f.name });
              }}
            />
            {paper ? (
              <div className="flex items-center gap-2.5 rounded-xl bg-surface px-3.5 py-3 text-sm">
                <PaperclipIcon size={18} />
                <span className="min-w-0 flex-1 truncate font-semibold">{paper.name}</span>
                <button type="button" onClick={() => paperRef.current?.click()} className="cursor-pointer border-0 bg-transparent font-semibold text-brand-dark">
                  Replace
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => paperRef.current?.click()}
                className="flex min-h-[72px] cursor-pointer items-center justify-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed border-line-strong bg-[#F9FAFB] text-[15px] font-semibold text-ink"
              >
                <PaperclipIcon />
                Upload the past paper (PDF, up to 20 MB)
              </button>
            )}
            <label className="flex items-center gap-3 text-sm font-semibold">
              Number of questions
              <input
                type="number"
                min={1}
                max={200}
                value={count}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(200, Number(e.target.value) || 1));
                  setCount(v);
                  setKey((k) => Array.from({ length: v }, (_, i) => k[i] ?? null));
                }}
                className="box-border h-11 w-24 rounded-[10px] border border-line-strong px-3 text-[15px] font-normal"
              />
            </label>
            <div>
              <p className="m-0 mb-2 text-sm font-semibold">
                Answer key <span className="font-medium text-muted">(tap the right letter for each question)</span>
              </p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-x-6 gap-y-2">
                {key.map((k, i) => (
                  <div key={i} role="radiogroup" aria-label={`Question ${i + 1}`} className="flex items-center gap-2">
                    <span className="w-7 text-sm font-semibold text-muted">{i + 1}</span>
                    {LETTERS.slice(0, 4).map((l, j) => (
                      <button
                        key={l}
                        type="button"
                        role="radio"
                        aria-checked={k === j}
                        aria-label={`Question ${i + 1}, ${l}`}
                        onClick={() => setKey((x) => x.map((v, vi) => (vi === i ? j : v)))}
                        className={`size-11 cursor-pointer rounded-full text-sm font-bold ${k === j ? "border-0 bg-brand text-white" : "border border-line-strong bg-white text-muted"}`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
              {sheetMissing > 0 && <p className="mt-3 mb-0 text-[13px] text-muted">{sheetMissing} still without an answer. You can&apos;t send until every number has one.</p>}
            </div>
          </section>
        )}

        {mode === "type" && (
          <section className="flex flex-col gap-4 rounded-3xl bg-white p-6 max-sm:p-4">
            {found && <p className="m-0 rounded-xl bg-sky-tint px-3.5 py-3 text-sm leading-[1.5] text-brand-dark">{found}</p>}
            {qs.map((q, i) => (
              <QuestionCard
                key={q.key}
                q={q}
                index={i}
                total={qs.length}
                onChange={(p) => setQ(q.key, p)}
                onRemove={() => setQs((l) => l.filter((x) => x.key !== q.key).map((x, j) => ({ ...x, position: j + 1 })))}
                onMove={(d) =>
                  setQs((l) => {
                    const a = [...l];
                    const j = i + d;
                    if (j < 0 || j >= a.length) return a;
                    [a[i], a[j]] = [a[j], a[i]];
                    return a.map((x, k) => ({ ...x, position: k + 1 }));
                  })
                }
                setError={setError}
              />
            ))}
            <button type="button" onClick={() => setQs((l) => [...l, blank(l.length + 1)])} className="min-h-12 cursor-pointer rounded-xl border-[1.5px] border-dashed border-line-strong bg-white text-[15px] font-semibold text-ink">
              + Add a question
            </button>
          </section>
        )}
        {busy && <p className="m-0 text-sm text-muted">{busy}</p>}
      </div>

      <aside aria-label="Settings" className="box-border flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-3xl bg-white p-6 lg:sticky lg:top-6 lg:max-w-[380px]">
        <h2 className="m-0 text-lg font-semibold">Settings</h2>
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="For example: Fractions check" className={input} />
        </label>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-sm font-semibold">For</legend>
          <div className="flex flex-wrap gap-2">
            {students.map((s, i) => {
              const on = picked.has(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setPicked((p) => {
                      const x = new Set(p);
                      if (x.has(s.id)) x.delete(s.id);
                      else x.add(s.id);
                      return x;
                    })
                  }
                  className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full py-0 pr-3 pl-1 text-sm font-semibold ${on ? "border-[1.5px] border-brand bg-sky-tint text-brand-dark" : "border border-line-strong bg-white text-ink"}`}
                >
                  <LearnerAvatar name={s.fullName} index={i} size={26} />
                  {s.fullName}
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-sm font-semibold">Use it as</legend>
          {(Object.entries(USE_AS) as [UseAs, string][]).map(([k, v]) => (
            <label key={k} className="flex min-h-10 items-center gap-2.5 text-[15px]">
              <input type="radio" name="use-as" checked={useAs === k} onChange={() => setUseAs(k)} className="size-4 accent-[var(--color-brand)]" />
              {k === "baseline" ? "Baseline, to see where they start" : v}
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Time limit
          <select value={limit ?? ""} onChange={(e) => setLimit(e.target.value ? Number(e.target.value) : null)} className={input}>
            {TIME_LIMITS.map((t) => (
              <option key={String(t)} value={t ?? ""}>
                {t === null ? "No time limit" : t < 60 ? `${t} minutes` : t === 60 ? "1 hour" : "2 hours"}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-sm font-semibold">Show the right answers</legend>
          <label className="flex min-h-10 items-center gap-2.5 text-[15px]">
            <input type="radio" name="reveal" checked={reveal === "immediate"} onChange={() => setReveal("immediate")} className="size-4 accent-[var(--color-brand)]" />
            Straight after they submit
          </label>
          <label className="flex min-h-10 items-center gap-2.5 text-[15px]">
            <input type="radio" name="reveal" checked={reveal === "manual"} onChange={() => setReveal("manual")} className="size-4 accent-[var(--color-brand)]" />
            When I release them
          </label>
        </fieldset>
        <p className="m-0 rounded-xl bg-surface px-3.5 py-3 text-[13px] leading-[1.5] text-muted">They always see their score. Wrong or blank answers get 0; nothing is taken away.</p>
        {mode !== "sheet" && issues.length > 0 && qs.length > 0 && (
          <p className="m-0 text-[13px] text-[#B54708]">
            Question {issues[0].position} {issues[0].problem}
            {issues.length > 1 ? ` (and ${issues.length - 1} more to fix)` : ""}.
          </p>
        )}
        {error && (
          <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
            {error}
          </p>
        )}
        <button type="button" onClick={send} disabled={!canSend || pending} className="min-h-12 cursor-pointer rounded-[10px] border-0 bg-brand text-[15px] font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50">
          <ButtonSpinner pending={pending} pendingLabel="Sending…">
            {sendLabel}
          </ButtonSpinner>
        </button>
      </aside>
    </div>
  );
}

const trimOptions = (o: string[]) => {
  const a = [...o];
  while (a.length && !a[a.length - 1].trim()) a.pop();
  return a;
};

function QuestionCard({
  q,
  index,
  total,
  onChange,
  onRemove,
  onMove,
  setError,
}: {
  q: Draft;
  index: number;
  total: number;
  onChange: (p: Partial<Draft>) => void;
  onRemove: () => void;
  onMove: (d: -1 | 1) => void;
  setError: (s: string) => void;
}) {
  const imgRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const noAnswer = q.correct === null;
  return (
    <fieldset className={`m-0 flex flex-col gap-3 rounded-2xl border p-4 ${noAnswer ? "border-[#FEC84B]" : "border-line"}`}>
      <legend className="sr-only">Question {index + 1}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-[15px] font-semibold text-brand-dark">Question {index + 1}</p>
        <div className="flex items-center gap-1.5">
          <label className="flex items-center gap-1.5 text-[13px] text-muted">
            <input
              type="number"
              min={1}
              max={100}
              value={q.marks}
              onChange={(e) => onChange({ marks: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })}
              className="box-border h-9 w-14 rounded-lg border border-line-strong px-2 text-center text-sm"
              aria-label={`Marks for question ${index + 1}`}
            />
            {q.marks === 1 ? "mark" : "marks"}
          </label>
          <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Move up" className="size-9 cursor-pointer rounded-lg border border-line-strong bg-white disabled:opacity-40">
            ↑
          </button>
          <button type="button" onClick={() => onMove(1)} disabled={index === total - 1} aria-label="Move down" className="size-9 cursor-pointer rounded-lg border border-line-strong bg-white disabled:opacity-40">
            ↓
          </button>
          <button type="button" onClick={onRemove} aria-label={`Remove question ${index + 1}`} className="min-h-9 cursor-pointer rounded-lg border border-line-strong bg-white px-2.5 text-[13px] font-semibold text-[#B42318]">
            Remove
          </button>
        </div>
      </div>
      <textarea
        rows={2}
        value={q.text}
        onChange={(e) => onChange({ text: e.target.value })}
        placeholder="The question"
        aria-label={`Question ${index + 1} text`}
        className="box-border w-full resize-y rounded-xl border border-line-strong px-3.5 py-2.5 text-[16px] leading-[1.45]"
      />
      {q.imageUrl ? (
        <div className="flex items-start gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived private link */}
          <img src={q.imageUrl} alt="" className="max-h-40 rounded-lg border border-line" />
          <button type="button" onClick={() => onChange({ imagePath: null, imageUrl: null })} className="cursor-pointer border-0 bg-transparent text-[13px] font-semibold text-muted">
            Remove picture
          </button>
        </div>
      ) : (
        <>
          <input
            ref={imgRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setUploading(true);
              const up = await upload("image", f).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
              setUploading(false);
              if (!up.ok) return setError(up.error);
              const url = await teacherImageUrl(up.path);
              onChange({ imagePath: up.path, imageUrl: url.ok ? url.url : null });
            }}
          />
          <button type="button" onClick={() => imgRef.current?.click()} disabled={uploading} className="cursor-pointer self-start border-0 bg-transparent p-0 text-[13px] font-semibold text-brand-dark">
            {uploading ? "Adding picture…" : "+ Add a picture (optional)"}
          </button>
        </>
      )}
      <div role="radiogroup" aria-label={`Right answer for question ${index + 1}`} className="flex flex-col gap-2">
        {q.options.map((o, j) => (
          <div key={j} className="flex items-center gap-2">
            <button
              type="button"
              role="radio"
              aria-checked={q.correct === j}
              aria-label={`${LETTERS[j]} is the right answer`}
              onClick={() => onChange({ correct: j })}
              className={`flex size-10 flex-none cursor-pointer items-center justify-center rounded-full text-sm font-bold ${q.correct === j ? "border-0 bg-[#067647] text-white" : "border border-line-strong bg-white text-muted"}`}
            >
              {q.correct === j ? "✓" : LETTERS[j]}
            </button>
            <input
              value={o}
              onChange={(e) => onChange({ options: q.options.map((x, k) => (k === j ? e.target.value : x)) })}
              placeholder={`Option ${LETTERS[j]}`}
              aria-label={`Option ${LETTERS[j]}`}
              className={input}
            />
            {q.options.length > MIN_OPTIONS && (
              <button
                type="button"
                aria-label={`Remove option ${LETTERS[j]}`}
                onClick={() => onChange({ options: q.options.filter((_, k) => k !== j), correct: q.correct === j ? null : q.correct !== null && q.correct > j ? q.correct - 1 : q.correct })}
                className="size-9 flex-none cursor-pointer rounded-lg border-0 bg-transparent text-lg text-muted"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {q.options.length < MAX_OPTIONS ? (
          <button type="button" onClick={() => onChange({ options: [...q.options, ""] })} className="cursor-pointer border-0 bg-transparent p-0 text-[13px] font-semibold text-brand-dark">
            + Add an option
          </button>
        ) : (
          <span />
        )}
        <span className={`text-[13px] font-semibold ${noAnswer ? "text-[#B54708]" : "text-[#067647]"}`}>{noAnswer ? "Tick the right answer" : `Correct answer: ${LETTERS[q.correct as number]}`}</span>
      </div>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-muted">
        Explanation, shown when answers are released (optional)
        <input value={q.explanation ?? ""} onChange={(e) => onChange({ explanation: e.target.value })} className={input} />
      </label>
    </fieldset>
  );
}
