/* Renderers shared by the diff tools: file summary lines, numbered unified view, side-by-side view, stat bars, highlighting. */
import { pathOf, renderHunk, type DFile, type DHunk } from "./b-diff";
import { fail } from "./errors";
import { clean } from "./git-common";
import { parseDiff, type DiffParse } from "./b-diff";

export const STATUS_LETTER: Record<string, string> = {
  modified: "M",
  added: "A",
  deleted: "D",
  renamed: "R",
  copied: "C",
  mode: "T",
  binary: "B",
};

/** Parses pasted diff text; fails with a clear message when it contains no file. */
export function readDiff(text: string): DiffParse {
  const t = clean(text);
  if (!t.trim()) fail("emptyInput", { name: "diff" });
  const p = parseDiff(t);
  if (p.files.length === 0) fail("bParse", { what: "git diff", detail: "no file header (diff --git, ---/+++) was found" });
  return p;
}

export const fileLabel = (f: DFile): string =>
  f.status === "renamed" || f.status === "copied" ? `${f.oldPath} -> ${f.newPath}` : pathOf(f);

export const summaryLine = (f: DFile): string =>
  `${STATUS_LETTER[f.status] ?? "M"}  ${fileLabel(f)}${f.binary ? "  (binary)" : `  +${f.added} -${f.deleted}`}`;

export interface Totals {
  files: number;
  added: number;
  deleted: number;
  hunks: number;
  binary: number;
}
export const totalsOf = (files: readonly DFile[]): Totals => ({
  files: files.length,
  added: files.reduce((n, f) => n + f.added, 0),
  deleted: files.reduce((n, f) => n + f.deleted, 0),
  hunks: files.reduce((n, f) => n + f.hunks.length, 0),
  binary: files.filter((f) => f.binary).length,
});

export const totalsLine = (t: Totals): string =>
  `${t.files} file${t.files === 1 ? "" : "s"} changed, ${t.added} insertion${t.added === 1 ? "" : "s"}(+), ${t.deleted} deletion${t.deleted === 1 ? "" : "s"}(-)`;

/** Hunk lines with old and new line numbers in two gutters. */
export function numbered(h: DHunk, width = 4): string[] {
  let o = h.oldStart;
  let n = h.newStart;
  const out: string[] = [renderHunk(h, false)[0]];
  for (const l of h.lines) {
    const po = l.op === "+" ? "" : String(o);
    const pn = l.op === "-" ? "" : String(n);
    out.push(`${po.padStart(width)} ${pn.padStart(width)} ${l.op} ${l.text}`);
    if (l.op !== "+") o += 1;
    if (l.op !== "-") n += 1;
  }
  return out;
}

const cutTo = (s: string, w: number): string => {
  const chars = [...s.replace(/\t/g, "    ")];
  return chars.length > w ? `${chars.slice(0, w - 1).join("")}…` : chars.join("");
};

/** Two columns: old on the left, new on the right; deleted and added lines of one block are paired row by row. */
export function sideBySide(h: DHunk, width: number): string[] {
  const out: string[] = [renderHunk(h, false)[0].replace(/ @@ .*$/, " @@")];
  let o = h.oldStart;
  let n = h.newStart;
  const row = (l?: string, r?: string, mark = " ") => {
    out.push(`${cutTo(l ?? "", width).padEnd(width)} ${mark} ${cutTo(r ?? "", width)}`.trimEnd());
  };
  let i = 0;
  while (i < h.lines.length) {
    const l = h.lines[i];
    if (l.op === " ") {
      row(`${o} ${l.text}`, `${n} ${l.text}`, " ");
      o += 1;
      n += 1;
      i += 1;
      continue;
    }
    const dels: string[] = [];
    const adds: string[] = [];
    while (i < h.lines.length && h.lines[i].op !== " ") {
      if (h.lines[i].op === "-") {
        dels.push(`${o} ${h.lines[i].text}`);
        o += 1;
      } else {
        adds.push(`${n} ${h.lines[i].text}`);
        n += 1;
      }
      i += 1;
    }
    for (let k = 0; k < Math.max(dels.length, adds.length); k += 1)
      row(dels[k], adds[k], dels[k] !== undefined && adds[k] !== undefined ? "|" : dels[k] !== undefined ? "<" : ">");
  }
  return out;
}

export function bar(added: number, deleted: number, max: number, width = 30): string {
  const total = added + deleted;
  if (total === 0) return "";
  const scale = Math.min(1, width / Math.max(max, 1));
  const p = Math.max(added > 0 ? 1 : 0, Math.round(added * scale));
  const m = Math.max(deleted > 0 ? 1 : 0, Math.round(deleted * scale));
  return `${"+".repeat(p)}${"-".repeat(m)}`;
}

export const extOf = (p: string): string => {
  const base = p.split("/").pop() ?? p;
  const i = base.lastIndexOf(".");
  return i > 0 ? base.slice(i).toLowerCase() : base.startsWith(".") ? base.toLowerCase() : "(none)";
};

const LANG: Record<string, string> = {
  ".js": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".ts": "TypeScript",
  ".tsx": "TypeScript",
  ".jsx": "JavaScript",
  ".py": "Python",
  ".java": "Java",
  ".kt": "Kotlin",
  ".go": "Go",
  ".rs": "Rust",
  ".rb": "Ruby",
  ".php": "PHP",
  ".cs": "C#",
  ".c": "C",
  ".h": "C",
  ".cpp": "C++",
  ".hpp": "C++",
  ".swift": "Swift",
  ".sh": "Shell",
  ".ps1": "PowerShell",
  ".sql": "SQL",
  ".html": "HTML",
  ".css": "CSS",
  ".scss": "SCSS",
  ".json": "JSON",
  ".yml": "YAML",
  ".yaml": "YAML",
  ".xml": "XML",
  ".md": "Markdown",
  ".toml": "TOML",
  ".gradle": "Gradle",
  ".dart": "Dart",
  ".vue": "Vue",
  ".tf": "Terraform",
  ".dockerfile": "Dockerfile",
};
export const languageOf = (p: string): string => {
  const base = (p.split("/").pop() ?? p).toLowerCase();
  if (base === "dockerfile") return "Dockerfile";
  if (base === "makefile") return "Makefile";
  return LANG[extOf(p)] ?? "Other";
};

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const TOKEN =
  /(\/\/.*|#.*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(\d+(?:\.\d+)?)\b|\b(function|const|let|var|return|if|else|for|while|class|import|export|from|def|public|private|static|void|int|new|try|catch|throw|async|await|true|false|null|None|self|this)\b/g;

/** One pass highlighter: comments, strings, numbers and common keywords become spans; everything else is only escaped. */
export function highlightCode(line: string): string {
  let out = "";
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    out += esc(line.slice(last, m.index));
    const cls = m[1] !== undefined ? "cmt" : m[2] !== undefined ? "str" : m[3] !== undefined ? "num" : "kw";
    out += `<span class="${cls}">${esc(m[0])}</span>`;
    last = (m.index ?? 0) + m[0].length;
  }
  return out + esc(line.slice(last));
}
export { esc as escapeHtml };
