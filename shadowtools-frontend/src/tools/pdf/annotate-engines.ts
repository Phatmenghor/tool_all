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
    margin: number;
    colorHex: string;
    opacity: number;
    pages?: string;
    password?: string;
  },
): Promise<GeneratedPdfOutput> {
  const doc = await loadPdfLibDocument(file, options.password);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();
  const indices = parsePageSelection(options.pages, total);
  const size = Math.max(6, Math.min(36, options.fontSize || 10));
  const margin = Math.max(10, Math.min(100, options.margin || 24));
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
      { txt: expand(options.headerLeft, pageNum), xMode: "left" as const, y: height - margin - size },
      { txt: expand(options.headerCenter, pageNum), xMode: "center" as const, y: height - margin - size },
      { txt: expand(options.headerRight, pageNum), xMode: "right" as const, y: height - margin - size },
      { txt: expand(options.footerLeft, pageNum), xMode: "left" as const, y: margin },
      { txt: expand(options.footerCenter, pageNum), xMode: "center" as const, y: margin },
      { txt: expand(options.footerRight, pageNum), xMode: "right" as const, y: margin },
    ];
    for (const slot of slots) {
      if (!slot.txt) continue;
      const w = font.widthOfTextAtSize(slot.txt, size);
      const x =
        slot.xMode === "left"
          ? margin
          : slot.xMode === "right"
          ? Math.max(margin, width - margin - w)
          : Math.max(margin, (width - w) / 2);
      page.drawText(slot.txt, { x, y: slot.y, size, font, color, opacity });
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
    const x = Math.max(8, Math.min(width - 20, ((options.xPercent ?? 10) / 100) * width));
    const topY = Math.max(20, Math.min(height - 16, height - ((options.yPercent ?? 12) / 100) * height));
    lines.forEach((line, lIdx) => {
      page.drawText(line, { x, y: topY - lIdx * (size * 1.3), size, font, color, opacity });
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
