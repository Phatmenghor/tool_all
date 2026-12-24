/* eslint-disable @typescript-eslint/no-explicit-any */
/* OpenAPI / Swagger core shared by every OpenAPI-related API tool: hostile-input-safe loading (JSON or YAML), version detection,
 * JSON pointers, a local $ref resolver (circular refs kept as markers, external refs reported and NEVER fetched), the operation
 * iterator, a deterministic schema example generator and the canonical serializer / key order. Converters live in
 * openapi-convert.ts, validation / lint / diff in openapi-check.ts, documentation renderers in openapi-docs.ts. */
import { parse as yamlParse, stringify as yamlStringify } from "yaml";
import { ERR, fail } from "./spec";

export type Obj = Record<string, any>;
export type OasVersion = "2.0" | "3.0" | "3.1";

export const HTTP_METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export const OAS_LIMITS = { maxChars: 2_000_000, maxDepth: 64, maxNodes: 400_000, maxExpand: 300_000, maxAlias: 50 } as const;

export const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
export const ownKeys = (o: unknown): string[] => (isObj(o) ? Object.keys(o) : []);
export const isExt = (k: string): boolean => k.startsWith("x-");

// ---------------------------------------------------------------- JSON pointers

export const escPtr = (s: string | number): string => String(s).replace(/~/g, "~0").replace(/\//g, "~1");
/** `ptr("paths", "/pets", "get")` -> `/paths/~1pets/get` (empty -> ""). */
export const ptr = (...parts: (string | number)[]): string => parts.map((p) => "/" + escPtr(p)).join("");

export function ptrParts(ref: string): string[] | null {
  if (ref === "#" || ref === "") return [];
  const body = ref.startsWith("#") ? ref.slice(1) : ref;
  if (!body.startsWith("/")) return null;
  return body
    .slice(1)
    .split("/")
    .map((p) => {
      let s = p;
      try {
        s = decodeURIComponent(p);
      } catch {
        /* keep raw */
      }
      return s.replace(/~1/g, "/").replace(/~0/g, "~");
    });
}

export function getAt(doc: unknown, parts: string[]): unknown {
  let cur: unknown = doc;
  for (const p of parts) {
    if (Array.isArray(cur)) {
      if (!/^\d+$/.test(p)) return undefined;
      cur = cur[Number(p)];
    } else if (isObj(cur) && own(cur, p)) cur = cur[p];
    else return undefined;
  }
  return cur;
}

/** Resolves a local reference (`#/components/schemas/Pet`); undefined when it does not exist or is not local. */
export function resolveLocal(doc: unknown, ref: string): unknown {
  if (!ref.startsWith("#")) return undefined;
  const parts = ptrParts(ref);
  return parts ? getAt(doc, parts) : undefined;
}

// ---------------------------------------------------------------- loading

/** Copies a parsed value into plain objects: drops `__proto__`, caps depth and node count. */
export function sanitize(value: unknown, stats = { nodes: 0, dropped: 0 }, depth = 0): unknown {
  if (depth > OAS_LIMITS.maxDepth)
    fail("TOO_DEEP", ["The document is nested deeper than {n} levels.", "ឯកសារមានកម្រិតជ្រៅជាង {n} កម្រិត។"], { n: OAS_LIMITS.maxDepth });
  if (++stats.nodes > OAS_LIMITS.maxNodes)
    fail("TOO_LARGE", ["The document has more than {n} nodes.", "ឯកសារមានថ្នាំងលើស {n}។"], { n: OAS_LIMITS.maxNodes });
  if (Array.isArray(value)) return value.map((v) => sanitize(v, stats, depth + 1));
  if (value instanceof Date) return value.toISOString();
  if (isObj(value)) {
    const out: Obj = {};
    for (const k of Object.keys(value)) {
      if (k === "__proto__") {
        stats.dropped++;
        continue;
      }
      Object.defineProperty(out, k, { value: sanitize(value[k], stats, depth + 1), enumerable: true, writable: true, configurable: true });
    }
    return out;
  }
  if (typeof value === "bigint") return Number(value);
  return value;
}

export interface Parsed {
  doc: unknown;
  format: "json" | "yaml";
  dropped: number;
}

/** Parses JSON or YAML text (no version check). Fails with bilingual errors. */
export function parseDocument(text: string): Parsed {
  if (text.length > OAS_LIMITS.maxChars) fail("TOO_LARGE", ERR.tooLarge, { limit: String(OAS_LIMITS.maxChars) });
  if (text.includes("\u0000")) fail("INVALID_INPUT", ERR.badInput, { detail: "NUL byte" });
  const t = text.replace(/^\uFEFF/, "").trim();
  if (!t) fail("MISSING_INPUT", ERR.empty);
  let raw: unknown;
  let format: "json" | "yaml" = "yaml";
  if (t.startsWith("{") || t.startsWith("[")) {
    try {
      raw = JSON.parse(t);
      format = "json";
    } catch (e) {
      // not JSON after all (YAML flow mapping) or a real JSON error: let the YAML parser decide
      try {
        raw = yamlParse(t, { maxAliasCount: OAS_LIMITS.maxAlias, uniqueKeys: true });
      } catch (e2) {
        fail("INVALID_SPEC", ["The text is neither valid JSON nor YAML: {detail}.", "អត្ថបទមិនមែនជា JSON ឬ YAML ត្រឹមត្រូវទេ៖ {detail}។"], {
          detail: (e instanceof Error ? e.message : String(e2)).split("\n")[0],
        });
      }
    }
  } else {
    try {
      raw = yamlParse(t, { maxAliasCount: OAS_LIMITS.maxAlias, uniqueKeys: true });
    } catch (e) {
      fail("INVALID_SPEC", ["The text is not valid YAML: {detail}.", "អត្ថបទមិនមែនជា YAML ត្រឹមត្រូវទេ៖ {detail}។"], {
        detail: (e instanceof Error ? e.message : String(e)).split("\n")[0],
      });
    }
  }
  const stats = { nodes: 0, dropped: 0 };
  const doc = sanitize(raw, stats);
  return { doc, format, dropped: stats.dropped };
}

export function detectVersion(doc: unknown): OasVersion | null {
  if (!isObj(doc)) return null;
  if (typeof doc.swagger === "string" && /^2\.0/.test(doc.swagger)) return "2.0";
  if (typeof doc.swagger === "number" && doc.swagger === 2) return "2.0";
  if (typeof doc.openapi === "string") {
    if (/^3\.0(\.|$)/.test(doc.openapi)) return "3.0";
    if (/^3\.[12](\.|$)/.test(doc.openapi)) return "3.1";
  }
  return null;
}

export interface Spec {
  doc: Obj;
  version: OasVersion;
  format: "json" | "yaml";
  warnings: string[];
}

/** Loads a Swagger 2.0 / OpenAPI 3.0 / 3.1 document or fails with a bilingual error. */
export function loadSpec(text: string): Spec {
  const p = parseDocument(text);
  if (!isObj(p.doc)) fail("INVALID_SPEC", ["The document must be an object at the top level.", "ឯកសារត្រូវតែជា object នៅកម្រិតកំពូល។"]);
  const version = detectVersion(p.doc);
  if (!version)
    fail("UNKNOWN_VERSION", [
      'No supported version found: expected `swagger: "2.0"` or `openapi: 3.0.x / 3.1.x`.',
      'រកមិនឃើញកំណែដែលគាំទ្រ៖ ត្រូវការ `swagger: "2.0"` ឬ `openapi: 3.0.x / 3.1.x`។',
    ]);
  const warnings: string[] = [];
  if (p.dropped) warnings.push(`${p.dropped} "__proto__" key(s) were dropped for safety.`);
  if (version === "3.1" && /^3\.2/.test(String(p.doc.openapi)))
    warnings.push("OpenAPI 3.2 is treated as 3.1 (only the 3.1 feature set is analysed).");
  return { doc: p.doc, version, format: p.format, warnings };
}

// ---------------------------------------------------------------- serializing

export type OutFormat = "json" | "yaml";
export function serialize(doc: unknown, format: OutFormat, indent = 2): string {
  const n = Math.min(8, Math.max(1, Math.trunc(indent) || 2));
  if (format === "json") return JSON.stringify(doc, null, n) + "\n";
  return yamlStringify(doc, { indent: n, lineWidth: 0, aliasDuplicateObjects: false, defaultStringType: "PLAIN", defaultKeyType: "PLAIN" });
}

export const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

// ---------------------------------------------------------------- dereferencing

export interface DerefResult {
  doc: any;
  /** Refs that are circular and were kept as `$ref` markers. */
  circular: string[];
  /** Non-local refs (files, URLs): reported, never fetched, kept untouched. */
  external: string[];
  /** Local refs whose target does not exist. */
  missing: string[];
  resolved: number;
}

/** Inlines every local `$ref` of `node` (looked up in `root`). Circular refs stay as `{ $ref }` markers; external refs are left alone. */
export function dereference(root: unknown, node: unknown = root): DerefResult {
  const circular = new Set<string>();
  const external = new Set<string>();
  const missing = new Set<string>();
  let nodes = 0;
  let resolved = 0;
  const walk = (n: unknown, stack: string[], depth: number): any => {
    if (++nodes > OAS_LIMITS.maxExpand)
      fail("TOO_LARGE", ["Expanding the references produced more than {n} nodes.", "ការពង្រីក reference បង្កើតថ្នាំងលើស {n}។"], {
        n: OAS_LIMITS.maxExpand,
      });
    if (depth > 200) fail("TOO_DEEP", ["The reference chain is nested too deeply.", "ខ្សែ reference ជ្រៅពេក។"]);
    if (Array.isArray(n)) return n.map((v) => walk(v, stack, depth + 1));
    if (!isObj(n)) return n;
    if (typeof n.$ref === "string") {
      const ref: string = n.$ref;
      const siblings: Obj = {};
      for (const k of Object.keys(n)) if (k !== "$ref") siblings[k] = walk(n[k], stack, depth + 1);
      if (!ref.startsWith("#")) {
        external.add(ref);
        return { ...n };
      }
      const target = resolveLocal(root, ref);
      if (target === undefined) {
        missing.add(ref);
        return { ...n };
      }
      if (stack.includes(ref)) {
        circular.add(ref);
        return { ...n };
      }
      resolved++;
      const inner = walk(target, [...stack, ref], depth + 1);
      return isObj(inner) && Object.keys(siblings).length ? { ...inner, ...siblings } : inner;
    }
    const out: Obj = {};
    for (const k of Object.keys(n))
      Object.defineProperty(out, k, { value: walk(n[k], stack, depth + 1), enumerable: true, writable: true, configurable: true });
    return out;
  };
  const doc = walk(node, [], 0);
  return { doc, circular: [...circular].sort(), external: [...external].sort(), missing: [...missing].sort(), resolved };
}

/** Every `$ref` string found in the document with the JSON pointer where it occurs. */
export function collectRefs(doc: unknown): { ref: string; at: string }[] {
  const found: { ref: string; at: string }[] = [];
  const walk = (n: unknown, path: string[], depth: number): void => {
    if (depth > OAS_LIMITS.maxDepth + 8 || found.length > 50_000) return;
    if (Array.isArray(n)) n.forEach((v, i) => walk(v, [...path, String(i)], depth + 1));
    else if (isObj(n)) {
      for (const k of Object.keys(n)) {
        if (k === "$ref" && typeof n[k] === "string") found.push({ ref: n[k], at: ptr(...path) });
        else walk(n[k], [...path, k], depth + 1);
      }
    }
  };
  walk(doc, [], 0);
  return found;
}

/** Rewrites `$ref` strings in place with `fn` (return undefined to keep). */
export function rewriteRefs(node: unknown, fn: (ref: string) => string | undefined, depth = 0): void {
  if (depth > OAS_LIMITS.maxDepth + 8) return;
  if (Array.isArray(node)) node.forEach((v) => rewriteRefs(v, fn, depth + 1));
  else if (isObj(node)) {
    for (const k of Object.keys(node)) {
      if (k === "$ref" && typeof node[k] === "string") {
        const r = fn(node[k]);
        if (r !== undefined) node[k] = r;
      } else rewriteRefs(node[k], fn, depth + 1);
    }
  }
}

// ---------------------------------------------------------------- operations

export interface Operation {
  path: string;
  method: HttpMethod;
  op: Obj;
  pathItem: Obj;
  /** JSON pointer of the operation. */
  pointer: string;
  /** Path-level and operation-level parameters, refs resolved, operation level overriding by (name, in). */
  parameters: Obj[];
  operationId: string;
}

export function pathItemOf(doc: Obj, path: string): Obj | null {
  const raw = isObj(doc.paths) && own(doc.paths, path) ? doc.paths[path] : undefined;
  if (!isObj(raw)) return null;
  if (typeof raw.$ref === "string") {
    const t = resolveLocal(doc, raw.$ref);
    if (isObj(t)) return { ...t, ...Object.fromEntries(Object.entries(raw).filter(([k]) => k !== "$ref")) };
  }
  return raw;
}

export function resolveParam(doc: Obj, p: unknown): Obj | null {
  if (!isObj(p)) return null;
  if (typeof p.$ref === "string") {
    const t = resolveLocal(doc, p.$ref);
    return isObj(t) ? { ...t, __ref: p.$ref } : null;
  }
  return p;
}

export function genOperationId(method: string, path: string): string {
  const parts = path
    .split("/")
    .filter(Boolean)
    .map((seg) => {
      const m = /^\{(.+)\}$/.exec(seg);
      return m ? "By" + cap(camel(m[1])) : cap(camel(seg));
    });
  return method.toLowerCase() + parts.join("");
}

export function operations(doc: Obj): Operation[] {
  const out: Operation[] = [];
  if (!isObj(doc.paths)) return out;
  for (const path of Object.keys(doc.paths)) {
    if (isExt(path)) continue;
    const item = pathItemOf(doc, path);
    if (!item) continue;
    for (const method of HTTP_METHODS) {
      const op = item[method];
      if (!isObj(op)) continue;
      const merged = new Map<string, Obj>();
      const add = (list: unknown) => {
        if (!Array.isArray(list)) return;
        for (const raw of list) {
          const p = resolveParam(doc, raw);
          if (p && typeof p.name === "string" && typeof p.in === "string") merged.set(p.in + ":" + p.name, p);
        }
      };
      add(item.parameters);
      add(op.parameters);
      out.push({
        path,
        method,
        op,
        pathItem: item,
        pointer: ptr("paths", path, method),
        parameters: [...merged.values()],
        operationId: typeof op.operationId === "string" && op.operationId ? op.operationId : genOperationId(method, path),
      });
    }
  }
  return out;
}

export function schemasOf(doc: Obj, version: OasVersion): Obj {
  const m = version === "2.0" ? doc.definitions : doc.components?.schemas;
  return isObj(m) ? m : {};
}

// ---------------------------------------------------------------- naming helpers

export function words(s: string): string[] {
  return (
    s
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean) || []
  );
}
export const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);
export function camel(s: string): string {
  const w = words(s);
  if (!w.length) return "";
  return (
    w[0].toLowerCase() +
    w
      .slice(1)
      .map((x) => cap(x.toLowerCase()))
      .join("")
  );
}
export const pascal = (s: string): string => cap(camel(s));
export const kebab = (s: string): string =>
  words(s)
    .map((x) => x.toLowerCase())
    .join("-");
