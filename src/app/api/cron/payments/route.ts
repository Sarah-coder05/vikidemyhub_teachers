import { NextResponse, type NextRequest } from "next/server";
import { reconcilePaystack } from "@/lib/payments";

export const maxDuration = 60;

/**
 * Daily backup run of the Paystack reconciliation (Vercel Cron, see vercel.json), in case the
 * 15-minute Supabase schedule (/api/cron/reconcile) stops.
 * Vercel sends "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await reconcilePaystack("daily");
  return NextResponse.json(result);
}
