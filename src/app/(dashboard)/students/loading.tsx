import { Skeleton } from "@/components/loading";
import { TeacherShellSkeleton, TitleSkeleton } from "@/components/loading/shells";

export default function StudentsLoading() {
  return (
    <TeacherShellSkeleton label="Loading your students">
      <TitleSkeleton crumb={false} action />
      <div className="flex flex-wrap gap-4 max-sm:hidden">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex h-[92px] min-w-0 flex-[1_1_200px] flex-col gap-3 rounded-[20px] bg-white p-5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-12" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1 rounded-3xl bg-white p-6">
        <div className="mb-3 flex gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-10 w-24 rounded-full" />
          ))}
        </div>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-5 border-t border-line py-4">
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-24 max-[900px]:hidden" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </TeacherShellSkeleton>
  );
}