export const snake = (s: string): string =>
  words(s)
    .map((x) => x.toLowerCase())
    .join("_");

// ---------------------------------------------------------------- schema helpers

export function schemaType(s: unknown): string | undefined {
  if (!isObj(s)) return undefined;
  const t = s.type;
  if (typeof t === "string") return t;
  if (Array.isArray(t)) return t.find((x) => x !== "null") ?? "null";
  if (isObj(s.properties) || isObj(s.additionalProperties)) return "object";
  if (s.items !== undefined) return "array";
  return undefined;
}

export const refName = (ref: string): string => {
  const p = ptrParts(ref);
  return p && p.length ? p[p.length - 1] : ref;
};

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FORMATS: Record<string, string> = {
  "date-time": "2024-01-15T10:30:00Z",
  date: "2024-01-15",
  time: "10:30:00Z",
  email: "user@example.com",
  uuid: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  uri: "https://example.com/resource",
  url: "https://example.com/resource",
  hostname: "api.example.com",
  ipv4: "192.0.2.10",
  ipv6: "2001:db8::10",
  byte: "U3dhZ2dlcg==",
  binary: "(binary)",
  password: "********",
  duration: "P3D",
  "json-pointer": "/a/b",
};

const WORDS = ["alpha", "bravo", "delta", "echo", "lumen", "nova", "orbit", "pixel", "quartz", "river", "solar", "tango"];
const NAMES = ["Sokha", "Dara", "Vanna", "Maly", "Sophea", "Rith", "Chenda", "Bopha"];
const CITIES = ["Phnom Penh", "Siem Reap", "Battambang", "Kampot", "Kep"];

