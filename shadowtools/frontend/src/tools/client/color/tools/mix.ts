/* Group 5: mixing and adjustment (31 tools) plus the legacy tints-and-shades-generator. */
import type { Opts } from "../../shared/opts";
import type { ReportData } from "../../shared/report";
import { BLACK, WHITE, swatches } from "../core/kit";
import {
  BLEND_MODES,
  MIX_SPACES,
  blend,
  flatten,
  fromOklch,
  interpolateIn,
  kelvinToRgb,
  oklchOf,
  steps,
  type BlendMode,
  type MixSpace,
} from "../core/metrics";
import { mix } from "../core/palette";
import {
  alphaOf,
  bad,
  channel,
  clamp,
  convert,
  formatColor,
  fromBytes,
  hexOf,
  parseColor,
  rgbToCmyk,
  round,
  toSrgb,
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
  numOpt,
  precisionOpt,
  readColor,
  readColorList,
  sel,
  upperOpt,
  type ColorOption,
  type ColorTool,
} from "../core/spec";

const SPACE = sel("space", MIX_SPACES, "oklab");
const FMT: ColorOption[] = [formatOpt("format", "hex"), precisionOpt, upperOpt];
const fmtOf = (o: Opts) =>
  o.choice(
    "format",
    ["hex", "rgb", "hsl", "hsv", "hwb", "cmyk", "lab", "lch", "oklab", "oklch", "display-p3", "hex8", "rgba", "hsla"],
    "hex",
  ) as FormatId;
const show = (c: Col, o: Opts) => formatColor(c, fmtOf(o), formatOptions(o)).text;

const listResult = (inputs: Col[], outs: Col[], o: Opts, extra: ReportData = {}): ReportData => ({
  ...extra,
  results: inputs.map((c, i) => ({
    input: hexOf(c, "map", alphaOf(c) < 1),
    output: show(outs[i], o),
    hex: hexOf(outs[i], "map", alphaOf(outs[i]) < 1),
  })),
  swatches: swatches(
    outs,
    outs.map((_, i) => String(i + 1)),
  ),
});

const ADJ_EX = [
  { colors: "#1e90ff\n#ff7f50", amount: 20 },
  { colors: "rebeccapurple", amount: -35, precision: 3 },
] as const;

function adjuster(
  amountDef: number,
  min: number,
  max: number,
  fn: (c: Col, amount: number, o: Opts) => Col,
  extra: ColorOption[] = [],
  examples: ColorTool["examples"] = ADJ_EX,
  meta?: Partial<Pick<ColorTool, "status" | "statusNote">>,
): ColorTool {
  return makeTool(
    [listOpt("colors", 4), numOpt("amount", amountDef, min, max), ...extra, ...FMT],
    (o) => {
      const { colors } = readColorList(o, "colors", 1, 500);
      const amount = o.num("amount", amountDef, min, max);
      return listResult(
        colors,
        colors.map((c) => fn(c, amount, o)),
        o,
        { amount },
      );
    },
    examples,
    meta,
  );
}

const oklchShift = (c: Col, dl: number, dc: number, dh: number) => {
  const k = oklchOf(c);
  return fromOklch(clamp(k.l + dl, 0, 1), Math.max(0, k.c * dc), (k.h + dh + 360) % 360, alphaOf(c));
};
const hslShift = (c: Col, dl: number, ds: number, dh: number) => {
  const h = convert("hsl", c);
  return {
    mode: "hsl",
    h: (channel(h, "h") + dh + 360) % 360,
    s: clamp(channel(h, "s") * ds),
    l: clamp(channel(h, "l") + dl),
    alpha: alphaOf(c),
  } as Col;
};
const SPACE2 = sel("space", ["oklch", "hsl"], "oklch");

// ----------------------------------------------------------------------------------------------------------------- mixers

const mixer = makeTool(
  [colorOpt("colorA", "#ff0000"), colorOpt("colorB", "#0000ff"), numOpt("ratio", 50, 0, 100), SPACE, ...FMT],
  (o) => {
    const a = readColor(o, "colorA", "colorA");
    const b = readColor(o, "colorB", "colorB");
    const t = o.num("ratio", 50, 0, 100) / 100;
    const space = o.choice<MixSpace>("space", MIX_SPACES, "oklab");
    const r = mix(a, b, t, space);
    return {
      result: show(r, o),
      hex: hexOf(r),
      mixSpace: space,
      ratioPercentOfB: t * 100,
      swatches: swatches([a, r, b], ["A", "mix", "B"]),
    };
  },
  [
    { colorA: "#ff0000", colorB: "#0000ff" },
    { colorA: "#ffff00", colorB: "#0000ff", ratio: 30, space: "lrgb" },
  ],
);

