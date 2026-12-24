/* MongoDB ObjectId: 4-byte seconds, 5-byte per-process random value, 3-byte counter, 24 hex characters. */
import { bigToBytes, bytesToBig, concat, toHex } from "../bytes";
import { env } from "../env";
import { fail } from "../errors";

export const OBJECTID_RE = /^[0-9a-f]{24}$/i;

export class ObjectIdState {
  private counter = Number(bytesToBig(env.random(3)));
  private readonly random = env.random(5);

  next(nowMs = env.now()): string {
    const seconds = Math.floor(nowMs / 1000);
    if (seconds < 0 || seconds > 0xffffffff) fail("invalidRange");
    const c = this.counter;
    this.counter = (this.counter + 1) & 0xffffff;
    return toHex(concat(bigToBytes(BigInt(seconds), 4), this.random, bigToBytes(BigInt(c), 3)));
  }
}

export function decodeObjectId(s: string) {
  const hex = s.toLowerCase();
  const seconds = parseInt(hex.slice(0, 8), 16);
  return { unixSeconds: seconds, timestampMs: seconds * 1000, randomHex: hex.slice(8, 18), counter: parseInt(hex.slice(18), 16) };
}
