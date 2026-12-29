"use server";

import { revalidatePath } from "next/cache";
import { getUserId } from "@/lib/auth/dal";
import { checkMark, checkNewAssignment, isLate, MAX_FILES, MAX_NOTE, MAX_TEXT_ANSWER, scoreLabel, type NewAssignmentInput } from "@/lib/assignment-rules";
import { ASSIGNMENT_BUCKET, assignableStudents, assignmentRole, isUuid, signedUrl } from "@/lib/assignments";
import { ALLOWED_TYPES, MAX_FILE_BYTES } from "@/lib/chat";
import { safeFileName, sniffType } from "@/lib/chat-rules";
import { emailAssignmentMarked, emailAssignmentSet } from "@/lib/class-emails";
import { classTime } from "@/lib/slots";
import { familyRecipients } from "@/lib/schoolwork-recipients";
import { createAdminClient } from "@/lib/supabase/admin";
import type { FileType } from "@/types/database";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const SITE = process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ? process.env.NEXT_PUBLIC_APP_URL : "https://teachers.vikidemyhub.com";
const TYPE_ERROR = "Send a photo (JPG, PNG, WebP or HEIC) or a PDF.";
const SIZE_ERROR = "That file is over 10 MB. Try a smaller photo or PDF.";

async function currentTeacher() {
  const { supabase, userId } = await getUserId();
  if (!userId) return null;
  const { data } = await supabase.from("teachers").select("id, full_name, timezone").eq("id", userId).maybeSingle();
  return data;
}

function checkFileClaim(file: { type: string; size: number }) {
  if (!(file?.type in ALLOWED_TYPES)) return TYPE_ERROR;
  if (typeof file.size !== "number" || file.size <= 0) return "That file is empty.";
  if (file.size > MAX_FILE_BYTES) return SIZE_ERROR;
  return null;
}

