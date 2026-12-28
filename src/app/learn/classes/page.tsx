import Link from "next/link";
import { Suspense } from "react";
import { loadTeacherSchedule, openSlots, subjectLine } from "@/lib/bookings";
import { getLearnerContext, possessive, zoneName } from "@/lib/learner-context";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { LearnerShell } from "../shell";
import { ClassesView, type ClassItem } from "./classes-view";
import LearnerClassesLoading from "./loading";

export const metadata = { title: "Classes — Vikidemy Teachers" };

export default function ClassesPage() {
  return (
    <Suspense fallback={<LearnerClassesLoading />}>
      <Classes />
    </Suspense>
  );
}

async function Classes() {
  const ctx = await getLearnerContext();
  const child = ctx.viewer === "child";
  const { selected: s, zone, now } = ctx;
  if (!s) {
    return (
      <LearnerShell ctx={ctx} current="classes">
        <main className="mx-auto max-w-[1240px] px-6 py-8">
          <p className="m-0 text-muted">
            No learners on this account yet. <Link href="/learn/settings#learners" className="font-semibold text-brand-dark underline">Add a child</Link>
          </p>
        </main>
      </LearnerShell>
    );
  }

  const supabase = await createClient();
  const [{ data: rows }, { data: payments }] = await Promise.all([
    supabase.from("bookings").select("*").eq("student_id", s.id).order("starts_at", { ascending: false }).limit(150),
    supabase.from("payments").select("teacher_id, subjects, paid_at").eq("student_id", s.id).eq("status", "success").order("paid_at", { ascending: false }),
  ]);
  const bookings = rows ?? [];
  const teacherIds = [...new Set([...bookings.map((b) => b.teacher_id), ...(s.teacher ? [s.teacher.id] : [])])];
  const { data: teachers } = teacherIds.length
    ? await createAdminClient().from("teachers").select("id, full_name, photo_url").in("id", teacherIds)
    : { data: [] };
  const teacherById = new Map((teachers ?? []).map((t) => [t.id, t]));
  const subjectFor = (teacherId: string) =>
    s.subject || subjectLine(payments?.find((p) => p.teacher_id === teacherId)?.subjects ?? []) || "Class";

  const items: ClassItem[] = bookings.map((b) => {
    const t = teacherById.get(b.teacher_id);
    return {
      id: b.id,
      startsAt: b.starts_at,
      endsAt: b.ends_at,
      status: b.status,
      cancelledBy: b.cancelled_by,
      creditReturned: b.credit_returned,
      teacherId: b.teacher_id,
      teacherName: t?.full_name ?? "Your teacher",
      teacherPhoto: t?.photo_url ?? null,
      subject: subjectFor(b.teacher_id),
    };
  });

  // Free times to move a class to (per teacher), respecting the teacher's notice and booking window.
  const upcomingTeachers = [...new Set(items.filter((i) => i.status === "booked" && Date.parse(i.endsAt) > now.getTime()).map((i) => i.teacherId))];
  const slots: Record<string, string[]> = {};
  for (const tid of upcomingTeachers) {
    const schedule = await loadTeacherSchedule(tid, now);
    slots[tid] = schedule ? openSlots(schedule, now).filter((x) => !x.tooSoon).map((x) => x.start) : [];
  }

  const t = s.teacher;
  return (
    <LearnerShell ctx={ctx} current="classes">
      <main className="mx-auto box-border flex max-w-[1240px] flex-col gap-5 px-6 py-8 max-sm:px-4 max-sm:py-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="m-0 text-[clamp(26px,3.4vw,32px)] font-medium tracking-[-0.02em]">{child ? "Your" : possessive(s)} classes</h1>
            <p className="m-0 text-[15px] text-muted">
              {t ? `${subjectFor(t.id)} with ${t.fullName} · ` : ""}times in {zoneName(zone)}
            </p>
          </div>
          {s.balance && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white px-3.5 py-2 text-sm">
                <strong className="tabular-nums">{s.booked}</strong> booked
              </span>
              <span className="rounded-full bg-white px-3.5 py-2 text-sm">
                <strong className="tabular-nums">{s.creditsLeft}</strong> {s.creditsLeft === 1 ? "class credit" : "class credits"} left
              </span>
              {child ? (
                <span className="text-sm text-muted">Ask your parent to book more classes.</span>
              ) : t && s.creditsLeft > 0 ? (
                <Link href={`/learn/book/${s.id}/${t.id}`} className="inline-flex min-h-11 items-center rounded-[12px] bg-brand px-4 text-[15px] font-semibold text-white hover:bg-brand-dark">
                  Book classes
                </Link>
              ) : t?.slug && t.isPublic ? (
                <Link href={`/t/${t.slug}/buy`} className="inline-flex min-h-11 items-center rounded-[12px] bg-brand px-4 text-[15px] font-semibold text-white hover:bg-brand-dark">
                  Buy more class credits
                </Link>
              ) : null}
            </div>
          )}
        </header>
        <ClassesView
          key={s.id}
          items={items}
          slots={slots}
          zone={zone}
          nowIso={now.toISOString()}
          studentName={s.first_name}
          isSelf={s.is_self || child}
          readOnly={child}
        />
      </main>
    </LearnerShell>
  );
}
