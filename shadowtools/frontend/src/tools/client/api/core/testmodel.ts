/* Test model shared by the API test generators and the framework emitters: TestCase / TestSuite, case generators per strategy
 * (smoke, positive, auth, CRUD, pagination, negative, boundary, integration, regression, contract) built from EndpointDef[]. */
import { fail } from "./spec";
import { Faker, genFromSchema, isObj, own, resolveRef, safeKey, type Obj } from "./mockdata";
import { concretePath, exampleRequestBody, exampleResponse, isCollection, resourceBase, type EndpointDef } from "./mockspec";

export interface JsonCheck {
  /** `$.a.b[0].c` style path (identifier keys only). */
  path: string;
  op: "exists" | "equals" | "type" | "notEmpty";
  value?: unknown;
}

export interface TestCase {
  name: string;
  tag: string;
  method: string;
  /** May contain `{{var}}` placeholders filled by captures of earlier tests. */
  path: string;
  headers?: Record<string, string>;
  query?: Record<string, string>;
  body?: unknown;
  /** Raw (not JSON) body text, used by negative tests. */
  rawBody?: string;
  /** "none": do not add the default Authorization header to this test. */
  auth?: "none" | "default";
  expect: {
    /** `200`, `200,201`, `200-299`, `2xx`, `200-499`. */
    status: string;
    headers?: Record<string, string>;
    json?: JsonCheck[];
    schema?: unknown;
    maxMs?: number;
  };
  capture?: { name: string; path: string }[];
}

export interface TestSuite {
  name: string;
  baseUrl: string;
  tests: TestCase[];
  notes?: string[];
}

export type StatusSpec = { kind: "exact"; n: number } | { kind: "set"; ns: number[] } | { kind: "range"; lo: number; hi: number };

export function parseStatus(s: string): StatusSpec {
  const t = s.trim().toLowerCase();
  let m = /^([1-5])xx$/.exec(t);
  if (m) return { kind: "range", lo: Number(m[1]) * 100, hi: Number(m[1]) * 100 + 99 };
  m = /^(\d{3})-(\d{3})$/.exec(t) as RegExpExecArray | null;
  if (m) return { kind: "range", lo: Number(m[1]), hi: Number(m[2]) };
  const ns = t.split(",").map((x) => Number(x.trim()));
  if (!ns.length || ns.some((n) => !Number.isInteger(n) || n < 100 || n > 599))
    return fail(
      "BAD_STATUS",
      [
        'Status expectation "{s}" is not valid (use 200, 200,201, 200-299 or 4xx).',
        'ស្ថានភាពរំពឹង "{s}" មិនត្រឹមត្រូវ (ប្រើ 200, 200,201, 200-299 ឬ 4xx)។',
      ],
      { s },
    );
  return ns.length === 1 ? { kind: "exact", n: ns[0] } : { kind: "set", ns };
}

export const statusMatches = (spec: StatusSpec, code: number): boolean =>
  spec.kind === "exact" ? code === spec.n : spec.kind === "set" ? spec.ns.includes(code) : code >= spec.lo && code <= spec.hi;

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** `$.a.b[0].c` -> ["a","b",0,"c"], or null when the path has anything but identifier keys and indexes. */
export function pathSegments(path: string): (string | number)[] | null {
  let p = path.trim();
  if (p.startsWith("$")) p = p.slice(1);
  if (p.startsWith("body.")) p = p.slice(4);
  p = p.replace(/^\./, "");
  if (!p) return [];
  const out: (string | number)[] = [];
  for (const part of p.split(".")) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)((?:\[\d+\])*)$/.exec(part);
    if (!m || !safeKey(m[1])) return null;
    out.push(m[1]);
    for (const idx of m[2].matchAll(/\[(\d+)\]/g)) out.push(Number(idx[1]));
  }
  return out;
}

export const segsToPath = (segs: (string | number)[]): string =>
  "$" + segs.map((s) => (typeof s === "number" ? `[${s}]` : `.${s}`)).join("");

