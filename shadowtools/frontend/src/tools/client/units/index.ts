/* Unit Conversion Tools (28), ported from shadowtools-worker/app/tools/unit_*.py.
 * 50-digit decimal maths with exact definitions (unit-data.json is exported from unit_data.py by scripts/export_py_data.py),
 * one table-driven `linear` converter for 22 tools and dedicated engines for temperature, CSS, DPI, sound, cooking, sizes, paper and SI prefixes. */
import DecimalBase from "decimal.js";
import { ClientToolError, noFiles, optBool, optStr, pickSlugs, type Options, type ReportData } from "../shared/report";
import type { ClientToolInput } from "@/tools/types";
import { CLIENT_CATEGORY_SLUGS } from "../slugs";
import RAW from "./unit-data.json";
import { runtimeT } from "@/i18n/runtime";
import { localizeCategoryText } from "@/i18n/category-text";

const X = DecimalBase.clone({ precision: 50, rounding: DecimalBase.ROUND_HALF_EVEN, toExpNeg: -9e15, toExpPos: 9e15 });
type Dec = InstanceType<typeof X>;

type UnitRow = [string, string, string, string | null, string?];
type Spec = {
  default: string[];
  example?: unknown;
  positive?: boolean;
  nonneg?: boolean;
  kind?: string;
  quantities: Record<string, { base: string; units: UnitRow[] }>;
};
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

const err = (code: string, message: string) => new ClientToolError(code, message);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Khmer wording the shared dictionaries lack: notes, the temperature remark and a few unit and quantity names. */
const khOn = () => typeof document !== "undefined" && document.documentElement.lang === "km";
const KH_OWN: Record<string, string> = {
  Volume: "មាឌ (ចំណុះ)",
  "Thou (mil) (mil)": "ធៅ (mil)",
  "Nibble (4 bits) (nibble)": "នីបប៊ល (៤ ប៊ីត) (nibble)",
  "Thou (mil)": "ធៅ (mil)",
  "Nibble (4 bits)": "នីបប៊ល (៤ ប៊ីត)",
  "Mass is shown in avoirdupois units (1 lb = 0.45359237 kg); troy ounces and carats are for metals and gems.":
    "ម៉ាសត្រូវបានបង្ហាញជាខ្នាត avoirdupois (1 lb = 0.45359237 kg); អោនស៍ troy និងការ៉ាត់សម្រាប់លោហធាតុ និងត្បូង។",
  "Temperature scales have different zero points, so one factor is not enough.":
    "មាត្រដ្ឋានសីតុណ្ហភាពមានចំណុចសូន្យខុសគ្នា ដូច្នេះមេគុណតែមួយមិនគ្រប់គ្រាន់ទេ។",
  "US and imperial (UK) pints, quarts and gallons are different sizes, so each is labelled.":
    "ពាក់កណ្ដាលលីត្រ ក្វាត និងហ្គាឡុងរបស់អាមេរិក និងអង់គ្លេស (imperial) មានទំហំខុសគ្នា ដូច្នេះមួយៗមានស្លាកសម្គាល់។",
  "Mach is shown at sea level and 15 °C (340.29 m/s); the real speed of sound changes with temperature and altitude.":
    "Mach បង្ហាញនៅកម្រិតទឹកសមុទ្រ និង 15 °C (340.29 m/s); ល្បឿនសំឡេងពិតប្រាកដប្រែប្រួលតាមសីតុណ្ហភាព និងកម្ពស់។",
  "Decimal (SI) units: 1 GB = 1,000,000,000 bytes. Binary (IEC) units: 1 GiB = 1,073,741,824 bytes (1,024³). Drives are sold in GB, operating systems often show GiB.":
    "ខ្នាតទសភាគ (SI): 1 GB = 1,000,000,000 បៃ។ ខ្នាតគោលពីរ (IEC): 1 GiB = 1,073,741,824 បៃ (1,024³)។ ដ្រាយលក់ជា GB ប៉ុន្តែប្រព័ន្ធប្រតិបត្តិការតែងបង្ហាញជា GiB។",
  "Absolute CSS units follow the web standard (1 in = 96 px = 72 pt), so cm, mm and in are not guaranteed to match a physical ruler on screen.":
    "ខ្នាត CSS ដាច់ខាត ធ្វើតាមស្តង់ដារវេប (1 in = 96 px = 72 pt) ដូច្នេះ cm, mm និង in មិនធានាថាត្រូវនឹងបន្ទាត់ពិតលើអេក្រង់ទេ។",
};
/** A unit, quantity or note name in the page language (the dropdowns use the same entries); English when there is none. */
const tx = (english: string) => {
  const own = khOn() ? KH_OWN[english] : undefined;
  if (own) return own;
  const out = localizeCategoryText(runtimeT, english);
  // The English entries are keyed without case ("metre (m)" would come back as "Metre (m)"), so keep our own wording.
  return /[\u1780-\u17ff]/.test(out) ? out : english;
};
const NOUNS: Record<string, string> = { "the value": "Value", "the temperature": "Temperature" };
/** The field name at the start of an error message, translated where the page language has a word for it. */
const named = (label: string) => {
  const noun = NOUNS[label];
  return noun && tx(noun) !== noun ? tx(noun) : cap(label);
};

