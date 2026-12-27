/* The one clock of the Cron family. Every tool that needs "now" (next runs, time left, expiry) MUST call `now()` from here and never
 * Date.now() or new Date(), so documentation examples, tests and the capture script can freeze it and get reproducible output. */

/** The instant used when the clock is frozen: Thursday 2026-01-15 12:00:00 UTC. */
export const FIXED_NOW = Date.UTC(2026, 0, 15, 12, 0, 0);

let frozen: number | null = null;

/** Current time in milliseconds since the epoch (the frozen instant while a frozen run is active). */
export const now = (): number => frozen ?? Date.now();

/** Runs `fn` with the clock frozen at `at` (default FIXED_NOW) and always restores the real clock. */
export async function withFrozenNow<T>(fn: () => T | Promise<T>, at: number = FIXED_NOW): Promise<T> {
  const before = frozen;
  frozen = at;
  try {
    return await fn();
  } finally {
    frozen = before;
  }
}
