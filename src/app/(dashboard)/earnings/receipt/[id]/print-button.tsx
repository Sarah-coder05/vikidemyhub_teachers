"use client";

/** Opens the browser's print dialog, where "Save as PDF" downloads the receipt. */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border-0 bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark"
    >
      Download PDF
    </button>
  );
}
