/* gitignore / gitattributes pattern engine with git's own semantics (agent B): parse, match, explain, lint, format. Verified against `git check-ignore -v`. */
import { fail } from "./errors";

export interface Rule {
  /** 1-based line number in its source. */
  line: number;
  /** The original line (without the line break). */
  raw: string;
  /** The pattern after removing `!`, the trailing `/` and the leading `/`. */
  body: string;
  negate: boolean;
  dirOnly: boolean;
  /** True when the pattern contains a `/` (other than a trailing one): it is matched against the path from `base`, not the basename. */
  anchored: boolean;
  /** Directory of the .gitignore the rule came from ("" for the repository root). */
  base: string;
  tokens: Tok[];
  ignoreCase: boolean;
  /** Name of the source (".gitignore", ".git/info/exclude", ...). */
  source: string;
}

export interface Problem {
  line: number;
  level: "error" | "warn" | "info";
  message: string;
}

export const IGNORE_LIMITS = { chars: 2_000_000, lines: 20_000, pathLen: 4096, paths: 20_000 };

const CLASSES: Record<string, string> = {
  alpha: "A-Za-z",
  digit: "0-9",
  alnum: "A-Za-z0-9",
  upper: "A-Z",
  lower: "a-z",
  space: " \\t\\n\\r\\f\\v",
  blank: " \\t",
  punct: "!-\\/:-@\\[-`{-~",
  xdigit: "0-9A-Fa-f",
  cntrl: "\\x00-\\x1f\\x7f",
  print: "\\x20-\\x7e",
  graph: "\\x21-\\x7e",
};

const esc = (c: string): string => c.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");

/** One element of a compiled glob. */
export type Tok = { t: "lit"; c: string } | { t: "any" } | { t: "star" } | { t: "set"; re: RegExp } | { t: "dirs" } | { t: "rest" };

export const MAX_TOKENS = 512;

/** Compiles one git glob (wildmatch with WM_PATHNAME) to tokens; matching is a memoised walk, so there is no exponential backtracking. */
export function compileGlob(glob: string, ignoreCase = false): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  const n = glob.length;
  while (i < n) {
    if (toks.length > MAX_TOKENS) fail("bTooBig", { max: MAX_TOKENS, what: "pattern elements" });
    const c = glob[i];
    if (c === "\\") {
      if (i + 1 < n) {
        toks.push({ t: "lit", c: glob[i + 1] });
        i += 2;
      } else {
        toks.push({ t: "lit", c: "\\" });
        i += 1;
      }
    } else if (c === "*") {
      let j = i;
      while (glob[j] === "*") j += 1;
      const before = i === 0 || glob[i - 1] === "/";
      const after = j === n || glob[j] === "/";
      if (j - i >= 2 && before && after) {
        if (j === n) toks.push({ t: "rest" });
        else {
          toks.push({ t: "dirs" });
          j += 1;
        }
      } else toks.push({ t: "star" });
      i = j;
    } else if (c === "?") {
      toks.push({ t: "any" });
      i += 1;
    } else if (c === "[") {
      let j = i + 1;
      let neg = false;
      if (glob[j] === "!" || glob[j] === "^") {
        neg = true;
        j += 1;
      }
      const start = j;
      let body = "";
      let closed = false;
      while (j < n) {
        const d = glob[j];
        if (d === "]" && j > start) {
          closed = true;
          break;
        }
        if (d === "\\" && j + 1 < n) {
          body += esc(glob[j + 1]);
          j += 2;
          continue;
        }
        if (d === "[" && glob[j + 1] === ":") {
          const end = glob.indexOf(":]", j + 2);
          const name = end > 0 ? glob.slice(j + 2, end) : "";
          if (CLASSES[name]) {
            body += CLASSES[name];
            j = end + 2;
            continue;
          }
        }
        body += d === "-" && body !== "" && j + 1 < n && glob[j + 1] !== "]" ? "-" : esc(d);
        j += 1;
      }
      if (!closed) {
        toks.push({ t: "lit", c: "[" });
        i += 1;
      } else {
        let re: RegExp;
        try {
          re = new RegExp(`^[${neg ? "^" : ""}${body}]$`, ignoreCase ? "i" : "");
        } catch {
          re = /^$/;
        }
        toks.push({ t: "set", re });
        i = j + 1;
      }
    } else {
      toks.push({ t: "lit", c });
      i += 1;
    }
  }
  return toks;
}

