/* Unified diff, `git diff` and `git format-patch` (mbox) parser and renderer: files, hunks, renames, binary patches, reverse, apply check.
 * Pure functions on text; never reads a repository. */
import { splitLines } from "./b-diffalg";

export type LineOp = " " | "+" | "-";
export interface DLine {
  op: LineOp;
  text: string;
  /** Followed by "\ No newline at end of file". */
  noEol?: boolean;
}
export interface DHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  section: string;
  lines: DLine[];
  /** 1-based line of the `@@` header in the source text. */
  at: number;
  /** Lines actually present, when they differ from the declared counts. */
  actualOld: number;
  actualNew: number;
}
export type FileStatus = "modified" | "added" | "deleted" | "renamed" | "copied" | "mode" | "binary";
export interface DFile {
  /** Header lines exactly as read (diff --git, index, mode, rename lines, ---/+++). */
  header: string[];
  isGit: boolean;
  oldPath: string | null;
  newPath: string | null;
  status: FileStatus;
  oldMode?: string;
  newMode?: string;
  indexFrom?: string;
  indexTo?: string;
  similarity?: number;
  renameFrom?: string;
  renameTo?: string;
  copyFrom?: string;
  copyTo?: string;
  binary: boolean;
  binaryLines: string[];
  hunks: DHunk[];
  added: number;
  deleted: number;
  at: number;
  /** Timestamps written after the paths by plain `diff -u`. */
  oldStamp?: string;
  newStamp?: string;
}
export interface DiffParse {
  files: DFile[];
  preamble: string[];
  trailer: string[];
  errors: { line: number; message: string }[];
}

export const pathOf = (f: DFile): string => f.newPath ?? f.oldPath ?? "(unknown)";

function unquote(p: string): string {
  const t = p.trim();
  if (t.startsWith('"') && t.endsWith('"') && t.length >= 2) {
    const bytes: number[] = [];
    const enc = new TextEncoder();
    const body = t.slice(1, -1);
    for (let i = 0; i < body.length; i += 1) {
      const ch = body[i];
      if (ch === "\\" && i + 1 < body.length) {
        const n = body[i + 1];
        const oct = /^[0-7]{3}/.exec(body.slice(i + 1));
        if (oct) {
          bytes.push(parseInt(oct[0], 8));
          i += 3;
        } else {
          const map: Record<string, number> = { n: 10, t: 9, r: 13, '"': 34, "\\": 92, a: 7, b: 8, f: 12, v: 11 };
          bytes.push(map[n] ?? n.charCodeAt(0));
          i += 1;
        }
      } else bytes.push(...enc.encode(ch));
    }
    return new TextDecoder().decode(Uint8Array.from(bytes));
  }
  return t;
}

