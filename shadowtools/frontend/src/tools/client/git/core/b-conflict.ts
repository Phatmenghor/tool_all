/* Parser and resolver for merge conflict markers (merge and diff3 / zdiff3 styles). */
export interface Conflict {
  index: number;
  /** 1-based line numbers of the markers. */
  start: number;
  mid: number;
  end: number;
  baseAt?: number;
  oursLabel: string;
  theirsLabel: string;
  baseLabel?: string;
  ours: string[];
  base?: string[];
  theirs: string[];
}
export interface ConflictParse {
  /** Alternating plain text lines (strings) and conflicts. */
  parts: (string[] | Conflict)[];
  conflicts: Conflict[];
  problems: { line: number; message: string }[];
  lines: number;
}

const START = /^<{7,}(?: (.*))?$/;
const BASE = /^\|{7,}(?: (.*))?$/;
const MID = /^={7,}$/;
const END = /^>{7,}(?: (.*))?$/;

export function parseConflicts(text: string): ConflictParse {
  const lines = text.split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  const parts: (string[] | Conflict)[] = [];
  const conflicts: Conflict[] = [];
  const problems: { line: number; message: string }[] = [];
  let plain: string[] = [];
  let cur: Conflict | null = null;
  let stage: string = "ours";
  lines.forEach((l, i) => {
    const n = i + 1;
    if (!cur) {
      const m = START.exec(l);
      if (m) {
        if (plain.length) parts.push(plain);
        plain = [];
        cur = { index: conflicts.length + 1, start: n, mid: 0, end: 0, oursLabel: m[1] ?? "", theirsLabel: "", ours: [], theirs: [] };
        stage = "ours";
      } else if (BASE.test(l) || END.test(l)) problems.push({ line: n, message: "stray marker outside a conflict" });
      else if (MID.test(l)) plain.push(l);
      else plain.push(l);
      return;
    }
    if (START.test(l)) {
      problems.push({ line: n, message: `a new <<<<<<< starts before the conflict at line ${cur.start} was closed` });
      return;
    }
    if (BASE.test(l) && stage === "ours") {
      stage = "base";
      cur.baseAt = n;
      cur.baseLabel = BASE.exec(l)?.[1] ?? "";
      cur.base = [];
      return;
    }
    if (MID.test(l) && stage !== "theirs") {
      stage = "theirs";
      cur.mid = n;
      return;
    }
    const e = END.exec(l);
    if (e && stage === "theirs") {
      cur.end = n;
      cur.theirsLabel = e[1] ?? "";
      conflicts.push(cur);
      parts.push(cur);
      cur = null;
      return;
    }
    (stage === "ours" ? cur.ours : stage === "base" ? cur.base! : cur.theirs).push(l);
  });
  if (cur) {
    const c = cur as Conflict;
    problems.push({
      line: c.start,
      message: stage === "theirs" ? "conflict is never closed (missing >>>>>>>)" : "conflict has no ======= separator",
    });
  }
  if (plain.length) parts.push(plain);
  return { parts, conflicts, problems, lines: lines.length };
}

export type Choice = "ours" | "theirs" | "both" | "both-reverse" | "base" | "union";

function pick(c: Conflict, choice: Choice): string[] {
  switch (choice) {
    case "ours":
      return c.ours;
    case "theirs":
      return c.theirs;
    case "both":
      return [...c.ours, ...c.theirs];
    case "both-reverse":
      return [...c.theirs, ...c.ours];
    case "base":
      return c.base ?? [];
    case "union": {
      const seen = new Set(c.ours);
      return [...c.ours, ...c.theirs.filter((l) => !seen.has(l))];
    }
  }
}

/** Resolves every conflict (or the ones listed in `per`, 1-based) and returns the text; unresolved conflicts keep their markers. */
export function resolveConflicts(
  text: string,
  choice: Choice,
  per: ReadonlyMap<number, Choice> = new Map(),
  onlyListed = false,
): { text: string; resolved: number; left: number } {
  const p = parseConflicts(text);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const out: string[] = [];
  let resolved = 0;
  let left = 0;
  for (const part of p.parts) {
    if (Array.isArray(part)) out.push(...part);
    else {
      const c = per.get(part.index) ?? (onlyListed ? undefined : choice);
      if (c === undefined) {
        left += 1;
        out.push(
          `<<<<<<< ${part.oursLabel}`.trimEnd(),
          ...part.ours,
          ...(part.base ? [`||||||| ${part.baseLabel ?? ""}`.trimEnd(), ...part.base] : []),
          "=======",
          ...part.theirs,
          `>>>>>>> ${part.theirsLabel}`.trimEnd(),
        );
      } else {
        resolved += 1;
        out.push(...pick(part, c));
      }
    }
  }
  return { text: out.length ? out.join(eol) + (text.endsWith("\n") ? eol : "") : "", resolved, left };
}

/** Removes only the marker lines and keeps the content of every side. */
export function stripMarkers(text: string, keepBase = false): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const res: string[] = [];
  let inBase = false;
  for (const l of lines) {
    if (START.test(l) || MID.test(l) || END.test(l)) {
      inBase = false;
      continue;
    }
    if (BASE.test(l)) {
      inBase = true;
      continue;
    }
    if (inBase && !keepBase) continue;
    res.push(l);
  }
  return res.join(eol);
}

export const hasMarkers = (text: string): boolean => /^(<{7}|>{7})( |$)/m.test(text) && /^={7}$/m.test(text);
