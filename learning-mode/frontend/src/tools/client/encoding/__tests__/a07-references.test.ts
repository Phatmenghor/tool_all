import { Buffer, isUtf8 } from "node:buffer";
import { createHash, createHmac } from "node:crypto";
import { gzipSync } from "node:zlib";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "encoding-tools";
type Entry = { term: string; description: string; example: string; notes: string };
const entries = async (slug: string, section: string): Promise<Entry[]> =>
  (await run(category, slug, { section, locale: "en", limit: 1000 })).matches;
const entry = async (slug: string, section: string, term: string): Promise<Entry> => {
  const result = (await entries(slug, section)).find((item) => item.term === term);
  expect(result, term).toBeDefined();
  return result!;
};
const bytes = (buffer: Buffer) => Array.from(buffer, (byte) => byte.toString(16).padStart(2, "0").toUpperCase()).join(" ");

kat(category, "encoding-and-decoding-reference", "Native HTML decoding confirms that listed entity forms are equivalent", async () => {
  const output = await entry("encoding-and-decoding-reference", "glossary", "Entity");
  const references = output.description.match(/&(?:amp|#38|#x26);/g) ?? [];
  expect(references).toHaveLength(3);
  const doc = new DOMParser().parseFromString(references.join(" "), "text/html");
  expect(doc.body.textContent).toBe("& & &");
});

kat(category, "base-encoding-reference", "Node Buffer computes Base16 and Base64 examples", async () => {
  for (const [term, encoding] of [
    ["base16", "hex"],
    ["base64", "base64"],
    ["base64url", "base64url"],
  ] as const) {
    const output = await entry("base-encoding-reference", "encodings", term);
    const encoded = Buffer.from("Hello").toString(encoding);
    expect(output.example).toBe('"Hello" -> ' + (term === "base16" ? encoded.toUpperCase() : encoded));
  }
});

for (const [slug, codec, answers] of [
  ["base64-reference", "base64", ["", "Zg==", "Zm8=", "Zm9v", "Zm9vYg==", "Zm9vYmE=", "Zm9vYmFy"]],
  ["base64url-reference", "base64url", ["", "Zg", "Zm8", "Zm9v", "Zm9vYg", "Zm9vYmE", "Zm9vYmFy"]],
] as const) {
  kat(category, slug, "RFC 4648 vectors and Node Buffer input bytes", async () => {
    const source = ["", "f", "fo", "foo", "foob", "fooba", "foobar"];
    const expected = source.map((value, i) => ({
      term: JSON.stringify(value),
      description: `RFC 4648 test vector: ${codec} = ${answers[i] || "(empty)"}`,
      example: bytes(Buffer.from(value)) || "(empty)",
    }));
    expect(await entries(slug, "vectors")).toMatchObject(expected);
    if (codec === "base64url") {
      const sample = await entry(slug, "differences", "FB FF");
      expect(sample.description).toMatch(/Base64:\s+\+\/8=\s+Base64URL:\s+-_8$/);
    }
  });
}

kat(category, "ascii-reference", "RFC 20 printable ASCII range and code units", async () => {
  const output = await entries("ascii-reference", "printable");
  expect(output.map(({ example }) => example)).toEqual(Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32)));
  expect(output[33]).toMatchObject({ term: "A", notes: "dec 65  hex 41  oct 101  bin 01000001" });
});

kat(category, "unicode-reference", "Native NFD normalisation for the canonically equivalent accented letter", async () => {
  const output = (await run(category, "unicode-reference", { search: "NFD", locale: "en" })).matches.find(
    (item: Entry) => item.term === "Normalization",
  );
  expect(output).toMatchObject({ example: '"\\u00e9".normalize("NFD").length === 2' });
  expect(Array.from("é".normalize("NFD"), (char) => char.codePointAt(0))).toEqual([0x65, 0x301]);
});

kat(category, "utf-8-reference", "Node Buffer encoding of an accented and a supplementary character", async () => {
  for (const value of ["é", "😀"]) {
    const term = "U+" + value.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
    const output = await entry("utf-8-reference", "examples", term);
    expect(output.example).toBe(value);
    expect(output.description).toContain("UTF-8 bytes " + bytes(Buffer.from(value)));
  }
});

kat(category, "utf-16-reference", "Node Buffer UTF-16 little-endian and byte-swapped big-endian", async () => {
  const output = await entry("utf-16-reference", "examples", "U+1F600");
  const utf16 = Buffer.from("😀", "utf16le");
  expect(output.example).toBe("😀");
  expect(output.description).toBe(`surrogate pair D83D DE00; UTF-16BE ${bytes(Buffer.from(utf16).swap16())}; UTF-16LE ${bytes(utf16)}`);
});

kat(category, "utf-32-reference", "Unicode scalar U+1F600 and hand-written UTF-32 bytes", async () => {
  expect(await entry("utf-32-reference", "examples", "U+1F600")).toMatchObject({
    example: "😀",
    description: "UTF-32BE 00 01 F6 00; UTF-32LE 00 F6 01 00",
  });
});

for (const [slug, radix, answer] of [
  ["binary-number-reference", 2, "10100101"],
  ["octal-number-reference", 8, "245"],
  ["hexadecimal-reference", 16, "A5"],
] as const) {
  kat(category, slug, "Hand-computed representation of decimal 165", async () => {
    const output = await entry(slug, "table", "165");
    const representation = /^165 = ([0-9A-F]+)\b/.exec(output.description)?.[1];
    expect(representation).toBe(answer);
    expect(Number.parseInt(representation!, radix)).toBe(165);
  });
}

