import { NextResponse, type NextRequest } from "next/server";
import { purgeClosedChats, sendDueMessageEmails } from "@/lib/chat-emails";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * "New message" emails (and the 2-year chat clean-up), called every 5 minutes by Supabase's scheduler (pg_cron + pg_net, see the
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
    return NextResponse.json({ ...emails, purgedFiles });
  } catch (e) {
    console.error("Message emails failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
