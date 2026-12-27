/* Agent B: dotenv parsing and writing that follows the Compose env-file rules (comments, export, single/double quotes, multi-line double quotes). */
import { LIMITS, fail, needText } from "./b-kit";

export interface EnvEntry {
  key: string;
  value: string;
  /** How the value was written. */
  quote: "none" | "single" | "double" | "bare";
  line: number;
  exported: boolean;
  comment: string;
}
export interface EnvParse {
  entries: EnvEntry[];
  issues: { line: number; code: string; detail: string }[];
  comments: { line: number; text: string }[];
  blank: number[];
}

const KEY_RE = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
export const SECRET_KEY =
  /(PASS(WORD|PHRASE)?|PWD|SECRET|TOKEN|API[_-]?KEY|PRIVATE|CREDENTIAL|AUTH|ACCESS[_-]?KEY|SESSION|COOKIE|SALT|SIGNING|CONN(ECTION)?[_-]?STR|DSN|DATABASE[_-]?URL|JWT|BEARER|CLIENT[_-]?SECRET|ENCRYPTION)/i;
export const isSecretKey = (k: string): boolean => SECRET_KEY.test(k);
const TOKEN_VALUE =
  /^(sk_(live|test)_|rk_live_|AKIA[0-9A-Z]{12,}|ASIA[0-9A-Z]{12,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|xox[abprs]-|glpat-|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\.|-----BEGIN [A-Z ]*PRIVATE KEY|AIza[0-9A-Za-z_-]{30,}|npm_[A-Za-z0-9]{30,})/;
/** True when the key name or the shape of the value says "secret" (token prefixes, private key blocks, URL passwords). */
export const isSecretEntry = (k: string, v: string): boolean => SECRET_KEY.test(k) || TOKEN_VALUE.test(v.trim()) || urlPassword(v);
/** True when a value looks like a URL carrying a password (user:pass@host). */
export const urlPassword = (v: string): boolean => /^[a-z][a-z0-9+.-]*:\/\/[^/\s:@]*:[^/\s@]+@/i.test(v);

/** Parses an env file. Never throws on bad lines: problems are listed in `issues`. */
export function parseEnv(textIn: string): EnvParse {
  needText(textIn);
  const text = textIn.replace(/^\uFEFF/, "");
  const lines = text.split("\n");
  if (lines.length > LIMITS.maxItems) fail("tooManyLines", { max: LIMITS.maxItems });
  const res: EnvParse = { entries: [], issues: [], comments: [], blank: [] };
  if (textIn.startsWith("\uFEFF")) res.issues.push({ line: 1, code: "bom", detail: "byte order mark at the start of the file" });
  if (text.includes("\r\n"))
    res.issues.push({ line: 1, code: "crlf", detail: "Windows line endings (CRLF): some tools keep the \\r in the value" });
  const seen = new Map<string, number>();
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].replace(/\r$/, "");
    const n = i + 1;
    if (raw.length > 65_536) fail("lineTooLong", { line: n, max: 65_536 });
    const t = raw.trim();
    if (!t) {
      res.blank.push(n);
      continue;
    }
    if (t.startsWith("#")) {
      res.comments.push({ line: n, text: t });
      continue;
    }
    let body = t;
    let exported = false;
    const ex = /^export\s+(.*)$/.exec(body);
    if (ex) {
      exported = true;
      body = ex[1];
    }
    const eq = body.indexOf("=");
    if (eq < 0) {
      if (KEY_RE.test(body)) res.entries.push({ key: body, value: "", quote: "bare", line: n, exported, comment: "" });
      else res.issues.push({ line: n, code: "noEquals", detail: "line is not KEY=VALUE" });
      continue;
    }
    const key = body.slice(0, eq);
    if (/\s$/.test(key) || (/^\s/.test(body.slice(eq + 1)) && !/^\s*["']/.test(body.slice(eq + 1))))
      res.issues.push({ line: n, code: "spaceAroundEquals", detail: "spaces around = (shells reject it; Compose trims it)" });
    const k = key.trim();
    if (!KEY_RE.test(k)) {
      res.issues.push({ line: n, code: "invalidKey", detail: `${k.slice(0, 40)} is not a valid variable name` });
      continue;
    }
    let rest = body.slice(eq + 1).replace(/^\s+/, "");
    let value = "";
    let quote: EnvEntry["quote"] = "none";
    let comment = "";
    if (rest.startsWith('"')) {
      quote = "double";
      let acc = rest.slice(1);
      let j = i;
      let closed = false;
      for (;;) {
        const m = /(^|[^\\])(\\\\)*"/.exec(acc);
        if (m) {
          const endIdx = (m.index ?? 0) + m[0].length - 1;
          const inner = acc.slice(0, endIdx);
          value += inner;
          const after = acc.slice(endIdx + 1).trim();
          if (after.startsWith("#")) comment = after;
          else if (after) res.issues.push({ line: n, code: "trailingText", detail: "text after the closing quote" });
          closed = true;
          break;
        }
        value += acc;
        j += 1;
        if (j >= lines.length || j - i > 2000) break;
        value += "\n";
        acc = lines[j].replace(/\r$/, "");
      }
      if (!closed) res.issues.push({ line: n, code: "unterminatedQuote", detail: "double quote is never closed" });
      i = closed ? j : i;
      value = value.replace(/\\([nrt"\\$])/g, (_m, c: string) => ({ n: "\n", r: "\r", t: "\t", '"': '"', "\\": "\\", $: "$" })[c] ?? c);
    } else if (rest.startsWith("'")) {
      quote = "single";
      const end = rest.indexOf("'", 1);
      if (end < 0) {
        res.issues.push({ line: n, code: "unterminatedQuote", detail: "single quote is never closed" });
        value = rest.slice(1);
      } else {
        value = rest.slice(1, end);
        const after = rest.slice(end + 1).trim();
        if (after.startsWith("#")) comment = after;
        else if (after) res.issues.push({ line: n, code: "trailingText", detail: "text after the closing quote" });
      }
    } else {
      const hash = rest.search(/\s#/);
      if (hash >= 0) {
        comment = rest.slice(hash).trim();
        rest = rest.slice(0, hash);
      }
      value = rest.trim();
    }
    if (quote === "none" && /^["']/.test(value) === false && /["'].*["']/.test(value) && /\s/.test(value))
      res.issues.push({ line: n, code: "quotesInside", detail: "quotes inside an unquoted value are kept literally" });
    if (seen.has(k))
      res.issues.push({ line: n, code: "duplicateKey", detail: `${k} was already set on line ${seen.get(k)}; the last one wins` });
    else seen.set(k, n);
    if (value === "") res.issues.push({ line: n, code: "emptyValue", detail: `${k} is empty` });
    if (quote !== "single" && /\$(?![{(A-Za-z_$])/.test(value))
      res.issues.push({
        line: n,
        code: "literalDollar",
        detail: "a lone $ may be read as interpolation; write $$ for a literal dollar in Compose",
      });
    if (/\s+$/.test(raw) && quote === "none") res.issues.push({ line: n, code: "trailingSpace", detail: "trailing whitespace" });
    res.entries.push({ key: k, value, quote, line: n, exported, comment });
    if (res.entries.length > LIMITS.maxItems) fail("tooManyLines", { max: LIMITS.maxItems });
  }
  return res;
}

/** Writes one entry; quotes only when the value needs it. */
export function writeValue(v: string, style: "auto" | "double" | "none" = "auto"): string {
  if (style === "none") return v;
  if (v === "") return "";
  const needs = style === "double" || /[\s#"'$\\`]/.test(v) || /^\s|\s$/.test(v);
  if (!needs) return v;
  if (!/['\n\r]/.test(v) && !/\$/.test(v) && style === "auto" && !/\\/.test(v)) return `'${v}'`;
  return `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t")}"`;
}
export const writeEnv = (entries: { key: string; value: string }[], style: "auto" | "double" | "none" = "auto"): string =>
  entries.map((e) => `${e.key}=${writeValue(e.value, style)}`).join("\n");

export const mask = (v: string): string => (v === "" ? "" : "***");
/** The value shown in a report: masked unless `reveal`. */
export const show = (e: { key: string; value: string }, reveal: boolean, all = false): string =>
  reveal ? e.value : all || isSecretEntry(e.key, e.value) ? mask(e.value) : e.value;

/** Last value wins, like Compose. */
export function toMap(entries: EnvEntry[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const e of entries) m.set(e.key, e.value);
  return m;
}
