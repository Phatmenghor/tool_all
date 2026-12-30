/* Shared plumbing of the schema, performance and gateway tool families: short option builders that always carry a bilingual
 * description, small JSON helpers that are safe against prototype pollution and deep nesting, and text table helpers. */
import { reportTable } from "@/i18n/report-words";
import { parse as parseYaml } from "yaml";
import { ERR, LIMITS, fail, type ApiOption, type Pair } from "./spec";

export const D = (en: string, kh: string): Pair => [en, kh];

/** Option builders: every option has an (EN, KH) description. */
export const tx = (name: string, def: string, en: string, kh: string): ApiOption => ({ name, type: "text", default: def, desc: [en, kh] });
export const ar = (name: string, def: string, en: string, kh: string): ApiOption => ({
  name,
  type: "textarea",
  default: def,
  required: false,
  desc: [en, kh],
});
export const nu = (name: string, def: number, min: number, max: number, en: string, kh: string): ApiOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc: [en, kh],
});
export const bo = (name: string, def: boolean, en: string, kh: string): ApiOption => ({
  name,
  type: "boolean",
  default: def,
  desc: [en, kh],
});
export const se = (name: string, values: readonly string[], def: string, en: string, kh: string): ApiOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc: [en, kh],
});
/** The editor box (the engine reads the editor text or this option). */
export const box = (en: string, kh: string, required = true): ApiOption => ({
  name: "input",
  type: "textarea",
  default: "",
  required,
  desc: [en, kh],
});

export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Sets an own property even for the key `__proto__` (never touches the prototype). */
export function setOwn(o: Obj, k: string, v: unknown): void {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
}
export const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

export const MAX_DEPTH = 120;
/** Depth of a JSON value (iterative, so hostile nesting cannot overflow the stack). Stops counting past the cap. */
export function jsonDepth(v: unknown, cap = MAX_DEPTH + 1): number {
  let max = 0;
  const stack: [unknown, number][] = [[v, 1]];
  while (stack.length) {
    const [x, d] = stack.pop()!;
    if (typeof x !== "object" || x === null) continue;
    if (d > max) max = d;
    if (max >= cap) return max;
    for (const c of Array.isArray(x) ? x : Object.values(x)) stack.push([c, d + 1]);
  }
  return max;
}

/** Parses JSON, falling back to YAML (aliases capped). Rejects hostile nesting. */
export function parseDoc(text: string, what = "input"): unknown {
  const src = text.replace(/^\uFEFF/, "").trim();
  let value: unknown;
  try {
    value = JSON.parse(src);
  } catch (e) {
    try {
      value = parseYaml(src, { maxAliasCount: 50 });
      if (typeof value !== "object" || value === null) throw e;
    } catch {
      fail("INVALID_JSON", ERR.badJson, { detail: `${what}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200) });
    }
  }
  if (jsonDepth(value) > MAX_DEPTH)
    fail("TOO_DEEP", ["The {what} is nested deeper than {max} levels.", "{what} ជ្រៅជាង {max} កម្រិត។"], { what, max: MAX_DEPTH });
  return value;
}

/** Strict JSON only (no YAML fallback). */
export function parseStrictJson(text: string, what = "input"): unknown {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (e) {
    fail("INVALID_JSON", ERR.badJson, { detail: `${what}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200) });
  }
  if (jsonDepth(value) > MAX_DEPTH)
    fail("TOO_DEEP", ["The {what} is nested deeper than {max} levels.", "{what} ជ្រៅជាង {max} កម្រិត។"], { what, max: MAX_DEPTH });
  return value;
}

export const pretty = (v: unknown, indent = 2): string => JSON.stringify(v, null, indent) ?? "null";

/** Stable stringify with sorted keys (for comparisons). */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (isObj(v))
    return (
      "{" +
      Object.keys(v)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonical(v[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(v) ?? "null";
}

export const esc = (k: string): string => k.replace(/~/g, "~0").replace(/\//g, "~1");
export const unesc = (k: string): string => k.replace(/~1/g, "/").replace(/~0/g, "~");
export const ptr = (parts: readonly (string | number)[]): string => parts.map((p) => "/" + esc(String(p))).join("");

/** Walks a JSON pointer ("#/a/b" or "/a/b"). */
export function pointerGet(root: unknown, p: string): unknown {
  const clean = decodeURIComponent(p.replace(/^#/, ""));
  if (clean === "") return root;
  let cur: unknown = root;
  for (const raw of clean.replace(/^\//, "").split("/")) {
    const k = unesc(raw);
    if (Array.isArray(cur)) cur = /^\d+$/.test(k) ? cur[Number(k)] : undefined;
    else if (isObj(cur) && hasOwn(cur, k)) cur = cur[k];
    else return undefined;
  }
  return cur;
}

/** Markdown table. */
export function table(head: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const cell = (c: unknown): string =>
    String(c ?? "")
      .replace(/\|/g, "\\|")
      .replace(/\r?\n/g, " ");
  const words = reportTable(head, rows);
  return [
    `| ${words.head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...words.rows.map((r) => `| ${r.map(cell).join(" | ")} |`),
  ].join("\n");
}

/** Reads a text option with the family size cap; rejects NUL bytes. */
export function longText(raw: string | null | undefined, name = "option"): string {
  const s = raw ?? "";
  if (s.length > LIMITS.inputChars) fail("TOO_LARGE", ERR.tooLarge, { limit: String(LIMITS.inputChars) });
  if (s.includes("\u0000")) fail("INVALID_INPUT", ERR.badInput, { detail: `${name}: NUL byte` });
  return s;
}

/** Rounds to `n` decimals without trailing noise. */
export const round = (x: number, n = 2): number => {
  const f = 10 ** n;
  return Math.round(x * f) / f;
};

export const fmtBytes = (n: number): string => {
  if (n < 1024) return `${n} B`;
  const u = ["KiB", "MiB", "GiB", "TiB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${round(v, 2)} ${u[i]}`;
};

export const lines = (s: string): string[] =>
  s
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

/** Cheap guard against catastrophic-backtracking regular expressions typed by the user (nested quantifiers, huge patterns). */
export function unsafeRegex(p: string): boolean {
  if (p.length > 200) return true;
  return /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)\s*[+*{]/.test(p) || /\([^()]*\|[^()]*\)\s*[+*{]/.test(p.replace(/\\./g, ""));
}
