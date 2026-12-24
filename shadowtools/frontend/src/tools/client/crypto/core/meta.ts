/* Shared helpers for tool reports: strength warnings and report shaping. */
import type { Strength } from "./spec";

const WARN: Record<Strength, string | null> = {
  modern: null,
  legacy: "Legacy / compatibility only: still interoperable but no longer recommended for new designs.",
  broken: "Broken or obsolete: for education and compatibility with old data only. Do not use it to protect anything.",
  educational: "Educational demonstration: not a production-grade construction.",
};

export const warningFor = (s: Strength | undefined): string | null => (s ? WARN[s] : null);

/** Adds status (and a warning when the algorithm is weak) to a report object. */
export function withStatus<T extends Record<string, unknown>>(
  report: T,
  s: Strength | undefined,
): T & { status?: string; warning?: string } {
  const w = warningFor(s);
  return w ? { ...report, status: s, warning: w } : { ...report, ...(s ? { status: s } : {}) };
}
