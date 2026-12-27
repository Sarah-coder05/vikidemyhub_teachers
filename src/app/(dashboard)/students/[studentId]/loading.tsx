import { Skeleton } from "@/components/loading";
import { CardSkeleton, TeacherShellSkeleton } from "@/components/loading/shells";

export default function StudentLoading() {
  return (
    <TeacherShellSkeleton label="Loading this student">
      <Skeleton className="h-4 w-24" />
      <div className="flex items-center gap-4 rounded-3xl bg-white p-6">
        <Skeleton className="size-16 rounded-full" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
      </div>
      <div className="flex flex-wrap gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex h-[92px] min-w-0 flex-[1_1_200px] flex-col gap-3 rounded-[20px] bg-white p-5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-12" />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-5">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
          <CardSkeleton rows={3} />
          <CardSkeleton rows={3} />
        </div>
      </div>
    </TeacherShellSkeleton>
  );
}
