/* Shared helpers for the security, SEO, UTM, extraction and domain tool modules (agent B): option builders, line readers,
 * a lenient web URL parser and report helpers. Pure functions, no I/O. */
import type { Opts } from "../../shared/opts";
import { LIMITS, fail } from "./errors";
import { defineTool, type Pair, type Sample, type UrlOption, type UrlTool } from "./spec";

export { defineTool, fail, LIMITS };
export type { Opts, Pair, Sample, UrlOption, UrlTool };

// ------------------------------------------------------------------------------------------------- option builders
type Desc = Pair;
export const tx = (name: string, def: string, desc: Desc): UrlOption => ({ name, type: "text", default: def, desc });
export const ta = (name: string, desc: Desc, def = ""): UrlOption => ({ name, type: "textarea", default: def, desc });
export const bo = (name: string, def: boolean, desc: Desc): UrlOption => ({ name, type: "boolean", default: def, desc });
export const nu = (name: string, def: number, min: number, max: number, desc: Desc): UrlOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc,
});
export const se = (name: string, values: readonly string[], def: string, desc: Desc): UrlOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc,
});
export const pw = (name: string, desc: Desc): UrlOption => ({ name, type: "password", default: "", desc });
/** The main text box (described by the shared `input` field text). */
export const INPUT: UrlOption = { name: "input", type: "textarea", required: true };

// ------------------------------------------------------------------------------------------------- input readers
/** Splits input into trimmed non-empty lines; fails on empty input or more than LIMITS.maxItems lines. */
export function readLines(text: string, keepComments = true): string[] {
  const out: string[] = [];
  let start = 0;
  const n = text.length;
  while (start <= n) {
    let end = text.indexOf("\n", start);
    if (end < 0) end = n;
    const line = text.slice(start, end).replace(/\r$/, "").trim();
    if (line && (keepComments || !line.startsWith("#"))) {
      out.push(line);
      if (out.length > LIMITS.maxItems) fail("bTooManyLines", { max: LIMITS.maxItems });
    }
    start = end + 1;
  }
  if (out.length === 0) fail("bEmptyInput");
  return out;
}

export function needText(text: string): string {
  if (!text.trim()) fail("bEmptyInput");
  return text;
}

