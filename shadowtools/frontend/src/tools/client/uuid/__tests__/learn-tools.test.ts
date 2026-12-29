/* Learning & References family: every tool returns bilingual matches, filtering works and checkable facts are verified offline. */
import { describe, expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { UUID_GROUPS } from "../groups";
import { fromHex, utf8 } from "../core/bytes";
import { NAMESPACES, buildV1, buildV6, buildV7, formatUuid, nameBased, namespaceBytes } from "../core/uuid";
import {
  CHECK_ENTRIES,
  CHECK_EXAMPLES,
  COLLISION_BITS,
  COLLISION_COUNTS,
  collisionProbability,
  ENTROPY_ALPHABETS,
  ENTROPY_TARGETS,
  bitsPerChar,
  charsForBits,
} from "../reference/math";
import { learnTools, referenceEntries, runReference } from "../tools/learn";

const khmer = /[\u1780-\u17ff]/;
const slugs = UUID_GROUPS.find((g) => g.slug === "learning-and-references")!.tools.map(([s]) => s);
const run = (slug: string, options: Record<string, unknown> = {}) =>
  runReference(referenceEntries(slug), new Opts(options)) as {
    locale: string;
    totalEntries: number;
    matchCount: number;
    matches: { term: string; description: string; example?: string; notes?: string }[];
  };

describe("learning tools", () => {
  it("implements exactly the 29 manifest tools", () => {
    expect(slugs).toHaveLength(29);
    expect(Object.keys(learnTools).sort()).toEqual([...slugs].sort());
  });

  it.each(slugs)("%s: sample output is non-empty and entries are bilingual", (slug) => {
    const tool = learnTools[slug];
    const entries = referenceEntries(slug);
    expect(entries.length, "entries").toBeGreaterThanOrEqual(12);
    for (const [term, en, kh] of entries) {
      expect(term.length).toBeGreaterThan(0);
      expect(en.length, term).toBeGreaterThan(20);
      expect(kh, `${slug} ${term}`).toMatch(khmer);
    }
    expect(new Set(entries.map((e) => e[0])).size, "unique terms").toBe(entries.length);
    for (const sample of tool.samples) {
      const out = run(slug, sample);
      expect(out.matchCount, `${slug} ${JSON.stringify(sample)}`).toBeGreaterThan(0);
      expect(out.locale).toBe(sample.locale === "kh" ? "kh" : "en");
      if (sample.locale === "kh") expect(out.matches[0].description).toMatch(khmer);
    }
  });

  it("search filters and is case insensitive; unknown text yields no matches", () => {
    const all = run("uuid-reference");
    expect(all.matchCount).toBe(all.totalEntries);
    const some = run("uuid-reference", { search: "VARIANT" });
    expect(some.matchCount).toBeGreaterThan(0);
    expect(some.matchCount).toBeLessThan(all.matchCount);
    expect(run("uuid-reference", { search: "zzzz-no-such-term" }).matchCount).toBe(0);
    expect(run("uuid-reference", { locale: "kh" }).matches[0].description).toMatch(khmer);
  });

  it("every spec uses the shared option names", () => {
    for (const slug of slugs) expect(learnTools[slug].options.map((o) => o.name)).toEqual(["search", "locale"]);
  });
});

describe("facts verified against the engine", () => {
  it("predefined namespace UUIDs match core NAMESPACES", () => {
    const entries = referenceEntries("uuid-namespace-reference");
    for (const [name, ns] of [
      ["DNS namespace", "dns"],
      ["URL namespace", "url"],
      ["OID namespace", "oid"],
      ["X.500 namespace", "x500"],
    ] as const) {
      expect(entries.find((e) => e[0] === name)![3]).toBe(NAMESPACES[ns]);
    }
    expect(NAMESPACES.dns).toBe("6ba7b810-9dad-11d1-80b4-00c04fd430c8");
    expect(NAMESPACES.x500).toBe("6ba7b814-9dad-11d1-80b4-00c04fd430c8");
  });

  it("name-based examples equal the engine output", () => {
    const dns = namespaceBytes("dns");
    expect(formatUuid(nameBased(5, dns, utf8("python.org")))).toBe("886313e1-3b8a-5372-9b90-0c9aee199e5d");
    expect(formatUuid(nameBased(3, dns, utf8("python.org")))).toBe("6fa459ea-ee8a-3ca4-894e-db77e160355e");
    const text = JSON.stringify(referenceEntries("uuid-namespace-reference"));
    expect(text).toContain("886313e1-3b8a-5372-9b90-0c9aee199e5d");
    expect(text).toContain("6fa459ea-ee8a-3ca4-894e-db77e160355e");
  });

  it("RFC 9562 layout examples are reproduced", () => {
    const node = fromHex("9f6bdeced846");
    expect(formatUuid(buildV1({ timestamp: 0x1ec9414c232ab00n, clockSeq: 0x33c8, node }))).toBe("c232ab00-9414-11ec-b3c8-9f6bdeced846");
    expect(formatUuid(buildV6({ timestamp: 0x1ec9414c232ab00n, clockSeq: 0x33c8, node }))).toBe("1ec9414c-232a-6b00-b3c8-9f6bdeced846");
    expect(formatUuid(buildV7(0x017f22e279b0, 0xcc3, 0x18c4dc0c0c07398fn))).toBe("017f22e2-79b0-7cc3-98c4-dc0c0c07398f");
    const text = JSON.stringify(referenceEntries("uuid-rfc-9562-reference"));
    for (const v of [
      "c232ab00-9414-11ec-b3c8-9f6bdeced846",
      "1ec9414c-232a-6b00-b3c8-9f6bdeced846",
      "017f22e2-79b0-7cc3-98c4-dc0c0c07398f",
    ])
      expect(text).toContain(v);
  });

  it("GUID byte order example", () => {
    const b = fromHex("00112233445566778899aabbccddeeff");
    const swapped = Uint8Array.from([b[3], b[2], b[1], b[0], b[5], b[4], b[7], b[6], ...b.slice(8)]);
    expect([...swapped].map((x) => x.toString(16).padStart(2, "0")).join(" ")).toBe("33 22 11 00 55 44 77 66 88 99 aa bb cc dd ee ff");
  });

  it("ObjectId example timestamp and gregorian epoch offsets", () => {
    expect(new Date(parseInt("507f1f77", 16) * 1000).toISOString()).toBe("2012-10-17T21:13:27.000Z");
    expect(new Date(1288834974657).toISOString()).toBe("2010-11-04T01:42:54.657Z");
    expect(new Date(1400000000 * 1000).toISOString()).toBe("2014-05-13T16:53:20.000Z");
    expect(2 ** 41 / (365.2425 * 86400 * 1000)).toBeCloseTo(69.73, 1);
    expect((2 ** 39 * 10) / (365.2425 * 86400 * 1000)).toBeCloseTo(174.2, 1);
    expect(2 ** 42 / (365.2425 * 86400 * 1000)).toBeCloseTo(139.4, 1);
    expect(new Date((1400000000 + 2 ** 32) * 1000).getUTCFullYear()).toBe(2150);
    expect(new Date(2 ** 32 * 1000).getUTCFullYear()).toBe(2106);
  });
});

describe("computed tables", () => {
  // Independent calculation with exact BigInt rationals: x = n(n-1) / (2 * 2^bits), p = 1 - exp(-x) = x - x^2/2 + x^3/6 ...
  const SCALE = 10n ** 80n;
  function independent(n: number, bits: number): number {
    const nn = BigInt(n);
    const x = (nn * (nn - 1n) * SCALE) / (2n * 2n ** BigInt(bits)); // x * SCALE
    const xf = Number(x) / Number(SCALE);
    if (xf > 30) return 1;
    let term = 1;
    let sum = 0;
    for (let k = 1; k < 200; k++) {
      term *= -xf / k;
      sum -= term;
    }
    return xf < 1e-3 ? xf - (xf * xf) / 2 : sum;
  }

  it("collision probabilities match an independent exact calculation", () => {
    for (const bits of COLLISION_BITS) {
      for (const n of COLLISION_COUNTS) {
        const a = collisionProbability(n, bits);
        const b = independent(n, bits);
        if (b > 0.5 && b < 1) expect(Math.abs(a - b)).toBeLessThan(1e-9);
        else expect(a / b).toBeCloseTo(1, 6);
      }
    }
    expect(collisionProbability(1e6, 122)).toBeLessThan(1e-24);
    expect(collisionProbability(1e12, 64)).toBeGreaterThan(0.999999);
    expect(collisionProbability(1, 64)).toBe(0);
  });

  it("collision table contains one row per combination and states it is not a guarantee", () => {
    const entries = referenceEntries("id-collision-probability-reference");
    expect(entries.filter((e) => e[4] === "computed")).toHaveLength(COLLISION_BITS.length * COLLISION_COUNTS.length);
    expect(JSON.stringify(entries).toLowerCase()).toContain("not a guarantee");
    const row = entries.find((e) => e[0] === "1e6 values, 122 bits")!;
    expect(row[1]).toContain(collisionProbability(1e6, 122).toExponential(2));
  });

  it("birthday rule of thumb: 50% point is about 1.1774 * 2^(b/2)", () => {
    expect(collisionProbability(Math.round(1.1774 * 2 ** 32), 64)).toBeCloseTo(0.5, 2);
    expect(collisionProbability(Math.round(1.1774 * 2 ** 16), 32)).toBeCloseTo(0.5, 2);
  });

  it("entropy numbers", () => {
    expect(bitsPerChar(64)).toBe(6);
    expect(bitsPerChar(16)).toBe(4);
    expect(bitsPerChar(32)).toBe(5);
    expect(charsForBits(64, 126)).toBe(21);
    expect(charsForBits(16, 128)).toBe(32);
    expect(charsForBits(10, 64)).toBe(20);
    expect(charsForBits(62, 128)).toBe(22);
    for (const a of ENTROPY_ALPHABETS)
      for (const t of ENTROPY_TARGETS) {
        const len = charsForBits(a.size, t);
        expect(len * Math.log2(a.size)).toBeGreaterThanOrEqual(t - 1e-9);
        expect((len - 1) * Math.log2(a.size)).toBeLessThan(t);
      }
    expect(referenceEntries("id-entropy-reference").filter((e) => e[4] === "computed")).toHaveLength(ENTROPY_ALPHABETS.length);
  });
});

// Tiny independent implementations of the check digit algorithms.
const luhnCheck = (p: string) => {
  let s = 0;
  [...p].reverse().forEach((c, i) => {
    let d = Number(c);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    s += d;
  });
  return String((10 - (s % 10)) % 10);
};
const D = [
  "0123456789",
  "1234067895",
  "2340178956",
  "3401289567",
  "4012395678",
  "5987604321",
  "6598710432",
  "7659821043",
  "8765982104",
  "9876543210",
];
const P = ["0123456789", "1576283094", "5803796142", "8916043527", "9453126870", "4286573901", "2793806415", "7046913258"];
const INV = "0432156789";
const verhoeffCheck = (p: string) => {
  let c = 0;
  [...p].reverse().forEach((ch, i) => {
    c = Number(D[c][Number(P[(i + 1) % 8][Number(ch)])]);
  });
  return INV[c];
};
const verhoeffValid = (s: string) => {
  let c = 0;
  [...s].reverse().forEach((ch, i) => {
    c = Number(D[c][Number(P[i % 8][Number(ch)])]);
  });
  return c === 0;
};
const DAMM = [
  "0317598642",
  "7092154863",
  "4206871359",
  "1750983426",
  "6123045978",
  "3674209581",
  "5869720134",
  "8945362017",
  "9438617205",
  "2581436790",
];
const dammCheck = (p: string) => {
  let i = 0;
  for (const ch of p) i = Number(DAMM[i][Number(ch)]);
  return String(i);
};
const gs1Check = (p: string) => {
  let s = 0;
  [...p].reverse().forEach((c, i) => (s += Number(c) * (i % 2 === 0 ? 3 : 1)));
  return String((10 - (s % 10)) % 10);
};
const mod11 = (p: string, top: number) => {
  let s = 0;
  [...p].forEach((c, i) => (s += Number(c) * (top - i)));
  const r = (11 - (s % 11)) % 11;
  return r === 10 ? "X" : String(r);
};

describe("check digit worked examples", () => {
  it("each documented example equals an independent implementation", () => {
    expect(luhnCheck(CHECK_EXAMPLES.luhn.payload)).toBe(CHECK_EXAMPLES.luhn.check);
    expect(verhoeffCheck(CHECK_EXAMPLES.verhoeff.payload)).toBe(CHECK_EXAMPLES.verhoeff.check);
    expect(verhoeffValid("2363")).toBe(true);
    expect(verhoeffValid("2364")).toBe(false);
    expect(dammCheck(CHECK_EXAMPLES.damm.payload)).toBe(CHECK_EXAMPLES.damm.check);
    expect(gs1Check(CHECK_EXAMPLES.gs1.payload)).toBe(CHECK_EXAMPLES.gs1.check);
    expect(gs1Check(CHECK_EXAMPLES.isbn13.payload)).toBe(CHECK_EXAMPLES.isbn13.check);
    expect(mod11(CHECK_EXAMPLES.isbn10.payload, 10)).toBe(CHECK_EXAMPLES.isbn10.check);
    expect(mod11(CHECK_EXAMPLES.issn.payload, 8)).toBe(CHECK_EXAMPLES.issn.check);
    expect(gs1Check("978030640615") + "").toBe("7");
    expect(luhnCheck("7992739871") === "3" && luhnCheck("453201511283036") === "6").toBe(true);
  });

  it("the documentation text contains exactly these examples", () => {
    const t = JSON.stringify(CHECK_ENTRIES);
    for (const s of ["79927398713", "2363", "5724", "4006381333931", "9780306406157", "0306406152", "0378-5955"]) expect(t).toContain(s);
  });

  it("states that a valid check digit does not mean the number was issued", () => {
    expect(JSON.stringify(CHECK_ENTRIES).toLowerCase()).toContain("registered");
  });
});

it("finds the Khmer UUID heading by either name and respects explicit English", () => {
  const previous = document.documentElement.lang;
  try {
    document.documentElement.lang = "km";
    const search = "Version 4 (random)";
    const term = "កំណែ 4 (ចៃដន្យ)";
    expect(run("uuid-reference", { search, locale: "kh" }).matches).toContainEqual(expect.objectContaining({ term }));
    expect(run("uuid-reference", { search: term, locale: "kh" }).matches).toContainEqual(expect.objectContaining({ term }));
    expect(run("uuid-reference", { search, locale: "en" }).matches).toContainEqual(expect.objectContaining({ term: search }));
  } finally {
    document.documentElement.lang = previous;
  }
});
