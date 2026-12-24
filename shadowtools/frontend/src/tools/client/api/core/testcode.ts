/* Framework emitters: TestSuite -> source code for JUnit 5, REST Assured, Spring MockMvc / WebTestClient, Postman, Playwright, Cypress, Jest,
 * Pytest, Supertest and Pact. All user strings pass through the escapers of codeesc.ts; secrets are always environment placeholders. */
import { fail } from "./spec";
import { javaStr, jsStr, ident, oneLine, pascal, pyStr } from "./codeesc";
import { isObj, safeKey } from "./mockdata";
import { parseStatus, pathSegments, type JsonCheck, type StatusSpec, type TestCase, type TestSuite } from "./testmodel";

export type AuthType = "none" | "bearer" | "basic" | "apikey";
export interface EmitOptions {
  auth: AuthType;
  className?: string;
  baseUrl: string;
}

export type Part = { lit: string } | { v: string; env: boolean };

const VAR = /\{\{(env:)?([A-Za-z_][A-Za-z0-9_]*)\}\}/g;
/** Splits `/pets/{{id}}` into literal and variable parts. Variable names are plain identifiers (never `__proto__`). */
export function splitVars(s: string): Part[] {
  const out: Part[] = [];
  let last = 0;
  for (const m of s.matchAll(VAR)) {
    if (!safeKey(m[2])) continue;
    if (m.index > last) out.push({ lit: s.slice(last, m.index) });
    out.push({ v: m[2], env: Boolean(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ lit: s.slice(last) });
  return out;
}

export interface Prepared {
  tc: TestCase;
  n: number;
  method: string;
  url: Part[];
  headers: [string, Part[]][];
  body?: Part[];
  /** Plain (variable-free) body text, for languages that want a literal. */
  bodyText?: string;
  hasEnvAuth: boolean;
}

const encQ = (s: string): string =>
  s
    .split(/(\{\{[^}]*\}\})/)
    .map((p) => (/^\{\{[^}]*\}\}$/.test(p) ? p : encodeURIComponent(p)))
    .join("");

export function authHeader(type: AuthType): [string, string] | null {
  if (type === "bearer") return ["Authorization", "Bearer {{env:API_TOKEN}}"];
  if (type === "basic") return ["Authorization", "Basic {{env:API_BASIC}}"];
  if (type === "apikey") return ["X-API-Key", "{{env:API_KEY}}"];
  return null;
}

export function prepare(suite: TestSuite, auth: AuthType): Prepared[] {
  if (suite.tests.length > 300) return fail("TOO_MANY", ["More than 300 tests; split the input.", "ការធ្វើតេស្តលើស ៣០០ សូមបំបែកទិន្នន័យ។"]);
  return suite.tests.map((tc, i) => {
    let path = tc.path.startsWith("/") || /^https?:\/\//i.test(tc.path) ? tc.path : "/" + tc.path;
    const q = Object.entries(tc.query ?? {}).filter(([k]) => safeKey(k));
    if (q.length) path += (path.includes("?") ? "&" : "?") + q.map(([k, v]) => `${encodeURIComponent(k)}=${encQ(String(v))}`).join("&");
    const headers: [string, string][] = [];
    const given = Object.entries(tc.headers ?? {}).filter(([k]) => safeKey(k) && /^[A-Za-z0-9-]+$/.test(k));
    const ah = authHeader(auth);
    if (ah && tc.auth !== "none" && !given.some(([k]) => k.toLowerCase() === ah[0].toLowerCase())) headers.push(ah);
    headers.push(...given.map(([k, v]) => [k, String(v)] as [string, string]));
    const text = tc.rawBody !== undefined ? tc.rawBody : tc.body !== undefined ? JSON.stringify(tc.body) : undefined;
    return {
      tc,
      n: i + 1,
      method: tc.method,
      url: splitVars(path),
      headers: headers.map(([k, v]) => [k, splitVars(v)] as [string, Part[]]),
      body: text !== undefined ? splitVars(text) : undefined,
      bodyText: text,
      hasEnvAuth: Boolean(ah) && tc.auth !== "none",
    };
  });
}

const nameOf = (p: Prepared): string => oneLine(p.tc.name);
const exactStatus = (s: StatusSpec): number => (s.kind === "exact" ? s.n : s.kind === "set" ? s.ns[0] : s.lo);
export { exactStatus };

// ------------------------------------------------------------------ shared expression builders

function join(
  parts: Part[],
  lit: (s: string) => string,
  v: (name: string, env: boolean) => string,
  plus = " + ",
  empty = '""',
  startString = true,
): string {
  if (!parts.length) return empty;
  const xs = parts.map((p) => ("lit" in p ? lit(p.lit) : v(p.v, p.env)));
  if (startString && !("lit" in parts[0])) xs.unshift(empty);
  return xs.join(plus);
}

const jsx = (parts: Part[], env = (n: string) => `(process.env.${n} ?? "")`): string =>
  join(parts, jsStr, (n, e) => (e ? env(n) : `vars.${n}`));
const pyx = (parts: Part[]): string => join(parts, pyStr, (n, e) => (e ? `os.environ.get(${pyStr(n)}, "")` : `VARS.get(${pyStr(n)}, "")`));
const jvx = (parts: Part[]): string =>
  join(parts, javaStr, (n, e) => (e ? `System.getenv().getOrDefault(${javaStr(n)}, "")` : `VARS.getOrDefault(${javaStr(n)}, "")`));

const lit = (v: unknown): string => JSON.stringify(v) ?? "null";
const segsJson = (path: string): string | null => {
  const s = pathSegments(path);
  return s === null ? null : JSON.stringify(s);
};
const jsType = (t: string): string => (t === "array" ? "array" : t);
const MAX_SCHEMA_CHARS = 30000;
const schemaText = (schema: unknown): string | null => {
  const t = JSON.stringify(schema);
  return t && t.length <= MAX_SCHEMA_CHARS ? t : null;
};

// ------------------------------------------------------------------ JavaScript family

