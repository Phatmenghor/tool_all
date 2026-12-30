import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "uuid-id-generators";
type Entry = { term: string; description: string; example?: string };
async function entry(slug: string, term: string): Promise<Entry> {
  const { matches } = await run(category, slug, { locale: "en", search: term });
  const row = matches.find((item: Entry) => item.term === term);
  expect(row).toBeDefined();
  return row;
}

const captures = (text: string, pattern: RegExp) => Array.from(text.matchAll(pattern), (match) => Number(match[1]));
const uuidBits = 16 * 8;
const freeBits = uuidBits - 4 - 2; // RFC 9562 version and variant.
const timeBits = 6 * 8;

kat(category, "uuid-v4-vs-uuid-v7", "RFC 9562 layout arithmetic and timestamp collision scope", async () => {
  const slug = "uuid-v4-vs-uuid-v7";
  expect(captures((await entry(slug, "Content")).description, /(\d+)(?: random|-bit| random or counter)/g)).toEqual([
    freeBits,
    timeBits,
    freeBits - timeBits,
  ]);
  // Two generators can choose the same 74 payload bits for a shared timestamp.
  const collision = (await entry(slug, "Collision odds")).description;
  expect(collision.match(/v7 only collides within (.*?), with/)?.[1]).toBe("the same millisecond");
});

kat(category, "uuid-versions-comparison", "RFC 9562 v4, v7 and Gregorian clock-sequence widths", async () => {
  const { description } = await entry("uuid-versions-comparison", "Random bits");
  expect(captures(description, /(?:^|: )(\d+)(?: random bits| bits after|-bit clock sequence)/g)).toEqual([
    freeBits,
    freeBits - timeBits,
    16 - 2,
  ]);
});

kat(category, "uuid-vs-auto-increment", "PostgreSQL INT, BIGINT and RFC UUID byte widths", async () => {
  const { description } = await entry("uuid-vs-auto-increment", "Size");
  expect(captures(description, /(\d+) bytes/g)).toEqual([32 / 8, 64 / 8, uuidBits / 8]);
});

kat(category, "uuid-vs-nano-id", "21 independent characters from a 64-symbol alphabet", async () => {
  const { description } = await entry("uuid-vs-nano-id", "Randomness");
  expect(captures(description, /(?:has |\(|of )(\d+)/g)).toEqual([freeBits, 21 * Math.log2(64), 21, Math.log2(64)]);
});

kat(category, "uuid-vs-snowflake", "12-bit Snowflake sequence and 41-bit timestamp range", async () => {
  const slug = "uuid-vs-snowflake";
  const throughput = (await entry(slug, "Throughput limit")).description;
  expect(captures(throughput, /(\d+) IDs per millisecond/g)).toEqual([2 ** 12]);
  const lifetime = (await entry(slug, "Lifetime")).description;
  expect(captures(lifetime, /(?:with |about |year )(\d+)/g)).toEqual([
    41,
    Math.round(2 ** 41 / (365.25 * 86_400_000) / 10) * 10,
    new Date(2 ** timeBits - 1).getUTCFullYear(),
  ]);
});

kat(category, "uuid-vs-ulid", "ULID and RFC 9562 payload widths", async () => {
  const slug = "uuid-vs-ulid";
  const size = (await entry(slug, "Size")).description;
  expect(
    size
      .match(/(\d+) characters for a UUID and (\d+) for a ULID/)
      ?.slice(1)
      .map(Number),
  ).toEqual([uuidBits / 4 + 4, Math.ceil(uuidBits / 5)]);
  const payload = (await entry(slug, "Random bits")).description;
  expect(captures(payload, /(?:has |because )(\d+)/g)).toEqual([uuidBits - timeBits, freeBits - timeBits, 4 + 2]);
});

kat(category, "xid-reference", "rs/xid example decoded as RFC 4648 base32hex with zero pad bits", async () => {
  const slug = "xid-reference";
  const { example } = await entry(slug, "Text form");
  const alphabet = "0123456789abcdefghijklmnopqrstuv";
  expect(example).toMatch(/^[0-9a-v]{20}$/);
  const encoded = [...example!].reduce((value, digit) => value * 32n + BigInt(alphabet.indexOf(digit)), 0n);
  expect(encoded & 15n).toBe(0n);
  expect((encoded >> 4n).toString(16)).toBe("4d88e15b60f486e428412dc9");
  const capacity = (await entry(slug, "Capacity")).example;
  expect(capacity?.split(" = ")).toEqual(["2^24", (2 ** (3 * 8)).toLocaleString("en-US")]);
});
