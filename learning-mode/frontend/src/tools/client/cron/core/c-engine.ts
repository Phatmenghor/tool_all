/* Adapter between the C-owned tools and agent A's shared engine (cron-parse, cron-next, cron-zone). Nothing here parses cron itself. */
import { fail } from "./errors";
import { parseCron, type Cron, type ParseResult } from "./cron-parse";
import type { DialectId } from "./cron-dialects";
import { nextRuns, prevRuns, runsBetween, type Run } from "./cron-next";
import { UTC, getZone, isoUtc, type Zone } from "./cron-zone";
import { pick } from "./c-kit";

export type { Cron, Run };
export { isoUtc };

/** Parses one expression and throws a translated error for anything that is not a runnable cron schedule. */
export function cronOf(expr: string, dialect: DialectId | "auto" = "unix"): Cron {
  const pr: ParseResult = parseCron(expr, dialect);
  if (!pr.ok || !pr.cron) {
    const e = pr.issues.find((i) => i.severity === "error");
    return fail("cBadSchedule", { detail: e ? pick(e.msg) : "not a cron expression" });
  }
  return pr.cron;
}

/** Like cronOf but returns null (and the first error text) instead of throwing. */
export function tryCron(
  expr: string,
  dialect: DialectId | "auto" = "unix",
): { cron: Cron | null; error: string | null; result: ParseResult } {
  const result = parseCron(expr, dialect);
  if (result.ok && result.cron) return { cron: result.cron, error: null, result };
  const e = result.issues.find((i) => i.severity === "error");
  return { cron: null, error: e ? pick(e.msg) : "not a cron expression", result };
}

export function zoneOf(name: string): Zone {
  const n = name.trim();
  if (!n || /^utc$/i.test(n)) return UTC;
  const z = getZone(n);
  if (!z) return fail("cInvalid", { detail: `unknown time zone "${n.slice(0, 60)}"` });
  return z;
}

export const runsAfter = (c: Cron, from: number, count: number, zone: Zone): Run[] => nextRuns(c, from, count, { zone });
export const runsBefore = (c: Cron, from: number, count: number, zone: Zone): Run[] => prevRuns(c, from, count, { zone });
export const runsIn = (c: Cron, from: number, to: number, cap: number, zone: Zone): { runs: Run[]; truncated: boolean } =>
  runsBetween(c, from, to, cap, { zone });

/** Parses a reference time: ISO text or an empty string (then `fallback`). */
export function parseWhen(text: string, fallback: number, name = "time"): number {
  const v = text.trim();
  if (!v) return fallback;
  const iso = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?(Z|[+-]\d{2}:?\d{2})?$/.test(v) ? v.replace(" ", "T") : "";
  const t = iso ? Date.parse(/[Zz]|[+-]\d{2}:?\d{2}$/.test(iso) || !iso.includes("T") ? iso : `${iso}Z`) : NaN;
  if (!Number.isFinite(t)) return fail("cInvalid", { detail: `${name} must look like 2026-01-15T12:00:00Z` });
  return t;
}
