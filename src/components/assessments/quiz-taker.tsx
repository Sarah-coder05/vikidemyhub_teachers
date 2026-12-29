"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ButtonSpinner } from "@/components/loading";
import { assessmentFileUrl, saveAnswer, startAssessment, submitAssessment } from "@/lib/assessment-actions";
import { LETTERS, deadline, timeLeftLabel } from "@/lib/assessment-rules";
import type { StudentView } from "@/lib/assessments";
import { PdfViewer } from "./pdf-viewer";

/**
 * Taking an assessment (one question per page, or the past paper with an answer sheet), then reviewing it.
 * Answers save as the student goes; the clock and the marking live on the server.
 */
export function QuizTaker({ view, readOnly, teacherFirst, updatedLabel }: { view: StudentView; readOnly: boolean; teacherFirst: string; updatedLabel: string | null }) {
  const router = useRouter();
  const done = Boolean(view.submittedAt);
  const [answers, setAnswers] = useState<Record<string, number>>(view.answers);
  const [i, setI] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [startedAt, setStartedAt] = useState(view.startedAt);
  // Read the clock only in the browser: the server and the browser would each get a different time.
  const [now, setNow] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const submittedRef = useRef(false);
  const total = view.questions.length;
  const answered = Object.keys(answers).length;
  const ends = deadline(startedAt, view.timeLimit);

  // Start the clock the first time the student opens it (the start time is kept on the server).
  useEffect(() => {
    if (done || readOnly || startedAt) return;
    startAssessment(view.recipientId).then((r) => {
      if (!r.ok) return;
      setNow(Date.now()); // count from now, not from when the page first opened
      setStartedAt(r.startedAt);
    });
  }, [done, readOnly, startedAt, view.recipientId]);

  const submit = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setConfirming(false);
    start(async () => {
      const r = await submitAssessment(view.recipientId).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      if (!r.ok && !/already submitted/.test(r.error)) {
        submittedRef.current = false;
        return setError(r.error);
      }
      setI(0);
      router.refresh();
    });
  }, [router, view.recipientId]);

  // The timer; when it runs out, submit what's answered.
  useEffect(() => {
    if (done || readOnly || !ends) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [done, readOnly, ends]);
  useEffect(() => {
    if (!done && !readOnly && ends && now !== null && now >= ends.getTime()) submit();
  }, [now, ends, done, readOnly, submit]);

  function choose(position: number, choice: number) {
    if (done || readOnly) return;
    setError("");
    setAnswers((a) => ({ ...a, [String(position)]: choice }));
    saveAnswer(view.recipientId, position, choice).then((r) => {
      if (!r.ok) {
        if ("timeUp" in r && r.timeUp) submit();
        else setError(r.error);
      }
    });
  }

  const header = (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-6 py-3 max-sm:px-4">
        <div className="min-w-0">
          <p className="m-0 truncate text-[15px] font-semibold">{view.title}</p>
          <p className="m-0 text-[13px] text-muted">
            From {view.teacherName} · {total} {total === 1 ? "question" : "questions"}
          </p>
        </div>
        {done ? (
          <span className="inline-flex min-h-10 items-center rounded-full bg-[#ECFDF3] px-3.5 text-[15px] font-bold text-[#067647]">
            {readOnly ? "Score" : "Your score"}: {view.score} out of {view.total}
          </span>
        ) : (
          ends && (
            <span role="timer" aria-label="Time left" className="inline-flex min-h-10 items-center rounded-full bg-[var(--accent-tint)] px-3.5 text-[15px] font-bold text-brand-dark tabular-nums">
              {now === null ? "–:––" : timeLeftLabel(ends.getTime() - now)} left
            </span>
          )
        )}
      </div>
    </header>
  );

  const notes = (
    <>
      {done && updatedLabel && <p className="m-0 rounded-xl bg-[#FEF0C7] px-4 py-2.5 text-sm text-[#93370D]">Score updated {updatedLabel}. {teacherFirst} changed an answer and everyone was marked again.</p>}
      {done && !view.revealed && <p className="m-0 rounded-xl bg-surface px-4 py-2.5 text-[15px]">{teacherFirst} will show you which ones you got right soon.</p>}
      {readOnly && !done && <p className="m-0 rounded-xl bg-surface px-4 py-2.5 text-[15px]">Not submitted yet. You&apos;ll see the score here once it is.</p>}
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
    </>
  );

  if (view.kind === "answer_sheet") {
    return (
      <div className="min-h-screen bg-surface text-ink">
        {header}
        <main className="mx-auto box-border flex max-w-[1240px] flex-wrap items-start gap-4.5 p-6 max-sm:p-3 max-sm:pb-40">
          <div className="min-w-0 flex-[999_1_560px]">
            <PdfViewer recipientId={view.recipientId} />
          </div>
          <aside
            aria-label="Answer sheet"
            className="box-border flex max-w-[360px] min-w-0 flex-[1_1_300px] flex-col gap-3.5 rounded-3xl bg-white p-5 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:max-h-[45vh] max-sm:max-w-none max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:shadow-[0_-6px_24px_rgba(16,24,40,0.12)]"
          >
            <h2 className="m-0 text-lg font-semibold">Answer sheet</h2>
            {!done && !readOnly && <p className="-mt-1.5 mb-0 text-[13px] text-muted">Tap one letter for each question.</p>}
            {notes}
            <div className="flex flex-col gap-2">
              {view.questions.map((q) => (
                <div key={q.position} role="radiogroup" aria-label={`Question ${q.position}`} className="flex items-center gap-2">
                  <span className="w-7 text-sm font-semibold text-muted">{q.position}</span>
                  {LETTERS.slice(0, 4).map((l, j) => {
                    const on = answers[String(q.position)] === j;
                    const right = view.revealed && on && q.correct === j;
                    const wrong = view.revealed && on && q.correct !== j;
                    const missed = view.revealed && !on && q.correct === j && answers[String(q.position)] !== undefined;
                    const cls = right ? "bg-[#067647] text-white border-0" : wrong ? "bg-[#B42318] text-white border-0" : on ? "bg-brand text-white border-0" : missed ? "bg-white text-[#067647] border-2 border-[#12B76A]" : "bg-white text-muted border border-line-strong";
                    return (
                      <button
                        key={l}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-label={`Question ${q.position}, ${l}${right ? ", right" : wrong ? ", wrong" : ""}`}
                        disabled={done || readOnly}
                        onClick={() => choose(q.position, j)}
                        className={`size-11 cursor-pointer rounded-full text-sm font-bold disabled:cursor-default ${cls}`}
                      >
                        {l}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            {!done && !readOnly && (
              <>
                <p className="m-0 text-[13px] text-muted">
                  {answered} of {total} answered
                </p>
                <button type="button" disabled={pending} onClick={() => (answered < total ? setConfirming(true) : submit())} className="min-h-12 cursor-pointer rounded-[10px] border-0 bg-brand text-[15px] font-semibold text-white">
                  <ButtonSpinner pending={pending} pendingLabel="Submitting…">
                    Submit answers
                  </ButtonSpinner>
                </button>
              </>
            )}
            {done && view.revealed && <p className="m-0 text-[13px] text-muted">Green means right. Red means not quite.</p>}
          </aside>
        </main>
        {confirming && <Confirm blanks={total - answered} onBack={() => setConfirming(false)} onSubmit={submit} />}
      </div>
    );
  }

  const q = view.questions[i];
  const last = i === total - 1;
  const chosen = answers[String(q.position)];
  return (
    <div className="min-h-screen bg-surface text-ink">
      {header}
      <main className="mx-auto box-border flex min-h-[calc(100vh-70px)] max-w-[820px] flex-col justify-center gap-4.5 px-6 py-10 max-sm:px-4 max-sm:py-6">
        {notes}
        <section className="flex flex-col gap-4 rounded-3xl bg-white p-7 max-sm:p-5">
          <p className="m-0 text-[15px] font-semibold text-brand-dark">Question {q.position}</p>
          <h1 className="m-0 text-2xl leading-[1.4] font-semibold">{q.text}</h1>
          {q.hasImage && <QuestionImage recipientId={view.recipientId} position={q.position} />}
          <div role="radiogroup" aria-label={`Question ${q.position}`} className="flex flex-col gap-3">
            {q.options.map((o, j) => {
              const on = chosen === j;
              const right = done && view.revealed && on && q.correct === j;
              const wrong = done && view.revealed && on && q.correct !== j;
              const look = right
                ? "border-2 border-[#12B76A] bg-[#ECFDF3]"
                : wrong
                  ? "border-2 border-[#F04438] bg-[#FEF3F2]"
                  : on
                    ? "border-2 border-brand bg-[var(--accent-tint)]"
                    : "border border-line-strong bg-white";
              const dot = right ? "bg-[#067647] text-white" : wrong ? "bg-[#B42318] text-white" : on ? "bg-brand text-white" : "bg-surface text-muted";
              return (
                <button
                  key={j}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={done || readOnly}
                  onClick={() => choose(q.position, j)}
                  className={`flex min-h-[62px] cursor-pointer items-center gap-3.5 rounded-[14px] px-4.5 text-left text-[19px] text-ink disabled:cursor-default ${look}`}
                >
                  <span className={`flex size-9 flex-none items-center justify-center rounded-full text-base font-bold ${dot}`}>{LETTERS[j]}</span>
                  <span className="flex-1">{o}</span>
                  {(right || wrong) && <span className={`text-[15px] font-bold ${right ? "text-[#067647]" : "text-[#B42318]"}`}>{right ? "✓ Right" : "✗ Wrong"}</span>}
                </button>
              );
            })}
          </div>
          {done && chosen === undefined && <p className="m-0 text-[15px] font-semibold text-[#B42318]">{readOnly ? "No answer was chosen for this one." : "You didn't choose an answer for this one."}</p>}
          {done && view.revealed && q.explanation && <p className="m-0 rounded-xl bg-surface px-4 py-3 text-[15px] leading-[1.6]">{q.explanation}</p>}
        </section>
        <nav aria-label="Questions" className="grid grid-cols-3 items-center gap-3">
          <button type="button" onClick={() => setI((x) => x - 1)} disabled={i === 0} className="min-h-14 cursor-pointer justify-self-start rounded-[14px] border border-line-strong bg-white px-5.5 text-[17px] font-semibold disabled:cursor-default disabled:opacity-40">
            ‹ Previous
          </button>
          <p className="m-0 justify-self-center text-[22px] font-bold tabular-nums" aria-live="polite">
            {i + 1}/{total}
          </p>
          <button
            type="button"
            disabled={(done || readOnly) && last}
            onClick={() => (!last ? setI((x) => x + 1) : !done && !readOnly ? (answered < total ? setConfirming(true) : submit()) : undefined)}
            className="min-h-14 cursor-pointer justify-self-end rounded-[14px] border-0 bg-brand px-6 text-[17px] font-semibold text-white disabled:cursor-default disabled:opacity-40"
          >
            <ButtonSpinner pending={pending} pendingLabel="Submitting…">
              {last && !done && !readOnly ? "Submit" : "Next ›"}
            </ButtonSpinner>
          </button>
        </nav>
        {done && view.revealed && <p className="m-0 text-center text-sm text-muted">Green means you got it right. Red means not quite.</p>}
      </main>
      {confirming && <Confirm blanks={total - answered} onBack={() => setConfirming(false)} onSubmit={submit} />}
    </div>
  );
}

function Confirm({ blanks, onBack, onSubmit }: { blanks: number; onBack: () => void; onSubmit: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-4">
      <section role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="flex max-w-[520px] flex-col items-center gap-3.5 rounded-3xl bg-white p-7 text-center">
        <h2 id="confirm-title" className="m-0 text-2xl font-semibold">
          Submit your answers?
        </h2>
        <p className="m-0 text-base leading-[1.6] text-muted">
          You have {blanks} {blanks === 1 ? "question" : "questions"} without an answer. Blank answers get 0, and you can&apos;t change your answers after you submit.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5">
          <button type="button" autoFocus onClick={onBack} className="min-h-[52px] cursor-pointer rounded-xl border border-line-strong bg-white px-5 text-base font-semibold">
            Go back
          </button>
          <button type="button" onClick={onSubmit} className="min-h-[52px] cursor-pointer rounded-xl border-0 bg-brand px-6 text-base font-semibold text-white">
            Submit
          </button>
        </div>
      </section>
    </div>
  );
}

function QuestionImage({ recipientId, position }: { recipientId: string; position: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    assessmentFileUrl(recipientId, { position }).then((r) => r.ok && setUrl(r.url));
  }, [recipientId, position]);
  // eslint-disable-next-line @next/next/no-img-element -- a short-lived private link
  return url ? <img src={url} alt="" className="max-h-[320px] max-w-full self-start rounded-xl border border-line object-contain" /> : null;
}
