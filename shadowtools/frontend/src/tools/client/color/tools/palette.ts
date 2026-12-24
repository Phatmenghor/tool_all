/* Group 3: palette tools (33 tools). Exporter and importer live in io.ts and are added to this group by the registry. */
import type { Opts } from "../../shared/opts";
import { generateColor, type Style } from "../core/generate";
import { BLACK, WHITE, describeColor, hexList, parsePaletteText, swatches, type PaletteItem } from "../core/kit";
import {
  HARMONIES,
  contrastRatio,
  deltaE,
  fromOklch,
  harmonyColors,
  oklchOf,
  rotateHue,
  type Harmony,
  type HueSpace,
} from "../core/metrics";
import {
  NATURE,
  SEASONS,
  SORT_KEYS,
  asItems,
  bootstrapScale,
  colorScale,
  dedupeItems,
  fromRecipe,
  materialScale,
  mix,
  paletteReport,
  shade,
  sortItems,
  tint,
  type SortKey,
} from "../core/palette";
import { bad, formatColor, hexOf, parseColor, round, type Col } from "../core/space";
import {
  boolOpt,
  colorOpt,
  countOpt,
  formatOpt,
  listOpt,
  makeTool,
  numOpt,
  precisionOpt,
  randomSource,
  readColor,
  seedOpt,
  sel,
  textOpt,
  upperOpt,
  type ColorOption,
  type ColorTool,
} from "../core/spec";
import { runtimeT } from "@/i18n/runtime";

const FMT = formatOpt("format", "hex");
const COMMON: ColorOption[] = [FMT, precisionOpt, upperOpt];
const SPACE = sel("space", ["hsl", "oklch"], "hsl");

const maxItems = (items: PaletteItem[]) => {
  if (items.length > 2000) throw bad("TOO_MANY_COLORS", runtimeT("colorTools.errors.tooMany", { max: 2000 }));
  return items;
};
const readPalette = (o: Opts, name = "palette", min = 1): PaletteItem[] => {
  const items = maxItems(parsePaletteText(o.str(name, "", true, null, 200_000) ?? ""));
  if (items.length < min) throw bad("TOO_FEW_COLORS", runtimeT("colorTools.errors.tooFew", { min }));
  return items;
};
const palOpt = (name = "palette"): ColorOption => ({ name, type: "textarea", required: true, rows: 8 });
const SAMPLE = "Brand blue: #1e90ff\nCoral: #ff7f50\nMint: #98ff98\n#2f2f2f";

/** Expands harmony hues to `count` colours by alternating tints and shades of each hue. */
function expandHarmony(hues: Col[], count: number): Col[] {
  const out = hues.slice(0, count);
  let ring = 1;
  while (out.length < count) {
    for (const h of hues) {
      if (out.length >= count) break;
      out.push(ring % 2 ? tint(h, 0.25 + 0.1 * Math.floor(ring / 2)) : shade(h, 0.2 + 0.1 * Math.floor(ring / 2)));
    }
    ring++;
  }
  return out;
}

function harmonyPalette(slug: string, scheme: Harmony, fixedLabel: string): ColorTool {
  return makeTool(
    [colorOpt(), SPACE, numOpt("count", 5, 2, 30), ...COMMON],
    (o) => {
      const base = readColor(o);
      const space = o.choice<HueSpace>("space", ["hsl", "oklch"], "hsl");
      const hues = harmonyColors(base, scheme, space);
      const cols = expandHarmony(hues, o.int("count", 5, 2, 30));
      return paletteReport(asItems(cols), o, { scheme: fixedLabel, hueSpace: space, baseHex: hexOf(base) });
    },
    [{ color: "#1e90ff" }, { color: "#e4572e", count: 8, space: "oklch" }],
  );
}

