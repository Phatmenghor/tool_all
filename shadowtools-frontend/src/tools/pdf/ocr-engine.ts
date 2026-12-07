/**
 * Searchable PDF via OCR, entirely in the browser: pdf.js renders each page -> tesseract.js (self-hosted worker, WASM core and
 * language data under /tesseract and /tessdata - no CDN) recognises words -> pdf-lib writes an INVISIBLE text layer
 * (text render mode 3) on top of the original page, so the visible page is untouched and the text is selectable/searchable.
 */
import { PDFDocument, PDFFont, PDFName, PDFOperator, PDFNumber, PDFString, StandardFonts, PDFHexString } from "@cantoo/pdf-lib";
import { encodePng } from "./extract-images-engine";
import { forEachPageRaster, type CanvasFactory } from "./raster-shared";
import { toGrayPlane } from "./grayscale-engine";
import { pdfBlob, stemOf } from "./pdf-shared";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export const OCR_LANGUAGES = [
  { value: "eng", label: "English" },
  { value: "khm", label: "Khmer" },
  { value: "eng+khm", label: "English + Khmer" },
];

export interface OcrAssetPaths { workerPath?: string; corePath?: string; langPath?: string }
export interface OcrOptions {
  language?: string; dpi?: number; pages?: string; password?: string; canvas?: CanvasFactory; assets?: OcrAssetPaths;
  onPage?: (info: { page: number; total: number; stage: "recognizing" | "done"; pct: number }) => void;
}
export interface OcrPageResult { page: number; words: number; text: string; confidence: number }
export interface OcrResult { filename: string; blob: Blob; pages: OcrPageResult[]; text: string; warnings: string[] }

export const BROWSER_ASSETS: OcrAssetPaths = { workerPath: "/tesseract/worker.min.js", corePath: "/tesseract/", langPath: "/tessdata/" };

const WIN_ANSI = (s: string) => { for (const ch of s) { const c = ch.codePointAt(0)!; if (c > 0xff && !"€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ".includes(ch)) return false; } return true; };

export async function ocrPdf(file: File, options: OcrOptions = {}): Promise<OcrResult> {
  const lang = options.language ?? "eng";
  if (!/^[a-z]{3}(\+[a-z]{3})*$/.test(lang)) throw new Error("Unsupported OCR language.");
  const dpi = options.dpi ?? 200;
  const { createWorker } = await import("tesseract.js");
  const assets = options.assets ?? BROWSER_ASSETS;
  let currentPage = 0, total = 1;
  const worker: Any = await createWorker(lang, 1, {
    ...(assets.workerPath ? { workerPath: assets.workerPath } : {}), ...(assets.corePath ? { corePath: assets.corePath } : {}), ...(assets.langPath ? { langPath: assets.langPath } : {}),
    gzip: true, cacheMethod: "none", workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") options.onPage?.({ page: currentPage, total, stage: "recognizing", pct: Math.round(m.progress * 100) }); },
  } as Any);
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let outDoc: PDFDocument;
    try { outDoc = await PDFDocument.load(bytes, { password: options.password, updateMetadata: false }); }
    catch (e) { throw new Error(/encrypt|password/i.test(String((e as Error).message)) ? "This PDF is password protected. Unlock it first." : "This file could not be read as a PDF."); }
    const helv = await outDoc.embedFont(StandardFonts.Helvetica);
    const pages: OcrPageResult[] = []; const warnings: string[] = [];
    let skippedGlyphs = 0;

    await forEachPageRaster(file, { dpi, pages: options.pages, password: options.password, canvas: options.canvas }, async (r, i, n) => {
      currentPage = i + 1; total = n;
      const gray = toGrayPlane(r.data, r.width, r.height);
      const png = await encodePng({ width: r.width, height: r.height, colorType: 0, bitDepth: 8, data: gray });
      const { data } = await worker.recognize(png, {}, { blocks: true });
      const page = outDoc.getPage(r.pageNumber - 1);
      const { width: pw, height: ph } = page.getSize();
      const kx = pw / r.width, ky = ph / r.height;
      let words = 0; const lineTexts: string[] = [];
      const key = page.node.newFontDictionary(helv.name, helv.ref);
      const ops: PDFOperator[] = [PDFOperator.of("q" as never)];
      for (const block of data.blocks ?? []) for (const para of block.paragraphs ?? []) for (const line of para.lines ?? []) {
        const wordsOut: string[] = [];
        for (const w of line.words ?? []) {
          const text = String(w.text ?? "").trim(); if (!text || w.confidence < 10) continue;
          wordsOut.push(text);
          if (!WIN_ANSI(text)) { skippedGlyphs += text.length; continue; }
          const bw = (w.bbox.x1 - w.bbox.x0) * kx, bh = (w.bbox.y1 - w.bbox.y0) * ky;
          if (bw <= 0 || bh <= 0) continue;
          const size = Math.max(2, bh * 0.85);
          let natural = 0; try { natural = helv.widthOfTextAtSize(text, size); } catch { continue; }
          if (!natural) continue;
          const tz = Math.max(10, Math.min(1000, (bw / natural) * 100));
          const x = w.bbox.x0 * kx, y = ph - w.bbox.y1 * ky + bh * 0.2;
          let hexText: PDFHexString; try { hexText = helv.encodeText(text) as unknown as PDFHexString; } catch { continue; }
          ops.push(
            PDFOperator.of("BT" as never), PDFOperator.of("Tr" as never, [PDFNumber.of(3)]), PDFOperator.of("Tf" as never, [key, PDFNumber.of(size)]),
            PDFOperator.of("Tz" as never, [PDFNumber.of(tz)]), PDFOperator.of("Tm" as never, [1, 0, 0, 1, x, y].map((v) => PDFNumber.of(v))),
            PDFOperator.of("Tj" as never, [hexText]), PDFOperator.of("ET" as never),
          );
          words++;
        }
        if (wordsOut.length) lineTexts.push(wordsOut.join(" "));
      }
      ops.push(PDFOperator.of("Q" as never));
      if (words) page.pushOperators(...ops);
      pages.push({ page: r.pageNumber, words, text: lineTexts.join("\n"), confidence: Math.round(data.confidence ?? 0) });
      options.onPage?.({ page: i + 1, total: n, stage: "done", pct: 100 });
    });
    if (skippedGlyphs) warnings.push(`${skippedGlyphs} non-Latin characters were recognised and included in the extracted text, but could not be added to the invisible text layer of the PDF.`);
    if (!pages.some((p) => p.words)) warnings.push("No text was recognised. Try a higher DPI or another language.");
    void PDFName; void PDFString;
    return { filename: `${stemOf(file.name)}_ocr.pdf`, blob: pdfBlob(await outDoc.save()), pages, text: pages.map((p) => p.text).join("\n\n"), warnings };
  } finally { await worker.terminate(); }
}
