/* Random ID family: alphabets, lengths, caps, safe regex subset, entropy rules and hostile input. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { withDeterministicEnv, withEnv } from "../core/env";
import { ALPHABETS, compilePattern, parseAlphabet } from "../core/random";
import { compileRegex } from "../core/regex-gen";
import { toEngine } from "../core/spec";
import { ADJECTIVES, NOUNS } from "../core/words";
import { randomTools } from "../tools/random";

const run = async (slug: string, options: Record<string, unknown> = {}): Promise<TextOut> =>
  (await toEngine(randomTools[slug])({ options, text: "" })) as TextOut;
const lines = (r: TextOut) => r.text.trimEnd().split("\n");
const code = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: { code?: string }) => e.code ?? "other",
  );
const onlyFrom = (s: string, alphabet: string) => [...s].every((c) => alphabet.includes(c));

describe("random family", () => {
  it("has 24 tools that all run with their default options", async () => {
    expect(Object.keys(randomTools)).toHaveLength(24);
    for (const slug of Object.keys(randomTools)) {
      const r = await withDeterministicEnv(() => run(slug, {}));
      expect(r.text.length, slug).toBeGreaterThan(0);
      expect(r.text, slug).not.toMatch(/[\x00-\x09\x0b-\x1f]/);
    }
  });
  it("every limit text says the result is not guaranteed unique", () => {
    for (const [slug, t] of Object.entries(randomTools)) expect(t.limit[0], slug).toMatch(/not guaranteed unique/);
  });
});

describe("alphabets and lengths", () => {
  it("random-id uses only the chosen character set with the exact length", async () => {
    for (const charset of [
      "alnum",
      "letters",
      "digits",
      "lower",
      "upper",
      "hex",
      "base32",
      "base36",
      "base58",
      "base62",
      "urlsafe",
      "code",
    ] as const) {
      const out = lines(await run("random-id-generator", { count: 50, length: 33, charset }));
      for (const id of out) {
        expect([...id], charset).toHaveLength(33);
        expect(onlyFrom(id, ALPHABETS[charset]), charset).toBe(true);
      }
    }
  });
  it("numeric, alphabetic, hex, binary, base32, base36, base58 and base62 stay inside their alphabets", async () => {
    const cases: [string, Record<string, unknown>, RegExp][] = [
      ["numeric-id-generator", { length: 20 }, /^[0-9]{20}$/],
      ["alphabetic-id-generator", { length: 20, case: "mixed" }, /^[A-Za-z]{20}$/],
      ["alphabetic-id-generator", { length: 20, case: "lower" }, /^[a-z]{20}$/],
      ["alphanumeric-id-generator", { length: 20, case: "upper" }, /^[0-9A-Z]{20}$/],
      ["hexadecimal-id-generator", { length: 20 }, /^[0-9a-f]{20}$/],
      ["hexadecimal-id-generator", { length: 20, uppercase: true, prefix: "0x" }, /^0x[0-9A-F]{20}$/],
      ["binary-id-generator", { length: 20 }, /^[01]{20}$/],
      ["base32-id-generator", { length: 20 }, /^[A-Z2-7]{20}$/],
      ["base36-id-generator", { length: 20 }, /^[0-9a-z]{20}$/],
      ["base58-id-generator", { length: 20 }, /^[1-9A-HJ-NP-Za-km-z]{20}$/],
      ["base62-id-generator", { length: 20 }, /^[0-9A-Za-z]{20}$/],
    ];
    for (const [slug, options, re] of cases)
      for (const id of lines(await run(slug, { count: 100, ...options }))) expect(id, slug).toMatch(re);
  });
  it("numeric noLeadingZero never starts with 0", async () => {
    for (const id of lines(await run("numeric-id-generator", { count: 3000, length: 4, noLeadingZero: true }))) expect(id[0]).not.toBe("0");
  });
  it("is uniform over 62 symbols (loose chi-square) and unbiased for a 3-symbol alphabet", async () => {
    await withDeterministicEnv(async () => {
      const text = lines(await run("base62-id-generator", { count: 1000, length: 62 })).join("");
      const freq = new Map<string, number>();
      for (const c of text) freq.set(c, (freq.get(c) ?? 0) + 1);
      expect(freq.size).toBe(62);
      const exp = text.length / 62;
      const chi = [...freq.values()].reduce((a, n) => a + (n - exp) ** 2 / exp, 0);
      expect(chi).toBeLessThan(110);
      const three = lines(await run("custom-alphabet-id-generator", { count: 3000, length: 10, alphabet: "abc" })).join("");
      for (const c of "abc") expect(three.split(c).length - 1).toBeGreaterThan(9500);
    });
  });
  it("takes all randomness from env.random", async () => {
    const zero = await withEnv({ random: (n) => new Uint8Array(n) }, () => run("random-id-generator", { length: 6, charset: "hex" }));
    expect(zero.text.trim()).toBe("000000");
  });
  it("variable length stays in range and refuses min > max", async () => {
    const lens = new Set(
      lines(await run("variable-length-id-generator", { count: 2000, minLength: 3, maxLength: 6 })).map((s) => s.length),
    );
    expect([...lens].sort()).toEqual([3, 4, 5, 6]);
    expect(await code(run("variable-length-id-generator", { minLength: 9, maxLength: 3 }))).toBe("INVALID_RANGE");
  });
  it("prefix and suffix apply, group size splits", async () => {
    expect(lines(await withDeterministicEnv(() => run("prefix-id-generator", { count: 2 })))[0]).toMatch(/^usr_[0-9a-z]{16}$/);
    expect(lines(await withDeterministicEnv(() => run("suffix-id-generator", { count: 2 })))[0]).toMatch(/^[0-9a-z]{16}-dev$/);
    expect(lines(await run("random-id-generator", { length: 12, groupSize: 4, separator: "-", charset: "digits" }))[0]).toMatch(
      /^\d{4}-\d{4}-\d{4}$/,
    );
  });
  it("reports entropy and collision chance", async () => {
    const r = await run("base62-id-generator", { count: 1000, length: 22 });
    expect(r.meta.entropyBits).toBeCloseTo(22 * Math.log2(62), 0);
    expect(Number(r.meta.collisionChance)).toBeLessThan(1e-20);
  });
});

describe("custom alphabets", () => {
  it("accepts astral characters and refuses duplicates, spaces, control characters and one-symbol alphabets", async () => {
    expect([...lines(await run("custom-alphabet-id-generator", { alphabet: "😀😁😂", length: 5 }))[0]]).toHaveLength(5);
    expect(await code(run("custom-alphabet-id-generator", { alphabet: "abca" }))).toBe("DUPLICATE_CHARACTER");
    expect(await code(run("custom-alphabet-id-generator", { alphabet: "a" }))).toBe("ALPHABET_TOO_SHORT");
    expect(await code(run("custom-alphabet-id-generator", { alphabet: "a b" }))).toBe("INVALID_CHARACTER");
    expect(await code(run("custom-alphabet-id-generator", { alphabet: "ab\u0000" }))).toBe("INVALID_CHARACTER");
    expect(await code(run("custom-alphabet-id-generator", { alphabet: "ab\ud800" }))).toBe("INVALID_CHARACTER");
    expect(await code(run("custom-alphabet-id-generator", { alphabet: "ab\ncd" }))).toBe("INVALID_CHARACTER");
  });
  it("refuses more than 256 symbols", () => {
    expect(() => parseAlphabet(Array.from({ length: 257 }, (_, i) => String.fromCodePoint(0x4e00 + i)).join(""))).toThrow();
    expect(parseAlphabet(Array.from({ length: 256 }, (_, i) => String.fromCodePoint(0x4e00 + i)).join(""))).toHaveLength(256);
  });
  it("refuses control characters in prefix and suffix", async () => {
    expect(await code(run("prefix-id-generator", { prefix: "a\nb" }))).toBe("INVALID_CHARACTER");
    expect(await code(run("suffix-id-generator", { suffix: "a\u0000" }))).toBe("INVALID_CHARACTER");
    expect(await code(run("prefix-id-generator", { prefix: "\ud83d" }))).toBe("INVALID_CHARACTER");
  });
});

describe("caps and uniqueness", () => {
  it("enforces the 100,000 item and 5 MB output caps", async () => {
    expect(await code(run("random-id-generator", { count: 100_001 }))).toBe("INVALID_OPTION");
    expect(await code(run("random-id-generator", { count: 100_000, length: 100 }))).toBe("OUTPUT_TOO_LARGE");
    expect(await code(run("random-id-generator", { count: 1, length: 4097 }))).toBe("INVALID_OPTION");
  });
  it("makes 100,000 unique ids in one run", async () => {
    const r = await run("bulk-random-id-generator", { count: 100_000, length: 8, charset: "hex" });
    expect(new Set(lines(r)).size).toBe(100_000);
  }, 60_000);
  it("refuses unique lists in a space that is too small", async () => {
    expect(await code(run("random-id-generator", { count: 60, length: 2, charset: "digits", unique: true }))).toBe("NOT_ENOUGH_UNIQUE");
    expect(new Set(lines(await run("random-id-generator", { count: 50, length: 2, charset: "digits", unique: true }))).size).toBe(50);
  });
  it("bulk formats as lines, CSV and JSON", async () => {
    const json = JSON.parse((await run("bulk-random-id-generator", { count: 5, format: "json" })).text) as string[];
    expect(json).toHaveLength(5);
    const csv = lines(await run("bulk-random-id-generator", { count: 3, format: "csv", charset: "digits" }));
    expect(csv[0]).toBe("id");
    expect(csv).toHaveLength(4);
  });
});

describe("pattern generator", () => {
  it("fills placeholders and keeps literals and escapes", async () => {
    for (const id of lines(await run("pattern-based-id-generator", { count: 50, pattern: "ORD-####-AAAA-aa-X-h-H" })))
      expect(id).toMatch(/^ORD-\d{4}-[A-Z]{4}-[a-z]{2}-[0-9A-Za-z]-[0-9a-f]-[0-9A-F]$/);
    expect(lines(await run("pattern-based-id-generator", { pattern: "\\#\\A##" }))[0]).toMatch(/^#A\d\d$/);
  });
  it("rejects empty, dangling escape, control characters and oversize patterns", () => {
    expect(() => compilePattern("")).toThrow();
    expect(() => compilePattern("ab\\")).toThrow();
    expect(() => compilePattern("a\u0000b")).toThrow();
    expect(() => compilePattern("#".repeat(501))).toThrow();
    expect(compilePattern("#".repeat(500)).length).toBe(500);
  });
  it("reports the entropy of its placeholders", async () => {
    expect((await run("pattern-based-id-generator", { pattern: "####" })).meta.entropyBits).toBeCloseTo(13.3, 1);
  });
});

describe("regex subset", () => {
  const sample = async (pattern: string, n = 200, cap = 8) => {
    const rx = compileRegex(pattern, cap);
    return Array.from({ length: n }, () => rx.generate());
  };
  it("generates strings that the real RegExp accepts (test-side check only)", async () => {
    const patterns = [
      "[A-Z]{3}-[0-9]{4}",
      "(cat|dog)-\\d{2,4}",
      "\\w+@[a-z]{3,5}\\.(com|org)?",
      "[^a-z]{5}",
      "a?b*c+",
      "(ab|cd){2}[x-z]",
      "^start-\\d{3}$",
      "x(y(z|w)){1,3}",
      "[\\d\\w-]{6}",
      "[a\\]b]{4}",
      "\\.\\*\\[\\(",
    ];
    for (const p of patterns) {
      const re = new RegExp(`^(?:${p.replace(/^\^/, "").replace(/\$$/, "")})$`, "u");
      for (const s of await sample(p)) expect(re.test(s), `${p} -> ${s}`).toBe(true);
    }
  });
  it("bounds * and + by the cap and honours {n,m}", async () => {
    for (const s of await sample("a*", 300, 3)) expect(s.length).toBeLessThanOrEqual(3);
    for (const s of await sample("a+", 300, 3)) expect(s.length).toBeGreaterThanOrEqual(1);
    const lens = new Set((await sample("a{2,4}", 300)).map((s) => s.length));
    expect([...lens].sort()).toEqual([2, 3, 4]);
  });
  it("rejects unsupported and malformed syntax", () => {
    for (const bad of [
      "",
      "(?=a)",
      "(?!a)",
      "(?<n>a)",
      "\\1",
      "a{2,1}",
      "[z-a]",
      "a*?",
      "a+?",
      "a*+",
      "(",
      ")",
      "(a",
      "a)",
      "[",
      "[]",
      "[a",
      "a|*",
      "*a",
      "+",
      "?",
      "{2}",
      "a{",
      "a{,3}",
      "a{x}",
      "a{99999}",
      "a{300}",
      "a^b",
      "a$b",
      "\\",
      "\\b",
      "\\d{",
      "\\u0041",
      "\\x41",
      "a\tb",
      "a\u0000",
      "a\ud800",
      "[\\n]",
    ])
      expect(() => compileRegex(bad), JSON.stringify(bad)).toThrow();
  });
  it("rejects patterns that are too large before producing anything", () => {
    for (const big of [
      "(a{1,256}){1,256}",
      "a{256}".repeat(17),
      "(((((a{0,64}){0,64}){0,64}){0,64}){0,64}){0,64}",
      "(".repeat(30) + "a" + ")".repeat(30),
      "a".repeat(501),
      "[a-z]".repeat(401),
      "(){256}".repeat(1) + "((){256}){256}((){256}){256}",
    ])
      expect(() => compileRegex(big), big.slice(0, 30)).toThrow();
  });
  it("never backtracks: classic catastrophic patterns finish instantly", () => {
    const t = performance.now();
    for (const p of ["(a+)+$", "(a|aa)+$", "(a*)*b", "([a-z]+)*[0-9]", "(.*a){8}"])
      for (let i = 0; i < 50; i += 1) compileRegex(p).generate();
    expect(performance.now() - t).toBeLessThan(2000);
  });
  it("never emits control characters, even from negated classes and dot", async () => {
    for (const p of [".{50}", "[^a]{50}", "[ -\u00ff]{50}", "\\w{50}"])
      for (const s of await sample(p, 50)) expect(s).not.toMatch(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/);
  });
  it("reports an entropy upper bound and refuses unique requests beyond it", async () => {
    expect(compileRegex("[0-9]{3}").bits).toBeCloseTo(9.97, 1);
    expect(await code(run("regex-based-id-generator", { pattern: "[ab]", count: 5, unique: true }))).toBe("NOT_ENOUGH_UNIQUE");
    expect(await code(run("regex-based-id-generator", { pattern: "(" }))).toBe("INVALID_PATTERN");
    expect(await code(run("regex-based-id-generator", { pattern: "a{256}", count: 100_000 }))).toBe("OUTPUT_TOO_LARGE");
  });
  it("covers unicode ranges without surrogates", async () => {
    for (const s of await sample("[\u0e00-\u0e7f]{20}", 50)) expect(s).toMatch(/^[\u0e00-\u0e7f]{20}$/u);
    for (const s of await sample("[\u{1f600}-\u{1f64f}]{5}", 20)) expect([...s]).toHaveLength(5);
  });
});

describe("readable, ambiguity-free, URL-safe and entropy-targeted ids", () => {
  it("word lists are clean and the entropy is stated honestly", async () => {
    expect(new Set(ADJECTIVES).size).toBe(ADJECTIVES.length);
    expect(new Set(NOUNS).size).toBe(NOUNS.length);
    expect(ADJECTIVES.length).toBeGreaterThanOrEqual(60);
    for (const w of [...ADJECTIVES, ...NOUNS]) expect(w).toMatch(/^[a-z]{3,10}$/);
    const r = await run("human-readable-id-generator", { count: 20 });
    for (const id of lines(r)) expect(id).toMatch(/^[a-z]+-[a-z]+-\d{3}$/);
    expect(r.meta.entropyBits).toBeCloseTo(Math.log2(ADJECTIVES.length * NOUNS.length * 1000), 1);
    const two = lines(await run("human-readable-id-generator", { count: 5, adjectives: 2, digits: 0, separator: " ", capitalize: true }));
    for (const id of two) expect(id).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+ [A-Z][a-z]+$/);
  });
  it("ambiguity-free ids drop the default and the extended characters", async () => {
    const ids = lines(await run("ambiguous-character-free-id-generator", { count: 500, length: 40, case: "mixed" })).join("");
    expect(ids).not.toMatch(/[0Oo1lI|]/);
    const extended = lines(
      await run("ambiguous-character-free-id-generator", { count: 200, length: 40, case: "upper", exclude: "0O1IS5Z2" }),
    ).join("");
    expect(extended).not.toMatch(/[0O1IS5Z2]/);
    expect(await code(run("ambiguous-character-free-id-generator", { exclude: ALPHABETS.alnum }))).toBe("ALPHABET_TOO_SHORT");
  });
  it("url-safe ids use unreserved characters and alphanumeric edges", async () => {
    for (const id of lines(await run("url-safe-id-generator", { count: 500, length: 21 }))) {
      expect(id).toMatch(/^[A-Za-z0-9][A-Za-z0-9_-]{19}[A-Za-z0-9]$/);
      expect(encodeURIComponent(id)).toBe(id);
    }
    expect(lines(await run("url-safe-id-generator", { length: 1 }))[0]).toMatch(/^[A-Za-z0-9]$/);
    expect(lines(await run("url-safe-id-generator", { length: 2 }))[0]).toMatch(/^[A-Za-z0-9]{2}$/);
  });
  it("case-insensitive ids are single-case; case-sensitive ones use mixed case", async () => {
    for (const id of lines(await run("case-insensitive-id-generator", { count: 100, length: 30, charset: "base32", case: "lower" })))
      expect(id).toBe(id.toLowerCase());
    for (const id of lines(await run("case-insensitive-id-generator", { count: 100, length: 30, case: "upper" })))
      expect(id).toBe(id.toUpperCase());
    expect(lines(await run("case-sensitive-id-generator", { count: 20, length: 60 })).join("")).toMatch(/[a-z]/);
  });
  it("secure ids meet the requested entropy for every encoding", async () => {
    for (const encoding of ["base64url", "hex", "base62", "base58", "base32"]) {
      for (const bits of [32, 100, 128, 256, 4096]) {
        const r = await run("cryptographically-secure-id-generator", { entropyBits: bits, encoding });
        expect(Number(r.meta.entropyBits), `${encoding} ${bits}`).toBeGreaterThanOrEqual(bits);
        expect(Number(r.meta.entropyBits)).toBeLessThan(bits + 6);
      }
    }
    expect(lines(await run("cryptographically-secure-id-generator", { encoding: "hex", entropyBits: 128 }))[0]).toHaveLength(32);
    expect(lines(await run("cryptographically-secure-id-generator", { entropyBits: 128 }))[0]).toHaveLength(22);
    expect(await code(run("cryptographically-secure-id-generator", { entropyBits: 31 }))).toBe("INVALID_OPTION");
    expect(await code(run("cryptographically-secure-id-generator", { entropyBits: 5000 }))).toBe("INVALID_OPTION");
  });
});
