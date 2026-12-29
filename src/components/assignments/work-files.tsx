"use client";

import { useEffect, useState } from "react";
import { PaperclipIcon } from "@/components/dashboard/nav-icons";
import { assignmentFileUrl } from "@/lib/assignment-actions";
import type { FileType } from "@/types/database";

export type WorkFileView = { id: string; name: string; type: FileType; size: number };

/** Photos as thumbnails that open full size; PDFs as buttons. Each loads through a 5-minute private link. */
export function WorkFiles({ recipientId, files, onRemove }: { recipientId: string; files: WorkFileView[]; onRemove?: (id: string) => void }) {
  if (!files.length) return null;
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2 p-0">
      {files.map((f) => (
        <li key={f.id} className="relative">
          <Thumb recipientId={recipientId} file={f} />
          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove(f.id)}
              aria-label={`Remove ${f.name}`}
              className="absolute top-1 right-1 flex size-8 cursor-pointer items-center justify-center rounded-full border-0 bg-white/90 text-base font-semibold text-ink shadow"
            >
              ×
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Thumb({ recipientId, file }: { recipientId: string; file: WorkFileView }) {
  const isImage = file.type !== "application/pdf" && file.type !== "image/heic";
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!isImage) return;
    assignmentFileUrl(recipientId, { fileId: file.id }).then((r) => (r.ok ? setUrl(r.url) : setError(r.error)));
  }, [recipientId, file.id, isImage]);

  async function open() {
    const r = await assignmentFileUrl(recipientId, { fileId: file.id });
    if (r.ok) window.open(r.url, "_blank", "noopener,noreferrer");
    else setError(r.error);
  }

  return (
    <button
      type="button"
      onClick={open}
      title={file.name}
      className="flex h-[110px] w-full cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[10px] border border-line bg-[#FFFDF7] p-0 text-xs font-semibold text-ink"
    >
      {isImage && url ? (
        // eslint-disable-next-line @next/next/no-img-element -- a short-lived private link, not a static asset
        <img src={url} alt={file.name} className="size-full object-cover" />
      ) : (
        <>
          <PaperclipIcon size={20} />
          <span className="max-w-full truncate px-2">{error || file.name}</span>
        </>
      )}
    </button>
  );
}

/** "Open the worksheet" button for an assignment's worksheet. */
export function WorksheetLink({ recipientId, name }: { recipientId: string; name: string }) {
  const [error, setError] = useState("");
  return (
    <span className="flex flex-col gap-1">
      <button
        type="button"
        onClick={async () => {
          const r = await assignmentFileUrl(recipientId, { worksheet: true });
          if (r.ok) window.open(r.url, "_blank", "noopener,noreferrer");
          else setError(r.error);
        }}
        className="flex min-h-12 cursor-pointer items-center gap-2.5 self-start rounded-xl border border-line bg-white px-3.5 text-sm font-semibold text-ink hover:border-ink"
      >
        <PaperclipIcon size={18} />
        {name}
      </button>
      {error && <span className="text-xs font-semibold text-[#B42318]">{error}</span>}
    </span>
  );
}