function stripPrefix(p: string): string {
  return p.replace(/^[a-z]\//, "");
}

/** `diff --git a/x b/y` -> [x, y]; handles paths with spaces when both sides are identical. */
function splitGitHeader(rest: string): [string, string] {
  const t = rest.trim();
  if (t.startsWith('"')) {
    const m = /^("(?:[^"\\]|\\.)*")\s+(.*)$/.exec(t);
    if (m) return [stripPrefix(unquote(m[1])), stripPrefix(unquote(m[2]))];
  }
  for (let i = 0; i < t.length; i += 1) {
    if (t[i] !== " ") continue;
    const l = t.slice(0, i);
    const r = t.slice(i + 1);
    if (/^[a-z]\//.test(l) && /^[a-z]\//.test(r) && l.slice(2) === r.slice(2)) return [l.slice(2), r.slice(2)];
  }
  const sp = t.indexOf(" b/");
  return sp > 0
    ? [stripPrefix(unquote(t.slice(0, sp))), stripPrefix(unquote(t.slice(sp + 1)))]
    : [stripPrefix(unquote(t)), stripPrefix(unquote(t))];
}

function pathFromMarker(rest: string): { path: string | null; stamp?: string } {
  let p = rest;
  let stamp: string | undefined;
  const tab = p.indexOf("\t");
  if (tab >= 0) {
    stamp = p.slice(tab + 1).trim();
    p = p.slice(0, tab);
  }
  p = unquote(p);
  if (p === "/dev/null") return { path: null, stamp };
  return { path: stripPrefix(p), stamp };
}

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/;
const isFileMarker = (lines: readonly string[], i: number): boolean =>
  lines[i]?.startsWith("--- ") === true && lines[i + 1]?.startsWith("+++ ") === true;

function newFile(at: number): DFile {
  return {
    header: [],
    isGit: false,
    oldPath: null,
    newPath: null,
    status: "modified",
    binary: false,
    binaryLines: [],
    hunks: [],
    added: 0,
    deleted: 0,
    at,
  };
}

export function parseDiff(text: string): DiffParse {
  const lines = text.split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  const files: DFile[] = [];
  const preamble: string[] = [];
  const errors: { line: number; message: string }[] = [];
  let cur: DFile | null = null;
  let i = 0;
  const finish = () => {
    if (!cur) return;
    cur.added = cur.hunks.reduce((n, h) => n + h.lines.filter((l) => l.op === "+").length, 0);
    cur.deleted = cur.hunks.reduce((n, h) => n + h.lines.filter((l) => l.op === "-").length, 0);
    cur.status = statusOf(cur);
    files.push(cur);
    cur = null;
  };
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("diff --git ")) {
      finish();
      cur = newFile(i + 1);
      cur.isGit = true;
      cur.header.push(line);
      const [a, b] = splitGitHeader(line.slice(11));
      cur.oldPath = a;
      cur.newPath = b;
      i += 1;
      continue;
    }
    if (cur && cur.isGit && cur.hunks.length === 0 && !cur.binary) {
      const m =
        /^(old mode|new mode|deleted file mode|new file mode|similarity index|dissimilarity index|rename from|rename to|copy from|copy to|index) ?(.*)$/.exec(
          line,
        );
      if (m) {
        cur.header.push(line);
        const v = m[2];
        switch (m[1]) {
          case "old mode":
            cur.oldMode = v;
            break;
          case "new mode":
            cur.newMode = v;
            break;
          case "deleted file mode":
            cur.oldMode = v;
            cur.newPath = null;
            break;
          case "new file mode":
            cur.newMode = v;
            cur.oldPath = null;
            break;
          case "similarity index":
            cur.similarity = parseInt(v, 10);
            break;
          case "rename from":
            cur.renameFrom = unquote(v);
            cur.oldPath = cur.renameFrom;
            break;
          case "rename to":
            cur.renameTo = unquote(v);
            cur.newPath = cur.renameTo;
            break;
          case "copy from":
            cur.copyFrom = unquote(v);
            cur.oldPath = cur.copyFrom;
            break;
          case "copy to":
            cur.copyTo = unquote(v);
            cur.newPath = cur.copyTo;
            break;
          case "index": {
            const ix = /^([0-9a-f]+)\.\.([0-9a-f]+)(?: (\d+))?$/.exec(v);
            if (ix) {
              cur.indexFrom = ix[1];
              cur.indexTo = ix[2];
              if (ix[3]) {
                cur.oldMode = ix[3];
                cur.newMode = ix[3];
              }
            }
            break;
          }
          default:
        }
        i += 1;
        continue;
      }
      if (/^Binary files .* differ$/.test(line)) {
        cur.binary = true;
        cur.header.push(line);
        i += 1;
        continue;
      }
      if (line === "GIT binary patch") {
        cur.binary = true;
        cur.binaryLines.push(line);
        i += 1;
        while (i < lines.length && !lines[i].startsWith("diff --git ")) {
          if (/^(literal|delta) \d+$/.test(lines[i]) || /^[A-Za-z]/.test(lines[i]) || lines[i] === "") cur.binaryLines.push(lines[i]);
          else break;
          i += 1;
        }
        continue;
      }
    }
    if (isFileMarker(lines, i) && (!cur || cur.hunks.length === 0 || !cur.isGit || true)) {
      if (!cur || (cur.hunks.length > 0 && !cur.isGit) || (cur.hunks.length > 0 && cur.isGit)) {
        finish();
        cur = newFile(i + 1);
      }
      const o = pathFromMarker(line.slice(4));
      const n = pathFromMarker(lines[i + 1].slice(4));
      cur.header.push(line, lines[i + 1]);
      cur.oldStamp = o.stamp;
      cur.newStamp = n.stamp;
      if (!cur.isGit) {
        cur.oldPath = o.path;
        cur.newPath = n.path;
      } else {
        if (o.path === null) cur.oldPath = null;
        if (n.path === null) cur.newPath = null;
      }
      i += 2;
      continue;
    }
    const hm = HUNK.exec(line);
    if (hm && cur) {
      const h: DHunk = {
        oldStart: Number(hm[1]),
        oldLines: hm[2] === undefined ? 1 : Number(hm[2]),
        newStart: Number(hm[3]),
        newLines: hm[4] === undefined ? 1 : Number(hm[4]),
        section: hm[5],
        lines: [],
        at: i + 1,
        actualOld: 0,
        actualNew: 0,
      };
      i += 1;
      let remOld = h.oldLines;
      let remNew = h.newLines;
      for (; i < lines.length; i += 1) {
        const l = lines[i];
        if (l.startsWith("\\")) {
          const last = h.lines[h.lines.length - 1];
          if (last) last.noEol = true;
          continue;
        }
        const exhausted = remOld <= 0 && remNew <= 0;
        const op = l[0];
        const looksLine = op === " " || op === "+" || op === "-" || (l === "" && !exhausted);
        if (!looksLine) break;
        if (exhausted) {
          // Extra lines beyond the declared counts: keep them only when they cannot be the next file header or a mail signature.
          if (l.startsWith("--- ") || l === "-- " || l === "--" || l.startsWith("+++ ")) break;
        }
        const o = (l === "" ? " " : op) as LineOp;
        const t = l === "" ? "" : l.slice(1);
        h.lines.push({ op: o, text: t });
        if (o !== "+") {
          remOld -= 1;
          h.actualOld += 1;
        }
        if (o !== "-") {
          remNew -= 1;
          h.actualNew += 1;
        }
      }
      if (h.actualOld !== h.oldLines || h.actualNew !== h.newLines)
        errors.push({ line: h.at, message: `hunk header says -${h.oldLines} +${h.newLines} but contains -${h.actualOld} +${h.actualNew}` });
      cur.hunks.push(h);
      continue;
    }
    if (!cur) preamble.push(line);
    else if (/^(Index: |={20,}$|diff -)/.test(line) && cur.hunks.length === 0 && !cur.isGit) cur.header.push(line);
    else if (cur.hunks.length > 0 || cur.isGit) {
      // text after the last hunk (mail signature, next message)
      finish();
      preamble.push(line);
      i += 1;
      while (i < lines.length && !lines[i].startsWith("diff --git ") && !isFileMarker(lines, i)) {
        preamble.push(lines[i]);
        i += 1;
      }
      continue;
    } else preamble.push(line);
    i += 1;
  }
  finish();
  // trailer: unattached lines after the last file
  const trailer = files.length > 0 ? preamble.splice(preamble.length) : [];
  return { files, preamble, trailer, errors };
}

