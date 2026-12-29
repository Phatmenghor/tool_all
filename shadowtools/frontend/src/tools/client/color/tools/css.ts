import { khActive } from "../core/kh";
/* Group 8: CSS and frontend colour tools (35 tools). */
import type { Opts } from "../../shared/opts";
import { BLACK, WHITE, parsePaletteText, swatches } from "../core/kit";
import { contrastRatio, deltaE, fromOklch, oklchOf, type MixSpace } from "../core/metrics";
import { bootstrapScale, colorScale, materialScale, mix } from "../core/palette";
import {
  FORMAT_IDS,
  alphaOf,
  bad,
  clamp,
  convert,
  formatColor,
  fromBytes,
  hexOf,
  isInSrgb,
  parseColor,
  round,
  toBytes,
  tryParse,
  type Col,
  type FormatId,
} from "../core/space";
import {
  boolOpt,
  colorOpt,
  formatOpt,
  formatOptions,
  listOpt,
  makeTool,
  modernOpt,
  numOpt,
  precisionOpt,
  readColor,
  sel,
  textOpt,
  textOut,
  type ColorOption,
  type ColorTool,
} from "../core/spec";

const safeIdent = (s: string, fallback = "color") =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || fallback;
const safeJsKey = (s: string, fallback = "color") => {
  const k = s
    .replace(/[^a-zA-Z0-9_$]+/g, "_")
    .replace(/^[0-9]/, "_$&")
    .replace(/^_+|_+$/g, "");
  return k || fallback;
};
const safeCssProp = (s: string, fallback = "primary") => `--${safeIdent(s.replace(/^--/, ""), fallback)}`;

/** Approximate CSS filter chain from black (#000) to target sRGB colour (Barrett-style matrix search). */
function solveCssFilter(target: Col): { filter: string; approxHex: string; deltaE2000: number } {
  const t = toBytes(target);
  const apply = (inv: number, sep: number, sat: number, hue: number, br: number, ct: number): [number, number, number] => {
    let r = 0,
      g = 0,
      b = 0;
    // invert
    r = inv + r * (1 - 2 * inv);
    g = inv + g * (1 - 2 * inv);
    b = inv + b * (1 - 2 * inv);
    // sepia
    const sr = clamp(r * (1 - 0.607 * sep) + g * (0.769 * sep) + b * (0.189 * sep));
    const sg = clamp(r * (0.349 * sep) + g * (1 - 0.314 * sep) + b * (0.168 * sep));
    const sb = clamp(r * (0.272 * sep) + g * (0.534 * sep) + b * (1 - 0.869 * sep));
    r = sr;
    g = sg;
    b = sb;
    // saturate
    const s = sat;
    const nr = clamp(r * (0.213 + 0.787 * s) + g * (0.715 - 0.715 * s) + b * (0.072 - 0.072 * s));
    const ng = clamp(r * (0.213 - 0.213 * s) + g * (0.715 + 0.285 * s) + b * (0.072 - 0.072 * s));
    const nb = clamp(r * (0.213 - 0.213 * s) + g * (0.715 - 0.715 * s) + b * (0.072 + 0.928 * s));
    r = nr;
    g = ng;
    b = nb;
    // hue-rotate
    const rad = (hue * Math.PI) / 180;
    const cos = Math.cos(rad),
      sin = Math.sin(rad);
    const hr = clamp(
      r * (0.213 + cos * 0.787 - sin * 0.213) + g * (0.715 - cos * 0.715 - sin * 0.715) + b * (0.072 - cos * 0.072 + sin * 0.928),
    );
    const hg = clamp(
      r * (0.213 - cos * 0.213 + sin * 0.143) + g * (0.715 + cos * 0.285 + sin * 0.14) + b * (0.072 - cos * 0.072 - sin * 0.283),
    );
    const hb = clamp(
      r * (0.213 - cos * 0.213 - sin * 0.787) + g * (0.715 - cos * 0.715 + sin * 0.715) + b * (0.072 + cos * 0.928 + sin * 0.072),
    );
    // brightness & contrast
    const fin = (v: number) => clamp(((v * br - 0.5) * ct + 0.5) * 255, 0, 255);
    return [fin(hr), fin(hg), fin(hb)];
  };
  let best = [0.5, 0.8, 3, 180, 1, 1];
  let bestLoss = Infinity;
  const loss = (p: number[]) => {
    const [r, g, b] = apply(p[0], p[1], p[2], p[3], p[4], p[5]);
    return (r - t.r) ** 2 + (g - t.g) ** 2 + (b - t.b) ** 2;
  };
  for (let h = 0; h < 360; h += 30) {
    for (const inv of [0.2, 0.5, 0.8]) {
      for (const sat of [1, 4, 10]) {
        const p = [inv, 0.9, sat, h, 1, 1];
        const l = loss(p);
        if (l < bestLoss) {
          bestLoss = l;
          best = p;
        }
      }
    }
  }
  const steps = [0.15, 0.15, 2, 20, 0.2, 0.2];
  for (let roundIdx = 0; roundIdx < 8; roundIdx++) {
    for (let i = 0; i < 6; i++) {
      for (const dir of [-1, 1]) {
        const cand = [...best];
        cand[i] += dir * steps[i];
        cand[0] = clamp(cand[0], 0, 1);
        cand[1] = clamp(cand[1], 0, 1);
        cand[2] = clamp(cand[2], 0, 20);
        cand[3] = ((cand[3] % 360) + 360) % 360;
        cand[4] = clamp(cand[4], 0.1, 2.5);
        cand[5] = clamp(cand[5], 0.5, 2.0);
        const l = loss(cand);
        if (l < bestLoss) {
          bestLoss = l;
          best = cand;
        }
      }
    }
    for (let i = 0; i < 6; i++) steps[i] *= 0.55;
  }
  const [ar, ag, ab] = apply(best[0], best[1], best[2], best[3], best[4], best[5]);
  const approx = fromBytes(Math.round(ar), Math.round(ag), Math.round(ab));
  const filter = `brightness(0) saturate(100%) invert(${Math.round(best[0] * 100)}%) sepia(${Math.round(best[1] * 100)}%) saturate(${Math.round(best[2] * 100)}%) hue-rotate(${Math.round(best[3])}deg) brightness(${Math.round(best[4] * 100)}%) contrast(${Math.round(best[5] * 100)}%)`;
  return { filter, approxHex: hexOf(approx), deltaE2000: round(deltaE(target, approx, "ciede2000"), 2) };
}

