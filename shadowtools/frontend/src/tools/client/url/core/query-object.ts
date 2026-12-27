/* Query string <-> object mapping: repeated keys, bracket arrays and nested objects (qs / PHP / Rails style) and the OpenAPI array styles.
 * Prototype-pollution safe: __proto__, constructor and prototype are refused, depth and key counts are bounded. */
import { fail } from "./errors";
import type { QueryPair } from "./url-common";

export type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };
export type Nesting = "none" | "brackets" | "dots";
export type ArrayStyle = "repeat" | "brackets" | "indices" | "comma" | "pipe" | "space" | "json";

const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);
const MAX_DEPTH = 12;

/** Splits `a[b][0].c` style keys into path segments. */
export function keyPath(key: string, nesting: Nesting): string[] {
  if (nesting === "none") return [key];
  if (nesting === "dots") return key.split(".").flatMap((p) => (p === "" ? [] : [p]));
  const m = /^([^[\]]*)((?:\[[^[\]]*\])*)$/.exec(key);
  if (!m || m[2] === "") return [key];
  const out = [m[1]];
  for (const g of m[2].matchAll(/\[([^[\]]*)\]/g)) out.push(g[1]);
  return out;
}

/** Converts a scalar text to a typed value when `coerce` is on (true/false/null/numbers). */
export function coerceScalar(s: string, coerce: boolean): JsonValue {
  if (!coerce) return s;
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null") return null;
  if (/^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,15})?$/.test(s)) return Number(s);
  return s;
}

type Node = { [k: string]: JsonValue } | JsonValue[];

function setPath(root: { [k: string]: JsonValue }, path: string[], value: JsonValue, dupes: "array" | "last" | "first"): void {
  if (path.length > MAX_DEPTH) fail("tooDeep", { max: MAX_DEPTH });
  for (const seg of path) if (FORBIDDEN.has(seg)) fail("forbiddenKey", { key: seg });
  let node: Node = root;
  for (let i = 0; i < path.length; i += 1) {
    const seg = path[i];
    const last = i === path.length - 1;
    const nextSeg = path[i + 1];
    const container = (): JsonValue => (nextSeg === "" || (nextSeg !== undefined && /^\d+$/.test(nextSeg)) ? [] : {});
    if (Array.isArray(node)) {
      if (seg === "" || !/^\d+$/.test(seg)) {
        if (last) node.push(value);
        else {
          const c = container();
          node.push(c);
          node = c as Node;
        }
      } else {
        const idx = Math.min(Number(seg), node.length);
        if (last) node[idx] = value;
        else {
          if (typeof node[idx] !== "object" || node[idx] === null) node[idx] = container();
          node = node[idx] as Node;
        }
      }
      continue;
    }
    if (last) {
      if (nextSeg === undefined && i > 0 && seg === "") node[seg] = value;
      else if (!Object.prototype.hasOwnProperty.call(node, seg)) node[seg] = value;
      else if (dupes === "array") {
        const cur = node[seg];
        node[seg] = Array.isArray(cur) ? [...cur, value] : [cur, value];
      } else if (dupes === "last") node[seg] = value;
    } else {
      if (typeof node[seg] !== "object" || node[seg] === null) node[seg] = container();
      node = node[seg] as Node;
    }
  }
}

/** Builds an object from parsed pairs. Duplicate keys become arrays unless `dupes` says otherwise. */
export function pairsToObject(
  pairs: readonly QueryPair[],
  o: { nesting?: Nesting; coerce?: boolean; dupes?: "array" | "last" | "first" } = {},
): { [k: string]: JsonValue } {
  const root: { [k: string]: JsonValue } = {};
  for (const p of pairs) {
    const path = keyPath(p.key, o.nesting ?? "none");
    setPath(root, path, coerceScalar(p.value, o.coerce === true), o.dupes ?? "array");
  }
  return root;
}

export interface FlatPair {
  key: string;
  value: string;
}

const scalar = (v: JsonValue, nulls: "skip" | "empty" | "literal"): string | undefined => {
  if (v === null) return nulls === "skip" ? undefined : nulls === "empty" ? "" : "null";
  return String(v);
};

/** Flattens an object into key/value pairs (undecoded). Nested objects use brackets or dots; arrays follow `arrays`. */
export function objectToPairs(
  obj: JsonValue,
  o: { nesting?: "brackets" | "dots"; arrays?: ArrayStyle; nulls?: "skip" | "empty" | "literal" } = {},
): FlatPair[] {
  const nesting = o.nesting ?? "brackets";
  const arrays = o.arrays ?? "repeat";
  const nulls = o.nulls ?? "skip";
  const out: FlatPair[] = [];
  const sub = (base: string, k: string): string => (base === "" ? k : nesting === "dots" ? `${base}.${k}` : `${base}[${k}]`);
  const walk = (base: string, v: JsonValue, depth: number): void => {
    if (depth > MAX_DEPTH) fail("tooDeep", { max: MAX_DEPTH });
    if (out.length > 100_000) fail("tooManyLines", { max: 100_000 });
    if (Array.isArray(v)) {
      const scalars = v.every((x) => x === null || typeof x !== "object");
      if (arrays === "json") out.push({ key: base, value: JSON.stringify(v) });
      else if (scalars && (arrays === "comma" || arrays === "pipe" || arrays === "space")) {
        const sep = arrays === "comma" ? "," : arrays === "pipe" ? "|" : " ";
        out.push({ key: base, value: v.map((x) => scalar(x, "empty") ?? "").join(sep) });
      } else
        v.forEach((x, i) => {
          const key = arrays === "indices" ? `${base}[${i}]` : arrays === "brackets" ? `${base}[]` : base;
          walk(key, x, depth + 1);
        });
      return;
    }
    if (v !== null && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if (FORBIDDEN.has(k)) fail("forbiddenKey", { key: k });
        walk(sub(base, k), x, depth + 1);
      }
      return;
    }
    const s = scalar(v, nulls);
    if (s !== undefined) out.push({ key: base, value: s });
  };
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) fail("notAnObject");
  walk("", obj, 0);
  return out;
}
