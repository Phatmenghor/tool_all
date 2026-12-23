import {
  formatPageNumber,
  LEGACY_LAYOUT_STYLE,
  layoutPageNumber,
  layoutWatermark,
  watermarkStyleById,
  type WatermarkFont,
} from "./watermark-styles";
import { StandardFonts, degrees, rgb } from "@cantoo/pdf-lib";
import { embedRasterImage, loadPdfLibDocument, parseHexColor, parsePageSelection, pdfBlob, stemOf } from "./pdf-shared";
import type { GeneratedPdfOutput } from "./organize-engines";
import { UnicodeInk, loadFontsFor, measureUnicode, needsUnicode } from "./unicode-text";
import { runtimeT } from "@/i18n/runtime";

const winAnsiSafe = (txt: string) => txt.replace(/[^\x20-\x7e\xa0-\xff]/g, " ");

export async function addPageNumbersToPdf(
  file: File,
  options: {
    position: "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left";
    format: string;
    startNumber: number;
    fontSize: number;
    colorHex: string;
    margin: number;
    /** Drag offset, % of the page (x right, y down). */
    offsetX?: number;
    offsetY?: number;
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
    const rawText = formatPageNumber(options.format, num, start + indices.length - 1);
    const text = winAnsiSafe(rawText);
    const [op] = layoutPageNumber({
      text,
      position: options.position,
      size,
      margin,
      color: "#000000",
      offsetX: options.offsetX,
      offsetY: options.offsetY,
      pageW: width,
      pageH: height,
      measure: (sz) => font.widthOfTextAtSize(text, sz),
    });
    if (op.type === "text") page.drawText(op.text, { x: op.x, y: op.y, size, font, color });
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_numbered.pdf`, blob: pdfBlob(saved), pageCount: total };
}

export async function addWatermarkToPdf(
  file: File,
  options: {
    text: string;
    /** Legacy three-way layout; `style` wins when both are given. */
    layout?: "diagonal" | "center" | "tiled";
    style?: string;
    /** Several styles stacked on each page (wins over `style`). */
    styles?: string[];
    font?: WatermarkFont;
    opacity: number;
    fontSize: number;
    /** Degrees; defaults to the style's own angle. */
    rotation?: number;
    colorHex: string;
    /** Drag offset, % of the page (x right, y down). */
    offsetX?: number;
    offsetY?: number;
    shadow?: boolean;
    outline?: boolean;
    outlineColor?: string;
    pages?: string;
    password?: string;
  },
): Promise<GeneratedPdfOutput> {
  const text = (options.text || "CONFIDENTIAL").trim() || "CONFIDENTIAL";
  const uni = needsUnicode(text);
  if (uni) await loadFontsFor(text);
  // one or several styles stacked on each page
  const styleIds = options.styles?.length ? options.styles : [options.style ?? LEGACY_LAYOUT_STYLE[options.layout ?? "diagonal"]];
  const styles = styleIds.map((id) => watermarkStyleById(id));
  const fontKey: WatermarkFont = options.font ?? "sans";
  const doc = await loadPdfLibDocument(file, options.password);
  const font = await doc.embedFont(
    {
      sans: StandardFonts.HelveticaBold,
      serif: StandardFonts.TimesRomanBold,
      mono: StandardFonts.CourierBold,
      script: StandardFonts.TimesRomanBoldItalic,
    }[fontKey],
  );
  const ink = new UnicodeInk(doc);
  const total = doc.getPageCount();
  const indices = parsePageSelection(options.pages, total);
  const baseSize = Math.max(10, Math.min(120, options.fontSize || 44));
  const color = parseHexColor(options.colorHex, [0.4, 0.45, 0.55]);
  const hex = options.colorHex;
  const opacityOf = (style: (typeof styles)[number]) => {
    const raw = options.opacity ?? style.opacity ?? 0.35;
    return Math.max(0.05, Math.min(1, raw > 1 ? raw / 100 : raw));
  };
  const outCol = options.outline ? parseHexColor(options.outlineColor, [0, 0, 0]) : null;

  for (const idx of indices) {
    const page = doc.getPage(idx);
    const { width, height } = page.getSize();
    const ops = styles.flatMap((style) =>
      layoutWatermark({
        text,
        style,
        baseSize,
        opacity: opacityOf(style),
        color: hex,
        font: fontKey,
        angle: Number.isFinite(options.rotation) ? (options.rotation as number) : style.rotation,
        offsetX: options.offsetX,
        offsetY: options.offsetY,
        pageW: width,
        pageH: height,
        measure: (size) =>
          uni
            ? measureUnicode(text, size, { bold: true, serif: fontKey === "serif" || fontKey === "script", italic: fontKey === "script" })
            : font.widthOfTextAtSize(text, size),
      }),
    );
    for (const op of ops) {
      if (op.type === "rect") {
        page.drawRectangle(
          op.fill
            ? { x: op.x, y: op.y, width: op.w, height: op.h, rotate: degrees(op.rot), color, opacity: op.opacity }
            : {
                x: op.x,
                y: op.y,
                width: op.w,
                height: op.h,
                rotate: degrees(op.rot),
                borderColor: color,
                borderWidth: op.border,
                borderOpacity: op.opacity,
              },
        );
      } else {
        const drawTxt = (tx: number, ty: number, col: ReturnType<typeof parseHexColor>, opa: number) => {
          if (uni) {
            ink.draw(page, op.text, {
              x: tx,
              y: ty,
              size: op.size,
              color: col,
              opacity: opa,
              rotate: op.rot,
              bold: true,
              serif: fontKey === "serif" || fontKey === "script",
              italic: fontKey === "script",
            });
          } else {
            page.drawText(op.text, { x: tx, y: ty, size: op.size, font, color: col, opacity: opa, rotate: degrees(op.rot) });
          }
        };
        if (options.shadow) {
          const off = Math.max(1, op.size * 0.035);
          drawTxt(op.x + off, op.y - off, rgb(0, 0, 0), op.opacity * 0.35);
        }
        if (outCol) {
          const d = Math.max(0.8, op.size * 0.03);
          for (const [ox, oy] of [
            [-d, 0],
            [d, 0],
            [0, -d],
            [0, d],
          ]) {
            drawTxt(op.x + ox, op.y + oy, outCol, op.opacity);
          }
        }
        drawTxt(op.x, op.y, color, op.opacity);
      }
    }
  }
  await ink.flush();
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_watermarked.pdf`, blob: pdfBlob(saved), pageCount: total };
}

