/* Group 9: theme and design colour tools (28 tools). */
import type { ReportData } from "../../shared/report";
import { OKABE_ITO, PAUL_TOL_MUTED } from "../data/palettes";
import { BLACK, WHITE, parsePaletteText, swatches } from "../core/kit";
import { contrastRatio, deltaE, fromOklch, oklchOf, rotateHue, wcagLevels } from "../core/metrics";
import { colorScale } from "../core/palette";
import { FORMAT_IDS, bad, clamp, formatColor, hexOf, parseColor, round, type Col, type FormatId } from "../core/space";
import { colorOpt, countOpt, formatOpt, listOpt, makeTool, numOpt, readColor, sel, textOpt, textOut, type ColorTool } from "../core/spec";

interface ThemeTokens {
  background: Col;
  surface: Col;
  foreground: Col;
  mutedForeground: Col;
  border: Col;
  primary: Col;
  primaryForeground: Col;
  secondary: Col;
  accent: Col;
  success: Col;
  warning: Col;
  error: Col;
  info: Col;
}

function buildTheme(brand: Col, dark: boolean): ThemeTokens {
  const k = oklchOf(brand);
  const bg = dark ? fromOklch(0.14, 0.015, k.h) : fromOklch(0.99, 0.004, k.h);
  const surface = dark ? fromOklch(0.2, 0.018, k.h) : fromOklch(0.96, 0.008, k.h);
  const fg = dark ? fromOklch(0.95, 0.008, k.h) : fromOklch(0.18, 0.015, k.h);
  const mutedFg = dark ? fromOklch(0.72, 0.012, k.h) : fromOklch(0.46, 0.015, k.h);
  const border = dark ? fromOklch(0.3, 0.018, k.h) : fromOklch(0.87, 0.012, k.h);
  const primary = dark ? fromOklch(Math.max(0.66, k.l), Math.min(0.22, Math.max(0.12, k.c)), k.h) : brand;
  const primaryFg = contrastRatio(WHITE, primary) >= contrastRatio(BLACK, primary) ? WHITE : BLACK;
  const secondary = fromOklch(dark ? 0.68 : 0.48, Math.min(0.16, k.c * 0.8), (k.h + 180) % 360);
  const accent = fromOklch(dark ? 0.72 : 0.55, Math.min(0.2, k.c * 1.05), (k.h + 40) % 360);
  return {
    background: bg,
    surface,
    foreground: fg,
    mutedForeground: mutedFg,
    border,
    primary,
    primaryForeground: primaryFg,
    secondary,
    accent,
    success: fromOklch(dark ? 0.68 : 0.52, 0.16, 145),
    warning: fromOklch(dark ? 0.78 : 0.65, 0.16, 80),
    error: fromOklch(dark ? 0.66 : 0.54, 0.2, 25),
    info: fromOklch(dark ? 0.7 : 0.55, 0.16, 235),
  };
}

const themeToHex = (t: ThemeTokens): Record<string, string> => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, hexOf(v as Col)]));
const themeSwatches = (t: ThemeTokens) => swatches(Object.values(t) as Col[], Object.keys(t));

const singleTheme = (dark: boolean): ColorTool =>
  makeTool(
    [colorOpt("brand", "#2563eb")],
    (o) => {
      const t = buildTheme(readColor(o, "brand", "brand"), dark);
      const hex = themeToHex(t);
      const css = `${dark ? "[data-theme='dark']" : ":root"} {\n${Object.entries(hex)
        .map(([k, v]) => `  --${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}: ${v};`)
        .join("\n")}\n}`;
      return {
        mode: dark ? "dark" : "light",
        tokens: hex,
        textContrastRatio: round(contrastRatio(t.foreground, t.background), 2),
        primaryButtonContrastRatio: round(contrastRatio(t.primaryForeground, t.primary), 2),
        css,
        swatches: themeSwatches(t),
      };
    },
    [{ brand: "#2563eb" }, { brand: "#059669" }],
  );

