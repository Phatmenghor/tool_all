/* All 22 Color Tools (100% browser-side, using shared/png.ts for PNG outputs). */
import { FileOut, pickSlugs, type ReportEngine } from "../shared/report";
import { Opts } from "../shared/opts";
import { CLIENT_CATALOG_SLUGS } from "../slugs";
import { encodePng } from "../shared/png";
import { pyRound } from "../shared/py";
import { PyRandom } from "../shared/py-random";
import {
  NAMED,
  SPACES,
  UNIQUE,
  byte,
  clamp,
  colorOpt,
  colorsList,
  contrast,
  deltaE2000,
  deltaE76,
  deltaE94,
  err,
  fromLin,
  hex8Of,
  hexOf,
  hslToColor,
  linOf,
  linesIn,
  luminance,
  mixIn,
  mixSrgb,
  mk,
  nearestName,
  parseColor,
  rgb01,
  rgbStr,
  rgbToCmyk,
  rgbToHsl,
  rgbToHsv,
  rgbToLab,
  rgbToOklab,
  labToLch,
  from01,
  type Color,
} from "./common";

const roundN = (v: number, n = 0) => (n === 0 ? Math.round(v) : Number(pyRound(v, n)));
const roundPy = (v: number, n = 0) => Number(pyRound(v, n));
const fmtG = (v: number) => String(Number(v.toPrecision(6)));
const hslStr = (c: Color) => {
  const [h, s, l] = rgbToHsl(c);
  return `hsl(${roundPy(h)}, ${roundPy(s * 100)}%, ${roundPy(l * 100)}%)`;
};
const rowOf = (role: string, c: Color) => ({
  role,
  hex: hexOf(c),
  rgb: rgbStr(c),
  hsl: hslStr(c),
  nearestName: nearestName(c)[0][0],
});
const pngOut = (rgba: Uint8Array, w: number, h: number, filename: string) =>
  new FileOut(new Blob([Uint8Array.from(encodePng(w, h, rgba))], { type: "image/png" }), filename);

// ------------------------------------------------------------------------------------------------- palettes (7)
const SCHEMES: Record<string, [string, number][]> = {
  complementary: [
    ["Base", 0],
    ["Complement", 180],
  ],
  analogous: [
    ["Left", -1],
    ["Base", 0],
    ["Right", 1],
  ],
  triadic: [
    ["Base", 0],
    ["Triad 2", 120],
    ["Triad 3", 240],
  ],
  tetradic: [
    ["Base", 0],
    ["Rectangle 2", 60],
    ["Rectangle 3", 180],
    ["Rectangle 4", 240],
  ],
  square: [
    ["Base", 0],
    ["Square 2", 90],
    ["Square 3", 180],
    ["Square 4", 270],
  ],
  "split-complementary": [
    ["Base", 0],
    ["Split 1", 150],
    ["Split 2", 210],
  ],
  monochromatic: [],
};

function colorHarmonyGenerator(o: Opts) {
  const base = colorOpt(o, "color", null, "base colour");
  const scheme = o.choice("scheme", Object.keys(SCHEMES), "triadic");
  const angle = o.num("angle", 30, 5, 90)!;
  const [h, s, l] = rgbToHsl(base);
  const rows =
    scheme === "monochromatic"
      ? [0.2, 0.35, 0.5, 0.65, 0.8].map((lv) => rowOf(`Lightness ${roundPy(lv * 100)}%`, hslToColor(h, s, lv)))
      : scheme === "analogous"
        ? SCHEMES[scheme].map(([role, k]) => rowOf(role, hslToColor(h + k * angle, s, l)))
        : SCHEMES[scheme].map(([role, deg]) => rowOf(role, hslToColor(h + deg, s, l)));
  return {
    answer: rows.map((r) => r.hex).join(" "),
    scheme,
    base: hexOf(base),
    baseHue: roundPy(h, 1),
    colors: rows.length,
    palette: rows,
  };
}

function tintsAndShadesGenerator(o: Opts) {
  const base = colorOpt(o, "color", null, "base colour");
  const steps = o.int("steps", 5, 1, 12)!;
  const mode = o.choice("mode", ["both", "tints", "shades"] as const, "both");
  const white: Color = { r: 255, g: 255, b: 255, a: 1, clipped: false };
  const black: Color = { r: 0, g: 0, b: 0, a: 1, clipped: false };
  const rows: Record<string, unknown>[] = [];
  if (mode === "both" || mode === "shades") {
    for (let i = steps; i >= 1; i--) {
      const t = i / (steps + 1);
      const m = mixSrgb(base, black, t);
      rows.push({ step: `Shade ${i}`, mixPercent: roundPy(t * 100, 1), hex: hexOf(m), rgb: rgbStr(m) });
    }
  }
  rows.push({ step: "Base", mixPercent: 0, hex: hexOf(base), rgb: rgbStr(base) });
  if (mode === "both" || mode === "tints") {
    for (let i = 1; i <= steps; i++) {
      const t = i / (steps + 1);
      const m = mixSrgb(base, white, t);
      rows.push({ step: `Tint ${i}`, mixPercent: roundPy(t * 100, 1), hex: hexOf(m), rgb: rgbStr(m) });
    }
  }
  return {
    answer: rows.map((r) => r.hex).join(" "),
    base: hexOf(base),
    steps,
    mode,
    note: "A tint mixes the colour with white and a shade mixes it with black.",
    scale: rows,
  };
}

const CVD: Record<string, number[][]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};
const CVD_LABEL: Record<string, string> = {
  protanopia: "Protanopia (no red cones)",
  deuteranopia: "Deuteranopia (no green cones)",
  tritanopia: "Tritanopia (no blue cones)",
  protanomaly: "Protanomaly (weak red)",
  deuteranomaly: "Deuteranomaly (weak green)",
  tritanomaly: "Tritanomaly (weak blue)",
  achromatopsia: "Achromatopsia (no colour)",
};

