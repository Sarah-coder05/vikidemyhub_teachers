import { Skeleton } from "@/components/loading";
import { CardSkeleton, TeacherShellSkeleton, TitleSkeleton } from "@/components/loading/shells";

export default function AvailabilityLoading() {
  return (
    <TeacherShellSkeleton label="Loading your teaching hours">
      <TitleSkeleton action />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-5">
          <CardSkeleton>
            <Skeleton className="h-3.5 w-full max-w-[520px]" />
            <Skeleton className="h-8 w-48 rounded-full" />
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 border-b border-line py-4 last:border-0">
                <Skeleton className="h-7 w-12 rounded-full" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-11 w-28 rounded-[10px]" />
                <Skeleton className="h-11 w-28 rounded-[10px]" />
              </div>
            ))}
          </CardSkeleton>
          <CardSkeleton className="h-[320px]" rows={2} />
        </div>
        <Skeleton className="h-[320px] flex-[0_1_280px] rounded-3xl" tone="dark" />
      </div>
    </TeacherShellSkeleton>
  );
}
