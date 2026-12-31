/* Check digit algorithms: Luhn, Verhoeff, Damm, GS1 (EAN, UPC, GTIN, SSCC), ISBN, ISSN, UPC-E and a weighted-modulus engine.
 * Pure functions: no randomness, no clock. Calculators throw `invalidDigits` on anything but ASCII 0-9; validators never throw. */
import { fail } from "./errors";

const ASCII_DIGITS = /^[0-9]+$/;
export const isDigits = (s: string): boolean => ASCII_DIGITS.test(s);

/** Digits of an ASCII decimal string (Unicode digits, signs, spaces and NUL are rejected). */
export function digitsOf(raw: string): number[] {
  if (!isDigits(raw)) fail("invalidDigits");
  return Array.from(raw, Number);
}

/** Removes the hyphens and spaces that people put inside printed identifiers. */
export const compact = (raw: string): string => raw.replace(/[-\s]/g, "");

// ------------------------------------------------------------------------------------------------- weighted modulus engine
export interface WeightedSpec {
  weights: readonly number[];
  modulus: number;
  /** Weights start at the rightmost data digit (true) or at the leftmost (false). */
  fromRight: boolean;
  /** Replace each product by the sum of its decimal digits (Luhn style). */
  digitSum: boolean;
  /** complement: (modulus - sum mod modulus) mod modulus; remainder: sum mod modulus. */
  method: "complement" | "remainder";
}

const digitSumOf = (n: number): number => {
  let s = 0;
  for (let v = n; v > 0; v = Math.floor(v / 10)) s += v % 10;
  return s;
};

/** Check value in [0, modulus) for the data digits. */
export function weightedCheck(digits: readonly number[], spec: WeightedSpec): number {
  const { weights, modulus } = spec;
  if (weights.length === 0) fail("invalidWeights");
  let sum = 0;
  digits.forEach((d, i) => {
    const pos = spec.fromRight ? digits.length - 1 - i : i;
    const product = d * weights[pos % weights.length];
    sum += spec.digitSum ? digitSumOf(product) : product;
  });
  const r = sum % modulus;
  return spec.method === "complement" ? (modulus - r) % modulus : r;
}

/** Parses "3,1" or "2 3 4" into weights (0..1000, at most 64 of them). */
export function parseWeights(raw: string): number[] {
  const parts = raw.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0 || parts.length > 64) fail("invalidWeights");
  return parts.map((p) => {
    if (!/^[0-9]{1,4}$/.test(p) || Number(p) > 1000) fail("invalidWeights");
    return Number(p);
  });
}

// ------------------------------------------------------------------------------------------------- Luhn
const LUHN: WeightedSpec = { weights: [2, 1], modulus: 10, fromRight: true, digitSum: true, method: "complement" };
export const luhnCheckDigit = (data: string): number => weightedCheck(digitsOf(data), LUHN);
export const luhnValid = (full: string): boolean =>
  isDigits(full) && full.length >= 2 && luhnCheckDigit(full.slice(0, -1)) === Number(full.at(-1));

// ------------------------------------------------------------------------------------------------- Verhoeff (dihedral group D5)
const VD = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VP1 = [1, 5, 7, 6, 2, 8, 3, 0, 9, 4];
export const VERHOEFF_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];
/** Permutation table: row i is the first permutation applied i times. */
export const VERHOEFF_P: number[][] = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]];
for (let i = 1; i < 8; i += 1) VERHOEFF_P.push(VERHOEFF_P[i - 1].map((v) => VP1[v]));
export const VERHOEFF_D = VD;

export function verhoeffCheckDigit(data: string): number {
  let c = 0;
  digitsOf(data)
    .reverse()
    .forEach((n, i) => {
      c = VD[c][VERHOEFF_P[(i + 1) % 8][n]];
    });
  return VERHOEFF_INV[c];
}
export function verhoeffValid(full: string): boolean {
  if (!isDigits(full) || full.length < 2) return false;
  let c = 0;
  digitsOf(full)
    .reverse()
    .forEach((n, i) => {
      c = VD[c][VERHOEFF_P[i % 8][n]];
    });
  return c === 0;
}

// ------------------------------------------------------------------------------------------------- Damm (weakly totally anti-symmetric quasigroup of order 10)
export const DAMM_TABLE = [
  [0, 3, 1, 7, 5, 9, 8, 6, 4, 2],
  [7, 0, 9, 2, 1, 5, 4, 8, 6, 3],
  [4, 2, 0, 6, 8, 7, 1, 3, 5, 9],
  [1, 7, 5, 0, 9, 8, 3, 4, 2, 6],
  [6, 1, 2, 3, 0, 4, 5, 9, 7, 8],
  [3, 6, 7, 4, 2, 0, 9, 5, 8, 1],
  [5, 8, 6, 9, 7, 2, 0, 1, 3, 4],
  [8, 9, 4, 5, 3, 6, 2, 0, 1, 7],
  [9, 4, 3, 8, 6, 1, 7, 2, 0, 5],
  [2, 5, 8, 1, 4, 3, 6, 7, 9, 0],
];
export const dammCheckDigit = (data: string): number => digitsOf(data).reduce((interim, n) => DAMM_TABLE[interim][n], 0);
export const dammValid = (full: string): boolean => isDigits(full) && full.length >= 2 && dammCheckDigit(full) === 0;

