/* JSON Schema engines shared by the schema tools: Ajv-based validation (draft-07, 2019-09, 2020-12 + ajv-formats, from the JSON tools'
 * shared validator), schema inference from samples, local $ref resolution, OpenAPI operation lookup, and compatibility analysis. */
import type { ErrorObject, ValidateFunction } from "ajv";
import { createSchemaValidator } from "../../shared/schema";
import { fail } from "./spec";
import { canonical, esc, hasOwn, isObj, pointerGet, setOwn, unsafeRegex, type Obj } from "./an-kit";

export type Draft = "draft-07" | "2019-09" | "2020-12";
export const DRAFTS: readonly string[] = ["auto", "2020-12", "2019-09", "draft-07"];
export const SCHEMA_URI: Record<Draft, string> = {
  "draft-07": "http://json-schema.org/draft-07/schema#",
  "2019-09": "https://json-schema.org/draft/2019-09/schema",
  "2020-12": "https://json-schema.org/draft/2020-12/schema",
};

export function detectDraft(schema: unknown, wanted: string): { draft: Draft; note?: string } {
  if (wanted !== "auto" && wanted !== "") return { draft: wanted as Draft };
  const uri = isObj(schema) && typeof schema.$schema === "string" ? schema.$schema : "";
  if (uri.includes("2020-12")) return { draft: "2020-12" };
  if (uri.includes("2019-09")) return { draft: "2019-09" };
  if (uri.includes("draft-07")) return { draft: "draft-07" };
  if (/draft-0[346]/.test(uri))
    return {
      draft: "draft-07",
      note: `$schema ${uri} is an older draft; validated as draft-07 (some old keywords such as id or exclusiveMinimum booleans differ).`,
    };
  return { draft: "2020-12" };
}

/** Rejects patterns that could backtrack catastrophically against hostile data. */
export function assertSafePatterns(schema: unknown): void {
  const stack: unknown[] = [schema];
  let n = 0;
  while (stack.length && n++ < 100_000) {
    const x = stack.pop();
    if (Array.isArray(x)) stack.push(...x);
    else if (isObj(x)) {
      for (const [k, v] of Object.entries(x)) {
        if (k === "pattern" && typeof v === "string" && unsafeRegex(v))
          fail(
            "UNSAFE_PATTERN",
            ["The pattern {p} could backtrack catastrophically and was refused.", "ទម្រង់ {p} អាចបណ្ដាលឲ្យ backtrack ខ្លាំង ហើយត្រូវបានបដិសេធ។"],
            { p: v.slice(0, 60) },
          );
        if (k === "patternProperties" && isObj(v))
          for (const p of Object.keys(v))
            if (unsafeRegex(p))
              fail(
                "UNSAFE_PATTERN",
                ["The pattern {p} could backtrack catastrophically and was refused.", "ទម្រង់ {p} អាចបណ្ដាលឲ្យ backtrack ខ្លាំង ហើយត្រូវបានបដិសេធ។"],
                { p: p.slice(0, 60) },
              );
        stack.push(v);
      }
    }
  }
}

export interface Problem {
  pointer: string;
  keyword: string;
  message: string;
  schemaPath: string;
  params: Record<string, unknown>;
}

export const toProblems = (errs: ErrorObject[] | null | undefined): Problem[] =>
  (errs ?? []).slice(0, 500).map((e) => ({
    pointer: e.instancePath || "(root)",
    keyword: e.keyword,
    message: e.message ?? "",
    schemaPath: e.schemaPath,
    params: e.params as Record<string, unknown>,
  }));

/** Compiles `schema` (extra schemas can be referenced by $id). Remote references are never fetched. */
export function compileSchema(schema: unknown, draft: Draft, extras: unknown[] = []): ValidateFunction {
  if (typeof schema !== "boolean" && !isObj(schema))
    fail("INVALID_SCHEMA", ["A JSON Schema must be an object or a boolean.", "JSON Schema ត្រូវតែជា object ឬ boolean។"]);
  assertSafePatterns(schema);
  const ajv = createSchemaValidator(draft, true);
  try {
    for (const e of extras) if (isObj(e) && typeof e.$id === "string") ajv.addSchema(e as never);
    const root = isObj(schema) ? { ...schema } : schema;
    if (isObj(root)) delete root.$schema;
    return ajv.compile(root as never);
  } catch (e) {
    return fail("INVALID_SCHEMA", ["The schema is not valid: {detail}.", "schema មិនត្រឹមត្រូវ៖ {detail}។"], {
      detail: (e instanceof Error ? e.message : String(e)).slice(0, 300),
    });
  }
}

