/* PowerPoint (.pptx) to PDF in the browser.
 * Draws each slide at its own size: background colour, shapes (rectangles, rounded boxes, ellipses), text (wrapped, bold / italic / colour / size / alignment / bullets),
 * pictures and simple tables. Charts, SmartArt, gradients, shadows and animations are not drawn, so for those use the original in PowerPoint. */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "@cantoo/pdf-lib";
import JSZip from "jszip";
import { decodeXml, readPicture, readRels, slideOrder } from "@/tools/office/office-preview";
import { pdfBlob, stemOf } from "./pdf-shared";
import type { GeneratedPdfOutput } from "./organize-engines";

const EMU = 12700; // EMU per point

type Rect = { x: number; y: number; w: number; h: number };
const kids = (el: Element | null | undefined, name: string): Element[] => (el ? Array.from(el.children).filter((c) => c.localName === name) : []);
const kid = (el: Element | null | undefined, name: string): Element | undefined => kids(el, name)[0];
const deep = (el: Element | null | undefined, name: string): Element | undefined => (el ? el.getElementsByTagNameNS("*", name)[0] : undefined);
const num = (v: string | null | undefined, d = 0) => (v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : d);

function parseXml(xml: string): Document {
  return new DOMParser().parseFromString(xml, "application/xml");
}

type Theme = Record<string, string>;
function readTheme(xml: string | null): Theme {
  const t: Theme = { dk1: "000000", lt1: "FFFFFF", dk2: "44546A", lt2: "E7E6E6", accent1: "4472C4", accent2: "ED7D31", accent3: "A5A5A5", accent4: "FFC000", accent5: "5B9BD5", accent6: "70AD47", hlink: "0563C1" };
  if (!xml) return t;
  const scheme = deep(parseXml(xml).documentElement, "clrScheme");
  for (const c of Array.from(scheme?.children ?? [])) {
    const v = kid(c, "srgbClr")?.getAttribute("val") ?? kid(c, "sysClr")?.getAttribute("lastClr");
    if (v) t[c.localName] = v;
  }
  return t;
}
const SCHEME_ALIAS: Record<string, string> = { tx1: "dk1", bg1: "lt1", tx2: "dk2", bg2: "lt2" };

function hexRgb(hex: string) {
  const h = hex.replace("#", "");
  return rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
}
/** Colour inside a fill-like element (solidFill / a:ln / rPr), or undefined for none / not solid. */
function colorOf(el: Element | null | undefined, theme: Theme): string | undefined {
  const fill = el?.localName === "solidFill" ? el : kid(el, "solidFill");
  if (!fill) return undefined;
  const c = fill.firstElementChild;
  if (!c) return undefined;
  if (c.localName === "srgbClr") return c.getAttribute("val") ?? undefined;
  if (c.localName === "schemeClr") {
    const n = c.getAttribute("val") ?? "";
    let base = theme[SCHEME_ALIAS[n] ?? n];
    const mod = kid(c, "lumMod")?.getAttribute("val"), off = kid(c, "lumOff")?.getAttribute("val");
    if (base && (mod || off)) {
      const f = (mod ? Number(mod) : 100000) / 100000, o = (off ? Number(off) : 0) / 100000;
      const ch = [0, 2, 4].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(base!.slice(i, i + 2), 16) * f + 255 * o))));
      base = ch.map((v) => v.toString(16).padStart(2, "0")).join("");
    }
    return base;
  }
  if (c.localName === "sysClr") return c.getAttribute("lastClr") ?? "000000";
  if (c.localName === "prstClr") return c.getAttribute("val") === "white" ? "FFFFFF" : "000000";
  return undefined;
}

interface Ctx {
  doc: PDFDocument;
  fonts: Record<string, PDFFont>;
  zip: JSZip;
  theme: Theme;
  slideRels: Map<string, string>;
  /** Placeholder rectangles inherited from the layout and master, keyed "type|idx". */
  inherited: Map<string, Rect>;
  page: PDFPage;
  H: number;
  scale: number;
}

function fontKey(bold: boolean, italic: boolean) {
  return bold ? (italic ? "bi" : "b") : italic ? "i" : "r";
}
const latin = (s: string) => /^[\x20-\x7e\xa0-\xff]*$/.test(s);

