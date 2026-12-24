/* Response model, pasted-response parser, assertion lines (`status == 200`, `json $.id exists`) and structured diffs.
 * Shared by the response tools, the request chain builder and the replay tool. Pure: nothing is sent or stored. */
import { ERR, fail, parseJson } from "./spec";
import { parseHttpMessage, type HeaderPair } from "./request";
import { getPath } from "./vars";

export interface ParsedResponse {
  status: number;
  statusText: string;
  version?: string;
  headers: HeaderPair[];
  body: string;
  timeMs?: number;
}

export const headerValue = (headers: HeaderPair[], name: string): string | undefined => {
  const n = name.toLowerCase();
  const all = headers.filter((h) => h.name.toLowerCase() === n).map((h) => h.value);
  return all.length ? all.join(", ") : undefined;
};

export const byteLength = (s: string): number => new TextEncoder().encode(s).length;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / 1024 / 1024).toFixed(2)} MiB`;
}

/** Accepts a raw HTTP response (`HTTP/1.1 200 OK` ...) or a JSON object `{status, statusText, headers, body, timeMs}`. */
export function parseResponseAny(text: string): ParsedResponse {
  const t = text.trim();
  if (!t) return fail("MISSING_INPUT", ERR.empty);
  if (t.startsWith("{")) {
    const j = parseJson(t) as Record<string, unknown>;
    const status = Number(j.status ?? j.statusCode ?? j.code);
    if (!Number.isInteger(status) || status < 100 || status > 599)
      return fail("BAD_RESPONSE", [
        'The JSON response needs a numeric "status" between 100 and 599.',
        'ការឆ្លើយតប JSON ត្រូវការ "status" ជាលេខចន្លោះ 100 ដល់ 599។',
      ]);
    const headers: HeaderPair[] = [];
    const h = j.headers;
    if (Array.isArray(h))
      for (const x of h as { name?: string; key?: string; value?: unknown }[])
        headers.push({ name: String(x.name ?? x.key ?? ""), value: String(x.value ?? "") });
    else if (h && typeof h === "object")
      for (const [k, v] of Object.entries(h as Record<string, unknown>))
        headers.push({ name: k, value: Array.isArray(v) ? v.join(", ") : String(v) });
    const b = j.body ?? j.data ?? "";
    return {
      status,
      statusText: String(j.statusText ?? j.reason ?? ""),
      headers,
      body: typeof b === "string" ? b : JSON.stringify(b),
      ...(typeof j.timeMs === "number" ? { timeMs: j.timeMs } : {}),
    };
  }
  const m = parseHttpMessage(t);
  if (m.kind !== "response")
    return fail("BAD_RESPONSE", [
      "This is an HTTP request, not a response. Paste a message that starts with HTTP/1.1 200 OK.",
      "នេះជាសំណើ HTTP មិនមែនការឆ្លើយតបទេ។ សូមបិទភ្ជាប់សារដែលចាប់ផ្តើមដោយ HTTP/1.1 200 OK។",
    ]);
  return { status: m.status ?? 0, statusText: m.reason ?? "", version: m.version, headers: m.headers, body: m.body.replace(/\n$/, "") };
}

/** Pretty JSON when the body is JSON, else the body unchanged (display capped). */
export function prettyBody(body: string, contentType?: string, cap = 200_000): { text: string; isJson: boolean } {
  const looksJson = /json|\+json/i.test(contentType ?? "") || /^\s*[[{]/.test(body);
  if (looksJson && body.length <= 2_000_000) {
    try {
      return { text: clip(JSON.stringify(JSON.parse(body), null, 2), cap), isJson: true };
    } catch {
      /* fall through to raw */
    }
  }
  return { text: clip(body, cap), isJson: false };
}

export function clip(s: string, cap: number): string {
  return s.length > cap ? `${s.slice(0, cap)}\n... [display truncated: ${s.length - cap} more characters]` : s;
}

export function tryJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

// ------------------------------------------------------------------ assertions

export interface AssertionResult {
  line: string;
  ok: boolean;
  actual: string;
  detail: string;
}

const show = (v: unknown): string => {
  if (v === undefined) return "(missing)";
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > 80 ? `${s.slice(0, 80)}...` : s;
};

function safeRegex(src: string): RegExp {
  const m = /^\/(.*)\/([gimsuy]*)$/s.exec(src.trim());
  const pattern = m ? m[1] : src.trim();
  if (pattern.length > 200 || /\([^)]*[+*][^)]*\)[+*{]/.test(pattern))
    throw new Error("regular expression rejected (too long or nested quantifier)");
  return new RegExp(pattern, m ? m[2].replace("g", "") : "");
}

const CMP = ["==", "!=", ">=", "<=", ">", "<"] as const;

function compareValues(actual: unknown, op: string, expectedRaw: string): boolean {
  const expected = tryJson(expectedRaw.trim());
  const an = typeof actual === "number" ? actual : typeof actual === "string" && actual.trim() !== "" ? Number(actual) : NaN;
  const en = typeof expected === "number" ? expected : NaN;
  switch (op) {
    case "==":
    case "!=": {
      let eq: boolean;
      if (actual !== null && typeof actual === "object") eq = JSON.stringify(actual) === JSON.stringify(expected);
      else eq = String(actual) === String(expected);
      return op === "==" ? eq : !eq;
    }
    case ">":
      return an > en;
    case "<":
      return an < en;
    case ">=":
      return an >= en;
    case "<=":
      return an <= en;
    default:
      return false;
  }
}

/** Evaluates one value-level operator against an actual value (undefined = missing). */
function evalOp(actual: unknown, rest: string): { ok: boolean; detail: string } {
  const t = rest.trim();
  if (/^exists$/i.test(t)) return { ok: actual !== undefined, detail: "exists" };
  if (/^(missing|not exists)$/i.test(t)) return { ok: actual === undefined, detail: "missing" };
  let m = /^type\s+(\S+)$/i.exec(t);
  if (m) {
    const ty = actual === null ? "null" : Array.isArray(actual) ? "array" : typeof actual;
    return { ok: actual !== undefined && ty === m[1].toLowerCase(), detail: `type is ${ty}` };
  }
  m = /^length\s*(==|!=|>=|<=|>|<)\s*(.+)$/i.exec(t);
  if (m) {
    const len =
      typeof actual === "string" || Array.isArray(actual)
        ? actual.length
        : actual && typeof actual === "object"
          ? Object.keys(actual).length
          : undefined;
    return { ok: len !== undefined && compareValues(len, m[1], m[2]), detail: `length ${len ?? "n/a"}` };
  }
  m = /^(not\s+)?(contains|startsWith|endsWith|matches)\s+(.+)$/is.exec(t);
  if (m) {
    const neg = Boolean(m[1]);
    const needleRaw = m[3].trim();
    const needle = (() => {
      const j = tryJson(needleRaw);
      return typeof j === "string" ? j : needleRaw;
    })();
    let ok = false;
    if (actual !== undefined) {
      const hay = typeof actual === "string" ? actual : JSON.stringify(actual);
      const op = m[2].toLowerCase();
      if (op === "contains")
        ok = Array.isArray(actual)
          ? actual.some((x) => JSON.stringify(x) === JSON.stringify(tryJson(needleRaw))) || hay.includes(needle)
          : hay.includes(needle);
      else if (op === "startswith") ok = hay.startsWith(needle);
      else if (op === "endswith") ok = hay.endsWith(needle);
      else ok = safeRegex(needleRaw).test(hay.slice(0, 100_000));
    } else ok = false;
    return { ok: neg ? actual !== undefined && !ok : ok, detail: `${neg ? "not " : ""}${m[2]}` };
  }
  m = /^in\s+(.+)$/i.exec(t);
  if (m) {
    const range = /^(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)$/.exec(m[1].trim());
    const n = Number(actual);
    if (range) return { ok: actual !== undefined && n >= Number(range[1]) && n <= Number(range[2]), detail: `in ${m[1].trim()}` };
    const list = m[1].split(",").map((x) => x.trim());
    return { ok: actual !== undefined && list.includes(String(actual)), detail: `in list` };
  }
  for (const op of CMP) {
    if (t.startsWith(op)) return { ok: actual !== undefined && compareValues(actual, op, t.slice(op.length)), detail: op };
  }
  throw new Error(`Unknown operator in "${t.slice(0, 50)}"`);
}

/** Evaluates assertion lines against a response. Blank lines and `#` comments are skipped; an unreadable line is reported as failed, not thrown. */
export function evaluateAssertions(lines: string, res: ParsedResponse): AssertionResult[] {
  const results: AssertionResult[] = [];
  let json: unknown;
  let jsonOk = false;
  try {
    json = JSON.parse(res.body);
    jsonOk = true;
  } catch {
    /* not JSON */
  }
  for (const raw of lines.split(/\r?\n/).slice(0, 500)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    try {
      let actual: unknown;
      let rest: string;
      let m: RegExpExecArray | null;
      if ((m = /^status\s+(.+)$/i.exec(line))) {
        actual = res.status;
        rest = m[1];
      } else if ((m = /^time\s+(.+)$/i.exec(line))) {
        actual = res.timeMs;
        rest = m[1];
      } else if ((m = /^size\s+(.+)$/i.exec(line))) {
        actual = byteLength(res.body);
        rest = m[1];
      } else if ((m = /^body\s+(.+)$/i.exec(line))) {
        actual = res.body;
        rest = m[1];
      } else if ((m = /^header\s+([^\s:]+)\s+(.+)$/i.exec(line))) {
        actual = headerValue(res.headers, m[1]);
        rest = m[2];
      } else if ((m = /^json\s+(\S+)\s+(.+)$/i.exec(line))) {
        if (!jsonOk) {
          results.push({ line, ok: false, actual: "(body is not JSON)", detail: "body is not valid JSON" });
          continue;
        }
        const r = getPath(json, m[1]);
        actual = r.found ? r.value : undefined;
        rest = m[2];
      } else throw new Error("A line must start with status, header NAME, body, json PATH, time or size");
      const r = evalOp(actual, rest);
      results.push({ line, ok: r.ok, actual: show(actual), detail: r.detail });
    } catch (e) {
      results.push({ line, ok: false, actual: "", detail: e instanceof Error ? e.message : String(e) });
    }
  }
  return results;
}

