/* Word (.docx), Excel (.xlsx) and PowerPoint (.pptx) to PDF in the browser.
 *  Word: docx-preview draws the pages as the browser would show them (fonts, lists, tables, pictures, Khmer),
 *        then every page is captured as an image into the PDF (text in the result is a picture, not selectable).
 *  Excel: every sheet becomes paginated tables with real, selectable text (numbers shown as in Excel,
 *        merged cells, fills, bold, alignment, column widths); wide sheets turn landscape.
 *  PowerPoint: pptx-preview draws each slide (text, shapes, tables, pictures, charts), then every slide is captured as an image page.
 * Headers / footers are drawn by docx-preview; charts, text boxes in Excel and macros are not reproduced. */
import { readXlsxSheets } from "@/tools/office/office-preview";
import { stemOf } from "./pdf-shared";
import { FONT_STACK, loadFontsFor } from "./unicode-text";
import type { GeneratedPdfOutput } from "./organize-engines";
import { runtimeT } from "@/i18n/runtime";

const MAX_PAGES = 80;
const NON_LATIN = /[^\u0000-ɏ -⁯₠-⃏]/;

// ─────────────────────────────── Word ───────────────────────────────

export async function wordToPdf(file: Blob, name: string): Promise<GeneratedPdfOutput> {
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 2));
  if (head[0] !== 0x50 || head[1] !== 0x4b) throw new Error(runtimeT("engineErrors.pdf.thisDoesNotLookLike"));

  const [{ renderAsync }, { default: html2canvas }, { jsPDF }] = await Promise.all([
    import("docx-preview"),
    import("html2canvas"),
    import("jspdf"),
  ]);

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:-20000px;top:0;width:900px;background:#fff;pointer-events:none;";
  document.body.appendChild(host);
  try {
    try {
      await renderAsync(buf, host, undefined, {
        inWrapper: false,
        breakPages: true,
        ignoreLastRenderedPageBreak: false,
        renderHeaders: true,
        renderFooters: true,
        renderFootnotes: true,
      });
    } catch {
      throw new Error(runtimeT("engineErrors.pdf.thisWordFileCouldNot"));
    }
    // any language: add the bundled fonts behind each font the document names, then wait for them
    host.querySelectorAll<HTMLElement>("*").forEach((el) => {
      if (el.style.fontFamily) el.style.fontFamily = `${el.style.fontFamily}, ${FONT_STACK}`;
    });
    host.style.fontFamily = FONT_STACK;
    await loadFontsFor(host.textContent ?? "");
    const pages = Array.from(host.querySelectorAll<HTMLElement>("section.docx"));
    if (!pages.length) throw new Error(runtimeT("engineErrors.pdf.thisWordFileHasNo"));
    if (pages.length > MAX_PAGES) throw new Error(runtimeT("engineErrors.pdf.thisDocumentHasPagesThe", { pages: pages.length, MAX_PAGES }));
    if (document.fonts?.ready) await document.fonts.ready;

    let pdf: InstanceType<typeof jsPDF> | undefined;
    for (const page of pages) {
      const canvas = await html2canvas(page, { scale: 2, backgroundColor: "#ffffff", logging: false });
      const w = page.offsetWidth * 0.75;
      const h = page.offsetHeight * 0.75;
      if (!pdf) pdf = new jsPDF({ unit: "pt", format: [w, h], orientation: w > h ? "landscape" : "portrait", compress: true });
      else pdf.addPage([w, h], w > h ? "landscape" : "portrait");
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, w, h, undefined, "FAST");
    }
    const blob = pdf!.output("blob");
    return {
      filename: `${stemOf(name)}.pdf`,
      blob: new Blob([blob], { type: "application/pdf" }),
      pageCount: pages.length,
      summary: `${pages.length} ${pages.length === 1 ? "page" : "pages"}`,
    };
  } finally {
    host.remove();
  }
}

// ─────────────────────────────── PowerPoint ───────────────────────────────

const SLIDE_PX = 1280; // render width; the slide height follows the deck's own shape

