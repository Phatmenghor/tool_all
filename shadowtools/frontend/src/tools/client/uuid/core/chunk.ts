/* Chunked generation: runs a synchronous producer in slices and yields to the event loop so a 100,000 item run never freezes the tab. */
import { LIMITS, fail } from "./errors";

const SLICE = 5000;
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function checkCount(n: number): number {
  if (!Number.isInteger(n) || n < 1 || n > LIMITS.maxItems) fail("countOutOfRange", { max: LIMITS.maxItems });
  return n;
}

/** Produces `n` items; yields every SLICE items when the run is large. */
export async function generateChunked<T>(n: number, make: (index: number) => T): Promise<T[]> {
  checkCount(n);
  const out: T[] = [];
  for (let i = 0; i < n; i += 1) {
    out.push(make(i));
    if (n > SLICE && (i + 1) % SLICE === 0) await tick();
  }
  return out;
}

/** Maps a list in slices, yielding between slices. */
export async function mapChunked<T, R>(items: readonly T[], map: (item: T, index: number) => R): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += 1) {
    out.push(map(items[i], i));
    if (items.length > SLICE && (i + 1) % SLICE === 0) await tick();
  }
  return out;
}
