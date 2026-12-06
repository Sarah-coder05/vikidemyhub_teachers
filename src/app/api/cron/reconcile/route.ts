import { NextResponse, type NextRequest } from "next/server";
import { reconcilePaystack } from "@/lib/payments";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

/**
 * Paystack reconciliation, every 15 minutes, called by Supabase's scheduler (pg_cron + pg_net, see the
 * admin_and_reconciliation migration; Vercel Hobby only allows daily crons). Same Vault secret as the
 * reminders job. Lists recent successful Paystack transactions, keeps the "VKT-" ones and adds class
 * credits for any not yet recorded. Every run is logged in reconciliation_runs.
 */
export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: ok } = await createAdminClient().rpc("check_reminders_secret", { p_token: token });
  if (ok !== true) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await reconcilePaystack("schedule"));
}
