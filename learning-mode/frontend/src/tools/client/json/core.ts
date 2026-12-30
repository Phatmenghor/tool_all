/* Shared core of the JSON Tools: a strict parser that reports line and column, small helpers every engine uses, and the limits.
 * Everything here runs in the browser; nothing is sent anywhere. */
import { ClientToolError, FileOut, TextOut, type ReportData } from "../shared/report";
import { Opts } from "../shared/opts";
import { runtimeT } from "@/i18n/runtime";
import { jm, jr } from "./kh";

export const MAX_JSON_CHARS = 5_000_000;
const MAX_DEPTH = 200;
export type J = null | boolean | number | string | J[] | { [k: string]: J };
export type JObj = { [k: string]: J };

export const E = (code: string, msg: string) => new ClientToolError(code, jm(msg));
export const isObj = (v: unknown): v is JObj => typeof v === "object" && v !== null && !Array.isArray(v);
export const typeOf = (v: unknown): "null" | "boolean" | "number" | "string" | "array" | "object" =>
  v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "object" ? "object" : (typeof v as "boolean" | "number" | "string");

export interface Parsed {
  value: J;
  /** things worth telling the user: repeated keys, numbers that lose precision */
  warnings: string[];
}

/** Line and column (1-based) of a character position. */
export function lineCol(text: string, pos: number): { line: number; col: number } {
  let line = 1,
    last = -1;
  for (let i = text.indexOf("\n"); i !== -1 && i < pos; i = text.indexOf("\n", i + 1)) {
    line++;
    last = i;
  }
  return { line, col: pos - last };
}

export class JsonSyntaxError extends ClientToolError {
  constructor(
    message: string,
    readonly line: number,
    readonly col: number,
    readonly pos: number,
  ) {
    super("INVALID_JSON", runtimeT("engineErrors.json.invalidJsonAt", { line, col, message }));
  }
}

