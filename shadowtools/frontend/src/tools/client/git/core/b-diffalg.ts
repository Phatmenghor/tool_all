/* Line diff (Myers), unified hunks, word diff and a diff3-style three-way text merge with git's conflict marker format.
 * Pure functions on string arrays; used by the simulator, the diff tools and the merge tools. */

export type Op = " " | "-" | "+";
export interface Edit {
  op: Op;
  /** Index in the old list (for " " and "-"), otherwise -1. */
  a: number;
  /** Index in the new list (for " " and "+"), otherwise -1. */
  b: number;
}

const MAX_D = 2500;

/** Splits text into lines. `eol` tells whether the text ended with a newline (so the last line is complete). */
export function splitLines(text: string): { lines: string[]; eol: boolean } {
  if (text === "") return { lines: [], eol: true };
  const eol = text.endsWith("\n");
  const body = eol ? text.slice(0, -1) : text;
  return { lines: body.split("\n"), eol };
}
export const joinLines = (lines: readonly string[], eol = true): string => (lines.length === 0 ? "" : lines.join("\n") + (eol ? "\n" : ""));

/** Shortest edit script between two line lists. Falls back to a coarse (prefix/suffix + replace) script for huge differences. */
export function diffLines(a: readonly string[], b: readonly string[]): Edit[] {
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre += 1;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf += 1;
  const mid = myers(a.slice(pre, a.length - suf), b.slice(pre, b.length - suf));
  const out: Edit[] = [];
  for (let i = 0; i < pre; i += 1) out.push({ op: " ", a: i, b: i });
  for (const e of mid) out.push({ op: e.op, a: e.a < 0 ? -1 : e.a + pre, b: e.b < 0 ? -1 : e.b + pre });
  for (let i = 0; i < suf; i += 1) out.push({ op: " ", a: a.length - suf + i, b: b.length - suf + i });
  return out;
}

function myers(a: readonly string[], b: readonly string[]): Edit[] {
  const n = a.length;
  const m = b.length;
  if (n === 0 && m === 0) return [];
  if (n === 0) return b.map((_, j) => ({ op: "+", a: -1, b: j }));
  if (m === 0) return a.map((_, i) => ({ op: "-", a: i, b: -1 }));
  const ids = new Map<string, number>();
  const id = (s: string): number => {
    let v = ids.get(s);
    if (v === undefined) {
      v = ids.size;
      ids.set(s, v);
    }
    return v;
  };
  const A = a.map(id);
  const B = b.map(id);
  const max = Math.min(n + m, MAX_D);
  const off = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let found = -1;
  for (let d = 0; d <= max && found < 0; d += 1) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x: number;
      if (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) x = v[off + k + 1];
      else x = v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && A[x] === B[y]) {
        x += 1;
        y += 1;
      }
      v[off + k] = x;
      if (x >= n && y >= m) {
        found = d;
        break;
      }
    }
  }
  if (found < 0) return [...a.map((_, i): Edit => ({ op: "-", a: i, b: -1 })), ...b.map((_, j): Edit => ({ op: "+", a: -1, b: j }))];
  const rev: Edit[] = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d -= 1) {
    const tv = trace[d];
    const at = (k: number): number => tv[k + d + 1];
    const k = x - y;
    const up = k === -d || (k !== d && at(k - 1) < at(k + 1));
    const pk = up ? k + 1 : k - 1;
    const px = at(pk);
    const midX = up ? px : px + 1;
    const midY = midX - k;
    while (x > midX && y > midY) {
      x -= 1;
      y -= 1;
      rev.push({ op: " ", a: x, b: y });
    }
    if (up) {
      y -= 1;
      rev.push({ op: "+", a: -1, b: y });
    } else {
      x -= 1;
      rev.push({ op: "-", a: x, b: -1 });
    }
  }
  while (x > 0 && y > 0) {
    x -= 1;
    y -= 1;
    rev.push({ op: " ", a: x, b: y });
  }
  const fwd = rev.reverse();
  return normalizeBlocks(fwd);
}

