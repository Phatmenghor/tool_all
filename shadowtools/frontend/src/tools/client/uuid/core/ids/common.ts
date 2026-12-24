/* Shared helpers for the distributed ID schemes. */
import { fail } from "../errors";

/** ISO 8601 text of a millisecond timestamp, or null when it is outside the Date range. */
export const iso = (ms: number | bigint): string | null => {
  const n = Number(ms);
  return Number.isFinite(n) && Math.abs(n) <= 8.64e15 ? new Date(n).toISOString() : null;
};

const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

/** Splits an alphabet into characters; rejects lone surrogates, duplicates and out-of-range sizes. */
export function alphabetChars(alphabet: string, min = 2, max = 256): string[] {
  if (LONE_SURROGATE.test(alphabet)) fail("invalidCharacter", { char: "surrogate" });
  const chars = [...alphabet];
  if (chars.length < min) fail("alphabetTooShort", { min });
  if (new Set(chars).size !== chars.length) fail("alphabetNotUnique");
  if (chars.length > max) fail("invalidRange");
  return chars;
}

/** Parses an unsigned decimal integer that must fit in `bits` bits. */
export function parseUnsigned(raw: string, bits: number): bigint {
  const s = raw.trim();
  if (!/^\d{1,40}$/.test(s)) fail("invalidInteger");
  const n = BigInt(s);
  if (n >> BigInt(bits) !== 0n) fail("valueTooLarge");
  return n;
}

/** Throws the shared "not a valid <kind>" error. */
export const invalid = (kind: string): never => fail("invalidIdFormat", { kind });

/** Checks a millisecond clock value used to build an ID. */
export function checkMs(ms: number, max = 2 ** 53 - 1): number {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > max) fail("invalidRange");
  return ms;
}

export const pad = (n: bigint | number, width: number, radix = 10): string => n.toString(radix).padStart(width, "0");
