/* JWE helpers: algorithm tables, key preparation, encrypt/decrypt via jose, structure parsing and serialization conversion. */
import * as jose from "jose";
import { b64uDecode, b64uEncode, b64uEncodeText, checkText, strictUtf8, utf8, type Bytes } from "./bytes";
import { ERR, fail, failErr, reasonOf, type Pair } from "./errors";
import { parseJson, isObject, type JsonObject } from "./jwt";
import { parseKeys, selectKey, type Jwk } from "./keys";

export const KEY_ALGS = [
  "RSA-OAEP",
  "RSA-OAEP-256",
  "A128KW",
  "A192KW",
  "A256KW",
  "A128GCMKW",
  "A192GCMKW",
  "A256GCMKW",
  "ECDH-ES",
  "ECDH-ES+A128KW",
  "ECDH-ES+A192KW",
  "ECDH-ES+A256KW",
  "PBES2-HS256+A128KW",
  "PBES2-HS384+A192KW",
  "PBES2-HS512+A256KW",
  "dir",
] as const;
export const ENCS = ["A128GCM", "A192GCM", "A256GCM", "A128CBC-HS256", "A192CBC-HS384", "A256CBC-HS512"] as const;
export const SERIALIZATIONS = ["compact", "flattened", "general"] as const;
export const MAX_P2C = 1_000_000;

/** CEK size in bytes for each content-encryption algorithm. */
export const CEK_BYTES: Record<string, number> = {
  A128GCM: 16,
  A192GCM: 24,
  A256GCM: 32,
  "A128CBC-HS256": 32,
  "A192CBC-HS384": 48,
  "A256CBC-HS512": 64,
};
const KW_BYTES: Record<string, number> = { A128KW: 16, A192KW: 24, A256KW: 32, A128GCMKW: 16, A192GCMKW: 24, A256GCMKW: 32 };

