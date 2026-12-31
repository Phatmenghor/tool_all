/* Shared `{{variable}}` substitution, secret masking and a small JSONPath / dot-path reader for the API Tools.
 * Pure and storage-free: variables live only in the memory of one run, nothing is persisted or sent anywhere. */
import { fail } from "./spec";
import type { RequestSpec } from "./request";

/** Variables are kept in a Map so keys such as `__proto__` are plain data. */
export type VarMap = Map<string, string>;

const VAR_RE = /\{\{\s*([A-Za-z_][\w.-]{0,63})\s*\}\}/g;
const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);

/** Names that look like secrets: their values are masked in reports. */
export const SECRET_NAME =
  /(pass(word|wd)?|pwd|secret|token|api[-_.]?key|apikey|auth|bearer|credential|private|signature|session|cookie|jwt|otp)/i;
export const isSecretName = (name: string): boolean => SECRET_NAME.test(name);

/** Masks a value without revealing any character of it. */
export function maskValue(value: string): string {
  return value === "" ? "" : `<secret:${value.length} chars>`;
}

/** Distinct variable names used in a text, in order of first use. */
export function findVariables(text: string): string[] {
  const seen = new Set<string>();
  for (const m of text.matchAll(VAR_RE)) seen.add(m[1]);
  return [...seen];
}

export interface SubstituteResult {
  text: string;
  /** Names that were replaced. */
  used: string[];
  /** Names that appear in the text but have no value (the placeholder is kept as written). */
  undefinedNames: string[];
}

/** Replaces `{{name}}` with the variable value (single pass: values are not expanded again, so a value cannot inject another placeholder). */
export function substitute(text: string, vars: VarMap): SubstituteResult {
  const used = new Set<string>();
  const missing = new Set<string>();
  const result = text.replace(VAR_RE, (whole, name: string) => {
    const v = vars.get(name);
    if (v === undefined) {
      missing.add(name);
      return whole;
    }
    used.add(name);
    return v;
  });
  return { text: result, used: [...used], undefinedNames: [...missing] };
}

/** Parses variable definitions: a JSON object / `[{key,value}]` array, or `name=value` lines (`#` comments, quotes stripped). */
export function parseVars(raw: string): VarMap {
  const vars: VarMap = new Map();
  const t = raw.trim();
  if (!t) return vars;
  const put = (k: unknown, v: unknown) => {
    const name = String(k).trim();
    if (!name || FORBIDDEN_KEYS.has(name)) return;
    if (!/^[A-Za-z_][\w.-]{0,63}$/.test(name))
      fail("BAD_VARIABLE", ["Invalid variable name: {name}.", "ឈ្មោះអថេរមិនត្រឹមត្រូវ៖ {name}។"], { name: name.slice(0, 40) });
    vars.set(name, v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
  };
  if (t.startsWith("{") || t.startsWith("[")) {
    let j: unknown;
    try {
      j = JSON.parse(t);
    } catch (e) {
      return fail("INVALID_JSON", ["The variables are not valid JSON: {detail}.", "អថេរមិនមែនជា JSON ត្រឹមត្រូវទេ៖ {detail}។"], {
        detail: e instanceof Error ? e.message : String(e),
      });
    }
    if (Array.isArray(j)) {
      for (const x of j as Record<string, unknown>[])
        if (x && typeof x === "object" && (x.enabled ?? true) !== false) put(x.key ?? x.name, x.value);
    } else for (const [k, v] of Object.entries(j as Record<string, unknown>)) put(k, v);
    return vars;
  }
  for (const line of t.split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith("#") || l.startsWith("//")) continue;
    const eq = l.indexOf("=");
    if (eq < 1) fail("BAD_VARIABLE", ["Line is not name=value: {line}.", "បន្ទាត់មិនមែន name=value ទេ៖ {line}។"], { line: l.slice(0, 60) });
    let v = l.slice(eq + 1).trim();
    if (/^(".*"|'.*')$/.test(v) && v.length >= 2) v = v.slice(1, -1);
    put(l.slice(0, eq).replace(/^export\s+/, ""), v);
  }
  return vars;
}

export interface ResolveAllResult {
  resolved: VarMap;
  cycles: string[];
  /** variable -> undefined names it references. */
  unresolved: Map<string, string[]>;
}

/** Resolves variables that reference other variables (depth 8, cycles reported and left unexpanded). */
export function resolveAll(vars: VarMap): ResolveAllResult {
  const resolved: VarMap = new Map();
  const cycles = new Set<string>();
  const unresolved = new Map<string, string[]>();
  const visit = (name: string, stack: string[]): string => {
    const done = resolved.get(name);
    if (done !== undefined) return done;
    const raw = vars.get(name) ?? "";
    if (stack.includes(name) || stack.length >= 8) {
      cycles.add([...stack.slice(stack.indexOf(name)), name].join(" -> "));
      return raw;
    }
    const miss = new Set<string>();
    const val = raw.replace(VAR_RE, (whole, n: string) => {
      if (!vars.has(n)) {
        miss.add(n);
        return whole;
      }
      return visit(n, [...stack, name]);
    });
    if (miss.size) unresolved.set(name, [...miss]);
    if (!stack.length || !cycles.size) resolved.set(name, val);
    return val;
  };
  for (const name of vars.keys()) visit(name, []);
  return { resolved, cycles: [...cycles], unresolved };
}

