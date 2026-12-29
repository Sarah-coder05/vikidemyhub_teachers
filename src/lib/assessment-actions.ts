"use server";

import { revalidatePath } from "next/cache";
import { getUserId } from "@/lib/auth/dal";
import { importQuestions } from "@/lib/assessment-import";
import { MAX_OPTIONS, MAX_QUESTIONS, questionIssues, TIME_LIMITS, USE_AS, isOverTime, type Question, type UseAs } from "@/lib/assessment-rules";
import { ASSESSMENT_BUCKET, assessmentRole, isUuid, loadAssessment, remarkAll, signedAssessmentUrl, submitCopy } from "@/lib/assessments";
import { assignableStudents } from "@/lib/assignments";
import { safeFileName, sniffType } from "@/lib/chat-rules";
import { emailAnswersReleased, emailAssessmentSet } from "@/lib/class-emails";
import { familyRecipients } from "@/lib/schoolwork-recipients";
import { createAdminClient } from "@/lib/supabase/admin";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const SITE = process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ? process.env.NEXT_PUBLIC_APP_URL : "https://teachers.vikidemyhub.com";
const MB = 1024 * 1024;

async function currentTeacher() {
  const { supabase, userId } = await getUserId();
  if (!userId) return null;
  const { data } = await supabase.from("teachers").select("id, full_name, timezone").eq("id", userId).maybeSingle();
  return data;
}

type UploadKind = "docx" | "xlsx" | "csv" | "pdf-import" | "pdf-paper" | "image";
const LIMITS: Record<UploadKind, { types: string[]; max: number }> = {
  docx: { types: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"], max: 10 * MB },
  xlsx: { types: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], max: 10 * MB },
  csv: { types: ["text/csv", "text/plain", "application/vnd.ms-excel"], max: 2 * MB },
  "pdf-import": { types: ["application/pdf"], max: 20 * MB },
  "pdf-paper": { types: ["application/pdf"], max: 20 * MB },
  image: { types: ["image/jpeg", "image/png", "image/webp"], max: 10 * MB },
};

