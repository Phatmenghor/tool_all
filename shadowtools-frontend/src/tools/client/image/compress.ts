/* 5 Image Compression & Web Optimization tools (port of image_compress.py). */
import { quantize, applyPalette } from "gifenc";
import UPNG from "upng-js";
import { resizeBilinear } from "../shared/img-canvas";
import { needInputs } from "../shared/tabular";
import { RASTER_EXT, decodeImageEx, encodeImageEx, finishFiles, hasTransparency, stemName, type ImgHandler } from "./common";

function downscaleMaxWidth(img: { width: number; height: number; rgba: Uint8Array }, maxWidth: number) {
  if (maxWidth > 0 && img.width > maxWidth) {
    const nh = Math.max(1, Math.round((img.height * maxWidth) / img.width));
    return resizeBilinear(img, maxWidth, nh);
  }
  return img;
}

export const COMPRESS_HANDLERS: Record<string, ImgHandler> = {
  "compress-image": async (p, files) => {
    const up = await needInputs(files, 1, 20, RASTER_EXT, "image");
    const maxW = Number(p.max_width ?? 0);
    const q = Number(p.quality ?? 80);
    const reqFmt = String(p.format ?? "same");
    const items: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
    for (const f of up) {
      const dec = await decodeImageEx(f.bytes, f.name);
      const im = downscaleMaxWidth(dec.frames[0], maxW);
      const fmt = reqFmt === "same" ? (dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase()) : reqFmt;
      const enc = await encodeImageEx(im, fmt, { quality: q });
      items.push({ name: `${stemName(f.name)}-compressed.${enc.ext}`, bytes: enc.bytes, mime: enc.mime });
    }
    return finishFiles(items, "compressed-images.zip");
  },

  "compress-jpg": async (p, files) => {
    const up = await needInputs(files, 1, 20, RASTER_EXT, "JPG or image");
    const maxW = Number(p.max_width ?? 0);
    const targetKb = Number(p.target_kb ?? 0);
    let q = Number(p.quality ?? 80);
    const items: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
    for (const f of up) {
      const dec = await decodeImageEx(f.bytes, f.name);
      const im = downscaleMaxWidth(dec.frames[0], maxW);
      let enc = await encodeImageEx(im, "jpg", { quality: q });
      if (targetKb > 0) {
        let lo = 10, hi = q;
        while (lo <= hi && enc.bytes.length > targetKb * 1024) {
          const mid = Math.floor((lo + hi) / 2);
          enc = await encodeImageEx(im, "jpg", { quality: mid });
          if (enc.bytes.length > targetKb * 1024) hi = mid - 5;
          else break;
          q = mid;
        }
      }
      items.push({ name: `${stemName(f.name)}-compressed.jpg`, bytes: enc.bytes, mime: "image/jpeg" });
    }
    return finishFiles(items, "compressed-jpg.zip");
  },

  "compress-png": async (p, files) => {
    const up = await needInputs(files, 1, 20, RASTER_EXT, "PNG or image");
    const maxW = Number(p.max_width ?? 0);
    const colStr = String(p.colors ?? "256");
    const colors = colStr === "lossless" ? 0 : Math.max(2, Math.min(256, parseInt(colStr, 10) || 256));
    const items: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
    for (const f of up) {
      const dec = await decodeImageEx(f.bytes, f.name);
      const im = downscaleMaxWidth(dec.frames[0], maxW);
      let outBytes: Uint8Array;
      if (colors > 0) {
        const alpha = hasTransparency(im);
        const pal = quantize(im.rgba, colors, { format: alpha ? "rgba4444" : "rgb565", clearAlpha: alpha });
        const idx = applyPalette(im.rgba, pal, alpha ? "rgba4444" : "rgb565");
        const quantizedRgba = new Uint8Array(im.rgba.length);
        for (let i = 0; i < idx.length; i++) {
          const c = pal[idx[i]] ?? [0, 0, 0, 255];
          quantizedRgba[i * 4] = c[0];
          quantizedRgba[i * 4 + 1] = c[1];
          quantizedRgba[i * 4 + 2] = c[2];
          quantizedRgba[i * 4 + 3] = c[3] ?? 255;
        }
        outBytes = new Uint8Array(UPNG.encode([quantizedRgba.buffer], im.width, im.height, colors));
      } else {
        outBytes = new Uint8Array(UPNG.encode([im.rgba.slice().buffer], im.width, im.height, 0));
      }
      items.push({ name: `${stemName(f.name)}-compressed.png`, bytes: outBytes, mime: "image/png" });
    }
    return finishFiles(items, "compressed-png.zip");
  },

  "compress-webp": async (p, files) => {
    const up = await needInputs(files, 1, 20, RASTER_EXT, "WebP or image");
    const maxW = Number(p.max_width ?? 0);
    const q = Number(p.quality ?? 80);
    const items: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
    for (const f of up) {
      const dec = await decodeImageEx(f.bytes, f.name);
      const im = downscaleMaxWidth(dec.frames[0], maxW);
      const enc = await encodeImageEx(im, "webp", { quality: Boolean(p.lossless) ? 100 : q });
      items.push({ name: `${stemName(f.name)}-compressed.webp`, bytes: enc.bytes, mime: "image/webp" });
    }
    return finishFiles(items, "compressed-webp.zip");
  },

  "optimize-image-for-web": async (p, files) => {
    const up = await needInputs(files, 1, 20, RASTER_EXT, "image");
    const maxW = Number(p.max_width ?? 1600);
    const q = Number(p.quality ?? 82);
    const reqFmt = String(p.format ?? "auto");
    const items: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
    for (const f of up) {
      const dec = await decodeImageEx(f.bytes, f.name);
      const im = downscaleMaxWidth(dec.frames[0], maxW);
      const fmt = reqFmt === "auto" ? "webp" : reqFmt;
      const enc = await encodeImageEx(im, fmt, { quality: q });
      items.push({ name: `${stemName(f.name)}-compressed.${enc.ext}`, bytes: enc.bytes, mime: enc.mime });
    }
    return finishFiles(items, "web-optimized.zip");
  },
};
