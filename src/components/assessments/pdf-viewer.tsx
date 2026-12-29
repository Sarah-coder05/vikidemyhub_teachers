"use client";

import { useEffect, useRef, useState } from "react";
import { assessmentFileUrl } from "@/lib/assessment-actions";

type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPage>; destroy: () => Promise<void> };
type PdfPage = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void>; cancel: () => void };
};

/** The past paper, page by page, with zoom. Drawn with pdf.js because phones can't show PDFs inside a page. */
export function PdfViewer({ recipientId }: { recipientId: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    let gone = false;
    let loaded: PdfDoc | null = null;
    (async () => {
      const link = await assessmentFileUrl(recipientId, { paper: true });
      if (!link.ok) return setError(link.error);
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      try {
        loaded = (await pdfjs.getDocument({ url: link.url, isEvalSupported: false }).promise) as unknown as PdfDoc;
        if (!gone) setDoc(loaded);
      } catch {
        if (!gone) setError("We couldn't open the paper. Refresh to try again.");
      }
    })();
    return () => {
      gone = true;
      loaded?.destroy().catch(() => {});
    };
  }, [recipientId]);

  useEffect(() => {
    if (!doc || !canvasRef.current || !boxRef.current) return;
    let task: { cancel: () => void } | null = null;
    (async () => {
      const p = await doc.getPage(page);
      const width = boxRef.current?.clientWidth ?? 600;
      const base = p.getViewport({ scale: 1 });
      const scale = (width / base.width) * zoom;
      const ratio = window.devicePixelRatio || 1;
      const viewport = p.getViewport({ scale: scale * ratio });
      const canvas = canvasRef.current!;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = `${viewport.width / ratio}px`;
      canvas.style.height = `${viewport.height / ratio}px`;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const r = p.render({ canvasContext: ctx, viewport });
      task = r;
      await r.promise.catch(() => {});
    })();
    return () => task?.cancel();
  }, [doc, page, zoom]);

  const pages = doc?.numPages ?? 0;
  return (
    <section aria-label="Question paper" className="flex min-w-0 flex-col gap-3 rounded-3xl bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-sm font-semibold">{pages ? `Page ${page} of ${pages}` : error ? "" : "Opening the paper…"}</p>
        <div className="flex gap-1.5">
          <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((x) => x - 1)} className="size-11 cursor-pointer rounded-[10px] border border-line-strong bg-white text-lg disabled:opacity-40">
            ‹
          </button>
          <button type="button" aria-label="Next page" disabled={!pages || page >= pages} onClick={() => setPage((x) => x + 1)} className="size-11 cursor-pointer rounded-[10px] border border-line-strong bg-white text-lg disabled:opacity-40">
            ›
          </button>
          <button type="button" aria-pressed={zoom > 1} onClick={() => setZoom((z) => (z > 1 ? 1 : 1.6))} className="min-h-11 cursor-pointer rounded-[10px] border border-line-strong bg-white px-3 text-sm font-semibold">
            {zoom > 1 ? "Fit" : "Zoom"}
          </button>
        </div>
      </div>
      <div ref={boxRef} className="max-h-[75vh] overflow-auto rounded-xl border border-line">
        {error ? <p className="m-0 p-6 text-[15px] text-[#B42318]">{error}</p> : <canvas ref={canvasRef} className="block" />}
      </div>
    </section>
  );
}