/** A strict JSON parser (RFC 8259) that knows where it failed, keeps repeated keys visible, and is safe against __proto__ keys. */
export function parseJson(text: string): Parsed {
  if (text.length > MAX_JSON_CHARS)
    throw E(
      "TOO_LARGE",
      `This input is larger than ${MAX_JSON_CHARS / 1_000_000} million characters, which is more than the browser can handle comfortably.`,
    );
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const warnings: string[] = [];
  let i = 0;
  // Line of a position for the repeated-key warnings: newline offsets are indexed once (lazily), then binary-searched, so a
  // file with thousands of repeated keys costs O(n log n) and not O(n^2).
  let newlines: number[] | null = null;
  const lineAt = (pos: number): number => {
    if (!newlines) {
      newlines = [];
      for (let n = src.indexOf("\n"); n !== -1; n = src.indexOf("\n", n + 1)) newlines.push(n);
    }
    let lo = 0,
      hi = newlines.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (newlines[mid] < pos) lo = mid + 1;
      else hi = mid;
    }
    return lo + 1;
  };
  const fail = (msg: string, at = i): never => {
    const { line, col } = lineCol(src, at);
    throw new JsonSyntaxError(msg, line, col, at);
  };
  const ws = () => {
    while (i < src.length) {
      const c = src.charCodeAt(i);
      if (c === 32 || c === 10 || c === 13 || c === 9) i++;
      else break;
    }
  };
  const lit = (word: string, v: J): J => {
    if (src.startsWith(word, i)) {
      i += word.length;
      return v;
    }
    return fail(runtimeT("engineErrors.json.unexpectedCharacter", { i: src[i] }));
  };
  const str = (): string => {
    const start = i;
    i++;
    let out = "";
    let seg = i;
    for (;;) {
      if (i >= src.length) return fail(runtimeT("engineErrors.json.theTextEndsInsideA"), start);
      const c = src.charCodeAt(i);
      if (c === 34) {
        out += src.slice(seg, i);
        i++;
        return out;
      }
      if (c < 32) return fail(runtimeT("engineErrors.json.aLineBreakOrControl"));
      if (c === 92) {
        out += src.slice(seg, i);
        const n = src[i + 1];
        const map: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
        if (n in map) {
          out += map[n];
          i += 2;
        } else if (n === "u") {
          const hex = src.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) return fail(runtimeT("engineErrors.json.aUEscapeNeedsFour"), i);
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else return fail(runtimeT("engineErrors.json.theEscapeIsNotValid", { n: n ?? "" }), i);
        seg = i;
      } else i++;
    }
  };
  const num = (): J => {
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(src.slice(i, i + 400));
    if (!m) return fail(runtimeT("engineErrors.json.unexpectedCharacter", { i: src[i] }));
    i += m[0].length;
    const n = Number(m[0]);
    if (!Number.isFinite(n)) return fail(runtimeT("engineErrors.json.thisNumberIsTooLarge"), i - m[0].length);
    if (/^-?\d+$/.test(m[0]) && !Number.isSafeInteger(n)) warnings.push(runtimeT("engineErrors.json.theNumberIsLargerThan", { m: m[0] }));
    return n;
  };
  const val = (depth: number): J => {
    if (depth > MAX_DEPTH) return fail(runtimeT("engineErrors.json.theDataIsNestedDeeper", { MAX_DEPTH }));
    ws();
    const c = src[i];
    if (c === "{") {
      i++;
      const o: JObj = Object.create(null) as JObj;
      ws();
      if (src[i] === "}") {
        i++;
        return o;
      }
      for (;;) {
        ws();
        if (src[i] !== '"')
          return fail(
            src[i] === undefined ? runtimeT("engineErrors.json.theTextEndsTooEarly") : runtimeT("engineErrors.json.aKeyMustBeWritten"),
          );
        const kAt = i;
        const k = str();
        if (k in o) warnings.push(runtimeT("engineErrors.json.theKeyAppearsMoreThan", { k, line: lineAt(kAt) }));
        ws();
        if (src[i] !== ":") return fail('a ":" is missing after the key');
        i++;
        o[k] = val(depth + 1);
        ws();
        if (src[i] === ",") {
          i++;
          continue;
        }
        if (src[i] === "}") {
          i++;
          return o;
        }
        return fail(
          src[i] === undefined ? runtimeT("engineErrors.json.theTextEndsTooEarly") : runtimeT("engineErrors.json.aCommaOrBraceIsMissing"),
        );
      }
    }
    if (c === "[") {
      i++;
      const a: J[] = [];
      ws();
      if (src[i] === "]") {
        i++;
        return a;
      }
      for (;;) {
        a.push(val(depth + 1));
        ws();
        if (src[i] === ",") {
          i++;
          continue;
        }
        if (src[i] === "]") {
          i++;
          return a;
        }
        return fail(
          src[i] === undefined ? runtimeT("engineErrors.json.theTextEndsTooEarly") : runtimeT("engineErrors.json.aCommaOrBracketIsMissing"),
        );
      }
    }
    if (c === '"') return str();
    if (c === "t") return lit("true", true);
    if (c === "f") return lit("false", false);
    if (c === "n") return lit("null", null);
    if (c === undefined) return fail(runtimeT("engineErrors.json.theTextEndsTooEarly"));
    return num();
  };
  ws();
  if (i >= src.length) throw E("EMPTY", "Enter JSON to continue.");
  const value = val(0);
  ws();
  if (i < src.length) fail(runtimeT("engineErrors.json.unexpectedCharacterAfterTheEnd", { i: src[i] }));
  return { value, warnings };
}

/** Plain objects use a null prototype while parsing; this makes them ordinary objects again (and keeps "__proto__" as a normal key). */
export function plain(v: J): J {
  if (Array.isArray(v)) return v.map(plain);
  if (isObj(v)) {
    const o: JObj = {};
    for (const k of Object.keys(v))
      Object.defineProperty(o, k, { value: plain(v[k]), enumerable: true, writable: true, configurable: true });
    return o;
  }
  return v;
}

export function readJson(o: Opts, name = "input", label = "JSON"): Parsed {
  const t = o.str(name, "", false, null, MAX_JSON_CHARS) ?? "";
  if (!t.trim()) throw E("MISSING_OPTION", `Enter ${label} to continue.`);
  const p = parseJson(t);
  return { value: plain(p.value), warnings: p.warnings };
}