/** Downloads an uploaded file and checks what it really is (never trust the name). Removes it if it's refused. */
async function verifyUpload(path: string): Promise<{ ok: true; type: FileType; size: number } | Fail> {
  const admin = createAdminClient();
  const { data: blob, error } = await admin.storage.from(ASSIGNMENT_BUCKET).download(path);
  if (error || !blob) return fail("That file didn't upload properly. Please try again.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const type = sniffType(bytes.subarray(0, 16));
  if (!type || bytes.byteLength > MAX_FILE_BYTES) {
    await admin.storage.from(ASSIGNMENT_BUCKET).remove([path]);
    return fail(!type ? TYPE_ERROR : SIZE_ERROR);
  }
  return { ok: true, type, size: bytes.byteLength };
}

// --- Teacher ------------------------------------------------------------------------------------

/** One-time upload link for the teacher's worksheet (a PDF or photo, up to 10 MB). */
export async function startWorksheetUpload(file: { name: string; type: string; size: number }): Promise<{ ok: true; path: string; token: string } | Fail> {
  const t = await currentTeacher();
  if (!t) return fail("Please log in again.");
  const bad = checkFileClaim(file);
  if (bad) return fail(bad);
  const path = `worksheets/${t.id}/${crypto.randomUUID()}-${safeFileName(String(file.name ?? "worksheet"))}`;
  const { data, error } = await createAdminClient().storage.from(ASSIGNMENT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return fail("We couldn't start the upload. Please try again.");
  return { ok: true, path, token: data.token };
}

/** Sets an assignment for one or several students: each gets their own copy, an email (if on) and sees it on Home. */
export async function createAssignment(input: NewAssignmentInput & { worksheet?: { path: string; name: string } | null }): Promise<{ ok: true; count: number } | Fail> {
  const t = await currentTeacher();
  if (!t) return fail("Please log in again.");
  const now = new Date();
  const checked = checkNewAssignment(input, t.timezone, now);
  if (!checked.ok) return checked;

  // Only the teacher's own students (those who have paid them).
  const mine = await assignableStudents(t.id);
  const allowed = new Set(mine.map((s) => s.id));
  const studentIds = [...new Set(input.studentIds)].filter((id) => allowed.has(id));
  if (!studentIds.length || studentIds.length !== new Set(input.studentIds).size) return fail("Pick from your own students.");

  let worksheet: { worksheet_path: string; worksheet_name: string; worksheet_type: FileType } | null = null;
  if (input.worksheet) {
    const path = String(input.worksheet.path ?? "");
    if (!path.startsWith(`worksheets/${t.id}/`) || path.includes("..")) return fail("The worksheet didn't upload properly. Please try again.");
    const v = await verifyUpload(path);
    if (!v.ok) return v;
    worksheet = { worksheet_path: path, worksheet_name: String(input.worksheet.name ?? "worksheet").slice(0, 200), worksheet_type: v.type };
  }

  const admin = createAdminClient();
  const { data: a, error } = await admin
    .from("assignments")
    .insert({
      teacher_id: t.id,
      title: input.title.trim(),
      instructions: input.instructions.trim(),
      due_at: checked.dueAt.toISOString(),
      score_out_of: input.scoreOutOf,
      allow_files: Boolean(input.allowFiles),
      allow_text: Boolean(input.allowText),
      worksheet_path: worksheet?.worksheet_path ?? null,
      worksheet_name: worksheet?.worksheet_name ?? null,
      worksheet_type: worksheet?.worksheet_type ?? null,
    })
    .select("id")
    .single();
  if (error || !a) return fail("We couldn't set the assignment. Please try again.");
  const { data: copies, error: rErr } = await admin
    .from("assignment_recipients")
    .insert(studentIds.map((student_id) => ({ assignment_id: a.id, student_id })))
    .select("id, student_id");
  if (rErr || !copies) return fail("We couldn't set the assignment. Please try again.");

  const teacherFirst = t.full_name?.split(" ")[0] ?? "Your teacher";
  await Promise.all(
    copies.map(async (c) => {
      for (const to of await familyRecipients(c.student_id)) {
        await emailAssignmentSet({
          ...to,
          teacherFirst,
          title: input.title.trim(),
          due: classTime(checked.dueAt.toISOString(), to.zone || t.timezone, { weekday: "short" }),
          href: `${SITE}/learn/assignments/${c.id}`,
        }).catch(() => {});
      }
    }),
  );
  revalidatePath("/assignments");
  return { ok: true, count: copies.length };
}

/** Sends back a score and/or comment. Correcting it later is allowed; removing it isn't (the database enforces it). */
export async function markAssignment(recipientId: string, input: { score: string; comment: string }): Promise<{ ok: true } | Fail> {
  const { userId } = await getUserId();
  if (!userId || !isUuid(recipientId)) return fail("Please log in again.");
  if ((await assignmentRole(recipientId, userId)) !== "teacher") return fail("This isn't one of your students' work.");
  const admin = createAdminClient();
  const { data: r } = await admin.from("assignment_recipients").select("*").eq("id", recipientId).single();
  const { data: a } = r ? await admin.from("assignments").select("*").eq("id", r.assignment_id).single() : { data: null };
  if (!r || !a) return fail("We couldn't find that work.");
  if (r.status === "set") return fail("This hasn't been handed in yet.");
  const m = checkMark(input, a.score_out_of);
  if (!m.ok) return m;
  if (r.status === "marked" && r.comment && !m.comment) return fail("Comments can't be removed. You can change the wording.");
  const updated = r.status === "marked";
  const { error } = await admin.from("assignment_recipients").update({ status: "marked", score: m.score, comment: m.comment }).eq("id", recipientId);
  if (error) return fail(error.message.includes("deleted") ? "Scores can't be removed once sent. You can change the number." : "We couldn't save that. Please try again.");

  const { data: t } = await admin.from("teachers").select("full_name").eq("id", a.teacher_id).single();
  for (const to of await familyRecipients(r.student_id)) {
    await emailAssignmentMarked({
      ...to,
      teacherFirst: t?.full_name?.split(" ")[0] ?? "Your teacher",
      title: a.title,
      score: scoreLabel(m.score, a.score_out_of),
      comment: m.comment,
      href: `${SITE}/learn/assignments/${recipientId}`,
      updated,
    }).catch(() => {});
  }
  revalidatePath("/assignments");
  return { ok: true };
}

// --- Student --------------------------------------------------------------------------------------

async function studentCopy(recipientId: unknown) {
  const { userId } = await getUserId();
  if (!userId || !isUuid(recipientId)) return null;
  const role = await assignmentRole(recipientId, userId);
  if (role !== "learner") return { error: role === "parent" ? "Parents can see the work but can't hand it in." : "This isn't your assignment." };
  const admin = createAdminClient();
  const { data: r } = await admin.from("assignment_recipients").select("*").eq("id", recipientId).single();
  const { data: a } = r ? await admin.from("assignments").select("*").eq("id", r.assignment_id).single() : { data: null };
  if (!r || !a) return { error: "We couldn't find that assignment." };
  if (r.status === "marked") return { error: "This has been marked, so it can't be changed." };
  return { r, a };
}

/** One-time upload link for a photo or PDF of the student's work. */
export async function startWorkUpload(recipientId: string, file: { name: string; type: string; size: number }): Promise<{ ok: true; path: string; token: string } | Fail> {
  const c = await studentCopy(recipientId);
  if (!c || "error" in c) return fail(c?.error ?? "Please log in again.");
  if (!c.a.allow_files) return fail("This assignment is typed answers only.");
  const bad = checkFileClaim(file);
  if (bad) return fail(bad);
  const { count } = await createAdminClient().from("assignment_files").select("id", { count: "exact", head: true }).eq("recipient_id", recipientId);
  if ((count ?? 0) >= MAX_FILES) return fail(`You can add up to ${MAX_FILES} files.`);
  const path = `work/${recipientId}/${crypto.randomUUID()}-${safeFileName(String(file.name ?? "work"))}`;
  const { data, error } = await createAdminClient().storage.from(ASSIGNMENT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return fail("We couldn't start the upload. Please try again.");
  return { ok: true, path, token: data.token };
}

/** Saves an uploaded file to the student's work (after checking what it really is). */
export async function addWorkFile(recipientId: string, file: { path: string; name: string }): Promise<{ ok: true; file: { id: string; name: string; type: FileType; size: number } } | Fail> {
  const c = await studentCopy(recipientId);
  if (!c || "error" in c) return fail(c?.error ?? "Please log in again.");
  const path = String(file?.path ?? "");
  if (!path.startsWith(`work/${recipientId}/`) || path.includes("..")) return fail("That file didn't upload properly. Please try again.");
  const admin = createAdminClient();
  const { count } = await admin.from("assignment_files").select("id", { count: "exact", head: true }).eq("recipient_id", recipientId);
  if ((count ?? 0) >= MAX_FILES) {
    await admin.storage.from(ASSIGNMENT_BUCKET).remove([path]);
    return fail(`You can add up to ${MAX_FILES} files.`);
  }
  const v = await verifyUpload(path);
  if (!v.ok) return v;
  const { data, error } = await admin
    .from("assignment_files")
    .insert({ recipient_id: recipientId, path, name: String(file.name ?? "work").slice(0, 200), type: v.type, size: v.size })
    .select("id, name, type, size")
    .single();
  if (error || !data) {
    await admin.storage.from(ASSIGNMENT_BUCKET).remove([path]);
    return fail(error?.message.includes("marked") ? "This has been marked, so it can't be changed." : "We couldn't add that file. Please try again.");
  }
  return { ok: true, file: data };
}

/** Removes one of the student's files (only before marking; the database enforces it). */
export async function removeWorkFile(recipientId: string, fileId: string): Promise<{ ok: true } | Fail> {
  const c = await studentCopy(recipientId);
  if (!c || "error" in c) return fail(c?.error ?? "Please log in again.");
  if (!isUuid(fileId)) return fail("We couldn't find that file.");
  const admin = createAdminClient();
  const { data: f } = await admin.from("assignment_files").select("path").eq("id", fileId).eq("recipient_id", recipientId).maybeSingle();
  if (!f) return fail("We couldn't find that file.");
  const { error } = await admin.from("assignment_files").delete().eq("id", fileId);
  if (error) return fail("This has been marked, so it can't be changed.");
  await admin.storage.from(ASSIGNMENT_BUCKET).remove([f.path]);
  return { ok: true };
}

/** Hands the work in (or updates it before marking). Late is set when it's after the due time. */
export async function handIn(recipientId: string, input: { text?: string; note?: string }): Promise<{ ok: true; late: boolean } | Fail> {
  const c = await studentCopy(recipientId);
  if (!c || "error" in c) return fail(c?.error ?? "Please log in again.");
  const text = typeof input?.text === "string" ? input.text.trim() : "";
  const note = typeof input?.note === "string" ? input.note.trim() : "";
  if (text.length > MAX_TEXT_ANSWER) return fail(`Keep your answer to ${MAX_TEXT_ANSWER.toLocaleString()} characters or fewer.`);
  if (note.length > MAX_NOTE) return fail(`Keep the note to ${MAX_NOTE.toLocaleString()} characters or fewer.`);
  if (text && !c.a.allow_text) return fail("This assignment takes photos or PDFs only.");
  const admin = createAdminClient();
  const { count } = await admin.from("assignment_files").select("id", { count: "exact", head: true }).eq("recipient_id", recipientId);
  if (!text && !(count ?? 0)) return fail(c.a.allow_files && c.a.allow_text ? "Add a photo or PDF, or type your answer." : c.a.allow_files ? "Add a photo or PDF of your work first." : "Type your answer first.");
  const now = new Date();
  // The first hand-in time stays; changes before marking don't make it late.
  const handedAt = c.r.handed_in_at ? new Date(c.r.handed_in_at) : now;
  const late = isLate(c.a.due_at, handedAt);
  const { error } = await admin
    .from("assignment_recipients")
    .update({ status: "handed_in", handed_in_at: handedAt.toISOString(), late, text_answer: text || null, note: note || null })
    .eq("id", recipientId)
    .neq("status", "marked");
  if (error) return fail("We couldn't hand it in. Please try again.");
  revalidatePath("/learn/assignments");
  return { ok: true, late };
}

// --- Everyone in the assignment -----------------------------------------------------------------

/** A 5-minute link to a worksheet or a piece of handed-in work, for the teacher, the student and the paying parent. */
export async function assignmentFileUrl(recipientId: string, what: { worksheet: true } | { fileId: string }): Promise<{ ok: true; url: string } | Fail> {
  const { userId } = await getUserId();
  if (!userId || !isUuid(recipientId)) return fail("Please log in again.");
  if (!(await assignmentRole(recipientId, userId))) return fail("You can't open this file.");
  const admin = createAdminClient();
  let path: string | null = null;
  if ("worksheet" in what) {
    const { data: r } = await admin.from("assignment_recipients").select("assignment_id").eq("id", recipientId).single();
    const { data: a } = r ? await admin.from("assignments").select("worksheet_path").eq("id", r.assignment_id).single() : { data: null };
    path = a?.worksheet_path ?? null;
  } else if (isUuid(what.fileId)) {
    const { data: f } = await admin.from("assignment_files").select("path").eq("id", what.fileId).eq("recipient_id", recipientId).maybeSingle();
    path = f?.path ?? null;
  }
  if (!path) return fail("We couldn't find that file.");
  const url = await signedUrl(path);
  return url ? { ok: true, url } : fail("We couldn't open that file. Please try again.");
}
