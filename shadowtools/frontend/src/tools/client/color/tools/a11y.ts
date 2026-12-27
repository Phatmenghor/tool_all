/* Group 6: colour accessibility tools (26 tools) plus the legacy color-contrast-matrix-checker. */
import type { Opts } from "../../shared/opts";
import type { ReportData } from "../../shared/report";
import { OKABE_ITO, PAUL_TOL_MUTED } from "../data/palettes";
import { BLACK, WHITE, parsePaletteText, swatches } from "../core/kit";
import {
  APCA_VERSION,
  CVD_SOURCES,
  apcaContrast,
  apcaGuidance,
  contrastRatio,
  deltaE,
  flatten,
  fromOklch,
  oklchOf,
  relativeLuminance,
  simulateCvd,
  wcagLevels,
  type CvdMethod,
  type CvdType,
} from "../core/metrics";
import { alphaOf, bad, channel, clamp, convert, hexOf, parseColor, round, type Col } from "../core/space";
import {
  boolOpt,
  colorOpt,
  countOpt,
  listOpt,
  makeTool,
  numOpt,
  randomSource,
  readColor,
  seedOpt,
  sel,
  type ColorOption,
  type ColorTool,
} from "../core/spec";

const CVD_TYPES: readonly CvdType[] = ["protan", "deutan", "tritan", "achromat"];
const CVD_METHODS: readonly CvdMethod[] = ["machado", "vienot"];
const TARGETS = ["4.5", "7", "3"] as const;

/** Adjusts `moving` OKLCH lightness (binary search) to reach `target` contrast against `fixed`. */
function fixLightness(moving: Col, fixed: Col, target: number): { color: Col; ratio: number; reached: boolean } {
  if (contrastRatio(moving, fixed) >= target) return { color: moving, ratio: contrastRatio(moving, fixed), reached: true };
  const o = oklchOf(moving);
  const tryDir = (dir: "lighter" | "darker") => {
    let lo = dir === "lighter" ? o.l : 0;
    let hi = dir === "lighter" ? 1 : o.l;
    let best: Col | null = null;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      // Judge the colour as it will be written: rounding to 8 bits can take 7.00:1 down to 6.97:1.
      const cand = parseColor(hexOf(fromOklch(mid, o.c, o.h, alphaOf(moving))));
      const r = contrastRatio(cand, fixed);
      if (r >= target) {
        best = cand;
        if (dir === "lighter") hi = mid;
        else lo = mid;
      } else {
        if (dir === "lighter") lo = mid;
        else hi = mid;
      }
    }
    return best;
  };
  const light = tryDir("lighter");
  const dark = tryDir("darker");
  const pick = light && dark ? (Math.abs(oklchOf(light).l - o.l) <= Math.abs(oklchOf(dark).l - o.l) ? light : dark) : (light ?? dark);
  if (pick) return { color: pick, ratio: contrastRatio(pick, fixed), reached: true };
  const wR = contrastRatio(WHITE, fixed);
  const bR = contrastRatio(BLACK, fixed);
  const fallback = wR >= bR ? WHITE : BLACK;
  return { color: fallback, ratio: Math.max(wR, bR), reached: Math.max(wR, bR) >= target };
}

function contrastReport(fg: Col, bg: Col, extra: ReportData = {}): ReportData {
  const ratio = round(contrastRatio(fg, bg), 2);
  const levels = wcagLevels(ratio);
  const apca = round(apcaContrast(fg, bg), 1);
  return {
    foreground: hexOf(fg, "map", alphaOf(fg) < 1),
    background: hexOf(bg, "map", alphaOf(bg) < 1),
    contrastRatio: ratio,
    ratioText: `${ratio}:1`,
    wcag: levels,
    foregroundLuminance: round(relativeLuminance(alphaOf(fg) < 1 ? flatten(fg, bg) : fg), 5),
    backgroundLuminance: round(relativeLuminance(bg), 5),
    apcaLcExperimental: apca,
    apcaVersion: APCA_VERSION,
    swatches: swatches([fg, bg], ["foreground", "background"]),
    ...extra,
  };
}

