/* Random ID building blocks: named alphabets, safe text, unbiased lists, and the pattern generator. */
import { BASE58, BASE62, randomString } from "./bytes";
import { checkCount, generateChunked } from "./chunk";
import { LIMITS, fail } from "./errors";

const DIGITS = "0123456789";
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER = "abcdefghijklmnopqrstuvwxyz";

/** Named alphabets. `code` has no 0, 1, I or O; `base32` is the RFC 4648 alphabet; `base58` is the Bitcoin alphabet. */
export const ALPHABETS = {
  digits: DIGITS,
  lower: LOWER,
  upper: UPPER,
  letters: UPPER + LOWER,
  alnum: DIGITS + UPPER + LOWER,
  lalnum: DIGITS + LOWER,
  ualnum: DIGITS + UPPER,
  hex: "0123456789abcdef",
  uhex: "0123456789ABCDEF",
  binary: "01",
  base32: `${UPPER}234567`,
  base36: DIGITS + LOWER,
  base58: BASE58,
  base62: BASE62,
  urlsafe: `${BASE62}-_`,
  code: "23456789ABCDEFGHJKLMNPQRSTUVWXYZ",
} as const;
export type AlphabetName = keyof typeof ALPHABETS;

const hexLabel = (cp: number) => `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;
const unsafe = (cp: number) => cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || (cp >= 0xd800 && cp <= 0xdfff) || cp === 0x2028 || cp === 0x2029;
/** True for control characters, line separators and lone surrogates (they would break a one-ID-per-line list). */
export const isUnsafeCodePoint = unsafe;

/** Text that is safe inside a one-per-line list. */
export function plain(raw: string | null | undefined, max = 200): string {
  const s = raw ?? "";
  if (s.length > max) fail("inputTooLarge", { limit: max });
  for (const c of s) {
    const cp = c.codePointAt(0)!;
    if (unsafe(cp)) fail("invalidCharacter", { char: hexLabel(cp) });
  }
  return s;
}

/** Validates a custom alphabet: 2 to 256 distinct, printable, non-space characters. */
export function parseAlphabet(raw: string): string[] {
  const chars = [...raw];
  const seen = new Set<string>();
  for (const c of chars) {
    const cp = c.codePointAt(0)!;
    if (unsafe(cp) || /\s/u.test(c)) fail("invalidCharacter", { char: hexLabel(cp) });
    if (seen.has(c)) fail("duplicateCharacter", { char: c });
    seen.add(c);
  }
  if (chars.length < 2) fail("alphabetTooShort");
  if (chars.length > 256) fail("alphabetTooLong", { max: 256 });
  return chars;
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

/** Inserts `sep` every `size` characters (size 0 keeps the text as it is). */
export function groupText(s: string, size: number, sep: string): string {
  if (size < 1) return s;
  const cps = [...s];
  const parts: string[] = [];
  for (let i = 0; i < cps.length; i += size) parts.push(cps.slice(i, i + size).join(""));
  return parts.join(sep);
}

export function checkSize(count: number, perItem: number): void {
  if (count * perItem > LIMITS.maxChars) fail("outputTooLarge", { limit: LIMITS.maxChars });
}

interface ListOptions {
  unique?: boolean;
  /** log2 of the number of distinct values the generator can produce (upper bound). */
  bits?: number;
  /** Longest possible item, for the size check before work starts. */
  perItem?: number;
}

/** Produces `count` items with the size cap enforced; `unique` redraws collisions and refuses spaces smaller than twice the count. */
export async function makeList(count: number, make: () => string, o: ListOptions = {}): Promise<string[]> {
  checkCount(count);
  if (o.perItem) checkSize(count, o.perItem);
  if (o.unique && (o.bits ?? Infinity) < Math.log2(count) + 1) fail("notEnoughUnique", { count });
  const seen = new Set<string>();
  let total = 0;
  return generateChunked(count, () => {
    let v = make();
    if (o.unique) {
      for (let tries = 0; seen.has(v); tries += 1) {
        if (tries >= 64) fail("notEnoughUnique", { count });
        v = make();
      }
      seen.add(v);
    }
    total += v.length + 1;
    if (total > LIMITS.maxChars) fail("outputTooLarge", { limit: LIMITS.maxChars });
    return v;
  });
}

// ------------------------------------------------------------------------------------------------- pattern IDs
const PATTERN_SETS: Record<string, string> = {
  "#": ALPHABETS.digits,
  A: UPPER,
  a: LOWER,
  X: ALPHABETS.alnum,
  h: ALPHABETS.hex,
  H: ALPHABETS.uhex,
};
export const PATTERN_MAX = 500;

export interface Pattern {
  /** Draws one ID. */
  generate(): string;
  /** Characters per ID. */
  length: number;
  /** log2 of the number of distinct IDs. */
  bits: number;
}

/** Compiles `ORD-####-AAAA` style templates: # digit, A upper, a lower, X alphanumeric, h/H hex; `\` escapes a symbol. */
export function compilePattern(pattern: string): Pattern {
  if (pattern === "") fail("invalidPattern");
  if (pattern.length > PATTERN_MAX) fail("patternTooLarge");
  type Slot = { lit: string } | { set: string };
  const slots: Slot[] = [];
  const chars = [...plain(pattern, PATTERN_MAX)];
  for (let i = 0; i < chars.length; i += 1) {
    const c = chars[i];
    if (c === "\\") {
      i += 1;
      if (i >= chars.length) fail("invalidPattern");
      slots.push({ lit: chars[i] });
    } else if (PATTERN_SETS[c]) slots.push({ set: c });
    else slots.push({ lit: c });
  }
  const need = new Map<string, number>();
  let bits = 0;
  for (const s of slots) {
    if ("set" in s) {
      need.set(s.set, (need.get(s.set) ?? 0) + 1);
      bits += Math.log2(PATTERN_SETS[s.set].length);
    }
  }
  return {
    length: slots.length,
    bits,
    generate() {
      const pools = new Map<string, string[]>();
      for (const [k, n] of need) pools.set(k, [...randomString(PATTERN_SETS[k], n)]);
      return slots.map((s) => ("lit" in s ? s.lit : pools.get(s.set)!.pop()!)).join("");
    },
  };
}

/** Birthday-bound chance that `count` random values drawn from 2^bits possibilities contain a repeat, as text (an approximation). */
export function collisionChance(count: number, bits: number): string {
  if (count < 2) return "0";
  const p = -Math.expm1(-((count * (count - 1)) / 2) / 2 ** bits);
  if (!(p > 1e-300)) return "< 1e-300";
  return p > 0.01 ? p.toFixed(3) : p.toExponential(2);
}
