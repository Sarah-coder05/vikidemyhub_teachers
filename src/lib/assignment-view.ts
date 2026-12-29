import "server-only";
import { lateBy, teacherChip } from "./assignment-rules";
import type { AssignmentCopy } from "./assignments";
import { classTime } from "./slots";
import { createAdminClient } from "./supabase/admin";
import type { TeacherRow } from "@/app/(dashboard)/assignments/teacher-assignments";

/** "Due Thu 14 Jan, 4:00 PM" in the reader's zone. */
export const dueLabel = (iso: string, zone: string) => `Due ${classTime(iso, zone, { weekday: "short" })}`;
const when = (iso: string | null, zone: string) => (iso ? classTime(iso, zone, { weekday: "short" }) : null);

/** Rows for the teacher's Assignments page (and the student page section). */
export async function teacherRows(copies: AssignmentCopy[], zone: string): Promise<TeacherRow[]> {
  const parentIds = [...new Set(copies.filter((c) => !c.student.isSelf).map((c) => c.student.learnerId))];
  const { data: parents } = parentIds.length ? await createAdminClient().from("learners").select("id, full_name").in("id", parentIds) : { data: [] };
  const parentFirst = new Map((parents ?? []).map((p) => [p.id, p.full_name?.split(" ")[0] ?? null]));
  return copies.map(({ recipient: r, assignment: a, student: s, files }) => {
    const late = r.handed_in_at ? lateBy(a.due_at, r.handed_in_at) : null;
    return {
      id: r.id,
      status: r.status,
      title: a.title,
      studentName: s.fullName,
      studentFirst: s.firstName,
      parentFirst: s.isSelf ? null : (parentFirst.get(s.learnerId) ?? null),
      subject: s.subject,
      dueLabel: dueLabel(a.due_at, zone),
      handedLabel: r.handed_in_at ? `Handed in ${when(r.handed_in_at, zone)}${late ? `, ${late}` : ""}` : null,
      chip: teacherChip(r, a.score_out_of),
      instructions: a.instructions,
      worksheetName: a.worksheet_name,
      files,
      text: r.text_answer,
      note: r.note,
      outOf: a.score_out_of,
      score: r.score === null ? null : Number(r.score),
      comment: r.comment,
      markedLabel: when(r.marked_at, zone),
      updatedLabel: when(r.score_updated_at, zone),
    };
  });
}
