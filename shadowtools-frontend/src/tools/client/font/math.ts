/* Font math & WCAG readability tools (port of font_math.py). */
import { xErr } from "../shared/xkit";
import { contrastRatio, hexOf, linesIn, parseColor, pretty } from "./common";

const RATIOS: Record<string, [number, string]> = {
  "minor-second": [1.067, "Minor second (1.067)"],
  "major-second": [1.125, "Major second (1.125)"],
  "minor-third": [1.2, "Minor third (1.2)"],
  "major-third": [1.25, "Major third (1.25)"],
  "perfect-fourth": [1.333, "Perfect fourth (1.333)"],
  "augmented-fourth": [1.414, "Augmented fourth (1.414)"],
  "perfect-fifth": [1.5, "Perfect fifth (1.5)"],
  "golden-ratio": [1.618, "Golden ratio (1.618)"],
  octave: [2.0, "Octave (2)"],
  custom: [0.0, "Custom"],
};
const UP_NAMES = ["base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl", "9xl"];
const DOWN_NAMES = ["base", "sm", "xs", "2xs", "3xs", "4xs"];
const AVG_CHAR_EM: Record<string, number> = { sans: 0.5, serif: 0.48, mono: 0.6 };
const AXES: Record<string, [string, number, number]> = {
  wght: ["Weight", 1, 1000],
  wdth: ["Width", 1, 1000],
  slnt: ["Slant", -90, 90],
  opsz: ["Optical size", 1, 1200],
  ital: ["Italic", 0, 1],
};

const rnd = (n: number, d: number) => {
  const f = 10 ** d;
  return Math.round(n * f) / f;
};

function suggestLineHeight(size: number, kind = "body", measure = 66, family = "sans"): number {
  let lh: number, lo: number, hi: number;
  if (kind === "heading") {
    lh = 1.3 - size * 0.003;
    lo = 1.05; hi = 1.25;
  } else {
    lh = 1.75 - size * 0.0125;
    lo = 1.1; hi = 1.7;
    if (kind === "caption") lh += 0.05;
    lh += Math.max(-0.08, Math.min(0.08, ((measure - 66) / 66) * 0.1));
    if (family === "mono") lh += 0.05;
  }
  return rnd(Math.max(lo, Math.min(hi, lh)), 2);
}

const band = (v: number, ideal: [number, number], ok: [number, number], low = 45) =>
  v >= ideal[0] && v <= ideal[1] ? 100 : v >= ok[0] && v <= ok[1] ? 75 : low;

