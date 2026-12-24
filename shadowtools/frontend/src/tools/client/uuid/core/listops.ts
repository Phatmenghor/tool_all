/* List helpers shared by the bulk tools: hostile-input-safe line reading, kind lookup, safe regex and birthday-bound maths. */
import type { Opts } from "../../shared/opts";
import { LIMITS, fail } from "./errors";
import { ID_KINDS, KIND_KEYS, type IdKind } from "./kinds";
import type { IdOption, Pair } from "./spec";

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** Rejects NUL bytes and replaces lone surrogates so later JSON, CSV, XML and SQL writers never see invalid text. */
export function cleanText(text: string): string {
  if (text.includes("\0")) fail("invalidCharacter", { char: "NUL" });
  return text.replace(LONE_SURROGATE, "\uFFFD");
}

/** Reads one value per line: blank lines are dropped, every line is capped at LIMITS.maxLine, the list at LIMITS.maxItems. */
export function readList(text: string, trim = true, required = true): string[] {
  const out: string[] = [];
  const all = cleanText(text).split(/\r\n|\r|\n/);
  for (let i = 0; i < all.length; i += 1) {
    const s = trim ? all[i].trim() : all[i];
    if (s === "") continue;
    if (s.length > LIMITS.maxLine) fail("lineTooLong", { line: i + 1, max: LIMITS.maxLine });
    out.push(s);
    if (out.length > LIMITS.maxItems) fail("tooManyLines", { max: LIMITS.maxItems });
  }
  if (required && out.length === 0) fail("emptyList");
  return out;
}

/** The list for a tool option (`input` by default) honouring the shared `trim` option. */
export const listOf = (o: Opts, text: string, required = true): string[] => readList(text, o.bool("trim", true), required);

/** Comparison key: exact, or case-folded when the tool is case-insensitive. */
export const keyOf = (o: Opts) => (o.bool("caseSensitive", true) ? (s: string) => s : (s: string) => s.toLowerCase());

export const trimOpt: IdOption = { name: "trim", type: "boolean", default: true };
export const csOpt: IdOption = { name: "caseSensitive", type: "boolean", default: true };

/** Builds an option with its own bilingual description. */
export const opt = (name: string, type: IdOption["type"], desc: Pair, extra: Partial<IdOption> = {}): IdOption => ({
  name,
  type,
  desc,
  ...extra,
});

/** A select option with its own bilingual description. */
export const selD = (name: string, values: readonly string[], def: string, desc: Pair): IdOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc,
});

// ------------------------------------------------------------------------------------------------------------ kinds
const PREFERRED = [
  "uuid",
  "uuid-v4",
  "uuid-v7",
  "ulid",
  "nanoid",
  "snowflake",
  "ksuid",
  "cuid",
  "cuid2",
  "xid",
  "objectid",
  "typeid",
  "tsid",
  "firebase-push-id",
  "sonyflake",
];
/** Every kind a select may offer: the agreed key names first, then whatever else the registry holds. */
export const KIND_CHOICES: readonly string[] = [...new Set([...PREFERRED, ...KIND_KEYS])];
const KIND_ORDER = ["uuid-v4", "uuid-v7", "uuid"];

export function kindOpt(name = "kind", def = "uuid-v4", extra: readonly string[] = []): IdOption {
  return {
    name,
    type: "select",
    default: def,
    options: [...extra, ...KIND_CHOICES].map((value) => ({ value })),
    desc: [
      "Identifier kind (uuid, ulid, nanoid, snowflake, ksuid, cuid, xid, objectid, typeid, tsid ...).",
      "ប្រភេទលេខសម្គាល់ (uuid, ulid, nanoid, snowflake, ksuid, cuid, xid, objectid, typeid, tsid ...)។",
    ],
  };
}

/** The registry entry for a kind key; a key the registry does not hold fails with a clear message. */
export function getKind(key: string): IdKind {
  const k = Object.hasOwn(ID_KINDS, key) ? ID_KINDS[key] : undefined;
  if (!k) fail("unknownKind", { kind: key });
  return k;
}

const safe = (k: IdKind, s: string): boolean => {
  try {
    return k.validate(s);
  } catch {
    return false;
  }
};
export const validates = safe;

/** Every registered kind whose syntax accepts the value, most specific UUID kinds first. */
export function detectKinds(s: string): IdKind[] {
  const all = Object.values(ID_KINDS).filter((k) => safe(k, s));
  const rank = (k: IdKind) => (KIND_ORDER.includes(k.key) ? KIND_ORDER.indexOf(k.key) : KIND_ORDER.length);
  return all.sort((a, b) => rank(a) - rank(b));
}

