/* Python text semantics for the browser ports: code-point lengths, unicodedata catalogs, grapheme splitting, textwrap.wrap,
 * the csv module (excel dialect reader / QUOTE_MINIMAL writer) and Python-regex -> JS RegExp translation with m.expand() templates. */
import { ClientToolError } from "./report";
import { runtimeT } from "@/i18n/runtime";

// ------------------------------------------------------------------------------------------------- strings
/** Python `len(s)` (code points, not UTF-16 units). */
export const cpLen = (s: string) => {
  let n = 0;
  for (const _ of s) n++;
  return n;
};
/** Code points as an array (Python indexing). */
export const cps = (s: string) => Array.from(s);

/** Python `str.isspace()` / `str.split()` whitespace (Unicode White_Space plus \x1c-\x1f). */
const WS = "\\s\\x1c-\\x1f\\x85";
/** Python `s.split()` with no argument. */
export const pySplit = (s: string) => s.split(new RegExp(`[${WS}]+`, "u")).filter(Boolean);
/** Python `s.strip()` / `s.strip(chars)`. */
export function pyStrip(s: string, chars?: string): string {
  if (chars === undefined) return s.replace(new RegExp(`^[${WS}]+|[${WS}]+$`, "gu"), "");
  const set = new Set(cps(chars));
  const a = cps(s);
  let i = 0;
  let j = a.length;
  while (i < j && set.has(a[i])) i++;
  while (j > i && set.has(a[j - 1])) j--;
  return a.slice(i, j).join("");
}
export function pyLstrip(s: string, chars: string): string {
  const set = new Set(cps(chars));
  const a = cps(s);
  let i = 0;
  while (i < a.length && set.has(a[i])) i++;
  return a.slice(i).join("");
}

/** Python `str.casefold()` (full case folding for the common special cases). */
export const casefold = (s: string) =>
  s.toLowerCase().replace(/ß/g, "ss").replace(/ς/g, "σ").replace(/ﬁ/g, "fi").replace(/ﬂ/g, "fl").replace(/ẞ/g, "ss");

// ------------------------------------------------------------------------------------------------- csv (excel dialect)
/** `list(csv.reader(io.StringIO(text), delimiter=d))` (quotechar '"', doublequote, strict=False). */
export function csvRead(text: string, delimiter = ",", quotechar = '"'): string[][] {
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const rows: string[][] = [];
  type S = "SR" | "SF" | "IF" | "IQ" | "QQ" | "EC";
  let state: S = "SR";
  let field = "";
  let row: string[] = [];
  const save = () => {
    row.push(field);
    field = "";
  };
  const feed = (c: string | null): boolean => {
    // returns true when a record is complete
    switch (state) {
      case "SR":
        if (c === null) return true;
        if (c === "\n" || c === "\r") {
          state = "EC";
          return false;
        }
        state = "SF";
      // falls through
      case "SF":
        if (c === null || c === "\n" || c === "\r") {
          save();
          state = c === null ? "SR" : "EC";
          return c === null;
        }
        if (c === quotechar) state = "IQ";
        else if (c === delimiter) save();
        else {
          field += c;
          state = "IF";
        }
        return false;
      case "IF":
        if (c === null || c === "\n" || c === "\r") {
          save();
          state = c === null ? "SR" : "EC";
          return c === null;
        }
        if (c === delimiter) {
          save();
          state = "SF";
        } else field += c;
        return false;
      case "IQ":
        if (c === null) return false;
        if (c === quotechar) state = "QQ";
        else field += c;
        return false;
      case "QQ":
        if (c === quotechar) {
          field += c;
          state = "IQ";
        } else if (c === delimiter) {
          save();
          state = "SF";
        } else if (c === null || c === "\n" || c === "\r") {
          save();
          state = c === null ? "SR" : "EC";
          return c === null;
        } else {
          field += c;
          state = "IF";
        }
        return false;
      case "EC":
        if (c === "\n" || c === "\r") return false;
        if (c === null) {
          state = "SR";
          return true;
        }
        throw new ClientToolError("INVALID_INPUT", runtimeT("engineErrors.shared.theTextCannotBeRead"));
    }
    return false;
  };
  for (const line of lines) {
    for (const ch of line) feed(ch);
    if (feed(null)) {
      rows.push(row);
      row = [];
    }
  }
  if (field !== "" || (state as string) === "IQ") {
    save();
    rows.push(row);
  } else if (row.length) rows.push(row);
  return rows;
}

/** One `csv.writer(..., delimiter=d).writerow(fields)` line (QUOTE_MINIMAL, without the line terminator). */
export function csvRow(fields: unknown[], delimiter = ",", lineterminator = "\r\n"): string {
  const one = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    const needs =
      s.includes(delimiter) ||
      s.includes('"') ||
      s.includes("\n") ||
      s.includes("\r") ||
      [...lineterminator].some((c) => c && s.includes(c));
    return needs ? `"${s.replace(/"/g, '""')}"` : s;
  };
  if (fields.length === 1 && (fields[0] === "" || fields[0] === null || fields[0] === undefined)) return '""';
  return fields.map(one).join(delimiter);
}