function simulateCvd(c: Color, kind: string, severity = 1): Color {
  const lin = linOf(c);
  if (kind === "achromatopsia") {
    const y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return fromLin(y, y, y, c.a);
  }
  const m = CVD[kind.replace("anomaly", "anopia")];
  const out = [0, 1, 2].map((i) => {
    const full = m[i][0] * lin[0] + m[i][1] * lin[1] + m[i][2] * lin[2];
    return clamp(lin[i] + (full - lin[i]) * severity);
  });
  return fromLin(out[0], out[1], out[2], c.a);
}

function colorBlindnessSimulator(o: Opts) {
  const c = colorOpt(o, "color", null, "colour");
  const sev = o.num("severity", 60, 10, 100)! / 100;
  const rows = [{ type: "Normal vision", hex: hexOf(c), rgb: rgbStr(c), changePercent: 0 }];
  for (const kind of ["protanopia", "deuteranopia", "tritanopia", "protanomaly", "deuteranomaly", "tritanomaly", "achromatopsia"]) {
    const s = simulateCvd(c, kind, kind.endsWith("anomaly") ? sev : 1);
    const d = deltaE76(rgbToLab(c), rgbToLab(s));
    rows.push({ type: CVD_LABEL[kind], hex: hexOf(s), rgb: rgbStr(s), changePercent: roundPy(Math.min(d, 100), 1) });
  }
  return {
    answer: `${hexOf(c)} as seen with protanopia: ${rows[1].hex}, deuteranopia: ${rows[2].hex}, tritanopia: ${rows[3].hex}`,
    original: hexOf(c),
    severityForWeakTypes: `${roundPy(sev * 100)}%`,
    method: "Machado et al. (2009) matrices in linear RGB. A simulation is a guide, not a medical test.",
    simulations: rows,
  };
}

const LEVELS: Record<string, [string, number]> = {
  aa: ["AA normal text", 4.5],
  "aa-large": ["AA large text", 3.0],
  aaa: ["AAA normal text", 7.0],
  "aaa-large": ["AAA large text", 4.5],
};

function accessibleTextColorFinder(o: Opts) {
  const bg = colorOpt(o, "background", null, "background colour");
  const level = o.choice("level", Object.keys(LEVELS), "aa");
  const need = LEVELS[level][1];
  const white: Color = { r: 255, g: 255, b: 255, a: 1, clipped: false };
  const black: Color = { r: 0, g: 0, b: 0, a: 1, clipped: false };
  const cw = contrast(white, bg),
    cb = contrast(black, bg);
  const best: [Color, number] = cw >= cb ? [white, cw] : [black, cb];
  const rows = [
    { candidate: "White", hex: "#FFFFFF", ratio: roundPy(cw, 2), passes: cw >= need ? "Yes" : "No" },
    { candidate: "Black", hex: "#000000", ratio: roundPy(cb, 2), passes: cb >= need ? "Yes" : "No" },
  ];
  const data: Record<string, unknown> = {
    answer: hexOf(best[0]),
    background: hexOf(bg),
    level: LEVELS[level][0],
    requiredRatio: need,
    bestRatio: roundPy(best[1], 2),
    bestPasses: best[1] >= need ? "Yes" : "No",
  };
  const raw = o.raw.text_color;
  if (raw !== null && raw !== undefined && String(raw).trim() !== "") {
    const tc = parseColor(raw, "text colour");
    const [h, s, l] = rgbToHsl(tc);
    const cur = contrast(tc, bg);
    const dir = cb >= cw ? -1 : 1;
    let adj = tc,
      steps = 0;
    while (contrast(adj, bg) < need && steps < 200) {
      steps++;
      const l2 = clamp(l + dir * steps * 0.005);
      adj = hslToColor(h, s, l2);
      if (l2 === 0 || l2 === 1) break;
    }
    const ok = contrast(adj, bg) >= need;
    data.yourTextColor = hexOf(tc);
    data.yourRatio = roundPy(cur, 2);
    data.yourPasses = cur >= need ? "Yes" : "No";
    data.suggestedTextColor = hexOf(adj);
    data.suggestedRatio = roundPy(contrast(adj, bg), 2);
    data.suggestionNote = ok
      ? "Same hue and saturation, only the lightness changed."
      : "Even the lightest or darkest version of this hue cannot reach the target. Use black or white.";
    data.answer = cur < need && ok ? hexOf(adj) : cur >= need ? hexOf(tc) : hexOf(best[0]);
    rows.push({ candidate: "Your colour", hex: hexOf(tc), ratio: roundPy(cur, 2), passes: cur >= need ? "Yes" : "No" });
    if (hexOf(adj) !== hexOf(tc))
      rows.push({ candidate: "Adjusted", hex: hexOf(adj), ratio: roundPy(contrast(adj, bg), 2), passes: ok ? "Yes" : "No" });
  }
  data.candidates = rows;
  return data;
}