const WEIGHTED = /^(.*?)(?:\s*[:@]\s*(\d+(?:\.\d+)?)\s*%?)?$/;
const multi = makeTool(
  [{ name: "colors", type: "textarea", required: true, rows: 6 }, SPACE, ...FMT],
  (o) => {
    const lines = (o.str("colors", "", true) ?? "")
      .split(/[\n\r;]+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2 || lines.length > 100)
      throw bad("TOO_FEW_COLORS", "Enter between 2 and 100 colours, one per line (optional weight after a colon, e.g. #f00: 3).");
    const parts = lines.map((l) => {
      const m = WEIGHTED.exec(l) ?? [];
      const c = parseColor(m[1], "color");
      return { c, w: m[2] ? Number(m[2]) : 1 };
    });
    const total = parts.reduce((s, p) => s + p.w, 0);
    if (!(total > 0)) throw bad("INVALID_OPTION", "Weights must add up to more than zero.");
    const space = o.choice<MixSpace>("space", MIX_SPACES, "oklab");
    // Weighted average by repeated pairwise interpolation (running weighted mean) in the chosen space.
    let acc = parts[0].c;
    let w = parts[0].w;
    for (const p of parts.slice(1)) {
      acc = interpolateIn([acc, p.c], space, p.w / (w + p.w));
      w += p.w;
    }
    return {
      result: show(acc, o),
      hex: hexOf(acc),
      mixSpace: space,
      inputs: parts.length,
      swatches: swatches([...parts.map((p) => p.c), acc], [...parts.map((p) => `w${p.w}`), "mix"]),
    };
  },
  [{ colors: "#ff0000\n#00ff00\n#0000ff" }, { colors: "#ff0000: 3\n#ffffff: 1", space: "oklch" }],
);

const rgbMixer = makeTool(
  [colorOpt("colorA", "#ff0000"), colorOpt("colorB", "#00ff00"), numOpt("ratio", 50, 0, 100), ...FMT],
  (o) => {
    const a = readColor(o, "colorA", "colorA");
    const b = readColor(o, "colorB", "colorB");
    const t = o.num("ratio", 50, 0, 100) / 100;
    const gamma = mix(a, b, t, "rgb");
    const lin = mix(a, b, t, "lrgb");
    return {
      gammaEncodedSrgb: { result: show(gamma, o), note: "Average of the stored sRGB values (what most design tools do)." },
      linearLight: { result: show(lin, o), note: "Average of light intensities (physically closer to mixing light)." },
      swatches: swatches([a, gamma, lin, b], ["A", "sRGB mix", "linear mix", "B"]),
    };
  },
  [
    { colorA: "#ff0000", colorB: "#00ff00" },
    { colorA: "#102030", colorB: "#f0e0d0", ratio: 25 },
  ],
);

const cmykMixer = makeTool(
  [colorOpt("colorA", "#00aeef"), colorOpt("colorB", "#ffed00"), numOpt("ratio", 50, 0, 100), ...FMT],
  (o) => {
    const a = toSrgb(readColor(o, "colorA", "colorA"));
    const b = toSrgb(readColor(o, "colorB", "colorB"));
    const t = o.num("ratio", 50, 0, 100) / 100;
    const ca = rgbToCmyk(a.r, a.g, a.b);
    const cb = rgbToCmyk(b.r, b.g, b.b);
    const m = ca.map((v, i) => v * (1 - t) + cb[i] * t);
    const k = m[3];
    const res: Col = { mode: "rgb", r: (1 - m[0]) * (1 - k), g: (1 - m[1]) * (1 - k), b: (1 - m[2]) * (1 - k) };
    return {
      result: show(res, o),
      cmyk: m.map((v) => round(v * 100, 2)),
      note: "Averages naive device CMYK ink values. Real inks mix subtractively on paper and depend on the ICC profile, so this is an approximation.",
      swatches: swatches(
        [parseColor(hexOf({ mode: "rgb", r: a.r, g: a.g, b: a.b })), res, parseColor(hexOf({ mode: "rgb", r: b.r, g: b.g, b: b.b }))],
        ["A", "mix", "B"],
      ),
    };
  },
  [
    { colorA: "#00aeef", colorB: "#ffed00" },
    { colorA: "#ec008c", colorB: "#00aeef", ratio: 70 },
  ],
  { status: "approximate", statusNote: "naive device CMYK without an ICC profile" },
);

