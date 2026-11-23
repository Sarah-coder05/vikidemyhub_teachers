/**
 * The inside of a button that starts an action. Put it in the button and disable the button while pending:
 *
 *   <button type="submit" disabled={pending} aria-busy={pending}>
 *     <ButtonSpinner pending={pending} pendingLabel="Booking…">Book 2 classes</ButtonSpinner>
 *   </button>
 *
 * The button keeps the width of its wider label, and the 16px spinner + "…ing" label appear after 300 ms
 * (the button is disabled at once, so it can't be pressed twice).
 */
export function ButtonSpinner({
  pending,
  pendingLabel,
  children,
}: {
  pending: boolean;
  /** e.g. "Booking…", "Saving…". */
  pendingLabel: string;
  children: React.ReactNode;
}) {
  return (
    <span className="vt-btn" data-pending={pending || undefined}>
      <span className="vt-btn-idle" aria-hidden={pending || undefined}>
        {children}
      </span>
      <span className="vt-btn-busy" aria-hidden={!pending || undefined}>
        <Spinner />
        {pendingLabel}
      </span>
    </span>
  );
}

/** 16px ring spinner in the button's text colour. */
export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className={`flex-none ${className}`}>
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.25" />
      <path d="M8 1.5a6.5 6.5 0 0 1 6.5 6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="vt-spin" />
    </svg>
  );
}
