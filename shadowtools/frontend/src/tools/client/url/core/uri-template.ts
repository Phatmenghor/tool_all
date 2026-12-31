/* RFC 6570 URI Template: parser, level detection and expansion for levels 1 to 4 (Appendix A algorithm). Pure functions, bounded work. */
import { GEN_DELIMS, SUB_DELIMS, UNRESERVED, pctEncode } from "./rfc3986";

export type TemplateValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly (string | number | boolean)[]
  | { readonly [k: string]: string | number | boolean };

export interface VarSpec {
  name: string;
  /** Prefix length (":n") or 0. */
  prefix: number;
  explode: boolean;
}

export interface Expression {
  kind: "expr";
  op: string;
  vars: VarSpec[];
  raw: string;
}
export interface Literal {
  kind: "lit";
  text: string;
}
export type Part = Literal | Expression;

export interface TemplateIssue {
  code: string;
  detail: string;
  pos: number;
}

const OPS = "+#./;?&";
const RESERVED_OPS = "=,!@|";
const MAX_EXPR = 2000;

interface OpInfo {
  first: string;
  sep: string;
  named: boolean;
  ifemp: string;
  reserved: boolean;
}
const OP_INFO: Record<string, OpInfo> = {
  "": { first: "", sep: ",", named: false, ifemp: "", reserved: false },
  "+": { first: "", sep: ",", named: false, ifemp: "", reserved: true },
  "#": { first: "#", sep: ",", named: false, ifemp: "", reserved: true },
  ".": { first: ".", sep: ".", named: false, ifemp: "", reserved: false },
  "/": { first: "/", sep: "/", named: false, ifemp: "", reserved: false },
  ";": { first: ";", sep: ";", named: true, ifemp: "", reserved: false },
  "?": { first: "?", sep: "&", named: true, ifemp: "=", reserved: false },
  "&": { first: "&", sep: "&", named: true, ifemp: "=", reserved: false },
};

