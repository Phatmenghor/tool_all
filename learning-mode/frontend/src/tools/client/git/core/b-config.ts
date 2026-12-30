/* Git config file parser and serializer (agent B), following git's config syntax: sections, subsections, quoting, escapes, continuation, comments. */
import { fail } from "./errors";
import type { Problem } from "./b-ignore";

export interface CfgEntry {
  /** Lower-cased section name. */
  section: string;
  /** Subsection (case sensitive) or null. */
  sub: string | null;
  /** Lower-cased variable name. */
  key: string;
  /** null for a bare name (boolean true). */
  value: string | null;
  line: number;
}

export interface CfgParse {
  entries: CfgEntry[];
  problems: Problem[];
  /** Sections in order of first appearance (including empty ones). */
  sections: { section: string; sub: string | null; line: number }[];
}

export const CFG_LIMITS = { chars: 1_000_000, lines: 20_000 };

export const fullKey = (e: Pick<CfgEntry, "section" | "sub" | "key">): string =>
  `${e.section}${e.sub !== null ? `.${e.sub}` : ""}.${e.key}`;

/** Splits "a.b.c" into section / subsection / key the way git does (first and last dot). */
export function splitKey(k: string): { section: string; sub: string | null; key: string } | null {
  const first = k.indexOf(".");
  const last = k.lastIndexOf(".");
  if (first <= 0 || last === k.length - 1) return null;
  const section = k.slice(0, first).toLowerCase();
  const key = k.slice(last + 1).toLowerCase();
  if (!/^[a-z0-9-]+$/.test(section) || !/^[a-z][a-z0-9-]*$/.test(key)) return null;
  const sub = first === last ? null : k.slice(first + 1, last);
  if (sub !== null && /[\n\0]/.test(sub)) return null;
  return { section, sub, key };
}

const ESC: Record<string, string> = { n: "\n", t: "\t", b: "\b", "\\": "\\", '"': '"' };

/** Reads one value starting at `s` (already past the `=`); returns the value and whether the line continues. */
function readValue(s: string, line: number, problems: Problem[]): { value: string; cont: boolean } {
  let out = "";
  let quoted = false;
  let pendingSpace = "";
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (c === "\\") {
      if (i === s.length - 1) return { value: out + pendingSpace, cont: true };
      const n = s[i + 1];
      if (n in ESC) {
        out += pendingSpace + ESC[n];
        pendingSpace = "";
        i += 1;
      } else {
        problems.push({ line, level: "error", message: `bad escape sequence \\${n} in a value` });
        i += 1;
      }
    } else if (c === '"') {
      out += pendingSpace;
      pendingSpace = "";
      quoted = !quoted;
    } else if (!quoted && (c === ";" || c === "#")) break;
    else if (!quoted && (c === " " || c === "\t")) pendingSpace += c;
    else {
      out += pendingSpace + c;
      pendingSpace = "";
    }
  }
  if (quoted) problems.push({ line, level: "error", message: "unterminated quote in a value" });
  return { value: quoted ? out + pendingSpace : out, cont: false };
}

export function parseConfig(text: string): CfgParse {
  if (text.length > CFG_LIMITS.chars) fail("bTooBig", { max: CFG_LIMITS.chars, what: "characters" });
  const rawLines = text.replace(/^\uFEFF/, "").split("\n");
  if (rawLines.length > CFG_LIMITS.lines) fail("bTooBig", { max: CFG_LIMITS.lines, what: "lines" });
  const entries: CfgEntry[] = [];
  const problems: Problem[] = [];
  const sections: CfgParse["sections"] = [];
  let section = "";
  let sub: string | null = null;
  for (let i = 0; i < rawLines.length; i += 1) {
    const no = i + 1;
    let line = rawLines[i].replace(/\r$/, "").trim();
    if (!line || line.startsWith("#") || line.startsWith(";")) continue;
    const hdr = /^\[([A-Za-z0-9.-]+)(?:[ \t]+"((?:[^"\\]|\\.)*)")?\]\s*(.*)$/.exec(line);
    if (hdr) {
      section = hdr[1].toLowerCase();
      sub = hdr[2] !== undefined ? hdr[2].replace(/\\(.)/g, "$1") : null;
      if (sub === null && section.includes(".")) {
        const dot = section.indexOf(".");
        sub = section.slice(dot + 1);
        section = section.slice(0, dot);
        problems.push({ line: no, level: "info", message: `old style header [${hdr[1]}]: write [${section} "${sub}"]` });
      }
      sections.push({ section, sub, line: no });
      line = hdr[3].trim();
      if (!line || line.startsWith("#") || line.startsWith(";")) continue;
    } else if (line.startsWith("[")) {
      problems.push({ line: no, level: "error", message: "malformed section header" });
      continue;
    }
    if (!section) {
      problems.push({ line: no, level: "error", message: "a setting before any [section]" });
      continue;
    }
    const m = /^([A-Za-z][A-Za-z0-9-]*)\s*(=?)\s*(.*)$/.exec(line);
    if (!m) {
      problems.push({ line: no, level: "error", message: `cannot read "${line.slice(0, 40)}"` });
      continue;
    }
    if (!m[2]) {
      if (m[3] && !m[3].startsWith("#") && !m[3].startsWith(";")) {
        problems.push({ line: no, level: "error", message: `missing '=' after "${m[1]}"` });
        continue;
      }
      entries.push({ section, sub, key: m[1].toLowerCase(), value: null, line: no });
      continue;
    }
    let value = "";
    let rest = m[3];
    let cur = no;
    for (;;) {
      const r = readValue(rest, cur, problems);
      if (r.cont) {
        value += r.value;
        i += 1;
        if (i >= rawLines.length) break;
        rest = rawLines[i].replace(/\r$/, "");
        cur = i + 1;
      } else {
        value += r.value;
        break;
      }
    }
    entries.push({ section, sub, key: m[1].toLowerCase(), value, line: no });
  }
  return { entries, problems, sections };
}