export interface AlgFacts {
  alg: string;
  family: "RSA-OAEP" | "AES-KW" | "AES-GCM-KW" | "ECDH-ES" | "PBES2" | "direct";
  kty: string;
  rfc: string;
  status: "recommended" | "acceptable" | "legacy";
  note: Pair;
}
const f = (
  alg: string,
  family: AlgFacts["family"],
  kty: string,
  rfc: string,
  status: AlgFacts["status"],
  en: string,
  kh: string,
): AlgFacts => ({ alg, family, kty, rfc, status, note: [en, kh] });
export const KEY_ALG_FACTS: Record<string, AlgFacts> = Object.fromEntries(
  [
    f(
      "RSA-OAEP",
      "RSA-OAEP",
      "RSA",
      "RFC 7518 4.3",
      "acceptable",
      "RSAES-OAEP with SHA-1 and MGF1-SHA-1: still secure for OAEP but prefer RSA-OAEP-256.",
      "RSAES-OAEP ជាមួយ SHA-1៖ នៅតែមានសុវត្ថិភាពសម្រាប់ OAEP ប៉ុន្តែគួរប្រើ RSA-OAEP-256។",
    ),
    f(
      "RSA-OAEP-256",
      "RSA-OAEP",
      "RSA",
      "RFC 7518 4.3",
      "recommended",
      "RSAES-OAEP with SHA-256 and MGF1-SHA-256: the recommended RSA key-management algorithm.",
      "RSAES-OAEP ជាមួយ SHA-256៖ ក្បួនគ្រប់គ្រងកូនសោ RSA ដែលបានណែនាំ។",
    ),
    f(
      "A128KW",
      "AES-KW",
      "oct",
      "RFC 7518 4.4",
      "recommended",
      "AES Key Wrap with a 128-bit shared key.",
      "AES Key Wrap ជាមួយកូនសោចែករំលែក 128 ប៊ីត។",
    ),
    f(
      "A192KW",
      "AES-KW",
      "oct",
      "RFC 7518 4.4",
      "recommended",
      "AES Key Wrap with a 192-bit shared key.",
      "AES Key Wrap ជាមួយកូនសោចែករំលែក 192 ប៊ីត។",
    ),
    f(
      "A256KW",
      "AES-KW",
      "oct",
      "RFC 7518 4.4",
      "recommended",
      "AES Key Wrap with a 256-bit shared key.",
      "AES Key Wrap ជាមួយកូនសោចែករំលែក 256 ប៊ីត។",
    ),
    f(
      "A128GCMKW",
      "AES-GCM-KW",
      "oct",
      "RFC 7518 4.7",
      "acceptable",
      "Key wrap with AES-GCM (128-bit); adds iv and tag header members.",
      "Key wrap ជាមួយ AES-GCM (128 ប៊ីត) បន្ថែមសមាជិក header iv និង tag។",
    ),
    f(
      "A192GCMKW",
      "AES-GCM-KW",
      "oct",
      "RFC 7518 4.7",
      "acceptable",
      "Key wrap with AES-GCM (192-bit); adds iv and tag header members.",
      "Key wrap ជាមួយ AES-GCM (192 ប៊ីត) បន្ថែមសមាជិក header iv និង tag។",
    ),
    f(
      "A256GCMKW",
      "AES-GCM-KW",
      "oct",
      "RFC 7518 4.7",
      "acceptable",
      "Key wrap with AES-GCM (256-bit); adds iv and tag header members.",
      "Key wrap ជាមួយ AES-GCM (256 ប៊ីត) បន្ថែមសមាជិក header iv និង tag។",
    ),
    f(
      "ECDH-ES",
      "ECDH-ES",
      "EC/OKP",
      "RFC 7518 4.6",
      "recommended",
      "Ephemeral-static ECDH; the derived key is the CEK itself (no encrypted_key part).",
      "ECDH ephemeral-static៖ កូនសោដែលទទួលបានគឺជា CEK ផ្ទាល់ (គ្មានផ្នែក encrypted_key)។",
    ),
    f(
      "ECDH-ES+A128KW",
      "ECDH-ES",
      "EC/OKP",
      "RFC 7518 4.6",
      "recommended",
      "ECDH-ES deriving a 128-bit key-wrapping key.",
      "ECDH-ES បង្កើតកូនសោ wrap 128 ប៊ីត។",
    ),
    f(
      "ECDH-ES+A192KW",
      "ECDH-ES",
      "EC/OKP",
      "RFC 7518 4.6",
      "recommended",
      "ECDH-ES deriving a 192-bit key-wrapping key.",
      "ECDH-ES បង្កើតកូនសោ wrap 192 ប៊ីត។",
    ),
    f(
      "ECDH-ES+A256KW",
      "ECDH-ES",
      "EC/OKP",
      "RFC 7518 4.6",
      "recommended",
      "ECDH-ES deriving a 256-bit key-wrapping key.",
      "ECDH-ES បង្កើតកូនសោ wrap 256 ប៊ីត។",
    ),
    f(
      "PBES2-HS256+A128KW",
      "PBES2",
      "password",
      "RFC 7518 4.8",
      "acceptable",
      "Password-based: PBKDF2-HMAC-SHA256 then AES-128 key wrap. Strength depends on the password and iteration count.",
      "ផ្អែកលើពាក្យសម្ងាត់៖ PBKDF2-HMAC-SHA256 បន្ទាប់មក AES-128 key wrap។ កម្លាំងអាស្រ័យលើពាក្យសម្ងាត់ និងចំនួន iteration។",
    ),
    f(
      "PBES2-HS384+A192KW",
      "PBES2",
      "password",
      "RFC 7518 4.8",
      "acceptable",
      "Password-based: PBKDF2-HMAC-SHA384 then AES-192 key wrap.",
      "ផ្អែកលើពាក្យសម្ងាត់៖ PBKDF2-HMAC-SHA384 បន្ទាប់មក AES-192 key wrap។",
    ),
    f(
      "PBES2-HS512+A256KW",
      "PBES2",
      "password",
      "RFC 7518 4.8",
      "acceptable",
      "Password-based: PBKDF2-HMAC-SHA512 then AES-256 key wrap.",
      "ផ្អែកលើពាក្យសម្ងាត់៖ PBKDF2-HMAC-SHA512 បន្ទាប់មក AES-256 key wrap។",
    ),
    f(
      "dir",
      "direct",
      "oct",
      "RFC 7518 4.5",
      "acceptable",
      "The shared key is used directly as the CEK; the key must never be reused across messages with CBC-HS or short nonces.",
      "កូនសោចែករំលែកត្រូវបានប្រើជា CEK ដោយផ្ទាល់ កូនសោត្រូវតែមិនប្រើឡើងវិញច្រើនសារ។",
    ),
  ].map((a) => [a.alg, a]),
);
export const ENC_FACTS: Record<string, { cek: number; mode: string; rfc: string; note: Pair }> = {
  A128GCM: {
    cek: 16,
    mode: "AES-GCM",
    rfc: "RFC 7518 5.3",
    note: ["AES-128 in GCM mode (authenticated).", "AES-128 ក្នុងរបៀប GCM (មានការផ្ទៀងផ្ទាត់)។"],
  },
  A192GCM: {
    cek: 24,
    mode: "AES-GCM",
    rfc: "RFC 7518 5.3",
    note: ["AES-192 in GCM mode (authenticated).", "AES-192 ក្នុងរបៀប GCM (មានការផ្ទៀងផ្ទាត់)។"],
  },
  A256GCM: {
    cek: 32,
    mode: "AES-GCM",
    rfc: "RFC 7518 5.3",
    note: ["AES-256 in GCM mode (authenticated): the recommended default.", "AES-256 ក្នុងរបៀប GCM៖ លំនាំដើមដែលបានណែនាំ។"],
  },
  "A128CBC-HS256": {
    cek: 32,
    mode: "AES-CBC + HMAC-SHA-256",
    rfc: "RFC 7518 5.2.3",
    note: ["AES-128-CBC with HMAC-SHA-256 (encrypt-then-MAC, 256-bit CEK).", "AES-128-CBC ជាមួយ HMAC-SHA-256 (CEK 256 ប៊ីត)។"],
  },
  "A192CBC-HS384": {
    cek: 48,
    mode: "AES-CBC + HMAC-SHA-384",
    rfc: "RFC 7518 5.2.4",
    note: ["AES-192-CBC with HMAC-SHA-384 (384-bit CEK).", "AES-192-CBC ជាមួយ HMAC-SHA-384 (CEK 384 ប៊ីត)។"],
  },
  "A256CBC-HS512": {
    cek: 64,
    mode: "AES-CBC + HMAC-SHA-512",
    rfc: "RFC 7518 5.2.5",
    note: ["AES-256-CBC with HMAC-SHA-512 (512-bit CEK).", "AES-256-CBC ជាមួយ HMAC-SHA-512 (CEK 512 ប៊ីត)។"],
  },
};
export const isKeyAlg = (a: unknown): a is string => typeof a === "string" && a in KEY_ALG_FACTS;
export const isEnc = (a: unknown): a is string => typeof a === "string" && a in ENC_FACTS;