const VARNAME = /^(?:[A-Za-z0-9_]|%[0-9A-Fa-f]{2})(?:\.?(?:[A-Za-z0-9_]|%[0-9A-Fa-f]{2}))*$/;
const BAD_LITERAL = /["%<>\\^`{|}\s\u0000-\u001f\u007f]/;

/** Parses a template into literals and expressions; `issues` lists every syntax problem (never throws). */
export function parseTemplate(template: string): { parts: Part[]; issues: TemplateIssue[] } {
  const parts: Part[] = [];
  const issues: TemplateIssue[] = [];
  let i = 0;
  let lit = "";
  const flush = (): void => {
    if (lit !== "") {
      parts.push({ kind: "lit", text: lit });
      lit = "";
    }
  };
  while (i < template.length) {
    const ch = template[i];
    if (ch === "{") {
      const end = template.indexOf("}", i + 1);
      if (end < 0 || end - i > MAX_EXPR) {
        issues.push({ code: "unclosedExpression", detail: template.slice(i, i + 20), pos: i + 1 });
        lit += template.slice(i);
        break;
      }
      const body = template.slice(i + 1, end);
      if (body.includes("{")) {
        issues.push({ code: "nestedBrace", detail: template.slice(i, end + 1), pos: i + 1 });
        lit += template.slice(i, end + 1);
        i = end + 1;
        continue;
      }
      flush();
      let op = "";
      let rest = body;
      if (rest !== "" && OPS.includes(rest[0])) {
        op = rest[0];
        rest = rest.slice(1);
      } else if (rest !== "" && RESERVED_OPS.includes(rest[0])) {
        issues.push({ code: "reservedOperator", detail: rest[0], pos: i + 2 });
        parts.push({ kind: "lit", text: template.slice(i, end + 1) });
        i = end + 1;
        continue;
      }
      const vars: VarSpec[] = [];
      let ok = true;
      if (rest === "") {
        issues.push({ code: "emptyExpression", detail: `{${body}}`, pos: i + 1 });
        ok = false;
      } else {
        for (const spec of rest.split(",")) {
          const m = /^(.*?)(?::(\d+)|(\*))?$/.exec(spec) as RegExpExecArray;
          const name = m[1];
          const prefix = m[2] !== undefined ? Number(m[2]) : 0;
          if (!VARNAME.test(name)) {
            issues.push({ code: "badVariableName", detail: name, pos: i + 1 });
            ok = false;
          } else if (m[2] !== undefined && (m[2].startsWith("0") || prefix < 1 || prefix > 9999)) {
            issues.push({ code: "badPrefix", detail: spec, pos: i + 1 });
            ok = false;
          } else vars.push({ name, prefix, explode: m[3] === "*" });
        }
      }
      if (ok) parts.push({ kind: "expr", op, vars, raw: `{${body}}` });
      else parts.push({ kind: "lit", text: `{${body}}` });
      i = end + 1;
      continue;
    }
    if (ch === "}") {
      issues.push({ code: "unopenedBrace", detail: "}", pos: i + 1 });
      lit += ch;
      i += 1;
      continue;
    }
    if (BAD_LITERAL.test(ch) && !(ch === "%" && /^[0-9A-Fa-f]{2}$/.test(template.slice(i + 1, i + 3)))) {
      const cp = ch.codePointAt(0) as number;
      issues.push({ code: "badLiteral", detail: cp < 33 ? `U+${cp.toString(16).toUpperCase().padStart(4, "0")}` : ch, pos: i + 1 });
    }
    lit += ch;
    i += 1;
  }
  flush();
  return { parts, issues };
}

/** Template level 1 to 4 (RFC 6570 section 1.2): the highest feature used. */
export function templateLevel(parts: readonly Part[]): 1 | 2 | 3 | 4 {
  let level: 1 | 2 | 3 | 4 = 1;
  for (const p of parts) {
    if (p.kind !== "expr") continue;
    if (p.op === "+" || p.op === "#") level = Math.max(level, 2) as 1 | 2 | 3 | 4;
    if (p.op !== "" && p.op !== "+" && p.op !== "#") level = Math.max(level, 3) as 1 | 2 | 3 | 4;
    if (p.vars.length > 1) level = Math.max(level, 3) as 1 | 2 | 3 | 4;
    if (p.vars.some((v) => v.prefix > 0 || v.explode)) level = 4;
  }
  return level;
}

export function variablesOf(parts: readonly Part[]): string[] {
  const seen = new Set<string>();
  for (const p of parts) if (p.kind === "expr") for (const v of p.vars) seen.add(v.name);
  return [...seen];
}

const U = new Set(Array.from(UNRESERVED, (c) => c.charCodeAt(0)));
const UR = new Set(Array.from(UNRESERVED + GEN_DELIMS + SUB_DELIMS, (c) => c.charCodeAt(0)));

function encodeValue(s: string, reserved: boolean): string {
  if (!reserved) return pctEncode(s, U);
  let out = "";
  for (let i = 0; i < s.length;) {
    if (s[i] === "%" && /^[0-9A-Fa-f]{2}$/.test(s.slice(i + 1, i + 3))) {
      out += s.slice(i, i + 3);
      i += 3;
      continue;
    }
    const cp = s.codePointAt(i) as number;
    const ch = String.fromCodePoint(cp);
    out += pctEncode(ch, UR);
    i += ch.length;
  }
  return out;
}

const isDefined = (v: TemplateValue): boolean => {
  if (v === undefined || v === null) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.keys(v).length > 0;
  return true;
};

const str = (v: string | number | boolean): string => String(v);
const truncate = (s: string, n: number): string => (n > 0 ? Array.from(s).slice(0, n).join("") : s);

function expandExpr(e: Expression, values: Readonly<Record<string, TemplateValue>>): string {
  const info = OP_INFO[e.op];
  const out: string[] = [];
  for (const v of e.vars) {
    const value = Object.prototype.hasOwnProperty.call(values, v.name) ? values[v.name] : undefined;
    if (!isDefined(value)) continue;
    const enc = (s: string): string => encodeValue(s, info.reserved);
    if (Array.isArray(value) || (typeof value === "object" && value !== null)) {
      const list = Array.isArray(value);
      const items: [string, string][] = list
        ? (value as readonly (string | number | boolean)[]).map((x) => ["", str(x)] as [string, string])
        : Object.entries(value as Record<string, string | number | boolean>).map(([k, x]) => [k, str(x)] as [string, string]);
      if (v.explode) {
        const pieces = items.map(([k, x]) => {
          if (list) {
            if (!info.named) return enc(x);
            return x === "" ? `${enc(v.name)}${info.ifemp}` : `${enc(v.name)}=${enc(x)}`;
          }
          return x === "" && info.named ? `${enc(k)}${info.ifemp}` : `${enc(k)}=${enc(x)}`;
        });
        out.push(pieces.join(info.sep));
      } else {
        const flat = items.flatMap(([k, x]) => (list ? [enc(x)] : [enc(k), enc(x)]));
        const joined = flat.join(",");
        if (info.named) out.push(joined === "" ? `${enc(v.name)}${info.ifemp}` : `${enc(v.name)}=${joined}`);
        else out.push(joined);
      }
    } else {
      const s = truncate(str(value as string | number | boolean), v.prefix);
      if (info.named) out.push(s === "" ? `${enc(v.name)}${info.ifemp}` : `${enc(v.name)}=${enc(s)}`);
      else out.push(enc(s));
    }
  }
  if (out.length === 0) return "";
  return info.first + out.join(info.sep);
}

/** Expands a parsed template. Undefined variables expand to nothing (section 3.2.1). */
export function expandParts(parts: readonly Part[], values: Readonly<Record<string, TemplateValue>>): string {
  let out = "";
  for (const p of parts) out += p.kind === "lit" ? encodeValue(p.text, true) : expandExpr(p, values);
  return out;
}

/** Parses and expands; literal text is kept (non-allowed characters are percent-encoded per section 3.1). */
export function expandTemplate(
  template: string,
  values: Readonly<Record<string, TemplateValue>>,
): { output: string; issues: TemplateIssue[]; level: number } {
  const { parts, issues } = parseTemplate(template);
  return { output: expandParts(parts, values), issues, level: templateLevel(parts) };
}