export function inferSchema(v: unknown, depth = 0): Obj {
  if (v === null) return { type: "null" };
  if (Array.isArray(v)) return depth > 5 || !v.length ? { type: "array" } : { type: "array", items: inferSchema(v[0], depth + 1) };
  if (isObj(v)) {
    if (depth > 5) return { type: "object" };
    const props: Obj = {};
    for (const [k, x] of Object.entries(v)) if (safeKey(k)) props[k] = inferSchema(x, depth + 1);
    return { type: "object", required: Object.keys(props), properties: props };
  }
  if (typeof v === "number") return { type: Number.isInteger(v) ? "integer" : "number" };
  if (typeof v === "boolean") return { type: "boolean" };
  return { type: "string" };
}

/** Top-level property checks (exists + JSON type) derived from an object schema or an example body. */
export function checksFromBody(schema: unknown, root: unknown, example?: unknown): JsonCheck[] {
  const checks: JsonCheck[] = [];
  const typeOf = (s: unknown): string | undefined => {
    let x = s;
    for (let i = 0; i < 10 && isObj(x) && typeof x.$ref === "string"; i++) x = resolveRef(root, x.$ref);
    if (!isObj(x)) return undefined;
    const t = Array.isArray(x.type) ? x.type[0] : x.type;
    return t === "integer" ? "number" : typeof t === "string" ? t : undefined;
  };
  let s = schema;
  for (let i = 0; i < 10 && isObj(s) && typeof s.$ref === "string"; i++) s = resolveRef(root, s.$ref);
  if (isObj(s) && Array.isArray(s.allOf)) {
    const props: Obj = {};
    const req: string[] = [];
    for (const part of s.allOf) {
      let p = part;
      for (let i = 0; i < 10 && isObj(p) && typeof p.$ref === "string"; i++) p = resolveRef(root, p.$ref);
      if (isObj(p) && isObj(p.properties)) Object.assign(props, p.properties);
      if (isObj(p) && Array.isArray(p.required)) req.push(...(p.required as string[]));
    }
    s = { type: "object", properties: props, required: req };
  }
  if (isObj(s) && isObj(s.properties)) {
    const required = new Set(Array.isArray(s.required) ? (s.required as string[]) : []);
    for (const [k, v] of Object.entries(s.properties)) {
      if (!IDENT.test(k) || !safeKey(k) || !required.has(k)) continue;
      const t = typeOf(v);
      checks.push({ path: `$.${k}`, op: "exists" });
      if (t && ["string", "number", "boolean", "array", "object"].includes(t)) checks.push({ path: `$.${k}`, op: "type", value: t });
    }
  } else if (isObj(example)) {
    for (const [k, v] of Object.entries(example)) {
      if (!IDENT.test(k) || !safeKey(k)) continue;
      checks.push({ path: `$.${k}`, op: "exists" });
      const t = Array.isArray(v) ? "array" : v === null ? undefined : typeof v;
      if (t && ["string", "number", "boolean", "array", "object"].includes(t)) checks.push({ path: `$.${k}`, op: "type", value: t });
    }
  }
  return checks.slice(0, 24);
}

const label = (ep: EndpointDef): string => `${ep.method} ${ep.path}`;
const okRange = "200-299";

function bodyChecks(ep: EndpointDef): JsonCheck[] {
  if (ep.status === 204 || ep.method === "HEAD" || ep.method === "DELETE") return [];
  return checksFromBody(ep.responseSchema, ep.root ?? {}, ep.responseExample);
}

function requestParts(ep: EndpointDef, seed: string | number): Pick<TestCase, "path" | "query" | "body" | "headers"> {
  const query: Record<string, string> = {};
  const f = new Faker(seed);
  for (const p of ep.params) {
    if (p.in === "query" && p.required)
      query[p.name] = String(p.schema ? genFromSchema(p.schema, { faker: f, root: ep.root ?? {} }, p.name) : f.value("word"));
  }
  const body = exampleRequestBody(ep, seed);
  return {
    path: concretePath(ep, seed),
    ...(Object.keys(query).length ? { query } : {}),
    ...(body !== undefined ? { body, headers: { "Content-Type": "application/json" } } : {}),
  };
}

