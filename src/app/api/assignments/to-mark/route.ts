import { NextResponse } from "next/server";
import { getUserId } from "@/lib/auth/dal";
import { toMarkCount } from "@/lib/assignments";

/** How many handed-in pieces of work are waiting to be marked (the Assignments badge). */
export async function GET() {
  const { userId } = await getUserId();
  if (!userId) return NextResponse.json({ count: 0 }, { status: 401 });
  return NextResponse.json({ count: await toMarkCount(userId) }, { headers: { "Cache-Control": "no-store" } });
}
