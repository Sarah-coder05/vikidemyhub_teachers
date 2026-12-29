import Link from "next/link";
import { Suspense } from "react";
import { USE_AS } from "@/lib/assessment-rules";
import { studentAssessmentCopies } from "@/lib/assessments";
import { getLearnerContext } from "@/lib/learner-context";
import { classTime } from "@/lib/slots";
import LearnerHomeLoading from "../loading";
import { LearnerShell } from "../shell";

export const metadata = { title: "Assessments — Vikidemy Teachers" };

export default function LearnerAssessmentsPage() {
  return (
    <Suspense fallback={<LearnerHomeLoading />}>
      <List />
    </Suspense>
  );
}

async function List() {
  const ctx = await getLearnerContext();
  const s = ctx.selected;
  const list = s ? await studentAssessmentCopies(s.id) : [];
  const parent = !(ctx.viewer === "child" || s?.is_self);
  return (
    <LearnerShell ctx={ctx} current="assignments">
      <main className="mx-auto box-border flex max-w-[880px] flex-col gap-4 px-6 py-7 max-sm:px-4">
        <h1 className="m-0 text-[clamp(26px,3.4vw,32px)] font-medium tracking-[-0.02em]">{parent && s ? `${s.first_name}'s assessments` : "Assessments"}</h1>
        {list.length === 0 ? (
          <p className="m-0 rounded-3xl bg-white p-6 text-[15px] text-muted">No assessments yet.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {list.map(({ copy: c, assessment: a }) => (
              <li key={c.id}>
                <Link href={`/learn/assessments/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 text-ink no-underline hover:ring-1 hover:ring-line-strong">
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[15px] font-semibold">{a.title}</span>
                    <span className="text-[13px] text-muted">
                      {USE_AS[a.use_as]} · {a.question_count} questions{c.submitted_at ? ` · submitted ${classTime(c.submitted_at, ctx.zone, { weekday: "short" })}` : ""}
                    </span>
                  </span>
                  {c.submitted_at ? (
                    <span className="rounded-full bg-[#ECFDF3] px-3 py-1 text-sm font-semibold text-[#067647]">
                      {c.score} out of {c.total}
                    </span>
                  ) : (
                    <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-sm font-semibold text-brand-dark">{parent ? "Not taken yet" : "To do"}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </LearnerShell>
  );
}
