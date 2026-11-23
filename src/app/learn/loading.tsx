import { Skeleton } from "@/components/loading";
import { LearnerShellSkeleton } from "@/components/loading/shells";

export default function LearnerHomeLoading() {
  return (
    <LearnerShellSkeleton label="Loading your classes" width="max-w-[1120px]">
      <Skeleton className="h-9 w-44" />
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-4">
          <div className="flex h-[172px] flex-col gap-4 rounded-3xl bg-ink p-6">
            <div className="flex items-center gap-3">
              <Skeleton tone="dark" className="size-14 rounded-full" />
              <div className="flex flex-col gap-2">
                <Skeleton tone="dark" className="h-3.5 w-40" />
                <Skeleton tone="dark" className="h-5 w-64 max-w-full" />
              </div>
            </div>
            <Skeleton tone="dark" className="h-[52px] w-full rounded-xl" />
          </div>
          <div className="flex h-[172px] flex-col justify-center gap-4 rounded-3xl bg-white p-6">
            <div className="flex justify-between gap-4">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-40" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        </div>
        <div className="flex flex-[1_1_300px] flex-col gap-4">
          <div className="flex h-[229px] flex-col gap-4 rounded-3xl bg-white p-6">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="flex h-[144px] flex-col gap-3 rounded-3xl bg-white p-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-2/3" />
          </div>
        </div>
      </div>
    </LearnerShellSkeleton>
  );
}
