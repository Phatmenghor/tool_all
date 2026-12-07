/* Unit Conversion Tools (28), ported from shadowtools-worker/app/tools/unit_*.py.
 * 50-digit decimal maths with exact definitions (unit-data.json is exported from unit_data.py by scripts/export_py_data.py),
 * one table-driven `linear` converter for 22 tools and dedicated engines for temperature, CSS, DPI, sound, cooking, sizes, paper and SI prefixes. */
import DecimalBase from "decimal.js";
import { ClientToolError, noFiles, optBool, optStr, type Options, type ReportData, type ReportEngine } from "../shared/report";
import RAW from "./unit-data.json";

const X = DecimalBase.clone({ precision: 50, rounding: DecimalBase.ROUND_HALF_EVEN, toExpNeg: -9e15, toExpPos: 9e15 });
type Dec = InstanceType<typeof X>;
const HALF_UP = DecimalBase.ROUND_HALF_UP;

type UnitRow = [string, string, string, string | null, string?];
type Spec = { default: string[]; example?: unknown; positive?: boolean; nonneg?: boolean; kind?: string; quantities: Record<string, { base: string; units: UnitRow[] }> };
const DATA = RAW as unknown as {
  U: Record<string, Spec>;
  INGREDIENTS: Record<string, [string, string]>;
  GAS_MARKS: [string, number][];
  CLOTHING_TYPES: [string, string][];
  PAPER: Record<string, [string, number | string, number | string]>;
  SOUND_MODES: [string, string][];
  SOUND_LEVELS: [number, string][];
};

const MAX_ABS = new X("1e60");
const MAX_TOKEN = 80;
const DEFAULT_DIGITS = 12;
const PI = new X("3.14159265358979323846264338327950288419716939937510582097494");
const NUM_RE = /^[+-]?(?:\d[\d,_ ]*(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?$/;
const ABS_ZERO_C = new X("-273.15");

const err = (code: string, message: string) => new ClientToolError(code, message);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ------------------------------------------------------------------------------------------------- numbers
function parseNum(raw: unknown, label = "the value", lim: { lo?: number; hi?: number; integer?: boolean } = {}): Dec {
  if (typeof raw === "boolean") throw err("INVALID_NUMBER", `${cap(label)} must be a number, not true/false.`);
  let d: Dec;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) throw err("INVALID_NUMBER", `${cap(label)} must be a finite number.`);
    d = new X(String(raw));
  } else {
    const s = String(raw).trim();
    if (s.length > MAX_TOKEN || !NUM_RE.test(s)) {
      throw err("INVALID_NUMBER", `${cap(label)} must be a plain number such as 12.5 or 1e6 (no words, NaN or Infinity).`);
    }
    d = new X(s.replace(/[,_ ]/g, ""));
  }
  if (!d.isFinite()) throw err("INVALID_NUMBER", `${cap(label)} must be a finite number (not NaN or Infinity).`);
  if (d.abs().gt(MAX_ABS)) throw err("INVALID_RANGE", `${cap(label)} is too large (the limit is 1e60).`);
  if (lim.integer && !d.isInteger()) throw err("INVALID_RANGE", `${cap(label)} must be a whole number.`);
  if (lim.lo !== undefined && d.lt(lim.lo)) throw err("INVALID_RANGE", `${cap(label)} must be at least ${lim.lo}.`);
  if (lim.hi !== undefined && d.gt(lim.hi)) throw err("INVALID_RANGE", `${cap(label)} must be at most ${lim.hi}.`);
  return d;
}

function num(o: Options, name = "value", label = "the value", lim: { def?: number; lo?: number; hi?: number; integer?: boolean } = {}): Dec {
  const raw = o[name];
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) {
    if (lim.def !== undefined) return new X(String(lim.def));
    throw new ClientToolError("MISSING_OPTION", `Please enter ${label}.`);
  }
  return parseNum(raw, label, lim);
}

function positive(o: Options, name: string, label: string, def?: number, hi?: number): Dec {
  const d = num(o, name, label, { def });
  if (d.lte(0)) throw err("INVALID_RANGE", `${cap(label)} must be greater than zero.`);
  if (hi !== undefined && d.gt(hi)) throw err("INVALID_RANGE", `${cap(label)} must be at most ${hi}.`);
  return d;
}

const digits = (o: Options) => num(o, "digits", "the number of significant digits", { def: DEFAULT_DIGITS, lo: 3, hi: 30, integer: true }).toNumber();

/** `uc.fmt`: significant-digit text, scientific notation for tiny and huge values. */
export function fmt(d: Dec, sig = DEFAULT_DIGITS): string {
  if (d.isZero()) return "0";
  const r = d.toSignificantDigits(sig, DecimalBase.ROUND_HALF_EVEN);
  const exp = r.e;
  if (exp >= -7 && exp < 21) {
    let s = r.toFixed();
    if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s || "0";
  }
  return r.toExponential();
}

const sci = (d: Dec, sig = DEFAULT_DIGITS) => (d.isZero() ? "0" : d.toSignificantDigits(sig, DecimalBase.ROUND_HALF_EVEN).toExponential());

