/* Path pattern engine shared by the routing tools: understands Express (:id, :path*), Next.js ([id], [...x], [[...x]]), Spring ({id}, {id:re}, {*rest}, **),
 * OpenAPI/AWS ({id}, {proxy+}), Laravel ({id?}) and Flask/Django (<int:id>) and compiles them to one anchored regular expression. */
import { invalid } from "./c-kit";

export type Mod = "" | "?" | "*" | "+";
export type Tok = { t: "s"; v: string } | { t: "p"; name: string; re?: string; anon?: boolean };
export interface Seg {
  raw: string;
  toks: Tok[];
  mod: Mod;
}
export interface Compiled {
  pattern: string;
  segs: Seg[];
  names: string[];
  regex: RegExp;
}

const NAME = /^[A-Za-z_][A-Za-z0-9_]*/;
const TYPES: Record<string, string> = {
  int: "\\d+",
  integer: "\\d+",
  uuid: "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}",
  slug: "[-a-zA-Z0-9_]+",
  str: "[^/]+",
  string: "[^/]+",
  path: ".+",
  alpha: "[A-Za-z]+",
  alnum: "[A-Za-z0-9]+",
};

/** Rejects regular expressions that are easy to turn into catastrophic backtracking (nested or ambiguous quantifiers, back references). */
export function assertSafeRegex(src: string): void {
  if (src.length > 300) invalid("regex too long");
  if (/\\[1-9]|\(\?<?[=!]/.test(src)) invalid("back references and look-around are not allowed");
  if (/\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/.test(src)) invalid("nested quantifier");
  if (/\((?:[^()\\]|\\.)*\|(?:[^()\\]|\\.)*\)[+*{]/.test(src)) invalid("repeated alternation");
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

function readBalanced(s: string, i: number, open: string, close: string): number {
  let depth = 0;
  for (let j = i; j < s.length; j += 1) {
    const c = s[j];
    if (c === "\\") j += 1;
    else if (c === open) depth += 1;
    else if (c === close) {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return invalid(`unclosed ${open}`);
}

/** Splits a path on "/" outside (...) and {...} groups. */
function splitPath(p: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  for (let i = 0; i < p.length; i += 1) {
    const c = p[i];
    if (c === "\\") {
      cur += c + (p[i + 1] ?? "");
      i += 1;
      continue;
    }
    if (c === "(" || c === "{") depth += 1;
    if (c === ")" || c === "}") depth = Math.max(0, depth - 1);
    if (c === "/" && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.filter((s) => s !== "");
}

let anonCounter = 0;
function parseSegment(raw: string): Seg {
  let m: RegExpExecArray | null;
  if ((m = /^\[\[\.\.\.([A-Za-z_]\w*)\]\]$/.exec(raw))) return { raw, toks: [{ t: "p", name: m[1] }], mod: "*" };
  if ((m = /^\[\.\.\.([A-Za-z_]\w*)\]$/.exec(raw))) return { raw, toks: [{ t: "p", name: m[1] }], mod: "+" };
  if ((m = /^\[([A-Za-z_]\w*)\]$/.exec(raw))) return { raw, toks: [{ t: "p", name: m[1] }], mod: "" };
  if ((m = /^\{([A-Za-z_]\w*)\+\}$/.exec(raw))) return { raw, toks: [{ t: "p", name: m[1] }], mod: "+" };
  if ((m = /^\{\*{1,2}([A-Za-z_]\w*)\}$/.exec(raw))) return { raw, toks: [{ t: "p", name: m[1] }], mod: "*" };
  if (raw === "**") return { raw, toks: [{ t: "p", name: `wild${anonCounter++}`, anon: true }], mod: "*" };
  const toks: Tok[] = [];
  let mod: Mod = "";
  let lit = "";
  const flush = () => {
    if (lit) toks.push({ t: "s", v: lit });
    lit = "";
  };
  let i = 0;
  while (i < raw.length) {
    const c = raw[i];
    if (c === "\\") {
      lit += raw[i + 1] ?? "";
      i += 2;
    } else if (c === ":" && NAME.test(raw.slice(i + 1))) {
      const name = NAME.exec(raw.slice(i + 1))![0];
      let j = i + 1 + name.length;
      let re: string | undefined;
      if (raw[j] === "(") {
        const end = readBalanced(raw, j, "(", ")");
        re = raw.slice(j + 1, end);
        assertSafeRegex(re);
        j = end + 1;
      }
      flush();
      toks.push({ t: "p", name, ...(re ? { re } : {}) });
      i = j;
      if (j === raw.length - 1 && "?*+".includes(raw[j]) && toks.length === 1) {
        mod = raw[j] as Mod;
        i = raw.length;
      }
    } else if (c === "{") {
      const end = readBalanced(raw, i, "{", "}");
      let inner = raw.slice(i + 1, end);
      flush();
      let tmod: Mod = "";
      if (inner.startsWith("*")) {
        inner = inner.replace(/^\*+/, "");
        tmod = "*";
      }
      const colon = inner.indexOf(":");
      let name = colon >= 0 ? inner.slice(0, colon) : inner;
      const re = colon >= 0 ? inner.slice(colon + 1) : undefined;
      if (name.endsWith("?")) {
        name = name.slice(0, -1);
        tmod = "?";
      }
      if (!NAME.test(name) || NAME.exec(name)![0] !== name) invalid(`variable name "${name}"`);
      if (re) assertSafeRegex(re);
      toks.push({ t: "p", name, ...(re ? { re } : {}) });
      if (tmod && end === raw.length - 1 && toks.length === 1) mod = tmod;
      i = end + 1;
    } else if (c === "<") {
      const end = raw.indexOf(">", i);
      if (end < 0) invalid("unclosed <");
      const inner = raw.slice(i + 1, end);
      const [a, b] = inner.includes(":") ? (inner.split(":", 2) as [string, string]) : ["", inner];
      flush();
      const re = a ? (TYPES[a] ?? invalid(`converter "${a}"`)) : undefined;
      toks.push({ t: "p", name: b, ...(re ? { re } : {}) });
      i = end + 1;
    } else if (c === "[" && /^\[[A-Za-z_]\w*\]/.test(raw.slice(i))) {
      const end = raw.indexOf("]", i);
      flush();
      toks.push({ t: "p", name: raw.slice(i + 1, end) });
      i = end + 1;
    } else if (c === "*") {
      flush();
      toks.push({ t: "p", name: `wild${anonCounter++}`, anon: true, re: ".*" });
      i += 1;
    } else {
      lit += c;
      i += 1;
    }
  }
  flush();
  return { raw, toks, mod };
}

export interface CompileOpts {
  caseInsensitive?: boolean;
  strict?: boolean;
}

/** Compiles a path pattern. Throws a translated error on a malformed or unsafe pattern. */
export function compilePath(pattern: string, o: CompileOpts = {}): Compiled {
  const p = pattern.trim();
  if (!p) invalid("empty pattern");
  if (p.length > 1000) invalid("pattern too long");
  anonCounter = 0;
  const segs = splitPath(p).map(parseSegment);
  const names: string[] = [];
  let re = "^";
  segs.forEach((seg) => {
    const multi = seg.mod === "*" || seg.mod === "+";
    let body = "";
    for (const t of seg.toks) {
      if (t.t === "s") body += escapeRe(t.v);
      else {
        if (!t.anon && names.includes(t.name)) invalid(`duplicate variable "${t.name}"`);
        names.push(t.name);
        const inner = t.re ?? (multi ? "[^/]+(?:/[^/]+)*" : "[^/]+");
        body += `(${inner})`;
      }
    }
    if (seg.mod === "?" || seg.mod === "*") re += `(?:/${body})?`;
    else re += `/${body}`;
  });
  if (segs.length === 0) re += "/?";
  else if (!o.strict) re += "/?";
  re += "$";
  return { pattern: p, segs, names, regex: new RegExp(re, o.caseInsensitive ? "i" : "") };
}

const safeDecode = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Path part of a URL or path string; always starts with "/". */
export function pathOf(input: string): string {
  let s = input.trim();
  const m = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*(.*)$/i.exec(s);
  if (m) s = m[1] || "/";
  s = s.split(/[?#]/)[0];
  return s.startsWith("/") ? s : `/${s}`;
}

/** Matches a path; returns the decoded variables or null. */
export function matchPath(c: Compiled, path: string): Record<string, string> | null {
  const m = c.regex.exec(pathOf(path));
  if (!m) return null;
  const out: Record<string, string> = {};
  c.names.forEach((n, i) => {
    if (m[i + 1] !== undefined) out[n] = safeDecode(m[i + 1]);
  });
  return out;
}

/** Shape key: static text kept, every variable becomes ":" and every catch-all "*". Used to spot duplicate routes. */
export function shapeOf(c: Compiled): string {
  return `/${c.segs
    .map((s) => {
      const body = s.toks.map((t) => (t.t === "s" ? t.v : ":")).join("");
      return s.mod === "*" || s.mod === "+" ? `${body}*${s.mod}` : s.mod === "?" ? `${body}?` : body;
    })
    .join("/")}`;
}

/** 3 per static segment, 2 per mixed, 1 per variable, 0 for catch-alls: bigger is more specific. */
export function specificity(c: Compiled): number {
  return c.segs.reduce((sum, s) => {
    if (s.mod === "*" || s.mod === "+") return sum;
    const dyn = s.toks.some((t) => t.t === "p");
    const stat = s.toks.some((t) => t.t === "s");
    return sum + (dyn ? (stat ? 2 : 1) : 3);
  }, 0);
}

/** Candidate paths that the pattern itself accepts (used to look for overlaps between patterns). */
export function candidates(c: Compiled): string[] {
  const variants = ["v1", "123", "a-b", "x/y/z"];
  const out: string[] = [];
  for (const v of variants) {
    const parts: string[] = [];
    for (const s of c.segs) {
      if (s.mod === "?" || s.mod === "*") continue;
      const piece = s.toks.map((t) => (t.t === "s" ? t.v : v)).join("");
      parts.push(piece);
    }
    const path = `/${parts.join("/")}`;
    if (c.regex.test(path)) out.push(path);
    const withOpt = `/${c.segs.map((s) => s.toks.map((t) => (t.t === "s" ? t.v : v)).join("")).join("/")}`;
    if (withOpt !== path && c.regex.test(withOpt)) out.push(withOpt);
  }
  return [...new Set(out)];
}

export interface Param {
  name: string;
  mod: Mod;
  re?: string;
}
export function paramsOf(c: Compiled): Param[] {
  const out: Param[] = [];
  for (const s of c.segs)
    for (const t of s.toks)
      if (t.t === "p") out.push({ name: t.name, mod: s.toks.length === 1 ? s.mod : "", ...(t.re ? { re: t.re } : {}) });
  return out;
}

/** Fills the variables of a pattern. Arrays or "/"-separated strings fill catch-alls. Each piece is percent-encoded. */
export function buildPath(c: Compiled, values: Record<string, string | string[]>): string {
  const parts: string[] = [];
  for (const s of c.segs) {
    const multi = s.mod === "*" || s.mod === "+";
    let seg = "";
    let skip = false;
    for (const t of s.toks) {
      if (t.t === "s") {
        seg += t.v;
        continue;
      }
      const raw = values[t.name];
      const empty = raw === undefined || raw === "" || (Array.isArray(raw) && raw.length === 0);
      if (empty) {
        if (s.mod === "?" || s.mod === "*") skip = true;
        else invalid(`missing value for "${t.name}"`);
        continue;
      }
      const list = Array.isArray(raw) ? raw : multi ? raw.split("/") : [raw];
      if (!multi && list.length > 1) invalid(`"${t.name}" takes one segment`);
      const enc = list.map((x) => encodeURIComponent(x).replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`));
      seg += enc.join("/");
    }
    if (!skip) parts.push(seg);
  }
  return `/${parts.join("/")}`;
}