function statusOf(f: DFile): FileStatus {
  if (
    f.renameFrom !== undefined ||
    (f.oldPath && f.newPath && f.oldPath !== f.newPath && f.similarity !== undefined && f.copyFrom === undefined)
  )
    return "renamed";
  if (f.copyFrom !== undefined) return "copied";
  if (f.binary) return "binary";
  if (f.oldPath === null && f.newPath !== null) return "added";
  if (f.newPath === null && f.oldPath !== null) return "deleted";
  if (f.hunks.length === 0 && f.oldMode && f.newMode && f.oldMode !== f.newMode) return "mode";
  return "modified";
}

// ------------------------------------------------------------------------------------------------- render
const ab = (p: string | null, pre: string): string => (p === null ? "/dev/null" : /\s/.test(p) ? `${pre}/${p}\t` : `${pre}/${p}`);

export function renderHunk(h: DHunk, recount: boolean): string[] {
  const oldN = recount ? h.lines.filter((l) => l.op !== "+").length : h.oldLines;
  const newN = recount ? h.lines.filter((l) => l.op !== "-").length : h.newLines;
  const r = (s: number, n: number) => (n === 1 ? `${s}` : `${s},${n}`);
  const out = [`@@ -${r(h.oldStart, oldN)} +${r(h.newStart, newN)} @@${h.section ? ` ${h.section}` : ""}`];
  for (const l of h.lines) {
    out.push(`${l.op}${l.text}`);
    if (l.noEol) out.push("\\ No newline at end of file");
  }
  return out;
}

