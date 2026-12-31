import { Buffer } from "node:buffer";
import { createCipheriv, createHash, getCipherInfo, getCurves, hkdfSync } from "node:crypto";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "crypto-tools";
type Entry = { term: string; description: string; descriptionKh: string; example?: string };
const entry = async (slug: string, term: string, section = "all"): Promise<Entry> => {
  const output = await run(category, slug, { search: term, section });
  const value = output.sections.flatMap((group: { entries: Entry[] }) => group.entries).find((row: Entry) => row.term === term);
  expect(value).toBeDefined();
  return value;
};

const references = [
  ["encryption-reference", "AEAD", /Associated Data.*confidentiality plus integrity/],
  ["hashing-reference", "Keyed authentication", /HMAC or KMAC/],
  ["symmetric-encryption-reference", "AES", /128-bit block, 128\/192\/256-bit keys/],
  ["asymmetric-encryption-reference", "X25519 / X448", /key agreement.*RFC 7748/],
  ["hmac-reference", "Key length", /32 bytes for HMAC-SHA256/],
  ["bcrypt-reference", "Salt", /128-bit random salt/],
  ["scrypt-reference", "Memory example", /N = 2\^17, r = 8 uses 128 MiB/],
  ["argon2-reference", "Tag length", /32 bytes/],
  ["pbkdf2-reference", "PBKDF2-HMAC-SHA256", /600,000 iterations/],
  ["digital-signature-reference", "Ed25519 / Ed448", /Deterministic.*RFC 8032/],
  ["key-exchange-reference", "X25519 / X448", /RFC 7748/],
  ["encryption-modes-reference", "CCM", /CTR \+ CBC-MAC/],
  ["salt-pepper-iv-and-nonce-reference", "IV", /16 bytes for AES/],
  ["password-hashing-reference", "1. Argon2id", /m = 19 MiB, t = 2, p = 1/],
  ["ssl-tls-cryptography-reference", "TLS_AES_128_GCM_SHA256", /Mandatory to implement/],
  ["certificate-and-pki-reference", "PEM", /Base64 DER between BEGIN \/ END/],
  ["otp-authentication-reference", "Digits / period", /6 digits and 30 s/],
  ["post-quantum-cryptography-reference", "Sizes", /ML-KEM-768 public key 1184 B, ciphertext 1088 B; ML-DSA-65 signature 3309 B/],
  ["cryptography-best-practices", "Randomness", /crypto\.getRandomValues.*\/dev\/urandom/],
] as const;

for (const [slug, term, expected] of references) {
  kat(category, slug, "Published algorithm formats or documented interoperability parameters", async () => {
    expect((await entry(slug, term)).description).toMatch(expected);
  });
}

kat(category, "aes-reference", "FIPS 197 key size and Node AES block size", async () => {
  const cipher = getCipherInfo("aes-256-cbc")!;
  expect(cipher).toMatchObject({ keyLength: 32, blockSize: 16 });
  expect((await entry("aes-reference", "AES-256")).description).toContain(`${cipher.keyLength}-byte key, 14 rounds`);
  expect((await entry("aes-reference", "Block size")).description).toContain(`${cipher.blockSize} bytes`);
});

kat(category, "rsa-reference", "RFC 8017 OAEP message length from modulus and digest size", async () => {
  const modulusBytes = 256;
  const digestBytes = createHash("sha256").digest().length;
  const expected = modulusBytes - 2 * digestBytes - 2;
  expect(expected).toBe(190);
  expect((await entry("rsa-reference", "Message limit")).description).toContain(`at most ${expected} bytes`);
});

kat(category, "ecc-reference", "OpenSSL curve identifier and the P-256 interoperability entry", async () => {
  const curve = "secp256r1";
  expect(getCurves()).toContain("prime256v1");
  expect((await entry("ecc-reference", `P-256 (${curve})`)).description).toMatch(/NIST curve; ECDSA \/ ECDH/);
});

kat(category, "chacha20-reference", "RFC 8439 AEAD tag length and Node cipher sizes", async () => {
  const cipher = getCipherInfo("chacha20-poly1305")!;
  expect(cipher).toMatchObject({ keyLength: 32, ivLength: 12 });
  const instance = createCipheriv("chacha20-poly1305", Buffer.alloc(cipher.keyLength!), Buffer.alloc(cipher.ivLength!), {
    authTagLength: 16,
  });
  instance.final();
  expect((await entry("chacha20-reference", "ChaCha20-Poly1305")).description).toContain(
    `${instance.getAuthTag().length}-byte tag (RFC 8439)`,
  );
});