function styleGenerator(slug: string, style: Style): ColorTool {
  return makeTool(
    [colorOpt("color", "", false), countOpt(6, 40), seedOpt, ...COMMON],
    (o) => {
      const src = randomSource(o.str("seed", null));
      const baseText = o.str("color", null);
      const hue = baseText ? oklchOf(readColor(o)).h : undefined;
      const cols = Array.from({ length: o.int("count", 6, 1, 40) }, (_, i) =>
        generateColor(style, src.next, hue === undefined ? undefined : hue + i * 12),
      );
      return paletteReport(asItems(cols), o, { style, seeded: src.seeded, anchoredToBaseHue: hue !== undefined });
    },
    [
      { count: 5, seed: "demo" },
      { color: "#e4572e", count: 8, seed: "demo-2", format: "oklch" },
    ],
  );
}

// ----------------------------------------------------------------------------------------------------------------- role palettes

function rolePalette(slug: string, build: (base: Col, dark: boolean) => { name: string; color: Col }[]): ColorTool {
  return makeTool(
    [colorOpt(), sel("mode", ["light", "dark"], "light"), ...COMMON],
    (o) => {
      const base = readColor(o);
      const dark = o.choice("mode", ["light", "dark"], "light") === "dark";
      const roles = build(base, dark);
      const surface = roles.find((r) => r.name === "background")?.color ?? (dark ? BLACK : WHITE);
      const report = paletteReport(
        asItems(
          roles.map((r) => r.color),
          roles.map((r) => r.name),
        ),
        o,
        { mode: dark ? "dark" : "light" },
      );
      report.contrast = roles
        .filter((r) => r.name !== "background")
        .map((r) => ({ role: r.name, ratioOnBackground: round(contrastRatio(r.color, surface), 2) }));
      return report;
    },
    [{ color: "#1e90ff" }, { color: "#6d28d9", mode: "dark" }],
  );
}

const neutralOf = (base: Col, l: number) => fromOklch(l, Math.min(0.02, oklchOf(base).c * 0.15), oklchOf(base).h);
const textOn = (bgDark: boolean, base: Col) => neutralOf(base, bgDark ? 0.95 : 0.2);

const brand = rolePalette("brand", (base, dark) => {
  const o = oklchOf(base);
  return [
    { name: "background", color: neutralOf(base, dark ? 0.16 : 0.99) },
    { name: "surface", color: neutralOf(base, dark ? 0.22 : 0.96) },
    { name: "text", color: textOn(dark, base) },
    { name: "primary", color: base },
    { name: "primary-light", color: tint(base, 0.4) },
    { name: "primary-dark", color: shade(base, 0.3) },
    { name: "secondary", color: fromOklch(o.l, o.c * 0.8, (o.h + 150) % 360) },
    { name: "accent", color: fromOklch(Math.min(0.85, o.l + 0.05), Math.max(o.c, 0.15), (o.h + 60) % 360) },
  ];
});

const website = rolePalette("website", (base, dark) => [
  { name: "background", color: neutralOf(base, dark ? 0.15 : 1) },
  { name: "surface", color: neutralOf(base, dark ? 0.2 : 0.97) },
  { name: "border", color: neutralOf(base, dark ? 0.32 : 0.88) },
  { name: "text", color: textOn(dark, base) },
  { name: "text-muted", color: neutralOf(base, dark ? 0.72 : 0.45) },
  { name: "primary", color: dark ? tint(base, 0.15) : base },
  { name: "primary-hover", color: dark ? tint(base, 0.3) : shade(base, 0.15) },
  { name: "link", color: dark ? tint(base, 0.35) : shade(base, 0.1) },
  { name: "accent", color: rotateHue(base, 150, "oklch") },
]);

const dashboard = rolePalette("dashboard", (base, dark) => {
  const o = oklchOf(base);
  const series = Array.from({ length: 6 }, (_, i) => fromOklch(dark ? 0.75 : 0.62, Math.min(o.c, 0.16) || 0.12, (o.h + i * 60) % 360));
  return [
    { name: "background", color: neutralOf(base, dark ? 0.14 : 0.98) },
    { name: "card", color: neutralOf(base, dark ? 0.2 : 1) },
    { name: "text", color: textOn(dark, base) },
    ...series.map((c, i) => ({ name: `series-${i + 1}`, color: c })),
    { name: "positive", color: fromOklch(dark ? 0.78 : 0.62, 0.16, 150) },
    { name: "negative", color: fromOklch(dark ? 0.72 : 0.58, 0.2, 25) },
  ];
});