export async function pptxToPdf(file: Blob, name: string): Promise<GeneratedPdfOutput> {
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 2));
  if (head[0] !== 0x50 || head[1] !== 0x4b) throw new Error(runtimeT("engineErrors.pdf.thisDoesNotLookLike2"));

  const [{ init }, { default: html2canvas }, { jsPDF }] = await Promise.all([
    import("pptx-preview"),
    import("html2canvas"),
    import("jspdf"),
  ]);

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${SLIDE_PX}px;background:#fff;pointer-events:none;`;
  document.body.appendChild(host);
  let previewer: { destroy?: () => void } | undefined;
  try {
    // the deck's own slide shape decides the height (16:9 unless the file says otherwise)
    const ratio = await slideRatio(buf);
    const viewer = init(host, { width: SLIDE_PX, height: Math.round(SLIDE_PX * ratio), mode: "list" });
    previewer = viewer;
    try {
      await viewer.preview(buf);
    } catch {
      throw new Error(runtimeT("engineErrors.pdf.thisPowerpointFileCouldNot"));
    }
    host.querySelectorAll<HTMLElement>("*").forEach((el) => {
      if (el.style.fontFamily) el.style.fontFamily = `${el.style.fontFamily}, ${FONT_STACK}`;
    });
    await loadFontsFor(host.textContent ?? "");
    if (document.fonts?.ready) await document.fonts.ready;
    const slides = Array.from(host.querySelectorAll<HTMLElement>(".pptx-preview-slide-wrapper"));
    if (!slides.length) throw new Error(runtimeT("engineErrors.pdf.thisPresentationHasNoSlides"));
    if (slides.length > MAX_PAGES)
      throw new Error(runtimeT("engineErrors.pdf.thisPresentationHasSlidesThe", { slides: slides.length, MAX_PAGES }));
    // charts draw after the first frame
    await new Promise((r) => setTimeout(r, 400));

    let pdf: InstanceType<typeof jsPDF> | undefined;
    for (const slide of slides) {
      const canvas = await html2canvas(slide, { scale: 2, backgroundColor: "#ffffff", logging: false });
      const w = slide.offsetWidth * 0.75;
      const h = slide.offsetHeight * 0.75;
      if (!pdf) pdf = new jsPDF({ unit: "pt", format: [w, h], orientation: w > h ? "landscape" : "portrait", compress: true });
      else pdf.addPage([w, h], w > h ? "landscape" : "portrait");
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, w, h, undefined, "FAST");
    }
    const blob = pdf!.output("blob");
    return {
      filename: `${stemOf(name)}.pdf`,
      blob: new Blob([blob], { type: "application/pdf" }),
      pageCount: slides.length,
      summary: `${slides.length} ${slides.length === 1 ? "slide" : "slides"}`,
    };
  } finally {
    previewer?.destroy?.(); // charts stay alive in memory until the previewer is destroyed
    host.remove();
  }
}

export interface PptxImageOptions {
  format: "png" | "jpg";
  dpi: number;
  firstSlide: number;
  lastSlide: number; // 0 = to the end
}

export interface PptxSlideImage {
  /** 1-based slide number in the presentation */
  number: number;
  blob: Blob;
}

const PPTX_MAX_SLIDES = 500;
const PPTX_MAX_PER_JOB = 100;
const PPTX_MAX_EDGE_PX = 6000;

/** Draw the chosen slides of a .pptx in the browser and return one picture per slide. */
export async function pptxToImages(buf: ArrayBuffer, opt: PptxImageOptions): Promise<{ total: number; images: PptxSlideImage[] }> {
  const [{ init }, { default: html2canvas }] = await Promise.all([import("pptx-preview"), import("html2canvas")]);

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${SLIDE_PX}px;background:#fff;pointer-events:none;`;
  document.body.appendChild(host);
  let viewer: ReturnType<typeof init> | undefined;
  try {
    // the deck's own slide shape decides the height (16:9 unless the file says otherwise)
    const size = await slideSize(buf);
    viewer = init(host, { width: SLIDE_PX, height: Math.round(SLIDE_PX * size.ratio), mode: "list" });
    try {
      await viewer.preview(buf);
    } catch {
      throw new Error(runtimeT("engineErrors.pdf.thisPowerpointFileCouldNot"));
    }
    host.querySelectorAll<HTMLElement>("*").forEach((el) => {
      if (el.style.fontFamily) el.style.fontFamily = `${el.style.fontFamily}, ${FONT_STACK}`;
    });
    await loadFontsFor(host.textContent ?? "");
    if (document.fonts?.ready) await document.fonts.ready;

    const slides = Array.from(host.querySelectorAll<HTMLElement>(".pptx-preview-slide-wrapper"));
    const total = slides.length;
    if (!total) throw new Error(runtimeT("engineErrors.pdf.thisPresentationHasNoSlides"));
    if (total > PPTX_MAX_SLIDES) throw new Error(runtimeT("engineErrors.pdf.thisPresentationHasMoreThan", { PPTX_MAX_SLIDES }));

    // the slide range, checked against the per-run cap
    const first = Math.max(1, opt.firstSlide);
    const last = Math.min(opt.lastSlide || total, total);
    if (first > last) throw new Error(runtimeT("engineErrors.pdf.thisPresentationHasSlidesThe2", { total }));
    if (last - first + 1 > PPTX_MAX_PER_JOB) throw new Error(runtimeT("engineErrors.pdf.convertAtMostSlidesAt", { PPTX_MAX_PER_JOB }));

    // dpi is pixels per inch of the real slide; the slide is drawn SLIDE_PX wide
    const widthPx = size.inches * opt.dpi;
    if (widthPx > PPTX_MAX_EDGE_PX || widthPx * size.ratio > PPTX_MAX_EDGE_PX)
      throw new Error(runtimeT("engineErrors.pdf.theseSlidesAreTooLarge"));
    const scale = widthPx / SLIDE_PX;

    // charts draw after the first frame
    await new Promise((r) => setTimeout(r, 400));

    const mime = opt.format === "jpg" ? "image/jpeg" : "image/png";
    const images: PptxSlideImage[] = [];
    for (let n = first; n <= last; n++) {
      const canvas = await html2canvas(slides[n - 1], { scale, backgroundColor: "#ffffff", logging: false });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.88));
      canvas.width = canvas.height = 0; // release the bitmap
      if (!blob) throw new Error(runtimeT("engineErrors.pdf.aSlideCouldNotBe"));
      images.push({ number: n, blob });
    }
    return { total, images };
  } finally {
    viewer?.destroy(); // charts stay alive in memory until the previewer is destroyed
    host.remove();
  }
}