const EV = new Map<string, Dec>();
/** Exact value of a factor text such as '0.45359237*9.80665/0.00064516' or '180/pi'. */
export function ev(expr: string): Dec {
  const hit = EV.get(expr);
  if (hit) return hit;
  const toks = expr.replace(/ /g, "").match(/\*|\/|pi|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? [];
  let val: Dec | null = null;
  let op = "*";
  for (const t of toks) {
    if (t === "*" || t === "/") {
      op = t;
      continue;
    }
    const x = t === "pi" ? PI : new X(t);
    val = val === null ? x : op === "*" ? val.mul(x) : val.div(x);
  }
  EV.set(expr, val!);
  return val!;
}

// ------------------------------------------------------------------------------------------------- units
interface Unit {
  qty: string;
  key: string;
  symbol: string;
  label: string;
  factor: string;
  inv: boolean;
}
const unitName = (u: Unit) => (u.symbol ? `${u.label} (${u.symbol})` : u.label);

const UNITS = new Map<string, Unit[]>();
function units(slug: string): Unit[] {
  let us = UNITS.get(slug);
  if (!us) {
    us = [];
    for (const [qty, q] of Object.entries(DATA.U[slug].quantities)) {
      for (const row of q.units) us.push({ qty, key: row[0], symbol: row[1], label: row[2], factor: row[3] ?? "", inv: row.length > 4 && row[4] === "inv" });
    }
    UNITS.set(slug, us);
  }
  return us;
}

function findUnit(slug: string, text: unknown, which: string, pool?: Unit[]): Unit {
  const us = pool ?? units(slug);
  const s = text === null || text === undefined ? "" : String(text).trim().replace(/μ/g, "µ");
  if (!s || s.length > 40) throw err("INVALID_UNIT", `Unknown ${which} unit. Pick one from the list.`);
  for (const test of [(u: Unit) => u.key === s, (u: Unit) => !!u.symbol && u.symbol === s]) {
    const hit = us.filter(test);
    if (hit.length === 1) return hit[0];
  }
  const low = s.toLowerCase();
  for (const test of [(u: Unit) => u.key.toLowerCase() === low, (u: Unit) => !!u.symbol && u.symbol.toLowerCase() === low]) {
    const hit = us.filter(test);
    if (hit.length === 1) return hit[0];
    if (hit.length > 1) {
      throw err("INVALID_UNIT", `The ${which} unit '${s}' is ambiguous (${hit.map((h) => h.symbol || h.key).join(", ")}). Use the exact unit name from the list.`);
    }
  }
  throw err("INVALID_UNIT", `Unknown ${which} unit '${s.slice(0, 20)}'. Pick one from the list.`);
}

function unitOpts(o: Options, slug: string, pool?: Unit[]): [Unit, Unit] {
  const d = DATA.U[slug].default;
  const f = findUnit(slug, optStr(o, "from_unit", d[0]), "from", pool);
  const t = findUnit(slug, optStr(o, "to_unit", d.length > 1 ? d[1] : d[0]), "to", pool);
  return [f, t];
}

const toBase = (v: Dec, u: Unit) => (u.inv ? ev(u.factor).div(v) : v.mul(ev(u.factor)));
const fromBase = (b: Dec, u: Unit) => (u.inv ? ev(u.factor).div(b) : b.div(ev(u.factor)));

function checkSign(slug: string, v: Dec) {
  const sp = DATA.U[slug];
  if (sp.positive && v.lte(0)) throw err("INVALID_RANGE", "The value must be greater than zero (a fuel economy of zero or less cannot be converted).");
  if (sp.nonneg && v.lt(0)) throw err("INVALID_RANGE", "The value cannot be negative for this kind of measurement.");
}

const table = (slug: string, base: Dec, qty: string, sig: number) =>
  units(slug).filter((u) => u.qty === qty).map((u) => ({ unit: u.label, symbol: u.symbol || "-", value: fmt(fromBase(base, u), sig) }));

type Extra = (v: Dec, f: Unit, t: Unit, base: Dec, out: Dec, sig: number) => ReportData;

/** Generic exact converter for every table-driven tool. */
function linear(slug: string, o: Options, extra?: Extra, notes: Record<string, string> = {}): ReportData {
  const sig = digits(o);
  const [f, t] = unitOpts(o, slug);
  if (f.qty !== t.qty) {
    throw err("INVALID_UNIT", `Cannot convert ${f.qty.toLowerCase()} (${f.symbol}) to ${t.qty.toLowerCase()} (${t.symbol}): they measure different things. ` + (notes.mismatch ?? ""));
  }
  const v = num(o, "value", "the value");
  checkSign(slug, v);
  const base = toBase(v, f);
  const out = fromBase(base, t);
  const ratio = fromBase(toBase(new X(1), f), t);
  const spec = DATA.U[slug].quantities[f.qty];
  const inv = f.inv || t.inv;
  const data: ReportData = {
    answer: `${fmt(out, sig)} ${t.symbol}`.trim(),
    summary: `${fmt(v, sig)} ${f.symbol} = ${fmt(out, sig)} ${t.symbol}`.trim(),
    quantity: f.qty,
    value: fmt(v, sig),
    from: unitName(f),
    to: unitName(t),
    converted: fmt(out, sig),
    factor: !inv ? `1 ${f.symbol} = ${fmt(ratio, 15)} ${t.symbol}` : `Reciprocal units: ${f.symbol} and ${t.symbol} are converted through ${spec.base}`,
    formula: !inv
      ? `${fmt(v, sig)} ${f.symbol} × ${fmt(ratio, 15)} = ${fmt(out, sig)} ${t.symbol}`
      : t.inv
        ? `${t.symbol} = ${fmt(ev(t.factor), 15)} ÷ (${f.symbol} converted to ${spec.base})`
        : `${t.symbol} = ${fmt(ev(f.factor), 15)} ÷ ${f.symbol}`,
    baseUnit: spec.base,
    inBaseUnit: `${fmt(base, sig)} ${spec.base}`,
  };
  if (notes[f.qty]) data.note = notes[f.qty];
  if (extra) Object.assign(data, extra(v, f, t, base, out, sig));
  if (optBool(o, "all_units", true)) data.allUnits = table(slug, base, f.qty, sig);
  return data;
}

/** Wrap a converter as a no-file engine. */
const engine = (fn: (o: Options) => ReportData): ReportEngine => ({ options, files }) => {
  noFiles(files);
  return fn(options);
};
const lin = (slug: string, notes?: Record<string, string>, extra?: Extra) => engine((o) => linear(slug, o, extra, notes));

// ------------------------------------------------------------------------------------------------- temperature
const K = new X("273.15");
const N32 = new X(32);
const N459 = new X("459.67");
const TO_K: Record<string, (v: Dec) => Dec> = {
  C: (v) => v.add(K),
  F: (v) => v.add(N459).mul(5).div(9),
  K: (v) => v,
  R: (v) => v.mul(5).div(9),
  Re: (v) => v.mul(5).div(4).add(K),
};
const FROM_K: Record<string, (k: Dec) => Dec> = {
  C: (k) => k.sub(K),
  F: (k) => k.mul(9).div(5).sub(N459),
  K: (k) => k,
  R: (k) => k.mul(9).div(5),
  Re: (k) => k.sub(K).mul(4).div(5),
};
const TO_K_TEXT: Record<string, string> = { C: "K = °C + 273.15", F: "K = (°F + 459.67) × 5/9", K: "K = K", R: "K = °R × 5/9", Re: "K = °Ré × 5/4 + 273.15" };
const FROM_K_TEXT: Record<string, string> = { C: "°C = K − 273.15", F: "°F = K × 9/5 − 459.67", K: "K = K", R: "°R = K × 9/5", Re: "°Ré = (K − 273.15) × 4/5" };
const PAIR_TEXT: Record<string, string> = {
  "C>F": "°F = °C × 9/5 + 32", "F>C": "°C = (°F − 32) × 5/9", "C>K": "K = °C + 273.15", "K>C": "°C = K − 273.15",
  "F>K": "K = (°F − 32) × 5/9 + 273.15", "K>F": "°F = (K − 273.15) × 9/5 + 32",
};
const LANDMARKS: [string, string][] = [["Absolute zero", "-273.15"], ["Water freezes", "0"], ["Room temperature", "20"], ["Human body", "37"], ["Water boils (sea level)", "100"]];

const temperatureConverter = engine((o) => {
  const slug = "temperature-converter";
  const sig = digits(o);
  const [f, t] = unitOpts(o, slug);
  const v = num(o, "value", "the temperature");
  const k = TO_K[f.key](v);
  if (k.lt(0)) throw err("BELOW_ABSOLUTE_ZERO", `${fmt(v, sig)} ${f.symbol} is below absolute zero (0 K = −273.15 °C = −459.67 °F), which cannot exist.`);
  const out = FROM_K[t.key](k);
  const data: ReportData = {
    answer: `${fmt(out, sig)} ${t.symbol}`,
    summary: `${fmt(v, sig)} ${f.symbol} = ${fmt(out, sig)} ${t.symbol}`,
    quantity: "Temperature",
    value: fmt(v, sig),
    from: unitName(f),
    to: unitName(t),
    converted: fmt(out, sig),
    factor: "Temperature scales have different zero points, so one factor is not enough.",
    formula: PAIR_TEXT[`${f.key}>${t.key}`] ?? `${TO_K_TEXT[f.key]}, then ${FROM_K_TEXT[t.key]}`,
    baseUnit: "kelvin (K)",
    inBaseUnit: `${fmt(k, sig)} K`,
  };
  if (optBool(o, "all_units", true)) {
    data.allUnits = units(slug).map((u) => ({ unit: u.label, symbol: u.symbol, value: fmt(FROM_K[u.key](k), sig) }));
    data.landmarks = LANDMARKS.map(([point, c]) => {
      const cd = new X(c);
      return { point, celsius: fmt(cd), fahrenheit: fmt(FROM_K.F(TO_K.C(cd))), kelvin: fmt(TO_K.C(cd)) };
    });
  }
  return data;
});

// ------------------------------------------------------------------------------------------------- digital
function standard(u: Unit): string {
  if (["bit", "nibble", "byte", "bps", "Bps"].includes(u.key)) return "Basic unit";
  return u.key.includes("i") && (u.key.endsWith("iB") || u.key.endsWith("iBps")) ? "IEC binary (powers of 1,024)" : "SI decimal (powers of 1,000)";
}

function cssPx(o: Options): [Record<string, Dec>, [Dec, Dec, Dec, Dec]] {
  const root = positive(o, "base_font_px", "the root font size (rem)", 16, 10000);
  const parent = positive(o, "parent_font_px", "the parent font size (em and %)", 16, 10000);
  const vw = positive(o, "viewport_width_px", "the viewport width", 1920, 100000);
  const vh = positive(o, "viewport_height_px", "the viewport height", 1080, 100000);
  const inch = new X(96);
  return [
    {
      px: new X(1), pt: inch.div(72), pc: inch.div(6), in: inch, cm: inch.div("2.54"), mm: inch.div("25.4"), q: inch.div("101.6"),
      em: parent, rem: root, pct: parent.div(100), vw: vw.div(100), vh: vh.div(100), vmin: X.min(vw, vh).div(100), vmax: X.max(vw, vh).div(100),
    },
    [root, parent, vw, vh],
  ];
}

const cssTypographyUnitConverter = engine((o) => {
  const slug = "css-typography-unit-converter";
  const sig = digits(o);
  const [f, t] = unitOpts(o, slug);
  const v = num(o, "value", "the value");
  const [per, [root, parent, vw, vh]] = cssPx(o);
  const px = v.mul(per[f.key]);
  const out = px.div(per[t.key]);
  const ratio = per[f.key].div(per[t.key]);
  const data: ReportData = {
    answer: `${fmt(out, sig)} ${t.symbol}`,
    summary: `${fmt(v, sig)} ${f.symbol} = ${fmt(out, sig)} ${t.symbol}`,
    quantity: "CSS length",
    value: fmt(v, sig),
    from: unitName(f),
    to: unitName(t),
    converted: fmt(out, sig),
    factor: `1 ${f.symbol} = ${fmt(ratio, 15)} ${t.symbol}`,
    formula: `${fmt(v, sig)} ${f.symbol} × ${fmt(ratio, 15)} = ${fmt(out, sig)} ${t.symbol}`,
    baseUnit: "pixel (px)",
    inBaseUnit: `${fmt(px, sig)} px`,
    context: `rem = ${fmt(root)} px, em and % = ${fmt(parent)} px, viewport = ${fmt(vw)} × ${fmt(vh)} px`,
    note: "Absolute CSS units follow the web standard (1 in = 96 px = 72 pt), so cm, mm and in are not guaranteed to match a physical ruler on screen.",
  };
  if (optBool(o, "all_units", true)) data.allUnits = units(slug).map((u) => ({ unit: u.label, symbol: u.symbol, value: fmt(px.div(per[u.key]), sig) }));
  return data;
});

const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a);

