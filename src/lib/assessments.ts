import "server-only";
import { answersVisible, cleanAnswers, isOverTime, mark } from "./assessment-rules";
import { createAdminClient } from "./supabase/admin";
import type { AssessmentQuestionRow, AssessmentRecipientRow, AssessmentRow } from "@/types/database";

/**
 * Assessments: multiple choice, marked on the server. The answer key never leaves the server for a student
 * or parent until the answers are released (straight after submitting, or when the teacher says so).
 */

export const ASSESSMENT_BUCKET = "assessment-files";
export type AssessmentRole = "teacher" | "learner" | "parent";
export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export async function assessmentRole(recipientId: string, userId: string): Promise<AssessmentRole | null> {
  if (!isUuid(recipientId)) return null;
  const { data } = await createAdminClient().rpc("assessment_role", { p_recipient: recipientId, p_user: userId });
  return (data as AssessmentRole | null) ?? null;
}

export async function loadAssessment(id: string) {
  const admin = createAdminClient();
  const [{ data: a }, { data: questions }] = await Promise.all([
    admin.from("assessments").select("*").eq("id", id).maybeSingle(),
    admin.from("assessment_questions").select("*").eq("assessment_id", id).order("position"),
  ]);
  return a ? { assessment: a, questions: (questions ?? []) as AssessmentQuestionRow[] } : null;
}

/** Marks a copy against the current answer key and saves the score. */
export async function scoreCopy(r: AssessmentRecipientRow, questions: AssessmentQuestionRow[]) {
  const answers = cleanAnswers(r.answers, questions.map((q) => ({ position: q.position, options: q.options.length ? q.options : ["A", "B", "C", "D"] })));
  return mark(
    questions.map((q) => ({ position: q.position, correct: q.correct_index, marks: q.marks })),
    answers,
  );
}

/** Submits a copy: marks it with what's saved, on the server. Returns the updated row. */
export async function submitCopy(r: AssessmentRecipientRow, questions: AssessmentQuestionRow[], now = new Date()) {
  const { score, total } = await scoreCopy(r, questions);
  const { data } = await createAdminClient()
    .from("assessment_recipients")
    .update({ submitted_at: now.toISOString(), score, total })
    .eq("id", r.id)
    .is("submitted_at", null)
    .select("*")
    .maybeSingle();
  return data;
}

/** When time ran out while the student was away, submit what they'd answered. */
export async function submitIfOverTime(r: AssessmentRecipientRow, a: AssessmentRow, questions: AssessmentQuestionRow[], now = new Date()) {
  if (r.submitted_at || !isOverTime(r.started_at, a.time_limit_minutes, now)) return r;
  return (await submitCopy(r, questions, now)) ?? r;
}

/** Everything a student or parent may see of one copy. No answer key until it's released. */
export type StudentView = {
  recipientId: string;
  title: string;
  teacherName: string;
  kind: AssessmentRow["kind"];
  useAs: AssessmentRow["use_as"];
  timeLimit: number | null;
  startedAt: string | null;
  submittedAt: string | null;
  answers: Record<string, number>;
  score: number | null;
  total: number | null;
  scoreUpdatedAt: string | null;
  revealed: boolean;
  hasPdf: boolean;
  pdfName: string | null;
  questions: { position: number; text: string; options: string[]; hasImage: boolean; correct?: number; explanation?: string | null }[];
};

export function studentView(a: AssessmentRow, r: AssessmentRecipientRow, questions: AssessmentQuestionRow[], teacherName: string): StudentView {
  const revealed = answersVisible(a, r);
  return {
    recipientId: r.id,
    title: a.title,
    teacherName,
    kind: a.kind,
    useAs: a.use_as,
    timeLimit: a.time_limit_minutes,
    startedAt: r.started_at,
    submittedAt: r.submitted_at,
    answers: r.answers ?? {},
    score: r.submitted_at ? r.score : null,
    total: r.submitted_at ? r.total : null,
    scoreUpdatedAt: r.score_updated_at,
    revealed,
    hasPdf: Boolean(a.pdf_path),
    pdfName: a.pdf_name,
    questions: questions.map((q) => ({
      position: q.position,
      text: q.text,
      options: q.options,
      hasImage: Boolean(q.image_path),
      ...(revealed ? { correct: q.correct_index, explanation: q.explanation } : {}),
    })),
  };
}

/** Re-marks every submitted copy after the teacher changes an answer. Copies whose score changed get "Score updated". */
export async function remarkAll(assessmentId: string) {
  const admin = createAdminClient();
  const loaded = await loadAssessment(assessmentId);
  if (!loaded) return 0;
  const { data: copies } = await admin.from("assessment_recipients").select("*").eq("assessment_id", assessmentId).not("submitted_at", "is", null);
  let changed = 0;
  for (const r of copies ?? []) {
    const { score, total } = await scoreCopy(r, loaded.questions);
    if (score !== r.score || total !== r.total) {
      changed++;
      await admin.from("assessment_recipients").update({ score, total, score_updated_at: new Date().toISOString() }).eq("id", r.id);
    }
  }
  return changed;
}

export async function signedAssessmentUrl(path: string) {
  const { data } = await createAdminClient().storage.from(ASSESSMENT_BUCKET).createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}

/** A teacher's assessments with who they're for, how many submitted, and the average score. */
export async function teacherAssessments(teacherId: string) {
  const admin = createAdminClient();
  const { data: list } = await admin.from("assessments").select("*").eq("teacher_id", teacherId).order("created_at", { ascending: false });
  const ids = (list ?? []).map((a) => a.id);
  const { data: copies } = ids.length ? await admin.from("assessment_recipients").select("*").in("assessment_id", ids) : { data: [] };
  const sIds = [...new Set((copies ?? []).map((c) => c.student_id))];
  const { data: students } = sIds.length ? await admin.from("students").select("id, first_name, last_name").in("id", sIds) : { data: [] };
  const name = new Map((students ?? []).map((s) => [s.id, [s.first_name, s.last_name].filter(Boolean).join(" ")]));
  return (list ?? []).map((a) => {
    const mine = (copies ?? []).filter((c) => c.assessment_id === a.id);
    const done = mine.filter((c) => c.submitted_at && c.total);
    const average = done.length ? Math.round((done.reduce((sum, c) => sum + (c.score ?? 0) / (c.total ?? 1), 0) / done.length) * 100) : null;
    return {
      assessment: a,
      copies: mine.map((c) => ({ ...c, studentName: name.get(c.student_id) ?? "Student" })),
      submitted: done.length,
      average,
    };
  });
}

/** One student's copies (for their Home, the parent and the teacher's student page). */
export async function studentAssessmentCopies(studentId: string) {
  const admin = createAdminClient();
  const { data: copies } = await admin.from("assessment_recipients").select("*").eq("student_id", studentId).order("created_at", { ascending: false });
  const aIds = [...new Set((copies ?? []).map((c) => c.assessment_id))];
  const { data: list } = aIds.length ? await admin.from("assessments").select("*").in("id", aIds) : { data: [] };
  const byId = new Map((list ?? []).map((a) => [a.id, a]));
  return (copies ?? []).flatMap((c) => {
    const a = byId.get(c.assessment_id);
    return a ? [{ copy: c, assessment: a }] : [];
  });
}
