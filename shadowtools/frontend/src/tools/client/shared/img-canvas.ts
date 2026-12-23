/* Reusable browser + Node/Vitest RGBA image & canvas helper (no native deps). */
import { decode as decodeFastPng } from "fast-png";
import jpeg from "jpeg-js";
import UPNG from "upng-js";
import { xErr } from "./xkit";
import { runtimeT } from "@/i18n/runtime";

export interface RgbaImage {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export type Rgba = [number, number, number, number];

export function parseHexRgba(hex: unknown, fallback: Rgba = [255, 255, 255, 255]): Rgba {
  const s = String(hex ?? "")
    .trim()
    .replace(/^#/, "");
  if (/^[0-9A-Fa-f]{6}$/.test(s)) {
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), 255];
  }
  if (/^[0-9A-Fa-f]{8}$/.test(s)) {
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), parseInt(s.slice(6, 8), 16)];
  }
  return fallback;
}

export function makeRgbaImage(width: number, height: number, fill: Rgba = [0, 0, 0, 0]): RgbaImage {
  const rgba = new Uint8Array(width * height * 4);
  if (fill[0] || fill[1] || fill[2] || fill[3]) {
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = fill[0];
      rgba[i + 1] = fill[1];
      rgba[i + 2] = fill[2];
      rgba[i + 3] = fill[3];
    }
  }
  return { width, height, rgba };
}

export async function decodeImage(input: File | Uint8Array): Promise<RgbaImage> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(await input.arrayBuffer());
  if (bytes.length < 8) throw xErr("INVALID_IMAGE", runtimeT("engineErrors.shared.theFileIsNotA"));
  // PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    try {
      const dec = UPNG.decode(bytes);
      if (dec.width * dec.height > 16_000_000) throw xErr("IMAGE_TOO_LARGE", runtimeT("engineErrors.shared.theImageIsLargerThan"));
      if (dec.depth < 8 && dec.ctype === 0) {
        const fdec = decodeFastPng(bytes);
        const rgba = new Uint8Array(fdec.width * fdec.height * 4);
        const ppb = 8 / fdec.depth;
        const mask = (1 << fdec.depth) - 1;
        const rowBytes = Math.ceil((fdec.width * fdec.depth) / 8);
        for (let y = 0; y < fdec.height; y++) {
          for (let x = 0; x < fdec.width; x++) {
            const byte = fdec.data[y * rowBytes + Math.floor(x / ppb)];
            const shift = (ppb - 1 - (x % ppb)) * fdec.depth;
            const rawVal = (byte >> shift) & mask;
            const v = Math.round((rawVal / mask) * 255);
            const i = (y * fdec.width + x) * 4;
            rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
            rgba[i + 3] = 255;
          }
        }
        return { width: fdec.width, height: fdec.height, rgba };
      }
      const frames = UPNG.toRGBA8(dec);
      return { width: dec.width, height: dec.height, rgba: new Uint8Array(frames[0]) };
    } catch (e) {
      if (e && typeof (e as { code?: unknown }).code === "string") throw e;
      throw xErr("INVALID_IMAGE", runtimeT("engineErrors.shared.thePngImageCouldNot"));
    }
  }
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    try {
      const dec = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
      if (dec.width * dec.height > 16_000_000) throw xErr("IMAGE_TOO_LARGE", runtimeT("engineErrors.shared.theImageIsLargerThan"));
      return { width: dec.width, height: dec.height, rgba: new Uint8Array(dec.data) };
    } catch (e) {
      if (e && typeof (e as { code?: unknown }).code === "string") throw e;
      throw xErr("INVALID_IMAGE", runtimeT("engineErrors.shared.theJpegImageCouldNot"));
    }
  }
  // Browser fallback (WebP, GIF, BMP, SVG, etc.) via createImageBitmap
  if (typeof createImageBitmap === "function" && typeof document !== "undefined") {
    try {
      const bmp = await createImageBitmap(new Blob([bytes as BlobPart]));
      if (bmp.width * bmp.height > 16_000_000) {
        bmp.close();
        throw xErr("IMAGE_TOO_LARGE", runtimeT("engineErrors.shared.theImageIsLargerThan"));
      }
      const canvas = document.createElement("canvas");
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no 2d");
      ctx.drawImage(bmp, 0, 0);
      bmp.close();
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      return { width: canvas.width, height: canvas.height, rgba: new Uint8Array(data) };
    } catch (e) {
      if (e && typeof (e as { code?: unknown }).code === "string") throw e;
    }
  }
  throw xErr("INVALID_IMAGE", runtimeT("engineErrors.shared.theFileIsNotA"));
}

export async function encodeImage(
  img: RgbaImage,
  fmt: "png" | "jpg" | "webp" = "png",
  bg: [number, number, number] = [255, 255, 255],
  quality = 92,
): Promise<{ bytes: Uint8Array; ext: string; mime: string }> {
  if (fmt === "jpg") {
    const flat = new Uint8Array(img.rgba.length);
    for (let i = 0; i < img.rgba.length; i += 4) {
      const a = img.rgba[i + 3] / 255;
      flat[i] = Math.round(img.rgba[i] * a + bg[0] * (1 - a));
      flat[i + 1] = Math.round(img.rgba[i + 1] * a + bg[1] * (1 - a));
      flat[i + 2] = Math.round(img.rgba[i + 2] * a + bg[2] * (1 - a));
      flat[i + 3] = 255;
    }
    const out = jpeg.encode({ data: flat, width: img.width, height: img.height }, quality);
    return { bytes: new Uint8Array(out.data), ext: "jpg", mime: "image/jpeg" };
  }
  if (fmt === "webp" && typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const id = new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height);
      ctx.putImageData(id, 0, 0);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", quality / 100));
      if (blob) return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: "webp", mime: "image/webp" };
    }
  }
  const ab = UPNG.encode([img.rgba.slice().buffer], img.width, img.height, 0);
  return { bytes: new Uint8Array(ab), ext: "png", mime: "image/png" };
}