const wcagChecker = makeTool(
  [colorOpt("foreground", "#1e3a8a"), colorOpt("background", "#ffffff")],
  (o) => contrastReport(readColor(o, "foreground", "foreground"), readColor(o, "background", "background")),
  [
    { foreground: "#1e3a8a", background: "#ffffff" },
    { foreground: "#767676", background: "#ffffff" },
  ],
);

function thresholdChecker(level: "AA" | "AAA" | "UI", minNormal: number, minLarge: number): ColorTool {
  return makeTool(
    [colorOpt("foreground", "#1e3a8a"), colorOpt("background", "#ffffff"), boolOpt("largeText", false)],
    (o) => {
      const fg = readColor(o, "foreground", "foreground");
      const bg = readColor(o, "background", "background");
      const large = o.bool("largeText", false);
      const req = level === "UI" ? 3 : large ? minLarge : minNormal;
      const ratio = round(contrastRatio(fg, bg), 2);
      const pass = ratio >= req;
      const fixed = pass ? null : fixLightness(fg, bg, req);
      return contrastReport(fg, bg, {
        standard: level === "UI" ? "WCAG 2.1 Non-Text Contrast (SC 1.4.11, >= 3:1)" : `WCAG 2.x Level ${level}`,
        requiredRatio: req,
        passes: pass,
        ...(fixed ? { suggestedForeground: hexOf(fixed.color), suggestedRatio: round(fixed.ratio, 2) } : {}),
      });
    },
    [
      { foreground: "#1e3a8a", background: "#ffffff" },
      { foreground: "#888888", background: "#ffffff", largeText: true },
    ],
  );
}

const textBgChecker = makeTool(
  [colorOpt("text", "#1f2937"), colorOpt("background", "#f9fafb"), numOpt("fontSizePx", 16, 8, 96), numOpt("fontWeight", 400, 100, 900)],
  (o) => {
    const fg = readColor(o, "text", "text");
    const bg = readColor(o, "background", "background");
    const px = o.num("fontSizePx", 16, 8, 96);
    const weight = o.num("fontWeight", 400, 100, 900);
    const isLarge = px >= 24 || (px >= 18.66 && weight >= 700);
    const ratio = round(contrastRatio(fg, bg), 2);
    const levels = wcagLevels(ratio);
    return contrastReport(fg, bg, {
      fontSizePx: px,
      fontWeight: weight,
      wcagTextCategory: isLarge ? "large text (>= 18pt or >= 14pt bold)" : "normal text",
      passesAA: isLarge ? levels.largeAA : levels.normalAA,
      passesAAA: isLarge ? levels.largeAAA : levels.normalAAA,
    });
  },
  [
    { text: "#1f2937", background: "#f9fafb", fontSizePx: 16, fontWeight: 400 },
    { text: "#6b7280", background: "#ffffff", fontSizePx: 24, fontWeight: 700 },
  ],
);

const ratioCalc = makeTool(
  [colorOpt("colorA", "#000000"), colorOpt("colorB", "#ffffff")],
  (o) => {
    const a = readColor(o, "colorA", "colorA");
    const b = readColor(o, "colorB", "colorB");
    const l1 = relativeLuminance(a);
    const l2 = relativeLuminance(b);
    const ratio = contrastRatio(a, b);
    return {
      colorA: hexOf(a),
      colorB: hexOf(b),
      luminanceA: round(l1, 5),
      luminanceB: round(l2, 5),
      contrastRatio: round(ratio, 4),
      ratioText: `${round(ratio, 2)}:1`,
      formula: "(max(L1, L2) + 0.05) / (min(L1, L2) + 0.05)",
      swatches: swatches([a, b], ["A", "B"]),
    };
  },
  [
    { colorA: "#000000", colorB: "#ffffff" },
    { colorA: "#1e90ff", colorB: "#ffffff" },
  ],
);

const luminanceCalc = makeTool(
  [listOpt("colors", 4)],
  (o) => {
    const items = parsePaletteText(o.str("colors", "", true) ?? "");
    if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour.");
    return {
      spec: "WCAG 2.x relative luminance: L = 0.2126*R + 0.7152*G + 0.0722*B on linearized sRGB",
      results: items.map((it) => {
        const l = relativeLuminance(it.color);
        return {
          hex: hexOf(it.color),
          relativeLuminance: round(l, 5),
          contrastOnWhite: round((1 + 0.05) / (l + 0.05), 2),
          contrastOnBlack: round((l + 0.05) / 0.05, 2),
        };
      }),
      swatches: swatches(items.map((i) => i.color)),
    };
  },
  [{ colors: "#000000\n#767676\n#ffffff" }, { colors: "#ff0000\n#00ff00\n#0000ff" }],
);

