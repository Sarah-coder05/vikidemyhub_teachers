import "server-only";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getUserId } from "@/lib/auth/dal";
import { getClassroom, type Classroom as Room } from "@/lib/classroom";
import { roomClosesAt, roomOpensAt, untilLabel } from "@/lib/classroom-rules";
import { realtimeConfigured } from "@/lib/realtime";
import { clock } from "@/lib/slots";
import { createAdminClient } from "@/lib/supabase/admin";
import { Classroom } from "./classroom";
import { siteConfig } from "@/lib/site-config";

/**
 * The class room for one booking, for the teacher (/classroom/…) or the learner (/learn/class/…).
 * Outside the room's hours it shows why you can't join yet; inside, the live classroom.
 */
export async function RoomPage({ bookingId, as }: { bookingId: string; as: "teacher" | "learner" }) {
  // Whether the room is open depends on the time now, so this always renders per request.
  await connection();
  const { userId } = await getUserId();
  const here = as === "teacher" ? `/classroom/${bookingId}` : `/learn/class/${bookingId}`;
  if (!userId) redirect(`/login?next=${encodeURIComponent(here)}`);
  const room = await getClassroom(bookingId, userId);
  if (!room || room.role !== as) notFound();

  const zone = as === "teacher" ? room.teacher.timezone : room.learner.timezone || room.teacher.timezone;
  const dashboard = as === "teacher" ? "/schedule" : "/learn";

  if (room.state !== "open") return <Closed room={room} zone={zone} dashboard={dashboard} />;
  if (!realtimeConfigured()) {
    return (
      <Shell dashboard={dashboard}>
        <Card icon="clock" title="The classroom isn't available right now">
          <p className={p}>Please try again in a few minutes. If it keeps happening, email {siteConfig.contactEmail}.</p>
        </Card>
      </Shell>
    );
  }

  // For the learner's "Class finished" screen: what's next.
  const { data: next } = await createAdminClient()
    .from("bookings")
    .select("starts_at")
    .eq("student_id", room.student.id)
    .eq("teacher_id", room.teacher.id)
    .eq("status", "booked")
    .gt("starts_at", room.endsAt)
    .order("starts_at")
    .limit(1)
    .maybeSingle();

  return (
    <Classroom
      room={room}
      zone={zone}
      nextClass={next?.starts_at ?? null}
      links={{
        dashboard,
        book: `/learn/book/${room.student.id}/${room.teacher.id}`,
        buy: !room.isChild && room.teacher.slug && room.teacher.isPublic ? `/t/${room.teacher.slug}/buy` : null,
        terms: "/terms#class-rules",
      }}
    />
  );
}

const p = "m-0 text-[15px] leading-[1.6] text-muted";
const primary = "flex min-h-12 items-center justify-center rounded-[12px] bg-brand px-5 text-base font-semibold text-white hover:bg-brand-dark";
const secondary = "flex min-h-12 items-center justify-center rounded-[12px] border border-line-strong bg-white px-5 text-base font-semibold text-ink hover:border-ink";

