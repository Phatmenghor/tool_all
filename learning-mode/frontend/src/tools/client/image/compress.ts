/* Image Compression tool. */
import { resizeBilinear } from "../shared/img-canvas";
import { exifOrientation } from "../shared/exif";
import { applyExifOrientation } from "./editor";
import { WEB_IMAGE_EXT, decodeImageEx, encodeImageEx, runImageBatch, stemName, type ImgHandler } from "./common";
import { imgWords } from "./kh";

function downscaleMaxWidth(img: { width: number; height: number; rgba: Uint8Array }, maxWidth: number) {
  if (maxWidth > 0 && img.width > maxWidth) {
    const nh = Math.max(1, Math.round((img.height * maxWidth) / img.width));
    return { img: resizeBilinear(img, maxWidth, nh), resized: true };
  }
  return { img, resized: false };
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export const COMPRESS_HANDLERS: Record<string, ImgHandler> = {
  "compress-image": (p, files) => {
    const maxW = Number(p.max_width ?? 0);
    const q = Math.max(1, Math.min(100, Number(p.quality ?? 75)));
    const reqFmt = String(p.format ?? "keep");
    return runImageBatch(files, 20, WEB_IMAGE_EXT, "image", "compressed-images.zip", async (f) => {
      const orient = exifOrientation(f.bytes);
      const dec = await decodeImageEx(f.bytes, f.name);
      const oriented = orient > 1 ? applyExifOrientation(dec.frames[0], orient) : dec.frames[0];
      const { img: im, resized } = downscaleMaxWidth(oriented, maxW);
      const origFmt = dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase();
      const fmt = reqFmt === "keep" || reqFmt === "same" ? origFmt : reqFmt;
      const sameFormat = reqFmt === "keep" || reqFmt === "same" || fmt === origFmt;
      const pngColors = fmt === "png" ? (q >= 98 ? 0 : Math.max(16, Math.min(256, Math.round(16 + (q / 97) * 240)))) : undefined;
      const enc = await encodeImageEx(im, fmt, { quality: q, colors: pngColors });
      const keptOriginal = sameFormat && !resized && orient <= 1 && enc.bytes.length >= f.bytes.length;
      const finalBytes = keptOriginal ? f.bytes : enc.bytes;

      let summary: string;
      if (keptOriginal) {
        summary = imgWords.keptOriginal();
      } else if (finalBytes.length < f.bytes.length) {
        const savedPct = Math.round(((f.bytes.length - finalBytes.length) / Math.max(1, f.bytes.length)) * 100);
        summary = savedPct >= 1 ? imgWords.saved(savedPct, fmtBytes(f.bytes.length)) : imgWords.from(fmtBytes(f.bytes.length));
      } else {
        summary = imgWords.from(fmtBytes(f.bytes.length));
      }

      return {
        files: [{ name: `${stemName(f.name)}-compressed.${enc.ext}`, bytes: finalBytes, mime: enc.mime }],
        summary,
      };
    });
  },
};
