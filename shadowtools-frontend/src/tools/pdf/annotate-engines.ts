import { StandardFonts, degrees } from "@cantoo/pdf-lib";
import {
  embedRasterImage,
  loadPdfLibDocument,
  parseHexColor,
  parsePageSelection,
  pdfBlob,
  stemOf,
} from "./pdf-shared";
import type { GeneratedPdfOutput } from "./organize-engines";

const winAnsiSafe = (txt: string) =>
  txt.replace(/[^\x20-\x7e\xa0-\xff]/g, " ");

export async function addPageNumbersToPdf(
  file: File,
  options: {
    position: "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left";
    format: "n" | "n-of-total" | "page-n";
    startNumber: number;
    fontSize: number;
    colorHex: string;
    margin: number;
    pages?: string;
    password?: string;
  },
): Promise<GeneratedPdfOutput> {
  const doc = await loadPdfLibDocument(file, options.password);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();
  const indices = parsePageSelection(options.pages, total);
  const size = Math.max(6, Math.min(48, options.fontSize || 11));
  const margin = Math.max(8, Math.min(120, options.margin || 24));
  const color = parseHexColor(options.colorHex, [0.18, 0.18, 0.22]);
  const start = Number.isFinite(options.startNumber) ? options.startNumber : 1;

  for (let i = 0; i < indices.length; i++) {
    const pageIdx = indices[i];
    const page = doc.getPage(pageIdx);
    const { width, height } = page.getSize();
    const num = start + i;
    const rawText =
      options.format === "n-of-total"
        ? `${num} / ${start + indices.length - 1}`
        : options.format === "page-n"
        ? `Page ${num}`
        : String(num);
    const text = winAnsiSafe(rawText);
    const textW = font.widthOfTextAtSize(text, size);
    const y = options.position.startsWith("top") ? height - margin - size : margin;
    const x = options.position.endsWith("left")
      ? margin
      : options.position.endsWith("right")
      ? Math.max(margin, width - margin - textW)
      : Math.max(margin, (width - textW) / 2);

    page.drawText(text, { x, y, size, font, color });
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_numbered.pdf`, blob: pdfBlob(saved), pageCount: total };
}

export type HeaderFooterSlot = "headerLeft" | "headerCenter" | "headerRight" | "footerLeft" | "footerCenter" | "footerRight";
export const HEADER_FOOTER_SLOTS: HeaderFooterSlot[] = ["headerLeft", "headerCenter", "headerRight", "footerLeft", "footerCenter", "footerRight"];

export async function addHeadersAndFootersToPdf(
  file: File,
  options: {
    headerLeft?: string;
    headerCenter?: string;
    headerRight?: string;
    footerLeft?: string;
    footerCenter?: string;
    footerRight?: string;
    fontSize: number;
    /** One margin for all sides (older callers); the per-side values below win when given. */
    margin?: number;
    marginTop?: number;
    marginBottom?: number;
    marginLeft?: number;
    marginRight?: number;
    colorHex: string;
    /** Per-text overrides; a text without one uses fontSize / colorHex. */
    slotStyles?: Partial<Record<HeaderFooterSlot, { fontSize?: number; colorHex?: string; bold?: boolean }>>;
    /** Default weight for texts without their own. */
    bold?: boolean;
    opacity: number;
    pages?: string;
    password?: string;
  },
): Promise<GeneratedPdfOutput> {
  const doc = await loadPdfLibDocument(file, options.password);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let boldFont: Awaited<ReturnType<typeof doc.embedFont>> | undefined;
  const total = doc.getPageCount();
  const indices = parsePageSelection(options.pages, total);
  const size = Math.max(6, Math.min(36, options.fontSize || 10));
  const side = (v: number | undefined) => Math.max(0, Math.min(300, Number.isFinite(v) ? (v as number) : options.margin ?? 24));
  const m = { top: side(options.marginTop), bottom: side(options.marginBottom), left: side(options.marginLeft), right: side(options.marginRight) };
  const color = parseHexColor(options.colorHex, [0.25, 0.25, 0.3]);
  const opacity = Math.max(0.05, Math.min(1, options.opacity ?? 0.9));

  const expand = (tpl: string | undefined, pageNum: number) =>
    winAnsiSafe(
      (tpl ?? "")
        .replace(/\{page\}/gi, String(pageNum))
        .replace(/\{pages\}/gi, String(total))
        .replace(/\{filename\}/gi, stemOf(file.name)),
    ).trim();

  for (const idx of indices) {
    const page = doc.getPage(idx);
    const { width, height } = page.getSize();
    const pageNum = idx + 1;
    const slots = [
      // header: the top of the text sits on the top margin; footer: the text baseline sits on the bottom margin
      { key: "headerLeft" as const, xMode: "left" as const, header: true },
      { key: "headerCenter" as const, xMode: "center" as const, header: true },
      { key: "headerRight" as const, xMode: "right" as const, header: true },
      { key: "footerLeft" as const, xMode: "left" as const, header: false },
      { key: "footerCenter" as const, xMode: "center" as const, header: false },
      { key: "footerRight" as const, xMode: "right" as const, header: false },
    ];
    for (const slot of slots) {
      const txt = expand(options[slot.key], pageNum);
      if (!txt) continue;
      const own = options.slotStyles?.[slot.key];
      const sz = own?.fontSize ? Math.max(6, Math.min(72, own.fontSize)) : size;
      const col = own?.colorHex ? parseHexColor(own.colorHex, [0.25, 0.25, 0.3]) : color;
      const f = (own?.bold ?? options.bold) ? (boldFont ??= await doc.embedFont(StandardFonts.HelveticaBold)) : font;
      const y = slot.header ? height - m.top - f.heightAtSize(sz, { descender: false }) : m.bottom;
      const w = f.widthOfTextAtSize(txt, sz);
      const x =
        slot.xMode === "left"
          ? m.left
          : slot.xMode === "right"
          ? Math.max(0, width - m.right - w)
          : Math.max(0, m.left + (width - m.left - m.right - w) / 2); // centred between the side margins
      page.drawText(txt, { x, y, size: sz, font: f, color: col, opacity });
    }
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_headers_footers.pdf`, blob: pdfBlob(saved), pageCount: total };
}