const resolutionDpiPpiConverter = engine((o) => {
  const slug = "resolution-dpi-ppi-converter";
  const sig = digits(o);
  const mode = optStr(o, "mode", "convert");
  if (mode !== "convert" && mode !== "screen_ppi") {
    throw err("INVALID_UNIT", "Unknown mode. Choose 'convert' (pixels, inches, cm at a DPI) or 'screen_ppi' (pixel density of a screen).");
  }
  if (mode === "screen_ppi") {
    const w = positive(o, "width_px", "the screen width in pixels", undefined, 100000);
    const h = positive(o, "height_px", "the screen height in pixels", undefined, 100000);
    const d = positive(o, "diagonal_in", "the screen diagonal in inches", undefined, 1000);
    const ppi = w.mul(w).add(h.mul(h)).sqrt().div(d);
    const widthIn = w.div(ppi);
    const heightIn = h.div(ppi);
    let ratio = "";
    if (w.isInteger() && h.isInteger()) {
      const [wi, hi] = [BigInt(w.toFixed(0)), BigInt(h.toFixed(0))];
      const g = gcd(wi, hi);
      ratio = `${wi / g}:${hi / g}`;
    }
    return {
      answer: `${fmt(ppi, sig)} PPI`,
      summary: `${fmt(w)} × ${fmt(h)} px on a ${fmt(d)} in screen = ${fmt(ppi, sig)} PPI`,
      mode: "Screen pixel density (PPI)",
      ppi: fmt(ppi, sig),
      megapixels: fmt(w.mul(h).div(ev("1000000")), sig),
      aspectRatio: ratio || "-",
      physicalWidthInches: fmt(widthIn, sig),
      physicalHeightInches: fmt(heightIn, sig),
      physicalWidthCm: fmt(widthIn.mul(ev("2.54")), sig),
      physicalHeightCm: fmt(heightIn.mul(ev("2.54")), sig),
      pixelPitchMm: fmt(ev("25.4").div(ppi), sig),
      formula: "PPI = √(width² + height²) ÷ diagonal",
    };
  }
  const dpi = positive(o, "dpi", "the resolution (DPI or PPI)", 300, 100000);
  const [f, t] = unitOpts(o, slug);
  const v = num(o, "value", "the value");
  if (v.lt(0)) throw err("INVALID_RANGE", "A length cannot be negative.");
  const per: Record<string, Dec> = { px: new X(1).div(dpi), in: new X(1), cm: new X(1).div("2.54"), mm: new X(1).div("25.4"), pt: new X(1).div(72) };
  const inches = v.mul(per[f.key]);
  const out = inches.div(per[t.key]);
  const ratio = per[f.key].div(per[t.key]);
  const data: ReportData = {
    answer: `${fmt(out, sig)} ${t.symbol}`,
    summary: `${fmt(v, sig)} ${f.symbol} at ${fmt(dpi)} DPI = ${fmt(out, sig)} ${t.symbol}`,
    quantity: "Print length",
    mode: "Convert at a DPI",
    value: fmt(v, sig),
    from: unitName(f),
    to: unitName(t),
    converted: fmt(out, sig),
    dpi: fmt(dpi),
    factor: `1 ${f.symbol} = ${fmt(ratio, 15)} ${t.symbol} at ${fmt(dpi)} DPI`,
    formula: `${fmt(v, sig)} ${f.symbol} × ${fmt(ratio, 15)} = ${fmt(out, sig)} ${t.symbol}`,
    baseUnit: "inch (in)",
    inBaseUnit: `${fmt(inches, sig)} in`,
    note: "Pixels = inches × DPI. Print at 300 DPI for sharp photos; 72 or 96 PPI is typical for screens.",
  };
  if (optBool(o, "all_units", true)) data.allUnits = units(slug).map((u) => ({ unit: u.label, symbol: u.symbol, value: fmt(inches.div(per[u.key]), sig) }));
  return data;
});

