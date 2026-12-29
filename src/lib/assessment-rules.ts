/** Pure rules for multiple-choice assessments: marking, reading pasted or uploaded questions, and the timer. */

export const LETTERS = ["A", "B", "C", "D", "E"] as const;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 5;
export const MAX_QUESTIONS = 200;
export const TIME_LIMITS = [null, 10, 20, 30, 45, 60, 120] as const;
export const USE_AS = { baseline: "Baseline", practice: "Practice", test: "Test" } as const;
export type UseAs = keyof typeof USE_AS;

export type Question = {
  position: number;
  text: string;
  options: string[];
  /** null until the teacher ticks it. */
  correct: number | null;
  marks: number;
  explanation?: string | null;
};

/** The student's answers: question position → chosen option (missing = blank). */
export type Answers = Record<string, number>;

/** Right = the question's marks; wrong or blank = 0. No negative marking. */
export function mark(questions: Pick<Question, "position" | "correct" | "marks">[], answers: Answers) {
  let score = 0;
  let total = 0;
  const perQuestion: Record<number, "right" | "wrong" | "blank"> = {};
  for (const q of questions) {
    const marks = q.marks > 0 ? q.marks : 1;
    total += marks;
    const a = answers[String(q.position)];
    if (a === undefined || a === null) perQuestion[q.position] = "blank";
    else if (a === q.correct) {
      perQuestion[q.position] = "right";
      score += marks;
    } else perQuestion[q.position] = "wrong";
  }
  return { score, total, perQuestion };
}

/** Keeps only answers that point at a real option of a real question. */
export function cleanAnswers(raw: unknown, questions: Pick<Question, "position" | "options">[]): Answers {
  const out: Answers = {};
  if (!raw || typeof raw !== "object") return out;
  const byPos = new Map(questions.map((q) => [String(q.position), q.options.length]));
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = byPos.get(k);
    if (n !== undefined && Number.isInteger(v) && (v as number) >= 0 && (v as number) < n) out[k] = v as number;
  }
  return out;
}

export type Issue = { position: number; problem: string };

/** What stops sending: no questions, a question without text, fewer than 2 options, or no right answer. */
export function questionIssues(questions: Question[]): Issue[] {
  const issues: Issue[] = [];
  for (const q of questions) {
    if (!q.text.trim()) issues.push({ position: q.position, problem: "has no question text" });
    const filled = q.options.filter((o) => o.trim()).length;
    if (filled < MIN_OPTIONS) issues.push({ position: q.position, problem: "needs at least 2 options" });
    if (q.correct === null || q.correct < 0 || q.correct >= q.options.length || !q.options[q.correct]?.trim()) issues.push({ position: q.position, problem: "has no right answer yet" });
  }
  return issues;
}

const OPTION_RE = /^\s*\(?([A-Ea-e])[.):]\s+(.*)$/;
const QUESTION_RE = /^\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[.):]\s*(.*)$/i;
const ANSWER_RE = /^\s*(?:answer|ans|correct(?: answer)?)\s*[:=-]\s*\(?([A-Ea-e])\)?\b/i;
/** "A. 11/12   B. 7/12   C. 5/6" on one line (common in typed past papers). */
const INLINE_OPTIONS_RE = /(?:^|\s)\(?([A-E])[.)]\s+/g;

function splitInlineOptions(line: string): string[] | null {
  const marks = [...line.matchAll(INLINE_OPTIONS_RE)];
  if (marks.length < 2) return null;
  const letters = marks.map((m) => m[1]);
  if (letters.join("") !== LETTERS.slice(0, letters.length).join("")) return null;
  return marks.map((m, i) => {
    const start = (m.index ?? 0) + m[0].length;
    const end = i + 1 < marks.length ? (marks[i + 1].index ?? line.length) : line.length;
    return line.slice(start, end).trim();
  });
}

/**
 * Reads questions written like:
 *   1. Question text
 *   A. option
 *   B. option
 *   Answer: B
 * Options can also sit on one line ("A. x  B. y  C. z"). Lines that continue a question are joined to it.
 */
