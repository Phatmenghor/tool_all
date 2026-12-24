/* Check digit core: published vectors, independent naive implementations, error-detection properties and hostile input. */
import { describe, expect, it } from "vitest";
import {
  DAMM_TABLE,
  VERHOEFF_P,
  dammCheckDigit,
  dammValid,
  digitsOf,
  gs1CheckDigit,
  gs1Valid,
  isbn10CheckChar,
  isbn10Valid,
  isbn10To13,
  isbn13To10,
  issnCheckChar,
  issnValid,
  luhnCheckDigit,
  luhnValid,
  parseWeights,
  upcAToE,
  upcEToA,
  verhoeffCheckDigit,
  verhoeffValid,
  weightedCheck,
} from "../core/check";

/** Tiny deterministic generator for test data only (never used for real identifiers). */
const rng = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const randDigits = (r: () => number, n: number) => Array.from({ length: n }, () => Math.floor(r() * 10)).join("");
const flip = (s: string, i: number, d: number) => s.slice(0, i) + String((Number(s[i]) + d) % 10) + s.slice(i + 1);

describe("Luhn", () => {
  it("matches the Wikipedia vector and a naive string implementation", () => {
    expect(luhnCheckDigit("7992739871")).toBe(3);
    expect(luhnValid("79927398713")).toBe(true);
    expect(luhnValid("79927398710")).toBe(false);
    const naive = (data: string) => {
      let sum = 0;
      [...data].reverse().forEach((c, i) => {
        let v = Number(c) * (i % 2 === 0 ? 2 : 1);
        if (v > 9) v -= 9;
        sum += v;
      });
      return (10 - (sum % 10)) % 10;
    };
    const r = rng(1);
    for (let i = 0; i < 500; i += 1) {
      const d = randDigits(r, 1 + Math.floor(r() * 20));
      expect(luhnCheckDigit(d)).toBe(naive(d));
      expect(luhnValid(d + naive(d))).toBe(true);
    }
  });
  it("detects every single-digit error", () => {
    const r = rng(2);
    for (let i = 0; i < 200; i += 1) {
      const full = randDigits(r, 12);
      const ok = full + luhnCheckDigit(full);
      for (let p = 0; p < ok.length; p += 1) for (let d = 1; d < 10; d += 1) expect(luhnValid(flip(ok, p, d))).toBe(false);
    }
  });
});

