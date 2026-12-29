/* Unified Image Editor & Filters tool (combines rotate, flip, straighten, adjustments, filters, blur, sharpen, pixelate, vignette & border). */
import { compositeOver, makeRgbaImage, type RgbaImage } from "../shared/img-canvas";
import { exifOrientation } from "../shared/exif";
import {
  RASTER_EXT,
  checkDim,
  clampByte,
  decodeImageEx,
  encodeImageEx,
  flipRgba,
  gaussianBlurRgba,
  hexRgba,
  rotateArbitrary,
  rotateExact,
  runImageBatch,
  stemName,
  type ImgHandler,
} from "./common";

export function applyExifOrientation(im: RgbaImage, orient: number): RgbaImage {
  if (orient === 2) return flipRgba(im, true);
  if (orient === 3) return rotateExact(im, 180);
  if (orient === 4) return flipRgba(im, false);
  // rotateExact turns counter-clockwise: 270 is a quarter turn clockwise.
  if (orient === 5) return flipRgba(rotateExact(im, 270), true);
  if (orient === 6) return rotateExact(im, 270);
  if (orient === 7) return flipRgba(rotateExact(im, 90), true);
  if (orient === 8) return rotateExact(im, 90);
  return im;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 1) + 1) % 1;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [clampByte(hue2rgb(p, q, h + 1 / 3) * 255), clampByte(hue2rgb(p, q, h) * 255), clampByte(hue2rgb(p, q, h - 1 / 3) * 255)];
}

function adjustColorAndTone(
  im: RgbaImage,
  brightness: number,
  contrast: number,
  saturation: number,
  hue: number,
  gamma: number,
  exposure = 0,
  temperature = 0,
): RgbaImage {
  if (
    brightness === 0 &&
    contrast === 0 &&
    saturation === 0 &&
    hue === 0 &&
    Math.abs(gamma - 1) < 0.001 &&
    exposure === 0 &&
    temperature === 0
  ) {
    return im;
  }
  const expFactor = exposure === 0 ? 1 : Math.pow(2, exposure / 50);
  const bFactor = Math.max(0, 1 + brightness / 100);
  const cFactor = Math.max(0, 1 + contrast / 100);
  const satMult = Math.max(0, 1 + saturation / 100);
  const hueShift = hue / 360;
  const hasTone = brightness !== 0 || contrast !== 0 || exposure !== 0 || temperature !== 0;
  const hasHsl = saturation !== 0 || hue !== 0;
  const hasGamma = Math.abs(gamma - 1) >= 0.001;
  const gammaLut = hasGamma ? new Uint8Array(256) : null;
  if (gammaLut) {
    const gInv = 1 / Math.max(0.1, gamma);
    for (let i = 0; i < 256; i++) gammaLut[i] = clampByte(Math.pow(i / 255, gInv) * 255);
  }

  const out = new Uint8Array(im.rgba);
  for (let i = 0; i < out.length; i += 4) {
    let r = out[i],
      g = out[i + 1],
      b = out[i + 2];
    if (hasTone) {
      if (exposure !== 0) {
        r *= expFactor;
        g *= expFactor;
        b *= expFactor;
      }
      r = clampByte((r * bFactor - 128) * cFactor + 128 + temperature * 0.45);
      g = clampByte((g * bFactor - 128) * cFactor + 128 + temperature * 0.08);
      b = clampByte((b * bFactor - 128) * cFactor + 128 - temperature * 0.45);
    }
    if (gammaLut) {
      r = gammaLut[r];
      g = gammaLut[g];
      b = gammaLut[b];
    }
    if (hasHsl) {
      const [h, s, l] = rgbToHsl(r, g, b);
      [r, g, b] = hslToRgb(h + hueShift, Math.min(1, s * satMult), l);
    }
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
  }
  return { width: im.width, height: im.height, rgba: out };
}