function cssNamedColorLookup(o: Opts) {
  const q = o.str("query", "", false, null, 80) ?? "";
  const n = o.int("matches", 5, 1, 20)!;
  if (!q.trim()) {
    if (o.bool("list_all", false)) {
      const rows = Object.keys(NAMED)
        .sort()
        .map((k) => ({ name: k, hex: hexOf(NAMED[k]), rgb: rgbStr(NAMED[k]) }));
      return { answer: `${rows.length} CSS colour names`, count: rows.length, names: rows };
    }
    throw err("INVALID_COLOR", "Type a CSS colour name (like tomato) or any colour (like #FF6347) to look up.");
  }
  const low = q.trim().toLowerCase();
  if (low in NAMED) {
    const [r, g, b] = NAMED[low];
    const c: Color = { r, g, b, a: 1, clipped: false };
    const same = Object.keys(NAMED)
      .sort()
      .filter((k) => NAMED[k][0] === r && NAMED[k][1] === g && NAMED[k][2] === b);
    const rows = same.map((k) => ({ name: k, hex: hexOf(c), rgb: rgbStr(c), distance: 0 }));
    return {
      answer: hexOf(c),
      query: low,
      kind: "CSS name",
      hex: hexOf(c),
      rgb: rgbStr(c),
      hsl: hslStr(c),
      sameColorNames: same.join(", "),
      matches: rows,
    };
  }
  const c = parseColor(q, "colour or CSS name");
  const lab = rgbToLab(c);
  const ranked = Object.entries(UNIQUE)
    .map(([name, rgb]) => ({ name, rgb, d: deltaE76(rgbToLab({ r: rgb[0], g: rgb[1], b: rgb[2], a: 1, clipped: false }), lab) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n);
  const rows = ranked.map((r) => ({ name: r.name, hex: hexOf(r.rgb), rgb: rgbStr(r.rgb), distance: roundPy(r.d, 2) }));
  return {
    answer: rows[0].name,
    query: hexOf(c),
    kind: "Closest CSS names",
    exactMatch: rows[0].distance === 0 ? "Yes" : "No",
    matches: rows,
  };
}

function brandPaletteExportGenerator(o: Opts) {
  const items = colorsList(o, "colors", "colour", 1, 24);
  const fmt = o.choice("format", ["css", "scss", "tailwind", "json", "android"] as const, "css");
  const prefix = (o.str("prefix", "brand", false, null, 20) ?? "brand").toLowerCase().replace(/[^a-z0-9-]/g, "") || "brand";
  const used = new Set<string>();
  const entries: [string, Color][] = [];
  items.forEach(([nm, c], idx) => {
    const base =
      (nm || `color-${idx + 1}`)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || `color-${idx + 1}`;
    let slug = base,
      k = 2;
    while (used.has(slug)) {
      slug = `${base}-${k}`;
      k++;
    }
    used.add(slug);
    entries.push([slug, c]);
  });
  let code = "";
  if (fmt === "css") code = ":root {\n" + entries.map(([s, c]) => `  --${prefix}-${s}: ${hexOf(c)};`).join("\n") + "\n}";
  else if (fmt === "scss") code = entries.map(([s, c]) => `$${prefix}-${s}: ${hexOf(c)};`).join("\n");
  else if (fmt === "tailwind")
    code =
      "// tailwind.config.js\nmodule.exports = {\n  theme: {\n    extend: {\n      colors: {\n        " +
      `${prefix}: {\n` +
      entries.map(([s, c]) => `          '${s}': '${hexOf(c)}',`).join("\n") +
      "\n        },\n      },\n    },\n  },\n};";
  else if (fmt === "json")
    code = JSON.stringify({ [prefix]: Object.fromEntries(entries.map(([s, c]) => [s, { value: hexOf(c), type: "color" }])) }, null, 2);
  else
    code =
      '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n' +
      entries.map(([s, c]) => `    <color name="${prefix}_${s.replace(/-/g, "_")}">${hexOf(c)}</color>`).join("\n") +
      "\n</resources>";
  const black: Color = { r: 0, g: 0, b: 0, a: 1, clipped: false };
  const white: Color = { r: 255, g: 255, b: 255, a: 1, clipped: false };
  const rows = entries.map(([s, c]) => ({
    name: s,
    hex: hexOf(c),
    rgb: rgbStr(c),
    hsl: hslStr(c),
    textOnIt: contrast(black, c) >= contrast(white, c) ? "Black" : "White",
  }));
  return { answer: `${entries.length} colours exported as ${fmt}`, format: fmt, prefix, exportCode: code, palette: rows };
}

function colorContrastMatrixChecker(o: Opts) {
  const items = colorsList(o, "colors", "colour", 2, 12);
  const rows: Record<string, unknown>[] = [];
  let okAa = 0,
    okAaa = 0;
  let best: { text: string; background: string; ratio: number } | null = null;
  items.forEach(([, fg], i) => {
    items.forEach(([, bg], j) => {
      if (i === j) return;
      const r = contrast(fg, bg);
      const aa = r >= 4.5,
        aaa = r >= 7;
      if (aa) okAa++;
      if (aaa) okAaa++;
      const ratio = roundPy(r, 2);
      const row = {
        text: hexOf(fg),
        background: hexOf(bg),
        ratio,
        aaNormal: aa ? "Pass" : "Fail",
        aaLarge: r >= 3 ? "Pass" : "Fail",
        aaaNormal: aaa ? "Pass" : "Fail",
        aaaLarge: r >= 4.5 ? "Pass" : "Fail",
      };
      rows.push(row);
      if (!best || ratio > best.ratio) best = { text: row.text, background: row.background, ratio };
    });
  });
  return {
    answer: `${okAa} of ${rows.length} pairs pass AA`,
    colors: items.length,
    pairs: rows.length,
    aaPairs: okAa,
    aaaPairs: okAaa,
    bestPair: `${best!.text} on ${best!.background} (${best!.ratio}:1)`,
    matrix: rows,
  };
}

// ------------------------------------------------------------------------------------------------- mixing (5)
function blendCh(mode: string, cb: number, cs: number): number {
  if (mode === "multiply") return cb * cs;
  if (mode === "screen") return cb + cs - cb * cs;
  if (mode === "overlay") return cb <= 0.5 ? 2 * cb * cs : 1 - 2 * (1 - cb) * (1 - cs);
  if (mode === "darken") return Math.min(cb, cs);
  if (mode === "lighten") return Math.max(cb, cs);
  if (mode === "difference") return Math.abs(cb - cs);
  return cs;
}

function colorMixerBlender(o: Opts) {
  const a = colorOpt(o, "color_a", null, "first colour");
  const b = colorOpt(o, "color_b", null, "second colour");
  const mode = o.choice("mode", ["mix", "multiply", "screen", "overlay", "darken", "lighten", "difference"] as const, "mix");
  const space = o.choice("space", SPACES, "srgb");
  const pct = o.num("amount", 50, 0, 100)!;
  const steps = o.int("steps", 5, 2, 25)!;
  const t = pct / 100;
  let res: Color, rows: Record<string, unknown>[], how: string;
  if (mode === "mix") {
    res = mixIn(space, a, b, t);
    rows = Array.from({ length: steps }, (_, i) => ({
      step: i + 1,
      secondColorPercent: roundPy((i / (steps - 1)) * 100, 1),
      hex: hexOf(mixIn(space, a, b, i / (steps - 1))),
    }));
    how = `Mixed in ${space}: ${roundPy((1 - t) * 100, 1)
      .toFixed(1)
      .replace(/(\.\d+)$/, "$1")}% first colour and ${fmtG(pct)}% second colour.`;
  } else {
    const ra = rgb01(a),
      rb = rgb01(b);
    const bl = [0, 1, 2].map((i) => blendCh(mode, ra[i], rb[i]));
    res = from01(ra[0] + (bl[0] - ra[0]) * t, ra[1] + (bl[1] - ra[1]) * t, ra[2] + (bl[2] - ra[2]) * t);
    rows = [{ step: 1, secondColorPercent: 100, hex: hexOf(from01(bl[0], bl[1], bl[2])) }];
    how = `Blend mode ${mode} with the first colour as the backdrop and the second as the top layer, at ${fmtG(pct)}% strength.`;
  }
  return {
    answer: hexOf(res),
    firstColor: hexOf(a),
    secondColor: hexOf(b),
    mode,
    rgb: rgbStr(res),
    hsl: hslStr(res),
    explanation: how,
    steps: rows,
  };
}

function colorInverterComplement(o: Opts) {
  const c = colorOpt(o, "color", null, "colour");
  const [h, s, l] = rgbToHsl(c);
  const inv = mk(255 - c.r, 255 - c.g, 255 - c.b);
  const comp = hslToColor(h + 180, s, l);
  const invL = hslToColor(h, s, 1 - l);
  const y = roundN(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
  const gray = mk(y, y, y);
  const rows = [
    { kind: "Original", hex: hexOf(c) },
    { kind: "Inverted (255 - each channel)", hex: hexOf(inv) },
    { kind: "Complement (opposite hue)", hex: hexOf(comp) },
    { kind: "Inverted lightness (same hue)", hex: hexOf(invL) },
    { kind: "Grayscale", hex: hexOf(gray) },
  ];
  return {
    answer: hexOf(inv),
    original: hexOf(c),
    inverted: hexOf(inv),
    complement: hexOf(comp),
    complementHue: roundPy((h + 180) % 360, 1),
    results: rows,
  };
}

function colorBrightnessSaturationAdjuster(o: Opts) {
  const c = colorOpt(o, "color", null, "colour");
  const br = o.num("brightness", 0, -100, 100)!;
  const sa = o.num("saturation", 0, -100, 100)!;
  const hu = o.num("hue_shift", 0, -180, 180)!;
  const [h, s, l] = rgbToHsl(c);
  const nl = clamp(l + (br / 100) * (br > 0 ? 1 - l : l));
  const ns = clamp(s + (sa / 100) * (sa > 0 ? 1 - s : s));
  const out = hslToColor(h + hu, ns, nl, c.a);
  return {
    answer: hexOf(out),
    original: hexOf(c),
    adjusted: hexOf(out),
    brightnessChange: `${fmtG(br)}%`,
    saturationChange: `${fmtG(sa)}%`,
    hueShift: `${fmtG(hu)} degrees`,
    note: "Brightness and saturation move the colour that percent of the way towards full (or none) in HSL.",
    comparison: [
      { version: "Before", hex: hexOf(c), hsl: hslStr(c) },
      { version: "After", hex: hexOf(out), hsl: hslStr(out) },
    ],
  };
}

function kelvinToColor(k: number): Color {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return mk(clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255));
}

function colorTemperatureKelvinConverter(o: Opts) {
  const mode = o.choice("mode", ["kelvin_to_color", "color_to_kelvin"] as const, "kelvin_to_color");
  if (mode === "kelvin_to_color") {
    const k = o.num("kelvin", 6500, 1000, 40000)!;
    const c = kelvinToColor(k);
    const feel =
      k < 2500
        ? "Very warm (candle or fire)"
        : k < 3500
          ? "Warm white (incandescent)"
          : k < 5000
            ? "Neutral white"
            : k < 7000
              ? "Daylight"
              : k < 10000
                ? "Cool daylight / overcast sky"
                : "Blue sky";
    const ref = [
      [1900, "Candle flame"],
      [2700, "Warm white bulb"],
      [4000, "Cool white bulb"],
      [5000, "Horizon daylight"],
      [6500, "Noon daylight"],
      [9000, "Overcast sky"],
    ].map(([kk, nm]) => ({
      kelvin: kk,
      source: nm,
      hex: hexOf(kelvinToColor(kk as number)),
    }));
    return {
      answer: hexOf(c),
      kelvin: roundPy(k),
      rgb: rgbStr(c),
      feeling: feel,
      method: "Black-body approximation (Tanner Helland), accurate for 1,000 to 40,000 K.",
      reference: ref,
    };
  }
  const c = colorOpt(o, "color", null, "colour");
  const [x, y, z] = [0, 1, 2].map((i) => {
    const lin = linOf(c);
    const m = [
      [0.4124564, 0.3575761, 0.1804375],
      [0.2126729, 0.7151522, 0.072175],
      [0.0193339, 0.119192, 0.9503041],
    ][i];
    return m[0] * lin[0] + m[1] * lin[1] + m[2] * lin[2];
  });
  const tot = x + y + z;
  if (tot <= 0) throw err("INVALID_COLOR", "Black has no colour temperature. Pick a lighter colour.");
  const xc = x / tot,
    yc = y / tot,
    n = (xc - 0.332) / (0.1858 - yc);
  const k = 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33;
  const rk = roundPy(k);
  const note =
    k >= 1000 && k <= 40000
      ? "Close to a black-body colour."
      : "This colour is far from the white-light curve, so the temperature is only a rough guide.";
  return {
    answer: `${rk.toLocaleString("en-US")} K`,
    color: hexOf(c),
    kelvin: rk,
    method: "McCamy's formula on the CIE xy chromaticity (D65).",
    note,
  };
}

function alphaRgbaToHexFlattener(o: Opts) {
  const fg = colorOpt(o, "color", null, "colour with alpha");
  let bg = colorOpt(o, "background", "#FFFFFF", "background colour");
  if (bg.a < 1)
    bg = { r: bg.r * bg.a + 255 * (1 - bg.a), g: bg.g * bg.a + 255 * (1 - bg.a), b: bg.b * bg.a + 255 * (1 - bg.a), a: 1, clipped: false };
  const a = fg.a;
  const flat = mk(fg.r * a + bg.r * (1 - a), fg.g * a + bg.g * (1 - a), fg.b * a + bg.b * (1 - a));
  return {
    answer: hexOf(flat),
    foreground: hexOf(fg),
    alphaPercent: roundPy(a * 100, 2),
    background: hexOf(bg),
    hex8: hex8Of(fg),
    rgba: `rgba(${byte(fg.r)}, ${byte(fg.g)}, ${byte(fg.b)}, ${fmtG(roundPy(a, 3))})`,
    flattened: hexOf(flat),
    rgb: rgbStr(flat),
    note: "The flattened colour looks the same as the transparent one when it is placed over that background.",
  };
}

// ------------------------------------------------------------------------------------------------- gradients & swatches (5)
function parseStops(o: Opts): [Color, number][] {
  const lines = linesIn(o, "stops", "colour stop", 2, 12);
  const out: [Color, number | null][] = lines.map((ln) => {
    const m = /^(.*?)(?:\s+(-?\d+(?:\.\d+)?)\s*%)?$/.exec(ln.trim())!;
    return [parseColor(m[1].trim(), "colour stop"), m[2] !== undefined ? Number(m[2]) : null];
  });
  if (out[0][1] === null) out[0][1] = 0;
  if (out[out.length - 1][1] === null) out[out.length - 1][1] = 100;
  let i = 0;
  while (i < out.length) {
    if (out[i][1] === null) {
      let j = i;
      while (out[j][1] === null) j++;
      const lo = out[i - 1][1]!,
        hi = out[j][1]!;
      for (let k = i; k < j; k++) out[k][1] = lo + ((hi - lo) * (k - i + 1)) / (j - i + 1);
      i = j;
    }
    i++;
  }
  let prev = -1;
  for (const [, p] of out) {
    if (p! < 0 || p! > 100) throw err("INVALID_RANGE", "Stop positions must be between 0% and 100%.");
    if (p! < prev) throw err("INVALID_RANGE", "Stop positions must go up from top to bottom (each one at least as big as the one before).");
    prev = p!;
  }
  return out as [Color, number][];
}

function colorAt(stops: [Color, number][], t: number): Color {
  const tt = clamp(t, 0, 1) * 100;
  if (tt <= stops[0][1]) return stops[0][0];
  for (let i = 0; i < stops.length - 1; i++) {
    const [c1, p1] = stops[i],
      [c2, p2] = stops[i + 1];
    if (tt <= p2) return p2 === p1 ? c1 : mixSrgb(c1, c2, (tt - p1) / (p2 - p1));
  }
  return stops[stops.length - 1][0];
}

function sizeOpt(o: Opts, wDef = 800, hDef = 400): [number, number] {
  const w = o.int("width", wDef, 16, 2000)!;
  const h = o.int("height", hDef, 16, 2000)!;
  if (w * h > 1_000_000)
    throw err(
      "INVALID_RANGE",
      `The picture can have at most 1,000,000 pixels (for example 1000 x 1000). You asked for ${(w * h).toLocaleString("en-US")}.`,
    );
  return [w, h];
}

function cssGradientGenerator(o: Opts) {
  const kind = o.choice("type", ["linear", "radial", "conic"] as const, "linear");
  const angle = o.num("angle", 90, 0, 360)!;
  const shape = o.choice("shape", ["ellipse", "circle"] as const, "ellipse");
  const repeating = o.bool("repeating", false);
  const fmt = o.choice("format", ["css", "png"] as const, "css");
  const stops = parseStops(o);
  const parts = stops.map(([c, p]) => `${hexOf(c)} ${fmtG(p)}%`).join(", ");
  const pre = repeating ? "repeating-" : "";
  const func =
    kind === "linear"
      ? `${pre}linear-gradient(${fmtG(angle)}deg, ${parts})`
      : kind === "radial"
        ? `${pre}radial-gradient(${shape}, ${parts})`
        : `${pre}conic-gradient(from ${fmtG(angle)}deg, ${parts})`;
  if (fmt === "png") {
    const [w, h] = sizeOpt(o);
    const ramp = Array.from({ length: 1024 }, (_, i) => {
      const c = colorAt(stops, i / 1023);
      return [byte(c.r), byte(c.g), byte(c.b)];
    });
    const rgba = new Uint8Array(w * h * 4);
    const cx = w / 2,
      cy = h / 2,
      th = (angle * Math.PI) / 180;
    const sx = Math.sin(th),
      sy = -Math.cos(th),
      L = Math.abs(w * sx) + Math.abs(h * sy) || 1;
    const rad = Math.hypot(cx, cy),
      rx = cx * Math.SQRT2,
      ry = cy * Math.SQRT2;
    let p = 0;
    for (let y = 0; y < h; y++) {
      const dy = y + 0.5 - cy;
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - cx;
        let t =
          kind === "linear"
            ? 0.5 + (dx * sx + dy * sy) / L
            : kind === "radial"
              ? shape === "circle"
                ? Math.hypot(dx, dy) / rad
                : Math.hypot(dx / rx, dy / ry)
              : (((((Math.atan2(dx, -dy) * 180) / Math.PI - angle) % 360) + 360) % 360) / 360;
        if (repeating && kind !== "conic") t = ((t % 1) + 1) % 1;
        const [r, g, b] = ramp[Math.min(Math.max(Math.trunc(t * 1023), 0), 1023)];
        rgba[p++] = r;
        rgba[p++] = g;
        rgba[p++] = b;
        rgba[p++] = 255;
      }
    }
    return pngOut(rgba, w, h, "gradient.png");
  }
  return {
    answer: `background: ${func};`,
    type: kind,
    stops: stops.length,
    cssCode: `background: ${func};`,
    fallback: `background-color: ${hexOf(stops[0][0])};`,
    colorStops: stops.map(([c, pos], i) => ({ stop: i + 1, position: `${fmtG(pos)}%`, hex: hexOf(c) })),
  };
}

function gradientMidpointStepsGenerator(o: Opts) {
  const cols = colorsList(o, "colors", "colour", 2, 8).map(([, c]) => c);
  const steps = o.int("steps", 7, 2, 100)!;
  const space = o.choice("space", SPACES, "oklab");
  const rows = Array.from({ length: steps }, (_, i) => {
    const p = i / (steps - 1);
    const seg = Math.min(Math.floor(p * (cols.length - 1)), cols.length - 2);
    const t = p * (cols.length - 1) - seg;
    return { step: i + 1, position: `${(p * 100).toFixed(1)}%`, hex: hexOf(mixIn(space, cols[seg], cols[seg + 1], t)) };
  });
  return {
    answer: rows.map((r) => r.hex).join(" "),
    space,
    colors: cols.length,
    steps,
    note: "OKLab gives the most even-looking steps; sRGB can look muddy in the middle; HSL and OKLCH go around the colour wheel.",
    stepsTable: rows,
  };
}

function meshPoints(n: number, layout: string, seed: string): [number, number][] {
  if (layout === "diagonal")
    return Array.from({ length: n }, (_, i) => [8 + (84 * i) / Math.max(n - 1, 1), 10 + (80 * i) / Math.max(n - 1, 1)]);
  const cols = Math.ceil(Math.sqrt(n));
  const rowsN = Math.ceil(n / cols);
  const rnd = new PyRandom(seed);
  return Array.from({ length: n }, (_, i) => {
    let gx = (((i % cols) + 0.5) / cols) * 100;
    let gy = ((Math.floor(i / cols) + 0.5) / rowsN) * 100;
    if (layout === "scatter") {
      const pyRand = () => {
        const a = Number(rnd.getrandbits(32)) >>> 5;
        const b = Number(rnd.getrandbits(32)) >>> 6;
        return (a * 67108864 + b) / 9007199254740992;
      };
      const u = () => -14 + 28 * pyRand();
      gx = clamp(gx + u(), 4, 96);
      gy = clamp(gy + u(), 4, 96);
    }
    return [gx, gy];
  });
}

function cssMeshGradientGenerator(o: Opts) {
  const cols = colorsList(o, "colors", "colour", 2, 8).map(([, c]) => c);
  const layout = o.choice("layout", ["grid", "scatter", "diagonal"] as const, "scatter");
  const seed = o.str("layout_seed", "shadow", false, null, 40) || "shadow";
  const fmt = o.choice("format", ["css", "png"] as const, "css");
  const spread = o.int("spread", 55, 20, 90)!;
  const pts = meshPoints(cols.length, layout, seed);
  const layers = pts.map(
    ([x, y], i) => `radial-gradient(at ${Math.round(x)}% ${Math.round(y)}%, ${hexOf(cols[i])} 0px, transparent ${spread}%)`,
  );
  const css = `background-color: ${hexOf(cols[0])};\nbackground-image:\n  ${layers.join(",\n  ")};`;
  if (fmt === "png") {
    const [w, h] = sizeOpt(o, 800, 500);
    const rgba = new Uint8Array(w * h * 4);
    let p = 0;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const px = ((gx + 0.5) / w) * 100,
          py = ((gy + 0.5) / h) * 100;
        let tot = 0,
          r = 0,
          g = 0,
          b = 0;
        for (let i = 0; i < pts.length; i++) {
          const d2 = ((px - pts[i][0]) / 100) ** 2 + ((py - pts[i][1]) / 100) ** 2;
          const wv = 1 / (d2 + 0.004) ** 1.5;
          tot += wv;
          r += wv * cols[i].r;
          g += wv * cols[i].g;
          b += wv * cols[i].b;
        }
        rgba[p++] = byte(r / tot);
        rgba[p++] = byte(g / tot);
        rgba[p++] = byte(b / tot);
        rgba[p++] = 255;
      }
    }
    return pngOut(rgba, w, h, "mesh-gradient.png");
  }
  return {
    answer: css.split("\n")[0],
    layout,
    colors: cols.length,
    cssCode: css,
    note: "A mesh gradient is several soft radial gradients layered on top of each other. The same layout seed always gives the same layout.",
    points: pts.map(([x, y], i) => ({ point: i + 1, x: `${Math.round(x)}%`, y: `${Math.round(y)}%`, hex: hexOf(cols[i]) })),
  };
}