export function positiveCases(eps: EndpointDef[], seed: string | number): TestCase[] {
  return eps.map((ep, i) => ({
    name: `${label(ep)} returns ${ep.status}`,
    tag: "positive",
    method: ep.method,
    ...requestParts(ep, `${seed}:${i}`),
    expect: {
      status: String(ep.status),
      ...(ep.contentType && ep.status !== 204 ? { headers: { "content-type": ep.contentType.split(";")[0] } } : {}),
      json: bodyChecks(ep).length ? bodyChecks(ep) : undefined,
    },
    ...(ep.auth ? {} : { auth: "none" as const }),
  }));
}

export function smokeCases(eps: EndpointDef[], seed: string | number, maxMs = 2000): TestCase[] {
  const safe = eps.filter((e) => e.method === "GET" || e.method === "HEAD");
  const health = safe.filter((e) => /health|status|ping|ready|live/i.test(e.path));
  const rest = safe.filter((e) => !health.includes(e));
  return [...health, ...rest].map((ep, i) => ({
    name: `${ep.method} ${ep.path} is reachable`,
    tag: "smoke",
    method: ep.method,
    ...requestParts(ep, `${seed}:${i}`),
    expect: { status: okRange, maxMs },
    ...(ep.auth ? {} : { auth: "none" as const }),
  }));
}

export function authCases(eps: EndpointDef[], seed: string | number, onlyProtected: boolean, unauthorized = "401"): TestCase[] {
  const target = eps.filter((e) => (onlyProtected ? e.auth : true));
  const out: TestCase[] = [];
  target.forEach((ep, i) => {
    const base = { method: ep.method, ...requestParts(ep, `${seed}:${i}`) };
    const mk = (name: string, headers: Record<string, string> | undefined, status: string, auth: "none" | "default"): TestCase => ({
      ...base,
      name: `${label(ep)} ${name}`,
      tag: "auth",
      headers: { ...(base.headers ?? {}), ...(headers ?? {}) },
      auth,
      expect: { status },
    });
    out.push(
      mk("without credentials is rejected", undefined, unauthorized, "none"),
      mk("with an invalid bearer token is rejected", { Authorization: "Bearer invalid.token.value" }, unauthorized, "none"),
      mk("with a malformed Authorization header is rejected", { Authorization: "NotAScheme !!!" }, unauthorized, "none"),
      mk("with an empty bearer token is rejected", { Authorization: "Bearer " }, unauthorized, "none"),
      { ...base, name: `${label(ep)} with valid credentials succeeds`, tag: "auth", auth: "default", expect: { status: okRange } },
    );
  });
  return out;
}

export function paginationCases(eps: EndpointDef[], style: "page" | "offset" | "cursor"): TestCase[] {
  const out: TestCase[] = [];
  const lists = eps.filter(isCollection);
  for (const ep of lists) {
    const mk = (name: string, query: Record<string, string>, status: string, checks?: JsonCheck[]): TestCase => ({
      name: `${label(ep)} ${name}`,
      tag: "pagination",
      method: "GET",
      path: ep.path,
      query,
      expect: { status, ...(checks ? { json: checks } : {}) },
      ...(ep.auth ? {} : { auth: "none" as const }),
    });
    if (style === "page") {
      out.push(
        mk("first page", { page: "1", size: "5" }, okRange),
        mk("second page", { page: "2", size: "5" }, okRange),
        mk("page far beyond the last page is empty or not found", { page: "99999", size: "5" }, "200,404"),
        mk("page zero is rejected or treated as the first page", { page: "0", size: "5" }, "200,400,422"),
        mk("negative page is rejected or clamped", { page: "-1", size: "5" }, "200,400,422"),
        mk("size zero is rejected or clamped", { page: "1", size: "0" }, "200,400,422"),
        mk("oversized page size is rejected or capped", { page: "1", size: "100000" }, "200,400,422"),
        mk("non numeric page is rejected", { page: "abc", size: "5" }, "400,422"),
      );
    } else if (style === "offset") {
      out.push(
        mk("first window", { offset: "0", limit: "5" }, okRange),
        mk("second window", { offset: "5", limit: "5" }, okRange),
        mk("offset far beyond the end is empty", { offset: "99999999", limit: "5" }, "200,404"),
        mk("negative offset is rejected or clamped", { offset: "-1", limit: "5" }, "200,400,422"),
        mk("limit zero is rejected or clamped", { offset: "0", limit: "0" }, "200,400,422"),
        mk("oversized limit is rejected or capped", { offset: "0", limit: "100000" }, "200,400,422"),
        mk("non numeric limit is rejected", { offset: "0", limit: "abc" }, "400,422"),
      );
    } else {
      out.push(
        mk("first page without a cursor", { limit: "5" }, okRange),
        mk("invalid cursor is rejected", { cursor: "!!not-a-cursor!!", limit: "5" }, "400,404,422"),
        mk("tampered cursor is rejected", { cursor: "eyJvZmZzZXQiOi0xfQ", limit: "5" }, "200,400,422"),
        mk("limit zero is rejected or clamped", { limit: "0" }, "200,400,422"),
        mk("oversized limit is rejected or capped", { limit: "100000" }, "200,400,422"),
      );
    }
  }
  return out;
}

