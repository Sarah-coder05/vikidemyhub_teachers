/**
 * Skeletons: grey placeholder blocks shaped like the content that's on its way.
 * Wrap a screen or panel in <SkeletonRegion label="Loading your classes"> and build it from <Skeleton> blocks
 * sized like the real layout, so nothing jumps when the content arrives.
 * The region stays invisible for the first 300 ms (space kept), and the shimmer stops for reduced motion.
 */

type Tone = "light" | "dark";

export function Skeleton({ className = "", tone = "light" }: { className?: string; tone?: Tone }) {
  // Default corners unless the caller sets their own (two rounded-* classes would fight).
  const corners = /(^|\s)rounded(-|\s|$)/.test(className) ? "" : "rounded-lg";
  return <span aria-hidden="true" className={`block ${tone === "dark" ? "vt-skel-dark" : "vt-skel"} ${corners} ${className}`} />;
}

/** A few lines of text; the last one is shorter. */
export function SkeletonText({ lines = 2, className = "", lineClassName = "h-3.5" }: { lines?: number; className?: string; lineClassName?: string }) {
  return (
    <span aria-hidden="true" className={`flex flex-col gap-2.5 ${className}`}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={`${lineClassName} ${i === lines - 1 && lines > 1 ? "w-3/5" : "w-full"}`} />
      ))}
    </span>
  );
}

/** The accessible wrapper every skeleton screen or panel sits in. */
export function SkeletonRegion({
  label,
  className = "",
  children,
}: {
  /** What's loading, e.g. "Loading your classes". */
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-label={label} aria-busy="true" className={`vt-delay ${className}`}>
      {children}
    </div>
  );
}