/** Inside every run of changes put deletions before insertions (the order git prints). */
function normalizeBlocks(edits: Edit[]): Edit[] {
  const out: Edit[] = [];
  let i = 0;
  while (i < edits.length) {
    if (edits[i].op === " ") {
      out.push(edits[i]);
      i += 1;
      continue;
    }
    const dels: Edit[] = [];
    const adds: Edit[] = [];
    while (i < edits.length && edits[i].op !== " ") {
      (edits[i].op === "-" ? dels : adds).push(edits[i]);
      i += 1;
    }
    out.push(...dels, ...adds);
  }
  return out;
}

export interface Hunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: { op: Op; text: string }[];
}

/** Groups an edit script into unified-diff hunks with `context` lines (git's default is 3). */
export function toHunks(a: readonly string[], b: readonly string[], edits: readonly Edit[], context = 3): Hunk[] {
  const hunks: Hunk[] = [];
  const changed = edits.map((e) => e.op !== " ");
  let i = 0;
  while (i < edits.length) {
    if (!changed[i]) {
      i += 1;
      continue;
    }
    const start = Math.max(0, i - context);
    let end = i;
    let lastChange = i;
    while (end < edits.length) {
      if (changed[end]) lastChange = end;
      else if (end - lastChange > context * 2) break;
      end += 1;
    }
    const stop = Math.min(edits.length, lastChange + context + 1);
    const slice = edits.slice(start, stop);
    const lines = slice.map((e) => ({ op: e.op, text: e.op === "+" ? b[e.b] : a[e.a] }));
    const firstOld = slice.find((e) => e.a >= 0);
    const firstNew = slice.find((e) => e.b >= 0);
    const oldLines = slice.filter((e) => e.op !== "+").length;
    const newLines = slice.filter((e) => e.op !== "-").length;
    // Start numbers: git prints the line before an empty range (0 when the file side is empty at the top).
    const oldStart = firstOld ? firstOld.a + 1 : prevIndex(edits, start, "a") + (oldLines === 0 ? 0 : 1);
    const newStart = firstNew ? firstNew.b + 1 : prevIndex(edits, start, "b") + (newLines === 0 ? 0 : 1);
    hunks.push({ oldStart, oldLines, newStart, newLines, lines });
    i = stop;
  }
  return hunks;
}

function prevIndex(edits: readonly Edit[], start: number, side: "a" | "b"): number {
  for (let i = start - 1; i >= 0; i -= 1) if (edits[i][side] >= 0) return edits[i][side] + 1;
  return 0;
}

export const hunkHeader = (h: Hunk): string => {
  const r = (s: number, n: number) => (n === 1 ? `${s}` : `${s},${n}`);
  return `@@ -${r(h.oldStart, h.oldLines)} +${r(h.newStart, h.newLines)} @@`;
};

/** Unified diff body (hunks only) of two texts, with the "\ No newline at end of file" marker. */
export function unifiedBody(oldText: string, newText: string, context = 3): { text: string; added: number; deleted: number } {
  const A = splitLines(oldText);
  const B = splitLines(newText);
  const edits = diffLines(A.lines, B.lines);
  const hunks = toHunks(A.lines, B.lines, edits, context);
  let added = 0;
  let deleted = 0;
  const parts: string[] = [];
  for (const h of hunks) {
    parts.push(hunkHeader(h));
    for (const l of h.lines) {
      if (l.op === "+") added += 1;
      if (l.op === "-") deleted += 1;
      parts.push(`${l.op}${l.text}`);
    }
    const last = h.lines[h.lines.length - 1];
    const touchesOldEnd = h.oldStart + h.oldLines - 1 === A.lines.length && !A.eol && A.lines.length > 0;
    const touchesNewEnd = h.newStart + h.newLines - 1 === B.lines.length && !B.eol && B.lines.length > 0;
    if (last && (touchesOldEnd || touchesNewEnd)) {
      // Marker goes after the last line of the side that lacks the newline; context lines carry it for both.
      if (last.op === " " && (!A.eol || !B.eol)) parts.push("\\ No newline at end of file");
      else if (last.op === "-" && touchesOldEnd) parts.push("\\ No newline at end of file");
      else if (last.op === "+" && touchesNewEnd) parts.push("\\ No newline at end of file");
    }
  }
  return { text: parts.join("\n"), added, deleted };
}

