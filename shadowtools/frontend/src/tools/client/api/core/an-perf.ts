/* Performance engines: sample parsing, percentile statistics (documented method), outliers, histogram, Little's Law, availability maths,
 * backoff schedules with a seeded PRNG. All formulas are shown to the user in the tool output. */
import { fail } from "./spec";
import { round } from "./an-kit";

/** Parses a list of durations: numbers (ms by default) with optional units ms, s, us, m; separated by newlines, commas or spaces. `name,ms` CSV rows use the last column. */
export function parseSamples(text: string, unit: "ms" | "s" = "ms"): number[] {
  const out: number[] = [];
  const toMs = (n: number, u: string | undefined): number => {
    const k = (u ?? unit).toLowerCase();
    return k === "s" ? n * 1000 : k === "us" || k === "µs" ? n / 1000 : k === "m" ? n * 60000 : n;
  };
  for (const line of text.split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith("#")) continue;
    const cells = l.includes(",") && /[A-Za-z_]{2,}/.test(l.split(",")[0]) ? [l.split(",").pop()!] : l.split(/[\s,;]+/);
    for (const c of cells) {
      if (!c) continue;
      const m = /^(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)(ms|s|us|µs|m)?$/i.exec(c.trim());
      if (!m) {
        if (/^[A-Za-z_]/.test(c) && out.length === 0) continue; // header
        fail(
          "INVALID_SAMPLE",
          [
            "Cannot read `{c}` as a duration (use numbers such as 120, 1.5s or 80ms).",
            "មិនអាចអាន `{c}` ជារយៈពេលទេ (ប្រើលេខដូចជា 120, 1.5s ឬ 80ms)។",
          ],
          { c: c.slice(0, 20) },
        );
      }
      const v = toMs(Number(m![1]), m![2]);
      if (!Number.isFinite(v) || v < 0) fail("INVALID_SAMPLE", ["Durations must be zero or positive.", "រយៈពេលត្រូវតែសូន្យ ឬវិជ្ជមាន។"]);
      out.push(v);
      if (out.length > 1_000_000) fail("TOO_LARGE", ["At most 1000000 samples.", "អតិបរមា 1000000 គំរូ។"]);
    }
  }
  if (!out.length) fail("MISSING_INPUT", ["No samples found.", "រកមិនឃើញគំរូទេ។"]);
  return out;
}