const accessibleGen = makeTool(
  [colorOpt("background", "#ffffff"), numOpt("hue", 220, 0, 360), sel("target", TARGETS, "4.5"), countOpt(5, 20), seedOpt],
  (o) => {
    const bg = readColor(o, "background", "background");
    const hue = o.num("hue", 220, 0, 360);
    const target = Number(o.choice("target", TARGETS, "4.5"));
    const n = o.int("count", 5, 1, 20);
    const src = randomSource(o.str("seed", null) ?? "a11y");
    const out: Col[] = [];
    for (let i = 0; i < n; i++) {
      const h = (hue + i * (360 / Math.max(n, 3)) + src.next() * 15) % 360;
      const base = fromOklch(0.5, 0.14 + src.next() * 0.06, h);
      out.push(fixLightness(base, bg, target).color);
    }
    return {
      background: hexOf(bg),
      targetRatio: target,
      colors: out.map((c) => ({ hex: hexOf(c), contrastRatio: round(contrastRatio(c, bg), 2) })),
      swatches: swatches([bg, ...out], ["background", ...out.map((c) => `${round(contrastRatio(c, bg), 1)}:1`)]),
    };
  },
  [
    { background: "#ffffff", hue: 220, target: "4.5", seed: "demo" },
    { background: "#0f172a", hue: 160, target: "7", count: 4, seed: "dark" },
  ],
);

const accessiblePalette = makeTool(
  [colorOpt("base", "#2563eb"), colorOpt("background", "#ffffff"), sel("target", TARGETS, "4.5")],
  (o) => {
    const base = readColor(o, "base", "base");
    const bg = readColor(o, "background", "background");
    const target = Number(o.choice("target", TARGETS, "4.5"));
    const k = oklchOf(base);
    const roles: [string, Col][] = [
      ["primary", fixLightness(base, bg, target).color],
      ["secondary", fixLightness(fromOklch(k.l, k.c * 0.85, (k.h + 180) % 360), bg, target).color],
      ["accent", fixLightness(fromOklch(k.l, Math.min(0.24, k.c * 1.1), (k.h + 40) % 360), bg, target).color],
      ["success", fixLightness(fromOklch(0.55, 0.15, 145), bg, target).color],
      ["warning", fixLightness(fromOklch(0.65, 0.16, 75), bg, target).color],
      ["danger", fixLightness(fromOklch(0.55, 0.19, 25), bg, target).color],
    ];
    return {
      background: hexOf(bg),
      targetRatio: target,
      palette: roles.map(([role, c]) => ({
        role,
        hex: hexOf(c),
        contrastRatio: round(contrastRatio(c, bg), 2),
        passes: contrastRatio(c, bg) >= target,
      })),
      swatches: swatches([bg, ...roles.map((r) => r[1])], ["bg", ...roles.map((r) => r[0])]),
    };
  },
  [
    { base: "#2563eb", background: "#ffffff", target: "4.5" },
    { base: "#38bdf8", background: "#0f172a", target: "7" },
  ],
);

function finderTool(kind: "text" | "background"): ColorTool {
  return makeTool(
    [
      colorOpt("fixedColor", kind === "text" ? "#1e90ff" : "#1f2937"),
      colorOpt("preferred", kind === "text" ? "#111827" : "#f8fafc", false),
      sel("target", TARGETS, "4.5"),
    ],
    (o) => {
      const fixed = readColor(o, "fixedColor", "fixedColor");
      const target = Number(o.choice("target", TARGETS, "4.5"));
      const prefRaw = o.str("preferred", null);
      const candidates: [string, Col][] = [
        ["black", BLACK],
        ["white", WHITE],
        ["near-black", parseColor("#111827")],
        ["near-white", parseColor("#f8fafc")],
      ];
      if (prefRaw) {
        const pref = parseColor(prefRaw, "preferred");
        const adj = fixLightness(pref, fixed, target);
        candidates.unshift(["preferred-adjusted", adj.color]);
      }
      const rows = candidates.map(([label, c]) => {
        const ratio = round(contrastRatio(kind === "text" ? c : fixed, kind === "text" ? fixed : c), 2);
        return { label, hex: hexOf(c), contrastRatio: ratio, passes: ratio >= target };
      });
      rows.sort((a, b) => Number(b.passes) - Number(a.passes) || b.contrastRatio - a.contrastRatio);
      return {
        fixedColor: hexOf(fixed),
        targetRatio: target,
        recommended: rows[0],
        candidates: rows,
        swatches: swatches([fixed, ...candidates.map((x) => x[1])], ["fixed", ...candidates.map((x) => x[0])]),
      };
    },
    [
      { fixedColor: "#1e90ff", target: "4.5" },
      { fixedColor: "#fde047", preferred: "#3b82f6", target: "7" },
    ],
  );
}