// ------------------------------------------------------------------------------------------------- SI prefixes
const metricSiPrefixConverter = engine((o) => {
  const slug = "metric-si-prefix-converter";
  const sig = digits(o);
  const [f, t] = unitOpts(o, slug);
  const v = num(o, "value", "the value");
  const base = v.mul(ev(f.factor));
  const out = base.div(ev(t.factor));
  const ratio = ev(f.factor).div(ev(t.factor));
  let best: [Unit, Dec] | null = null;
  for (const u of units(slug)) {
    if (["hecto", "deca", "deci", "centi"].includes(u.key)) continue;
    const q = base.isZero() ? null : base.div(ev(u.factor)).abs();
    if (q && q.gte(1) && q.lt(1000)) {
      best = [u, base.div(ev(u.factor))];
      break;
    }
  }
  const data: ReportData = {
    answer: t.symbol ? `${fmt(out, sig)} ${t.symbol}`.trim() : fmt(out, sig),
    summary: `${fmt(v, sig)} ${f.symbol || "(no prefix)"} = ${fmt(out, sig)} ${t.symbol || "(no prefix)"}`,
    quantity: "SI prefix",
    value: fmt(v, sig),
    from: unitName(f),
    to: unitName(t),
    converted: fmt(out, sig),
    factor: `1 ${f.label.split(" ")[0]} = ${sci(ratio, 15)} ${t.label.split(" ")[0]}`,
    formula: `${fmt(v, sig)} × ${sci(ratio, 15)} = ${fmt(out, sig)}`,
    baseUnit: "no prefix (×1)",
    inBaseUnit: fmt(base, sig),
    scientific: sci(base, sig),
  };
  if (best) data.suggestedPrefix = `${fmt(best[1], sig)} ${best[0].symbol || "(no prefix)"}`;
  if (optBool(o, "all_units", true)) data.allUnits = units(slug).map((u) => ({ unit: u.label, symbol: u.symbol || "-", value: fmt(base.div(ev(u.factor)), sig) }));
  return data;
});

// ------------------------------------------------------------------------------------------------- sound
const REF_P = new X("0.00002");
const REF_I = new X("1e-12");
const MODE_LABEL = Object.fromEntries(DATA.SOUND_MODES);
const pow10 = (x: Dec) => new X(10).pow(x);
function needPos(v: Dec, label: string): Dec {
  if (v.lte(0)) throw err("INVALID_RANGE", `${cap(label)} must be greater than zero to take a logarithm.`);
  return v;
}
function nearestLevel(db: Dec): string {
  let best = DATA.SOUND_LEVELS[0];
  for (const r of DATA.SOUND_LEVELS) if (new X(r[0]).sub(db).abs().lt(new X(best[0]).sub(db).abs())) best = r;
  return `about ${best[0]} dB: ${best[1]}`;
}

