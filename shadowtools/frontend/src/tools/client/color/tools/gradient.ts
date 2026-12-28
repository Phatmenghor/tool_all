/* Group 4: gradient tools (26 tools). */
import type { Opts } from "../../shared/opts";
import { FileOut, type ReportData } from "../../shared/report";
import { encodePng } from "../../shared/png";
import { generateColor, type Style } from "../core/generate";
import {
  INTERPOLATIONS,
  approxHexStops,
  gradientCss,
  gradientSvg,
  makeGradient,
  parseGradientCss,
  parseStops,
  renderGradient,
  resolveStops,
  reverseGradient,
  sample,
  sampler,
  type Gradient,
  type GradientType,
  type Interpolation,
} from "../core/gradient";
import { swatches } from "../core/kit";
import { fromOklch } from "../core/metrics";
import { alphaOf, bad, convert, formatColor, hexOf, parseColor, round, type Col, type FormatId } from "../core/space";
import {
  boolOpt,
  colorOpt,
  countOpt,
  formatOpt,
  listOpt,
  makeTool,
  modernOpt,
  numOpt,
  precisionOpt,
  randomSource,
  readColor,
  seedOpt,
  sel,
  textOpt,
  textOut,
  type ColorOption,
  type ColorTool,
} from "../core/spec";

const STOPS: ColorOption = { name: "stops", type: "textarea", required: true, rows: 5, default: "#ff512f\n#dd2476" };
const ANGLE = numOpt("angle", 90, -360, 360);
const INTERP = sel("interpolation", INTERPOLATIONS, "srgb");
const FMT = formatOpt("format", "hex", ["name", "css", "hex8"]);
const COMMON: ColorOption[] = [INTERP, FMT, precisionOpt, modernOpt];
const CSS_IN: ColorOption = { name: "gradient", type: "textarea", required: true, rows: 5 };
const POSITIONS = ["center", "top", "bottom", "left", "right", "top left", "top right", "bottom left", "bottom right"];

const fmtOf = (o: Opts) =>
  o.choice(
    "format",
    ["hex", "rgb", "hsl", "hsv", "hwb", "cmyk", "lab", "lch", "oklab", "oklch", "display-p3", "rgba", "hsla"],
    "hex",
  ) as FormatId;
const css = (g: Gradient, o: Opts) => gradientCss(g, fmtOf(o), o.int("precision", 2, 0, 6), o.bool("modernSyntax", false));

/** The standard result of a gradient tool: CSS, the stops, and sampled swatches. `previewCss` is drawn by the screen. */
function gradReport(g: Gradient, o: Opts, extra: ReportData = {}): ReportData {
  const value = css(g, o);
  const samples = sample(g, 9);
  return {
    css: value,
    declaration: `background: ${value};`,
    previewCss: value,
    interpolation: g.interpolation,
    stops: approxHexStops(g),
    swatches: swatches(samples),
    ...extra,
  };
}