/** Quotes a value only when git needs it. */
export function quoteValue(v: string): string {
  const needs = /^\s|\s$|[;#"\\\n\t\b]/.test(v);
  if (!needs) return v;
  return `"${v
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t")
    .replace(/\u0008/g, "\\b")}"`;
}

const header = (section: string, sub: string | null): string =>
  sub === null ? `[${section}]` : `[${section} "${sub.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`;

/** Canonical text: one block per section/subsection in first-seen order, tab indent, `key = value`. Comments are not preserved. */
export function serializeConfig(entries: readonly CfgEntry[], keepEmpty: readonly { section: string; sub: string | null }[] = []): string {
  const order: string[] = [];
  const blocks = new Map<string, { section: string; sub: string | null; lines: string[] }>();
  const add = (section: string, sub: string | null) => {
    const k = `${section}\0${sub ?? ""}\0${sub === null ? "n" : "s"}`;
    if (!blocks.has(k)) {
      blocks.set(k, { section, sub, lines: [] });
      order.push(k);
    }
    return blocks.get(k)!;
  };
  for (const e of entries) add(e.section, e.sub).lines.push(e.value === null ? `\t${e.key}` : `\t${e.key} = ${quoteValue(e.value)}`);
  for (const s of keepEmpty) add(s.section, s.sub);
  return (
    order.map((k) => [header(blocks.get(k)!.section, blocks.get(k)!.sub), ...blocks.get(k)!.lines].join("\n")).join("\n") +
    (order.length ? "\n" : "")
  );
}

/** What `git config --list` prints for the file (names lower-cased, bare variables without `=`). */
export const listLines = (entries: readonly CfgEntry[]): string[] =>
  entries.map((e) => (e.value === null ? fullKey(e) : `${fullKey(e)}=${e.value}`));

const BOOL_TRUE = /^(true|yes|on|1)$/i;
const BOOL_FALSE = /^(false|no|off|0|)$/i;
export const isBool = (v: string | null): boolean => v === null || BOOL_TRUE.test(v) || BOOL_FALSE.test(v);

/** Masks credentials in a value: user:password@ in URLs and values of keys that look like secrets. */
export function maskValue(key: string, v: string | null): string {
  if (v === null) return "";
  let r = v
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)([^/@\s:]+):([^/@\s]+)@/gi, "$1$2:***@")
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)(gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+|glpat-[A-Za-z0-9_-]+)@/gi, "$1***@");
  if (/(password|passwd|token|secret|apikey|api-key)$/i.test(key)) r = "***";
  return r;
}

/** Sets or replaces the single value of a key (keeps other entries of other keys); creates the section when needed. */
export function setKey(entries: CfgEntry[], key: string, value: string | null): CfgEntry[] {
  const k = splitKey(key);
  if (!k) fail("bBadRef", { value: key.slice(0, 60) });
  const idx = entries.map((e, i) => (e.section === k!.section && e.sub === k!.sub && e.key === k!.key ? i : -1)).filter((i) => i >= 0);
  const entry: CfgEntry = { ...k!, value, line: 0 };
  if (idx.length === 0) return [...entries, entry];
  const out = entries.slice();
  out[idx[idx.length - 1]] = entry;
  return out.filter((_, i) => !idx.slice(0, -1).includes(i));
}

export function unsetKey(entries: CfgEntry[], key: string): CfgEntry[] {
  const k = splitKey(key);
  if (!k) fail("bBadRef", { value: key.slice(0, 60) });
  return entries.filter((e) => !(e.section === k!.section && e.sub === k!.sub && e.key === k!.key));
}