export function validateData(schema: unknown, data: unknown, draft: Draft, extras: unknown[] = []): Problem[] {
  const v = compileSchema(schema, draft, extras);
  v(data);
  return toProblems(v.errors);
}

/** Checks a format name with ajv-formats (cached). Unknown names return null. */
const fmtCache = new Map<string, ValidateFunction | null>();
export function formatCheck(name: string): ((s: string) => boolean) | null {
  if (!fmtCache.has(name)) {
    try {
      fmtCache.set(name, createSchemaValidator("2020-12", false).compile({ type: "string", format: name } as never));
    } catch {
      fmtCache.set(name, null);
    }
  }
  const v = fmtCache.get(name);
  return v ? (s: string) => v(s) === true : null;
}

// ------------------------------------------------------------------------------------------------------ inference

export interface InferOptions {
  draft: Draft;
  formats: boolean;
  required: "intersection" | "all" | "none";
  additionalProperties: boolean;
  enumMax: number;
}

const FORMAT_RES: [string, RegExp][] = [
  ["date-time", /^\d{4}-\d{2}-\d{2}[Tt ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})$/],
  ["date", /^\d{4}-\d{2}-\d{2}$/],
  ["uuid", /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/],
  ["email", /^[^\s@]{1,64}@[^\s@]{1,255}\.[A-Za-z]{2,}$/],
  ["uri", /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s]+$/],
  ["ipv4", /^(?:\d{1,3}\.){3}\d{1,3}$/],
];
export function detectFormat(values: string[]): string | null {
  for (const [name, re] of FORMAT_RES) {
    if (values.every((v) => re.test(v)) && values.every((v) => formatCheck(name)?.(v) ?? true)) return name;
  }
  return null;
}

const typeOf = (v: unknown): string =>
  v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v;