const scaleTool = (kind: "material" | "tailwind" | "bootstrap") =>
  makeTool(
    [colorOpt(), ...COMMON],
    (o) => {
      const base = readColor(o);
      const scale: { key: string | number; color: Col }[] =
        kind === "material" ? materialScale(base) : kind === "bootstrap" ? bootstrapScale(base) : colorScale(base);
      const items = scale.map((s) => ({ color: s.color, name: String(s.key), source: hexOf(s.color) }));
      const extra: Record<string, unknown> = { baseHex: hexOf(base) };
      if (kind === "tailwind") {
        extra.tailwindConfig = `colors: {\n  brand: {\n${scale.map((s) => `    ${s.key}: '${hexOf(s.color)}',`).join("\n")}\n  },\n},`;
      } else if (kind === "bootstrap") {
        extra.sass = scale.map((s) => `$brand-${s.key}: ${hexOf(s.color)};`).join("\n");
      } else {
        extra.sass = scale.map((s) => `$md-${s.key}: ${hexOf(s.color)};`).join("\n");
      }
      return paletteReport(items, o, {
        ...extra,
        method:
          kind === "bootstrap"
            ? "Bootstrap 5.3 tint-color/shade-color (weighted sRGB mix with white or black)"
            : "OKLCH lightness curve calibrated on Tailwind/Material hues (an approximation, not the vendor's own generator)",
      });
    },
    [{ color: "#1e90ff" }, { color: "#e4572e", format: "rgb" }],
    kind === "bootstrap" ? {} : { status: "approximate", statusNote: "Scale computed in OKLCH; vendor palettes are hand-tuned" },
  );

const seasonal = makeTool(
  [sel("season", Object.keys(SEASONS), "autumn"), countOpt(6, 30), seedOpt, ...COMMON],
  (o) => {
    const season = o.choice("season", Object.keys(SEASONS), "autumn");
    const src = randomSource(o.str("seed", null));
    return paletteReport(asItems(fromRecipe(SEASONS[season], o.int("count", 6, 1, 30), src.next)), o, { season, seeded: src.seeded });
  },
  [
    { season: "autumn", seed: "demo" },
    { season: "winter", count: 10, seed: "demo", format: "oklch" },
  ],
);

const nature = makeTool(
  [sel("scene", Object.keys(NATURE), "forest"), countOpt(6, 30), seedOpt, ...COMMON],
  (o) => {
    const scene = o.choice("scene", Object.keys(NATURE), "forest");
    const src = randomSource(o.str("seed", null));
    return paletteReport(asItems(fromRecipe(NATURE[scene], o.int("count", 6, 1, 30), src.next)), o, { scene, seeded: src.seeded });
  },
  [
    { scene: "forest", seed: "demo" },
    { scene: "ocean", count: 9, seed: "demo", format: "hsl" },
  ],
);

// ----------------------------------------------------------------------------------------------------------------- editing tools

