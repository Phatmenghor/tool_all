/* Group 2: colour converters (48 tools). One parametrised converter builds the format pairs; a few tools have their own options. */
import type { Opts } from "../../shared/opts";
import type { ReportData } from "../../shared/report";
import { RAL_CLASSIC, BOOTSTRAP, MATERIAL, TAILWIND } from "../data/palettes";
import {
  allFormats,
  bad,
  formatColor,
  hexOf,
  nearestNamed,
  NAMED_HEX,
  parseColor,
  round,
  toBytes,
  tryParse,
  type Col,
  type FormatId,
} from "../core/space";
import { deltaE, kelvinToRgb, mccamyCct } from "../core/metrics";
import {
  boolOpt,
  formatOpt,
  formatOptions,
  listOpt,
  makeTool,
  MAX_LIST,
  modernOpt,
  numOpt,
  precisionOpt,
  sel,
  gamutOpt,
  splitColorText,
  textOut,
  upperOpt,
  type ColorOption,
  type ColorTool,
} from "../core/spec";
import { runtimeT } from "@/i18n/runtime";
import { swatches } from "../core/kit";

const ONINVALID = sel("onInvalid", ["fail", "skip", "mark"], "fail");
const whiteOpt = sel("whitePoint", ["d50", "d65"], "d50");
const FMT: ColorOption[] = [precisionOpt, upperOpt, modernOpt, gamutOpt];

/** Splits input into entries: one colour per line (a line may hold a CSS function with commas). */
function entries(o: Opts, bareFrom: string): string[] {
  const text = o.str("input", "", true, null, 200_000) ?? "";
  const lines =
    bareFrom === "rgb" ||
    bareFrom === "hsl" ||
    bareFrom === "cmyk" ||
    bareFrom === "hsv" ||
    bareFrom === "lab" ||
    bareFrom === "lch" ||
    bareFrom === "hwb"
      ? text
          .split(/[\n\r;]+/)
          .map((l) => l.trim())
          .filter(Boolean)
      : splitColorText(text);
  if (lines.length > MAX_LIST) throw bad("TOO_MANY_COLORS", runtimeT("colorTools.errors.tooMany", { max: MAX_LIST }));
  return lines;
}

interface ConvResult {
  lines: string[];
  rows: { input: string; output: string; outOfGamut: boolean; how: string; error?: string }[];
}

/** Converts every entry from `from` (a hint for bare numbers) to `to`. */
export function convertEntries(o: Opts, from: string, to: FormatId): ConvResult {
  const list = entries(o, from);
  const f = formatOptions(o);
  const mode = o.choice("onInvalid", ["fail", "skip", "mark"], "fail");
  const lines: string[] = [];
  const rows: ConvResult["rows"] = [];
  list.forEach((raw, i) => {
    const c = tryParse(raw, from === "css" || from === "auto" || from === "name" ? undefined : from);
    if (!c) {
      if (mode === "fail")
        throw bad("INVALID_COLOR", runtimeT("colorTools.errors.invalidAtLine", { line: i + 1, value: raw.slice(0, 40) }));
      if (mode === "mark") lines.push(`! ${raw}`);
      rows.push({ input: raw, output: "", outOfGamut: false, how: "none", error: "invalid" });
      return;
    }
    const r = formatColor(c, to, f);
    lines.push(r.text);
    rows.push({ input: raw, output: r.text, outOfGamut: r.outOfGamut, how: r.how });
  });
  if (!rows.some((r) => !r.error)) throw bad("NO_COLORS", runtimeT("colorTools.errors.tooFew", { min: 1 }));
  return { lines, rows };
}

function conversionOut(res: ConvResult, to: string, slug: string) {
  const mapped = res.rows.filter((r) => r.outOfGamut).length;
  const meta: ReportData = { converted: res.rows.filter((r) => !r.error).length, target: to };
  if (res.rows.some((r) => r.error)) meta.skipped = res.rows.filter((r) => r.error).length;
  if (mapped) meta.gamutMapped = mapped;
  return textOut(res.lines.join("\n"), `${slug}.txt`, "text/plain", meta);
}

