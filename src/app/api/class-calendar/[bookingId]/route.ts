import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/lib/auth/dal";
import { getSiteUrl } from "@/lib/auth/site-url";
import { getClassroom } from "@/lib/classroom";
import { classIcs } from "@/lib/classroom-rules";

/** "Add to calendar": an .ics file for one class, for its teacher or learner only. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  const { userId } = await getUserId();
  if (!userId) return NextResponse.json({ error: "Please log in" }, { status: 401 });
  const room = await getClassroom(bookingId, userId);
  if (!room || room.state === "cancelled") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const site = await getSiteUrl();
  const path = room.role === "teacher" ? `/classroom/${bookingId}` : `/learn/class/${bookingId}`;
  const other = room.role === "teacher" ? room.student.fullName || room.student.firstName : room.teacher.fullName;
  const ics = classIcs({ id: bookingId, startsAt: room.startsAt, endsAt: room.endsAt, title: `${room.subject} with ${other}`, url: `${site}${path}` });
  return new NextResponse(ics, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="class-${bookingId.slice(0, 8)}.ics"`, "Cache-Control": "no-store" },
  });
}