/** Evaluates a CSS filter chain on a base colour (default #000000) to approximate resulting HEX. */
function evalCssFilter(filterStr: string, base: Col): Col {
  const { r, g, b } = toBytes(base);
  let [rf, gf, bf] = [r / 255, g / 255, b / 255];
  const ops = [...filterStr.matchAll(/([a-z-]+)\(([^)]+)\)/gi)];
  for (const [, fnRaw, argRaw] of ops) {
    const fn = fnRaw.toLowerCase();
    const num = parseFloat(argRaw);
    if (!Number.isFinite(num)) continue;
    const f = argRaw.includes("%") ? num / 100 : num;
    if (fn === "invert") {
      const k = clamp(f);
      rf = k + rf * (1 - 2 * k);
      gf = k + gf * (1 - 2 * k);
      bf = k + bf * (1 - 2 * k);
    } else if (fn === "sepia") {
      const k = clamp(f);
      const nr = clamp(rf * (1 - 0.607 * k) + gf * (0.769 * k) + bf * (0.189 * k));
      const ng = clamp(rf * (0.349 * k) + gf * (1 - 0.314 * k) + bf * (0.168 * k));
      const nb = clamp(rf * (0.272 * k) + gf * (0.534 * k) + bf * (1 - 0.869 * k));
      rf = nr;
      gf = ng;
      bf = nb;
    } else if (fn === "saturate") {
      const s = Math.max(0, f);
      const nr = clamp(rf * (0.213 + 0.787 * s) + gf * (0.715 - 0.715 * s) + bf * (0.072 - 0.072 * s));
      const ng = clamp(rf * (0.213 - 0.213 * s) + gf * (0.715 + 0.285 * s) + bf * (0.072 - 0.072 * s));
      const nb = clamp(rf * (0.213 - 0.213 * s) + gf * (0.715 - 0.715 * s) + bf * (0.072 + 0.928 * s));
      rf = nr;
      gf = ng;
      bf = nb;
    } else if (fn === "hue-rotate") {
      const rad = (num * Math.PI) / 180;
      const cos = Math.cos(rad),
        sin = Math.sin(rad);
      const nr = clamp(
        rf * (0.213 + cos * 0.787 - sin * 0.213) + gf * (0.715 - cos * 0.715 - sin * 0.715) + bf * (0.072 - cos * 0.072 + sin * 0.928),
      );
      const ng = clamp(
        rf * (0.213 - cos * 0.213 + sin * 0.143) + gf * (0.715 + cos * 0.285 + sin * 0.14) + bf * (0.072 - cos * 0.072 - sin * 0.283),
      );
      const nb = clamp(
        rf * (0.213 - cos * 0.213 - sin * 0.787) + gf * (0.715 - cos * 0.715 + sin * 0.715) + bf * (0.072 + cos * 0.928 + sin * 0.072),
      );
      rf = nr;
      gf = ng;
      bf = nb;
    } else if (fn === "brightness") {
      const k = Math.max(0, f);
      rf = clamp(rf * k);
      gf = clamp(gf * k);
      bf = clamp(bf * k);
    } else if (fn === "contrast") {
      const k = Math.max(0, f);
      rf = clamp((rf - 0.5) * k + 0.5);
      gf = clamp((gf - 0.5) * k + 0.5);
      bf = clamp((bf - 0.5) * k + 0.5);
    } else if (fn === "grayscale") {
      const k = clamp(f);
      const y = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;
      rf = rf + (y - rf) * k;
      gf = gf + (y - gf) * k;
      bf = bf + (y - bf) * k;
    }
  }
  return fromBytes(Math.round(rf * 255), Math.round(gf * 255), Math.round(bf * 255));
}