// ------------------------------------------------------------------------------------------------- numbers
function parseNum(raw: unknown, label = "the value", lim: { lo?: number; hi?: number; integer?: boolean } = {}): Dec {
  if (typeof raw === "boolean") throw err("INVALID_NUMBER", runtimeT("engineErrors.units.mustBeANumberNotTrue", { cap: named(label) }));
  let d: Dec;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) throw err("INVALID_NUMBER", runtimeT("engineErrors.units.mustBeAFiniteNumber", { cap: named(label) }));
    d = new X(String(raw));
  } else {
    const s = String(raw).trim();
    if (s.length > MAX_TOKEN || !NUM_RE.test(s)) {
      throw err("INVALID_NUMBER", runtimeT("engineErrors.units.mustBeAPlainNumberSuch", { cap: named(label) }));
    }
    d = new X(s.replace(/[,_ ]/g, ""));
  }
  if (!d.isFinite()) throw err("INVALID_NUMBER", runtimeT("engineErrors.units.mustBeAFiniteNumberNot", { cap: named(label) }));
  if (d.abs().gt(MAX_ABS)) throw err("INVALID_RANGE", runtimeT("engineErrors.units.isTooLargeTheLimitIs", { cap: named(label) }));
  if (lim.integer && !d.isInteger()) throw err("INVALID_RANGE", runtimeT("engineErrors.units.mustBeAWholeNumber", { cap: named(label) }));
  if (lim.lo !== undefined && d.lt(lim.lo))
    throw err("INVALID_RANGE", runtimeT("engineErrors.units.mustBeAtLeast", { cap: named(label), lim: lim.lo }));
  if (lim.hi !== undefined && d.gt(lim.hi))
    throw err("INVALID_RANGE", runtimeT("engineErrors.units.mustBeAtMost", { cap: named(label), lim: lim.hi }));
  return d;
}

function num(
  o: Options,
  name = "value",
  label = "the value",
  lim: { def?: number; lo?: number; hi?: number; integer?: boolean } = {},
): Dec {
  const raw = o[name];
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) {
    if (lim.def !== undefined) return new X(String(lim.def));
    throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.units.pleaseEnter", { label }));
  }
  return parseNum(raw, label, lim);
}

function positive(o: Options, name: string, label: string, def?: number, hi?: number): Dec {
  const d = num(o, name, label, { def });
  if (d.lte(0)) throw err("INVALID_RANGE", runtimeT("engineErrors.units.mustBeGreaterThanZero", { cap: cap(label) }));
  if (hi !== undefined && d.gt(hi)) throw err("INVALID_RANGE", runtimeT("engineErrors.units.mustBeAtMost2", { cap: cap(label), hi }));
  return d;
}