function mockString(hint: string, format: string | undefined, r: () => number): string {
  const pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const h = hint.toLowerCase();
  if (format === "date-time")
    return new Date(Date.UTC(2024, 0, 1) + Math.floor(r() * 365 * 86_400_000)).toISOString().replace(/\.\d+Z$/, "Z");
  if (format === "date") return new Date(Date.UTC(2024, 0, 1) + Math.floor(r() * 365) * 86_400_000).toISOString().slice(0, 10);
  if (format === "uuid") {
    const hex = (n: number) => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join("");
    return `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
  }
  if (format === "email" || h.includes("email")) return `${pick(NAMES).toLowerCase()}${Math.floor(r() * 90 + 10)}@example.com`;
  if (format === "uri" || format === "url" || /url|link|website/.test(h)) return `https://example.com/${pick(WORDS)}`;
  if (format === "ipv4") return `192.0.2.${Math.floor(r() * 250 + 1)}`;
  if (/first.?name/.test(h)) return pick(NAMES);
  if (/last.?name|surname/.test(h)) return pick(["Chan", "Sok", "Kim", "Lim"]);
  if (/name/.test(h)) return pick(NAMES);
  if (/phone|mobile/.test(h)) return `+855 12 ${Math.floor(r() * 900 + 100)} ${Math.floor(r() * 900 + 100)}`;
  if (/city/.test(h)) return pick(CITIES);
  if (/country/.test(h)) return "KH";
  if (/status/.test(h)) return pick(["active", "pending", "closed"]);
  return pick(WORDS);
}

export interface ExampleOpts {
  /** Random source for mock data; without it the output is fully deterministic and stable. */
  rng?: () => number;
  /** Skip readOnly properties (request) or writeOnly properties (response). */
  mode?: "request" | "response";
  maxDepth?: number;
  /** Honour schema `example` / `examples` / `default`. Default true. */
  useExamples?: boolean;
}

/** Generates a value for a schema. Honours example, default, const, enum, format, min/max, allOf, oneOf/anyOf; cycles end in null. */
export function exampleFromSchema(schema: unknown, root: unknown, o: ExampleOpts = {}, hint = "value"): unknown {
  const maxDepth = o.maxDepth ?? 8;
  const useEx = o.useExamples !== false;
  const gen = (s: unknown, seen: string[], depth: number, h: string): unknown => {
    if (depth > maxDepth || !isObj(s)) return depth > maxDepth ? null : {};
    if (typeof s.$ref === "string") {
      if (seen.includes(s.$ref)) return null;
      const t = resolveLocal(root, s.$ref);
      if (t === undefined) return null;
      return gen(t, [...seen, s.$ref], depth + 1, h);
    }
    if (useEx) {
      if (own(s, "example") && s.example !== undefined) return clone(s.example);
      if (Array.isArray(s.examples) && s.examples.length) return clone(s.examples[0]);
      if (own(s, "default") && s.default !== undefined) return clone(s.default);
    }
    if (own(s, "const")) return clone(s.const);
    if (Array.isArray(s.enum) && s.enum.length) return clone(o.rng ? s.enum[Math.floor(o.rng() * s.enum.length)] : s.enum[0]);
    if (Array.isArray(s.allOf) && s.allOf.length) {
      const parts = s.allOf.map((p: unknown) => gen(p, seen, depth + 1, h));
      const objs = parts.filter(isObj);
      if (objs.length) {
        const own2: Obj = isObj(s.properties) ? (gen({ ...s, allOf: undefined }, seen, depth + 1, h) as Obj) : {};
        return Object.assign({}, ...objs, own2);
      }
      return parts[0];
    }
    for (const key of ["oneOf", "anyOf"] as const) {
      const alts = s[key];
      if (Array.isArray(alts) && alts.length) {
        const nonNull = alts.filter((a: unknown) => !(isObj(a) && a.type === "null"));
        const pool = nonNull.length ? nonNull : alts;
        return gen(pool[o.rng ? Math.floor(o.rng() * pool.length) : 0], seen, depth + 1, h);
      }
    }
    const type = schemaType(s);
    const r = o.rng;
    switch (type) {
      case "string": {
        let v = FORMATS[s.format as string] !== undefined && !r ? FORMATS[s.format as string] : r ? mockString(h, s.format, r) : "string";
        if (typeof s.minLength === "number" && v.length < s.minLength) v = v.padEnd(Math.min(s.minLength, 10_000), "x");
        if (typeof s.maxLength === "number" && v.length > s.maxLength) v = v.slice(0, Math.max(0, s.maxLength));
        return v;
      }
      case "integer":
      case "number": {
        const lo = typeof s.minimum === "number" ? s.minimum : typeof s.exclusiveMinimum === "number" ? s.exclusiveMinimum + 1 : undefined;
        const hi = typeof s.maximum === "number" ? s.maximum : typeof s.exclusiveMaximum === "number" ? s.exclusiveMaximum - 1 : undefined;
        let v: number;
        if (r) {
          const a = lo ?? 0;
          const b = hi ?? a + 1000;
          v = a + r() * (b - a);
          if (type === "integer") v = Math.round(v);
          else v = Math.round(v * 100) / 100;
        } else {
          v = lo ?? (hi !== undefined && hi < 0 ? hi : 0);
          if (hi !== undefined && v > hi) v = hi;
        }
        if (typeof s.multipleOf === "number" && s.multipleOf > 0) v = Math.ceil(v / s.multipleOf) * s.multipleOf;
        return type === "integer" ? Math.trunc(v) : v;
      }
      case "boolean":
        return r ? r() > 0.5 : true;
      case "null":
        return null;
      case "array": {
        const min = typeof s.minItems === "number" ? s.minItems : 0;
        const max = typeof s.maxItems === "number" ? s.maxItems : 50;
        const n = Math.min(max, Math.max(min, r ? 1 + Math.floor(r() * 3) : 1), 20);
        const items = Array.isArray(s.items) ? s.items : [s.items ?? {}];
        return Array.from({ length: n }, (_, i) => gen(items[i % items.length], seen, depth + 1, h));
      }
      case "object": {
        const out: Obj = {};
        const props = isObj(s.properties) ? s.properties : {};
        for (const k of Object.keys(props)) {
          const ps = props[k];
          const rs = isObj(ps) && typeof ps.$ref === "string" ? resolveLocal(root, ps.$ref) : ps;
          if (isObj(rs)) {
            if (o.mode === "request" && rs.readOnly === true) continue;
            if (o.mode === "response" && rs.writeOnly === true) continue;
          }
          Object.defineProperty(out, k, { value: gen(ps, seen, depth + 1, k), enumerable: true, writable: true, configurable: true });
        }
        if (isObj(s.additionalProperties) && !Object.keys(props).length)
          out.additionalProp1 = gen(s.additionalProperties, seen, depth + 1, "value");
        return out;
      }
      default:
        return isObj(s.properties) ? gen({ ...s, type: "object" }, seen, depth, h) : r ? mockString(h, undefined, r) : "string";
    }
  };
  return gen(schema, [], 0, hint);
}

// ---------------------------------------------------------------- media types and bodies

export const isJsonMime = (m: string): boolean => /^application\/(.+\+)?json|^text\/json/i.test(m);

/** Pairs [mime, media] of a 3.x `content` map, JSON first. */
export function mediaEntries(content: unknown): [string, Obj][] {
  if (!isObj(content)) return [];
  const e = Object.entries(content).filter(([, v]) => isObj(v)) as [string, Obj][];
  return e.sort((a, b) => Number(isJsonMime(b[0])) - Number(isJsonMime(a[0])));
}

export function resolveObj(doc: unknown, v: unknown): Obj | null {
  if (isObj(v) && typeof v.$ref === "string") {
    const t = resolveLocal(doc, v.$ref);
    return isObj(t) ? t : null;
  }
  return isObj(v) ? v : null;
}

/** Example payload of a media object: its own example(s), else generated from the schema. */
export function mediaExample(doc: unknown, media: Obj, o: ExampleOpts = {}): unknown {
  if (o.useExamples !== false) {
    if (media.example !== undefined) return clone(media.example);
    if (isObj(media.examples)) {
      const first = Object.values(media.examples)[0];
      const ex = resolveObj(doc, first);
      if (ex && ex.value !== undefined) return clone(ex.value);
    }
  }
  return exampleFromSchema(media.schema ?? {}, doc, o);
}

export function requestBodyOf(doc: Obj, op: Obj): Obj | null {
  return resolveObj(doc, op.requestBody);
}

export function serversOf(doc: Obj): string[] {
  const out: string[] = [];
  if (Array.isArray(doc.servers))
    for (const s of doc.servers)
      if (isObj(s) && typeof s.url === "string") {
        let u: string = s.url;
        if (isObj(s.variables))
          for (const [k, v] of Object.entries(s.variables))
            if (isObj(v) && v.default !== undefined) u = u.split(`{${k}}`).join(String(v.default));
        out.push(u);
      }
  if (typeof doc.host === "string") {
    const schemes = Array.isArray(doc.schemes) && doc.schemes.length ? doc.schemes : ["https"];
    for (const sc of schemes)
      out.push(`${sc}://${doc.host}${typeof doc.basePath === "string" && doc.basePath !== "/" ? doc.basePath : ""}`);
  } else if (typeof doc.basePath === "string") out.push(doc.basePath);
  return out;
}

// ---------------------------------------------------------------- canonical key order

const ROOT_ORDER = [
  "openapi",
  "swagger",
  "info",
  "jsonSchemaDialect",
  "servers",
  "host",
  "basePath",
  "schemes",
  "consumes",
  "produces",
  "tags",
  "externalDocs",
  "security",
  "paths",
  "webhooks",
  "components",
  "definitions",
  "parameters",
  "responses",
  "securityDefinitions",
];
const INFO_ORDER = ["title", "summary", "description", "termsOfService", "contact", "license", "version"];
const ITEM_ORDER = ["$ref", "summary", "description", "servers", "parameters", ...HTTP_METHODS];
const OP_ORDER = [
  "tags",
  "summary",
  "description",
  "externalDocs",
  "operationId",
  "consumes",
  "produces",
  "parameters",
  "requestBody",
  "responses",
  "callbacks",
  "schemes",
  "deprecated",
  "security",
  "servers",
];
const PARAM_ORDER = [
  "name",
  "in",
  "description",
  "required",
  "deprecated",
  "allowEmptyValue",
  "style",
  "explode",
  "allowReserved",
  "schema",
  "content",
  "type",
  "format",
  "items",
  "collectionFormat",
  "default",
  "example",
  "examples",
];
const RESP_ORDER = ["description", "headers", "content", "schema", "examples", "links"];
const MEDIA_ORDER = ["schema", "example", "examples", "encoding"];
const COMP_ORDER = [
  "schemas",
  "responses",
  "parameters",
  "examples",
  "requestBodies",
  "headers",
  "securitySchemes",
  "links",
  "callbacks",
  "pathItems",
];
const SCHEMA_ORDER = [
  "$ref",
  "title",
  "description",
  "type",
  "format",
  "nullable",
  "enum",
  "const",
  "default",
  "example",
  "examples",
  "deprecated",
  "readOnly",
  "writeOnly",
  "minimum",
  "exclusiveMinimum",
  "maximum",
  "exclusiveMaximum",
  "multipleOf",
  "minLength",
  "maxLength",
  "pattern",
  "minItems",
  "maxItems",
  "uniqueItems",
  "minProperties",
  "maxProperties",
  "required",
  "properties",
  "additionalProperties",
  "items",
  "allOf",
  "oneOf",
  "anyOf",
  "not",
  "discriminator",
  "xml",
  "externalDocs",
];

function reorder(o: Obj, order: readonly string[]): Obj {
  const out: Obj = {};
  for (const k of order) if (own(o, k)) out[k] = o[k];
  const rest = Object.keys(o).filter((k) => !order.includes(k));
  for (const k of rest.filter((k) => !isExt(k))) out[k] = o[k];
  for (const k of rest.filter(isExt).sort()) out[k] = o[k];
  return out;
}

export interface CanonOpts {
  sortPaths?: boolean;
  sortSchemas?: boolean;
  sortProperties?: boolean;
}

/** Stable, conventional key order for a whole document (does not change meaning; arrays keep their order). */
export function canonicalize(doc: Obj, opt: CanonOpts = {}): Obj {
  const sortedMap = (m: unknown, sort: boolean, f: (v: unknown) => unknown): unknown => {
    if (!isObj(m)) return m;
    const keys = sort ? Object.keys(m).sort((a, b) => a.localeCompare(b, "en")) : Object.keys(m);
    const out: Obj = {};
    for (const k of keys) Object.defineProperty(out, k, { value: f(m[k]), enumerable: true, writable: true, configurable: true });
    return out;
  };
  const schema = (s: unknown, d = 0): unknown => {
    if (Array.isArray(s)) return s.map((x) => schema(x, d + 1));
    if (!isObj(s) || d > OAS_LIMITS.maxDepth) return s;
    const o = reorder(s, SCHEMA_ORDER);
    for (const k of ["properties", "patternProperties", "$defs", "definitions"])
      if (isObj(o[k])) o[k] = sortedMap(o[k], !!opt.sortProperties && k === "properties", (v) => schema(v, d + 1));
    for (const k of ["items", "additionalProperties", "not", "contains", "if", "then", "else"])
      if (isObj(o[k]) || Array.isArray(o[k])) o[k] = schema(o[k], d + 1);
    for (const k of ["allOf", "oneOf", "anyOf", "prefixItems"]) if (Array.isArray(o[k])) o[k] = o[k].map((x: unknown) => schema(x, d + 1));
    return o;
  };
  const media = (m: unknown): unknown =>
    isObj(m) ? { ...reorder(m, MEDIA_ORDER), ...(isObj(m.schema) ? { schema: schema(m.schema) } : {}) } : m;
  const content = (c: unknown): unknown => sortedMap(c, false, media);
  const param = (p: unknown): unknown => {
    if (!isObj(p)) return p;
    const o = reorder(p, PARAM_ORDER);
    if (isObj(o.schema)) o.schema = schema(o.schema);
    if (isObj(o.content)) o.content = content(o.content);
    return o;
  };
  const response = (r: unknown): unknown => {
    if (!isObj(r)) return r;
    const o = reorder(r, RESP_ORDER);
    if (isObj(o.content)) o.content = content(o.content);
    if (isObj(o.schema)) o.schema = schema(o.schema);
    if (isObj(o.headers)) o.headers = sortedMap(o.headers, false, param);
    return o;
  };
  const responses = (rs: unknown): unknown => {
    if (!isObj(rs)) return rs;
    const keys = Object.keys(rs).sort((a, b) => {
      const ra = a === "default" ? 2 : isExt(a) ? 3 : 1;
      const rb = b === "default" ? 2 : isExt(b) ? 3 : 1;
      return ra - rb || a.localeCompare(b, "en");
    });
    const out: Obj = {};
    for (const k of keys) out[k] = response(rs[k]);
    return out;
  };
  const requestBody = (b: unknown): unknown => {
    if (!isObj(b)) return b;
    const o = reorder(b, ["description", "required", "content"]);
    if (isObj(o.content)) o.content = content(o.content);
    return o;
  };
  const operation = (op: unknown): unknown => {
    if (!isObj(op)) return op;
    const o = reorder(op, OP_ORDER);
    if (Array.isArray(o.parameters)) o.parameters = o.parameters.map(param);
    if (isObj(o.requestBody)) o.requestBody = requestBody(o.requestBody);
    if (isObj(o.responses)) o.responses = responses(o.responses);
    return o;
  };
  const pathItem = (it: unknown): unknown => {
    if (!isObj(it)) return it;
    const o = reorder(it, ITEM_ORDER);
    if (Array.isArray(o.parameters)) o.parameters = o.parameters.map(param);
    for (const m of HTTP_METHODS) if (isObj(o[m])) o[m] = operation(o[m]);
    return o;
  };
  const root = reorder(doc, ROOT_ORDER);
  if (isObj(root.info)) root.info = reorder(root.info, INFO_ORDER);
  if (isObj(root.paths)) root.paths = sortedMap(root.paths, !!opt.sortPaths, pathItem);
  if (isObj(root.webhooks)) root.webhooks = sortedMap(root.webhooks, !!opt.sortPaths, pathItem);
  if (isObj(root.definitions)) root.definitions = sortedMap(root.definitions, !!opt.sortSchemas, (s) => schema(s));
  if (isObj(root.parameters)) root.parameters = sortedMap(root.parameters, !!opt.sortSchemas, param);
  if (isObj(root.responses)) root.responses = sortedMap(root.responses, !!opt.sortSchemas, response);
  if (isObj(root.components)) {
    const c = reorder(root.components, COMP_ORDER);
    if (isObj(c.schemas)) c.schemas = sortedMap(c.schemas, !!opt.sortSchemas, (s) => schema(s));
    if (isObj(c.parameters)) c.parameters = sortedMap(c.parameters, !!opt.sortSchemas, param);
    if (isObj(c.responses)) c.responses = sortedMap(c.responses, !!opt.sortSchemas, response);
    if (isObj(c.requestBodies)) c.requestBodies = sortedMap(c.requestBodies, !!opt.sortSchemas, requestBody);
    if (isObj(c.securitySchemes) && opt.sortSchemas) c.securitySchemes = sortedMap(c.securitySchemes, true, (v) => v);
    root.components = c;
  }
  return root;
}

/** Shape sanity used by the tools before any heavy work. */
export function requireSpecObject(doc: unknown): Obj {
  if (!isObj(doc)) fail("INVALID_SPEC", ["The document must be an object.", "ឯកសារត្រូវតែជា object។"]);
  return doc;
}
