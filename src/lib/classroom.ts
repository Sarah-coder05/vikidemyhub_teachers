import "server-only";
import { createAdminClient } from "./supabase/admin";
import { roomState, type RoomState } from "./classroom-rules";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isBookingId = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

export type Classroom = {
  bookingId: string;
  role: "teacher" | "learner";
  /** A child signed in as themselves (not their parent): no rating and no buying class credits. */
  isChild: boolean;
  state: RoomState;
  startsAt: string;
  endsAt: string;
  cancelledBy: "learner" | "teacher" | null;
  teacher: { id: string; fullName: string; firstName: string; photoUrl: string | null; timezone: string; brandColor: string | null; slug: string | null; isPublic: boolean };
  student: { id: string; firstName: string; fullName: string; isSelf: boolean; photoUrl: null };
  learner: { id: string; firstName: string; timezone: string | null };
  subject: string;
  creditsLeft: number;
  /** The name this person shows to the other in the room. */
  myName: string;
};

/** Teacher, learner (the paying parent or adult learner, or a child with their own sign-in) or nobody. */
async function roleOf(b: { teacher_id: string; learner_id: string; student_id: string }, userId: string): Promise<"teacher" | "learner" | null> {
  if (b.teacher_id === userId) return "teacher";
  if (b.learner_id === userId) return "learner";
  const { data } = await createAdminClient().from("students").select("user_id").eq("id", b.student_id).maybeSingle();
  return data?.user_id === userId ? "learner" : null;
}

/**
 * A class room as `userId` sees it, or null if they're not the teacher or learner on that booking.
 * Server only (reads with the admin client after checking who is asking).
 */
export async function getClassroom(bookingId: string, userId: string, now = new Date()): Promise<Classroom | null> {
  if (!isBookingId(bookingId)) return null;
  const admin = createAdminClient();
  const { data: b } = await admin
    .from("bookings")
    .select("id, teacher_id, learner_id, student_id, starts_at, ends_at, status, cancelled_by")
    .eq("id", bookingId)
    .maybeSingle();
  if (!b) return null;
  const role = await roleOf(b, userId);
  if (!role) return null;

  const [{ data: t }, { data: s }, { data: l }, { data: balance }, { data: payment }] = await Promise.all([
    admin.from("teachers").select("id, full_name, photo_url, timezone, brand_color, public_slug, is_public").eq("id", b.teacher_id).single(),
    admin.from("students").select("id, first_name, last_name, is_self, subject").eq("id", b.student_id).single(),
    admin.from("learners").select("id, full_name, timezone").eq("id", b.learner_id).single(),
    admin.from("credit_balances").select("credits_purchased, credits_used").eq("student_id", b.student_id).eq("teacher_id", b.teacher_id).maybeSingle(),
    admin
      .from("payments")
      .select("subjects")
      .eq("student_id", b.student_id)
      .eq("teacher_id", b.teacher_id)
      .eq("status", "success")
      .order("paid_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!t || !s || !l) return null;

  const teacherName = t.full_name?.trim() || "Your teacher";
  const studentFull = [s.first_name, s.last_name].filter(Boolean).join(" ");
  const subjects = payment?.subjects ?? [];
  return {
    bookingId: b.id,
    role,
    isChild: role === "learner" && b.learner_id !== userId,
    state: roomState(b, now),
    startsAt: b.starts_at,
    endsAt: b.ends_at,
    cancelledBy: b.cancelled_by,
    teacher: {
      id: t.id,
      fullName: teacherName,
      firstName: teacherName.split(/\s+/)[0],
      photoUrl: t.photo_url,
      timezone: t.timezone,
      brandColor: t.brand_color,
      slug: t.public_slug,
      isPublic: t.is_public,
    },
    student: { id: s.id, firstName: s.first_name, fullName: studentFull, isSelf: s.is_self, photoUrl: null },
    learner: { id: l.id, firstName: l.full_name?.split(" ")[0] ?? "", timezone: l.timezone },
    subject: s.subject || (subjects.length <= 1 ? subjects[0] : `${subjects.slice(0, -1).join(", ")} and ${subjects.at(-1)}`) || "Class",
    creditsLeft: balance ? balance.credits_purchased - balance.credits_used : 0,
    myName: role === "teacher" ? teacherName : studentFull || s.first_name,
  };
}

/**
 * The quick check the call server makes on every request: is this person the teacher or learner on the
 * booking, and is the room open? One small query, remembered for a minute (the room's hours don't change).
 */
const accessCache = new Map<string, { at: number; value: { role: "teacher" | "learner"; startsAt: string; endsAt: string; status: string } | null }>();

export async function roomAccess(bookingId: string, userId: string, now = new Date()): Promise<{ role: "teacher" | "learner"; state: RoomState; bookingId: string } | null> {
  if (!isBookingId(bookingId)) return null;
  const key = `${bookingId}:${userId}`;
  let hit = accessCache.get(key);
  if (!hit || now.getTime() - hit.at > 60_000) {
    const { data: b } = await createAdminClient()
      .from("bookings")
      .select("teacher_id, learner_id, student_id, status, starts_at, ends_at")
      .eq("id", bookingId)
      .maybeSingle();
    const role = b ? await roleOf(b, userId) : null;
    hit = { at: now.getTime(), value: b && role ? { role, startsAt: b.starts_at, endsAt: b.ends_at, status: b.status } : null };
    accessCache.set(key, hit);
    if (accessCache.size > 500) accessCache.delete(accessCache.keys().next().value!);
  }
  const v = hit.value;
  if (!v) return null;
  return { role: v.role, bookingId, state: roomState({ status: v.status, starts_at: v.startsAt, ends_at: v.endsAt }, now) };
}

/** Saves a join or leave time (server only; the database doesn't let people write these themselves). */
export async function recordAttendance(c: Pick<Classroom, "bookingId" | "role">, userId: string, event: "joined" | "left") {
  await createAdminClient().from("class_attendance").insert({ booking_id: c.bookingId, user_id: userId, role: c.role, event });
}