function applyPresetFilter(im: RgbaImage, filter: string): RgbaImage {
  if (filter === "none") return im;
  const out = new Uint8Array(im.rgba);
  if (filter === "bw") {
    for (let i = 0; i < out.length; i += 4) {
      const lum = 0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2];
      const v = lum >= 128 ? 255 : 0;
      out[i] = out[i + 1] = out[i + 2] = v;
    }
  } else if (filter === "grayscale") {
    for (let i = 0; i < out.length; i += 4) {
      const y = clampByte(0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2]);
      out[i] = out[i + 1] = out[i + 2] = y;
    }
  } else if (filter === "sepia") {
    for (let i = 0; i < out.length; i += 4) {
      const r = out[i],
        g = out[i + 1],
        b = out[i + 2];
      out[i] = clampByte(0.393 * r + 0.769 * g + 0.189 * b);
      out[i + 1] = clampByte(0.349 * r + 0.686 * g + 0.168 * b);
      out[i + 2] = clampByte(0.272 * r + 0.534 * g + 0.131 * b);
    }
  } else if (filter === "invert") {
    for (let i = 0; i < out.length; i += 4) {
      out[i] = 255 - out[i];
      out[i + 1] = 255 - out[i + 1];
      out[i + 2] = 255 - out[i + 2];
    }
  } else if (filter === "duotone") {
    const dark = [25, 25, 112];
    const light = [255, 215, 0];
    for (let i = 0; i < out.length; i += 4) {
      const lum = (0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2]) / 255;
      out[i] = clampByte(dark[0] + (light[0] - dark[0]) * lum);
      out[i + 1] = clampByte(dark[1] + (light[1] - dark[1]) * lum);
      out[i + 2] = clampByte(dark[2] + (light[2] - dark[2]) * lum);
    }
  } else if (filter === "vintage") {
    for (let i = 0; i < out.length; i += 4) {
      const r = out[i],
        g = out[i + 1],
        b = out[i + 2];
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      out[i] = clampByte(16 + (r * 0.55 + sr * 0.45) * 0.92);
      out[i + 1] = clampByte(12 + (g * 0.6 + sg * 0.4) * 0.9);
      out[i + 2] = clampByte(20 + (b * 0.55 + sb * 0.45) * 0.82);
    }
  } else if (filter === "warm") {
    for (let i = 0; i < out.length; i += 4) {
      out[i] = clampByte(out[i] * 1.1 + 8);
      out[i + 1] = clampByte(out[i + 1] * 1.03 + 2);
      out[i + 2] = clampByte(out[i + 2] * 0.88);
    }
  } else if (filter === "cool") {
    for (let i = 0; i < out.length; i += 4) {
      out[i] = clampByte(out[i] * 0.9);
      out[i + 1] = clampByte(out[i + 1] * 1.01);
      out[i + 2] = clampByte(out[i + 2] * 1.12 + 8);
    }
  } else if (filter === "dramatic") {
    for (let i = 0; i < out.length; i += 4) {
      const r = out[i],
        g = out[i + 1],
        b = out[i + 2];
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      out[i] = clampByte((y + (r - y) * 0.65 - 128) * 1.35 + 128);
      out[i + 1] = clampByte((y + (g - y) * 0.65 - 128) * 1.35 + 128);
      out[i + 2] = clampByte((y + (b - y) * 0.65 - 128) * 1.35 + 128);
    }
  } else if (filter === "vivid") {
    for (let i = 0; i < out.length; i += 4) {
      const r = out[i],
        g = out[i + 1],
        b = out[i + 2];
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      out[i] = clampByte((y + (r - y) * 1.35 - 128) * 1.1 + 128);
      out[i + 1] = clampByte((y + (g - y) * 1.35 - 128) * 1.1 + 128);
      out[i + 2] = clampByte((y + (b - y) * 1.35 - 128) * 1.1 + 128);
    }
  } else {
    return im;
  }
  return { width: im.width, height: im.height, rgba: out };
}

function applySharpen(im: RgbaImage, sharpenPct: number): RgbaImage {
  if (sharpenPct <= 0) return im;
  const amount = sharpenPct / 50; // 100 -> 2.0 unsharp strength
  const blurred = gaussianBlurRgba(im, 2);
  const out = new Uint8Array(im.rgba);
  for (let i = 0; i < out.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const diff = im.rgba[i + c] - blurred.rgba[i + c];
      if (Math.abs(diff) >= 3) out[i + c] = clampByte(im.rgba[i + c] + diff * amount);
    }
  }
  return { width: im.width, height: im.height, rgba: out };
}

function applyPixelate(im: RgbaImage, block: number): RgbaImage {
  const bSize = Math.round(block);
  if (bSize <= 1) return im;
  const w = im.width,
    h = im.height;
  const out = new Uint8Array(im.rgba);
  for (let by = 0; by < h; by += bSize) {
    for (let bx = 0; bx < w; bx += bSize) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0,
        cnt = 0;
      const xEnd = Math.min(w, bx + bSize),
        yEnd = Math.min(h, by + bSize);
      for (let y = by; y < yEnd; y++) {
        for (let x = bx; x < xEnd; x++) {
          const si = (y * w + x) * 4;
          r += im.rgba[si];
          g += im.rgba[si + 1];
          b += im.rgba[si + 2];
          a += im.rgba[si + 3];
          cnt++;
        }
      }
      const mr = Math.round(r / cnt),
        mg = Math.round(g / cnt),
        mb = Math.round(b / cnt),
        ma = Math.round(a / cnt);
      for (let y = by; y < yEnd; y++) {
        for (let x = bx; x < xEnd; x++) {
          const di = (y * w + x) * 4;
          out[di] = mr;
          out[di + 1] = mg;
          out[di + 2] = mb;
          out[di + 3] = ma;
        }
      }
    }
  }
  return { width: w, height: h, rgba: out };
}

