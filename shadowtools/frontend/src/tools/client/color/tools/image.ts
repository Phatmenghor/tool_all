/* Group 7: image colour tools (28 tools) plus Group 3's image-color-palette-extractor.
 * All processing runs locally in the browser; uploaded images are never sent to any server. */
import {
  SAMPLE_PRESETS,
  downscale,
  extractDominantColors,
  inspectPngColorChunks,
  loadImage,
  mapPixelsToPng,
  type SamplePreset,
} from "../core/image";
import { inspect, swatches } from "../core/kit";
import { deltaE, kelvinToRgb } from "../core/metrics";
import { clamp, formatColor, fromBytes, hexOf, round, toBytes } from "../core/space";
import { boolOpt, colorOpt, countOpt, makeTool, numOpt, readColor, sel, type ColorOption, type ColorTool } from "../core/spec";

const IMG_FILES = {
  label: "Image file (PNG, JPEG, WebP, GIF, BMP)",
  accept: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp"],
  min: 0,
  max: 1,
};
const TWO_IMG_FILES = {
  label: "Two image files",
  accept: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp"],
  min: 0,
  max: 2,
};
const SAMPLE: ColorOption = sel("sampleImage", SAMPLE_PRESETS, "blocks");
const presetOf = (o: { choice: <T extends string>(k: string, a: readonly T[], d: T) => T }) =>
  o.choice<SamplePreset>("sampleImage", SAMPLE_PRESETS, "blocks");

const pixelPicker = makeTool(
  [numOpt("x", 16, 0, 10000), numOpt("y", 16, 0, 10000), numOpt("sampleRadius", 1, 1, 16), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const cx = clamp(o.int("x", 16, 0, 10000), 0, img.width - 1);
    const cy = clamp(o.int("y", 16, 0, 10000), 0, img.height - 1);
    const rad = o.int("sampleRadius", 1, 1, 16) - 1;
    let r = 0,
      g = 0,
      b = 0,
      a = 0,
      n = 0;
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const px = clamp(cx + dx, 0, img.width - 1);
        const py = clamp(cy + dy, 0, img.height - 1);
        const i = (py * img.width + px) * 4;
        r += img.rgba[i];
        g += img.rgba[i + 1];
        b += img.rgba[i + 2];
        a += img.rgba[i + 3];
        n++;
      }
    }
    const col = fromBytes(Math.round(r / n), Math.round(g / n), Math.round(b / n), a / (n * 255));
    return { source, imageSize: `${img.width}x${img.height}`, coordinates: { x: cx, y: cy }, sampleAreaPx: n, ...inspect(col, o) };
  },
  [
    { x: 10, y: 10, sampleImage: "blocks" },
    { x: 48, y: 48, sampleRadius: 3, sampleImage: "sunset" },
  ],
  { files: IMG_FILES },
);

const dominantExtractor = makeTool(
  [countOpt(6, 16), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const k = o.int("count", 6, 1, 16);
    const dom = extractDominantColors(img, k);
    return {
      source,
      imageSize: `${img.width}x${img.height}`,
      dominantColor: dom[0]?.hex ?? "#000000",
      palette: dom.map((d) => ({ hex: d.hex, rgb: formatColor(d.color, "rgb").text, percent: d.percent })),
      swatches: swatches(
        dom.map((d) => d.color),
        dom.map((d) => `${d.percent}%`),
      ),
    };
  },
  [
    { count: 5, sampleImage: "blocks" },
    { count: 8, sampleImage: "sunset" },
  ],
  { files: IMG_FILES },
);

