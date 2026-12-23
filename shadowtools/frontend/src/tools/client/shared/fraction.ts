/* Exact rational numbers on BigInt (Python's `fractions.Fraction`). Always normalised: den > 0, gcd(num, den) = 1. */

export const babs = (a: bigint) => (a < 0n ? -a : a);

export function bgcd(a: bigint, b: bigint): bigint {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/** Floor division and modulo with Python's sign rules. */
export function bfloordiv(a: bigint, b: bigint): bigint {
  const q = a / b;
  return a % b !== 0n && a < 0n !== b < 0n ? q - 1n : q;
}
export const bmod = (a: bigint, b: bigint) => a - b * bfloordiv(a, b);
