import { Skeleton } from "@/components/loading";
import { CardSkeleton, TabsSkeleton, TeacherShellSkeleton, TitleSkeleton } from "@/components/loading/shells";

export default function PaymentSettingsLoading() {
  return (
    <TeacherShellSkeleton label="Loading your payment settings">
      <TitleSkeleton />
      <TabsSkeleton />
      <div className="flex max-w-[1120px] flex-col gap-[18px]">
        <Skeleton className="h-[78px] w-full rounded-2xl" />
        <CardSkeleton className="h-[255px]">
          <Skeleton className="h-3.5 w-80 max-w-full" />
          <Skeleton className="h-[78px] w-full rounded-2xl" />
        </CardSkeleton>
        <CardSkeleton>
          <Skeleton className="h-3.5 w-full max-w-[560px]" />
          <Skeleton className="h-12 w-80 max-w-full rounded-[10px]" />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[228px] rounded-2xl" />
            ))}
          </div>
          <Skeleton tone="dark" className="h-[268px] w-full rounded-3xl" />
        </CardSkeleton>
      </div>
    </TeacherShellSkeleton>
  );
}
