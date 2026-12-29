import Link from "next/link";
import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { assignableStudents } from "@/lib/assignments";
import { learnerTheme } from "@/lib/branding";
import { zoneName } from "@/lib/learner-context";
import { addDays, utcToZoned } from "@/lib/slots";
import MessagesLoading from "../../messages/loading";
import { NewAssignmentForm } from "./new-assignment-form";

export const metadata = { title: "New assignment — Vikidemy Teachers" };

export default function NewAssignmentPage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<MessagesLoading />}>
        <NewAssignment searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewAssignment({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  const teacher = await getCurrentTeacher("/dashboard");
  const { student } = await searchParams;
  const students = await assignableStudents(teacher.id);
  const today = utcToZoned(new Date(), teacher.timezone).date;
  return (
    <div className="flex min-h-screen">
      <Sidebar current="/assignments" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/assignments" />
        <main className="box-border flex flex-col gap-4.5 px-[clamp(20px,3vw,44px)] pt-6 pb-10 max-sm:px-4">
          <Link href="/assignments" className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-semibold text-brand-dark no-underline">
            ‹ Assignments
          </Link>
          <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">New assignment</h1>
          {students.length === 0 ? (
            <p className="m-0 rounded-3xl bg-white p-6 text-[15px] text-muted">You can set work once a student has bought class credits from you.</p>
          ) : (
            <NewAssignmentForm
              students={students.map((s) => ({ id: s.id, fullName: s.fullName, firstName: s.firstName }))}
              preselected={student && students.some((s) => s.id === student) ? [student] : []}
              teacherFirst={teacher.full_name?.split(" ")[0] ?? "your teacher"}
              zoneLabel={zoneName(teacher.timezone)}
              defaultDate={addDays(today, 7)}
              themeStyle={learnerTheme(teacher.brand_color) as React.CSSProperties}
            />
          )}
        </main>
      </div>
    </div>
  );
}