function colorSwatchCardGenerator(o: Opts) {
  const items = colorsList(o, "colors", "colour", 1, 24);
  const fmt = o.choice("format", ["png", "table"] as const, "png");
  let colsN = o.int("columns", 4, 1, 8)!;
  const size = o.int("tile_size", 160, 60, 400)!;
  const labels = o.bool("show_labels", true);
  const black: Color = { r: 0, g: 0, b: 0, a: 1, clipped: false };
  const white: Color = { r: 255, g: 255, b: 255, a: 1, clipped: false };
  const rowsData = items.map(([nm, c], i) => ({
    no: i + 1,
    name: nm || `Color ${i + 1}`,
    hex: hexOf(c),
    rgb: rgbStr(c),
    textOnIt: contrast(black, c) >= contrast(white, c) ? "Black" : "White",
  }));
  if (fmt === "table") return { answer: `${items.length} swatches`, count: items.length, swatches: rowsData };
  colsN = Math.min(colsN, items.length);
  const rowsN = Math.ceil(items.length / colsN),
    pad = 12,
    labelH = labels ? 44 : 0;
  const W = pad + colsN * (size + pad),
    H = pad + rowsN * (size + labelH + pad);
  if (W * H > 4_000_000) throw err("INVALID_RANGE", "That card sheet would be too large. Use fewer colours or smaller tiles.");
  const rgba = new Uint8Array(W * H * 4);
  rgba.fill(255);
  items.forEach(([, c], idx) => {
    const x0 = pad + (idx % colsN) * (size + pad),
      y0 = pad + Math.floor(idx / colsN) * (size + labelH + pad);
    const cr = byte(c.r),
      cg = byte(c.g),
      cb = byte(c.b);
    for (let y = y0; y < y0 + size; y++) {
      for (let x = x0; x < x0 + size; x++) {
        const edge = x === x0 || y === y0 || x === x0 + size - 1 || y === y0 + size - 1;
        const p = (y * W + x) * 4;
        rgba[p] = edge ? 220 : cr;
        rgba[p + 1] = edge ? 220 : cg;
        rgba[p + 2] = edge ? 220 : cb;
        rgba[p + 3] = 255;
      }
    }
  });
  return pngOut(rgba, W, H, "swatch-card.png");
}