function applyVignette(im: RgbaImage, strengthPct: number): RgbaImage {
  if (strengthPct <= 0) return im;
  const strength = Math.max(0, Math.min(1, strengthPct / 100));
  const w = im.width,
    h = im.height;
  const out = new Uint8Array(im.rgba);
  const cx = w / 2,
    cy = h / 2;
  const maxR = Math.hypot(cx, cy) * 0.65;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - cx, y - cy);
      const fall = Math.max(0, Math.min(1, (d - maxR * 0.4) / (maxR * 0.8)));
      const mul = 1 - strength * fall * fall;
      const i = (y * w + x) * 4;
      out[i] = clampByte(out[i] * mul);
      out[i + 1] = clampByte(out[i + 1] * mul);
      out[i + 2] = clampByte(out[i + 2] * mul);
    }
  }
  return { width: w, height: h, rgba: out };
}

function applyNoise(im: RgbaImage, amountPct: number): RgbaImage {
  if (amountPct <= 0) return im;
  const amp = Math.max(0, Math.min(100, amountPct)) * 1.2;
  const out = new Uint8Array(im.rgba);
  for (let i = 0; i < out.length; i += 4) {
    let h = (((i >> 2) + 1) * 2654435761) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    const delta = (((h >>> 16) & 0xff) / 255 - 0.5) * amp;
    out[i] = clampByte(out[i] + delta);
    out[i + 1] = clampByte(out[i + 1] + delta);
    out[i + 2] = clampByte(out[i + 2] + delta);
  }
  return { width: im.width, height: im.height, rgba: out };
}

function applyRoundedCorners(im: RgbaImage, radiusPx: number): RgbaImage {
  if (radiusPx <= 0) return im;
  const w = im.width,
    h = im.height;
  const r = Math.min(radiusPx, Math.min(w, h) / 2);
  if (r <= 0.5) return im;
  const out = new Uint8Array(im.rgba);
  const box = Math.ceil(r);
  const corners: Array<[number, number, number, number, number, number, number, number]> = [
    [0, box, 0, box, r, r, -1, -1],
    [w - box, w, 0, box, w - r, r, 1, -1],
    [0, box, h - box, h, r, h - r, -1, 1],
    [w - box, w, h - box, h, w - r, h - r, 1, 1],
  ];
  for (const [x0, x1, y0, y1, cx, cy, sx, sy] of corners) {
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * sx <= 0 || dy * sy <= 0) continue;
        const dist = Math.hypot(dx, dy);
        if (dist > r - 0.5) {
          const alphaScale = Math.max(0, Math.min(1, r + 0.5 - dist));
          const idx = (y * w + x) * 4 + 3;
          out[idx] = clampByte(out[idx] * alphaScale);
        }
      }
    }
  }
  return { width: w, height: h, rgba: out };
}

/** Downscale an image proportionally so its longest edge is <= maxSide (no-op if already smaller). */
export function scalePreviewRgba(im: RgbaImage, maxSide = 560): { image: RgbaImage; scale: number } {
  const longest = Math.max(im.width, im.height);
  if (longest <= maxSide || longest <= 0) return { image: im, scale: 1 };
  const scale = maxSide / longest;
  const nw = Math.max(1, Math.round(im.width * scale));
  const nh = Math.max(1, Math.round(im.height * scale));
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(im.height - 1, Math.floor((y + 0.5) / scale));
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(im.width - 1, Math.floor((x + 0.5) / scale));
      const si = (sy * im.width + sx) * 4;
      const di = (y * nw + x) * 4;
      out[di] = im.rgba[si];
      out[di + 1] = im.rgba[si + 1];
      out[di + 2] = im.rgba[si + 2];
      out[di + 3] = im.rgba[si + 3];
    }
  }
  return { image: { width: nw, height: nh, rgba: out }, scale };
}