const dualTheme = makeTool(
  [colorOpt("brand", "#2563eb")],
  (o) => {
    const b = readColor(o, "brand", "brand");
    const light = buildTheme(b, false);
    const dark = buildTheme(b, true);
    return {
      light: themeToHex(light),
      dark: themeToHex(dark),
      swatches: swatches(
        [light.background, light.primary, light.foreground, dark.background, dark.primary, dark.foreground],
        ["light-bg", "light-primary", "light-fg", "dark-bg", "dark-primary", "dark-fg"],
      ),
    };
  },
  [{ brand: "#2563eb" }, { brand: "#e11d48" }],
);

const themeEditor = makeTool(
  [listOpt("theme", 6), numOpt("hueShift", 0, -180, 180), numOpt("lightnessShift", 0, -0.4, 0.4)],
  (o) => {
    const items = parsePaletteText(o.str("theme", "", true) ?? "");
    if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one theme token.");
    const dh = o.num("hueShift", 0, -180, 180);
    const dl = o.num("lightnessShift", 0, -0.4, 0.4);
    const edited = items.map((it) => {
      const k = oklchOf(it.color);
      return { name: it.name ?? hexOf(it.color), color: fromOklch(clamp(k.l + dl, 0, 1), k.c, (k.h + dh + 360) % 360) };
    });
    return {
      edited: Object.fromEntries(edited.map((e) => [e.name, hexOf(e.color)])),
      swatches: swatches(
        edited.map((e) => e.color),
        edited.map((e) => e.name),
      ),
    };
  },
  [
    { theme: "primary: #2563eb\naccent: #f59e0b\nsurface: #f8fafc", hueShift: 20 },
    { theme: "bg: #0f172a\nfg: #f8fafc", lightnessShift: 0.05 },
  ],
);

const themeConverter = makeTool(
  [listOpt("theme", 6), formatOpt("format", "oklch")],
  (o) => {
    const items = parsePaletteText(o.str("theme", "", true) ?? "");
    if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one theme token.");
    const fmt = o.choice(
      "format",
      FORMAT_IDS.filter((f) => f !== "name"),
      "oklch",
    ) as FormatId;
    const out = Object.fromEntries(items.map((it, i) => [it.name ?? `token-${i + 1}`, formatColor(it.color, fmt).text]));
    return {
      format: fmt,
      tokens: out,
      swatches: swatches(
        items.map((i) => i.color),
        items.map((i) => i.name ?? ""),
      ),
    };
  },
  [
    { theme: "primary: #2563eb\nsurface: #f8fafc", format: "oklch" },
    { theme: "bg: #0f172a\nfg: #f8fafc", format: "hsl" },
  ],
);

const themeCompare = makeTool(
  [listOpt("themeA", 4), listOpt("themeB", 4)],
  (o) => {
    const a = parsePaletteText(o.str("themeA", "", true) ?? "");
    const b = parsePaletteText(o.str("themeB", "", true) ?? "");
    if (!a.length || !b.length) throw bad("TOO_FEW_COLORS", "Provide colours in both themes.");
    const n = Math.min(a.length, b.length);
    const diffs = Array.from({ length: n }, (_, i) => ({
      token: a[i].name ?? b[i].name ?? `token-${i + 1}`,
      themeA: hexOf(a[i].color),
      themeB: hexOf(b[i].color),
      deltaE2000: round(deltaE(a[i].color, b[i].color, "ciede2000"), 2),
    }));
    return { compared: n, averageDeltaE2000: round(diffs.reduce((s, d) => s + d.deltaE2000, 0) / n, 2), diffs };
  },
  [
    { themeA: "primary: #2563eb\nbackground: #ffffff", themeB: "primary: #3b82f6\nbackground: #0f172a" },
    { themeA: "#ef4444\n#22c55e", themeB: "#dc2626\n#16a34a" },
  ],
);

const semanticGen = makeTool(
  [colorOpt("brand", "#2563eb"), sel("mode", ["light", "dark"], "light")],
  (o) => {
    const t = buildTheme(readColor(o, "brand", "brand"), o.choice("mode", ["light", "dark"], "light") === "dark");
    const sem = { success: t.success, warning: t.warning, error: t.error, info: t.info };
    return {
      semantic: Object.fromEntries(Object.entries(sem).map(([k, v]) => [k, hexOf(v)])),
      swatches: swatches(Object.values(sem), Object.keys(sem)),
    };
  },
  [
    { brand: "#2563eb", mode: "light" },
    { brand: "#2563eb", mode: "dark" },
  ],
);

