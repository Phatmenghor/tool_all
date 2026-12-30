import { notice } from "./notice";
/* Image, File & Media Data Generators. Every tool returns a real, valid file built in the browser (PNG, JPEG, GIF, WebP, SVG, PDF, DOCX, XLSX, ZIP, WAV, AVI/MP4/WebM, SRT/VTT). */
import { FileOut } from "../../shared/report";
import {
  aviMjpegBytes,
  blobOf,
  docxBytes,
  gifBytes,
  hexRgb,
  jpegBytes,
  paint,
  PALETTES,
  PATTERNS,
  pdfBytes,
  pngBytes,
  Raster,
  rgbHex,
  textOn,
  tone,
  wavBytes,
  webpBytes,
  zipBytes,
  type Pattern,
  type Rgb,
} from "../core/media";
import type { Rng } from "../core/rng";
import { fail, makeRows, startRun, sel, type DgOption, type Run } from "../core/spec";
import { fieldList, records, type Body } from "./build";
import { entertainmentTools } from "./entertainment";
import { uuidV4 } from "../core/ids";

const n = (name: string, def: number, min = 1, max = 100000): DgOption => ({ name, type: "number", default: def, min, max });
const txt = (name: string, def = ""): DgOption => ({ name, type: "text", default: def });
const MAXPX = 4096;
const color = (run: Run, key: string, fallback: Rgb): Rgb => {
  const v = run.o.str(key, "");
  return v ? hexRgb(v) : fallback;
};
const dims = (run: Run, w = 640, h = 360): [number, number] => {
  const W = run.o.int("width", w, 1, MAXPX),
    H = run.o.int("height", h, 1, MAXPX);
  if (W * H > 16_000_000) fail("invalidSize", { max: MAXPX });
  return [W, H];
};
const fileOut = (bytes: Uint8Array, mime: string, name: string, meta: Record<string, unknown> = {}) =>
  new FileOut(blobOf(bytes, mime), name, { bytes: bytes.length, ...meta });
/** An empty seed is left out of the result, so the screen shows no blank "Seed" row. */
const seedMeta = (run: Run) => (run.seed ? { seed: run.seed } : {});
const escapeXml = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const IMG_FMT = ["png", "jpeg", "gif", "webp", "svg"] as const;

async function rasterFile(r: Raster, fmt: string, base: string, svg: string, run: Run): Promise<FileOut> {
  const meta = { width: r.w, height: r.h, ...seedMeta(run) };
  if (fmt === "svg") return fileOut(new TextEncoder().encode(svg), "image/svg+xml", `${base}.svg`, meta);
  if (fmt === "jpeg") return fileOut(await jpegBytes(r), "image/jpeg", `${base}.jpg`, meta);
  if (fmt === "gif") return fileOut(await gifBytes([r]), "image/gif", `${base}.gif`, meta);
  if (fmt === "webp") return fileOut(webpBytes(r), "image/webp", `${base}.webp`, meta);
  return fileOut(pngBytes(r), "image/png", `${base}.png`, meta);
}