export function parseQuestionText(text: string): Question[] {
  const lines = text.replace(/\r\n?/g, "\n").replace(/ /g, " ").split("\n");
  const out: Question[] = [];
  let cur: Question | null = null;
  const push = () => {
    if (cur && (cur.text.trim() || cur.options.length)) out.push({ ...cur, text: cur.text.trim(), options: cur.options.map((o) => o.trim()) });
    cur = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const ans = ANSWER_RE.exec(line);
    if (ans && cur) {
      (cur as Question).correct = LETTERS.indexOf(ans[1].toUpperCase() as (typeof LETTERS)[number]);
      continue;
    }
    const q = QUESTION_RE.exec(line);
    if (q) {
      push();
      cur = { position: out.length + 1, text: q[2], options: [], correct: null, marks: 1 };
      // "1. What is 2 + 2?  A. 3  B. 4" on one line
      const rest = splitInlineOptions(q[2]);
      if (rest) {
        const first = q[2].search(/(?:^|\s)\(?A[.)]\s+/);
        cur.text = q[2].slice(0, Math.max(0, first)).trim();
        cur.options = rest;
      }
      continue;
    }
    const inline = splitInlineOptions(line);
    if (inline && cur) {
      (cur as Question).options.push(...inline);
      continue;
    }
    const opt = OPTION_RE.exec(line);
    if (opt && cur && LETTERS.indexOf(opt[1].toUpperCase() as (typeof LETTERS)[number]) === (cur as Question).options.length) {
      (cur as Question).options.push(opt[2]);
      continue;
    }
    if (cur) {
      const c = cur as Question;
      if (c.options.length) c.options[c.options.length - 1] += ` ${line}`;
      else c.text += ` ${line}`;
    }
  }
  push();
  return out.slice(0, MAX_QUESTIONS).map((q, i) => ({ ...q, position: i + 1, options: q.options.slice(0, MAX_OPTIONS) }));
}

/** One CSV line → cells (handles quotes and commas inside quotes). */
export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** Rows with columns question, A, B, C, D (E optional), answer. A header row is skipped. */
export function questionsFromRows(rows: string[][]): Question[] {
  if (!rows.length) return [];
  const head = rows[0].map((c) => c.trim().toLowerCase());
  const hasHeader = head[0]?.startsWith("question");
  const answerCol = hasHeader ? head.findIndex((h) => h.startsWith("answer") || h === "correct") : -1;
  const body = hasHeader ? rows.slice(1) : rows;
  return body
    .map((r, i) => {
      const cells = r.map((c) => (c ?? "").trim());
      const ansIdx = answerCol >= 0 ? answerCol : cells.length - 1;
      const options = cells.slice(1, ansIdx).filter((o, j, all) => o || all.slice(j).some(Boolean)).slice(0, MAX_OPTIONS);
      while (options.length && !options[options.length - 1]) options.pop();
      const letter = (cells[ansIdx] ?? "").replace(/[^A-Ea-e]/g, "").toUpperCase().slice(0, 1);
      const correct = letter ? LETTERS.indexOf(letter as (typeof LETTERS)[number]) : -1;
      return { position: i + 1, text: cells[0] ?? "", options, correct: correct >= 0 && correct < options.length ? correct : null, marks: 1 };
    })
    .filter((q) => q.text || q.options.length)
    .slice(0, MAX_QUESTIONS)
    .map((q, i) => ({ ...q, position: i + 1 }));
}

/** When the time runs out (null = no limit). The start is saved on the server, so a refresh doesn't reset it. */
export function deadline(startedAt: string | null, limitMinutes: number | null) {
  if (!startedAt || !limitMinutes) return null;
  return new Date(Date.parse(startedAt) + limitMinutes * 60_000);
}

/** A few seconds of grace for answers sent right at the end. */
export const GRACE_MS = 15_000;
export const isOverTime = (startedAt: string | null, limitMinutes: number | null, now: Date) => {
  const d = deadline(startedAt, limitMinutes);
  return d !== null && now.getTime() > d.getTime() + GRACE_MS;
};

/** "14:32 left" / "1:05:00 left". */
export function timeLeftLabel(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

/** The answers can be shown: straight after submitting, or once the teacher releases them. */
export const answersVisible = (a: { reveal: "immediate" | "manual" }, r: { submitted_at: string | null; released_at: string | null }) =>
  Boolean(r.submitted_at) && (a.reveal === "immediate" || Boolean(r.released_at));
