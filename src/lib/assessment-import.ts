import "server-only";
import { csvRows, parseQuestionText, questionsFromRows, type Question } from "./assessment-rules";

/**
 * Turns an uploaded Word (.docx), Excel (.xlsx), CSV or typed PDF into questions for the builder.
 * Scanned or photographed PDFs have no text layer, so nothing can be read from them.
 */

export type ImportResult = { ok: true; questions: Question[]; pages?: number } | { ok: false; error: string };

const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const isPdf = (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

export async function importQuestions(bytes: Uint8Array, kind: "docx" | "xlsx" | "csv" | "pdf"): Promise<ImportResult> {
  try {
    if (kind === "csv") return found(questionsFromRows(csvRows(new TextDecoder().decode(bytes))));
    if (kind === "docx") {
      if (!isZip(bytes)) return { ok: false, error: "That doesn't look like a Word file. Save it as .docx and try again." };
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      return found(parseQuestionText(value));
    }
    if (kind === "xlsx") {
      if (!isZip(bytes)) return { ok: false, error: "That doesn't look like an Excel file. Save it as .xlsx and try again." };
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
      const sheet = wb.worksheets[0];
      if (!sheet) return { ok: false, error: "That Excel file has no sheets." };
      const rows: string[][] = [];
      sheet.eachRow({ includeEmpty: false }, (row) => {
        const cells: string[] = [];
        for (let c = 1; c <= Math.max(6, row.cellCount); c++) cells.push(cellText(row.getCell(c).value));
        rows.push(cells);
      });
      return found(questionsFromRows(rows));
    }
    if (!isPdf(bytes)) return { ok: false, error: "That doesn't look like a PDF." };
    const { text, pages } = await pdfText(bytes);
    if (text.replace(/\s/g, "").length < 20) {
      return { ok: false, error: "We couldn't read questions from this PDF. It may be a scan or a photo. Type the questions, or upload the Word file it came from." };
    }
    const r = found(parseQuestionText(text));
    if (!r.ok) {
      return { ok: false, error: "We couldn't find numbered questions with A to D options in this PDF. Type the questions, or upload the Word file it came from." };
    }
    return { ...r, pages };
  } catch (e) {
    console.error("Question import failed", e instanceof Error ? e.message : e);
    return { ok: false, error: "We couldn't read that file. Check it's the right kind and try again." };
  }
}

function found(questions: Question[]): ImportResult {
  return questions.length ? { ok: true, questions } : { ok: false, error: "We couldn't find any questions. Check the layout matches the example." };
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    const o = v as { text?: string; richText?: { text: string }[]; result?: unknown };
    if (Array.isArray(o.richText)) return o.richText.map((r) => r.text).join("");
    if (typeof o.text === "string") return o.text;
    if (o.result !== undefined) return String(o.result);
  }
  return String(v);
}

/** The PDF's text, rebuilt line by line from where each piece sits on the page. */
async function pdfText(bytes: Uint8Array) {
  // Load pdf.js's worker ourselves. pdf.js would otherwise load it by file path at run time,
  // and the deploy build doesn't copy files that are only loaded that way.
  const g = globalThis as { pdfjsWorker?: unknown };
  // @ts-expect-error -- pdf.js ships no types for the worker file
  g.pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes, useWorkerFetch: false, isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map<number, { x: number; s: string }[]>();
    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const y = Math.round(item.transform[5] / 3) * 3; // pieces on the same line share (roughly) one y
      rows.set(y, [...(rows.get(y) ?? []), { x: item.transform[4], s: item.str }]);
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      lines.push(
        rows
          .get(y)!
          .sort((a, b) => a.x - b.x)
          .map((r) => r.s)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim(),
      );
    }
    page.cleanup();
  }
  const pages = doc.numPages;
  await doc.destroy();
  return { text: lines.join("\n"), pages };
}
