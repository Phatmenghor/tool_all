/* Raster & Vector Image Conversion tools (kept subset: jpg/png/webp pairs, svg-to-png, ico-converter). */
import { resizeBilinear } from "../shared/img-canvas";
import {
  RASTER_EXT,
  decodeImageEx,
  encodeIco,
  encodeImageEx,
  hexRgba,
  rasterizeSvg,
  runImageBatch,
  stemName,
  type ImgHandler,
} from "./common";
import { imgWords } from "./kh";

function convertRaster(files: File[], allowed: string[], label: string, targetFmt: string, p: Record<string, unknown>, multiFrame = false) {
  const q = Number(p.quality ?? 85);
  const encQ = targetFmt === "webp" && Boolean(p.lossless) ? 100 : q;
  const bg = hexRgba(p.background, [255, 255, 255, 255]);
  const allFrames = multiFrame && String(p.frames ?? "first") === "all";
  return runImageBatch(files, 20, allowed, label, `converted-${targetFmt}.zip`, async (f) => {
    const dec = await decodeImageEx(f.bytes, f.name, allFrames);
    const stem = stemName(f.name);
    if (dec.frames.length === 1) {
      const fr = dec.frames[0];
      const enc = await encodeImageEx(fr, targetFmt, { quality: encQ, bg });
      return {
        files: [{ name: `${stem}.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }],
        summary: `${fr.width}×${fr.height} px`,
      };
    }
    const frameFiles = await Promise.all(
      dec.frames.map(async (fr, i) => {
        const enc = await encodeImageEx(fr, targetFmt, { quality: encQ, bg });
        return { name: `${stem}-frame-${String(i + 1).padStart(3, "0")}.${enc.ext}`, bytes: enc.bytes, mime: enc.mime };
      }),
    );
    return { files: frameFiles, folder: stem, rowZipName: `${stem}-frames.zip`, summary: imgWords.frames(frameFiles.length) };
  });
}

export const CONVERT_HANDLERS: Record<string, ImgHandler> = {
  "jpg-to-png": (p, f) => convertRaster(f, [".jpg", ".jpeg"], "JPG image", "png", p),
  "png-to-jpg": (p, f) => convertRaster(f, [".png"], "PNG image", "jpg", p),
  "webp-to-png": (p, f) => convertRaster(f, [".webp"], "WebP image", "png", p, true),
  "png-to-webp": (p, f) => convertRaster(f, [".png"], "PNG image", "webp", p),
  "webp-to-jpg": (p, f) => convertRaster(f, [".webp"], "WebP image", "jpg", p, true),
  "jpg-to-webp": (p, f) => convertRaster(f, [".jpg", ".jpeg"], "JPG image", "webp", p),

  "heic-to-jpg": (p, f) => convertRaster(f, [".heic", ".heif"], "HEIC image", "jpg", p),

  "svg-to-png": (p, files) => {
    const reqW = Number(p.width ?? 0) || undefined;
    return runImageBatch(files, 20, [".svg"], "SVG file", "svg-to-png.zip", async (f) => {
      const img = await rasterizeSvg(f.bytes, reqW);
      const enc = await encodeImageEx(img, "png");
      return { name: `${stemName(f.name)}.png`, bytes: enc.bytes, mime: "image/png" };
    });
  },

  "ico-converter": (p, files) => {
    const preset = String(p.sizes ?? "web")
      .trim()
      .toLowerCase();
    const ICO_PRESETS: Record<string, number[]> = {
      web: [16, 32, 48, 64, 128, 256],
      classic: [16, 32, 48],
      small: [16, 32],
      large: [64, 128, 256],
    };
    const sizes =
      ICO_PRESETS[preset] ??
      preset
        .split(",")
        .map((s) => Math.max(16, Math.min(256, parseInt(s.trim(), 10) || 32)))
        .filter((v, i, a) => a.indexOf(v) === i);
    return runImageBatch(
      files,
      20,
      RASTER_EXT,
      "image",
      "icons.zip",
      async (f) => {
        const dec = await decodeImageEx(f.bytes, f.name);
        const src = dec.frames[0];
        const frames = sizes.map((sz) => {
          const r = Math.min(sz / src.width, sz / src.height);
          const nw = Math.max(1, Math.round(src.width * r));
          const nh = Math.max(1, Math.round(src.height * r));
          return resizeBilinear(src, nw, nh);
        });
        return { name: `${stemName(f.name)}.ico`, bytes: encodeIco(frames), mime: "image/x-icon" };
      },
      files.length === 1 ? { sizes } : undefined,
    );
  },
};
