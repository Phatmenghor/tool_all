/* Group 10: colour analysis and comparison tools (31 tools). */
import { inGamut } from "culori/fn";
import { parsePaletteText, swatches } from "../core/kit";
import { contrastRatio, deltaE, deltaEMeaning, fromOklch, mccamyCct, oklchOf, relativeLuminance, type DeltaMethod } from "../core/metrics";
import { SORT_KEYS, dedupeItems, sortItems, type SortKey } from "../core/palette";
import {
  alphaOf,
  bad,
  channel,
  convert,
  formatColor,
  hexOf,
  isInSrgb,
  nearestNamed,
  round,
  toBytes,
  toSrgb,
  tryParse,
  type Col,
} from "../core/space";
import {
  boolOpt,
  colorOpt,
  countOpt,
  listOpt,
  makeTool,
  numOpt,
  readColor,
  readColorList,
  sel,
  textOpt,
  type ColorTool,
} from "../core/spec";

const colorCompare = makeTool(
  [colorOpt("colorA", "#1e90ff"), colorOpt("colorB", "#2563eb"), sel("whitePoint", ["d65", "d50"], "d65")],
  (o) => {
    const a = readColor(o, "colorA", "colorA");
    const b = readColor(o, "colorB", "colorB");
    const wp = o.choice<"d65" | "d50">("whitePoint", ["d65", "d50"], "d65");
    const d76 = round(deltaE(a, b, "cie76", wp), 3);
    const d94 = round(deltaE(a, b, "cie94", wp), 3);
    const d00 = round(deltaE(a, b, "ciede2000", wp), 3);
    return {
      colorA: hexOf(a),
      colorB: hexOf(b),
      whitePoint: wp.toUpperCase(),
      deltaE76: d76,
      deltaE94: d94,
      deltaE2000: d00,
      meaning: deltaEMeaning(d00),
      contrastRatio: round(contrastRatio(a, b), 2),
      swatches: swatches([a, b], ["A", "B"]),
    };
  },
  [
    { colorA: "#1e90ff", colorB: "#2563eb" },
    { colorA: "#ff0000", colorB: "#00ff00", whitePoint: "d50" },
  ],
);

const deltaTool = (method: DeltaMethod, label: string): ColorTool =>
  makeTool(
    [colorOpt("colorA", "#1e90ff"), colorOpt("colorB", "#2563eb"), sel("whitePoint", ["d65", "d50"], "d65")],
    (o) => {
      const a = readColor(o, "colorA", "colorA");
      const b = readColor(o, "colorB", "colorB");
      const wp = o.choice<"d65" | "d50">("whitePoint", ["d65", "d50"], "d65");
      const d = round(deltaE(a, b, method, wp), 4);
      return {
        method: label,
        whitePoint: wp.toUpperCase(),
        deltaE: d,
        meaning: deltaEMeaning(d),
        swatches: swatches([a, b], ["A", "B"]),
      };
    },
    [
      { colorA: "#1e90ff", colorB: "#2563eb" },
      { colorA: "#ff0000", colorB: "#f50000", whitePoint: "d50" },
    ],
  );

const similarity = makeTool(
  [colorOpt("colorA", "#1e90ff"), colorOpt("colorB", "#2563eb"), numOpt("threshold", 10, 0.5, 100)],
  (o) => {
    const a = readColor(o, "colorA", "colorA");
    const b = readColor(o, "colorB", "colorB");
    const th = o.num("threshold", 10, 0.5, 100);
    const d00 = deltaE(a, b, "ciede2000");
    const score = round(Math.max(0, 100 - d00), 2);
    return {
      deltaE2000: round(d00, 3),
      similarityScorePercent: score,
      withinThreshold: d00 <= th,
      threshold: th,
      meaning: deltaEMeaning(d00),
      swatches: swatches([a, b], ["A", "B"]),
    };
  },
  [
    { colorA: "#1e90ff", colorB: "#2563eb", threshold: 10 },
    { colorA: "#ff0000", colorB: "#0000ff", threshold: 10 },
  ],
);

