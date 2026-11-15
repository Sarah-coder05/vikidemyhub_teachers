import { NextResponse, type NextRequest } from "next/server";
import { settleAllRecentPayments } from "@/lib/payments";

/**
 * Daily backup check (Vercel Cron, see vercel.json): confirms any payment from the last two days
 * that's still unfinished, e.g. the learner paid but never came back and hasn't opened their dashboard.
 * Vercel sends "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await settleAllRecentPayments();
  return NextResponse.json(result);
}
