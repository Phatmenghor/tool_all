/* Git LFS helpers: pointer file parsing and validation (spec v1), .gitattributes pattern matching and size parsing. Text only. */
import { clean, invalid } from "./c-kit";

export const POINTER_VERSION = "https://git-lfs.github.com/spec/v1";

export interface Pointer {
  version: string;
  algo: string;
  oid: string;
  size: number | null;
  extensions: { n: number; name: string; priority: number; oid: string }[];
  problems: string[];
}

/** Parses an LFS pointer file and reports every deviation from the v1 spec. */
export function parsePointer(text: string): Pointer {
  const p: Pointer = { version: "", algo: "", oid: "", size: null, extensions: [], problems: [] };
  if (text.length > 4096) p.problems.push("a pointer file is under 1024 bytes; this text is far larger, so it is probably the real file");
  if (text.includes("\r")) p.problems.push("pointer files must use LF line endings, found CR");
  if (!text.endsWith("\n")) p.problems.push("a pointer file must end with a line feed");
  const keys: string[] = [];
  const lines = text.replace(/\n$/, "").split("\n");
  lines.forEach((raw, i) => {
    const line = raw.replace(/\r$/, "");
    const m = /^([a-z0-9.-]+) (.*)$/.exec(line);
    if (!m) {
      p.problems.push(`line ${i + 1}: expected "key value", got "${line.slice(0, 60)}"`);
      return;
    }
    const [, key, value] = m;
    if (i === 0 && key !== "version") p.problems.push('the first line must be "version https://git-lfs.github.com/spec/v1"');
    if (i > 0) keys.push(key);
    if (key === "version") {
      p.version = value;
      if (value !== POINTER_VERSION && value !== "https://hawser.github.com/spec/v1")
        p.problems.push(`unknown version "${value.slice(0, 60)}"`);
    } else if (key === "oid") {
      const o = /^([a-z0-9]+):([0-9a-f]+)$/.exec(value);
      if (!o) p.problems.push(`oid must look like sha256:<64 lower-case hex>, got "${value.slice(0, 80)}"`);
      else {
        p.algo = o[1];
        p.oid = o[2];
        if (o[1] !== "sha256") p.problems.push(`oid algorithm "${o[1]}" is not sha256`);
        else if (o[2].length !== 64) p.problems.push(`sha256 oid must be 64 hex characters, found ${o[2].length}`);
      }
    } else if (key === "size") {
      if (!/^\d+$/.test(value)) p.problems.push(`size must be a non-negative integer, got "${value.slice(0, 40)}"`);
      else p.size = Number(value);
    } else {
      const e = /^ext-(\d+)-([A-Za-z0-9_-]+)$/.exec(key);
      const v = /^(\d+):([a-z0-9]+):([0-9a-f]+)$/.exec(value);
      if (e && v) p.extensions.push({ n: Number(e[1]), name: e[2], priority: Number(v[1]), oid: `${v[2]}:${v[3]}` });
      else p.problems.push(`line ${i + 1}: unknown key "${key}"`);
    }
  });
  if (!p.version) p.problems.push("missing version line");
  if (!p.oid && !p.problems.some((x) => x.startsWith("oid"))) p.problems.push("missing oid line");
  if (p.size === null && !p.problems.some((x) => x.startsWith("size"))) p.problems.push("missing size line");
  const rest = keys.filter((k) => k !== "version");
  const sorted = [...rest].sort();
  if (rest.join("\n") !== sorted.join("\n")) p.problems.push("keys after version must be sorted alphabetically");
  if (new Set(keys).size !== keys.length) p.problems.push("a key appears twice");
  return p;
}

/** Path where Git LFS stores an object locally. */
export const objectPath = (oid: string): string => `.git/lfs/objects/${oid.slice(0, 2)}/${oid.slice(2, 4)}/${oid}`;