/** Matches compiled tokens against the whole text (dynamic programming over token and text position). */
export function matchTokens(toks: readonly Tok[], text: string, ignoreCase = false): boolean {
  const n = text.length;
  const m = toks.length;
  const memo = new Uint8Array((m + 1) * (n + 1));
  const eq = (a: string, b: string) => (ignoreCase ? a.toLowerCase() === b.toLowerCase() : a === b);
  const go = (ti: number, xi: number): boolean => {
    const key = ti * (n + 1) + xi;
    if (memo[key]) return memo[key] === 2;
    let r = false;
    if (ti === m) r = xi === n;
    else {
      const t = toks[ti];
      switch (t.t) {
        case "lit":
          r = xi < n && eq(text[xi], t.c) && go(ti + 1, xi + 1);
          break;
        case "any":
          r = xi < n && text[xi] !== "/" && go(ti + 1, xi + 1);
          break;
        case "set":
          r = xi < n && text[xi] !== "/" && t.re.test(text[xi]) && go(ti + 1, xi + 1);
          break;
        case "star":
          r = go(ti + 1, xi) || (xi < n && text[xi] !== "/" && go(ti, xi + 1));
          break;
        case "rest":
          r = true;
          break;
        case "dirs": {
          r = go(ti + 1, xi);
          for (let k = xi; !r && k < n; k += 1) if (text[k] === "/") r = go(ti + 1, k + 1);
          break;
        }
      }
    }
    memo[key] = r ? 2 : 1;
    return r;
  };
  return go(0, 0);
}

/** Strips the trailing spaces that git ignores (an escaped final space is kept). */
function trimTrailing(s: string): string {
  let end = s.length;
  while (end > 0 && s[end - 1] === " ") {
    let bs = 0;
    for (let k = end - 2; k >= 0 && s[k] === "\\"; k -= 1) bs += 1;
    if (bs % 2 === 1) break;
    end -= 1;
  }
  return s.slice(0, end);
}

export interface ParseResult {
  rules: Rule[];
  problems: Problem[];
  comments: number;
  blank: number;
}

export function parseIgnore(text: string, opts: { base?: string; source?: string; ignoreCase?: boolean } = {}): ParseResult {
  if (text.length > IGNORE_LIMITS.chars) fail("bTooBig", { max: IGNORE_LIMITS.chars, what: "characters" });
  const lines = text.split("\n");
  if (lines.length > IGNORE_LIMITS.lines) fail("bTooBig", { max: IGNORE_LIMITS.lines, what: "lines" });
  const rules: Rule[] = [];
  const problems: Problem[] = [];
  let comments = 0;
  let blank = 0;
  const base = (opts.base ?? "").replace(/^\/+|\/+$/g, "");
  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const raw = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (rawLine.endsWith("\r")) {
      if (idx === 0 || !problems.some((p) => p.message.startsWith("Windows line endings")))
        problems.push({
          line: lineNo,
          level: "warn",
          message:
            "Windows line endings (CRLF): git would keep the carriage return as part of the pattern on some versions; save the file with LF endings",
        });
    }
    const trimmed = trimTrailing(raw);
    if (trimmed === "") {
      if (idx < lines.length - 1 || raw !== "") blank += 1;
      return;
    }
    if (trimmed.startsWith("#")) {
      comments += 1;
      return;
    }
    if (trimmed !== raw && !raw.endsWith("\\ "))
      problems.push({
        line: lineNo,
        level: "info",
        message: "trailing spaces are ignored by git; escape the last one with a backslash if it is part of the name",
      });
    let p = trimmed;
    let negate = false;
    if (p.startsWith("!")) {
      negate = true;
      p = p.slice(1);
    } else if (p.startsWith("\\!") || p.startsWith("\\#")) p = p.slice(1);
    let dirOnly = false;
    if (p.endsWith("/") && !p.endsWith("\\/")) {
      dirOnly = true;
      p = p.replace(/\/+$/, "");
    }
    if (p === "") {
      problems.push({ line: lineNo, level: "warn", message: negate ? "'!' with no pattern does nothing" : "a lone '/' matches nothing" });
      return;
    }
    const anchored = p.includes("/");
    const body = p.replace(/^\//, "");
    const tokens = compileGlob(body, opts.ignoreCase);
    rules.push({
      line: lineNo,
      raw,
      body,
      negate,
      dirOnly,
      anchored,
      base,
      tokens,
      ignoreCase: !!opts.ignoreCase,
      source: opts.source ?? ".gitignore",
    });
  });
  return { rules, problems, comments, blank };
}