const editor = makeTool(
  [
    palOpt(),
    numOpt("lightness", 0, -50, 50),
    numOpt("chroma", 0, -50, 50),
    numOpt("hue", 0, -360, 360),
    boolOpt("reverse", false),
    boolOpt("removeDuplicates", false),
    textOpt("namePrefix", ""),
    ...COMMON,
  ],
  (o) => {
    let items = readPalette(o);
    const dl = o.num("lightness", 0, -50, 50) / 100;
    const dc = o.num("chroma", 0, -50, 50) / 100;
    const dh = o.num("hue", 0, -360, 360);
    items = items.map((it) => {
      const k = oklchOf(it.color);
      return {
        ...it,
        color: fromOklch(Math.min(1, Math.max(0, k.l + dl)), Math.max(0, k.c * (1 + dc)), (k.h + dh + 360) % 360, it.color.alpha ?? 1),
      };
    });
    if (o.bool("removeDuplicates", false)) items = dedupeItems(items);
    if (o.bool("reverse", false)) items = items.reverse();
    const prefix = o.str("namePrefix", "");
    if (prefix) items = items.map((it, i) => ({ ...it, name: `${prefix}-${i + 1}` }));
    return paletteReport(items, o, { edits: { lightnessPercent: dl * 100, chromaPercent: dc * 100, hueDegrees: dh } });
  },
  [
    { palette: SAMPLE, lightness: 5 },
    { palette: SAMPLE, hue: 30, chroma: 10, reverse: true, namePrefix: "brand", removeDuplicates: true },
  ],
);

const comparison = makeTool(
  [palOpt("paletteA"), palOpt("paletteB"), numOpt("threshold", 2.3, 0, 50)],
  (o) => {
    const a = readPalette(o, "paletteA");
    const b = readPalette(o, "paletteB");
    const th = o.num("threshold", 2.3, 0, 50);
    const matches = a.map((x) => {
      const best = b.map((y) => ({ y, d: deltaE(x.color, y.color, "ciede2000") })).sort((p, q) => p.d - q.d)[0];
      return { from: hexOf(x.color), nearest: hexOf(best.y.color), deltaE2000: round(best.d, 3), similar: best.d <= th };
    });
    const onlyB = b.filter((y) => !a.some((x) => deltaE(x.color, y.color, "ciede2000") <= th));
    return {
      method: "CIEDE2000 on CIE Lab (D65); a Delta E of about 2.3 is a just-noticeable difference",
      threshold: th,
      sizes: { a: a.length, b: b.length },
      matches,
      onlyInA: matches.filter((m) => !m.similar).map((m) => m.from),
      onlyInB: onlyB.map((x) => hexOf(x.color)),
      averageNearestDeltaE: round(matches.reduce((s, m) => s + m.deltaE2000, 0) / matches.length, 3),
      swatches: swatches([...a.map((x) => x.color), ...b.map((x) => x.color)], [...a.map(() => "A"), ...b.map(() => "B")]),
    };
  },
  [
    { paletteA: "#1e90ff\n#ff7f50\n#98ff98", paletteB: "#1f8fff\n#ff0000\n#98fb98" },
    { paletteA: SAMPLE, paletteB: "#1e90ff\n#444", threshold: 5 },
  ],
);

const sorter = makeTool(
  [palOpt(), sel("by", SORT_KEYS, "hue"), boolOpt("descending", false), ...COMMON],
  (o) =>
    paletteReport(sortItems(readPalette(o), o.choice<SortKey>("by", SORT_KEYS, "hue"), o.bool("descending", false)), o, {
      sortedBy: o.choice("by", SORT_KEYS, "hue"),
    }),
  [
    { palette: SAMPLE, by: "hue" },
    { palette: SAMPLE, by: "lightness", descending: true },
  ],
);

