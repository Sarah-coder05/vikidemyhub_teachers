import Image from "next/image";

/**
 * The brand loader: our mark, gently pulsing, inside a turning teal ring, with a status line underneath.
 * Only for the first app load, "Confirming your payment…" and "Connecting to your class…".
 * Everything else uses skeletons or a button spinner.
 */
export function LogoLoader({
  status,
  label,
  tone = "light",
  fullScreen = false,
  className = "",
}: {
  /** Short line shown under the mark, e.g. "Confirming your payment…". */
  status: string;
  /** For screen readers; defaults to the status line. */
  label?: string;
  /** "dark" for dark screens such as the classroom. */
  tone?: "light" | "dark";
  fullScreen?: boolean;
  className?: string;
}) {
  const dark = tone === "dark";
  return (
    <div
      role="status"
      aria-label={label ?? status}
      aria-live="polite"
      className={`vt-delay flex flex-col items-center justify-center gap-5 text-center ${fullScreen ? "min-h-screen w-full px-6" : "py-12"} ${className}`}
    >
      <div className="relative size-[96px]" aria-hidden="true">
        <svg viewBox="0 0 96 96" className="absolute inset-0 size-full">
          <circle cx="48" cy="48" r="44" fill="none" strokeWidth="4" stroke={dark ? "#2a3550" : "#e5e7eb"} />
          <circle
            cx="48"
            cy="48"
            r="44"
            fill="none"
            strokeWidth="4"
            stroke="#1EA8D1"
            strokeLinecap="round"
            strokeDasharray="70 207"
            className="vt-spin"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center">
          <Image
            src={dark ? "/landing/logo-on-dark.svg" : "/landing/logo.svg"}
            alt=""
            width={44}
            height={37}
            priority
            className="vt-breathe h-[37px] w-11"
          />
        </span>
      </div>
      <p className={`m-0 text-[15px] font-medium ${dark ? "text-on-dark" : "text-muted"}`}>{status}</p>
    </div>
  );
}
