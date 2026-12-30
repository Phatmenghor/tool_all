/* .gitattributes parser, evaluator and linter (agent B). Pattern matching shares the gitignore glob engine. */
import { compileGlob, matchTokens, type Problem, type Tok } from "./b-ignore";

export type AttrState = { kind: "set" } | { kind: "unset" } | { kind: "unspecified" } | { kind: "value"; value: string };

export interface AttrLine {
  line: number;
  pattern: string;
  macro: boolean;
  anchored: boolean;
  tokens: Tok[];
  attrs: [string, AttrState][];
}

const MACRO_BINARY: [string, AttrState][] = [
  ["diff", { kind: "unset" }],
  ["merge", { kind: "unset" }],
  ["text", { kind: "unset" }],
];

export function parseAttrToken(t: string): [string, AttrState] {
  if (t.startsWith("-")) return [t.slice(1), { kind: "unset" }];
  if (t.startsWith("!")) return [t.slice(1), { kind: "unspecified" }];
  const eq = t.indexOf("=");
  if (eq > 0) return [t.slice(0, eq), { kind: "value", value: t.slice(eq + 1) }];
  return [t, { kind: "set" }];
}

export function parseAttributes(text: string): { lines: AttrLine[]; problems: Problem[] } {
  const lines: AttrLine[] = [];
  const problems: Problem[] = [];
  text.split("\n").forEach((rawLine, idx) => {
    const no = idx + 1;
    const raw = rawLine.replace(/\r$/, "").trim();
    if (!raw || raw.startsWith("#")) return;
    const parts = raw.split(/\s+/);
    const [first, ...rest] = parts;
    const macro = first.startsWith("[attr]");
    let pattern = macro ? first.slice(6) : first;
    if (pattern.startsWith('"'))
      problems.push({ line: no, level: "warn", message: "quoted patterns are only supported for C-style escapes; check the path" });
    if (pattern.startsWith("!"))
      problems.push({ line: no, level: "error", message: "negative patterns are not allowed in .gitattributes (git ignores the line)" });
    if (pattern.endsWith("/"))
      problems.push({
        line: no,
        level: "error",
        message: "directory patterns (trailing /) are not supported in .gitattributes: use dir/** to match everything inside",
      });
    if (!rest.length) problems.push({ line: no, level: "warn", message: "the pattern has no attributes" });
    const anchored = pattern.includes("/");
    pattern = pattern.replace(/^\//, "");
    let tokens: Tok[] = [];
    try {
      tokens = compileGlob(pattern);
    } catch {
      problems.push({ line: no, level: "error", message: "pattern too complex" });
    }
    const attrs: [string, AttrState][] = [];
    for (const tk of rest) {
      const [name, st] = parseAttrToken(tk);
      if (!/^[A-Za-z0-9_.][A-Za-z0-9_.-]*$/.test(name) && !macro)
        problems.push({ line: no, level: "error", message: `invalid attribute name "${name}"` });
      if (name === "eol" && st.kind === "value" && !["lf", "crlf"].includes(st.value))
        problems.push({ line: no, level: "error", message: `eol must be lf or crlf, not "${st.value}"` });
      if (name === "text" && st.kind === "value" && st.value !== "auto")
        problems.push({ line: no, level: "error", message: `text accepts auto, not "${st.value}"` });
      if (name === "crlf") problems.push({ line: no, level: "warn", message: "the crlf attribute is obsolete: use text / eol" });
      if (name === "filter" && st.kind === "value" && st.value === "lfs")
        problems.push({ line: no, level: "info", message: "filter=lfs needs git-lfs installed (git lfs install)" });
      attrs.push([name, st]);
    }
    const names = attrs.map(([n]) => n);
    if (names.includes("binary") && names.includes("text"))
      problems.push({ line: no, level: "warn", message: "binary already means -text; combining it with text is contradictory" });
    if (new Set(names).size !== names.length)
      problems.push({ line: no, level: "warn", message: "the same attribute appears twice on this line" });
    lines.push({ line: no, pattern, macro, anchored, tokens, attrs });
  });
  return { lines, problems };
}

const matchesPath = (l: AttrLine, path: string): boolean =>
  matchTokens(l.tokens, l.anchored ? path : path.slice(path.lastIndexOf("/") + 1));

/** Attributes of a path: later lines override earlier ones; the binary macro is expanded. */
export function evalAttributes(lines: readonly AttrLine[], path: string): Map<string, { state: AttrState; line: number }> {
  const res = new Map<string, { state: AttrState; line: number }>();
  const p = path.replace(/\\/g, "/").replace(/^\.?\//, "");
  for (const l of lines) {
    if (l.macro || !matchesPath(l, p)) continue;
    for (const [name, st] of l.attrs) {
      if (name === "binary" && st.kind === "set") for (const [n, s] of MACRO_BINARY) res.set(n, { state: s, line: l.line });
      if (st.kind === "unspecified") res.delete(name);
      else res.set(name, { state: st, line: l.line });
    }
  }
  return res;
}

export const showState = (s: AttrState): string =>
  s.kind === "set" ? "set" : s.kind === "unset" ? "unset" : s.kind === "unspecified" ? "unspecified" : s.value;