const readGradientText = (o: Opts, name = "gradient"): Gradient => {
  const t = (o.str(name, "", true, null, 50_000) ?? "").trim();
  if (/-gradient\s*\(/i.test(t)) return parseGradientCss(t);
  return makeGradient({ stops: parseStops(t) });
};

function typed(
  type: GradientType,
  repeating: boolean,
  extra: ColorOption[],
  build: (o: Opts, stops: ReturnType<typeof parseStops>) => Partial<Gradient>,
  ex: ColorTool["examples"],
): ColorTool {
  return makeTool(
    [STOPS, ...extra, ...COMMON],
    (o) => {
      const stops = parseStops(o.str("stops", "", true) ?? "");
      const g = makeGradient({
        type,
        repeating,
        interpolation: o.choice<Interpolation>("interpolation", INTERPOLATIONS, "srgb"),
        stops,
        ...build(o, stops),
      });
      resolveStops(g.stops);
      return gradReport(g, o, { type: `${repeating ? "repeating " : ""}${type}` });
    },
    ex,
  );
}

/** Repeating gradients: stops without positions are spread over 0..length%. */
const withRepeatLength = (o: Opts, stops: ReturnType<typeof parseStops>) => {
  const len = o.num("repeatLength", 20, 1, 100);
  const out = stops.map((s) => ({ ...s }));
  if (out[0].pos === null) out[0].pos = 0;
  if (out[out.length - 1].pos === null) out[out.length - 1].pos = len;
  return out;
};

const stopsFromColors = (cols: Col[]) =>
  cols.map((color, i) => ({ color, pos: cols.length === 1 ? 0 : round((i / (cols.length - 1)) * 100, 2) }));

const cssGenerator = makeTool(
  [
    sel("type", ["linear", "radial", "conic"], "linear"),
    STOPS,
    ANGLE,
    sel("shape", ["ellipse", "circle"], "ellipse"),
    sel("position", POSITIONS, "center"),
    boolOpt("repeating", false),
    ...COMMON,
  ],
  (o) => {
    const type = o.choice<GradientType>("type", ["linear", "radial", "conic"], "linear");
    const g = makeGradient({
      type,
      repeating: o.bool("repeating", false),
      angle: o.num("angle", 90, -360, 360),
      shape: o.choice("shape", ["ellipse", "circle"], "ellipse"),
      position: o.choice("position", POSITIONS, "center"),
      interpolation: o.choice<Interpolation>("interpolation", INTERPOLATIONS, "srgb"),
      stops: parseStops(o.str("stops", "", true) ?? ""),
    });
    resolveStops(g.stops);
    return gradReport(g, o, { type });
  },
  [
    { type: "linear", stops: "#ff512f\n#dd2476", angle: 135 },
    { type: "conic", stops: "red\nyellow\nlime\ncyan\nblue\nmagenta\nred", angle: 0, interpolation: "oklch" },
  ],
);

const multi = makeTool(
  [listOpt("colors", 6), sel("type", ["linear", "radial", "conic"], "linear"), ANGLE, boolOpt("loop", false), ...COMMON],
  (o) => {
    const cols = (o.str("colors", "", true) ?? "")
      .split(/[\n\r;]+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => parseColor(l, "color"));
    if (cols.length < 2) throw bad("TOO_FEW_COLORS", "Enter at least two colours.");
    if (o.bool("loop", false)) cols.push(cols[0]);
    const g = makeGradient({
      type: o.choice<GradientType>("type", ["linear", "radial", "conic"], "linear"),
      angle: o.num("angle", 90, -360, 360),
      interpolation: o.choice<Interpolation>("interpolation", INTERPOLATIONS, "srgb"),
      stops: stopsFromColors(cols),
    });
    return gradReport(g, o, { colors: cols.length });
  },
  [{ colors: "#12c2e9\n#c471ed\n#f64f59" }, { colors: "#ff0000\n#00ff00\n#0000ff", type: "conic", loop: true, interpolation: "oklch" }],
);

const mesh = makeTool(
  [listOpt("colors", 5), colorOpt("base", "#111827", false), numOpt("spread", 55, 20, 100), seedOpt, ...COMMON.slice(1)],
  (o) => {
    const cols = (o.str("colors", "", true) ?? "")
      .split(/[\n\r;]+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => parseColor(l, "color"));
    if (cols.length < 2 || cols.length > 12) throw bad("TOO_FEW_COLORS", "Enter between 2 and 12 colours.");
    const src = randomSource(o.str("seed", null) ?? "mesh");
    const spread = o.num("spread", 55, 20, 100);
    const base = o.str("base", null) ? readColor(o, "base", "base") : cols[0];
    const f = { precision: o.int("precision", 2, 0, 6), modern: o.bool("modernSyntax", false) };
    const layers = cols.map((c) => {
      const x = Math.round(src.next() * 100);
      const y = Math.round(src.next() * 100);
      const solid = formatColor(c, fmtOf(o), f).text;
      const clear = formatColor({ ...convert("rgb", c), alpha: 0 }, "rgba", f).text;
      return `radial-gradient(at ${x}% ${y}%, ${solid} 0px, ${clear} ${spread}%)`;
    });
    const value = layers.join(",\n  ");
    return {
      css: `background-color: ${formatColor(base, fmtOf(o), f).text};\nbackground-image:\n  ${value};`,
      previewCss: `${layers.join(", ")}`,
      baseColor: hexOf(base),
      layers: layers.length,
      note: "CSS has no true mesh gradient: this stacks radial gradients that fade to transparent, a common approximation.",
      swatches: swatches(cols),
    } satisfies ReportData;
  },
  [
    { colors: "#ff9a9e\n#fad0c4\n#a18cd1\n#fbc2eb", seed: "demo" },
    { colors: "#00c6ff\n#0072ff\n#f093fb", base: "#0b1020", spread: 70, seed: "demo-2" },
  ],
  { status: "approximate", statusNote: "stacked radial gradients imitate a mesh" },
);

function generated(style: Style | "any", type: GradientType = "linear"): ColorTool {
  return makeTool(
    [countOpt(3, 8), sel("type", ["linear", "radial", "conic"], type), ANGLE, seedOpt, ...COMMON],
    (o) => {
      const src = randomSource(o.str("seed", null));
      const cols = Array.from({ length: Math.max(2, o.int("count", 3, 2, 8)) }, () => generateColor(style, src.next));
      const g = makeGradient({
        type: o.choice<GradientType>("type", ["linear", "radial", "conic"], type),
        angle: o.num("angle", 90, -360, 360),
        interpolation: o.choice<Interpolation>("interpolation", INTERPOLATIONS, "srgb"),
        stops: stopsFromColors(cols),
      });
      return gradReport(g, o, { style, seeded: src.seeded });
    },
    [
      { count: 3, seed: "demo", angle: 135 },
      { count: 4, seed: "demo-2", type: "radial", interpolation: "oklab" },
    ],
  );
}

const transparentGrad = makeTool(
  [colorOpt(), sel("fade", ["out", "in", "both"], "out"), ANGLE, ...COMMON],
  (o) => {
    const c = readColor(o);
    const clear = { ...convert("rgb", c), alpha: 0 } as Col;
    const solid = { ...convert("rgb", c), alpha: alphaOf(c) } as Col;
    const fade = o.choice("fade", ["out", "in", "both"], "out");
    const cols = fade === "out" ? [solid, clear] : fade === "in" ? [clear, solid] : [clear, solid, clear];
    const g = makeGradient({
      angle: o.num("angle", 90, -360, 360),
      interpolation: o.choice<Interpolation>("interpolation", INTERPOLATIONS, "srgb"),
      stops: stopsFromColors(cols),
    });
    return gradReport(g, o, { note: "The transparent end keeps the same RGB as the solid end, so there is no grey fringe." });
  },
  [{ color: "#1e90ff" }, { color: "#ff7f50", fade: "both", angle: 180 }],
);

const animated = makeTool(
  [
    STOPS,
    ANGLE,
    numOpt("duration", 8, 1, 120),
    numOpt("size", 400, 150, 1000),
    sel("direction", ["shift", "alternate"], "shift"),
    textOpt("className", "animated-gradient"),
    ...COMMON,
  ],
  (o) => {
    const g = makeGradient({
      angle: o.num("angle", 135, -360, 360),
      interpolation: o.choice<Interpolation>("interpolation", INTERPOLATIONS, "srgb"),
      stops: parseStops(o.str("stops", "", true) ?? ""),
    });
    const cls = (o.str("className", "animated-gradient") ?? "").replace(/[^a-zA-Z0-9_-]/g, "") || "animated-gradient";
    const dur = o.num("duration", 8, 1, 120);
    const size = o.num("size", 400, 150, 1000);
    const alt = o.choice("direction", ["shift", "alternate"], "shift") === "alternate" ? "alternate" : "normal";
    const text = `.${cls} {\n  background: ${css(g, o)};\n  background-size: ${size}% ${size}%;\n  animation: ${cls}-shift ${dur}s ease infinite ${alt};\n}\n\n@keyframes ${cls}-shift {\n  0% { background-position: 0% 50%; }\n  50% { background-position: 100% 50%; }\n  100% { background-position: 0% 50%; }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .${cls} { animation: none; background-size: 100% 100%; }\n}\n`;
    return textOut(text, "animated-gradient.css", "text/css", { duration: `${dur}s`, reducedMotionSafe: true });
  },
  [
    { stops: "#ee7752\n#e73c7e\n#23a6d5\n#23d5ab" },
    { stops: "#12c2e9\n#f64f59", duration: 5, size: 300, direction: "alternate", className: "hero-bg" },
  ],
);

const svgGen = makeTool(
  [STOPS, sel("type", ["linear", "radial"], "linear"), ANGLE, numOpt("width", 800, 1, 4000), numOpt("height", 400, 1, 4000), ...COMMON],
  (o) => {
    const g = makeGradient({
      type: o.choice<GradientType>("type", ["linear", "radial"], "linear"),
      angle: o.num("angle", 90, -360, 360),
      interpolation: o.choice<Interpolation>("interpolation", INTERPOLATIONS, "srgb"),
      stops: parseStops(o.str("stops", "", true) ?? ""),
    });
    const svg = gradientSvg(g, o.int("width", 800, 1, 4000), o.int("height", 400, 1, 4000));
    return textOut(svg, "gradient.svg", "image/svg+xml", {
      interpolation: g.interpolation,
      note: g.interpolation === "srgb" ? "native SVG stops" : "approximated with 17 sRGB stops",
    });
  },
  [{ stops: "#ff512f\n#dd2476" }, { stops: "#12c2e9\n#c471ed\n#f64f59", type: "radial", interpolation: "oklch", width: 400, height: 400 }],
);

const hex6 = (c: Col) => hexOf(c);
const tailwind = makeTool(
  [STOPS, ANGLE, ...COMMON.slice(1)],
  (o) => {
    const stops = parseStops(o.str("stops", "", true) ?? "");
    const g = makeGradient({ angle: o.num("angle", 90, -360, 360), stops });
    const r = resolveStops(stops);
    const dir: Record<number, string> = { 0: "t", 45: "tr", 90: "r", 135: "br", 180: "b", 225: "bl", 270: "l", 315: "tl" };
    const a = ((Math.round(g.angle) % 360) + 360) % 360;
    const lines: string[] = [];
    if (dir[a] && stops.length <= 3 && stops.every((s) => s.pos === null)) {
      const [f, v, t] = stops.length === 3 ? [stops[0], stops[1], stops[2]] : [stops[0], null, stops[1]];
      lines.push(`bg-gradient-to-${dir[a]} from-[${hex6(f.color)}]${v ? ` via-[${hex6(v.color)}]` : ""} to-[${hex6(t.color)}]`);
      lines.push(`bg-linear-${a} from-[${hex6(f.color)}]${v ? ` via-[${hex6(v.color)}]` : ""} to-[${hex6(t.color)}]`);
    }
    const arbitrary = `bg-[linear-gradient(${round(g.angle, 2)}deg,${r.map((s) => `${hex6(s.color)}_${round(s.pos, 2)}%`).join(",")})]`;
    lines.push(arbitrary);
    return {
      classes: lines,
      note: "bg-gradient-to-* is Tailwind v3; bg-linear-* is Tailwind v4; the arbitrary value works in both.",
      previewCss: css(g, o),
      css: css(g, o),
      swatches: swatches(sample(g, 7)),
    };
  },
  [
    { stops: "#ff512f\n#dd2476", angle: 90 },
    { stops: "#12c2e9\n#c471ed\n#f64f59", angle: 135 },
  ],
);

const editor = makeTool(
  [CSS_IN, boolOpt("sortStops", false), boolOpt("evenSpacing", false), textOpt("setAngle", ""), boolOpt("reverse", false), ...COMMON],
  (o) => {
    let g = readGradientText(o);
    if (o.bool("sortStops", false)) g = { ...g, stops: [...g.stops].sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0)) };
    if (o.bool("evenSpacing", false))
      g = { ...g, stops: g.stops.map((s, i) => ({ color: s.color, pos: round((i / (g.stops.length - 1)) * 100, 2) })) };
    if (o.bool("reverse", false)) g = reverseGradient(g);
    const ang = o.str("setAngle", null);
    if (ang !== null && Number.isFinite(Number(ang)) && g.type !== "radial") g = { ...g, angle: Number(ang) };
    g = {
      ...g,
      interpolation:
        o.choice<Interpolation>("interpolation", INTERPOLATIONS, g.interpolation) === "srgb"
          ? g.interpolation
          : o.choice<Interpolation>("interpolation", INTERPOLATIONS, "srgb"),
    };
    return gradReport(g, o);
  },
  [
    { gradient: "linear-gradient(90deg, #ff512f 0%, #dd2476 100%)", evenSpacing: true },
    { gradient: "linear-gradient(to right, red 70%, blue 10%, lime)", sortStops: true, setAngle: 45 },
  ],
);

