import { Skeleton } from "@/components/loading";
import { CardSkeleton, TabsSkeleton, TeacherShellSkeleton, TitleSkeleton } from "@/components/loading/shells";

export default function ProfileSettingsLoading() {
  return (
    <TeacherShellSkeleton label="Loading your profile">
      <TitleSkeleton />
      <TabsSkeleton />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-5">
          <CardSkeleton>
            <div className="flex items-center gap-4">
              <Skeleton className="size-[92px] rounded-full" />
              <Skeleton className="h-11 w-32 rounded-[10px]" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[49px] rounded-[10px]" />
              ))}
            </div>
            <Skeleton className="h-[49px] w-full rounded-[10px]" />
            <Skeleton className="h-[57px] w-full rounded-[10px]" />
          </CardSkeleton>
          <CardSkeleton>
            <Skeleton className="h-[180px] w-full rounded-[10px]" />
          </CardSkeleton>
          <CardSkeleton className="h-[260px]" rows={2} />
        </div>
        <div className="flex flex-[0_1_300px] flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-3xl bg-white p-5">
            <div className="flex items-center gap-3">
              <Skeleton className="size-16 rounded-full" />
              <Skeleton className="h-4 w-28" />
            </div>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-3.5 w-32" />
            ))}
          </div>
          <Skeleton className="h-[190px] w-full rounded-3xl" />
        </div>
      </div>
    </TeacherShellSkeleton>
  );
}
