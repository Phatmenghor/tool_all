/* Shared run helpers of the distributed ID generators. */
import type { Opts } from "../../shared/opts";
import { generateChunked } from "../core/chunk";
import { env } from "../core/env";
import { LIMITS } from "../core/errors";
import { out } from "../core/spec";

/** Clock for one run: the fixed `timestamp` option, or the live clock read for every value. */
export const clockOf = (o: Opts): (() => number) => {
  const t = o.int("timestamp", null, 0, 2 ** 53 - 1);
  return t === null ? () => env.now() : () => t;
};

/** Generates `count` lines with `make(now)` and wraps them as a text result. */
export async function lineRun(o: Opts, make: (now: number) => string, meta: Record<string, unknown> = {}, file = "ids.txt") {
  const n = o.int("count", 1, 1, LIMITS.maxItems);
  const clock = clockOf(o);
  const list = await generateChunked(n, () => make(clock()));
  return out(list.join("\n"), file, { count: n, ...meta });
}

export const NOT_UNIQUE_EN = "Locally generated, not officially assigned, and uniqueness is not guaranteed.";
