/* 18 Format Conversion & Encoding tools (port of image_convert.py; HEIC remains SERVER_PYTHON). */
import { resizeBilinear } from "../shared/img-canvas";
import { FileOut, TextOut } from "../shared/report";
import { needInputs } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import {
  CONVERT_TARGET_EXT,
  MULTI_FRAME_EXT,
  RASTER_EXT,
  checkDim,
  decodeIcoAll,
  decodeImageEx,
  encodeIco,
  encodeImageEx,
  finishFiles,
  hexRgba,
  rasterizeSvg,
  stemName,
  type ImgHandler,
} from "./common";

const MIME_MAP: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  bmp: "image/bmp",
  tiff: "image/tiff",
  tif: "image/tiff",
  gif: "image/gif",
  ico: "image/x-icon",
};

function toBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) {
    s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function convertRaster(
  files: File[],
  allowed: string[],
  label: string,
  targetFmt: string,
  p: Record<string, unknown>,
  multiFrame = false,
): Promise<FileOut> {
  const up = await needInputs(files, 1, 20, allowed, label);
  const q = Number(p.quality ?? 85);
  const bg = hexRgba(p.background, [255, 255, 255, 255]);
  const allFrames = multiFrame && String(p.frames ?? "first") === "all";
  const outputs: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];

  for (const f of up) {
    const dec = await decodeImageEx(f.bytes, f.name, allFrames);
    const stem = stemName(f.name);
    if (dec.frames.length === 1) {
      const enc = await encodeImageEx(dec.frames[0], targetFmt, { quality: q, bg });
      outputs.push({ name: `${stem}.${enc.ext}`, bytes: enc.bytes, mime: enc.mime });
    } else {
      for (let i = 0; i < dec.frames.length; i++) {
        const enc = await encodeImageEx(dec.frames[i], targetFmt, { quality: q, bg });
        outputs.push({ name: `${stem}-frame-${String(i + 1).padStart(3, "0")}.${enc.ext}`, bytes: enc.bytes, mime: enc.mime });
      }
    }
  }
  return finishFiles(outputs, `converted-${targetFmt}.zip`);
}