const converter = (slug: string, from: string, to: FormatId, examples: ColorTool["examples"], extra: ColorOption[] = []): ColorTool =>
  makeTool(
    [{ name: "input", type: "textarea", required: true, rows: 6 }, ...extra, ...FMT, ONINVALID],
    (o) => conversionOut(convertEntries(o, from, to), to, slug),
    examples,
  );

const pair = (slug: string, from: string, to: FormatId, a: string, b: string, extra: ColorOption[] = []) =>
  converter(slug, from, to, [{ input: a }, { input: b, precision: 3, onInvalid: "skip" }], extra);

// ----------------------------------------------------------------------------------------------------------------- helpers for the wide-gamut tools

const wide = (slug: string, space: FormatId, label: string): ColorTool =>
  makeTool(
    [
      { name: "input", type: "textarea", required: true, rows: 6 },
      sel("direction", [`srgb-to-${label}`, `${label}-to-srgb`], `srgb-to-${label}`),
      ...FMT,
      ONINVALID,
    ],
    (o) => {
      const toWide = o.choice("direction", [`srgb-to-${label}`, `${label}-to-srgb`], `srgb-to-${label}`) === `srgb-to-${label}`;
      return conversionOut(convertEntries(o, toWide ? "rgb" : label, toWide ? space : "rgb"), toWide ? space : "rgb", slug);
    },
    [
      { input: "#1e90ff\n#ff0000", direction: `srgb-to-${label}` },
      { input: "0.1 0.55 0.95", direction: `${label}-to-srgb`, precision: 3 },
    ],
  );

// ----------------------------------------------------------------------------------------------------------------- data lookups

const levenshtein = (a: string, b: string) => {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
};

export type NamePalette = "css" | "tailwind" | "material" | "bootstrap" | "ral";
export const NAME_PALETTES: readonly NamePalette[] = ["css", "tailwind", "material", "bootstrap", "ral"];

export function namePaletteEntries(p: NamePalette): { name: string; hex: string }[] {
  if (p === "css") return Object.entries(NAMED_HEX).map(([name, hex]) => ({ name, hex }));
  if (p === "tailwind")
    return Object.entries(TAILWIND).flatMap(([n, s]) => Object.entries(s).map(([k, hex]) => ({ name: `${n}-${k}`, hex })));
  if (p === "material")
    return Object.entries(MATERIAL).flatMap(([n, s]) => Object.entries(s).map(([k, hex]) => ({ name: `${n}-${k}`, hex })));
  if (p === "bootstrap") return Object.entries(BOOTSTRAP).map(([name, hex]) => ({ name, hex }));
  return RAL_CLASSIC.map((r) => ({ name: `${r.code} ${r.name}`, hex: r.hex }));
}

/** Nearest entries of a named palette by CIEDE2000. */
export function nearestInPalette(c: Col, p: NamePalette, count = 1) {
  const list = namePaletteEntries(p).map((e) => {
    const col = parseColor(e.hex);
    return { ...e, deltaE: round(deltaE(c, col, "ciede2000"), 3) };
  });
  list.sort((a, b) => a.deltaE - b.deltaE || a.name.localeCompare(b.name));
  return list.slice(0, count);
}