/** Prepares a key for an algorithm: password text for PBES2, otherwise a JWK/PEM/secret read through core keys. */
export function jweKey(
  text: string,
  alg: string,
  enc: string,
  o: { secretEncoding?: "utf8" | "base64url" | "base64" | "hex"; kid?: string; purpose: "encrypt" | "decrypt" },
): Jwk {
  if (!isKeyAlg(alg)) failErr("badAlg", { alg: String(alg).slice(0, 40) });
  if (!isEnc(enc)) failErr("badAlg", { alg: String(enc).slice(0, 40) });
  const facts = KEY_ALG_FACTS[alg];
  let jwk: Jwk;
  if (facts.family === "PBES2") {
    checkText(text, 10_000);
    jwk = { kty: "oct", k: b64uEncode(utf8(text.replace(/\r?\n$/, ""))) };
    return jwk;
  }
  jwk = selectKey(parseKeys(checkText(text, 200_000), { secretEncoding: o.secretEncoding }), o.kid).jwk;
  const bad = (reason: string): never => failErr("badKey", { reason });
  if (facts.family === "RSA-OAEP") {
    if (jwk.kty !== "RSA") bad(`${alg} needs an RSA key but the key is ${jwk.kty}`);
    if (o.purpose === "decrypt" && typeof jwk.d !== "string") bad("decrypting needs the RSA private key");
  } else if (facts.family === "ECDH-ES") {
    const okp = jwk.kty === "OKP" && (jwk.crv === "X25519" || jwk.crv === "X448");
    const ec = jwk.kty === "EC" && ["P-256", "P-384", "P-521"].includes(String(jwk.crv));
    if (!okp && !ec) bad(`${alg} needs an EC key (P-256, P-384, P-521) or an X25519/X448 key`);
    if (o.purpose === "decrypt" && typeof jwk.d !== "string") bad("decrypting needs the recipient private key");
  } else {
    if (jwk.kty !== "oct") bad(`${alg} needs a symmetric (oct) key but the key is ${jwk.kty}`);
    const len = b64uDecode(String(jwk.k), "k").length;
    const want = facts.family === "direct" ? CEK_BYTES[enc] : KW_BYTES[alg];
    if (len !== want)
      bad(`${alg}${facts.family === "direct" ? ` with ${enc}` : ""} needs a ${want * 8}-bit key but the key has ${len * 8} bits`);
  }
  return jwk;
}

