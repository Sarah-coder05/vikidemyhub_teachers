import { Skeleton } from "@/components/loading";
import { TeacherShellSkeleton, TitleSkeleton } from "@/components/loading/shells";

export default function MessagesLoading() {
  return (
    <TeacherShellSkeleton label="Loading your messages">
      <TitleSkeleton crumb={false} />
      <div className="flex h-[min(640px,calc(100vh-200px))] gap-4">
        <div className="flex w-[340px] flex-none flex-col gap-2 rounded-3xl bg-white p-3 max-[960px]:w-full">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-2 py-2.5">
              <Skeleton className="size-11 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3.5 w-48" />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-1 flex-col gap-3 rounded-3xl bg-white p-5 max-[960px]:hidden">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="mt-6 h-12 w-2/3 rounded-2xl" />
          <Skeleton className="h-12 w-1/2 self-end rounded-2xl" />
          <Skeleton className="h-12 w-3/5 rounded-2xl" />
        </div>
      </div>
    </TeacherShellSkeleton>
  );
}
