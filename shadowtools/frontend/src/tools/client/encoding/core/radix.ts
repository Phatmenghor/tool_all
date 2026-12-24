/* BigInt radix helpers shared by the number conversion tools: strict parsing, capped sizes, fractions and custom alphabets. */
import { ERR, fail } from "./errors";

/** Documented caps: a value may have at most MAX_BITS bits; an input number at most MAX_DIGIT_CHARS characters. */
export const RADIX_LIMITS = {
  maxBits: 1_000_000,
  maxDigitChars: 1_100_000,
  maxLines: 5000,
  maxFractionDigits: 5000,
  maxPrecision: 1000,
} as const;

export const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

export function bitLength(n: bigint): number {
  if (n === 0n) return 0;
  const hex = (n < 0n ? -n : n).toString(16);
  return (hex.length - 1) * 4 + (32 - Math.clz32(parseInt(hex[0], 16)));
}

/** Fails when |n| needs more than the documented number of bits. */
export function checkBits(n: bigint): bigint {
  if (bitLength(n) > RADIX_LIMITS.maxBits) {
    fail("NUMBER_TOO_LARGE", ["The number is larger than the limit of {limit} bits.", "លេខធំជាងដែនកំណត់ {limit} ប៊ីត។"], {
      limit: RADIX_LIMITS.maxBits.toLocaleString("en-US"),
    });
  }
  return n;
}

const POW_OF_TWO_BITS: Record<number, number> = { 2: 1, 4: 2, 8: 3, 16: 4, 32: 5 };

/** Parses digits of the given radix (2-36, case-insensitive) into a non-negative BigInt; fails on the first bad digit. */
export function parseDigits(digits: string, radix: number): bigint {
  if (digits.length > RADIX_LIMITS.maxDigitChars) {
    fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: `${RADIX_LIMITS.maxDigitChars.toLocaleString("en-US")} digits` });
  }
  const lower = digits.toLowerCase();
  const allowed = DIGITS.slice(0, radix);
  for (let i = 0; i < lower.length; i++) {
    if (!allowed.includes(lower[i])) {
      fail(
        "BAD_DIGIT",
        ["{char} is not a valid base-{radix} digit (position {pos}).", "{char} មិនមែនជាខ្ទង់មូលដ្ឋាន {radix} ត្រឹមត្រូវទេ (ទីតាំង {pos})។"],
        {
          char: JSON.stringify(digits[i]),
          radix,
          pos: i + 1,
        },
      );
    }
  }
  if (lower === "") return 0n;
  if (radix === 10) return BigInt(lower);
  if (radix === 16) return BigInt(`0x${lower}`);
  if (radix === 8) return BigInt(`0o${lower}`);
  if (radix === 2) return BigInt(`0b${lower}`);
  return checkBits(parseDivide(lower, radix));
}

/** Divide and conquer parse for radixes without a native BigInt syntax (keeps big inputs fast). */
function parseDivide(s: string, radix: number): bigint {
  if (s.length <= 12) return BigInt(parseInt(s, radix));
  if (POW_OF_TWO_BITS[radix]) {
    const bits = POW_OF_TWO_BITS[radix];
    let out = 0n;
    for (let i = 0; i < s.length; i += 200) {
      const part = s.slice(i, i + 200);
      out = (out << BigInt(bits * part.length)) | parseDivide(part, radix);
    }
    return out;
  }
  const mid = s.length >> 1;
  const right = s.slice(mid);
  return parseDivide(s.slice(0, mid), radix) * BigInt(radix) ** BigInt(right.length) + parseDivide(right, radix);
}

/** Writes a non-negative BigInt in the given radix (lowercase). */
export function toDigits(n: bigint, radix: number): string {
  if (n < 0n) fail("INTERNAL", ["Internal sign error.", "កំហុសសញ្ញាខាងក្នុង។"]);
  return n.toString(radix);
}

export interface SignedNumber {
  negative: boolean;
  value: bigint;
}

const PREFIXES: Record<number, RegExp> = { 2: /^0b/i, 8: /^0o/i, 16: /^0x/i };

