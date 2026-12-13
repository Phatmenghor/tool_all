/* 18 Format Conversion & Encoding tools (port of image_convert.py; HEIC remains SERVER_PYTHON). */
import { resizeBilinear } from "../shared/img-canvas";
import { FileOut } from "../shared/report";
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
  hexRgba,
  rasterizeSvg,
  runImageBatch,
  runImageTextBatch,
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

function convertRaster(
  files: File[],
  allowed: string[],
  label: string,
  targetFmt: string,
  p: Record<string, unknown>,
  multiFrame = false,
): Promise<FileOut> {
  const q = Number(p.quality ?? 85);
  const bg = hexRgba(p.background, [255, 255, 255, 255]);
  const allFrames = multiFrame && String(p.frames ?? "first") === "all";
  return runImageBatch(files, 20, allowed, label, `converted-${targetFmt}.zip`, async (f) => {
    const dec = await decodeImageEx(f.bytes, f.name, allFrames);
    const stem = stemName(f.name);
    if (dec.frames.length === 1) {
      const enc = await encodeImageEx(dec.frames[0], targetFmt, { quality: q, bg });
      return { name: `${stem}.${enc.ext}`, bytes: enc.bytes, mime: enc.mime };
    }
    const frameFiles = await Promise.all(
      dec.frames.map(async (fr, i) => {
        const enc = await encodeImageEx(fr, targetFmt, { quality: q, bg });
        return { name: `${stem}-frame-${String(i + 1).padStart(3, "0")}.${enc.ext}`, bytes: enc.bytes, mime: enc.mime };
      }),
    );
    return { files: frameFiles, folder: stem, rowZipName: `${stem}-frames.zip`, summary: `${frameFiles.length} frames` };
  });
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

  "svg-to-png": (p, files) => {
    const reqW = Number(p.width ?? 0) || undefined;
    return runImageBatch(files, 20, [".svg"], "SVG file", "svg-to-png.zip", async (f) => {
      const img = await rasterizeSvg(f.bytes, reqW);
      const enc = await encodeImageEx(img, "png");
      return { name: `${stemName(f.name)}.png`, bytes: enc.bytes, mime: "image/png" };
    });
  },

  "svg-to-jpg": (p, files) => {
    const reqW = Number(p.width ?? 0) || undefined;
    const bg = hexRgba(p.background, [255, 255, 255, 255]);
    const q = Number(p.quality ?? 85);
    return runImageBatch(files, 20, [".svg"], "SVG file", "svg-to-jpg.zip", async (f) => {
      const img = await rasterizeSvg(f.bytes, reqW);
      const enc = await encodeImageEx(img, "jpg", { quality: q, bg });
      return { name: `${stemName(f.name)}.jpg`, bytes: enc.bytes, mime: "image/jpeg" };
    });
  },

  "ico-converter": (p, files) => {
    const preset = String(p.sizes ?? "16,32,48,64,128,256");
    const sizes = preset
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

  "ico-to-png": (p, files) => {
    const allSizes = Boolean(p.all_sizes);
    const want = String(p.size ?? "largest");
    const singleZip = files[0] ? `${stemName(files[0].name)}-icons.zip` : "ico-to-png.zip";
    return runImageBatch(files, 20, [".ico"], "ICO file", files.length === 1 ? singleZip : "ico-to-png.zip", async (f) => {
      const list = await decodeIcoAll(f.bytes);
      const stem = stemName(f.name);
      if (allSizes) {
        const items = await Promise.all(
          list.map(async (it) => {
            const enc = await encodeImageEx(it.img, "png");
            return { name: `${stem}-${it.img.width}x${it.img.height}.png`, bytes: enc.bytes, mime: "image/png" };
          }),
        );
        return { files: items, folder: stem, rowZipName: `${stem}-icons.zip`, summary: `${items.length} sizes` };
      }
      const picked = want === "largest"
        ? list[0]
        : list.reduce((best, cur) => (Math.abs(cur.size - Number(want)) < Math.abs(best.size - Number(want)) ? cur : best), list[0]);
      const enc = await encodeImageEx(picked.img, "png");
      return { name: `${stem}.png`, bytes: enc.bytes, mime: "image/png" };
    });
  },

  "image-to-base64": (p, files) => {
    const style = String(p.style ?? "datauri");
    return runImageTextBatch(
      files,
      20,
      [...RASTER_EXT, ".svg"],
      "image",
      async (f) => {
        const ext = f.name.split(".").pop()?.toLowerCase() ?? "png";
        if (ext === "svg") {
          const text = new TextDecoder().decode(f.bytes);
          if (!/<svg[\s>]/i.test(text)) {
            throw xErr("INVALID_IMAGE", "The uploaded SVG file is not valid.");
          }
        } else {
          await decodeImageEx(f.bytes, f.name);
        }
        const b64 = toBase64(f.bytes);
        const mime = ext === "svg" ? "image/svg+xml" : MIME_MAP[ext] ?? "image/png";
        const dataUri = `data:${mime};base64,${b64}`;
        const output =
          style === "raw"
            ? b64
            : style === "css"
              ? `background-image: url('${dataUri}');`
              : style === "html"
                ? `<img src="${dataUri}" alt="${stemName(f.name)}" />`
                : dataUri;
        return {
          outputName: `${stemName(f.name)}-base64.txt`,
          mime: "text/plain",
          text: output,
          meta: { chars: output.length, mime },
        };
      },
      "images-base64.txt",
      "text/plain",
    );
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
