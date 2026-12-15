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

function applyExifOrientation(im: RgbaImage, orient: number): RgbaImage {
  if (orient === 2) return flipRgba(im, true);
  if (orient === 3) return rotateExact(im, 180);
  if (orient === 4) return flipRgba(im, false);
  if (orient === 5) return flipRgba(rotateExact(im, 90), true);
  if (orient === 6) return rotateExact(im, 90);
  if (orient === 7) return flipRgba(rotateExact(im, 270), true);
  if (orient === 8) return rotateExact(im, 270);
  return im;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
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
  return [
    clampByte(hue2rgb(p, q, h + 1 / 3) * 255),
    clampByte(hue2rgb(p, q, h) * 255),
    clampByte(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function adjustColorAndTone(
  im: RgbaImage,
  brightness: number,
  contrast: number,
  saturation: number,
  hue: number,
  gamma: number,
): RgbaImage {
  if (brightness === 0 && contrast === 0 && saturation === 0 && hue === 0 && Math.abs(gamma - 1) < 0.001) {
    return im;
  }
  const bFactor = Math.max(0, 1 + brightness / 100);
  const cFactor = Math.max(0, 1 + contrast / 100);
  const satMult = Math.max(0, 1 + saturation / 100);
  const hueShift = hue / 360;
  const hasTone = brightness !== 0 || contrast !== 0;
  const hasHsl = saturation !== 0 || hue !== 0;
  const hasGamma = Math.abs(gamma - 1) >= 0.001;
  const gammaLut = hasGamma ? new Uint8Array(256) : null;
  if (gammaLut) {
    const gInv = 1 / Math.max(0.1, gamma);
    for (let i = 0; i < 256; i++) gammaLut[i] = clampByte(Math.pow(i / 255, gInv) * 255);
  }

  const out = new Uint8Array(im.rgba);
  for (let i = 0; i < out.length; i += 4) {
    let r = out[i], g = out[i + 1], b = out[i + 2];
    if (hasTone) {
      r = clampByte((r * bFactor - 128) * cFactor + 128);
      g = clampByte((g * bFactor - 128) * cFactor + 128);
      b = clampByte((b * bFactor - 128) * cFactor + 128);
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
    out[i] = r; out[i + 1] = g; out[i + 2] = b;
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
      const r = out[i], g = out[i + 1], b = out[i + 2];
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
  const w = im.width, h = im.height;
  const out = new Uint8Array(im.rgba);
  for (let by = 0; by < h; by += bSize) {
    for (let bx = 0; bx < w; bx += bSize) {
      let r = 0, g = 0, b = 0, a = 0, cnt = 0;
      const xEnd = Math.min(w, bx + bSize), yEnd = Math.min(h, by + bSize);
      for (let y = by; y < yEnd; y++) {
        for (let x = bx; x < xEnd; x++) {
          const si = (y * w + x) * 4;
          r += im.rgba[si]; g += im.rgba[si + 1]; b += im.rgba[si + 2]; a += im.rgba[si + 3];
          cnt++;
        }
      }
      const mr = Math.round(r / cnt), mg = Math.round(g / cnt), mb = Math.round(b / cnt), ma = Math.round(a / cnt);
      for (let y = by; y < yEnd; y++) {
        for (let x = bx; x < xEnd; x++) {
          const di = (y * w + x) * 4;
          out[di] = mr; out[di + 1] = mg; out[di + 2] = mb; out[di + 3] = ma;
        }
      }
    }
  }
  return { width: w, height: h, rgba: out };
}

function applyVignette(im: RgbaImage, strengthPct: number): RgbaImage {
  if (strengthPct <= 0) return im;
  const strength = Math.max(0, Math.min(1, strengthPct / 100));
  const w = im.width, h = im.height;
  const out = new Uint8Array(im.rgba);
  const cx = w / 2, cy = h / 2;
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

export const EDITOR_HANDLERS: Record<string, ImgHandler> = {
  "image-editor": (p, files) => {
    const rotateDeg = String(p.rotate ?? "0");
    const flipMode = String(p.flip ?? "none");
    const straighten = Math.max(-45, Math.min(45, Number(p.straighten ?? 0)));
    const brightness = Math.max(-100, Math.min(100, Number(p.brightness ?? 0)));
    const contrast = Math.max(-100, Math.min(100, Number(p.contrast ?? 0)));
    const saturation = Math.max(-100, Math.min(100, Number(p.saturation ?? 0)));
    const hue = Math.max(-180, Math.min(180, Number(p.hue ?? 0)));
    const gamma = Math.max(0.2, Math.min(3.0, Number(p.gamma ?? 1)));
    const filter = String(p.filter ?? "none");
    const blur = Math.max(0, Math.min(50, Number(p.blur ?? 0)));
    const sharpen = Math.max(0, Math.min(100, Number(p.sharpen ?? 0)));
    const pixelate = Math.max(0, Math.min(64, Number(p.pixelate ?? 0)));
    const vignette = Math.max(0, Math.min(100, Number(p.vignette ?? 0)));
    const borderW = Math.max(0, Math.min(500, Math.round(Number(p.border_width ?? 0))));
    const borderCol = hexRgba(p.border_color, [255, 255, 255, 255]);
    const reqFmt = String(p.format ?? "keep");
    const q = Math.max(1, Math.min(100, Number(p.quality ?? 90)));

    return runImageBatch(files, 20, RASTER_EXT, "image", "edited-images.zip", async (f) => {
      const orient = exifOrientation(f.bytes);
      const dec = await decodeImageEx(f.bytes, f.name);
      let im = orient > 1 ? applyExifOrientation(dec.frames[0], orient) : dec.frames[0];

      if (rotateDeg === "90" || rotateDeg === "180" || rotateDeg === "270") {
        im = rotateExact(im, Number(rotateDeg) as 90 | 180 | 270);
      }
      if (flipMode === "horizontal" || flipMode === "both") im = flipRgba(im, true);
      if (flipMode === "vertical" || flipMode === "both") im = flipRgba(im, false);
      if (straighten !== 0) im = rotateArbitrary(im, straighten, [0, 0, 0, 0], true);

      im = adjustColorAndTone(im, brightness, contrast, saturation, hue, gamma);
      im = applyPresetFilter(im, filter);
      if (blur > 0) im = gaussianBlurRgba(im, blur);
      im = applySharpen(im, sharpen);
      im = applyPixelate(im, pixelate);
      im = applyVignette(im, vignette);

      if (borderW > 0) {
        const nw = im.width + borderW * 2;
        const nh = im.height + borderW * 2;
        checkDim(nw, nh);
        const framed = makeRgbaImage(nw, nh, borderCol);
        compositeOver(framed, im, borderW, borderW);
        im = framed;
      }

      const rawFmt = dec.format.toLowerCase();
      const targetFmt = reqFmt === "keep" || reqFmt === "same" ? (rawFmt === "jpeg" ? "jpg" : rawFmt) : reqFmt;
      const enc = await encodeImageEx(im, targetFmt, { quality: q });
      return { name: `${stemName(f.name)}-edited.${enc.ext}`, bytes: enc.bytes, mime: enc.mime };
    });
  },
};