const optNum = (v: unknown, fallback: number): number => {
  if (v === undefined || v === "" || v === null) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** Apply every Image Editor transform, tone adjustment, filter preset, effect, and border in exact export order. */
export function applyImageEditorPipeline(im: RgbaImage, p: Record<string, unknown>, scale = 1): RgbaImage {
  const rotateDeg = String(p.rotate ?? "0");
  const flipMode = String(p.flip ?? "none");
  const straighten = Math.max(-45, Math.min(45, optNum(p.straighten, 0)));
  const exposure = Math.max(-100, Math.min(100, optNum(p.exposure, 0)));
  const brightness = Math.max(-100, Math.min(100, optNum(p.brightness, 0)));
  const contrast = Math.max(-100, Math.min(100, optNum(p.contrast, 0)));
  const saturation = Math.max(-100, Math.min(100, optNum(p.saturation, 0)));
  const hue = Math.max(-180, Math.min(180, optNum(p.hue, 0)));
  const gamma = Math.max(0.2, Math.min(3.0, optNum(p.gamma, 1)));
  const temperature = Math.max(-100, Math.min(100, optNum(p.temperature, 0)));
  const filter = String(p.filter ?? "none");
  const rawBlur = Math.max(0, Math.min(50, optNum(p.blur, 0)));
  const blur = rawBlur > 0 ? Math.max(1, rawBlur * scale) : 0;
  const sharpen = Math.max(0, Math.min(100, optNum(p.sharpen, 0)));
  const rawPixelate = Math.max(0, Math.min(64, optNum(p.pixelate, 0)));
  const pixelate = rawPixelate > 1 ? (scale === 1 ? rawPixelate : Math.max(2, Math.round(rawPixelate * scale))) : 0;
  const vignette = Math.max(0, Math.min(100, optNum(p.vignette, 0)));
  const noise = Math.max(0, Math.min(100, optNum(p.noise, 0)));
  const rawCorner = Math.max(0, Math.min(500, optNum(p.corner_radius, 0)));
  const cornerRadius = rawCorner > 0 ? (scale === 1 ? rawCorner : Math.max(1, rawCorner * scale)) : 0;
  const rawBorderW = Math.max(0, Math.min(500, Math.round(optNum(p.border_width, 0))));
  const borderW = rawBorderW > 0 ? (scale === 1 ? rawBorderW : Math.max(1, Math.round(rawBorderW * scale))) : 0;
  const borderCol = hexRgba(p.border_color, [255, 255, 255, 255]);

  let out = im;
  if (rotateDeg === "90" || rotateDeg === "180" || rotateDeg === "270") {
    out = rotateExact(out, rotateDeg === "90" ? 270 : rotateDeg === "270" ? 90 : 180);
  }
  if (flipMode === "horizontal" || flipMode === "both") out = flipRgba(out, true);
  if (flipMode === "vertical" || flipMode === "both") out = flipRgba(out, false);
  if (straighten !== 0) out = rotateArbitrary(out, straighten, [0, 0, 0, 0], true);

  out = adjustColorAndTone(out, brightness, contrast, saturation, hue, gamma, exposure, temperature);
  out = applyPresetFilter(out, filter);
  if (blur > 0) out = gaussianBlurRgba(out, blur);
  out = applySharpen(out, sharpen);
  out = applyPixelate(out, pixelate);
  out = applyVignette(out, vignette);
  out = applyNoise(out, noise);
  out = applyRoundedCorners(out, cornerRadius);

  if (borderW > 0) {
    const nw = out.width + borderW * 2;
    const nh = out.height + borderW * 2;
    checkDim(nw, nh);
    const framed = makeRgbaImage(nw, nh, borderCol);
    compositeOver(framed, out, borderW, borderW);
    out = framed;
  }
  return out;
}

export const EDITOR_HANDLERS: Record<string, ImgHandler> = {
  "image-editor": (p, files) => {
    const reqFmt = String(p.format ?? "keep");
    const q = Math.max(1, Math.min(100, optNum(p.quality, 90)));

    return runImageBatch(files, 20, RASTER_EXT, "image", "edited-images.zip", async (f) => {
      const orient = exifOrientation(f.bytes);
      const dec = await decodeImageEx(f.bytes, f.name);
      const oriented = orient > 1 ? applyExifOrientation(dec.frames[0], orient) : dec.frames[0];
      const im = applyImageEditorPipeline(oriented, p, 1);

      const rawFmt = dec.format.toLowerCase();
      const targetFmt = reqFmt === "keep" || reqFmt === "same" ? (rawFmt === "jpeg" ? "jpg" : rawFmt) : reqFmt;
      const enc = await encodeImageEx(im, targetFmt, { quality: q });
      return { name: `${stemName(f.name)}-edited.${enc.ext}`, bytes: enc.bytes, mime: enc.mime };
    });
  },
};