const nameToHex = makeTool(
  [{ name: "input", type: "textarea", required: true, rows: 6 }, ...FMT, ONINVALID],
  (o) => {
    const names = (o.str("input", "", true) ?? "")
      .split(/[\n\r,;]+/)
      .map((s) =>
        s
          .trim()
          .toLowerCase()
          .replace(/[\s_]+/g, ""),
      )
      .filter(Boolean);
    const mode = o.choice("onInvalid", ["fail", "skip", "mark"], "fail");
    const f = formatOptions(o);
    const lines: string[] = [];
    for (const n of names) {
      if (!(n in NAMED_HEX)) {
        const near = Object.keys(NAMED_HEX).sort((a, b) => levenshtein(n, a) - levenshtein(n, b))[0];
        if (mode === "fail")
          throw bad("UNKNOWN_NAME", runtimeT("colorTools.errors.unknownName", { name: n.slice(0, 30), suggestion: near }));
        if (mode === "mark") lines.push(`! ${n}`);
        continue;
      }
      lines.push(formatColor(parseColor(NAMED_HEX[n]), "hex", f).text);
    }
    return textOut(lines.join("\n"), "color-name-to-hex.txt", "text/plain", {
      converted: lines.length,
      standard: "CSS Color 4 named colours (148)",
    });
  },
  [{ input: "rebeccapurple\ncornflowerblue" }, { input: "Dark Orange, tomato\nnotacolor", onInvalid: "skip", uppercase: true }],
);

const hexToName = makeTool(
  [
    { name: "input", type: "textarea", required: true, rows: 6 },
    sel("palette", NAME_PALETTES, "css"),
    numOpt("matches", 1, 1, 10),
    ONINVALID,
  ],
  (o) => {
    const p = o.choice<NamePalette>("palette", NAME_PALETTES, "css");
    const n = o.int("matches", 1, 1, 10);
    const rows = entries(o, "hex").flatMap((raw) => {
      const c = tryParse(raw, "hex");
      if (!c) {
        if (o.choice("onInvalid", ["fail", "skip", "mark"], "fail") === "fail")
          throw bad("INVALID_COLOR", runtimeT("colorTools.errors.invalid", { label: "color", value: raw.slice(0, 40) }));
        return [];
      }
      const best = nearestInPalette(c, p, n);
      return [{ input: raw, hex: hexOf(c), exact: best[0].deltaE === 0, nearest: best }];
    });
    return {
      palette: p,
      metric: "CIEDE2000 (CIE Lab, D65)",
      results: rows,
      swatches: swatches(
        rows.map((r) => parseColor(r.hex)),
        rows.map((r) => r.nearest[0].name),
      ),
    } satisfies ReportData;
  },
  [{ input: "#1e90ff\n#663399" }, { input: "#2563eb", palette: "tailwind", matches: 3 }],
);

