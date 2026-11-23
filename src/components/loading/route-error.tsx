"use client";

import { LoadError } from "./load-error";

/** Full-page version of LoadError, for error.tsx boundaries. */
export function RouteError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-surface text-ink">
      <LoadError message={message} onRetry={retry} />
    </div>
  );
}
