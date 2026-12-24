/* Group 11: colour charts and references (20 tools). */
import { BOOTSTRAP_COLORS, MATERIAL_FAMILIES, RAL_CLASSIC, TAILWIND_FAMILIES, webSafeColors } from "../data/palettes";
import { BLACK, WHITE, swatches } from "../core/kit";
import { HARMONIES, contrastRatio, fromOklch, harmonyColors, kelvinToRgb, wcagLevels, type Harmony } from "../core/metrics";
import { mix } from "../core/palette";
import { NAMED_HEX, formatColor, fromBytes, hexOf, parseColor, round, type Col } from "../core/space";
import { colorOpt, makeTool, numOpt, readColor, sel, textOpt, type ColorTool } from "../core/spec";

const namedChart = makeTool(
  [textOpt("search", ""), numOpt("limit", 48, 1, 148)],
  (o) => {
    const q = (o.str("search", "") ?? "").trim().toLowerCase();
    const limit = o.int("limit", 48, 1, 148);
    const all = Object.entries(NAMED_HEX).filter(([name, hex]) => !q || name.includes(q) || hex.includes(q));
    const shown = all.slice(0, limit);
    return {
      totalCssNamedColors: Object.keys(NAMED_HEX).length,
      matching: all.length,
      colors: shown.map(([name, hex]) => ({ name, hex, rgb: formatColor(parseColor(hex), "rgb").text })),
      swatches: shown.map(([name, hex]) => ({ hex, label: name })),
    };
  },
  [
    { search: "blue", limit: 20 },
    { search: "", limit: 36 },
  ],
);

const rampChart = (kind: "hex" | "rgb" | "hsl" | "hsv" | "cmyk"): ColorTool =>
  makeTool(
    [numOpt("steps", 12, 4, 24)],
    (o) => {
      const n = o.int("steps", 12, 4, 24);
      const cols = Array.from({ length: n }, (_, i) => fromOklch(0.68, 0.17, (360 * i) / n));
      return {
        model: kind.toUpperCase(),
        entries: cols.map((c, i) => ({
          step: i + 1,
          hex: hexOf(c),
          value: formatColor(c, kind).text,
        })),
        swatches: swatches(
          cols,
          cols.map((c) => formatColor(c, kind).text),
        ),
      };
    },
    [{ steps: 12 }, { steps: 18 }],
  );

const webSafeChart = makeTool(
  [textOpt("search", ""), numOpt("limit", 72, 1, 216)],
  (o) => {
    const q = (o.str("search", "") ?? "").trim().toLowerCase();
    const all = webSafeColors().filter((c) => !q || c.hex.includes(q));
    const shown = all.slice(0, o.int("limit", 72, 1, 216));
    return { totalWebSafeColors: 216, shown: shown.length, colors: shown, swatches: shown.map((c) => ({ hex: c.hex, label: c.name })) };
  },
  [{ limit: 36 }, { search: "ff", limit: 36 }],
);

const familyChart = (name: string, families: Record<string, Record<string, string>>): ColorTool =>
  makeTool(
    [sel("family", ["all", ...Object.keys(families)], "blue")],
    (o) => {
      const fam = o.choice("family", ["all", ...Object.keys(families)], "blue");
      const keys = fam === "all" ? Object.keys(families) : [fam];
      const rows: { family: string; shade: string; hex: string }[] = [];
      for (const f of keys) {
        for (const [shade, hex] of Object.entries(families[f])) rows.push({ family: f, shade, hex });
      }
      return {
        system: name,
        family: fam,
        count: rows.length,
        colors: rows,
        swatches: rows.slice(0, 66).map((r) => ({ hex: r.hex, label: `${r.family}-${r.shade}` })),
      };
    },
    [{ family: "blue" }, { family: "emerald" in families ? "emerald" : "teal" }],
  );

const bootstrapChart = makeTool(
  [sel("group", ["all", "theme", "base"], "all")],
  (o) => {
    const g = o.choice("group", ["all", "theme", "base"], "all");
    const list = BOOTSTRAP_COLORS.filter((c) => g === "all" || c.group === g);
    return { system: "Bootstrap 5.3", count: list.length, colors: list, swatches: list.map((c) => ({ hex: c.hex, label: c.name })) };
  },
  [{ group: "theme" }, { group: "all" }],
);

const ralChart = makeTool(
  [textOpt("search", "")],
  (o) => {
    const q = (o.str("search", "") ?? "").trim().toLowerCase();
    const list = RAL_CLASSIC.filter(
      (r) => !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || r.family.includes(q),
    );
    return {
      note: "RAL Classic sRGB equivalents are approximate reference values; use physical RAL fan decks for manufacturing.",
      count: list.length,
      colors: list,
      swatches: list.map((r) => ({ hex: r.hex, label: `${r.code} ${r.name}` })),
    };
  },
  [{ search: "" }, { search: "blue" }],
  { status: "approximate", statusNote: "RAL Classic sRGB values are approximate, not official physical RAL standards" },
);