const averageCalc = makeTool(
  [boolOpt("ignoreTransparent", true), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const small = downscale(img);
    const skip = o.bool("ignoreTransparent", true);
    let r = 0,
      g = 0,
      b = 0,
      n = 0;
    for (let i = 0; i < small.rgba.length; i += 4) {
      if (skip && small.rgba[i + 3] < 16) continue;
      r += small.rgba[i];
      g += small.rgba[i + 1];
      b += small.rgba[i + 2];
      n++;
    }
    const avg = n ? fromBytes(Math.round(r / n), Math.round(g / n), Math.round(b / n)) : fromBytes(0, 0, 0);
    return { source, imageSize: `${img.width}x${img.height}`, sampledPixels: n, ...inspect(avg, o) };
  },
  [{ sampleImage: "sunset" }, { sampleImage: "checker", ignoreTransparent: false }],
  { files: IMG_FILES },
);

const frequencyAnalyzer = makeTool(
  [countOpt(12, 50), numOpt("quantizeStep", 16, 1, 64), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const small = downscale(img, 128);
    const step = o.int("quantizeStep", 16, 1, 64);
    const map = new Map<string, number>();
    let total = 0;
    for (let i = 0; i < small.rgba.length; i += 4) {
      if (small.rgba[i + 3] < 16) continue;
      const q = (v: number) => Math.min(255, Math.round(v / step) * step);
      const hex = hexOf(fromBytes(q(small.rgba[i]), q(small.rgba[i + 1]), q(small.rgba[i + 2])));
      map.set(hex, (map.get(hex) ?? 0) + 1);
      total++;
    }
    const top = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, o.int("count", 12, 1, 50));
    return {
      source,
      uniqueBuckets: map.size,
      sampledPixels: total,
      frequencies: top.map(([hex, count]) => ({ hex, count, percent: round((count / (total || 1)) * 100, 2) })),
      swatches: top.map(([hex, count]) => ({ hex, label: `${round((count / (total || 1)) * 100, 1)}%` })),
    };
  },
  [
    { count: 8, sampleImage: "blocks" },
    { count: 12, quantizeStep: 32, sampleImage: "sunset" },
  ],
  { files: IMG_FILES },
);

const histogramTool = makeTool(
  [numOpt("bins", 16, 4, 64), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const small = downscale(img, 128);
    const bins = o.int("bins", 16, 4, 64);
    const r = new Array<number>(bins).fill(0);
    const g = new Array<number>(bins).fill(0);
    const b = new Array<number>(bins).fill(0);
    const l = new Array<number>(bins).fill(0);
    const idx = (v: number) => Math.min(bins - 1, Math.floor((v / 256) * bins));
    for (let i = 0; i < small.rgba.length; i += 4) {
      r[idx(small.rgba[i])]++;
      g[idx(small.rgba[i + 1])]++;
      b[idx(small.rgba[i + 2])]++;
      l[idx(0.299 * small.rgba[i] + 0.587 * small.rgba[i + 1] + 0.114 * small.rgba[i + 2])]++;
    }
    return { source, imageSize: `${img.width}x${img.height}`, bins, red: r, green: g, blue: b, luminance: l };
  },
  [
    { bins: 8, sampleImage: "sunset" },
    { bins: 16, sampleImage: "blocks" },
  ],
  { files: IMG_FILES },
);

const distributionAnalyzer = makeTool(
  [SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const small = downscale(img, 128);
    const buckets: Record<string, number> = { dark: 0, midtone: 0, light: 0, saturated: 0, neutral: 0, warm: 0, cool: 0 };
    const total = small.width * small.height;
    for (let i = 0; i < small.rgba.length; i += 4) {
      const [r, g, b] = [small.rgba[i] / 255, small.rgba[i + 1] / 255, small.rgba[i + 2] / 255];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const mx = Math.max(r, g, b),
        mn = Math.min(r, g, b);
      if (lum < 0.33) buckets.dark++;
      else if (lum > 0.67) buckets.light++;
      else buckets.midtone++;
      if (mx - mn > 0.35) buckets.saturated++;
      else buckets.neutral++;
      if (r >= b) buckets.warm++;
      else buckets.cool++;
    }
    const pct = (n: number) => round((n / (total || 1)) * 100, 1);
    return {
      source,
      imageSize: `${img.width}x${img.height}`,
      distributionPercent: Object.fromEntries(Object.entries(buckets).map(([k, v]) => [k, pct(v)])),
      dominant: extractDominantColors(img, 5).map((d) => ({ hex: d.hex, percent: d.percent })),
    };
  },
  [{ sampleImage: "sunset" }, { sampleImage: "portrait-tones" }],
  { files: IMG_FILES },
);

