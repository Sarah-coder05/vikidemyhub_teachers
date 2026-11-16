import { NextResponse, type NextRequest } from "next/server";
import { sendDueReminders } from "@/lib/class-emails";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Class reminders, called every 10 minutes by Supabase's scheduler (pg_cron + pg_net, see the
 * class_reminders migration). The bearer token is a secret kept in Supabase Vault; we check it there.
 */
export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  const { data: ok } = await admin.rpc("check_reminders_secret", { p_token: token });
  if (ok !== true) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    return NextResponse.json(await sendDueReminders());
  } catch (e) {
    console.error("Reminders failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
