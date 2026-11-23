import { Skeleton } from "@/components/loading";
import { LearnerShellSkeleton } from "@/components/loading/shells";

export default function LearnerPaymentsLoading() {
  return (
    <LearnerShellSkeleton label="Loading your payments">
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="h-3.5 w-96 max-w-full" />
      </div>
      <div className="flex flex-col gap-4 rounded-3xl bg-white p-7">
        <Skeleton className="h-5 w-24" />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4">
          {[0, 1].map((i) => (
            <div key={i} className="flex flex-col gap-4 rounded-2xl border border-line p-5">
              <div className="flex items-center gap-3">
                <Skeleton className="size-11 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3.5 w-64 max-w-full" />
                </div>
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <Skeleton className="h-11 w-full" />
              <div className="flex gap-3">
                <Skeleton className="h-12 w-36 rounded-[10px]" />
                <Skeleton className="h-12 w-48 rounded-[10px]" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-1 rounded-3xl bg-white p-7">
          <Skeleton className="mb-4 h-5 w-28" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-5 border-t border-line py-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-10 w-24 rounded-[10px]" />
            </div>
          ))}
        </div>
        <div className="flex flex-[0_1_360px] flex-col gap-3 rounded-3xl bg-white p-7">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3.5 w-full" />
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      </div>
    </LearnerShellSkeleton>
  );
}
