import { Skeleton } from "@/components/loading";
import { LearnerShellSkeleton } from "@/components/loading/shells";

export default function LearnerSettingsLoading() {
  return (
    <LearnerShellSkeleton label="Loading your account">
      <Skeleton className="h-9 w-48" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-4 rounded-3xl bg-white p-7">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-full max-w-[480px]" />
          <Skeleton className="h-12 w-full max-w-[340px] rounded-[10px]" />
          <Skeleton className="h-12 w-full max-w-[340px] rounded-[10px]" />
          <Skeleton className="h-11 w-32 rounded-[10px]" />
        </div>
      ))}
    </LearnerShellSkeleton>
  );
}