/** Slide width in inches and height / width, read from the file (defaults to 13.33 in, 16:9). */
async function slideSize(buf: ArrayBuffer): Promise<{ inches: number; ratio: number }> {
  try {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(buf);
    const xml = await zip.file("ppt/presentation.xml")?.async("string");
    const m = xml?.match(/<p:sldSz[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/);
    if (m && Number(m[1]) > 0) return { inches: Number(m[1]) / 914400, ratio: Number(m[2]) / Number(m[1]) };
  } catch {
    /* fall through */
  }
  return { inches: 13.333, ratio: 9 / 16 };
}

/** height / width of the slides, read from the file (defaults to 16:9). */
async function slideRatio(buf: ArrayBuffer): Promise<number> {
  try {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(buf);
    const xml = await zip.file("ppt/presentation.xml")?.async("string");
    const m = xml?.match(/<p:sldSz[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/);
    if (m && Number(m[1]) > 0) return Number(m[2]) / Number(m[1]);
  } catch {
    /* fall through */
  }
  return 9 / 16;
}

// ─────────────────────────────── Excel ───────────────────────────────

const hexRgb = (hex?: string): [number, number, number] | undefined => {
  const m = hex?.match(/^#?([0-9a-f]{6})$/i);
  return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : undefined;
};

/** Draws text the PDF fonts cannot (Khmer, CJK, Arabic…) as a small picture. */
function textImage(text: string, fontPx: number, bold: boolean, colour: string, maxW: number): { url: string; w: number; h: number } {
  const scale = 3;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const font = `${bold ? "bold " : ""}${fontPx * scale}px ${FONT_STACK}`;
  ctx.font = font;
  const w = Math.min(Math.ceil(ctx.measureText(text).width) + 2, Math.ceil(maxW * scale));
  c.width = Math.max(w, 2);
  c.height = Math.ceil(fontPx * scale * 1.6);
  const g = c.getContext("2d")!;
  g.font = font;
  g.fillStyle = colour;
  g.textBaseline = "middle";
  g.fillText(text, 1, c.height / 2);
  return { url: c.toDataURL("image/png"), w: c.width / scale, h: c.height / scale };
}

export async function excelToPdf(file: Blob, name: string): Promise<GeneratedPdfOutput> {
  const buf = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) throw new Error(runtimeT("engineErrors.pdf.thisDoesNotLookLike3"));
  let sheets;
  try {
    sheets = await readXlsxSheets(file, 5000, 40);
  } catch {
    throw new Error(runtimeT("engineErrors.pdf.thisExcelFileCouldNot"));
  }
  if (!sheets.length) throw new Error(runtimeT("engineErrors.pdf.thisWorkbookHasNoSheets"));

  await loadFontsFor(sheets.map((sh) => sh.name + " " + sh.rows.map((r) => r.join(" ")).join(" ")).join(" "));
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  let pdf: InstanceType<typeof jsPDF> | undefined;
  const notes: string[] = [];

  for (const sh of sheets) {
    const cols = sh.colWidths.length ? sh.colWidths : (sh.rows[0] ?? []).map(() => 80);
    const totalPt = cols.reduce((a, b) => a + b, 0) * 0.75;
    const landscape = totalPt > 480;
    if (!pdf) pdf = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "pt", format: "a4", compress: true });
    else pdf.addPage("a4", landscape ? "landscape" : "portrait");
    const M = 30;
    const usable = pdf.internal.pageSize.getWidth() - M * 2;
    const shrink = totalPt > usable ? usable / totalPt : 1;
    const fontSize = Math.max(5, Math.min(9, 9 * Math.max(shrink, 0.6)));

    pdf.setFontSize(11);
    pdf.setFont("helvetica", "bold");
    if (NON_LATIN.test(sh.name)) {
      const im = textImage(sh.name, 11, true, "#000000", usable);
      pdf.addImage(im.url, "PNG", M, 14, im.w, im.h);
    } else pdf.text(sh.name, M, 28);

    // merged cells: the first cell spans, the covered ones are dropped
    const covered = new Set<string>();
    const spans = new Map<string, { r: number; c: number }>();
    for (const m of sh.merges) {
      spans.set(`${m.row},${m.col}`, { r: m.rowSpan, c: m.colSpan });
      for (let r = 0; r < m.rowSpan; r++) for (let c = 0; c < m.colSpan; c++) if (r || c) covered.add(`${m.row + r},${m.col + c}`);
    }
    const body = sh.cells.map((row, ri) => {
      const out: unknown[] = [];
      row.forEach((cell, ci) => {
        if (covered.has(`${ri},${ci}`)) return;
        const sp = spans.get(`${ri},${ci}`);
        const fill = hexRgb(cell.bg);
        const colour = hexRgb(cell.color);
        out.push({
          content: NON_LATIN.test(cell.text) ? "" : cell.text,
          colSpan: sp?.c,
          rowSpan: sp?.r,
          _raw: NON_LATIN.test(cell.text) ? cell.text : "",
          styles: {
            fontStyle: cell.bold && cell.italic ? "bolditalic" : cell.bold ? "bold" : cell.italic ? "italic" : "normal",
            halign: cell.align ?? (cell.numeric ? "right" : "left"),
            ...(fill ? { fillColor: fill } : {}),
            ...(colour ? { textColor: colour } : {}),
            overflow: cell.wrap ? "linebreak" : "ellipsize",
          },
        });
      });
      return out;
    });

    const colStyles: Record<number, { cellWidth: number }> = {};
    cols.forEach((w, i) => (colStyles[i] = { cellWidth: Math.max(18, w * 0.75 * shrink) }));

    autoTable(pdf, {
      body: body as never,
      startY: 38,
      theme: "grid",
      margin: { left: M, right: M, top: 30, bottom: 30 },
      tableWidth: "wrap",
      styles: {
        fontSize,
        cellPadding: 2,
        lineColor: [210, 210, 210],
        lineWidth: 0.4,
        textColor: [20, 20, 20],
        overflow: "ellipsize",
        minCellHeight: fontSize + 5,
      },
      columnStyles: colStyles,
      didDrawCell: (d) => {
        const raw = (d.cell.raw as { _raw?: string } | null)?._raw;
        if (!raw || !pdf) return;
        const bold = d.cell.styles.fontStyle === "bold";
        const im = textImage(raw, fontSize, bold, "#141414", d.cell.width - 4);
        const x = d.cell.styles.halign === "right" ? d.cell.x + d.cell.width - im.w - 2 : d.cell.x + 2;
        pdf.addImage(im.url, "PNG", x, d.cell.y + (d.cell.height - Math.min(im.h, d.cell.height)) / 2, im.w, Math.min(im.h, d.cell.height));
      },
    });
    if (sh.truncatedRows || sh.truncatedCols) notes.push(`${sh.name}: showing the first ${sh.rows.length} rows and ${cols.length} columns`);
  }

  const pageCount = pdf!.getNumberOfPages();
  return {
    filename: `${stemOf(name)}.pdf`,
    blob: new Blob([pdf!.output("blob")], { type: "application/pdf" }),
    pageCount,
    summary:
      notes.join("; ") ||
      `${sheets.length} ${sheets.length === 1 ? "sheet" : "sheets"} · ${pageCount} ${pageCount === 1 ? "page" : "pages"}`,
  };
}
