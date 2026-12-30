/* String-literal escapers for generated code. Every user value that lands in generated source goes through one of these. */

const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
/** Replaces lone surrogates (invalid in UTF-8 source files) with U+FFFD. */
export const cleanText = (s: string): string => s.replace(LONE, "\uFFFD");

/** JavaScript / TypeScript / JSON double-quoted literal (also safe inside inline script because < is escaped). */
export function jsStr(s: string): string {
  return JSON.stringify(cleanText(s))
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029")
    .replace(/</g, "\\u003c");
}

/** Python 3 double-quoted literal. */
export function pyStr(s: string): string {
  let out = '"';
  for (const ch of cleanText(s)) {
    const c = ch.codePointAt(0) as number;
    if (ch === "\\") out += "\\\\";
    else if (ch === '"') out += '\\"';
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20 || c === 0x7f) out += "\\x" + c.toString(16).padStart(2, "0");
    else if (c === 0x2028 || c === 0x2029) out += "\\u" + c.toString(16);
    else out += ch;
  }
  return out + '"';
}

/** Java double-quoted literal. Control characters use octal escapes because Java translates \uXXXX before lexing (\u000a would end the literal). */
export function javaStr(s: string): string {
  let out = '"';
  for (const ch of cleanText(s)) {
    const c = ch.codePointAt(0) as number;
    if (ch === "\\") out += "\\\\";
    else if (ch === '"') out += '\\"';
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20 || c === 0x7f) out += "\\" + c.toString(8).padStart(3, "0");
    else out += ch;
  }
  return out + '"';
}

/** Kotlin double-quoted literal ($ is escaped so no string template can be injected). */
export function ktStr(s: string): string {
  return javaStr(s)
    .replace(/\$/g, "\\$")
    .replace(/\\(\d{3})/g, (_m, o: string) => "\\u" + parseInt(o, 8).toString(16).padStart(4, "0"));
}

/** XML text / attribute escaping (also strips characters that are illegal in XML 1.0). */
export function xmlEsc(s: string): string {
  return cleanText(s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** HTML text escaping. */
export const htmlEsc = xmlEsc;

/** SQL string literal (standard quoting; backslash is not special in standard SQL, so it is kept). */
export const sqlStr = (s: string): string =>
  "'" +
  cleanText(s)
    .replace(/\u0000/g, "")
    .replace(/'/g, "''") +
  "'";
/** SQL identifier. */
export const sqlIdent = (s: string): string => '"' + cleanText(s).replace(/[\u0000"]/g, "") + '"';

/** CSV cell; values starting with = + - @ are prefixed with an apostrophe when `safe` (spreadsheet formula injection). */
export function csvCell(v: unknown, safe = true): string {
  let s = v === null || v === undefined ? "" : typeof v === "string" ? v : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (safe && typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** Markdown table cell. */
export const mdCell = (s: unknown): string =>
  String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ")
    .replace(/</g, "&lt;");

/** A safe identifier: letters, digits and underscore, never starting with a digit. */
export function ident(s: string, fallback = "x"): string {
  const t = cleanText(s)
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return !t ? fallback : /^\d/.test(t) ? "_" + t : t;
}
export const pascal = (s: string, fallback = "Api"): string => {
  const t = ident(
    s
      .split(/[^A-Za-z0-9]+/)
      .filter(Boolean)
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join(""),
    fallback,
  );
  return t;
};

/** Single line text for comments (no newlines, no comment terminators). */
export const oneLine = (s: string): string =>
  cleanText(s)
    .replace(/[\r\n\u2028\u2029]+/g, " ")
    .replace(/\*\//g, "* /")
    .slice(0, 200);

/** Single-quoted POSIX shell literal. */
export const shell = (s: string): string => "'" + s.replace(/\u0000/g, "").replace(/'/g, "'\\''") + "'";
