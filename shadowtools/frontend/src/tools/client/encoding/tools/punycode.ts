/* RFC 3492 Punycode (Bootstring with the IDNA parameters), with overflow checks and friendly errors. */
import { fail, type Pair } from "../core/errors";

const BASE = 36;
const TMIN = 1;
const TMAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_N = 128;
const MAX_INT = 0x7fffffff;
const MAX_CODE_POINTS = 100_000;

const BAD: Pair = ["Invalid Punycode: {detail}.", "Punycode មិនត្រឹមត្រូវ៖ {detail}។"];

function adapt(delta: number, numPoints: number, first: boolean): number {
  let d = first ? Math.floor(delta / DAMP) : delta >> 1;
  d += Math.floor(d / numPoints);
  let k = 0;
  while (d > ((BASE - TMIN) * TMAX) >> 1) {
    d = Math.floor(d / (BASE - TMIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - TMIN + 1) * d) / (d + SKEW));
}

const digitChar = (d: number): string => String.fromCharCode(d < 26 ? 97 + d : 22 + d);
const charDigit = (c: number): number => (c >= 48 && c <= 57 ? c - 22 : c >= 65 && c <= 90 ? c - 65 : c >= 97 && c <= 122 ? c - 97 : BASE);
const threshold = (k: number, bias: number): number => (k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias);

/** Encodes code points as the Punycode string (without the xn-- prefix). */
export function punycodeEncode(input: readonly number[]): string {
  if (input.length > MAX_CODE_POINTS)
    fail("INPUT_TOO_LARGE", ["Punycode input is limited to {n} characters.", "Punycode កំណត់ត្រឹម {n} តួអក្សរ។"], { n: MAX_CODE_POINTS });
  const out: string[] = input.filter((c) => c < 128).map((c) => String.fromCharCode(c));
  const basic = out.length;
  let handled = basic;
  if (basic) out.push("-");
  let n = INITIAL_N;
  let delta = 0;
  let bias = INITIAL_BIAS;
  while (handled < input.length) {
    let m = MAX_INT;
    for (const c of input) if (c >= n && c < m) m = c;
    if ((m - n) * (handled + 1) > MAX_INT - delta) fail("PUNYCODE_OVERFLOW", BAD, { detail: "arithmetic overflow" });
    delta += (m - n) * (handled + 1);
    n = m;
    for (const c of input) {
      if (c < n && ++delta > MAX_INT) fail("PUNYCODE_OVERFLOW", BAD, { detail: "arithmetic overflow" });
      if (c === n) {
        let q = delta;
        for (let k = BASE; ; k += BASE) {
          const t = threshold(k, bias);
          if (q < t) break;
          out.push(digitChar(t + ((q - t) % (BASE - t))));
          q = Math.floor((q - t) / (BASE - t));
        }
        out.push(digitChar(q));
        bias = adapt(delta, handled + 1, handled === basic);
        delta = 0;
        handled++;
      }
    }
    delta++;
    n++;
  }
  return out.join("");
}

/** Decodes a Punycode string (without the xn-- prefix) to code points. */
export function punycodeDecode(input: string): number[] {
  if (input.length > MAX_CODE_POINTS)
    fail("INPUT_TOO_LARGE", ["Punycode input is limited to {n} characters.", "Punycode កំណត់ត្រឹម {n} តួអក្សរ។"], { n: MAX_CODE_POINTS });
  let b = input.lastIndexOf("-");
  if (b < 0) b = 0;
  const out: number[] = [];
  for (let j = 0; j < b; j++) {
    const c = input.charCodeAt(j);
    if (c >= 128) fail("PUNYCODE_BAD_CHAR", BAD, { detail: `non-ASCII character at position ${j + 1} before the last hyphen` });
    out.push(c);
  }
  let n = INITIAL_N;
  let i = 0;
  let bias = INITIAL_BIAS;
  for (let idx = b > 0 ? b + 1 : 0; idx < input.length;) {
    const oldi = i;
    let w = 1;
    for (let k = BASE; ; k += BASE) {
      if (idx >= input.length) fail("PUNYCODE_TRUNCATED", BAD, { detail: "the string ends in the middle of a number" });
      const digit = charDigit(input.charCodeAt(idx++));
      if (digit >= BASE) fail("PUNYCODE_BAD_CHAR", BAD, { detail: `invalid digit "${input[idx - 1]}" at position ${idx}` });
      if (digit > Math.floor((MAX_INT - i) / w)) fail("PUNYCODE_OVERFLOW", BAD, { detail: "arithmetic overflow" });
      i += digit * w;
      const t = threshold(k, bias);
      if (digit < t) break;
      if (w > Math.floor(MAX_INT / (BASE - t))) fail("PUNYCODE_OVERFLOW", BAD, { detail: "arithmetic overflow" });
      w *= BASE - t;
    }
    const len = out.length + 1;
    bias = adapt(i - oldi, len, oldi === 0);
    if (Math.floor(i / len) > MAX_INT - n) fail("PUNYCODE_OVERFLOW", BAD, { detail: "arithmetic overflow" });
    n += Math.floor(i / len);
    i %= len;
    if (n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff))
      fail("PUNYCODE_BAD_CODE_POINT", BAD, { detail: `code point U+${n.toString(16).toUpperCase()} is not a valid character` });
    out.splice(i++, 0, n);
  }
  return out;
}

export const cpsToString = (cps: readonly number[]): string => {
  let s = "";
  for (let i = 0; i < cps.length; i += 4096) s += String.fromCodePoint(...cps.slice(i, i + 4096));
  return s;
};