let measureCtx: CanvasRenderingContext2D | null | undefined;
function canvasCtx() {
  if (measureCtx === undefined) {
    try { measureCtx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null; } catch { measureCtx = null; }
  }
  return measureCtx;
}
function wideWidth(text: string, size: number, bold: boolean, italic: boolean): number {
  const c = canvasCtx();
  if (!c) return text.length * size * 0.6;
  c.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${size}px sans-serif`;
  return c.measureText(text).width;
}

interface Tok { text: string; size: number; bold: boolean; italic: boolean; color: string; w: number }
interface Line { toks: Tok[]; w: number; h: number; align: string; indent: number }

function wordWidth(ctx: Ctx, t: Omit<Tok, "w">): number {
  return latin(t.text) ? ctx.fonts[fontKey(t.bold, t.italic)].widthOfTextAtSize(t.text, t.size) : wideWidth(t.text, t.size, t.bold, t.italic);
}

function xfrmOf(sp: Element | undefined): Rect | null {
  const x = deep(kid(sp, "spPr") ?? sp, "xfrm") ?? kid(sp, "xfrm");
  const off = kid(x, "off"), ext = kid(x, "ext");
  if (!off || !ext) return null;
  return { x: num(off.getAttribute("x")) / EMU, y: num(off.getAttribute("y")) / EMU, w: num(ext.getAttribute("cx")) / EMU, h: num(ext.getAttribute("cy")) / EMU };
}

/** Lays out the paragraphs of a txBody into lines inside a box of width w. */
function layoutText(ctx: Ctx, tx: Element, w: number, defaultSize: number, defaultColor: string): { lines: Line[]; height: number } {
  const lines: Line[] = [];
  let height = 0;
  const fontScale = num(deep(kid(tx, "bodyPr"), "normAutofit")?.getAttribute("fontScale"), 100000) / 100000;
  for (const p of kids(tx, "p")) {
    const pPr = kid(p, "pPr");
    const algn = pPr?.getAttribute("algn") ?? "l";
    const marL = num(pPr?.getAttribute("marL")) / EMU;
    const bu = kid(pPr, "buChar")?.getAttribute("char");
    const endSz = num(kid(p, "endParaRPr")?.getAttribute("sz"), 0) / 100;
    const toks: Tok[] = [];
    if (bu) toks.push({ text: "• ", size: defaultSize * fontScale, bold: false, italic: false, color: defaultColor, w: 0 });
    for (const r of kids(p, "r").concat(kids(p, "fld"))) {
      const rPr = kid(r, "rPr");
      const text = decodeXml(kid(r, "t")?.textContent ?? "");
      const size = (num(rPr?.getAttribute("sz"), 0) / 100 || endSz || defaultSize) * fontScale;
      const color = colorOf(rPr, ctx.theme) ?? defaultColor;
      for (const word of text.split(/(?<=\s)/)) toks.push({ text: word, size, bold: rPr?.getAttribute("b") === "1", italic: rPr?.getAttribute("i") === "1", color, w: 0 });
    }
    const para: Line[] = [];
    let cur: Line = { toks: [], w: 0, h: 0, align: algn, indent: marL };
    const avail = Math.max(10, w - marL);
    for (const t of toks) {
      t.w = wordWidth(ctx, t);
      if (cur.w + t.w > avail && cur.toks.length) { para.push(cur); cur = { toks: [], w: 0, h: 0, align: algn, indent: marL }; }
      cur.toks.push(t); cur.w += t.w; cur.h = Math.max(cur.h, t.size * 1.2);
    }
    if (!cur.toks.length) cur.h = (endSz || defaultSize) * fontScale * 1.2;
    para.push(cur);
    for (const l of para) { lines.push(l); height += l.h; }
    height += defaultSize * 0.15;
  }
  return { lines, height };
}

function drawLines(ctx: Ctx, lines: Line[], box: Rect, anchor: string, totalH: number) {
  const { page, H } = ctx;
  let y = box.y + (anchor === "ctr" ? Math.max(0, (box.h - totalH) / 2) : anchor === "b" ? Math.max(0, box.h - totalH) : 0);
  for (const l of lines) {
    const textW = l.w;
    let x = box.x + l.indent + (l.align === "ctr" ? Math.max(0, (box.w - l.indent - textW) / 2) : l.align === "r" ? Math.max(0, box.w - l.indent - textW) : 0);
    const base = H - (y + l.h * 0.82);
    for (const t of l.toks) {
      const col = hexRgb(t.color);
      if (t.text.trim()) {
        if (latin(t.text)) page.drawText(t.text, { x, y: base, size: t.size, font: ctx.fonts[fontKey(t.bold, t.italic)], color: col });
        else drawWide(ctx, t, x, base);
      }
      x += t.w;
    }
    y += l.h;
  }
}

/** Characters outside WinAnsi (Khmer, CJK, ...) are drawn as a crisp picture of the text, because the standard PDF fonts cannot show them. */
function drawWide(ctx: Ctx, t: Tok, x: number, baseY: number) {
  const c = typeof document !== "undefined" ? document.createElement("canvas") : null;
  const g = c?.getContext("2d");
  if (!c || !g) return;
  const k = 3;
  c.width = Math.ceil(Math.max(1, t.w) * k); c.height = Math.ceil(t.size * 1.6 * k);
  g.font = `${t.italic ? "italic " : ""}${t.bold ? "bold " : ""}${t.size * k}px sans-serif`;
  g.fillStyle = `#${t.color}`; g.textBaseline = "alphabetic";
  g.fillText(t.text, 0, t.size * 1.2 * k);
  const bytes = Uint8Array.from(atob(c.toDataURL("image/png").split(",")[1]), (ch) => ch.charCodeAt(0));
  pending.push(ctx.doc.embedPng(bytes).then((img) => ctx.page.drawImage(img, { x, y: baseY - t.size * 0.4, width: c.width / k, height: c.height / k })));
}
let pending: Promise<unknown>[] = [];