const nearestFromList = makeTool(
  [colorOpt("target", "#2563eb"), listOpt("palette", 5), countOpt(3, 20)],
  (o) => {
    const target = readColor(o, "target", "target");
    const items = parsePaletteText(o.str("palette", "", true) ?? "");
    if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one candidate colour.");
    const ranked = items
      .map((it) => ({
        name: it.name ?? hexOf(it.color),
        hex: hexOf(it.color),
        color: it.color,
        deltaE2000: round(deltaE(target, it.color, "ciede2000"), 3),
      }))
      .sort((a, b) => a.deltaE2000 - b.deltaE2000)
      .slice(0, o.int("count", 3, 1, 20));
    return {
      target: hexOf(target),
      nearest: ranked.map(({ name, hex, deltaE2000 }) => ({ name, hex, deltaE2000 })),
      swatches: swatches([target, ...ranked.map((r) => r.color)], ["target", ...ranked.map((r) => `${r.name} (dE ${r.deltaE2000})`)]),
    };
  },
  [
    { target: "#2563eb", palette: "#1e90ff\n#ef4444\n#10b981\n#1d4ed8", count: 3 },
    { target: "#f97316", palette: "#ea580c\n#f59e0b\n#0ea5e9", count: 2 },
  ],
);

const nearestCss = makeTool(
  [colorOpt("color", "#2563eb"), countOpt(5, 20)],
  (o) => {
    const c = readColor(o);
    const n = o.int("count", 5, 1, 20);
    const matches = nearestNamed(c, n);
    return {
      input: hexOf(c),
      exactMatch: matches[0].distance === 0 ? matches[0].name : null,
      nearest: matches,
      swatches: [{ hex: hexOf(c), label: "input" }, ...matches.map((m) => ({ hex: m.hex, label: m.name }))],
    };
  },
  [
    { color: "#2563eb", count: 5 },
    { color: "#ff7f50", count: 3 },
  ],
);

const distanceCalc = makeTool(
  [colorOpt("colorA", "#1e90ff"), colorOpt("colorB", "#2563eb")],
  (o) => {
    const a = readColor(o, "colorA", "colorA");
    const b = readColor(o, "colorB", "colorB");
    const ba = toBytes(a),
      bb = toBytes(b);
    const euclid = Math.hypot(ba.r - bb.r, ba.g - bb.g, ba.b - bb.b);
    const rMean = (ba.r + bb.r) / 2;
    const redmean = Math.sqrt(
      (2 + rMean / 256) * (ba.r - bb.r) ** 2 + 4 * (ba.g - bb.g) ** 2 + (2 + (255 - rMean) / 256) * (ba.b - bb.b) ** 2,
    );
    return {
      srgbEuclidean: round(euclid, 3),
      redmeanWeightedRgb: round(redmean, 3),
      ciede2000: round(deltaE(a, b, "ciede2000"), 3),
      swatches: swatches([a, b], ["A", "B"]),
    };
  },
  [
    { colorA: "#1e90ff", colorB: "#2563eb" },
    { colorA: "#000000", colorB: "#ffffff" },
  ],
);

const metricCalc = (kind: "brightness" | "luminance" | "saturation" | "hue" | "temperature"): ColorTool =>
  makeTool(
    [listOpt("colors", 4)],
    (o) => {
      const { colors } = readColorList(o, "colors", 1, 200);
      const results = colors.map((c) => {
        const b = toBytes(c);
        const h = convert("hsl", c);
        const k = oklchOf(c);
        if (kind === "brightness") {
          const yiq = (b.r * 299 + b.g * 587 + b.b * 114) / 1000;
          const hsp = Math.sqrt(0.299 * b.r ** 2 + 0.587 * b.g ** 2 + 0.114 * b.b ** 2);
          return { hex: hexOf(c), perceivedBrightnessYiq: round(yiq, 2), hspBrightness: round(hsp, 2), oklchLightness: round(k.l, 4) };
        }
        if (kind === "luminance")
          return { hex: hexOf(c), wcagRelativeLuminance: round(relativeLuminance(c), 5), oklchLightness: round(k.l, 4) };
        if (kind === "saturation")
          return { hex: hexOf(c), hslSaturationPercent: round(channel(h, "s") * 100, 2), oklchChroma: round(k.c, 4) };
        if (kind === "hue") return { hex: hexOf(c), hslHueDeg: round(channel(h, "h"), 2), oklchHueDeg: round(k.h, 2) };
        const cct = mccamyCct(c);
        // Saturated colours are far from the Planckian locus and give meaningless (even negative) values.
        const meaningful = cct >= 1000 && cct <= 40000;
        return {
          hex: hexOf(c),
          approximateCctKelvin: meaningful ? round(cct, 0) : null,
          note: meaningful
            ? "McCamy approximation (best near Planckian locus, 2000-12500 K)"
            : "Outside 1000-40000 K: this colour has no meaningful colour temperature",
        };
      });
      return { metric: kind, results, swatches: swatches(colors) };
    },
    [{ colors: "#1e90ff\n#ff7f50\n#111827" }, { colors: "#ffffff\n#fff4e5\n#cce4ff" }],
    kind === "temperature" ? { status: "approximate", statusNote: "McCamy correlated colour temperature approximation" } : {},
  );

