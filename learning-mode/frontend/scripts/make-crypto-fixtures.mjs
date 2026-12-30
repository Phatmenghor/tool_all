/* One-off generator of the obviously-test key material used by the crypto documentation examples (src/tools/client/crypto/samples/fixtures.ts).
 * Every key, certificate and keystore below is public test data: never use it to protect anything. Re-run only to rotate the fixtures. */
import { writeFileSync } from "node:fs";
import { loadCryptoTsBundle } from "./load-crypto-ts.mjs";

const { c } = await loadCryptoTsBundle({ c: "@/tools/client/crypto/index.ts" });
const run = async (slug, options, files) => c.CRYPTO_TOOLS[slug].run({ text: "", options, files });
const b64 = (u8) => Buffer.from(u8).toString("base64");

const rsa = await run("rsa-key-pair-generator", { bits: "2048" });
const ec = await run("ecc-key-pair-generator", { curve: "p256" });
const ed = await run("ed25519-key-pair-generator", {});
const ed448 = await run("ed448-key-pair-generator", {});
const x = await run("x25519-key-pair-generator", {});
const x2 = await run("x25519-key-pair-generator", {});
const cert = await run("self-signed-certificate-generator", {
  commonName: "test.example.com",
  organization: "Example Test",
  subjectAltNames: "test.example.com, www.test.example.com",
  validDays: 3650,
  rsaBits: "2048",
});
const csr = await run("certificate-signing-request-generator", {
  commonName: "test.example.com",
  subjectAltNames: "test.example.com",
  rsaBits: "2048",
});
const p12 = await c.CRYPTO_TOOLS["pkcs12-generator"].run({
  text: "",
  options: {
    privateKey: cert.privateKey,
    certificates: cert.certificate,
    password: "changeit",
    encryption: "aes256",
    friendlyName: "test-key",
  },
});
const jks = await c.CRYPTO_TOOLS["pkcs12-to-jks-converter"].run({
  text: "",
  options: { input: p12.summary.base64, p12Password: "changeit", jksPassword: "changeit" },
});
const pgp = await run("gpg-key-pair-generator", {
  name: "Alice Test",
  email: "alice@example.com",
  algorithm: "curve25519",
  passphrase: "",
  expiresDays: 3650,
});
const ssh = await run("ssh-key-pair-generator", { type: "ed25519", comment: "alice@example.com" });
const dh = await run("diffie-hellman-key-exchange", { groupBits: "2048" });
const eg = await run("elgamal-encryption-decryption", { operation: "encrypt", input: "x", groupBits: "2048" });
console.log(Object.keys(rsa), Object.keys(ec), Object.keys(ed), Object.keys(x), Object.keys(dh), Object.keys(eg));
const out = {
  rsa,
  ec,
  ed,
  ed448,
  x,
  x2,
  cert: { certificate: cert.certificate, privateKey: cert.privateKey },
  csr: { csr: csr.csr },
  p12: p12.summary.base64,
  jks: jks.summary.base64,
  pgp: { publicKey: pgp.publicKey, privateKey: pgp.privateKey },
  ssh: { publicKey: ssh.publicKey, privateKey: ssh.privateKey },
  dh,
  eg,
};
writeFileSync(new URL("../src/tools/client/crypto/samples/fixtures.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log("fixtures written", Object.keys(out));
void b64;