const designTokensGen = makeTool(
  [colorOpt("brand", "#2563eb"), textOpt("prefix", "color")],
  (o) => {
    const b = readColor(o, "brand", "brand");
    const t = buildTheme(b, false);
    const scale = colorScale(b);
    const doc = {
      [o.str("prefix", "color") ?? "color"]: {
        brand: Object.fromEntries(scale.map((s) => [String(s.key), { $value: hexOf(s.color), $type: "color" }])),
        semantic: Object.fromEntries(
          (["primary", "secondary", "accent", "success", "warning", "error", "info"] as const).map((k) => [
            k,
            { $value: hexOf(t[k]), $type: "color" },
          ]),
        ),
      },
    };
    return textOut(JSON.stringify(doc, null, 2) + "\n", "design-tokens.json", "application/json", {
      spec: "W3C Design Tokens Format Module",
    });
  },
  [
    { brand: "#2563eb", prefix: "color" },
    { brand: "#7c3aed", prefix: "brand" },
  ],
);

const designSystemGen = makeTool(
  [colorOpt("brand", "#2563eb")],
  (o) => {
    const b = readColor(o, "brand", "brand");
    const light = buildTheme(b, false);
    const dark = buildTheme(b, true);
    const scale = colorScale(b);
    return {
      brandScale: Object.fromEntries(scale.map((s) => [String(s.key), hexOf(s.color)])),
      lightTheme: themeToHex(light),
      darkTheme: themeToHex(dark),
      swatches: swatches(
        scale.map((s) => s.color),
        scale.map((s) => String(s.key)),
      ),
    };
  },
  [{ brand: "#2563eb" }, { brand: "#0f766e" }],
);

function roleGen(role: string, make: (base: Col, dark: boolean) => Col[]): ColorTool {
  return makeTool(
    [colorOpt("brand", "#2563eb"), sel("mode", ["light", "dark"], "light")],
    (o) => {
      const dark = o.choice("mode", ["light", "dark"], "light") === "dark";
      const cols = make(readColor(o, "brand", "brand"), dark);
      return {
        role,
        mode: dark ? "dark" : "light",
        recommended: hexOf(cols[0]),
        variants: cols.map((c) => hexOf(c)),
        swatches: swatches(
          cols,
          cols.map((_, i) => `${role}-${i + 1}`),
        ),
      };
    },
    [
      { brand: "#2563eb", mode: "light" },
      { brand: "#2563eb", mode: "dark" },
    ],
  );
}

const stateGen = (state: "button" | "hover" | "active" | "disabled" | "focus"): ColorTool =>
  makeTool(
    [colorOpt("base", "#2563eb")],
    (o) => {
      const base = readColor(o, "base", "base");
      const k = oklchOf(base);
      const states: Record<string, Col> = {
        default: base,
        hover: fromOklch(clamp(k.l > 0.5 ? k.l - 0.07 : k.l + 0.08, 0, 1), k.c, k.h),
        active: fromOklch(clamp(k.l > 0.5 ? k.l - 0.13 : k.l + 0.14, 0, 1), k.c, k.h),
        disabled: fromOklch(clamp(k.l * 0.5 + 0.35, 0, 1), k.c * 0.25, k.h),
        focusRing: fromOklch(clamp(k.l + 0.15, 0, 1), Math.min(0.24, k.c * 1.1), k.h, 0.5),
      };
      const text = contrastRatio(WHITE, base) >= contrastRatio(BLACK, base) ? WHITE : BLACK;
      const out: ReportData = {
        state,
        base: hexOf(base),
        text: hexOf(text),
        textContrastRatio: round(contrastRatio(text, base), 2),
        tokens: Object.fromEntries(Object.entries(states).map(([s, c]) => [s, hexOf(c, "map", s === "focusRing")])),
        swatches: swatches(Object.values(states), Object.keys(states)),
      };
      return out;
    },
    [{ base: "#2563eb" }, { base: "#10b981" }],
  );