export interface Verdict {
  ignored: boolean;
  /** The rule that decided (the last matching one), or null when no rule matched. */
  rule: Rule | null;
  /** When an excluded parent directory decided, that directory. */
  via: string | null;
}

const clean = (path: string): string =>
  path
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/\/{2,}/g, "/")
    .replace(/^\/+/, "");

function matches(r: Rule, rel: string, isDir: boolean): boolean {
  if (r.dirOnly && !isDir) return false;
  let sub = rel;
  if (r.base) {
    if (!rel.startsWith(`${r.base}/`)) return false;
    sub = rel.slice(r.base.length + 1);
  }
  if (!r.anchored) return matchTokens(r.tokens, sub.slice(sub.lastIndexOf("/") + 1), r.ignoreCase);
  return matchTokens(r.tokens, sub, r.ignoreCase);
}

/** The last rule that matches a single path component chain entry (no parent check). */
function lastMatch(rules: readonly Rule[], rel: string, isDir: boolean): Rule | null {
  for (let i = rules.length - 1; i >= 0; i -= 1) if (matches(rules[i], rel, isDir)) return rules[i];
  return null;
}

/** Same answer as `git check-ignore -v`: an excluded parent directory excludes everything below it, negations cannot undo that. */
export function checkIgnore(rules: readonly Rule[], path: string, isDir = path.endsWith("/")): Verdict {
  const rel = clean(path).replace(/\/+$/, "");
  if (rel === "" || rel.length > IGNORE_LIMITS.pathLen) return { ignored: false, rule: null, via: null };
  const parts = rel.split("/");
  let acc = "";
  for (let i = 0; i < parts.length - 1; i += 1) {
    acc = acc ? `${acc}/${parts[i]}` : parts[i];
    const m = lastMatch(rules, acc, true);
    if (m && !m.negate) return { ignored: true, rule: m, via: acc };
  }
  const m = lastMatch(rules, rel, isDir);
  return { ignored: !!m && !m.negate, rule: m, via: null };
}

