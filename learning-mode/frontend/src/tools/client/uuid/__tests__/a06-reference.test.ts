/* A06: every number and example that can be recomputed on the UUID/ID reference pages is recomputed here with
 * node:crypto, Date, BigInt and small independent check-digit implementations. */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { UUID_ENGINES } from "..";

type Entry = { term: string; description: string; example?: string; notes?: string };
const page = async (slug: string) => {
  const r = (await UUID_ENGINES[slug]({ text: "", options: { locale: "en" } })) as unknown as { matches: Entry[]; totalEntries: number };
  expect(r.matches).toHaveLength(r.totalEntries);
  const all = r.matches.map((m) => `${m.term} | ${m.description} | ${m.example ?? ""}`).join("\n");
  return { all, entry: (term: string) => r.matches.find((m) => m.term === term)! };
};
const has = (s: string, ...parts: (string | number)[]) => parts.forEach((p) => expect(s).toContain(String(p)));

function nameUuid(version: 3 | 5, ns: string, name: string) {
  const h = createHash(version === 3 ? "md5" : "sha1")
    .update(Buffer.from(ns.replaceAll("-", ""), "hex"))
    .update(name)
    .digest()
    .subarray(0, 16);
  h[6] = (h[6] & 0x0f) | (version << 4);
  h[8] = (h[8] & 0x3f) | 0x80;
  return h.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}
const DNS = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
const year = 365.25 * 86400_000;
/** Time of an RFC 9562 Appendix A vector: all of them encode 2022-02-22 14:22:22 -05:00. */
const APPENDIX_A = Date.parse("2022-02-22T14:22:22-05:00");
const gregorian = Date.UTC(1582, 9, 15);

