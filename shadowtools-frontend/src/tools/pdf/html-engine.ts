/**
 * HTML -> PDF in the browser. Markup is sanitised with DOMPurify using the same allow-list as the Python worker's `_Sanitizer`
 * (no script/style/svg/iframe, no href/src/remote resources, no url()/@import/expression in inline styles), then laid out
 * as real, selectable text with jsPDF (multi-page). Nothing is ever fetched.
 */
import { stemOf } from "./pdf-shared";

export const ALLOWED_TAGS = ["html", "body", "div", "span", "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "b", "strong", "i", "em", "u", "s", "small", "sub", "sup",
  "ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption", "pre", "code", "blockquote", "a", "center", "dl", "dt", "dd"];
export const DROP_CONTENT = ["script", "style", "iframe", "object", "embed", "svg", "math", "template", "noscript", "head", "title", "link", "meta"];
export const ALLOWED_ATTRS = ["class", "colspan", "rowspan", "align", "valign", "width", "height", "border", "cellpadding", "cellspacing", "start", "type", "style"];

export async function sanitizeHtml(raw: string): Promise<string> {
  const mod = await import("dompurify");
  const DOMPurify = (mod.default ?? mod) as unknown as { (w: Window): any; sanitize?: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const purify = typeof DOMPurify.sanitize === "function" ? DOMPurify : DOMPurify(window);
  purify.addHook("uponSanitizeAttribute", (_n: Element, data: { attrName: string; attrValue: string; keepAttr: boolean }) => {
    if (data.attrName === "style" && /url\(|@import|expression|javascript:/i.test(data.attrValue)) data.keepAttr = false;
  });
  try {
    return purify.sanitize(raw, {
      ALLOWED_TAGS, ALLOWED_ATTR: ALLOWED_ATTRS, FORBID_TAGS: DROP_CONTENT, FORBID_CONTENTS: DROP_CONTENT,
      ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false, KEEP_CONTENT: true, WHOLE_DOCUMENT: false, RETURN_TRUSTED_TYPE: false,
    }) as string;
  } finally { purify.removeAllHooks(); }
}

const PAPER = { A4: [595.28, 841.89], Letter: [612, 792] } as const;

interface Run { text: string; bold: boolean; italic: boolean; mono: boolean; size: number }

export interface HtmlPdfOptions { pageSize?: "A4" | "Letter"; marginMm?: number; fontSize?: number }

export async function htmlToPdf(rawHtml: string, name: string, options: HtmlPdfOptions = {}): Promise<{ filename: string; blob: Blob; pageCount: number; sanitizedHtml: string }> {
  const clean = await sanitizeHtml(rawHtml);
  const doc = new DOMParser().parseFromString(`<body>${clean}</body>`, "text/html");
  if (!(doc.body.textContent ?? "").trim()) throw new Error("Nothing printable was left after removing scripts and external resources.");
  const { jsPDF } = await import("jspdf");
  const [pw, ph] = PAPER[options.pageSize ?? "A4"];
  const m = ((options.marginMm ?? 15) * 72) / 25.4;
  const base = options.fontSize ?? 11;
  const pdf = new jsPDF({ unit: "pt", format: [pw, ph], compress: true });
  const maxW = pw - 2 * m;
  let y = m;
  const newPageIfNeeded = (h: number) => { if (y + h > ph - m) { pdf.addPage([pw, ph]); y = m; } };

  const font = (r: Run) => { pdf.setFont(r.mono ? "courier" : "helvetica", r.bold && r.italic ? "bolditalic" : r.bold ? "bold" : r.italic ? "italic" : "normal"); pdf.setFontSize(r.size); };

  function collect(node: Node, st: Omit<Run, "text">, out: Run[]) {
    if (node.nodeType === 3) { const t = (node.textContent ?? "").replace(/\s+/g, " "); if (t) out.push({ ...st, text: t }); return; }
    if (node.nodeType !== 1) return;
    const el = node as Element, tag = el.tagName.toLowerCase();
    if (tag === "br") { out.push({ ...st, text: "\n" }); return; }
    const s = { ...st };
    if (/^(b|strong|th|h[1-6])$/.test(tag)) s.bold = true;
    if (/^(i|em)$/.test(tag)) s.italic = true;
    if (/^(code|pre)$/.test(tag)) s.mono = true;
    if (tag === "small") s.size = st.size * 0.85;
    if (/^(sub|sup)$/.test(tag)) s.size = st.size * 0.75;
    el.childNodes.forEach((c) => collect(c, s, out));
  }

  /** Word-wrap runs into lines and print them. */
  function paragraph(runs: Run[], x: number, width: number, opts: { align?: string; pre?: boolean; gap?: number; prefix?: string } = {}) {
    const lines: { run: Run; text: string }[][] = [[]];
    let lineW = 0;
    const push = (run: Run, text: string) => { lines[lines.length - 1].push({ run, text }); };
    for (const run of runs) {
      font(run);
      const parts = opts.pre ? run.text.split(/(\n)/) : run.text.split(/(\s+|\n)/);
      for (const part of parts) {
        if (part === "") continue;
        if (part === "\n") { lines.push([]); lineW = 0; continue; }
        const w = pdf.getTextWidth(part);
        if (!opts.pre && lineW + w > width && lineW > 0 && part.trim()) { lines.push([]); lineW = 0; }
        if (!opts.pre && lineW === 0 && !part.trim()) continue;
        push(run, part); lineW += w;
      }
    }
    const biggest = Math.max(...runs.map((r) => r.size), base);
    const lh = biggest * 1.3;
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (!line.length && li === lines.length - 1) break;
      newPageIfNeeded(lh);
      const total = line.reduce((s, p) => { font(p.run); return s + pdf.getTextWidth(p.text); }, 0);
      let cx = x + (opts.align === "center" ? Math.max(0, (width - total) / 2) : opts.align === "right" ? Math.max(0, width - total) : 0);
      if (li === 0 && opts.prefix) { font(runs[0] ?? { text: "", bold: false, italic: false, mono: false, size: base }); pdf.text(opts.prefix, x - pdf.getTextWidth(opts.prefix) - 4, y + biggest); }
      for (const p of line) { font(p.run); pdf.text(p.text, cx, y + biggest); cx += pdf.getTextWidth(p.text); }
      y += lh;
    }
    y += opts.gap ?? 0;
  }

  const baseRun: Omit<Run, "text"> = { bold: false, italic: false, mono: false, size: base };
  const HSIZE: Record<string, number> = { h1: 2, h2: 1.5, h3: 1.17, h4: 1, h5: 0.83, h6: 0.67 };
  const isBlock = (n: Node) => n.nodeType === 1 && /^(div|p|h[1-6]|ul|ol|li|table|pre|blockquote|hr|center|dl|dt|dd|caption)$/.test((n as Element).tagName.toLowerCase());

  function block(el: Element, x: number, width: number, align?: string, listPrefix?: string) {
    const tag = el.tagName.toLowerCase();
    const al = el.getAttribute("align") ?? align ?? (tag === "center" ? "center" : undefined) ?? undefined;
    if (tag === "hr") { newPageIfNeeded(10); pdf.setDrawColor(150); pdf.line(x, y + 4, x + width, y + 4); y += 10; return; }
    if (tag === "table") { table(el, x, width); return; }
    if (tag === "ul" || tag === "ol") {
      let n = Number(el.getAttribute("start") ?? 1) || 1;
      for (const li of Array.from(el.children)) {
        if (li.tagName.toLowerCase() !== "li") continue;
        inlineOrBlocks(li, x + 18, width - 18, al, tag === "ol" ? `${n++}.` : "•");
      }
      y += 4; return;
    }
    if (/^h[1-6]$/.test(tag)) { y += base * 0.4; paragraph(inlineRuns(el, { ...baseRun, bold: true, size: base * HSIZE[tag] }), x, width, { align: al, gap: base * 0.3 }); return; }
    if (tag === "pre") { paragraph(inlineRuns(el, { ...baseRun, mono: true }, true), x, width, { pre: true, gap: 6 }); return; }
    if (tag === "blockquote") { const y0 = y; inlineOrBlocks(el, x + 20, width - 20, al); pdf.setDrawColor(180); pdf.line(x + 8, y0, x + 8, y); return; }
    inlineOrBlocks(el, x, width, al, listPrefix, tag === "p" ? 6 : 2);
  }

  function inlineRuns(el: Element, st: Omit<Run, "text">, keepWs = false): Run[] {
    const out: Run[] = [];
    if (keepWs) { const walk = (n: Node, s: Omit<Run, "text">) => { if (n.nodeType === 3) out.push({ ...s, text: n.textContent ?? "" }); else n.childNodes.forEach((c) => walk(c, s)); }; walk(el, st); return out; }
    el.childNodes.forEach((c) => collect(c, st, out));
    return out;
  }

  function inlineOrBlocks(el: Element, x: number, width: number, align?: string, prefix?: string, gap = 2) {
    let pending: Node[] = [];
    let first = true;
    const flush = () => {
      if (!pending.length) return;
      const runs: Run[] = []; pending.forEach((c) => collect(c, baseRun, runs)); pending = [];
      if (runs.some((r) => r.text.trim())) { paragraph(runs, x, width, { align, prefix: first ? prefix : undefined, gap }); first = false; }
    };
    el.childNodes.forEach((c) => { if (isBlock(c)) { flush(); block(c as Element, x, width, align, first ? prefix : undefined); first = false; } else pending.push(c); });
    flush();
  }

  function table(el: Element, x: number, width: number) {
    const rows = Array.from(el.querySelectorAll("tr"));
    const cap = el.querySelector("caption"); if (cap) paragraph(inlineRuns(cap, { ...baseRun, bold: true }), x, width, { align: "center", gap: 4 });
    const bordered = Number(el.getAttribute("border") ?? 0) > 0;
    for (const tr of rows) {
      const cells = Array.from(tr.children).filter((c) => /^t[dh]$/i.test(c.tagName));
      if (!cells.length) continue;
      const cw = width / cells.length;
      const y0 = y; let maxY = y;
      newPageIfNeeded(base * 2);
      const startPageY = y;
      cells.forEach((c, i) => { y = startPageY; paragraph(inlineRuns(c, { ...baseRun, bold: c.tagName.toLowerCase() === "th" }), x + i * cw + 3, cw - 6); maxY = Math.max(maxY, y); });
      y = maxY + 3;
      if (bordered) { pdf.setDrawColor(120); pdf.rect(x, startPageY - 1, width, y - startPageY); void y0; }
    }
    y += 6;
  }

  inlineOrBlocks(doc.body, m, maxW);
  const blob = pdf.output("blob") as Blob;
  return { filename: `${stemOf(name)}.pdf`, blob, pageCount: pdf.getNumberOfPages(), sanitizedHtml: clean };
}
