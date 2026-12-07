/** SVG -> vector PDF in the browser (svg2pdf.js + jsPDF). Output keeps paths/text as vector operators - nothing is rasterised. */
import { stemOf } from "./pdf-shared";

export type SvgPageMode = "fit" | "a4" | "letter";
export interface SvgPdfOptions { pageMode?: SvgPageMode; marginPt?: number; landscape?: boolean | "auto" }

/** Strips scripts / event handlers / external references before the SVG is touched by the DOM. */
export function cleanSvgSource(src: string): string {
  return src
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/(xlink:)?href\s*=\s*("\s*(https?:)?\/\/[^"]*"|'\s*(https?:)?\/\/[^']*')/gi, "");
}

export function parseSvg(src: string): { el: SVGSVGElement; width: number; height: number } {
  const doc = new DOMParser().parseFromString(cleanSvgSource(src), "image/svg+xml");
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) throw new Error("This file is not a valid SVG.");
  const num = (v: string | null) => { const n = parseFloat(v ?? ""); return Number.isFinite(n) && !(v ?? "").includes("%") ? n : NaN; };
  let w = num(root.getAttribute("width")), h = num(root.getAttribute("height"));
  const vb = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  if ((!(w > 0) || !(h > 0)) && vb.length === 4 && vb[2] > 0 && vb[3] > 0) { w = vb[2]; h = vb[3]; }
  if (!(w > 0) || !(h > 0)) { w = 300; h = 150; }
  if (w > 20000 || h > 20000) throw new Error("This SVG is too large.");
  return { el: root as unknown as SVGSVGElement, width: w, height: h };
}

const PAGE: Record<"a4" | "letter", [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };

export async function svgsToPdf(items: { name: string; text: string }[], options: SvgPdfOptions = {}): Promise<{ blob: Blob; pageCount: number }> {
  const { jsPDF } = await import("jspdf");
  // The ES build imports jsPDF itself (the package's UMD "main" would need a global), so it is pinned explicitly.
  const svg2 = (await import("svg2pdf.js/dist/svg2pdf.es.min.js")) as unknown as typeof import("svg2pdf.js");
  const mode = options.pageMode ?? "fit";
  const margin = options.marginPt ?? (mode === "fit" ? 0 : 36);
  let pdf: InstanceType<typeof jsPDF> | null = null;
  for (const it of items) {
    const { el, width, height } = parseSvg(it.text);
    let pageW = width + 2 * margin, pageH = height + 2 * margin;
    if (mode !== "fit") {
      let [pw, ph] = PAGE[mode];
      const land = options.landscape === "auto" || options.landscape === undefined ? width > height : options.landscape;
      if (land) [pw, ph] = [ph, pw];
      pageW = pw; pageH = ph;
    }
    const orientation = pageW > pageH ? "l" : "p";
    if (!pdf) pdf = new jsPDF({ unit: "pt", format: [pageW, pageH], orientation, compress: true });
    else pdf.addPage([pageW, pageH], orientation);
    const k = Math.min((pageW - 2 * margin) / width, (pageH - 2 * margin) / height, mode === "fit" ? 1 : Infinity);
    const w = width * k, h = height * k;
    await svg2.svg2pdf(el, pdf, { x: (pageW - w) / 2, y: (pageH - h) / 2, width: w, height: h });
  }
  if (!pdf) throw new Error("Add at least one SVG file.");
  return { blob: pdf.output("blob") as Blob, pageCount: pdf.getNumberOfPages() };
}

export const svgOutputName = (names: string[]) => (names.length === 1 ? `${stemOf(names[0])}.pdf` : "svg-images.pdf");