/** Plain-language description of one rule. */
export function explainRule(r: Rule): string {
  const bits: string[] = [];
  const g = r.body;
  const where = r.anchored ? (r.base ? `relative to ${r.base}/` : "relative to the repository root") : "at any depth";
  bits.push(r.negate ? "Re-includes (does NOT ignore)" : "Ignores");
  bits.push(r.dirOnly ? "directories" : "files and directories");
  bits.push(`matching "${g}"`);
  bits.push(`(${where})`);
  const notes: string[] = [];
  if (/\*\*/.test(g)) notes.push("'**' crosses directory boundaries");
  else if (/\*/.test(g)) notes.push("'*' matches anything except '/'");
  if (/\?/.test(g)) notes.push("'?' is one character");
  if (/\[/.test(g)) notes.push("[...] is one character from the set");
  if (r.dirOnly) notes.push("everything inside such a directory is ignored too");
  if (r.negate) notes.push("only works if no parent directory is ignored");
  return `${bits.join(" ")}${notes.length ? `. ${notes.join("; ")}` : ""}.`;
}

const DEFAULT_PROBLEM_LIMIT = 200;

/** Lint: things that are valid but rarely what the author meant. */
export function lintIgnore(text: string, opts: { limit?: number } = {}): Problem[] {
  const { rules, problems } = parseIgnore(text);
  const out: Problem[] = [...problems];
  const seen = new Map<string, number>();
  const lines = text.split("\n").map((l) => l.replace(/\r$/, ""));
  lines.forEach((l, i) => {
    const t = trimTrailing(l);
    if (t === "" || t.startsWith("#")) return;
    const no = i + 1;
    if (/^\s/.test(t))
      out.push({
        line: no,
        level: "warn",
        message: "the pattern starts with a space: leading spaces are part of the name (usually a typo)",
      });
    if (/\s#/.test(t) && !t.startsWith("\\#"))
      out.push({
        line: no,
        level: "warn",
        message: "inline comments are not supported: everything after the pattern, including '# ...', is part of the pattern",
      });
    if (/\\(?![ !#*?[\]\\])/.test(t))
      out.push({
        line: no,
        level: "warn",
        message: "backslash is an escape, not a path separator: use '/' (Windows paths do not work here)",
      });
    if (/^[A-Za-z]:[\\/]/.test(t))
      out.push({ line: no, level: "warn", message: "absolute paths are not supported; use a path relative to the .gitignore" });
    if (/^\.\//.test(t)) out.push({ line: no, level: "warn", message: "a leading './' never matches: write the path without it" });
    if (/[^/*\\]\*\*|\*\*[^/*]/.test(t.replace(/^!/, "")))
      out.push({
        line: no,
        level: "warn",
        message: "'**' only has its special meaning as a whole path component (a/**/b, **/x, x/**); here it acts like a single '*'",
      });
    if (/\[[^\]]*$/.test(t.replace(/\\./g, "")))
      out.push({ line: no, level: "error", message: "unclosed '[': git treats it as a literal bracket" });
    if (t === "*" || t === "/*")
      out.push({
        line: no,
        level: "info",
        message: "ignores everything: add '!' rules for what you want to keep (and '!*/' to look inside directories)",
      });
  });
  for (const r of rules) {
    const key = `${r.negate ? "!" : ""}${r.body}${r.dirOnly ? "/" : ""}${r.anchored && !r.body.includes("/") ? "" : ""}`;
    if (seen.has(key)) out.push({ line: r.line, level: "info", message: `duplicate of line ${seen.get(key)}` });
    else seen.set(key, r.line);
  }
  // A negation below an ignored parent directory never works.
  rules.forEach((r, idx) => {
    if (!r.negate || !r.body.includes("/")) return;
    const parts = r.body.split("/");
    for (let k = 1; k < parts.length; k += 1) {
      const parent = parts.slice(0, k).join("/");
      const hit = rules.slice(0, idx).find((e) => !e.negate && matches(e, parent, true));
      if (hit && !rules.slice(0, idx).some((e) => e.negate && matches(e, parent, true))) {
        out.push({
          line: r.line,
          level: "warn",
          message: `cannot re-include: its parent directory "${parent}" is ignored by line ${hit.line}; ignore the directory's contents ("${parent}/*") instead of the directory itself`,
        });
        break;
      }
    }
  });
  return out.sort((a, b) => a.line - b.line).slice(0, opts.limit ?? DEFAULT_PROBLEM_LIMIT);
}

/** Normalises a .gitignore: LF endings, no trailing spaces, at most one blank line in a row, final newline. Optionally removes duplicates and sorts each block. */
export function formatIgnore(text: string, opts: { dedupe?: boolean; sort?: boolean } = {}): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map(trimTrailing);
  const blocks: string[][] = [[]];
  for (const l of lines) {
    if (l === "") {
      if (blocks[blocks.length - 1].length) blocks.push([]);
    } else blocks[blocks.length - 1].push(l);
  }
  const seen = new Set<string>();
  const result: string[][] = [];
  for (const b of blocks) {
    if (!b.length) continue;
    const head: string[] = [];
    while (b.length && b[0].startsWith("#")) head.push(b.shift() as string);
    let body = b;
    if (opts.dedupe) body = body.filter((l) => (l.startsWith("#") ? true : !seen.has(l) && !!seen.add(l)));
    if (opts.sort) body = [...body].sort((x, y) => x.replace(/^!/, "").localeCompare(y.replace(/^!/, "")) || (x.startsWith("!") ? 1 : -1));
    if (head.length || body.length) result.push([...head, ...body]);
  }
  return `${result.map((b) => b.join("\n")).join("\n\n")}\n`;
}