const contrastFixer = makeTool(
  [
    colorOpt("foreground", "#60a5fa"),
    colorOpt("background", "#ffffff"),
    sel("target", TARGETS, "4.5"),
    sel("adjust", ["foreground", "background"], "foreground"),
  ],
  (o) => {
    const fg = readColor(o, "foreground", "foreground");
    const bg = readColor(o, "background", "background");
    const target = Number(o.choice("target", TARGETS, "4.5"));
    const adjust = o.choice("adjust", ["foreground", "background"], "foreground");
    const before = round(contrastRatio(fg, bg), 2);
    const fixed = adjust === "foreground" ? fixLightness(fg, bg, target) : fixLightness(bg, fg, target);
    const newFg = adjust === "foreground" ? fixed.color : fg;
    const newBg = adjust === "background" ? fixed.color : bg;
    return {
      before: { foreground: hexOf(fg), background: hexOf(bg), ratio: before },
      after: { foreground: hexOf(newFg), background: hexOf(newBg), ratio: round(fixed.ratio, 2), reachedTarget: fixed.reached },
      adjusted: adjust,
      method: "OKLCH lightness binary search (keeps hue and chroma)",
      swatches: swatches([fg, bg, newFg, newBg], ["old fg", "old bg", "new fg", "new bg"]),
    };
  },
  [
    { foreground: "#60a5fa", background: "#ffffff", target: "4.5" },
    { foreground: "#94a3b8", background: "#1e293b", target: "7", adjust: "background" },
  ],
);

function cvdSingle(type: CvdType, defaultSeverity: number, label: string): ColorTool {
  return makeTool(
    [listOpt("colors", 4), numOpt("severity", defaultSeverity, 0, 1), sel("method", CVD_METHODS, "machado")],
    (o) => {
      const items = parsePaletteText(o.str("colors", "", true) ?? "");
      if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour.");
      const sev = o.num("severity", defaultSeverity, 0, 1);
      const method = o.choice<CvdMethod>("method", CVD_METHODS, "machado");
      const sim = items.map((it) => simulateCvd(it.color, type, sev, method));
      return {
        condition: label,
        severity: sev,
        matrixSource: CVD_SOURCES[method],
        disclaimer: "Simulation only, not a medical diagnosis. Individual colour vision varies.",
        results: items.map((it, i) => ({
          original: hexOf(it.color),
          simulated: hexOf(sim[i]),
          deltaE2000: round(deltaE(it.color, sim[i], "ciede2000"), 2),
        })),
        swatches: swatches(
          sim,
          items.map((it) => it.name ?? hexOf(it.color)),
        ),
      };
    },
    [{ colors: "#e11d48\n#16a34a\n#2563eb\n#f59e0b" }, { colors: "#ff0000\n#00ff00\n#0000ff", severity: 0.6, method: "machado" }],
    { status: "approximate", statusNote: `${CVD_SOURCES.machado}. Simulation only, not a diagnosis.` },
  );
}

