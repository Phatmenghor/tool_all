/* Exact rational numbers on BigInt (Python's `fractions.Fraction`). Always normalised: den > 0, gcd(num, den) = 1. */

export const babs = (a: bigint) => (a < 0n ? -a : a);

export function bgcd(a: bigint, b: bigint): bigint {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export const blcm = (a: bigint, b: bigint) => (a === 0n || b === 0n ? 0n : babs(a * b) / bgcd(a, b));

/** Floor division and modulo with Python's sign rules. */
export function bfloordiv(a: bigint, b: bigint): bigint {
  const q = a / b;
  return a % b !== 0n && a < 0n !== b < 0n ? q - 1n : q;
}
export const bmod = (a: bigint, b: bigint) => a - b * bfloordiv(a, b);

export class Fraction {
  readonly num: bigint;
  readonly den: bigint;

  constructor(num: bigint, den: bigint = 1n) {
    if (den === 0n) throw new RangeError("Fraction with zero denominator");
    if (den < 0n) {
      num = -num;
      den = -den;
    }
    const g = bgcd(num, den) || 1n;
    this.num = num / g;
    this.den = den / g;
  }

  /** Exact value of a decimal string such as "-12.5e-3" (like `Fraction("…")`). */
  static parse(s: string): Fraction {
    const m = /^\s*([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?\s*$/.exec(s);
    if (!m || (!m[2] && !m[3])) throw new RangeError(`Invalid literal for Fraction: '${s}'`);
    const frac = m[3] ?? "";
    let num = BigInt((m[2] || "0") + frac);
    let den = 10n ** BigInt(frac.length);
    const e = Number(m[4] ?? 0);
    if (e > 0) num *= 10n ** BigInt(e);
    else if (e < 0) den *= 10n ** BigInt(-e);
    return new Fraction(m[1] === "-" ? -num : num, den);
  }

  static of(n: number | bigint | string): Fraction {
    return typeof n === "bigint" ? new Fraction(n) : Fraction.parse(String(n));
  }

  add(o: Fraction) {
    return new Fraction(this.num * o.den + o.num * this.den, this.den * o.den);
  }
  sub(o: Fraction) {
    return new Fraction(this.num * o.den - o.num * this.den, this.den * o.den);
  }
  mul(o: Fraction) {
    return new Fraction(this.num * o.num, this.den * o.den);
  }
  div(o: Fraction) {
    return new Fraction(this.num * o.den, this.den * o.num);
  }
  neg() {
    return new Fraction(-this.num, this.den);
  }
  cmp(o: Fraction) {
    const d = this.num * o.den - o.num * this.den;
    return d < 0n ? -1 : d > 0n ? 1 : 0;
  }
  isZero() {
    return this.num === 0n;
  }
  isNeg() {
    return this.num < 0n;
  }
}