describe("a06 reference pages: recomputed facts", () => {
  it("[uuid-reference] examples", async () => {
    const { entry, all } = await page("uuid-reference");
    has(entry("Name-based (3 and 5)").example!, nameUuid(5, DNS, "python.org"));
    expect(Buffer.from(entry("Binary form").example!.replaceAll(" ", ""), "hex").toString("hex")).toBe(
      "123e4567-e89b-12d3-a456-426614174000".replaceAll("-", ""),
    );
    has(all, "8-4-4-4-12", "36 characters", "122 bits");
  });

  it("[uuid-rfc-9562-reference] Appendix A vectors decode to the published instant", async () => {
    const { entry } = await page("uuid-rfc-9562-reference");
    const hex = (term: string) => entry(term).example!.replaceAll("-", "");
    const v1 = hex("Version 1 layout"),
      v6 = hex("Version 6 layout"),
      v7 = hex("Version 7 layout");
    const t1 = BigInt(`0x${v1.slice(13, 16)}${v1.slice(8, 12)}${v1.slice(0, 8)}`);
    const t6 = BigInt(`0x${v6.slice(0, 12)}${v6.slice(13, 16)}`);
    expect([Number(t1 / 10000n) + gregorian, Number(t6 / 10000n) + gregorian, parseInt(v7.slice(0, 12), 16)]).toEqual([
      APPENDIX_A,
      APPENDIX_A,
      APPENDIX_A,
    ]);
    expect([v1[12], v6[12], v7[12]]).toEqual(["1", "6", "7"]);
    has(entry("Versions 3 and 5 construction").example!, nameUuid(3, DNS, "python.org"));
    for (const [term, sizes] of [
      ["Version 4 layout", [48, 4, 12, 2, 62]],
      ["Version 8 layout", [48, 4, 12, 2, 62]],
      ["Version 7 layout", [48, 4, 12, 2, 62]],
    ] as const) {
      expect(sizes.reduce((a, b) => a + b, 0)).toBe(128);
      for (const n of sizes) expect(entry(term).description).toMatch(new RegExp(`\\b${n}\\b`));
    }
    has(entry("Timestamp epochs").description, "1582-10-15", "1970-01-01");
  });

  it("[uuid-versions-comparison] random bit counts", async () => {
    const { entry } = await page("uuid-versions-comparison");
    has(entry("Random bits").description, `v4: ${128 - 4 - 2} random bits`, `v7: ${128 - 48 - 4 - 2} bits`);
  });

  it("[uuid-namespace-reference] namespaces and name-based examples", async () => {
    const { entry } = await page("uuid-namespace-reference");
    ["DNS", "URL", "OID", "X.500"].forEach((n, i) =>
      expect(entry(`${n} namespace`).example).toBe(`6ba7b81${[0, 1, 2, 4][i]}-9dad-11d1-80b4-00c04fd430c8`),
    );
    has(entry("Hash input").example!, nameUuid(5, DNS, "python.org"));
    has(entry("Same input, same output").example!, nameUuid(3, DNS, "python.org"));
  });

  it("[guid-reference] mixed-endian byte order", async () => {
    const { entry } = await page("guid-reference");
    const [a, b, c, d, e] = "00112233-4455-6677-8899-aabbccddeeff".split("-").map((h) => Buffer.from(h, "hex"));
    const bytes = Buffer.concat([Buffer.from(a).reverse(), Buffer.from(b).reverse(), Buffer.from(c).reverse(), d, e])
      .toString("hex")
      .match(/../g)!
      .join(" ");
    expect(entry("ToByteArray example").example).toBe(bytes);
  });

  it("[ulid-reference] sizes and time range", async () => {
    const { entry } = await page("ulid-reference");
    has(entry("Time range").description, new Date(2 ** 48 - 1).toISOString().replace("+0", ""));
    const ulid = entry("Structure").example!;
    expect(ulid).toMatch(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/);
    expect(entry("Text form").example).toBe(`${ulid.slice(0, 10)} (time) ${ulid.slice(10)} (random)`);
    has(entry("Randomness").description, (2 ** 80).toExponential(1).replace("+", ""));
    expect(entry("Alphabet").description.slice(0, 32)).toBe("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ".replace(/[ILOU]/g, ""));
  });

  it("[nano-id-reference] alphabet and entropy", async () => {
    const { entry, all } = await page("nano-id-reference");
    const alphabet = entry("Default alphabet").example!;
    expect([alphabet.length, new Set(alphabet).size]).toEqual([64, 64]);
    expect(alphabet).toMatch(/^[\w-]+$/);
    has(all, 21 * Math.log2(64), `${10 * Math.log2(64)} bits`);
    expect(entry("What it is").example).toMatch(/^[\w-]{21}$/);
  });

  it("[snowflake-id-reference] epoch, capacity and precision", async () => {
    const { entry, all } = await page("snowflake-id-reference");
    has(entry("Twitter epoch").description, new Date(1288834974657).toISOString());
    has(entry("Time range").example!, `${(2 ** 41 / (365 * 86400_000)).toFixed(2)} years`);
    has(entry("Throughput").example!, (2 ** 12 * 1000).toLocaleString("en-US"));
    expect(entry("JavaScript precision").example).toBe(`9007199254740993 -> ${Number(9007199254740993n)}`);
    has(all, `(id >> ${10 + 12}) + epoch`, "(id >> 12) & 0x3FF", "id & 0xFFF");
    expect(1 + 41 + 10 + 12).toBe(64);
  });

  it("[sonyflake-id-reference] capacity and layout", async () => {
    const { entry } = await page("sonyflake-id-reference");
    has(entry("Lifetime").example!, ((2 ** 39 * 10) / year).toFixed(1));
    has(entry("Throughput").description, (256 * 100).toLocaleString("en-US"));
    has(entry("Machine ID").description, (2 ** 16).toLocaleString("en-US"));
    has(entry("Decoding").description, `id >> ${8 + 16}`, "(id >> 16) & 0xFF", "id & 0xFFFF");
  });

  it("[ksuid-reference] epoch, range and example", async () => {
    const { entry } = await page("ksuid-reference");
    has(
      entry("Timestamp epoch").description,
      new Date(1400000000_000).toISOString().replace(".000", ""),
      new Date((1400000000 + 2 ** 32) * 1000).getUTCFullYear(),
    );
    const digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    const n = [...entry("What it is").example!].reduce((v, c) => v * 62n + BigInt(digits.indexOf(c)), 0n);
    expect(n < 1n << 160n).toBe(true);
    expect(62n ** 27n > 1n << 160n && 62n ** 26n < 1n << 160n).toBe(true);
    expect(4 + 16).toBe(20);
  });

  it("[cuid-and-cuid2-reference] example shapes", async () => {
    const { entry } = await page("cuid-and-cuid2-reference");
    expect(entry("CUID (v1) status").example).toMatch(/^c[0-9a-z]{24}$/);
    expect(entry("CUID2 purpose").example).toMatch(/^[a-z][0-9a-z]{23}$/);
  });

  it("[xid-reference] layout and capacity", async () => {
    const { entry } = await page("xid-reference");
    expect(entry("Text form").example).toMatch(/^[0-9a-v]{20}$/);
    expect(Math.ceil((12 * 8) / 5)).toBe(20);
    has(entry("Capacity").example!, (2 ** 24).toLocaleString("en-US"));
    has(entry("Time range").description, new Date(2 ** 32 * 1000).getUTCFullYear());
  });

  it("[typeid-reference] suffix is a UUIDv7 in Crockford base32", async () => {
    const { entry } = await page("typeid-reference");
    const suffix = entry("What it is").example!.split("_")[1];
    const n = [...suffix].reduce((v, c) => v * 32n + BigInt("0123456789abcdefghjkmnpqrstvwxyz".indexOf(c)), 0n);
    const hex = n.toString(16).padStart(32, "0");
    expect([suffix.length, hex.length, hex[12]]).toEqual([26, 32, "7"]);
    expect("89ab").toContain(hex[16]);
  });

  it("[tsid-reference] layout, epoch and lifetime", async () => {
    const { entry } = await page("tsid-reference");
    has(entry("Lifetime").example!, (2 ** 42 / year).toFixed(1));
    expect(42 + 10 + 12).toBe(64);
    has(entry("Throughput").description, 2 ** 12);
    has(entry("Text form").description, `${Math.ceil(64 / 5)} characters`, "0 to F");
  });

  it("[mongodb-objectid-reference] example timestamp", async () => {
    const { entry } = await page("mongodb-objectid-reference");
    const id = entry("What it is").example!;
    expect(id).toMatch(/^[0-9a-f]{24}$/);
    expect(entry("Timestamp").example).toBe(
      `${id.slice(0, 8)} = ${new Date(parseInt(id.slice(0, 8), 16) * 1000).toISOString().replace(".000", "")}`,
    );
  });

  it("[sequential-id-reference] integer limits", async () => {
    const { entry } = await page("sequential-id-reference");
    has(entry("Integer ranges").description, (2n ** 31n - 1n).toLocaleString("en-US"), (2n ** 63n - 1n).toLocaleString("en-US"));
  });

  it("[random-id-reference] entropy arithmetic", async () => {
    const { entry } = await page("random-id-reference");
    has(entry("Entropy and length").description, `${21 * 6} bits`, `${32 * 4}`);
    has(entry("UUID version 4").description, 122);
  });

  it("[time-sortable-id-reference] range limits", async () => {
    const { entry } = await page("time-sortable-id-reference");
    has(
      entry("Range limits").description,
      new Date(2 ** 32 * 1000).getUTCFullYear(),
      new Date((1400000000 + 2 ** 32) * 1000).getUTCFullYear(),
      Math.round(2 ** 41 / year / 10) * 10,
      new Date(2 ** 48 - 1).getUTCFullYear(),
    );
  });

  it("[uuid-vs-auto-increment] sizes", async () => {
    const { entry } = await page("uuid-vs-auto-increment");
    has(entry("Gaps and capacity").description, `${((2 ** 31 - 1) / 1e9).toFixed(1)} billion`);
    has(entry("Size").description, "4 bytes (INT)", "8 bytes (BIGINT)", "16 bytes");
  });

  it("[uuid-vs-ulid] text lengths and random bits", async () => {
    const { entry } = await page("uuid-vs-ulid");
    has(entry("Size").description, 32 + 4, Math.ceil(128 / 5));
    has(entry("Random bits").description, 128 - 48, "74 (12 + 62)");
  });

  it("[uuid-vs-nano-id] lengths and bits", async () => {
    const { entry } = await page("uuid-vs-nano-id");
    has(entry("Randomness").description, 122, 21 * 6);
  });

  it("[uuid-vs-snowflake] lifetime", async () => {
    const { entry } = await page("uuid-vs-snowflake");
    has(entry("Lifetime").description, `about ${Math.round(2 ** 41 / year / 10) * 10} years`, new Date(2 ** 48 - 1).getUTCFullYear());
  });

  it("[uuid-v4-vs-uuid-v7] bit counts", async () => {
    const { entry } = await page("uuid-v4-vs-uuid-v7");
    has(entry("Content").description, "122 random bits", "48-bit", "74 random");
  });

  it("[id-collision-probability-reference] the whole table", async () => {
    const { entry, all } = await page("id-collision-probability-reference");
    for (const b of [64, 96, 122, 128])
      for (const e of [3, 6, 9, 12]) {
        const n = 10 ** e;
        const p = -Math.expm1((-n * (n - 1)) / 2 ** (b + 1));
        const shown = /about (.*?) \(/.exec(entry(`1e${e} values, ${b} bits`).description)![1];
        if (p > 0.999999) expect(shown).toBe("> 0.999999");
        else expect(Math.abs(Number(shown) / p - 1), `${e}/${b} ${shown} ${p}`).toBeLessThan(0.006);
      }
    const half = (b: number) => Math.sqrt(2 * Math.LN2) * 2 ** (b / 2);
    has(all, "1.18", half(122).toExponential(1).replace("+", ""), half(64).toExponential(1).replace("+", ""));
  });

  it("[id-entropy-reference] every alphabet row", async () => {
    const r = (await UUID_ENGINES["id-entropy-reference"]({ text: "", options: { locale: "en" } })) as unknown as { matches: Entry[] };
    const rows = r.matches.filter((m) => /^\d+ symbols/.test(m.description));
    expect(rows.map((m) => Number.parseInt(m.description, 10))).toEqual([10, 16, 26, 32, 36, 58, 62, 64, 95]);
    for (const m of rows) {
      const size = Number(/^\d+/.exec(m.description)![0]);
      has(
        m.description,
        `${Math.log2(size).toFixed(3)} bits per character`,
        `64 bits: ${Math.ceil(64 / Math.log2(size))}, 96 bits: ${Math.ceil(96 / Math.log2(size))}, 122 bits: ${Math.ceil(122 / Math.log2(size))}, 128 bits: ${Math.ceil(128 / Math.log2(size))}`,
      );
    }
  });

  it("[check-digit-algorithms-reference] every worked example", async () => {
    const { entry } = await page("check-digit-algorithms-reference");
    const d = (s: string) => [...s].map(Number);
    const luhn = (s: string) =>
      (10 -
        (d(s)
          .reverse()
          .reduce((a, v, i) => a + (i % 2 ? v : v * 2 > 9 ? v * 2 - 9 : v * 2), 0) %
          10)) %
      10;
    const gs1 = (s: string) =>
      (10 -
        (d(s)
          .reverse()
          .reduce((a, v, i) => a + v * (i % 2 ? 1 : 3), 0) %
          10)) %
      10;
    const mod11 = (s: string, top: number) => (11 - (d(s).reduce((a, v, i) => a + v * (top - i), 0) % 11)) % 11;
    // Verhoeff: D5 multiplication built from the group itself, permutation (1 5 8 9 4 2 7 0)(3 6) applied i times.
    const mul = (a: number, b: number) =>
      a < 5 ? (b < 5 ? (a + b) % 5 : 5 + ((a + b) % 5)) : b < 5 ? 5 + ((a - 5 - b + 5) % 5) : (a - b + 5) % 5;
    const sigma = [1, 5, 7, 6, 2, 8, 3, 0, 9, 4];
    const perm = (v: number, i: number) => Array.from({ length: i % 8 }).reduce<number>((x) => sigma[x], v);
    const verhoeff = (s: string) => {
      const c = d(s)
        .reverse()
        .reduce((a, v, i) => mul(a, perm(v, i + 1)), 0);
      return [...Array(10).keys()].find((x) => mul(c, x) === 0)!;
    };
    const damm = [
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
    const dammDigit = (s: string) => d(s).reduce((i, v) => Number(damm[i][v]), 0);
    const check = (term: string, payload: string, digit: number | string, full: string) =>
      has(entry(term).example!, payload, `check digit ${digit}`, full);
    check("Luhn (mod 10)", "7992739871", luhn("7992739871"), `7992739871${luhn("7992739871")}`);
    check("Verhoeff", "236", verhoeff("236"), `236${verhoeff("236")}`);
    check("Damm", "572", dammDigit("572"), `572${dammDigit("572")}`);
    check("GS1 modulo 10", "400638133393", gs1("400638133393"), `400638133393${gs1("400638133393")}`);
    check("ISBN-13", "978030640615", gs1("978030640615"), `978030640615${gs1("978030640615")}`);
    check("ISBN-10", "030640615", mod11("030640615", 10), `030640615${mod11("030640615", 10)}`);
    expect(entry("ISBN-10 to ISBN-13").example).toBe(`0306406152 -> 978030640615${gs1("978030640615")}`);
    check("ISSN", "0378595", mod11("0378595", 8), `0378-595${mod11("0378595", 8)}`);
    // the stated limit of Luhn: swapping 09 and 90 is not seen
    expect(luhn("1090")).toBe(luhn("1900"));
  });
});