const reverser = makeTool(
  [CSS_IN, ...COMMON],
  (o) => gradReport(reverseGradient(readGradientText(o)), o, { note: "Stop order and positions are mirrored; the angle is unchanged." }),
  [{ gradient: "linear-gradient(90deg, #ff512f 0%, #dd2476 100%)" }, { gradient: "radial-gradient(circle, red 10%, yellow 40%, blue)" }],
);

const angleCalc = makeTool(
  [
    sel("mode", ["keyword", "points", "angle"], "keyword"),
    textOpt("keyword", "to top right"),
    numOpt("width", 400, 1, 10000),
    numOpt("height", 200, 1, 10000),
    numOpt("x1", 0, -10000, 10000),
    numOpt("y1", 0, -10000, 10000),
    numOpt("x2", 100, -10000, 10000),
    numOpt("y2", 100, -10000, 10000),
    numOpt("angle", 45, -360, 360),
  ],
  (o) => {
    const w = o.num("width", 400, 1, 10000);
    const h = o.num("height", 200, 1, 10000);
    const mode = o.choice("mode", ["keyword", "points", "angle"], "keyword");
    let a: number;
    if (mode === "keyword") {
      const k = (o.str("keyword", "to top right") ?? "")
        .toLowerCase()
        .replace(/^to\s+/, "")
        .trim();
      const t = (Math.atan2(h, w) * 180) / Math.PI;
      const table: Record<string, number> = {
        top: 0,
        right: 90,
        bottom: 180,
        left: 270,
        "top right": t,
        "right top": t,
        "bottom right": 180 - t,
        "right bottom": 180 - t,
        "bottom left": 180 + t,
        "left bottom": 180 + t,
        "top left": 360 - t,
        "left top": 360 - t,
      };
      if (!(k in table)) throw bad("INVALID_OPTION", 'Use a CSS direction such as "to top", "to bottom right" or "to left".');
      a = table[k];
    } else if (mode === "points") {
      const dx = o.num("x2", 100) - o.num("x1", 0);
      const dy = o.num("y2", 100) - o.num("y1", 0);
      if (dx === 0 && dy === 0) throw bad("INVALID_OPTION", "The two points are identical.");
      a = ((((Math.atan2(dx, -dy) * 180) / Math.PI) % 360) + 360) % 360;
    } else a = ((o.num("angle", 45) % 360) + 360) % 360;
    const rad = (a * Math.PI) / 180;
    const len = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad));
    const hx = (Math.sin(rad) * len) / 2;
    const hy = (-Math.cos(rad) * len) / 2;
    return {
      angleDegrees: round(a, 3),
      cssValue: `${round(a, 2)}deg`,
      gradientLinePx: round(len, 2),
      svgCoordinatesObjectBoundingBox: {
        x1: round(0.5 - hx / w, 4),
        y1: round(0.5 - hy / h, 4),
        x2: round(0.5 + hx / w, 4),
        y2: round(0.5 + hy / h, 4),
      },
      note: "0deg points up and angles grow clockwise (CSS). Corner keywords use the CSS magic-corners rule.",
    } satisfies ReportData;
  },
  [
    { mode: "keyword", keyword: "to top right", width: 400, height: 200 },
    { mode: "points", x1: 0, y1: 0, x2: 100, y2: 50, width: 400, height: 200 },
  ],
);