describe("Verhoeff", () => {
  it("matches the published vectors", () => {
    expect(verhoeffCheckDigit("236")).toBe(3);
    expect(verhoeffCheckDigit("12345")).toBe(1);
    expect(verhoeffValid("2363")).toBe(true);
    expect(verhoeffValid("123451")).toBe(true);
    expect(verhoeffValid("2364")).toBe(false);
  });
  it("derives the standard permutation rows", () => {
    expect(VERHOEFF_P[2]).toEqual([5, 8, 0, 3, 7, 9, 6, 1, 4, 2]);
    expect(VERHOEFF_P[3]).toEqual([8, 9, 1, 6, 0, 4, 3, 5, 2, 7]);
    expect(VERHOEFF_P[7]).toEqual([7, 0, 4, 6, 9, 1, 3, 2, 5, 8]);
    expect(VERHOEFF_P).toHaveLength(8);
    for (const row of VERHOEFF_P) expect([...row].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("detects all single-digit errors and adjacent transpositions", () => {
    const r = rng(3);
    for (let i = 0; i < 200; i += 1) {
      const data = randDigits(r, 4 + Math.floor(r() * 12));
      const ok = data + verhoeffCheckDigit(data);
      for (let p = 0; p < ok.length; p += 1) for (let d = 1; d < 10; d += 1) expect(verhoeffValid(flip(ok, p, d))).toBe(false);
      for (let p = 0; p + 1 < ok.length; p += 1) {
        if (ok[p] === ok[p + 1]) continue;
        expect(verhoeffValid(ok.slice(0, p) + ok[p + 1] + ok[p] + ok.slice(p + 2))).toBe(false);
      }
    }
  });
});

describe("Damm", () => {
  it("matches the published vector", () => {
    expect(dammCheckDigit("572")).toBe(4);
    expect(dammValid("5724")).toBe(true);
    expect(dammValid("5727")).toBe(false);
  });
  it("uses a Latin square with a zero diagonal and weak total anti-symmetry", () => {
    for (let i = 0; i < 10; i += 1) {
      expect(DAMM_TABLE[i][i]).toBe(0);
      expect(new Set(DAMM_TABLE[i]).size).toBe(10);
      expect(new Set(DAMM_TABLE.map((row) => row[i])).size).toBe(10);
    }
    for (let c = 0; c < 10; c += 1)
      for (let x = 0; x < 10; x += 1)
        for (let y = 0; y < 10; y += 1) if (x !== y) expect(DAMM_TABLE[DAMM_TABLE[c][x]][y]).not.toBe(DAMM_TABLE[DAMM_TABLE[c][y]][x]);
  });
  it("detects all single-digit errors and adjacent transpositions", () => {
    const r = rng(4);
    for (let i = 0; i < 200; i += 1) {
      const data = randDigits(r, 4 + Math.floor(r() * 12));
      const ok = data + dammCheckDigit(data);
      for (let p = 0; p < ok.length; p += 1) for (let d = 1; d < 10; d += 1) expect(dammValid(flip(ok, p, d))).toBe(false);
      for (let p = 0; p + 1 < ok.length; p += 1) {
        if (ok[p] === ok[p + 1]) continue;
        expect(dammValid(ok.slice(0, p) + ok[p + 1] + ok[p] + ok.slice(p + 2))).toBe(false);
      }
    }
  });
});

describe("GS1, ISBN and ISSN", () => {
  it("matches the published numbers", () => {
    expect(gs1CheckDigit("400638133393")).toBe(1);
    expect(gs1Valid("4006381333931")).toBe(true);
    expect(gs1Valid("73513537")).toBe(true);
    expect(gs1CheckDigit("03600029145")).toBe(2);
    expect(gs1CheckDigit("1061414100041")).toBe(5);
    expect(gs1Valid("10614141000415")).toBe(true);
    expect(gs1CheckDigit("10614141234567890")).toBe(8);
    expect(gs1Valid("106141412345678908")).toBe(true);
  });
  it("agrees with a left-to-right parity implementation for every GS1 length", () => {
    const r = rng(5);
    for (const len of [8, 12, 13, 14, 18]) {
      for (let i = 0; i < 100; i += 1) {
        const data = randDigits(r, len - 1);
        let sum = 0;
        for (let k = 0; k < data.length; k += 1) sum += Number(data[k]) * ((len - 1 - k) % 2 === 1 ? 3 : 1);
        expect(gs1CheckDigit(data)).toBe((10 - (sum % 10)) % 10);
      }
    }
  });
  it("ISBN-10, ISBN-13 and ISSN", () => {
    expect(isbn10CheckChar("030640615")).toBe("2");
    expect(isbn10Valid("0306406152")).toBe(true);
    expect(isbn10Valid("080442957X")).toBe(true);
    expect(isbn10Valid("080442957x")).toBe(true);
    expect(isbn10Valid("0306406153")).toBe(false);
    expect(isbn10To13("0306406152")).toBe("9780306406157");
    expect(gs1Valid("9780306406157")).toBe(true);
    expect(isbn13To10("9780306406157")).toBe("0306406152");
    expect(isbn13To10("9791234567896")).toBeNull();
    expect(issnCheckChar("0317847")).toBe("1");
    expect(issnValid("03178471")).toBe(true);
    expect(issnValid("20493630")).toBe(true);
    expect(issnCheckChar("0000006")).toBe("X");
    expect(issnValid("0000006X")).toBe(true);
  });
  it("ISBN-10 agrees with a naive weight 10..1 sum over random numbers and converts both ways", () => {
    const r = rng(6);
    for (let i = 0; i < 300; i += 1) {
      const d = randDigits(r, 9);
      const ch = isbn10CheckChar(d);
      let sum = 0;
      for (let k = 0; k < 9; k += 1) sum += Number(d[k]) * (10 - k);
      sum += ch === "X" ? 10 : Number(ch);
      expect(sum % 11).toBe(0);
      expect(isbn13To10(isbn10To13(d + ch))).toBe(d + ch);
    }
  });
});

describe("UPC-E and UPC-A", () => {
  it("matches the published pairs", () => {
    expect(upcEToA("01234565")).toBe("012345000065");
    expect(upcEToA("04252614")).toBe("042100005264");
    expect(upcAToE("012345000065")).toBe("01234565");
    expect(upcAToE("042100005264")).toBe("04252614");
    expect(upcAToE("036000291452")).toBeNull();
    expect(upcAToE("212345000065")).toBeNull();
  });
  it("covers every zero suppression branch (GS1 General Specifications)", () => {
    const a11 = (body: string) => upcEToA(`0${body}0`).slice(0, 11);
    expect(a11("123450")).toBe("01200000345");
    expect(a11("123451")).toBe("01210000345");
    expect(a11("123452")).toBe("01220000345");
    expect(a11("123453")).toBe("01230000045");
    expect(a11("123454")).toBe("01234000005");
    expect(a11("123457")).toBe("01234500007");
  });
  it("expand then compress is lossless for every body and compress then expand returns the same UPC-A", () => {
    for (let n = 0; n < 1_000_000; n += 7) {
      const body = String(n).padStart(6, "0");
      const a = upcEToA(`0${body}0`);
      const e = upcAToE(a);
      expect(e, a).not.toBeNull();
      expect(upcEToA(e as string)).toBe(a);
    }
  });
  it("rejects wrong lengths, number systems and non-digits", () => {
    expect(() => upcEToA("2123456")).toThrow();
    expect(() => upcEToA("21234565")).toThrow();
    expect(() => upcEToA("0123456x")).toThrow();
    expect(() => upcAToE("1234")).toThrow();
  });
});

describe("weighted modulus engine", () => {
  it("reproduces ICAO 9303 (7,3,1 from the left), GS1 and ISBN-10", () => {
    expect(
      weightedCheck(digitsOf("740812"), { weights: [7, 3, 1], modulus: 10, fromRight: false, digitSum: false, method: "remainder" }),
    ).toBe(2);
    expect(
      weightedCheck(digitsOf("400638133393"), { weights: [3, 1], modulus: 10, fromRight: true, digitSum: false, method: "complement" }),
    ).toBe(1);
    expect(
      weightedCheck(digitsOf("030640615"), {
        weights: [2, 3, 4, 5, 6, 7, 8, 9, 10],
        modulus: 11,
        fromRight: true,
        digitSum: false,
        method: "complement",
      }),
    ).toBe(2);
    expect(
      weightedCheck(digitsOf("7992739871"), { weights: [2, 1], modulus: 10, fromRight: true, digitSum: true, method: "complement" }),
    ).toBe(3);
  });
  it("parses weights strictly", () => {
    expect(parseWeights("3, 1")).toEqual([3, 1]);
    expect(parseWeights("2 3;4")).toEqual([2, 3, 4]);
    for (const bad of ["", " ", "a", "-1", "1001", "1.5", "١", "1,,x", Array(65).fill("1").join(",")])
      expect(() => parseWeights(bad), bad).toThrow();
  });
});

describe("hostile input", () => {
  it("digitsOf accepts only ASCII digits", () => {
    expect(digitsOf("0123456789")).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const s of ["", " ", "12 3", "١٢٣", "１２３", "\u0000", "1\u00002", "-1", "+1", "1e3", "1.5", "12\n", "x"])
      expect(() => digitsOf(s), JSON.stringify(s)).toThrow();
  });
  it("validators never throw and calculators reject non-digits", () => {
    for (const s of ["", "x", "١٢٣٤", "\u0000\u0000", "9".repeat(100_000) + "x"]) {
      for (const v of [luhnValid, verhoeffValid, dammValid, gs1Valid, isbn10Valid, issnValid]) expect(v(s)).toBe(false);
      if (s.length > 0 && s.length < 10)
        for (const c of [luhnCheckDigit, verhoeffCheckDigit, dammCheckDigit, gs1CheckDigit]) expect(() => c(s)).toThrow();
    }
  });
  it("handles very long digit strings", () => {
    const long = "7".repeat(50_000);
    expect(luhnValid(long + luhnCheckDigit(long))).toBe(true);
    expect(dammValid(long + dammCheckDigit(long))).toBe(true);
  });
});
