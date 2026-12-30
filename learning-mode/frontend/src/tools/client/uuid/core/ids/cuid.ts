/* CUID v1 (deprecated by its authors) and CUID2 (github.com/paralleldrive/cuid2). */
import { sha3_512 } from "@noble/hashes/sha3.js";
import { bytesToBig, randomInt, utf8 } from "../bytes";
import { env } from "../env";
import { fail } from "../errors";
import { pad } from "./common";

const BASE36_COUNTER = 36 ** 4;
const rnd36 = (n: number): string => Array.from({ length: n }, () => randomInt(36).toString(36)).join("");

// ------------------------------------------------------------------------------------------------- CUID v1
export const CUID_RE = /^c[0-9a-z]{24}$/;

/** `c` + time (8) + counter (4) + fingerprint (4) + random (8). The fingerprint is random here: no host or process data is read. */
export class CuidState {
  private counter = 0;
  readonly fingerprint = rnd36(4);

  next(now = env.now()): string {
    const count = this.counter;
    this.counter = (this.counter + 1) % BASE36_COUNTER;
    return `c${pad(now, 8, 36)}${pad(count, 4, 36)}${this.fingerprint}${rnd36(8)}`;
  }
}

export function decodeCuid(s: string): { timestampMs: number; counter: number; fingerprint: string; random: string } | null {
  if (!CUID_RE.test(s)) return null;
  return {
    timestampMs: parseInt(s.slice(1, 9), 36),
    counter: parseInt(s.slice(9, 13), 36),
    fingerprint: s.slice(13, 17),
    random: s.slice(17),
  };
}

// ------------------------------------------------------------------------------------------------- CUID2
export const CUID2_DEFAULT = 24;
export const CUID2_MAX = 32;

/** The reference hash: SHA3-512, read as a big number, base 36, first digit dropped (it biases the histogram). */
export const cuid2Hash = (input: string): string =>
  bytesToBig(sha3_512(utf8(input)))
    .toString(36)
    .slice(1);

export class Cuid2State {
  private counter = randomInt(2057);
  private readonly fingerprint = cuid2Hash(rnd36(32));

  next(length = CUID2_DEFAULT, now = env.now()): string {
    if (!Number.isInteger(length) || length < 2 || length > CUID2_MAX) fail("invalidRange");
    const first = String.fromCharCode(97 + randomInt(26));
    const count = this.counter.toString(36);
    this.counter += 1;
    return first + cuid2Hash(now.toString(36) + rnd36(length) + count + this.fingerprint).slice(1, length);
  }
}

/** Same check as the reference isCuid: lower case base36, starting with a letter, 2 to 98 characters. */
export const isCuid2 = (s: string, min = 2, max = 98): boolean => /^[a-z][0-9a-z]*$/.test(s) && s.length >= min && s.length <= max;
