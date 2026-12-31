/* F077: C# and Go sources cannot be compiled here (no dotnet, no go). Asserted against RFC 9562 and node:crypto: the DNS
   namespace constant, the v5 version/variant masks, and the API names; the v5 algorithm they spell out reproduces the RFC
   known answer. Compilation stays NOT TESTED. */
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { UUID_ENGINES } from "..";

const gen = async (slug: string) => ((await UUID_ENGINES[slug]({ text: "", options: {} })) as { text: string }).text;
const DNS = "6ba7b810-9dad-11d1-80b4-00c04fd430c8"; // RFC 9562 appendix
const v5 = (ns: string, name: string) => {
  const b = createHash("sha1")
    .update(Buffer.concat([Buffer.from(ns.replace(/-/g, ""), "hex"), Buffer.from(name)]))
    .digest()
    .subarray(0, 16);
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

it("[csharp-uuid-code-generator] RFC 9562 constants and API names", async () => {
  const c = await gen("csharp-uuid-code-generator");
  expect(c).toContain(`new("${DNS}")`);
  expect(c).toContain("(byte)((b[6] & 0x0F) | 0x50)");
  expect(c).toContain("(byte)((b[8] & 0x3F) | 0x80)");
  expect(c).toContain("SHA1.HashData(data)");
  expect(c).toContain("bigEndian: true");
  expect(c).toContain("Guid.CreateVersion7()");
  expect(v5(DNS, "www.example.com")).toBe("2ed6657d-e927-568b-95e1-2665a8aea6a2"); // the same steps, known answer
});

it("[go-uuid-code-generator] google/uuid API names and 36-char parse rule", async () => {
  const g = await gen("go-uuid-code-generator");
  for (const s of [
    "uuid.New()",
    "uuid.NewV7()",
    "uuid.NewSHA1(namespace, []byte(name))",
    "uuid.Parse(value)",
    "len(value) != 36",
    "github.com/google/uuid",
  ])
    expect(g).toContain(s);
  expect(g).toMatch(/^package ids$/m);
  expect(g.split("{").length).toBe(g.split("}").length);
  expect(v5(DNS, "www.example.com")).toBe("2ed6657d-e927-568b-95e1-2665a8aea6a2");
});
