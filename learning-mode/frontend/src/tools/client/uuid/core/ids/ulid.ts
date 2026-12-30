/* ULID (github.com/ulid/spec): 48-bit Unix milliseconds plus 80 random bits, 26 Crockford base32 characters. */
import { CROCKFORD, baseToBig, bigToBase, randomBits } from "../bytes";
import { env } from "../env";
import { fail } from "../errors";
import { checkMs, invalid } from "./common";

export const ULID_RE = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i;
export const ULID_MAX_MS = 2 ** 48 - 1;
const RANDOM_MAX = (1n << 80n) - 1n;

export const encodeUlid = (ms: number, random: bigint): string =>
  bigToBase((BigInt(checkMs(ms, ULID_MAX_MS)) << 80n) | random, CROCKFORD, 26);

export function decodeUlid(raw: string): { timestampMs: number; randomHex: string; canonical: string } {
  if (!ULID_RE.test(raw)) invalid("ULID");
  const n = baseToBig(raw.toUpperCase(), CROCKFORD);
  return { timestampMs: Number(n >> 80n), randomHex: (n & RANDOM_MAX).toString(16).padStart(20, "0"), canonical: raw.toUpperCase() };
}

/** Generator state: monotonic mode keeps one random value per millisecond and increments it (spec section "Monotonicity"). */
export class UlidState {
  private ms = -1;
  private random = 0n;

  next(now = env.now(), monotonic = true): string {
    if (!monotonic || now > this.ms) {
      this.ms = now;
      this.random = randomBits(80);
    } else {
      if (this.random === RANDOM_MAX) fail("idOverflow");
      this.random += 1n;
    }
    return encodeUlid(this.ms, this.random);
  }
}
