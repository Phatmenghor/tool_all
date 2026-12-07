/**
 * Flatten a PDF in the browser: AcroForm fields AND interactive annotations (Stamp, FreeText, Highlight, Ink, ...).
 * Every annotation / widget that has a normal appearance stream is baked into the page content as a form XObject placed
 * exactly where the annotation was (PDF 32000 12.5.5 matrix algorithm); popups and appearance-less links are dropped.
 * Afterwards the document has no /Annots and no /AcroForm left.
 */
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, PDFOperator, PDFString, type PDFPageLeaf } from "@cantoo/pdf-lib";
import { pdfBlob, stemOf } from "./pdf-shared";

type Obj = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export interface FlattenReport { fieldsFlattened: number; annotationsBaked: number; annotationsDropped: number; pagesTouched: number }

const nums = (arr: Obj, n: number): number[] | null => {
  if (!(arr instanceof PDFArray) || arr.size() < n) return null;
  const out: number[] = [];
  for (let i = 0; i < n; i++) { const v = arr.lookup(i); if (!(v instanceof PDFNumber)) return null; out.push(v.asNumber()); }
  return out;
};

/** Picks the normal appearance stream (handles the /N sub-dictionary selected by /AS). */
function normalAppearance(annot: PDFDict): PDFStream | null {
  const ap = annot.lookupMaybe(PDFName.of("AP"), PDFDict);
  if (!ap) return null;
  const n = ap.lookup(PDFName.of("N"));
  if (n instanceof PDFRawStream || (n instanceof PDFStream)) return n as PDFStream;
  if (n instanceof PDFDict) {
    const as = annot.lookup(PDFName.of("AS"));
    const key = as instanceof PDFName ? as : null;
    const pick = key ? n.lookup(key) : null;
    return pick instanceof PDFStream ? pick : null;
  }
  return null;
}

/** Matrix mapping the appearance BBox (after its /Matrix) onto the annotation /Rect. */
function placement(stream: PDFStream, rect: number[]): number[] {
  const bbox = nums(stream.dict.lookup(PDFName.of("BBox")), 4) ?? [0, 0, rect[2] - rect[0], rect[3] - rect[1]];
  const m = nums(stream.dict.lookup(PDFName.of("Matrix")), 6) ?? [1, 0, 0, 1, 0, 0];
  const pts = [[bbox[0], bbox[1]], [bbox[2], bbox[1]], [bbox[0], bbox[3]], [bbox[2], bbox[3]]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const minX = Math.min(...pts.map((p) => p[0])), maxX = Math.max(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1])), maxY = Math.max(...pts.map((p) => p[1]));
  const rx = Math.min(rect[0], rect[2]), ry = Math.min(rect[1], rect[3]), rw = Math.abs(rect[2] - rect[0]), rh = Math.abs(rect[3] - rect[1]);
  const sx = maxX - minX > 1e-9 ? rw / (maxX - minX) : 1, sy = maxY - minY > 1e-9 ? rh / (maxY - minY) : 1;
  return [sx, 0, 0, sy, rx - minX * sx, ry - minY * sy];
}

export async function flattenPdf(file: Blob & { name?: string }, options: { password?: string } = {}): Promise<{ filename: string; blob: Blob; report: FlattenReport }> {
  const bytes = new Uint8Array(await (file.arrayBuffer ? file.arrayBuffer() : new Response(file).arrayBuffer()));
  let doc: PDFDocument;
  try { doc = await PDFDocument.load(bytes, { password: options.password, updateMetadata: false }); }
  catch (e) { throw new Error(/encrypt|password/i.test(String((e as Error).message)) ? "This PDF is password protected. Unlock it first." : "This file could not be read as a PDF."); }
  const report: FlattenReport = { fieldsFlattened: 0, annotationsBaked: 0, annotationsDropped: 0, pagesTouched: 0 };

  // 1) form fields: let pdf-lib regenerate appearances, then bake them below together with the other annotations
  try {
    const form = doc.getForm();
    const fields = form.getFields();
    report.fieldsFlattened = fields.length;
    try { form.updateFieldAppearances(); } catch { /* keep any existing appearance */ }
  } catch { /* no form */ }

  // 2) bake every annotation that has an appearance
  const ctx = doc.context;
  let counter = 0;
  for (const page of doc.getPages()) {
    const node = page.node as PDFPageLeaf;
    const annots = node.lookupMaybe(PDFName.of("Annots"), PDFArray);
    if (!annots) continue;
    const ops: PDFOperator[] = [];
    const xobjects: [PDFName, PDFRef][] = [];
    for (let i = 0; i < annots.size(); i++) {
      const annot = annots.lookupMaybe(i, PDFDict);
      if (!annot) continue;
      const subtype = annot.lookup(PDFName.of("Subtype"));
      const flags = annot.lookup(PDFName.of("F"));
      const hidden = flags instanceof PDFNumber && (flags.asNumber() & 2) !== 0; // Hidden
      const stream = subtype === PDFName.of("Popup") || hidden ? null : normalAppearance(annot);
      const rect = nums(annot.lookup(PDFName.of("Rect")), 4);
      if (!stream || !rect) { report.annotationsDropped++; continue; }
      const m = placement(stream, rect);
      const ref = stream instanceof PDFRawStream ? ctx.getObjectRef(stream) ?? ctx.register(stream) : ctx.register(stream);
      // appearance streams must be form XObjects
      stream.dict.set(PDFName.of("Type"), PDFName.of("XObject"));
      stream.dict.set(PDFName.of("Subtype"), PDFName.of("Form"));
      const name = PDFName.of(`FlatAnnot${++counter}`);
      xobjects.push([name, ref]);
      ops.push(PDFOperator.of("q" as never), PDFOperator.of("cm" as never, m.map((v) => PDFNumber.of(v))), PDFOperator.of("Do" as never, [name]), PDFOperator.of("Q" as never));
      if (subtype === PDFName.of("Widget")) { /* counted via fields */ } else report.annotationsBaked++;
    }
    if (xobjects.length) {
      const res = node.normalizedEntries().Resources;
      let xo = res.lookupMaybe(PDFName.of("XObject"), PDFDict);
      if (!xo) { xo = ctx.obj({}); res.set(PDFName.of("XObject"), xo); }
      for (const [n, r] of xobjects) xo.set(n, r);
      const content = ctx.stream(ops.map((o) => o.toString()).join("\n"));
      node.addContentStream(ctx.register(content));
      report.pagesTouched++;
    }
    node.delete(PDFName.of("Annots"));
  }

  // 3) drop the interactive form
  doc.catalog.delete(PDFName.of("AcroForm"));
  void PDFString;
  return { filename: `${stemOf(file.name ?? "document")}_flattened.pdf`, blob: pdfBlob(await doc.save()), report };
}
