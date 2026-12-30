import { createHash, getCipherInfo } from "node:crypto";
import { expect, it } from "vitest";
import { run } from "../../dev/__tests__/w4-harness";

const aes = getCipherInfo("aes-256-cbc")!;
const hash = createHash("sha384").digest();
for (const [slug, term, expected] of [
  ["symmetric-encryption-reference", "AES", `${aes.blockSize! * 8}-bit block, 128/192/256-bit keys`],
  ["rsa-reference", "Exponent e", `${0x10001} (0x10001)`],
  ["sha-reference", "SHA-384", `${hash.length} bytes / ${hash.toString("hex").length} hex characters`],
  ["scrypt-reference", "Memory example", `N = 2^17, r = 8 uses ${(128 * 2 ** 17 * 8) / 2 ** 20} MiB`],
  ["salt-pepper-iv-and-nonce-reference", "IV", `${aes.ivLength} bytes for AES`],
  ["ssl-tls-cryptography-reference", "TLS_AES_128_GCM_SHA256", "Mandatory to implement"], // RFC 8446 §9.1
]) {
  it(slug, async () => {
    const output = await run("crypto-tools", slug, { search: term.toLowerCase(), section: "all" });
    const entries = output.sections.flatMap((s: { entries: unknown[] }) => s.entries);
    expect(entries).toContainEqual(expect.objectContaining({ term, description: expect.stringContaining(expected) }));
  });
}
it("symmetric-encryption-algorithm-comparison", async () => {
  const output = await run("crypto-tools", "symmetric-encryption-algorithm-comparison", { includeModes: true });
  expect(output.ciphers.AES).toMatchObject({
    keyBits: [128, 192, 256].map((n) => getCipherInfo(`aes-${n}-cbc`)!.keyLength * 8),
    blockBits: aes.blockSize! * 8,
  });
});