const blender = makeTool(
  [
    colorOpt("source", "#ff7f50"),
    colorOpt("backdrop", "#1e90ff"),
    sel("mode", BLEND_MODES, "multiply"),
    numOpt("opacity", 100, 0, 100),
    ...FMT,
  ],
  (o) => {
    const src = readColor(o, "source", "source");
    const bd = readColor(o, "backdrop", "backdrop");
    const op = o.num("opacity", 100, 0, 100) / 100;
    const s2: Col = { ...convert("rgb", src), alpha: alphaOf(src) * op };
    const mode = o.choice<BlendMode>("mode", BLEND_MODES, "multiply");
    const r = blend(s2, bd, mode);
    return {
      result: show(r, o),
      mode,
      opacityPercent: op * 100,
      spec: "W3C Compositing and Blending Level 1 (gamma-encoded sRGB)",
      swatches: swatches([src, bd, r], ["source", "backdrop", "result"]),
    };
  },
  [
    { source: "#ff7f50", backdrop: "#1e90ff", mode: "multiply" },
    { source: "#ff7f50", backdrop: "#1e90ff", mode: "soft-light", opacity: 60 },
  ],
);

const interp = makeTool(
  [listOpt("colors", 4), numOpt("steps", 9, 2, 200), SPACE, ...FMT],
  (o) => {
    const { colors } = readColorList(o, "colors", 2, 50);
    const n = o.int("steps", 9, 2, 200);
    const out = steps(colors, o.choice<MixSpace>("space", MIX_SPACES, "oklab"), n);
    return { space: o.choice("space", MIX_SPACES, "oklab"), steps: n, values: out.map((c) => show(c, o)), swatches: swatches(out) };
  },
  [
    { colors: "#ff0000\n#0000ff", steps: 5 },
    { colors: "#ff0000\n#ffff00\n#00ff00", steps: 11, space: "oklch" },
  ],
);

function ramp(kind: "shade" | "tint" | "tone") {
  return makeTool(
    [colorOpt(), numOpt("steps", 9, 2, 50), numOpt("maxPercent", 90, 5, 100), SPACE, ...FMT],
    (o) => {
      const c = readColor(o);
      const n = o.int("steps", 9, 2, 50);
      const max = o.num("maxPercent", 90, 5, 100) / 100;
      const space = o.choice<MixSpace>("space", MIX_SPACES, "oklab");
      const target = kind === "tint" ? WHITE : kind === "shade" ? BLACK : parseColor("#808080");
      const out = Array.from({ length: n }, (_, i) => mix(c, target, (max * (i + 1)) / n, space));
      return {
        kind,
        base: hexOf(c),
        values: out.map((x) => show(x, o)),
        swatches: swatches([c, ...out], ["base", ...out.map((_, i) => `${Math.round(((i + 1) * max * 100) / n)}%`)]),
      };
    },
    [
      { color: "#1e90ff", steps: 5 },
      { color: "#e4572e", steps: 9, maxPercent: 70, space: "lrgb" },
    ],
  );
}

const scaleGen = makeTool(
  [colorOpt("from", "#1e1b4b"), colorOpt("to", "#eef2ff"), numOpt("steps", 11, 2, 50), boolOpt("keepChroma", true), ...FMT],
  (o) => {
    const a = oklchOf(readColor(o, "from", "from"));
    const b = oklchOf(readColor(o, "to", "to"));
    const n = o.int("steps", 11, 2, 50);
    const keep = o.bool("keepChroma", true);
    const out = Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      return fromOklch(
        a.l + (b.l - a.l) * t,
        keep ? Math.max(a.c, b.c) * (1 - Math.abs(2 * t - 1) * 0.4) : a.c + (b.c - a.c) * t,
        a.h + (((((b.h - a.h) % 360) + 540) % 360) - 180) * t,
      );
    });
    return { method: "Equal OKLCH lightness steps between the two ends", values: out.map((x) => show(x, o)), swatches: swatches(out) };
  },
  [
    { from: "#1e1b4b", to: "#eef2ff" },
    { from: "#7f1d1d", to: "#fef2f2", steps: 7, keepChroma: false },
  ],
);

