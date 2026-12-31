/* IEEE 754 Floating-Point Converter: exact BigInt rounding for binary16, binary32 and binary64 (no double rounding). */
import { ERR, fail, type Pair } from "../core/errors";
import { textTool, sel, type EncTool } from "../core/spec";

const T = (en: string, kh: string): Pair => [en, kh];

interface Fmt {
  name: string;
  exp: number;
  mant: number;
  bias: number;
}
const FORMATS: Record<string, Fmt> = {
  binary16: { name: "binary16", exp: 5, mant: 10, bias: 15 },
  binary32: { name: "binary32", exp: 8, mant: 23, bias: 127 },
  binary64: { name: "binary64", exp: 11, mant: 52, bias: 1023 },
};

const bl = (n: bigint): number => (n === 0n ? 0 : n.toString(2).length);
const MAX_INPUT_CHARS = 2000;
const MAX_EXP_DIGITS = 5000;

interface Rat {
  neg: boolean;
  num: bigint;
  den: bigint;
  /** -1 underflows to zero, 1 overflows to infinity, 0 is a normal value. */
  extreme: -1 | 0 | 1;
}

/** Parses a decimal literal into an exact rational. Absurd exponents are decided without building the huge power. */
function parseDecimal(s: string): Rat {
  const m = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(s);
  if (!m)
    fail("BAD_DECIMAL", ERR.badInput, { detail: `"${s.slice(0, 40)}" is not a decimal number (examples: 0.1, -2.5e-3, NaN, Infinity)` });
  const neg = m[1] === "-";
  const intDigits = m[2] ?? "";
  const frac = m[3] ?? m[4] ?? "";
  const digits = (intDigits + frac).replace(/^0+/, "");
  const expRaw = m[5] ? Number(m[5]) : 0;
  if (digits === "") return { neg, num: 0n, den: 1n, extreme: 0 };
  const exp10 = expRaw - frac.length;
  const magnitude = digits.length + exp10;
  if (!Number.isFinite(magnitude) || magnitude > MAX_EXP_DIGITS) return { neg, num: 1n, den: 1n, extreme: 1 };
  if (magnitude < -MAX_EXP_DIGITS) return { neg, num: 1n, den: 1n, extreme: -1 };
  const n = BigInt(digits);
  return exp10 >= 0 ? { neg, num: n * 10n ** BigInt(exp10), den: 1n, extreme: 0 } : { neg, num: n, den: 10n ** BigInt(-exp10), extreme: 0 };
}

interface Encoded {
  bits: bigint;
  exact: boolean;
}

/** Rounds num/den (> 0) to the nearest representable value (ties to even) and returns the bit pattern. */
function encodeRational(neg: boolean, num: bigint, den: bigint, f: Fmt): Encoded {
  const signBit = neg ? 1n << BigInt(f.exp + f.mant) : 0n;
  if (num === 0n) return { bits: signBit, exact: true };
  const emin = 1 - f.bias;
  const ge = (k: number): boolean => (k >= 0 ? num >= den << BigInt(k) : num << BigInt(-k) >= den);
  let e = bl(num) - bl(den);
  while (!ge(e)) e--;
  while (ge(e + 1)) e++;
  let eff = Math.max(e, emin);
  const s = f.mant - eff;
  const N = s >= 0 ? num << BigInt(s) : num;
  const D = s >= 0 ? den : den << BigInt(-s);
  let q = N / D;
  const r = N % D;
  const exact = r === 0n;
  if (2n * r > D || (2n * r === D && (q & 1n) === 1n)) q++;
  if (q === 1n << BigInt(f.mant + 1)) {
    q >>= 1n;
    eff++;
  }
  const expMax = (1n << BigInt(f.exp)) - 1n;
  if (eff > f.bias) return { bits: signBit | (expMax << BigInt(f.mant)), exact: false };
  const hidden = 1n << BigInt(f.mant);
  const expField = q >= hidden ? BigInt(eff + f.bias) : 0n;
  const frac = q >= hidden ? q - hidden : q;
  return { bits: signBit | (expField << BigInt(f.mant)) | frac, exact };
}