export function lfsPattern(value: string, name = "pattern"): string {
  const v = clean(value.trim(), name);
  if (!v || /[\s"'`$\\]/.test(v) || v.startsWith("-") || v.startsWith("!") || v.startsWith("#") || v.length > 200)
    invalid(`${name} "${v.slice(0, 40)}" must be a glob without spaces, quotes or a leading - ! #`);
  return v;
}
export function patterns(text: string, name = "patterns"): string[] {
  const l = text
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!l.length || l.length > 200) invalid(`${name}: give 1 to 200 patterns`);
  return l.map((p) => lfsPattern(p, name));
}

/** Compiles a gitattributes pattern to a RegExp (basename match without a slash, anchored with one; ** crosses directories). */
export function attrRegex(pattern: string): RegExp {
  const dirOnly = pattern.endsWith("/");
  let p = pattern.replace(/\/+$/, "");
  const anchored = p.includes("/");
  p = p.replace(/^\//, "");
  let re = "";
  for (let i = 0; i < p.length; i += 1) {
    const c = p[i];
    if (c === "*") {
      if (p[i + 1] === "*") {
        i += 1;
        if (p[i + 1] === "/") {
          i += 1;
          re += "(?:.*/)?";
        } else re += ".*";
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else if (c === "[") {
      const end = p.indexOf("]", i + 1);
      if (end > i) {
        re += `[${p
          .slice(i + 1, end)
          .replace(/^!/, "^")
          .replace(/\\/g, "\\\\")}]`;
        i = end;
      } else re += "\\[";
    } else re += c.replace(/[.+^${}()|\]\\]/g, "\\$&");
  }
  // gitattributes patterns never match the files below a directory: a trailing slash can never match a file
  if (dirOnly) return /(?!)/;
  return new RegExp(`^${anchored ? "" : "(?:.*/)?"}${re}$`);
}

export interface AttrLine {
  line: number;
  pattern: string;
  attrs: string[];
  lfs: boolean;
  lockable: boolean;
}
export function parseAttributes(text: string): AttrLine[] {
  const res: AttrLine[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const l = raw.trim();
    if (!l || l.startsWith("#")) return;
    const parts = l.split(/\s+/);
    const attrs = parts.slice(1);
    res.push({ line: i + 1, pattern: parts[0], attrs, lfs: attrs.includes("filter=lfs"), lockable: attrs.includes("lockable") });
  });
  return res;
}
/** The LFS state of a path: the last line that sets or unsets filter wins. */
export function lfsStateOf(rules: readonly AttrLine[], path: string): { lfs: boolean; rule: AttrLine | null } {
  let state: { lfs: boolean; rule: AttrLine | null } = { lfs: false, rule: null };
  for (const r of rules) {
    if (!attrRegex(r.pattern).test(path)) continue;
    if (r.attrs.some((a) => a === "filter=lfs")) state = { lfs: true, rule: r };
    else if (r.attrs.some((a) => a === "-filter" || a === "!filter" || (a.startsWith("filter=") && a !== "filter=lfs")))
      state = { lfs: false, rule: r };
  }
  return state;
}

export interface SizedPath {
  path: string;
  size: number;
}
/** Reads `git lfs ls-files -s`, `git ls-tree -r -l`, `git ls-files -s` extras or plain "<bytes> <path>" lines. */
export function parseSizes(lines: readonly string[]): SizedPath[] {
  const res: SizedPath[] = [];
  const unit: Record<string, number> = { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KIB: 1024, MIB: 1048576, GIB: 1073741824 };
  for (const raw of lines) {
    const l = raw.trim();
    let m = /^\d{6} blob [0-9a-f]{40,64}\s+(\d+|-)\t(.+)$/.exec(l);
    if (m) {
      if (m[1] !== "-") res.push({ path: m[2], size: Number(m[1]) });
      continue;
    }
    m = /^[0-9a-f]{10,64}\s+[*-]\s+(.+?)\s+\(([\d.]+)\s*([A-Za-z]+)\)$/.exec(l);
    if (m) {
      res.push({ path: m[1], size: Math.round(Number(m[2]) * (unit[m[3].toUpperCase()] ?? 1)) });
      continue;
    }
    m = /^(\d+)\s+(.+)$/.exec(l);
    if (m) res.push({ path: m[2], size: Number(m[1]) });
  }
  return res;
}
