/* 12 Colour Filters, Convolutions & Adjustments (port of image_filters.py). */
import { type RgbaImage } from "../shared/img-canvas";
import { needInputs } from "../shared/tabular";
import { RASTER_EXT, clampByte, decodeImageEx, encodeImageEx, finishFiles, gaussianBlurRgba, hexRgba, stemName, type ImgHandler } from "./common";

function boxBlurRgba(img: RgbaImage, radius: number): RgbaImage {
  const r = Math.max(1, Math.min(30, Math.round(radius)));
  const { width: w, height: h, rgba } = img;
  const tmp = new Uint8Array(rgba.length);
  const win = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let c0 = 0, c1 = 0, c2 = 0, c3 = 0;
      for (let k = -r; k <= r; k++) {
        const sx = Math.max(0, Math.min(w - 1, x + k));
        const si = (y * w + sx) * 4;
        c0 += rgba[si]; c1 += rgba[si + 1]; c2 += rgba[si + 2]; c3 += rgba[si + 3];
      }
      const di = (y * w + x) * 4;
      tmp[di] = Math.round(c0 / win); tmp[di + 1] = Math.round(c1 / win); tmp[di + 2] = Math.round(c2 / win); tmp[di + 3] = Math.round(c3 / win);
    }
  }
  const out = new Uint8Array(rgba.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let c0 = 0, c1 = 0, c2 = 0, c3 = 0;
      for (let k = -r; k <= r; k++) {
        const sy = Math.max(0, Math.min(h - 1, y + k));
        const si = (sy * w + x) * 4;
        c0 += tmp[si]; c1 += tmp[si + 1]; c2 += tmp[si + 2]; c3 += tmp[si + 3];
      }
      const di = (y * w + x) * 4;
      out[di] = Math.round(c0 / win); out[di + 1] = Math.round(c1 / win); out[di + 2] = Math.round(c2 / win); out[di + 3] = Math.round(c3 / win);
    }
  }
  return { width: w, height: h, rgba: out };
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
  return [clampByte(hue2rgb(p, q, h + 1 / 3) * 255), clampByte(hue2rgb(p, q, h) * 255), clampByte(hue2rgb(p, q, h - 1 / 3) * 255)];
}

