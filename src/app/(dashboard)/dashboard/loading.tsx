import { Skeleton } from "@/components/loading";
import { TeacherShellSkeleton } from "@/components/loading/shells";

export default function DashboardLoading() {
  return (
    <TeacherShellSkeleton label="Loading your dashboard">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="h-8 w-80 max-w-full" />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-full" />
          <Skeleton className="size-11 rounded-full" />
        </div>
      </div>
      <div className="flex flex-col gap-4 rounded-3xl bg-white p-[clamp(20px,3vw,32px)]">
        <Skeleton className="h-5 w-40" />
        <div className="flex flex-col gap-3 rounded-2xl border border-line p-4">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3.5 w-64 max-w-full" />
          <Skeleton className="h-3.5 w-full max-w-[520px]" />
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex h-[111px] flex-col gap-3 rounded-[20px] bg-white p-5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-8 w-12" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-5 rounded-3xl bg-white p-[clamp(20px,3vw,32px)]">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-[270px] w-full rounded-[18px]" />
      </div>
    </TeacherShellSkeleton>
  );
}
