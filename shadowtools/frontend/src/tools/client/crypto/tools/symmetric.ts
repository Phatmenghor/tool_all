/* Symmetric encryption / decryption tools (AES modes, ChaCha family, legacy and regional ciphers, Fernet) and the cipher comparison. */
import { Opts } from "../../shared/opts";
import { CIPHERS, comboStrength, crypt, ivLength, type CryptParams, type Mode } from "../algos/cipher";
import {
  fromBase64,
  fromHex,
  parseBytes,
  randomBytes,
  strictUtf8,
  toBase64,
  toBase64Url,
  toHex,
  utf8,
  type Bytes,
  type InEnc,
} from "../core/bytes";
import { fail } from "../core/errors";
import { withStatus } from "../core/meta";
import { area, inputEnc, keyEnc, num, sel, tool, bool, readInput, type COption, type CTool } from "../core/spec";

interface Def {
  cipher: string;
  mode?: Mode;
  keySize?: number;
}

export const SYM_SLUGS: Record<string, Def> = {
  "aes-encryption-decryption": { cipher: "aes" },
  "aes-128-encryption-decryption": { cipher: "aes", keySize: 16 },
  "aes-192-encryption-decryption": { cipher: "aes", keySize: 24 },
  "aes-256-encryption-decryption": { cipher: "aes", keySize: 32 },
  "aes-gcm-encryption-decryption": { cipher: "aes", mode: "gcm" },
  "aes-cbc-encryption-decryption": { cipher: "aes", mode: "cbc" },
  "aes-ctr-encryption-decryption": { cipher: "aes", mode: "ctr" },
  "aes-ccm-encryption-decryption": { cipher: "aes", mode: "ccm" },
  "aes-ecb-encryption-decryption": { cipher: "aes", mode: "ecb" },
  "aes-siv-encryption-decryption": { cipher: "aes", mode: "siv" },
  "chacha20-encryption-decryption": { cipher: "chacha20" },
  "chacha20-poly1305-encryption-decryption": { cipher: "chacha20poly1305" },
  "xchacha20-poly1305-encryption-decryption": { cipher: "xchacha20poly1305" },
  "des-encryption-decryption": { cipher: "des" },
  "triple-des-encryption-decryption": { cipher: "3des" },
  "blowfish-encryption-decryption": { cipher: "blowfish" },
  "twofish-encryption-decryption": { cipher: "twofish" },
  "camellia-encryption-decryption": { cipher: "camellia" },
  "serpent-encryption-decryption": { cipher: "serpent" },
  "sm4-encryption-decryption": { cipher: "sm4" },
  "rc4-encryption-decryption": { cipher: "rc4" },
  "fernet-encryption-decryption": { cipher: "fernet" },
};

const CT_ENC = ["base64", "hex", "base64url"] as const;
const ctFormat = (b: Uint8Array, e: string) => (e === "hex" ? toHex(b) : e === "base64url" ? toBase64Url(b) : toBase64(b));
const ctParse = (s: string, e: string): Bytes => (e === "hex" ? fromHex(s, "ciphertext") : fromBase64(s, "ciphertext"));

const WARN: Record<string, string> = {
  ecb: "ECB leaks patterns (identical plaintext blocks give identical ciphertext blocks). Educational / compatibility only.",
  cbc: "CBC and CTR give confidentiality only: nothing detects tampering. Prefer AES-GCM or ChaCha20-Poly1305.",
  ctr: "CTR gives confidentiality only and breaks completely if a nonce is ever reused with the same key.",
  cfb: "CFB gives confidentiality only: nothing detects tampering.",
};