const digits = (o: Options) =>
  num(o, "digits", "the number of significant digits", { def: DEFAULT_DIGITS, lo: 3, hi: 30, integer: true }).toNumber();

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
/** The name without its symbol, for the "Unit" column of the all-units table. */
const unitLabel = (u: Unit) => {
  const full = tx(unitName(u));
  return full === unitName(u) ? u.label : full.replace(` (${u.symbol})`, "");
};
// "Volume" is translated elsewhere as loudness, which is the wrong word for capacity.
const quantityName = (qty: string) => (qty === "Volume" && !khOn() ? qty : tx(qty));

const UNITS = new Map<string, Unit[]>();
function units(slug: string): Unit[] {
  let us = UNITS.get(slug);
  if (!us) {
    us = [];
    for (const [qty, q] of Object.entries(DATA.U[slug].quantities)) {
      for (const row of q.units)
        us.push({ qty, key: row[0], symbol: row[1], label: row[2], factor: row[3] ?? "", inv: row.length > 4 && row[4] === "inv" });
    }
    UNITS.set(slug, us);
  }
  return us;
}

function findUnit(slug: string, text: unknown, which: string, pool?: Unit[]): Unit {
  const us = pool ?? units(slug);
  const s = text === null || text === undefined ? "" : String(text).trim().replace(/μ/g, "µ");
  if (!s || s.length > 40) throw err("INVALID_UNIT", runtimeT("engineErrors.units.unknownUnitPickOneFromThe", { which }));
  for (const test of [(u: Unit) => u.key === s, (u: Unit) => !!u.symbol && u.symbol === s]) {
    const hit = us.filter(test);
    if (hit.length === 1) return hit[0];
  }
  const low = s.toLowerCase();
  for (const test of [(u: Unit) => u.key.toLowerCase() === low, (u: Unit) => !!u.symbol && u.symbol.toLowerCase() === low]) {
    const hit = us.filter(test);
    if (hit.length === 1) return hit[0];
    if (hit.length > 1) {
      throw err(
        "INVALID_UNIT",
        runtimeT("engineErrors.units.theUnitIsAmbiguousUseThe", { which, s, hit: hit.map((h) => h.symbol || h.key).join(", ") }),
      );
    }
  }
  throw err("INVALID_UNIT", runtimeT("engineErrors.units.unknownUnitPickOneFromThe2", { which, s: s.slice(0, 20) }));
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
  if (sp.positive && v.lte(0)) throw err("INVALID_RANGE", runtimeT("engineErrors.units.theValueMustBeGreaterThan"));
  if (sp.nonneg && v.lt(0)) throw err("INVALID_RANGE", runtimeT("engineErrors.units.theValueCannotBeNegativeFor"));
}

const table = (slug: string, base: Dec, qty: string, sig: number) =>
  units(slug)
    .filter((u) => u.qty === qty)
    .map((u) => ({ unit: unitLabel(u), symbol: u.symbol || "-", value: fmt(fromBase(base, u), sig) }));

type Extra = (v: Dec, f: Unit, t: Unit, base: Dec, out: Dec, sig: number) => ReportData;

/** Generic exact converter for every table-driven tool. */
function linear(slug: string, o: Options, extra?: Extra, notes: Record<string, string> = {}): ReportData {
  const sig = digits(o);
  const [f, t] = unitOpts(o, slug);
  if (f.qty !== t.qty) {
    throw err(
      "INVALID_UNIT",
      `Cannot convert ${f.qty.toLowerCase()} (${f.symbol}) to ${t.qty.toLowerCase()} (${t.symbol}): they measure different things. ` +
        (notes.mismatch ?? ""),
    );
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
    quantity: quantityName(f.qty),
    value: fmt(v, sig),
    from: tx(unitName(f)),
    to: tx(unitName(t)),
    converted: fmt(out, sig),
    factor: !inv
      ? `1 ${f.symbol} = ${fmt(ratio, 15)} ${t.symbol}`
      : `Reciprocal units: ${f.symbol} and ${t.symbol} are converted through ${spec.base}`,
    formula: !inv
      ? `${fmt(v, sig)} ${f.symbol} × ${fmt(ratio, 15)} = ${fmt(out, sig)} ${t.symbol}`
      : t.inv
        ? `${t.symbol} = ${fmt(ev(t.factor), 15)} ÷ (${f.symbol} converted to ${spec.base})`
        : `${t.symbol} = ${fmt(ev(f.factor), 15)} ÷ ${f.symbol}`,
    baseUnit: tx(spec.base),
    inBaseUnit: `${fmt(base, sig)} ${tx(spec.base)}`,
  };
  if (notes[f.qty]) data.note = tx(notes[f.qty]);
  if (extra) Object.assign(data, extra(v, f, t, base, out, sig));
  if (optBool(o, "all_units", true)) data.allUnits = table(slug, base, f.qty, sig);
  return data;
}

