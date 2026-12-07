/* 11 Image Resize, Crop, Rotate & Geometry tools (port of image_transform.py). */
import { cropImage, makeRgbaImage, resizeBilinear, compositeOver, type RgbaImage } from "../shared/img-canvas";
import { needInputs } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import { RASTER_EXT, checkDim, decodeImageEx, encodeImageEx, finishFiles, flipRgba, hexRgba, rotateArbitrary, stemName, type ImgHandler } from "./common";

function computeResizeTarget(src: RgbaImage, p: Record<string, unknown>): [number, number] {
  const mode = String(p.mode ?? "dimensions");
  let w = src.width, h = src.height;
  if (mode === "percent") {
    const pct = Math.max(1, Number(p.percent ?? 50)) / 100;
    w = Math.max(1, Math.round(src.width * pct));
    h = Math.max(1, Math.round(src.height * pct));
  } else {
    const reqW = Math.round(Number(p.width ?? 0));
    const reqH = Math.round(Number(p.height ?? 0));
    if (Boolean(p.keep_aspect ?? true)) {
      if (reqW > 0 && reqH > 0) {
        const s = Math.min(reqW / src.width, reqH / src.height);
        w = Math.max(1, Math.round(src.width * s));
        h = Math.max(1, Math.round(src.height * s));
      } else if (reqW > 0) {
        w = reqW;
        h = Math.max(1, Math.round((src.height * reqW) / src.width));
      } else if (reqH > 0) {
        h = reqH;
        w = Math.max(1, Math.round((src.width * reqH) / src.height));
      }
    } else {
      w = reqW > 0 ? reqW : src.width;
      h = reqH > 0 ? reqH : src.height;
    }
  }
  if (Boolean(p.no_upscale)) {
    w = Math.min(w, src.width);
    h = Math.min(h, src.height);
  }
  checkDim(w, h);
  return [w, h];
}

async function runResize(p: Record<string, unknown>, files: File[], maxFiles: number) {
  const up = await needInputs(files, 1, maxFiles, RASTER_EXT, "image");
  const items: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
  for (const f of up) {
    const dec = await decodeImageEx(f.bytes, f.name);
    const src = dec.frames[0];
    const [tw, th] = computeResizeTarget(src, p);
    const out = tw === src.width && th === src.height ? src : resizeBilinear(src, tw, th);
    const fmt = dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase();
    const enc = await encodeImageEx(out, fmt);
    items.push({ name: `${stemName(f.name)}-resized.${enc.ext}`, bytes: enc.bytes, mime: enc.mime });
  }
  return finishFiles(items, "resized-images.zip");
}

function colorDistSq(a: Uint8Array, i: number, ref: [number, number, number, number]): number {
  const dr = a[i] - ref[0], dg = a[i + 1] - ref[1], db = a[i + 2] - ref[2], da = a[i + 3] - ref[3];
  return dr * dr + dg * dg + db * db + da * da;
}