/** Option text split into trimmed non-empty entries (commas or newlines). */
export function listOpt(o: Opts, name: string): string[] {
  return (o.str(name, "") ?? "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const clip = (s: string, n = 120): string => (s.length > n ? `${s.slice(0, n)}…` : s);

// ------------------------------------------------------------------------------------------------- URL parsing
const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/** Parses a web URL with the WHATWG parser. A bare host or path such as `example.com/a` gets `https://` when `assume` is true. */
export function parseWeb(raw: string, assume = true): URL | null {
  const s = raw.trim();
  if (!s || s.length > LIMITS.maxLine) return null;
  try {
    if (SCHEME.test(s) && !/^[a-zA-Z0-9.-]+:\d+(\/|$)/.test(s)) return new URL(s);
    if (s.startsWith("//")) return new URL(`https:${s}`);
    return assume ? new URL(`https://${s}`) : null;
  } catch {
    return null;
  }
}

/** Raw host text of a URL string exactly as written (before the WHATWG parser rewrites IPv4 forms). */
export function rawHost(raw: string): string {
  let s = raw.trim().replace(/[\t\r\n]/g, "");
  s = s.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:/, "");
  s = s.replace(/^[/\\]{0,}/, "");
  const end = s.search(/[/\\?#]/);
  let auth = end < 0 ? s : s.slice(0, end);
  const at = auth.lastIndexOf("@");
  if (at >= 0) auth = auth.slice(at + 1);
  if (auth.startsWith("[")) {
    const close = auth.indexOf("]");
    return close < 0 ? auth : auth.slice(1, close);
  }
  const colon = auth.lastIndexOf(":");
  return colon >= 0 && /^\d*$/.test(auth.slice(colon + 1)) ? auth.slice(0, colon) : auth;
}

export function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s.replace(/%([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
  }
}

// ------------------------------------------------------------------------------------------------- report helpers
export const bool = (v: boolean): string => (v ? "yes" : "no");

export function pct(n: number, total: number): number {
  return total === 0 ? 0 : Math.round((n / total) * 1000) / 10;
}

/** Counts values and returns a list sorted by count desc then value. */
export function tally(values: Iterable<string>): { value: string; count: number }[] {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || (a.value < b.value ? -1 : 1));
}

/** Masks all but the edges of a secret; very short values are fully masked. */
export function maskValue(v: string): string {
  if (v.length <= 6) return "***";
  return `${v.slice(0, 2)}***${v.slice(-2)}`;
}

export const MASK_NOTE: Pair = [
  "Secrets and sensitive parameter values are masked in the result.",
  "សម្ងាត់ និងតម្លៃប៉ារ៉ាម៉ែត្រងាយរងគ្រោះត្រូវបានបិទបាំងក្នុងលទ្ធផល។",
];

export const HEURISTIC_EN =
  "Heuristic analysis only: it shows which rules fired and a score, never a verdict that a URL is safe or malicious, and no reputation database or live request is used.";
export const HEURISTIC_KH =
  "ជាការវិភាគតាមក្បួនប៉ាន់ស្មានតែប៉ុណ្ណោះ៖ វាបង្ហាញក្បួនដែលត្រូវនឹង និងពិន្ទុ មិនដែលសន្និដ្ឋានថា URL សុវត្ថិភាព ឬមានគ្រោះថ្នាក់ឡើយ ហើយមិនប្រើមូលដ្ឋានទិន្នន័យកេរ្តិ៍ឈ្មោះ ឬសំណើផ្ទាល់។";
export const HEURISTIC_NOTE = HEURISTIC_EN;

/** Safe regular expression from user input: rejects nested quantifiers, backreferences and very long patterns. */
export function safeRegex(pattern: string, flags = "i"): RegExp {
  if (pattern.length > 200) fail("bRegexUnsafe");
  if (/\\[1-9]|\(\?[<=!]|\([^)]*[+*][^)]*\)[+*{]|\([^)]*\{\d*,?\d*\}[^)]*\)[+*{]/.test(pattern)) fail("bRegexUnsafe");
  try {
    return new RegExp(pattern, flags.replace(/[^imsu]/g, ""));
  } catch {
    return fail("bRegexInvalid");
  }
}

/** Yields to the event loop every `every` iterations so a long loop never freezes the tab. */
export const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

export function levenshtein(a: string, b: string, cap = 3): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}

export function entropy(s: string): number {
  if (!s) return 0;
  const m = new Map<string, number>();
  for (const c of s) m.set(c, (m.get(c) ?? 0) + 1);
  let h = 0;
  const n = [...s].length;
  for (const v of m.values()) h -= (v / n) * Math.log2(v / n);
  return Math.round(h * 100) / 100;
}

/** Shorthand for a UrlTool whose texts are written compactly. */
export interface Spec {
  kh: string;
  ov: Pair;
  use: Pair;
  lim: Pair;
  opts?: readonly UrlOption[];
  input?: boolean;
  s: readonly [Sample, Sample];
  rel: readonly string[];
  refs: readonly string[];
  sensitive?: boolean;
  volatile?: boolean;
  run: UrlTool["run"];
}

export function mk(d: Spec): UrlTool {
  const input = d.input ?? true;
  return defineTool({
    nameKh: d.kh,
    overview: d.ov,
    use: d.use,
    limit: d.lim,
    options: input ? [INPUT, ...(d.opts ?? [])] : (d.opts ?? []),
    input,
    samples: [d.s[0], d.s[1]],
    related: d.rel,
    refs: d.refs,
    ...(d.sensitive ? { sensitive: true } : {}),
    ...(d.volatile ? { volatile: true } : {}),
    run: d.run,
  });
}

/** Runs `one` for each non-empty line. One line returns its report directly; several lines return `{ total, ...extra, results }`. */
export async function perLine(
  text: string,
  one: (line: string, index: number) => Record<string, unknown> | Promise<Record<string, unknown>>,
  extra: Record<string, unknown> = {},
  keepComments = true,
): Promise<Record<string, unknown>> {
  const lines = readLines(text, keepComments);
  if (lines.length === 1) return { ...(await one(lines[0], 0)), ...extra };
  const results: Record<string, unknown>[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    results.push(await one(lines[i], i));
    if ((i + 1) % 2000 === 0) await tick();
  }
  return { total: lines.length, ...extra, results };
}
