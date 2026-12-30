/* Image Resize & Crop tools. */
import { cropImage, resizeBilinear } from "../shared/img-canvas";
import { exifOrientation } from "../shared/exif";
import { applyExifOrientation } from "./editor";
import { RASTER_EXT, checkDim, decodeImageEx, encodeImageEx, runImageBatch, stemName, type ImgHandler } from "./common";

export function computeResizeTarget(srcW: number, srcH: number, p: Record<string, unknown>): [number, number] {
  const mode = String(p.mode ?? "pixels");
  const keepAspect = p.keep_aspect === undefined ? true : Boolean(p.keep_aspect);
  const noUpscale = Boolean(p.no_upscale);
  let w = srcW;
  let h = srcH;
  if (mode === "percent") {
    const pct = Math.max(1, Number(p.percent ?? 50)) / 100;
    w = Math.max(1, Math.round(srcW * pct));
    h = Math.max(1, Math.round(srcH * pct));
  } else {
    const reqW = Math.round(Number(p.width ?? 0));
    const reqH = Math.round(Number(p.height ?? 0));
    if (keepAspect) {
      if (reqW > 0 && reqH > 0) {
        const s = Math.min(reqW / srcW, reqH / srcH);
        w = Math.max(1, Math.round(srcW * s));
        h = Math.max(1, Math.round(srcH * s));
      } else if (reqW > 0) {
        w = reqW;
        h = Math.max(1, Math.round((srcH * reqW) / srcW));
      } else if (reqH > 0) {
        h = reqH;
        w = Math.max(1, Math.round((srcW * reqH) / srcH));
      }
    } else {
      if (reqW > 0) w = reqW;
      if (reqH > 0) h = reqH;
    }
  }
  if (noUpscale && (w > srcW || h > srcH)) {
    if (mode === "percent" || keepAspect) {
      const s = Math.min(srcW / w, srcH / h);
      w = Math.max(1, Math.round(w * s));
      h = Math.max(1, Math.round(h * s));
    } else {
      w = Math.min(w, srcW);
      h = Math.min(h, srcH);
    }
  }
  checkDim(w, h);
  return [w, h];
}

export const TRANSFORM_HANDLERS: Record<string, ImgHandler> = {
  "resize-image": (p, files) => {
    const reqFmt = String(p.format ?? "same");
    const q = Number(p.quality ?? 85);
    return runImageBatch(files, 20, RASTER_EXT, "image", "resized-images.zip", async (f) => {
      const orient = exifOrientation(f.bytes);
      const dec = await decodeImageEx(f.bytes, f.name);
      const src = orient > 1 ? applyExifOrientation(dec.frames[0], orient) : dec.frames[0];
      const [tw, th] = computeResizeTarget(src.width, src.height, p);
      const out = resizeBilinear(src, tw, th);
      const fmt =
        reqFmt === "same" || reqFmt === "keep" ? (dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase()) : reqFmt;
      const enc = await encodeImageEx(out, fmt, { quality: q });
      return {
        files: [{ name: `${stemName(f.name)}-resized.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }],
        summary: `${src.width}×${src.height} → ${tw}×${th} px`,
      };
    });
  },

  "crop-image": (p, files) =>
    runImageBatch(files, 20, RASTER_EXT, "image", "cropped-images.zip", async (f) => {
      const dec = await decodeImageEx(f.bytes, f.name);
      const orient = exifOrientation(f.bytes);
      const im = orient > 1 ? applyExifOrientation(dec.frames[0], orient) : dec.frames[0];
      const unit = String(p.unit ?? "percent");
      const rx = unit === "pixels" ? Number(p.x ?? 0) : (Number(p.x ?? 0) / 100) * im.width;
      const ry = unit === "pixels" ? Number(p.y ?? 0) : (Number(p.y ?? 0) / 100) * im.height;
      const rw = unit === "pixels" ? Number(p.width ?? im.width) : (Number(p.width ?? 100) / 100) * im.width;
      const rh = unit === "pixels" ? Number(p.height ?? im.height) : (Number(p.height ?? 100) / 100) * im.height;
      const x = Math.max(0, Math.min(im.width - 1, Math.round(rx)));
      const y = Math.max(0, Math.min(im.height - 1, Math.round(ry)));
      const w = Math.max(1, Math.min(im.width - x, Math.round(rw)));
      const h = Math.max(1, Math.min(im.height - y, Math.round(rh)));
      const out = cropImage(im, x, y, w, h);
      const enc = await encodeImageEx(out, dec.format.toLowerCase());
      return { name: `${stemName(f.name)}-cropped.${enc.ext}`, bytes: enc.bytes, mime: enc.mime };
    }),
};
