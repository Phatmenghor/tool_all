/* Deterministic in-memory simulators behind the delay, timeout, rate-limit and status-code tools. Nothing waits and nothing is sent:
 * every timeline is computed from the seed, so the same input always gives the same table. */
import { Rng } from "./mockdata";

export type Dist = "fixed" | "uniform" | "normal" | "exponential" | "spike";
export interface LatencyModel {
  dist: Dist;
  baseMs: number;
  /** uniform: upper bound; normal: stddev; exponential: mean addition; spike: spike latency. */
  spreadMs: number;
  /** spike: percentage of requests that spike. */
  spikePct: number;
}

export function sampleLatency(m: LatencyModel, r: Rng): number {
  let v: number;
  switch (m.dist) {
    case "fixed":
      v = m.baseMs;
      break;
    case "uniform":
      v = r.float(m.baseMs, Math.max(m.baseMs, m.spreadMs), 0);
      break;
    case "normal": {
      const u1 = Math.max(r.next(), 1e-9);
      const u2 = r.next();
      v = m.baseMs + m.spreadMs * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      break;
    }
    case "exponential":
      v = m.baseMs - m.spreadMs * Math.log(Math.max(r.next(), 1e-9));
      break;
    default:
      v = r.next() * 100 < m.spikePct ? m.spreadMs : m.baseMs;
  }
  return Math.max(0, Math.round(v));
}

export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export function stats(values: number[]): { min: number; mean: number; p50: number; p95: number; p99: number; max: number } {
  const s = [...values].sort((a, b) => a - b);
  const mean = s.length ? s.reduce((a, b) => a + b, 0) / s.length : 0;
  return {
    min: s[0] ?? 0,
    mean: Math.round(mean),
    p50: percentile(s, 50),
    p95: percentile(s, 95),
    p99: percentile(s, 99),
    max: s[s.length - 1] ?? 0,
  };
}

// ------------------------------------------------------------------ timeout and retries

export interface TimeoutAttempt {
  latencyMs: number;
  timedOut: boolean;
  /** Time the client waited for this attempt. */
  waitedMs: number;
  backoffMs: number;
}
export interface TimeoutRun {
  index: number;
  attempts: TimeoutAttempt[];
  success: boolean;
  totalMs: number;
}

export function simulateTimeouts(
  model: LatencyModel,
  timeoutMs: number,
  retries: number,
  backoff: "none" | "fixed" | "exponential",
  backoffMs: number,
  requests: number,
  seed: string | number,
): TimeoutRun[] {
  const r = new Rng(seed);
  const runs: TimeoutRun[] = [];
  for (let i = 0; i < requests; i++) {
    const attempts: TimeoutAttempt[] = [];
    let total = 0;
    let success = false;
    for (let a = 0; a <= retries; a++) {
      const latency = sampleLatency(model, r);
      const timedOut = latency > timeoutMs;
      const waited = timedOut ? timeoutMs : latency;
      total += waited;
      let wait = 0;
      if (timedOut && a < retries) wait = backoff === "none" ? 0 : backoff === "fixed" ? backoffMs : backoffMs * 2 ** a;
      total += wait;
      attempts.push({ latencyMs: latency, timedOut, waitedMs: waited, backoffMs: wait });
      if (!timedOut) {
        success = true;
        break;
      }
    }
    runs.push({ index: i + 1, attempts, success, totalMs: total });
  }
  return runs;
}

// ------------------------------------------------------------------ rate limiting