const WRONG: Record<string, unknown> = {
  string: 12345,
  integer: "not-a-number",
  number: "not-a-number",
  boolean: "maybe",
  array: "not-an-array",
  object: "not-an-object",
};

function requiredProps(ep: EndpointDef): { name: string; type: string }[] {
  const out: { name: string; type: string }[] = [];
  const root = ep.root ?? {};
  let s: unknown = ep.requestSchema;
  for (let i = 0; i < 10 && isObj(s) && typeof s.$ref === "string"; i++) s = resolveRef(root, s.$ref);
  if (isObj(s) && Array.isArray(s.allOf)) {
    const props: Obj = {};
    const req: unknown[] = [];
    for (const part of s.allOf) {
      let p = part;
      for (let i = 0; i < 10 && isObj(p) && typeof p.$ref === "string"; i++) p = resolveRef(root, p.$ref);
      if (isObj(p) && isObj(p.properties)) Object.assign(props, p.properties);
      if (isObj(p) && Array.isArray(p.required)) req.push(...p.required);
    }
    s = { properties: props, required: req };
  }
  if (!isObj(s) || !isObj(s.properties)) return out;
  const req = new Set(Array.isArray(s.required) ? (s.required as string[]) : []);
  for (const [k, v] of Object.entries(s.properties)) {
    if (!req.has(k) || !safeKey(k)) continue;
    let t: unknown = v;
    for (let i = 0; i < 10 && isObj(t) && typeof t.$ref === "string"; i++) t = resolveRef(root, t.$ref);
    out.push({ name: k, type: isObj(t) && typeof t.type === "string" ? t.type : "string" });
  }
  return out;
}