/** Applies `substitute` to every string of a request (url, headers, body, form fields, auth). */
export function substituteSpec(spec: RequestSpec, vars: VarMap): { spec: RequestSpec; used: string[]; undefinedNames: string[] } {
  const used = new Set<string>();
  const missing = new Set<string>();
  const s = (x: string): string => {
    const r = substitute(x, vars);
    r.used.forEach((u) => used.add(u));
    r.undefinedNames.forEach((u) => missing.add(u));
    return r.text;
  };
  const next: RequestSpec = {
    ...spec,
    url: s(spec.url),
    headers: spec.headers.map((h) => ({ name: s(h.name), value: s(h.value) })),
    body: {
      ...spec.body,
      ...(spec.body.text !== undefined ? { text: s(spec.body.text) } : {}),
      ...(spec.body.fields ? { fields: spec.body.fields.map((f) => ({ ...f, name: s(f.name), value: s(f.value) })) } : {}),
    },
    opts: { ...spec.opts, ...(spec.opts.cookie ? { cookie: s(spec.opts.cookie) } : {}) },
    warnings: [...spec.warnings],
  };
  if (spec.auth?.type === "bearer") next.auth = { type: "bearer", token: s(spec.auth.token) };
  if (spec.auth?.type === "basic") next.auth = { type: "basic", user: s(spec.auth.user), pass: s(spec.auth.pass) };
  return { spec: next, used: [...used], undefinedNames: [...missing] };
}

/** Masks every occurrence of the secret variable values inside a text (longest first, values shorter than 4 chars are ignored). */
export function maskSecretValues(text: string, vars: VarMap): string {
  const secrets = [...vars.entries()].filter(([k, v]) => isSecretName(k) && v.length >= 4).sort((a, b) => b[1].length - a[1].length);
  let out = text;
  for (const [, v] of secrets) out = out.split(v).join("<secret>");
  return out;
}

// ------------------------------------------------------------------ path reader

export type PathStep = string | number | "*";

/** Parses `$.a.b[0]['c-d'][-1].*` into steps (at most 32). */
export function parsePath(path: string): PathStep[] {
  const p = path.trim();
  const steps: PathStep[] = [];
  let i = p.startsWith("$") ? 1 : 0;
  const bad = (): never => {
    throw new Error(`Invalid path "${p.slice(0, 60)}" at position ${i}`);
  };
  while (i < p.length) {
    if (steps.length >= 32) bad();
    const c = p[i];
    if (c === ".") {
      i++;
      if (p[i] === "*") {
        steps.push("*");
        i++;
        continue;
      }
      const m = /^[A-Za-z0-9_$@-]+/.exec(p.slice(i));
      if (!m) bad();
      steps.push(m![0]);
      i += m![0].length;
    } else if (c === "[") {
      const m = /^\[(?:(\*)|(-?\d+)|'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\]/.exec(p.slice(i));
      if (!m) bad();
      steps.push(m![1] ? "*" : m![2] !== undefined ? Number(m![2]) : (m![3] ?? m![4]).replace(/\\(.)/g, "$1"));
      i += m![0].length;
    } else if (i === 0) {
      const m = /^[A-Za-z0-9_$@-]+/.exec(p.slice(i));
      if (!m) bad();
      steps.push(m![0]);
      i += m![0].length;
    } else bad();
  }
  return steps;
}

const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** Reads a value by path. `found` is false when any step is missing; wildcards collect an array. Never throws on data, only on a malformed path. */
export function getPath(root: unknown, path: string): { found: boolean; value: unknown } {
  const steps = parsePath(path);
  let level: unknown[] = [root];
  let wild = false;
  for (const step of steps) {
    const next: unknown[] = [];
    for (const cur of level) {
      if (cur === null || typeof cur !== "object") continue;
      if (step === "*") {
        wild = true;
        next.push(...(Array.isArray(cur) ? cur : Object.values(cur)));
      } else if (Array.isArray(cur)) {
        if (typeof step === "number") {
          const idx = step < 0 ? cur.length + step : step;
          if (idx >= 0 && idx < cur.length) next.push(cur[idx]);
        } else if (step === "length") next.push(cur.length);
        else if (/^\d+$/.test(step) && Number(step) < cur.length) next.push(cur[Number(step)]);
      } else if (hasOwn(cur, String(step))) next.push((cur as Record<string, unknown>)[String(step)]);
    }
    level = next;
    if (!level.length) return { found: false, value: undefined };
  }
  return wild ? { found: true, value: level } : { found: level.length > 0, value: level[0] };
}