/** The shared encrypt/decrypt tool body for one cipher definition. */
export function symTool(def: Def): CTool {
  const info = CIPHERS[def.cipher];
  const fixedMode = def.mode;
  const modes = fixedMode ? [fixedMode] : info.modes;
  const isAes = def.cipher === "aes";
  const streamish = def.cipher === "fernet" || def.cipher === "rc4";
  const options: COption[] = [
    sel("operation", ["encrypt", "decrypt"]),
    area(),
    inputEnc,
    sel("ciphertextEncoding", CT_ENC),
    { name: "key", type: "password", required: false },
    keyEnc,
    ...(modes.length > 1 ? [sel("mode", modes, info.defaultMode)] : []),
    ...(isAes && !def.keySize && !fixedMode ? [sel("keySize", ["256", "192", "128"], "256")] : []),
    ...(isAes && !def.keySize && fixedMode ? [sel("keySize", ["256", "192", "128"], "256")] : []),
    ...(def.cipher === "fernet" || def.cipher === "rc4"
      ? []
      : [{ name: "iv", type: "text" as const }, sel("ivEncoding", ["hex", "base64"])]),
    ...(info.aead || isAes ? [{ name: "aad", type: "text" as const }] : []),
    ...(isAes && (!fixedMode || fixedMode === "ccm") ? [num("tagLength", 16, 4, 16)] : []),
    ...(!info.aead && !streamish && modes.some((m) => m === "cbc" || m === "ecb") ? [sel("padding", ["pkcs7", "none"])] : []),
    ...(def.cipher === "chacha20" ? [num("counter", 0, 0, 4294967295)] : []),
    ...(def.cipher === "rc4" ? [num("drop", 0, 0, 4096)] : []),
    ...(def.cipher === "fernet" ? [num("maxAgeSeconds", 0, 0, 31536000 * 10)] : []),
  ];
  return tool(
    options,
    async (o: Opts, ctx) => {
      const encrypt = o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt";
      const mode = (fixedMode ?? o.choice("mode", modes as readonly Mode[], info.defaultMode)) as Mode;
      const raw = readInput(o, ctx);
      const ctEnc = o.choice("ciphertextEncoding", CT_ENC, "base64");
      const keyRaw = o.str("key", "") ?? "";
      let generated = false;
      let key: Bytes;
      const wantLen =
        def.keySize ??
        (isAes
          ? Number(o.choice("keySize", ["128", "192", "256"], "256")) / 8
          : info.keySizes[info.keySizes.length > 2 ? 1 : info.keySizes.length - 1]);
      if (keyRaw === "") {
        if (!encrypt) fail("fieldRequired", { field: "key" });
        generated = true;
        key = randomBytes(
          def.cipher === "aes" && mode === "siv"
            ? wantLen * 2
            : def.cipher === "fernet"
              ? 32
              : def.cipher === "rc4"
                ? 16
                : def.cipher === "des"
                  ? 8
                  : def.cipher === "3des"
                    ? 24
                    : wantLen,
        );
      } else {
        const ke = o.choice<InEnc>("keyEncoding", ["hex", "utf8", "base64", "base64url"], "hex");
        key = def.cipher === "fernet" ? fromBase64(keyRaw.trim(), "key") : parseBytes(keyRaw, ke, "key");
      }
      if (def.keySize && isAes && key.length !== def.keySize && !(mode === "siv"))
        fail("badLength", { field: "key", expected: def.keySize, got: key.length });
      const ivRaw = o.str("iv", "") ?? "";
      const iv = ivRaw ? parseBytes(ivRaw, o.choice<InEnc>("ivEncoding", ["hex", "base64"], "hex"), "iv") : null;
      const aadRaw = o.str("aad", "") ?? "";
      const params: CryptParams = {
        cipher: def.cipher,
        mode,
        key,
        iv,
        aad: utf8(aadRaw),
        tagLen: o.int("tagLength", 16, 4, 16),
        pad: o.choice("padding", ["pkcs7", "none"], "pkcs7") === "pkcs7",
        counter: o.int("counter", 0, 0, 4294967295),
        drop: o.int("drop", 0, 0, 4096),
        ttl: o.int("maxAgeSeconds", 0, 0, 315360000),
      };
      const strength = comboStrength(def.cipher, mode);
      const common = {
        cipher: info.label,
        mode: info.modes.length > 1 || def.cipher === "aes" ? mode : undefined,
        standard: info.note,
        keyBits: key.length * 8,
      };
      if (encrypt) {
        const plain = parseBytes(raw, o.choice<InEnc>("inputEncoding", ["utf8", "hex", "base64", "base64url"], "utf8"));
        const r = await crypt(params, plain, true);
        const isToken = def.cipher === "fernet";
        const out = isToken ? new TextDecoder().decode(r.data) : ctFormat(r.data, ctEnc);
        const packed = r.iv && !isToken ? new Uint8Array([...r.iv, ...r.data]) : null;
        const w = WARN[mode] && !info.aead ? WARN[mode] : undefined;
        return withStatus(
          {
            ...common,
            ...(generated
              ? {
                  generatedKey: isToken ? toBase64Url(key) + "=" : toHex(key),
                  keyNote: "Random key from the browser CSPRNG; copy it now, it is not stored.",
                }
              : {}),
            ...(r.iv && !isToken ? { iv: toHex(r.iv) } : {}),
            ciphertext: out,
            ...(r.tag
              ? {
                  tag: toHex(r.tag),
                  tagNote: mode === "siv" ? "SIV tag is the first 16 bytes of the ciphertext." : "The tag is appended to the ciphertext.",
                }
              : {}),
            ...(packed
              ? { packed: ctFormat(packed, ctEnc), packedNote: "IV || ciphertext (|| tag): paste into Decrypt with the IV box empty." }
              : {}),
            ...(w ? { warning: w } : {}),
          },
          strength === "modern" ? undefined : strength,
        );
      }
      const data = def.cipher === "fernet" ? utf8(raw.trim()) : ctParse(raw, ctEnc);
      const r = await crypt(params, data, false);
      const asText = strictUtf8(r.data);
      return withStatus(
        {
          ...common,
          ...(asText !== null ? { plaintext: asText } : { plaintextNote: "Result is not valid UTF-8; shown as hex." }),
          plaintextHex: toHex(r.data),
          authenticated: info.aead || mode === "gcm" || mode === "ccm" || mode === "siv",
        },
        strength === "modern" ? undefined : strength,
      );
    },
    { strength: comboStrength(def.cipher, (fixedMode ?? info.defaultMode) as Mode) },
  );
}