export function renderFile(f: DFile, recount = true, keepHeader = true): string[] {
  const out: string[] = [];
  if (keepHeader && f.header.length > 0) {
    // Header lines are kept verbatim; the ---/+++ pair is regenerated only when hunks exist and were missing.
    out.push(...f.header);
  } else if (f.isGit) {
    out.push(`diff --git a/${f.oldPath ?? f.newPath} b/${f.newPath ?? f.oldPath}`);
    if (f.status === "added" && f.newMode) out.push(`new file mode ${f.newMode}`);
    if (f.status === "deleted" && f.oldMode) out.push(`deleted file mode ${f.oldMode}`);
    if (f.indexFrom && f.indexTo)
      out.push(`index ${f.indexFrom}..${f.indexTo}${f.oldMode && f.status === "modified" ? ` ${f.oldMode}` : ""}`);
    if (f.hunks.length > 0) out.push(`--- ${ab(f.oldPath, "a")}`, `+++ ${ab(f.newPath, "b")}`);
  } else out.push(`--- ${ab(f.oldPath, "a")}`, `+++ ${ab(f.newPath, "b")}`);
  if (f.binaryLines.length > 0) out.push(...f.binaryLines);
  for (const h of f.hunks) out.push(...renderHunk(h, recount));
  return out;
}

export const renderDiff = (files: readonly DFile[], recount = true, keepHeader = true): string =>
  files.flatMap((f) => renderFile(f, recount, keepHeader)).join("\n");

// ------------------------------------------------------------------------------------------------- reverse
const swapHash = (s: string | undefined, t: string | undefined): [string | undefined, string | undefined] => [t, s];

/** Inside every run of changed lines, deletions come before additions (the order git prints). */
export function deletionsFirst(lines: DLine[]): DLine[] {
  const out: DLine[] = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].op === " ") {
      out.push(lines[i]);
      i += 1;
      continue;
    }
    const dels: DLine[] = [];
    const adds: DLine[] = [];
    while (i < lines.length && lines[i].op !== " ") {
      (lines[i].op === "-" ? dels : adds).push(lines[i]);
      i += 1;
    }
    out.push(...dels, ...adds);
  }
  return out;
}