const fmtDeg = (v: number) => v.toFixed(1).replace(/\.?0+$/, "");

function colorPickerInspector(o: Opts) {
  const c = colorOpt(o, "color", null, "colour");
  const [h, s, l] = rgbToHsl(c);
  const [hv, sv, v] = rgbToHsv(c);
  const [cy, ma, ye, k] = rgbToCmyk(c);
  const [L, a, b] = rgbToOklab(c);
  const [, ch, hh] = labToLch(L, a, b);
  const lab = rgbToLab(c, "d50");
  const lum = luminance(c);
  const cw = contrast(c, { r: 255, g: 255, b: 255, a: 1, clipped: false });
  const cb = contrast(c, { r: 0, g: 0, b: 0, a: 1, clipped: false });
  const name = nearestName(c)[0];
  const exact = name[1] === hexOf(c);
  const data: Record<string, unknown> = {
    answer: hexOf(c),
    hex: hexOf(c),
    hex8: hex8Of(c),
    rgb: rgbStr(c),
    alphaPercent: roundPy(c.a * 100, 2),
    hsl: `hsl(${fmtDeg(h)}, ${(s * 100).toFixed(1)}%, ${(l * 100).toFixed(1)}%)`,
    hsv: `hsv(${fmtDeg(hv)}, ${(sv * 100).toFixed(1)}%, ${(v * 100).toFixed(1)}%)`,
    cmyk: `cmyk(${(cy * 100).toFixed(1)}%, ${(ma * 100).toFixed(1)}%, ${(ye * 100).toFixed(1)}%, ${(k * 100).toFixed(1)}%)`,
    lab: `lab(${lab[0].toFixed(2)} ${lab[1].toFixed(2)} ${lab[2].toFixed(2)})`,
    oklch: `oklch(${L.toFixed(4)} ${ch.toFixed(4)} ${hh.toFixed(2)})`,
    cssName: exact ? name[0] : `closest: ${name[0]} (${name[1]})`,
    relativeLuminance: roundPy(lum, 4),
    contrastWithWhite: roundPy(cw, 2),
    contrastWithBlack: roundPy(cb, 2),
    bestTextColor: cb >= cw ? "Black" : "White",
    isLight: lum > 0.179 ? "Yes" : "No",
  };
  if (c.clipped) data.gamutNote = "The colour was outside the sRGB range and was moved to the nearest sRGB colour.";
  return data;
}