export type PctMethod = "nearest-rank" | "linear";
/** Percentile p (0-100) of a sorted array. nearest-rank: value at rank ceil(p/100 * N). linear: interpolation between closest ranks (like NumPy default). */
export function percentile(sorted: number[], p: number, method: PctMethod = "nearest-rank"): number {
  const n = sorted.length;
  if (!n) return NaN;
  if (method === "nearest-rank") return sorted[Math.min(n - 1, Math.max(0, Math.ceil((p / 100) * n) - 1))];
  const pos = (p / 100) * (n - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export interface Stats {
  n: number;
  min: number;
  max: number;
  mean: number;
  median: number;
  stddev: number;
  p: Record<string, number>;
  sorted: number[];
}
export const PCTS = [50, 75, 90, 95, 99, 99.9] as const;
export function stats(samples: number[], method: PctMethod = "nearest-rank"): Stats {
  const sorted = [...samples].sort((a, b) => a - b);
  const n = sorted.length;
  let sum = 0;
  for (const v of sorted) sum += v;
  const mean = sum / n;
  let sq = 0;
  for (const v of sorted) sq += (v - mean) ** 2;
  const p: Record<string, number> = {};
  for (const q of PCTS) p[`p${q}`] = percentile(sorted, q, method);
  return {
    n,
    min: sorted[0],
    max: sorted[n - 1],
    mean,
    median: percentile(sorted, 50, "linear"),
    stddev: n > 1 ? Math.sqrt(sq / (n - 1)) : 0,
    p,
    sorted,
  };
}

/** Outliers by Tukey fences (Q1 - 1.5 IQR, Q3 + 1.5 IQR) and by z-score above 3. */
export function outliers(s: Stats): { iqr: number[]; z: number[]; lo: number; hi: number } {
  const q1 = percentile(s.sorted, 25, "linear");
  const q3 = percentile(s.sorted, 75, "linear");
  const iqr = q3 - q1;
  const lo = q1 - 1.5 * iqr;
  const hi = q3 + 1.5 * iqr;
  return {
    iqr: s.sorted.filter((v) => v < lo || v > hi),
    z: s.stddev > 0 ? s.sorted.filter((v) => Math.abs(v - s.mean) / s.stddev > 3) : [],
    lo,
    hi,
  };
}

export function histogram(sorted: number[], buckets = 10, width = 40): string[] {
  const lo = sorted[0];
  const hi = sorted[sorted.length - 1];
  if (hi === lo) return [`${round(lo)} ms: ${"#".repeat(width)} ${sorted.length}`];
  const step = (hi - lo) / buckets;
  const counts = new Array<number>(buckets).fill(0);
  for (const v of sorted) counts[Math.min(buckets - 1, Math.floor((v - lo) / step))]++;
  const max = Math.max(...counts);
  return counts.map(
    (c, i) =>
      `${String(round(lo + i * step, 1)).padStart(9)} - ${String(round(lo + (i + 1) * step, 1)).padEnd(9)} ms | ${"#".repeat(Math.round((c / max) * width)).padEnd(width)} ${c}`,
  );
}

export const fmtMs = (ms: number): string => (ms >= 1000 ? `${round(ms / 1000, 3)} s` : `${round(ms, 2)} ms`);
export const pct = (x: number, d = 3): string => `${round(x * 100, d)}%`;

/** Mulberry32: tiny deterministic PRNG, same seed gives the same sequence. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Jitter = "none" | "full" | "equal" | "decorrelated";
/** Backoff schedule. delay(attempt) = min(cap, base * factor^attempt), then jitter (AWS Architecture Blog definitions). */
export function backoffSchedule(o: {
  retries: number;
  baseMs: number;
  factor: number;
  capMs: number;
  jitter: Jitter;
  seed: number;
}): { attempt: number; ceiling: number; delay: number }[] {
  const r = rng(o.seed);
  const rows: { attempt: number; ceiling: number; delay: number }[] = [];
  let prev = o.baseMs;
  for (let i = 0; i < o.retries; i++) {
    const ceiling = Math.min(o.capMs, o.baseMs * o.factor ** i);
    let delay = ceiling;
    if (o.jitter === "full") delay = r() * ceiling;
    else if (o.jitter === "equal") delay = ceiling / 2 + (r() * ceiling) / 2;
    else if (o.jitter === "decorrelated") {
      delay = Math.min(o.capMs, o.baseMs + r() * (prev * 3 - o.baseMs));
      prev = delay;
    }
    rows.push({ attempt: i + 1, ceiling, delay });
  }
  return rows;
}

export const PERIODS: [string, number][] = [
  ["Day", 24 * 3600],
  ["Week", 7 * 24 * 3600],
  ["Month (30 days)", 30 * 24 * 3600],
  ["Quarter (91.25 days)", 91.25 * 24 * 3600],
  ["Year (365 days)", 365 * 24 * 3600],
];
export function fmtDuration(sec: number): string {
  if (sec < 1) return `${round(sec * 1000, 1)} ms`;
  if (sec < 60) return `${round(sec, 2)} s`;
  if (sec < 3600) return `${round(sec / 60, 2)} min`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} h ${round((sec % 3600) / 60, 1)} min`;
  return `${Math.floor(sec / 86400)} d ${Math.floor((sec % 86400) / 3600)} h ${round((sec % 3600) / 60, 0)} min`;
}

/** Wilson score interval for a proportion (z = 1.96 for 95%). */
export function wilson(successes: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 0];
  const p = successes / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}

export const nines = (a: number): string => (a >= 1 ? "infinite" : String(round(-Math.log10(1 - a), 2)));