export type LimitAlgo = "fixed-window" | "sliding-window" | "token-bucket" | "leaky-bucket";
export interface RateEvent {
  index: number;
  atMs: number;
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/** Arrival times (ms) for `pattern` with `n` requests at `rps` requests per second. */
export function arrivals(pattern: "steady" | "burst" | "ramp", n: number, rps: number): number[] {
  const out: number[] = [];
  if (pattern === "steady") for (let i = 0; i < n; i++) out.push(Math.round((i * 1000) / rps));
  else if (pattern === "burst") {
    // bursts of 10 requests inside 100 ms, then a pause so the average is still `rps`
    const per = Math.max(1, Math.min(10, n));
    const gap = (per * 1000) / rps;
    for (let i = 0; i < n; i++) out.push(Math.round(Math.floor(i / per) * gap + (i % per) * 10));
  } else {
    let t = 0;
    for (let i = 0; i < n; i++) {
      out.push(Math.round(t));
      const cur = Math.max(1, rps * 0.25 + (rps * 1.75 * i) / Math.max(1, n - 1));
      t += 1000 / cur;
    }
  }
  return out;
}

export function simulateRateLimit(algo: LimitAlgo, limit: number, windowSec: number, times: number[]): RateEvent[] {
  const win = windowSec * 1000;
  const out: RateEvent[] = [];
  const seen: number[] = []; // sliding window log of allowed requests
  let windowStart = 0;
  let count = 0;
  let tokens = limit;
  let lastRefill = 0;
  let level = 0; // leaky bucket fill
  let lastLeak = 0;
  const rate = limit / win; // tokens (or drains) per ms
  times.forEach((t, i) => {
    let allowed = false;
    let remaining = 0;
    let retry = 0;
    if (algo === "fixed-window") {
      if (t - windowStart >= win) {
        windowStart = Math.floor(t / win) * win;
        count = 0;
      }
      allowed = count < limit;
      if (allowed) count++;
      remaining = limit - count;
      retry = allowed ? 0 : Math.ceil((windowStart + win - t) / 1000);
    } else if (algo === "sliding-window") {
      while (seen.length && seen[0] <= t - win) seen.shift();
      allowed = seen.length < limit;
      if (allowed) seen.push(t);
      remaining = limit - seen.length;
      retry = allowed ? 0 : Math.ceil((seen[0] + win - t) / 1000);
    } else if (algo === "token-bucket") {
      tokens = Math.min(limit, tokens + (t - lastRefill) * rate);
      lastRefill = t;
      allowed = tokens >= 1;
      if (allowed) tokens -= 1;
      remaining = Math.floor(tokens);
      retry = allowed ? 0 : Math.ceil((1 - tokens) / rate / 1000);
    } else {
      level = Math.max(0, level - (t - lastLeak) * rate);
      lastLeak = t;
      allowed = level + 1 <= limit;
      if (allowed) level += 1;
      remaining = Math.floor(limit - level);
      retry = allowed ? 0 : Math.ceil((level + 1 - limit) / rate / 1000);
    }
    out.push({ index: i + 1, atMs: t, allowed, remaining: Math.max(0, remaining), retryAfterSec: Math.max(0, retry) });
  });
  return out;
}

// ------------------------------------------------------------------ status sequences

export function parseWeights(text: string): { status: number; weight: number }[] {
  const out: { status: number; weight: number }[] = [];
  for (const part of text.split(/[,\s]+/).filter(Boolean)) {
    const m = /^(\d{3})(?::(\d+(?:\.\d+)?))?$/.exec(part);
    if (!m || Number(m[1]) < 100 || Number(m[1]) > 599) return [];
    out.push({ status: Number(m[1]), weight: m[2] === undefined ? 1 : Number(m[2]) });
  }
  return out.filter((w) => w.weight > 0);
}

export function statusSequence(
  weights: { status: number; weight: number }[],
  mode: "random" | "round-robin" | "fail-every",
  n: number,
  seed: string | number,
  failEvery: number,
  failStatus: number,
): number[] {
  const r = new Rng(seed);
  const total = weights.reduce((a, w) => a + w.weight, 0);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (mode === "round-robin") out.push(weights[i % weights.length].status);
    else if (mode === "fail-every") out.push((i + 1) % failEvery === 0 ? failStatus : weights[0].status);
    else {
      let x = r.next() * total;
      let pick = weights[weights.length - 1].status;
      for (const w of weights) {
        if (x < w.weight) {
          pick = w.status;
          break;
        }
        x -= w.weight;
      }
      out.push(pick);
    }
  }
  return out;
}