const replaceColor = makeTool(
  [colorOpt("fromColor", "#ef4444"), colorOpt("toColor", "#8b5cf6"), numOpt("tolerance", 40, 0, 255), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const from = toBytes(readColor(o, "fromColor", "fromColor"));
    const to = toBytes(readColor(o, "toColor", "toColor"));
    const tol = o.num("tolerance", 40, 0, 255);
    let replaced = 0;
    const out = mapPixelsToPng(
      img,
      "color-replaced.png",
      (r, g, b, a) => {
        if (Math.hypot(r - from.r, g - from.g, b - from.b) <= tol) {
          replaced++;
          return [to.r, to.g, to.b, a];
        }
        return [r, g, b, a];
      },
      { source, from: hexOf(readColor(o, "fromColor")), to: hexOf(readColor(o, "toColor")), replacedPixels: 0 },
    );
    if (out.summary) out.summary.replacedPixels = replaced;
    return out;
  },
  [
    { fromColor: "#ef4444", toColor: "#8b5cf6", tolerance: 40, sampleImage: "blocks" },
    { fromColor: "#1e90ff", toColor: "#10b981", tolerance: 60, sampleImage: "blocks" },
  ],
  { files: IMG_FILES },
);

const inverter = makeTool(
  [SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    return mapPixelsToPng(img, "inverted.png", (r, g, b, a) => [255 - r, 255 - g, 255 - b, a], { source });
  },
  [{ sampleImage: "blocks" }, { sampleImage: "sunset" }],
  { files: IMG_FILES },
);

const tintOrOverlay = (kind: "tint" | "overlay"): ColorTool =>
  makeTool(
    [colorOpt("color", "#1e90ff"), numOpt("strength", 35, 0, 100), SAMPLE],
    async (o, { files }) => {
      const { img, source } = await loadImage(files, presetOf(o));
      const c = toBytes(readColor(o));
      const t = o.num("strength", 35, 0, 100) / 100;
      return mapPixelsToPng(
        img,
        `${kind}.png`,
        (r, g, b, a) =>
          kind === "tint"
            ? [r * (1 - t) + c.r * t, g * (1 - t) + c.g * t, b * (1 - t) + c.b * t, a]
            : [r * (1 - t) + ((r * c.r) / 255) * t, g * (1 - t) + ((g * c.g) / 255) * t, b * (1 - t) + ((b * c.b) / 255) * t, a],
        { source, color: hexOf(readColor(o)), strengthPercent: t * 100 },
      );
    },
    [
      { color: "#1e90ff", strength: 35, sampleImage: "sunset" },
      { color: "#f59e0b", strength: 50, sampleImage: "blocks" },
    ],
    { files: IMG_FILES },
  );

const temperatureAdj = makeTool(
  [numOpt("kelvin", 4500, 1500, 15000), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const k = o.num("kelvin", 4500, 1500, 15000);
    const ref = toBytes(kelvinToRgb(6500));
    const dst = toBytes(kelvinToRgb(k));
    const [mr, mg, mb] = [dst.r / (ref.r || 1), dst.g / (ref.g || 1), dst.b / (ref.b || 1)];
    return mapPixelsToPng(img, "temperature.png", (r, g, b, a) => [r * mr, g * mg, b * mb, a], { source, kelvin: k });
  },
  [
    { kelvin: 4000, sampleImage: "sunset" },
    { kelvin: 9500, sampleImage: "portrait-tones" },
  ],
  { files: IMG_FILES, status: "approximate", statusNote: "RGB channel scaling from black-body curve fit" },
);