export function resizeBilinear(src: RgbaImage, tw: number, th: number): RgbaImage {
  const out = new Uint8Array(tw * th * 4);
  const xr = src.width / tw;
  const yr = src.height / th;
  for (let y = 0; y < th; y++) {
    const sy = Math.min(src.height - 1, Math.max(0, (y + 0.5) * yr - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(src.height - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < tw; x++) {
      const sx = Math.min(src.width - 1, Math.max(0, (x + 0.5) * xr - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(src.width - 1, x0 + 1);
      const fx = sx - x0;
      const i00 = (y0 * src.width + x0) * 4;
      const i10 = (y0 * src.width + x1) * 4;
      const i01 = (y1 * src.width + x0) * 4;
      const i11 = (y1 * src.width + x1) * 4;
      const di = (y * tw + x) * 4;
      for (let c = 0; c < 4; c++) {
        const top = src.rgba[i00 + c] * (1 - fx) + src.rgba[i10 + c] * fx;
        const bot = src.rgba[i01 + c] * (1 - fx) + src.rgba[i11 + c] * fx;
        out[di + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }
  return { width: tw, height: th, rgba: out };
}

export function cropImage(src: RgbaImage, x: number, y: number, w: number, h: number): RgbaImage {
  const out = new Uint8Array(w * h * 4);
  for (let row = 0; row < h; row++) {
    const sy = y + row;
    if (sy < 0 || sy >= src.height) continue;
    const srcStart = (sy * src.width + x) * 4;
    const dstStart = row * w * 4;
    out.set(src.rgba.subarray(srcStart, srcStart + w * 4), dstStart);
  }
  return { width: w, height: h, rgba: out };
}

export function compositeOver(dst: RgbaImage, src: RgbaImage, dx: number, dy: number): void {
  for (let y = 0; y < src.height; y++) {
    const ty = dy + y;
    if (ty < 0 || ty >= dst.height) continue;
    for (let x = 0; x < src.width; x++) {
      const tx = dx + x;
      if (tx < 0 || tx >= dst.width) continue;
      const si = (y * src.width + x) * 4;
      const di = (ty * dst.width + tx) * 4;
      const sa = src.rgba[si + 3] / 255;
      const da = dst.rgba[di + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA <= 0) continue;
      for (let c = 0; c < 3; c++) {
        dst.rgba[di + c] = Math.round((src.rgba[si + c] * sa + dst.rgba[di + c] * da * (1 - sa)) / outA);
      }
      dst.rgba[di + 3] = Math.round(outA * 255);
    }
  }
}

export function fitImage(
  im: RgbaImage,
  w: number,
  h: number,
  mode: "crop" | "pad",
  focus = "center",
  bg: Rgba = [255, 255, 255, 255],
): RgbaImage {
  const fx = focus === "left" ? 0.0 : focus === "right" ? 1.0 : 0.5;
  const fy = focus === "top" ? 0.0 : focus === "bottom" ? 1.0 : 0.5;
  if (mode === "crop") {
    const r = Math.max(w / im.width, h / im.height);
    const nw = Math.max(w, Math.round(im.width * r));
    const nh = Math.max(h, Math.round(im.height * r));
    const resized = resizeBilinear(im, nw, nh);
    const cx = Math.round((nw - w) * fx);
    const cy = Math.round((nh - h) * fy);
    return cropImage(resized, cx, cy, w, h);
  }
  const r = Math.min(w / im.width, h / im.height);
  const nw = Math.max(1, Math.round(im.width * r));
  const nh = Math.max(1, Math.round(im.height * r));
  const resized = resizeBilinear(im, nw, nh);
  const out = makeRgbaImage(w, h, bg);
  compositeOver(out, resized, Math.floor((w - nw) / 2), Math.floor((h - nh) / 2));
  return out;
}

export function fillRect(img: RgbaImage, x0: number, y0: number, x1: number, y1: number, color: Rgba): void {
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(img.width, Math.ceil(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(img.height, Math.ceil(y1));
  const sa = color[3] / 255;
  for (let y = minY; y < maxY; y++) {
    for (let x = minX; x < maxX; x++) {
      const di = (y * img.width + x) * 4;
      if (sa >= 1) {
        img.rgba[di] = color[0];
        img.rgba[di + 1] = color[1];
        img.rgba[di + 2] = color[2];
        img.rgba[di + 3] = 255;
      } else {
        const da = img.rgba[di + 3] / 255;
        const outA = sa + da * (1 - sa);
        if (outA <= 0) continue;
        for (let c = 0; c < 3; c++) {
          img.rgba[di + c] = Math.round((color[c] * sa + img.rgba[di + c] * da * (1 - sa)) / outA);
        }
        img.rgba[di + 3] = Math.round(outA * 255);
      }
    }
  }
}

export function strokeRect(img: RgbaImage, x0: number, y0: number, x1: number, y1: number, color: Rgba, width = 2): void {
  fillRect(img, x0, y0, x1, y0 + width, color);
  fillRect(img, x0, y1 - width, x1, y1, color);
  fillRect(img, x0, y0, x0 + width, y1, color);
  fillRect(img, x1 - width, y0, x1, y1, color);
}

export function tryCanvas2d(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return { canvas, ctx };
}