export const SYMMETRIC_TOOLS: Record<string, CTool> = {
  ...Object.fromEntries(Object.entries(SYM_SLUGS).map(([slug, def]) => [slug, symTool(def)])),
  "symmetric-encryption-algorithm-comparison": tool([bool("includeModes", true)], (o) => {
    const rows: Record<string, unknown> = {};
    for (const c of Object.values(CIPHERS)) {
      rows[c.label] = {
        keyBits: c.keySizes.map((k) => k * 8),
        blockBits:
          c.id === "aes" || ["twofish", "camellia", "serpent", "sm4", "fernet"].includes(c.id)
            ? 128
            : c.id.startsWith("chacha") || c.id === "rc4"
              ? "stream"
              : 64,
        authenticated: c.aead,
        nonceBytes: ivLength(c.id, c.defaultMode) || undefined,
        status: c.strength,
        standard: c.note,
        ...(o.bool("includeModes", true) ? { modes: c.modes.map((m) => `${m}: ${comboStrength(c.id, m)}`) } : {}),
        advice:
          c.aead || c.id === "aes"
            ? "Use an authenticated mode (AES-GCM, ChaCha20-Poly1305)."
            : c.strength === "modern"
              ? "Add a MAC (encrypt-then-MAC) or prefer an AEAD."
              : "Compatibility only.",
      };
    }
    return { recommended: ["AES-256-GCM", "ChaCha20-Poly1305", "XChaCha20-Poly1305 (random nonces)"], ciphers: rows };
  }),
};