/** The patch that undoes `f` (what `git apply -R` applies). */
export function reverseFile(f: DFile): DFile {
  const r: DFile = {
    ...f,
    header: [],
    oldPath: f.newPath,
    newPath: f.oldPath,
    oldMode: f.newMode,
    newMode: f.oldMode,
    renameFrom: f.renameTo,
    renameTo: f.renameFrom,
    copyFrom: f.copyTo,
    copyTo: f.copyFrom,
    hunks: f.hunks.map((h) => ({
      ...h,
      oldStart: h.newStart,
      oldLines: h.newLines,
      newStart: h.oldStart,
      newLines: h.oldLines,
      lines: deletionsFirst(h.lines.map((l) => ({ ...l, op: (l.op === "+" ? "-" : l.op === "-" ? "+" : " ") as LineOp }))),
      actualOld: h.actualNew,
      actualNew: h.actualOld,
    })),
    added: f.deleted,
    deleted: f.added,
    status: f.status === "added" ? "deleted" : f.status === "deleted" ? "added" : f.status,
  };
  [r.indexFrom, r.indexTo] = swapHash(f.indexFrom, f.indexTo);
  // Reversing a full-file add/delete: the empty side moves to the other end.
  if (f.status === "added") r.newPath = null;
  if (f.status === "deleted") r.oldPath = null;
  if (f.status === "added") {
    r.oldPath = f.newPath;
    r.oldMode = f.newMode;
    r.newMode = undefined;
  }
  if (f.status === "deleted") {
    r.newPath = f.oldPath;
    r.newMode = f.oldMode;
    r.oldMode = undefined;
  }
  const hdr: string[] = [];
  if (f.isGit) {
    hdr.push(`diff --git a/${r.status === "added" ? r.newPath : (r.oldPath ?? r.newPath)} b/${r.newPath ?? r.oldPath}`);
    if (r.status === "added" && r.newMode) hdr.push(`new file mode ${r.newMode}`);
    if (r.status === "deleted" && r.oldMode) hdr.push(`deleted file mode ${r.oldMode}`);
    if (f.status === "modified" && f.oldMode && f.newMode && f.oldMode !== f.newMode)
      hdr.push(`old mode ${f.newMode}`, `new mode ${f.oldMode}`);
    if (r.status === "renamed" && r.renameFrom !== undefined) {
      if (r.similarity !== undefined) hdr.push(`similarity index ${r.similarity}%`);
      hdr.push(`rename from ${r.renameFrom}`, `rename to ${r.renameTo}`);
    }
    if (r.indexFrom && r.indexTo)
      hdr.push(
        `index ${r.indexFrom}..${r.indexTo}${r.status === "modified" && f.oldMode && f.newMode === f.oldMode ? ` ${f.oldMode}` : ""}`,
      );
    if (f.binary) hdr.push(...f.header.filter((l) => l.startsWith("Binary files ")));
    if (r.hunks.length > 0)
      hdr.push(
        `--- ${ab(r.status === "added" ? null : (r.oldPath ?? null), "a")}`,
        `+++ ${ab(r.status === "deleted" ? null : (r.newPath ?? null), "b")}`,
      );
  } else {
    hdr.push(`--- ${ab(r.status === "added" ? null : r.oldPath, "a")}`, `+++ ${ab(r.status === "deleted" ? null : r.newPath, "b")}`);
  }
  r.header = hdr;
  return r;
}

// ------------------------------------------------------------------------------------------------- stats
export interface FileStats {
  path: string;
  status: FileStatus;
  added: number;
  deleted: number;
  binary: boolean;
  hunks: number;
}
export const statsOf = (files: readonly DFile[]): FileStats[] =>
  files.map((f) => ({ path: pathOf(f), status: f.status, added: f.added, deleted: f.deleted, binary: f.binary, hunks: f.hunks.length }));

// ------------------------------------------------------------------------------------------------- apply check
export interface HunkCheck {
  hunk: number;
  ok: boolean;
  /** Line offset from where the header said the hunk starts. */
  offset: number;
  message: string;
}

const same = (a: string, b: string, ignoreWs: boolean): boolean =>
  ignoreWs ? a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim() : a === b;