function drawBox(ctx: Ctx, r: Rect, fill?: string, line?: { color: string; w: number }, prst = "rect") {
  const { page, H } = ctx;
  const y = H - r.y - r.h;
  if (prst === "ellipse") {
    page.drawEllipse({ x: r.x + r.w / 2, y: y + r.h / 2, xScale: r.w / 2, yScale: r.h / 2, color: fill ? hexRgb(fill) : undefined, borderColor: line ? hexRgb(line.color) : undefined, borderWidth: line?.w });
  } else {
    page.drawRectangle({ x: r.x, y, width: r.w, height: r.h, color: fill ? hexRgb(fill) : undefined, borderColor: line ? hexRgb(line.color) : undefined, borderWidth: line?.w });
  }
}

type Tf = { ox: number; oy: number; sx: number; sy: number };
const apply = (r: Rect, t: Tf): Rect => ({ x: t.ox + r.x * t.sx, y: t.oy + r.y * t.sy, w: r.w * t.sx, h: r.h * t.sy });

async function drawShapes(ctx: Ctx, tree: Element, t: Tf) {
  for (const el of Array.from(tree.children)) {
    if (el.localName === "grpSp") {
      const x = kid(kid(el, "grpSpPr"), "xfrm");
      const off = kid(x, "off"), ext = kid(x, "ext"), cho = kid(x, "chOff"), che = kid(x, "chExt");
      if (off && ext && cho && che) {
        const cw = num(che.getAttribute("cx")) / EMU || 1, ch = num(che.getAttribute("cy")) / EMU || 1;
        const g = apply({ x: num(off.getAttribute("x")) / EMU, y: num(off.getAttribute("y")) / EMU, w: num(ext.getAttribute("cx")) / EMU, h: num(ext.getAttribute("cy")) / EMU }, t);
        const sx = g.w / cw, sy = g.h / ch;
        await drawShapes(ctx, el, { ox: g.x - (num(cho.getAttribute("x")) / EMU) * sx, oy: g.y - (num(cho.getAttribute("y")) / EMU) * sy, sx, sy });
      } else await drawShapes(ctx, el, t);
    } else if (el.localName === "sp") await drawSp(ctx, el, t);
    else if (el.localName === "pic") await drawPic(ctx, el, t);
    else if (el.localName === "graphicFrame") await drawTable(ctx, el, t);
  }
}