const stopGen = makeTool(
  [
    colorOpt("from", "#ff512f"),
    colorOpt("to", "#dd2476"),
    numOpt("count", 5, 2, 100),
    sel("easing", ["linear", "ease-in", "ease-out", "ease-in-out"], "linear"),
    ...COMMON,
  ],
  (o) => {
    const a = readColor(o, "from", "from");
    const b = readColor(o, "to", "to");
    const n = o.int("count", 5, 2, 100);
    const E: Record<string, (t: number) => number> = {
      linear: (t) => t,
      "ease-in": (t) => t * t,
      "ease-out": (t) => 1 - (1 - t) ** 2,
      "ease-in-out": (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
    };
    const ease = E[o.choice("easing", Object.keys(E), "linear")];
    const g = makeGradient({
      interpolation: o.choice<Interpolation>("interpolation", INTERPOLATIONS, "srgb"),
      stops: [
        { color: a, pos: 0 },
        { color: b, pos: 100 },
      ],
    });
    const f = sampler(g);
    const cols = Array.from({ length: n }, (_, i) => f(ease(i / (n - 1)) * 100));
    const stops = cols.map((c, i) => ({ color: c, pos: round((i / (n - 1)) * 100, 2) }));
    return gradReport({ ...g, stops }, o, { stopList: stops.map((s) => stopLine(s, o)) });
  },
  [
    { from: "#ff512f", to: "#dd2476" },
    { from: "#0d0887", to: "#f0f921", count: 9, easing: "ease-in", interpolation: "oklab" },
  ],
);
const stopLine = (s: { color: Col; pos: number }, o: Opts) => `${formatColor(s.color, fmtOf(o)).text} ${s.pos}%`;

const extractor = makeTool(
  [CSS_IN],
  (o) => {
    const g = readGradientText(o);
    const r = resolveStops(g.stops);
    return {
      type: `${g.repeating ? "repeating " : ""}${g.type}`,
      angleDegrees: g.type === "radial" ? null : g.angle,
      interpolation: g.interpolation,
      stops: r.map((s) => ({
        hex: hexOf(s.color, "map", alphaOf(s.color) < 1),
        rgb: formatColor(s.color, "rgba").text,
        position: round(s.pos, 2),
      })),
      swatches: swatches(
        r.map((s) => s.color),
        r.map((s) => `${round(s.pos, 1)}%`),
      ),
      previewCss: gradientCss(g),
    } satisfies ReportData;
  },
  [
    { gradient: "linear-gradient(135deg, #ff512f 0%, rgb(221 36 118) 60%, hsl(210 100% 56%))" },
    { gradient: "conic-gradient(from 90deg at 50% 50%, red, yellow 40%, lime)" },
  ],
);

const interpTool = makeTool(
  [CSS_IN, textOpt("positions", "0, 25, 50, 75, 100", true), ...COMMON],
  (o) => {
    const g = readGradientText(o);
    const space = o.str("interpolation", null);
    const g2 = space && space !== "srgb" ? { ...g, interpolation: space as Interpolation } : g;
    const f = sampler(g2);
    const pos = (o.str("positions", "0,50,100") ?? "")
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map((v) => Number(v.replace("%", "")));
    if (!pos.length || pos.length > 500 || pos.some((p) => !Number.isFinite(p)))
      throw bad("INVALID_OPTION", "positions must be 1-500 numbers (percent).");
    const cols = pos.map((p) => f(p));
    return {
      interpolation: g2.interpolation,
      samples: pos.map((p, i) => ({
        position: p,
        value: formatColor(cols[i], fmtOf(o), { precision: o.int("precision", 2, 0, 6) }).text,
        hex: hexOf(cols[i], "map", true),
      })),
      swatches: swatches(
        cols,
        pos.map((p) => `${p}%`),
      ),
    };
  },
  [
    { gradient: "linear-gradient(#ff0000, #0000ff)", positions: "0, 50, 100" },
    { gradient: "linear-gradient(#ff0000, #0000ff)", positions: "10, 30, 70", interpolation: "oklch" },
  ],
);

const toCss = makeTool(
  [CSS_IN, boolOpt("fallbackColor", true), textOpt("variableName", "--gradient"), ...COMMON],
  (o) => {
    const g = readGradientText(o);
    const value = css(g, o);
    const name = (o.str("variableName", "--gradient") ?? "").replace(/[^a-zA-Z0-9_-]/g, "") || "--gradient";
    const lines = [
      o.bool("fallbackColor", true) ? `background-color: ${hexOf(resolveStops(g.stops)[0].color)};` : "",
      `background-image: ${value};`,
      `${name.startsWith("--") ? name : `--${name}`}: ${value};`,
    ].filter(Boolean);
    return textOut(lines.join("\n") + "\n", "gradient.css", "text/css", { type: g.type, stops: g.stops.length });
  },
  [
    { gradient: "#ff512f\n#dd2476" },
    { gradient: "radial-gradient(circle at top left, red, blue)", fallbackColor: false, variableName: "--hero", interpolation: "oklab" },
  ],
);

const toSvg = makeTool(
  [CSS_IN, numOpt("width", 800, 1, 4000), numOpt("height", 400, 1, 4000)],
  (o) => {
    const g = readGradientText(o);
    return textOut(gradientSvg(g, o.int("width", 800, 1, 4000), o.int("height", 400, 1, 4000)), "gradient.svg", "image/svg+xml", {
      type: g.type,
      interpolation: g.interpolation,
    });
  },
  [
    { gradient: "linear-gradient(90deg, #ff512f, #dd2476)" },
    { gradient: "radial-gradient(circle, #fff, #1e90ff 70%)", width: 300, height: 300 },
  ],
);

const toImage = makeTool(
  [CSS_IN, numOpt("width", 800, 1, 4096), numOpt("height", 400, 1, 4096)],
  (o) => {
    const g = readGradientText(o);
    const w = o.int("width", 800, 1, 4096);
    const h = o.int("height", 400, 1, 4096);
    const px = renderGradient(g, w, h);
    return new FileOut(new Blob([Uint8Array.from(encodePng(w, h, px))], { type: "image/png" }), "gradient.png", {
      width: w,
      height: h,
      type: g.type,
      interpolation: g.interpolation,
      rendering: "per-pixel, local (no upload)",
    });
  },
  [
    { gradient: "linear-gradient(90deg, #ff512f, #dd2476)", width: 64, height: 32 },
    { gradient: "conic-gradient(from 0deg, red, yellow, lime, cyan, blue, magenta, red)", width: 64, height: 64 },
  ],
);

const preview = makeTool(
  [CSS_IN, numOpt("samples", 9, 2, 64), ...COMMON.slice(1)],
  (o) => {
    const g = readGradientText(o);
    return gradReport({ ...g }, o, { samples: o.int("samples", 9, 2, 64), swatches: swatches(sample(g, o.int("samples", 9, 2, 64))) });
  },
  [
    { gradient: "linear-gradient(135deg, #ff512f, #dd2476)" },
    { gradient: "repeating-linear-gradient(45deg, #000 0 10%, #fff 10% 20%)", samples: 20 },
  ],
);

export const gradientTools: Record<string, ColorTool> = {
  "css-gradient-generator": cssGenerator,
  "linear-gradient-generator": typed("linear", false, [ANGLE], (o) => ({ angle: o.num("angle", 90, -360, 360) }), [
    { stops: "#ff512f\n#dd2476", angle: 135 },
    { stops: "#12c2e9 0%\n#c471ed 50%\n#f64f59 100%", angle: 45, interpolation: "oklab" },
  ]),
  "radial-gradient-generator": typed(
    "radial",
    false,
    [sel("shape", ["ellipse", "circle"], "ellipse"), sel("position", POSITIONS, "center")],
    (o) => ({ shape: o.choice("shape", ["ellipse", "circle"], "ellipse"), position: o.choice("position", POSITIONS, "center") }),
    [
      { stops: "#fff\n#1e90ff", shape: "circle" },
      { stops: "#fff 0%\n#1e90ff 60%\n#0b1020", position: "top left" },
    ],
  ),
  "conic-gradient-generator": typed(
    "conic",
    false,
    [ANGLE, sel("position", POSITIONS, "center")],
    (o) => ({ angle: o.num("angle", 0, -360, 360), position: o.choice("position", POSITIONS, "center") }),
    [
      { stops: "red\nyellow\nlime\ncyan\nblue\nmagenta\nred", angle: 0 },
      { stops: "#1e90ff\n#fff", angle: 90, position: "top right" },
    ],
  ),
  "repeating-linear-gradient-generator": typed(
    "linear",
    true,
    [ANGLE, numOpt("repeatLength", 20, 1, 100)],
    (o, s) => ({ angle: o.num("angle", 45, -360, 360), stops: withRepeatLength(o, s) }),
    [
      { stops: "#000\n#fff", angle: 45, repeatLength: 10 },
      { stops: "#1e90ff\n#fff", angle: 90, repeatLength: 25, interpolation: "oklab" },
    ],
  ),
  "repeating-radial-gradient-generator": typed(
    "radial",
    true,
    [sel("shape", ["ellipse", "circle"], "ellipse"), numOpt("repeatLength", 20, 1, 100)],
    (o, s) => ({ shape: o.choice("shape", ["ellipse", "circle"], "ellipse"), stops: withRepeatLength(o, s) }),
    [
      { stops: "#000\n#fff", shape: "circle", repeatLength: 10 },
      { stops: "#ff512f\n#dd2476", repeatLength: 30 },
    ],
  ),
  "repeating-conic-gradient-generator": typed(
    "conic",
    true,
    [ANGLE, numOpt("repeatLength", 25, 1, 100)],
    (o, s) => ({ angle: o.num("angle", 0, -360, 360), stops: withRepeatLength(o, s) }),
    [
      { stops: "#000\n#fff", repeatLength: 10 },
      { stops: "#1e90ff\n#fff", angle: 45, repeatLength: 25 },
    ],
  ),
  "mesh-gradient-generator": mesh,
  "multi-color-gradient-generator": multi,
  "random-gradient-generator": generated("any"),
  "pastel-gradient-generator": generated("pastel"),
  "neon-gradient-generator": generated("neon"),
  "transparent-gradient-generator": transparentGrad,
  "animated-gradient-generator": animated,
  "svg-gradient-generator": svgGen,
  "tailwind-css-gradient-generator": tailwind,
  "gradient-editor": editor,
  "gradient-reverser": reverser,
  "gradient-angle-calculator": angleCalc,
  "gradient-color-stop-generator": stopGen,
  "gradient-color-extractor": extractor,
  "gradient-interpolation-tool": interpTool,
  "gradient-to-css-converter": toCss,
  "gradient-to-svg-converter": toSvg,
  "gradient-to-image-converter": toImage,
  "gradient-preview-tool": preview,
};
void fromOklch;
void INTERPOLATIONS;