export interface EncryptInput {
  alg: string;
  enc: string;
  key: Jwk;
  plaintext: string | Bytes;
  extraHeader?: JsonObject;
  serialization?: (typeof SERIALIZATIONS)[number];
  p2c?: number;
  apu?: string;
  apv?: string;
  aad?: string;
}
/** jose checks instanceof Uint8Array in the page realm (jsdom has two realms): copy into a page-realm array. */
const toBytes = (p: string | Bytes): Bytes => new Uint8Array(typeof p === "string" ? utf8(p) : p) as Bytes;

/** Encrypts to the chosen serialization. Returns compact text or JSON text. */
export async function encryptJwe(i: EncryptInput): Promise<string> {
  const p2c = i.p2c ?? 600_000;
  const pbes2 = KEY_ALG_FACTS[i.alg]?.family === "PBES2";
  const protectedHeader = { ...(i.extraHeader ?? {}), alg: i.alg, enc: i.enc } as jose.CompactJWEHeaderParameters;
  const km = {
    ...(i.apu ? { apu: b64uDecode(i.apu, "apu") } : {}),
    ...(i.apv ? { apv: b64uDecode(i.apv, "apv") } : {}),
    ...(pbes2 ? { p2c } : {}),
  };
  if (KEY_ALG_FACTS[i.alg]?.family === "PBES2" && (p2c < 1000 || p2c > MAX_P2C))
    failErr("badOption", { name: "iterations", reason: `use 1000 to ${MAX_P2C}` });
  try {
    const key = await jose.importJWK(i.key as jose.JWK, i.alg);
    if (!i.serialization || i.serialization === "compact") {
      const e = new jose.CompactEncrypt(toBytes(i.plaintext)).setProtectedHeader(protectedHeader);
      if (Object.keys(km).length) e.setKeyManagementParameters(km);
      return await e.encrypt(key);
    }
    const e = new jose.FlattenedEncrypt(toBytes(i.plaintext)).setProtectedHeader(protectedHeader);
    if (i.aad) e.setAdditionalAuthenticatedData(toBytes(i.aad));
    if (Object.keys(km).length) e.setKeyManagementParameters(km);
    const flat = await e.encrypt(key);
    if (i.serialization === "flattened") return JSON.stringify(flat, null, 2);
    const { encrypted_key, header, ...rest } = flat;
    return JSON.stringify(
      { ...rest, recipients: [{ ...(header ? { header } : {}), ...(encrypted_key !== undefined ? { encrypted_key } : {}) }] },
      null,
      2,
    );
  } catch (e) {
    if (e instanceof Error && e.name === "ClientToolError") throw e;
    return fail("CRYPTO_FAILED", ERR.cryptoFailed, { reason: reasonOf(e) });
  }
}

