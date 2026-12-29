"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ButtonSpinner } from "@/components/loading";
import { allowRetake, changeRightAnswer, releaseAnswers } from "@/lib/assessment-actions";
import { LETTERS } from "@/lib/assessment-rules";

export type ResultQuestion = { position: number; text: string; options: string[]; correct: number; marks: number; explanation: string | null };
export type ResultCopy = {
  id: string;
  studentFirst: string;
  studentName: string;
  submitted: boolean;
  submittedLabel: string | null;
  tookLabel: string | null;
  answers: Record<string, number>;
  score: number | null;
  total: number | null;
  released: boolean;
  updatedLabel: string | null;
  parentFirst: string | null;
};

export function ResultsView({
  assessmentId,
  kind,
  manual,
  questions,
  copies,
  initialCopy,
}: {
  assessmentId: string;
  kind: "questions" | "answer_sheet";
  manual: boolean;
  questions: ResultQuestion[];
  copies: ResultCopy[];
  initialCopy: string | null;
}) {
  const router = useRouter();
  const [copyId, setCopyId] = useState(initialCopy && copies.some((c) => c.id === initialCopy) ? initialCopy : (copies.find((c) => c.submitted)?.id ?? copies[0]?.id));
  const [i, setI] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const c = copies.find((x) => x.id === copyId) ?? copies[0];
  const q = questions[i];
  const optionCount = (qq: ResultQuestion) => (kind === "answer_sheet" ? 4 : qq.options.length);
  const verdict = (qq: ResultQuestion) => {
    const a = c?.answers[String(qq.position)];
    return a === undefined ? "blank" : a === qq.correct ? "right" : "wrong";
  };

  function run(fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done?: string) {
    setError("");
    start(async () => {
      const r = await fn().catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      if (!r.ok) return setError(r.error);
      if (done) setNotice(done);
      router.refresh();
    });
  }

  function changeAnswer(position: number, correct: number) {
    setError("");
    start(async () => {
      const r = await changeRightAnswer(assessmentId, position, correct).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      if (!r.ok) return setError(r.error);
      const who = copies.filter((x) => x.submitted);
      setNotice(
        `You changed the right answer to question ${position}. ${who.length === 1 ? `${who[0].studentFirst}'s score has` : "Everyone's scores have"} been worked out again${
          who.length === 1 && who[0].parentFirst ? `, and ${who[0].studentFirst} and ${who[0].parentFirst} see "Score updated"` : ""
        }.`,
      );
      router.refresh();
    });
  }

  if (!c) return null;
  const submittedCopies = copies.filter((x) => x.submitted);

  return (
    <div className="flex flex-col gap-5">
      {copies.length > 1 && (
        <div role="tablist" aria-label="Student" className="flex flex-wrap gap-2">
          {copies.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === c.id}
              onClick={() => setCopyId(x.id)}
              className={`min-h-10 cursor-pointer rounded-full px-4 text-sm font-semibold ${x.id === c.id ? "border-[1.5px] border-brand bg-sky-tint text-brand-dark" : "border border-line-strong bg-white text-ink"}`}
            >
              {x.studentName}
              {x.submitted ? ` · ${x.score}/${x.total}` : " · not yet"}
            </button>
          ))}
        </div>
      )}

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white p-6">
        <div className="flex flex-col gap-1">
          <p className="m-0 text-lg font-semibold">{c.studentName}</p>
          <p className="m-0 text-sm text-muted">{c.submitted ? `Submitted ${c.submittedLabel}${c.tookLabel ? ` · ${c.tookLabel}` : ""}` : "Hasn't submitted yet"}</p>
          {c.updatedLabel && <p className="m-0 text-[13px] text-[#B54708]">Score updated {c.updatedLabel}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {c.submitted && (
            <p className="m-0 text-[34px] leading-none font-semibold tabular-nums">
              {c.score}
              <span className="text-lg text-muted"> / {c.total}</span>
            </p>
          )}
          {c.submitted && manual && !c.released && (
            <button type="button" disabled={pending} onClick={() => run(() => releaseAnswers(assessmentId, c.id), `Answers shown to ${c.studentFirst}${c.parentFirst ? ` and ${c.parentFirst}` : ""}.`)} className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-brand px-4 text-sm font-semibold text-white">
              <ButtonSpinner pending={pending} pendingLabel="Releasing…">
                Show {c.studentFirst} the answers
              </ButtonSpinner>
            </button>
          )}
          {c.submitted && manual && c.released && <span className="rounded-full bg-[#ECFDF3] px-3 py-1 text-[13px] font-semibold text-[#067647]">Answers shown to {c.studentFirst}</span>}
          {c.submitted && (
            <button type="button" disabled={pending} onClick={() => run(() => allowRetake(c.id), `${c.studentFirst} can take it again.`)} className="min-h-11 cursor-pointer rounded-[10px] border border-line-strong bg-white px-4 text-sm font-semibold">
              Allow a retake
            </button>
          )}
        </div>
      </section>

      {notice && (
        <p role="status" className="m-0 rounded-2xl bg-sky-tint px-4 py-3 text-[15px] text-brand-dark">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}

      {kind === "answer_sheet" ? (
        <section aria-label="Answer sheet" className="flex flex-col gap-2 rounded-3xl bg-white p-6">
          <h2 className="m-0 mb-2 text-lg font-semibold">Answer sheet</h2>
          {questions.map((qq) => {
            const a = c.answers[String(qq.position)];
            return (
              <div key={qq.position} className="flex flex-wrap items-center gap-2 border-t border-line py-2 first-of-type:border-0">
                <span className="w-8 text-sm font-semibold text-muted">{qq.position}</span>
                {LETTERS.slice(0, 4).map((l, j) => {
                  const right = j === qq.correct;
                  const theirs = a === j;
                  const cls = theirs && right ? "bg-[#067647] text-white" : theirs ? "bg-[#B42318] text-white" : right ? "bg-[#ECFDF3] text-[#067647] ring-2 ring-[#12B76A]" : "border border-line-strong bg-white text-muted";
                  return (
                    <span key={l} aria-label={`${l}${theirs ? `, ${c.studentFirst}'s answer` : ""}${right ? ", right answer" : ""}`} className={`flex size-10 items-center justify-center rounded-full text-sm font-bold ${cls}`}>
                      {l}
                    </span>
                  );
                })}
                {c.submitted && a === undefined && <span className="text-[13px] text-muted">No answer</span>}
                <ChangeAnswer count={4} current={qq.correct} disabled={pending} onPick={(j) => changeAnswer(qq.position, j)} />
              </div>
            );
          })}
        </section>
      ) : (
        q && (
          <>
            {c.submitted && (
              <nav aria-label="Questions" className="flex flex-wrap gap-1.5">
                {questions.map((qq, j) => {
                  const v = verdict(qq);
                  return (
                    <button
                      key={qq.position}
                      type="button"
                      onClick={() => setI(j)}
                      aria-current={j === i ? "true" : undefined}
                      aria-label={`Question ${qq.position}, ${v}`}
                      className={`size-10 cursor-pointer rounded-lg text-sm font-bold ${v === "right" ? "bg-[#ECFDF3] text-[#067647]" : v === "wrong" ? "bg-[#FEF3F2] text-[#B42318]" : "bg-surface text-muted"} ${j === i ? "ring-2 ring-ink" : "border-0"}`}
                    >
                      {qq.position}
                    </button>
                  );
                })}
              </nav>
            )}
            <section className="flex flex-col gap-4 rounded-3xl bg-white p-7 max-sm:p-4">
              <div className="flex items-center gap-3">
                <p className="m-0 text-[15px] font-semibold text-brand-dark">Question {q.position}</p>
                {c.submitted && (
                  <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${verdict(q) === "right" ? "bg-[#ECFDF3] text-[#067647]" : "bg-[#FEF3F2] text-[#B42318]"}`}>{verdict(q) === "right" ? "Right" : "Wrong"}</span>
                )}
                <span className="text-[13px] text-muted">
                  {q.marks} {q.marks === 1 ? "mark" : "marks"}
                </span>
              </div>
              <h2 className="m-0 text-2xl leading-[1.4] font-semibold">{q.text}</h2>
              <div className="flex flex-col gap-3">
                {q.options.map((o, j) => {
                  const a = c.answers[String(q.position)];
                  const right = j === q.correct;
                  const theirs = c.submitted && a === j;
                  const look = theirs && right ? "border-2 border-[#12B76A] bg-[#ECFDF3]" : theirs ? "border-2 border-[#F04438] bg-[#FEF3F2]" : right ? "border-2 border-[#12B76A] bg-[#ECFDF3]" : "border border-line";
                  const tag = theirs && right ? `✓ ${c.studentFirst}'s answer` : theirs ? `✗ ${c.studentFirst}'s answer` : right ? "✓ Right answer" : "";
                  return (
                    <div key={j} className={`flex min-h-[60px] items-center gap-3.5 rounded-[14px] px-4 text-[18px] ${look}`}>
                      <span className={`flex size-9 flex-none items-center justify-center rounded-full text-base font-bold ${right ? "bg-[#067647] text-white" : theirs ? "bg-[#B42318] text-white" : "bg-surface text-muted"}`}>{LETTERS[j]}</span>
                      <span className="flex-1">{o}</span>
                      {tag && <span className={`text-[15px] font-bold ${tag.startsWith("✓") ? "text-[#067647]" : "text-[#B42318]"}`}>{tag}</span>}
                    </div>
                  );
                })}
              </div>
              {c.submitted && c.answers[String(q.position)] === undefined && <p className="m-0 text-[15px] font-semibold text-[#B42318]">{c.studentFirst} didn&apos;t choose an answer.</p>}
              {q.explanation && <p className="m-0 rounded-xl bg-surface px-4 py-3 text-[15px] leading-[1.6]">{q.explanation}</p>}
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <span className="text-[13px] text-muted">Got the right answer wrong yourself? Changing it marks everyone again.</span>
                <ChangeAnswer count={optionCount(q)} current={q.correct} disabled={pending} onPick={(j) => changeAnswer(q.position, j)} />
              </div>
            </section>
            <nav aria-label="Pages" className="grid grid-cols-3 items-center gap-3">
              <button type="button" onClick={() => setI((x) => Math.max(0, x - 1))} disabled={i === 0} className="min-h-14 cursor-pointer justify-self-start rounded-[14px] border border-line-strong bg-white px-5 text-base font-semibold disabled:opacity-40">
                ‹ Previous
              </button>
              <p className="m-0 justify-self-center text-xl font-bold tabular-nums" aria-live="polite">
                {i + 1}/{questions.length}
              </p>
              <button type="button" onClick={() => setI((x) => Math.min(questions.length - 1, x + 1))} disabled={i === questions.length - 1} className="min-h-14 cursor-pointer justify-self-end rounded-[14px] border-0 bg-brand px-5 text-base font-semibold text-white disabled:opacity-40">
                Next ›
              </button>
            </nav>
          </>
        )
      )}

      {copies.length > 1 && submittedCopies.length > 0 && (
        <section aria-labelledby="summary-heading" className="flex flex-col gap-3 rounded-3xl bg-white p-6">
          <h2 id="summary-heading" className="m-0 text-lg font-semibold">
            How everyone did on each question
          </h2>
          <p className="m-0 text-sm text-muted">Low numbers show what to teach again.</p>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 p-0">
            {questions.map((qq) => {
              const rightCount = submittedCopies.filter((x) => x.answers[String(qq.position)] === qq.correct).length;
              const share = rightCount / submittedCopies.length;
              return (
                <li key={qq.position} className={`rounded-xl px-3 py-2.5 text-sm ${share >= 0.7 ? "bg-[#ECFDF3]" : share >= 0.4 ? "bg-[#FEF0C7]" : "bg-[#FEF3F2]"}`}>
                  <strong>Question {qq.position}</strong>
                  <br />
                  {rightCount} of {submittedCopies.length} right
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function ChangeAnswer({ count, current, disabled, onPick }: { count: number; current: number; disabled: boolean; onPick: (j: number) => void }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="ml-auto cursor-pointer border-0 bg-transparent p-0 text-sm font-semibold text-brand-dark underline">
        Change the right answer
      </button>
    );
  return (
    <span className="ml-auto flex items-center gap-1.5" role="group" aria-label="New right answer">
      <span className="text-[13px] text-muted">Right answer:</span>
      {LETTERS.slice(0, count).map((l, j) => (
        <button
          key={l}
          type="button"
          disabled={disabled}
          aria-pressed={j === current}
          onClick={() => {
            setOpen(false);
            if (j !== current) onPick(j);
          }}
          className={`size-9 cursor-pointer rounded-full text-sm font-bold ${j === current ? "border-0 bg-[#067647] text-white" : "border border-line-strong bg-white text-ink"}`}
        >
          {l}
        </button>
      ))}
      <button type="button" onClick={() => setOpen(false)} className="cursor-pointer border-0 bg-transparent text-[13px] font-semibold text-muted">
        Cancel
      </button>
    </span>
  );
}