function Closed({ room, zone, dashboard }: { room: Room; zone: string; dashboard: string }) {
  const now = new Date();
  const learner = room.role === "learner";
  const who = room.student.isSelf ? "You" : room.student.firstName;
  const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: zone }).format(new Date(iso));
  const book = `/learn/book/${room.student.id}/${room.teacher.id}`;
  const withWho = learner ? `${room.subject} with ${room.teacher.fullName}` : `${room.subject} with ${room.student.fullName || room.student.firstName}`;

  if (room.state === "early") {
    const opens = roomOpensAt(room.startsAt);
    return (
      <Shell dashboard={dashboard}>
        <Card icon="clock" title={`Your class opens at ${clock(opens.toISOString(), zone)}`}>
          <p className={p}>
            {withWho}, {day(room.startsAt)} at {clock(room.startsAt, zone)}. The Join button turns on 10 minutes before the start.
          </p>
          <p className="m-0 text-[clamp(30px,5vw,40px)] font-semibold tracking-[-0.02em]">{untilLabel(now, opens)}</p>
          {learner && <p className="m-0 text-[13px] text-muted">We&apos;ll email a reminder 1 hour before.</p>}
          <div className="mt-2 flex flex-col gap-2.5">
            <Link href="/learn/check" className={primary}>
              Check camera and sound now
            </Link>
            <a href={`/api/class-calendar/${room.bookingId}`} className={secondary}>
              Add to calendar
            </a>
          </div>
        </Card>
      </Shell>
    );
  }

  if (room.state === "cancelled") {
    const byTeacher = room.cancelledBy === "teacher";
    return (
      <Shell dashboard={dashboard}>
        <Card icon="calendar" title={byTeacher ? `${learner ? room.teacher.firstName : "You"} cancelled this class` : "This class was cancelled"}>
          <p className={p}>
            {day(room.startsAt)} at {clock(room.startsAt, zone)} is cancelled.
            {learner && room.cancelledBy ? ` ${who} got the class credit back, so you haven't lost it.` : ""}
          </p>
          {learner && (
            <p className="m-0 rounded-xl bg-surface px-4 py-3 text-sm">
              {who} {room.student.isSelf ? "have" : "has"} <strong>{room.creditsLeft} {room.creditsLeft === 1 ? "class credit" : "class credits"}</strong> to book with.
            </p>
          )}
          {learner && (
            <Link href={book} className={`${primary} mt-2`}>
              Book another time
            </Link>
          )}
        </Card>
      </Shell>
    );
  }

  return (
    <Shell dashboard={dashboard}>
      <Card icon="lock" title="This class has ended">
        <p className={p}>The room closed at {clock(roomClosesAt(room.endsAt).toISOString(), zone)}, 15 minutes after the class time.</p>
        {learner && (
          <p className={p}>
            Missed it? A class missed without cancelling 24 hours ahead still uses the class credit.{" "}
            <Link href="/terms#class-rules" className="font-semibold text-brand-dark underline">
              Class rules
            </Link>
          </p>
        )}
        <Link href={learner ? book : "/schedule"} className={`${primary} mt-2`}>
          {learner ? "Book your next class" : "Back to your schedule"}
        </Link>
      </Card>
    </Shell>
  );
}

function Shell({ dashboard, children }: { dashboard: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-4 px-6 py-3 max-sm:px-4">
          <Link href={dashboard} aria-label="Vikidemy Hub, back to your dashboard" className="inline-flex min-h-11 items-center">
            <Image src="/landing/logo.svg" alt="" width={34} height={29} className="h-[29px] w-[34px]" />
          </Link>
          <Link href={dashboard} className="text-[15px] font-semibold text-brand-dark underline underline-offset-2">
            Back to dashboard
          </Link>
        </div>
      </header>
      <main className="mx-auto box-border flex max-w-[520px] flex-col px-6 py-12 max-sm:px-4 max-sm:py-8">{children}</main>
    </div>
  );
}

function Card({ icon, title, children }: { icon: "clock" | "calendar" | "lock"; title: string; children: React.ReactNode }) {
  const tone = icon === "clock" ? "bg-sky-tint text-brand-dark" : icon === "calendar" ? "bg-[#FEF0E6] text-[#B54708]" : "bg-surface text-ink";
  return (
    <section className="flex flex-col gap-4 rounded-[28px] bg-white p-[clamp(22px,4vw,32px)]">
      <span aria-hidden="true" className={`flex size-12 items-center justify-center rounded-2xl ${tone}`}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {icon === "clock" && (
            <>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </>
          )}
          {icon === "calendar" && (
            <>
              <rect x="3.5" y="5" width="17" height="15" rx="2" />
              <path d="M8 3v4M16 3v4M3.5 10h17" />
            </>
          )}
          {icon === "lock" && (
            <>
              <rect x="5" y="10.5" width="14" height="10" rx="2" />
              <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
            </>
          )}
        </svg>
      </span>
      <h1 className="m-0 text-[22px] font-semibold tracking-[-0.01em]">{title}</h1>
      {children}
    </section>
  );
}
