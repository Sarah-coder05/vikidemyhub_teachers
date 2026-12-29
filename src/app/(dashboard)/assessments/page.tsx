import Link from "next/link";
import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { USE_AS } from "@/lib/assessment-rules";
import { teacherAssessments } from "@/lib/assessments";
import { getCurrentTeacher } from "@/lib/auth/dal";
import MessagesLoading from "../messages/loading";

export const metadata = { title: "Assessments — Vikidemy Teachers" };

export default function AssessmentsPage() {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<MessagesLoading />}>
        <Assessments />
      </Suspense>
    </div>
  );
}

async function Assessments() {
  const teacher = await getCurrentTeacher("/dashboard");
  const list = await teacherAssessments(teacher.id);
  return (
    <div className="flex min-h-screen">
      <Sidebar current="/assessments" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/assessments" />
        <main className="box-border flex flex-col gap-5 px-[clamp(20px,3vw,44px)] pt-7 pb-10 max-sm:px-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">Assessments</h1>
              <p className="mt-1 mb-0 text-[15px] text-muted">Multiple-choice checks, marked automatically. Students see their score straight away.</p>
            </div>
            <Link href="/assessments/new" className="inline-flex min-h-12 items-center rounded-[12px] bg-brand px-5 text-[15px] font-semibold text-white no-underline hover:bg-brand-dark">
              New assessment
            </Link>
          </header>
          {list.length === 0 ? (
            <section className="box-border flex flex-col items-start gap-3 rounded-3xl bg-white p-[clamp(18px,3vw,28px)]">
              <h2 className="m-0 text-lg font-semibold">No assessments yet</h2>
              <p className="m-0 max-w-[560px] text-[15px] leading-[1.6] text-muted">Type questions, paste them, or upload a Word, Excel or PDF file. A baseline shows you where a new student starts.</p>
              <Link href="/assessments/new" className="font-semibold text-brand-dark underline">
                Create an assessment
              </Link>
            </section>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {list.map(({ assessment: a, copies, submitted, average }) => (
                <li key={a.id}>
                  <Link href={`/assessments/${a.id}`} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 text-ink no-underline hover:ring-1 hover:ring-line-strong">
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="text-[16px] font-semibold">{a.title}</span>
                      <span className="text-[13px] text-muted">
                        {USE_AS[a.use_as]} · {a.question_count} {a.question_count === 1 ? "question" : "questions"} · For {copies.map((c) => c.studentName.split(" ")[0]).join(", ")}
                      </span>
                    </span>
                    <span className="flex items-center gap-4 text-sm">
                      <span>
                        <strong className="tabular-nums">{submitted}</strong> of {copies.length} submitted
                      </span>
                      {average !== null && (
                        <span className="rounded-full bg-sky-tint px-3 py-1 font-semibold text-brand-dark">
                          Average {average}%
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>
    </div>
  );
}