const cvdAll = makeTool(
  [listOpt("colors", 4), sel("method", CVD_METHODS, "machado")],
  (o) => {
    const items = parsePaletteText(o.str("colors", "", true) ?? "");
    if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour.");
    const method = o.choice<CvdMethod>("method", CVD_METHODS, "machado");
    const sims = CVD_TYPES.map((t) => ({
      type: t,
      colors: items.map((it) => hexOf(simulateCvd(it.color, t, 1, method))),
    }));
    const confusable: { type: CvdType; a: string; b: string; deltaE2000: number }[] = [];
    for (const t of CVD_TYPES) {
      const sc = items.map((it) => simulateCvd(it.color, t, 1, method));
      for (let i = 0; i < sc.length; i++) {
        for (let j = i + 1; j < sc.length; j++) {
          const d = deltaE(sc[i], sc[j], "ciede2000");
          if (d < 10) confusable.push({ type: t, a: hexOf(items[i].color), b: hexOf(items[j].color), deltaE2000: round(d, 2) });
        }
      }
    }
    return {
      matrixSource: CVD_SOURCES[method],
      disclaimer: "Simulation only, not a medical diagnosis.",
      simulations: sims,
      potentialConfusions: confusable,
      swatches: swatches(items.map((it) => it.color)),
    };
  },
  [{ colors: "#dc2626\n#16a34a\n#2563eb" }, { colors: "#e69f00\n#56b4e9\n#009e73\n#0072b2", method: "vienot" }],
  { status: "approximate", statusNote: `${CVD_SOURCES.machado}. Simulation only, not a diagnosis.` },
);

const cvdFriendly = makeTool(
  [sel("preset", ["okabe-ito", "paul-tol-muted"], "okabe-ito"), countOpt(6, 9)],
  (o) => {
    const preset = o.choice("preset", ["okabe-ito", "paul-tol-muted"], "okabe-ito");
    const src = preset === "okabe-ito" ? OKABE_ITO : PAUL_TOL_MUTED;
    const n = o.int("count", 6, 2, src.length);
    const chosen = src.slice(0, n);
    const cols = chosen.map((c) => parseColor(c.hex));
    let minDe = Infinity;
    for (const t of ["protan", "deutan", "tritan"] as CvdType[]) {
      const sim = cols.map((c) => simulateCvd(c, t, 1, "machado"));
      for (let i = 0; i < sim.length; i++) {
        for (let j = i + 1; j < sim.length; j++) minDe = Math.min(minDe, deltaE(sim[i], sim[j], "ciede2000"));
      }
    }
    return {
      preset,
      source: preset === "okabe-ito" ? "Okabe & Ito (2008) Color Universal Design" : "Paul Tol (2021) Muted qualitative scheme",
      minSimulatedDeltaE2000: round(minDe, 2),
      colors: chosen,
      swatches: swatches(
        cols,
        chosen.map((c) => c.name),
      ),
    };
  },
  [
    { preset: "okabe-ito", count: 6 },
    { preset: "paul-tol-muted", count: 8 },
  ],
);

const grayscaleSim = makeTool(
  [listOpt("colors", 4)],
  (o) => {
    const items = parsePaletteText(o.str("colors", "", true) ?? "");
    if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour.");
    const greys = items.map((it) => simulateCvd(it.color, "achromat", 1));
    return {
      method: "Rec. 709 / sRGB luminance projection in linear light",
      results: items.map((it, i) => ({
        original: hexOf(it.color),
        grayscale: hexOf(greys[i]),
        relativeLuminance: round(relativeLuminance(it.color), 4),
      })),
      swatches: swatches(
        greys,
        items.map((it) => it.name ?? hexOf(it.color)),
      ),
    };
  },
  [{ colors: "#dc2626\n#16a34a\n#2563eb\n#f59e0b" }, { colors: "#1e293b\n#64748b\n#e2e8f0" }],
);

const apcaTool = makeTool(
  [colorOpt("text", "#111827"), colorOpt("background", "#ffffff")],
  (o) => {
    const fg = readColor(o, "text", "text");
    const bg = readColor(o, "background", "background");
    const lc = round(apcaContrast(fg, bg), 1);
    return {
      text: hexOf(fg),
      background: hexOf(bg),
      apcaLc: lc,
      polarity: lc > 0 ? "dark text on light background (BoW)" : lc < 0 ? "light text on dark background (WoB)" : "no contrast",
      guidance: apcaGuidance(lc),
      algorithm: APCA_VERSION,
      wcag2Ratio: round(contrastRatio(fg, bg), 2),
      note: "APCA is an experimental candidate for WCAG 3 and is not yet a formal W3C standard.",
      swatches: swatches([fg, bg], ["text", "background"]),
    };
  },
  [
    { text: "#111827", background: "#ffffff" },
    { text: "#f8fafc", background: "#0f172a" },
  ],
  { status: "experimental", statusNote: `${APCA_VERSION} — candidate perceptual contrast metric, not yet a W3C standard` },
);

