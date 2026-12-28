import { NextResponse } from "next/server";
import { getUserId } from "@/lib/auth/dal";
import { unreadChats } from "@/lib/chat";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * How many chats have unread messages, for the Messages badge (teacher sidebar and learner menu).
 * Teachers: their students' chats. Students: their own chats. Parents: their children's chats.
 */
export async function GET() {
  const { supabase, userId } = await getUserId();
  if (!userId) return NextResponse.json({ count: 0 }, { status: 401 });
  const { data: teacher } = await supabase.from("teachers").select("id").eq("id", userId).maybeSingle();
  if (teacher) return NextResponse.json({ count: await unreadChats(userId, { teacherId: userId }) }, { headers: { "Cache-Control": "no-store" } });
  const admin = createAdminClient();
  const { data: own } = await admin.from("students").select("id").or(`user_id.eq.${userId},learner_id.eq.${userId}`);
  const count = await unreadChats(userId, { studentIds: (own ?? []).map((s) => s.id) });
  return NextResponse.json({ count }, { headers: { "Cache-Control": "no-store" } });
}