// ------------------------------------------------------------------------------------------------- Python regex -> JS
const W = "\\p{L}\\p{N}_";

/** Translate a Python `re` / `regex` pattern into a JS RegExp (Unicode word classes, named groups, inline flags, \A \Z $). */
export function pyRegex(
  pattern: string,
  opts: { ignoreCase?: boolean; multiline?: boolean; dotall?: boolean; global?: boolean } = {},
): RegExp {
  let p = pattern;
  const flags = new Set<string>(["u"]);
  if (opts.global !== false) flags.add("g");
  if (opts.ignoreCase) flags.add("i");
  if (opts.multiline) flags.add("m");
  if (opts.dotall) flags.add("s");
  let verbose = false;
  for (;;) {
    const m = /^\(\?([aiLmsux]+)\)/.exec(p);
    if (!m) break;
    for (const f of m[1]) {
      if (f === "i") flags.add("i");
      if (f === "m") flags.add("m");
      if (f === "s") flags.add("s");
      if (f === "x") verbose = true;
    }
    p = p.slice(m[0].length);
  }
  let out = "";
  let inClass = false;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (verbose && !inClass) {
      if (/\s/.test(c)) continue;
      if (c === "#") {
        while (i < p.length && p[i] !== "\n") i++;
        continue;
      }
    }
    if (c === "\\" && i + 1 < p.length) {
      const n = p[i + 1];
      i++;
      if (n === "w") out += inClass ? W : `[${W}]`;
      else if (n === "W") out += inClass ? "\\W" : `[^${W}]`;
      else if (n === "d") out += "\\p{Nd}";
      else if (n === "D") out += "\\P{Nd}";
      else if (n === "b" && !inClass) out += `(?:(?<=[${W}])(?![${W}])|(?<![${W}])(?=[${W}]))`;
      else if (n === "B" && !inClass) out += `(?:(?<=[${W}])(?=[${W}])|(?<![${W}])(?![${W}]))`;
      else if (n === "A" && !inClass) out += "(?<![\\s\\S])";
      else if ((n === "Z" || n === "z") && !inClass) out += "(?![\\s\\S])";
      else out += "\\" + n;
      continue;
    }
    if (inClass) {
      if (c === "]") inClass = false;
      out += c;
      continue;
    }
    if (c === "[") {
      inClass = true;
      out += c;
      if (p[i + 1] === "^") out += p[++i];
      if (p[i + 1] === "]") out += "\\" + p[++i];
      continue;
    }
    if (c === "(" && p.startsWith("(?P<", i)) {
      out += "(?<";
      i += 3;
      continue;
    }
    if (c === "(" && p.startsWith("(?P=", i)) {
      const end = p.indexOf(")", i);
      out += `\\k<${p.slice(i + 4, end)}>`;
      i = end;
      continue;
    }
    if (c === "$") {
      out += flags.has("m") ? "(?=\\n|(?![\\s\\S]))" : "(?=\\n?(?![\\s\\S]))";
      continue;
    }
    out += c;
  }
  return new RegExp(out, [...flags].join(""));
}

/** Python `match.expand(template)`: \1 \g<1> \g<name>, \n \t \r \f \v \a \\ escapes. */
export function pyExpand(template: string, m: RegExpExecArray): string {
  let out = "";
  const group = (k: string) => {
    if (/^\d+$/.test(k)) {
      const n = Number(k);
      if (n >= m.length) throw new RangeError("bad group");
      return m[n] ?? "";
    }
    if (!m.groups || !(k in m.groups)) throw new RangeError("bad group");
    return m.groups[k] ?? "";
  };
  for (let i = 0; i < template.length; i++) {
    const c = template[i];
    if (c !== "\\" || i + 1 >= template.length) {
      out += c;
      continue;
    }
    const n = template[++i];
    if (n === "g") {
      const mm = /^<([^>]+)>/.exec(template.slice(i + 1));
      if (!mm) throw new RangeError("bad group");
      out += group(mm[1]);
      i += mm[0].length;
    } else if (/\d/.test(n)) {
      let k = n;
      if (/\d/.test(template[i + 1] ?? "")) k += template[++i];
      out += group(k);
    } else {
      const esc: Record<string, string> = { n: "\n", t: "\t", r: "\r", f: "\f", v: "\v", a: "\x07", "\\": "\\", b: "\b" };
      if (n in esc) out += esc[n];
      else if (/[A-Za-z]/.test(n)) throw new RangeError("bad escape");
      else out += "\\" + n;
    }
  }
  return out;
}