const gamutChecker = makeTool(
  [listOpt("colors", 4)],
  (o) => {
    const { colors } = readColorList(o, "colors", 1, 200);
    return {
      results: colors.map((c) => ({
        input: formatColor(c, "css").text,
        srgb: isInSrgb(c),
        displayP3: inGamut("p3")(c),
        a98Rgb: inGamut("a98")(c),
        rec2020: inGamut("rec2020")(c),
        prophotoRgb: inGamut("prophoto")(c),
      })),
      swatches: swatches(colors),
    };
  },
  [{ colors: "#1e90ff\ncolor(display-p3 1 0 0)\noklch(0.7 0.35 150)" }, { colors: "color(rec2020 0.9 0.1 0.1)" }],
);

const gamutMapper = makeTool(
  [listOpt("colors", 4), sel("policy", ["map", "clip"], "map")],
  (o) => {
    const { colors } = readColorList(o, "colors", 1, 200);
    const policy = o.choice<"map" | "clip">("policy", ["map", "clip"], "map");
    const mapped: Col[] = [];
    const results = colors.map((c) => {
      const s = toSrgb(c, policy);
      const outCol: Col = { mode: "rgb", r: s.r, g: s.g, b: s.b, alpha: s.a };
      mapped.push(outCol);
      return {
        input: formatColor(c, "css").text,
        wasOutOfSrgb: s.outOfGamut,
        action: s.how,
        mappedHex: hexOf(outCol, policy, s.a < 1),
        deltaE2000: round(deltaE(c, outCol, "ciede2000"), 3),
      };
    });
    return {
      policy,
      algorithm: policy === "map" ? "CSS Color 4 OKLCH chroma reduction" : "Direct sRGB channel clipping",
      results,
      swatches: swatches(mapped),
    };
  },
  [
    { colors: "color(display-p3 1 0 0)\noklch(0.75 0.32 145)", policy: "map" },
    { colors: "oklch(0.75 0.32 145)", policy: "clip" },
  ],
);

const profileCompare = makeTool(
  [textOpt("color", "color(display-p3 0.95 0.2 0.15)", true)],
  (o) => {
    const c = readColor(o);
    return {
      srgb: formatColor(c, "rgb").text,
      displayP3: formatColor(c, "display-p3").text,
      adobeRgb: formatColor(c, "adobe-rgb").text,
      rec2020: formatColor(c, "rec2020").text,
      prophoto: formatColor(c, "prophoto").text,
      gamutMembership: {
        srgb: isInSrgb(c),
        displayP3: inGamut("p3")(c),
        adobeRgb: inGamut("a98")(c),
        rec2020: inGamut("rec2020")(c),
        prophoto: inGamut("prophoto")(c),
      },
      swatches: swatches([c]),
    };
  },
  [{ color: "color(display-p3 0.95 0.2 0.15)" }, { color: "#1e90ff" }],
);

const harmonyAnalyzer = makeTool(
  [listOpt("colors", 4)],
  (o) => {
    const { colors } = readColorList(o, "colors", 2, 20);
    const hues = colors.map((c) => round(oklchOf(c).h, 1));
    const diffs = hues.slice(1).map((h) => {
      const d = Math.abs(h - hues[0]) % 360;
      return round(Math.min(d, 360 - d), 1);
    });
    const maxD = Math.max(...diffs);
    const kind =
      maxD < 20
        ? "monochromatic"
        : maxD < 45
          ? "analogous"
          : diffs.some((d) => Math.abs(d - 180) < 20)
            ? "complementary"
            : diffs.some((d) => Math.abs(d - 120) < 20)
              ? "triadic"
              : "free / multi-hue";
    return { count: colors.length, oklchHues: hues, hueDifferencesFromFirst: diffs, detectedHarmony: kind, swatches: swatches(colors) };
  },
  [{ colors: "#2563eb\n#f59e0b" }, { colors: "#ef4444\n#22c55e\n#3b82f6" }],
);