export interface DecryptResult {
  plaintext: Bytes;
  header: JsonObject;
  serialization: "compact" | "flattened" | "general";
}
/** Decrypts with an explicit allow-list: the token header never chooses the algorithms. */
export async function decryptJwe(token: string, key: Jwk, o: { algs: string[]; encs: string[]; maxP2c?: number }): Promise<DecryptResult> {
  const t = token.trim();
  const opts = {
    keyManagementAlgorithms: o.algs,
    contentEncryptionAlgorithms: o.encs,
    maxPBES2Count: Math.min(o.maxP2c ?? MAX_P2C, MAX_P2C),
  };
  try {
    const k = await jose.importJWK(key as jose.JWK, o.algs.length === 1 ? o.algs[0] : undefined);
    if (t.startsWith("{")) {
      const obj = parseJson(t, "The JWE JSON") as JsonObject;
      if (Array.isArray(obj.recipients)) {
        const r = await jose.generalDecrypt(obj as unknown as jose.GeneralJWE, k, opts);
        return { plaintext: r.plaintext as Bytes, header: r.protectedHeader as JsonObject, serialization: "general" };
      }
      const r = await jose.flattenedDecrypt(obj as unknown as jose.FlattenedJWE, k, opts);
      return { plaintext: r.plaintext as Bytes, header: r.protectedHeader as JsonObject, serialization: "flattened" };
    }
    const r = await jose.compactDecrypt(t, k, opts);
    return { plaintext: r.plaintext as Bytes, header: r.protectedHeader as JsonObject, serialization: "compact" };
  } catch (e) {
    if (e instanceof Error && e.name === "ClientToolError") throw e;
    const name = e instanceof Error ? e.name : "";
    if (name === "JWEDecryptionFailed")
      return fail("DECRYPT_FAILED", [
        "Decryption failed: wrong key, wrong password, or the message was modified. Nothing was decrypted.",
        "ការឌិគ្រីបបរាជ័យ៖ កូនសោខុស ពាក្យសម្ងាត់ខុស ឬសារត្រូវបានកែប្រែ។ មិនមានអ្វីត្រូវបានឌិគ្រីបទេ។",
      ]);
    if (name === "JOSEAlgNotAllowed")
      return fail("ALG_NOT_ALLOWED", [
        "The token's alg or enc is not the one you selected. The header never chooses the algorithm; select the right one.",
        "alg ឬ enc របស់ token មិនត្រូវនឹងអ្វីដែលអ្នកបានជ្រើសទេ។ header មិនជ្រើសក្បួនដោះស្រាយទេ។",
      ]);
    if (name === "JWEInvalid") return fail("INVALID_JWE", ["The input is not a well-formed JWE.", "ទិន្នន័យមិនមែនជា JWE ត្រឹមត្រូវទេ។"]);
    return fail("CRYPTO_FAILED", ERR.cryptoFailed, { reason: reasonOf(e) });
  }
}

// ------------------------------------------------------------------------------------ structure
export interface JweParts {
  serialization: "compact" | "flattened" | "general";
  protectedB64: string;
  protectedHeader: JsonObject;
  unprotected?: JsonObject;
  recipients: { header?: JsonObject; encryptedKey: string }[];
  iv: string;
  ciphertext: string;
  tag: string;
  aad?: string;
}
const b64Field = (v: unknown, what: string): string => {
  if (typeof v !== "string") return failErr("badB64", { what, reason: "must be a string" });
  b64uDecode(v, what);
  return v;
};
const hdr = (b64: string, what: string): JsonObject => {
  const text = strictUtf8(b64uDecode(b64, what));
  if (text === null) return failErr("badB64", { what, reason: "is not valid UTF-8" });
  const v = parseJson(text, what);
  return isObject(v) ? v : failErr("notObject", { what });
};

/** Parses a JWE in any serialization without decrypting. */
export function parseJwe(input: string): JweParts {
  const t = checkText(input)
    .trim()
    .replace(/^bearer\s+/i, "");
  if (t.startsWith("{")) {
    const o = parseJson(t, "The JWE JSON");
    if (!isObject(o)) return failErr("notObject", { what: "The JWE JSON" });
    const protectedB64 = o.protected === undefined ? "" : b64Field(o.protected, "protected");
    const recipientsRaw = Array.isArray(o.recipients) ? o.recipients : [{ header: o.header, encrypted_key: o.encrypted_key }];
    if (recipientsRaw.length === 0 || recipientsRaw.length > 100)
      failErr("badOption", { name: "recipients", reason: "expected 1 to 100 recipients" });
    const recipients = recipientsRaw.map((r) => {
      if (!isObject(r)) return failErr("notObject", { what: "A recipient" });
      if (r.header !== undefined && !isObject(r.header)) failErr("notObject", { what: "A recipient header" });
      return {
        ...(r.header ? { header: r.header as JsonObject } : {}),
        encryptedKey: r.encrypted_key === undefined ? "" : b64Field(r.encrypted_key, "encrypted_key"),
      };
    });
    if (o.unprotected !== undefined && !isObject(o.unprotected)) failErr("notObject", { what: "unprotected" });
    return {
      serialization: Array.isArray(o.recipients) ? "general" : "flattened",
      protectedB64,
      protectedHeader: protectedB64 ? hdr(protectedB64, "The protected header") : {},
      ...(o.unprotected ? { unprotected: o.unprotected as JsonObject } : {}),
      recipients,
      iv: o.iv === undefined ? "" : b64Field(o.iv, "iv"),
      ciphertext: b64Field(o.ciphertext, "ciphertext"),
      tag: o.tag === undefined ? "" : b64Field(o.tag, "tag"),
      ...(o.aad !== undefined ? { aad: b64Field(o.aad, "aad") } : {}),
    };
  }
  const p = t.split(".");
  if (p.length === 3)
    fail("IS_JWS", [
      "This has three parts: it is a JWS (signed), not a JWE. Use the JWS tools.",
      "នេះមានបីផ្នែក៖ វាគឺជា JWS (បានចុះហត្ថលេខា) មិនមែន JWE ទេ។ សូមប្រើឧបករណ៍ JWS។",
    ]);
  if (p.length !== 5)
    return fail("NOT_JWE", [
      "Not a JWE: expected five Base64URL parts (header.encrypted_key.iv.ciphertext.tag) or a JSON serialization.",
      "មិនមែន JWE ទេ៖ ត្រូវមានប្រាំផ្នែក Base64URL (header.encrypted_key.iv.ciphertext.tag) ឬ JSON។",
    ]);
  if (!p[0]) failErr("notJwt");
  const [h, ek, iv, ct, tag] = p;
  for (const [v, w] of [
    [ek, "encrypted_key"],
    [iv, "iv"],
    [ct, "ciphertext"],
    [tag, "tag"],
  ] as const)
    b64uDecode(v, w);
  return {
    serialization: "compact",
    protectedB64: h,
    protectedHeader: hdr(h, "The protected header"),
    recipients: [{ encryptedKey: ek }],
    iv,
    ciphertext: ct,
    tag,
  };
}