/** Checks whether the hunks of one file apply to `content` with zero fuzz (git apply semantics: exact context, nearest offset). */
export function checkApply(f: DFile, content: string | null, reverse = false, ignoreWs = false): { hunks: HunkCheck[]; result?: string } {
  const src = content === null ? { lines: [] as string[], eol: true } : splitLines(content);
  let lines = [...src.lines];
  const checks: HunkCheck[] = [];
  let shift = 0;
  const hunks = reverse ? reverseFile(f).hunks : f.hunks;
  let failed = false;
  hunks.forEach((h, idx) => {
    const expect = h.lines.filter((l) => l.op !== "+").map((l) => l.text);
    const replace = h.lines.filter((l) => l.op !== "-").map((l) => l.text);
    const want = Math.max(0, h.oldStart - 1 + shift + (h.oldLines === 0 ? 1 : 0));
    const lead = h.lines.findIndex((l) => l.op !== " ");
    const trail = [...h.lines].reverse().findIndex((l) => l.op !== " ");
    const fits = (at: number): boolean => {
      if (at < 0 || at + expect.length > lines.length) return false;
      for (let k = 0; k < expect.length; k += 1) if (!same(lines[at + k], expect[k], ignoreWs)) return false;
      if (h.oldStart <= 1 && lead >= 0 && lead < trail && at !== 0) return false;
      if (lead > trail && trail >= 0 && at + expect.length !== lines.length && h.oldStart + h.oldLines - 1 >= src.lines.length)
        return false;
      return true;
    };
    let found = -1;
    for (let d = 0; d <= lines.length + 1 && found < 0; d += 1) {
      if (fits(want - d)) found = want - d;
      else if (d > 0 && fits(want + d)) found = want + d;
    }
    if (found < 0) {
      failed = true;
      const at = Math.min(Math.max(want, 0), Math.max(lines.length - 1, 0));
      checks.push({
        hunk: idx + 1,
        ok: false,
        offset: 0,
        message:
          expect.length === 0
            ? "nothing to match"
            : `context does not match near line ${at + 1}: expected "${expect[0]?.slice(0, 40)}" but file has "${(lines[at] ?? "<end of file>").slice(0, 40)}"`,
      });
      return;
    }
    const offset = found - want;
    checks.push({
      hunk: idx + 1,
      ok: true,
      offset,
      message: offset === 0 ? "applies cleanly" : `applies with offset ${offset > 0 ? "+" : ""}${offset} lines`,
    });
    lines = [...lines.slice(0, found), ...replace, ...lines.slice(found + expect.length)];
    shift += found - want + replace.length - expect.length;
  });
  if (failed) return { hunks: checks };
  const eol = hunks.some((h) => h.lines.some((l) => l.noEol && l.op !== "-")) ? false : src.eol;
  return { hunks: checks, result: lines.length === 0 ? "" : lines.join("\n") + (eol ? "\n" : "") };
}

// ------------------------------------------------------------------------------------------------- patch id
/** A stable id of the change: path and changed lines without line numbers or index hashes (like git patch-id --stable, simplified). */
export function patchSignature(files: readonly DFile[]): string[] {
  return files.flatMap((f) => [
    `file ${f.oldPath ?? "/dev/null"} ${f.newPath ?? "/dev/null"}`,
    ...f.hunks.flatMap((h) => h.lines.filter((l) => l.op !== " ").map((l) => `${l.op}${l.text.replace(/\s+/g, "")}`)),
  ]);
}

// ------------------------------------------------------------------------------------------------- mbox (format-patch)
export interface MailPatch {
  from: string;
  date: string;
  subject: string;
  /** Subject without the [PATCH n/m] prefix. */
  title: string;
  prefix: string;
  commitId: string;
  message: string;
  stat: string[];
  diff: string;
  signature: string;
  headers: [string, string][];
}

function decodeWords(s: string): string {
  return s.replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_m, _cs: string, enc: string, data: string) => {
    try {
      if (enc.toLowerCase() === "b") return new TextDecoder().decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
      const bytes: number[] = [];
      const d = data.replace(/_/g, " ");
      for (let i = 0; i < d.length; i += 1) {
        if (d[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(d.slice(i + 1, i + 3))) {
          bytes.push(parseInt(d.slice(i + 1, i + 3), 16));
          i += 2;
        } else bytes.push(d.charCodeAt(i));
      }
      return new TextDecoder().decode(Uint8Array.from(bytes));
    } catch {
      return data;
    }
  });
}