const soundDecibelConverter = engine((o) => {
  const sig = digits(o);
  const mode = optStr(o, "mode", "spl_to_pa")!;
  if (!(mode in MODE_LABEL)) throw err("INVALID_UNIT", "Unknown conversion mode. Pick one from the list.");
  const v = num(o, "value", "the value");
  const dbIn = ["spl_to_pa", "spl_to_intensity", "db_to_power", "db_to_voltage", "dbm_to_mw", "dbm_to_dbw", "dbw_to_dbm"].includes(mode);
  if (dbIn && v.abs().gt(400)) throw err("INVALID_RANGE", "Decibel values must be between -400 and 400.");
  let spl: Dec | null = null;
  let out: Dec;
  let unit: string;
  let formula: string;
  switch (mode) {
    case "spl_to_pa":
      [out, unit, formula, spl] = [REF_P.mul(pow10(v.div(20))), "Pa", "p = 20 µPa × 10^(dB ÷ 20)", v];
      break;
    case "pa_to_spl":
      [out, unit, formula] = [needPos(v, "the sound pressure").div(REF_P).log(10).mul(20), "dB SPL", "dB = 20 × log10(p ÷ 20 µPa)"];
      spl = out;
      break;
    case "spl_to_intensity":
      [out, unit, formula, spl] = [REF_I.mul(pow10(v.div(10))), "W/m²", "I = 10⁻¹² W/m² × 10^(dB ÷ 10)", v];
      break;
    case "intensity_to_spl":
      [out, unit, formula] = [needPos(v, "the sound intensity").div(REF_I).log(10).mul(10), "dB", "dB = 10 × log10(I ÷ 10⁻¹² W/m²)"];
      spl = out;
      break;
    case "db_to_power":
      [out, unit, formula] = [pow10(v.div(10)), "× power ratio", "ratio = 10^(dB ÷ 10)"];
      break;
    case "power_to_db":
      [out, unit, formula] = [needPos(v, "the power ratio").log(10).mul(10), "dB", "dB = 10 × log10(ratio)"];
      break;
    case "db_to_voltage":
      [out, unit, formula] = [pow10(v.div(20)), "× voltage ratio", "ratio = 10^(dB ÷ 20)"];
      break;
    case "voltage_to_db":
      [out, unit, formula] = [needPos(v, "the voltage ratio").log(10).mul(20), "dB", "dB = 20 × log10(ratio)"];
      break;
    case "dbm_to_mw":
      [out, unit, formula] = [pow10(v.div(10)), "mW", "P(mW) = 10^(dBm ÷ 10)"];
      break;
    case "mw_to_dbm":
      [out, unit, formula] = [needPos(v, "the power").log(10).mul(10), "dBm", "dBm = 10 × log10(P in mW)"];
      break;
    case "dbm_to_dbw":
      [out, unit, formula] = [v.sub(30), "dBW", "dBW = dBm − 30"];
      break;
    default:
      [out, unit, formula] = [v.add(30), "dBm", "dBm = dBW + 30"];
  }
  const data: ReportData = {
    answer: `${fmt(out, sig)} ${unit}`,
    summary: `${fmt(v, sig)} → ${fmt(out, sig)} ${unit}`,
    mode: MODE_LABEL[mode],
    value: fmt(v, sig),
    converted: fmt(out, sig),
    unit,
    formula,
    factor: "Decibels are logarithmic: +10 dB = 10× the power, +20 dB = 10× the amplitude (voltage or pressure).",
  };
  if (spl !== null) {
    data.typicalSound = nearestLevel(spl);
    if (optBool(o, "all_units", true)) data.referenceLevels = DATA.SOUND_LEVELS.map(([db, text]) => ({ decibels: String(db), typicalSound: text }));
  }
  return data;
});

// ------------------------------------------------------------------------------------------------- cooking
const GAS: [Dec, Dec][] = DATA.GAS_MARKS.map(([m, c]) => [new X(m), new X(c)]);
const CUP_L = () => ev("0.2365882365");
const gasLabel = (m: Dec) => (m.eq("0.25") ? "1/4" : m.eq("0.5") ? "1/2" : fmt(m));

function oven(o: Options, f: Unit, t: Unit, v: Dec, sig: number): ReportData {
  let c: Dec;
  if (f.key === "oven_c") c = v;
  else if (f.key === "oven_f") c = v.sub(32).mul(5).div(9);
  else {
    const hit = GAS.filter(([m]) => m.eq(v));
    if (!hit.length) throw err("INVALID_RANGE", "Gas mark must be 1/4 (0.25), 1/2 (0.5) or a whole number from 1 to 9.");
    c = hit[0][1];
  }
  if (c.lt(ABS_ZERO_C)) throw err("BELOW_ABSOLUTE_ZERO", `${fmt(v, sig)} ${f.symbol} is below absolute zero, which cannot exist.`);
  let mark = GAS[0];
  for (const r of GAS) {
    const d = r[1].sub(c).abs().cmp(mark[1].sub(c).abs());
    if (d < 0 || (d === 0 && r[0].lt(mark[0]))) mark = r;
  }
  const exactMark = mark[1].eq(c);
  let out: Dec;
  let shown: string;
  if (t.key === "oven_c") [out, shown] = [c, `${fmt(c, sig)} °C`];
  else if (t.key === "oven_f") {
    out = c.mul(9).div(5).add(32);
    shown = `${fmt(out, sig)} °F`;
  } else [out, shown] = [mark[0], `Gas mark ${gasLabel(mark[0])}`];
  const data: ReportData = {
    answer: shown,
    summary: `${fmt(v, sig)} ${f.symbol} = ${shown}`,
    quantity: "Oven temperature",
    value: fmt(v, sig),
    from: unitName(f),
    to: unitName(t),
    converted: fmt(out, sig),
    factor: "°F = °C × 9/5 + 32; gas marks are fixed steps (for example gas mark 4 = 180 °C = 350 °F).",
    formula: `${fmt(v, sig)} ${f.symbol} → ${fmt(c, sig)} °C → ${shown}`,
    baseUnit: "degree Celsius (°C)",
    inBaseUnit: `${fmt(c, sig)} °C`,
  };
  if (t.key === "oven_gas" || t.key === "gas_mark") data.approximate = exactMark ? "No" : "Yes - nearest gas mark";
  if (optBool(o, "all_units", true)) {
    data.allUnits = [
      { unit: "Celsius", symbol: "°C", value: fmt(c, sig) },
      { unit: "Fahrenheit", symbol: "°F", value: fmt(c.mul(9).div(5).add(32), sig) },
      { unit: "Gas mark (nearest)", symbol: "gas", value: gasLabel(mark[0]) },
    ];
  }
  return data;
}

