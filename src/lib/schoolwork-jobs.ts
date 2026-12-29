import "server-only";
import { reminderDue } from "./assignment-rules";
import { emailAssignmentReminder, emailTeacherDailySummary } from "./class-emails";
import { hourIn } from "./chat-rules";
import { classTime, utcToZoned } from "./slots";
import { createAdminClient } from "./supabase/admin";

const SITE = process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ? process.env.NEXT_PUBLIC_APP_URL : "https://teachers.vikidemyhub.com";
export const DAILY_SUMMARY_HOUR = 7;

/** "Due soon" emails: students (or opted-in parents) who haven't handed in, in the last 24 hours before it's due. */
export async function sendAssignmentReminders(now = new Date()) {
  const admin = createAdminClient();
  const { data: soon } = await admin
    .from("assignments")
    .select("id, title, due_at, teacher_id")
    .gt("due_at", now.toISOString())
    .lte("due_at", new Date(now.getTime() + 24 * 60 * 60_000).toISOString());
  let sent = 0;
  for (const a of soon ?? []) {
    const { data: copies } = await admin.from("assignment_recipients").select("id, status, reminder_sent_at, student_id").eq("assignment_id", a.id).eq("status", "set").is("reminder_sent_at", null);
    const { data: t } = await admin.from("teachers").select("full_name, timezone").eq("id", a.teacher_id).single();
    for (const c of copies ?? []) {
      if (!reminderDue(c, a.due_at, now)) continue;
      const { data: s } = await admin.from("students").select("first_name, is_self, learner_id").eq("id", c.student_id).single();
      const { data: l } = s ? await admin.from("learners").select("email, full_name, timezone, email_schoolwork, email_child_schoolwork").eq("id", s.learner_id).single() : { data: null };
      // Mark it first, so a slow email never sends twice.
      await admin.from("assignment_recipients").update({ reminder_sent_at: now.toISOString() }).eq("id", c.id);
      if (!s || !l?.email) continue;
      const wants = s.is_self ? l.email_schoolwork : l.email_child_schoolwork;
      if (!wants) continue;
      const ok = await emailAssignmentReminder({
        to: l.email,
        toName: l.full_name,
        forChild: s.is_self ? null : s.first_name,
        teacherFirst: t?.full_name?.split(" ")[0] ?? "Your teacher",
        title: a.title,
        due: classTime(a.due_at, l.timezone || t?.timezone || "Africa/Lagos", { weekday: "short" }),
        href: `${SITE}/learn/assignments/${c.id}`,
      }).catch(() => false);
      if (ok) sent++;
    }
  }
  return sent;
}

/**
 * The teacher's 7 AM email (in their own time zone), once a day: work waiting to be marked.
 * Not sent when there's nothing to say. `extra` lets other features (assessments) add lines.
 */
export async function sendTeacherDailySummaries(now = new Date(), extra?: (teacherId: string, since: Date) => Promise<string[]>) {
  const admin = createAdminClient();
  const { data: teachers } = await admin.from("teachers").select("id, email, full_name, timezone, email_daily_summary, daily_summary_sent_on").eq("email_daily_summary", true);
  let sent = 0;
  for (const t of teachers ?? []) {
    const zone = t.timezone || "Africa/Lagos";
    if (hourIn(zone, now) !== DAILY_SUMMARY_HOUR) continue;
    const today = utcToZoned(now, zone).date;
    if (t.daily_summary_sent_on === today) continue;
    await admin.from("teachers").update({ daily_summary_sent_on: today }).eq("id", t.id);

    const { data: mine } = await admin.from("assignments").select("id, title").eq("teacher_id", t.id);
    const titles = new Map((mine ?? []).map((a) => [a.id, a.title]));
    const { data: waiting } = titles.size
      ? await admin.from("assignment_recipients").select("assignment_id, student_id, late").in("assignment_id", [...titles.keys()]).eq("status", "handed_in").order("handed_in_at")
      : { data: [] };
    const sIds = [...new Set((waiting ?? []).map((w) => w.student_id))];
    const { data: students } = sIds.length ? await admin.from("students").select("id, first_name").in("id", sIds) : { data: [] };
    const nameOf = new Map((students ?? []).map((s) => [s.id, s.first_name]));
    const toMark = (waiting ?? []).map((w) => ({ student: nameOf.get(w.student_id) ?? "A student", title: titles.get(w.assignment_id) ?? "Assignment", late: w.late }));
    const extraLines = extra ? await extra(t.id, new Date(now.getTime() - 24 * 60 * 60_000)).catch(() => []) : [];
    if (!toMark.length && !extraLines.length) continue;
    const ok = await emailTeacherDailySummary({ to: t.email, name: t.full_name, toMark, extraLines }).catch(() => false);
    if (ok) sent++;
  }
  return sent;
}

/** For the 7 AM summary: "2 assessments submitted" in the last day. */
export async function assessmentSummaryLines(teacherId: string, since: Date): Promise<string[]> {
  const admin = createAdminClient();
  const { data: mine } = await admin.from("assessments").select("id").eq("teacher_id", teacherId);
  const ids = (mine ?? []).map((a) => a.id);
  if (!ids.length) return [];
  const { count } = await admin.from("assessment_recipients").select("id", { count: "exact", head: true }).in("assessment_id", ids).gt("submitted_at", since.toISOString());
  return count ? [`${count} ${count === 1 ? "assessment" : "assessments"} submitted since yesterday morning. See the scores under Assessments.`] : [];
}