const cssGen = makeTool(
  [colorOpt(), formatOpt("format", "oklch"), precisionOpt, modernOpt],
  (o) => {
    const c = readColor(o);
    const fmt = o.choice(
      "format",
      FORMAT_IDS.filter((f) => f !== "name"),
      "oklch",
    ) as FormatId;
    const f = formatColor(c, fmt, formatOptions(o));
    return {
      cssValue: f.text,
      declarations: `color: ${f.text};\nbackground-color: ${f.text};\nborder-color: ${f.text};`,
      inSrgb: isInSrgb(c),
      outOfGamut: f.outOfGamut,
      swatches: swatches([c], [f.text]),
    };
  },
  [
    { color: "#1e90ff", format: "oklch" },
    { color: "color(display-p3 1 0.2 0.1)", format: "display-p3" },
  ],
);

const cssValidator = makeTool(
  [listOpt("colors", 5)],
  (o) => {
    const lines = (o.str("colors", "", true) ?? "")
      .split(/[\n\r;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.length) throw bad("TOO_FEW_COLORS", "Enter at least one CSS colour.");
    const results = lines.map((input) => {
      const parsed = tryParse(input);
      return {
        input,
        valid: Boolean(parsed),
        normalizedHex: parsed ? hexOf(parsed, "map", alphaOf(parsed) < 1) : null,
        mode: parsed?.mode ?? null,
      };
    });
    return { validCount: results.filter((r) => r.valid).length, invalidCount: results.filter((r) => !r.valid).length, results };
  },
  [{ colors: "#1e90ff\nrgb(30 144 255 / 0.5)\noklch(0.7 0.15 250)\nnot-a-color" }, { colors: "rebeccapurple\nhsl(120deg 100% 25%)" }],
);

const cssParser = makeTool(
  [textOpt("color", "oklch(0.65 0.18 250 / 0.8)", true)],
  (o) => {
    const raw = o.str("color", "", true) ?? "";
    const c = parseColor(raw, "color");
    return {
      input: raw.trim(),
      parsedMode: c.mode,
      channels: Object.fromEntries(Object.entries(c).filter(([k]) => k !== "mode")),
      alpha: round(alphaOf(c), 4),
      inSrgb: isInSrgb(c),
      srgbHex: hexOf(c, "map", alphaOf(c) < 1),
      swatches: swatches([c]),
    };
  },
  [{ color: "oklch(0.65 0.18 250 / 0.8)" }, { color: "rgba(30, 144, 255, 0.5)" }],
);

const cssFormatter = makeTool(
  [listOpt("colors", 4), formatOpt("format", "rgb"), modernOpt, precisionOpt],
  (o) => {
    const items = parsePaletteText(o.str("colors", "", true) ?? "");
    if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour.");
    const fmt = o.choice(
      "format",
      FORMAT_IDS.filter((f) => f !== "name"),
      "rgb",
    ) as FormatId;
    const fo = formatOptions(o);
    const lines = items.map((it) => formatColor(it.color, fmt, fo).text);
    return textOut(lines.join("\n") + "\n", "formatted-colors.css", "text/css", { count: lines.length, format: fmt });
  },
  [
    { colors: "#1e90ff\n#ff7f50", format: "rgb", modernSyntax: true },
    { colors: "red\nblue", format: "oklch" },
  ],
);

const cssVars = (customProps: boolean): ColorTool =>
  makeTool(
    [listOpt("colors", 6), textOpt("prefix", "color"), textOpt("selector", ":root"), formatOpt("format", "hex")],
    (o) => {
      const items = parsePaletteText(o.str("colors", "", true) ?? "");
      if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour.");
      const prefix = safeIdent(o.str("prefix", "color") ?? "color", "color");
      const selText = (o.str("selector", ":root") ?? ":root").replace(/[{}<>]/g, "").trim() || ":root";
      const fmt = o.choice(
        "format",
        FORMAT_IDS.filter((f) => f !== "name"),
        "hex",
      ) as FormatId;
      const lines = items.map((it, i) => `  ${safeCssProp(`${prefix}-${it.name ?? i + 1}`)}: ${formatColor(it.color, fmt).text};`);
      const css = `${selText} {\n${lines.join("\n")}\n}\n`;
      return textOut(css, customProps ? "custom-properties.css" : "color-variables.css", "text/css", { count: items.length });
    },
    [
      { colors: "primary: #2563eb\nsecondary: #7c3aed\nsurface: #f8fafc", prefix: "brand" },
      { colors: "#1e90ff\n#10b981\n#f59e0b", format: "oklch", selector: "[data-theme='dark']" },
    ],
  );

const cssFnConv = makeTool(
  [
    colorOpt(),
    sel("targetFunction", ["rgb", "hsl", "hwb", "lab", "lch", "oklab", "oklch", "display-p3"], "oklch"),
    modernOpt,
    precisionOpt,
  ],
  (o) => {
    const c = readColor(o);
    const fn = o.choice("targetFunction", ["rgb", "hsl", "hwb", "lab", "lch", "oklab", "oklch", "display-p3"], "oklch") as FormatId;
    const f = formatColor(c, fn, formatOptions(o));
    return { targetFunction: fn, css: f.text, outOfGamut: f.outOfGamut, swatches: swatches([c], [f.text]) };
  },
  [
    { color: "#1e90ff", targetFunction: "oklch" },
    { color: "rgb(255 127 80)", targetFunction: "hsl", modernSyntax: true },
  ],
);

const cssColorMix = makeTool(
  [
    colorOpt("colorA", "#2563eb"),
    colorOpt("colorB", "#ffffff"),
    numOpt("percentA", 70, 0, 100),
    sel("space", ["oklch", "oklab", "srgb", "hsl", "lab", "lch"], "oklch"),
  ],
  (o) => {
    const a = readColor(o, "colorA", "colorA");
    const b = readColor(o, "colorB", "colorB");
    const pA = o.num("percentA", 70, 0, 100);
    const sp = o.choice("space", ["oklch", "oklab", "srgb", "hsl", "lab", "lch"], "oklch");
    const mixSpace: MixSpace = sp === "srgb" ? "rgb" : (sp as MixSpace);
    const mixed = mix(a, b, 1 - pA / 100, mixSpace);
    const expr = `color-mix(in ${sp}, ${hexOf(a)} ${pA}%, ${hexOf(b)})`;
    return {
      cssExpression: expr,
      computedHex: hexOf(mixed),
      computedOklch: formatColor(mixed, "oklch").text,
      note: "CSS Color 5 color-mix() is supported in modern browsers; computed preview uses culori interpolation.",
      swatches: swatches([a, mixed, b], ["A", "mix", "B"]),
    };
  },
  [
    { colorA: "#2563eb", colorB: "#ffffff", percentA: 70, space: "oklch" },
    { colorA: "#e11d48", colorB: "#0f172a", percentA: 50, space: "srgb" },
  ],
  { status: "experimental", statusNote: "CSS Color 5 color-mix() syntax" },
);

const cssRelative = makeTool(
  [
    colorOpt("base", "#2563eb"),
    sel("space", ["oklch", "hsl", "rgb"], "oklch"),
    numOpt("deltaL", 0.1, -0.5, 0.5),
    numOpt("deltaC", 0, -0.2, 0.2),
    numOpt("deltaH", 0, -180, 180),
    numOpt("alpha", 1, 0, 1),
  ],
  (o) => {
    const base = readColor(o, "base", "base");
    const sp = o.choice("space", ["oklch", "hsl", "rgb"], "oklch");
    const dL = o.num("deltaL", 0.1, -0.5, 0.5);
    const dC = o.num("deltaC", 0, -0.2, 0.2);
    const dH = o.num("deltaH", 0, -180, 180);
    const a = o.num("alpha", 1, 0, 1);
    const k = oklchOf(base);
    const result = fromOklch(clamp(k.l + dL, 0, 1), Math.max(0, k.c + dC), (k.h + dH + 360) % 360, a);
    const css =
      sp === "oklch"
        ? `oklch(from ${hexOf(base)} calc(l + ${dL}) calc(c + ${dC}) calc(h + ${dH})${a < 1 ? ` / ${a}` : ""})`
        : sp === "hsl"
          ? `hsl(from ${hexOf(base)} calc(h + ${dH}) s calc(l + ${round(dL * 100, 1)}%)${a < 1 ? ` / ${a}` : ""})`
          : `rgb(from ${hexOf(base)} r g b${a < 1 ? ` / ${a}` : ""})`;
    return {
      cssExpression: css,
      computedHex: hexOf(result, "map", a < 1),
      note: "CSS Color 5 relative color syntax; verify target browser support.",
      swatches: swatches([base, result], ["base", "relative"]),
    };
  },
  [
    { base: "#2563eb", space: "oklch", deltaL: 0.12 },
    { base: "#10b981", space: "hsl", deltaH: 30, alpha: 0.8 },
  ],
  { status: "experimental", statusNote: "CSS Color 5 relative color syntax" },
);

const cssFilterGen = makeTool(
  [colorOpt("target", "#1e90ff")],
  (o) => {
    const c = readColor(o, "target", "target");
    const solved = solveCssFilter(c);
    return {
      targetHex: hexOf(c),
      cssDeclaration: `filter: ${solved.filter};`,
      approximateHex: solved.approxHex,
      deltaE2000: solved.deltaE2000,
      note: "Approximation starting from a black (#000000) icon; accuracy varies by target hue.",
      swatches: swatches([c, parseColor(solved.approxHex)], ["target", "approx"]),
    };
  },
  [{ target: "#1e90ff" }, { target: "#ef4444" }],
  { status: "approximate", statusNote: "CSS filter solver approximates sRGB targets from #000000" },
);

const cssFilterToHex = makeTool(
  [
    textOpt("filter", "invert(48%) sepia(79%) saturate(2476%) hue-rotate(190deg) brightness(102%) contrast(101%)", true),
    colorOpt("base", "#000000", false),
  ],
  (o) => {
    const f = o.str("filter", "", true) ?? "";
    const base = readColor(o, "base", "base", "#000000");
    const approx = evalCssFilter(f, base);
    return {
      filter: f,
      baseHex: hexOf(base),
      approximateHex: hexOf(approx),
      approximateRgb: formatColor(approx, "rgb").text,
      note: "Evaluates standard sRGB CSS filter matrices; browser rendering may differ slightly due to gamut clamping.",
      swatches: swatches([base, approx], ["base", "filtered"]),
    };
  },
  [
    { filter: "invert(48%) sepia(79%) saturate(2476%) hue-rotate(190deg) brightness(102%) contrast(101%)" },
    { filter: "sepia(100%) brightness(90%)", base: "#1e90ff" },
  ],
  { status: "approximate", statusNote: "Approximate sRGB matrix evaluation of CSS filter functions" },
);

const cssPropTool = (
  kind: string,
  build: (c: Col, o: Opts) => { css: string; extra?: Record<string, unknown> },
  extraOpts: ColorOption[] = [],
): ColorTool =>
  makeTool(
    [colorOpt(), ...extraOpts],
    (o) => {
      const c = readColor(o);
      const res = build(c, o);
      return { property: kind, css: res.css, hex: hexOf(c, "map", alphaOf(c) < 1), swatches: swatches([c]), ...(res.extra ?? {}) };
    },
    [{ color: "#2563eb" }, { color: "#10b981" }],
  );

const tailwindGen = makeTool(
  [colorOpt(), textOpt("name", "brand")],
  (o) => {
    const c = readColor(o);
    const name = safeIdent(o.str("name", "brand") ?? "brand", "brand");
    const sc = colorScale(c);
    const map = Object.fromEntries(sc.map((s) => [String(s.key), hexOf(s.color)]));
    const css4 = `@theme {\n${sc.map((s) => `  --color-${name}-${s.key}: ${hexOf(s.color)};`).join("\n")}\n}\n`;
    return {
      name,
      scale: map,
      tailwindV4Css: css4,
      tailwindV3Config: `colors: {\n  ${safeJsKey(name)}: ${JSON.stringify(map, null, 2)}\n}`,
      swatches: swatches(
        sc.map((s) => s.color),
        sc.map((s) => String(s.key)),
      ),
    };
  },
  [
    { color: "#2563eb", name: "brand" },
    { color: "#10b981", name: "accent" },
  ],
  { status: "approximate", statusNote: "OKLCH lightness curve calibrated to Tailwind 50-950 steps" },
);

const bootstrapConfig = makeTool(
  [colorOpt("primary", "#0d6efd"), colorOpt("secondary", "#6c757d"), colorOpt("success", "#198754"), colorOpt("danger", "#dc3545")],
  (o) => {
    const p = readColor(o, "primary", "primary", "#0d6efd");
    const s = readColor(o, "secondary", "secondary", "#6c757d");
    const ok = readColor(o, "success", "success", "#198754");
    const d = readColor(o, "danger", "danger", "#dc3545");
    const sc = bootstrapScale(p);
    const scss = `$primary: ${hexOf(p)};\n$secondary: ${hexOf(s)};\n$success: ${hexOf(ok)};\n$danger: ${hexOf(d)};\n\n// ${khActive() ? "អថេរសម្រាប់ពណ៌ចម្បងស្រាល និងចាស់" : "Generated primary tint/shade tokens"}\n${sc.map((x) => `$primary-${x.key}: ${hexOf(x.color)};`).join("\n")}\n`;
    return textOut(scss, "bootstrap-colors.scss", "text/x-scss", { tokens: sc.length + 4 });
  },
  [
    { primary: "#2563eb", secondary: "#64748b" },
    { primary: "#7c3aed", danger: "#e11d48" },
  ],
);

const materialGen = makeTool(
  [colorOpt("primary", "#2196f3"), textOpt("name", "primary")],
  (o) => {
    const c = readColor(o, "primary", "primary");
    const name = safeIdent(o.str("name", "primary") ?? "primary", "primary");
    const sc = materialScale(c);
    return {
      name,
      tokens: Object.fromEntries(sc.map((s) => [s.key, hexOf(s.color)])),
      css: `:root {\n${sc.map((s) => `  --md-${name}-${s.key}: ${hexOf(s.color)};`).join("\n")}\n}`,
      swatches: swatches(
        sc.map((s) => s.color),
        sc.map((s) => s.key),
      ),
    };
  },
  [
    { primary: "#2196f3", name: "primary" },
    { primary: "#9c27b0", name: "secondary" },
  ],
);

const muiTheme = makeTool(
  [colorOpt("primary", "#1976d2"), colorOpt("secondary", "#9c27b0"), sel("mode", ["light", "dark"], "light")],
  (o) => {
    const p = readColor(o, "primary", "primary");
    const s = readColor(o, "secondary", "secondary");
    const mode = o.choice("mode", ["light", "dark"], "light");
    const theme = {
      palette: {
        mode,
        primary: {
          main: hexOf(p),
          light: hexOf(mix(p, WHITE, 0.25, "oklab")),
          dark: hexOf(mix(p, BLACK, 0.25, "oklab")),
          contrastText: contrastRatio(WHITE, p) >= contrastRatio(BLACK, p) ? "#ffffff" : "#000000",
        },
        secondary: {
          main: hexOf(s),
          light: hexOf(mix(s, WHITE, 0.25, "oklab")),
          dark: hexOf(mix(s, BLACK, 0.25, "oklab")),
          contrastText: contrastRatio(WHITE, s) >= contrastRatio(BLACK, s) ? "#ffffff" : "#000000",
        },
      },
    };
    return textOut(
      `import { createTheme } from "@mui/material/styles";\n\nexport const theme = createTheme(${JSON.stringify(theme, null, 2)});\n`,
      "mui-theme.ts",
      "text/typescript",
      { mode },
    );
  },
  [
    { primary: "#1976d2", secondary: "#9c27b0", mode: "light" },
    { primary: "#38bdf8", secondary: "#f472b6", mode: "dark" },
  ],
);

const antdTheme = makeTool(
  [colorOpt("primary", "#1677ff"), colorOpt("success", "#52c41a"), colorOpt("warning", "#faad14"), colorOpt("error", "#ff4d4f")],
  (o) => {
    const token = {
      colorPrimary: hexOf(readColor(o, "primary", "primary", "#1677ff")),
      colorSuccess: hexOf(readColor(o, "success", "success", "#52c41a")),
      colorWarning: hexOf(readColor(o, "warning", "warning", "#faad14")),
      colorError: hexOf(readColor(o, "error", "error", "#ff4d4f")),
    };
    return textOut(`export const antdTheme = {\n  token: ${JSON.stringify(token, null, 2)},\n};\n`, "antd-theme.ts", "text/typescript", {
      tokens: 4,
    });
  },
  [{ primary: "#1677ff" }, { primary: "#7c3aed", success: "#10b981" }],
);

const shadcnTheme = makeTool(
  [colorOpt("primary", "#2563eb"), boolOpt("dark", false)],
  (o) => {
    const p = readColor(o, "primary", "primary");
    const dark = o.bool("dark", false);
    const hslBare = (c: Col) => {
      const h = convert("hsl", c);
      const hh = round(typeof h.h === "number" && Number.isFinite(h.h) ? h.h : 0, 1);
      const ss = round((typeof h.s === "number" ? h.s : 0) * 100, 1);
      const ll = round((typeof h.l === "number" ? h.l : 0) * 100, 1);
      return `${hh} ${ss}% ${ll}%`;
    };
    const bg = dark ? parseColor("#09090b") : WHITE;
    const fg = dark ? parseColor("#fafafa") : parseColor("#09090b");
    const pf = contrastRatio(WHITE, p) >= contrastRatio(BLACK, p) ? WHITE : BLACK;
    const css = `${dark ? ".dark" : ":root"} {\n  --background: ${hslBare(bg)};\n  --foreground: ${hslBare(fg)};\n  --primary: ${hslBare(p)};\n  --primary-foreground: ${hslBare(pf)};\n  --ring: ${hslBare(p)};\n}\n`;
    return textOut(css, "shadcn-theme.css", "text/css", { dark });
  },
  [
    { primary: "#2563eb", dark: false },
    { primary: "#38bdf8", dark: true },
  ],
);

const varExport = (lang: "scss" | "less" | "js" | "ts"): ColorTool =>
  makeTool(
    [listOpt("colors", 6), textOpt("name", "colors")],
    (o) => {
      const items = parsePaletteText(o.str("colors", "", true) ?? "");
      if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour.");
      const root = safeJsKey(o.str("name", "colors") ?? "colors", "colors");
      if (lang === "scss" || lang === "less") {
        const sigil = lang === "scss" ? "$" : "@";
        const body = items
          .map((it, i) => `${sigil}${safeIdent(it.name ?? `color-${i + 1}`)}: ${hexOf(it.color, "map", alphaOf(it.color) < 1)};`)
          .join("\n");
        return textOut(body + "\n", `colors.${lang}`, "text/plain", { count: items.length });
      }
      const entries = items
        .map((it, i) => `  ${safeJsKey(it.name ?? `color${i + 1}`)}: ${JSON.stringify(hexOf(it.color, "map", alphaOf(it.color) < 1))},`)
        .join("\n");
      const code =
        lang === "ts"
          ? `export const ${root} = {\n${entries}\n} as const;\nexport type ${root[0].toUpperCase()}${root.slice(1)}Key = keyof typeof ${root};\n`
          : `export const ${root} = {\n${entries}\n};\n`;
      return textOut(code, `colors.${lang}`, lang === "ts" ? "text/typescript" : "text/javascript", { count: items.length });
    },
    [{ colors: "primary: #2563eb\nsecondary: #7c3aed\naccent: #f59e0b" }, { colors: "#ef4444\n#22c55e\n#3b82f6", name: "palette" }],
  );

const svgGen = makeTool(
  [colorOpt("fill", "#2563eb"), colorOpt("stroke", "#1e3a8a", false), numOpt("width", 200, 16, 2000), numOpt("height", 120, 16, 2000)],
  (o) => {
    const fill = hexOf(readColor(o, "fill", "fill"), "map", false);
    const stroke = o.str("stroke", null) ? hexOf(readColor(o, "stroke", "stroke"), "map", false) : "none";
    const w = o.int("width", 200, 16, 2000);
    const h = o.int("height", 120, 16, 2000);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <rect x="4" y="4" width="${w - 8}" height="${h - 8}" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="4" />\n</svg>\n`;
    return textOut(svg, "color-swatch.svg", "image/svg+xml", { fill, stroke });
  },
  [
    { fill: "#2563eb", stroke: "#1e3a8a" },
    { fill: "#10b981", width: 120, height: 120 },
  ],
);

// The last branch takes named colours, only where a colour is expected (attribute or style property).
const COLOR_RE =
  /#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\([^)]+\)|(?<=(?:fill|stroke|color)\s*(?:=\s*["']|:\s*))(?!(?:none|transparent|inherit|currentcolor)\b)[a-z]+(?![\w(-])/gi;

const svgReplacer = makeTool(
  [{ name: "svg", type: "textarea", required: true, rows: 6 }, colorOpt("fromColor", "#2563eb"), colorOpt("toColor", "#10b981")],
  (o) => {
    const svg = o.str("svg", "", true, null, 200_000) ?? "";
    const fromHex = hexOf(readColor(o, "fromColor", "fromColor")).toLowerCase();
    const toHex = hexOf(readColor(o, "toColor", "toColor"));
    let count = 0;
    const out = svg.replace(COLOR_RE, (m) => {
      const p = tryParse(m);
      if (p && hexOf(p).toLowerCase() === fromHex) {
        count++;
        return toHex;
      }
      return m;
    });
    return textOut(out, "replaced.svg", "image/svg+xml", { replacements: count, from: fromHex, to: toHex });
  },
  [
    {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#2563eb"/></svg>',
      fromColor: "#2563eb",
      toColor: "#10b981",
    },
    { svg: '<svg><path fill="rgb(37, 99, 235)" d="M0 0h10v10z"/></svg>', fromColor: "#2563eb", toColor: "#f59e0b" },
  ],
);

const svgExtractor = makeTool(
  [{ name: "svg", type: "textarea", required: true, rows: 6 }],
  (o) => {
    const svg = o.str("svg", "", true, null, 200_000) ?? "";
    const counts = new Map<string, { color: Col; count: number }>();
    for (const m of svg.match(COLOR_RE) ?? []) {
      const p = tryParse(m);
      if (!p) continue;
      const h = hexOf(p, "map", alphaOf(p) < 1);
      const prev = counts.get(h);
      if (prev) prev.count++;
      else counts.set(h, { color: p, count: 1 });
    }
    const list = [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
    return {
      uniqueColors: list.length,
      colors: list.map(([hex, v]) => ({ hex, count: v.count })),
      swatches: swatches(
        list.map((x) => x[1].color),
        list.map((x) => `${x[1].count}x`),
      ),
    };
  },
  [
    { svg: '<svg><rect fill="#2563eb"/><circle stroke="#10b981" fill="#2563eb"/></svg>' },
    { svg: '<svg><path fill="rgb(239, 68, 68)"/><path fill="hsl(210, 100%, 56%)"/></svg>' },
  ],
);

export const cssTools: Record<string, ColorTool> = {
  "css-color-generator": cssGen,
  "css-color-validator": cssValidator,
  "css-color-parser": cssParser,
  "css-color-formatter": cssFormatter,
  "css-color-variable-generator": cssVars(false),
  "css-custom-properties-generator": cssVars(true),
  "css-color-function-converter": cssFnConv,
  "css-color-mix-generator": cssColorMix,
  "css-relative-color-generator": cssRelative,
  "css-color-filter-generator": cssFilterGen,
  "css-filter-to-hex-approximation-tool": cssFilterToHex,
  "css-box-shadow-color-generator": cssPropTool(
    "box-shadow",
    (c, o) => ({
      css: `box-shadow: ${o.num("offsetX", 0)}px ${o.num("offsetY", 10)}px ${o.num("blur", 24)}px ${o.num("spread", -4)}px ${formatColor({ ...convert("rgb", c), alpha: o.num("opacity", 30, 0, 100) / 100 }, "rgba").text};`,
    }),
    [
      numOpt("offsetX", 0, -100, 100),
      numOpt("offsetY", 10, -100, 100),
      numOpt("blur", 24, 0, 200),
      numOpt("spread", -4, -100, 100),
      numOpt("opacity", 30, 0, 100),
    ],
  ),
  "css-text-shadow-color-generator": cssPropTool(
    "text-shadow",
    (c, o) => ({
      css: `text-shadow: ${o.num("offsetX", 1)}px ${o.num("offsetY", 2)}px ${o.num("blur", 4)}px ${formatColor({ ...convert("rgb", c), alpha: o.num("opacity", 40, 0, 100) / 100 }, "rgba").text};`,
    }),
    [numOpt("offsetX", 1, -50, 50), numOpt("offsetY", 2, -50, 50), numOpt("blur", 4, 0, 100), numOpt("opacity", 40, 0, 100)],
  ),
  "css-background-color-generator": cssPropTool("background-color", (c) => ({
    css: `background-color: ${hexOf(c, "map", alphaOf(c) < 1)};\ncolor: ${contrastRatio(WHITE, c) >= contrastRatio(BLACK, c) ? "#ffffff" : "#000000"};`,
  })),
  "css-border-color-generator": cssPropTool(
    "border-color",
    (c, o) => ({
      css: `border: ${o.num("width", 1, 1, 20)}px ${o.choice("style", ["solid", "dashed", "dotted"], "solid")} ${hexOf(c, "map", alphaOf(c) < 1)};`,
    }),
    [numOpt("width", 1, 1, 20), sel("style", ["solid", "dashed", "dotted"], "solid")],
  ),
  "css-outline-color-generator": cssPropTool(
    "outline-color",
    (c, o) => ({
      css: `outline: ${o.num("width", 2, 1, 16)}px solid ${hexOf(c, "map", alphaOf(c) < 1)};\noutline-offset: ${o.num("offset", 2, 0, 16)}px;`,
    }),
    [numOpt("width", 2, 1, 16), numOpt("offset", 2, 0, 16)],
  ),
  "css-selection-color-generator": cssPropTool("::selection", (c) => ({
    css: `::selection {\n  background-color: ${hexOf(c)};\n  color: ${contrastRatio(WHITE, c) >= contrastRatio(BLACK, c) ? "#ffffff" : "#000000"};\n}`,
  })),
  "css-scrollbar-color-generator": cssPropTool(
    "scrollbar-color",
    (c, o) => {
      const track = readColor(o, "track", "track", "#e2e8f0");
      return { css: `scrollbar-color: ${hexOf(c)} ${hexOf(track)};\nscrollbar-width: thin;` };
    },
    [colorOpt("track", "#e2e8f0")],
  ),
  "css-accent-color-generator": cssPropTool("accent-color", (c) => ({ css: `accent-color: ${hexOf(c)};` })),
  "css-theme-color-generator": cssPropTool("theme-color", (c) => ({
    css: `<meta name="theme-color" content="${hexOf(c)}" />\n:root { --theme-color: ${hexOf(c)}; }`,
  })),
  "tailwind-css-color-generator": tailwindGen,
  "tailwind-css-color-scale-generator": tailwindGen,
  "tailwind-css-color-configuration-generator": tailwindGen,
  "bootstrap-color-configuration-generator": bootstrapConfig,
  "material-design-color-generator": materialGen,
  "material-ui-theme-color-generator": muiTheme,
  "ant-design-theme-color-generator": antdTheme,
  "shadcn-theme-color-generator": shadcnTheme,
  "scss-color-variable-generator": varExport("scss"),
  "less-color-variable-generator": varExport("less"),
  "javascript-color-object-generator": varExport("js"),
  "typescript-color-object-generator": varExport("ts"),
  "svg-color-generator": svgGen,
  "svg-color-replacer": svgReplacer,
  "svg-color-extractor": svgExtractor,
};