interface Decoded {
  neg: boolean;
  expField: bigint;
  frac: bigint;
  cls: "zero" | "subnormal" | "normal" | "infinity" | "nan";
  /** value = m * 2^k for finite numbers. */
  m: bigint;
  k: number;
}

function decode(bits: bigint, f: Fmt): Decoded {
  const mantMask = (1n << BigInt(f.mant)) - 1n;
  const frac = bits & mantMask;
  const expField = (bits >> BigInt(f.mant)) & ((1n << BigInt(f.exp)) - 1n);
  const neg = ((bits >> BigInt(f.exp + f.mant)) & 1n) === 1n;
  const expMax = (1n << BigInt(f.exp)) - 1n;
  if (expField === expMax) return { neg, expField, frac, cls: frac === 0n ? "infinity" : "nan", m: 0n, k: 0 };
  if (expField === 0n) return { neg, expField, frac, cls: frac === 0n ? "zero" : "subnormal", m: frac, k: 1 - f.bias - f.mant };
  return { neg, expField, frac, cls: "normal", m: frac | (1n << BigInt(f.mant)), k: Number(expField) - f.bias - f.mant };
}

/** Exact decimal expansion of m * 2^k (always terminates). */
function exactDecimal(m: bigint, k: number): string {
  if (m === 0n) return "0";
  if (k >= 0) return (m << BigInt(k)).toString();
  const digits = (m * 5n ** BigInt(-k)).toString().padStart(-k + 1, "0");
  const point = digits.length + k;
  const frac = digits.slice(point).replace(/0+$/, "");
  return frac ? `${digits.slice(0, point)}.${frac}` : digits.slice(0, point);
}

const numberOf = (d: Decoded): number => (d.neg ? -1 : 1) * Number(d.m) * 2 ** d.k;

/** Shortest decimal that round-trips to the same bit pattern in this format. */
function shortest(bits: bigint, d: Decoded, f: Fmt): string {
  if (d.cls === "nan") return "NaN";
  if (d.cls === "infinity") return d.neg ? "-Infinity" : "Infinity";
  if (d.cls === "zero") return d.neg ? "-0" : "0";
  const v = numberOf(d);
  if (f.name === "binary64") return String(v);
  for (let p = 1; p <= 17; p++) {
    const text = v.toExponential(p - 1);
    const r = parseDecimal(text);
    if (encodeRational(r.neg, r.num, r.den, f).bits === bits) return String(Number(text));
  }
  return String(v);
}

function bitsFor(text: string, type: "hex" | "binary", f: Fmt): bigint {
  const total = f.exp + f.mant + 1;
  const raw = text.replace(/[\s_:,]/g, "").replace(type === "hex" ? /^0x/i : /^0b/i, "");
  const want = type === "hex" ? total / 4 : total;
  if (raw === "") fail("EMPTY_INPUT", ERR.empty);
  if (!(type === "hex" ? /^[0-9a-fA-F]+$/ : /^[01]+$/).test(raw))
    fail("BAD_PATTERN", ERR.badInput, { detail: `the pattern is not valid ${type}` });
  if (type === "hex" ? raw.length > want : raw.length !== want) {
    fail("BAD_LENGTH", ["{f} needs exactly {n} {unit}, got {got}.", "{f} ត្រូវការ {n} {unit} ពិតប្រាកដ ប៉ុន្តែទទួលបាន {got}។"], {
      f: f.name,
      n: want,
      unit: type === "hex" ? "hex digits" : "bits",
      got: raw.length,
    });
  }
  if (type === "hex" && raw.length < want)
    fail(
      "BAD_LENGTH",
      [
        "{f} needs exactly {n} hex digits (use leading zeros), got {got}.",
        "{f} ត្រូវការ {n} ខ្ទង់ hex ពិតប្រាកដ (ប្រើសូន្យខាងមុខ) ប៉ុន្តែទទួលបាន {got}។",
      ],
      { f: f.name, n: want, got: raw.length },
    );
  return BigInt(type === "hex" ? `0x${raw}` : `0b${raw}`);
}