function jsStatusLines(
  spec: StatusSpec,
  actual: string,
  d: {
    eq: (a: string, b: string) => string;
    inSet: (a: string, list: string) => string;
    range: (a: string, lo: number, hi: number) => string;
  },
): string {
  if (spec.kind === "exact") return d.eq(actual, String(spec.n));
  if (spec.kind === "set") return d.inSet(actual, `[${spec.ns.join(", ")}]`);
  return d.range(actual, spec.lo, spec.hi);
}

/** Assertions on `json` (parsed body), `status`, `getHeader(name)`, `ms` shared by jest / supertest / playwright. */
function jsExpectations(p: Prepared, style: "jest" | "chai"): string[] {
  const e = p.tc.expect;
  const L: string[] = [];
  const chai = style === "chai";
  const st = parseStatus(e.status);
  L.push(
    jsStatusLines(st, "status", {
      eq: (a, b) => (chai ? `expect(${a}).to.equal(${b});` : `expect(${a}).toBe(${b});`),
      inSet: (a, l) => (chai ? `expect(${l}).to.include(${a});` : `expect(${l}).toContain(${a});`),
      range: (a, lo, hi) =>
        chai
          ? `expect(${a}).to.be.within(${lo}, ${hi});`
          : `expect(${a}).toBeGreaterThanOrEqual(${lo});\n    expect(${a}).toBeLessThanOrEqual(${hi});`,
    }),
  );
  for (const [k, v] of Object.entries(e.headers ?? {})) {
    if (!/^[A-Za-z0-9-]+$/.test(k) || !safeKey(k)) continue;
    if (v === "*")
      L.push(chai ? `expect(getHeader(${jsStr(k)})).to.not.equal(undefined);` : `expect(getHeader(${jsStr(k)})).toBeDefined();`);
    else
      L.push(
        chai
          ? `expect(String(getHeader(${jsStr(k)}) ?? "").toLowerCase()).to.include(${jsStr(String(v).toLowerCase())});`
          : `expect(String(getHeader(${jsStr(k)}) ?? "").toLowerCase()).toContain(${jsStr(String(v).toLowerCase())});`,
      );
  }
  for (const c of e.json ?? []) {
    const segs = segsJson(c.path);
    if (segs === null) continue;
    const at = `at(json, ${segs})`;
    L.push(...jsCheck(c, at, chai));
  }
  if (e.schema !== undefined) {
    const t = schemaText(e.schema);
    if (t) L.push(chai ? `expect(validate(json), JSON.stringify(validate.errors)).to.equal(true);` : `expect(validate(json)).toBe(true);`);
  }
  if (e.maxMs !== undefined) L.push(chai ? `expect(ms).to.be.below(${Number(e.maxMs)});` : `expect(ms).toBeLessThan(${Number(e.maxMs)});`);
  return L;
}

function jsCheck(c: JsonCheck, at: string, chai: boolean): string[] {
  const V = lit(c.value);
  if (c.op === "exists") return [chai ? `expect(${at}).to.not.equal(undefined);` : `expect(${at}).toBeDefined();`];
  if (c.op === "notEmpty") return [chai ? `expect(${at}).to.not.be.empty;` : `expect(${at}).toBeTruthy();`];
  if (c.op === "equals") return [chai ? `expect(${at}).to.deep.equal(${V});` : `expect(${at}).toEqual(${V});`];
  const t = jsType(String(c.value));
  if (t === "array") return [chai ? `expect(Array.isArray(${at})).to.equal(true);` : `expect(Array.isArray(${at})).toBe(true);`];
  return [chai ? `expect(typeof ${at}).to.equal(${jsStr(t)});` : `expect(typeof ${at}).toBe(${jsStr(t)});`];
}

const JS_HELPERS = `function at(obj, segs) {
  return segs.reduce((o, k) => (o === undefined || o === null ? undefined : o[k]), obj);
}`;

function jsCaptures(p: Prepared): string[] {
  return (p.tc.capture ?? []).flatMap((c) => {
    const segs = segsJson(c.path);
    return segs && safeKey(c.name) && /^[A-Za-z_]\w*$/.test(c.name) ? [`vars.${c.name} = String(at(json, ${segs}));`] : [];
  });
}

function schemaDecls(ps: Prepared[], esm: boolean): string[] {
  const L: string[] = [];
  ps.forEach((p) => {
    const t = p.tc.expect.schema !== undefined ? schemaText(p.tc.expect.schema) : null;
    if (t) L.push(`const validate${p.n} = ajv.compile(${t.replace(/</g, "\\u003c")});`);
  });
  if (!L.length) return L;
  return [
    esm ? 'import Ajv from "ajv";' : 'const Ajv = require("ajv");',
    "const ajv = new Ajv({ allErrors: true, strict: false, validateFormats: false });",
    ...L,
  ];
}

function jsHeaders(p: Prepared): string {
  if (!p.headers.length) return "{}";
  return `{ ${p.headers.map(([k, v]) => `${jsStr(k)}: ${jsx(v)}`).join(", ")} }`;
}

function baseUrlJs(o: EmitOptions): string {
  return `const BASE_URL = process.env.BASE_URL ?? ${jsStr(o.baseUrl)};`;
}

function parseBodyJs(): string[] {
  return ["let json;", "try {", "  json = JSON.parse(text);", "} catch {", "  json = undefined;", "}"];
}

