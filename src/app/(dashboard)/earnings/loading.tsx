import { Skeleton } from "@/components/loading";
import { TeacherShellSkeleton, TitleSkeleton } from "@/components/loading/shells";

export default function EarningsLoading() {
  return (
    <TeacherShellSkeleton label="Loading your earnings">
      <TitleSkeleton action />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
        <div className="flex h-[145px] flex-col gap-3.5 rounded-3xl bg-ink p-6">
          <Skeleton tone="dark" className="h-3.5 w-32" />
          <Skeleton tone="dark" className="h-9 w-40" />
          <Skeleton tone="dark" className="h-3 w-48" />
        </div>
        {[0, 1].map((i) => (
          <div key={i} className="flex h-[145px] flex-col gap-3.5 rounded-3xl bg-white p-6">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-1 rounded-3xl bg-white p-6">
          <Skeleton className="mb-4 h-5 w-32" />
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-6 border-t border-line py-[21px]">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
          ))}
        </div>
        <div className="flex flex-[0_1_320px] flex-col gap-4 rounded-3xl bg-white p-6">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-[170px] w-full rounded-2xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </TeacherShellSkeleton>
  );
}