export function negativeCases(eps: EndpointDef[], seed: string | number): TestCase[] {
  const out: TestCase[] = [];
  eps.forEach((ep, i) => {
    const base = requestParts(ep, `${seed}:${i}`);
    const noAuth = ep.auth ? {} : { auth: "none" as const };
    const c = (name: string, extra: Partial<TestCase>, status: string): void => {
      out.push({
        name: `${label(ep)} ${name}`,
        tag: "negative",
        method: ep.method,
        path: base.path,
        ...noAuth,
        ...extra,
        expect: { status },
      });
    };
    const bad = "400,415,422";
    if (["POST", "PUT", "PATCH"].includes(ep.method)) {
      c("rejects malformed JSON", { rawBody: '{"broken":', headers: { "Content-Type": "application/json" } }, bad);
      c("rejects an empty body", { rawBody: "", headers: { "Content-Type": "application/json" } }, bad);
      c("rejects an unsupported content type", { rawBody: "plain text", headers: { "Content-Type": "text/plain" } }, bad);
      const req = requiredProps(ep);
      if (req.length)
        c("rejects an empty object (required fields missing)", { body: {}, headers: { "Content-Type": "application/json" } }, "400,422");
      for (const p of req.slice(0, 4)) {
        const body = isObj(base.body) ? { ...base.body } : {};
        body[p.name] = WRONG[p.type] ?? 12345;
        c(`rejects a wrong type for "${p.name}"`, { body, headers: { "Content-Type": "application/json" } }, "400,422");
      }
      const inj = isObj(base.body) ? { ...base.body } : {};
      const firstStr = Object.keys(inj).find((k) => typeof inj[k] === "string");
      if (firstStr) {
        inj[firstStr] = "' OR '1'='1'; --<script>alert(1)</script>";
        c(
          `never crashes on an injection payload in "${firstStr}"`,
          { body: inj, headers: { "Content-Type": "application/json" } },
          "200-499",
        );
      }
    }
    if (/\{[^}]+\}/.test(ep.path))
      c(
        "returns not found for an unknown id",
        {
          path: ep.path.replace(/\{[^{}]+\}/g, "999999999"),
          ...(base.body !== undefined ? { body: base.body, headers: base.headers } : {}),
        },
        "400,404",
      );
    const defined = new Set(eps.filter((e) => e.path === ep.path).map((e) => e.method));
    const absent = ["PATCH", "PUT", "DELETE", "POST"].find((m) => !defined.has(m));
    if (absent && ep.method === "GET")
      out.push({
        name: `${absent} ${ep.path} is not allowed`,
        tag: "negative",
        method: absent,
        path: base.path,
        ...noAuth,
        ...(absent === "DELETE" ? {} : { rawBody: "{}", headers: { "Content-Type": "application/json" } }),
        expect: { status: "404,405,501" },
      });
  });
  return out;
}

export function boundaryCases(eps: EndpointDef[], seed: string | number): { cases: TestCase[]; notes: string[] } {
  const cases: TestCase[] = [];
  const notes: string[] = [];
  eps.forEach((ep, i) => {
    const base = requestParts(ep, `${seed}:${i}`);
    if (["POST", "PUT", "PATCH"].includes(ep.method)) {
      const root = ep.root ?? {};
      let s: unknown = ep.requestSchema;
      for (let k = 0; k < 10 && isObj(s) && typeof s.$ref === "string"; k++) s = resolveRef(root, s.$ref);
      let props: Obj = {};
      if (isObj(s) && isObj(s.allOf === undefined ? s.properties : {})) props = s.properties as Obj;
      else if (isObj(s) && Array.isArray(s.allOf)) {
        for (const part of s.allOf) {
          let p = part;
          for (let k = 0; k < 10 && isObj(p) && typeof p.$ref === "string"; k++) p = resolveRef(root, p.$ref);
          if (isObj(p) && isObj(p.properties)) Object.assign(props, p.properties);
        }
      }
      let found = 0;
      for (const [k, v0] of Object.entries(props)) {
        if (!safeKey(k)) continue;
        let v: unknown = v0;
        for (let t = 0; t < 10 && isObj(v) && typeof v.$ref === "string"; t++) v = resolveRef(root, v.$ref);
        if (!isObj(v)) continue;
        const mk = (name: string, value: unknown, valid: boolean): void => {
          const body = isObj(base.body) ? { ...base.body } : {};
          body[k] = value;
          cases.push({
            name: `${label(ep)} ${name}`,
            tag: "boundary",
            method: ep.method,
            path: base.path,
            body,
            headers: { "Content-Type": "application/json" },
            ...(ep.auth ? {} : { auth: "none" as const }),
            expect: { status: valid ? okRange : "400,422" },
          });
          found++;
        };
        const typ = Array.isArray(v.type) ? v.type[0] : v.type;
        if (typ === "string" && typeof v.minLength === "number" && v.minLength <= 10000) {
          if (v.minLength > 0) mk(`"${k}" one below minLength`, "x".repeat(v.minLength - 1), false);
          mk(`"${k}" at minLength`, "x".repeat(v.minLength), true);
        }
        if (typ === "string" && typeof v.maxLength === "number" && v.maxLength <= 10000) {
          mk(`"${k}" at maxLength`, "x".repeat(v.maxLength), true);
          mk(`"${k}" one above maxLength`, "x".repeat(v.maxLength + 1), false);
        }
        if ((typ === "integer" || typ === "number") && typeof v.minimum === "number") {
          mk(`"${k}" one below minimum`, v.minimum - 1, false);
          mk(`"${k}" at minimum`, v.minimum, true);
        }
        if ((typ === "integer" || typ === "number") && typeof v.maximum === "number") {
          mk(`"${k}" at maximum`, v.maximum, true);
          mk(`"${k}" one above maximum`, v.maximum + 1, false);
        }
        if (Array.isArray(v.enum) && v.enum.length) mk(`"${k}" outside the enum`, "__not_in_enum__", false);
        if (typ === "array" && typeof v.maxItems === "number" && v.maxItems <= 1000)
          mk(
            `"${k}" one above maxItems`,
            Array.from({ length: v.maxItems + 1 }, () => "x"),
            false,
          );
      }
      if (!found)
        notes.push(
          `${label(ep)}: the request schema has no minimum, maximum, minLength, maxLength, maxItems or enum, so no boundary values could be derived.`,
        );
    }
    if (/\{[^}]+\}/.test(ep.path)) {
      for (const [n, v] of [
        ["zero", "0"],
        ["negative", "-1"],
        ["very large", "9223372036854775807"],
      ] as const) {
        cases.push({
          name: `${label(ep)} with a ${n} id`,
          tag: "boundary",
          method: ep.method,
          path: ep.path.replace(/\{[^{}]+\}/g, v),
          ...(base.body !== undefined ? { body: base.body, headers: base.headers } : {}),
          ...(ep.auth ? {} : { auth: "none" as const }),
          expect: { status: "400,404,422" },
        });
      }
    }
  });
  return { cases, notes };
}

