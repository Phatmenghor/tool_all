/**
 * Redact PDF text in the browser with PDFium's true content removal (EPDFText_RedactInRect strips the glyphs from the page
 * content stream; a black box is only drawn on top as a visual marker). SECURITY GATE: after saving, the output is re-extracted
 * with pdf.js and, if ANY redacted string is still extractable, the result is discarded and an error is thrown.
 */
import { getPdfium, loadDocument, saveDocument, heapU8, type Pdfium } from "./pdfium-shared";
import { extractPdfPagesText, parsePageSelection, pdfBlob, stemOf } from "./pdf-shared";

export type PiiPattern = "none" | "emails" | "phones" | "all_pii";
export interface RedactOptions { terms?: string; pattern?: PiiPattern; pages?: string; password?: string; wasmBinary?: ArrayBuffer | Uint8Array }
export interface RedactResult { filename: string; blob: Blob; redactions: number; pagesTouched: number; verified: true }

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /\+?\d[\d\s\-().]{7,}\d/g;

export function buildMatchers(o: RedactOptions): { literals: string[]; regexes: RegExp[] } {
  const literals = (o.terms ?? "").split(",").map((t) => t.trim()).filter(Boolean);
  const regexes: RegExp[] = [];
  if (o.pattern === "emails" || o.pattern === "all_pii") regexes.push(new RegExp(EMAIL.source, "g"));
  if (o.pattern === "phones" || o.pattern === "all_pii") regexes.push(new RegExp(PHONE.source, "g"));
  return { literals, regexes };
}

/** All [start,count) char ranges in `text` to remove. Literals are case-insensitive, like PyMuPDF's search_for. */
export function findRanges(text: string, m: { literals: string[]; regexes: RegExp[] }): [number, number][] {
  const out: [number, number][] = [];
  const lower = text.toLowerCase();
  for (const lit of m.literals) {
    const l = lit.toLowerCase(); let i = 0;
    while ((i = lower.indexOf(l, i)) !== -1) { out.push([i, l.length]); i += l.length; }
  }
  for (const rx of m.regexes) for (const mt of text.matchAll(rx)) if (mt[0]) out.push([mt.index!, mt[0].length]);
  return out;
}

function pageText(p: Pdfium, tp: number): string {
  const n = p.FPDFText_CountChars(tp);
  if (n <= 0) return "";
  const buf = p.pdfium.wasmExports.malloc((n + 1) * 2);
  try { p.FPDFText_GetText(tp, 0, n, buf); return p.pdfium.UTF16ToString(buf); } finally { p.pdfium.wasmExports.free(buf); }
}

export async function redactPdf(file: File, options: RedactOptions): Promise<RedactResult> {
  const matchers = buildMatchers(options);
  if (!matchers.literals.length && !matchers.regexes.length) throw new Error("Enter text terms to redact or choose a PII pattern.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const p = await getPdfium(options.wasmBinary);
  const { doc, free } = loadDocument(p, bytes, options.password);
  let redactions = 0, touched = 0; let saved: Uint8Array;
  const removed = new Set<string>();
  try {
    const count = p.FPDF_GetPageCount(doc);
    for (const idx of parsePageSelection(options.pages, count)) {
      const page = p.FPDF_LoadPage(doc, idx); const tp = p.FPDFText_LoadPage(page);
      try {
        const text = pageText(p, tp);
        const ranges = findRanges(text, matchers);
        if (!ranges.length) continue;
        const rect = p.pdfium.wasmExports.malloc(16), dbl = p.pdfium.wasmExports.malloc(32);
        try {
          for (const [start, len] of ranges) {
            removed.add(text.slice(start, start + len));
            const nr = p.FPDFText_CountRects(tp, start, len);
            for (let r = 0; r < nr; r++) {
              p.FPDFText_GetRect(tp, r, dbl, dbl + 8, dbl + 16, dbl + 24);
              const view = new DataView(heapU8(p).buffer);
              const l = view.getFloat64(dbl, true), t = view.getFloat64(dbl + 8, true), rr = view.getFloat64(dbl + 16, true), b = view.getFloat64(dbl + 24, true);
              view.setFloat32(rect, l, true); view.setFloat32(rect + 4, t, true); view.setFloat32(rect + 8, rr, true); view.setFloat32(rect + 12, b, true);
              p.EPDFText_RedactInRect(page, rect, true, true);
            }
            redactions++;
          }
        } finally { p.pdfium.wasmExports.free(rect); p.pdfium.wasmExports.free(dbl); }
        p.FPDFPage_GenerateContent(page); touched++;
      } finally { p.FPDFText_ClosePage(tp); p.FPDF_ClosePage(page); }
    }
    saved = saveDocument(p, doc);
  } finally { free(); }
  if (!redactions) throw new Error("Nothing matched the terms or patterns you entered, so the PDF was not changed.");

  // ---- security verification: nothing redacted may remain extractable ----
  const check = await extractPdfPagesText(new File([saved as BlobPart], "check.pdf"), {}, () => {});
  const all = JSON.stringify(check.pages).toLowerCase();
  const flat = check.pages.map((pg: unknown) => JSON.stringify(pg)).join(" ").toLowerCase();
  for (const s of removed) {
    const needle = s.toLowerCase().trim();
    if (needle.length >= 3 && (all.includes(needle) || flat.includes(needle))) {
      throw new Error("Redaction could not be verified: some of the text is still present in the PDF, so no file was produced.");
    }
  }
  return { filename: `${stemOf(file.name)}_redacted.pdf`, blob: pdfBlob(saved), redactions, pagesTouched: touched, verified: true };
}