const withSchema = (p: Prepared, line: string): string =>
  line.replace(/validate\(/g, `validate${p.n}(`).replace(/validate\.errors/g, `validate${p.n}.errors`);

export function emitJest(suite: TestSuite, o: EmitOptions): string {
  const ps = prepare(suite, o.auth);
  const L: string[] = [
    "// Jest API tests (Node 18+, global fetch). Run: BASE_URL=... API_TOKEN=... npx jest",
    ...schemaDecls(ps, false),
    baseUrlJs(o),
    "const vars = {};",
    "",
    JS_HELPERS,
    "",
  ];
  L.push(`describe(${jsStr(oneLine(suite.name))}, () => {`);
  for (const p of ps) {
    L.push(`  test(${jsStr(nameOf(p))}, async () => {`);
    const body = p.body ? `, body: ${jsx(p.body)}` : "";
    L.push(`    const started = Date.now();`);
    L.push(`    const res = await fetch(BASE_URL + ${jsx(p.url)}, { method: ${jsStr(p.method)}, headers: ${jsHeaders(p)}${body} });`);
    L.push(
      "    const ms = Date.now() - started;",
      "    const status = res.status;",
      "    const getHeader = (n) => res.headers.get(n) ?? undefined;",
      "    const text = await res.text();",
    );
    L.push(...parseBodyJs().map((l) => "    " + l));
    for (const l of jsExpectations(p, "jest")) L.push("    " + withSchema(p, l));
    for (const l of jsCaptures(p)) L.push("    " + l);
    L.push("  });");
  }
  L.push("});", "");
  return L.join("\n");
}

export function emitSupertest(suite: TestSuite, o: EmitOptions): string {
  const ps = prepare(suite, o.auth);
  const L: string[] = [
    "// Supertest API tests. Run: BASE_URL=... API_TOKEN=... npx jest   (npm i -D supertest)",
    'const request = require("supertest");',
    ...schemaDecls(ps, false),
    baseUrlJs(o),
    "const vars = {};",
    "",
    JS_HELPERS,
    "",
  ];
  L.push(`describe(${jsStr(oneLine(suite.name))}, () => {`);
  const verbs = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
  for (const p of ps) {
    if (!verbs.has(p.method))
      return fail("UNSUPPORTED_METHOD", ["Supertest has no helper for the method {m}.", "Supertest មិនមាន helper សម្រាប់វិធីសាស្ត្រ {m} ទេ។"], {
        m: p.method,
      });
    L.push(`  test(${jsStr(nameOf(p))}, async () => {`);
    L.push("    const started = Date.now();");
    let chain = `request(BASE_URL).${p.method.toLowerCase()}(${jsx(p.url)})`;
    for (const [k, v] of p.headers) chain += `.set(${jsStr(k)}, ${jsx(v)})`;
    if (p.body) chain += `.send(${jsx(p.body)})`;
    L.push(`    const res = await ${chain};`);
    L.push(
      "    const ms = Date.now() - started;",
      "    const status = res.status;",
      "    const getHeader = (n) => res.headers[n.toLowerCase()];",
      '    const text = res.text ?? "";',
    );
    L.push(...parseBodyJs().map((l) => "    " + l));
    for (const l of jsExpectations(p, "jest")) L.push("    " + withSchema(p, l));
    for (const l of jsCaptures(p)) L.push("    " + l);
    L.push("  });");
  }
  L.push("});", "");
  return L.join("\n");
}

export function emitPlaywright(suite: TestSuite, o: EmitOptions): string {
  const ps = prepare(suite, o.auth);
  const L: string[] = [
    "// Playwright API tests (request fixture). Run: BASE_URL=... API_TOKEN=... npx playwright test",
    'import { test, expect } from "@playwright/test";',
    ...schemaDecls(ps, true),
    baseUrlJs(o),
    "const vars: Record<string, string> = {};",
    "",
    JS_HELPERS.replace("function at(obj, segs)", "function at(obj: any, segs: (string | number)[]): any"),
    "",
  ];
  L.push('test.describe.configure({ mode: "serial" });');
  L.push(`test.describe(${jsStr(oneLine(suite.name))}, () => {`);
  for (const p of ps) {
    L.push(`  test(${jsStr(nameOf(p))}, async ({ request }) => {`);
    const body = p.body ? `, data: ${jsx(p.body)}` : "";
    L.push("    const started = Date.now();");
    L.push(
      `    const res = await request.fetch(BASE_URL + ${jsx(p.url)}, { method: ${jsStr(p.method)}, headers: ${jsHeaders(p)}${body}, failOnStatusCode: false });`,
    );
    L.push(
      "    const ms = Date.now() - started;",
      "    const status = res.status();",
      "    const getHeader = (n: string) => res.headers()[n.toLowerCase()];",
      "    const json = await res.json().catch(() => undefined);",
    );
    for (const l of jsExpectations(p, "jest")) L.push("    " + withSchema(p, l));
    for (const l of jsCaptures(p)) L.push("    " + l);
    L.push("  });");
  }
  L.push("});", "");
  return L.join("\n");
}

export function emitCypress(suite: TestSuite, o: EmitOptions): string {
  const ps = prepare(suite, o.auth);
  const env = (n: string) => `(Cypress.env(${jsStr(n)}) ?? "")`;
  const L: string[] = [
    "// Cypress API tests (cy.request). Run: CYPRESS_BASE_URL=... CYPRESS_API_TOKEN=... npx cypress run",
    ...schemaDecls(ps, true),
    "const vars = {};",
    "",
    JS_HELPERS,
    "",
  ];
  L.push(`describe(${jsStr(oneLine(suite.name))}, () => {`);
  L.push(`  const baseUrl = Cypress.env("BASE_URL") ?? ${jsStr(o.baseUrl)};`);
  for (const p of ps) {
    L.push(`  it(${jsStr(nameOf(p))}, () => {`);
    const body = p.body ? `, body: ${jsx(p.body, env)}` : "";
    const hdrs = p.headers.length ? `{ ${p.headers.map(([k, v]) => `${jsStr(k)}: ${jsx(v, env)}`).join(", ")} }` : "{}";
    L.push(
      `    cy.request({ method: ${jsStr(p.method)}, url: baseUrl + ${jsx(p.url, env)}, headers: ${hdrs}${body}, failOnStatusCode: false }).then((res) => {`,
    );
    L.push(
      "      const status = res.status;",
      "      const ms = res.duration;",
      "      const getHeader = (n) => res.headers[n.toLowerCase()];",
      '      const json = typeof res.body === "string" ? (() => { try { return JSON.parse(res.body); } catch { return undefined; } })() : res.body;',
    );
    for (const l of jsExpectations(p, "chai")) L.push("      " + withSchema(p, l));
    for (const l of jsCaptures(p)) L.push("      " + l);
    L.push("    });", "  });");
  }
  L.push("});", "");
  return L.join("\n");
}

// ------------------------------------------------------------------ Postman

export function emitPostman(suite: TestSuite, o: EmitOptions): string {
  const ps = prepare(suite, o.auth);
  const L: string[] = [
    "// Postman Tests-tab scripts. Paste each block into the Tests tab of the request named in its header.",
    `// Collection: ${oneLine(suite.name)}`,
    "",
  ];
  for (const p of ps) {
    const e = p.tc.expect;
    L.push(`// ===== ${p.n}. ${p.method} request: ${nameOf(p)} =====`);
    const st = parseStatus(e.status);
    L.push(`pm.test(${jsStr("Status code is " + e.status)}, function () {`);
    L.push(
      "  " +
        jsStatusLines(st, "pm.response.code", {
          eq: (a, b) => `pm.expect(${a}).to.equal(${b});`,
          inSet: (a, l) => `pm.expect(${l}).to.include(${a});`,
          range: (a, lo, hi) => `pm.expect(${a}).to.be.within(${lo}, ${hi});`,
        }),
      "});",
    );
    for (const [k, v] of Object.entries(e.headers ?? {})) {
      if (!/^[A-Za-z0-9-]+$/.test(k) || !safeKey(k)) continue;
      L.push(`pm.test(${jsStr("Header " + k + (v === "*" ? " is present" : " contains " + v))}, function () {`);
      L.push(
        v === "*"
          ? `  pm.response.to.have.header(${jsStr(k)});`
          : `  pm.expect(pm.response.headers.get(${jsStr(k)}) || "").to.include(${jsStr(String(v))});`,
        "});",
      );
    }
    const checks = (e.json ?? []).filter((c) => pathSegments(c.path) !== null);
    if (checks.length || p.tc.capture?.length) {
      L.push(`pm.test("Response body checks", function () {`, "  const json = pm.response.json();");
      for (const c of checks) {
        const at = `json${(pathSegments(c.path) ?? []).map((s) => (typeof s === "number" ? `[${s}]` : `[${jsStr(s)}]`)).join("")}`;
        if (c.op === "exists") L.push(`  pm.expect(${at}).to.not.equal(undefined);`);
        else if (c.op === "notEmpty") L.push(`  pm.expect(${at}).to.not.be.empty;`);
        else if (c.op === "equals") L.push(`  pm.expect(${at}).to.eql(${lit(c.value)});`);
        else
          L.push(c.value === "array" ? `  pm.expect(${at}).to.be.an("array");` : `  pm.expect(${at}).to.be.a(${jsStr(String(c.value))});`);
      }
      for (const cap of p.tc.capture ?? []) {
        const segs = pathSegments(cap.path);
        if (segs && /^[A-Za-z_]\w*$/.test(cap.name) && safeKey(cap.name))
          L.push(
            `  pm.collectionVariables.set(${jsStr(cap.name)}, String(json${segs.map((s) => (typeof s === "number" ? `[${s}]` : `[${jsStr(s)}]`)).join("")}));`,
          );
      }
      L.push("});");
    }
    const t = e.schema !== undefined ? schemaText(e.schema) : null;
    if (t)
      L.push(
        `pm.test("Response matches the JSON Schema", function () {`,
        `  pm.response.to.have.jsonSchema(${t.replace(/</g, "\\u003c")});`,
        "});",
      );
    if (e.maxMs !== undefined)
      L.push(
        `pm.test(${jsStr("Response time is below " + e.maxMs + " ms")}, function () {`,
        `  pm.expect(pm.response.responseTime).to.be.below(${Number(e.maxMs)});`,
        "});",
      );
    L.push("");
  }
  void o;
  return L.join("\n");
}

// ------------------------------------------------------------------ Python (pytest + requests)

export function emitPytest(suite: TestSuite, o: EmitOptions): string {
  const ps = prepare(suite, o.auth);
  const L: string[] = [
    "# Pytest API tests (requests). Run: BASE_URL=... API_TOKEN=... pytest -v   (pip install pytest requests jsonschema)",
    "import json",
    "import os",
    "",
    "import jsonschema",
    "import requests",
    "",
    `BASE_URL = os.environ.get("BASE_URL", ${pyStr(o.baseUrl)})`,
    "VARS = {}",
    "",
    "",
    "def pick(obj, *segs):",
    "    for s in segs:",
    "        try:",
    "            obj = obj[s]",
    "        except (KeyError, IndexError, TypeError):",
    "            return None",
    "    return obj",
    "",
    "",
    "def call(method, path, headers=None, body=None):",
    '    r = requests.request(method, BASE_URL + path, headers=headers or {}, data=None if body is None else body.encode("utf-8"), timeout=30)',
    "    try:",
    "        data = r.json()",
    "    except ValueError:",
    "        data = None",
    "    return r, data",
    "",
  ];
  for (const p of ps) {
    const name = `test_${String(p.n).padStart(3, "0")}_${ident(p.tc.name.toLowerCase(), "case").slice(0, 60)}`;
    L.push("", `def ${name}():`, `    # ${nameOf(p)}`);
    const hdr = p.headers.length ? `{${p.headers.map(([k, v]) => `${pyStr(k)}: ${pyx(v)}`).join(", ")}}` : "None";
    L.push(`    r, data = call(${pyStr(p.method)}, ${pyx(p.url)}, ${hdr}, ${p.body ? pyx(p.body) : "None"})`);
    const e = p.tc.expect;
    const st = parseStatus(e.status);
    L.push(
      "    " +
        jsStatusLines(st, "r.status_code", {
          eq: (a, b) => `assert ${a} == ${b}`,
          inSet: (a, l) => `assert ${a} in (${l.slice(1, -1)}${(st as { ns: number[] }).ns.length === 1 ? "," : ""})`,
          range: (a, lo, hi) => `assert ${lo} <= ${a} <= ${hi}`,
        }),
    );
    for (const [k, v] of Object.entries(e.headers ?? {})) {
      if (!/^[A-Za-z0-9-]+$/.test(k) || !safeKey(k)) continue;
      L.push(
        v === "*"
          ? `    assert ${pyStr(k)} in r.headers`
          : `    assert ${pyStr(String(v).toLowerCase())} in r.headers.get(${pyStr(k)}, "").lower()`,
      );
    }
    for (const c of e.json ?? []) {
      const segs = pathSegments(c.path);
      if (!segs) continue;
      const at = `pick(data, ${segs.map((s) => (typeof s === "number" ? String(s) : pyStr(s))).join(", ")}${segs.length ? "" : ""})`;
      if (c.op === "exists") L.push(`    assert ${at} is not None`);
      else if (c.op === "notEmpty") L.push(`    assert ${at}`);
      else if (c.op === "equals") L.push(`    assert ${at} == json.loads(${pyStr(lit(c.value))})`);
      else {
        const T: Record<string, string> = { string: "str", number: "(int, float)", boolean: "bool", array: "list", object: "dict" };
        L.push(`    assert isinstance(${at}, ${T[String(c.value)] ?? "object"})`);
      }
    }
    const t = e.schema !== undefined ? schemaText(e.schema) : null;
    if (t) L.push(`    jsonschema.validate(data, json.loads(${pyStr(t)}))`);
    if (e.maxMs !== undefined) L.push(`    assert r.elapsed.total_seconds() * 1000 < ${Number(e.maxMs)}`);
    for (const cap of p.tc.capture ?? []) {
      const segs = pathSegments(cap.path);
      if (segs && /^[A-Za-z_]\w*$/.test(cap.name) && safeKey(cap.name))
        L.push(
          `    VARS[${pyStr(cap.name)}] = str(pick(data, ${segs.map((s) => (typeof s === "number" ? String(s) : pyStr(s))).join(", ")}))`,
        );
    }
  }
  L.push("");
  return L.join("\n");
}

// ------------------------------------------------------------------ Java family

interface JavaCtx {
  cls: string;
}

function javaCheckExpr(c: JsonCheck, jsonPathExpr: string): string | null {
  void c;
  void jsonPathExpr;
  return null;
}
void javaCheckExpr;

const gpath = (path: string): string | null => {
  const s = pathSegments(path);
  if (!s) return null;
  let out = "";
  for (const k of s) out += typeof k === "number" ? `[${k}]` : out ? `.${k}` : k;
  return out || null;
};
const jsonPathOf = (path: string): string | null => {
  const s = pathSegments(path);
  return s ? "$" + s.map((k) => (typeof k === "number" ? `[${k}]` : `.${k}`)).join("") : null;
};
const javaLiteralOf = (v: unknown): string | null =>
  typeof v === "string"
    ? javaStr(v)
    : typeof v === "boolean"
      ? String(v)
      : typeof v === "number" && Number.isInteger(v) && Math.abs(v) < 2 ** 31
        ? String(v)
        : null;

function javaStatusMatcher(st: StatusSpec): string {
  if (st.kind === "exact") return `is(${st.n})`;
  if (st.kind === "set") return `anyOf(${st.ns.map((n) => `is(${n})`).join(", ")})`;
  return `allOf(greaterThanOrEqualTo(${st.lo}), lessThanOrEqualTo(${st.hi}))`;
}

const JAVA_CLASS = (o: EmitOptions, def: string): string => pascal(o.className || def, def);

export function emitJUnit(suite: TestSuite, o: EmitOptions): string {
  const ps = prepare(suite, o.auth);
  const cls = JAVA_CLASS(o, "ApiTest");
  const L: string[] = [
    "// JUnit 5 + java.net.http.HttpClient + Jackson. Run: BASE_URL=... API_TOKEN=... mvn test   (needs junit-jupiter, jackson-databind, optionally com.networknt:json-schema-validator)",
    "import static org.junit.jupiter.api.Assertions.*;",
    "",
    "import com.fasterxml.jackson.databind.JsonNode;",
    "import com.fasterxml.jackson.databind.ObjectMapper;",
    "import java.net.URI;",
    "import java.net.http.HttpClient;",
    "import java.net.http.HttpRequest;",
    "import java.net.http.HttpResponse;",
    "import java.time.Duration;",
    "import java.util.HashMap;",
    "import java.util.Map;",
    "import org.junit.jupiter.api.MethodOrderer;",
    "import org.junit.jupiter.api.Order;",
    "import org.junit.jupiter.api.Test;",
    "import org.junit.jupiter.api.TestMethodOrder;",
    "",
    "@TestMethodOrder(MethodOrderer.OrderAnnotation.class)",
    `class ${cls} {`,
    `  static final String BASE_URL = System.getenv().getOrDefault("BASE_URL", ${javaStr(o.baseUrl)});`,
    "  static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();",
    "  static final ObjectMapper MAPPER = new ObjectMapper();",
    "  static final Map<String, String> VARS = new HashMap<>();",
    "",
    "  record Result(HttpResponse<String> response, long millis) {",
    "    int status() { return response.statusCode(); }",
    "    String header(String name) { return response.headers().firstValue(name).orElse(null); }",
    "    JsonNode json() throws Exception { return MAPPER.readTree(response.body()); }",
    "  }",
    "",
    "  static Result call(String method, String path, Map<String, String> headers, String body) throws Exception {",
    "    HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(BASE_URL + path)).timeout(Duration.ofSeconds(30));",
    "    headers.forEach(b::header);",
    "    b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));",
    "    long start = System.nanoTime();",
    "    HttpResponse<String> r = CLIENT.send(b.build(), HttpResponse.BodyHandlers.ofString());",
    "    return new Result(r, (System.nanoTime() - start) / 1_000_000);",
    "  }",
    "",
    "  static JsonNode at(JsonNode node, String pointer) {",
    "    return node.at(pointer);",
    "  }",
  ];
  const ptr = (path: string): string | null => {
    const s = pathSegments(path);
    return s ? s.map((k) => "/" + k).join("") : null;
  };
  for (const p of ps) {
    const e = p.tc.expect;
    L.push(
      "",
      "  @Test",
      `  @Order(${p.n})`,
      `  void ${"t" + String(p.n).padStart(3, "0")}_${ident(p.tc.name, "case").slice(0, 50)}() throws Exception {`,
      `    // ${nameOf(p)}`,
    );
    L.push("    Map<String, String> headers = new HashMap<>();");
    for (const [k, v] of p.headers) L.push(`    headers.put(${javaStr(k)}, ${jvx(v)});`);
    L.push(`    Result r = call(${javaStr(p.method)}, ${jvx(p.url)}, headers, ${p.body ? jvx(p.body) : "null"});`);
    const st = parseStatus(e.status);
    if (st.kind === "exact") L.push(`    assertEquals(${st.n}, r.status());`);
    else if (st.kind === "set")
      L.push(`    assertTrue(java.util.Set.of(${st.ns.join(", ")}).contains(r.status()), "unexpected status " + r.status());`);
    else L.push(`    assertTrue(r.status() >= ${st.lo} && r.status() <= ${st.hi}, "unexpected status " + r.status());`);
    for (const [k, v] of Object.entries(e.headers ?? {})) {
      if (!/^[A-Za-z0-9-]+$/.test(k) || !safeKey(k)) continue;
      L.push(
        v === "*"
          ? `    assertNotNull(r.header(${javaStr(k)}));`
          : `    assertTrue(String.valueOf(r.header(${javaStr(k)})).toLowerCase().contains(${javaStr(String(v).toLowerCase())}));`,
      );
    }
    const checks = (e.json ?? []).filter((c) => ptr(c.path) !== null);
    if (checks.length || e.schema !== undefined || p.tc.capture?.length) L.push("    JsonNode json = r.json();");
    for (const c of checks) {
      const at = `at(json, ${javaStr(ptr(c.path) as string)})`;
      if (c.op === "exists") L.push(`    assertFalse(${at}.isMissingNode());`);
      else if (c.op === "notEmpty") L.push(`    assertFalse(${at}.isMissingNode() || ${at}.isEmpty());`);
      else if (c.op === "equals") L.push(`    assertEquals(MAPPER.readTree(${javaStr(lit(c.value))}), ${at});`);
      else {
        const M: Record<string, string> = {
          string: "isTextual",
          number: "isNumber",
          boolean: "isBoolean",
          array: "isArray",
          object: "isObject",
        };
        L.push(`    assertTrue(${at}.${M[String(c.value)] ?? "isValueNode"}());`);
      }
    }
    const t = e.schema !== undefined ? schemaText(e.schema) : null;
    if (t)
      L.push(
        `    var schema = com.networknt.schema.JsonSchemaFactory.getInstance(com.networknt.schema.SpecVersion.VersionFlag.V7).getSchema(${javaStr(t)});`,
        "    var problems = schema.validate(json);",
        "    assertTrue(problems.isEmpty(), problems.toString());",
      );
    if (e.maxMs !== undefined) L.push(`    assertTrue(r.millis() < ${Number(e.maxMs)}, "too slow: " + r.millis() + " ms");`);
    for (const cap of p.tc.capture ?? []) {
      const pp = ptr(cap.path);
      if (pp && /^[A-Za-z_]\w*$/.test(cap.name) && safeKey(cap.name))
        L.push(`    VARS.put(${javaStr(cap.name)}, at(json, ${javaStr(pp)}).asText());`);
    }
    L.push("  }");
  }
  L.push("}", "");
  return L.join("\n");
}

export function emitRestAssured(suite: TestSuite, o: EmitOptions): string {
  const ps = prepare(suite, o.auth);
  const cls = JAVA_CLASS(o, "ApiRestAssuredTest");
  const L: string[] = [
    "// REST Assured + JUnit 5. Run: BASE_URL=... API_TOKEN=... mvn test   (io.rest-assured:rest-assured, json-schema-validator, junit-jupiter)",
    "import static io.restassured.RestAssured.given;",
    "import static io.restassured.module.jsv.JsonSchemaValidator.matchesJsonSchema;",
    "import static org.hamcrest.Matchers.*;",
    "",
    "import io.restassured.RestAssured;",
    "import io.restassured.response.Response;",
    "import java.util.HashMap;",
    "import java.util.Map;",
    "import org.junit.jupiter.api.BeforeAll;",
    "import org.junit.jupiter.api.MethodOrderer;",
    "import org.junit.jupiter.api.Order;",
    "import org.junit.jupiter.api.Test;",
    "import org.junit.jupiter.api.TestMethodOrder;",
    "",
    "@TestMethodOrder(MethodOrderer.OrderAnnotation.class)",
    `class ${cls} {`,
    "  static final Map<String, String> VARS = new HashMap<>();",
    "",
    "  @BeforeAll",
    "  static void setUp() {",
    `    RestAssured.baseURI = System.getenv().getOrDefault("BASE_URL", ${javaStr(o.baseUrl)});`,
    "  }",
  ];
  for (const p of ps) {
    const e = p.tc.expect;
    L.push(
      "",
      "  @Test",
      `  @Order(${p.n})`,
      `  void ${"t" + String(p.n).padStart(3, "0")}_${ident(p.tc.name, "case").slice(0, 50)}() {`,
      `    // ${nameOf(p)}`,
    );
    L.push("    Response response = given()");
    for (const [k, v] of p.headers) L.push(`        .header(${javaStr(k)}, ${jvx(v)})`);
    if (p.body) L.push(`        .body(${jvx(p.body)})`);
    L.push(
      "    .when()",
      `        .request(${javaStr(p.method)}, ${jvx(p.url)})`,
      "    .then()",
      `        .statusCode(${javaStatusMatcher(parseStatus(e.status))})`,
    );
    for (const [k, v] of Object.entries(e.headers ?? {})) {
      if (!/^[A-Za-z0-9-]+$/.test(k) || !safeKey(k)) continue;
      L.push(
        v === "*"
          ? `        .header(${javaStr(k)}, notNullValue())`
          : `        .header(${javaStr(k)}, containsStringIgnoringCase(${javaStr(String(v))}))`,
      );
    }
    for (const c of e.json ?? []) {
      const gp = gpath(c.path);
      if (!gp) continue;
      if (c.op === "exists") L.push(`        .body(${javaStr(gp)}, notNullValue())`);
      else if (c.op === "notEmpty") L.push(`        .body(${javaStr(gp)}, not(emptyOrNullString()))`);
      else if (c.op === "equals") {
        const jl = javaLiteralOf(c.value);
        L.push(jl ? `        .body(${javaStr(gp)}, equalTo(${jl}))` : `        .body(${javaStr(gp)}, notNullValue())`);
      } else {
        const T: Record<string, string> = {
          string: "String.class",
          number: "Number.class",
          boolean: "Boolean.class",
          array: "java.util.List.class",
          object: "java.util.Map.class",
        };
        L.push(`        .body(${javaStr(gp)}, instanceOf(${T[String(c.value)] ?? "Object.class"}))`);
      }
    }
    const t = e.schema !== undefined ? schemaText(e.schema) : null;
    if (t) L.push(`        .body(matchesJsonSchema(${javaStr(t)}))`);
    if (e.maxMs !== undefined) L.push(`        .time(lessThan(${Number(e.maxMs)}L))`);
    L.push("        .extract().response();");
    for (const cap of p.tc.capture ?? []) {
      const gp = gpath(cap.path);
      if (gp && /^[A-Za-z_]\w*$/.test(cap.name) && safeKey(cap.name))
        L.push(`    VARS.put(${javaStr(cap.name)}, response.jsonPath().getString(${javaStr(gp)}));`);
    }
    L.push("  }");
  }
  L.push("}", "");
  return L.join("\n");
}

export function emitMockMvc(suite: TestSuite, o: EmitOptions): string {
  const ps = prepare(suite, o.auth);
  const cls = JAVA_CLASS(o, "ApiMockMvcTest");
  const L: string[] = [
    "// Spring MockMvc tests (no network, runs against your controllers). Needs spring-boot-starter-test; json-schema checks need com.networknt:json-schema-validator.",
    "import static org.hamcrest.Matchers.*;",
    "import static org.junit.jupiter.api.Assertions.*;",
    "import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;",
    "import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;",
    "",
    "import com.jayway.jsonpath.JsonPath;",
    "import java.net.URI;",
    "import java.util.HashMap;",
    "import java.util.Map;",
    "import org.junit.jupiter.api.MethodOrderer;",
    "import org.junit.jupiter.api.Order;",
    "import org.junit.jupiter.api.Test;",
    "import org.junit.jupiter.api.TestMethodOrder;",
    "import org.springframework.beans.factory.annotation.Autowired;",
    "import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;",
    "import org.springframework.boot.test.context.SpringBootTest;",
    "import org.springframework.http.HttpMethod;",
    "import org.springframework.test.web.servlet.MockMvc;",
    "import org.springframework.test.web.servlet.MvcResult;",
    "",
    "@SpringBootTest",
    "@AutoConfigureMockMvc",
    "@TestMethodOrder(MethodOrderer.OrderAnnotation.class)",
    `class ${cls} {`,
    "  static final Map<String, String> VARS = new HashMap<>();",
    "",
    "  @Autowired MockMvc mockMvc;",
  ];
  for (const p of ps) {
    const e = p.tc.expect;
    L.push(
      "",
      "  @Test",
      `  @Order(${p.n})`,
      `  void ${"t" + String(p.n).padStart(3, "0")}_${ident(p.tc.name, "case").slice(0, 50)}() throws Exception {`,
      `    // ${nameOf(p)}`,
    );
    let req = `request(HttpMethod.valueOf(${javaStr(p.method)}), URI.create(${jvx(p.url)}))`;
    for (const [k, v] of p.headers) req += `\n            .header(${javaStr(k)}, ${jvx(v)})`;
    if (p.body) req += `\n            .content(${jvx(p.body)})`;
    L.push(
      `    MvcResult result = mockMvc.perform(${req})`,
      `        .andExpect(status().is(${javaStatusMatcher(parseStatus(e.status))}))`,
    );
    for (const [k, v] of Object.entries(e.headers ?? {})) {
      if (!/^[A-Za-z0-9-]+$/.test(k) || !safeKey(k)) continue;
      L.push(
        v === "*"
          ? `        .andExpect(header().exists(${javaStr(k)}))`
          : `        .andExpect(header().string(${javaStr(k)}, containsStringIgnoringCase(${javaStr(String(v))})))`,
      );
    }
    for (const c of e.json ?? []) {
      const jp = jsonPathOf(c.path);
      if (!jp) continue;
      if (c.op === "exists") L.push(`        .andExpect(jsonPath(${javaStr(jp)}).exists())`);
      else if (c.op === "notEmpty") L.push(`        .andExpect(jsonPath(${javaStr(jp)}).isNotEmpty())`);
      else if (c.op === "equals") {
        const jl = javaLiteralOf(c.value);
        L.push(jl ? `        .andExpect(jsonPath(${javaStr(jp)}).value(${jl}))` : `        .andExpect(jsonPath(${javaStr(jp)}).exists())`);
      } else {
        const M: Record<string, string> = {
          string: "isString",
          number: "isNumber",
          boolean: "isBoolean",
          array: "isArray",
          object: "isMap",
        };
        L.push(`        .andExpect(jsonPath(${javaStr(jp)}).${M[String(c.value)] ?? "exists"}())`);
      }
    }
    L.push("        .andReturn();");
    const t = e.schema !== undefined ? schemaText(e.schema) : null;
    if (t)
      L.push(
        `    var schema = com.networknt.schema.JsonSchemaFactory.getInstance(com.networknt.schema.SpecVersion.VersionFlag.V7).getSchema(${javaStr(t)});`,
        "    var problems = schema.validate(new com.fasterxml.jackson.databind.ObjectMapper().readTree(result.getResponse().getContentAsString()));",
        "    assertTrue(problems.isEmpty(), problems.toString());",
      );
    for (const cap of p.tc.capture ?? []) {
      const jp = jsonPathOf(cap.path);
      if (jp && /^[A-Za-z_]\w*$/.test(cap.name) && safeKey(cap.name))
        L.push(
          `    VARS.put(${javaStr(cap.name)}, String.valueOf((Object) JsonPath.read(result.getResponse().getContentAsString(), ${javaStr(jp)})));`,
        );
    }
    L.push("  }");
  }
  L.push("}", "");
  return L.join("\n");
}

export function emitWebTestClient(suite: TestSuite, o: EmitOptions): string {
  const ps = prepare(suite, o.auth);
  const cls = JAVA_CLASS(o, "ApiWebTestClientTest");
  const L: string[] = [
    "// Spring WebTestClient tests against a random-port server. Needs spring-boot-starter-test and spring-boot-starter-webflux (or webflux on the test classpath).",
    "import static org.junit.jupiter.api.Assertions.*;",
    "",
    "import com.jayway.jsonpath.JsonPath;",
    "import com.jayway.jsonpath.PathNotFoundException;",
    "import java.util.HashMap;",
    "import java.util.Map;",
    "import java.util.Set;",
    "import org.junit.jupiter.api.MethodOrderer;",
    "import org.junit.jupiter.api.Order;",
    "import org.junit.jupiter.api.Test;",
    "import org.junit.jupiter.api.TestMethodOrder;",
    "import org.springframework.beans.factory.annotation.Autowired;",
    "import org.springframework.boot.test.autoconfigure.web.reactive.AutoConfigureWebTestClient;",
    "import org.springframework.boot.test.context.SpringBootTest;",
    "import org.springframework.http.HttpMethod;",
    "import org.springframework.test.web.reactive.server.WebTestClient;",
    "",
    "@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)",
    "@AutoConfigureWebTestClient",
    "@TestMethodOrder(MethodOrderer.OrderAnnotation.class)",
    `class ${cls} {`,
    "  static final Map<String, String> VARS = new HashMap<>();",
    "",
    "  @Autowired WebTestClient client;",
    "",
    "  static Object read(String body, String path) {",
    "    try {",
    "      return JsonPath.read(body, path);",
    "    } catch (PathNotFoundException e) {",
    "      return null;",
    "    }",
    "  }",
  ];
  for (const p of ps) {
    const e = p.tc.expect;
    L.push(
      "",
      "  @Test",
      `  @Order(${p.n})`,
      `  void ${"t" + String(p.n).padStart(3, "0")}_${ident(p.tc.name, "case").slice(0, 50)}() {`,
      `    // ${nameOf(p)}`,
    );
    let req = `client.method(HttpMethod.valueOf(${javaStr(p.method)})).uri(${jvx(p.url)})`;
    for (const [k, v] of p.headers) req += `\n        .header(${javaStr(k)}, ${jvx(v)})`;
    if (p.body) req += `\n        .bodyValue(${jvx(p.body)})`;
    const st = parseStatus(e.status);
    L.push(`    var result = ${req}`, "        .exchange()");
    if (st.kind === "exact") L.push(`        .expectStatus().isEqualTo(${st.n})`);
    else if (st.kind === "set")
      L.push(`        .expectStatus().value(s -> assertTrue(Set.of(${st.ns.join(", ")}).contains(s), "unexpected status " + s))`);
    else L.push(`        .expectStatus().value(s -> assertTrue(s >= ${st.lo} && s <= ${st.hi}, "unexpected status " + s))`);
    for (const [k, v] of Object.entries(e.headers ?? {})) {
      if (!/^[A-Za-z0-9-]+$/.test(k) || !safeKey(k)) continue;
      L.push(
        v === "*"
          ? `        .expectHeader().exists(${javaStr(k)})`
          : `        .expectHeader().value(${javaStr(k)}, v -> assertTrue(v.toLowerCase().contains(${javaStr(String(v).toLowerCase())})))`,
      );
    }
    L.push("        .expectBody(String.class)", "        .returnResult();", "    String body = result.getResponseBody();");
    for (const c of e.json ?? []) {
      const jp = jsonPathOf(c.path);
      if (!jp) continue;
      const rd = `read(body, ${javaStr(jp)})`;
      if (c.op === "exists") L.push(`    assertNotNull(${rd});`);
      else if (c.op === "notEmpty") L.push(`    assertTrue(${rd} != null && !String.valueOf(${rd}).isEmpty());`);
      else if (c.op === "equals") {
        const jl = javaLiteralOf(c.value);
        L.push(jl ? `    assertEquals(${jl}, ${rd});` : `    assertNotNull(${rd});`);
      } else {
        const T: Record<string, string> = {
          string: "String",
          number: "Number",
          boolean: "Boolean",
          array: "java.util.List",
          object: "java.util.Map",
        };
        L.push(`    assertTrue(${rd} instanceof ${T[String(c.value)] ?? "Object"});`);
      }
    }
    const t = e.schema !== undefined ? schemaText(e.schema) : null;
    if (t)
      L.push(
        `    var schema = com.networknt.schema.JsonSchemaFactory.getInstance(com.networknt.schema.SpecVersion.VersionFlag.V7).getSchema(${javaStr(t)});`,
        "    try {",
        "      var problems = schema.validate(new com.fasterxml.jackson.databind.ObjectMapper().readTree(body));",
        "      assertTrue(problems.isEmpty(), problems.toString());",
        "    } catch (com.fasterxml.jackson.core.JsonProcessingException ex) {",
        "      fail(ex);",
        "    }",
      );
    for (const cap of p.tc.capture ?? []) {
      const jp = jsonPathOf(cap.path);
      if (jp && /^[A-Za-z_]\w*$/.test(cap.name) && safeKey(cap.name))
        L.push(`    VARS.put(${javaStr(cap.name)}, String.valueOf(read(body, ${javaStr(jp)})));`);
    }
    L.push("  }");
  }
  L.push("}", "");
  return L.join("\n");
}

export const isObjectBody = isObj;
export type { JavaCtx };
