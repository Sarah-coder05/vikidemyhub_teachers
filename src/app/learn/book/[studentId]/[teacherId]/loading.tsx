import { Skeleton } from "@/components/loading";
import { LearnerShellSkeleton } from "@/components/loading/shells";

export default function BookingLoading() {
  return (
    <LearnerShellSkeleton label="Loading available times">
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-5 rounded-3xl bg-white p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-11 rounded-full" />
              <div className="flex flex-col gap-2">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-3.5 w-56" />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Skeleton className="size-11 rounded-full" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="size-11 rounded-full" />
            </div>
          </div>
          <div className="grid grid-cols-7 gap-2.5">
            {Array.from({ length: 7 }, (_, d) => (
              <div key={d} className="flex flex-col gap-2.5">
                <Skeleton className="h-16 rounded-xl" />
                {Array.from({ length: d % 3 === 0 ? 4 : 2 }, (_, s) => (
                  <Skeleton key={s} className="h-11 rounded-[10px]" />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-[0_1_320px] flex-col gap-4 rounded-3xl bg-white p-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-1.5 w-full rounded-full" />
          <Skeleton className="h-[92px] w-full rounded-2xl" />
          <Skeleton className="h-4 w-52" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-3/4" />
        </div>
      </div>
    </LearnerShellSkeleton>
  );
}
