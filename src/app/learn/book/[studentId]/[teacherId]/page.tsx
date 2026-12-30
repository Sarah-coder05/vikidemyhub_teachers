import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getLearnerContext } from "@/lib/learner-context";
import { loadTeacherSchedule, openSlots } from "@/lib/bookings";
import { createClient } from "@/lib/supabase/server";
import { LearnerShell } from "../../../shell";
import { BookingPicker } from "./booking-picker";
import BookingLoading from "./loading";
import { TrackPurchase } from "@/components/analytics/track-purchase";

export const metadata = { title: "Book classes — Vikidemy Teachers", robots: { index: false } };

export default function BookPage(props: PageProps<"/learn/book/[studentId]/[teacherId]">) {
  return (
    <Suspense fallback={<BookingLoading />}>
      <Book {...props} />
    </Suspense>
  );
}

async function Book({ params, searchParams }: PageProps<"/learn/book/[studentId]/[teacherId]">) {
  // Per-person page: render at request time so the clock and session reads never run while prerendering.
  await connection();
  const ctx = await getLearnerContext();
  // Payments and booking are the parent's; a child signed in as themselves goes home.
  if (ctx.viewer === "child") redirect("/learn");
  const { studentId, teacherId } = await params;
  const sp = await searchParams;
  const paidRef = typeof sp.paid === "string" ? sp.paid.slice(0, 100) : "";
  const moveId = typeof sp.move === "string" ? sp.move.slice(0, 40) : "";

  // RLS: the learner's own student, balance, payment and booking only.
  const supabase = await createClient();
  const [{ data: student }, { data: balance }, { data: payment }, { data: moving }] = await Promise.all([
    supabase.from("students").select("id, first_name, is_self").eq("id", studentId).maybeSingle(),
    supabase.from("credit_balances").select("*").eq("student_id", studentId).eq("teacher_id", teacherId).maybeSingle(),
    paidRef
      ? supabase.from("payments").select("reference, credits, amount_kobo, status").eq("reference", paidRef).eq("student_id", studentId).maybeSingle()
      : Promise.resolve({ data: null }),
    moveId
      ? supabase.from("bookings").select("id, starts_at, status").eq("id", moveId).eq("student_id", studentId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (!student || !balance) notFound();

  const now = new Date();
  const schedule = await loadTeacherSchedule(teacherId, now);
  if (!schedule) notFound();
  const move = moving && moving.status === "booked" ? { id: moving.id, startsAt: moving.starts_at } : null;
  const t = schedule.teacher;
  // A suspended teacher takes no new bookings; classes already booked can still be moved.
  const paused = Boolean(t.suspended_at) && !move;
  const slots = paused ? [] : openSlots(schedule, now, { ignoreBookingId: move?.id }).filter((s) => !move || s.start !== move.startsAt);
  const teacherFirst = t.full_name?.split(" ")[0] ?? "your teacher";

  return (
    <LearnerShell ctx={ctx} current="classes">
      <main className="mx-auto box-border flex max-w-[1240px] flex-col gap-5 px-6 py-7 max-sm:px-4">
        {payment?.status === "success" && !move && (
          <TrackPurchase reference={payment.reference} amountKobo={payment.amount_kobo} credits={payment.credits} />
        )}
        {payment?.status === "success" && !move && (
          <div role="status" className="flex items-center gap-4 rounded-2xl bg-ink px-6 py-4 text-white max-sm:flex-col max-sm:items-start">
            <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-full bg-[#1FA5C9] text-ink">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
            <div>
              <p className="m-0 text-[17px] font-semibold">
                Payment successful. {student.is_self ? "You have" : `${student.first_name} has`} {payment.credits} class credits for classes with{" "}
                {teacherFirst}.
              </p>
              <p className="m-0 text-sm text-on-dark">Now pick your class times.</p>
            </div>
          </div>
        )}
        {paused && (
          <p role="alert" className="m-0 rounded-2xl bg-white px-5 py-4 text-[15px]">
            {t.full_name?.split(" ")[0] ?? "This teacher"} isn&apos;t taking new bookings right now. Classes already booked stay as they are.{" "}
            <Link href="/learn" className="font-semibold text-brand-dark underline">
              Back to my classes
            </Link>
          </p>
        )}
        {moveId && !move && (
          <p role="alert" className="m-0 rounded-2xl bg-white px-5 py-4 text-[15px]">
            That class has been cancelled, so it can&apos;t be moved.{" "}
            <Link href="/learn" className="font-semibold text-brand-dark underline">
              Back to my classes
            </Link>
          </p>
        )}
        <BookingPicker
          studentId={student.id}
          teacherId={teacherId}
          studentName={student.first_name}
          isSelf={student.is_self}
          teacher={{ fullName: t.full_name ?? "Your teacher", firstName: teacherFirst, photoUrl: t.photo_url, slug: t.public_slug }}
          slots={slots}
          creditsLeft={balance.credits_purchased - balance.credits_used}
          minNoticeHours={schedule.availability.minNoticeHours}
          move={move}
          nowIso={now.toISOString()}
          zone={ctx.learner.timezone}
        />
      </main>
    </LearnerShell>
  );
}