const tempChart = makeTool(
  [numOpt("minKelvin", 1800, 1000, 20000), numOpt("maxKelvin", 12000, 2000, 40000), numOpt("steps", 12, 3, 30)],
  (o) => {
    const lo = o.num("minKelvin", 1800, 1000, 20000);
    const hi = Math.max(lo + 500, o.num("maxKelvin", 12000, 2000, 40000));
    const n = o.int("steps", 12, 3, 30);
    const rows = Array.from({ length: n }, (_, i) => {
      const k = Math.round(lo + ((hi - lo) * i) / (n - 1));
      const c = kelvinToRgb(k);
      return { kelvin: k, hex: hexOf(c), color: c };
    });
    return {
      note: "Approximate sRGB black-body colours (Tanner Helland curve fit).",
      entries: rows.map(({ kelvin, hex }) => ({ kelvin, hex })),
      swatches: swatches(
        rows.map((r) => r.color),
        rows.map((r) => `${r.kelvin}K`),
      ),
    };
  },
  [
    { minKelvin: 1800, maxKelvin: 10000, steps: 10 },
    { minKelvin: 2700, maxKelvin: 6500, steps: 8 },
  ],
  { status: "approximate", statusNote: "Black-body curve fit to sRGB" },
);

const harmonyChart = makeTool(
  [colorOpt("base", "#2563eb"), sel("harmony", HARMONIES, "triadic")],
  (o) => {
    const base = readColor(o, "base", "base");
    const h = o.choice<Harmony>("harmony", HARMONIES, "triadic");
    const cols = harmonyColors(base, h, "oklch");
    return { harmony: h, base: hexOf(base), colors: cols.map((c) => hexOf(c)), swatches: swatches(cols) };
  },
  [
    { base: "#2563eb", harmony: "triadic" },
    { base: "#ef4444", harmony: "split-complementary" },
  ],
);

const wheelRef = makeTool(
  [numOpt("divisions", 12, 6, 36)],
  (o) => {
    const n = o.int("divisions", 12, 6, 36);
    const cols = Array.from({ length: n }, (_, i) => fromOklch(0.68, 0.17, (360 * i) / n));
    return {
      divisions: n,
      wheel: cols.map((c, i) => ({ angleDeg: round((360 * i) / n, 1), hex: hexOf(c) })),
      swatches: swatches(
        cols,
        cols.map((_, i) => `${Math.round((360 * i) / n)}deg`),
      ),
    };
  },
  [{ divisions: 12 }, { divisions: 24 }],
);

const mixRampChart = (kind: "shades" | "tints" | "tones"): ColorTool =>
  makeTool(
    [colorOpt("base", "#2563eb"), numOpt("steps", 10, 3, 20)],
    (o) => {
      const base = readColor(o, "base", "base");
      const n = o.int("steps", 10, 3, 20);
      const target: Col = kind === "tints" ? WHITE : kind === "shades" ? BLACK : fromBytes(128, 128, 128);
      const cols = Array.from({ length: n }, (_, i) => mix(base, target, i / (n - 1), "oklab"));
      return {
        kind,
        base: hexOf(base),
        steps: cols.map((c, i) => ({ percent: Math.round((i / (n - 1)) * 100), hex: hexOf(c) })),
        swatches: swatches(
          cols,
          cols.map((_, i) => `${Math.round((i / (n - 1)) * 100)}%`),
        ),
      };
    },
    [
      { base: "#2563eb", steps: 10 },
      { base: "#e11d48", steps: 8 },
    ],
  );

const a11yChart = makeTool(
  [colorOpt("background", "#ffffff")],
  (o) => {
    const bg = readColor(o, "background", "background");
    const samples = [
      "#000000",
      "#111827",
      "#374151",
      "#4b5563",
      "#6b7280",
      "#9ca3af",
      "#d1d5db",
      "#ffffff",
      "#1d4ed8",
      "#15803d",
      "#b91c1c",
      "#b45309",
    ];
    const rows = samples.map((hex) => {
      const c = parseColor(hex);
      const ratio = round(contrastRatio(c, bg), 2);
      return { hex, ratio, ...wcagLevels(ratio) };
    });
    return { background: hexOf(bg), rows, swatches: rows.map((r) => ({ hex: r.hex, label: `${r.ratio}:1` })) };
  },
  [{ background: "#ffffff" }, { background: "#0f172a" }],
);

export const chartTools: Record<string, ColorTool> = {
  "html-color-names-chart": namedChart,
  "css-named-colors-chart": namedChart,
  "hex-color-chart": rampChart("hex"),
  "rgb-color-chart": rampChart("rgb"),
  "hsl-color-chart": rampChart("hsl"),
  "hsv-color-chart": rampChart("hsv"),
  "cmyk-color-chart": rampChart("cmyk"),
  "web-safe-color-chart": webSafeChart,
  "material-design-color-chart": familyChart("Material Design 2", MATERIAL_FAMILIES),
  "tailwind-css-color-chart": familyChart("Tailwind CSS v3", TAILWIND_FAMILIES),
  "bootstrap-color-chart": bootstrapChart,
  "ral-color-reference": ralChart,
  "color-temperature-chart": tempChart,
  "color-harmony-chart": harmonyChart,
  "color-wheel-reference": wheelRef,
  "color-shades-chart": mixRampChart("shades"),
  "color-tints-chart": mixRampChart("tints"),
  "color-tones-chart": mixRampChart("tones"),
  "color-accessibility-chart": a11yChart,
  "color-contrast-reference": a11yChart,
};
