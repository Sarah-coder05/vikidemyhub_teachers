import { NextResponse, type NextRequest } from "next/server";
import { purgeClosedChats, sendDueMessageEmails } from "@/lib/chat-emails";
import { assessmentSummaryLines, sendAssignmentReminders, sendTeacherDailySummaries } from "@/lib/schoolwork-jobs";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * "New message" emails, assignment reminders, the teachers' 7 AM summary and the 2-year chat clean-up, called every 5 minutes by Supabase's scheduler (pg_cron + pg_net, see the
 * chat_message_emails migration). Uses the same Vault secret as the class reminders.
 */
export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: ok } = await createAdminClient().rpc("check_reminders_secret", { p_token: token });
  if (ok !== true) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const emails = await sendDueMessageEmails();
    // Chats kept 2 years after an account closed are deleted (usually none).
    const purgedFiles = await purgeClosedChats().catch((e) => {
      console.error("Chat clean-up failed", e instanceof Error ? e.message : e);
      return -1;
    });
    const log = (what: string) => (e: unknown) => {
      console.error(`${what} failed`, e instanceof Error ? e.message : e);
      return -1;
    };
    const reminders = await sendAssignmentReminders().catch(log("Assignment reminders"));
    const dailySummaries = await sendTeacherDailySummaries(new Date(), assessmentSummaryLines).catch(log("Daily summaries"));
    return NextResponse.json({ ...emails, purgedFiles, reminders, dailySummaries });
  } catch (e) {
    console.error("Message emails failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