const hexOfBits = (b: bigint, f: Fmt): string =>
  `0x${b
    .toString(16)
    .padStart((f.exp + f.mant + 1) / 4, "0")
    .toUpperCase()}`;

function neighbour(bits: bigint, d: Decoded, f: Fmt, up: boolean): bigint | null {
  if (d.cls === "nan" || (d.cls === "infinity" && (d.neg ? !up : up))) return null;
  const signBit = 1n << BigInt(f.exp + f.mant);
  const mag = bits & (signBit - 1n);
  if (mag === 0n) return up ? 1n : signBit | 1n;
  const next = d.neg !== up ? mag + 1n : mag - 1n;
  return (d.neg ? signBit : 0n) | next;
}

const SPECIAL = /^([+-]?)(nan|inf|infinity)$/i;

const ieee754: EncTool = textTool(
  {
    nameKh: "កម្មវិធីបម្លែង IEEE 754 Floating-Point",
    desc: T(
      "Converts a decimal number to its IEEE 754 binary16, binary32 or binary64 bit pattern (sign, exponent, mantissa, hex) and back, with exact decimal expansion, special values and the neighbouring floats.",
      "បម្លែងលេខទសភាគទៅជាលំនាំប៊ីត IEEE 754 binary16, binary32 ឬ binary64 (សញ្ញា exponent mantissa hex) និងត្រឡប់វិញ ជាមួយការពង្រីកទសភាគច្បាស់លាស់ តម្លៃពិសេស និង float ជិតខាង។",
    ),
    use: T(
      "Use it to see why 0.1 is inexact, to read the fields of a float from a hex dump, or to find the next representable value. For integers use Signed and Unsigned Integer Converter.",
      "ប្រើដើម្បីមើលហេតុអ្វី 0.1 មិនច្បាស់លាស់ អានវាលនៃ float ពី hex dump ឬរកតម្លៃបន្ទាប់ដែលអាចតំណាងបាន។ សម្រាប់ចំនួនគត់ ប្រើ Signed and Unsigned Integer Converter។",
    ),
    limits: T(
      "Round-to-nearest-even with exact BigInt arithmetic (no double rounding). Decimal input up to 2,000 characters; hex input must have exactly 4, 8 or 16 digits for binary16, binary32 or binary64. NaN payloads are shown but a decimal NaN always becomes the canonical quiet NaN.",
      "បង្គត់ទៅជិតបំផុត (ties to even) ដោយប្រើ BigInt ច្បាស់លាស់ (គ្មានការបង្គត់ពីរដង)។ ទសភាគបញ្ចូលរហូតដល់ 2,000 តួអក្សរ hex ត្រូវមាន 4, 8 ឬ 16 ខ្ទង់ពិតប្រាកដសម្រាប់ binary16, binary32 ឬ binary64។ NaN payload ត្រូវបានបង្ហាញ ប៉ុន្តែ NaN ទសភាគតែងតែក្លាយជា quiet NaN ស្តង់ដារ។",
    ),
    samples: [
      { input: "0.1", options: { format: "binary32" } },
      { input: "0xC0490FDB", options: { format: "binary32", inputType: "hex" } },
    ],
    options: [
      sel(
        "format",
        ["binary16", "binary32", "binary64"],
        "binary64",
        T(
          "Floating-point format: half (16), single (32) or double (64) precision.",
          "ទម្រង់ floating-point៖ half (16) single (32) ឬ double (64) ភាពជាក់លាក់។",
        ),
      ),
      sel(
        "inputType",
        ["decimal", "hex", "binary"],
        "decimal",
        T(
          "Whether the input is a decimal number, a hexadecimal bit pattern or a binary bit pattern.",
          "ទិន្នន័យបញ្ចូលជាលេខទសភាគ លំនាំប៊ីត hexadecimal ឬលំនាំប៊ីតគោលពីរ។",
        ),
      ),
    ],
  },
  (text, o) => {
    const f = FORMATS[o.choice("format", ["binary16", "binary32", "binary64"] as const, "binary64")];
    const type = o.choice("inputType", ["decimal", "hex", "binary"] as const, "decimal");
    const raw = text.trim();
    if (raw.length > MAX_INPUT_CHARS) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: `${MAX_INPUT_CHARS} characters` });
    let bits: bigint;
    let exactInput: boolean | null = null;
    if (type !== "decimal") bits = bitsFor(raw, type, f);
    else {
      const sp = SPECIAL.exec(raw);
      const expMax = (1n << BigInt(f.exp)) - 1n;
      const signBit = (sp && sp[1] === "-" ? 1n : 0n) << BigInt(f.exp + f.mant);
      if (sp) {
        const nan = sp[2].toLowerCase() === "nan";
        bits = nan ? (expMax << BigInt(f.mant)) | (1n << BigInt(f.mant - 1)) : signBit | (expMax << BigInt(f.mant));
        exactInput = true;
      } else {
        const r = parseDecimal(raw.replace(/_/g, ""));
        if (r.extreme === 1) {
          bits = (r.neg ? 1n << BigInt(f.exp + f.mant) : 0n) | (expMax << BigInt(f.mant));
          exactInput = false;
        } else if (r.extreme === -1) {
          bits = r.neg ? 1n << BigInt(f.exp + f.mant) : 0n;
          exactInput = false;
        } else {
          const e = encodeRational(r.neg, r.num, r.den, f);
          bits = e.bits;
          exactInput = e.exact;
        }
      }
    }
    const d = decode(bits, f);
    const total = f.exp + f.mant + 1;
    const bin = bits.toString(2).padStart(total, "0");
    const expBin = bin.slice(1, 1 + f.exp);
    const mantBin = bin.slice(1 + f.exp);
    const finite = d.cls === "zero" || d.cls === "subnormal" || d.cls === "normal";
    const ulpExp = d.cls === "normal" ? Number(d.expField) - f.bias - f.mant : 1 - f.bias - f.mant;
    const up = neighbour(bits, d, f, true);
    const down = neighbour(bits, d, f, false);
    const describe = (b: bigint | null): [string, string] =>
      b === null ? ["n/a", "n/a"] : [hexOfBits(b, f), shortest(b, decode(b, f), f)];
    const [upHex, upVal] = describe(up);
    const [downHex, downVal] = describe(down);
    return {
      format: f.name,
      class: d.cls === "nan" ? ((d.frac >> BigInt(f.mant - 1)) & 1n ? "nan (quiet)" : "nan (signaling)") : d.cls,
      value: shortest(bits, d, f),
      exactDecimal: finite ? `${d.neg ? "-" : ""}${exactDecimal(d.m, d.k)}` : "n/a",
      inputWasExact: exactInput,
      hex: hexOfBits(bits, f),
      binary: `${bin[0]} ${expBin} ${mantBin}`,
      sign: d.neg ? 1 : 0,
      exponentField: Number(d.expField),
      exponentBias: f.bias,
      exponentUnbiased: d.cls === "normal" ? Number(d.expField) - f.bias : d.cls === "subnormal" ? 1 - f.bias : "n/a",
      mantissaField: mantBin,
      mantissaDecimal: d.frac.toString(),
      significand: d.cls === "normal" ? `1.${mantBin}` : d.cls === "subnormal" ? `0.${mantBin}` : "n/a",
      ulpPower: finite ? `2^${ulpExp}` : "n/a",
      ulp: finite ? exactDecimal(1n, ulpExp) : "n/a",
      nextUpHex: upHex,
      nextUpValue: upVal,
      nextDownHex: downHex,
      nextDownValue: downVal,
    };
  },
);

export const FLOAT_TOOLS: Record<string, EncTool> = {
  "ieee-754-floating-point-converter": ieee754,
};