const EASINGS: Record<string, (t: number) => number> = {
  linear: (t) => t,
  "ease-in": (t) => t * t,
  "ease-out": (t) => 1 - (1 - t) * (1 - t),
  "ease-in-out": (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
};
const rampGen = makeTool(
  [listOpt("colors", 4), numOpt("steps", 12, 2, 200), sel("easing", Object.keys(EASINGS), "linear"), SPACE, ...FMT],
  (o) => {
    const { colors } = readColorList(o, "colors", 2, 20);
    const n = o.int("steps", 12, 2, 200);
    const ease = EASINGS[o.choice("easing", Object.keys(EASINGS), "linear")];
    const space = o.choice<MixSpace>("space", MIX_SPACES, "oklab");
    const out = Array.from({ length: n }, (_, i) => interpolateIn(colors, space, ease(i / (n - 1))));
    return { easing: o.choice("easing", Object.keys(EASINGS), "linear"), values: out.map((c) => show(c, o)), swatches: swatches(out) };
  },
  [
    { colors: "#0d0887\n#cc4778\n#f0f921", steps: 8 },
    { colors: "#000\n#fff", steps: 10, easing: "ease-in" },
  ],
);

// ----------------------------------------------------------------------------------------------------------------- finders and misc

const complementary = makeTool(
  [colorOpt(), sel("space", ["hsl", "oklch"], "oklch"), ...FMT],
  (o) => {
    const c = readColor(o);
    const space = o.choice("space", ["hsl", "oklch"], "oklch");
    const k = convert(space, c);
    const comp = { ...k, h: (channel(k, "h") + 180) % 360 } as Col;
    return { complement: show(comp, o), hex: hexOf(comp), hueSpace: space, swatches: swatches([c, comp], ["color", "complement"]) };
  },
  [{ color: "#1e90ff" }, { color: "#e4572e", space: "hsl" }],
);

const opposite = makeTool(
  [colorOpt(), ...FMT],
  (o) => {
    const c = readColor(o);
    const s = toSrgb(c);
    const inv: Col = { mode: "rgb", r: 1 - s.r, g: 1 - s.g, b: 1 - s.b };
    const lab = convert("oklab", c);
    const visual = { mode: "oklab", l: 1 - channel(lab, "l"), a: -channel(lab, "a"), b: -channel(lab, "b") } as Col;
    const k = convert("oklch", c);
    const wheel = { ...k, h: (channel(k, "h") + 180) % 360 } as Col;
    return {
      rgbInverse: show(inv, o),
      oklabOpposite: show(visual, o),
      hueOpposite: show(wheel, o),
      note: "RGB inverse flips each channel; OKLab opposite flips lightness and both colour axes; hue opposite only rotates the hue by 180 degrees.",
      swatches: swatches([c, inv, visual, wheel], ["color", "RGB inverse", "OKLab opposite", "hue opposite"]),
    };
  },
  [{ color: "#1e90ff" }, { color: "#336699", format: "rgb" }],
);

const grayscale = makeTool(
  [listOpt("colors", 4), sel("method", ["luminance", "rec601", "average", "oklab", "lightness"], "luminance"), ...FMT],
  (o) => {
    const { colors } = readColorList(o, "colors", 1, 500);
    const method = o.choice("method", ["luminance", "rec601", "average", "oklab", "lightness"], "luminance");
    const grey = (c: Col): Col => {
      const s = toSrgb(c);
      const lin = convert("lrgb", { mode: "rgb", r: s.r, g: s.g, b: s.b });
      let v: number;
      if (method === "luminance") {
        const y = 0.2126729 * channel(lin, "r") + 0.7151522 * channel(lin, "g") + 0.072175 * channel(lin, "b");
        return { ...convert("rgb", { mode: "lrgb", r: y, g: y, b: y }), alpha: s.a };
      }
      if (method === "rec601") v = 0.299 * s.r + 0.587 * s.g + 0.114 * s.b;
      else if (method === "average") v = (s.r + s.g + s.b) / 3;
      else if (method === "lightness") v = (Math.max(s.r, s.g, s.b) + Math.min(s.r, s.g, s.b)) / 2;
      else return { ...convert("rgb", { mode: "oklab", l: channel(convert("oklab", c), "l"), a: 0, b: 0 }), alpha: s.a };
      return { mode: "rgb", r: v, g: v, b: v, alpha: s.a };
    };
    return listResult(colors, colors.map(grey), o, { method });
  },
  [{ colors: "#1e90ff\n#ff7f50" }, { colors: "#1e90ff", method: "rec601", format: "rgb" }],
);

const transparent = makeTool(
  [colorOpt(), numOpt("alpha", 50, 0, 100), listOpt("alphas", 3, false), ...FMT],
  (o) => {
    const c = readColor(o);
    const raw = o.str("alphas", null);
    const list = raw
      ? raw
          .split(/[\s,;]+/)
          .filter(Boolean)
          .map((v) => Number(v.replace("%", "")))
      : [o.num("alpha", 50, 0, 100)];
    if (list.some((v) => !Number.isFinite(v) || v < 0 || v > 100))
      throw bad("INVALID_OPTION", "alphas must be percentages between 0 and 100.");
    const outs = list.map((a) => ({ ...convert("rgb", c), alpha: a / 100 }) as Col);
    return {
      results: list.map((a, i) => ({
        alphaPercent: a,
        hex8: hexOf(outs[i], "map", true),
        rgba: formatColor(outs[i], "rgba").text,
        hsla: formatColor(outs[i], "hsla").text,
        value: show(outs[i], o),
      })),
      swatches: swatches(
        outs,
        list.map((a) => `${a}%`),
      ),
    };
  },
  [
    { color: "#1e90ff", alpha: 50 },
    { color: "#1e90ff", alphas: "10, 25, 50, 75, 90" },
  ],
);

const alphaCalc = makeTool(
  [
    numOpt("value", 50, 0, 255),
    sel("unit", ["percent", "fraction", "byte", "hex-byte"], "percent"),
    textOpt0(),
    colorOpt("background", "#ffffff", false),
    colorOpt("color", "#1e90ff", false),
  ],
  (o) => {
    const unit = o.choice("unit", ["percent", "fraction", "byte", "hex-byte"], "percent");
    const raw = unit === "hex-byte" ? parseInt((o.str("hex", "80", false) ?? "80").replace(/^#?0x/i, ""), 16) : o.num("value", 50, 0, 255);
    const a = unit === "percent" ? raw / 100 : unit === "fraction" ? raw : unit === "byte" || unit === "hex-byte" ? raw / 255 : raw;
    if (!(a >= 0 && a <= 1)) throw bad("INVALID_OPTION", "The alpha value is outside its range (percent 0-100, fraction 0-1, byte 0-255).");
    const out: ReportData = {
      alphaFraction: round(a, 4),
      alphaPercent: round(a * 100, 2),
      alphaByte: Math.round(a * 255),
      alphaHexByte: Math.round(a * 255)
        .toString(16)
        .padStart(2, "0"),
      cssSlash: `/ ${round(a, 3)}`,
    };
    const c = o.str("color", null);
    if (c) {
      const col = readColor(o);
      const bg = readColor(o, "background", "background", "#ffffff");
      const eff = flatten({ ...convert("rgb", col), alpha: a }, bg);
      out.effectiveColorOnBackground = hexOf(eff);
      out.hex8 = hexOf({ ...convert("rgb", col), alpha: a }, "map", true);
      out.swatches = swatches([col, bg, eff], ["color", "background", "visible"]);
    }
    return out;
  },
  [
    { value: 50, unit: "percent" },
    { value: 0.25, unit: "fraction", color: "#1e90ff", background: "#ffffff" },
  ],
);
function textOpt0(): ColorOption {
  return { name: "hex", type: "text", default: "80" };
}

const OPERATORS = ["over", "in", "out", "atop", "xor", "plus"] as const;
const compositing = makeTool(
  [
    colorOpt("foreground", "#ff0000"),
    colorOpt("background", "#0000ff"),
    numOpt("foregroundAlpha", 50, 0, 100),
    numOpt("backgroundAlpha", 100, 0, 100),
    sel("operator", OPERATORS, "over"),
    sel("blendSpace", ["srgb", "linear"], "srgb"),
    ...FMT,
  ],
  (o) => {
    const fg = readColor(o, "foreground", "foreground");
    const bg = readColor(o, "background", "background");
    const aF = o.num("foregroundAlpha", 50, 0, 100) / 100;
    const aB = o.num("backgroundAlpha", 100, 0, 100) / 100;
    const op = o.choice("operator", OPERATORS, "over");
    const space = o.choice("blendSpace", ["srgb", "linear"], "srgb");
    const get = (c: Col) => {
      const s = toSrgb(c);
      const v = space === "linear" ? convert("lrgb", { mode: "rgb", r: s.r, g: s.g, b: s.b }) : { mode: "rgb", r: s.r, g: s.g, b: s.b };
      return [channel(v, "r"), channel(v, "g"), channel(v, "b")];
    };
    const [f, b] = [get(fg), get(bg)];
    const [fa, fb] = { over: [1, 1 - aF], in: [aB, 0], out: [1 - aB, 0], atop: [aB, 1 - aF], xor: [1 - aB, 1 - aF], plus: [1, 1] }[op];
    const aOut = clamp(aF * fa + aB * fb);
    const ch = f.map((v, i) => (aOut === 0 ? 0 : clamp((v * aF * fa + b[i] * aB * fb) / aOut)));
    const res = convert(
      "rgb",
      space === "linear" ? { mode: "lrgb", r: ch[0], g: ch[1], b: ch[2] } : { mode: "rgb", r: ch[0], g: ch[1], b: ch[2] },
    );
    const out = { ...res, alpha: aOut } as Col;
    return {
      operator: op,
      blendSpace: space,
      resultAlpha: round(aOut, 4),
      result: show(out, o),
      hex8: hexOf(out, "map", true),
      formula: "Porter-Duff: Co = (Cs*as*Fa + Cb*ab*Fb) / ao, ao = as*Fa + ab*Fb",
      swatches: swatches([fg, bg, out], ["foreground", "background", "result"]),
    };
  },
  [
    { foreground: "#ff0000", background: "#0000ff", foregroundAlpha: 50 },
    { foreground: "#ff0000", background: "#0000ff", foregroundAlpha: 50, blendSpace: "linear", operator: "over" },
  ],
);

const overlay = makeTool(
  [colorOpt("base", "#ffffff"), colorOpt("overlayColor", "#000000"), numOpt("opacity", 40, 0, 100), colorOpt("target", "", false), ...FMT],
  (o) => {
    const base = readColor(o, "base", "base");
    const ov = readColor(o, "overlayColor", "overlayColor");
    const t = o.num("opacity", 40, 0, 100) / 100;
    const res = flatten({ ...convert("rgb", ov), alpha: t * alphaOf(ov) }, base);
    const out: ReportData = {
      result: show(res, o),
      hex: hexOf(res),
      opacityPercent: t * 100,
      swatches: swatches([base, ov, res], ["base", "overlay", "result"]),
    };
    if (o.str("target", null)) {
      const tg = toSrgb(readColor(o, "target", "target"));
      const b = toSrgb(base);
      const v = toSrgb(ov);
      let num = 0;
      let den = 0;
      for (const k of ["r", "g", "b"] as const) {
        num += (tg[k] - b[k]) * (v[k] - b[k]);
        den += (v[k] - b[k]) ** 2;
      }
      out.opacityNeededForTarget = den ? round(clamp(num / den) * 100, 2) : null;
    }
    return out;
  },
  [
    { base: "#ffffff", overlayColor: "#000000", opacity: 40 },
    { base: "#1e90ff", overlayColor: "#ff0000", opacity: 25, target: "#8f5a7f" },
  ],
);

const modeSim = makeTool(
  [colorOpt("source", "#ff7f50"), colorOpt("backdrop", "#1e90ff"), ...FMT],
  (o) => {
    const src = readColor(o, "source", "source");
    const bd = readColor(o, "backdrop", "backdrop");
    const rows = BLEND_MODES.map((m) => ({ mode: m, result: blend(src, bd, m) }));
    return {
      spec: "W3C Compositing and Blending Level 1 (gamma-encoded sRGB, as browsers render CSS mix-blend-mode)",
      modes: rows.map((r) => ({ mode: r.mode, result: show(r.result, o), hex: hexOf(r.result) })),
      swatches: swatches(
        rows.map((r) => r.result),
        rows.map((r) => r.mode),
      ),
    };
  },
  [
    { source: "#ff7f50", backdrop: "#1e90ff" },
    { source: "rgba(255,255,255,0.5)", backdrop: "#336699", format: "rgb" },
  ],
);

const WB = (k: number) => {
  const s = toSrgb(kelvinToRgb(k));
  const l = convert("lrgb", { mode: "rgb", r: s.r, g: s.g, b: s.b });
  return [channel(l, "r"), channel(l, "g"), channel(l, "b")];
};

const tintsAndShades = makeTool(
  [colorOpt(), numOpt("steps", 5, 1, 50), sel("mode", ["both", "tints", "shades", "tones"], "both"), SPACE, ...FMT],
  (o) => {
    const c = readColor(o);
    const n = o.int("steps", 5, 1, 50);
    const mode = o.choice("mode", ["both", "tints", "shades", "tones"], "both");
    const space = o.choice<MixSpace>("space", MIX_SPACES, "oklab");
    const gen = (target: Col) => Array.from({ length: n }, (_, i) => mix(c, target, (i + 1) / (n + 1), space));
    const tintsOut = mode === "both" || mode === "tints" ? gen(WHITE) : [];
    const shadesOut = mode === "both" || mode === "shades" ? gen(BLACK) : [];
    const tonesOut = mode === "tones" ? gen(parseColor("#808080")) : [];
    const all = [...tintsOut.slice().reverse(), c, ...shadesOut, ...tonesOut];
    return {
      base: hexOf(c),
      tints: tintsOut.map((x) => show(x, o)),
      shades: shadesOut.map((x) => show(x, o)),
      tones: tonesOut.map((x) => show(x, o)),
      swatches: swatches(all),
    };
  },
  [
    { color: "#1e90ff", steps: 4 },
    { color: "#e4572e", steps: 6, mode: "tones", space: "lrgb" },
  ],
);

export const mixTools: Record<string, ColorTool> = {
  "color-mixer": mixer,
  "multi-color-mixer": multi,
  "rgb-color-mixer": rgbMixer,
  "cmyk-color-mixer": cmykMixer,
  "color-blender": blender,
  "color-interpolation-tool": interp,
  "color-shade-generator": ramp("shade"),
  "color-tint-generator": ramp("tint"),
  "color-tone-generator": ramp("tone"),
  "color-scale-generator": scaleGen,
  "color-ramp-generator": rampGen,
  "color-brightness-adjuster": adjuster(20, -100, 100, (c, a) => {
    const s = toSrgb(c);
    const add = (v: number) => clamp(v + a / 100);
    return { mode: "rgb", r: add(s.r), g: add(s.g), b: add(s.b), alpha: s.a };
  }),
  "color-contrast-adjuster": adjuster(30, -100, 100, (c, a) => {
    const s = toSrgb(c);
    const f = 1 + a / 100;
    const k = (v: number) => clamp((v - 0.5) * f + 0.5);
    return { mode: "rgb", r: k(s.r), g: k(s.g), b: k(s.b), alpha: s.a };
  }),
  "color-saturation-adjuster": adjuster(
    25,
    -100,
    200,
    (c, a, o) =>
      o.choice("space", ["oklch", "hsl"], "oklch") === "hsl" ? hslShift(c, 0, 1 + a / 100, 0) : oklchShift(c, 0, 1 + a / 100, 0),
    [SPACE2],
  ),
  "color-hue-adjuster": adjuster(
    30,
    -360,
    360,
    (c, a, o) => (o.choice("space", ["oklch", "hsl"], "oklch") === "hsl" ? hslShift(c, 0, 1, a) : oklchShift(c, 0, 1, a)),
    [SPACE2],
  ),
  "color-lightness-adjuster": adjuster(
    10,
    -100,
    100,
    (c, a, o) => (o.choice("space", ["oklch", "hsl"], "oklch") === "hsl" ? hslShift(c, a / 100, 1, 0) : oklchShift(c, a / 100, 1, 0)),
    [SPACE2],
  ),
  "color-opacity-adjuster": adjuster(
    50,
    0,
    100,
    (c, a, o) =>
      ({ ...convert("rgb", c), alpha: o.choice("mode", ["set", "multiply"], "set") === "set" ? a / 100 : alphaOf(c) * (a / 100) }) as Col,
    [sel("mode", ["set", "multiply"], "set")],
    [
      { colors: "#1e90ff\nrgba(255,0,0,0.5)", amount: 40 },
      { colors: "rgba(255,0,0,0.5)", amount: 50, mode: "multiply" },
    ],
  ),
  "color-temperature-adjuster": adjuster(
    6500,
    1500,
    15000,
    (c, k) => {
      const s = toSrgb(c);
      const lin = convert("lrgb", { mode: "rgb", r: s.r, g: s.g, b: s.b });
      const src = WB(6500);
      const dst = WB(k);
      const g = (key: string, i: number) => clamp(channel(lin, key) * (dst[i] / src[i]));
      return { ...convert("rgb", { mode: "lrgb", r: g("r", 0), g: g("g", 1), b: g("b", 2) }), alpha: s.a } as Col;
    },
    [],
    [
      { colors: "#808080\n#1e90ff", amount: 3200 },
      { colors: "#ffffff", amount: 10000 },
    ],
    { status: "approximate", statusNote: "white-balance scaling using a black-body curve fit, not a camera profile" },
  ),
  "color-exposure-adjuster": adjuster(
    1,
    -5,
    5,
    (c, ev) => {
      const s = toSrgb(c);
      const lin = convert("lrgb", { mode: "rgb", r: s.r, g: s.g, b: s.b });
      const f = 2 ** ev;
      return {
        ...convert("rgb", {
          mode: "lrgb",
          r: clamp(channel(lin, "r") * f),
          g: clamp(channel(lin, "g") * f),
          b: clamp(channel(lin, "b") * f),
        }),
        alpha: s.a,
      } as Col;
    },
    [],
    [
      { colors: "#404040\n#1e90ff", amount: 1 },
      { colors: "#ffcc99", amount: -1.5 },
    ],
  ),
  "color-inverter": adjuster(
    100,
    0,
    100,
    (c, a, o) => {
      const mode = o.choice("mode", ["rgb", "lightness"], "rgb");
      const s = toSrgb(c);
      const full: Col =
        mode === "rgb"
          ? { mode: "rgb", r: 1 - s.r, g: 1 - s.g, b: 1 - s.b, alpha: s.a }
          : (() => {
              const k = oklchOf(c);
              return fromOklch(1 - k.l, k.c, k.h, s.a);
            })();
      return mix({ ...convert("rgb", c) }, full, a / 100, "rgb");
    },
    [sel("mode", ["rgb", "lightness"], "rgb")],
    [
      { colors: "#1e90ff\n#ffffff", amount: 100 },
      { colors: "#1e90ff", amount: 100, mode: "lightness" },
    ],
  ),
  "complementary-color-finder": complementary,
  "opposite-color-finder": opposite,
  "grayscale-color-converter": grayscale,
  "desaturate-color-tool": adjuster(
    50,
    0,
    100,
    (c, a, o) =>
      o.choice("space", ["oklch", "hsl"], "oklch") === "hsl" ? hslShift(c, 0, 1 - a / 100, 0) : oklchShift(c, 0, 1 - a / 100, 0),
    [SPACE2],
    [
      { colors: "#1e90ff\n#ff7f50", amount: 50 },
      { colors: "#1e90ff", amount: 100 },
    ],
  ),
  "lighten-color-tool": adjuster(
    15,
    0,
    100,
    (c, a, o) =>
      o.choice("space", ["oklch", "hsl"], "oklch") === "hsl"
        ? hslShift(c, ((1 - channel(convert("hsl", c), "l")) * a) / 100, 1, 0)
        : oklchShift(c, ((1 - oklchOf(c).l) * a) / 100, 1, 0),
    [SPACE2],
    [
      { colors: "#1e90ff\n#800000", amount: 20 },
      { colors: "#336699", amount: 60, space: "hsl" },
    ],
  ),
  "darken-color-tool": adjuster(
    15,
    0,
    100,
    (c, a, o) =>
      o.choice("space", ["oklch", "hsl"], "oklch") === "hsl"
        ? hslShift(c, (-channel(convert("hsl", c), "l") * a) / 100, 1, 0)
        : oklchShift(c, (-oklchOf(c).l * a) / 100, 1, 0),
    [SPACE2],
    [
      { colors: "#1e90ff\n#ffcc00", amount: 20 },
      { colors: "#99ccff", amount: 60, space: "hsl" },
    ],
  ),
  "transparent-color-generator": transparent,
  "alpha-channel-calculator": alphaCalc,
  "alpha-compositing-calculator": compositing,
  "color-overlay-calculator": overlay,
  "color-blend-mode-simulator": modeSim,
  "tints-and-shades-generator": tintsAndShades,
};

void fromBytes;
