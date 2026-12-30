/* Local-only image decoding, downscaling, colour quantization and pixel transforms for Image Color Tools.
 * Reuses shared/img-canvas.ts and shared/png.ts; images are never uploaded. */
import { decodeImage, type RgbaImage } from "../../shared/img-canvas";
import { encodePng } from "../../shared/png";
import { FileOut } from "../../shared/report";
import { clamp, fromBytes, hexOf, round, toBytes, type Col } from "./space";

export const ANALYSIS_MAX_DIM = 256;

export type SamplePreset = "sunset" | "blocks" | "portrait-tones" | "checker";
export const SAMPLE_PRESETS: readonly SamplePreset[] = ["sunset", "blocks", "portrait-tones", "checker"];

/** Generates a deterministic synthetic RGBA image (used for one-click samples and tests when no file is uploaded). */
export function makeSampleImage(preset: SamplePreset = "blocks", width = 64, height = 64): RgbaImage {
  const rgba = new Uint8Array(width * height * 4);
  const set = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    const i = (y * width + x) * 4;
    rgba[i] = clamp(Math.round(r), 0, 255);
    rgba[i + 1] = clamp(Math.round(g), 0, 255);
    rgba[i + 2] = clamp(Math.round(b), 0, 255);
    rgba[i + 3] = clamp(Math.round(a), 0, 255);
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / Math.max(1, width - 1);
      const v = y / Math.max(1, height - 1);
      if (preset === "sunset") {
        set(x, y, 240 - v * 160, 120 + (1 - Math.abs(v - 0.4)) * 90, 90 + u * 120, 255);
      } else if (preset === "portrait-tones") {
        const bg = x < width / 2 ? [30, 58, 138] : [15, 118, 110];
        const skin = Math.hypot(u - 0.5, v - 0.5) < 0.3;
        const c = skin ? [224, 172, 135] : bg;
        set(x, y, c[0], c[1], c[2], 255);
      } else if (preset === "checker") {
        const on = ((x >> 3) + (y >> 3)) % 2 === 0;
        const alpha = y > height * 0.75 ? 128 : 255;
        set(x, y, on ? 30 : 240, on ? 144 : 240, on ? 255 : 240, alpha);
      } else {
        const q = (x < width / 2 ? 0 : 1) + (y < height / 2 ? 0 : 2);
        const palette = [
          [239, 68, 68],
          [30, 144, 255],
          [34, 197, 94],
          [245, 158, 11],
        ];
        const c = palette[q];
        set(x, y, c[0], c[1], c[2], 255);
      }
    }
  }
  return { width, height, rgba };
}

/** Loads an uploaded image file or falls back to a built-in sample preset when no file is provided. */
export async function loadImage(
  files: File[],
  preset: SamplePreset = "blocks",
  index = 0,
): Promise<{ img: RgbaImage; source: string; bytes?: Uint8Array }> {
  const file = files[index];
  if (file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const img = await decodeImage(bytes);
    return { img, source: file.name || "uploaded-image", bytes };
  }
  return { img: makeSampleImage(preset), source: `sample:${preset}` };
}

/** Nearest-neighbour downscale so analysis stays bounded (at most `maxDim` on the longer side). */
export function downscale(img: RgbaImage, maxDim = ANALYSIS_MAX_DIM): RgbaImage {
  if (img.width <= maxDim && img.height <= maxDim) return img;
  const scale = maxDim / Math.max(img.width, img.height);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(img.height - 1, Math.floor((y / h) * img.height));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(img.width - 1, Math.floor((x / w) * img.width));
      const si = (sy * img.width + sx) * 4;
      const di = (y * w + x) * 4;
      rgba[di] = img.rgba[si];
      rgba[di + 1] = img.rgba[si + 1];
      rgba[di + 2] = img.rgba[si + 2];
      rgba[di + 3] = img.rgba[si + 3];
    }
  }
  return { width: w, height: h, rgba };
}

export interface QuantizedColor {
  color: Col;
  hex: string;
  count: number;
  percent: number;
}