export const FONT_MATH_HANDLERS: Record<string, (p: Record<string, any>) => Record<string, unknown>> = {
  "typography-scale-generator": (p) => {
    const base = Number(p.base ?? 16);
    const key = String(p.ratio ?? "major-third");
    const ratio = key === "custom" ? Number(p.custom_ratio ?? 1.25) : RATIOS[key][0];
    const up = Math.floor(Number(p.steps_up ?? 6));
    const down = Math.floor(Number(p.steps_down ?? 2));
    const root = Number(p.root ?? 16);
    const digits = Math.floor(Number(p.decimals ?? 2));
    const prefix = String(p.prefix ?? "text") || "text";
    if (!/^[A-Za-z][A-Za-z0-9-]{0,29}$/.test(prefix)) {
      throw xErr("INVALID_OPTION", "The variable prefix must start with a letter and use letters, numbers and dashes only.");
    }
    const rows = [];
    for (let step = -down; step <= up; step++) {
      const size = base * Math.pow(ratio, step);
      const name = step < 0 ? DOWN_NAMES[-step] : UP_NAMES[step];
      rows.push({
        step,
        name,
        px: rnd(size, digits),
        rem: rnd(size / root, 4),
        lineHeight: suggestLineHeight(size, step >= 3 ? "heading" : "body"),
      });
    }
    const css = `:root {\n${rows.map((r) => `  --${prefix}-${r.name}: ${pretty(r.rem)}rem; /* ${pretty(r.px, digits)}px */`).join("\n")}\n}`;
    const tw = `fontSize: {\n${rows.map((r) => `  '${r.name}': ['${pretty(r.rem)}rem', { lineHeight: '${r.lineHeight}' }],`).join("\n")}\n}`;
    const scss = rows.map((r) => `$${prefix}-${r.name}: ${pretty(r.rem)}rem;`).join("\n");
    return {
      answer: `${pretty(base)}px x ${pretty(ratio)} scale: ${pretty(rows[0].px, digits)}px to ${pretty(rows[rows.length - 1].px, digits)}px`,
      base: `${pretty(base)}px`,
      ratio,
      ratioName: RATIOS[key][1],
      steps: rows.length,
      rootFontSize: `${pretty(root)}px`,
      formula: "size = base x ratio ^ step (rem = size / root font size)",
      scale: rows,
      cssVariables: css,
      tailwindConfig: tw,
      scssVariables: scss,
    };
  },

  "fluid-typography-clamp-calculator": (p) => {
    const minVw = Number(p.min_viewport ?? 320);
    const maxVw = Number(p.max_viewport ?? 1280);
    const root = Number(p.root ?? 16);
    if (maxVw <= minVw) throw xErr("INVALID_RANGE", "The maximum viewport must be wider than the minimum viewport.");
    const prop = String(p.property ?? "font-size");
    const raw = linesIn(p.sizes, "size", 1, 12);
    const rows: Array<Record<string, unknown>> = [];
    const css: string[] = [];
    for (const ln of raw) {
      const m = /^(?:([A-Za-z][A-Za-z0-9_-]{0,23})\s*[:\s]\s*)?(\d+(?:\.\d+)?)(?:px)?\s*[,\s-]+\s*(\d+(?:\.\d+)?)(?:px)?$/.exec(ln);
      if (!m) throw xErr("INVALID_RANGE", `'${ln.slice(0, 40)}' is not a size line. Write a name, then the smallest and largest size in px, for example: h1 32 56`);
      const name = m[1] || `size-${rows.length + 1}`;
      const lo = Number(m[2]), hi = Number(m[3]);
      if (lo <= 0 || hi <= 0 || lo > 1000 || hi > 1000) throw xErr("INVALID_RANGE", "Sizes must be between 0 and 1,000 px.");
      if (hi < lo) throw xErr("INVALID_RANGE", `On '${name}' the largest size (${pretty(hi)}px) is smaller than the smallest (${pretty(lo)}px).`);
      const slope = (hi - lo) / (maxVw - minVw);
      const intercept = lo - slope * minVw;
      const pref = intercept >= 0
        ? `${pretty(intercept / root)}rem + ${pretty(slope * 100)}vw`
        : `${pretty(slope * 100)}vw - ${pretty(-intercept / root)}rem`;
      const clamp = `clamp(${pretty(lo / root)}rem, ${pref}, ${pretty(hi / root)}rem)`;
      const mid = (minVw + maxVw) / 2;
      rows.push({
        name, minPx: lo, maxPx: hi, clamp,
        slopeVw: rnd(slope * 100, 4), interceptRem: rnd(intercept / root, 4),
        at320: rnd(Math.max(lo, Math.min(hi, intercept + slope * 320)), 2),
        atMiddle: rnd(Math.max(lo, Math.min(hi, intercept + slope * mid)), 2),
        at1920: rnd(Math.max(lo, Math.min(hi, intercept + slope * 1920)), 2),
      });
      css.push(`  ${prop}: ${clamp};`);
    }
    return {
      answer: String(rows[0].clamp),
      property: prop,
      viewportRange: `${pretty(minVw)}px to ${pretty(maxVw)}px`,
      rootFontSize: `${pretty(root)}px`,
      formula: "slope = (max - min) / (max viewport - min viewport); preferred = (min - slope x min viewport) + slope x 100vw; clamp(min, preferred, max)",
      note: "The size grows smoothly between the two viewports and stays at the minimum below and at the maximum above. Using rem keeps it respecting the user's browser font size.",
      sizes: rows,
      css: `.fluid {\n${css.join("\n")}\n}`,
    };
  },

  "line-height-measure-calculator": (p) => {
    const size = Number(p.font_size ?? 16);
    const kind = String(p.content ?? "body");
    const family = String(p.family ?? "sans");
    const measure = Number(p.measure ?? 66);
    const givenLh = Number(p.line_height ?? 0);
    const width = Number(p.column_width ?? 0);
    const idealLh = suggestLineHeight(size, kind, measure, family);
    const lh = givenLh || idealLh;
    const emPerChar = AVG_CHAR_EM[family];
    const cpl = width ? width / (size * emPerChar) : measure;
    let sizeScore = size >= 16 && size <= 20 ? 100 : (size >= 14 && size < 16) || (size > 20 && size <= 24) ? 80 : size >= 12 && size < 14 ? 55 : size < 12 ? 30 : 70;
    if (kind === "heading") sizeScore = 100;
    const measureScore = kind !== "heading" ? band(cpl, [45, 75], [35, 85], cpl < 25 || cpl > 100 ? 20 : 45) : 100;
    const lhScore = Math.abs(lh - idealLh) <= 0.1 ? 100 : Math.abs(lh - idealLh) <= 0.2 ? 80 : 50;
    const score = Math.round(0.35 * sizeScore + 0.4 * measureScore + 0.25 * lhScore);
    const grade = score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 50 ? "Fair" : "Poor";
    const tips: Array<Record<string, string>> = [];
    if (size < 16 && kind === "body") tips.push({ check: "Font size", result: `${pretty(size)}px is small for body text`, tip: "Use 16px or more for paragraphs." });
    if (cpl > 75) tips.push({ check: "Line length", result: `about ${Math.round(cpl)} characters per line`, tip: "Lines over 75 characters are tiring to read. Narrow the column to about 66ch." });
    else if (cpl < 45 && kind !== "heading") tips.push({ check: "Line length", result: `about ${Math.round(cpl)} characters per line`, tip: "Very short lines break reading rhythm. Widen the column to 45 to 75 characters." });
    if (givenLh && Math.abs(lh - idealLh) > 0.2) tips.push({ check: "Line height", result: `${pretty(lh)} instead of about ${pretty(idealLh)}`, tip: "Move the line height closer to the suggestion." });
    if (!tips.length) tips.push({ check: "All checks", result: "No problems found", tip: "Size, line length and line height are in the comfortable range." });
    const pxWidth = Math.round(measure * size * emPerChar);
    const css = `font-size: ${pretty(size / 16)}rem; /* ${pretty(size)}px */\nline-height: ${pretty(lh)};\nmax-width: ${Math.round(measure)}ch; /* about ${pxWidth}px */`;
    return {
      answer: `line-height: ${pretty(idealLh)}; max-width: ${Math.round(measure)}ch`,
      recommendedLineHeight: idealLh,
      lineHeightPx: rnd(idealLh * size, 2),
      recommendedMeasureCh: Math.round(measure),
      approxColumnWidthPx: pxWidth,
      charactersPerLine: rnd(cpl, 1),
      readabilityScore: score,
      grade,
      formula: "line height = 1.75 - 0.0125 x size (body), longer lines get a little more; average character width = 0.5em (sans), 0.48em (serif), 0.6em (mono)",
      scoreParts: [
        { part: "Font size", score: sizeScore, weight: "35%" },
        { part: "Line length", score: measureScore, weight: "40%" },
        { part: "Line height", score: lhScore, weight: "25%" },
      ],
      checks: tips,
      css,
    };
  },

  "variable-font-css-previewer": (p) => {
    const lines = linesIn(p.axes, "axis", 1, 16);
    const seen = new Map<string, number>();
    const rows: Array<Record<string, unknown>> = [];
    for (const ln of lines) {
      const m = /^["']?([A-Za-z0-9]{4})["']?\s*[:=\s]\s*(-?\d+(?:\.\d+)?)$/.exec(ln);
      if (!m) throw xErr("INVALID_OPTION", `'${ln.slice(0, 40)}' is not an axis line. Write a 4-letter axis tag and a number, for example: wght 650`);
      const tag = m[1], val = Number(m[2]);
      if (seen.has(tag)) throw xErr("INVALID_OPTION", `The axis '${tag}' is listed twice.`);
      if (tag in AXES) {
        const [name, lo, hi] = AXES[tag];
        if (val < lo || val > hi) throw xErr("INVALID_RANGE", `The ${name.toLowerCase()} axis '${tag}' must be between ${lo} and ${hi}.`);
      } else if (tag !== tag.toUpperCase()) {
        throw xErr("INVALID_OPTION", `'${tag}' is not a registered axis. Custom axes use 4 UPPERCASE letters, for example GRAD.`);
      } else if (Math.abs(val) > 100000) {
        throw xErr("INVALID_RANGE", "Axis values must be between -100,000 and 100,000.");
      }
      seen.set(tag, val);
      rows.push({ axis: tag, meaning: tag in AXES ? AXES[tag][0] : "Custom axis", value: val, registered: tag in AXES ? "Yes" : "No" });
    }
    const fvs = `font-variation-settings: ${Array.from(seen.entries()).map(([t, v]) => `"${t}" ${pretty(v)}`).join(", ")};`;
    const hiCss: string[] = [];
    if (seen.has("wght")) hiCss.push(`font-weight: ${pretty(seen.get("wght")!)};`);
    if (seen.has("wdth")) hiCss.push(`font-stretch: ${pretty(seen.get("wdth")!)}%;`);
    if ((seen.get("ital") ?? 0) >= 1) hiCss.push("font-style: italic;");
    else if (seen.has("slnt") && seen.get("slnt") !== 0) hiCss.push(`font-style: oblique ${pretty(-seen.get("slnt")!)}deg;`);
    if (seen.has("opsz")) hiCss.push(`font-optical-sizing: auto; /* or font-variation-settings "opsz" ${pretty(seen.get("opsz")!)} */`);
    const face: string[] = [];
    if (seen.has("wght")) face.push("  font-weight: 100 900; /* the range your font file supports */");
    if (seen.has("wdth")) face.push("  font-stretch: 75% 125%; /* the range your font file supports */");
    return {
      answer: fvs,
      axes: rows.length,
      axisTable: rows,
      fontVariationSettings: fvs,
      highLevelCss: hiCss.length ? hiCss.join("\n") : "No high-level property exists for these axes. Use font-variation-settings.",
      fontFaceRanges: face.length
        ? `@font-face {\n  font-family: "My Variable Font";\n  src: url("/fonts/MyFont-VF.woff") format("woff");\n${face.join("\n")}\n}`
        : "Add a wght or wdth axis to see the @font-face ranges.",
      note: "Prefer the high-level properties (font-weight, font-stretch, font-style) when they exist: they cascade and inherit. Use font-variation-settings for custom axes only, because it replaces every axis it does not mention.",
    };
  },

  "font-size-contrast-readability-checker": (p) => {
    const size = Number(p.font_size ?? 16);
    const weight = Math.floor(Number(p.weight ?? 400));
    let fg = parseColor(p.text_color || "#595959", "text color");
    const bg = parseColor(p.background || "#FFFFFF", "background color");
    if (bg.a < 1) throw xErr("INVALID_COLOR", "The background must be a solid colour (no transparency).");
    if (fg.a < 1) {
      fg = {
        r: fg.r * fg.a + bg.r * (1 - fg.a),
        g: fg.g * fg.a + bg.g * (1 - fg.a),
        b: fg.b * fg.a + bg.b * (1 - fg.a),
        a: 1,
      };
    }
    const ratio = contrastRatio(fg, bg);
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const [needAa, needAaa] = large ? [3.0, 4.5] : [4.5, 7.0];
    const aa = ratio >= needAa, aaa = ratio >= needAaa;
    const rows = [
      { level: "AA", required: `${needAa}:1`, yourRatio: `${ratio.toFixed(2)}:1`, result: aa ? "Pass" : "Fail" },
      { level: "AAA", required: `${needAaa}:1`, yourRatio: `${ratio.toFixed(2)}:1`, result: aaa ? "Pass" : "Fail" },
      { level: "AA non-text (icons, borders)", required: "3:1", yourRatio: `${ratio.toFixed(2)}:1`, result: ratio >= 3 ? "Pass" : "Fail" },
    ];
    const advice = aaa
      ? "Passes AAA."
      : aa
        ? "Passes AA but not AAA."
        : `Fails AA. Make the text darker or the background lighter until the ratio reaches ${needAa}:1.`;
    return {
      answer: `${ratio.toFixed(2)}:1 - ${aaa ? "AAA" : aa ? "AA" : "Fails WCAG"}`,
      contrastRatio: rnd(ratio, 2),
      textClass: large ? "Large text" : "Normal text",
      textColor: hexOf(fg),
      background: hexOf(bg),
      fontSize: `${pretty(size)}px (${pretty(size * 0.75)}pt)`,
      fontWeight: weight,
      advice,
      rule: "WCAG 2.x: large text is 24px (18pt) or bigger, or 18.66px (14pt) or bigger in bold (700+). Large text needs 3:1 (AA) and 4.5:1 (AAA); normal text needs 4.5:1 and 7:1.",
      checks: rows,
    };
  },

  "kerning-tracking-letter-spacing-calculator": (p) => {
    const mode = String(p.from ?? "tracking");
    const size = Number(p.font_size ?? 16);
    const value = Number(p.value ?? 50);
    const em = mode === "tracking" ? value / 1000 : mode === "em" ? value : mode === "px" ? value / size : value / 100;
    if (Math.abs(em) > 5) throw xErr("INVALID_RANGE", "That letter-spacing is larger than 5em, which is beyond a sensible value.");
    const px = em * size;
    const rows = [12, 14, 16, 18, 24, 32, 48, 64, 96].map((s) => ({
      fontSizePx: s,
      letterSpacingPx: rnd(em * s, 3),
      letterSpacingEm: rnd(em, 4),
    }));
    return {
      answer: `letter-spacing: ${pretty(em)}em`,
      cssEm: `letter-spacing: ${pretty(em)}em;`,
      cssPx: `letter-spacing: ${pretty(px, 3)}px; /* at ${pretty(size)}px */`,
      trackingUnits: rnd(em * 1000, 2),
      figmaPercent: `${pretty(em * 100, 2)}%`,
      em: rnd(em, 5),
      pixelsAtThisSize: rnd(px, 3),
      formula: "1 em = the font size. Tracking units (Adobe, Sketch) are 1/1000 em, so 50 = 0.05em. Figma uses a percent of the font size.",
      advice: "Use em, not px, so spacing scales with the text. Tighten large headings (about -10 to -30) and loosen small capitals (about +50 to +100).",
      bySize: rows,
    };
  },
};
