import { Skeleton, SkeletonRegion } from "@/components/loading";

export default function ReceiptLoading() {
  return (
    <div className="min-h-screen bg-surface px-6 py-10 max-sm:px-4">
      <SkeletonRegion label="Loading your receipt" className="mx-auto flex max-w-[760px] flex-col gap-7 rounded-3xl bg-white p-[clamp(24px,4vw,44px)]">
        <div className="flex justify-between gap-4 border-b border-line pb-6">
          <Skeleton className="h-10 w-44" />
          <div className="flex flex-col items-end gap-2">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-3.5 w-36" />
          </div>
        </div>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex justify-between gap-4">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
        <Skeleton className="h-16 w-full rounded-2xl" />
      </SkeletonRegion>
    </div>
  );
}
