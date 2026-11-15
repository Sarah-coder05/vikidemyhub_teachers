// Shared look for the account screens (sign-up, log-in, onboarding).

/** Field look without a width, for inputs that sit side by side. */
export const fieldClass =
  "box-border h-[50px] rounded-[10px] border border-line-strong bg-white px-3.5 text-base text-ink placeholder:text-muted/70 focus:border-sky focus:outline-2 focus:outline-offset-1 focus:outline-sky";

export const inputClass = `${fieldClass} w-full`;

export const labelClass = "mb-2 block text-sm font-semibold text-ink";

export const primaryButtonClass =
  "flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[10px] border-0 bg-brand px-5 text-base font-semibold text-white no-underline hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70";

export const secondaryButtonClass =
  "flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-3 rounded-[10px] border border-line-strong bg-white px-5 text-base font-semibold text-ink no-underline hover:border-ink disabled:cursor-wait disabled:opacity-70";

export function GoogleIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.2 44 33 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

export function OrDivider() {
  return (
    <div className="flex items-center gap-3.5 text-sm text-muted">
      <span className="h-px flex-1 bg-line" />
      or
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/** Server-side errors and notices. */
export function FormAlert({ error, message }: { error?: string; message?: string }) {
  if (error) {
    return (
      <p
        role="alert"
        className="m-0 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-sm leading-[1.5] font-medium text-[#B42318]"
      >
        {error}
      </p>
    );
  }
  if (message) {
    return (
      <p role="status" className="m-0 rounded-xl bg-sky-tint px-4 py-3 text-sm leading-[1.5] text-ink">
        {message}
      </p>
    );
  }
  return null;
}

export function CheckMark({ size = 18 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