// ------------------------------------------------------------------------------------------------- word diff
export function tokenizeWords(s: string): string[] {
  return s.match(/\s+|[A-Za-z0-9_]+|[^\sA-Za-z0-9_]/gu) ?? [];
}

/** Word-level diff of two lines: returns the old and new line with [-removed-] and {+added+} markers (git --word-diff=plain). */
export function wordDiff(oldLine: string, newLine: string): string {
  const a = tokenizeWords(oldLine);
  const b = tokenizeWords(newLine);
  const edits = diffLines(a, b);
  let out = "";
  let i = 0;
  while (i < edits.length) {
    const e = edits[i];
    if (e.op === " ") {
      out += a[e.a];
      i += 1;
      continue;
    }
    let del = "";
    let add = "";
    while (i < edits.length && edits[i].op !== " ") {
      if (edits[i].op === "-") del += a[edits[i].a];
      else add += b[edits[i].b];
      i += 1;
    }
    if (del) out += `[-${del}-]`;
    if (add) out += `{+${add}+}`;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------- three-way merge
interface Region {
  bs: number;
  be: number;
  lines: string[];
}

function regions(base: readonly string[], other: readonly string[]): Region[] {
  const edits = diffLines(base, other);
  const out: Region[] = [];
  let i = 0;
  let bpos = 0;
  while (i < edits.length) {
    const e = edits[i];
    if (e.op === " ") {
      bpos = e.a + 1;
      i += 1;
      continue;
    }
    const bs = bpos;
    const lines: string[] = [];
    let be = bs;
    while (i < edits.length && edits[i].op !== " ") {
      if (edits[i].op === "-") be = edits[i].a + 1;
      else lines.push(other[edits[i].b]);
      i += 1;
    }
    out.push({ bs, be, lines });
    bpos = be;
  }
  return out;
}

export interface MergeOptions {
  oursLabel?: string;
  theirsLabel?: string;
  baseLabel?: string;
  style?: "merge" | "diff3" | "zdiff3";
  markerSize?: number;
}
export interface MergeResult {
  lines: string[];
  conflicts: number;
}

function sideText(base: readonly string[], regs: Region[], start: number, end: number): string[] {
  const out: string[] = [];
  let pos = start;
  for (const r of regs) {
    for (; pos < r.bs; pos += 1) out.push(base[pos]);
    out.push(...r.lines);
    pos = r.be;
  }
  for (; pos < end; pos += 1) out.push(base[pos]);
  return out;
}

const sameLines = (x: readonly string[], y: readonly string[]): boolean => x.length === y.length && x.every((l, i) => l === y[i]);

/** Three-way line merge (git xdiff semantics: touching changes conflict, identical changes merge, merge style refines conflicts). */
export function merge3(base: readonly string[], ours: readonly string[], theirs: readonly string[], opt: MergeOptions = {}): MergeResult {
  const c1 = regions(base, ours);
  const c2 = regions(base, theirs);
  const style = opt.style ?? "merge";
  const n = opt.markerSize ?? 7;
  const out: string[] = [];
  let conflicts = 0;
  let pos = 0;
  let i = 0;
  let j = 0;
  const copyTo = (to: number) => {
    for (; pos < to; pos += 1) out.push(base[pos]);
  };
  const emitConflict = (o: string[], t: string[], b: string[]) => {
    conflicts += 1;
    out.push(`${"<".repeat(n)} ${opt.oursLabel ?? "ours"}`, ...o);
    if (style !== "merge") out.push(`${"|".repeat(n)} ${opt.baseLabel ?? "base"}`, ...b);
    out.push("=".repeat(n), ...t, `${">".repeat(n)} ${opt.theirsLabel ?? "theirs"}`);
  };
  while (i < c1.length || j < c2.length) {
    const r1 = c1[i];
    const r2 = c2[j];
    if (r1 && (!r2 || r1.be < r2.bs)) {
      copyTo(r1.bs);
      out.push(...r1.lines);
      pos = r1.be;
      i += 1;
      continue;
    }
    if (r2 && (!r1 || r2.be < r1.bs)) {
      copyTo(r2.bs);
      out.push(...r2.lines);
      pos = r2.be;
      j += 1;
      continue;
    }
    // Overlapping or touching regions: grow the group until neither side has a region that touches it.
    let start = Math.min(r1.bs, r2.bs);
    let end = Math.max(r1.be, r2.be);
    const g1: Region[] = [];
    const g2: Region[] = [];
    for (;;) {
      let grew = false;
      while (i < c1.length && c1[i].bs <= end) {
        g1.push(c1[i]);
        end = Math.max(end, c1[i].be);
        start = Math.min(start, c1[i].bs);
        i += 1;
        grew = true;
      }
      while (j < c2.length && c2[j].bs <= end) {
        g2.push(c2[j]);
        end = Math.max(end, c2[j].be);
        start = Math.min(start, c2[j].bs);
        j += 1;
        grew = true;
      }
      if (!grew) break;
    }
    copyTo(start);
    const o = sideText(base, g1, start, end);
    const t = sideText(base, g2, start, end);
    const b = base.slice(start, end);
    pos = end;
    if (sameLines(o, t)) out.push(...o);
    else if (sameLines(o, b)) out.push(...t);
    else if (sameLines(t, b)) out.push(...o);
    else if (style === "merge") refine(o, t, b, emitConflict, out);
    else if (style === "zdiff3") zdiff3(o, t, b, emitConflict, out);
    else emitConflict(o, t, b);
  }
  copyTo(base.length);
  return { lines: out, conflicts };
}

/** `merge` style: lines that ours and theirs share inside a conflict are moved out of the markers. */
function refine(o: string[], t: string[], b: string[], emit: (o: string[], t: string[], b: string[]) => void, out: string[]): void {
  const edits = diffLines(o, t);
  let i = 0;
  while (i < edits.length) {
    if (edits[i].op === " ") {
      out.push(o[edits[i].a]);
      i += 1;
      continue;
    }
    const co: string[] = [];
    const ct: string[] = [];
    while (i < edits.length && edits[i].op !== " ") {
      if (edits[i].op === "-") co.push(o[edits[i].a]);
      else ct.push(t[edits[i].b]);
      i += 1;
    }
    emit(co, ct, b);
  }
}

/** `zdiff3`: only the common prefix and suffix of ours and theirs leave the markers. */
function zdiff3(o: string[], t: string[], b: string[], emit: (o: string[], t: string[], b: string[]) => void, out: string[]): void {
  let p = 0;
  while (p < o.length && p < t.length && o[p] === t[p]) p += 1;
  let s = 0;
  while (s < o.length - p && s < t.length - p && o[o.length - 1 - s] === t[t.length - 1 - s]) s += 1;
  out.push(...o.slice(0, p));
  emit(o.slice(p, o.length - s), t.slice(p, t.length - s), b);
  out.push(...o.slice(o.length - s));
}

/** Merges whole texts (string in, string out) keeping a final newline when ours or theirs has one. */
export function merge3Text(base: string, ours: string, theirs: string, opt: MergeOptions = {}): { text: string; conflicts: number } {
  const B = splitLines(base);
  const O = splitLines(ours);
  const T = splitLines(theirs);
  const r = merge3(B.lines, O.lines, T.lines, opt);
  const eol = ours === "" ? T.eol : O.eol;
  return { text: joinLines(r.lines, eol), conflicts: r.conflicts };
}
