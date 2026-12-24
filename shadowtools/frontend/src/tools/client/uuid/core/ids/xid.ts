/* XID (github.com/rs/xid): 4-byte seconds, 3-byte machine, 2-byte process, 3-byte counter, 20 characters of lower case base32hex. */
import { bigToBytes, bytesToBig, concat, toHex } from "../bytes";
import { env } from "../env";
import { fail } from "../errors";
import { invalid } from "./common";

const ALPHABET = "0123456789abcdefghijklmnopqrstuv";
export const XID_RE = /^[0-9a-v]{20}$/;

export function encodeXid(b: Uint8Array): string {
  const n = bytesToBig(b) << 4n; // 96 bits padded to 100 bits (20 groups of 5)
  let out = "";
  for (let i = 19; i >= 0; i -= 1) out += ALPHABET[Number((n >> BigInt(i * 5)) & 31n)];
  return out;
}

export function decodeXidBytes(s: string): Uint8Array {
  if (!XID_RE.test(s)) invalid("XID");
  let n = 0n;
  for (const c of s) n = (n << 5n) | BigInt(ALPHABET.indexOf(c));
  if ((n & 15n) !== 0n) invalid("XID"); // the last character carries 1 data bit and 4 zero bits
  return bigToBytes(n >> 4n, 12);
}

export function decodeXid(s: string) {
  const b = decodeXidBytes(s);
  const seconds = Number(bytesToBig(b.subarray(0, 4)));
  return {
    unixSeconds: seconds,
    timestampMs: seconds * 1000,
    machineHex: toHex(b.subarray(4, 7)),
    processId: Number(bytesToBig(b.subarray(7, 9))),
    counter: Number(bytesToBig(b.subarray(9, 12))),
  };
}

/** Machine and process are random here (no hostname or pid is read in a browser). */
export class XidState {
  private counter = Number(bytesToBig(env.random(3)));
  private readonly machine = env.random(3);
  private readonly pid = env.random(2);

  next(nowMs = env.now()): string {
    const seconds = Math.floor(nowMs / 1000);
    if (seconds < 0 || seconds > 0xffffffff) fail("invalidRange");
    const c = this.counter;
    this.counter = (this.counter + 1) & 0xffffff;
    return encodeXid(concat(bigToBytes(BigInt(seconds), 4), this.machine, this.pid, bigToBytes(BigInt(c), 3)));
  }
}