const ORDER: Record<string, number> = { POST: 0, GET: 1, PUT: 2, PATCH: 3, DELETE: 4 };

/** CRUD life cycle per resource (create, read, list, update, delete, read after delete). */
export function crudCases(eps: EndpointDef[], seed: string | number, idPath = "$.id"): TestCase[] {
  const groups = new Map<string, EndpointDef[]>();
  for (const ep of eps) {
    const b = resourceBase(ep.path);
    groups.set(b, [...(groups.get(b) ?? []), ep]);
  }
  const out: TestCase[] = [];
  let n = 0;
  for (const [base, list] of groups) {
    const find = (m: string, item: boolean) => list.find((e) => e.method === m && (item ? /\}$/.test(e.path) : !/\}$/.test(e.path)));
    const create = find("POST", false);
    const read = find("GET", true);
    const listEp = find("GET", false);
    const update = find("PUT", true) ?? find("PATCH", true);
    const del = find("DELETE", true);
    if (!create && !read && !update && !del) continue;
    const v = `id${n++ || ""}`;
    const itemPath = `${base}/{{${v}}}`;
    const auth = (e?: EndpointDef) => (e && !e.auth ? { auth: "none" as const } : {});
    const resource = base.split("/").filter(Boolean).pop() ?? "resource";
    if (create) {
      out.push({
        name: `create ${resource}`,
        tag: "crud",
        method: "POST",
        path: create.path,
        ...(exampleRequestBody(create, seed) !== undefined
          ? { body: exampleRequestBody(create, seed), headers: { "Content-Type": "application/json" } }
          : {}),
        ...auth(create),
        expect: { status: String(create.status), json: [{ path: idPath, op: "exists" }] },
        capture: [{ name: v, path: idPath }],
      });
    }
    const idGuard = create ? {} : { path: itemPath.replace(`{{${v}}}`, "1") };
    if (read)
      out.push({
        name: `read ${resource} by id`,
        tag: "crud",
        method: "GET",
        path: itemPath,
        ...idGuard,
        ...auth(read),
        expect: { status: String(read.status), json: create ? [{ path: idPath, op: "exists" }] : undefined },
      });
    if (listEp)
      out.push({
        name: `list ${resource}`,
        tag: "crud",
        method: "GET",
        path: listEp.path,
        ...auth(listEp),
        expect: { status: String(listEp.status) },
      });
    if (update)
      out.push({
        name: `update ${resource}`,
        tag: "crud",
        method: update.method,
        path: itemPath,
        ...idGuard,
        ...(exampleRequestBody(update, `${seed}:u`) !== undefined
          ? { body: exampleRequestBody(update, `${seed}:u`), headers: { "Content-Type": "application/json" } }
          : {}),
        ...auth(update),
        expect: { status: okRange },
      });
    if (del) {
      out.push({
        name: `delete ${resource}`,
        tag: "crud",
        method: "DELETE",
        path: itemPath,
        ...idGuard,
        ...auth(del),
        expect: { status: String(del.status) },
      });
      if (read)
        out.push({
          name: `read ${resource} after delete is not found`,
          tag: "crud",
          method: "GET",
          path: itemPath,
          ...idGuard,
          ...auth(read),
          expect: { status: "404,410" },
        });
    }
  }
  return out;
}