export const timestampOf = (k: IdKind, s: string): number | null => {
  try {
    return k.timestampMs?.(s) ?? null;
  } catch {
    return null;
  }
};

// ----------------------------------------------------------------------------------------------------- safe regex
const MAX_PATTERN = 200;
const UNBOUNDED = /^(?:[+*]|\{\d+,\})$/;

/**
 * Compiles a user pattern for matching against short lines. There is no timeout in a browser tab, so catastrophic shapes are
 * refused up front: pattern length cap, back-references, and any group that holds an unbounded quantifier or an alternation
 * and is itself repeated without bound, such as `(a+)+` or `(a|aa)*`.
 */
export function safeRegex(pattern: string, ignoreCase = false, global = false): RegExp {
  if (pattern === "" || pattern.length > MAX_PATTERN) fail("invalidPattern");
  if (/\\[1-9]|\\k</.test(pattern)) fail("unsafePattern");
  const stack: { inner: boolean }[] = [];
  let i = 0;
  const quantAt = (at: number): string => /^(?:[+*?]|\{\d+(?:,\d*)?\})/.exec(pattern.slice(at))?.[0] ?? "";
  while (i < pattern.length) {
    const c = pattern[i];
    if (c === "\\") i += 2;
    else if (c === "[") {
      i += 1;
      while (i < pattern.length && pattern[i] !== "]") i += pattern[i] === "\\" ? 2 : 1;
      i += 1;
    } else if (c === "(") {
      stack.push({ inner: false });
      i += 1;
    } else if (c === "|") {
      if (stack.length) stack[stack.length - 1].inner = true;
      i += 1;
    } else if (c === ")") {
      const g = stack.pop();
      const q = quantAt(i + 1);
      if (g?.inner && UNBOUNDED.test(q)) fail("unsafePattern");
      if (stack.length && (g?.inner || UNBOUNDED.test(q))) stack[stack.length - 1].inner = true;
      i += 1;
    } else {
      const q = quantAt(i);
      if (q && UNBOUNDED.test(q) && stack.length) stack[stack.length - 1].inner = true;
      i += 1;
    }
  }
  try {
    return new RegExp(pattern, `${ignoreCase ? "i" : ""}${global ? "g" : ""}`);
  } catch {
    return fail("invalidPattern");
  }
}

// ----------------------------------------------------------------------------------------- birthday-bound estimates
const LN2 = Math.LN2;
export const log2 = (x: number) => Math.log2(x);

/** Birthday-bound estimate p ~ 1 - exp(-n(n-1) / 2N) with N = 2^bits, computed in log space so huge spaces never overflow. */
export function collisionEstimate(n: number, bits: number): { probability: number; log2Probability: number; text: string } {
  if (n < 2) return { probability: 0, log2Probability: -Infinity, text: "0" };
  if (log2(n) > bits) return { probability: 1, log2Probability: 0, text: "1 (more values than possible distinct values)" };
  const log2x = log2(n) + log2(n - 1) - 1 - bits;
  const x = 2 ** log2x;
  const probability = log2x > 10 ? 1 : -Math.expm1(-x);
  if (probability < 1e-300) return { probability: 0, log2Probability: log2x, text: `about 2^${log2x.toFixed(1)} (below 1e-300)` };
  return { probability, log2Probability: Math.log2(probability), text: probability.toExponential(3) };
}

/** Number of values after which the birthday bound reaches `target` (0 to 1 exclusive). */
export function valuesForProbability(target: number, bits: number): { log2Values: number; text: string } {
  const log2Values = (bits + 1 + log2(-Math.log1p(-target))) / 2;
  const v = 2 ** log2Values;
  if (log2Values <= 53) return { log2Values, text: Math.ceil(v).toLocaleString("en-US") };
  if (log2Values < 1000) return { log2Values, text: `about ${v.toExponential(3)} (2^${log2Values.toFixed(1)})` };
  return { log2Values, text: `about 2^${log2Values.toFixed(1)}` };
}

/** Size of the space as digits (exact for small spaces) or as a power of two. */
export function spaceText(bits: number): string {
  if (Number.isInteger(bits) && bits <= 256) return (1n << BigInt(bits)).toString();
  return `2^${bits.toFixed(2)}`;
}

export const alphabetBits = (alphabetSize: number, length: number): number => length * (Math.log(alphabetSize) / LN2);

/** Shannon entropy in bits per symbol of a frequency table. */
export function shannon(counts: Iterable<number>, total: number): number {
  let h = 0;
  for (const c of counts) if (c > 0) h -= (c / total) * Math.log2(c / total);
  return h;
}

export const percent = (part: number, whole: number): number => (whole === 0 ? 0 : Math.round((part / whole) * 100_000) / 1000);