/** One-time upload link for a question file, a past paper or a question picture. */
export async function startAssessmentUpload(kind: UploadKind, file: { name: string; type: string; size: number }): Promise<{ ok: true; path: string; token: string; contentType: string } | Fail> {
  const t = await currentTeacher();
  if (!t) return fail("Please log in again.");
  const limit = LIMITS[kind];
  if (!limit) return fail("Something didn't look right.");
  // Browsers label CSVs differently; store them all as text/csv.
  const contentType = kind === "csv" ? "text/csv" : file?.type;
  if (!limit.types.includes(file?.type) && kind !== "csv") return fail(kind === "image" ? "Add a JPG, PNG or WebP picture." : kind === "docx" ? "Upload a Word file saved as .docx." : kind === "xlsx" ? "Upload an Excel file saved as .xlsx." : "Upload a PDF.");
  if (typeof file.size !== "number" || file.size <= 0) return fail("That file is empty.");
  if (file.size > limit.max) return fail(`That file is over ${limit.max / MB} MB.`);
  const folder = kind === "pdf-paper" ? "papers" : kind === "image" ? "images" : "imports";
  const path = `${folder}/${t.id}/${crypto.randomUUID()}-${safeFileName(String(file.name ?? "file"))}`;
  const { data, error } = await createAdminClient().storage.from(ASSESSMENT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return fail("We couldn't start the upload. Please try again.");
  return { ok: true, path, token: data.token, contentType };
}

/** Reads questions from an uploaded Word, Excel, CSV or typed PDF. The file is deleted after reading. */
export async function readQuestionFile(path: string, kind: "docx" | "xlsx" | "csv" | "pdf"): Promise<{ ok: true; questions: Question[]; pages?: number } | Fail> {
  const t = await currentTeacher();
  if (!t) return fail("Please log in again.");
  if (!path.startsWith(`imports/${t.id}/`) || path.includes("..")) return fail("That file didn't upload properly.");
  const admin = createAdminClient();
  const { data: blob, error } = await admin.storage.from(ASSESSMENT_BUCKET).download(path);
  await admin.storage.from(ASSESSMENT_BUCKET).remove([path]);
  if (error || !blob) return fail("That file didn't upload properly. Please try again.");
  return importQuestions(new Uint8Array(await blob.arrayBuffer()), kind);
}

export type NewAssessmentInput = {
  title: string;
  studentIds: string[];
  useAs: UseAs;
  timeLimit: number | null;
  reveal: "immediate" | "manual";
  kind: "questions" | "answer_sheet";
  questions: { text: string; options: string[]; correct: number | null; marks: number; explanation?: string; imagePath?: string | null }[];
  /** Past paper + answer sheet: the PDF and the key (one letter per question). */
  paper?: { path: string; name: string } | null;
  answerKey?: (number | null)[];
};

/** Sends an assessment to one or several of the teacher's students. Can't send until every question has a right answer. */
export async function createAssessment(input: NewAssessmentInput): Promise<{ ok: true; id: string; count: number } | Fail> {
  const t = await currentTeacher();
  if (!t) return fail("Please log in again.");
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  if (!title) return fail("Give the assessment a title.");
  if (title.length > 120) return fail("Keep the title to 120 characters or fewer.");
  if (!(input.useAs in USE_AS)) return fail("Choose how you'll use it.");
  if (!(TIME_LIMITS as readonly (number | null)[]).includes(input.timeLimit)) return fail("Choose a time limit.");
  if (input.reveal !== "immediate" && input.reveal !== "manual") return fail("Choose when they see the right answers.");

  const mine = new Set((await assignableStudents(t.id)).map((s) => s.id));
  const studentIds = [...new Set(Array.isArray(input.studentIds) ? input.studentIds : [])];
  if (!studentIds.length) return fail("Choose who it's for.");
  if (studentIds.some((id) => !mine.has(id))) return fail("Pick from your own students.");

  const admin = createAdminClient();
  let rows: { position: number; text: string; options: string[]; correct_index: number; marks: number; explanation: string | null; image_path: string | null }[] = [];
  let paper: { pdf_path: string; pdf_name: string } | null = null;

  if (input.kind === "answer_sheet") {
    const key = Array.isArray(input.answerKey) ? input.answerKey : [];
    if (key.length < 1 || key.length > MAX_QUESTIONS) return fail(`Enter the number of questions (1 to ${MAX_QUESTIONS}).`);
    const missing = key.map((k, i) => (Number.isInteger(k) && (k as number) >= 0 && (k as number) < 4 ? null : i + 1)).filter(Boolean);
    if (missing.length) return fail(`Tap the right letter for question${missing.length === 1 ? "" : "s"} ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? "…" : ""}.`);
    const p = String(input.paper?.path ?? "");
    if (!p.startsWith(`papers/${t.id}/`) || p.includes("..")) return fail("Upload the past paper PDF first.");
    const { data: blob } = await admin.storage.from(ASSESSMENT_BUCKET).download(p);
    if (!blob || sniffType(new Uint8Array(await blob.slice(0, 16).arrayBuffer())) !== "application/pdf") return fail("The past paper must be a PDF.");
    paper = { pdf_path: p, pdf_name: String(input.paper?.name ?? "past-paper.pdf").slice(0, 200) };
    rows = key.map((k, i) => ({ position: i + 1, text: "", options: [], correct_index: k as number, marks: 1, explanation: null, image_path: null }));
  } else {
    const qs = Array.isArray(input.questions) ? input.questions.slice(0, MAX_QUESTIONS + 1) : [];
    if (!qs.length) return fail("Add at least one question.");
    if (qs.length > MAX_QUESTIONS) return fail(`Keep it to ${MAX_QUESTIONS} questions or fewer.`);
    const cleaned: Question[] = qs.map((q, i) => ({
      position: i + 1,
      text: String(q?.text ?? "").trim().slice(0, 3000),
      options: (Array.isArray(q?.options) ? q.options : []).slice(0, MAX_OPTIONS).map((o) => String(o ?? "").trim().slice(0, 500)),
      correct: Number.isInteger(q?.correct) ? (q.correct as number) : null,
      marks: Number.isInteger(q?.marks) && q.marks >= 1 && q.marks <= 100 ? q.marks : 1,
      explanation: q?.explanation ? String(q.explanation).trim().slice(0, 2000) : null,
    }));
    // Drop empty trailing options so "A, B, (blank), (blank)" is a 2-option question.
    for (const q of cleaned) while (q.options.length && !q.options[q.options.length - 1]) q.options.pop();
    const issues = questionIssues(cleaned);
    if (issues.length) return fail(`Question ${issues[0].position} ${issues[0].problem}.${issues.length > 1 ? ` ${issues.length - 1} more to fix.` : ""}`);
    if (cleaned.some((q) => q.options.some((o) => !o))) return fail("Fill in every option, or remove the empty ones.");
    rows = cleaned.map((q, i) => {
      const img = qs[i]?.imagePath ? String(qs[i].imagePath) : null;
      return {
        position: q.position,
        text: q.text,
        options: q.options,
        correct_index: q.correct as number,
        marks: q.marks,
        explanation: q.explanation ?? null,
        image_path: img && img.startsWith(`images/${t.id}/`) && !img.includes("..") ? img : null,
      };
    });
  }

  const { data: a, error } = await admin
    .from("assessments")
    .insert({
      teacher_id: t.id,
      title,
      kind: input.kind,
      use_as: input.useAs,
      time_limit_minutes: input.timeLimit,
      reveal: input.reveal,
      pdf_path: paper?.pdf_path ?? null,
      pdf_name: paper?.pdf_name ?? null,
      question_count: rows.length,
    })
    .select("id")
    .single();
  if (error || !a) return fail("We couldn't send the assessment. Please try again.");
  const { error: qErr } = await admin.from("assessment_questions").insert(rows.map((r) => ({ ...r, assessment_id: a.id })));
  const { data: copies, error: rErr } = await admin
    .from("assessment_recipients")
    .insert(studentIds.map((student_id) => ({ assessment_id: a.id, student_id })))
    .select("id, student_id");
  if (qErr || rErr || !copies) return fail("We couldn't send the assessment. Please try again.");

  const teacherFirst = t.full_name?.split(" ")[0] ?? "Your teacher";
  for (const c of copies) {
    for (const to of await familyRecipients(c.student_id)) {
      await emailAssessmentSet({ ...to, teacherFirst, title, questions: rows.length, timeLimit: input.timeLimit, href: `${SITE}/learn/assessments/${c.id}` }).catch(() => {});
    }
  }
  revalidatePath("/assessments");
  return { ok: true, id: a.id, count: copies.length };
}

async function teacherOwns(assessmentId: string) {
  const t = await currentTeacher();
  if (!t || !isUuid(assessmentId)) return null;
  const loaded = await loadAssessment(assessmentId);
  return loaded && loaded.assessment.teacher_id === t.id ? { t, ...loaded } : null;
}

/** "Change the right answer": re-marks everyone who took it; they see "Score updated". */
export async function changeRightAnswer(assessmentId: string, position: number, correct: number): Promise<{ ok: true; changed: number } | Fail> {
  const own = await teacherOwns(assessmentId);
  if (!own) return fail("This isn't your assessment.");
  const q = own.questions.find((x) => x.position === position);
  if (!q) return fail("We couldn't find that question.");
  const count = own.assessment.kind === "answer_sheet" ? 4 : q.options.length;
  if (!Number.isInteger(correct) || correct < 0 || correct >= count) return fail("Choose one of the options.");
  if (correct === q.correct_index) return { ok: true, changed: 0 };
  const { error } = await createAdminClient().from("assessment_questions").update({ correct_index: correct }).eq("id", q.id);
  if (error) return fail("We couldn't save that. Please try again.");
  const changed = await remarkAll(assessmentId);
  revalidatePath(`/assessments/${assessmentId}`);
  return { ok: true, changed };
}

/** "Show <student> the answers" (or everyone's, without a recipient). */
export async function releaseAnswers(assessmentId: string, recipientId?: string): Promise<{ ok: true } | Fail> {
  const own = await teacherOwns(assessmentId);
  if (!own) return fail("This isn't your assessment.");
  const admin = createAdminClient();
  let q = admin.from("assessment_recipients").update({ released_at: new Date().toISOString() }).eq("assessment_id", assessmentId).is("released_at", null).not("submitted_at", "is", null);
  if (recipientId) q = q.eq("id", recipientId);
  const { data: released, error } = await q.select("id, student_id, score, total");
  if (error) return fail("We couldn't release the answers. Please try again.");
  const teacherFirst = own.t.full_name?.split(" ")[0] ?? "Your teacher";
  for (const r of released ?? []) {
    for (const to of await familyRecipients(r.student_id)) {
      await emailAnswersReleased({ ...to, teacherFirst, title: own.assessment.title, score: `${r.score ?? 0} out of ${r.total ?? 0}`, href: `${SITE}/learn/assessments/${r.id}` }).catch(() => {});
    }
  }
  revalidatePath(`/assessments/${assessmentId}`);
  return { ok: true };
}

/** Lets a student take it again (their answers and score are cleared; it counts as a new attempt). */
export async function allowRetake(recipientId: string): Promise<{ ok: true } | Fail> {
  const { userId } = await getUserId();
  if (!userId || (await assessmentRole(recipientId, userId)) !== "teacher") return fail("This isn't one of your students.");
  const admin = createAdminClient();
  const { data: r } = await admin.from("assessment_recipients").select("attempt, assessment_id, submitted_at").eq("id", recipientId).single();
  if (!r?.submitted_at) return fail("They haven't submitted it yet.");
  const { error } = await admin
    .from("assessment_recipients")
    .update({ started_at: null, submitted_at: null, answers: {}, score: null, total: null, released_at: null, score_updated_at: null, retake_allowed: true, attempt: r.attempt + 1 })
    .eq("id", recipientId);
  if (error) return fail("We couldn't allow a retake. Please try again.");
  revalidatePath(`/assessments/${r.assessment_id}`);
  return { ok: true };
}

// --- Student -------------------------------------------------------------------------------------

async function studentCopy(recipientId: unknown) {
  const { userId } = await getUserId();
  if (!userId || !isUuid(recipientId)) return { error: "Please log in again." } as const;
  const role = await assessmentRole(recipientId, userId);
  if (role !== "learner") return { error: role === "parent" ? "Parents can see the score but can't take the assessment." : "This isn't your assessment." } as const;
  const admin = createAdminClient();
  const { data: r } = await admin.from("assessment_recipients").select("*").eq("id", recipientId).single();
  const loaded = r ? await loadAssessment(r.assessment_id) : null;
  if (!r || !loaded) return { error: "We couldn't find that assessment." } as const;
  return { r, ...loaded };
}

/** Starts the clock (once; the start time is saved, so refreshing doesn't reset it). */
export async function startAssessment(recipientId: string): Promise<{ ok: true; startedAt: string } | Fail> {
  const c = await studentCopy(recipientId);
  if ("error" in c) return fail(c.error ?? "");
  if (c.r.started_at) return { ok: true, startedAt: c.r.started_at };
  const now = new Date().toISOString();
  const { data } = await createAdminClient().from("assessment_recipients").update({ started_at: now }).eq("id", recipientId).is("started_at", null).select("started_at").maybeSingle();
  return { ok: true, startedAt: data?.started_at ?? now };
}

/** Saves one answer as the student goes (null clears it). Refused after submitting or once time is up. */
export async function saveAnswer(recipientId: string, position: number, choice: number | null): Promise<{ ok: true } | (Fail & { timeUp?: boolean })> {
  const c = await studentCopy(recipientId);
  if ("error" in c) return fail(c.error ?? "");
  if (c.r.submitted_at) return fail("You've already submitted this.");
  if (isOverTime(c.r.started_at, c.assessment.time_limit_minutes, new Date())) return { ...fail("Time's up."), timeUp: true };
  const q = c.questions.find((x) => x.position === position);
  if (!q) return fail("We couldn't find that question.");
  const count = c.assessment.kind === "answer_sheet" ? 4 : q.options.length;
  if (choice !== null && (!Number.isInteger(choice) || choice < 0 || choice >= count)) return fail("Choose one of the options.");
  const answers = { ...(c.r.answers ?? {}) };
  if (choice === null) delete answers[String(position)];
  else answers[String(position)] = choice;
  const { error } = await createAdminClient().from("assessment_recipients").update({ answers, started_at: c.r.started_at ?? new Date().toISOString() }).eq("id", recipientId).is("submitted_at", null);
  return error ? fail("We couldn't save that answer. Check your connection.") : { ok: true };
}

/** Submits: marked on the server against the teacher's answers. One attempt unless the teacher allows a retake. */
export async function submitAssessment(recipientId: string): Promise<{ ok: true; score: number; total: number } | Fail> {
  const c = await studentCopy(recipientId);
  if ("error" in c) return fail(c.error ?? "");
  if (c.r.submitted_at) return fail("You've already submitted this.");
  const done = await submitCopy(c.r, c.questions);
  if (!done) return fail("You've already submitted this.");
  revalidatePath(`/learn/assessments/${recipientId}`);
  return { ok: true, score: done.score ?? 0, total: done.total ?? 0 };
}

/** A 5-minute link to a question picture or the past paper, for anyone in this copy. */
export async function assessmentFileUrl(recipientId: string, what: { paper: true } | { position: number }): Promise<{ ok: true; url: string } | Fail> {
  const { userId } = await getUserId();
  if (!userId || !(await assessmentRole(recipientId, userId))) return fail("You can't open this file.");
  const admin = createAdminClient();
  const { data: r } = await admin.from("assessment_recipients").select("assessment_id").eq("id", recipientId).single();
  if (!r) return fail("We couldn't find that file.");
  let path: string | null = null;
  if ("paper" in what) path = (await admin.from("assessments").select("pdf_path").eq("id", r.assessment_id).single()).data?.pdf_path ?? null;
  else path = (await admin.from("assessment_questions").select("image_path").eq("assessment_id", r.assessment_id).eq("position", what.position).maybeSingle()).data?.image_path ?? null;
  const url = path ? await signedAssessmentUrl(path) : null;
  return url ? { ok: true, url } : fail("We couldn't open that file.");
}

/** For the teacher's builder preview of an uploaded question picture. */
export async function teacherImageUrl(path: string): Promise<{ ok: true; url: string } | Fail> {
  const t = await currentTeacher();
  if (!t || !path.startsWith(`images/${t.id}/`) || path.includes("..")) return fail("We couldn't open that picture.");
  const url = await signedAssessmentUrl(path);
  return url ? { ok: true, url } : fail("We couldn't open that picture.");
}