/** Wrap a converter as a no-file engine. */
const engine =
  (fn: (o: Options) => ReportData): ((input: ClientToolInput) => ReportData) =>
  ({ options, files }) => {
    noFiles(files);
    return fn(options);
  };
const lin = (slug: string, notes?: Record<string, string>, extra?: Extra) => engine((o) => linear(slug, o, extra, notes));

// ------------------------------------------------------------------------------------------------- temperature
const K = new X("273.15");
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
const TO_K_TEXT: Record<string, string> = {
  C: "K = °C + 273.15",
  F: "K = (°F + 459.67) × 5/9",
  K: "K = K",
  R: "K = °R × 5/9",
  Re: "K = °Ré × 5/4 + 273.15",
};
const FROM_K_TEXT: Record<string, string> = {
  C: "°C = K − 273.15",
  F: "°F = K × 9/5 − 459.67",
  K: "K = K",
  R: "°R = K × 9/5",
  Re: "°Ré = (K − 273.15) × 4/5",
};
const PAIR_TEXT: Record<string, string> = {
  "C>F": "°F = °C × 9/5 + 32",
  "F>C": "°C = (°F − 32) × 5/9",
  "C>K": "K = °C + 273.15",
  "K>C": "°C = K − 273.15",
  "F>K": "K = (°F − 32) × 5/9 + 273.15",
  "K>F": "°F = (K − 273.15) × 9/5 + 32",
};
const LANDMARKS: [string, string][] = [
  ["Absolute zero", "-273.15"],
  ["Water freezes", "0"],
  ["Room temperature", "20"],
  ["Human body", "37"],
  ["Water boils (sea level)", "100"],
];

const temperatureConverter = engine((o) => {
  const slug = "temperature-converter";
  const sig = digits(o);
  const [f, t] = unitOpts(o, slug);
  const v = num(o, "value", "the temperature");
  const k = TO_K[f.key](v);
  if (k.lt(0)) throw err("BELOW_ABSOLUTE_ZERO", runtimeT("engineErrors.units.isBelowAbsoluteZero0K", { fmt: fmt(v, sig), f: f.symbol }));
  const out = FROM_K[t.key](k);
  const data: ReportData = {
    answer: `${fmt(out, sig)} ${t.symbol}`,
    summary: `${fmt(v, sig)} ${f.symbol} = ${fmt(out, sig)} ${t.symbol}`,
    quantity: tx("Temperature"),
    value: fmt(v, sig),
    from: tx(unitName(f)),
    to: tx(unitName(t)),
    converted: fmt(out, sig),
    factor: tx("Temperature scales have different zero points, so one factor is not enough."),
    formula: PAIR_TEXT[`${f.key}>${t.key}`] ?? `${TO_K_TEXT[f.key]}, then ${FROM_K_TEXT[t.key]}`,
    baseUnit: tx("kelvin (K)"),
    inBaseUnit: `${fmt(k, sig)} K`,
  };
  if (optBool(o, "all_units", true)) {
    data.allUnits = units(slug).map((u) => ({ unit: unitLabel(u), symbol: u.symbol, value: fmt(FROM_K[u.key](k), sig) }));
    data.landmarks = LANDMARKS.map(([point, c]) => {
      const cd = new X(c);
      return { point: tx(point), celsius: fmt(cd), fahrenheit: fmt(FROM_K.F(TO_K.C(cd))), kelvin: fmt(TO_K.C(cd)) };
    });
  }
  return data;
});

// ------------------------------------------------------------------------------------------------- digital
function standard(u: Unit): string {
  if (["bit", "nibble", "byte", "bps", "Bps"].includes(u.key)) return "Basic unit";
  return u.key.includes("i") && (u.key.endsWith("iB") || u.key.endsWith("iBps"))
    ? "IEC binary (powers of 1,024)"
    : "SI decimal (powers of 1,000)";
}