export async function addWatermarkToPdf(
  file: File,
  options: {
    text: string;
    layout: "diagonal" | "center" | "tiled";
    opacity: number;
    fontSize: number;
    rotation: number;
    colorHex: string;
    pages?: string;
    password?: string;
  },
): Promise<GeneratedPdfOutput> {
  const text = winAnsiSafe((options.text || "CONFIDENTIAL").trim() || "CONFIDENTIAL");
  const doc = await loadPdfLibDocument(file, options.password);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const total = doc.getPageCount();
  const indices = parsePageSelection(options.pages, total);
  const size = Math.max(10, Math.min(120, options.fontSize || 44));
  const opacity = Math.max(0.05, Math.min(1, options.opacity ?? 0.25));
  const color = parseHexColor(options.colorHex, [0.55, 0.55, 0.6]);
  const angle = options.layout === "center" ? 0 : options.rotation ?? 45;

  for (const idx of indices) {
    const page = doc.getPage(idx);
    const { width, height } = page.getSize();
    const textW = font.widthOfTextAtSize(text, size);
    if (options.layout === "tiled") {
      const stepX = Math.max(160, textW + 60);
      const stepY = Math.max(130, size * 3.2);
      for (let y = stepY / 2; y < height; y += stepY) {
        for (let x = 24; x < width; x += stepX) {
          page.drawText(text, { x, y, size: Math.round(size * 0.7), font, color, opacity, rotate: degrees(angle) });
        }
      }
    } else {
      const rad = (angle * Math.PI) / 180;
      const cx = width / 2;
      const cy = height / 2;
      const x = cx - (textW / 2) * Math.cos(rad);
      const y = cy - (textW / 2) * Math.sin(rad);
      page.drawText(text, { x, y, size, font, color, opacity, rotate: degrees(angle) });
    }
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_watermarked.pdf`, blob: pdfBlob(saved), pageCount: total };
}

export async function addTextOverlayToPdf(
  file: File,
  options: {
    text: string;
    xPercent: number;
    yPercent: number;
    fontSize: number;
    colorHex: string;
    opacity: number;
    pages?: string;
    password?: string;
  },
): Promise<GeneratedPdfOutput> {
  const lines = winAnsiSafe(options.text || "Note").split(/\r?\n/);
  const doc = await loadPdfLibDocument(file, options.password);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();
  const indices = parsePageSelection(options.pages, total);
  const size = Math.max(8, Math.min(96, options.fontSize || 16));
  const color = parseHexColor(options.colorHex, [0.1, 0.1, 0.14]);
  const opacity = Math.max(0.05, Math.min(1, options.opacity ?? 1));

  for (const idx of indices) {
    const page = doc.getPage(idx);
    const { width, height } = page.getSize();
    // X / Y are the top-left corner of the text block (as in the on-page placer); the first baseline sits one ascent lower
    const x = Math.max(0, Math.min(width - 20, ((options.xPercent ?? 10) / 100) * width));
    const top = height - ((options.yPercent ?? 12) / 100) * height;
    const ascent = font.heightAtSize(size, { descender: false });
    const firstBaseline = Math.max(size * 0.3, Math.min(height - ascent, top - ascent));
    lines.forEach((line, lIdx) => {
      page.drawText(line, { x, y: firstBaseline - lIdx * (size * 1.3), size, font, color, opacity });
    });
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_text.pdf`, blob: pdfBlob(saved), pageCount: total };
}