async function mapSingle(files: File[], suffix: string, transform: (im: RgbaImage) => RgbaImage) {
  const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
  const dec = await decodeImageEx(up[0].bytes, up[0].name);
  const out = transform(dec.frames[0]);
  const enc = await encodeImageEx(out, dec.format.toLowerCase());
  return finishFiles([{ name: `${stemName(up[0].name)}-${suffix}.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }]);
}

export const FILTER_HANDLERS: Record<string, ImgHandler> = {
  "grayscale-image": (p, f) => {
    const k = Math.max(0, Math.min(1, Number(p.strength ?? 100) / 100));
    return mapSingle(f, "gray", (im) => {
      const out = new Uint8Array(im.rgba);
      for (let i = 0; i < out.length; i += 4) {
        const y = 0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2];
        out[i] = clampByte(out[i] * (1 - k) + y * k);
        out[i + 1] = clampByte(out[i + 1] * (1 - k) + y * k);
        out[i + 2] = clampByte(out[i + 2] * (1 - k) + y * k);
      }
      return { width: im.width, height: im.height, rgba: out };
    });
  },

  "black-and-white-image": (p, f) => {
    const thr = Math.max(0, Math.min(255, Number(p.threshold ?? 128)));
    const dither = String(p.dither ?? "none");
    return mapSingle(f, "bw", (im) => {
      const w = im.width, h = im.height;
      const gray = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        gray[i] = 0.299 * im.rgba[i * 4] + 0.587 * im.rgba[i * 4 + 1] + 0.114 * im.rgba[i * 4 + 2];
      }
      const out = new Uint8Array(im.rgba);
      if (dither === "floyd" || dither === "floyd-steinberg") {
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const old = gray[idx];
            const val = old >= thr ? 255 : 0;
            const err = old - val;
            gray[idx] = val;
            if (x + 1 < w) gray[idx + 1] += (err * 7) / 16;
            if (y + 1 < h) {
              if (x > 0) gray[idx + w - 1] += (err * 3) / 16;
              gray[idx + w] += (err * 5) / 16;
              if (x + 1 < w) gray[idx + w + 1] += err / 16;
            }
          }
        }
        for (let i = 0; i < w * h; i++) {
          const v = gray[i] >= 128 ? 255 : 0;
          out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
        }
      } else {
        for (let i = 0; i < w * h; i++) {
          const v = gray[i] >= thr ? 255 : 0;
          out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
        }
      }
      return { width: w, height: h, rgba: out };
    });
  },

  "invert-image-colors": (p, f) => {
    const k = Math.max(0, Math.min(1, Number(p.strength ?? 100) / 100));
    return mapSingle(f, "inverted", (im) => {
      const out = new Uint8Array(im.rgba);
      for (let i = 0; i < out.length; i += 4) {
        out[i] = clampByte(out[i] * (1 - k) + (255 - out[i]) * k);
        out[i + 1] = clampByte(out[i + 1] * (1 - k) + (255 - out[i + 1]) * k);
        out[i + 2] = clampByte(out[i + 2] * (1 - k) + (255 - out[i + 2]) * k);
      }
      return { width: im.width, height: im.height, rgba: out };
    });
  },

  "sepia-filter": (p, f) => {
    const k = Math.max(0, Math.min(1, Number(p.strength ?? 100) / 100));
    return mapSingle(f, "sepia", (im) => {
      const out = new Uint8Array(im.rgba);
      for (let i = 0; i < out.length; i += 4) {
        const r = out[i], g = out[i + 1], b = out[i + 2];
        const sr = 0.393 * r + 0.769 * g + 0.189 * b;
        const sg = 0.349 * r + 0.686 * g + 0.168 * b;
        const sb = 0.272 * r + 0.534 * g + 0.131 * b;
        out[i] = clampByte(r * (1 - k) + sr * k);
        out[i + 1] = clampByte(g * (1 - k) + sg * k);
        out[i + 2] = clampByte(b * (1 - k) + sb * k);
      }
      return { width: im.width, height: im.height, rgba: out };
    });
  },

  "blur-image": (p, f) => {
    const radius = Number(p.radius ?? 4);
    const kind = String(p.kind ?? "gaussian");
    return mapSingle(f, "blurred", (im) => (kind === "box" ? boxBlurRgba(im, radius) : gaussianBlurRgba(im, radius)));
  },

  "sharpen-image": (p, f) => {
    const amount = Number(p.amount ?? 150) / 100;
    const radius = Number(p.radius ?? 2);
    const thr = Number(p.threshold ?? 3);
    return mapSingle(f, "sharpened", (im) => {
      const blurred = gaussianBlurRgba(im, Math.max(1, radius));
      const out = new Uint8Array(im.rgba);
      for (let i = 0; i < out.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          const diff = im.rgba[i + c] - blurred.rgba[i + c];
          if (Math.abs(diff) >= thr) out[i + c] = clampByte(im.rgba[i + c] + diff * amount);
        }
      }
      return { width: im.width, height: im.height, rgba: out };
    });
  },

  "adjust-brightness-contrast": (p, f) => {
    const bFactor = Math.max(0, 1 + Number(p.brightness ?? 0) / 100);
    const cFactor = Math.max(0, 1 + Number(p.contrast ?? 0) / 100);
    return mapSingle(f, "adjusted", (im) => {
      const out = new Uint8Array(im.rgba);
      for (let i = 0; i < out.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          const v = (out[i + c] * bFactor - 128) * cFactor + 128;
          out[i + c] = clampByte(v);
        }
      }
      return { width: im.width, height: im.height, rgba: out };
    });
  },

  "adjust-saturation-hue": (p, f) => {
    const satMult = Math.max(0, 1 + Number(p.saturation ?? 0) / 100);
    const hueShift = Number(p.hue ?? 0) / 360;
    return mapSingle(f, "colors", (im) => {
      const out = new Uint8Array(im.rgba);
      for (let i = 0; i < out.length; i += 4) {
        const [h, s, l] = rgbToHsl(out[i], out[i + 1], out[i + 2]);
        const [nr, ng, nb] = hslToRgb(h + hueShift, Math.min(1, s * satMult), l);
        out[i] = nr; out[i + 1] = ng; out[i + 2] = nb;
      }
      return { width: im.width, height: im.height, rgba: out };
    });
  },

  "gamma-correction": (p, f) => {
    const gamma = Math.max(0.1, Number(p.gamma ?? 1));
    const lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) lut[i] = clampByte(Math.pow(i / 255, 1 / gamma) * 255);
    return mapSingle(f, "gamma", (im) => {
      const out = new Uint8Array(im.rgba);
      for (let i = 0; i < out.length; i += 4) {
        out[i] = lut[out[i]]; out[i + 1] = lut[out[i + 1]]; out[i + 2] = lut[out[i + 2]];
      }
      return { width: im.width, height: im.height, rgba: out };
    });
  },

  "pixelate-image": (p, f) => {
    const block = Math.max(2, Math.round(Number(p.block ?? 12)));
    return mapSingle(f, "pixelated", (im) => {
      const w = im.width, h = im.height;
      const out = new Uint8Array(im.rgba);
      for (let by = 0; by < h; by += block) {
        for (let bx = 0; bx < w; bx += block) {
          let r = 0, g = 0, b = 0, a = 0, cnt = 0;
          const xEnd = Math.min(w, bx + block), yEnd = Math.min(h, by + block);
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
    });
  },

  "vignette-filter": (p, f) => {
    const strength = Math.max(0, Math.min(1, Number(p.strength ?? 60) / 100));
    const size = Math.max(0.1, Number(p.size ?? 65) / 100);
    return mapSingle(f, "vignette", (im) => {
      const w = im.width, h = im.height;
      const out = new Uint8Array(im.rgba);
      const cx = w / 2, cy = h / 2;
      const maxR = Math.hypot(cx, cy) * size;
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
    });
  },

  "duotone-filter": (p, f) => {
    const dark = hexRgba(p.dark, [25, 25, 112, 255]);
    const light = hexRgba(p.light, [255, 215, 0, 255]);
    return mapSingle(f, "duotone", (im) => {
      const out = new Uint8Array(im.rgba);
      for (let i = 0; i < out.length; i += 4) {
        const lum = (0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2]) / 255;
        out[i] = clampByte(dark[0] + (light[0] - dark[0]) * lum);
        out[i + 1] = clampByte(dark[1] + (light[1] - dark[1]) * lum);
        out[i + 2] = clampByte(dark[2] + (light[2] - dark[2]) * lum);
      }
      return { width: im.width, height: im.height, rgba: out };
    });
  },
};