const imgAdj = (mode: "saturation" | "contrast" | "brightness"): ColorTool =>
  makeTool(
    [numOpt("amount", 25, -100, 100), SAMPLE],
    async (o, { files }) => {
      const { img, source } = await loadImage(files, presetOf(o));
      const amt = o.num("amount", 25, -100, 100) / 100;
      return mapPixelsToPng(
        img,
        `${mode}.png`,
        (r, g, b, a) => {
          if (mode === "brightness") return [r + amt * 255, g + amt * 255, b + amt * 255, a];
          if (mode === "contrast") {
            const f = 1 + amt;
            return [(r - 128) * f + 128, (g - 128) * f + 128, (b - 128) * f + 128, a];
          }
          const l = 0.299 * r + 0.587 * g + 0.114 * b;
          const f = 1 + amt;
          return [l + (r - l) * f, l + (g - l) * f, l + (b - l) * f, a];
        },
        { source, mode, amountPercent: amt * 100 },
      );
    },
    [
      { amount: 25, sampleImage: "sunset" },
      { amount: -30, sampleImage: "blocks" },
    ],
    { files: IMG_FILES },
  );

const grayscaleImg = makeTool(
  [SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    return mapPixelsToPng(
      img,
      "grayscale.png",
      (r, g, b, a) => {
        const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        return [y, y, y, a];
      },
      { source, note: "Uses Rec. 709 luma weights; also see Image Tools for full photo editing." },
    );
  },
  [{ sampleImage: "sunset" }, { sampleImage: "blocks" }],
  { files: IMG_FILES },
);

const sepiaImg = makeTool(
  [numOpt("strength", 100, 0, 100), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const t = o.num("strength", 100, 0, 100) / 100;
    return mapPixelsToPng(
      img,
      "sepia.png",
      (r, g, b, a) => {
        const sr = 0.393 * r + 0.769 * g + 0.189 * b;
        const sg = 0.349 * r + 0.686 * g + 0.168 * b;
        const sb = 0.272 * r + 0.534 * g + 0.131 * b;
        return [r + (sr - r) * t, g + (sg - g) * t, b + (sb - b) * t, a];
      },
      { source, strengthPercent: t * 100 },
    );
  },
  [
    { strength: 100, sampleImage: "portrait-tones" },
    { strength: 60, sampleImage: "sunset" },
  ],
  { files: IMG_FILES },
);

const duotone = makeTool(
  [colorOpt("darkColor", "#1e1b4b"), colorOpt("lightColor", "#f472b6"), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const d = toBytes(readColor(o, "darkColor", "darkColor"));
    const l = toBytes(readColor(o, "lightColor", "lightColor"));
    return mapPixelsToPng(
      img,
      "duotone.png",
      (r, g, b, a) => {
        const t = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return [d.r + (l.r - d.r) * t, d.g + (l.g - d.g) * t, d.b + (l.b - d.b) * t, a];
      },
      { source },
    );
  },
  [
    { darkColor: "#1e1b4b", lightColor: "#f472b6", sampleImage: "sunset" },
    { darkColor: "#064e3b", lightColor: "#fde047", sampleImage: "blocks" },
  ],
  { files: IMG_FILES },
);

const tritone = makeTool(
  [colorOpt("shadow", "#0f172a"), colorOpt("midtone", "#6366f1"), colorOpt("highlight", "#fef08a"), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const s = toBytes(readColor(o, "shadow", "shadow"));
    const m = toBytes(readColor(o, "midtone", "midtone"));
    const h = toBytes(readColor(o, "highlight", "highlight"));
    return mapPixelsToPng(
      img,
      "tritone.png",
      (r, g, b, a) => {
        const t = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (t < 0.5) {
          const u = t * 2;
          return [s.r + (m.r - s.r) * u, s.g + (m.g - s.g) * u, s.b + (m.b - s.b) * u, a];
        }
        const u = (t - 0.5) * 2;
        return [m.r + (h.r - m.r) * u, m.g + (h.g - m.g) * u, m.b + (h.b - m.b) * u, a];
      },
      { source },
    );
  },
  [
    { shadow: "#0f172a", midtone: "#6366f1", highlight: "#fef08a", sampleImage: "sunset" },
    { shadow: "#450a0a", midtone: "#ea580c", highlight: "#fef9c3", sampleImage: "portrait-tones" },
  ],
  { files: IMG_FILES },
);

