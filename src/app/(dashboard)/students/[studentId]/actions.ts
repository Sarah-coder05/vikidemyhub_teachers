"use server";

import { getUserId } from "@/lib/auth/dal";

const NOTE_MAX = 5000;

export type SaveNoteResult = { ok: true; savedAt: string } | { ok: false; error: string };

/**
 * Saves the teacher's private notes on a student. The database only lets a teacher write notes
 * on a student who has paid them, and only their own (row level security).
 */
export async function saveStudentNote(studentId: string, body: string): Promise<SaveNoteResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { ok: false, error: "Please log in again." };
  if (typeof studentId !== "string" || typeof body !== "string") return { ok: false, error: "Something didn't look right. Please refresh." };
  const text = body.slice(0, NOTE_MAX);

  const { data: updated, error: updateError } = await supabase
    .from("teacher_student_notes")
    .update({ body: text })
    .eq("teacher_id", userId)
    .eq("student_id", studentId)
    .select("updated_at");
  if (updateError) {
    console.warn("Saving student notes failed", updateError.message);
    return { ok: false, error: "We couldn't save your notes. Please try again." };
  }
  if (updated?.length) return { ok: true, savedAt: updated[0].updated_at };

  const { data: inserted, error } = await supabase
    .from("teacher_student_notes")
    .insert({ teacher_id: userId, student_id: studentId, body: text })
    .select("updated_at")
    .single();
  if (error || !inserted) {
    console.warn("Saving student notes failed", error?.message);
    return { ok: false, error: "We couldn't save your notes. Please try again." };
  }
  return { ok: true, savedAt: inserted.updated_at };
}
