/* Independent known answers for the UUID & ID tools: RFC 9562 vectors, node:crypto, BigInt decoding, hand-computed templates
 * and check digits, and real execution of generated code. */
import { execFileSync } from "node:child_process";
import nc from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { UUID_ENGINES } from "..";

async function run(slug: string, o: Record<string, unknown> = {}): Promise<any> {
  const f = UUID_ENGINES[slug];
  if (!f) throw new Error(`unknown ${slug}`);
  return f({ text: typeof o.input === "string" ? o.input : "", options: o, files: [] });
}
const s = (r: any) => (typeof r?.text === "string" ? r.text : JSON.stringify(r));
const lines = (r: any) => s(r).trim().split("\n");
function k(slug: string, oracle: string, o: Record<string, unknown>, check: (r: any) => void) {
  it(`[${slug}] ${oracle} | ${JSON.stringify(o).slice(0, 70)}`, async () => check(await run(slug, o)));
}
const eq = (slug: string, oracle: string, o: Record<string, unknown>, want: string) =>
  k(slug, oracle, o, (r) => expect(s(r).trim()).toBe(want));
const has = (slug: string, oracle: string, o: Record<string, unknown>, ...p: (string | RegExp)[]) =>
  k(slug, oracle, o, (r) => {
    for (const x of p) typeof x === "string" ? expect(s(r)).toContain(x) : expect(s(r)).toMatch(x);
  });
const obj = (slug: string, oracle: string, o: Record<string, unknown>, want: Record<string, unknown>) =>
  k(slug, oracle, o, (r) => expect(r).toMatchObject(want));
function rejects(slug: string, o: Record<string, unknown>) {
  it(`[${slug}] rejects invalid | ${JSON.stringify(o).slice(0, 60)}`, async () => {
    await expect(run(slug, o)).rejects.toThrow();
  });
}

const T = 1645557742000; // 2022-02-22T19:22:22Z, the RFC 9562 appendix A instant
const V4ISH = (v: string) => new RegExp(`^[0-9a-f]{8}-[0-9a-f]{4}-${v}[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`);
const hexOf = (u: string) => u.replace(/[-{}]/g, "").toLowerCase();
function nameUuid(ver: 3 | 5, ns: string, name: string) {
  const h = nc
    .createHash(ver === 3 ? "md5" : "sha1")
    .update(Buffer.concat([Buffer.from(hexOf(ns), "hex"), Buffer.from(name)]))
    .digest()
    .subarray(0, 16);
  h[6] = (h[6] & 0x0f) | (ver << 4);
  h[8] = (h[8] & 0x3f) | 0x80;
  return h.toString("hex").replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
}
const DNS = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
const URL_NS = "6ba7b811-9dad-11d1-80b4-00c04fd430c8";
const v1Time = (u: string) => Number((BigInt("0x" + u.slice(15, 18) + u.slice(9, 13) + u.slice(0, 8)) - 0x01b21dd213814000n) / 10000n);
const v6Time = (u: string) => Number((BigInt("0x" + u.slice(0, 8) + u.slice(9, 13) + u.slice(15, 18)) - 0x01b21dd213814000n) / 10000n);

