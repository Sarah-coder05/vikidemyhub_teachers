// A tiny one-page PDF writer for receipts (text and lines only, built-in Helvetica fonts).
// Helvetica's standard encoding has no Naira sign, so amounts are written as "NGN 60,800".

type Item =
  | { kind: "text"; x: number; y: number; size: number; bold?: boolean; text: string; color?: [number, number, number]; align?: "left" | "right" }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; color?: [number, number, number] }
  | { kind: "rect"; x: number; y: number; w: number; h: number; color: [number, number, number] };

/** Keeps text to plain characters the built-in fonts can show. */
export function pdfSafe(s: string) {
  return s
    .replace(/₦\s?/g, "NGN ")
    .replace(/[•·]/g, "-")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "");
}

const esc = (s: string) => pdfSafe(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

/** Rough Helvetica width (points) so right-aligned text lines up. */
function width(text: string, size: number, bold: boolean) {
  let w = 0;
  for (const ch of pdfSafe(text)) {
    if ("il.,:;'|!".includes(ch)) w += 0.28;
    else if ("ftrjI ".includes(ch)) w += 0.33;
    else if ("mwMW".includes(ch)) w += 0.85;
    else if (/[A-Z]/.test(ch)) w += 0.68;
    else if (/[0-9]/.test(ch)) w += 0.56;
    else w += 0.53;
  }
  return w * size * (bold ? 1.06 : 1);
}

export class PdfPage {
  readonly width = 595; // A4
  readonly height = 842;
  private items: Item[] = [];

  text(x: number, y: number, text: string, opts: { size?: number; bold?: boolean; color?: [number, number, number]; align?: "left" | "right" } = {}) {
    this.items.push({ kind: "text", x, y, text, size: opts.size ?? 11, bold: opts.bold, color: opts.color, align: opts.align });
  }
  line(x1: number, y1: number, x2: number, y2: number, color: [number, number, number] = [0.9, 0.91, 0.92]) {
    this.items.push({ kind: "line", x1, y1, x2, y2, color });
  }
  rect(x: number, y: number, w: number, h: number, color: [number, number, number]) {
    this.items.push({ kind: "rect", x, y, w, h, color });
  }

  /** The finished PDF file. y is measured from the top of the page. */
  toBytes(): Uint8Array {
    const ops: string[] = [];
    for (const it of this.items) {
      if (it.kind === "rect") {
        ops.push(`${it.color.join(" ")} rg ${it.x} ${this.height - it.y - it.h} ${it.w} ${it.h} re f`);
      } else if (it.kind === "line") {
        ops.push(`${(it.color ?? [0, 0, 0]).join(" ")} RG 1 w ${it.x1} ${this.height - it.y1} m ${it.x2} ${this.height - it.y2} l S`);
      } else {
        const x = it.align === "right" ? it.x - width(it.text, it.size, Boolean(it.bold)) : it.x;
        ops.push(`${(it.color ?? [0.063, 0.094, 0.157]).join(" ")} rg BT /${it.bold ? "F2" : "F1"} ${it.size} Tf ${x.toFixed(1)} ${(this.height - it.y).toFixed(1)} Td (${esc(it.text)}) Tj ET`);
      }
    }
    const content = ops.join("\n");
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.width} ${this.height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ];
    let out = "%PDF-1.4\n";
    const offsets: number[] = [];
    objects.forEach((o, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new TextEncoder().encode(out);
  }
}
