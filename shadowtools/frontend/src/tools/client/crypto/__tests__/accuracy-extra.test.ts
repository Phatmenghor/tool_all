import nc from "node:crypto";
import { describe, expect, it } from "vitest";
import { CRYPTO_TOOLS } from "..";

async function run(slug: string, o: Record<string, unknown>): Promise<any> {
  const r: any = await CRYPTO_TOOLS[slug].run({ text: String(o.input ?? ""), options: o, files: [] } as never);
  return typeof r?.text === "string" && r.text.startsWith("{") ? JSON.parse(r.text) : r;
}
const pem = (k: nc.KeyObject) =>
  k.export(k.type === "private" ? { type: "pkcs8", format: "pem" } : { type: "spki", format: "pem" }) as string;
const PLAIN = "attack at dawn — សួស្តី";

describe("hybrid envelopes: node-generated keys, round trip and tamper rejection", () => {
  const cases: [string, Record<string, unknown>, () => nc.KeyPairKeyObjectResult][] = [
    ["ecies-encryption-decryption", { curve: "x25519" }, () => nc.generateKeyPairSync("x25519")],
    ["ecies-encryption-decryption", { curve: "p256" }, () => nc.generateKeyPairSync("ec", { namedCurve: "P-256" })],
    ["hybrid-encryption-decryption", { method: "x25519-hkdf-aes-256-gcm" }, () => nc.generateKeyPairSync("x25519")],
    ["hybrid-encryption-decryption", { method: "rsa-oaep-aes-256-gcm" }, () => nc.generateKeyPairSync("rsa", { modulusLength: 2048 })],
    ["elgamal-encryption-decryption", {}, () => ({}) as nc.KeyPairKeyObjectResult],
  ];
  for (const [slug, o, gen] of cases)
    it(`[${slug}] round trip + tamper | ${JSON.stringify(o)}`, async () => {
      const kp = gen();
      const keys = kp.publicKey ? { publicKey: pem(kp.publicKey), privateKey: pem(kp.privateKey) } : {};
      const enc = await run(slug, { ...o, ...keys, operation: "encrypt", input: PLAIN });
      const ciphertext: string = enc.ciphertext ?? enc.envelope ?? enc.output ?? enc.text;
      expect(ciphertext).not.toContain("attack");
      const priv = keys.privateKey ?? enc.generatedPrivateKey;
      const dec = await run(slug, { ...o, operation: "decrypt", input: ciphertext, privateKey: priv });
      expect(JSON.stringify(dec)).toContain("attack at dawn — សួស្តី");
      const i = Math.floor(ciphertext.length * 0.75);
      // Case-insensitive: in a hex ciphertext, turning "a" into "A" would not change the value at all.
      const bad = ciphertext.slice(0, i) + (ciphertext[i].toUpperCase() === "A" ? "B" : "A") + ciphertext.slice(i + 1);
      // ElGamal has no authentication: tampering cannot be detected there, only that the plaintext is not returned
      const out = await run(slug, { ...o, operation: "decrypt", input: bad, privateKey: priv }).catch(() => null);
      expect(JSON.stringify(out)).not.toContain("attack at dawn — សួស្តី");
    });
});

describe("fingerprints, counters, signature encodings", () => {
  it("[key-fingerprint-generator] node hash of the DER SPKI", async () => {
    const { publicKey } = nc.generateKeyPairSync("ed25519");
    for (const hash of ["sha256", "sha512", "md5"]) {
      const r = await run("key-fingerprint-generator", { key: pem(publicKey), hash });
      expect(r.hex).toBe(
        nc
          .createHash(hash)
          .update(publicKey.export({ type: "spki", format: "der" }))
          .digest("hex"),
      );
    }
  });
  it("[hotp-counter-calculator] 8-byte big-endian counter by BigInt", async () => {
    const r = await run("hotp-counter-calculator", { counter: 4294967297, resyncWindow: 3 });
    expect(r).toMatchObject({ bigEndian8Bytes: "0000000100000001", nextCounter: 4294967298, resyncRange: [4294967297, 4294967300] });
  });
  it("[signature-format-converter] OpenSSL DER and IEEE-P1363 encodings of real signatures", async () => {
    const { publicKey, privateKey } = nc.generateKeyPairSync("ec", { namedCurve: "P-256" });
    for (let i = 0; i < 8; i += 1) {
      const msg = Buffer.from(`m${i}`);
      const der = nc.sign("sha256", msg, privateKey);
      const out = await run("signature-format-converter", { signature: der.toString("hex"), from: "der", curveBytes: 32 });
      expect(nc.verify("sha256", msg, { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(out.rawRS, "hex"))).toBe(true);
      const back = await run("signature-format-converter", { signature: out.rawRS, from: "raw", curveBytes: 32 });
      expect(back.der).toBe(der.toString("hex"));
    }
  });
});