const randomizer = makeTool(
  [palOpt(), seedOpt, numOpt("jitter", 0, 0, 100), ...COMMON],
  (o) => {
    const items = readPalette(o);
    const src = randomSource(o.str("seed", null));
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(src.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    const jit = o.num("jitter", 0, 0, 100) / 100;
    const res = jit
      ? out.map((it) => {
          const k = oklchOf(it.color);
          return {
            ...it,
            color: fromOklch(
              Math.min(1, Math.max(0, k.l + (src.next() - 0.5) * 0.2 * jit)),
              k.c,
              (k.h + (src.next() - 0.5) * 40 * jit + 360) % 360,
            ),
          };
        })
      : out;
    return paletteReport(res, o, { seeded: src.seeded, algorithm: "Fisher-Yates shuffle" });
  },
  [
    { palette: SAMPLE, seed: "demo" },
    { palette: SAMPLE, seed: "demo", jitter: 50 },
  ],
);

const merger = makeTool(
  [
    { name: "palettes", type: "textarea", required: true, rows: 10 },
    numOpt("threshold", 0, 0, 30),
    sel("sort", ["none", ...SORT_KEYS], "none"),
    numOpt("limit", 0, 0, 2000),
    ...COMMON,
  ],
  (o) => {
    const parts = (o.str("palettes", "", true, null, 200_000) ?? "").split(/\n\s*(?:---+|\n)\s*\n?/);
    let items = parts.flatMap((p) => parsePaletteText(p));
    if (!items.length) throw bad("TOO_FEW_COLORS", runtimeT("colorTools.errors.tooFew", { min: 1 }));
    const before = items.length;
    items = dedupeItems(items, o.num("threshold", 0, 0, 30));
    const sort = o.choice("sort", ["none", ...SORT_KEYS], "none");
    if (sort !== "none") items = sortItems(items, sort as SortKey);
    const limit = o.int("limit", 0, 0, 2000);
    if (limit > 0) items = items.slice(0, limit);
    return paletteReport(items, o, { inputPalettes: parts.length, before, removedDuplicates: before - items.length });
  },
  [{ palettes: "#1e90ff\n#ff7f50\n---\n#ff7f50\n#98ff98" }, { palettes: "#1e90ff\n#1f8fff\n\n#98ff98", threshold: 3, sort: "hue" }],
);

const customBuilder = makeTool(
  [
    { name: "colors", type: "textarea", required: true, rows: 8 },
    boolOpt("autoName", true),
    boolOpt("removeDuplicates", true),
    sel("sort", ["none", ...SORT_KEYS], "none"),
    ...COMMON,
  ],
  (o) => {
    let items = maxItems(parsePaletteText(o.str("colors", "", true, null, 200_000) ?? ""));
    if (!items.length) throw bad("TOO_FEW_COLORS", runtimeT("colorTools.errors.tooFew", { min: 1 }));
    if (o.bool("removeDuplicates", true)) items = dedupeItems(items);
    const sort = o.choice("sort", ["none", ...SORT_KEYS], "none");
    if (sort !== "none") items = sortItems(items, sort as SortKey);
    if (o.bool("autoName", true)) items = items.map((it) => ({ ...it, name: it.name ?? describeColor(it.color) }));
    const report = paletteReport(items, o);
    report.contrast = items.map((it) => ({
      hex: hexOf(it.color),
      onWhite: round(contrastRatio(it.color, WHITE), 2),
      onBlack: round(contrastRatio(it.color, BLACK), 2),
    }));
    return report;
  },
  [{ colors: SAMPLE }, { colors: "rebeccapurple\nhsl(30 90% 55%)\n#663399\nteal", sort: "lightness", autoName: false }],
);

const randomPalette = makeTool(
  [
    countOpt(6, 40),
    sel("style", ["any", "pastel", "neon", "dark", "light", "warm", "cool", "neutral", "vintage", "earth"], "any"),
    seedOpt,
    boolOpt("harmonious", true),
    ...COMMON,
  ],
  (o) => {
    const src = randomSource(o.str("seed", null));
    const n = o.int("count", 6, 1, 40);
    const style = o.choice<Style>(
      "style",
      ["any", "pastel", "neon", "dark", "light", "warm", "cool", "neutral", "vintage", "earth"],
      "any",
    );
    const baseHue = src.next() * 360;
    const harmonious = o.bool("harmonious", true);
    const cols = Array.from({ length: n }, (_, i) =>
      generateColor(style, src.next, harmonious ? (baseHue + (i % 3) * 120 + (i / 3) * 12) % 360 : undefined),
    );
    return paletteReport(asItems(cols), o, { style, harmonious, seeded: src.seeded });
  },
  [
    { count: 5, seed: "demo" },
    { count: 8, style: "pastel", seed: "demo", harmonious: false },
  ],
);

const harmonyGenerator = makeTool(
  [colorOpt(), sel("scheme", HARMONIES, "triadic"), SPACE, numOpt("angle", 30, 5, 90), numOpt("count", 0, 0, 30), ...COMMON],
  (o) => {
    const base = readColor(o);
    const scheme = o.choice<Harmony>("scheme", HARMONIES, "triadic");
    const hues = harmonyColors(base, scheme, o.choice<HueSpace>("space", ["hsl", "oklch"], "hsl"), o.num("angle", 30, 5, 90));
    const count = o.int("count", 0, 0, 30);
    const cols = count > hues.length ? expandHarmony(hues, count) : hues;
    return paletteReport(asItems(cols), o, { scheme, baseHex: hexOf(base) });
  },
  [
    { color: "#1e90ff", scheme: "triadic" },
    { color: "#e4572e", scheme: "analogous", angle: 20, space: "oklch" },
  ],
);

const extraSwatches = (cols: Col[]) => hexList(cols);
void extraSwatches;

export const paletteTools: Record<string, ColorTool> = {
  "color-palette-generator": makeTool(
    [colorOpt(), sel("scheme", HARMONIES, "analogous"), numOpt("count", 6, 2, 30), SPACE, ...COMMON],
    (o) => {
      const base = readColor(o);
      const scheme = o.choice<Harmony>("scheme", HARMONIES, "analogous");
      const cols = expandHarmony(
        harmonyColors(base, scheme, o.choice<HueSpace>("space", ["hsl", "oklch"], "hsl")),
        o.int("count", 6, 2, 30),
      );
      return paletteReport(asItems(cols), o, { scheme, baseHex: hexOf(base) });
    },
    [{ color: "#1e90ff" }, { color: "#ff7f50", scheme: "square", count: 10, space: "oklch" }],
  ),
  "random-color-palette-generator": randomPalette,
  "custom-color-palette-builder": customBuilder,
  "brand-color-palette-generator": brand,
  "website-color-palette-generator": website,
  "dashboard-color-palette-generator": dashboard,
  "material-design-color-palette-generator": scaleTool("material"),
  "tailwind-css-color-palette-generator": scaleTool("tailwind"),
  "bootstrap-color-palette-generator": scaleTool("bootstrap"),
  "pastel-color-palette-generator": styleGenerator("pastel", "pastel"),
  "vintage-color-palette-generator": styleGenerator("vintage", "vintage"),
  "neon-color-palette-generator": styleGenerator("neon", "neon"),
  "dark-color-palette-generator": styleGenerator("dark", "dark"),
  "light-color-palette-generator": styleGenerator("light", "light"),
  "neutral-color-palette-generator": styleGenerator("neutral", "neutral"),
  "seasonal-color-palette-generator": seasonal,
  "nature-color-palette-generator": nature,
  "monochromatic-color-palette-generator": harmonyPalette("monochromatic", "monochromatic", "Monochromatic"),
  "analogous-color-palette-generator": harmonyPalette("analogous", "analogous", "Analogous"),
  "complementary-color-palette-generator": harmonyPalette("complementary", "complementary", "Complementary"),
  "split-complementary-color-palette-generator": harmonyPalette("split", "split-complementary", "Split complementary"),
  "triadic-color-palette-generator": harmonyPalette("triadic", "triadic", "Triadic"),
  "tetradic-color-palette-generator": harmonyPalette("tetradic", "tetradic", "Tetradic (rectangle)"),
  "square-color-palette-generator": harmonyPalette("square", "square", "Square"),
  "color-harmony-generator": harmonyGenerator,
  "color-palette-editor": editor,
  "color-palette-comparison": comparison,
  "color-palette-sorter": sorter,
  "color-palette-randomizer": randomizer,
  "color-palette-merger": merger,
};

void listOpt;
void parseColor;
void formatColor;
void mix;
