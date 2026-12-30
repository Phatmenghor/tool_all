/* File and message encryption. Own envelope "SHT1" = AES-256-GCM with a PBKDF2-HMAC-SHA256 password key; OpenPGP tools use openpgp.js (RFC 4880/9580).
 * Passwords and keys never leave the page and are never stored. */
import { gcm } from "@noble/ciphers/aes.js";
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { FileOut } from "../../shared/report";
import { concat, fromBase64, randomBytes, toBase64, toHex, utf8, fromUtf8, MAX_BYTES, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";
import { area, bool, num, pass, sel, text, tool, type COption, type CTool } from "../core/spec";

const MAGIC = utf8("SHT1");
const MAX_FILE = 256 * 1024 * 1024;
const FILES = (accept: string[], label = "File"): CTool["files"] => ({ label, accept, min: 1, max: 1 });
const iterOpt = num("iterations", 600000, 100000, 5000000);

export async function sealWithPassword(plain: Uint8Array, password: string, iterations = 600000): Promise<Bytes> {
  if (!password) fail("fieldRequired", { field: "password" });
  const salt = randomBytes(16);
  const nonce = randomBytes(12);
  const key = await pbkdf2Async(sha256, utf8(password), salt, { c: iterations, dkLen: 32 });
  const head = concat(
    MAGIC,
    Uint8Array.of(1),
    Uint8Array.of(iterations >>> 24, (iterations >>> 16) & 255, (iterations >>> 8) & 255, iterations & 255),
    salt,
    nonce,
  );
  return concat(head, gcm(key, nonce, head).encrypt(plain)) as Bytes;
}
export async function openWithPassword(blob: Uint8Array, password: string): Promise<Bytes> {
  if (blob.length < 4 + 1 + 4 + 16 + 12 + 16 || toHex(blob.slice(0, 4)) !== toHex(MAGIC))
    fail("badFormat", { what: "SHT1 envelope", reason: "magic header missing" });
  const iterations = new DataView(blob.buffer, blob.byteOffset + 5, 4).getUint32(0);
  if (iterations < 1000 || iterations > 20_000_000) fail("tooManyIterations", { limit: 20000000 });
  const head = blob.slice(0, 37);
  const key = await pbkdf2Async(sha256, utf8(password), blob.slice(9, 25), { c: iterations, dkLen: 32 });
  try {
    return gcm(key, blob.slice(25, 37), head).decrypt(blob.slice(37)) as Bytes;
  } catch {
    return fail("authFailed");
  }
}
const withName = (name: string, data: Uint8Array) => {
  const n = utf8(name);
  return concat(Uint8Array.of(n.length >> 8, n.length & 255), n, data);
};
const splitName = (b: Uint8Array) => {
  const n = (b[0] << 8) | b[1];
  return { name: fromUtf8(b.slice(2, 2 + n)), data: b.slice(2 + n) as Bytes };
};

const textCrypt = (extraCheck?: (s: string) => void): CTool =>
  tool([sel("operation", ["encrypt", "decrypt"]), area(), pass("password"), iterOpt], async (o, ctx) => {
    const t = ctx.text || (o.str("input", "", true) ?? "");
    const pw = o.str("password", "", true) ?? "";
    if (o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt") {
      extraCheck?.(t);
      const blob = await sealWithPassword(utf8(t), pw, o.int("iterations", 600000, 100000, 5000000));
      return {
        output: toBase64(blob),
        format: "SHT1: AES-256-GCM, key = PBKDF2-HMAC-SHA256(password, 16-byte random salt)",
        bytes: blob.length,
        note: "Only this tool family reads this format. Keep the password safe: there is no recovery.",
      };
    }
    const plain = await openWithPassword(fromBase64(t.trim()), pw);
    return { output: fromUtf8(plain), bytes: plain.length };
  });

const fileCrypt = (accept: string[], label: string): CTool =>
  tool(
    [sel("operation", ["encrypt", "decrypt"]), pass("password"), iterOpt],
    async (o, ctx) => {
      const f = ctx.files[0];
      if (!f) fail("needFile", { min: 1 });
      if (f.size > MAX_FILE) fail("tooLarge", { limit: "256 MiB" });
      const data = new Uint8Array(await f.arrayBuffer());
      if (data.length > MAX_BYTES * 32) fail("tooLarge", { limit: "256 MiB" });
      const pw = o.str("password", "", true) ?? "";
      if (o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt") {
        const blob = await sealWithPassword(withName(f.name, data), pw, o.int("iterations", 600000, 100000, 5000000));
        return new FileOut(new Blob([blob as BlobPart]), `${f.name}.enc`, {
          operation: "encrypt",
          inputBytes: data.length,
          outputBytes: blob.length,
          filenameProtected: true,
          format: "SHT1 AES-256-GCM + PBKDF2-SHA256",
        });
      }
      const { name, data: plain } = splitName(await openWithPassword(data, pw));
      return new FileOut(new Blob([plain as BlobPart]), name || "decrypted.bin", {
        operation: "decrypt",
        outputBytes: plain.length,
        restoredName: name,
      });
    },
    { files: FILES(accept, label) },
  );

const structured = (kind: "json" | "xml" | "yaml"): CTool =>
  tool(
    [
      sel("operation", ["encrypt", "decrypt"]),
      area(),
      pass("password"),
      ...(kind === "json" ? [sel("scope", ["whole-document", "string-values-only"])] : []),
      iterOpt,
    ],
    async (o, ctx) => {
      const t = ctx.text || (o.str("input", "", true) ?? "");
      const pw = o.str("password", "", true) ?? "";
      const it = o.int("iterations", 600000, 100000, 5000000);
      const enc = o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt";
      if (kind === "json" && o.choice("scope", ["whole-document", "string-values-only"], "whole-document") === "string-values-only") {
        let doc: unknown;
        try {
          doc = JSON.parse(t);
        } catch (e) {
          return fail("badJson", { reason: (e as Error).message.slice(0, 80) });
        }
        let n = 0;
        const key = await pbkdf2Async(sha256, utf8(pw), concat(utf8("shtfield"), sha256(utf8(pw)).slice(0, 8)), { c: it, dkLen: 32 });
        const walk = (v: unknown): unknown => {
          if (typeof v === "string") {
            n++;
            if (enc) {
              const nonce = randomBytes(12);
              return "enc:v1:" + toBase64(concat(nonce, gcm(key, nonce).encrypt(utf8(v))));
            }
            if (!v.startsWith("enc:v1:")) return v;
            const b = fromBase64(v.slice(7));
            try {
              return fromUtf8(gcm(key, b.slice(0, 12)).decrypt(b.slice(12)));
            } catch {
              return fail("authFailed");
            }
          }
          if (Array.isArray(v)) return v.map(walk);
          if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
          return v;
        };
        return {
          output: JSON.stringify(walk(doc), null, 2),
          stringValuesProcessed: n,
          note: "Structure and key names stay readable; only string values are encrypted (AES-256-GCM, key from the password). Numbers, booleans and keys are not hidden.",
        };
      }
      if (enc) {
        if (kind === "json") {
          try {
            JSON.parse(t);
          } catch (e) {
            fail("badJson", { reason: (e as Error).message.slice(0, 80) });
          }
        }
        if (
          kind === "xml" &&
          typeof DOMParser !== "undefined" &&
          new DOMParser().parseFromString(t, "application/xml").querySelector("parsererror")
        )
          fail("badFormat", { what: "XML", reason: "not well-formed" });
        if (kind === "yaml") {
          const { parse } = await import("yaml");
          try {
            parse(t);
          } catch (e) {
            fail("badFormat", { what: "YAML", reason: (e as Error).message.slice(0, 80) });
          }
        }
        const blob = await sealWithPassword(utf8(t), pw, it);
        return {
          output: toBase64(blob),
          format: `SHT1 envelope around the whole ${kind.toUpperCase()} document`,
          note: kind === "xml" ? "This is not W3C XML Encryption (xmlenc); it encrypts the whole document." : undefined,
        };
      }
      return { output: fromUtf8(await openWithPassword(fromBase64(t.trim()), pw)) };
    },
  );

/* ---------- OpenPGP ---------- */
const pgp = () => import("openpgp");
const u8 = (b: Uint8Array): Uint8Array => Uint8Array.from(b);
async function readPub(armored: string) {
  const o = await pgp();
  const ks = await o.readKeys({ armoredKeys: armored });
  return ks;
}

export const FILEENC_TOOLS: Record<string, CTool> = {
  "text-encryption-decryption": textCrypt(),
  "file-encryption-decryption": fileCrypt(["*/*"], "File"),
  "image-encryption-decryption": fileCrypt(["image/*", ".enc"], "Image"),
  "pdf-encryption-decryption": fileCrypt(["application/pdf", ".enc"], "PDF"),
  "password-based-file-encryption-decryption": fileCrypt(["*/*"], "File"),
  "json-encryption-decryption": structured("json"),
  "xml-encryption-decryption": structured("xml"),
  "yaml-encryption-decryption": structured("yaml"),
  "pgp-message-encryption-decryption": tool(
    [
      sel("operation", ["encrypt", "decrypt"]),
      area("message"),
      { name: "publicKeys", type: "textarea" },
      { name: "privateKey", type: "textarea" },
      pass("passphrase", false),
      pass("messagePassword", false),
    ],
    async (o, ctx) => {
      const op = await pgp();
      const msg = ctx.text || (o.str("message", "", true) ?? "");
      const enc = o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt";
      try {
        if (enc) {
          const pubs = (o.str("publicKeys", "") ?? "").trim() ? await readPub(o.str("publicKeys", "") ?? "") : [];
          const mp = o.str("messagePassword", "") ?? "";
          if (!pubs.length && !mp) fail("fieldRequired", { field: "publicKeys" });
          const out = await op.encrypt({
            message: await op.createMessage({ binary: u8(utf8(msg)) }),
            ...(pubs.length ? { encryptionKeys: pubs } : {}),
            ...(mp ? { passwords: [mp] } : {}),
          });
          return {
            armored: String(out),
            recipients: pubs.length,
            passwordProtected: Boolean(mp),
            format: "OpenPGP (RFC 9580) SEIPD, authenticated",
          };
        }
        const message = await op.readMessage({ armoredMessage: msg });
        const pk = (o.str("privateKey", "") ?? "").trim();
        let decryptionKeys;
        if (pk) {
          const k = await op.readPrivateKey({ armoredKey: pk });
          decryptionKeys = o.str("passphrase", "") ? await op.decryptKey({ privateKey: k, passphrase: o.str("passphrase", "") ?? "" }) : k;
        }
        const r = await op.decrypt({
          message,
          ...(decryptionKeys ? { decryptionKeys } : {}),
          ...(o.str("messagePassword", "") ? { passwords: [o.str("messagePassword", "") ?? ""] } : {}),
          format: "binary",
        });
        return { text: fromUtf8(u8(r.data as Uint8Array)), signaturesPresent: r.signatures.length };
      } catch (e) {
        if ((e as { name?: string }).name === "ClientToolError") throw e;
        return fail("authFailed");
      }
    },
  ),
  "pgp-file-encryption-decryption": tool(
    [
      sel("operation", ["encrypt", "decrypt"]),
      { name: "publicKeys", type: "textarea" },
      { name: "privateKey", type: "textarea" },
      pass("passphrase", false),
      pass("messagePassword", false),
    ],
    async (o, ctx) => {
      const op = await pgp();
      const f = ctx.files[0];
      if (!f) fail("needFile", { min: 1 });
      const data = new Uint8Array(await f.arrayBuffer());
      try {
        if (o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt") {
          const pubs = (o.str("publicKeys", "") ?? "").trim() ? await readPub(o.str("publicKeys", "") ?? "") : [];
          const mp = o.str("messagePassword", "") ?? "";
          if (!pubs.length && !mp) fail("fieldRequired", { field: "publicKeys" });
          const out = await op.encrypt({
            message: await op.createMessage({ binary: u8(data), filename: f.name }),
            ...(pubs.length ? { encryptionKeys: pubs } : {}),
            ...(mp ? { passwords: [mp] } : {}),
            format: "binary",
          });
          const b = out as Uint8Array;
          return new FileOut(new Blob([b as BlobPart]), `${f.name}.gpg`, {
            operation: "encrypt",
            outputBytes: b.length,
            recipients: pubs.length,
          });
        }
        const message = await op.readMessage({ binaryMessage: u8(data) });
        const pk = (o.str("privateKey", "") ?? "").trim();
        let decryptionKeys;
        if (pk) {
          const k = await op.readPrivateKey({ armoredKey: pk });
          decryptionKeys = o.str("passphrase", "") ? await op.decryptKey({ privateKey: k, passphrase: o.str("passphrase", "") ?? "" }) : k;
        }
        const r = await op.decrypt({
          message,
          ...(decryptionKeys ? { decryptionKeys } : {}),
          ...(o.str("messagePassword", "") ? { passwords: [o.str("messagePassword", "") ?? ""] } : {}),
          format: "binary",
        });
        return new FileOut(new Blob([r.data as BlobPart]), r.filename || f.name.replace(/\.(gpg|pgp)$/i, "") || "decrypted.bin", {
          operation: "decrypt",
          outputBytes: (r.data as Uint8Array).length,
        });
      } catch (e) {
        if ((e as { name?: string }).name === "ClientToolError") throw e;
        return fail("authFailed");
      }
    },
    { files: FILES(["*/*"], "File") },
  ),
  "pgp-signature-generator": tool(
    [
      area("message"),
      { name: "privateKey", type: "textarea", required: true },
      pass("passphrase", false),
      sel("type", ["cleartext", "detached"]),
    ],
    async (o, ctx) => {
      const op = await pgp();
      const k = await op.readPrivateKey({ armoredKey: o.str("privateKey", "", true) ?? "" });
      let signingKeys;
      try {
        signingKeys = o.str("passphrase", "") ? await op.decryptKey({ privateKey: k, passphrase: o.str("passphrase", "") ?? "" }) : k;
      } catch {
        return fail("authFailed");
      }
      const m = ctx.text || (o.str("message", "", true) ?? "");
      const detached = o.choice("type", ["cleartext", "detached"], "cleartext") === "detached";
      const sig = await op.sign({
        message: detached ? await op.createMessage({ binary: u8(utf8(m)) }) : await op.createCleartextMessage({ text: m }),
        signingKeys,
        detached,
      } as never);
      return {
        signature: String(sig),
        type: o.choice("type", ["cleartext", "detached"], "cleartext"),
        signerFingerprint: k.getFingerprint().toUpperCase(),
      };
    },
  ),
  "pgp-signature-validator": tool(
    [area("message"), { name: "publicKey", type: "textarea", required: true }, { name: "signature", type: "textarea" }],
    async (o, ctx) => {
      const op = await pgp();
      const verificationKeys = await readPub(o.str("publicKey", "", true) ?? "");
      const sigText = (o.str("signature", "") ?? "").trim();
      const m = ctx.text || (o.str("message", "", true) ?? "");
      try {
        const res = sigText
          ? await op.verify({
              message: await op.createMessage({ binary: u8(utf8(m)) }),
              signature: await op.readSignature({ armoredSignature: sigText }),
              verificationKeys,
            })
          : await op.verify({ message: await op.readCleartextMessage({ cleartextMessage: m }), verificationKeys });
        let valid = false;
        let keyId = "";
        try {
          valid = await res.signatures[0].verified;
          keyId = res.signatures[0].keyID.toHex().toUpperCase();
        } catch {
          valid = false;
        }
        return { valid, signerKeyId: keyId || undefined, signatures: res.signatures.length };
      } catch (e) {
        return { valid: false, reason: (e as Error).message.slice(0, 100) };
      }
    },
  ),
  "pgp-key-inspector": tool([area("key")], async (o, ctx) => {
    const op = await pgp();
    const armored = (ctx.text || (o.str("key", "", true) ?? "")).trim();
    let keys;
    try {
      keys = await op.readKeys({ armoredKeys: armored });
    } catch (e) {
      return fail("badKey", { reason: (e as Error).message.slice(0, 100) });
    }
    return {
      keys: await Promise.all(
        keys.map(async (k) => {
          const exp = await k.getExpirationTime();
          const info = k.getAlgorithmInfo();
          return {
            type: k.isPrivate() ? "private (secret material not shown)" : "public",
            fingerprint: k.getFingerprint().toUpperCase(),
            keyId: k.getKeyID().toHex().toUpperCase(),
            algorithm: info.algorithm + (info.bits ? ` ${info.bits}` : info.curve ? ` ${info.curve}` : ""),
            created: k.getCreationTime().toISOString(),
            expires: exp === Infinity ? "never" : (exp as Date).toISOString(),
            userIDs: k.getUserIDs(),
            subkeys: k.subkeys.map((s) => ({
              keyId: s.getKeyID().toHex().toUpperCase(),
              algorithm: s.getAlgorithmInfo().algorithm,
              created: s.getCreationTime().toISOString(),
            })),
            revoked: await k.isRevoked().catch(() => false),
            passphraseProtected: k.isPrivate() ? !(k as unknown as { isDecrypted(): boolean }).isDecrypted() : undefined,
          };
        }),
      ),
    };
  }),
  "encrypted-file-format-inspector": tool(
    [],
    async (_o, ctx) => {
      const f = ctx.files[0];
      if (!f) fail("needFile", { min: 1 });
      const d = new Uint8Array(await f.slice(0, 1 << 20).arrayBuffer());
      const head = fromUtf8(d.slice(0, 80));
      const found: string[] = [];
      const eq = (s: string, at = 0) => head.startsWith(s, at);
      if (eq("SHT1")) found.push("Learning Mode SHT1 envelope (AES-256-GCM + PBKDF2)");
      if (eq("Salted__")) found.push("OpenSSL enc (Salted__ + 8-byte salt; usually AES-CBC with a weak legacy KDF unless -pbkdf2)");
      if (eq("-----BEGIN PGP")) found.push("OpenPGP ASCII armor");
      if (eq("age-encryption.org/")) found.push("age encrypted file");
      if (eq("-----BEGIN ENCRYPTED PRIVATE KEY")) found.push("PKCS#8 encrypted private key");
      if (eq("-----BEGIN RSA PRIVATE KEY") && /ENCRYPTED/.test(fromUtf8(d.slice(0, 200))))
        found.push("PKCS#1 private key encrypted with legacy PEM (MD5-based KDF)");
      if (d[0] === 0x50 && d[1] === 0x4b)
        found.push(
          d.length > 7 && d[6] & 1
            ? "ZIP archive with encrypted entries (check ZipCrypto vs AES)"
            : "ZIP archive (not flagged encrypted in first entry)",
        );
      if (eq("%PDF"))
        found.push(
          /\/Encrypt/.test(fromUtf8(d.slice(0, 1 << 20)))
            ? "PDF with an /Encrypt dictionary"
            : "PDF (no /Encrypt dictionary found in the first MiB)",
        );
      if (d[0] === 0x37 && d[1] === 0x7a && d[2] === 0xbc) found.push("7-Zip archive (may be AES-256 encrypted)");
      if (d[0] === 0xfe && d[1] === 0xed && d[2] === 0xfe && d[3] === 0xed) found.push("Java KeyStore (JKS)");
      if (d[0] === 0x30 && d[1] >= 0x80) found.push("DER / PKCS#12 / PKCS#7 style ASN.1 container");
      if (d[0] & 0x80 && [0x84, 0x85, 0xc1, 0xc3, 0xc9, 0xd2].some((x) => x === d[0] || (d[0] & 0xc0) === 0xc0))
        found.push("possible binary OpenPGP packet stream");
      if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(head.trim()))
        found.push("JWE compact serialization (5 parts)");
      if (/^gAAAAA/.test(head.trim())) found.push("Fernet token (version byte 0x80)");
      const freq = new Array<number>(256).fill(0);
      for (const b of d) freq[b]++;
      const entropy = d.length ? -freq.filter(Boolean).reduce((s, c) => s + (c / d.length) * Math.log2(c / d.length), 0) : 0;
      return {
        file: f.name,
        bytes: f.size,
        sampleBytes: d.length,
        firstBytesHex: toHex(d.slice(0, 16)),
        detected: found.length ? found : ["no known encrypted container signature"],
        shannonEntropyBitsPerByte: Math.round(entropy * 1000) / 1000,
        looksEncryptedOrCompressed: entropy > 7.5,
        caveat: "Entropy near 8 means encrypted OR compressed data; signatures are heuristics from the first bytes.",
      };
    },
    { files: FILES(["*/*"], "File") },
  ),
};
void bool;
void text;
void ([] as COption[]);
