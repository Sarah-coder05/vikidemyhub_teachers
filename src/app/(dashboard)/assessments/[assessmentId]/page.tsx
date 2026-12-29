import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { USE_AS } from "@/lib/assessment-rules";
import { isUuid, loadAssessment } from "@/lib/assessments";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { classTime } from "@/lib/slots";
import { createAdminClient } from "@/lib/supabase/admin";
import MessagesLoading from "../../messages/loading";
import { ResultsView, type ResultCopy } from "./results-view";

export const metadata = { title: "Assessment results — Vikidemy Teachers" };

type Props = { params: Promise<{ assessmentId: string }>; searchParams: Promise<{ student?: string }> };

export default function AssessmentResultsPage(props: Props) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<MessagesLoading />}>
        <Results {...props} />
      </Suspense>
    </div>
  );
}

async function Results({ params, searchParams }: Props) {
  const teacher = await getCurrentTeacher("/dashboard");
  const { assessmentId } = await params;
  const { student } = await searchParams;
  if (!isUuid(assessmentId)) notFound();
  const loaded = await loadAssessment(assessmentId);
  if (!loaded || loaded.assessment.teacher_id !== teacher.id) notFound();
  const { assessment: a, questions } = loaded;
  const admin = createAdminClient();
  const { data: copies } = await admin.from("assessment_recipients").select("*").eq("assessment_id", a.id).order("created_at");
  const sIds = (copies ?? []).map((c) => c.student_id);
  const { data: students } = sIds.length ? await admin.from("students").select("id, first_name, last_name, is_self, learner_id").in("id", sIds) : { data: [] };
  const lIds = [...new Set((students ?? []).filter((s) => !s.is_self).map((s) => s.learner_id))];
  const { data: parents } = lIds.length ? await admin.from("learners").select("id, full_name").in("id", lIds) : { data: [] };
  const zone = teacher.timezone;
  const view: ResultCopy[] = (copies ?? []).map((c) => {
    const s = (students ?? []).find((x) => x.id === c.student_id);
    const mins = c.started_at && c.submitted_at ? Math.max(1, Math.round((Date.parse(c.submitted_at) - Date.parse(c.started_at)) / 60_000)) : null;
    return {
      id: c.id,
      studentFirst: s?.first_name ?? "Student",
      studentName: s ? [s.first_name, s.last_name].filter(Boolean).join(" ") : "Student",
      submitted: Boolean(c.submitted_at),
      submittedLabel: c.submitted_at ? classTime(c.submitted_at, zone, { weekday: "short" }) : null,
      tookLabel: mins ? `took ${mins} ${mins === 1 ? "minute" : "minutes"}${a.time_limit_minutes ? ` of ${a.time_limit_minutes}` : ""}` : null,
      answers: c.answers ?? {},
      score: c.score,
      total: c.total,
      released: a.reveal === "immediate" || Boolean(c.released_at),
      updatedLabel: c.score_updated_at ? classTime(c.score_updated_at, zone, { weekday: "short" }) : null,
      parentFirst: s && !s.is_self ? ((parents ?? []).find((p) => p.id === s.learner_id)?.full_name?.split(" ")[0] ?? null) : null,
    };
  });
  return (
    <div className="flex min-h-screen">
      <Sidebar current="/assessments" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/assessments" />
        <main className="mx-auto box-border flex w-full max-w-[920px] flex-col gap-5 px-[clamp(20px,3vw,44px)] pt-6 pb-10 max-sm:px-4">
          <Link href="/assessments" className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-semibold text-brand-dark no-underline">
            ‹ Assessments
          </Link>
          <div>
            <h1 className="m-0 text-[28px] font-medium tracking-[-0.02em]">{a.title}</h1>
            <p className="m-0 text-[15px] text-muted">
              {USE_AS[a.use_as]} · {a.question_count} {a.question_count === 1 ? "question" : "questions"}
              {a.time_limit_minutes ? ` · ${a.time_limit_minutes} minutes` : ""} · {a.reveal === "manual" ? "You release the answers" : "Answers shown straight after"}
            </p>
          </div>
          <ResultsView
            assessmentId={a.id}
            kind={a.kind}
            manual={a.reveal === "manual"}
            questions={questions.map((q) => ({ position: q.position, text: q.text, options: q.options, correct: q.correct_index, marks: q.marks, explanation: q.explanation }))}
            copies={view}
            initialCopy={student ?? null}
          />
        </main>
      </div>
    </div>
  );
}
