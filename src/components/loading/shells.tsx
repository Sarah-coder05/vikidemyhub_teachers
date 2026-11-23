import { BrandLogo } from "@/components/brand-logo";
import { Skeleton, SkeletonRegion } from "./skeleton";

/**
 * Skeleton frames for the two app areas, the same size as the real ones so nothing shifts:
 * the teacher area (260px sidebar, or a top bar under 960px) and the learner area (sticky header).
 */

export function TeacherShellSkeleton({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full bg-surface text-ink">
      <aside
        aria-hidden="true"
        className="sticky top-0 flex h-screen w-[260px] flex-none flex-col gap-7 border-r border-line bg-white px-4 py-6 max-[960px]:hidden"
      >
        <div className="px-1.5 opacity-60">
          <BrandLogo />
        </div>
        <div className="flex flex-col gap-1">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="flex min-h-11 items-center gap-3 px-3.5">
              <Skeleton className="size-5 rounded-md" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div aria-hidden="true" className="hidden items-center justify-between gap-3 border-b border-line bg-white px-5 py-3 max-[960px]:flex max-sm:px-4">
          <div className="opacity-60">
            <BrandLogo compact />
          </div>
          <Skeleton className="h-11 w-24 rounded-[10px]" />
        </div>
        <SkeletonRegion label={label} className="box-border flex flex-col gap-[22px] px-[clamp(20px,3vw,44px)] pt-7 pb-10">
          {children}
        </SkeletonRegion>
      </div>
    </div>
  );
}

/** Page title block used at the top of most teacher pages: small line + big heading. */
export function TitleSkeleton({ crumb = true, action = false }: { crumb?: boolean; action?: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-2.5">
        {crumb && <Skeleton className="h-3.5 w-36" />}
        <Skeleton className="h-8 w-64 max-w-full" />
      </div>
      {action && <Skeleton className="h-11 w-36 rounded-[10px]" />}
    </div>
  );
}

/** The settings tabs row (Profile · Payments · Account …). */
export function TabsSkeleton() {
  return (
    <div className="flex gap-6 border-b border-line pb-3" aria-hidden="true">
      {["w-14", "w-[72px]", "w-16", "w-[76px]", "w-[104px]"].map((w) => (
        <Skeleton key={w} className={`h-4 ${w}`} />
      ))}
    </div>
  );
}

/** A white card with a heading and some rows; `className` sets its height. */
export function CardSkeleton({ className = "", rows = 3, children }: { className?: string; rows?: number; children?: React.ReactNode }) {
  return (
    <div className={`flex flex-col gap-4 rounded-3xl bg-white p-[clamp(20px,3vw,32px)] ${className}`}>
      <Skeleton className="h-5 w-40" />
      {children ??
        Array.from({ length: rows }, (_, i) => <Skeleton key={i} className={`h-3.5 ${i === rows - 1 ? "w-1/2" : "w-full"}`} />)}
    </div>
  );
}

export function LearnerShellSkeleton({
  label,
  width = "max-w-[1240px]",
  children,
}: {
  label: string;
  width?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <header aria-hidden="true" className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-6 py-3 max-sm:px-4">
          <div className="opacity-60">
            <span className="max-sm:hidden">
              <BrandLogo />
            </span>
            <span className="hidden max-sm:inline-flex">
              <BrandLogo compact />
            </span>
          </div>
          <div className="flex gap-3 max-sm:hidden">
            <Skeleton className="h-11 w-16 rounded-[10px]" />
            <Skeleton className="h-11 w-20 rounded-[10px]" />
            <Skeleton className="h-11 w-24 rounded-[10px]" />
          </div>
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-11 w-28 rounded-full" />
            <Skeleton className="size-11 rounded-full max-sm:hidden" />
          </div>
        </div>
      </header>
      <SkeletonRegion label={label} className={`mx-auto box-border flex ${width} flex-col gap-5 px-6 py-8 max-sm:px-4 max-sm:py-5`}>
        {children}
      </SkeletonRegion>
    </div>
  );
}