/** Parses `[+-] [prefix] digits` (underscores, spaces and commas are ignored as digit separators). */
export function parseSigned(raw: string, radix: number): SignedNumber {
  let s = raw.trim().replace(/[\s_,]/g, "");
  let negative = false;
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) s = s.slice(1);
  const prefix = PREFIXES[radix];
  if (prefix && prefix.test(s)) s = s.slice(2);
  if (s === "") fail("EMPTY_NUMBER", ["Enter a number made of base-{radix} digits.", "សូមបញ្ចូលលេខដែលមានខ្ទង់មូលដ្ឋាន {radix}។"], { radix });
  const value = checkBits(parseDigits(s, radix));
  return { negative: negative && value !== 0n, value };
}

export interface FormatOptions {
  upper?: boolean;
  prefix?: boolean;
  group?: number;
  minDigits?: number;
}

const PREFIX_OF: Record<number, string> = { 2: "0b", 8: "0o", 16: "0x" };

/** Formats a signed integer: sign, optional prefix, zero padding and digit grouping (groups count from the right). */
export function formatSigned(n: bigint, radix: number, o: FormatOptions = {}): string {
  const neg = n < 0n;
  let d = toDigits(neg ? -n : n, radix);
  if (o.minDigits && d.length < o.minDigits) d = d.padStart(o.minDigits, "0");
  if (o.upper) d = d.toUpperCase();
  if (o.group && o.group > 0 && d.length > o.group) {
    const head = d.length % o.group;
    const parts = head ? [d.slice(0, head)] : [];
    for (let i = head; i < d.length; i += o.group) parts.push(d.slice(i, i + o.group));
    d = parts.join(" ");
  }
  return `${neg ? "-" : ""}${o.prefix ? (PREFIX_OF[radix] ?? "") : ""}${d}`;
}

/** A positive rational value (numerator over denominator) used for exact fractional conversion. */
export interface Rational {
  num: bigint;
  den: bigint;
}

/** Parses `int.frac` in a radix into an exact rational (fraction digits are capped). */
export function parseFraction(intPart: string, fracPart: string, radix: number): Rational {
  if (fracPart.length > RADIX_LIMITS.maxFractionDigits) {
    fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: `${RADIX_LIMITS.maxFractionDigits} fractional digits` });
  }
  const whole = intPart === "" ? 0n : parseDigits(intPart, radix);
  const frac = fracPart === "" ? 0n : parseDigits(fracPart, radix);
  const den = BigInt(radix) ** BigInt(fracPart.length);
  return { num: checkBits(whole * den + frac), den };
}

/** Writes a rational in the target radix with `precision` fractional digits (round half up). `exact` is false when rounded. */
export function rationalToRadix(r: Rational, radix: number, precision: number): { text: string; exact: boolean } {
  const whole = r.num / r.den;
  const rem = r.num % r.den;
  const scale = BigInt(radix) ** BigInt(precision);
  const scaledNum = rem * scale;
  let frac = scaledNum / r.den;
  const rest = scaledNum % r.den;
  const exact = rest === 0n;
  let carry = 0n;
  if (rest * 2n >= r.den && !exact) {
    frac += 1n;
    if (frac === scale) {
      frac = 0n;
      carry = 1n;
    }
  }
  const intText = toDigits(whole + carry, radix);
  if (precision === 0) return { text: intText, exact };
  let fracText = toDigits(frac, radix).padStart(precision, "0");
  fracText = fracText.replace(/0+$/, "");
  return { text: fracText ? `${intText}.${fracText}` : intText, exact };
}