describe("UUID generation", () => {
  eq("uuid-v3-generator", "RFC9562 A.2", { name: "www.example.com" }, "5df41881-3aed-3515-88a7-2f4a814cf09e");
  eq("uuid-v3-generator", "node:crypto md5, Khmer name, url ns", { name: "ខ្មែរ", namespace: "url" }, nameUuid(3, URL_NS, "ខ្មែរ"));
  eq("uuid-v5-generator", "RFC9562 A.4", { name: "www.example.com" }, "2ed6657d-e927-568b-95e1-2665a8aea6a2");
  eq("uuid-v5-generator", "node:crypto sha1, Khmer name", { name: "សួស្តី", namespace: URL_NS }, nameUuid(5, URL_NS, "សួស្តី"));
  eq("name-based-uuid-generator", "node:crypto", { name: "python.org" }, nameUuid(5, DNS, "python.org"));
  eq("namespace-uuid-generator", "node:crypto", { name: "my-app" }, nameUuid(5, DNS, "my-app"));
  rejects("uuid-v5-generator", { name: "x", namespace: "not-a-uuid" });
  eq("nil-uuid-generator", "RFC9562 5.9", {}, "00000000-0000-0000-0000-000000000000");
  eq("max-uuid-generator", "RFC9562 5.10", { uppercase: true, braces: true }, "{FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF}");
  for (const [slug, v] of [
    ["uuid-v4-generator", "4"],
    ["guid-generator", "4"],
    ["bulk-uuid-generator", "4"],
    ["uuid-list-generator", "4"],
  ] as const)
    k(slug, "RFC9562 layout, distinct", { count: 200 }, (r) => {
      const l = lines(r);
      expect(new Set(l).size).toBe(200);
      for (const u of l) expect(u).toMatch(V4ISH(v));
    });
  k("uuid-v1-generator", "BigInt decode of timestamp", { timestamp: T, count: 3 }, (r) => {
    const l = lines(r);
    expect(new Set(l).size).toBe(3);
    for (const u of l) {
      expect(u).toMatch(V4ISH("1"));
      expect(v1Time(u)).toBe(T);
    }
  });
  k("uuid-v6-generator", "BigInt decode of timestamp", { timestamp: T }, (r) => {
    expect(lines(r)[0]).toMatch(V4ISH("6"));
    expect(v6Time(lines(r)[0])).toBe(T);
  });
  for (const slug of ["uuid-v7-generator", "sequential-uuid-generator", "time-based-uuid-generator"])
    k(slug, "48-bit Unix ms prefix, sorted", { timestamp: T, count: 5 }, (r) => {
      const l = lines(r);
      for (const u of l) {
        expect(u).toMatch(V4ISH("7"));
        expect(parseInt(hexOf(u).slice(0, 12), 16)).toBe(T);
      }
      expect([...l].sort()).toEqual(l);
      expect(new Set(l).size).toBe(5);
    });
  eq(
    "uuid-v8-generator",
    "version/variant bits set by hand",
    { data: "2489E9AD2EE20E008EC932D5F69181C0" },
    "2489e9ad-2ee2-8e00-8ec9-32d5f69181c0",
  );
  k("custom-uuid-generator", "pattern layout", { pattern: "aaaaaaaa-xxxx-4xxx-yxxx-xxxxxxxxxxxx", count: 3 }, (r) => {
    for (const u of lines(r)) expect(u).toMatch(/^aaaaaaaa-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  k("uuid-generation-benchmark", "all generated values distinct", { count: 500, versions: "4,7", timings: false }, (r) =>
    expect(r.results).toEqual([
      { version: 4, generated: 500, distinct: 500 },
      { version: 7, generated: 500, distinct: 500 },
    ]),
  );
});

describe("UUID conversion (Buffer / BigInt)", () => {
  const U = "c232ab00-9414-11ec-b3c8-9f6bdeced846";
  const B = Buffer.from(hexOf(U), "hex");
  const N = BigInt("0x" + hexOf(U));
  const baseN = (a: string) => {
    let n = N,
      out = "";
    while (n) {
      out = a[Number(n % BigInt(a.length))] + out;
      n /= BigInt(a.length);
    }
    return out;
  };
  const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const ms = Buffer.from([B[3], B[2], B[1], B[0], B[5], B[4], B[7], B[6], ...B.subarray(8)]); // .NET Guid.ToByteArray order
  const pair = (to: string, from: string, value: string, o: Record<string, unknown> = {}) => {
    eq(to, "Buffer/BigInt", { input: U, ...o }, value);
    eq(from, "Buffer/BigInt", { input: value }, U);
  };
  eq("uuid-to-uppercase", "toUpperCase", { input: U }, U.toUpperCase());
  eq("uuid-to-lowercase", "toLowerCase", { input: U.toUpperCase() }, U);
  pair("uuid-to-compact-format", "compact-uuid-to-standard-format", hexOf(U));
  pair("uuid-to-urn", "urn-to-uuid", "urn:uuid:" + U);
  pair("uuid-to-guid", "guid-to-uuid", `{${U.toUpperCase()}}`, { format: "B", uppercase: true });
  pair("uuid-to-binary", "binary-to-uuid", [...B].map((x) => x.toString(2).padStart(8, "0")).join(" "));
  pair("uuid-to-hexadecimal", "hexadecimal-to-uuid", "0x" + hexOf(U));
  pair("uuid-to-base64", "base64-to-uuid", B.toString("base64"));
  pair("uuid-to-base64url", "base64url-to-uuid", B.toString("base64url"));
  pair("uuid-to-base58", "base58-to-uuid", baseN(B58));
  pair("uuid-to-base62", "base62-to-uuid", baseN(B62));
  pair("uuid-to-integer", "integer-to-uuid", N.toString());
  pair("uuid-to-byte-array", "byte-array-to-uuid", `[${[...B].join(", ")}]`);
  pair("uuid-to-sql-binary", "sql-binary-to-uuid", "0x" + hexOf(U).toUpperCase(), { dialect: "mysql" });
  eq(
    "uuid-byte-order-converter",
    ".NET Guid byte order",
    { input: U },
    ms.toString("hex").replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5"),
  );
  eq("uuid-v1-to-uuid-v6-converter", "RFC9562 A.1/A.5", { input: U }, "1ec9414c-232a-6b00-b3c8-9f6bdeced846");
  eq("uuid-v1-to-uuid-v6-converter", "RFC9562 A.1/A.5", { input: "1ec9414c-232a-6b00-b3c8-9f6bdeced846", direction: "v6-to-v1" }, U);
  for (const slug of [
    "compact-uuid-to-standard-format",
    "urn-to-uuid",
    "hexadecimal-to-uuid",
    "base64-to-uuid",
    "base58-to-uuid",
    "binary-to-uuid",
  ])
    rejects(slug, { input: "xyz!" });
  rejects("integer-to-uuid", { input: (1n << 128n).toString() });
});

describe("UUID analysis", () => {
  const V1 = "c232ab00-9414-11ec-b3c8-9f6bdeced846";
  const V7 = "017f22e2-79b0-7cc3-98c4-dc0c0c07398f";
  const BAD = "not-a-uuid";
  obj("uuid-validator", "RFC9562 layout", { input: `${V1}\n${V7}\n${BAD}` }, { total: 3, valid: 2, invalid: 1 });
  obj("uuid-version-detector", "RFC9562 A", { input: `${V1}\n${V7}` }, { results: [{ version: 1 }, { version: 7 }] });
  obj(
    "uuid-variant-detector",
    "variant bits",
    { input: `${V1}\n00000000-0000-4000-c000-000000000000` },
    { results: [{ variant: "rfc9562" }, { variant: expect.stringMatching(/microsoft/i) }] },
  );
  obj("uuid-inspector", "RFC9562 A.1", { input: V1 }, { version: 1, timestampUnixMs: T, nodeHex: "9f6bdeced846", clockSeq: 0x33c8 });
  obj("uuid-parser", "RFC9562 A.1", { input: V1 }, { hex: hexOf(V1), version: 1, groups: V1.split("-") });
  obj("uuid-timestamp-extractor", "RFC9562 A.1/A.6", { input: `${V1}\n${V7}` }, { results: [{ unixMs: T }, { unixMs: T }] });
  obj(
    "uuid-namespace-inspector",
    "RFC9562 A.4",
    { input: "2ed6657d-e927-568b-95e1-2665a8aea6a2", names: "www.example.com\nexample.org" },
    { results: [{ version: 5, matches: [{ namespace: "dns", name: "www.example.com" }] }] },
  );
  obj("uuid-format-checker", "hand", { input: `${V1}\n${V1.toUpperCase()}` }, { total: 2, canonical: 1 });
  obj("uuid-comparison", "hand: same value", { input: `${V1}\n${hexOf(V1).toUpperCase()}` }, { equal: true });
  obj(
    "uuid-comparison",
    "hand: differ",
    { input: `${V1}\n${V7}` },
    { equal: false, byteOrder: expect.stringMatching(/after|greater|b\b|>|a-after|first/i) },
  );
  obj(
    "uuid-duplicate-finder",
    "count by hand",
    { input: `${V1}\n${V1.toUpperCase()}\n${V7}` },
    { total: 3, distinct: 2, duplicateValues: 1 },
  );
  eq("uuid-duplicate-remover", "hand", { input: `${V1}\n${V1.toUpperCase()}\n${V7}` }, `${V1}\n${V7}`);
  eq("uuid-sorter", "byte order by hand", { input: `${V1}\n${V7}` }, `${V7}\n${V1}`);
  obj(
    "uuid-statistics-analyzer",
    "count by hand",
    { input: `${V1}\n${V7}\n${V7}\n${BAD}` },
    { total: 4, valid: 3, invalid: 1, distinct: 2, byVersion: { "1": 1, "7": 2 } },
  );
  k("uuid-collision-probability-calculator", "birthday bound 1-exp(-n^2/2^123)", { count: 1e9 }, (r) =>
    expect(r.probabilityOfAnyCollision / -Math.expm1(-1e18 / 2 ** 123)).toBeCloseTo(1, 6),
  );
  k("uuid-storage-size-calculator", "16 bytes per key", { rows: 1000, secondaryIndexes: 0, childTables: 0, childRows: 0 }, (r) =>
    expect(JSON.stringify(r)).toMatch(/\b16000\b|15\.6(25)? ?Ki?B|16(\.0)? ?KB/),
  );
});

describe("lists and bulk", () => {
  const A = "b\na\nb\nc";
  obj("id-duplicate-finder", "count by hand", { input: A }, { total: 4, unique: 3 });
  eq("id-duplicate-remover", "hand", { input: A }, "b\na\nc");
  eq("id-list-sorter", "Array.sort", { input: "b\nc\na" }, "a\nb\nc");
  eq("id-list-merger", "set union", { input: "a\nb\n---\nb\nc" }, "a\nb\nc");
  eq("id-list-merger", "set intersection", { input: "a\nb\n---\nb\nc", mode: "intersection" }, "b");
  k("id-list-randomizer", "same multiset", { input: "a\nb\nc\nd\ne" }, (r) => expect(lines(r).sort()).toEqual(["a", "b", "c", "d", "e"]));
  has("id-list-splitter", "chunks of 2", { input: "a\nb\nc", value: 2, labels: false }, /a\nb\n\s*[^a-z]*\n?c/);
  eq("id-list-to-csv", "RFC4180", { input: "a\nb,c" }, 'id\na\n"b,c"');
  k("id-list-to-json", "JSON.parse", { input: "a\nb" }, (r) => expect(JSON.parse(s(r))).toEqual(["a", "b"]));
  has("id-list-to-sql-insert", "SQL quoting by hand", { input: "a\nO'x" }, `INSERT INTO "ids" ("id") VALUES`, "('a')", "('O''x')");
  eq("id-list-to-text", "hand", { input: "a\nb", separator: "comma-space" }, "a, b");
  eq("id-list-filter", "length filter", { input: "aa\nb", minLength: 2 }, "aa");
  eq("id-prefix-remover", "hand", { input: "urn:uuid:abc\nxyz", prefix: "urn:uuid:" }, "abc\nxyz");
  eq("id-suffix-remover", "hand", { input: "a.json\nb", suffix: ".json" }, "a\nb");
  eq("bulk-id-formatter", "hand", { input: "a\nb", prefix: "x-", quote: "single", separator: "comma" }, "'x-a','x-b'");
  eq(
    "bulk-id-converter",
    "toUpperCase",
    { input: "abc\ndef", operation: "to-hex", kind: "auto" },
    `${Buffer.from("abc").toString("hex")}\n${Buffer.from("def").toString("hex")}`,
  );
  has("bulk-id-comparison", "set difference", { input: "a\nb", listB: "b\nc", view: "only-a" }, /^a\s*$/);
  obj(
    "bulk-id-validator",
    "RFC9562",
    { input: "c232ab00-9414-11ec-b3c8-9f6bdeced846\nnope", kind: "uuid" },
    { total: 2, valid: 1, invalid: 1 },
  );
  obj("id-length-analyzer", "count by hand", { input: "a\nbbb" }, { count: 2, min: 1, max: 3 });
  has("id-frequency-analyzer", "count by hand", { input: "a\nb\na" }, /"a"[^}]*2/);
  has("id-format-detector", "RFC9562", { input: "c232ab00-9414-11ec-b3c8-9f6bdeced846" }, /uuid/i);
  eq(
    "id-pattern-extractor",
    "UUID in text",
    { input: "id=c232ab00-9414-11ec-b3c8-9f6bdeced846; x" },
    "c232ab00-9414-11ec-b3c8-9f6bdeced846",
  );
  k("id-entropy-calculator", "length*log2(alphabet)", { input: "abcdefghij", alphabetSize: 64, length: 10 }, (r) =>
    expect(JSON.stringify(r)).toMatch(/\b60(\.0+)?\b/),
  );
  k("id-uniqueness-probability-calculator", "birthday bound", { bits: 64, values: 1e6 }, (r) =>
    expect(JSON.stringify(r)).toMatch(/2\.71\d*e-8/i),
  );
  obj("id-collision-analyzer", "count by hand", { input: "a\nb\na" }, { total: 3 });
});

describe("random ID generators: length, alphabet, uniqueness", () => {
  const gen: [string, Record<string, unknown>, RegExp][] = [
    ["alphabetic-id-generator", { length: 12 }, /^[A-Z]{12}$/],
    ["alphanumeric-id-generator", { length: 16 }, /^[A-Za-z0-9]{16}$/],
    ["ambiguous-character-free-id-generator", { length: 20 }, /^(?!.*[0Oo1lI|])[A-Z0-9]{20}$/],
    ["base32-id-generator", { length: 16 }, /^[A-Z2-7]{16}$/],
    ["base36-id-generator", { length: 12 }, /^[0-9a-z]{12}$/],
    ["base58-id-generator", { length: 22 }, /^[1-9A-HJ-NP-Za-km-z]{22}$/],
    ["base62-id-generator", { length: 22 }, /^[0-9A-Za-z]{22}$/],
    ["binary-id-generator", { length: 32 }, /^[01]{32}$/],
    ["bulk-random-id-generator", { length: 12 }, /^[0-9A-Za-z]{12}$/],
    ["case-insensitive-id-generator", { length: 16 }, /^[0-9a-z]{16}$/],
    ["case-sensitive-id-generator", { length: 22 }, /^[0-9A-Za-z]{22}$/],
    ["custom-alphabet-id-generator", { length: 12, alphabet: "XYZ789" }, /^[XYZ789]{12}$/],
    ["custom-nano-id-generator", { length: 10, alphabet: "0123456789ABCDEF" }, /^[0-9A-F]{10}$/],
    ["fixed-length-id-generator", { length: 8, charset: "digits" }, /^\d{8}$/],
    ["hexadecimal-id-generator", { length: 32 }, /^[0-9a-f]{32}$/],
    ["nano-id-generator", { length: 21 }, /^[A-Za-z0-9_-]{21}$/],
    ["numeric-id-generator", { length: 10, noLeadingZero: true }, /^[1-9]\d{9}$/],
    ["pattern-based-id-generator", { pattern: "ORD-####-AAAA" }, /^ORD-\d{4}-[A-Z]{4}$/],
    ["prefix-id-generator", { prefix: "usr_", length: 16 }, /^usr_[0-9a-z]{16}$/],
    ["suffix-id-generator", { suffix: "-dev", length: 16 }, /^[0-9a-z]{16}-dev$/],
    ["random-id-generator", { length: 16 }, /^[0-9A-Za-z]{16}$/],
    ["regex-based-id-generator", { pattern: "[A-Z]{3}-[0-9]{4}" }, /^[A-Z]{3}-[0-9]{4}$/],
    ["short-unique-id-generator", { length: 8 }, /^[0-9A-Za-z]{8}$/],
    ["url-safe-id-generator", { length: 21 }, /^[A-Za-z0-9][A-Za-z0-9_-]{19}[A-Za-z0-9]$/],
    ["variable-length-id-generator", { minLength: 6, maxLength: 12 }, /^[0-9A-Za-z]{6,12}$/],
    ["human-readable-id-generator", { digits: 3 }, /^[a-z]+-[a-z]+-\d{3}$/],
    ["cryptographically-secure-id-generator", { entropyBits: 128, encoding: "hex" }, /^[0-9a-f]{32}$/],
    ["trace-id-generator", {}, /^[0-9a-f]{32}$/],
    ["span-id-generator", {}, /^[0-9a-f]{16}$/],
    ["session-id-generator", { bits: 192 }, /^[A-Za-z0-9_-]{32}$/],
    ["cuid2-generator", { length: 24 }, /^[a-z][a-z0-9]{23}$/],
  ];
  for (const [slug, o, re] of gen)
    k(slug, "format and distinctness of 50", { ...o, count: 50 }, (r) => {
      const l = lines(r);
      expect(l).toHaveLength(50);
      expect(new Set(l).size).toBe(50);
      for (const x of l) expect(x).toMatch(re);
    });
});

describe("time-sortable IDs decoded independently", () => {
  const crock = (x: string) => [...x.toUpperCase()].reduce((n, c) => n * 32n + BigInt("0123456789ABCDEFGHJKMNPQRSTVWXYZ".indexOf(c)), 0n);
  const b32hex = (x: string) => [...x].reduce((n, c) => n * 32n + BigInt("0123456789abcdefghijklmnopqrstuv".indexOf(c)), 0n);
  const base62 = (x: string) =>
    [...x].reduce((n, c) => n * 62n + BigInt("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz".indexOf(c)), 0n);
  const fire = (x: string) =>
    [...x.slice(0, 8)].reduce(
      (n, c) => n * 64n + BigInt("-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz".indexOf(c)),
      0n,
    );
  const each = (slug: string, oracle: string, o: Record<string, unknown>, decode: (x: string) => number, len: number) =>
    k(slug, oracle, { timestamp: T, count: 4, ...o }, (r) => {
      const l = lines(r);
      expect(new Set(l).size).toBe(4);
      for (const x of l) {
        expect(x.length).toBe(len);
        expect(decode(x)).toBe(T);
      }
    });
  const ulidT = (x: string) => Number(crock(x.slice(0, 10)));
  each("ulid-generator", "Crockford decode", {}, ulidT, 26);
  each("monotonic-ulid-generator", "Crockford decode", {}, ulidT, 26);
  each("time-sortable-id-generator", "Crockford decode", {}, ulidT, 26);
  each("tsid-generator", "Crockford decode, epoch 2020", {}, (x) => Number(crock(x) >> 22n) + 1577836800000, 13);
  each("objectid-generator", "4-byte seconds", {}, (x) => parseInt(x.slice(0, 8), 16) * 1000, 24);
  each("mongodb-objectid-generator", "4-byte seconds", {}, (x) => parseInt(x.slice(0, 8), 16) * 1000, 24);
  each("xid-generator", "base32hex seconds", {}, (x) => Number(b32hex(x) >> 68n) * 1000, 20);
  each("ksuid-generator", "base62 decode, epoch 1400000000", {}, (x) => (Number(base62(x) >> 128n) + 1400000000) * 1000, 27);
  each("firebase-push-id-generator", "push-id alphabet decode", {}, (x) => Number(fire(x)), 20);
  each("flake-id-generator", "64-bit ms prefix", {}, (x) => parseInt(x.slice(0, 16), 16), 32);
  each(
    "snowflake-id-generator",
    "BigInt >> 22 + twitter epoch",
    { workerId: 7, datacenterId: 1 },
    (x) => Number(BigInt(x) >> 22n) + 1288834974657,
    19,
  );
  each(
    "instagram-style-id-generator",
    "BigInt >> 23 + instagram epoch",
    { shardId: 1341 },
    (x) => Number(BigInt(x) >> 23n) + 1314220021721,
    19,
  );
  each("sonyflake-id-generator", "10ms units since 2014-09-01", { machineId: 1 }, (x) => Number(BigInt(x) >> 24n) * 10 + 1409529600000, 18);
  each("cuid-generator", "base36 ms after c", {}, (x) => parseInt(x.slice(1, 9), 36), 25);
  each(
    "typeid-generator",
    "UUIDv7 time in suffix",
    { prefix: "user" },
    (x) => {
      expect(x.startsWith("user_")).toBe(true);
      return Number(crock(x.slice(5)) >> 80n);
    },
    31,
  );
  k(
    "distributed-unique-id-generator",
    "BigInt decode of snowflake",
    { scheme: "snowflake", count: 6, nodes: 3, firstNode: 1, timestamp: T },
    (r) => {
      const l = lines(r);
      expect(new Set(l).size).toBe(6);
      expect(new Set(l.map((x: string) => Number((BigInt(x) >> 12n) & 1023n)))).toEqual(new Set([1, 2, 3]));
      for (const x of l) expect(Number(BigInt(x) >> 22n) + 1288834974657).toBe(T);
    },
  );

  const SF = "1541815603606036480";
  const sfMs = Number(BigInt(SF) >> 22n) + 1288834974657;
  obj("snowflake-timestamp-extractor", "BigInt", { input: SF }, { timestampMs: sfMs });
  obj(
    "snowflake-worker-id-extractor",
    "BigInt",
    { input: SF },
    {
      datacenterId: Number((BigInt(SF) >> 17n) & 31n),
      workerId: Number((BigInt(SF) >> 12n) & 31n),
      node: Number((BigInt(SF) >> 12n) & 1023n),
    },
  );
  obj("snowflake-sequence-extractor", "BigInt", { input: String(BigInt(SF) + 5n) }, { sequence: 5 });
  has("snowflake-id-decoder", "BigInt", { input: SF }, String(sfMs));
  rejects("snowflake-id-decoder", { input: "abc" });
  has("sonyflake-id-decoder", "hand-built value", { input: String((100n << 24n) | (3n << 16n) | 7n) }, "1409529601000", /7/);
  obj("ulid-timestamp-extractor", "ULID spec example", { input: "01ARYZ6S41TSV4RRFFQ69G5FAV" }, { timestampMs: ulidT("01ARYZ6S41") });
  obj("ulid-validator", "ULID spec", { input: "01ARYZ6S41TSV4RRFFQ69G5FAV\n81ARYZ6S41TSV4RRFFQ69G5FAV\nnope" }, { total: 3, valid: 1 });
  has("tsid-decoder", "Crockford decode", { input: "0AXRTR4QD0M8F" }, String(Number(crock("0AXRTR4QD0M8F") >> 22n) + 1577836800000));
  obj("objectid-timestamp-extractor", "4-byte seconds", { input: "507f1f77bcf86cd799439011" }, { timestampMs: 0x507f1f77 * 1000 });
  obj("objectid-validator", "24 hex", { input: "507f1f77bcf86cd799439011\n507f1f77bcf86cd79943901" }, { valid: 1, invalid: 1 });
  obj(
    "ksuid-timestamp-extractor",
    "segmentio README example",
    { input: "0ujtsYcgvSTl8PAuAdqWYSMnLOv" },
    { timestampMs: 1507608047000, payloadHex: "b5a1cd34b5f99d1154fb6853345c9735" },
  );
  obj("ksuid-validator", "segmentio README example", { input: "0ujtsYcgvSTl8PAuAdqWYSMnLOv\nnope" }, { valid: 1, invalid: 1 });
  has("xid-decoder", "rs/xid README example", { input: "9m4e2mr0ui3e8a215n4g" }, "1300816219000", "4271561");
  obj("xid-validator", "rs/xid alphabet", { input: "9m4e2mr0ui3e8a215n4g\n9M4E2MR0UI3E8A215N4G" }, { valid: 1, invalid: 1 });
  obj(
    "cuid-validator",
    "base36 ms",
    { input: "cjld2cjxh0000qzrmn831i7rn\nxx" },
    { valid: 1, items: [{ timestampMs: parseInt("jld2cjxh", 36) }, {}] },
  );
  obj("cuid2-validator", "cuid2 alphabet", { input: "tz4a98xxat96iws9zmbrgj3a\nTZ4A98" }, { valid: 1, invalid: 1 });
  obj("nano-id-validator", "21 url-safe chars", { input: "V1StGXR8_Z5jdHi6B-myT\nbad space id here!!!!" }, { valid: 1, invalid: 1 });
  obj(
    "typeid-validator",
    "TypeID spec",
    { input: "user_01h2e8kqvbfwea724h75qc655w\nUser_01h2e8kqvbfwea724h75qc655w" },
    { valid: 1, invalid: 1 },
  );
  has(
    "typeid-decoder",
    "UUIDv7 bytes of suffix",
    { input: "user_01h2e8kqvbfwea724h75qc655w" },
    "user",
    crock("01h2e8kqvbfwea724h75qc655w")
      .toString(16)
      .padStart(32, "0")
      .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5"),
  );
  has(
    "firebase-push-id-decoder",
    "push-id alphabet decode",
    { input: "-MwXsbakhdchh_5AzeRA" },
    String(Number(fire("-MwXsbakhdchh_5AzeRA"))),
  );
  obj(
    "distributed-id-comparison",
    "Crockford decode",
    { input: "01ARYZ6S41TSV4RRFFQ69G5FAV\n01BX5ZZKBKACTAV9WEVGEMMVRY" },
    { items: [{ timestampMs: ulidT("01ARYZ6S41") }, { timestampMs: ulidT("01BX5ZZKBK") }] },
  );
  obj(
    "distributed-id-format-detector",
    "known specimens",
    { input: "01ARYZ6S41TSV4RRFFQ69G5FAV\n507f1f77bcf86cd799439011" },
    { items: [{ matches: ["ulid"] }, { matches: ["objectid"] }] },
  );
  k("distributed-id-collision-calculator", "birthday bound 80 bits", { scheme: "ulid", ids: 1e6 }, (r) =>
    expect(Number(r.probabilityOfAtLeastOneCollision) / ((1e6 * (1e6 - 1)) / 2 ** 81)).toBeCloseTo(1, 3),
  );
  obj(
    "distributed-id-capacity-calculator",
    "2^bits",
    { layout: "twitter" },
    { nodes: "1024", idsPerNodePerUnit: "4096", idsPerSecondPerNode: "4096000" },
  );
  obj(
    "snowflake-epoch-calculator",
    "BigInt <<22",
    { at: "2022-06-28T00:00:00Z" },
    { firstIdOfThatMillisecond: (BigInt(Date.UTC(2022, 5, 28) - 1288834974657) << 22n).toString() },
  );
  has("hashids-encoder-decoder", "hashids.org example", { input: "12345", salt: "this is my salt" }, /^NkK9\s*$/);
  has("hashids-encoder-decoder", "hashids.org example", { input: "NkK9", salt: "this is my salt", mode: "decode" }, /12345/);
  has("sqids-encoder-decoder", "sqids.org example", { input: "1,2,3" }, /^86Rf07\s*$/);
  has("sqids-encoder-decoder", "sqids.org example", { input: "86Rf07", mode: "decode" }, /1\D+2\D+3/);
});

describe("check digits and barcodes (published examples)", () => {
  const calc = (slug: string, payload: string, full: string) =>
    obj(slug, "published example / hand sum", { input: payload }, { output: full });
  calc("luhn-check-digit-calculator", "7992739871", "79927398713");
  calc("damm-check-digit-calculator", "572", "5724");
  calc("verhoeff-check-digit-calculator", "236", "2363");
  const val = (slug: string, good: string, bad: string, extra: Record<string, unknown> = {}) =>
    k(slug, "published example", { input: `${good}\n${bad}`, mode: "validate", ...extra }, (r) =>
      expect(r).toMatchObject({ total: 2, ok: 1, failed: 1 }),
    );
  val("luhn-validator", "79927398713", "79927398710");
  val("damm-validator", "5724", "5727");
  val("verhoeff-validator", "2363", "2364");
  val("ean-13-generator-validator", "4006381333931", "4006381333932");
  val("ean-8-generator-validator", "96385074", "96385075");
  val("upc-a-generator-validator", "036000291452", "036000291453");
  val("upc-e-generator-validator", "04252614", "04252615");
  val("isbn-10-generator-validator", "0306406152", "0306406153");
  val("isbn-13-generator-validator", "9780306406157", "9780306406158");
  val("issn-generator-validator", "0317-8471", "0317-8472");
  val("gtin-generator-validator", "00012345600012", "00012345600013", { length: "14" });
  val("sscc-generator-validator", "106141411234567897", "106141411234567890");
  has("isbn-10-to-isbn-13-converter", "ISBN manual example", { input: "0306406152" }, "9780306406157");
  has("isbn-10-to-isbn-13-converter", "ISBN manual example", { input: "9780306406157", direction: "to10" }, "0306406152");
  has("gs1-check-digit-calculator", "GS1 manual: 629104150021 -> 3", { input: "629104150021" }, "6291041500213");
  const mod10 = (d: string) => [...d].reverse().reduce((a, c, i) => a + Number(c) * (i % 2 ? 1 : 3), 0);
  obj(
    "modulo-10-check-digit-calculator",
    "hand 3,1 weights",
    { input: "629104150021" },
    { output: "629104150021" + ((10 - (mod10("629104150021") % 10)) % 10) },
  );
  obj(
    "modulo-11-check-digit-calculator",
    "ISBN-10 weights by hand",
    { input: "030640615", weights: "2,3,4,5,6,7,8,9,10" },
    { output: "0306406152" },
  );
  obj(
    "custom-check-digit-generator",
    "hand 1,2,3 weights",
    { input: "123" },
    { output: "123" + ((10 - ((3 * 1 + 2 * 2 + 1 * 3) % 10)) % 10) },
  );
});

describe("templated business IDs (fixed date 2026-03-05, expected by hand)", () => {
  const d = { date: "2026-03-05", count: 2 };
  const seq: [string, string, string, Record<string, unknown>?][] = [
    ["asset-id-generator", "AST-26-00001", "AST-26-00002"],
    ["custom-sequence-generator", "2026-03-0001", "2026-03-0002"],
    ["customer-id-generator", "CUS-000001", "CUS-000002"],
    ["daily-sequence-generator", "20260305-0001", "20260305-0002"],
    ["date-based-id-generator", "20260305-0001", "20260305-0002"],
    ["document-reference-generator", "DOC/2026/MAR/0001", "DOC/2026/MAR/0002"],
    ["employee-id-generator", "EMP-26-0001", "EMP-26-0002"],
    ["invoice-number-generator", "INV-2026-000001", "INV-2026-000002"],
    ["monthly-sequence-generator", "202603-0001", "202603-0002"],
    ["payment-reference-generator", "PAY-20260305-00001", "PAY-20260305-00002"],
    ["product-id-generator", "PRD-000001", "PRD-000002"],
    ["receipt-number-generator", "RCT-20260305-0001", "RCT-20260305-0002"],
    ["student-id-generator", "STU-26-00001", "STU-26-00002"],
    ["ticket-id-generator", "SUP-1001", "SUP-1002"],
    ["year-based-id-generator", "2026-00001", "2026-00002"],
    ["batch-id-generator", "BATCH-20260305-01", "BATCH-20260305-02"],
    ["timestamp-based-id-generator", `T${Date.UTC(2026, 2, 5)}-001`, `T${Date.UTC(2026, 2, 5)}-002`],
  ];
  for (const [slug, a, b] of seq) eq(slug, "hand expansion of template", d, `${a}\n${b}`);
  eq("sequential-number-generator", "hand", { count: 3, startAt: 8, step: 2, padding: 3 }, "008\n010\n012");
  eq("incremental-id-generator", "hand", { count: 2, lastId: "ID-0009", prefix: "ID-" }, "ID-0010\nID-0011");
  const rnd: [string, RegExp][] = [
    ["booking-reference-generator", /^[A-Z0-9]{6}$/],
    ["correlation-id-generator", /^cid-20260305-[0-9a-f]{16}$/],
    ["event-id-generator", new RegExp(`^evt_${Date.UTC(2026, 2, 5)}_[0-9a-z]{8}$`)],
    ["file-id-generator", /^file_2026_03_[0-9a-z]{14}$/],
    ["job-id-generator", /^job_[0-9a-z]{12}$/],
    ["notification-id-generator", /^NTF-20260305-[A-Z0-9]{8}$/],
    ["order-id-generator", /^ORD-20260305-[A-Z0-9]{5}$/],
    ["request-id-generator", /^req_[0-9a-z]{20}$/],
    ["sku-generator", /^[A-Z]{3}-0000[12]$/],
    ["transaction-id-generator", new RegExp(`^TXN-${Date.UTC(2026, 2, 5)}-[0-9A-F]{6}$`)],
  ];
  for (const [slug, re] of rnd)
    k(slug, "hand expansion of template", d, (r) => {
      expect(new Set(lines(r)).size).toBe(2);
      for (const x of lines(r)) expect(x).toMatch(re);
    });
  k("message-id-generator", "RFC5322 msg-id with fixed date", { date: "2026-03-05", domain: "example.com", count: 2 }, (r) => {
    for (const x of lines(r)) expect(x).toMatch(/^<20260305000000\.[0-9a-z]{20}@example\.com>$/);
  });
});

describe("SQL and Redis generators that can be executed or parsed locally", () => {
  const sqlite = (sql: string) => execFileSync("sqlite3", [":memory:"], { input: sql }).toString();
  for (const style of ["rowid", "autoincrement", "uuid-text", "hex-random-128"])
    it(`[sqlite-id-generator] real sqlite3 executes the ${style} DDL`, async () => {
      const sql = s(await run("sqlite-id-generator", { style }));
      expect(() => sqlite(sql)).not.toThrow();
      expect(sqlite(`${sql}\nSELECT count(*) FROM sqlite_master WHERE name='notes';`).trim().split("\n").pop()).toBe("1");
    });
  has("redis-stream-id-generator", "XADD syntax: ms-seq ids", { timestamp: T, count: 2, format: "ids" }, `${T}-0`, `${T}-1`);
  has("redis-id-generator", "INCR command", {}, /INCR "id:orders"/);
});

describe("generated code actually runs", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "kat-code-"));
  const want = `${nameUuid(5, DNS, "www.example.com")}`;
  const file = (name: string, content: string) => {
    const p = path.join(dir, name);
    writeFileSync(p, content);
    return p;
  };
  const sh = (cmd: string, args: string[]) =>
    execFileSync(cmd, args, { cwd: dir, timeout: 150000, stdio: ["pipe", "pipe", "pipe"] })
      .toString()
      .trim()
      .split("\n");
  const check = (out: string[]) => {
    expect(out[0]).toBe(want);
    expect(out[1]).toMatch(V4ISH("4"));
    expect(out[2]).toMatch(V4ISH("7"));
  };
  it("[python-uuid-code-generator] python3 runs v4/v5/v7", async () => {
    file("gen_py.py", s(await run("python-uuid-code-generator", { source: "manual" })));
    file("main.py", 'from gen_py import *\nprint(uuid_v5("www.example.com"))\nprint(uuid_v4())\nprint(uuid_v7())\n');
    check(sh("python3", ["main.py"]));
  });
  it("[ruby-uuid-code-generator] ruby runs v4/v5/v7", async () => {
    file("gen_rb.rb", s(await run("ruby-uuid-code-generator", {})));
    file("main.rb", 'require "./gen_rb"\nputs UuidTools.uuid_v5("www.example.com")\nputs UuidTools.uuid_v4\nputs UuidTools.uuid_v7\n');
    check(sh("ruby", ["main.rb"]));
  });
  for (const [slug, ext] of [
    ["javascript-uuid-code-generator", "mjs"],
    ["typescript-uuid-code-generator", "mts"],
  ] as const)
    it(`[${slug}] node runs v4/v5/v7`, async () => {
      file(`gen_${ext}.${ext}`, s(await run(slug, {})));
      file(
        `main_${ext}.mjs`,
        `import { uuidV4, uuidV5, uuidV7 } from "./gen_${ext}.${ext}";\nconsole.log(uuidV5("www.example.com"));console.log(uuidV4());console.log(uuidV7());\n`,
      );
      check(sh("node", [`main_${ext}.mjs`]));
    });
  it("[java-uuid-code-generator] javac + java run v4/v5/v7", async () => {
    file("UuidTools.java", s(await run("java-uuid-code-generator", {})));
    file(
      "Main.java",
      'import com.example.ids.UuidTools;\npublic class Main { public static void main(String[] a) { System.out.println(UuidTools.uuidV5(UuidTools.NAMESPACE_DNS, "www.example.com")); System.out.println(UuidTools.uuidV4()); System.out.println(UuidTools.uuidV7()); } }\n',
    );
    sh("javac", ["-d", "out", "UuidTools.java", "Main.java"]);
    check(sh("java", ["-cp", "out", "Main"]));
  }, 180000);
  it("[swift-uuid-code-generator] swiftc runs v4/v5/v7", async () => {
    file("gen.swift", s(await run("swift-uuid-code-generator", {})));
    file(
      "main.swift",
      'print(uuidV5(name: "www.example.com").uuidString.lowercased())\nprint(uuidV4().uuidString.lowercased())\nprint(uuidV7().uuidString.lowercased())\n',
    );
    sh("swiftc", ["-o", "sw", "gen.swift", "main.swift"]);
    check(sh(path.join(dir, "sw"), []));
  }, 180000);
  it("[ulid-generator-code] node runs the TypeScript ULID generator", async () => {
    file("ulid.mts", s(await run("ulid-generator-code", {})));
    file(
      "u.mjs",
      `import { UlidGenerator, decodeUlidTime } from "./ulid.mts";\nconst g = new UlidGenerator(); const a = g.next(${T}); const b = g.next(${T});\nconsole.log(a); console.log(b); console.log(decodeUlidTime(a));\n`,
    );
    const [a, b, t] = sh("node", ["u.mjs"]);
    expect(a).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(a.slice(0, 10)).toBe("01FWHE4YDG");
    expect(b > a).toBe(true);
    expect(Number(t)).toBe(T);
  });
  it("[snowflake-id-generator-code] node runs the TypeScript Snowflake generator", async () => {
    file("sf.mts", s(await run("snowflake-id-generator-code", {})));
    file(
      "s.mjs",
      `import { SnowflakeGenerator } from "./sf.mts";\nconst g = new SnowflakeGenerator(5, 1288834974657, () => ${T}); console.log(String(g.nextId())); console.log(String(g.nextId()));\n`,
    );
    const out = sh("node", ["s.mjs"]);
    const base = (BigInt(T - 1288834974657) << 22n) | (5n << 12n);
    expect(out).toEqual([String(base), String(base + 1n)]);
  });
});

