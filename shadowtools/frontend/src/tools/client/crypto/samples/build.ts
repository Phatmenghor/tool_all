/* Deterministic documentation / one-click samples for every crypto tool.
 * Every key, secret, nonce and certificate used here is public test data (see fixtures.json); never reuse any of it.
 * Samples that depend on another tool's output (decrypt, validate, verify) are chained: the generator runs first and its result feeds the second sample. */
import type { CTool } from "../core/spec";
import { CIPHERS, ivLength, type Mode } from "../algos/cipher";
import { SYM_SLUGS } from "../tools/symmetric";
import fixtures from "./fixtures.json";

export interface CSample {
  input?: string;
  options: Record<string, unknown>;
  additionalFiles?: NonNullable<CSample["file"]>[];
  file?: { name: string; type?: string; base64: string };
}
export type SamplePair = [CSample, CSample];
type Run = (slug: string, s: CSample) => Promise<Record<string, unknown>>;

const FX = fixtures as unknown as Record<string, Record<string, string> & Record<string, unknown>>;
const TEXT = "The quick brown fox jumps over the lazy dog";
const TEXT2 = "Grüße, 世界! 🔐 café";
const seq = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ((i + from) & 255).toString(16).padStart(2, "0")).join("");
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
export const TEST_PASSWORD = "correct horse battery staple";

const rsaPriv = FX.rsa.privateKeyPkcs8 as string;
const rsaPub = FX.rsa.publicKeySpki as string;
const ecPriv = FX.ec.privateKey as string;
const ecPub = FX.ec.publicKey as string;
const edPriv = FX.ed.privateKey as string;
const edPub = FX.ed.publicKey as string;
const cert = FX.cert.certificate as string;
const certKey = FX.cert.privateKey as string;

const DIGITS_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2lkLmV4YW1wbGUuY29tIiwic3ViIjoiMTIzNDU2IiwiYXVkIjoiY2xpZW50LTEiLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MTcwMDAwMzYwMCwibm9uY2UiOiJuLTAifQ.";
async function hmacJwt(secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(DIGITS_TOKEN.slice(0, -1))));
  return DIGITS_TOKEN + Buffer.from(sig).toString("base64url");
}