const quantizeImg = makeTool(
  [countOpt(8, 32), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const k = o.int("count", 8, 2, 32);
    const pal = extractDominantColors(img, k).map((d) => toBytes(d.color));
    return mapPixelsToPng(
      img,
      "quantized.png",
      (r, g, b, a) => {
        let best = pal[0];
        let bestD = Infinity;
        for (const p of pal) {
          const d = (r - p.r) ** 2 + (g - p.g) ** 2 + (b - p.b) ** 2;
          if (d < bestD) {
            bestD = d;
            best = p;
          }
        }
        return [best.r, best.g, best.b, a];
      },
      { source, colors: pal.length },
    );
  },
  [
    { count: 6, sampleImage: "sunset" },
    { count: 4, sampleImage: "blocks" },
  ],
  { files: IMG_FILES },
);

const posterizeImg = makeTool(
  [numOpt("levels", 4, 2, 16), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const lv = o.int("levels", 4, 2, 16);
    const q = (v: number) => Math.round((Math.round((v / 255) * (lv - 1)) / (lv - 1)) * 255);
    return mapPixelsToPng(img, "posterized.png", (r, g, b, a) => [q(r), q(g), q(b), a], { source, levelsPerChannel: lv });
  },
  [
    { levels: 4, sampleImage: "sunset" },
    { levels: 3, sampleImage: "portrait-tones" },
  ],
  { files: IMG_FILES },
);

const profileInspector = makeTool(
  [SAMPLE],
  async (o, { files }) => {
    const { img, source, bytes } = await loadImage(files, presetOf(o));
    const chunks = inspectPngColorChunks(bytes);
    return {
      source,
      dimensions: `${img.width}x${img.height}`,
      pixels: img.width * img.height,
      colorSpaceInCanvas: "sRGB (8-bit per channel RGBA)",
      ...chunks,
      note: "Browsers decode images into sRGB canvas pixel buffers; full ICC profile parsing is limited to PNG metadata chunks.",
    };
  },
  [{ sampleImage: "blocks" }, { sampleImage: "sunset" }],
  { files: IMG_FILES },
);

const spaceConverter = makeTool(
  [sel("targetSpace", ["srgb", "grayscale", "linear-srgb-preview"], "srgb"), SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    const target = o.choice("targetSpace", ["srgb", "grayscale", "linear-srgb-preview"], "srgb");
    return mapPixelsToPng(
      img,
      `converted-${target}.png`,
      (r, g, b, a) => {
        if (target === "grayscale") {
          const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          return [y, y, y, a];
        }
        if (target === "linear-srgb-preview") {
          const lin = (v: number) => (v / 255) ** 2.2 * 255;
          return [lin(r), lin(g), lin(b), a];
        }
        return [r, g, b, a];
      },
      { source, targetSpace: target, note: "Canvas output is 8-bit sRGB PNG; wide-gamut ICC tagging is not supported in-browser." },
    );
  },
  [
    { targetSpace: "grayscale", sampleImage: "sunset" },
    { targetSpace: "linear-srgb-preview", sampleImage: "blocks" },
  ],
  { files: IMG_FILES, status: "approximate", statusNote: "8-bit sRGB PNG output without ICC profile embedding" },
);