/** Merged header view of the first recipient (protected + shared unprotected + per-recipient). Duplicates are reported by the caller. */
export function mergedHeader(p: JweParts, recipient = 0): { header: JsonObject; duplicates: string[] } {
  const count = new Map<string, number>();
  for (const h of [p.protectedHeader, p.unprotected ?? {}, p.recipients[recipient]?.header ?? {}])
    for (const k of Object.keys(h)) count.set(k, (count.get(k) ?? 0) + 1);
  const dup = [...count].filter(([, n]) => n > 1).map(([k]) => k);
  return { header: { ...(p.recipients[recipient]?.header ?? {}), ...(p.unprotected ?? {}), ...p.protectedHeader }, duplicates: dup };
}

/** Converts between serializations; refuses when information would be lost. */
export function convertJwe(p: JweParts, to: "compact" | "flattened" | "general"): string {
  if (to === "compact") {
    const lost: string[] = [];
    if (p.recipients.length !== 1) lost.push("more than one recipient");
    if (p.unprotected) lost.push("shared unprotected header");
    if (p.recipients[0]?.header) lost.push("per-recipient header");
    if (p.aad !== undefined) lost.push("aad");
    if (!p.protectedB64) lost.push("no protected header");
    if (lost.length)
      return fail(
        "LOSSY",
        [
          "Cannot write the compact serialization without losing: {what}. Use flattened or general JSON.",
          "មិនអាចសរសេរទម្រង់ compact ដោយមិនបាត់បង់៖ {what}។ សូមប្រើ JSON flattened ឬ general។",
        ],
        { what: lost.join(", ") },
      );
    return [p.protectedB64, p.recipients[0].encryptedKey, p.iv, p.ciphertext, p.tag].join(".");
  }
  const base = { ...(p.protectedB64 ? { protected: p.protectedB64 } : {}), ...(p.unprotected ? { unprotected: p.unprotected } : {}) };
  const tail = {
    ...(p.iv ? { iv: p.iv } : {}),
    ciphertext: p.ciphertext,
    ...(p.tag ? { tag: p.tag } : {}),
    ...(p.aad !== undefined ? { aad: p.aad } : {}),
  };
  const rec = (r: JweParts["recipients"][number]) => ({
    ...(r.header ? { header: r.header } : {}),
    ...(r.encryptedKey ? { encrypted_key: r.encryptedKey } : {}),
  });
  if (to === "flattened") {
    if (p.recipients.length !== 1)
      return fail(
        "LOSSY",
        [
          "Cannot write the compact serialization without losing: {what}. Use flattened or general JSON.",
          "មិនអាចសរសេរទម្រង់ compact ដោយមិនបាត់បង់៖ {what}។ សូមប្រើ JSON flattened ឬ general។",
        ],
        { what: "more than one recipient" },
      );
    return JSON.stringify({ ...base, ...rec(p.recipients[0]), ...tail }, null, 2);
  }
  return JSON.stringify({ ...base, recipients: p.recipients.map(rec), ...tail }, null, 2);
}

export const b64uJson = (o: unknown): string => b64uEncodeText(JSON.stringify(o));