/** Validates a custom alphabet (2-94 unique non-whitespace characters) and returns its characters. */
export function checkAlphabet(alphabet: string, label: string): string[] {
  const chars = Array.from(alphabet);
  if (chars.length < 2 || chars.length > 94) {
    fail(
      "BAD_ALPHABET",
      ["The {label} alphabet needs 2 to 94 characters (it has {n}).", "អក្ខរក្រម {label} ត្រូវមាន 2 ដល់ 94 តួអក្សរ (មាន {n})។"],
      { label, n: chars.length },
    );
  }
  const seen = new Set<string>();
  for (const c of chars) {
    if (c.length !== 1)
      fail(
        "BAD_ALPHABET",
        [
          "The {label} alphabet may only use Basic Multilingual Plane characters.",
          "អក្ខរក្រម {label} អាចប្រើបានតែតួអក្សរក្នុង Basic Multilingual Plane ប៉ុណ្ណោះ។",
        ],
        { label },
      );
    if (/\s/u.test(c))
      fail("BAD_ALPHABET", ["The {label} alphabet must not contain whitespace.", "អក្ខរក្រម {label} មិនត្រូវមានចន្លោះទេ។"], { label });
    if (seen.has(c)) {
      fail("BAD_ALPHABET", ["The {label} alphabet repeats the character {char}.", "អក្ខរក្រម {label} មានតួអក្សរ {char} ស្ទួន។"], {
        label,
        char: JSON.stringify(c),
      });
    }
    seen.add(c);
  }
  return chars;
}

/** Reads text in a custom alphabet. Positional: first character is 0. Bijective: characters are 1..n and there is no zero digit. */
export function parseCustom(text: string, chars: readonly string[], bijective: boolean): bigint {
  const index = new Map(chars.map((c, i) => [c, i]));
  const base = BigInt(chars.length);
  const symbols = Array.from(text);
  if (symbols.length > RADIX_LIMITS.maxDigitChars)
    fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: `${RADIX_LIMITS.maxDigitChars.toLocaleString("en-US")} digits` });
  const values = symbols.map((c, i) => {
    const v = index.get(c);
    if (v === undefined) {
      return fail("BAD_DIGIT", ["{char} is not in the alphabet (position {pos}).", "{char} មិនមាននៅក្នុងអក្ខរក្រមទេ (ទីតាំង {pos})។"], {
        char: JSON.stringify(c),
        pos: i + 1,
      });
    }
    return BigInt(bijective ? v + 1 : v);
  });
  return checkBits(foldDigits(values, base));
}

/** Combines digit values (most significant first) with divide and conquer so large inputs stay fast. */
function foldDigits(values: bigint[], base: bigint): bigint {
  if (values.length <= 16) return values.reduce((acc, v) => acc * base + v, 0n);
  const mid = values.length >> 1;
  return foldDigits(values.slice(0, mid), base) * base ** BigInt(values.length - mid) + foldDigits(values.slice(mid), base);
}

/** Writes a non-negative BigInt in a custom alphabet (positional or bijective). Bijective zero is the empty string. */
export function formatCustom(n: bigint, chars: readonly string[], bijective: boolean): string {
  const base = BigInt(chars.length);
  if (!bijective) {
    if (n === 0n) return chars[0];
    return splitDigits(n, base, chars);
  }
  if (n === 0n) return "";
  // bijective: n = sum d_i * base^i with d_i in 1..base. Convert (n - 1) positionally per length.
  let len = 1n;
  let count = base;
  let rest = n;
  while (rest > count) {
    rest -= count;
    count *= base;
    len++;
  }
  return splitDigits(rest - 1n, base, chars).padStart(Number(len), chars[0]);
}

function splitDigits(n: bigint, base: bigint, chars: readonly string[]): string {
  if (n === 0n) return chars[0];
  const baseNum = Number(base);
  if (baseNum <= 36 && chars.length <= 36) {
    // native toString is much faster for large values
    const text = n.toString(baseNum);
    return Array.from(text, (c) => chars[parseInt(c, baseNum)]).join("");
  }
  const out: string[] = [];
  const chunkSize = 8;
  const chunk = base ** BigInt(chunkSize);
  let v = n;
  while (v > 0n) {
    let part = Number(v % chunk);
    v /= chunk;
    for (let i = 0; i < chunkSize && (v > 0n || part > 0); i++) {
      out.push(chars[part % baseNum]);
      part = Math.floor(part / baseNum);
    }
  }
  return out.reverse().join("");
}