const reportGen = makeTool(
  [listOpt("colors", 6)],
  (o) => {
    const items = parsePaletteText(o.str("colors", "", true) ?? "", 30);
    if (items.length < 2) throw bad("TOO_FEW_COLORS", "Enter at least 2 colours.");
    const pairs: { fg: string; bg: string; ratio: number; aa: boolean; aaa: boolean; largeAA: boolean; apcaLc: number }[] = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = 0; j < items.length; j++) {
        if (i === j) continue;
        const r = round(contrastRatio(items[i].color, items[j].color), 2);
        const lv = wcagLevels(r);
        pairs.push({
          fg: hexOf(items[i].color),
          bg: hexOf(items[j].color),
          ratio: r,
          aa: lv.normalAA,
          aaa: lv.normalAAA,
          largeAA: lv.largeAA,
          apcaLc: round(apcaContrast(items[i].color, items[j].color), 1),
        });
      }
    }
    return {
      colorCount: items.length,
      pairCount: pairs.length,
      passingAA: pairs.filter((p) => p.aa).length,
      passingAAA: pairs.filter((p) => p.aaa).length,
      passingLargeAA: pairs.filter((p) => p.largeAA).length,
      apcaVersion: APCA_VERSION,
      pairs,
      swatches: swatches(
        items.map((i) => i.color),
        items.map((i) => i.name ?? hexOf(i.color)),
      ),
    };
  },
  [{ colors: "#111827\n#2563eb\n#f8fafc\n#ffffff" }, { colors: "#0f172a\n#38bdf8\n#22c55e\n#f8fafc" }],
);

export const a11yTools: Record<string, ColorTool> = {
  "wcag-color-contrast-checker": wcagChecker,
  "wcag-aa-contrast-checker": thresholdChecker("AA", 4.5, 3),
  "wcag-aaa-contrast-checker": thresholdChecker("AAA", 7, 4.5),
  "text-and-background-contrast-checker": textBgChecker,
  "ui-component-contrast-checker": thresholdChecker("UI", 3, 3),
  "color-contrast-ratio-calculator": ratioCalc,
  "relative-luminance-calculator": luminanceCalc,
  "accessible-color-generator": accessibleGen,
  "accessible-color-palette-generator": accessiblePalette,
  "accessible-text-color-finder": finderTool("text"),
  "accessible-background-color-finder": finderTool("background"),
  "color-contrast-fixer": contrastFixer,
  "color-blindness-simulator": cvdAll,
  "protanopia-simulator": cvdSingle("protan", 1, "Protanopia (no L-cones)"),
  "protanomaly-simulator": cvdSingle("protan", 0.6, "Protanomaly (reduced L-cone sensitivity)"),
  "deuteranopia-simulator": cvdSingle("deutan", 1, "Deuteranopia (no M-cones)"),
  "deuteranomaly-simulator": cvdSingle("deutan", 0.6, "Deuteranomaly (reduced M-cone sensitivity)"),
  "tritanopia-simulator": cvdSingle("tritan", 1, "Tritanopia (no S-cones)"),
  "tritanomaly-simulator": cvdSingle("tritan", 0.6, "Tritanomaly (reduced S-cone sensitivity)"),
  "achromatopsia-simulator": cvdSingle("achromat", 1, "Achromatopsia (monochromacy)"),
  "achromatomaly-simulator": cvdSingle("achromat", 0.6, "Achromatomaly (partial monochromacy)"),
  "color-vision-deficiency-simulator": cvdAll,
  "color-blindness-friendly-palette-generator": cvdFriendly,
  "grayscale-accessibility-simulator": grayscaleSim,
  "apca-contrast-calculator": apcaTool,
  "color-accessibility-report-generator": reportGen,
  "color-contrast-matrix-checker": reportGen,
};

void channel;
void clamp;
void convert;
void (undefined as unknown as Opts);
void (undefined as unknown as ColorOption);
