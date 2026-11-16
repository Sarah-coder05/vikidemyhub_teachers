import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { getCurrentLearner } from "@/lib/auth/dal";
import { settleLearnerPayments } from "@/lib/payments";
import { nairaFromKobo } from "@/lib/pricing";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { LearnerShell } from "./shell";
import { AddStudent, MoveClasses } from "./student-tools";
import { UpcomingClasses } from "./upcoming-classes";

export const metadata = { title: "Your classes — Vikidemy Teachers" };

export default function LearnPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-surface" aria-busy="true" />}>
      <Learn />
    </Suspense>
  );
}

/** Paid payments, plus unfinished ones from the last day (older unfinished checkouts are noise). */
function paidOrRecent<T extends { status: string; created_at: string }>(payments: T[]) {
  const dayAgo = Date.now() - 86_400_000;
  return payments.filter((p) => p.status === "success" || new Date(p.created_at).getTime() > dayAgo);
}

const STATUS_LABEL = { success: "Paid", pending: "Not finished", failed: "Failed", abandoned: "Not finished" } as const;
const card = "box-border flex flex-col gap-4 rounded-3xl bg-white p-[clamp(20px,3vw,28px)]";

async function Learn() {
  const learner = await getCurrentLearner();
  // Catch payments where the learner closed Paystack's page before coming back.
  await settleLearnerPayments(learner.id).catch(() => {});

  const supabase = await createClient();
  const now = new Date();
  const [{ data: students }, { data: balances }, { data: payments }, { data: bookings }] = await Promise.all([
    supabase.from("students").select("*").eq("learner_id", learner.id).order("created_at"),
    supabase.from("class_balances").select("*"),
    supabase.from("payments").select("*").eq("learner_id", learner.id).order("created_at", { ascending: false }).limit(20),
    supabase
      .from("bookings")
      .select("id, starts_at, student_id, teacher_id")
      .eq("learner_id", learner.id)
      .eq("status", "booked")
      .gt("ends_at", now.toISOString())
      .order("starts_at")
      .limit(200),
  ]);

  // Teacher names and links (server-only read; learners can't read the teachers table).
  const teacherIds = [...new Set([...(balances ?? []).map((b) => b.teacher_id), ...(payments ?? []).map((p) => p.teacher_id)])].filter(
    (id): id is string => Boolean(id),
  );
  const { data: teachers } = teacherIds.length
    ? await createAdminClient().from("teachers").select("id, full_name, photo_url, public_slug, is_public").in("id", teacherIds)
    : { data: [] };
  const teacherById = new Map((teachers ?? []).map((t) => [t.id, t]));

  const firstName = learner.full_name?.split(" ")[0] ?? "there";
  const shown = paidOrRecent(payments ?? []);

  return (
    <LearnerShell name={learner.full_name ?? learner.email}>
      <main className="mx-auto box-border flex max-w-[1120px] flex-col gap-5 px-6 py-8 max-sm:px-4">
        <h1 className="m-0 text-[clamp(26px,3.6vw,32px)] font-medium tracking-[-0.02em]">Hi {firstName}</h1>

        {(students ?? []).map((s) => {
          const mine = (balances ?? []).filter((b) => b.student_id === s.id);
          return (
            <section key={s.id} aria-label={s.is_self ? "Your classes" : `${s.first_name}'s classes`} className={card}>
              <h2 className="m-0 text-xl font-semibold">
                {s.is_self ? "Your classes" : `${s.first_name}'s classes`}
                {s.level && <span className="ml-2 text-sm font-normal text-muted">{s.level}</span>}
              </h2>
              {mine.length === 0 && <p className="m-0 text-[15px] text-muted">No classes bought yet.</p>}
              {mine.map((b) => {
                const t = teacherById.get(b.teacher_id);
                const left = b.classes_purchased - b.classes_used;
                const upcoming = (bookings ?? []).filter((k) => k.student_id === s.id && k.teacher_id === b.teacher_id);
                const pct = b.classes_purchased ? Math.max(3, (left / b.classes_purchased) * 100) : 0;
                const teacherFirst = t?.full_name?.split(" ")[0] ?? "your teacher";
                return (
                  <div key={b.teacher_id} className="flex flex-col gap-4 rounded-2xl border border-line p-5">
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
                      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-2.5">
                        <div className="flex items-center gap-3">
                          <Avatar url={t?.photo_url ?? null} name={t?.full_name ?? "Teacher"} size={40} />
                          <p className="m-0 text-sm text-muted">
                            Classes with <span className="font-semibold text-ink">{t?.full_name ?? "your teacher"}</span>
                          </p>
                        </div>
                        <p className="m-0 flex flex-wrap items-baseline gap-x-2">
                          <span className="text-[40px] leading-none font-semibold tabular-nums">{left}</span>
                          <span className="text-lg text-muted">
                            of {b.classes_purchased} left to book
                            {upcoming.length > 0 && ` · ${upcoming.length} booked`}
                          </span>
                        </p>
                        <div aria-hidden="true" className="h-2 rounded-full bg-line">
                          <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        {left > 0 && (
                          <Link
                            href={`/learn/book/${s.id}/${b.teacher_id}`}
                            className="inline-flex min-h-12 items-center rounded-[12px] bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark"
                          >
                            Book {left === 1 ? "a class" : "classes"} with {teacherFirst}
                          </Link>
                        )}
                        {t?.public_slug && t.is_public && (
                          <Link
                            href={`/t/${t.public_slug}/buy`}
                            className="inline-flex min-h-12 items-center rounded-[12px] border border-line-strong bg-white px-5 text-[15px] font-semibold text-ink hover:border-ink"
                          >
                            Buy more
                          </Link>
                        )}
                      </div>
                    </div>
                    <UpcomingClasses
                      nowIso={now.toISOString()}
                      classes={upcoming.map((k) => ({ id: k.id, startsAt: k.starts_at, studentId: k.student_id, teacherId: k.teacher_id }))}
                    />
                    <MoveClasses
                      fromStudent={s.id}
                      fromName={s.first_name}
                      isSelf={s.is_self}
                      teacherId={b.teacher_id}
                      teacherFirst={teacherFirst}
                      unused={left}
                      others={(students ?? []).filter((o) => o.id !== s.id).map((o) => ({ id: o.id, name: o.is_self ? `${o.first_name} (me)` : o.first_name }))}
                    />
                  </div>
                );
              })}
            </section>
          );
        })}

        <AddStudent />

        <section aria-labelledby="payments-heading" className={card}>
          <h2 id="payments-heading" className="m-0 text-xl font-semibold">
            Payments
          </h2>
          {shown.length === 0 ? (
            <p className="m-0 text-[15px] text-muted">No payments yet.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {shown.map((p) => {
                const t = p.teacher_id ? teacherById.get(p.teacher_id) : undefined;
                return (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
                    <span className="min-w-0 text-[15px]">
                      <span className="font-semibold">{p.classes} classes</span> with {t?.full_name ?? "a teacher"} for {p.student_name}
                      {p.subjects?.length > 0 && <span className="text-muted"> · {p.subjects.join(", ")}</span>}
                      <span className="block text-[13px] text-muted">
                        {new Date(p.paid_at ?? p.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="font-semibold tabular-nums">{nairaFromKobo(p.amount_kobo)}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          p.status === "success" ? "bg-[#ECFDF3] text-[#067647]" : "bg-surface text-muted"
                        }`}
                      >
                        {STATUS_LABEL[p.status]}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="m-0 text-[13px] text-muted">Payments are processed securely by Paystack.</p>
        </section>
      </main>
    </LearnerShell>
  );
}
