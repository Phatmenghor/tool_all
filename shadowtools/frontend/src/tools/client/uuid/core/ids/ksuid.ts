/* KSUID (github.com/segmentio/ksuid): 4-byte timestamp in seconds since 1400000000 plus 16 random bytes, 27 base62 characters. */
import { BASE62, baseToBig, bigToBase, bigToBytes, bytesToBig, concat } from "../bytes";
import { env } from "../env";
import { fail } from "../errors";
import { invalid } from "./common";

export const KSUID_EPOCH = 1_400_000_000;
export const KSUID_RE = /^[0-9A-Za-z]{27}$/;

export function encodeKsuid(unixSeconds: number, payload: Uint8Array): string {
  const t = unixSeconds - KSUID_EPOCH;
  if (!Number.isInteger(t) || t < 0 || t > 0xffffffff || payload.length !== 16) fail("invalidRange");
  return bigToBase(bytesToBig(concat(bigToBytes(BigInt(t), 4), payload)), BASE62, 27);
}

export function decodeKsuid(raw: string): { unixSeconds: number; timestampMs: number; payloadHex: string } {
  if (!KSUID_RE.test(raw)) invalid("KSUID");
  const n = baseToBig(raw, BASE62);
  if (n >> 160n !== 0n) invalid("KSUID");
  const t = Number(n >> 128n);
  return {
    unixSeconds: t + KSUID_EPOCH,
    timestampMs: (t + KSUID_EPOCH) * 1000,
    payloadHex: (n & ((1n << 128n) - 1n)).toString(16).padStart(32, "0"),
  };
}

export const newKsuid = (nowMs = env.now()): string => encodeKsuid(Math.floor(nowMs / 1000), env.random(16));