async function drawSp(ctx: Ctx, sp: Element, t: Tf) {
  const ph = deep(kid(sp, "nvSpPr"), "ph");
  const phKey = ph ? `${ph.getAttribute("type") ?? "body"}|${ph.getAttribute("idx") ?? "0"}` : null;
  const raw = xfrmOf(sp) ?? (phKey ? ctx.inherited.get(phKey) ?? ctx.inherited.get(`${ph!.getAttribute("type") ?? "body"}|0`) ?? null : null);
  if (!raw) return;
  const r = apply(raw, t);
  const spPr = kid(sp, "spPr");
  const prst = kid(spPr, "prstGeom")?.getAttribute("prst") ?? "rect";
  const fill = colorOf(spPr, ctx.theme);
  const ln = kid(spPr, "ln");
  const lc = ln && !kid(ln, "noFill") ? colorOf(ln, ctx.theme) : undefined;
  if (fill || lc) drawBox(ctx, r, fill, lc ? { color: lc, w: Math.max(0.5, num(ln?.getAttribute("w"), 12700) / EMU) } : undefined, prst === "ellipse" ? "ellipse" : "rect");
  const tx = kid(sp, "txBody");
  if (!tx || !tx.textContent?.trim()) return;
  const body = kid(tx, "bodyPr");
  const insL = num(body?.getAttribute("lIns"), 91440) / EMU, insR = num(body?.getAttribute("rIns"), 91440) / EMU, insT = num(body?.getAttribute("tIns"), 45720) / EMU, insB = num(body?.getAttribute("bIns"), 45720) / EMU;
  const type = ph?.getAttribute("type");
  const size = type === "title" || type === "ctrTitle" ? 32 : type === "subTitle" ? 20 : 18;
  const textColor = fill ? (lum(fill) < 0.4 ? "FFFFFF" : "000000") : ctx.theme.dk1;
  const inner: Rect = { x: r.x + insL, y: r.y + insT, w: Math.max(10, r.w - insL - insR), h: Math.max(10, r.h - insT - insB) };
  const { lines, height } = layoutText(ctx, tx, inner.w, size * ctx.scale, textColor);
  drawLines(ctx, lines, inner, body?.getAttribute("anchor") ?? (type === "title" || type === "ctrTitle" ? "ctr" : "t"), height);
}
const lum = (hex: string) => (0.299 * parseInt(hex.slice(0, 2), 16) + 0.587 * parseInt(hex.slice(2, 4), 16) + 0.114 * parseInt(hex.slice(4, 6), 16)) / 255;

async function drawPic(ctx: Ctx, pic: Element, t: Tf) {
  const raw = xfrmOf(pic);
  const id = deep(kid(pic, "blipFill"), "blip")?.getAttribute("r:embed") ?? deep(kid(pic, "blipFill"), "blip")?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "embed");
  if (!raw || !id) return;
  const blob = await readPicture(ctx.zip, ctx.slideRels.get(id));
  if (!blob) return;
  const r = apply(raw, t);
  let bytes = new Uint8Array(await blob.arrayBuffer());
  let img;
  try {
    img = blob.type === "image/png" ? await ctx.doc.embedPng(bytes) : blob.type === "image/jpeg" ? await ctx.doc.embedJpg(bytes) : null;
    if (!img && typeof createImageBitmap !== "undefined") {
      const bmp = await createImageBitmap(blob);
      const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
      c.getContext("2d")!.drawImage(bmp, 0, 0);
      bytes = Uint8Array.from(atob(c.toDataURL("image/png").split(",")[1]), (ch) => ch.charCodeAt(0));
      img = await ctx.doc.embedPng(bytes);
    }
  } catch { return; }
  if (img) ctx.page.drawImage(img, { x: r.x, y: ctx.H - r.y - r.h, width: r.w, height: r.h });
}

async function drawTable(ctx: Ctx, gf: Element, t: Tf) {
  const tbl = deep(gf, "tbl");
  const raw = xfrmOf(gf) ?? (() => { const x = kid(gf, "xfrm"); const o = kid(x, "off"), e = kid(x, "ext"); return o && e ? { x: num(o.getAttribute("x")) / EMU, y: num(o.getAttribute("y")) / EMU, w: num(e.getAttribute("cx")) / EMU, h: num(e.getAttribute("cy")) / EMU } : null; })();
  if (!tbl || !raw) return;
  const base = apply(raw, t);
  const cols = kids(kid(tbl, "tblGrid"), "gridCol").map((c) => (num(c.getAttribute("w")) / EMU) * t.sx);
  let y = base.y;
  for (const tr of kids(tbl, "tr")) {
    const h = (num(tr.getAttribute("h")) / EMU) * t.sy;
    let x = base.x;
    kids(tr, "tc").forEach((tc, i) => {
      const w = cols[i] ?? 80;
      const fill = colorOf(kid(tc, "tcPr"), ctx.theme);
      const cell: Rect = { x, y, w, h };
      drawBox(ctx, cell, fill, { color: "BFBFBF", w: 0.5 });
      const tx = kid(tc, "txBody");
      if (tx?.textContent?.trim()) {
        const { lines, height } = layoutText(ctx, tx, w - 8, 12 * ctx.scale, fill && lum(fill) < 0.4 ? "FFFFFF" : "000000");
        drawLines(ctx, lines, { x: x + 4, y: y + 2, w: w - 8, h: h - 4 }, "ctr", height);
      }
      x += w;
    });
    y += h;
  }
}