const cookingMeasurementConverter = engine((o) => {
  const slug = "cooking-measurement-converter";
  const sig = digits(o);
  const [f, t] = unitOpts(o, slug);
  const v = num(o, "value", "the amount");
  if (f.qty === "Oven temperature" || t.qty === "Oven temperature") {
    if (f.qty !== t.qty) throw err("INVALID_UNIT", "Oven temperatures (°C, °F, gas mark) can only be converted to other oven temperatures.");
    return oven(o, f, t, v, sig);
  }
  if (v.lt(0)) throw err("INVALID_RANGE", "An amount cannot be negative.");
  if (f.qty === t.qty) {
    return linear(slug, o, undefined, {
      Volume: "US cups, spoons and ounces are used (1 US cup = 236.5882365 mL); a metric cup is 250 mL.",
      Weight: "Ounces and pounds are avoirdupois.",
    });
  }
  const key = optStr(o, "ingredient", "none")!;
  if (key === "none" || !(key in DATA.INGREDIENTS)) {
    if (key !== "none") throw err("INVALID_UNIT", "Unknown ingredient. Pick one from the list.");
    throw err("INVALID_UNIT", "To convert between volume and weight, choose an ingredient (for example flour or sugar): a cup of flour and a cup of water weigh different amounts.");
  }
  const [name, gpcText] = DATA.INGREDIENTS[key];
  const gpc = new X(gpcText);
  let base: Dec;
  let baseLabel: string;
  let targetQty: string;
  if (f.qty === "Volume") {
    base = v.mul(ev(f.factor)).div(CUP_L()).mul(gpc).div(1000);
    [baseLabel, targetQty] = ["kilogram (kg)", "Weight"];
  } else {
    base = v.mul(ev(f.factor)).mul(1000).div(gpc).mul(CUP_L());
    [baseLabel, targetQty] = ["litre (L)", "Volume"];
  }
  const out = base.div(ev(t.factor));
  const data: ReportData = {
    answer: `${fmt(out, sig)} ${t.symbol}`,
    summary: `${fmt(v, sig)} ${f.symbol} of ${name.toLowerCase()} = ${fmt(out, sig)} ${t.symbol}`,
    quantity: `${f.qty} to ${targetQty.toLowerCase()}`,
    value: fmt(v, sig),
    from: unitName(f),
    to: unitName(t),
    converted: fmt(out, sig),
    ingredient: name,
    factor: `1 US cup of ${name.toLowerCase()} ≈ ${fmt(gpc)} g`,
    formula: `${fmt(v, sig)} ${f.symbol} of ${name.toLowerCase()} at ${fmt(gpc)} g per cup = ${fmt(out, sig)} ${t.symbol}`,
    baseUnit: baseLabel,
    inBaseUnit: `${fmt(base, sig)} ${baseLabel}`,
    note: "Ingredient weights are typical averages (scooped and levelled); packing, humidity and brand change them by 5-15%.",
  };
  if (optBool(o, "all_units", true)) data.allUnits = table(slug, base, targetQty, sig);
  return data;
});

// ------------------------------------------------------------------------------------------------- clothing and shoes
const CATS = Object.fromEntries(DATA.CLOTHING_TYPES) as Record<string, string>;
const SYSTEMS: Record<string, string[]> = {
  "mens-shoes": ["US", "UK", "EU", "CM"], "womens-shoes": ["US", "UK", "EU", "CM"], "womens-clothing": ["US", "UK", "EU", "LETTER"], "mens-tops": ["US", "UK", "EU", "LETTER"],
};
const LETTERS = ["XS", "S", "M", "L", "XL", "XXL"];
const REP: Record<string, number[]> = { "womens-clothing": [2, 6, 10, 14, 18, 22], "mens-tops": [34, 36, 40, 44, 48, 52] };
const CUT: Record<string, number[]> = { "womens-clothing": [3, 7, 11, 15, 19], "mens-tops": [35, 38, 42, 46, 50] };
const RANGE: Record<string, [number, number]> = { "womens-clothing": [0, 30], "mens-tops": [30, 70] };
const OFFSET: Record<string, Record<string, number>> = { "womens-clothing": { UK: 4, EU: 32 }, "mens-tops": { UK: 0, EU: 10 } };
const SHOE_C = new X("22.3");
const INCH_CM = new X("2.54");
const half = (x: Dec) => x.mul(2).toDecimalPlaces(0, HALF_UP).div(2);

function shoeCm(cat: string, system: string, v: Dec): Dec {
  const women = cat === "womens-shoes";
  if (system === "CM") return v;
  if (system === "EU") return v.div("1.5").sub("1.5");
  const us = system === "US" ? v : women ? v.add(2) : v.add(1);
  const menUs = women ? us.sub("1.5") : us;
  return menUs.add(SHOE_C).mul(INCH_CM).div(3);
}

function shoeFromCm(cat: string, system: string, cm: Dec): Dec {
  const women = cat === "womens-shoes";
  if (system === "CM") return cm;
  if (system === "EU") return cm.add("1.5").mul("1.5");
  const menUs = cm.div(INCH_CM).mul(3).sub(SHOE_C);
  const us = women ? menUs.add("1.5") : menUs;
  return system === "US" ? us : women ? us.sub(2) : us.sub(1);
}

function letterFor(cat: string, us: Dec): string {
  const i = CUT[cat].findIndex((c) => us.lte(c));
  return i >= 0 ? LETTERS[i] : LETTERS[LETTERS.length - 1];
}