/** Per-slug basic sample overrides (merged over the generic fill). */
const BASIC: Record<string, CSample> = {
  "hmac-secret-generator": { options: { hash: "sha256", format: "hex" } },
  "hash-algorithm-comparison": { input: TEXT, options: {} },
  "multi-hash-generator": { input: TEXT, options: { algorithms: "md5, sha1, sha256, sha512, sha3_256, blake2b" } },
  "siphash-generator": { input: TEXT, options: { key: seq(16) } },
  "signature-format-converter": { options: { signature: "3006020101020102", from: "der", to: "raw", inputEncoding: "hex" } },
  "pgp-file-encryption-decryption": { options: { operation: "encrypt", messagePassword: TEST_PASSWORD } },
  "poly1305-generator": { input: TEXT, options: { key: seq(32, 0x80) } },
  "aes-cmac-generator": { input: TEXT, options: { key: seq(16) } },
  "pbkdf2-key-derivation": { options: { password: TEST_PASSWORD, salt: "test-salt-0123456", iterations: 100000, keyLength: 32 } },
  "bcrypt-hash-generator": { options: { password: TEST_PASSWORD, cost: 10 } },
  "scrypt-hash-generator": { options: { password: TEST_PASSWORD, ln: 14, r: 8, p: 1 } },
  "scrypt-key-derivation": { options: { password: TEST_PASSWORD, salt: "test-salt-0123456", ln: 14, r: 8, p: 1, keyLength: 32 } },
  "argon2i-hash-generator": { options: { password: TEST_PASSWORD, memoryKiB: 8192, iterations: 2, parallelism: 1 } },
  "argon2d-hash-generator": { options: { password: TEST_PASSWORD, memoryKiB: 8192, iterations: 2, parallelism: 1 } },
  "argon2id-hash-generator": { options: { password: TEST_PASSWORD, memoryKiB: 8192, iterations: 2, parallelism: 1 } },
  "argon2-key-derivation": {
    options: { password: TEST_PASSWORD, salt: "test-salt-0123456", memoryKiB: 8192, iterations: 2, parallelism: 1, keyLength: 32 },
  },
  "hkdf-key-derivation": {
    options: { ikm: "input-key-material-example", salt: "test-salt", info: "app v1 encryption key", keyLength: 32 },
  },
  "password-hash-generator": { options: { password: TEST_PASSWORD, algorithm: "bcrypt" } },
  "totp-generator": { options: { secret: "JBSWY3DPEHPK3PXP", time: "1700000000", digits: 6, period: 30 } },
  "totp-validator": { options: { secret: "JBSWY3DPEHPK3PXP", time: "1700000000", code: "", window: 1 } },
  "hotp-generator": { options: { secret: "JBSWY3DPEHPK3PXP", counter: 0, count: 3, digits: 6 } },
  "hotp-validator": { options: { secret: "JBSWY3DPEHPK3PXP", counter: 0, code: "", lookAhead: 5 } },
  "otp-authentication-uri-generator": {
    options: { type: "totp", label: "alice@example.com", issuer: "Example", secret: "JBSWY3DPEHPK3PXP" },
  },
  "otp-authentication-qr-code-generator": {
    options: { type: "totp", label: "alice@example.com", issuer: "Example", secret: "JBSWY3DPEHPK3PXP" },
  },
  "otp-authentication-uri-parser": {
    options: { uri: "otpauth://totp/Example:alice%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example&algorithm=SHA1&digits=6&period=30" },
  },
  "totp-time-step-calculator": { options: { time: "1700000000", period: 30 } },
  "hotp-counter-calculator": { options: { counter: 41, resyncWindow: 10 } },
  "gpg-key-pair-generator": {
    options: { name: "Alice Test", email: "alice@example.com", algorithm: "curve25519", passphrase: "", expiresDays: 730 },
  },
  "cryptographic-randomness-analyzer": { options: { input: seq(256) + seq(256, 77) + seq(256, 13) + seq(256, 201), inputEncoding: "hex" } },
  "password-strength-checker": { options: { password: "Tr0ub4dor&3" } },
  "password-entropy-calculator": { options: { mode: "characters", length: 12, poolSize: 94 } },
  "hash-collision-demonstrator": { options: { algorithm: "sha256", bits: 20 } },
  "hash-performance-benchmark": { options: { megabytes: 1, algorithms: "md5, sha256, sha512, blake3" } },
  "encryption-performance-benchmark": { options: { megabytes: 1 } },
  "weak-algorithm-detector": {
    options: {
      code: 'const h = crypto.createHash("md5");\nconst c = crypto.createCipheriv("aes-128-ecb", key, null);\nconst r = Math.random();',
    },
  },
  "cryptographic-configuration-analyzer": {
    options: { config: "ssl_protocols TLSv1 TLSv1.1 TLSv1.2;\nssl_ciphers RC4-SHA:AES128-SHA:3DES;\nsignature: sha1WithRSAEncryption" },
  },
  "padding-format-inspector": { options: { input: "48656c6c6f20776f726c6421" + "04040404", inputEncoding: "hex", blockSize: "8" } },
  "pkcs7-padding-unpadding": {
    input: "YELLOW SUBMARINE",
    options: { operation: "pad", inputEncoding: "utf8", blockSize: "16", outputEncoding: "hex" },
  },
  "hash-format-detector": { options: { hash: "5d41402abc4b2a76b9719d911017c592" } },
  "hash-algorithm-identifier": { options: { hash: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824" } },
  "hash-format-validator": {
    options: { hash: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824", algorithm: "sha256", encoding: "hex" },
  },
  "hash-comparison-tool": {
    options: {
      hashA: "2CF24DBA5FB0A30E26E83B2AC5B9E29E1B161E5C1FA7425E73043362938B9824",
      hashB: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    },
  },
  "password-hash-format-detector": { options: { hash: "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy" } },
  "password-hash-parameter-analyzer": {
    options: { hash: "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHQxMjM0NTY$KG0Rb7zGTkcA2cOQw0nRqVkr3mMYfmUq5xCZK8bWXDo" },
  },
  "key-fingerprint-generator": { options: { key: edPub, hash: "sha256" } },
  "public-key-fingerprint-generator": { options: { publicKey: FX.ssh.publicKey } },
  "ssh-public-key-viewer": { options: { key: FX.ssh.publicKey } },
  "ssh-key-format-converter": { options: { key: FX.ssh.publicKey, direction: "ssh-to-pem" } },
  "ssh-key-pair-generator": { options: { type: "ed25519", comment: "alice@example.com" } },
  "rsa-key-validator": { options: { key: rsaPriv } },
  "ecc-key-validator": { options: { key: ecPriv } },
  "rsa-public-key-extractor": { options: { privateKey: rsaPriv } },
  "pem-key-viewer": { options: { input: rsaPub } },
  "der-key-viewer": {
    options: {
      input: Buffer.from(Buffer.from((FX.ed.publicKey as string).replace(/-----[A-Z ]+-----|\s/g, ""), "base64")).toString("base64"),
      inputEncoding: "base64",
    },
  },
  "pkcs1-key-converter": { options: { input: rsaPriv, direction: "pkcs8-to-pkcs1" } },
  "pkcs8-key-converter": { options: { input: FX.rsa.privateKeyPkcs1 as string, direction: "pkcs1-to-pkcs8" } },
  "ssl-certificate-decoder": { options: { input: cert } },
  "x509-certificate-decoder": { options: { input: cert } },
  "x509-certificate-generator": {
    options: {
      commonName: "test.example.com",
      organization: "Example Test",
      subjectAltNames: "test.example.com",
      validDays: 90,
      rsaBits: "2048",
      hash: "sha256",
      isCA: false,
    },
  },
  "self-signed-certificate-generator": {
    options: {
      commonName: "localhost",
      organization: "Example Test",
      subjectAltNames: "localhost, 127.0.0.1",
      validDays: 365,
      rsaBits: "2048",
      hash: "sha256",
      isCA: false,
    },
  },
  "certificate-signing-request-generator": {
    options: {
      commonName: "test.example.com",
      organization: "Example Test",
      country: "US",
      subjectAltNames: "test.example.com, www.test.example.com",
      rsaBits: "2048",
      hash: "sha256",
    },
  },
  "certificate-signing-request-decoder": { options: { input: FX.csr.csr } },
  "certificate-fingerprint-generator": { options: { input: cert, hash: "sha256" } },
  "certificate-chain-validator": { options: { chain: cert, checkDates: true } },
  "certificate-expiry-checker": { options: { input: cert, warnDays: 30 } },
  "certificate-and-private-key-matcher": { options: { first: cert, second: certKey } },
  "public-and-private-key-matcher": { options: { first: rsaPub, second: rsaPriv } },
  "pkcs12-viewer": { options: { input: FX.p12, password: "changeit" } },
  "pkcs12-generator": {
    options: { privateKey: certKey, certificates: cert, password: "changeit", friendlyName: "test-key", encryption: "aes256" },
  },
  "pem-to-pkcs12-converter": {
    options: { privateKey: certKey, certificates: cert, password: "changeit", friendlyName: "test-key", encryption: "aes256" },
  },
  "pkcs12-to-pem-converter": { options: { input: FX.p12, password: "changeit", includePrivateKey: false } },
  "pem-to-der-converter": { options: { input: ecPub, outputEncoding: "base64" } },
  "der-to-pem-converter": {
    options: { input: (ecPub as string).replace(/-----[A-Z ]+-----|\s/g, ""), inputEncoding: "base64", label: "PUBLIC KEY" },
  },
  "jks-keystore-viewer": { options: { input: FX.jks, password: "changeit" } },
  "jks-keystore-generator": { options: { certificates: cert, privateKey: certKey, password: "changeit", alias: "test-key" } },
  "jks-to-pkcs12-converter": { options: { input: FX.jks, jksPassword: "changeit", p12Password: "newpass123" } },
  "pkcs12-to-jks-converter": { options: { input: FX.p12, p12Password: "changeit", jksPassword: "newpass123" } },
  "private-key-encryption-decryption": { options: { operation: "encrypt", key: rsaPriv, passphrase: TEST_PASSWORD } },
  "private-key-passphrase-changer": { options: { key: "", oldPassphrase: TEST_PASSWORD, newPassphrase: "a brand new passphrase" } },
  "oauth-token-inspector": { options: { token: "", currentTime: "1700000600" } },
  "openid-connect-id-token-inspector": {
    options: {
      token: "",
      expectedIssuer: "https://id.example.com",
      expectedAudience: "client-1",
      expectedNonce: "n-0",
      currentTime: "1700000600",
    },
  },
  "token-expiration-calculator": { options: { token: "", currentTime: "1700000600", exp: 0, iat: 0, lifetimeSeconds: 3600 } },
  "token-claims-viewer": { options: { token: "" } },
  "token-signature-inspector": { options: { token: "", hmacSecret: "test-secret-key-0123456789abcdef", secretEncoding: "utf8" } },
  "text-encryption-decryption": { input: TEXT, options: { operation: "encrypt", password: TEST_PASSWORD, iterations: 100000 } },
  "json-encryption-decryption": {
    input: '{"user":"alice","token":"abc123","age":30}',
    options: { operation: "encrypt", password: TEST_PASSWORD, scope: "string-values-only", iterations: 100000 },
  },
  "xml-encryption-decryption": {
    input: "<note><to>Bob</to><body>Hello</body></note>",
    options: { operation: "encrypt", password: TEST_PASSWORD, iterations: 100000 },
  },
  "yaml-encryption-decryption": {
    input: "user: alice\nsecret: abc123\n",
    options: { operation: "encrypt", password: TEST_PASSWORD, iterations: 100000 },
  },
  "pgp-message-encryption-decryption": { input: TEXT, options: { operation: "encrypt", message: TEXT, publicKeys: FX.pgp.publicKey } },
  "pgp-signature-generator": { options: { message: TEXT, privateKey: FX.pgp.privateKey, type: "detached" } },
  "pgp-signature-validator": { options: { message: TEXT, publicKey: FX.pgp.publicKey, signature: "" } },
  "pgp-key-inspector": { options: { key: FX.pgp.publicKey } },
  "rsa-encryption-decryption": {
    input: TEXT,
    options: { operation: "encrypt", publicKey: rsaPub, privateKey: rsaPriv, scheme: "oaep", hash: "sha256" },
  },
  "rsa-oaep-encryption-decryption": {
    input: TEXT,
    options: { operation: "encrypt", publicKey: rsaPub, privateKey: rsaPriv, hash: "sha256" },
  },
  "rsa-pkcs1-v15-encryption-decryption": { input: TEXT, options: { operation: "encrypt", publicKey: rsaPub, privateKey: rsaPriv } },
  "ecies-encryption-decryption": {
    input: TEXT,
    options: { operation: "encrypt", curve: "x25519", publicKey: FX.x.publicKey, privateKey: FX.x.privateKey },
  },
  "hybrid-encryption-decryption": {
    input: TEXT,
    options: { operation: "encrypt", method: "rsa-oaep-aes-256-gcm", publicKey: rsaPub, privateKey: rsaPriv },
  },
  "ecdh-key-exchange": { options: { curve: "x25519", privateKey: FX.x.privateKey, peerPublicKey: FX.x2.publicKey } },
  "diffie-hellman-key-exchange": { options: { groupBits: "2048", privateValue: "", peerPublicValue: "" } },
  "ml-kem-encapsulation-decapsulation": { options: { operation: "encapsulate", parameterSet: "ml-kem-768", publicKey: "" } },
};
const RSA_PREFIX = "";
void RSA_PREFIX;
void b64;

const FILE_SAMPLE = { name: "example.txt", type: "text/plain", base64: Buffer.from("Hello, crypto!\n").toString("base64") };

function symmetricBasic(slug: string): CSample {
  const def = SYM_SLUGS[slug];
  const info = CIPHERS[def.cipher];
  const mode = (def.mode ?? info.defaultMode) as Mode;
  const keyLen =
    def.keySize ??
    ({ aes: mode === "siv" ? 64 : 32, des: 8, "3des": 24, blowfish: 16, sm4: 16, rc4: 16 } as Record<string, number>)[def.cipher] ??
    32;
  const iv = ivLength(def.cipher, mode);
  const o: Record<string, unknown> = { operation: "encrypt", inputEncoding: "utf8", ciphertextEncoding: "base64" };
  o.key = def.cipher === "fernet" ? Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => i)).toString("base64url") + "=" : seq(keyLen);
  if (def.cipher !== "fernet") o.keyEncoding = "hex";
  if (iv) {
    o.iv = seq(iv, 0xa0);
    o.ivEncoding = "hex";
  }
  if (def.cipher === "aes" && !def.keySize) o.keySize = "256";
  if (def.cipher === "aes" && def.mode && ["gcm", "ccm", "siv"].includes(def.mode)) o.aad = "header-v1";
  return { input: TEXT, options: o };
}

function generic(slug: string, tool: CTool): CSample {
  if (SYM_SLUGS[slug]) return symmetricBasic(slug);
  const options: Record<string, unknown> = {};
  let input: string | undefined;
  for (const opt of tool.options) {
    if (opt.name === "input" && opt.type === "textarea") {
      input = TEXT;
    } else if (opt.name === "key" && opt.required) options.key = seq(32);
    else if (opt.name === "password" && opt.required) options.password = TEST_PASSWORD;
    else if (opt.name === "secret" && opt.required) options.secret = "JBSWY3DPEHPK3PXP";
  }
  if (tool.options.some((o) => o.name === "key" && o.required) && slug.includes("hmac") && slug !== "hmac-generator") options.key = seq(32);
  if (slug.startsWith("hmac-") || slug === "message-authentication-code-generator") options.key = seq(32);
  if (
    slug.endsWith("-signature-generator") ||
    slug === "digital-signature-generator" ||
    slug === "message-signature-generator" ||
    slug === "file-signature-generator"
  ) {
    const alg = slug.startsWith("rsa-pss")
      ? "rsa-pss"
      : slug.startsWith("rsa")
        ? "rsa-pkcs1"
        : slug.startsWith("ecdsa")
          ? "ecdsa"
          : slug.startsWith("ed448")
            ? "ed448"
            : slug.startsWith("dsa")
              ? "dsa"
              : "ed25519";
    const priv = alg.startsWith("rsa")
      ? rsaPriv
      : alg === "ecdsa"
        ? ecPriv
        : alg === "ed448"
          ? (FX.ed448.privateKey as string)
          : alg === "dsa"
            ? ""
            : edPriv;
    if (priv) options.privateKey = priv;
    if (tool.options.some((o) => o.name === "algorithm")) options.algorithm = "ed25519";
    if (tool.options.some((o) => o.name === "algorithm")) options.privateKey = edPriv;
  }
  if (tool.options.some((o) => o.name === "saltLength")) options.saltLength = 32;
  return { ...(input !== undefined ? { input } : {}), options: { ...(input !== undefined ? { input } : {}), ...options } };
}

export function basicSample(slug: string, tool: CTool): CSample {
  const base = generic(slug, tool);
  const over = BASIC[slug];
  const s: CSample = { ...base, ...(over ?? {}), options: { ...base.options, ...(over?.options ?? {}) } };
  if (tool.files) s.file = FILE_SAMPLE;
  if (over?.input !== undefined) s.options.input = over.input;
  else if (typeof s.options.input === "string") s.input = s.options.input;
  if (slug === "file-hash-comparison") s.additionalFiles = [{ ...FILE_SAMPLE, name: "copy.txt" }];
  return s;
}

/** Second sample: a meaningful variation or a chained decrypt / validate run. */
export async function advancedSample(slug: string, tool: CTool, basic: CSample, run: Run): Promise<CSample> {
  const o = basic.options;
  const merge = (extra: Record<string, unknown>, input?: string): CSample => ({
    ...(input !== undefined ? { input } : basic.input !== undefined ? { input: basic.input } : {}),
    options: { ...o, ...(input !== undefined ? { input } : {}), ...extra },
    ...(basic.file ? { file: basic.file, additionalFiles: basic.additionalFiles } : {}),
  });
  const res = async () => run(slug, basic);
  const hasOp = tool.options.some((x) => x.name === "operation" && x.options?.some((v) => v.value === "decrypt"));
  const pick = (r: Record<string, unknown>, ...names: string[]) => {
    for (const n of names) if (typeof r[n] === "string" && r[n]) return r[n] as string;
    return "";
  };

  if (hasOp && !["pkcs7-padding-unpadding", "ml-kem-encapsulation-decapsulation"].includes(slug)) {
    const r = await res();
    if (SYM_SLUGS[slug]) return merge({ operation: "decrypt" }, pick(r, "ciphertext"));
    if (slug === "pgp-message-encryption-decryption")
      return merge(
        { operation: "decrypt", privateKey: FX.pgp.privateKey, publicKeys: "", message: pick(r, "armored") },
        pick(r, "armored"),
      );
    if (slug === "elgamal-encryption-decryption")
      return merge(
        { operation: "decrypt", publicKey: pick(r, "generatedPublicKey"), privateKey: pick(r, "generatedPrivateKey") },
        pick(r, "ciphertext"),
      );
    if (slug === "private-key-encryption-decryption") return merge({ operation: "decrypt", key: pick(r, "key") }, undefined);
    if (slug.includes("file-encryption") || slug.includes("image-") || slug.includes("pdf-") || slug.includes("pgp-file"))
      return merge({}, undefined);
    return merge({ operation: "decrypt" }, pick(r, "ciphertext", "output", "packed", "armored", "envelope"));
  }
  switch (slug) {
    case "pkcs7-padding-unpadding": {
      const r = await res();
      return { options: { ...o, operation: "unpad", input: pick(r, "output"), inputEncoding: "hex" }, input: pick(r, "output") };
    }
    case "ml-kem-encapsulation-decapsulation": {
      const kp = await run("ml-kem-key-pair-generator", { options: { parameterSet: "ml-kem-768", keyEncoding: "hex" } });
      const r = await run(slug, { options: { ...o, publicKey: pick(kp, "publicKey") } });
      return {
        options: {
          operation: "decapsulate",
          parameterSet: "ml-kem-768",
          secretKey: pick(kp, "secretKey"),
          cipherText: pick(r, "cipherText"),
          keyEncoding: "hex",
        },
      };
    }
    case "private-key-passphrase-changer":
      return merge({}, undefined);
    case "file-signature-validator":
    case "file-integrity-checker":
    case "file-checksum-validator":
    case "checksum-manifest-validator":
      return merge({}, undefined);
    default:
      break;
  }
  // generic variation: other input text and the first alternative select value
  const alt: Record<string, unknown> = {};
  for (const opt of tool.options) {
    if (
      (opt.name === "outputEncoding" || opt.name === "section") &&
      opt.type === "select" &&
      opt.options &&
      opt.options.length > 1 &&
      !/^(operation|direction|mode|keyEncoding|inputEncoding|ivEncoding|signatureEncoding|ciphertextEncoding|scheme|method|algorithm|curve|bits|keySize|type|hash)$/.test(
        opt.name,
      ) &&
      alt[opt.name] === undefined
    )
      alt[opt.name] = opt.options[1].value;
  }

  const next = merge(alt, basic.input === TEXT ? TEXT2 : undefined);
  return next;
}

/** Fills chain-derived basic fields (tokens, codes, expected MACs, signatures) before the basic run. */
export async function chainBasic(slug: string, tool: CTool, s: CSample, run: Run): Promise<CSample> {
  const o = { ...s.options };
  const pick = (r: Record<string, unknown>, ...names: string[]) => {
    for (const n of names) if (typeof r[n] === "string" && r[n]) return r[n] as string;
    return "";
  };
  const setInput = (v: string) => {
    s = { ...s, input: v };
    o.input = v;
  };
  const gen = async (g: string, extra: Record<string, unknown> = {}, input?: string) =>
    run(g, { ...(input !== undefined || s.input !== undefined ? { input: input ?? s.input } : {}), options: { ...extra } });
  const SIGGEN: Record<string, string> = {
    "rsa-signature-validator": "rsa-signature-generator",
    "rsa-pss-signature-validator": "rsa-pss-signature-generator",
    "ecdsa-signature-validator": "ecdsa-signature-generator",
    "ed25519-signature-validator": "ed25519-signature-generator",
    "ed448-signature-validator": "ed448-signature-generator",
    "dsa-signature-validator": "dsa-signature-generator",
    "digital-signature-validator": "digital-signature-generator",
    "message-signature-validator": "message-signature-generator",
    "file-signature-validator": "file-signature-generator",
  };
  if (SIGGEN[slug]) {
    const g = SIGGEN[slug];
    const gs = basicSample(g, (await import("../index")).CRYPTO_TOOLS[g]);
    const r = await run(g, gs);
    const hasAlg = tool.options.some((x) => x.name === "algorithm");
    const pubFor = hasAlg
      ? edPub
      : g.startsWith("rsa")
        ? rsaPub
        : g.startsWith("ecdsa")
          ? ecPub
          : g.startsWith("ed448")
            ? (FX.ed448.publicKey as string)
            : g.startsWith("dsa")
              ? pick(r, "generatedPublicKey", "publicKey")
              : edPub;
    const sigOpts: Record<string, unknown> = { publicKey: pubFor, signature: pick(r, "signature") };
    for (const k of ["hash", "saltLength", "signatureFormat", "algorithm", "signatureEncoding"])
      if (gs.options[k] !== undefined) sigOpts[k] = gs.options[k];
    return {
      ...s,
      ...(gs.input !== undefined ? { input: gs.input } : {}),
      options: { ...o, ...(gs.input !== undefined ? { input: gs.input } : {}), ...sigOpts },
    };
  }
  switch (slug) {
    case "checksum-manifest-validator": {
      const report = await run("checksum-manifest-generator", s);
      return { ...s, options: { ...o, manifest: report.manifest } };
    }
    case "file-integrity-checker":
    case "file-checksum-validator": {
      const report = await run("file-checksum-generator", {
        ...s,
        options: { algorithm: slug === "file-integrity-checker" ? "sha384" : "sha256" },
      });
      const [first] = report.files as { digest: string }[];
      return { ...s, options: { ...o, expected: first.digest } };
    }
    case "hmac-validator":
    case "aes-cmac-validator":
    case "poly1305-validator":
    case "message-authentication-code-validator": {
      const g = slug.replace("-validator", "-generator").replace("hmac-generator", "hmac-generator");
      const tool2 = (await import("../index")).CRYPTO_TOOLS[g];
      const gs = basicSample(g, tool2);
      const r = await run(g, gs);
      return { ...gs, options: { ...gs.options, expected: pick(r, "hex", "tag", "hmac", "value", "digest") } };
    }
    case "bcrypt-hash-validator":
    case "scrypt-hash-validator":
    case "argon2-hash-validator":
    case "password-hash-validator": {
      const g =
        slug === "bcrypt-hash-validator"
          ? "bcrypt-hash-generator"
          : slug === "scrypt-hash-validator"
            ? "scrypt-hash-generator"
            : slug === "argon2-hash-validator"
              ? "argon2id-hash-generator"
              : "password-hash-generator";
      const gs = basicSample(g, (await import("../index")).CRYPTO_TOOLS[g]);
      const r = await run(g, gs);
      return { options: { password: TEST_PASSWORD, hash: pick(r, "hash") } };
    }
    case "totp-validator": {
      const r = await run("totp-generator", basicSample("totp-generator", (await import("../index")).CRYPTO_TOOLS["totp-generator"]));
      return { options: { ...o, code: pick(r, "code") } };
    }
    case "hotp-validator": {
      const r = await run("hotp-generator", { options: { secret: "JBSWY3DPEHPK3PXP", counter: 0, count: 3, digits: 6 } });
      const codes = (r.codes as { code: string }[]) ?? [];
      return { options: { ...o, counter: 0, code: codes[2]?.code ?? "" } };
    }
    case "pgp-signature-validator": {
      const r = await run("pgp-signature-generator", { options: BASIC["pgp-signature-generator"].options });
      return { options: { ...o, signature: pick(r, "signature") } };
    }
    case "private-key-passphrase-changer": {
      const r = await run("private-key-encryption-decryption", { options: BASIC["private-key-encryption-decryption"].options });
      return { options: { ...o, key: pick(r, "key") } };
    }
    case "diffie-hellman-key-exchange": {
      const a = FX.dh as Record<string, string>;
      const b = await run("diffie-hellman-key-exchange", { options: { groupBits: "2048" } });
      return { options: { groupBits: "2048", privateValue: a.yourPrivateValueHex, peerPublicValue: pick(b, "yourPublicValueHex") } };
    }
    case "ml-dsa-signature-validator":
    case "slh-dsa-signature-validator": {
      // The generator makes an ephemeral key pair when no secret key is given: use its public key and signature.
      const g = slug.replace("-validator", "-generator");
      const r = await run(g, { ...(s.input !== undefined ? { input: s.input } : {}), options: { keyEncoding: "hex" } });
      return { ...s, options: { ...o, keyEncoding: "hex", publicKey: pick(r, "generatedPublicKey"), signature: pick(r, "signature") } };
    }
    case "ml-kem-encapsulation-decapsulation": {
      const kp = await run("ml-kem-key-pair-generator", { options: { parameterSet: "ml-kem-768", keyEncoding: "hex" } });
      return { options: { ...o, publicKey: pick(kp, "publicKey") } };
    }
    case "oauth-token-inspector":
    case "openid-connect-id-token-inspector":
    case "token-expiration-calculator":
    case "token-claims-viewer":
    case "token-signature-inspector":
      return { options: { ...o, token: await hmacJwt("test-secret-key-0123456789abcdef") } };
    default:
      break;
  }
  void gen;
  void setInput;
  return s;
}
