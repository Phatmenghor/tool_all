/* 5 Watermark, Text Overlay, Region Blur & Metadata tools (port of image_privacy.py). */
import { cropImage, compositeOver, tryCanvas2d, type RgbaImage } from "../shared/img-canvas";
import { FileOut, TextOut } from "../shared/report";
import { asciiName, needInputs } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import { RASTER_EXT, decodeImageEx, encodeImageEx, finishFiles, gaussianBlurRgba, hexRgba, stemName, type ImgHandler } from "./common";

function paintLabel(img: RgbaImage, text: string, x: number, y: number, pxSize: number, color: [number, number, number, number], opacity = 1, outline = false, outlineColor: [number, number, number, number] = [0, 0, 0, 255]): RgbaImage {
  const out: RgbaImage = { width: img.width, height: img.height, rgba: new Uint8Array(img.rgba) };
  const ctxInfo = tryCanvas2d(img.width, img.height);
  if (ctxInfo) {
    ctxInfo.ctx.putImageData(new ImageData(new Uint8ClampedArray(out.rgba), img.width, img.height), 0, 0);
    ctxInfo.ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
    ctxInfo.ctx.font = `bold ${pxSize}px sans-serif`;
    ctxInfo.ctx.textBaseline = "top";
    if (outline) {
      ctxInfo.ctx.strokeStyle = `rgba(${outlineColor[0]},${outlineColor[1]},${outlineColor[2]},${outlineColor[3] / 255})`;
      ctxInfo.ctx.lineWidth = Math.max(2, Math.round(pxSize / 12));
      ctxInfo.ctx.strokeText(text, x, y);
    }
    ctxInfo.ctx.fillStyle = `rgba(${color[0]},${color[1]},${color[2]},${color[3] / 255})`;
    ctxInfo.ctx.fillText(text, x, y);
    out.rgba.set(ctxInfo.ctx.getImageData(0, 0, img.width, img.height).data);
    return out;
  }
  // Headless bitmap stamp bar fallback
  const bw = Math.min(img.width - x, Math.max(8, Math.round(text.length * pxSize * 0.6)));
  const bh = Math.min(img.height - y, Math.max(6, Math.round(pxSize)));
  const sa = (color[3] / 255) * opacity;
  for (let py = Math.max(0, y); py < Math.min(img.height, y + bh); py++) {
    for (let px = Math.max(0, x); px < Math.min(img.width, x + bw); px++) {
      const i = (py * img.width + px) * 4;
      out.rgba[i] = Math.round(color[0] * sa + out.rgba[i] * (1 - sa));
      out.rgba[i + 1] = Math.round(color[1] * sa + out.rgba[i + 1] * (1 - sa));
      out.rgba[i + 2] = Math.round(color[2] * sa + out.rgba[i + 2] * (1 - sa));
    }
  }
  return out;
}