// ------------------------------------------------------------------------------------------------- colour spaces (5)
const gamutNote = (c: Color) =>
  c.clipped
    ? {
        gamutNote:
          "The input was outside the sRGB range, so it was moved to the nearest sRGB colour. The values below are for that colour.",
      }
    : {};

function oklchOklabColorConverter(o: Opts) {
  const c = colorOpt(o, "color", null, "colour");
  const [L, a, b] = rgbToOklab(c);
  const [, ch, hh] = labToLch(L, a, b);
  const digits = o.int("digits", 4, 1, 8)!;
  const rows = [
    { format: "OKLCH", css: `oklch(${L.toFixed(digits)} ${ch.toFixed(digits)} ${hh.toFixed(2)})` },
    { format: "OKLab", css: `oklab(${L.toFixed(digits)} ${a.toFixed(digits)} ${b.toFixed(digits)})` },
  ];
  return {
    answer: rows[0].css,
    color: hexOf(c),
    oklch: rows[0].css,
    oklab: rows[1].css,
    lightness: roundPy(L * 100, 2),
    chroma: roundPy(ch, digits),
    hue: roundPy(hh, 2),
    rgb: rgbStr(c),
    ...gamutNote(c),
    note: "OKLCH and OKLab are perceptual spaces: equal changes in lightness look equal. In the table the columns are L, a and b for OKLab, and L, chroma and hue for OKLCH.",
    formats: rows,
  };
}