kat(category, "sha-reference", "SHA-224, SHA-256 and SHA-512 output sizes from Node Crypto", async () => {
  for (const [term, algorithm] of [
    ["SHA-224", "sha224"],
    ["SHA-256", "sha256"],
    ["SHA-512", "sha512"],
  ]) {
    const hash = createHash(algorithm).update("fixture").digest();
    expect((await entry("sha-reference", term, "sizes")).description).toBe(
      `${hash.length} bytes / ${hash.toString("hex").length} hex characters.`,
    );
  }
});

kat(category, "hkdf-reference", "RFC 5869 Expand formula and maximum output confirmed by Node Crypto", async () => {
  const ceiling = 255 * createHash("sha256").digest().length;
  expect((await entry("hkdf-reference", "Maximum length")).description).toContain(`${ceiling} bytes for SHA-256`);
  expect(hkdfSync("sha256", "fixture", "", "", ceiling).byteLength).toBe(ceiling);
  const output = await entry("hkdf-reference", "Expand");
  expect(output.description).toMatch(/T\(1\).*T\(2\).*HMAC\(PRK,.*T\(i-1\).*info.*i\)/);
  expect(output.descriptionKh).toMatch(/T\(1\).*T\(2\)/);
  expect(output.example).toBeUndefined();
});

kat(category, "cryptographic-padding-reference", "RFC 5652 padding length for a three-byte input", async () => {
  const output = await entry("cryptographic-padding-reference", "PKCS#7 / PKCS#5");
  const paddingLength = 16 - Buffer.byteLength("abc");
  expect(output.example).toBe(`"abc" + ${paddingLength} x 0x${paddingLength.toString(16).padStart(2, "0")}`);
});

kat(category, "symmetric-encryption-algorithm-comparison", "FIPS 197 AES key widths and Node ChaCha20-Poly1305 input sizes", async () => {
  const result = await run(category, "symmetric-encryption-algorithm-comparison", { includeModes: false });
  const c = getCipherInfo("chacha20-poly1305")!;
  expect(result.ciphers).toMatchObject({
    AES: { keyBits: [128, 192, 256], blockBits: 128 },
    "ChaCha20-Poly1305": { keyBits: [c.keyLength * 8], blockBits: "stream", authenticated: true, nonceBytes: c.ivLength },
  });
});

kat(category, "asymmetric-encryption-algorithm-comparison", "RFC 8017 and RFC 7748 algorithm purpose classification", async () => {
  const result = await run(category, "asymmetric-encryption-algorithm-comparison", {});
  expect(result.algorithms).toMatchObject({
    "RSA-OAEP": { type: "encryption" },
    "X25519 / X448": { type: "key exchange" },
    "Ed25519 / Ed448": { type: "signature" },
  });
});

kat(category, "password-hashing-algorithm-comparison", "OWASP published Argon2id, scrypt and PBKDF2 example settings", async () => {
  const result = await run(category, "password-hashing-algorithm-comparison", {});
  expect(result.algorithms).toMatchObject({
    Argon2id: { defaults: expect.stringContaining("m=19 MiB, t=2, p=1") },
    scrypt: { defaults: "N=2^17, r=8, p=1" },
    "PBKDF2-HMAC-SHA256": { defaults: "600,000 iterations" },
  });
});

kat(category, "encryption-mode-comparison", "NIST specified GCM authentication and CBC versus CTR properties", async () => {
  const result = await run(category, "encryption-mode-comparison", {});
  expect(result.modes).toMatchObject({
    GCM: { authenticated: true, parallel: true, padding: false },
    CBC: { authenticated: false, parallel: "decrypt only" },
    CTR: { authenticated: false, parallel: true, padding: false },
  });
});

kat(category, "post-quantum-algorithm-comparison", "FIPS 203 and FIPS 204 serialized key and ciphertext or signature sizes", async () => {
  const result = await run(category, "post-quantum-algorithm-comparison", {});
  expect(result.algorithms).toMatchObject({
    "ML-KEM-512/768/1024": { standard: "FIPS 203", publicKeyBytes: [800, 1184, 1568], ciphertextBytes: [768, 1088, 1568] },
    "ML-DSA-44/65/87": { standard: "FIPS 204", publicKeyBytes: [1312, 1952, 2592], signatureBytes: [2420, 3309, 4627] },
  });
});
