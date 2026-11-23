import { Skeleton } from "@/components/loading";
import { TeacherShellSkeleton } from "@/components/loading/shells";

export default function ScheduleLoading() {
  return (
    <TeacherShellSkeleton label="Loading your schedule">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-64 max-w-full" />
          <Skeleton className="size-11 rounded-full" />
          <Skeleton className="h-11 w-20 rounded-full" />
          <Skeleton className="size-11 rounded-full" />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="h-11 w-36 rounded-full" />
          <Skeleton className="h-11 w-36 rounded-[10px]" />
        </div>
      </div>
      <div className="flex gap-3">
        <Skeleton className="h-8 w-36 rounded-full" />
        <Skeleton className="h-8 w-32 rounded-full" />
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-4 rounded-3xl bg-white p-6">
          <Skeleton className="h-4 w-80 max-w-full" />
          <div className="grid grid-cols-7 gap-2 pl-12">
            {Array.from({ length: 7 }, (_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-[620px] w-full rounded-xl" />
        </div>
        <div className="flex flex-[0_1_320px] flex-col gap-4 rounded-3xl bg-white p-6">
          <div className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-3.5 w-2/3" />
            </div>
          </div>
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <div className="flex gap-3">
            <Skeleton className="h-12 flex-1 rounded-xl" />
            <Skeleton className="h-12 flex-1 rounded-xl" />
          </div>
        </div>
      </div>
    </TeacherShellSkeleton>
  );
}
