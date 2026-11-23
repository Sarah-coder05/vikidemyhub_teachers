import { Skeleton } from "@/components/loading";
import { LearnerShellSkeleton } from "@/components/loading/shells";

export default function LearnerClassesLoading() {
  return (
    <LearnerShellSkeleton label="Loading your classes">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-3.5 w-80 max-w-full" />
        </div>
        <div className="flex gap-2.5">
          <Skeleton className="h-10 w-24 rounded-full" />
          <Skeleton className="h-10 w-28 rounded-full" />
          <Skeleton className="h-11 w-32 rounded-[10px]" />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-3 rounded-3xl bg-white p-7">
          <Skeleton className="mb-2 h-12 w-52 rounded-full" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-4 rounded-2xl border border-line p-3">
              <Skeleton className="size-14 rounded-xl" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3.5 w-24" />
              </div>
              <Skeleton className="h-7 w-32 rounded-full" />
            </div>
          ))}
          <Skeleton className="h-[72px] w-full rounded-2xl" />
        </div>
        <div className="flex flex-[0_1_320px] flex-col gap-4 rounded-3xl bg-white p-6">
          <div className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-full" />
            <Skeleton className="h-5 w-40" />
          </div>
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </LearnerShellSkeleton>
  );
}