kat(category, "number-base-conversion-reference", "Hand-conversion of decimal 1000 to five radices", async () => {
  expect(await entry("number-base-conversion-reference", "table", "1000")).toMatchObject({
    description: "bin 1111101000  oct 1750  hex 3E8",
    example: "base 36: RS",
    notes: "base 32: V8",
  });
});

kat(category, "url-encoding-reference", "Native encodeURIComponent encodes U+0020", async () => {
  const matches = (await run(category, "url-encoding-reference", { search: "Percent-encoding", locale: "en" })).matches;
  expect(matches).toEqual(
    expect.arrayContaining([expect.objectContaining({ term: "Percent-encoding", example: encodeURIComponent(" ") })]),
  );
});

for (const dialect of ["html", "xml"] as const) {
  const slug = dialect + "-entity-reference";
  kat(category, slug, "Native DOM decoding of the five predefined entities", async () => {
    const names = ["&amp;", "&lt;", "&gt;", "&quot;", "&apos;"];
    const meta = dialect === "html" ? await entries(slug, "core") : (await run(category, slug, { locale: "en" })).matches;
    const parser = new DOMParser();
    for (const name of names) {
      const decoded = parser
        .parseFromString(`<p>${name}</p>`, dialect === "html" ? "text/html" : "application/xml")
        .querySelector("p")!.textContent;
      expect(meta).toEqual(expect.arrayContaining([expect.objectContaining({ term: name, example: decoded })]));
    }
  });
}

kat(category, "character-encoding-reference", "Node Buffer encodes Latin-1 é as E9", async () => {
  expect(await entry("character-encoding-reference", "western", "ISO-8859-1 (Latin-1)")).toMatchObject({
    example: "é = " + bytes(Buffer.from("é", "latin1")),
  });
});

kat(category, "mime-encoding-reference", "RFC 2047 Base64 encoded-word checked by Node Buffer", async () => {
  expect(await entry("mime-encoding-reference", "headers", "RFC 2047 encoded-word")).toMatchObject({
    example: `=?UTF-8?B?${Buffer.from("café").toString("base64")}?=`,
  });
});

kat(category, "data-uri-reference", "RFC 2397 media type and Node Buffer payload", async () => {
  expect(await entry("data-uri-reference", "syntax", "Base64")).toMatchObject({
    example: `data:text/plain;base64,${Buffer.from("Hello").toString("base64")}`,
  });
});

kat(category, "jwt-encoding-reference", "Node HMAC verification of the published synthetic JWS example", async () => {
  const output = await entry("jwt-encoding-reference", "structure", "Compact JWS");
  const [header, payload, signature] = output.example.split(".");
  expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({ alg: "HS256", typ: "JWT" });
  expect(JSON.parse(Buffer.from(payload, "base64url").toString())).toEqual({ sub: "1234567890", name: "John Doe", iat: 1516239022 });
  expect(signature).toBe(createHmac("sha256", "your-256-bit-secret").update(`${header}.${payload}`).digest("base64url"));
});

kat(category, "compression-reference", "Node zlib emits RFC 1952 GZIP header bytes", async () => {
  const output = (await run(category, "compression-reference", { search: "1F 8B 08", locale: "en" })).matches;
  expect(output).toEqual([expect.objectContaining({ term: "gzip", example: bytes(gzipSync("fixture").subarray(0, 3)) })]);
});

kat(category, "endianness-reference", "Hand-reversed 32-bit integer bytes", async () => {
  expect(await entry("endianness-reference", "examples", "uint32 0x12345678")).toMatchObject({
    example: "BE 12 34 56 78",
    notes: "LE 78 56 34 12",
  });
});

kat(category, "byte-order-mark-reference", "Unicode byte order marks for U+FEFF", async () => {
  const output = await entries("byte-order-mark-reference", "table");
  expect(output.slice(0, 5).map(({ term, example }) => ({ term, example }))).toEqual([
    { term: "UTF-8", example: bytes(Buffer.from("\uFEFF", "utf8")) },
    { term: "UTF-16BE", example: "FE FF 00 41" },
    { term: "UTF-16LE", example: bytes(Buffer.from("\uFEFFA", "utf16le")) },
    { term: "UTF-32BE", example: "00 00 FE FF" },
    { term: "UTF-32LE", example: "FF FE 00 00" },
  ]);
});

kat(category, "encoding-vs-encryption-vs-hashing", "Node SHA-256 output length and published SHA-256 empty digest", async () => {
  const digest = createHash("sha256").digest();
  expect(digest.toString("hex")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  const output = await entry("encoding-vs-encryption-vs-hashing", "comparison", "Output size");
  expect(output.description).toContain(`SHA-256 = ${digest.length} bytes`);
});

kat(category, "encoding-security-best-practices", "RFC 3629 UTF-8 validity checked independently by Node", async () => {
  const output = await entry("encoding-security-best-practices", "decoding", "Overlong UTF-8");
  const example = output.description.match(/^[\dA-F]{2} [\dA-F]{2}/)?.[0];
  expect(example).toBe("C0 AE");
  expect(isUtf8(Buffer.from(example!.replaceAll(" ", ""), "hex"))).toBe(false);
  expect(isUtf8(Buffer.from("."))).toBe(true);
});
