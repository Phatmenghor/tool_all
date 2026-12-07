/* Shared browser-side PDF document builder using @cantoo/pdf-lib (port of doc_common.build_pdf). */
import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { xErr } from "./xkit";

const MM = 72 / 25.4;

export interface PdfDocOptions {
  title: string;
  fromBlock?: string;
  toBlock?: string;
  toLabel?: string;
  meta?: [string, string][];
  columns?: string[];
  rows?: string[][];
  colWidths?: number[];
  totalsRows?: [string, string][];
  sections?: [string, string][];
  accent?: string;
  footer?: string;
  paper?: "A4" | "LETTER";
}

export function parseHexColor(v: string | undefined, def = "#2563EB") {
  const s = (v || def).trim();
  if (!/^#[0-9A-Fa-f]{6}$/.test(s)) throw xErr("INVALID_COLOR", "The colour must look like #2563EB.");
  const r = Number.parseInt(s.slice(1, 3), 16) / 255;
  const g = Number.parseInt(s.slice(3, 5), 16) / 255;
  const b = Number.parseInt(s.slice(5, 7), 16) / 255;
  return rgb(r, g, b);
}

/** StandardFonts.Helvetica only supports WinAnsi; replace unsupported chars safely. */
export function safeText(s: string): string {
  return String(s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/[^\x20-\x7e\u00a0-\u00ff\n]/g, "?");
}

export function wrapLines(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const out: string[] = [];
  for (const para of safeText(text).split(/\r?\n/)) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of para.split(/\s+/)) {
      const cand = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(cand, size) <= maxW) {
        line = cand;
      } else {
        if (line) out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

export async function buildPdfDoc(opts: PdfDocOptions): Promise<Uint8Array> {
  const acc = parseHexColor(opts.accent);
  const pdf = await PDFDocument.create();
  pdf.setTitle(safeText(opts.title));
  pdf.setAuthor("ShadowTools");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const [pw, ph] = opts.paper === "LETTER" ? [612, 792] : [595.28, 841.89];
  const mx = 18 * MM;
  const topY = ph - 16 * MM;
  const botY = 22 * MM;
  const W = pw - 2 * mx;

  const pages: PDFPage[] = [];
  let page = pdf.addPage([pw, ph]);
  pages.push(page);
  let y = topY;

  const ensureSpace = (needed: number) => {
    if (y - needed < botY) {
      page = pdf.addPage([pw, ph]);
      pages.push(page);
      y = topY;
    }
  };

  // Header: left = fromBlock, right = title + meta
  const fromLines = opts.fromBlock ? wrapLines(opts.fromBlock, font, 9.5, W * 0.5) : [];
  const metaItems = (opts.meta ?? []).filter(([, v]) => String(v).trim());
  const titleStr = safeText(opts.title.toUpperCase());
  const titleSize = 20;
  let yLeft = y;
  for (const ln of fromLines) {
    if (ln) page.drawText(ln, { x: mx, y: yLeft - 10, size: 9.5, font, color: rgb(0.12, 0.16, 0.22) });
    yLeft -= 13;
  }
  let yRight = y;
  const tw = bold.widthOfTextAtSize(titleStr, titleSize);
  page.drawText(titleStr, { x: mx + W - tw, y: yRight - 18, size: titleSize, font: bold, color: acc });
  yRight -= 24;
  for (const [k, v] of metaItems) {
    const line = safeText(`${k}: ${v}`);
    const w = font.widthOfTextAtSize(line, 9.5);
    page.drawText(line, { x: mx + W - w, y: yRight - 10, size: 9.5, font, color: rgb(0.3, 0.33, 0.39) });
    yRight -= 13;
  }
  y = Math.min(yLeft, yRight) - 6 * MM;
  page.drawLine({ start: { x: mx, y }, end: { x: mx + W, y }, thickness: 2, color: acc });
  y -= 6 * MM;

  if (opts.toBlock) {
    ensureSpace(32);
    page.drawText(safeText((opts.toLabel || "Bill to").toUpperCase()), { x: mx, y: y - 9, size: 8.5, font: bold, color: rgb(0.42, 0.45, 0.5) });
    y -= 13;
    for (const ln of wrapLines(opts.toBlock, font, 9.5, W)) {
      ensureSpace(14);
      if (ln) page.drawText(ln, { x: mx, y: y - 9.5, size: 9.5, font, color: rgb(0.12, 0.16, 0.22) });
      y -= 13;
    }
    y -= 4 * MM;
  }

  if (opts.columns && opts.columns.length) {
    const cols = opts.columns;
    const ratios = opts.colWidths ?? cols.map(() => 1 / cols.length);
    const colXs: number[] = [];
    let cx = mx;
    for (const r of ratios) {
      colXs.push(cx);
      cx += r * W;
    }
    const drawTableHeader = () => {
      ensureSpace(24);
      page.drawRectangle({ x: mx, y: y - 20, width: W, height: 20, color: acc });
      cols.forEach((c, i) => {
        const s = safeText(c);
        const cw = ratios[i] * W;
        const x = i > 1 ? colXs[i] + cw - 6 - bold.widthOfTextAtSize(s, 8.5) : colXs[i] + 6;
        page.drawText(s, { x: Math.max(colXs[i] + 4, x), y: y - 13, size: 8.5, font: bold, color: rgb(1, 1, 1) });
      });
      y -= 20;
    };
    drawTableHeader();
    for (let rIdx = 0; rIdx < (opts.rows ?? []).length; rIdx++) {
      const r = opts.rows![rIdx];
      const wrapped = r.map((cell, i) => wrapLines(String(cell), font, 9, ratios[i] * W - 12));
      const maxLines = Math.max(1, ...wrapped.map((w) => w.length));
      const rowH = maxLines * 12 + 8;
      if (y - rowH < botY) {
        page = pdf.addPage([pw, ph]);
        pages.push(page);
        y = topY;
        drawTableHeader();
      }
      if (rIdx % 2 === 1) page.drawRectangle({ x: mx, y: y - rowH, width: W, height: rowH, color: rgb(0.95, 0.96, 0.97) });
      wrapped.forEach((lines, i) => {
        const cw = ratios[i] * W;
        lines.forEach((ln, li) => {
          if (!ln) return;
          const x = i > 1 ? colXs[i] + cw - 6 - font.widthOfTextAtSize(ln, 9) : colXs[i] + 6;
          page.drawText(ln, { x: Math.max(colXs[i] + 4, x), y: y - 13 - li * 12, size: 9, font, color: rgb(0.12, 0.16, 0.22) });
        });
      });
      y -= rowH;
    }
    page.drawLine({ start: { x: mx, y }, end: { x: mx + W, y }, thickness: 0.6, color: rgb(0.82, 0.84, 0.86) });
    y -= 4 * MM;
  }

  if (opts.totalsRows && opts.totalsRows.length) {
    ensureSpace(opts.totalsRows.length * 16 + 10);
    const w1 = W * 0.22;
    const w2 = W * 0.2;
    const tx = mx + W - w1 - w2;
    opts.totalsRows.forEach(([k, v], i) => {
      const last = i === opts.totalsRows!.length - 1;
      if (last) {
        page.drawLine({ start: { x: tx, y }, end: { x: mx + W, y }, thickness: 1, color: acc });
        page.drawRectangle({ x: tx, y: y - 16, width: w1 + w2, height: 16, color: rgb(0.94, 0.96, 1) });
      }
      const f = last ? bold : font;
      const ks = safeText(k);
      const vs = safeText(v);
      page.drawText(ks, { x: tx + w1 - 6 - f.widthOfTextAtSize(ks, 9.5), y: y - 12, size: 9.5, font: f, color: rgb(0.12, 0.16, 0.22) });
      page.drawText(vs, { x: mx + W - 6 - f.widthOfTextAtSize(vs, 9.5), y: y - 12, size: 9.5, font: f, color: rgb(0.12, 0.16, 0.22) });
      y -= 16;
    });
    y -= 4 * MM;
  }

  for (const [h, body] of opts.sections ?? []) {
    if (!String(body).trim()) continue;
    ensureSpace(26);
    page.drawText(safeText(h.toUpperCase()), { x: mx, y: y - 9, size: 8.5, font: bold, color: rgb(0.42, 0.45, 0.5) });
    y -= 13;
    for (const ln of wrapLines(body, font, 9.5, W)) {
      ensureSpace(14);
      if (ln) page.drawText(ln, { x: mx, y: y - 9.5, size: 9.5, font, color: rgb(0.12, 0.16, 0.22) });
      y -= 13;
    }
    y -= 3 * MM;
  }

  const footer = safeText((opts.footer ?? "").slice(0, 110));
  pages.forEach((pg, idx) => {
    if (footer) pg.drawText(footer, { x: mx, y: 10 * MM, size: 8, font, color: rgb(0.61, 0.64, 0.69) });
    const pStr = `Page ${idx + 1}`;
    pg.drawText(pStr, { x: pw - mx - font.widthOfTextAtSize(pStr, 8), y: 10 * MM, size: 8, font, color: rgb(0.61, 0.64, 0.69) });
  });

  return pdf.save();
}
