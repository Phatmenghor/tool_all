/* Semantic Versioning 2.0.0: the official grammar, precedence rules, increments and npm-style ranges (^ ~ x * hyphen || comparators). */

export interface SemVer {
  major: number;
  minor: number;
  patch: number;
  pre: string[];
  build: string[];
}

/** The regular expression published on semver.org (named groups removed). */
const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

const MAX_PART = Number.MAX_SAFE_INTEGER;

export function parseSemver(raw: string): SemVer | null {
  const m = SEMVER_RE.exec(raw);
  if (!m) return null;
  const nums = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (nums.some((n) => n > MAX_PART)) return null;
  return { major: nums[0], minor: nums[1], patch: nums[2], pre: m[4] ? m[4].split(".") : [], build: m[5] ? m[5].split(".") : [] };
}

/** Accepts a leading `v` or `V` and surrounding spaces (common in tag names); returns null when the rest is not valid. */
export function parseLoose(raw: string): SemVer | null {
  return parseSemver(raw.trim().replace(/^[vV](?=\d)/, ""));
}

export const formatSemver = (v: SemVer, withBuild = true): string =>
  `${v.major}.${v.minor}.${v.patch}${v.pre.length ? `-${v.pre.join(".")}` : ""}${withBuild && v.build.length ? `+${v.build.join(".")}` : ""}`;

const isNum = (s: string) => /^\d+$/.test(s);