/** Whole-API workflow: all endpoints ordered create -> read -> update -> delete per resource, ids carried between the steps. */
export function integrationCases(eps: EndpointDef[], seed: string | number): TestCase[] {
  const sorted = [...eps].sort((a, b) => {
    const ra = resourceBase(a.path);
    const rb = resourceBase(b.path);
    return ra === rb ? (ORDER[a.method] ?? 9) - (ORDER[b.method] ?? 9) || a.path.length - b.path.length : 0;
  });
  const out: TestCase[] = [];
  const idVar = new Map<string, string>();
  let n = 0;
  for (const ep of sorted) {
    const base = resourceBase(ep.path);
    const hasId = /\{[^{}]+\}$/.test(ep.path);
    const parts = requestParts(ep, `${seed}:${out.length}`);
    let path = parts.path;
    if (hasId && idVar.has(base)) path = ep.path.replace(/\{[^{}]+\}$/, `{{${idVar.get(base)}}}`).replace(/\{([^{}]+)\}/g, "1");
    const tc: TestCase = {
      name: `step ${out.length + 1}: ${label(ep)}`,
      tag: "integration",
      method: ep.method,
      path,
      ...(parts.query ? { query: parts.query } : {}),
      ...(parts.body !== undefined ? { body: parts.body, headers: parts.headers } : {}),
      ...(ep.auth ? {} : { auth: "none" as const }),
      expect: { status: String(ep.status) },
    };
    if (ep.method === "POST" && !hasId) {
      const v = `id${n++ || ""}`;
      idVar.set(base, v);
      tc.capture = [{ name: v, path: "$.id" }];
      tc.expect.json = [{ path: "$.id", op: "exists" }];
    }
    out.push(tc);
  }
  return out;
}

export function contractCases(eps: EndpointDef[], seed: string | number): { cases: TestCase[]; notes: string[] } {
  const notes: string[] = [];
  const cases: TestCase[] = [];
  eps.forEach((ep, i) => {
    if (ep.status === 204) return;
    let schema = ep.responseSchema;
    if (schema === undefined) {
      const ex = exampleResponse(ep, `${seed}:${i}`);
      if (ep.responseExample !== undefined) {
        schema = inferSchema(ep.responseExample);
        notes.push(`${label(ep)}: schema inferred from the documented example.`);
      } else {
        notes.push(`${label(ep)}: no response schema or example, so only the status and the content type are checked.`);
        void ex;
      }
    } else if (ep.root !== undefined) {
      schema = bundleSchema(schema, ep.root);
    }
    cases.push({
      name: `${label(ep)} response matches the contract`,
      tag: "contract",
      method: ep.method,
      ...requestParts(ep, `${seed}:${i}`),
      ...(ep.auth ? {} : { auth: "none" as const }),
      expect: {
        status: String(ep.status),
        headers: { "content-type": (ep.contentType ?? "application/json").split(";")[0] },
        ...(schema !== undefined ? { schema } : {}),
      },
    });
  });
  return { cases, notes };
}