const transparencyInspector = makeTool(
  [SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    let opaque = 0,
      semi = 0,
      clear = 0,
      minA = 255,
      maxA = 0;
    for (let i = 3; i < img.rgba.length; i += 4) {
      const a = img.rgba[i];
      if (a === 255) opaque++;
      else if (a === 0) clear++;
      else semi++;
      if (a < minA) minA = a;
      if (a > maxA) maxA = a;
    }
    const total = img.width * img.height;
    return {
      source,
      dimensions: `${img.width}x${img.height}`,
      hasTransparency: opaque < total,
      opaquePercent: round((opaque / total) * 100, 2),
      semiTransparentPercent: round((semi / total) * 100, 2),
      fullyTransparentPercent: round((clear / total) * 100, 2),
      alphaRange: { min: minA, max: maxA },
    };
  },
  [{ sampleImage: "checker" }, { sampleImage: "blocks" }],
  { files: IMG_FILES },
);

const alphaViewer = makeTool(
  [SAMPLE],
  async (o, { files }) => {
    const { img, source } = await loadImage(files, presetOf(o));
    return mapPixelsToPng(img, "alpha-mask.png", (_r, _g, _b, a) => [a, a, a, 255], {
      source,
      legend: "White (255) = opaque, grey = semi-transparent, black (0) = transparent.",
    });
  },
  [{ sampleImage: "checker" }, { sampleImage: "blocks" }],
  { files: IMG_FILES },
);

const imageCompare = makeTool(
  [SAMPLE, sel("sampleImageB", SAMPLE_PRESETS, "sunset")],
  async (o, { files }) => {
    const a = await loadImage(files, presetOf(o), 0);
    const b = await loadImage(files, o.choice<SamplePreset>("sampleImageB", SAMPLE_PRESETS, "sunset"), 1);
    const domA = extractDominantColors(a.img, 5);
    const domB = extractDominantColors(b.img, 5);
    const dE = round(deltaE(domA[0].color, domB[0].color, "ciede2000"), 2);
    return {
      imageA: { source: a.source, size: `${a.img.width}x${a.img.height}`, dominant: domA[0].hex },
      imageB: { source: b.source, size: `${b.img.width}x${b.img.height}`, dominant: domB[0].hex },
      dominantDeltaE2000: dE,
      swatches: swatches(
        [...domA.slice(0, 3).map((x) => x.color), ...domB.slice(0, 3).map((x) => x.color)],
        ["A1", "A2", "A3", "B1", "B2", "B3"],
      ),
    };
  },
  [
    { sampleImage: "blocks", sampleImageB: "sunset" },
    { sampleImage: "portrait-tones", sampleImageB: "checker" },
  ],
  { files: TWO_IMG_FILES },
);

export const imageTools: Record<string, ColorTool> = {
  "image-color-palette-extractor": dominantExtractor,
  "image-color-picker": pixelPicker,
  "image-pixel-color-inspector": pixelPicker,
  "image-dominant-color-extractor": dominantExtractor,
  "image-average-color-calculator": averageCalc,
  "image-color-palette-generator": dominantExtractor,
  "image-color-frequency-analyzer": frequencyAnalyzer,
  "image-color-histogram": histogramTool,
  "image-color-distribution-analyzer": distributionAnalyzer,
  "image-color-replacement": replaceColor,
  "image-color-inverter": inverter,
  "image-color-tint-tool": tintOrOverlay("tint"),
  "image-color-overlay-tool": tintOrOverlay("overlay"),
  "image-color-temperature-adjuster": temperatureAdj,
  "image-color-saturation-adjuster": imgAdj("saturation"),
  "image-color-contrast-adjuster": imgAdj("contrast"),
  "image-color-brightness-adjuster": imgAdj("brightness"),
  "image-grayscale-converter": grayscaleImg,
  "image-sepia-converter": sepiaImg,
  "image-duotone-generator": duotone,
  "image-tritone-generator": tritone,
  "image-color-quantization-tool": quantizeImg,
  "image-color-reduction-tool": quantizeImg,
  "image-color-posterization-tool": posterizeImg,
  "image-color-profile-inspector": profileInspector,
  "image-color-space-converter": spaceConverter,
  "image-transparency-inspector": transparencyInspector,
  "image-alpha-channel-viewer": alphaViewer,
  "image-color-comparison": imageCompare,
};