export function readText(o: Opts, name = "input", label = "some text"): string {
  const t = o.str(name, "", false, null, MAX_JSON_CHARS) ?? "";
  if (!t.trim()) throw E("MISSING_OPTION", `Enter ${label} to continue.`);
  return t;
}

export const indentOf = (o: Opts): number | string => {
  const v = o.str("indent", "2") ?? "2";
  return v === "tab" ? "\t" : Number(v) || 2;
};

export function stringify(v: unknown, indent: number | string = 2, sort = false): string {
  const prep = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.map(prep)
      : isObj(x)
        ? Object.fromEntries((sort ? Object.keys(x).sort() : Object.keys(x)).map((k) => [k, prep(x[k])]))
        : x;
  const out = JSON.stringify(sort ? prep(v) : v, null, indent === 0 ? undefined : indent);
  return out ?? "null";
}
/** JSON.stringify that keeps "__proto__" as a plain key. */
export const dump = stringify;

export function tableCell(row: JObj, column: string): string {
  return tableCellText(Object.hasOwn(row, column) ? row[column] : undefined);
}

export function tableCellText(value: J | undefined): string {
  return value === undefined || value === null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
}

export const bytes = (s: string) => new TextEncoder().encode(s).length;
export const sizeText = (n: number) =>
  n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`;

export function out(text: string, filename: string, meta: ReportData = {}, mime?: string, warnings: string[] = []): TextOut {
  const m: ReportData = { ...meta };
  if (warnings.length) m.warnings = warnings.slice(0, 5).map(jm).join(" ");
  const ext = filename.split(".").pop() ?? "txt";
  const mimes: Record<string, string> = {
    json: "application/json",
    xml: "application/xml",
    yaml: "application/yaml",
    csv: "text/csv",
    tsv: "text/tab-separated-values",
    html: "text/html",
    md: "text/markdown",
    sql: "text/plain",
    toml: "application/toml",
    jsonl: "application/x-ndjson",
    svg: "image/svg+xml",
  };
  return new TextOut(jr(text, filename), filename, mime ?? mimes[ext] ?? "text/plain", m);
}
export const file = (data: Uint8Array | ArrayBuffer, filename: string, mime: string, summary: ReportData = {}) =>
  new FileOut(new Blob([data as BlobPart], { type: mime }), filename, summary);

/** Walks every value with its path ("a.b[0]"). */
export function walk(
  v: J,
  fn: (value: J, path: string, key: string | number | null, parent: J | null) => void,
  path = "$",
  key: string | number | null = null,
  parent: J | null = null,
): void {
  fn(v, path, key, parent);
  if (Array.isArray(v)) v.forEach((x, i) => walk(x, fn, `${path}[${i}]`, i, v));
  else if (isObj(v))
    for (const k of Object.keys(v)) walk(v[k], fn, /^[A-Za-z_]\w*$/.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`, k, v);
}

export function depthOf(v: J): number {
  let max = 0;
  const stack: [J, number][] = [[v, 1]];
  while (stack.length) {
    const [x, d] = stack.pop()!;
    if (d > max) max = d;
    if (Array.isArray(x)) for (const c of x) stack.push([c, d + 1]);
    else if (isObj(x)) for (const k of Object.keys(x)) stack.push([x[k], d + 1]);
  }
  return max;
}

export const deepEqual = (a: J, b: J): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a),
      kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && deepEqual(a[k], b[k]));
  }
  return false;
};

/** Parses "a.b[0].c" or "/a/b/0" style paths into steps. */
export function splitPath(p: string): string[] {
  const t = p.trim().replace(/^\$\.?/, "");
  if (!t) return [];
  if (t.startsWith("/"))
    return t
      .slice(1)
      .split("/")
      .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
  const steps: string[] = [];
  const re = /\[(\d+)\]|\["((?:[^"\\]|\\.)*)"\]|([^.[\]]+)/g;
  for (let m = re.exec(t); m; m = re.exec(t)) steps.push(m[1] ?? (m[2] !== undefined ? JSON.parse(`"${m[2]}"`) : m[3]));
  return steps;
}