/** Inlines local `$ref`s (depth and size capped) so that the schema is self-contained inside generated tests. */
export function bundleSchema(schema: unknown, root: unknown, depth = 0, seen: string[] = []): unknown {
  if (depth > 12) return {};
  if (Array.isArray(schema)) return schema.map((x) => bundleSchema(x, root, depth + 1, seen));
  if (!isObj(schema)) return schema;
  if (typeof schema.$ref === "string") {
    if (seen.includes(schema.$ref)) return {};
    const t = resolveRef(root, schema.$ref);
    return t === undefined ? {} : bundleSchema(t, root, depth + 1, [...seen, schema.$ref]);
  }
  const out: Obj = {};
  for (const [k, v] of Object.entries(schema))
    if (safeKey(k)) out[k] = k === "example" || k === "examples" ? undefined : bundleSchema(v, root, depth + 1, seen);
  return JSON.parse(JSON.stringify(out)) as Obj;
}

export interface Baseline {
  method: string;
  path: string;
  status: number;
  headers?: Record<string, string>;
  body?: unknown;
  requestBody?: unknown;
}

/** Regression tests from recorded responses: status, content type, the exact structure and (optionally) the stable values. */
export function regressionCases(samples: Baseline[], strict: "structure" | "values"): TestCase[] {
  return samples.map((s) => {
    const json: JsonCheck[] = [];
    if (isObj(s.body)) {
      for (const [k, v] of Object.entries(s.body)) {
        if (!IDENT.test(k) || !safeKey(k)) continue;
        json.push({ path: `$.${k}`, op: "exists" });
        const t = Array.isArray(v) ? "array" : v === null ? undefined : typeof v;
        if (strict === "values" && (typeof v === "string" || typeof v === "number" || typeof v === "boolean"))
          json.push({ path: `$.${k}`, op: "equals", value: v });
        else if (t) json.push({ path: `$.${k}`, op: "type", value: t });
      }
    }
    const ct = Object.entries(s.headers ?? {}).find(([k]) => k.toLowerCase() === "content-type")?.[1];
    return {
      name: `${s.method} ${s.path} still returns ${s.status}`,
      tag: "regression",
      method: s.method,
      path: s.path,
      ...(s.requestBody !== undefined ? { body: s.requestBody, headers: { "Content-Type": "application/json" } } : {}),
      expect: {
        status: String(s.status),
        ...(ct ? { headers: { "content-type": ct.split(";")[0] } } : {}),
        ...(json.length ? { json: json.slice(0, 30) } : {}),
        ...(isObj(s.body) || Array.isArray(s.body) ? { schema: inferSchema(s.body) } : {}),
      },
    };
  });
}

/** Reads a suite JSON (`{ baseUrl, tests: [...] }`) or a bare array of test cases; null when the text is not one. */
export function suiteFromJson(text: string): TestSuite | null {
  const t = text.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return null;
  let v: unknown;
  try {
    v = JSON.parse(t);
  } catch {
    return null;
  }
  const tests = Array.isArray(v) ? v : isObj(v) ? v.tests : undefined;
  if (!Array.isArray(tests) || !tests.length) return null;
  const out: TestCase[] = [];
  for (const raw of tests.slice(0, 500)) {
    if (
      !isObj(raw) ||
      typeof raw.method !== "string" ||
      typeof raw.path !== "string" ||
      !isObj(raw.expect) ||
      typeof raw.expect.status !== "string"
    )
      return null;
    const tc = JSON.parse(JSON.stringify(raw)) as TestCase;
    if (typeof tc.name !== "string") tc.name = `${tc.method} ${tc.path}`;
    if (typeof tc.tag !== "string") tc.tag = "custom";
    tc.method = tc.method.toUpperCase();
    if (!/^[A-Z]{3,7}$/.test(tc.method)) return null;
    parseStatus(tc.expect.status);
    out.push(tc);
  }
  const o = isObj(v) ? v : {};
  return { name: typeof o.name === "string" ? o.name : "API tests", baseUrl: typeof o.baseUrl === "string" ? o.baseUrl : "", tests: out };
}

export const methodHasBody = (m: string): boolean => ["POST", "PUT", "PATCH"].includes(m);
export { own };