/** Deterministic k-means quantization on downscaled RGBA pixels (skips fully transparent pixels). */
export function extractDominantColors(img: RgbaImage, k = 6): QuantizedColor[] {
  const small = downscale(img, 128);
  const samples: [number, number, number][] = [];
  for (let i = 0; i < small.rgba.length; i += 4) {
    if (small.rgba[i + 3] < 16) continue;
    samples.push([small.rgba[i], small.rgba[i + 1], small.rgba[i + 2]]);
  }
  if (!samples.length) return [{ color: fromBytes(0, 0, 0, 0), hex: "#00000000", count: 0, percent: 100 }];
  const n = Math.min(k, samples.length);
  const step = Math.max(1, Math.floor(samples.length / n));
  const centers: [number, number, number][] = Array.from(
    { length: n },
    (_, i) => [...samples[Math.min(i * step, samples.length - 1)]] as [number, number, number],
  );
  // Evenly spaced seeds can land on the same colour, which would leave a cluster empty and blend distinct colours together.
  // Move each repeated seed to the sample farthest from the other seeds.
  const dist = (p: readonly number[], q: readonly number[]) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  for (let c = 1; c < n; c++) {
    if (!centers.slice(0, c).some((q) => dist(q, centers[c]) === 0)) continue;
    let far = 0;
    let farD = 0;
    for (let i = 0; i < samples.length; i++) {
      let d = Infinity;
      for (let j = 0; j < c; j++) d = Math.min(d, dist(samples[i], centers[j]));
      if (d > farD) {
        farD = d;
        far = i;
      }
    }
    centers[c] = [...samples[far]] as [number, number, number];
  }
  const assign = new Int32Array(samples.length);
  for (let iter = 0; iter < 10; iter++) {
    let changed = false;
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < n; c++) {
        const d = (p[0] - centers[c][0]) ** 2 + (p[1] - centers[c][1]) ** 2 + (p[2] - centers[c][2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (assign[i] !== best) {
        assign[i] = best;
        changed = true;
      }
    }
    const sums = Array.from({ length: n }, () => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const s = sums[assign[i]];
      s[0] += samples[i][0];
      s[1] += samples[i][1];
      s[2] += samples[i][2];
      s[3]++;
    }
    for (let c = 0; c < n; c++) {
      if (sums[c][3] > 0) {
        centers[c] = [sums[c][0] / sums[c][3], sums[c][1] / sums[c][3], sums[c][2] / sums[c][3]];
      }
    }
    if (!changed) break;
  }
  const counts = new Int32Array(n);
  for (let i = 0; i < samples.length; i++) counts[assign[i]]++;
  const merged = new Map<string, { color: Col; count: number }>();
  for (let c = 0; c < n; c++) {
    if (counts[c] === 0) continue;
    const col = fromBytes(Math.round(centers[c][0]), Math.round(centers[c][1]), Math.round(centers[c][2]));
    const hex = hexOf(col);
    const prev = merged.get(hex);
    if (prev) prev.count += counts[c];
    else merged.set(hex, { color: col, count: counts[c] });
  }
  return [...merged.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .map(([hex, v]) => ({
      color: v.color,
      hex,
      count: v.count,
      percent: round((v.count / samples.length) * 100, 2),
    }));
}

/** Transforms every pixel in an RGBA image and returns a PNG FileOut. */
export function mapPixelsToPng(
  img: RgbaImage,
  filename: string,
  fn: (r: number, g: number, b: number, a: number) => [number, number, number, number],
  meta: Record<string, unknown> = {},
): FileOut {
  const out = new Uint8Array(img.rgba.length);
  for (let i = 0; i < img.rgba.length; i += 4) {
    const [r, g, b, a] = fn(img.rgba[i], img.rgba[i + 1], img.rgba[i + 2], img.rgba[i + 3]);
    out[i] = clamp(Math.round(r), 0, 255);
    out[i + 1] = clamp(Math.round(g), 0, 255);
    out[i + 2] = clamp(Math.round(b), 0, 255);
    out[i + 3] = clamp(Math.round(a), 0, 255);
  }
  const png = encodePng(img.width, img.height, out);
  return new FileOut(new Blob([Uint8Array.from(png)], { type: "image/png" }), filename, {
    width: img.width,
    height: img.height,
    localProcessing: "Processed in browser; image is never uploaded.",
    ...meta,
  });
}

/** Extracts minimal PNG colour-profile chunks (sRGB, gAMA, cHRM, iCCP) when raw PNG bytes are available. */
export function inspectPngColorChunks(bytes?: Uint8Array): {
  format: string;
  srgbIntent?: number;
  gamma?: number;
  iccProfileName?: string;
  hasChrm?: boolean;
} {
  if (!bytes || bytes.length < 8) return { format: "synthetic/raw RGBA (sRGB assumed)" };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { format: "JPEG (sRGB assumed unless ICC APP2 present)" };
  if (!(bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47))
    return { format: "image (browser decoded to sRGB)" };
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const info: { format: string; srgbIntent?: number; gamma?: number; iccProfileName?: string; hasChrm?: boolean } = { format: "PNG" };
  let off = 8;
  while (off + 12 <= bytes.length) {
    const len = dv.getUint32(off);
    const type = String.fromCharCode(bytes[off + 4], bytes[off + 5], bytes[off + 6], bytes[off + 7]);
    const start = off + 8;
    if (start + len > bytes.length) break;
    if (type === "sRGB" && len >= 1) info.srgbIntent = bytes[start];
    else if (type === "gAMA" && len >= 4) info.gamma = round(dv.getUint32(start) / 100000, 5);
    else if (type === "cHRM") info.hasChrm = true;
    else if (type === "iCCP") {
      let end = start;
      while (end < start + len && bytes[end] !== 0) end++;
      info.iccProfileName = new TextDecoder().decode(bytes.subarray(start, end));
    }
    if (type === "IEND") break;
    off += 12 + len;
  }
  return info;
}

export { toBytes };