const chartPalette = makeTool(
  [sel("scheme", ["okabe-ito", "paul-tol", "sequential", "diverging"], "okabe-ito"), countOpt(6, 12), colorOpt("base", "#2563eb", false)],
  (o) => {
    const scheme = o.choice("scheme", ["okabe-ito", "paul-tol", "sequential", "diverging"], "okabe-ito");
    const n = o.int("count", 6, 2, 12);
    let cols: Col[];
    if (scheme === "okabe-ito") cols = OKABE_ITO.slice(0, Math.min(n, OKABE_ITO.length)).map((x) => parseColor(x.hex));
    else if (scheme === "paul-tol") cols = PAUL_TOL_MUTED.slice(0, Math.min(n, PAUL_TOL_MUTED.length)).map((x) => parseColor(x.hex));
    else if (scheme === "sequential") {
      const k = oklchOf(readColor(o, "base", "base", "#2563eb"));
      cols = Array.from({ length: n }, (_, i) =>
        fromOklch(0.92 - (0.65 * i) / (n - 1), Math.max(0.06, k.c * (0.35 + (0.65 * i) / (n - 1))), k.h),
      );
    } else {
      cols = Array.from({ length: n }, (_, i) => {
        const t = i / (n - 1) - 0.5;
        return t < 0 ? fromOklch(0.92 + t * 0.9, Math.abs(t) * 0.34, 250) : fromOklch(0.92 - t * 0.9, t * 0.34, 25);
      });
    }
    return { scheme, count: cols.length, hexList: cols.map((c) => hexOf(c)), swatches: swatches(cols) };
  },
  [
    { scheme: "okabe-ito", count: 6 },
    { scheme: "diverging", count: 7 },
  ],
);

const brandHarmony = makeTool(
  [listOpt("colors", 4)],
  (o) => {
    const items = parsePaletteText(o.str("colors", "", true) ?? "");
    if (items.length < 2) throw bad("TOO_FEW_COLORS", "Enter at least 2 brand colours.");
    const hues = items.map((i) => oklchOf(i.color).h);
    const diffs: number[] = [];
    for (let i = 1; i < hues.length; i++) {
      const d = Math.abs(hues[i] - hues[0]) % 360;
      diffs.push(round(Math.min(d, 360 - d), 1));
    }
    const maxDiff = Math.max(...diffs);
    const classification =
      maxDiff < 35
        ? "monochromatic / analogous"
        : diffs.some((d) => Math.abs(d - 180) < 25)
          ? "complementary"
          : diffs.some((d) => Math.abs(d - 120) < 25)
            ? "triadic"
            : "custom multi-hue";
    return {
      colors: items.map((i) => hexOf(i.color)),
      hueOffsetsFromPrimary: diffs,
      classification,
      swatches: swatches(items.map((i) => i.color)),
    };
  },
  [{ colors: "#2563eb\n#f59e0b\n#f8fafc" }, { colors: "#0f766e\n#14b8a6\n#ccfbf1" }],
);

const themeA11y = makeTool(
  [
    colorOpt("background", "#ffffff"),
    colorOpt("surface", "#f8fafc"),
    colorOpt("foreground", "#0f172a"),
    colorOpt("primary", "#2563eb"),
    colorOpt("primaryForeground", "#ffffff"),
  ],
  (o) => {
    const bg = readColor(o, "background", "background");
    const sf = readColor(o, "surface", "surface");
    const fg = readColor(o, "foreground", "foreground");
    const pr = readColor(o, "primary", "primary");
    const pf = readColor(o, "primaryForeground", "primaryForeground");
    const check = (pair: string, a: Col, b: Col) => {
      const r = round(contrastRatio(a, b), 2);
      return { pair, ratio: r, ...wcagLevels(r) };
    };
    const checks = [
      check("foreground on background", fg, bg),
      check("foreground on surface", fg, sf),
      check("primary on background", pr, bg),
      check("primaryForeground on primary", pf, pr),
    ];
    return {
      allPassAA: checks.every((c) => c.normalAA),
      checks,
      swatches: swatches([bg, sf, fg, pr, pf], ["bg", "surface", "fg", "primary", "primaryFg"]),
    };
  },
  [
    { background: "#ffffff", surface: "#f8fafc", foreground: "#0f172a", primary: "#2563eb", primaryForeground: "#ffffff" },
    { background: "#0f172a", surface: "#1e293b", foreground: "#f8fafc", primary: "#38bdf8", primaryForeground: "#0f172a" },
  ],
);