/** Precedence per section 11: build metadata is ignored; a pre-release is lower than the release; numeric identifiers compare as numbers and are lower than alphanumeric ones. */
export function compareSemver(a: SemVer, b: SemVer): number {
  for (const k of ["major", "minor", "patch"] as const) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;
  const n = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < n; i += 1) {
    const x = a.pre[i];
    const y = b.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xn = isNum(x);
    const yn = isNum(y);
    if (xn && yn) return Number(x) < Number(y) ? -1 : 1;
    if (xn) return -1;
    if (yn) return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

export type Bump = "major" | "minor" | "patch" | "premajor" | "preminor" | "prepatch" | "prerelease";
export const BUMPS: readonly Bump[] = ["major", "minor", "patch", "premajor", "preminor", "prepatch", "prerelease"];

/** Increments like `npm version`: pre-release bumps use `id` ("rc", "beta", ...) and a counter starting at 0 (or 1 with `startAt`). */
export function incSemver(v: SemVer, bump: Bump, id = "rc", startAt = 0): SemVer {
  const base: SemVer = { ...v, pre: [], build: [] };
  const withPre = (x: SemVer): SemVer => ({ ...x, pre: id ? [id, String(startAt)] : [String(startAt)] });
  switch (bump) {
    case "major":
      return v.pre.length && v.minor === 0 && v.patch === 0 ? base : { ...base, major: v.major + 1, minor: 0, patch: 0 };
    case "minor":
      return v.pre.length && v.patch === 0 ? base : { ...base, minor: v.minor + 1, patch: 0 };
    case "patch":
      return v.pre.length ? base : { ...base, patch: v.patch + 1 };
    case "premajor":
      return withPre({ ...base, major: v.major + 1, minor: 0, patch: 0 });
    case "preminor":
      return withPre({ ...base, minor: v.minor + 1, patch: 0 });
    case "prepatch":
      return withPre({ ...base, patch: v.patch + 1 });
    default: {
      if (v.pre.length === 0) return withPre({ ...base, patch: v.patch + 1 });
      const pre = [...v.pre];
      let i = pre.length - 1;
      while (i >= 0 && !isNum(pre[i])) i -= 1;
      if (i < 0) pre.push(String(startAt));
      else pre[i] = String(Number(pre[i]) + 1);
      if (id && pre[0] !== id && !isNum(pre[0])) return withPre(base);
      return { ...base, pre };
    }
  }
}

// ------------------------------------------------------------------------------------------------- ranges
export interface Comparator {
  op: "<" | "<=" | ">" | ">=" | "=";
  v: SemVer;
}

export type RangeSet = Comparator[];

const XR = "(?:x|X|\\*|0|[1-9]\\d*)";
const PRE = "(?:-(?:[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?(?:\\+(?:[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?";
const PARTIAL = new RegExp(`^[vV]?(${XR})(?:\\.(${XR})(?:\\.(${XR})(${PRE}))?)?$`);
const isX = (s: string | undefined) => s === undefined || s === "" || /^[xX*]$/.test(s);
const zero = (): SemVer => ({ major: 0, minor: 0, patch: 0, pre: [], build: [] });
const mkv = (major: number, minor: number, patch: number, pre: string[] = []): SemVer => ({ major, minor, patch, pre, build: [] });

interface Partial3 {
  major?: number;
  minor?: number;
  patch?: number;
  pre: string[];
}

function parsePartial(s: string): Partial3 | null {
  const m = PARTIAL.exec(s.trim());
  if (!m) return null;
  const pre = m[4] ? m[4].replace(/^-/, "").replace(/\+.*$/, "").split(".").filter(Boolean) : [];
  const n = (x: string | undefined) => (isX(x) ? undefined : Number(x));
  const p: Partial3 = { major: n(m[1]), minor: n(m[2]), patch: n(m[3]), pre };
  if (p.major === undefined) return { pre: [] };
  if (p.minor === undefined) return { major: p.major, pre: [] };
  if (p.patch === undefined) return { major: p.major, minor: p.minor, pre: [] };
  return p;
}

const lo = (p: Partial3): SemVer => mkv(p.major ?? 0, p.minor ?? 0, p.patch ?? 0, p.pre);

function upperExclusive(p: Partial3): SemVer | null {
  if (p.major === undefined) return null;
  if (p.minor === undefined) return mkv(p.major + 1, 0, 0);
  if (p.patch === undefined) return mkv(p.major, p.minor + 1, 0);
  return null;
}

/** One simple range term to comparators; returns null when the term is not valid. */
function term(t: string): Comparator[] | null {
  const m = /^(\^|~>?|<=|>=|<|>|=)?\s*(.+)$/.exec(t);
  if (!m) return null;
  const op = m[1] ?? "";
  const p = parsePartial(m[2]);
  if (!p) return null;
  const lower = lo(p);
  if (op === "^") {
    if (p.major === undefined) return [];
    let up: SemVer;
    if (p.major > 0 || p.minor === undefined) up = mkv(p.major + 1, 0, 0);
    else if (p.minor > 0 || p.patch === undefined) up = mkv(0, p.minor + 1, 0);
    else up = mkv(0, 0, p.patch + 1);
    return [
      { op: ">=", v: lower },
      { op: "<", v: up },
    ];
  }
  if (op === "~" || op === "~>") {
    if (p.major === undefined) return [];
    const up = p.minor === undefined ? mkv(p.major + 1, 0, 0) : mkv(p.major, p.minor + 1, 0);
    return [
      { op: ">=", v: lower },
      { op: "<", v: up },
    ];
  }
  const partialUp = upperExclusive(p);
  if (op === "" || op === "=") {
    if (p.major === undefined) return [];
    if (partialUp) {
      return [
        { op: ">=", v: lower },
        { op: "<", v: partialUp },
      ];
    }
    return [{ op: "=", v: lower }];
  }
  if (p.major === undefined) return op === "<" || op === ">" ? [{ op: "<", v: zero() }] : [];
  if (op === ">") return partialUp ? [{ op: ">=", v: partialUp }] : [{ op: ">", v: lower }];
  if (op === ">=") return [{ op: ">=", v: lower }];
  if (op === "<") return [{ op: "<", v: lower }];
  return partialUp ? [{ op: "<", v: partialUp }] : [{ op: "<=", v: lower }];
}

/** Parses an npm-style range; returns the OR-ed comparator sets or an error text. */
export function parseRange(range: string): { sets: RangeSet[]; error?: string } {
  const text = range.trim();
  if (text === "" || text === "*" || text === "x") return { sets: [[]] };
  const sets: RangeSet[] = [];
  for (const alt of text.split("||")) {
    const a = alt.trim();
    if (a === "") {
      sets.push([]);
      continue;
    }
    const hy = /^(\S+)\s+-\s+(\S+)$/.exec(a);
    const out: Comparator[] = [];
    if (hy) {
      const f = parsePartial(hy[1]);
      const t = parsePartial(hy[2]);
      if (!f || !t) return { sets: [], error: `Invalid hyphen range "${a}"` };
      out.push({ op: ">=", v: lo(f) });
      const up = upperExclusive(t);
      out.push(up ? { op: "<", v: up } : { op: "<=", v: lo(t) });
    } else {
      const glued = a.replace(/(\^|~>?|<=|>=|<|>|=)\s+/g, "$1");
      for (const tm of glued.split(/\s+/)) {
        const cs = term(tm);
        if (!cs) return { sets: [], error: `Invalid range term "${tm}"` };
        out.push(...cs);
      }
    }
    sets.push(out);
  }
  return { sets };
}

const cmpOk = (v: SemVer, c: Comparator): boolean => {
  const r = compareSemver(v, c.v);
  return c.op === "=" ? r === 0 : c.op === "<" ? r < 0 : c.op === "<=" ? r <= 0 : c.op === ">" ? r > 0 : r >= 0;
};

/** npm rule: a pre-release version only satisfies a set that has a comparator on the same major.minor.patch with a pre-release tag. */
export function satisfies(v: SemVer, sets: readonly RangeSet[]): boolean {
  return sets.some((set) => {
    if (!set.every((c) => cmpOk(v, c))) return false;
    if (v.pre.length === 0) return true;
    return set.some((c) => c.v.pre.length > 0 && c.v.major === v.major && c.v.minor === v.minor && c.v.patch === v.patch);
  });
}

export const sortSemver = (list: readonly SemVer[], desc = false): SemVer[] =>
  [...list].sort((a, b) => (desc ? compareSemver(b, a) : compareSemver(a, b)));

/** The kind of difference between two versions (for release notes and tag analysis). */
export function diffKind(a: SemVer, b: SemVer): "major" | "minor" | "patch" | "prerelease" | "build" | "none" {
  if (a.major !== b.major) return "major";
  if (a.minor !== b.minor) return "minor";
  if (a.patch !== b.patch) return "patch";
  if (a.pre.join(".") !== b.pre.join(".")) return "prerelease";
  if (a.build.join(".") !== b.build.join(".")) return "build";
  return "none";
}