function cssPx(o: Options): [Record<string, Dec>, [Dec, Dec, Dec, Dec]] {
  const root = positive(o, "base_font_px", "the root font size (rem)", 16, 10000);
  const parent = positive(o, "parent_font_px", "the parent font size (em and %)", 16, 10000);
  const vw = positive(o, "viewport_width_px", "the viewport width", 1920, 100000);
  const vh = positive(o, "viewport_height_px", "the viewport height", 1080, 100000);
  const inch = new X(96);
  return [
    {
      px: new X(1),
      pt: inch.div(72),
      pc: inch.div(6),
      in: inch,
      cm: inch.div("2.54"),
      mm: inch.div("25.4"),
      q: inch.div("101.6"),
      em: parent,
      rem: root,
      pct: parent.div(100),
      vw: vw.div(100),
      vh: vh.div(100),
      vmin: X.min(vw, vh).div(100),
      vmax: X.max(vw, vh).div(100),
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
    quantity: tx("CSS length"),
    value: fmt(v, sig),
    from: tx(unitName(f)),
    to: tx(unitName(t)),
    converted: fmt(out, sig),
    factor: `1 ${f.symbol} = ${fmt(ratio, 15)} ${t.symbol}`,
    formula: `${fmt(v, sig)} ${f.symbol} × ${fmt(ratio, 15)} = ${fmt(out, sig)} ${t.symbol}`,
    baseUnit: tx("pixel (px)"),
    inBaseUnit: `${fmt(px, sig)} px`,
    context: `rem = ${fmt(root)} px, em and % = ${fmt(parent)} px, viewport = ${fmt(vw)} × ${fmt(vh)} px`,
    note: tx(
      "Absolute CSS units follow the web standard (1 in = 96 px = 72 pt), so cm, mm and in are not guaranteed to match a physical ruler on screen.",
    ),
  };
  if (optBool(o, "all_units", true))
    data.allUnits = units(slug).map((u) => ({ unit: unitLabel(u), symbol: u.symbol, value: fmt(px.div(per[u.key]), sig) }));
  return data;
});

// ------------------------------------------------------------------------------------------------- SI prefixes

// ------------------------------------------------------------------------------------------------- sound

// ------------------------------------------------------------------------------------------------- cooking

// ------------------------------------------------------------------------------------------------- clothing and shoes

// ------------------------------------------------------------------------------------------------- paper

// ------------------------------------------------------------------------------------------------- registry
const storageExtra: Extra = (_v, f, t, base, _o, sig) => ({
  fromStandard: tx(standard(f)),
  toStandard: tx(standard(t)),
  bits: fmt(base.mul(8), sig),
});
export const UNIT_ENGINES = pickSlugs(
  {
    "length-distance-converter": lin("length-distance-converter"),
    "weight-mass-converter": lin("weight-mass-converter", {
      Mass: "Mass is shown in avoirdupois units (1 lb = 0.45359237 kg); troy ounces and carats are for metals and gems.",
    }),
    "temperature-converter": temperatureConverter,
    "area-converter": lin("area-converter"),
    "volume-capacity-converter": lin("volume-capacity-converter", {
      Volume: "US and imperial (UK) pints, quarts and gallons are different sizes, so each is labelled.",
    }),
    "speed-velocity-converter": lin("speed-velocity-converter", {
      Speed: "Mach is shown at sea level and 15 °C (340.29 m/s); the real speed of sound changes with temperature and altitude.",
    }),
    "data-storage-converter": lin(
      "data-storage-converter",
      {
        "Data size":
          "Decimal (SI) units: 1 GB = 1,000,000,000 bytes. Binary (IEC) units: 1 GiB = 1,073,741,824 bytes (1,024³). Drives are sold in GB, operating systems often show GiB.",
      },
      storageExtra,
    ),
    "css-typography-unit-converter": cssTypographyUnitConverter,
  },
  CLIENT_CATEGORY_SLUGS["unit-conversion-tools"],
);
