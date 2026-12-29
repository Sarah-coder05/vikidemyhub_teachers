import "server-only";
import { createAdminClient } from "./supabase/admin";

/**
 * A teacher's students: everyone with class credits with them, bought or moved over from a brother
 * or sister, plus anyone who has paid them. The database's is_teachers_student() uses the same rule.
 */
export async function teacherStudentIds(teacherId: string): Promise<string[]> {
  const admin = createAdminClient();
  const [{ data: balances }, { data: paid }] = await Promise.all([
    admin.from("credit_balances").select("student_id").eq("teacher_id", teacherId),
    admin.from("payments").select("student_id").eq("teacher_id", teacherId).eq("status", "success"),
  ]);
  const ids = [...(balances ?? []), ...(paid ?? [])].map((r) => r.student_id).filter((id): id is string => Boolean(id));
  return [...new Set(ids)];
}

/** The other direction: every teacher this student has class credits with, or has paid. */
export async function studentTeacherIds(studentId: string): Promise<string[]> {
  const admin = createAdminClient();
  const [{ data: balances }, { data: paid }] = await Promise.all([
    admin.from("credit_balances").select("teacher_id").eq("student_id", studentId),
    admin.from("payments").select("teacher_id").eq("student_id", studentId).eq("status", "success"),
  ]);
  const ids = [...(balances ?? []), ...(paid ?? [])].map((r) => r.teacher_id).filter((id): id is string => Boolean(id));
  return [...new Set(ids)];
}