export const PRIVACY_HANDLERS: Record<string, ImgHandler> = {
  "watermark-image": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    let im = dec.frames[0];
    const txt = String(p.text ?? "").trim();
    if (!txt) throw xErr("EMPTY_INPUT", "Please enter watermark text.");
    const sz = Math.max(8, Number(p.size ?? 28));
    const op = Math.max(0, Math.min(1, Number(p.opacity ?? 40) / 100));
    const col = hexRgba(p.color, [255, 255, 255, 255]);
    const layout = String(p.layout ?? "single");
    if (layout === "tile" || layout === "tiled") {
      const stepX = Math.max(40, Math.round(txt.length * sz * 0.8 + sz * 2));
      const stepY = Math.max(32, Math.round(sz * 3));
      for (let yy = 10; yy < im.height; yy += stepY) {
        for (let xx = 10; xx < im.width; xx += stepX) {
          im = paintLabel(im, txt, xx, yy, sz, col, op);
        }
      }
    } else {
      const pos = String(p.position ?? "bottom-right");
      const estW = Math.min(im.width - 16, Math.round(txt.length * sz * 0.55));
      const x = pos.includes("left") ? 16 : pos.includes("center") ? Math.max(0, Math.floor((im.width - estW) / 2)) : Math.max(8, im.width - estW - 16);
      const y = pos.includes("top") ? 16 : pos.includes("center") ? Math.max(0, Math.floor((im.height - sz) / 2)) : Math.max(8, im.height - sz - 16);
      im = paintLabel(im, txt, x, y, sz, col, op);
    }
    const enc = await encodeImageEx(im, dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-watermarked.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "add-text-to-image": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    let im = dec.frames[0];
    const txt = String(p.text ?? "").trim();
    if (!txt) throw xErr("EMPTY_INPUT", "Please enter text to add.");
    const sz = Math.max(8, Number(p.size ?? 32));
    const col = hexRgba(p.color, [255, 255, 255, 255]);
    const outlineCol = hexRgba(p.outline_color, [0, 0, 0, 255]);
    const pos = String(p.position ?? "bottom");
    const y = pos === "top" ? 16 : pos === "center" ? Math.max(0, Math.floor((im.height - sz) / 2)) : Math.max(8, im.height - sz - 16);
    im = paintLabel(im, txt, 16, y, sz, col, 1, Boolean(p.outline ?? true), outlineCol);
    const enc = await encodeImageEx(im, dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-text.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "blur-image-region": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const im = dec.frames[0];
    const rx = Math.max(0, Math.min(im.width - 1, Math.round((Number(p.x ?? 25) / 100) * im.width)));
    const ry = Math.max(0, Math.min(im.height - 1, Math.round((Number(p.y ?? 25) / 100) * im.height)));
    const rw = Math.max(1, Math.min(im.width - rx, Math.round((Number(p.width ?? 50) / 100) * im.width)));
    const rh = Math.max(1, Math.min(im.height - ry, Math.round((Number(p.height ?? 50) / 100) * im.height)));
    const patch = cropImage(im, rx, ry, rw, rh);
    const str = Math.max(2, Math.round(Number(p.strength ?? 15)));
    let censored: RgbaImage;
    if (String(p.style ?? "blur") === "pixelate") {
      const out = new Uint8Array(patch.rgba);
      for (let by = 0; by < rh; by += str) {
        for (let bx = 0; bx < rw; bx += str) {
          const si = (by * rw + bx) * 4;
          for (let y = by; y < Math.min(rh, by + str); y++) {
            for (let x = bx; x < Math.min(rw, bx + str); x++) {
              const di = (y * rw + x) * 4;
              out[di] = patch.rgba[si]; out[di + 1] = patch.rgba[si + 1]; out[di + 2] = patch.rgba[si + 2]; out[di + 3] = patch.rgba[si + 3];
            }
          }
        }
      }
      censored = { width: rw, height: rh, rgba: out };
    } else {
      censored = gaussianBlurRgba(patch, str);
    }
    const base: RgbaImage = { width: im.width, height: im.height, rgba: new Uint8Array(im.rgba) };
    compositeOver(base, censored, rx, ry);
    const enc = await encodeImageEx(base, dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-redacted.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "strip-image-metadata": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const reqFmt = String(p.format ?? "same");
    const fmt = reqFmt === "same" ? (dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase()) : reqFmt;
    const enc = await encodeImageEx(dec.frames[0], fmt, { quality: Number(p.quality ?? 90) });
    return finishFiles([{ name: `${stemName(up[0].name)}-clean.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "image-metadata-viewer": async (_p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const im = dec.frames[0];
    const exif: Record<string, string> = {};
    try {
      const ExifReader = await import("exifreader");
      const expanded = ExifReader.load(up[0].bytes.slice().buffer, { expanded: true }) as { exif?: Record<string, { description?: unknown }> };
      for (const [k, v] of Object.entries(expanded.exif ?? {})) {
        if (k === "MakerNote" || k === "UserComment") continue;
        if (v && typeof v === "object" && "description" in v && v.description !== undefined) {
          exif[k] = String(v.description).slice(0, 120);
        }
      }
    } catch { /* no EXIF */ }
    const payload = {
      file: asciiName(up[0].name),
      format: dec.format,
      width: im.width,
      height: im.height,
      mode: dec.mode,
      bytes: up[0].bytes.length,
      hasTransparency: dec.hasAlpha || dec.mode.includes("A"),
      frames: dec.frames.length,
      dpi: dec.dpi,
      hasColourProfile: false,
      hasLocation: false,
      exif,
      gps: {},
    };
    return new TextOut(JSON.stringify(payload, null, 2), "image-metadata.json", "application/json", { images: 1, hasLocation: false });
  },
};