export function isMbox(text: string): boolean {
  return (
    /^From [0-9a-f]{7,40} /m.test(text) ||
    (/^(From|Subject): /m.test(text.split(/\r?\n\r?\n/)[0] ?? "") && /^Subject: .*\[PATCH/m.test(text))
  );
}

export function parseMbox(text: string): MailPatch[] {
  const lines = text.split(/\r?\n/);
  const starts: number[] = [];
  lines.forEach((l, i) => {
    if (/^From [0-9a-f]{7,40} /.test(l)) starts.push(i);
  });
  if (starts.length === 0) starts.push(0);
  return starts.map((s, k) => {
    const chunk = lines.slice(s, k + 1 < starts.length ? starts[k + 1] : lines.length);
    const m = /^From ([0-9a-f]{7,40}) /.exec(chunk[0] ?? "");
    let i = m ? 1 : 0;
    const headers: [string, string][] = [];
    for (; i < chunk.length && chunk[i] !== ""; i += 1) {
      if (/^[ \t]/.test(chunk[i]) && headers.length > 0) headers[headers.length - 1][1] += ` ${chunk[i].trim()}`;
      else {
        const hm = /^([A-Za-z-]+):\s?(.*)$/.exec(chunk[i]);
        if (hm) headers.push([hm[1], hm[2]]);
      }
    }
    const h = (n: string) => decodeWords(headers.find(([x]) => x.toLowerCase() === n)?.[1] ?? "");
    const body = chunk.slice(i + 1);
    let cut = body.findIndex((l) => l === "---");
    const dIdx = body.findIndex((l) => l.startsWith("diff --git ") || isFileMarker(body, body.indexOf(l)));
    if (cut < 0) cut = dIdx;
    const message = (cut < 0 ? body : body.slice(0, cut)).join("\n").replace(/\n+$/, "");
    const rest = cut < 0 ? [] : body.slice(cut + 1);
    const firstDiff = rest.findIndex((l, j) => l.startsWith("diff --git ") || isFileMarker(rest, j));
    const stat = (firstDiff < 0 ? rest : rest.slice(0, firstDiff)).filter((l) => l.trim() !== "");
    let diffLines = firstDiff < 0 ? [] : rest.slice(firstDiff);
    let sig = "";
    const sigAt = diffLines.lastIndexOf("-- ");
    if (sigAt >= 0) {
      sig = diffLines.slice(sigAt).join("\n").replace(/\n+$/, "");
      diffLines = diffLines.slice(0, sigAt);
    }
    const subject = h("subject").replace(/\s+/g, " ").trim();
    const sm = /^\[([^\]]*)\]\s*(.*)$/.exec(subject);
    return {
      from: h("from"),
      date: h("date"),
      subject,
      title: sm ? sm[2] : subject,
      prefix: sm ? sm[1] : "",
      commitId: m?.[1] ?? "",
      message,
      stat,
      diff: diffLines.join("\n"),
      signature: sig,
      headers,
    };
  });
}

/** Whitespace problems `git diff --check` reports on added lines: trailing whitespace, space before tab, conflict markers. */
export function whitespaceErrors(files: readonly DFile[]): { path: string; line: number; message: string }[] {
  const out: { path: string; line: number; message: string }[] = [];
  for (const f of files)
    for (const h of f.hunks) {
      let n = h.newStart - 1;
      for (const l of h.lines) {
        if (l.op === "-") continue;
        n += 1;
        if (l.op !== "+") continue;
        if (/[ \t]+$/.test(l.text)) out.push({ path: pathOf(f), line: n, message: "trailing whitespace" });
        else if (/^ +\t/.test(l.text)) out.push({ path: pathOf(f), line: n, message: "space before tab in indent" });
        if (/^(<{7}|={7}|>{7})( |$)/.test(l.text)) out.push({ path: pathOf(f), line: n, message: "leftover conflict marker" });
        if (l.text.endsWith("\r")) out.push({ path: pathOf(f), line: n, message: "CR at end of line" });
      }
    }
  return out;
}