const formatDetector = makeTool(
  [listOpt("colors", 5)],
  (o) => {
    const lines = (o.str("colors", "", true) ?? "")
      .split(/[\n\r;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour string.");
    const detect = (s: string) => {
      const low = s.toLowerCase();
      if (/^#[0-9a-f]{3}$/.test(low)) return "hex3";
      if (/^#[0-9a-f]{4}$/.test(low)) return "hex4";
      if (/^#[0-9a-f]{6}$/.test(low)) return "hex6";
      if (/^#[0-9a-f]{8}$/.test(low)) return "hex8";
      const fn = /^([a-z-]+)\(/.exec(low);
      if (fn) return fn[1];
      if (/^[a-z]+$/.test(low) && tryParse(low)) return "css-named";
      return "unknown";
    };
    return {
      results: lines.map((input) => {
        const parsed = tryParse(input);
        return { input, format: detect(input), valid: Boolean(parsed), hex: parsed ? hexOf(parsed, "map", alphaOf(parsed) < 1) : null };
      }),
    };
  },
  [
    { colors: "#1e90ff\nrgb(30, 144, 255)\noklch(0.7 0.15 250)\nrebeccapurple" },
    { colors: "#fff\nhsl(120 100% 25%)\ncolor(display-p3 1 0 0)" },
  ],
);

const CODE_RE = /#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]+\)/gi;

const codeExtractor = makeTool(
  [{ name: "text", type: "textarea", required: true, rows: 6 }],
  (o) => {
    const text = o.str("text", "", true, null, 200_000) ?? "";
    const found: { raw: string; hex: string; color: Col }[] = [];
    for (const m of text.match(CODE_RE) ?? []) {
      const p = tryParse(m);
      if (p) found.push({ raw: m, hex: hexOf(p, "map", alphaOf(p) < 1), color: p });
    }
    return {
      count: found.length,
      matches: found.map(({ raw, hex }) => ({ raw, hex })),
      swatches: swatches(
        found.slice(0, 64).map((f) => f.color),
        found.slice(0, 64).map((f) => f.hex),
      ),
    };
  },
  [
    { text: ".btn { background: #2563eb; color: rgb(255, 255, 255); border-color: oklch(0.6 0.15 250); }" },
    { text: "const palette = ['#ef4444', '#22c55e', 'hsl(210, 100%, 56%)'];" },
  ],
);

const dupTool = (remove: boolean): ColorTool =>
  makeTool(
    [listOpt("colors", 6), numOpt("tolerance", 0, 0, 20)],
    (o) => {
      const items = parsePaletteText(o.str("colors", "", true) ?? "");
      if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour.");
      const tol = o.num("tolerance", 0, 0, 20);
      const unique = dedupeItems(items, tol);
      const counts = new Map<string, number>();
      for (const it of items) {
        const h = hexOf(it.color, "map", alphaOf(it.color) < 1);
        counts.set(h, (counts.get(h) ?? 0) + 1);
      }
      const duplicates = [...counts.entries()].filter(([, n]) => n > 1).map(([hex, count]) => ({ hex, count }));
      return {
        inputCount: items.length,
        uniqueCount: unique.length,
        removedCount: items.length - unique.length,
        duplicates,
        ...(remove ? { cleanedHexList: unique.map((u) => hexOf(u.color, "map", alphaOf(u.color) < 1)) } : {}),
        swatches: swatches(unique.map((u) => u.color)),
      };
    },
    [{ colors: "#2563eb\n#10b981\n#2563eb\n#ef4444\n#10b981" }, { colors: "#2563eb\n#2664ec\n#ef4444", tolerance: 3 }],
  );

const sorter = makeTool(
  [listOpt("colors", 6), sel("sortBy", SORT_KEYS, "hue"), boolOpt("descending", false)],
  (o) => {
    const items = parsePaletteText(o.str("colors", "", true) ?? "");
    if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour.");
    const sorted = sortItems(items, o.choice<SortKey>("sortBy", SORT_KEYS, "hue"), o.bool("descending", false));
    return {
      sortBy: o.choice("sortBy", SORT_KEYS, "hue"),
      sorted: sorted.map((s) => hexOf(s.color, "map", alphaOf(s.color) < 1)),
      swatches: swatches(sorted.map((s) => s.color)),
    };
  },
  [
    { colors: "#ef4444\n#2563eb\n#22c55e\n#f59e0b", sortBy: "hue" },
    { colors: "#111827\n#f8fafc\n#64748b", sortBy: "luminance" },
  ],
);

const freqAnalyzer = makeTool(
  [listOpt("colors", 6)],
  (o) => {
    const items = parsePaletteText(o.str("colors", "", true) ?? "");
    if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour.");
    const counts = new Map<string, { color: Col; count: number }>();
    for (const it of items) {
      const h = hexOf(it.color, "map", alphaOf(it.color) < 1);
      const prev = counts.get(h);
      if (prev) prev.count++;
      else counts.set(h, { color: it.color, count: 1 });
    }
    const rows = [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
    return {
      total: items.length,
      unique: rows.length,
      frequencies: rows.map(([hex, v]) => ({ hex, count: v.count, percent: round((v.count / items.length) * 100, 2) })),
      swatches: swatches(
        rows.map((r) => r[1].color),
        rows.map((r) => `${r[1].count}x`),
      ),
    };
  },
  [{ colors: "#2563eb\n#2563eb\n#ef4444\n#10b981\n#2563eb" }, { colors: "red\nred\nblue" }],
);

const channelInspector = makeTool(
  [colorOpt()],
  (o) => {
    const c = readColor(o);
    const b = toBytes(c);
    const hsl = convert("hsl", c);
    const ok = oklchOf(c);
    return {
      hex: hexOf(c, "map", alphaOf(c) < 1),
      rgbBytes: { r: b.r, g: b.g, b: b.b, a: Math.round(b.a * 255) },
      hsl: { h: round(channel(hsl, "h"), 2), s: round(channel(hsl, "s") * 100, 2), l: round(channel(hsl, "l") * 100, 2) },
      oklch: { l: round(ok.l, 4), c: round(ok.c, 4), h: round(ok.h, 2) },
      swatches: swatches(
        [
          c,
          { mode: "rgb", r: b.r / 255, g: 0, b: 0 },
          { mode: "rgb", r: 0, g: b.g / 255, b: 0 },
          { mode: "rgb", r: 0, g: 0, b: b.b / 255 },
        ],
        ["full", `R ${b.r}`, `G ${b.g}`, `B ${b.b}`],
      ),
    };
  },
  [{ color: "#1e90ff" }, { color: "#e11d48" }],
);

const visualizerTool = (kind: "gamut" | "space" | "wheel" | "spectrum"): ColorTool =>
  makeTool(
    [colorOpt("color", "#1e90ff"), numOpt("steps", 12, 4, 36)],
    (o) => {
      const c = readColor(o);
      const n = o.int("steps", 12, 4, 36);
      const k = oklchOf(c);
      const list: Col[] =
        kind === "wheel"
          ? Array.from({ length: n }, (_, i) => fromOklch(k.l, Math.max(0.12, k.c), (k.h + (360 * i) / n) % 360))
          : kind === "spectrum"
            ? Array.from({ length: n }, (_, i) => fromOklch(0.7, 0.18, (360 * i) / n))
            : Array.from({ length: n }, (_, i) => fromOklch(0.15 + (0.75 * i) / (n - 1), k.c, k.h));
      return {
        view: kind,
        base: hexOf(c),
        inSrgb: isInSrgb(c),
        inDisplayP3: inGamut("p3")(c),
        steps: list.map((x) => hexOf(x)),
        swatches: swatches(list),
      };
    },
    [
      { color: "#1e90ff", steps: 12 },
      { color: "oklch(0.7 0.25 145)", steps: 16 },
    ],
  );

export const analyzeTools: Record<string, ColorTool> = {
  "color-comparison-tool": colorCompare,
  "color-difference-calculator": colorCompare,
  "delta-e-cie76-calculator": deltaTool("cie76", "CIE76 (Delta E*ab)"),
  "delta-e-cie94-calculator": deltaTool("cie94", "CIE94 (Delta E*94)"),
  "delta-e-ciede2000-calculator": deltaTool("ciede2000", "CIEDE2000 (Sharma et al. 2005)"),
  "color-similarity-checker": similarity,
  "nearest-color-finder": nearestFromList,
  "nearest-css-color-finder": nearestCss,
  "color-distance-calculator": distanceCalc,
  "color-brightness-calculator": metricCalc("brightness"),
  "color-luminance-calculator": metricCalc("luminance"),
  "color-saturation-calculator": metricCalc("saturation"),
  "color-hue-calculator": metricCalc("hue"),
  "color-temperature-calculator": metricCalc("temperature"),
  "color-gamut-checker": gamutChecker,
  "color-gamut-visualizer": visualizerTool("gamut"),
  "color-gamut-mapping-tool": gamutMapper,
  "color-profile-comparison": profileCompare,
  "color-harmony-analyzer": harmonyAnalyzer,
  "color-format-detector": formatDetector,
  "color-code-validator": formatDetector,
  "color-code-extractor": codeExtractor,
  "color-duplicate-finder": dupTool(false),
  "color-duplicate-remover": dupTool(true),
  "color-list-sorter": sorter,
  "color-frequency-analyzer": freqAnalyzer,
  "color-channel-inspector": channelInspector,
  "rgb-channel-splitter": channelInspector,
  "color-space-visualizer": visualizerTool("space"),
  "interactive-color-wheel": visualizerTool("wheel"),
  "color-spectrum-visualizer": visualizerTool("spectrum"),
};

void textOpt;