export function inferSchema(samples: unknown[], o: InferOptions, depth = 0): Obj {
  const out: Obj = {};
  if (depth > 100) return out;
  const types = new Set<string>(samples.map(typeOf));
  if (types.has("integer") && types.has("number")) types.delete("integer");
  const list = [...types].sort();
  if (list.length) setOwn(out, "type", list.length === 1 ? list[0] : list);
  const objs = samples.filter(isObj);
  if (objs.length) {
    const keys = new Map<string, unknown[]>();
    let withKey = new Map<string, number>();
    for (const ob of objs)
      for (const k of Object.keys(ob)) {
        if (!keys.has(k)) keys.set(k, []);
        keys.get(k)!.push(ob[k]);
        withKey.set(k, (withKey.get(k) ?? 0) + 1);
      }
    const props: Obj = {};
    for (const [k, vals] of keys) setOwn(props, k, inferSchema(vals, o, depth + 1));
    setOwn(out, "properties", props);
    const req = [...keys.keys()].filter((k) =>
      o.required === "all" ? true : o.required === "intersection" ? withKey.get(k) === objs.length : false,
    );
    if (req.length) setOwn(out, "required", req);
    if (!o.additionalProperties) setOwn(out, "additionalProperties", false);
    withKey = new Map();
  }
  const arrs = samples.filter(Array.isArray) as unknown[][];
  if (arrs.length) {
    const items = arrs.flat();
    if (items.length) setOwn(out, "items", inferSchema(items, o, depth + 1));
  }
  const strs = samples.filter((s): s is string => typeof s === "string");
  if (strs.length) {
    const f = o.formats ? detectFormat(strs) : null;
    if (f) setOwn(out, "format", f);
    else if (o.enumMax > 0 && strs.length >= 3) {
      const distinct = [...new Set(strs)];
      if (distinct.length <= o.enumMax && distinct.length < strs.length) setOwn(out, "enum", distinct.sort());
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------ $ref resolution

export interface RefReport {
  ref: string;
  status: "resolved" | "cyclic" | "unresolved" | "external";
  at: string;
}

function indexAnchors(root: unknown, bundle: unknown[]): Map<string, unknown> {
  const idx = new Map<string, unknown>();
  const scan = (x: unknown, base: string): void => {
    const stack: unknown[] = [x];
    let n = 0;
    while (stack.length && n++ < 100_000) {
      const cur = stack.pop();
      if (Array.isArray(cur)) stack.push(...cur);
      else if (isObj(cur)) {
        if (typeof cur.$id === "string" && cur !== x) idx.set(cur.$id, cur);
        if (typeof cur.$anchor === "string") idx.set(`${base}#${cur.$anchor}`, cur);
        stack.push(...Object.values(cur));
      }
    }
  };
  for (const b of bundle)
    if (isObj(b) && typeof b.$id === "string") {
      idx.set(b.$id, b);
      scan(b, b.$id);
    }
  const rootId = isObj(root) && typeof root.$id === "string" ? root.$id : "";
  if (rootId) idx.set(rootId, root);
  scan(root, rootId);
  return idx;
}

/** Inlines local ($defs, definitions, JSON pointers, $anchor) and bundled ($id) references. Cycles stay as $ref. Never fetches anything. */
export function derefSchema(
  root: unknown,
  bundle: unknown[] = [],
  keepCyclic = true,
): { schema: unknown; report: RefReport[]; nodes: number } {
  const report: RefReport[] = [];
  const idx = indexAnchors(root, bundle);
  let nodes = 0;
  const lookup = (ref: string): { target: unknown; docRoot: unknown } | null => {
    if (ref.startsWith("#")) {
      const target =
        ref === "#" || ref.startsWith("#/")
          ? pointerGet(root, ref)
          : idx.get(`${isObj(root) && typeof root.$id === "string" ? root.$id : ""}${ref}`);
      return target === undefined ? null : { target, docRoot: root };
    }
    const [base, frag = ""] = ref.split("#");
    const doc = idx.get(base) ?? (isObj(root) && root.$id === base ? root : undefined);
    if (doc === undefined) return null;
    const target = frag === "" ? doc : frag.startsWith("/") ? pointerGet(doc, "#" + frag) : idx.get(`${base}#${frag}`);
    return target === undefined ? null : { target, docRoot: doc };
  };
  const walk = (node: unknown, stack: string[], at: (string | number)[]): unknown => {
    if (++nodes > 200_000)
      fail("TOO_MANY_NODES", [
        "Resolving the references expands to more than 200000 nodes (possible reference bomb).",
        "ការដោះស្រាយ reference ពង្រីកដល់ជាង 200000 node (អាចជា reference bomb)។",
      ]);
    if (stack.length > 64) return node;
    if (Array.isArray(node)) return node.map((x, i) => walk(x, stack, [...at, i]));
    if (!isObj(node)) return node;
    if (typeof node.$ref === "string") {
      const ref = node.$ref;
      const where = "#" + at.map((p) => "/" + esc(String(p))).join("");
      if (stack.includes(ref)) {
        report.push({ ref, status: "cyclic", at: where });
        return keepCyclic ? node : { ...node };
      }
      const hit = lookup(ref);
      if (!hit) {
        report.push({ ref, status: /^[a-z][a-z0-9+.-]*:/i.test(ref) && !ref.startsWith("#") ? "external" : "unresolved", at: where });
        return node;
      }
      report.push({ ref, status: "resolved", at: where });
      const resolved = walk(hit.target, [...stack, ref], at);
      const { $ref: _r, ...siblings } = node;
      void _r;
      if (Object.keys(siblings).length === 0) return resolved;
      const rest = walk(siblings, stack, at) as Obj;
      return isObj(resolved) ? { ...resolved, ...rest } : rest;
    }
    const out: Obj = {};
    for (const [k, v] of Object.entries(node)) setOwn(out, k, walk(v, stack, [...at, k]));
    return out;
  };
  return { schema: walk(root, [], []), report, nodes };
}

// ------------------------------------------------------------------------------------------------------ OpenAPI lookup

export const isOpenApi = (d: unknown): d is Obj =>
  isObj(d) && (typeof d.openapi === "string" || typeof d.swagger === "string") && isObj(d.paths);
export const METHOD_KEYS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

export interface OpSchemas {
  method: string;
  path: string;
  op: Obj;
  requestSchemas: Record<string, unknown>;
  requestRequired: boolean;
  responses: Record<string, Record<string, unknown>>;
}

const mediaSchemas = (content: unknown): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  if (isObj(content))
    for (const [mt, m] of Object.entries(content))
      if (isObj(m) && m.schema !== undefined) setOwn(out, mt.toLowerCase().split(";")[0].trim(), m.schema);
  return out;
};
const refTo = (doc: Obj, x: unknown): unknown => {
  let cur = x;
  for (let i = 0; i < 8 && isObj(cur) && typeof cur.$ref === "string" && cur.$ref.startsWith("#"); i++) cur = pointerGet(doc, cur.$ref);
  return cur;
};

/** Reads one operation (OpenAPI 3.x or Swagger 2.0) into request and response schemas keyed by media type. */
export function readOperation(doc: Obj, path: string, method: string): OpSchemas | null {
  const paths = doc.paths as Obj;
  const item = refTo(doc, hasOwn(paths, path) ? paths[path] : undefined);
  if (!isObj(item)) return null;
  const op = refTo(doc, item[method.toLowerCase()]);
  if (!isObj(op)) return null;
  const consumes = Array.isArray(op.consumes)
    ? (op.consumes as string[])
    : Array.isArray(doc.consumes)
      ? (doc.consumes as string[])
      : ["application/json"];
  const produces = Array.isArray(op.produces)
    ? (op.produces as string[])
    : Array.isArray(doc.produces)
      ? (doc.produces as string[])
      : ["application/json"];
  let requestSchemas: Record<string, unknown> = {};
  let requestRequired = false;
  const rb = refTo(doc, op.requestBody);
  if (isObj(rb)) {
    requestSchemas = mediaSchemas(rb.content);
    requestRequired = rb.required === true;
  } else {
    const params = [...(Array.isArray(item.parameters) ? item.parameters : []), ...(Array.isArray(op.parameters) ? op.parameters : [])].map(
      (p) => refTo(doc, p),
    );
    const body = params.find((p) => isObj(p) && p.in === "body");
    if (isObj(body) && body.schema !== undefined) {
      for (const mt of consumes) setOwn(requestSchemas, mt.toLowerCase(), body.schema);
      requestRequired = body.required === true;
    }
  }
  const responses: Record<string, Record<string, unknown>> = {};
  if (isObj(op.responses))
    for (const [code, r0] of Object.entries(op.responses)) {
      const r = refTo(doc, r0);
      if (!isObj(r)) continue;
      let m = mediaSchemas(r.content);
      if (!Object.keys(m).length && r.schema !== undefined) {
        m = {};
        for (const mt of produces) setOwn(m, mt.toLowerCase(), r.schema);
      }
      setOwn(responses, code.toUpperCase(), m);
    }
  return { method: method.toLowerCase(), path, op, requestSchemas, requestRequired, responses };
}

/** Builds a self-contained schema for `node` of an OpenAPI document (components stay reachable by local $ref). */
export function schemaInDoc(doc: Obj, node: unknown): { schema: unknown; draft: Draft } {
  const v3 = typeof doc.openapi === "string";
  const is31 = v3 && String(doc.openapi).startsWith("3.1");
  const holder: Obj = isObj(node) ? { ...node } : {};
  if (!isObj(node)) return { schema: node, draft: "draft-07" };
  if (doc.components !== undefined) setOwn(holder, "components", doc.components);
  if (doc.definitions !== undefined) setOwn(holder, "definitions", doc.definitions);
  return { schema: holder, draft: is31 ? "2020-12" : "draft-07" };
}

/** Swagger 2.0 `#/definitions` and OpenAPI 3.0 `nullable` need no rewriting for Ajv (nullable is a built-in keyword); `x-nullable` is mapped. */
export function pickStatus(
  responses: Record<string, Record<string, unknown>>,
  status: string,
): { key: string; media: Record<string, unknown> } | null {
  const s = status.toUpperCase();
  if (hasOwn(responses, s)) return { key: s, media: responses[s] };
  const range = s[0] + "XX";
  if (hasOwn(responses, range)) return { key: range, media: responses[range] };
  if (hasOwn(responses, "DEFAULT")) return { key: "default", media: responses["DEFAULT"] };
  return null;
}

// ------------------------------------------------------------------------------------------------------ compatibility

export type Severity = "breaking" | "warning" | "safe";
export interface Change {
  path: string;
  kind: string;
  severity: Severity;
  message: string;
}
export type Direction = "request" | "response" | "both";

const typeSet = (s: Obj): Set<string> => {
  const t = s.type;
  const set = new Set<string>(Array.isArray(t) ? (t as string[]) : typeof t === "string" ? [t] : []);
  if (s.nullable === true) set.add("null");
  return set;
};
const covers = (wide: Set<string>, narrow: Set<string>): boolean =>
  [...narrow].every((t) => wide.has(t) || (t === "integer" && wide.has("number")));
const NUM_UP = ["maximum", "exclusiveMaximum", "maxLength", "maxItems", "maxProperties"];
const NUM_LO = ["minimum", "exclusiveMinimum", "minLength", "minItems", "minProperties"];

/** Compares two (already dereferenced) schemas. `dir` says who produces the data: request (client -> server), response (server -> client) or both (strictest). */
export function schemaChanges(a: unknown, b: unknown, dir: Direction, at = "$", out: Change[] = [], depth = 0): Change[] {
  if (depth > 60 || out.length > 2000) return out;
  const push = (kind: string, severity: Severity, message: string): void => void out.push({ path: at, kind, severity, message });
  if (!isObj(a) || !isObj(b)) {
    if (canonical(a) !== canonical(b))
      push("schema-changed", "warning", "Schema changed between boolean/non-object forms; review manually.");
    return out;
  }
  const strict = dir === "both";
  const sev = (reqBreaks: boolean, respBreaks: boolean): Severity =>
    strict
      ? reqBreaks || respBreaks
        ? "breaking"
        : "safe"
      : dir === "request"
        ? reqBreaks
          ? "breaking"
          : "safe"
        : respBreaks
          ? "breaking"
          : "safe";

  const ta = typeSet(a);
  const tb = typeSet(b);
  if (canonical([...ta].sort()) !== canonical([...tb].sort()) && (ta.size || tb.size)) {
    const reqBreaks = !covers(tb, ta);
    const respBreaks = !covers(ta, tb);
    push(
      "type-changed",
      sev(reqBreaks, respBreaks),
      `type changed from ${[...ta].join("|") || "(any)"} to ${[...tb].join("|") || "(any)"}`,
    );
  }
  if (a.format !== b.format) {
    const removed = a.format !== undefined && b.format === undefined;
    push("format-changed", sev(!removed, true), `format changed from ${String(a.format ?? "(none)")} to ${String(b.format ?? "(none)")}`);
  }
  const ea = Array.isArray(a.enum) ? (a.enum as unknown[]).map(canonical) : null;
  const eb = Array.isArray(b.enum) ? (b.enum as unknown[]).map(canonical) : null;
  if (ea || eb) {
    const sa = new Set(ea ?? []);
    const sb = new Set(eb ?? []);
    const removedVals = ea ? ea.filter((x) => !sb.has(x)) : [];
    const addedVals = eb ? eb.filter((x) => !sa.has(x)) : [];
    if (ea && !eb) push("enum-removed", sev(false, true), "enum constraint removed (any value is now possible)");
    else if (!ea && eb) push("enum-added", sev(true, false), `enum constraint added: ${eb.join(", ")}`);
    else {
      if (removedVals.length) push("enum-narrowed", sev(true, false), `enum values removed: ${removedVals.join(", ")}`);
      if (addedVals.length) push("enum-widened", sev(false, true), `enum values added: ${addedVals.join(", ")}`);
    }
  }
  for (const k of NUM_UP) {
    const x = a[k] as number | undefined;
    const y = b[k] as number | undefined;
    if (x === y) continue;
    const tighter = y !== undefined && (x === undefined || y < x);
    push(`${k}-changed`, sev(tighter, !tighter), `${k} changed from ${String(x ?? "(none)")} to ${String(y ?? "(none)")}`);
  }
  for (const k of NUM_LO) {
    const x = a[k] as number | undefined;
    const y = b[k] as number | undefined;
    if (x === y) continue;
    const tighter = y !== undefined && (x === undefined || y > x);
    push(`${k}-changed`, sev(tighter, !tighter), `${k} changed from ${String(x ?? "(none)")} to ${String(y ?? "(none)")}`);
  }
  if (a.pattern !== b.pattern)
    push("pattern-changed", sev(true, true), `pattern changed from ${String(a.pattern ?? "(none)")} to ${String(b.pattern ?? "(none)")}`);
  const pa = isObj(a.properties) ? a.properties : {};
  const pb = isObj(b.properties) ? b.properties : {};
  const ra = new Set(Array.isArray(a.required) ? (a.required as string[]) : []);
  const rb = new Set(Array.isArray(b.required) ? (b.required as string[]) : []);
  const apNew = b.additionalProperties === false;
  for (const k of Object.keys(pa)) {
    const here = `${at}.${k}`;
    if (!hasOwn(pb, k)) {
      out.push({
        path: here,
        kind: "property-removed",
        severity: sev(apNew, true),
        message: apNew ? "property removed and additionalProperties is false" : "property removed",
      });
      continue;
    }
    schemaChanges(pa[k], pb[k], dir, here, out, depth + 1);
  }
  for (const k of Object.keys(pb))
    if (!hasOwn(pa, k))
      out.push({
        path: `${at}.${k}`,
        kind: "property-added",
        severity: "safe",
        message: rb.has(k) ? "property added (required)" : "property added (optional)",
      });
  for (const k of rb)
    if (!ra.has(k)) out.push({ path: `${at}.${k}`, kind: "required-added", severity: sev(true, false), message: "now required" });
  for (const k of ra)
    if (!rb.has(k))
      out.push({
        path: `${at}.${k}`,
        kind: "required-removed",
        severity: sev(false, true),
        message: "no longer required (the field may be absent)",
      });
  if (
    a.additionalProperties !== b.additionalProperties &&
    !(a.additionalProperties === undefined && b.additionalProperties === true) &&
    !(a.additionalProperties === true && b.additionalProperties === undefined)
  ) {
    const closed = b.additionalProperties === false;
    push(
      "additional-properties-changed",
      sev(closed, !closed),
      `additionalProperties changed from ${canonical(a.additionalProperties ?? true)} to ${canonical(b.additionalProperties ?? true)}`,
    );
  }
  if (a.items !== undefined || b.items !== undefined) {
    if (a.items !== undefined && b.items !== undefined) schemaChanges(a.items, b.items, dir, `${at}[]`, out, depth + 1);
    else push("items-changed", "warning", "items definition added or removed");
  }
  if (b.deprecated === true && a.deprecated !== true) push("deprecated", "safe", "marked deprecated");
  for (const k of ["oneOf", "anyOf", "allOf"]) {
    if (canonical(a[k]) !== canonical(b[k])) {
      const la = Array.isArray(a[k]) ? (a[k] as unknown[]) : [];
      const lb = Array.isArray(b[k]) ? (b[k] as unknown[]) : [];
      if (la.length === lb.length && la.length) la.forEach((s, i) => schemaChanges(s, lb[i], dir, `${at}.${k}[${i}]`, out, depth + 1));
      else push(`${k}-changed`, "warning", `${k} changed (${la.length} -> ${lb.length} branches); review manually`);
    }
  }
  return out;
}

export interface ContractResult {
  mode: "openapi" | "schema";
  changes: Change[];
}

/** Compares two OpenAPI documents operation by operation, or two JSON Schemas. */
export function contractChanges(oldDoc: unknown, newDoc: unknown, dir: Direction): ContractResult {
  if (isOpenApi(oldDoc) && isOpenApi(newDoc)) {
    const changes: Change[] = [];
    const add = (path: string, kind: string, severity: Severity, message: string): void =>
      void changes.push({ path, kind, severity, message });
    const op = (d: Obj): Map<string, OpSchemas> => {
      const m = new Map<string, OpSchemas>();
      for (const p of Object.keys(d.paths as Obj))
        for (const me of METHOD_KEYS) {
          const o = readOperation(d, p, me);
          if (o) m.set(`${me.toUpperCase()} ${p}`, o);
        }
      return m;
    };
    const A = op(oldDoc);
    const B = op(newDoc);
    for (const [key, ao] of A) {
      const bo = B.get(key);
      if (!bo) {
        add(key, "operation-removed", "breaking", "operation removed");
        continue;
      }
      const params = (d: Obj, o: OpSchemas): Map<string, Obj> => {
        const item = refTo(d, (d.paths as Obj)[o.path]) as Obj;
        const m = new Map<string, Obj>();
        for (const p0 of [
          ...(Array.isArray(item.parameters) ? item.parameters : []),
          ...(Array.isArray(o.op.parameters) ? o.op.parameters : []),
        ]) {
          const p = refTo(d, p0);
          if (isObj(p) && typeof p.name === "string" && p.in !== "body") m.set(`${String(p.in)}:${p.name}`, p);
        }
        return m;
      };
      const pa = params(oldDoc, ao);
      const pb = params(newDoc, bo);
      const sch = (d: Obj, p: Obj): unknown =>
        derefSchema(schemaInDoc(d, p.schema ?? { type: p.type, format: p.format, enum: p.enum }).schema).schema;
      for (const [pk, p] of pa) {
        const q = pb.get(pk);
        if (!q) add(`${key} param ${pk}`, "parameter-removed", "warning", "parameter removed");
        else {
          if (q.required === true && p.required !== true)
            add(`${key} param ${pk}`, "parameter-now-required", "breaking", "parameter is now required");
          schemaChanges(sch(oldDoc, p), sch(newDoc, q), "request", `${key} param ${pk}`).forEach((c) => changes.push(c));
        }
      }
      for (const [pk, q] of pb)
        if (!pa.has(pk))
          add(
            `${key} param ${pk}`,
            "parameter-added",
            q.required === true ? "breaking" : "safe",
            q.required === true ? "new required parameter" : "new optional parameter",
          );
      if (bo.requestRequired && !ao.requestRequired)
        add(`${key} request body`, "body-now-required", "breaking", "request body is now required");
      for (const mt of Object.keys(ao.requestSchemas)) {
        if (!hasOwn(bo.requestSchemas, mt)) {
          add(`${key} request ${mt}`, "media-type-removed", "breaking", "request media type removed");
          continue;
        }
        const x = derefSchema(schemaInDoc(oldDoc, ao.requestSchemas[mt]).schema).schema;
        const y = derefSchema(schemaInDoc(newDoc, bo.requestSchemas[mt]).schema).schema;
        schemaChanges(x, y, "request", `${key} request ${mt} $`).forEach((c) => changes.push(c));
      }
      for (const [code, media] of Object.entries(ao.responses)) {
        const nb = bo.responses[code];
        if (!nb) {
          add(`${key} response ${code}`, "response-removed", /^2/.test(code) ? "breaking" : "warning", "documented response removed");
          continue;
        }
        for (const mt of Object.keys(media)) {
          if (!hasOwn(nb, mt)) {
            add(`${key} response ${code} ${mt}`, "media-type-removed", "breaking", "response media type removed");
            continue;
          }
          const x = derefSchema(schemaInDoc(oldDoc, media[mt]).schema).schema;
          const y = derefSchema(schemaInDoc(newDoc, nb[mt]).schema).schema;
          schemaChanges(x, y, "response", `${key} response ${code} ${mt} $`).forEach((c) => changes.push(c));
        }
      }
      for (const code of Object.keys(bo.responses))
        if (!hasOwn(ao.responses, code)) add(`${key} response ${code}`, "response-added", "safe", "new documented response");
      if (JSON.stringify(ao.op.security ?? null) !== JSON.stringify(bo.op.security ?? null))
        add(
          `${key} security`,
          "security-changed",
          Array.isArray(bo.op.security) && bo.op.security.length > (Array.isArray(ao.op.security) ? ao.op.security.length : 0)
            ? "breaking"
            : "warning",
          "security requirements changed",
        );
      if (ao.op.operationId !== bo.op.operationId)
        add(`${key} operationId`, "operation-id-changed", "warning", "operationId changed (generated client method names change)");
      if (bo.op.deprecated === true && ao.op.deprecated !== true) add(key, "deprecated", "safe", "operation deprecated");
    }
    for (const key of B.keys()) if (!A.has(key)) add(key, "operation-added", "safe", "new operation");
    return { mode: "openapi", changes };
  }
  const a = derefSchema(oldDoc).schema;
  const b = derefSchema(newDoc).schema;
  return { mode: "schema", changes: schemaChanges(a, b, dir) };
}