describe("framework snippets run, bulk and Excel", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "kat-snip-"));
  const sh = (cmd: string, args: string[]) =>
    execFileSync(cmd, args, { cwd: dir, timeout: 150000, stdio: ["pipe", "pipe", "pipe"] })
      .toString()
      .trim()
      .split("\n");
  const base = (BigInt(T - 1288834974657) << 22n) | (1n << 12n);
  it("[distributed-id-generator-code] python3 builds the expected snowflake", async () => {
    writeFileSync(path.join(dir, "sf.py"), s(await run("distributed-id-generator-code", { language: "python" })));
    writeFileSync(
      path.join(dir, "m.py"),
      `from sf import *\ng = SnowflakeGenerator(1, 1288834974657, lambda: ${T})\nprint(g.next_id())\nprint(g.next_id())\n`,
    );
    expect(sh("python3", ["m.py"])).toEqual([String(base), String(base + 1n)]);
  });
  it("[distributed-id-generator-code] javac accepts the Java version", async () => {
    writeFileSync(path.join(dir, "SnowflakeIdGenerator.java"), s(await run("distributed-id-generator-code", { language: "java" })));
    expect(() => sh("javac", ["-d", "o1", "SnowflakeIdGenerator.java"])).not.toThrow();
  }, 180000);
  it("[nano-id-generator-code] python3 and javac produce 21 url-safe chars", async () => {
    writeFileSync(path.join(dir, "nano.py"), s(await run("nano-id-generator-code", { language: "python" })));
    writeFileSync(path.join(dir, "n.py"), "from nano import nanoid\nprint(nanoid())\nprint(nanoid(10))\n");
    const [a, b] = sh("python3", ["n.py"]);
    expect(a).toMatch(/^[A-Za-z0-9_-]{21}$/);
    expect(b).toMatch(/^[A-Za-z0-9_-]{10}$/);
    writeFileSync(path.join(dir, "NanoId.java"), s(await run("nano-id-generator-code", { language: "java" })));
    expect(() => sh("javac", ["-d", "o2", "NanoId.java"])).not.toThrow();
  }, 180000);
  it("[nodejs-id-generator-code] node runs newId() as UUIDv7", async () => {
    const parts = s(await run("nodejs-id-generator-code", {})).split(/^----- File: (.+?) -----$/m);
    let main = "";
    for (let i = 1; i < parts.length; i += 2) {
      const p = path.join(dir, "node", parts[i]);
      mkdirSync(path.dirname(p), { recursive: true });
      writeFileSync(p, parts[i + 1]);
      if (parts[i + 1].includes("export function newId")) main = p;
    }
    writeFileSync(path.join(dir, "i.mjs"), `import { newId } from ${JSON.stringify(main)};\nconsole.log(newId());\n`);
    expect(sh("node", ["i.mjs"])[0]).toMatch(V4ISH("7"));
  });
  k("bulk-id-generator", "UUIDv4 layout, distinct", { kind: "uuid-v4", count: 100 }, (r) => {
    expect(new Set(lines(r)).size).toBe(100);
    for (const u of lines(r)) expect(u).toMatch(V4ISH("4"));
  });
  it("[id-list-to-excel] unzip reads header and values from the workbook", async () => {
    const r = await run("id-list-to-excel", { input: "a1\nខ្មែរ", header: "id", sheetName: "ids" });
    const file = path.join(dir, "x.xlsx");
    writeFileSync(file, Buffer.from(await r.blob.arrayBuffer()));
    const xml = execFileSync("unzip", ["-p", file, "xl/*"]).toString();
    for (const x of ["ids", ">id<", ">a1<", ">ខ្មែរ<"]) expect(xml).toContain(x);
  });
});