export async function addImageOverlayToPdf(
  file: File,
  overlayImage: Blob,
  options: {
    xPercent: number;
    yPercent: number;
    widthPercent: number;
    opacity: number;
    pages?: string;
    password?: string;
    outputSuffix?: string;
    nameHint?: string;
  },
): Promise<GeneratedPdfOutput> {
  const doc = await loadPdfLibDocument(file, options.password);
  const embedded = await embedRasterImage(doc, overlayImage, options.nameHint);
  const total = doc.getPageCount();
  const indices = parsePageSelection(options.pages, total);
  const opacity = Math.max(0.05, Math.min(1, options.opacity ?? 1));
  const ratio = embedded.height / Math.max(1, embedded.width);

  for (const idx of indices) {
    const page = doc.getPage(idx);
    const { width, height } = page.getSize();
    const drawW = Math.max(24, Math.min(width, ((options.widthPercent ?? 26) / 100) * width));
    const drawH = drawW * ratio;
    const x = Math.max(4, Math.min(width - drawW, ((options.xPercent ?? 65) / 100) * width));
    const y = Math.max(4, Math.min(height - drawH, height - ((options.yPercent ?? 78) / 100) * height - drawH));
    page.drawImage(embedded, { x, y, width: drawW, height: drawH, opacity });
  }
  const saved = await doc.save();
  const suffix = options.outputSuffix ?? "with_image";
  return { filename: `${stemOf(file.name)}_${suffix}.pdf`, blob: pdfBlob(saved), pageCount: total };
}

export async function signPdfDocument(
  file: File,
  options: {
    signatureImage?: Blob | null;
    signerName?: string;
    xPercent: number;
    yPercent: number;
    widthPercent: number;
    pages?: string;
    password?: string;
  },
): Promise<GeneratedPdfOutput> {
  if (options.signatureImage) {
    return addImageOverlayToPdf(file, options.signatureImage, {
      xPercent: options.xPercent,
      yPercent: options.yPercent,
      widthPercent: options.widthPercent,
      opacity: 1,
      pages: options.pages || "last",
      password: options.password,
      outputSuffix: "signed",
      nameHint: "signature.png",
    });
  }
  const name = winAnsiSafe((options.signerName || "Signed Electronically").trim());
  const doc = await loadPdfLibDocument(file, options.password);
  const font = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const total = doc.getPageCount();
  const indices = parsePageSelection(options.pages || "last", total);
  const size = 22;
  const color = parseHexColor("#1d4ed8", [0.11, 0.3, 0.85]);
  for (const idx of indices) {
    const page = doc.getPage(idx);
    const { width, height } = page.getSize();
    const x = Math.max(12, Math.min(width - 140, ((options.xPercent ?? 62) / 100) * width));
    const y = Math.max(18, Math.min(height - 30, height - ((options.yPercent ?? 82) / 100) * height));
    page.drawText(name, { x, y, size, font, color });
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_signed.pdf`, blob: pdfBlob(saved), pageCount: total };
}

export async function removePdfMetadata(file: File, password?: string): Promise<GeneratedPdfOutput> {
  const doc = await loadPdfLibDocument(file, password);
  doc.setTitle("");
  doc.setAuthor("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setCreator("");
  doc.setProducer("");
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_clean_meta.pdf`, blob: pdfBlob(saved), pageCount: doc.getPageCount() };
}
