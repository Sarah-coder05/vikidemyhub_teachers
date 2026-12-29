import Link from "next/link";
import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { teacherCopies } from "@/lib/assignments";
import { teacherRows } from "@/lib/assignment-view";
import MessagesLoading from "../messages/loading";
import { TeacherAssignments } from "./teacher-assignments";

export const metadata = { title: "Assignments — Vikidemy Teachers" };

export default function AssignmentsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<MessagesLoading />}>
        <Assignments searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Assignments({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const teacher = await getCurrentTeacher("/dashboard");
  const { id } = await searchParams;
  const rows = await teacherRows(await teacherCopies(teacher.id), teacher.timezone);
  return (
    <div className="flex min-h-screen">
      <Sidebar current="/assignments" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/assignments" />
        <main className="box-border flex flex-col gap-5 px-[clamp(20px,3vw,44px)] pt-7 pb-10 max-sm:px-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">Assignments</h1>
              <p className="mt-1 mb-0 text-[15px] text-muted">Set work, see what&apos;s handed in, and send back a score and comment. Parents can see it all.</p>
            </div>
            <Link href="/assignments/new" className="inline-flex min-h-12 items-center rounded-[12px] bg-brand px-5 text-[15px] font-semibold text-white no-underline hover:bg-brand-dark">
              New assignment
            </Link>
          </header>
          {rows.length === 0 ? (
            <section className="box-border flex flex-col items-start gap-3 rounded-3xl bg-white p-[clamp(18px,3vw,28px)]">
              <h2 className="m-0 text-lg font-semibold">No assignments yet</h2>
              <p className="m-0 max-w-[560px] text-[15px] leading-[1.6] text-muted">Set your first piece of work. Your students get an email and see it on their Home page.</p>
              <Link href="/assignments/new" className="font-semibold text-brand-dark underline">
                Set an assignment
              </Link>
            </section>
          ) : (
            <TeacherAssignments rows={rows} initialId={id ?? null} />
          )}
        </main>
      </div>
    </div>
  );
}