export function assertionReport(results: AssertionResult[]): string[] {
  return results.map((r) => `${r.ok ? "PASS" : "FAIL"}  ${r.line}   [actual: ${r.actual || "-"}; ${r.detail}]`);
}

// ------------------------------------------------------------------ diffs

export interface DiffEntry {
  path: string;
  kind: "added" | "removed" | "changed";
  a?: string;
  b?: string;
}

/** Structural JSON diff (depth 24, 500 entries). */
export function diffJson(a: unknown, b: unknown, path = "$", out: DiffEntry[] = [], depth = 0): DiffEntry[] {
  if (out.length >= 500) return out;
  const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);
  if (depth > 24) {
    if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path, kind: "changed", a: "(deep)", b: "(deep)" });
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (i >= a.length) out.push({ path: `${path}[${i}]`, kind: "added", b: show(b[i]) });
      else if (i >= b.length) out.push({ path: `${path}[${i}]`, kind: "removed", a: show(a[i]) });
      else diffJson(a[i], b[i], `${path}[${i}]`, out, depth + 1);
    }
  } else if (isObj(a) && isObj(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      const p = /^[A-Za-z_]\w*$/.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`;
      const ha = Object.prototype.hasOwnProperty.call(a, k);
      const hb = Object.prototype.hasOwnProperty.call(b, k);
      if (!ha) out.push({ path: p, kind: "added", b: show(b[k]) });
      else if (!hb) out.push({ path: p, kind: "removed", a: show(a[k]) });
      else diffJson(a[k], b[k], p, out, depth + 1);
    }
  } else if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path, kind: "changed", a: show(a), b: show(b) });
  return out;
}

export function diffLines(entries: DiffEntry[]): string[] {
  return entries.map((d) =>
    d.kind === "added" ? `+ ${d.path}: ${d.b}` : d.kind === "removed" ? `- ${d.path}: ${d.a}` : `~ ${d.path}: ${d.a}  ->  ${d.b}`,
  );
}

/** Header comparison (names case-insensitive, `ignore` is a lower-case name set). */
export function diffHeaders(a: HeaderPair[], b: HeaderPair[], ignore: Set<string>): DiffEntry[] {
  const norm = (hs: HeaderPair[]) => {
    const m = new Map<string, string>();
    for (const h of hs) {
      const n = h.name.toLowerCase();
      if (!ignore.has(n)) m.set(n, m.has(n) ? `${m.get(n)}, ${h.value}` : h.value);
    }
    return m;
  };
  const x = norm(a);
  const y = norm(b);
  const out: DiffEntry[] = [];
  for (const k of new Set([...x.keys(), ...y.keys()])) {
    if (!x.has(k)) out.push({ path: k, kind: "added", b: y.get(k) });
    else if (!y.has(k)) out.push({ path: k, kind: "removed", a: x.get(k) });
    else if (x.get(k) !== y.get(k)) out.push({ path: k, kind: "changed", a: x.get(k), b: y.get(k) });
  }
  return out;
}