const kelvin = makeTool(
  [{ name: "input", type: "textarea", required: true, rows: 5 }, formatOpt("format", "hex", ["name", "css"]), ...FMT],
  (o) => {
    const lines = (o.str("input", "", true) ?? "")
      .split(/[\n\r,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const f = formatOptions(o);
    const fmt = o.choice("format", ["hex", "rgb", "hsl", "oklch", "lab", "display-p3", "cmyk", "hsv", "hwb"], "hex") as FormatId;
    const rows = lines.map((l) => {
      const k = Number(l.replace(/k$/i, ""));
      if (!Number.isFinite(k) || k < 1000 || k > 40000)
        throw bad("INVALID_OPTION", runtimeT("colorTools.errors.kelvinRange", { value: l.slice(0, 20) }));
      const c = kelvinToRgb(k);
      return { kelvin: k, color: formatColor(c, fmt, f).text, hex: hexOf(c), roundTripMcCamyK: Math.round(mccamyCct(c)) };
    });
    return {
      model: "Tanner Helland black-body curve fit (approximate, 1000-40000 K)",
      results: rows,
      swatches: swatches(
        rows.map((r) => parseColor(r.hex)),
        rows.map((r) => `${r.kelvin} K`),
      ),
    } satisfies ReportData;
  },
  [{ input: "2700\n6500" }, { input: "1900, 5600, 10000", format: "rgb" }],
  { status: "approximate", statusNote: "Tanner Helland curve fit of the Planckian locus" },
);

// ----------------------------------------------------------------------------------------------------------------- universal tools

const FROM_IDS = [
  "auto",
  "hex",
  "rgb",
  "hsl",
  "hsv",
  "hwb",
  "cmyk",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "xyz",
  "yuv",
  "ycbcr",
  "hsi",
  "linear-rgb",
  "display-p3",
  "adobe-rgb",
  "rec2020",
  "prophoto",
] as const;
const TO_IDS = [
  "hex",
  "hex8",
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "hsv",
  "hwb",
  "cmyk",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "xyz",
  "yuv",
  "ycbcr",
  "hsi",
  "linear-rgb",
  "display-p3",
  "adobe-rgb",
  "rec2020",
  "prophoto",
  "name",
  "css",
] as const;

const universal = makeTool(
  [{ name: "input", type: "textarea", required: true, rows: 6 }, sel("from", FROM_IDS, "auto"), ...FMT, whiteOpt, ONINVALID],
  (o) => {
    const from = o.choice("from", FROM_IDS, "auto");
    const list = entries(o, from);
    const f = formatOptions(o);
    const results = list.map((raw) => {
      const c = tryParse(raw, from === "auto" ? undefined : from);
      if (!c) throw bad("INVALID_COLOR", runtimeT("colorTools.errors.invalid", { label: "color", value: raw.slice(0, 40) }));
      return { input: raw, ...allFormats(c, f) };
    });
    return {
      count: results.length,
      results,
      swatches: swatches(results.map((r) => parseColor(String((r as Record<string, string>).hex ?? "#000000")))),
    } satisfies ReportData;
  },
  [{ input: "#1e90ff" }, { input: "oklch(0.7 0.25 150)\nrgb(255 0 128 / 0.5)", whitePoint: "d65", precision: 3 }],
);

const cssConverter = makeTool(
  [{ name: "input", type: "textarea", required: true, rows: 5 }, sel("to", TO_IDS, "hex"), ...FMT, whiteOpt, ONINVALID],
  (o) => conversionOut(convertEntries(o, "css", o.choice("to", TO_IDS, "hex")), o.choice("to", TO_IDS, "hex"), "css-color-converter"),
  [
    { input: "rebeccapurple\nhsl(210 50% 40% / 0.8)", to: "rgb" },
    { input: "color(display-p3 1 0.2 0.3)", to: "oklch", modernSyntax: true },
  ],
);

const spaceConverter = makeTool(
  [
    { name: "input", type: "textarea", required: true, rows: 6 },
    sel("from", FROM_IDS, "auto"),
    sel("to", TO_IDS, "oklch"),
    ...FMT,
    whiteOpt,
    ONINVALID,
  ],
  (o) => {
    const to = o.choice("to", TO_IDS, "oklch");
    return conversionOut(convertEntries(o, o.choice("from", FROM_IDS, "auto"), to), to, "color-space-converter");
  },
  [
    { input: "#1e90ff", from: "hex", to: "oklab" },
    { input: "50 20 -30", from: "lab", to: "display-p3", whitePoint: "d50", precision: 4 },
  ],
);

const bulk = makeTool(
  [
    { name: "input", type: "textarea", required: true, rows: 10 },
    sel("from", FROM_IDS, "auto"),
    sel("to", TO_IDS, "hex"),
    sel("output", ["lines", "csv", "json"], "lines"),
    ...FMT,
    whiteOpt,
    ONINVALID,
  ],
  (o) => {
    const to = o.choice("to", TO_IDS, "hex");
    const res = convertEntries(o, o.choice("from", FROM_IDS, "auto"), to);
    const kind = o.choice("output", ["lines", "csv", "json"], "lines");
    if (kind === "lines") return conversionOut(res, to, "bulk-color-converter");
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const text =
      kind === "csv"
        ? ["input,output,gamut", ...res.rows.map((r) => `${q(r.input)},${q(r.output)},${r.error ? "invalid" : r.how}`)].join("\n")
        : JSON.stringify(
            res.rows.map((r) => ({ input: r.input, output: r.output || null, gamut: r.error ? "invalid" : r.how })),
            null,
            2,
          );
    return textOut(text, `bulk-color-converter.${kind === "csv" ? "csv" : "json"}`, kind === "csv" ? "text/csv" : "application/json", {
      rows: res.rows.length,
      target: to,
    });
  },
  [
    { input: "#ff0000\n#00ff00\n#0000ff", to: "rgb" },
    { input: "red\nrgb(0 128 255)\nnope", to: "hsl", output: "csv", onInvalid: "mark" },
  ],
);

export const convertTools: Record<string, ColorTool> = {
  "universal-color-converter": universal,
  "hex-to-rgb": pair("hex-to-rgb", "hex", "rgb", "#1e90ff\n#f80", "#1E90FF80\n1e90ff"),
  "rgb-to-hex": pair("rgb-to-hex", "rgb", "hex", "rgb(30, 144, 255)\n255 128 0", "30,144,255\n0 0 0 / 0.5"),
  "hex-to-rgba": pair("hex-to-rgba", "hex", "rgba", "#1e90ff\n#1e90ff80", "#f80c\n#00000040"),
  "rgba-to-hex": pair("rgba-to-hex", "rgb", "hex8", "rgba(30, 144, 255, 0.5)\nrgba(0,0,0,1)", "30 144 255 0.25\nrgb(255 0 0 / 0.5)"),
  "hex-to-hsl": pair("hex-to-hsl", "hex", "hsl", "#1e90ff\n#ffffff", "#663399\n#ff8800"),
  "hsl-to-hex": pair("hsl-to-hex", "hsl", "hex", "hsl(210, 100%, 56%)\n120 50% 40%", "hsl(300 76% 72% / 0.5)\n0 0% 100%"),
  "hex-to-hsv": pair("hex-to-hsv", "hex", "hsv", "#1e90ff", "#ff8800\n#000000"),
  "hsv-to-hex": pair("hsv-to-hex", "hsv", "hex", "210 88 100", "hsv(30, 100%, 100%)\n0 0 50"),
  "hex-to-cmyk": pair("hex-to-cmyk", "hex", "cmyk", "#1e90ff", "#ff8800\n#00ff00"),
  "cmyk-to-hex": pair("cmyk-to-hex", "cmyk", "hex", "cmyk(88%, 44%, 0%, 0%)", "0 80 90 10\n100 100 100 100"),
  "rgb-to-hsl": pair("rgb-to-hsl", "rgb", "hsl", "30 144 255", "rgb(255, 255, 255)\n0,0,0"),
  "hsl-to-rgb": pair("hsl-to-rgb", "hsl", "rgb", "210 100% 56%", "hsl(0 100% 50%)\n120 100 25"),
  "rgb-to-hsv": pair("rgb-to-hsv", "rgb", "hsv", "30 144 255", "255 0 0\n128 128 128"),
  "hsv-to-rgb": pair("hsv-to-rgb", "hsv", "rgb", "210 88 100", "0 100 100\n240 100 50"),
  "rgb-to-cmyk": pair("rgb-to-cmyk", "rgb", "cmyk", "30 144 255", "255 255 255\n0 0 0"),
  "cmyk-to-rgb": pair("cmyk-to-rgb", "cmyk", "rgb", "88 44 0 0", "0 100 100 0\n0 0 0 100"),
  "rgb-to-lab": pair("rgb-to-lab", "rgb", "lab", "30 144 255", "255 255 255\n255 0 0", [whiteOpt]),
  "lab-to-rgb": pair("lab-to-rgb", "lab", "rgb", "lab(60 20 -60)", "50 80 70\nlab(100 0 0)", [whiteOpt]),
  "rgb-to-lch": pair("rgb-to-lch", "rgb", "lch", "30 144 255", "255 0 0\n128 128 128", [whiteOpt]),
  "lch-to-rgb": pair("lch-to-rgb", "lch", "rgb", "lch(60 60 270)", "50 80 40\nlch(29.57 131.2 133.1)", [whiteOpt]),
  "rgb-to-xyz": pair("rgb-to-xyz", "rgb", "xyz", "30 144 255", "255 255 255\n255 0 0", [whiteOpt]),
  "xyz-to-rgb": pair("xyz-to-rgb", "xyz", "rgb", "0.2 0.25 0.9", "0.95047 1 1.08883\ncolor(xyz-d65 0.4124 0.2126 0.0193)", [whiteOpt]),
  "rgb-to-oklab": pair("rgb-to-oklab", "rgb", "oklab", "30 144 255", "255 255 255\n255 0 0"),
  "oklab-to-rgb": pair("oklab-to-rgb", "oklab", "rgb", "oklab(0.7 -0.1 -0.1)", "0.62796 0.22486 0.12585\n1 0 0"),
  "rgb-to-oklch": pair("rgb-to-oklch", "rgb", "oklch", "30 144 255", "255 0 0\n0 128 0"),
  "oklch-to-rgb": pair("oklch-to-rgb", "oklch", "rgb", "oklch(0.7 0.15 250)", "0.62796 0.25768 29.23\noklch(0.7 0.4 150)"),
  "rgb-to-hwb": pair("rgb-to-hwb", "rgb", "hwb", "30 144 255", "255 0 0\n128 128 128"),
  "hwb-to-rgb": pair("hwb-to-rgb", "hwb", "rgb", "210 12 0", "hwb(0 0% 0%)\n0 50 50"),
  "rgb-to-yuv": pair("rgb-to-yuv", "rgb", "yuv", "30 144 255", "255 255 255\n255 0 0"),
  "yuv-to-rgb": pair("yuv-to-rgb", "yuv", "rgb", "0.5 0.1 -0.1", "1 0 0\n0.299 -0.147 0.615"),
  "rgb-to-ycbcr": pair("rgb-to-ycbcr", "rgb", "ycbcr", "30 144 255", "255 255 255\n255 0 0"),
  "ycbcr-to-rgb": pair("ycbcr-to-rgb", "ycbcr", "rgb", "128 128 128", "76.245 84.972 255\n235 128 128"),
  "rgb-to-hsi": pair("rgb-to-hsi", "rgb", "hsi", "30 144 255", "255 0 0\n128 128 128"),
  "hsi-to-rgb": pair("hsi-to-rgb", "hsi", "rgb", "210 80 50", "0 100 33.33\n120 50 40"),
  "srgb-to-linear-rgb": pair("srgb-to-linear-rgb", "rgb", "linear-rgb", "128 128 128", "255 255 255\n30 144 255"),
  "linear-rgb-to-srgb": pair("linear-rgb-to-srgb", "linear-rgb", "rgb", "0.2158 0.2158 0.2158", "1 1 1\n0.0129 0.2790 1"),
  "srgb-to-display-p3": pair("srgb-to-display-p3", "rgb", "display-p3", "30 144 255", "255 0 0\n0 255 0"),
  "display-p3-to-srgb": pair("display-p3-to-srgb", "display-p3", "rgb", "0.2 0.6 1", "color(display-p3 1 0 0)\n0 1 0"),
  "adobe-rgb-converter": wide("adobe-rgb-converter", "adobe-rgb", "adobe-rgb"),
  "rec2020-color-converter": wide("rec2020-color-converter", "rec2020", "rec2020"),
  "prophoto-rgb-converter": wide("prophoto-rgb-converter", "prophoto", "prophoto"),
  "color-temperature-to-rgb": kelvin,
  "color-name-to-hex": nameToHex,
  "hex-to-nearest-color-name": hexToName,
  "css-color-converter": cssConverter,
  "color-space-converter": spaceConverter,
  "bulk-color-converter": bulk,
};

void boolOpt;
void listOpt;
void toBytes;
void nearestNamed;
void FMT;