export const themeTools: Record<string, ColorTool> = {
  "light-theme-generator": singleTheme(false),
  "dark-theme-generator": singleTheme(true),
  "light-and-dark-theme-generator": dualTheme,
  "theme-color-editor": themeEditor,
  "theme-color-converter": themeConverter,
  "theme-color-comparison": themeCompare,
  "semantic-color-generator": semanticGen,
  "design-token-color-generator": designTokensGen,
  "design-system-color-generator": designSystemGen,
  "primary-color-generator": roleGen("primary", (b, d) => [
    b,
    fromOklch(d ? 0.72 : 0.45, oklchOf(b).c, oklchOf(b).h),
    fromOklch(d ? 0.82 : 0.35, oklchOf(b).c, oklchOf(b).h),
  ]),
  "secondary-color-generator": roleGen("secondary", (b) => [
    rotateHue(b, 180, "oklch"),
    rotateHue(b, 150, "oklch"),
    rotateHue(b, 210, "oklch"),
  ]),
  "accent-color-generator": roleGen("accent", (b) => [rotateHue(b, 40, "oklch"), rotateHue(b, -40, "oklch"), rotateHue(b, 120, "oklch")]),
  "background-color-generator": roleGen("background", (b, d) => {
    const h = oklchOf(b).h;
    return d
      ? [fromOklch(0.13, 0.015, h), fromOklch(0.17, 0.018, h), fromOklch(0.21, 0.02, h)]
      : [fromOklch(0.99, 0.004, h), fromOklch(0.96, 0.008, h), fromOklch(0.93, 0.012, h)];
  }),
  "foreground-color-generator": roleGen("foreground", (b, d) => {
    const h = oklchOf(b).h;
    return d
      ? [fromOklch(0.96, 0.008, h), fromOklch(0.84, 0.012, h), fromOklch(0.68, 0.014, h)]
      : [fromOklch(0.16, 0.015, h), fromOklch(0.32, 0.015, h), fromOklch(0.48, 0.014, h)];
  }),
  "border-color-generator": roleGen("border", (b, d) => {
    const h = oklchOf(b).h;
    return d ? [fromOklch(0.28, 0.016, h), fromOklch(0.36, 0.02, h)] : [fromOklch(0.88, 0.012, h), fromOklch(0.78, 0.016, h)];
  }),
  "success-color-generator": roleGen("success", (_b, d) => [fromOklch(d ? 0.68 : 0.52, 0.16, 145), fromOklch(d ? 0.25 : 0.94, 0.05, 145)]),
  "warning-color-generator": roleGen("warning", (_b, d) => [fromOklch(d ? 0.78 : 0.66, 0.16, 80), fromOklch(d ? 0.28 : 0.95, 0.05, 80)]),
  "error-color-generator": roleGen("error", (_b, d) => [fromOklch(d ? 0.66 : 0.54, 0.2, 25), fromOklch(d ? 0.25 : 0.94, 0.05, 25)]),
  "information-color-generator": roleGen("information", (_b, d) => [
    fromOklch(d ? 0.7 : 0.55, 0.16, 235),
    fromOklch(d ? 0.25 : 0.94, 0.05, 235),
  ]),
  "button-color-generator": stateGen("button"),
  "hover-color-generator": stateGen("hover"),
  "active-color-generator": stateGen("active"),
  "disabled-color-generator": stateGen("disabled"),
  "focus-color-generator": stateGen("focus"),
  "chart-color-palette-generator": chartPalette,
  "data-visualization-color-palette-generator": chartPalette,
  "brand-color-harmony-checker": brandHarmony,
  "theme-accessibility-checker": themeA11y,
};