function labLchColorConverter(o: Opts) {
  const c = colorOpt(o, "color", null, "colour");
  const wp = o.choice("white_point", ["d50", "d65"] as const, "d50");
  const digits = o.int("digits", 2, 0, 6)!;
  const [L, a, b] = rgbToLab(c, wp);
  const [, ch, hh] = labToLch(L, a, b);
  return {
    answer: `lab(${L.toFixed(digits)} ${a.toFixed(digits)} ${b.toFixed(digits)})`,
    color: hexOf(c),
    whitePoint: wp.toUpperCase() + (wp === "d50" ? " (used by CSS lab())" : " (used by most online calculators)"),
    lab: `lab(${L.toFixed(digits)} ${a.toFixed(digits)} ${b.toFixed(digits)})`,
    lch: `lch(${L.toFixed(digits)} ${ch.toFixed(digits)} ${hh.toFixed(digits)})`,
    L: roundPy(L, digits),
    a: roundPy(a, digits),
    b: roundPy(b, digits),
    chroma: roundPy(ch, digits),
    hue: roundPy(hh, digits),
    rgb: rgbStr(c),
    ...gamutNote(c),
  };
}

function hsvHsbColorConverter(o: Opts) {
  const c = colorOpt(o, "color", null, "colour");
  const [hv, sv, v] = rgbToHsv(c);
  const [hl, sl, ll] = rgbToHsl(c);
  const hw = (1 - sv) * v,
    bk = 1 - v;
  const t = (x: number) => x.toFixed(1).replace(/\.?0+$/, "");
  return {
    answer: `hsv(${t(hv)}, ${t(sv * 100)}%, ${t(v * 100)}%)`,
    color: hexOf(c),
    hsv: `hsv(${t(hv)}, ${t(sv * 100)}%, ${t(v * 100)}%)`,
    hsb: `hsb(${t(hv)}, ${t(sv * 100)}%, ${t(v * 100)}%)`,
    hsl: `hsl(${t(hl)}, ${t(sl * 100)}%, ${t(ll * 100)}%)`,
    hwb: `hwb(${t(hv)} ${t(hw * 100)}% ${t(bk * 100)}%)`,
    hue: roundPy(hv, 1),
    saturationHsv: roundPy(sv * 100, 1),
    valueBrightness: roundPy(v * 100, 1),
    rgb: rgbStr(c),
    ...gamutNote(c),
    note: "HSV and HSB are the same thing: Photoshop and Figma call the third value Brightness, others call it Value.",
  };
}