const clothingShoeSizeConverter = engine((o) => {
  const sig = digits(o);
  const cat = optStr(o, "category", "mens-shoes")!;
  if (!(cat in CATS)) throw err("INVALID_UNIT", "Unknown size type. Choose men's shoes, women's shoes, women's clothing or men's tops.");
  const fs = (optStr(o, "from_system", "US") ?? "").toUpperCase();
  const ts = (optStr(o, "to_system", "EU") ?? "").toUpperCase();
  const allowed = SYSTEMS[cat];
  for (const [which, s] of [["from", fs], ["to", ts]]) {
    if (!allowed.includes(s)) {
      throw err("INVALID_UNIT", `The ${which} sizing system '${s.slice(0, 12)}' is not used for ${CATS[cat].toLowerCase()}. Choose one of: ${allowed.join(", ")}.`);
    }
  }
  const raw = o.value;
  const shoes = cat.endsWith("shoes");
  let us = new X(0);
  let cm = new X(0);
  let labelIn: string;
  if (fs === "LETTER") {
    const letter = raw !== null && raw !== undefined ? String(raw).trim().toUpperCase() : "";
    if (!LETTERS.includes(letter)) throw err("INVALID_UNIT", "Letter size must be one of XS, S, M, L, XL or XXL.");
    us = new X(REP[cat][LETTERS.indexOf(letter)]);
    labelIn = letter;
  } else {
    const v = raw !== null && raw !== undefined && String(raw).trim() !== "" ? parseNum(raw, "the size") : num(o, "value", "the size");
    if (v.lte(0)) throw err("INVALID_RANGE", "A size must be greater than zero.");
    labelIn = fmt(v, sig);
    if (shoes) cm = shoeCm(cat, fs, v);
    else us = fs === "US" ? v : v.sub(OFFSET[cat][fs]);
  }
  let rows: Record<string, Dec | string>;
  let extra: ReportData = {};
  let formula: string;
  if (shoes) {
    if (cm.lt(8) || cm.gt(40)) throw err("INVALID_RANGE", "That size is outside the range of real shoe sizes (foot lengths of 8 to 40 cm).");
    rows = Object.fromEntries(allowed.map((s) => [s, s !== "CM" ? half(shoeFromCm(cat, s, cm)) : cm.toDecimalPlaces(1, HALF_UP)]));
    extra = { footLengthCm: fmt(cm.toDecimalPlaces(1, HALF_UP)) };
    formula = "foot length (cm) → US = 3 × inches − 22.3 (men; women +1.5), UK = US − 1 (men) or US − 2 (women), EU = (cm + 1.5) × 1.5";
  } else {
    const [lo, hi] = RANGE[cat];
    if (us.lt(lo) || us.gt(hi)) throw err("INVALID_RANGE", `That size is outside the usual range for ${CATS[cat].toLowerCase()} (US ${lo} to ${hi}).`);
    rows = { US: us, UK: us.add(OFFSET[cat].UK), EU: us.add(OFFSET[cat].EU), LETTER: letterFor(cat, us) };
    formula = "UK = US + 4 and EU = US + 32 (women's clothing); UK = US and EU = US + 10 (men's tops); letters use the usual size bands";
  }
  const out = rows[ts];
  const shown = typeof out === "string" ? out : fmt(out, sig);
  const data: ReportData = {
    answer: ts !== "CM" ? `${ts === "LETTER" ? "Letter" : ts} ${shown}` : `${shown} cm`,
    summary: `${CATS[cat]}: ${fs} ${labelIn} = ${ts} ${shown}`,
    category: CATS[cat],
    from: `${fs} ${labelIn}`,
    to: ts,
    converted: shown,
    formula,
    ...extra,
    note: "Sizes are approximate: brands, countries and fits differ. Check the maker's own size chart, and measure your foot or body when buying online.",
  };
  if (optBool(o, "all_units", true)) {
    data.allSizes = Object.entries(rows).map(([s, r]) => ({
      system: s === "CM" ? "Foot length (cm)" : s === "LETTER" ? "Letter" : s,
      size: typeof r === "string" ? r : fmt(r, sig),
    }));
  }
  return data;
});

// ------------------------------------------------------------------------------------------------- paper
const PAPER_POOL: Unit[] = Object.entries(DATA.PAPER).map(([k, v]) => ({ qty: "Paper", key: k, symbol: k.toUpperCase(), label: v[0], factor: "1", inv: false }));
const MM_PER: Record<string, Dec> = { mm: new X(1), cm: new X(10), in: new X("25.4"), pt: new X("25.4").div(72) };
function dims(key: string, landscape: boolean): [Dec, Dec] {
  const [, w, h] = DATA.PAPER[key];
  const [wd, hd] = [new X(String(w)), new X(String(h))];
  return landscape ? [hd, wd] : [wd, hd];
}

const paperSizeConverter = engine((o) => {
  const slug = "paper-size-converter";
  const sig = digits(o);
  const a = findUnit(slug, optStr(o, "size", "a4"), "paper size", PAPER_POOL);
  const cmpRaw = optStr(o, "compare_to", "letter");
  const b = (cmpRaw ?? "").toLowerCase() === "none" ? null : findUnit(slug, cmpRaw, "comparison paper size", PAPER_POOL);
  const unit = optStr(o, "unit", "mm")!;
  if (!["mm", "cm", "in", "pt", "px"].includes(unit)) throw err("INVALID_UNIT", "Unknown unit. Choose mm, cm, in, pt or px.");
  const orient = optStr(o, "orientation", "portrait")!;
  if (orient !== "portrait" && orient !== "landscape") throw err("INVALID_UNIT", "Orientation must be portrait or landscape.");
  const dpi = positive(o, "dpi", "the resolution (DPI)", 300, 100000);
  const per: Record<string, Dec> = { ...MM_PER, px: new X("25.4").div(dpi) };
  const land = orient === "landscape";
  const [w, h] = dims(a.key, land);
  const name = DATA.PAPER[a.key][0];
  const [wu, hu] = [w.div(per[unit]), h.div(per[unit])];
  const data: ReportData = {
    answer: `${fmt(wu, sig)} × ${fmt(hu, sig)} ${unit}`,
    summary: `${name} (${orient}) = ${fmt(wu, sig)} × ${fmt(hu, sig)} ${unit}`,
    paper: name,
    orientation: orient,
    width: fmt(wu, sig),
    height: fmt(hu, sig),
    unit,
    widthMm: fmt(w, sig),
    heightMm: fmt(h, sig),
    widthInches: fmt(w.div(per.in), sig),
    heightInches: fmt(h.div(per.in), sig),
    widthPoints: fmt(w.div(per.pt), sig),
    heightPoints: fmt(h.div(per.pt), sig),
    pixelsAtDpi: `${fmt(w.div(per.px).toDecimalPlaces(0, HALF_UP))} × ${fmt(h.div(per.px).toDecimalPlaces(0, HALF_UP))} px at ${fmt(dpi)} DPI`,
    formula: "ISO 216 sizes (A, B, C) are exact millimetre sizes; US sizes are inches × 25.4 mm.",
  };
  if (b) {
    const [w2, h2] = dims(b.key, land);
    const pct = w.mul(h).div(w2.mul(h2)).sub(1).mul(100);
    const fit = X.min(w2.div(w), h2.div(h));
    const bName = DATA.PAPER[b.key][0];
    data.compareTo = bName;
    data.areaDifference = `${name} is ${fmt(pct.abs(), 4)}% ${pct.gte(0) ? "larger" : "smaller"} than ${bName}`;
    data.fitScalePercent = fmt(fit.mul(100), 5);
    data.fitNote = `To print ${name} on ${bName} without cropping, scale it to ${fmt(fit.mul(100), 4)}%.`;
  }
  if (optBool(o, "all_units", true)) {
    data.allSizes = Object.entries(DATA.PAPER).map(([k, [nm]]) => {
      const [ww, hh] = dims(k, land);
      return { paper: nm, width: fmt(ww.div(per[unit]), sig), height: fmt(hh.div(per[unit]), sig), unit };
    });
  }
  return data;
});

