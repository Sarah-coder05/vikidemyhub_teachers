import Link from "next/link";
import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { assignableStudents } from "@/lib/assignments";
import MessagesLoading from "../../messages/loading";
import { AssessmentBuilder } from "./builder";

export const metadata = { title: "New assessment — Vikidemy Teachers" };

export default function NewAssessmentPage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<MessagesLoading />}>
        <New searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function New({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  const teacher = await getCurrentTeacher("/dashboard");
  const { student } = await searchParams;
  const students = await assignableStudents(teacher.id);
  return (
    <div className="flex min-h-screen">
      <Sidebar current="/assessments" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/assessments" />
        <main className="box-border flex flex-col gap-4 px-[clamp(20px,3vw,44px)] pt-6 pb-10 max-sm:px-4">
          <Link href="/assessments" className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-semibold text-brand-dark no-underline">
            ‹ Assessments
          </Link>
          <div>
            <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">New assessment</h1>
            <p className="mt-1 mb-0 text-[15px] text-muted">Multiple-choice questions, marked automatically against the answers you tick.</p>
          </div>
          {students.length === 0 ? (
            <p className="m-0 rounded-3xl bg-white p-6 text-[15px] text-muted">You can send assessments once a student has bought class credits from you.</p>
          ) : (
            <AssessmentBuilder students={students.map((s) => ({ id: s.id, fullName: s.fullName, firstName: s.firstName }))} preselected={student && students.some((s) => s.id === student) ? [student] : []} />
          )}
        </main>
      </div>
    </div>
  );
}