const svgDoc = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const svgLabel = (w: number, h: number, bg: Rgb, label: string) =>
  svgDoc(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="${rgbHex(bg)}"/><text x="50%" y="50%" fill="${rgbHex(textOn(bg))}" font-family="Noto Sans Khmer, sans-serif" font-size="${Math.max(10, Math.round(Math.min(w / Math.max(4, [...label].length * 0.6), h / 3)))}" text-anchor="middle" dominant-baseline="central">${escapeXml(label)}</text>`,
  );

function imageOpts(extra: DgOption[] = [], fmts: readonly string[] = IMG_FMT, def = "png"): DgOption[] {
  return [
    n("width", 640, 1, MAXPX),
    n("height", 360, 1, MAXPX),
    { name: "seed", type: "text", default: "" },
    sel("format", fmts, def),
    txt("label", ""),
    txt("color", ""),
    ...extra,
  ];
}
const ISAMPLES = (
  extra: Record<string, string | number | boolean> = {},
): readonly [Record<string, string | number | boolean>, Record<string, string | number | boolean>] => [
  { width: 320, height: 180, seed: "demo", format: "png", ...extra },
  { width: 200, height: 200, seed: "other", format: "svg", label: "ម៉ូដែល", ...extra },
];

function imageTool(c: {
  what: [string, string];
  related: string[];
  name: string;
  pattern?: (run: Run, rng: Rng) => Pattern;
  fmts?: readonly string[];
  extra?: DgOption[];
  samples?: Body["samples"];
}): Body {
  return {
    options: imageOpts(c.extra, c.fmts, c.fmts?.[0] ?? "png"),
    file: true,
    samples: c.samples ?? ISAMPLES(),
    related: c.related,
    refs: ["png"],
    what: c.what,
    run: async (o) => {
      const run = startRun(o, { count: 1, format: c.fmts?.[0] ?? "png" });
      const [w, h] = dims(run);
      const fmt = run.format;
      if (!Object.hasOwn({ png: 1, jpeg: 1, gif: 1, webp: 1, svg: 1 }, fmt)) fail("badFormat", { format: fmt });
      const bg = color(run, "color", run.rng.pick(PALETTES));
      const pat = c.pattern?.(run, run.rng) ?? "solid";
      const label = o.str("label", "") || `${w}x${h}`;
      const r = new Raster(w, h, bg);
      if (fmt === "webp") {
        // lossless WebP here is limited to two colours: the pattern uses background and text colour, and the label inverts them
        const t = textOn(bg);
        paint(r, pat === "solid" || pat === "checker" || pat === "stripes" ? pat : "checker", bg, t, run.rng);
        const mask = new Raster(w, h, [0, 0, 0]);
        mask.label(label, [255, 255, 255]);
        for (let i = 0; i < r.data.length; i += 4)
          if (mask.data[i] === 255) {
            const isT = r.data[i] === t[0] && r.data[i + 1] === t[1] && r.data[i + 2] === t[2];
            const v = isT ? bg : t;
            r.data[i] = v[0];
            r.data[i + 1] = v[1];
            r.data[i + 2] = v[2];
          }
      } else {
        paint(r, pat, bg, [Math.min(255, bg[0] + 60), Math.min(255, bg[1] + 60), Math.min(255, bg[2] + 60)], run.rng);
        r.label(label, textOn(bg));
      }
      return rasterFile(r, fmt, c.name, svgLabel(w, h, bg, label), run);
    },
  };
}

// ---- avatars
const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => [...p][0])
    .join("");
function avatarSvg(size: number, bg: Rgb, skin: Rgb, mouth: number, rng: Rng): string {
  const s = size;
  return svgDoc(
    s,
    s,
    `<rect width="${s}" height="${s}" fill="${rgbHex(bg)}"/><circle cx="${s / 2}" cy="${s * 0.88}" r="${s * 0.36}" fill="${rgbHex([bg[0] * 0.6, bg[1] * 0.6, bg[2] * 0.6])}"/><circle cx="${s / 2}" cy="${s * 0.42}" r="${s * 0.22}" fill="${rgbHex(skin)}"/><circle cx="${s * 0.43}" cy="${s * 0.4}" r="${s * 0.02}" fill="#111"/><circle cx="${s * 0.57}" cy="${s * 0.4}" r="${s * 0.02}" fill="#111"/><path d="M ${s * 0.42} ${s * 0.5} Q ${s / 2} ${s * (0.5 + mouth * 0.06)} ${s * 0.58} ${s * 0.5}" stroke="#111" stroke-width="${Math.max(1, s * 0.012)}" fill="none"/><path d="M ${s * 0.28} ${s * 0.36} Q ${s / 2} ${s * (0.1 + rng.next() * 0.06)} ${s * 0.72} ${s * 0.36}" fill="${rgbHex([40 + rng.int(0, 60), 30 + rng.int(0, 40), 20 + rng.int(0, 30)])}"/>`,
  );
}
function avatarRaster(size: number, bg: Rgb, skin: Rgb, rng: Rng): Raster {
  const r = new Raster(size, size, bg);
  r.circle(
    Math.round(size / 2),
    Math.round(size * 0.9),
    Math.round(size * 0.36),
    [bg[0] * 0.6, bg[1] * 0.6, bg[2] * 0.6].map(Math.round) as Rgb,
  );
  r.circle(Math.round(size / 2), Math.round(size * 0.42), Math.round(size * 0.22), skin);
  const hair: Rgb = [40 + rng.int(0, 60), 30 + rng.int(0, 40), 20 + rng.int(0, 30)];
  for (let y = Math.round(size * 0.18); y < Math.round(size * 0.34); y++)
    for (let x = Math.round(size * 0.3); x < Math.round(size * 0.7); x++)
      if ((x - size / 2) ** 2 + (y - size * 0.42) ** 2 <= (size * 0.23) ** 2) r.px(x, y, hair);
  r.circle(Math.round(size * 0.43), Math.round(size * 0.42), Math.max(1, Math.round(size * 0.02)), [17, 17, 17]);
  r.circle(Math.round(size * 0.57), Math.round(size * 0.42), Math.max(1, Math.round(size * 0.02)), [17, 17, 17]);
  r.rect(Math.round(size * 0.44), Math.round(size * 0.52), Math.round(size * 0.12), Math.max(1, Math.round(size * 0.015)), [17, 17, 17]);
  return r;
}
const SKIN: Rgb[] = [
  [255, 224, 189],
  [241, 194, 125],
  [224, 172, 105],
  [198, 134, 66],
  [141, 85, 36],
  [255, 205, 148],
];

async function multi(run: Run, files: [string, Uint8Array, string][], zipName: string): Promise<FileOut> {
  if (files.length === 1) return fileOut(files[0][1], files[0][2], files[0][0], seedMeta(run));
  return fileOut(await zipBytes(Object.fromEntries(files.map(([nm, b]) => [nm, b]))), "application/zip", zipName, {
    ...seedMeta(run),
    files: files.length,
  });
}

export const avatarTool = (c: { what: [string, string]; related: string[]; name: string }): Body => ({
  options: [
    n("count", 1, 1, 200),
    { name: "seed", type: "text", default: "" },
    n("size", 256, 16, 2048),
    sel("format", ["svg", "png"], "svg"),
    sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
  ],
  file: true,
  samples: [
    { count: 1, seed: "demo", size: 256, format: "svg" },
    { count: 3, seed: "team", size: 128, format: "png", locale: "kh" },
  ],
  related: c.related,
  refs: ["png"],
  what: c.what,
  run: async (o) => {
    const run = startRun(o, { count: 1, format: "svg" });
    const size = o.int("size", 256, 16, 2048);
    const files: [string, Uint8Array, string][] = [];
    for (let i = 0; i < run.count; i++) {
      const x = run.rng.fork(`av${i}`);
      const bg = x.pick(PALETTES),
        skin = x.pick(SKIN);
      const nm = `${c.name}-${i + 1}`;
      if (run.format === "png") files.push([`${nm}.png`, pngBytes(avatarRaster(size, bg, skin, x)), "image/png"]);
      else files.push([`${nm}.svg`, new TextEncoder().encode(avatarSvg(size, bg, skin, x.int(0, 1), x)), "image/svg+xml"]);
    }
    return multi(run, files, `${c.name}.zip`);
  },
});

function identiconCells(seed: string): boolean[][] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  const cells: boolean[][] = [];
  for (let y = 0; y < 5; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < 3; x++) {
      h = (Math.imul(h, 1103515245) + 12345) >>> 0;
      row.push((h >> 16) % 2 === 0);
    }
    cells.push([row[0], row[1], row[2], row[1], row[0]]);
  }
  return cells;
}

// ---- documents
const sampleLines = (run: Run, k: number) => makeRows({ ...run, count: k }, "t:sentence(8)").map((r) => String(r.t));
const fileSizeOpt = n("sizeKb", 4, 0, 20480);

export const mediaTools: Record<string, Body> = {
  "placeholder-image-generator": imageTool({
    what: ["placeholder images with a size label", "រូបភាពកន្លែងទុកជាមួយស្លាកទំហំ"],
    related: ["random-image-generator", "svg-placeholder-generator", "test-png-generator"],
    name: "placeholder",
  }),
  "random-image-generator": imageTool({
    what: ["random pattern images", "រូបភាពលំនាំចៃដន្យ"],
    related: ["placeholder-image-generator", "random-svg-generator", "test-jpeg-generator"],
    name: "random-image",
    pattern: (_r, rng) => rng.pick(PATTERNS),
  }),
  "random-image-url-generator": fieldList("imageUrl", {
    what: ["image URLs on reserved test domains", "URL រូបភាពលើដូមេនសាកល្បង"],
    related: ["placeholder-image-generator", "product-image-url-generator", "random-url-generator"],
    name: "image-urls",
    refs: ["rfc2606"],
  }),
  "avatar-generator": avatarTool({
    what: ["avatar images (SVG or PNG)", "រូបតំណាង (SVG ឬ PNG)"],
    related: ["avatar-image-generator", "initials-avatar-generator", "profile-picture-generator"],
    name: "avatar",
  }),
  "profile-picture-generator": avatarTool({
    what: ["profile pictures (SVG or PNG)", "រូបប្រវត្តិរូប (SVG ឬ PNG)"],
    related: ["avatar-generator", "identicon-generator", "fake-profile-generator"],
    name: "profile-picture",
  }),
  "avatar-image-generator": avatarTool({
    what: ["cartoon avatar images", "រូបតំណាងគំនូរជីវចល"],
    related: ["initials-avatar-generator", "identicon-generator", "profile-picture-generator"],
    name: "avatar",
  }),
  "initials-avatar-generator": {
    options: [
      n("count", 1, 1, 200),
      { name: "seed", type: "text", default: "" },
      n("size", 256, 16, 2048),
      sel("format", ["svg", "png"], "svg"),
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      { name: "input", type: "textarea" },
    ],
    input: true,
    file: true,
    samples: [
      { input: "Sokha Chan", seed: "demo", size: 128, format: "svg" },
      { input: "ចាន់ សុខា\nMary Jane", seed: "two", size: 96, format: "png", count: 2 },
    ],
    related: ["avatar-image-generator", "identicon-generator", "profile-picture-generator"],
    refs: ["png"],
    what: ["initials avatars from names", "រូបតំណាងអក្សរដំបូងពីឈ្មោះ"],
    run: async (o, input) => {
      const run = startRun(o, { count: 1, format: "svg" });
      const names = input
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const list = names.length ? names : makeRows(run, "n:fullName").map((r) => String(r.n));
      const size = o.int("size", 256, 16, 2048);
      const files: [string, Uint8Array, string][] = list.slice(0, 200).map((nm, i) => {
        const bg = run.rng.fork(`i${i}`).pick(PALETTES),
          ini = initialsOf(nm).toUpperCase();
        // The raster font is Latin only: other scripts are written as SVG instead of a blank PNG.
        if (run.format === "png" && /^[A-Z0-9]+$/.test(ini)) {
          const r = new Raster(size, size, bg);
          r.label(ini, textOn(bg), 40);
          return [`initials-${i + 1}.png`, pngBytes(r), "image/png"] as [string, Uint8Array, string];
        }
        return [`initials-${i + 1}.svg`, new TextEncoder().encode(svgLabel(size, size, bg, ini)), "image/svg+xml"] as [
          string,
          Uint8Array,
          string,
        ];
      });
      return multi(run, files, "initials-avatars.zip");
    },
  },
  "identicon-generator": {
    options: [
      { name: "input", type: "textarea" },
      n("size", 256, 16, 2048),
      sel("format", ["svg", "png"], "svg"),
      { name: "seed", type: "text", default: "" },
    ],
    input: true,
    file: true,
    samples: [
      { input: "alice@example.com", size: 128, format: "svg" },
      { input: "bob@example.com\ncarol@example.com", size: 100, format: "png" },
    ],
    related: ["avatar-image-generator", "initials-avatar-generator", "random-svg-generator"],
    refs: ["png"],
    what: ["identicons (5x5 symmetric patterns)", "រូបសម្គាល់ (ទម្រង់ស៊ីមេទ្រី ៥x៥)"],
    run: async (o, input) => {
      const run = { ...startRun(o, { count: 1, format: "svg" }), seed: o.str("seed", "") ?? "" };
      const keys = input
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!keys.length) fail("inputRequired");
      const size = o.int("size", 256, 16, 2048);
      const cell = Math.floor(size / 6);
      const files: [string, Uint8Array, string][] = keys.slice(0, 200).map((k, i) => {
        const cells = identiconCells(k + (o.str("seed", "") ?? ""));
        const fg = PALETTES[Math.abs([...k].reduce((a, c) => a + c.charCodeAt(0), 0)) % PALETTES.length];
        if (run.format === "png") {
          const r = new Raster(size, size, [240, 240, 240]);
          cells.forEach((row, y) =>
            row.forEach((on, x) => on && r.rect(Math.round(cell / 2) + x * cell, Math.round(cell / 2) + y * cell, cell, cell, fg)),
          );
          return [`identicon-${i + 1}.png`, pngBytes(r), "image/png"] as [string, Uint8Array, string];
        }
        const rects = cells
          .flatMap((row, y) =>
            row.map((on, x) =>
              on
                ? `<rect x="${cell / 2 + x * cell}" y="${cell / 2 + y * cell}" width="${cell}" height="${cell}" fill="${rgbHex(fg)}"/>`
                : "",
            ),
          )
          .join("");
        return [
          `identicon-${i + 1}.svg`,
          new TextEncoder().encode(svgDoc(size, size, `<rect width="${size}" height="${size}" fill="#f0f0f0"/>${rects}`)),
          "image/svg+xml",
        ] as [string, Uint8Array, string];
      });
      return multi(run, files, "identicons.zip");
    },
  },
  "svg-placeholder-generator": {
    ...imageTool({
      what: ["SVG placeholders", "កន្លែងទុក SVG"],
      related: ["placeholder-image-generator", "random-svg-generator", "identicon-generator"],
      name: "placeholder",
      fmts: ["svg"],
    }),
    samples: [
      { width: 300, height: 150, seed: "demo", format: "svg", label: "300x150" },
      { width: 200, height: 200, seed: "kh", format: "svg", label: "រូបភាព" },
    ],
  },
  "random-svg-generator": {
    options: [n("width", 400, 16, 2048), n("height", 400, 16, 2048), { name: "seed", type: "text", default: "" }, n("shapes", 12, 1, 500)],
    file: true,
    samples: [
      { width: 300, height: 300, seed: "demo", shapes: 10 },
      { width: 400, height: 200, seed: "wide", shapes: 20 },
    ],
    related: ["identicon-generator", "svg-placeholder-generator", "random-image-generator"],
    refs: ["png"],
    what: ["random SVG art", "សិល្បៈ SVG ចៃដន្យ"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "svg" });
      const [w, h] = [o.int("width", 400, 16, 2048), o.int("height", 400, 16, 2048)];
      const shapes = Array.from({ length: o.int("shapes", 12, 1, 500) }, (_, i) => {
        const x = run.rng.fork(`s${i}`);
        const c = rgbHex(x.pick(PALETTES));
        const op = (0.4 + x.next() * 0.5).toFixed(2);
        return x.pick(["c", "r", "p"]) === "c"
          ? `<circle cx="${x.int(0, w)}" cy="${x.int(0, h)}" r="${x.int(10, Math.max(12, Math.min(w, h) / 3))}" fill="${c}" opacity="${op}"/>`
          : x.bool()
            ? `<rect x="${x.int(0, w)}" y="${x.int(0, h)}" width="${x.int(10, w / 2)}" height="${x.int(10, h / 2)}" fill="${c}" opacity="${op}"/>`
            : `<polygon points="${[0, 1, 2].map(() => `${x.int(0, w)},${x.int(0, h)}`).join(" ")}" fill="${c}" opacity="${op}"/>`;
      });
      return fileOut(
        new TextEncoder().encode(svgDoc(w, h, `<rect width="${w}" height="${h}" fill="#f8fafc"/>${shapes.join("")}`)),
        "image/svg+xml",
        "random.svg",
        { seed: run.seed, shapes: shapes.length },
      );
    },
  },
  "test-png-generator": imageTool({
    what: ["valid PNG test images", "រូបភាព PNG សាកល្បងត្រឹមត្រូវ"],
    related: ["test-jpeg-generator", "test-webp-generator", "placeholder-image-generator"],
    name: "test",
    fmts: ["png"],
    pattern: (_r, rng) => rng.pick(PATTERNS),
    samples: [
      { width: 64, height: 64, seed: "demo", format: "png" },
      { width: 320, height: 200, seed: "big", format: "png", label: "TEST" },
    ],
  }),
  "test-jpeg-generator": imageTool({
    what: ["valid JPEG test images", "រូបភាព JPEG សាកល្បងត្រឹមត្រូវ"],
    related: ["test-png-generator", "test-webp-generator", "test-gif-generator"],
    name: "test",
    fmts: ["jpeg"],
    pattern: (_r, rng) => rng.pick(PATTERNS),
    samples: [
      { width: 64, height: 64, seed: "demo", format: "jpeg" },
      { width: 320, height: 200, seed: "big", format: "jpeg", label: "TEST" },
    ],
  }),
  "test-webp-generator": imageTool({
    what: ["valid lossless WebP test images (two colours)", "រូបភាព WebP គ្មានការបាត់បង់សាកល្បង (ពីរពណ៌)"],
    related: ["test-png-generator", "test-jpeg-generator", "test-gif-generator"],
    name: "test",
    fmts: ["webp"],
    pattern: (_r, rng) => rng.pick(["solid", "checker", "stripes"] as Pattern[]),
    samples: [
      { width: 64, height: 64, seed: "demo", format: "webp" },
      { width: 240, height: 120, seed: "label", format: "webp", label: "WEBP" },
    ],
  }),
  "test-gif-generator": {
    options: [
      n("width", 200, 1, 1024),
      n("height", 200, 1, 1024),
      { name: "seed", type: "text", default: "" },
      n("frames", 1, 1, 60),
      n("delayMs", 200, 20, 5000),
      txt("color", ""),
    ],
    file: true,
    samples: [
      { width: 64, height: 64, seed: "demo", frames: 1, delayMs: 200 },
      { width: 120, height: 120, seed: "anim", frames: 6, delayMs: 100 },
    ],
    related: ["test-png-generator", "test-jpeg-generator", "sample-video-generator"],
    refs: ["png"],
    what: ["valid GIF test images (optionally animated)", "រូបភាព GIF សាកល្បងត្រឹមត្រូវ (អាចមានចលនា)"],
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "gif" });
      const [w, h] = dims(run, 200, 200);
      const bg = color(run, "color", run.rng.pick(PALETTES));
      const k = o.int("frames", 1, 1, 60);
      const frames = Array.from({ length: k }, (_, i) => {
        const r = new Raster(w, h, bg);
        r.gradient(bg, [255 - bg[0], 255 - bg[1], 255 - bg[2]], false);
        r.circle(Math.round(((i + 0.5) / k) * w), Math.round(h / 2), Math.max(3, Math.round(Math.min(w, h) / 5)), [255, 255, 255]);
        r.label(String(i + 1), [0, 0, 0], 10);
        return r;
      });
      return fileOut(await gifBytes(frames, o.int("delayMs", 200, 20, 5000)), "image/gif", "test.gif", { width: w, height: h, frames: k });
    },
  },
  "test-pdf-generator": {
    options: [
      n("pages", 1, 1, 100),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      txt("title", "Test document"),
    ],
    file: true,
    samples: [
      { pages: 1, seed: "demo", title: "Test document" },
      { pages: 3, seed: "three", title: "Report", locale: "kh" },
    ],
    related: ["test-word-document-generator", "test-text-file-generator", "test-zip-file-generator"],
    refs: ["pdf"],
    what: ["valid PDF test documents", "ឯកសារ PDF សាកល្បងត្រឹមត្រូវ"],
    run: async (o) => {
      const run = startRun(o, { count: 24, format: "pdf" });
      const pages = o.int("pages", 1, 1, 100);
      const lines = sampleLines(run, pages * 24);
      return fileOut(
        await pdfBytes(
          o.str("title", "Test document") || "Test document",
          Array.from({ length: pages }, (_, i) => lines.slice(i * 24, i * 24 + 24)),
        ),
        "application/pdf",
        "test.pdf",
        {
          pages,
          note: notice(
            "Built-in PDF fonts print Latin text only; other scripts show as ?",
            "ពុម្ពអក្សរ PDF ដែលមានស្រាប់បង្ហាញតែអក្សរឡាតាំង។ អក្សរផ្សេងទៀតបង្ហាញជា ?",
          ),
        },
      );
    },
  },
  "test-word-document-generator": {
    options: [
      n("paragraphs", 5, 1, 500),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      txt("title", "Test document"),
      { name: "table", type: "boolean", default: true },
    ],
    file: true,
    samples: [
      { paragraphs: 3, seed: "demo", title: "Test document", table: true },
      { paragraphs: 4, seed: "khmer", locale: "kh", title: "ឯកសារសាកល្បង", table: false },
    ],
    related: ["test-pdf-generator", "test-excel-file-generator", "test-text-file-generator"],
    refs: ["zip"],
    what: ["valid Word (.docx) test documents", "ឯកសារ Word (.docx) សាកល្បងត្រឹមត្រូវ"],
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "docx" });
      const paras = makeRows({ ...run, count: o.int("paragraphs", 5, 1, 500) }, "t:paragraph(3)").map((r) => String(r.t));
      const table = o.bool("table", true)
        ? [
            ["ID", "Name", "City"],
            ...makeRows({ ...run, count: 4, rng: run.rng.fork("tb") }, "id:seq(1),n:fullName,c:city").map((r) => [
              String(r.id),
              String(r.n),
              String(r.c),
            ]),
          ]
        : undefined;
      return fileOut(
        await docxBytes(o.str("title", "Test document") || "Test document", paras, table),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "test.docx",
        { paragraphs: paras.length },
      );
    },
  },
  "test-excel-file-generator": records({
    fields: "id:seq(1),name:fullName,email,city,amount:price,date:pastDate(365)",
    format: "xlsx",
    formats: ["xlsx"],
    count: 20,
    what: ["valid Excel (.xlsx) test workbooks", "សៀវភៅការងារ Excel (.xlsx) សាកល្បងត្រឹមត្រូវ"],
    related: ["bulk-excel-generator", "test-csv-file-generator", "test-word-document-generator"],
    refs: ["csv"],
    name: "test",
    samples: [
      { count: 5, seed: "demo", fields: "id:seq(1),name:fullName,email,city,amount:price,date:pastDate(365)" },
      { count: 8, seed: "khmer", locale: "kh", fields: "id:seq(1),name:fullName,city,province" },
    ],
  }),
  "test-csv-file-generator": records({
    fields: "id:seq(1),name:fullName,email,city,amount:price",
    format: "csv",
    formats: ["csv", "tsv"],
    count: 20,
    what: ["CSV test files", "ឯកសារ CSV សាកល្បង"],
    related: ["bulk-csv-generator", "test-excel-file-generator", "test-text-file-generator"],
    refs: ["csv"],
    name: "test",
  }),
  "test-text-file-generator": {
    options: [
      n("paragraphs", 3, 1, 5000),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      sel("lineEnding", ["lf", "crlf"], "lf"),
      sel("encoding", ["utf-8", "utf-8-bom", "utf-16le"], "utf-8"),
    ],
    file: true,
    samples: [
      { paragraphs: 2, seed: "demo", lineEnding: "lf", encoding: "utf-8" },
      { paragraphs: 2, seed: "khmer", locale: "kh", lineEnding: "crlf", encoding: "utf-8-bom" },
    ],
    related: ["test-csv-file-generator", "encoding-compatibility-test-data-generator", "custom-size-test-file-generator"],
    refs: ["unicode"],
    what: ["text test files with chosen line endings and encoding", "ឯកសារអត្ថបទសាកល្បងជាមួយចុងបន្ទាត់ និងការអ៊ិនកូដ"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "txt" });
      let body = makeRows({ ...run, count: o.int("paragraphs", 3, 1, 5000) }, "t:paragraph(3)")
        .map((r) => String(r.t))
        .join("\n\n");
      if (o.str("lineEnding", "lf") === "crlf") body = body.replaceAll("\n", "\r\n");
      const enc = o.str("encoding", "utf-8");
      let bytes: Uint8Array;
      if (enc === "utf-16le") {
        const u = new Uint8Array(2 + body.length * 2);
        u.set([0xff, 0xfe]);
        for (let i = 0; i < body.length; i++) {
          u[2 + i * 2] = body.charCodeAt(i) & 255;
          u[3 + i * 2] = body.charCodeAt(i) >> 8;
        }
        bytes = u;
      } else {
        const t = new TextEncoder().encode(body);
        bytes = enc === "utf-8-bom" ? new Uint8Array([0xef, 0xbb, 0xbf, ...t]) : t;
      }
      return fileOut(bytes, "text/plain", "test.txt", { encoding: enc, seed: run.seed });
    },
  },
  "test-binary-file-generator": {
    options: [
      fileSizeOpt,
      { name: "seed", type: "text", default: "" },
      sel("content", ["random", "zeros", "ones", "pattern"], "random"),
      txt("extension", "bin"),
    ],
    file: true,
    samples: [
      { sizeKb: 1, seed: "demo", content: "random", extension: "bin" },
      { sizeKb: 2, seed: "zero", content: "zeros", extension: "dat" },
    ],
    related: ["custom-size-test-file-generator", "empty-file-generator", "random-byte-generator"],
    refs: ["zip"],
    what: ["binary test files of an exact size", "ឯកសារគោលពីរសាកល្បងដែលមានទំហំជាក់លាក់"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "bin" });
      const size = Math.round(o.num("sizeKb", 4, 0, 20480) * 1024);
      const out = new Uint8Array(size);
      const kind = o.str("content", "random");
      for (let i = 0; i < size; i += 4) {
        const v = kind === "random" ? run.rng.u32() : kind === "ones" ? 0xffffffff : kind === "pattern" ? 0xdeadbeef : 0;
        for (let k = 0; k < 4 && i + k < size; k++) out[i + k] = (v >>> (8 * k)) & 255;
      }
      const ext = (o.str("extension", "bin") || "bin").replace(/[^a-z0-9]/gi, "").slice(0, 8) || "bin";
      return fileOut(out, "application/octet-stream", `test.${ext}`, { seed: run.seed });
    },
  },
  "test-zip-file-generator": {
    options: [n("files", 3, 1, 200), { name: "seed", type: "text", default: "" }, sel("locale", ["en", "kh", "zh", "ja", "ko"], "en")],
    file: true,
    samples: [
      { files: 3, seed: "demo" },
      { files: 5, seed: "khmer", locale: "kh" },
    ],
    related: ["file-upload-test-dataset-generator", "test-binary-file-generator", "test-text-file-generator"],
    refs: ["zip"],
    what: ["valid ZIP archives with text and CSV files", "បណ្ណសារ ZIP ត្រឹមត្រូវដែលមានឯកសារអត្ថបទ និង CSV"],
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "zip" });
      const k = o.int("files", 3, 1, 200);
      const files: Record<string, string> = {
        "README.txt": notice(
          "Synthetic test archive made by Learning Mode Data Generators.\n",
          "បណ្ណសារសាកល្បងបង្កើតដោយ Learning Mode Data Generators។\n",
        ),
      };
      for (let i = 0; i < k; i++) {
        const rows = makeRows({ ...run, count: 3, rng: run.rng.fork(`z${i}`) }, "id:seq(1),n:fullName,c:city");
        files[`docs/file-${i + 1}.${i % 2 ? "csv" : "txt"}`] =
          i % 2
            ? "id,n,c\n" + rows.map((r) => `${r.id},${r.n},${r.c}`).join("\n") + "\n"
            : rows.map((r) => `${r.n} - ${r.c}`).join("\n") + "\n";
      }
      return fileOut(await zipBytes(files), "application/zip", "test.zip", { files: k + 1 });
    },
  },
  "custom-size-test-file-generator": {
    options: [
      n("size", 1024, 0, 20 * 1048576),
      sel("unit", ["bytes", "KB", "MB"], "bytes"),
      sel("type", ["txt", "bin", "csv", "json", "log"], "txt"),
      { name: "seed", type: "text", default: "" },
    ],
    file: true,
    samples: [
      { size: 2048, unit: "bytes", type: "txt", seed: "demo" },
      { size: 1, unit: "KB", type: "json", seed: "json" },
    ],
    related: ["test-binary-file-generator", "file-upload-validation-test-data-generator", "empty-file-generator"],
    refs: ["zip"],
    what: ["files of an exact size for upload limits", "ឯកសារទំហំជាក់លាក់សម្រាប់ដែនកំណត់ផ្ទុកឡើង"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "txt" });
      const unit = o.str("unit", "bytes");
      const size = Math.round(o.num("size", 1024, 0, 20 * 1048576) * (unit === "MB" ? 1048576 : unit === "KB" ? 1024 : 1));
      if (size > 20 * 1048576) fail("sizeTooLarge", { limit: "20 MB" });
      const type = o.str("type", "txt");
      const out = new Uint8Array(size);
      if (type === "bin") for (let i = 0; i < size; i++) out[i] = run.rng.int(0, 255);
      else {
        const head = type === "json" ? '{"data":"' : type === "csv" ? "a,b\n" : "";
        const tail = type === "json" ? '"}' : "";
        const filler = "abcdefghijklmnopqrstuvwxyz0123456789";
        const bytes = [...new TextEncoder().encode(head)];
        while (bytes.length < size - tail.length)
          bytes.push(type === "log" && bytes.length % 80 === 79 ? 10 : filler.charCodeAt(bytes.length % filler.length));
        const all = [...bytes.slice(0, Math.max(0, size - tail.length)), ...new TextEncoder().encode(tail)].slice(0, size);
        out.set(all);
      }
      return fileOut(out, "application/octet-stream", `size-${size}.${type}`, { size });
    },
  },
  "empty-file-generator": {
    options: [txt("extension", "txt"), n("count", 1, 1, 50)],
    file: true,
    samples: [
      { extension: "txt", count: 1 },
      { extension: "csv", count: 3 },
    ],
    related: ["custom-size-test-file-generator", "test-binary-file-generator", "empty-value-generator"],
    refs: ["zip"],
    what: ["zero-byte files", "ឯកសារទំហំ ០ បៃ"],
    run: async (o) => {
      const ext = (o.str("extension", "txt") || "txt").replace(/[^a-z0-9]/gi, "").slice(0, 8) || "txt";
      const k = o.int("count", 1, 1, 50);
      if (k === 1) return fileOut(new Uint8Array(0), "application/octet-stream", `empty.${ext}`);
      return fileOut(
        await zipBytes(Object.fromEntries(Array.from({ length: k }, (_, i) => [`empty-${i + 1}.${ext}`, new Uint8Array(0)]))),
        "application/zip",
        "empty-files.zip",
        { files: k },
      );
    },
  },
  "sample-audio-generator": {
    options: [
      { name: "seed", type: "text", default: "" },
      n("notes", 8, 1, 64),
      n("noteSeconds", 0.3, 0.05, 2),
      sel("sampleRate", ["8000", "16000", "22050", "44100"], "16000"),
    ],
    file: true,
    samples: [
      { seed: "demo", notes: 6, noteSeconds: 0.2, sampleRate: "8000" },
      { seed: "tune", notes: 10, noteSeconds: 0.25, sampleRate: "16000" },
    ],
    related: ["test-audio-file-generator", "sample-video-generator", "test-video-file-generator"],
    refs: ["wav"],
    what: ["short WAV melodies", "បទភ្លេង WAV ខ្លី"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "wav" });
      const rate = Number(o.str("sampleRate", "16000"));
      const scale = [261.63, 293.66, 329.63, 349.23, 392, 440, 493.88, 523.25];
      const freqs = Array.from({ length: o.int("notes", 8, 1, 64) }, (_, i) => run.rng.fork(`n${i}`).pick(scale));
      return fileOut(wavBytes(tone(freqs, o.num("noteSeconds", 0.3, 0.05, 2), rate), rate), "audio/wav", "melody.wav", {
        sampleRate: rate,
        notes: freqs.length,
      });
    },
  },
  "test-audio-file-generator": {
    options: [
      n("frequency", 440, 20, 20000),
      n("seconds", 2, 0.1, 60),
      sel("sampleRate", ["8000", "16000", "22050", "44100"], "44100"),
      n("volumePercent", 40, 0, 100),
    ],
    file: true,
    samples: [
      { frequency: 440, seconds: 1, sampleRate: "8000", volumePercent: 40 },
      { frequency: 1000, seconds: 0.5, sampleRate: "16000", volumePercent: 60 },
    ],
    related: ["sample-audio-generator", "test-video-file-generator", "test-binary-file-generator"],
    refs: ["wav"],
    what: ["WAV sine-tone test files", "ឯកសារសាកល្បងសំឡេង WAV ស៊ីនុស"],
    run: (o) => {
      const rate = Number(o.str("sampleRate", "44100"));
      const f = o.num("frequency", 440, 20, 20000);
      if (f >= rate / 2) fail("rangeOrder", { min: f, max: rate / 2 });
      return fileOut(
        wavBytes(tone([f], o.num("seconds", 2, 0.1, 60), rate, o.num("volumePercent", 40, 0, 100) / 100), rate),
        "audio/wav",
        `tone-${f}hz.wav`,
        { frequency: f, sampleRate: rate },
      );
    },
  },
  "sample-video-generator": videoTool(
    "sample",
    ["sample-audio-generator", "test-video-file-generator", "test-gif-generator"],
    ["sample video clips", "ឈុតវីដេអូគំរូ"],
  ),
  "test-video-file-generator": videoTool(
    "test",
    ["sample-video-generator", "test-audio-file-generator", "movie-trailer-test-url-generator"],
    ["test video files", "ឯកសារវីដេអូសាកល្បង"],
  ),
  "test-subtitle-file-generator": {
    ...entertainmentTools["subtitle-test-data-generator"],
    file: true,
    related: ["subtitle-test-data-generator", "test-video-file-generator", "random-sentence-generator"],
  },
  "file-metadata-generator": records({
    fields:
      "fileId:uuid,name:fileName,path:filePath,extension:pick(jpg;png;pdf;txt;csv;json;zip;mp4;docx),sizeBytes:int(0;50000000),created:pastDate(900),modified:pastDate(100),owner:username",
    count: 12,
    what: ["file metadata records", "កំណត់ត្រាទិន្នន័យមេនៃឯកសារ"],
    related: ["file-upload-test-dataset-generator", "random-file-name-generator", "random-file-path-generator"],
    refs: ["http"],
    name: "file-metadata",
    post: (rows, run) =>
      rows.map((r, i) => ({
        ...r,
        // Name, path and extension describe the same file.
        name: String(r.name).replace(/[^.]+$/, String(r.extension)),
        path: String(r.path).replace(/[^/]+$/, String(r.name).replace(/[^.]+$/, String(r.extension))),
        // A file cannot have been changed before it was created.
        modified: String(r.modified) < String(r.created) ? r.created : r.modified,
        mimeType:
          (
            {
              jpg: "image/jpeg",
              png: "image/png",
              pdf: "application/pdf",
              txt: "text/plain",
              csv: "text/csv",
              json: "application/json",
              zip: "application/zip",
              mp4: "video/mp4",
              docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            } as Record<string, string>
          )[String(r.extension)] ?? "application/octet-stream",
        sha256: run.rng.fork(`h${i}`).chars(64, "0123456789abcdef"),
        readonly: run.rng.fork(`r${i}`).bool(0.1),
      })),
  }),
  "file-upload-test-dataset-generator": {
    options: [{ name: "seed", type: "text", default: "" }, sel("locale", ["en", "kh", "zh", "ja", "ko"], "en")],
    file: true,
    samples: [
      { seed: "demo", locale: "en" },
      { seed: "khmer", locale: "kh" },
    ],
    related: ["test-zip-file-generator", "file-upload-validation-test-data-generator", "custom-size-test-file-generator"],
    refs: ["zip", "owasp"],
    what: ["a ZIP of valid and edge-case upload files plus a manifest", "ZIP នៃឯកសារផ្ទុកឡើងត្រឹមត្រូវ និងករណីពិសេស ជាមួយបញ្ជី"],
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "zip" });
      const png = pngBytes(new Raster(32, 32, run.rng.pick(PALETTES)));
      const jpg = await jpegBytes(new Raster(32, 32, run.rng.pick(PALETTES)));
      const pdf = await pdfBytes("Upload test", [["Valid PDF for upload tests."]]);
      const files: Record<string, string | Uint8Array> = {
        "valid/image.png": png,
        "valid/photo.jpg": jpg,
        "valid/document.pdf": pdf,
        "valid/notes.txt": "Plain text\n",
        "valid/data.csv": "id,name\n1,Test\n",
        "edge/empty.txt": new Uint8Array(0),
        "edge/no-extension": "file without an extension\n",
        "edge/double.ext.png.txt": "double extension\n",
        "edge/spaces in name.txt": "spaces\n",
        "edge/ünïcödé-ឯកសារ.txt": "unicode name\n",
        "edge/mismatch.png": "this is text, not a PNG\n",
      };
      const manifest = Object.keys(files).map((p) => ({
        path: p,
        bytes: typeof files[p] === "string" ? new TextEncoder().encode(files[p] as string).length : (files[p] as Uint8Array).length,
        expected: p.startsWith("valid/")
          ? "accept"
          : p.includes("mismatch")
            ? "reject (content does not match extension)"
            : "depends on your rules",
      }));
      files["manifest.json"] = JSON.stringify({ id: uuidV4(run.rng), files: manifest }, null, 2);
      return fileOut(await zipBytes(files), "application/zip", "upload-test-dataset.zip", { files: Object.keys(files).length });
    },
  },
};

function videoTool(name: string, related: string[], what: [string, string]): Body {
  return {
    options: [
      n("width", 320, 16, 1280),
      n("height", 180, 16, 720),
      { name: "seed", type: "text", default: "" },
      n("seconds", 2, 1, 20),
      n("fps", 10, 1, 30),
      sel("format", ["avi", "mp4", "webm"], "avi"),
    ],
    file: true,
    samples: [
      { width: 160, height: 90, seed: "demo", seconds: 1, fps: 5, format: "avi" },
      { width: 240, height: 136, seed: "wide", seconds: 2, fps: 8, format: "avi" },
    ],
    related,
    refs: ["wav"],
    what,
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "avi" });
      const [w, h] = dims(run, 320, 180);
      const fps = o.int("fps", 10, 1, 30);
      const total = Math.round(o.num("seconds", 2, 1, 20) * fps);
      const bg = run.rng.pick(PALETTES);
      const draw = (i: number): Raster => {
        const r = new Raster(w, h, bg);
        r.gradient(bg, [255 - bg[0], 255 - bg[1], 255 - bg[2]], true);
        r.circle(Math.round(((i + 0.5) / total) * w), Math.round(h / 2), Math.max(4, Math.round(h / 6)), [255, 255, 255]);
        r.label(`${Math.floor(i / fps)}:${String(i % fps).padStart(2, "0")}`, [0, 0, 0], 8);
        return r;
      };
      const meta = { width: w, height: h, frames: total, fps };
      if (run.format === "avi")
        return fileOut(
          await aviMjpegBytes(
            Array.from({ length: total }, (_, i) => draw(i)),
            fps,
          ),
          "video/x-msvideo",
          `${name}.avi`,
          { ...meta, codec: "MJPEG" },
        );
      if (typeof OffscreenCanvas === "undefined" || typeof VideoEncoder === "undefined") fail("unsupportedBrowser");
      const mb = await import("mediabunny");
      const output = new mb.Output({
        format: run.format === "webm" ? new mb.WebMOutputFormat() : new mb.Mp4OutputFormat(),
        target: new mb.BufferTarget(),
      });
      const codec = await mb.getFirstEncodableVideoCodec(output.format.getSupportedVideoCodecs(), { width: w, height: h });
      if (!codec) fail("unsupportedBrowser");
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d")!;
      const src = new mb.CanvasSource(canvas, { codec, bitrate: 1_000_000 });
      output.addVideoTrack(src, { frameRate: fps });
      await output.start();
      for (let i = 0; i < total; i++) {
        const r = draw(i);
        ctx.putImageData(new ImageData(new Uint8ClampedArray(r.data), w, h), 0, 0);
        await src.add(i / fps, 1 / fps);
      }
      src.close();
      await output.finalize();
      const buf = (output.target as InstanceType<typeof mb.BufferTarget>).buffer;
      if (!buf) fail("unsupportedBrowser");
      return new FileOut(new Blob([buf], { type: run.format === "webm" ? "video/webm" : "video/mp4" }), `${name}.${run.format}`, {
        ...meta,
        codec,
      });
    },
  };
}
