/* Sqids (sqids.org, specification version 1): numbers to short IDs and back. Not encryption. */
import { fail } from "../errors";
import { alphabetChars } from "./common";

export const SQIDS_ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
export const SQIDS_MAX = BigInt(Number.MAX_SAFE_INTEGER);
/** A short documented subset of the reference blocklist (the reference list has several hundred words; IDs may differ from it when they hit a word missing here). */
export const SQIDS_BLOCKLIST: readonly string[] = [
  "ass",
  "bum",
  "cum",
  "fag",
  "fuck",
  "gay",
  "hell",
  "jerk",
  "kkk",
  "nazi",
  "nude",
  "porn",
  "rape",
  "sex",
  "shit",
  "slut",
  "tit",
  "turd",
  "wank",
  "xxx",
];

const shuffle = (chars: string[]): string[] => {
  const a = [...chars];
  for (let i = 0, j = a.length - 1; j > 0; i += 1, j -= 1) {
    const r = (i * j + a[i].charCodeAt(0) + a[j].charCodeAt(0)) % a.length;
    [a[i], a[r]] = [a[r], a[i]];
  }
  return a;
};

function toId(num: bigint, chars: string[]): string {
  const base = BigInt(chars.length);
  let n = num;
  let id = "";
  do {
    id = chars[Number(n % base)] + id;
    n /= base;
  } while (n > 0n);
  return id;
}

export class Sqids {
  private readonly alphabet: string[];
  private readonly blocklist: string[];

  constructor(
    readonly minLength = 0,
    alphabet = SQIDS_ALPHABET,
    blocklist: readonly string[] = SQIDS_BLOCKLIST,
  ) {
    const chars = alphabetChars(alphabet, 3, 256);
    if (chars.some((c) => c.charCodeAt(0) > 127)) fail("invalidCharacter", { char: chars.find((c) => c.charCodeAt(0) > 127) });
    if (!Number.isInteger(minLength) || minLength < 0 || minLength > 255) fail("invalidRange");
    const lower = new Set(chars.map((c) => c.toLowerCase()));
    this.blocklist = blocklist.map((w) => w.toLowerCase()).filter((w) => w.length >= 3 && [...w].every((c) => lower.has(c)));
    this.alphabet = shuffle(chars);
  }

  encode(numbers: readonly bigint[]): string {
    if (numbers.length === 0) return "";
    if (numbers.some((n) => n < 0n || n > SQIDS_MAX)) fail("valueTooLarge");
    return this.encodeNumbers(numbers, 0);
  }

  private encodeNumbers(numbers: readonly bigint[], increment: number): string {
    const len = this.alphabet.length;
    if (increment > len) fail("idOverflow");
    let offset = numbers.length;
    numbers.forEach((n, i) => {
      offset += this.alphabet[Number(n % BigInt(len))].charCodeAt(0) + i;
    });
    offset = ((offset % len) + increment) % len;
    let chars = [...this.alphabet.slice(offset), ...this.alphabet.slice(0, offset)];
    const ret = [chars[0]];
    chars.reverse();
    numbers.forEach((n, i) => {
      ret.push(toId(n, chars.slice(1)));
      if (i < numbers.length - 1) {
        ret.push(chars[0]);
        chars = shuffle(chars);
      }
    });
    let id = ret.join("");
    if (this.minLength > id.length) {
      ret.push(chars[0]);
      while (this.minLength - ret.join("").length > 0) {
        chars = shuffle(chars);
        ret.push(chars.slice(0, Math.min(this.minLength - ret.join("").length, chars.length)).join(""));
      }
      id = ret.join("");
    }
    return this.isBlocked(id) ? this.encodeNumbers(numbers, increment + 1) : id;
  }

  /** Decodes an ID; returns an empty list when the ID is not the canonical encoding of what it decodes to. */
  decode(id: string): bigint[] {
    if (!id) return [];
    const set = new Set(this.alphabet);
    if ([...id].some((c) => !set.has(c))) return [];
    const offset = this.alphabet.indexOf(id[0]);
    let chars = [...this.alphabet.slice(offset), ...this.alphabet.slice(0, offset)].reverse();
    let rest = id.slice(1);
    const ret: bigint[] = [];
    while (rest.length > 0) {
      const sep = chars[0];
      const chunks = rest.split(sep);
      if (chunks[0] === "") break;
      const body = chars.slice(1);
      const base = BigInt(body.length);
      ret.push([...chunks[0]].reduce((a, c) => a * base + BigInt(body.indexOf(c)), 0n));
      if (chunks.length > 1) chars = shuffle(chars);
      rest = chunks.slice(1).join(sep);
    }
    if (ret.some((n) => n > SQIDS_MAX)) return [];
    return this.encode(ret) === id ? ret : [];
  }

  private isBlocked(id: string): boolean {
    const low = id.toLowerCase();
    return this.blocklist.some((w) => {
      if (w.length > low.length) return false;
      if (low.length <= 3 || w.length <= 3) return low === w;
      if (/\d/.test(w)) return low.startsWith(w) || low.endsWith(w);
      return low.includes(w);
    });
  }
}