/** Placeholder rectangles from a layout or master part. */
async function readPlaceholders(zip: JSZip, path: string, into: Map<string, Rect>) {
  const xml = zip.files[path] ? await zip.files[path].async("string") : null;
  if (!xml) return null;
  const doc = parseXml(xml);
  for (const sp of Array.from(doc.getElementsByTagNameNS("*", "sp"))) {
    const ph = deep(kid(sp, "nvSpPr"), "ph");
    const r = xfrmOf(sp);
    if (!ph || !r) continue;
    const key = `${ph.getAttribute("type") ?? "body"}|${ph.getAttribute("idx") ?? "0"}`;
    if (!into.has(key)) into.set(key, r);
  }
  return doc;
}

export async function pptxToPdf(file: File | Blob, name: string): Promise<GeneratedPdfOutput> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const pres = zip.files["ppt/presentation.xml"];
  if (!pres) throw new Error("This does not look like a PowerPoint (.pptx) file.");
  const sz = deep(parseXml(await pres.async("string")).documentElement, "sldSz");
  const W = num(sz?.getAttribute("cx"), 9144000) / EMU, Ht = num(sz?.getAttribute("cy"), 6858000) / EMU;
  const theme = readTheme(zip.files["ppt/theme/theme1.xml"] ? await zip.files["ppt/theme/theme1.xml"].async("string") : null);
  const doc = await PDFDocument.create();
  const fonts: Record<string, PDFFont> = {
    r: await doc.embedFont(StandardFonts.Helvetica), b: await doc.embedFont(StandardFonts.HelveticaBold),
    i: await doc.embedFont(StandardFonts.HelveticaOblique), bi: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
  };
  const slides = await slideOrder(zip);
  if (!slides.length) throw new Error("This presentation has no slides.");
  pending = [];
  for (const path of slides) {
    const fileName = path.split("/").pop()!;
    const slideRels = await readRels(zip, `ppt/slides/_rels/${fileName}.rels`, "ppt/slides");
    const xml = parseXml(await zip.files[path].async("string"));
    const page = doc.addPage([W, Ht]);
    const inherited = new Map<string, Rect>();
    let layoutDoc: Document | null = null, masterDoc: Document | null = null;
    const layoutPath = Array.from(slideRels.values()).find((p) => p.includes("slideLayouts/"));
    if (layoutPath) {
      layoutDoc = await readPlaceholders(zip, layoutPath, inherited);
      const lRels = await readRels(zip, `ppt/slideLayouts/_rels/${layoutPath.split("/").pop()}.rels`, "ppt/slideLayouts");
      const masterPath = Array.from(lRels.values()).find((p) => p.includes("slideMasters/"));
      if (masterPath) masterDoc = await readPlaceholders(zip, masterPath, inherited);
    }
    // background: slide, then layout, then master; white when none is a plain colour
    const bgOf = (d: Document | null) => colorOf(deep(deep(d?.documentElement, "bg") ?? undefined, "bgPr") ?? undefined, theme);
    const bg = bgOf(xml) ?? bgOf(layoutDoc) ?? bgOf(masterDoc);
    if (bg) page.drawRectangle({ x: 0, y: 0, width: W, height: Ht, color: hexRgb(bg) });
    const ctx: Ctx = { doc, fonts, zip, theme, slideRels, inherited, page, H: Ht, scale: 1 };
    const tree = deep(xml.documentElement, "spTree");
    if (tree) await drawShapes(ctx, tree, { ox: 0, oy: 0, sx: 1, sy: 1 });
  }
  await Promise.all(pending);
  const saved = await doc.save();
  return { filename: `${stemOf(name)}.pdf`, blob: pdfBlob(saved), pageCount: slides.length };
}