export const CONVERT_HANDLERS: Record<string, ImgHandler> = {
  "jpg-to-png": (p, f) => convertRaster(f, [".jpg", ".jpeg"], "JPG image", "png", p),
  "png-to-jpg": (p, f) => convertRaster(f, [".png"], "PNG image", "jpg", p),
  "webp-to-png": (p, f) => convertRaster(f, [".webp"], "WebP image", "png", p, true),
  "png-to-webp": (p, f) => convertRaster(f, [".png"], "PNG image", "webp", p),
  "webp-to-jpg": (p, f) => convertRaster(f, [".webp"], "WebP image", "jpg", p, true),
  "jpg-to-webp": (p, f) => convertRaster(f, [".jpg", ".jpeg"], "JPG image", "webp", p),
  "bmp-to-png": (p, f) => convertRaster(f, [".bmp"], "BMP image", "png", p),
  "bmp-to-jpg": (p, f) => convertRaster(f, [".bmp"], "BMP image", "jpg", p),
  "tiff-to-png": (p, f) => convertRaster(f, [".tiff", ".tif"], "TIFF image", "png", p, true),
  "tiff-to-jpg": (p, f) => convertRaster(f, [".tiff", ".tif"], "TIFF image", "jpg", p, true),
  "gif-to-png": (p, f) => convertRaster(f, [".gif"], "GIF image", "png", p, true),
  "gif-to-jpg": (p, f) => convertRaster(f, [".gif"], "GIF image", "jpg", p, true),

  "svg-to-png": async (p, files) => {
    const up = await needInputs(files, 1, 20, [".svg"], "SVG file");
    const reqW = Number(p.width ?? 0) || undefined;
    const items: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
    for (const f of up) {
      const img = await rasterizeSvg(f.bytes, reqW);
      const enc = await encodeImageEx(img, "png");
      items.push({ name: `${stemName(f.name)}.png`, bytes: enc.bytes, mime: "image/png" });
    }
    return finishFiles(items, "svg-to-png.zip");
  },

  "svg-to-jpg": async (p, files) => {
    const up = await needInputs(files, 1, 20, [".svg"], "SVG file");
    const reqW = Number(p.width ?? 0) || undefined;
    const bg = hexRgba(p.background, [255, 255, 255, 255]);
    const q = Number(p.quality ?? 85);
    const items: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
    for (const f of up) {
      const img = await rasterizeSvg(f.bytes, reqW);
      const enc = await encodeImageEx(img, "jpg", { quality: q, bg });
      items.push({ name: `${stemName(f.name)}.jpg`, bytes: enc.bytes, mime: "image/jpeg" });
    }
    return finishFiles(items, "svg-to-jpg.zip");
  },

  "ico-converter": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const src = dec.frames[0];
    const preset = String(p.sizes ?? "16,32,48,64,128,256");
    const sizes = preset
      .split(",")
      .map((s) => Math.max(16, Math.min(256, parseInt(s.trim(), 10) || 32)))
      .filter((v, i, a) => a.indexOf(v) === i);
    const frames = sizes.map((sz) => {
      const r = Math.min(sz / src.width, sz / src.height);
      const nw = Math.max(1, Math.round(src.width * r));
      const nh = Math.max(1, Math.round(src.height * r));
      return resizeBilinear(src, nw, nh);
    });
    const ico = encodeIco(frames);
    return new FileOut(new Blob([ico.slice().buffer], { type: "image/x-icon" }), `${stemName(up[0].name)}.ico`, { sizes });
  },

  "ico-to-png": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".ico"], "ICO file");
    const list = await decodeIcoAll(up[0].bytes);
    const stem = stemName(up[0].name);
    if (Boolean(p.all_sizes)) {
      const items = await Promise.all(
        list.map(async (it) => {
          const enc = await encodeImageEx(it.img, "png");
          return { name: `${stem}-${it.img.width}x${it.img.height}.png`, bytes: enc.bytes, mime: "image/png" };
        }),
      );
      return finishFiles(items, `${stem}-icons.zip`);
    }
    const want = String(p.size ?? "largest");
    const picked = want === "largest"
      ? list[0]
      : list.reduce((best, cur) => (Math.abs(cur.size - Number(want)) < Math.abs(best.size - Number(want)) ? cur : best), list[0]);
    const enc = await encodeImageEx(picked.img, "png");
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: "image/png" }), `${stem}.png`, { width: picked.img.width, height: picked.img.height });
  },

  "image-to-base64": async (p, files) => {
    const up = await needInputs(files, 1, 1, [...RASTER_EXT, ".svg"], "image");
    const b64 = toBase64(up[0].bytes);
    const ext = up[0].name.split(".").pop()?.toLowerCase() ?? "png";
    const mime = ext === "svg" ? "image/svg+xml" : MIME_MAP[ext] ?? "image/png";
    const dataUri = `data:${mime};base64,${b64}`;
    const style = String(p.style ?? "datauri");
    const output =
      style === "raw"
        ? b64
        : style === "css"
          ? `background-image: url('${dataUri}');`
          : style === "html"
            ? `<img src="${dataUri}" alt="${stemName(up[0].name)}" />`
            : dataUri;
    return new TextOut(output, `${stemName(up[0].name)}-base64.txt`, "text/plain", {
      chars: output.length,
      mime,
    });
  },

  "base64-to-image": async (p) => {
    let raw = String(p.data ?? "").trim();
    if (!raw) throw xErr("MISSING_OPTION", "'data' is required.");
    const m = raw.match(/^data:image\/[^;]+;base64,(.+)$/is);
    if (m) raw = m[1];
    raw = raw.replace(/\s+/g, "");
    let bytes: Uint8Array;
    try {
      bytes = fromBase64(raw);
    } catch {
      throw xErr("INVALID_BASE64", "The input is not valid Base64.");
    }
    const dec = await decodeImageEx(bytes);
    checkDim(dec.frames[0].width, dec.frames[0].height);
    const fmt = String(p.format ?? "png");
    const target = fmt === "auto" ? dec.format.toLowerCase() : fmt;
    const enc = await encodeImageEx(dec.frames[0], CONVERT_TARGET_EXT.includes(`.${target}`) ? target : "png");
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: enc.mime }), `decoded-image.${enc.ext}`, {
      width: dec.frames[0].width,
      height: dec.frames[0].height,
    });
  },
};

export { MULTI_FRAME_EXT };
