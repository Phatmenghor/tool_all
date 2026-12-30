/* Hashids (hashids.org), a port of the reference algorithm of hashids.js 2.x. Not encryption: it only obfuscates integers. */
import { fail } from "../errors";
import { alphabetChars } from "./common";

export const HASHIDS_ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890";
const HASHIDS_SEPS = "cfhistuCFHISTU";
const SEP_DIV = 3.5;
const GUARD_DIV = 12;
/** Largest value the reference JavaScript library accepts. */
export const HASHIDS_MAX = BigInt(Number.MAX_SAFE_INTEGER);

function shuffle(chars: string[], salt: string[]): string[] {
  if (salt.length === 0) return chars;
  const a = [...chars];
  for (let i = a.length - 1, v = 0, p = 0; i > 0; i -= 1, v += 1) {
    v %= salt.length;
    const code = salt[v].codePointAt(0)!;
    p += code;
    const j = (code + v + p) % i;
    [a[j], a[i]] = [a[i], a[j]];
  }
  return a;
}

function toAlphabet(num: bigint, alphabet: string[]): string {
  const base = BigInt(alphabet.length);
  let n = num;
  let id = "";
  do {
    id = alphabet[Number(n % base)] + id;
    n /= base;
  } while (n > 0n);
  return id;
}

function fromAlphabet(id: string, alphabet: string[]): bigint {
  const base = BigInt(alphabet.length);
  let n = 0n;
  for (const c of id) {
    const d = alphabet.indexOf(c);
    if (d < 0) fail("invalidCharacter", { char: c });
    n = n * base + BigInt(d);
  }
  return n;
}

export class Hashids {
  private readonly salt: string[];
  private readonly alphabet: string[];
  private readonly seps: string[];
  private readonly guards: string[];

  constructor(
    salt = "",
    readonly minLength = 0,
    alphabet = HASHIDS_ALPHABET,
  ) {
    if (!Number.isInteger(minLength) || minLength < 0 || minLength > 255) fail("invalidRange");
    this.salt = [...salt];
    const all = alphabetChars(alphabet, 16, 256);
    if (all.includes(" ")) fail("invalidCharacter", { char: " " });
    let seps = [...HASHIDS_SEPS].filter((c) => all.includes(c));
    let rest = all.filter((c) => !seps.includes(c));
    seps = shuffle(seps, this.salt);
    if (seps.length === 0 || rest.length / seps.length > SEP_DIV) {
      const need = Math.ceil(rest.length / SEP_DIV);
      if (need > seps.length) {
        const diff = need - seps.length;
        seps = [...seps, ...rest.slice(0, diff)];
        rest = rest.slice(diff);
      }
    }
    rest = shuffle(rest, this.salt);
    const guardCount = Math.ceil(rest.length / GUARD_DIV);
    if (rest.length < 3) {
      this.guards = seps.slice(0, guardCount);
      this.seps = seps.slice(guardCount);
    } else {
      this.guards = rest.slice(0, guardCount);
      rest = rest.slice(guardCount);
      this.seps = seps;
    }
    this.alphabet = rest;
  }

  encode(numbers: readonly bigint[]): string {
    if (numbers.length === 0) return "";
    if (numbers.some((n) => n < 0n || n > HASHIDS_MAX)) fail("valueTooLarge");
    let alphabet = this.alphabet;
    const idInt = numbers.reduce((a, n, i) => a + Number(n % BigInt(i + 100)), 0);
    const lottery = alphabet[idInt % alphabet.length];
    let ret = [lottery];
    numbers.forEach((num, i) => {
      alphabet = shuffle(alphabet, [lottery, ...this.salt, ...alphabet].slice(0, alphabet.length));
      const last = toAlphabet(num, alphabet);
      ret.push(...last);
      if (i + 1 < numbers.length) {
        const extra = Number(num % BigInt(last.codePointAt(0)! + i));
        ret.push(this.seps[extra % this.seps.length]);
      }
    });
    if (ret.length < this.minLength) {
      ret.unshift(this.guards[(idInt + ret[0].codePointAt(0)!) % this.guards.length]);
      if (ret.length < this.minLength) ret.push(this.guards[(idInt + ret[2].codePointAt(0)!) % this.guards.length]);
    }
    const half = Math.floor(alphabet.length / 2);
    while (ret.length < this.minLength) {
      alphabet = shuffle(alphabet, alphabet);
      ret = [...alphabet.slice(half), ...ret, ...alphabet.slice(0, half)];
      const excess = ret.length - this.minLength;
      if (excess > 0) ret = ret.slice(excess / 2, excess / 2 + this.minLength);
    }
    return ret.join("");
  }

  /** Decodes an ID; returns an empty list when the ID is not the canonical encoding of the numbers it decodes to. */
  decode(id: string): bigint[] {
    if (!id) return [];
    const known = new Set([...this.alphabet, ...this.seps, ...this.guards]);
    if ([...id].some((c) => !known.has(c))) return [];
    const guardSet = new Set(this.guards);
    const sepSet = new Set(this.seps);
    const parts = this.splitOn(id, guardSet);
    let body = parts[parts.length === 2 || parts.length === 3 ? 1 : 0];
    if (!body) return [];
    const lottery = body[0];
    body = body.slice(1);
    let alphabet = this.alphabet;
    const ret: bigint[] = [];
    for (const sub of this.splitOn(body, sepSet)) {
      alphabet = shuffle(alphabet, [lottery, ...this.salt, ...alphabet].slice(0, alphabet.length));
      ret.push(fromAlphabet(sub, alphabet));
    }
    return this.encode(ret) === id ? ret : [];
  }

  private splitOn(s: string, set: Set<string>): string[] {
    const out: string[] = [""];
    for (const c of s) {
      if (set.has(c)) out.push("");
      else out[out.length - 1] += c;
    }
    return out;
  }
}