function cmykInkCoverageCalculator(o: Opts) {
  const c = colorOpt(o, "color", null, "colour");
  const limit = o.int("max_coverage", 300, 100, 400)!;
  const [cy, ma, ye, k] = rgbToCmyk(c);
  const total = (cy + ma + ye + k) * 100;
  const rows = [
    ["Cyan", cy],
    ["Magenta", ma],
    ["Yellow", ye],
    ["Black", k],
  ].map(([n, v]) => ({ ink: n, percent: roundPy((v as number) * 100, 1) }));
  return {
    answer: `cmyk(${(cy * 100).toFixed(0)}%, ${(ma * 100).toFixed(0)}%, ${(ye * 100).toFixed(0)}%, ${(k * 100).toFixed(0)}%)`,
    color: hexOf(c),
    totalInkCoverage: roundPy(total, 1),
    inkLimit: limit,
    withinLimit: total <= limit ? "Yes" : "No",
    richBlack: k > 0.9 && cy + ma + ye > 0.3 ? "Yes" : "No",
    ...gamutNote(c),
    note: "This is the simple RGB-to-CMYK formula, so it is a quick guide. Real print colour depends on the paper, the ink and the printer profile. Ask your printer for their total ink limit (often 240% to 320%).",
    inks: rows,
  };
}

const catDe = (d: number) =>
  d < 1
    ? "Not noticeable"
    : d < 2
      ? "Noticeable only at a close look"
      : d < 10
        ? "Noticeable at a glance"
        : d < 50
          ? "Clearly different"
          : "Almost opposite colours";

function colorDifferenceDeltaECalculator(o: Opts) {
  const a = colorOpt(o, "color_a", null, "first colour");
  const b = colorOpt(o, "color_b", null, "second colour");
  const main = o.choice("formula", ["ciede2000", "cie94", "cie76"] as const, "ciede2000");
  const la = rgbToLab(a),
    lb = rgbToLab(b);
  const vals: Record<string, number> = { cie76: deltaE76(la, lb), cie94: deltaE94(la, lb), ciede2000: deltaE2000(la, lb) };
  const names: Record<string, string> = { cie76: "CIE76 (Delta E*ab)", cie94: "CIE94 (graphic arts)", ciede2000: "CIEDE2000" };
  return {
    answer: `${vals[main].toFixed(2)} (${names[main]})`,
    firstColor: hexOf(a),
    secondColor: hexOf(b),
    deltaE: roundPy(vals[main], 3),
    formula: names[main],
    meaning: catDe(vals[main]),
    whitePoint: "D65",
    labFirst: `lab(${la[0].toFixed(2)} ${la[1].toFixed(2)} ${la[2].toFixed(2)})`,
    labSecond: `lab(${lb[0].toFixed(2)} ${lb[1].toFixed(2)} ${lb[2].toFixed(2)})`,
    note: "Below 1 most people cannot see a difference. Around 2 you notice it when the colours sit side by side. CIEDE2000 matches human vision best.",
    allFormulas: Object.entries(vals).map(([k, v]) => ({ formula: names[k], deltaE: roundPy(v, 3), meaning: catDe(v) })),
  };
}

type RawColorFn = (o: Opts) => ReturnType<ReportEngine>;
const RAW: Record<string, RawColorFn> = {
  "color-harmony-generator": colorHarmonyGenerator,
  "tints-and-shades-generator": tintsAndShadesGenerator,
  "color-blindness-simulator": colorBlindnessSimulator,
  "accessible-text-color-finder": accessibleTextColorFinder,
  "css-named-color-lookup": cssNamedColorLookup,
  "brand-palette-export-generator": brandPaletteExportGenerator,
  "color-contrast-matrix-checker": colorContrastMatrixChecker,
  "color-mixer-blender": colorMixerBlender,
  "color-inverter-complement": colorInverterComplement,
  "color-brightness-saturation-adjuster": colorBrightnessSaturationAdjuster,
  "color-temperature-kelvin-converter": colorTemperatureKelvinConverter,
  "alpha-rgba-to-hex-flattener": alphaRgbaToHexFlattener,
  "css-gradient-generator": cssGradientGenerator,
  "gradient-midpoint-steps-generator": gradientMidpointStepsGenerator,
  "css-mesh-gradient-generator": cssMeshGradientGenerator,
  "color-swatch-card-generator": colorSwatchCardGenerator,
  "color-picker-inspector": colorPickerInspector,
  "oklch-oklab-color-converter": oklchOklabColorConverter,
  "lab-lch-color-converter": labLchColorConverter,
  "hsv-hsb-color-converter": hsvHsbColorConverter,
  "cmyk-ink-coverage-calculator": cmykInkCoverageCalculator,
  "color-difference-delta-e-calculator": colorDifferenceDeltaECalculator,
};

export const COLOR_ENGINES: Record<string, ReportEngine> = pickSlugs(
  Object.fromEntries(Object.entries(RAW).map(([k, fn]) => [k, (input) => fn(new Opts(input.options))])),
  CLIENT_CATALOG_SLUGS["color-tools"],
);