// ------------------------------------------------------------------------------------------------- GS1 (EAN-8/13, UPC-A, GTIN-8/12/13/14, GLN, SSCC-18)
const GS1: WeightedSpec = { weights: [3, 1], modulus: 10, fromRight: true, digitSum: false, method: "complement" };
export const gs1CheckDigit = (data: string): number => weightedCheck(digitsOf(data), GS1);
export const gs1Valid = (full: string): boolean =>
  isDigits(full) && full.length >= 2 && gs1CheckDigit(full.slice(0, -1)) === Number(full.at(-1));

/** GS1 key name for a full identifier length. */
export const GS1_LENGTHS: Record<number, string> = { 8: "GTIN-8", 12: "GTIN-12", 13: "GTIN-13", 14: "GTIN-14", 17: "GSIN", 18: "SSCC" };

// ------------------------------------------------------------------------------------------------- ISBN and ISSN (mod 11, X for ten)
const mod11Char = (digits: number[]): string => {
  const sum = digits.reduce((s, d, i) => s + d * (digits.length + 1 - i), 0);
  const c = (11 - (sum % 11)) % 11;
  return c === 10 ? "X" : String(c);
};
/** ISBN-10 check character for 9 data digits. */
export const isbn10CheckChar = (data: string): string => {
  if (data.length !== 9) fail("invalidLength", { expected: 9 });
  return mod11Char(digitsOf(data));
};
export const isbn10Valid = (s: string): boolean => /^[0-9]{9}[0-9Xx]$/.test(s) && isbn10CheckChar(s.slice(0, 9)) === s[9].toUpperCase();
/** ISSN check character for 7 data digits (weights 8 to 2). */
export const issnCheckChar = (data: string): string => {
  if (data.length !== 7) fail("invalidLength", { expected: 7 });
  return mod11Char(digitsOf(data));
};
export const issnValid = (s: string): boolean => /^[0-9]{7}[0-9Xx]$/.test(s) && issnCheckChar(s.slice(0, 7)) === s[7].toUpperCase();

/** 978 + the first nine ISBN-10 digits + a new GS1 check digit. */
export const isbn10To13 = (isbn10: string): string => {
  const body = `978${isbn10.slice(0, 9)}`;
  return body + gs1CheckDigit(body);
};
/** ISBN-10 for a 978-prefixed ISBN-13, null for the 979 prefix (it has no ISBN-10). */
export const isbn13To10 = (isbn13: string): string | null =>
  isbn13.startsWith("978") ? isbn13.slice(3, 12) + isbn10CheckChar(isbn13.slice(3, 12)) : null;

// ------------------------------------------------------------------------------------------------- UPC-E <-> UPC-A (GS1 General Specifications zero suppression)
/** Expands an 8-digit UPC-E (number system 0 or 1, six body digits, check digit) to its 12-digit UPC-A. */
export function upcEToA(e: string): string {
  if (e.length !== 8) fail("invalidLength", { expected: 8 });
  digitsOf(e);
  const ns = e[0];
  if (ns !== "0" && ns !== "1") fail("invalidRange");
  const [d1, d2, d3, d4, d5, d6] = e.slice(1, 7);
  let body: string;
  if (d6 <= "2") body = `${d1}${d2}${d6}0000${d3}${d4}${d5}`;
  else if (d6 === "3") body = `${d1}${d2}${d3}00000${d4}${d5}`;
  else if (d6 === "4") body = `${d1}${d2}${d3}${d4}00000${d5}`;
  else body = `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return ns + body + e[7];
}

/** Compresses a 12-digit UPC-A into UPC-E, or null when its zero pattern cannot be suppressed (or the number system is not 0 or 1). */
export function upcAToE(a: string): string | null {
  if (a.length !== 12) fail("invalidLength", { expected: 12 });
  digitsOf(a);
  if (a[0] !== "0" && a[0] !== "1") return null;
  const m = a.slice(1, 6);
  const p = a.slice(6, 11);
  let body: string | null = null;
  if (/^..[012]00$/.test(m) && p.startsWith("00")) body = m[0] + m[1] + p.slice(2) + m[2];
  else if (/^...00$/.test(m) && p.startsWith("000")) body = m.slice(0, 3) + p.slice(3) + "3";
  else if (/^....0$/.test(m) && p.startsWith("0000")) body = m.slice(0, 4) + p[4] + "4";
  else if (p.startsWith("0000") && p[4] >= "5") body = m + p[4];
  return body === null ? null : a[0] + body + a[11];
}
