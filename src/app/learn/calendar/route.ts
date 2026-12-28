import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/lib/auth/dal";
import { publicOrigin } from "@/lib/public-origin";

/** "Add to my calendar" from the booking email: an .ics file with the learner's own booked classes. */
export async function GET(request: NextRequest) {
  const { supabase, userId } = await getUserId();
  if (!userId) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`, publicOrigin(request)));
  const ids = (request.nextUrl.searchParams.get("ids") ?? "")
    .split(",")
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
    .slice(0, 60);

  // RLS: only the learner's own bookings come back.
  let q = supabase.from("bookings").select("id, starts_at, ends_at, teacher_id, student_id").eq("learner_id", userId).eq("status", "booked");
  q = ids.length ? q.in("id", ids) : q.gt("ends_at", new Date().toISOString());
  const { data: rows } = await q.order("starts_at");
  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const now = stamp(new Date().toISOString());
  const events = (rows ?? []).map((b) =>
    ["BEGIN:VEVENT", `UID:${b.id}@teachers.vikidemyhub.com`, `DTSTAMP:${now}`, `DTSTART:${stamp(b.starts_at)}`, `DTEND:${stamp(b.ends_at)}`, "SUMMARY:Vikidemy class", "URL:https://teachers.vikidemyhub.com/learn/classes", "END:VEVENT"].join("\r\n"),
  );
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Vikidemy Teachers//EN", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].join("\r\n");
  return new NextResponse(body, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="vikidemy-classes.ics"', "Cache-Control": "private, no-store" },
  });
}