// ------------------------------------------------------------------------------------------------- registry
const storageExtra: Extra = (_v, f, t, base, _o, sig) => ({ fromStandard: standard(f), toStandard: standard(t), bits: fmt(base.mul(8), sig) });
const rateExtra: Extra = (_v, _f, _t, base, _o, sig) => ({ bytesPerSecond: fmt(base.div(8), sig), megabytesPerMinute: fmt(base.div(8).mul(60).div(ev("1000000")), sig) });
const frequencyExtra: Extra = (_v, _f, _t, base, _o, sig) =>
  base.gt(0) ? { periodSeconds: fmt(new X(1).div(base), sig), wavelengthMetres: fmt(ev("299792458").div(base), sig) } : {};

export const UNIT_ENGINES: Record<string, ReportEngine> = {
  "length-distance-converter": lin("length-distance-converter"),
  "weight-mass-converter": lin("weight-mass-converter", { Mass: "Mass is shown in avoirdupois units (1 lb = 0.45359237 kg); troy ounces and carats are for metals and gems." }),
  "temperature-converter": temperatureConverter,
  "area-converter": lin("area-converter"),
  "volume-capacity-converter": lin("volume-capacity-converter", { Volume: "US and imperial (UK) pints, quarts and gallons are different sizes, so each is labelled." }),
  "speed-velocity-converter": lin("speed-velocity-converter", { Speed: "Mach is shown at sea level and 15 °C (340.29 m/s); the real speed of sound changes with temperature and altitude." }),
  "angle-converter": lin("angle-converter"),
  "pressure-converter": lin("pressure-converter", { Pressure: "Values are absolute pressure. A gauge reading is the difference from the air around it (about 101.325 kPa at sea level)." }),
  "energy-work-converter": lin("energy-work-converter", { Energy: "Calories use the thermochemical definition (1 cal = 4.184 J); a food Calorie is a kilocalorie. BTU is the International Table BTU." }),
  "power-converter": lin("power-converter", { Power: "Mechanical horsepower is 745.7 W; metric horsepower (PS) is 735.49875 W." }),
  "force-converter": lin("force-converter", { Force: "Kilogram-force and pound-force use standard gravity (9.80665 m/s²)." }),
  "torque-converter": lin("torque-converter"),
  "density-converter": lin("density-converter", { Density: "Water at about 4 °C is 1 g/cm³ = 1000 kg/m³ = 62.43 lb/ft³." }),
  "flow-rate-converter": lin("flow-rate-converter"),
  "frequency-converter": lin("frequency-converter", { Frequency: "Wavelength is for a wave travelling at the speed of light (radio, light); sound waves are much slower." }, frequencyExtra),
  "fuel-economy-converter": lin(
    "fuel-economy-converter",
    { "Fuel economy": "US and UK (imperial) gallons are different sizes, so mpg (US) and mpg (UK) differ by about 20%." },
    () => ({ costNote: "Lower is better for L/100 km and gal/100 mi; higher is better for km/L and mpg." }),
  ),
  "data-storage-converter": lin(
    "data-storage-converter",
    { "Data size": "Decimal (SI) units: 1 GB = 1,000,000,000 bytes. Binary (IEC) units: 1 GiB = 1,073,741,824 bytes (1,024³). Drives are sold in GB, operating systems often show GiB." },
    storageExtra,
  ),
  "data-transfer-rate-converter": lin(
    "data-transfer-rate-converter",
    { "Transfer rate": "Internet speeds are in bits per second (Mbit/s); download tools show bytes per second (MB/s). 8 bits = 1 byte, so 100 Mbit/s = 12.5 MB/s." },
    rateExtra,
  ),
  "css-typography-unit-converter": cssTypographyUnitConverter,
  "resolution-dpi-ppi-converter": resolutionDpiPpiConverter,
  "electrical-unit-converter": lin("electrical-unit-converter", {
    mismatch: "Pick two units of the same electrical quantity (for example volts and millivolts, or mAh and Ah).",
    Charge: "mAh and Ah are battery charge: 1 mAh = 3.6 coulombs (1,000 mAh = 1 Ah).",
  }),
  "luminance-illuminance-converter": lin("luminance-illuminance-converter", {
    mismatch: "Illuminance (lux, foot-candle) is light arriving on a surface; luminance (cd/m², nit) is the brightness of a surface. They cannot be converted into each other without more information.",
    Illuminance: "Illuminance is light falling on a surface: 1 foot-candle = 10.7639 lux.",
    Luminance: "Luminance is surface brightness: phone and monitor brightness is quoted in nits (cd/m²).",
  }),
  "sound-decibel-converter": soundDecibelConverter,
  "radiation-dose-converter": lin("radiation-dose-converter", {
    mismatch: "Gray (absorbed dose), sievert (equivalent dose), becquerel (activity) and roentgen (exposure) measure different things. Converting between them needs the radiation type and tissue weighting, so only same-kind units are converted.",
    "Absorbed dose": "1 Gy = 100 rad.",
    "Equivalent dose": "1 Sv = 100 rem. For X-rays and gamma rays 1 Gy of absorbed dose is 1 Sv of equivalent dose, but not for other radiation.",
    Activity: "1 Ci = 37 GBq (exactly).",
    Exposure: "1 R = 0.000258 C/kg (exactly).",
  }),
  "cooking-measurement-converter": cookingMeasurementConverter,
  "clothing-shoe-size-converter": clothingShoeSizeConverter,
  "paper-size-converter": paperSizeConverter,
  "metric-si-prefix-converter": metricSiPrefixConverter,
};
