/* Small text-drawing kit shared by the Office-to-PDF converters: standard fonts for Latin text, a crisp picture of the text for everything else
 * (Khmer, CJK, ... which the built-in PDF fonts cannot show), word wrapping and a page cursor. */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "@cantoo/pdf-lib";

export interface Tok { text: string; size: number; bold: boolean; italic: boolean; color: string; underline?: boolean; w: number }
export interface TextLine { toks: Tok[]; w: number; h: number }

export const isLatin = (s: string) => /^[\x20-\x7e\xa0-\xff]*$/.test(s);
export const hexColor = (hex: string) => {
  const h = (hex || "000000").replace("#", "").padEnd(6, "0");
  return rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
};

let ctx2d: CanvasRenderingContext2D | null | undefined;
function measureCanvas() {
  if (ctx2d === undefined) {
    try { ctx2d = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null; } catch { ctx2d = null; }
  }
  return ctx2d;
}

export class RichPdf {
  doc!: PDFDocument;
  fonts!: Record<string, PDFFont>;
  private pendingImages: Promise<unknown>[] = [];

  static async create(): Promise<RichPdf> {
    const r = new RichPdf();
    r.doc = await PDFDocument.create();
    r.fonts = {
      r: await r.doc.embedFont(StandardFonts.Helvetica), b: await r.doc.embedFont(StandardFonts.HelveticaBold),
      i: await r.doc.embedFont(StandardFonts.HelveticaOblique), bi: await r.doc.embedFont(StandardFonts.HelveticaBoldOblique),
    };
    return r;
  }

  private key(t: { bold: boolean; italic: boolean }) { return t.bold ? (t.italic ? "bi" : "b") : t.italic ? "i" : "r"; }

  width(text: string, size: number, bold: boolean, italic: boolean): number {
    if (isLatin(text)) return this.fonts[this.key({ bold, italic })].widthOfTextAtSize(text, size);
    const c = measureCanvas();
    if (!c) return text.length * size * 0.6;
    c.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${size}px sans-serif`;
    return c.measureText(text).width;
  }

  /** Breaks styled words into lines no wider than maxW. */
  wrap(toks: Omit<Tok, "w">[], maxW: number): TextLine[] {
    const lines: TextLine[] = [];
    let cur: TextLine = { toks: [], w: 0, h: 0 };
    for (const t of toks) {
      for (const word of t.text.split(/(?<=\s)/)) {
        if (!word) continue;
        const tok: Tok = { ...t, text: word, w: this.width(word, t.size, t.bold, t.italic) };
        if (cur.w + tok.w > maxW && cur.toks.length) { lines.push(cur); cur = { toks: [], w: 0, h: 0 }; }
        cur.toks.push(tok); cur.w += tok.w; cur.h = Math.max(cur.h, t.size * 1.25);
      }
    }
    if (cur.toks.length) lines.push(cur);
    return lines;
  }

  /** Draws one line whose top is at `top` (distance from the page top). */
  drawLine(page: PDFPage, pageH: number, line: TextLine, x: number, top: number) {
    const base = pageH - (top + line.h * 0.8);
    for (const t of line.toks) {
      if (t.text.trim()) {
        if (isLatin(t.text)) {
          page.drawText(t.text, { x, y: base, size: t.size, font: this.fonts[this.key(t)], color: hexColor(t.color) });
          if (t.underline) page.drawLine({ start: { x, y: base - 1.5 }, end: { x: x + t.w, y: base - 1.5 }, thickness: 0.6, color: hexColor(t.color) });
        } else this.drawWide(page, t, x, base);
      }
      x += t.w;
    }
  }

  private drawWide(page: PDFPage, t: Tok, x: number, baseY: number) {
    if (typeof document === "undefined") return;
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    if (!g) return;
    const k = 3;
    c.width = Math.ceil(Math.max(1, t.w) * k); c.height = Math.ceil(t.size * 1.6 * k);
    g.font = `${t.italic ? "italic " : ""}${t.bold ? "bold " : ""}${t.size * k}px sans-serif`;
    g.fillStyle = `#${t.color}`;
    g.fillText(t.text, 0, t.size * 1.2 * k);
    const bytes = Uint8Array.from(atob(c.toDataURL("image/png").split(",")[1]), (ch) => ch.charCodeAt(0));
    this.pendingImages.push(this.doc.embedPng(bytes).then((img) => page.drawImage(img, { x, y: baseY - t.size * 0.4, width: c.width / k, height: c.height / k })));
  }

  /** Embeds a PNG / JPEG (other web formats are redrawn through a canvas). */
  async embedImage(blob: Blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    try {
      if (blob.type === "image/png") return await this.doc.embedPng(bytes);
      if (blob.type === "image/jpeg") return await this.doc.embedJpg(bytes);
      if (typeof createImageBitmap !== "undefined") {
        const bmp = await createImageBitmap(blob);
        const c = document.createElement("canvas");
        c.width = bmp.width; c.height = bmp.height;
        c.getContext("2d")!.drawImage(bmp, 0, 0);
        return await this.doc.embedPng(Uint8Array.from(atob(c.toDataURL("image/png").split(",")[1]), (ch) => ch.charCodeAt(0)));
      }
    } catch { /* unreadable picture: skipped */ }
    return null;
  }

  async finish(): Promise<Uint8Array> {
    await Promise.all(this.pendingImages);
    return this.doc.save();
  }
}