export const TRANSFORM_HANDLERS: Record<string, ImgHandler> = {
  "resize-image": (p, f) => runResize(p, f, 1),
  "bulk-resize-images": (p, f) => runResize(p, f, 20),

  "crop-image": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const im = dec.frames[0];
    const unit = String(p.unit ?? "px");
    const pxX = unit === "percent" ? Math.round((Number(p.x ?? 0) / 100) * im.width) : Math.round(Number(p.x ?? 0));
    const pxY = unit === "percent" ? Math.round((Number(p.y ?? 0) / 100) * im.height) : Math.round(Number(p.y ?? 0));
    const pxW = unit === "percent" ? Math.round((Number(p.width ?? 100) / 100) * im.width) : Math.round(Number(p.width ?? im.width));
    const pxH = unit === "percent" ? Math.round((Number(p.height ?? 100) / 100) * im.height) : Math.round(Number(p.height ?? im.height));
    const x0 = Math.max(0, Math.min(im.width - 1, pxX));
    const y0 = Math.max(0, Math.min(im.height - 1, pxY));
    const cw = Math.max(1, Math.min(im.width - x0, pxW));
    const ch = Math.max(1, Math.min(im.height - y0, pxH));
    const out = cropImage(im, x0, y0, cw, ch);
    const enc = await encodeImageEx(out, dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-cropped.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "aspect-ratio-cropper": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const im = dec.frames[0];
    const parts = String(p.ratio ?? "16:9").split(":");
    const rw = Math.max(1, Number(parts[0]) || 1), rh = Math.max(1, Number(parts[1]) || 1);
    const targetRatio = rw / rh;
    const curRatio = im.width / im.height;
    let cw = im.width, ch = im.height;
    if (curRatio > targetRatio) cw = Math.max(1, Math.round(im.height * targetRatio));
    else ch = Math.max(1, Math.round(im.width / targetRatio));
    const anchor = String(p.anchor ?? "center");
    const x0 = anchor === "left" ? 0 : anchor === "right" ? im.width - cw : Math.floor((im.width - cw) / 2);
    const y0 = anchor === "top" ? 0 : anchor === "bottom" ? im.height - ch : Math.floor((im.height - ch) / 2);
    const out = cropImage(im, x0, y0, cw, ch);
    const enc = await encodeImageEx(out, dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-cropped.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "rotate-image": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const angle = Number(p.angle ?? 90);
    const transp = Boolean(p.transparent);
    const bg: [number, number, number, number] = transp ? [0, 0, 0, 0] : hexRgba(p.background, [255, 255, 255, 255]);
    const out = rotateArbitrary(dec.frames[0], angle, bg, true);
    const fmt = transp ? "png" : dec.format.toLowerCase();
    const enc = await encodeImageEx(out, fmt);
    return finishFiles([{ name: `${stemName(up[0].name)}-rotated.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "flip-image": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const dir = String(p.direction ?? "horizontal");
    let im = dec.frames[0];
    if (dir === "horizontal" || dir === "both") im = flipRgba(im, true);
    if (dir === "vertical" || dir === "both") im = flipRgba(im, false);
    const enc = await encodeImageEx(im, dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-flipped.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "auto-orient-image": async (_p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    let orient = 1;
    try {
      const ExifReader = await import("exifreader");
      const tags = ExifReader.load(up[0].bytes.slice().buffer) as Record<string, { value?: unknown }>;
      const v = Number(tags.Orientation?.value ?? 1);
      if (v >= 1 && v <= 8) orient = v;
    } catch { /* no EXIF orientation */ }
    let im = dec.frames[0];
    if (orient === 2) im = flipRgba(im, true);
    else if (orient === 3) im = rotateArbitrary(im, 180, [0, 0, 0, 0], true);
    else if (orient === 4) im = flipRgba(im, false);
    else if (orient === 5) im = flipRgba(rotateArbitrary(im, 90, [0, 0, 0, 0], true), true);
    else if (orient === 6) im = rotateArbitrary(im, 90, [0, 0, 0, 0], true);
    else if (orient === 7) im = flipRgba(rotateArbitrary(im, 270, [0, 0, 0, 0], true), true);
    else if (orient === 8) im = rotateArbitrary(im, 270, [0, 0, 0, 0], true);
    const enc = await encodeImageEx(im, dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-upright.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "straighten-image": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const im = dec.frames[0];
    const angle = Number(p.angle ?? 0);
    const transp = Boolean(p.transparent);
    const bg: [number, number, number, number] = transp ? [0, 0, 0, 0] : hexRgba(p.background, [255, 255, 255, 255]);
    let out = rotateArbitrary(im, angle, bg, true);
    if (Boolean(p.crop ?? true) && angle !== 0) {
      const rad = (Math.abs(angle) * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
      const innerW = Math.max(1, Math.floor(im.width * cos - im.height * sin));
      const innerH = Math.max(1, Math.floor(im.height * cos - im.width * sin));
      if (innerW > 2 && innerH > 2 && innerW <= out.width && innerH <= out.height) {
        out = cropImage(out, Math.floor((out.width - innerW) / 2), Math.floor((out.height - innerH) / 2), innerW, innerH);
      }
    }
    const enc = await encodeImageEx(out, transp ? "png" : dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-straightened.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "add-image-border": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const im = dec.frames[0];
    const bw = Math.max(1, Math.min(500, Math.round(Number(p.width ?? 20))));
    const color = hexRgba(p.color, [255, 255, 255, 255]);
    const nw = im.width + bw * 2, nh = im.height + bw * 2;
    checkDim(nw, nh);
    const canvas = makeRgbaImage(nw, nh, color);
    compositeOver(canvas, im, bw, bw);
    const enc = await encodeImageEx(canvas, dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-border.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "pad-image-to-square": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    let im = dec.frames[0];
    const req = Math.round(Number(p.size ?? 0));
    const side = req > 0 ? req : Math.max(im.width, im.height);
    checkDim(side, side);
    if (req > 0) {
      const r = Math.min(side / im.width, side / im.height);
      im = resizeBilinear(im, Math.max(1, Math.round(im.width * r)), Math.max(1, Math.round(im.height * r)));
    }
    const transp = Boolean(p.transparent);
    const bg: [number, number, number, number] = transp ? [0, 0, 0, 0] : hexRgba(p.background, [255, 255, 255, 255]);
    const canvas = makeRgbaImage(side, side, bg);
    compositeOver(canvas, im, Math.floor((side - im.width) / 2), Math.floor((side - im.height) / 2));
    const enc = await encodeImageEx(canvas, transp ? "png" : dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-square.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },

  "trim-image-whitespace": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const im = dec.frames[0];
    const tol = Math.max(0, Number(p.tolerance ?? 15));
    const thr = tol * tol * 4;
    const ref: [number, number, number, number] = [im.rgba[0], im.rgba[1], im.rgba[2], im.rgba[3]];
    let x0 = im.width, y0 = im.height, x1 = -1, y1 = -1;
    for (let y = 0; y < im.height; y++) {
      for (let x = 0; x < im.width; x++) {
        const idx = (y * im.width + x) * 4;
        if (colorDistSq(im.rgba, idx, ref) > thr) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < x0 || y1 < y0) throw xErr("NOTHING_TO_TRIM", "The entire image matches the corner colour.");
    const pad = Math.max(0, Math.round(Number(p.padding ?? 0)));
    const cx0 = Math.max(0, x0 - pad), cy0 = Math.max(0, y0 - pad);
    const cx1 = Math.min(im.width, x1 + 1 + pad), cy1 = Math.min(im.height, y1 + 1 + pad);
    const out = cropImage(im, cx0, cy0, cx1 - cx0, cy1 - cy0);
    const enc = await encodeImageEx(out, dec.format.toLowerCase());
    return finishFiles([{ name: `${stemName(up[0].name)}-trimmed.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
  },
};