/** Signs one PDF with any number of signatures, each on its own page and position (percent of the page, top-left origin). */
export async function signPdfWithStamps(
  file: File,
  stamps: {
    page: number;
    x: number;
    y: number;
    w: number;
    /** height / width of the drawn signature (stretched shape); falls back to the image shape */ ratio?: number;
    image: Blob;
  }[],
  password?: string,
): Promise<GeneratedPdfOutput> {
  if (stamps.length === 0) throw new Error(runtimeT("engineErrors.pdf.addAtLeastOneSignature"));
  const doc = await loadPdfLibDocument(file, password);
  const total = doc.getPageCount();
  const cache = new Map<Blob, Awaited<ReturnType<typeof embedRasterImage>>>();
  for (const s of stamps) {
    if (s.page < 1 || s.page > total) continue;
    let img = cache.get(s.image);
    if (!img) {
      img = await embedRasterImage(doc, s.image, "signature.png");
      cache.set(s.image, img);
    }
    const page = doc.getPage(s.page - 1);
    const { width, height } = page.getSize();
    const drawW = Math.max(24, Math.min(width, (s.w / 100) * width));
    const drawH = Math.min(height, drawW * (s.ratio && s.ratio > 0 ? s.ratio : img.height / Math.max(1, img.width)));
    const x = Math.max(0, Math.min(width - drawW, (s.x / 100) * width));
    const y = Math.max(0, Math.min(height - drawH, height - (s.y / 100) * height - drawH));
    page.drawImage(img, { x, y, width: drawW, height: drawH });
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_signed.pdf`, blob: pdfBlob(saved), pageCount: total };
}
