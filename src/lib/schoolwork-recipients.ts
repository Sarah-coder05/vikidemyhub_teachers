import "server-only";
import { createAdminClient } from "./supabase/admin";

/**
 * Who gets emails about a student's assignments and assessments: an adult learner (if they left it on),
 * or the parent of a child (if they turned it on). Children who sign in with a username have no email.
 */
export async function familyRecipients(studentId: string): Promise<{ to: string; toName: string | null; forChild: string | null; zone: string | null }[]> {
  const admin = createAdminClient();
  const { data: s } = await admin.from("students").select("id, first_name, is_self, learner_id").eq("id", studentId).maybeSingle();
  if (!s) return [];
  const { data: l } = await admin.from("learners").select("email, full_name, timezone, email_schoolwork, email_child_schoolwork").eq("id", s.learner_id).maybeSingle();
  if (!l?.email) return [];
  if (s.is_self) return l.email_schoolwork ? [{ to: l.email, toName: l.full_name, forChild: null, zone: l.timezone }] : [];
  return l.email_child_schoolwork ? [{ to: l.email, toName: l.full_name, forChild: s.first_name, zone: l.timezone }] : [];
}
