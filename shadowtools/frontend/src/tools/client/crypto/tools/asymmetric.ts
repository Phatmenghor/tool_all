/* Asymmetric tools: RSA, ECC / EdDSA / X-curve key generators and validators, ECIES, ElGamal, Diffie-Hellman, ECDH, hybrid encryption, and all digital-signature tools. */
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { Opts } from "../../shared/opts";
import {
  dhShared,
  eciesDecrypt,
  eciesEncrypt,
  elgamalDecrypt,
  elgamalEncrypt,
  elgamalKeyPair,
  ffKeyPair,
  modPow,
  modpPrime,
} from "../algos/asym";
import { CURVES, generate, importKey, privatePem, publicPem, toJwk, type CurveId } from "../algos/keys";
import { RSA_HASHES, generateRsa, inspectRsa, parsePublic, rsaDecrypt, rsaEncrypt, rsaPublicPems, type RsaHash } from "../algos/rsa";
import { SIG_ALGS, SIG_HASHES, derToRaw, isRsaPem, rawToDer, signData, verifyData, type SigAlg } from "../algos/sign";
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
import { area, bytesIn, inputEnc, num, pass, readInput, sel, text, tool, type CTool } from "../core/spec";
import { gcm } from "@noble/ciphers/aes.js";

const CT = ["base64", "hex", "base64url"] as const;
const fmtCt = (b: Uint8Array, e: string) => (e === "hex" ? toHex(b) : e === "base64url" ? toBase64Url(b) : toBase64(b));
const parseCt = (s: string, e: string): Bytes => (e === "hex" ? fromHex(s, "ciphertext") : fromBase64(s, "ciphertext"));
const keyArea = (name: string, required = false) => ({ name, type: "textarea" as const, required });

async function fingerprint(pubPem: string): Promise<string> {
  return toHex(sha256(new TextEncoder().encode(pubPem.replace(/\s+/g, ""))));
}

const rsaOp = (scheme: "oaep" | "pkcs1" | "choose"): CTool =>
  tool(
    [
      sel("operation", ["encrypt", "decrypt"]),
      area(),
      inputEnc,
      sel("ciphertextEncoding", CT),
      keyArea("publicKey"),
      keyArea("privateKey"),
      pass("passphrase", false),
      ...(scheme === "choose" ? [sel("scheme", ["oaep", "pkcs1"])] : []),
      sel("hash", RSA_HASHES, "sha256"),
    ],
    async (o, ctx) => {
      const sc = scheme === "choose" ? o.choice("scheme", ["oaep", "pkcs1"], "oaep") : scheme;
      const hash = o.choice<RsaHash>("hash", RSA_HASHES, "sha256");
      const enc = o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt";
      const ce = o.choice("ciphertextEncoding", CT, "base64");
      const warn =
        sc === "pkcs1"
          ? { warning: "RSAES-PKCS1-v1_5 is vulnerable to padding-oracle (Bleichenbacher) attacks. Compatibility only; use RSA-OAEP." }
          : {};
      if (enc) {
        let pub = o.str("publicKey", "") ?? "";
        let generated: string | undefined;
        if (!pub.trim()) {
          const pair = await generateRsa(2048);
          pub = pair.publicSpki;
          generated = pair.privatePkcs8;
        }
        const ct = await rsaEncrypt(pub, bytesIn(o, ctx), sc, hash);
        return withStatus(
          {
            scheme: sc === "oaep" ? `RSA-OAEP (${hash}, MGF1-${hash})` : "RSAES-PKCS1-v1_5",
            ciphertext: fmtCt(ct, ce),
            ...(generated
              ? {
                  generatedPrivateKey: generated,
                  generatedPublicKey: pub,
                  keyNote: "Ephemeral 2048-bit pair generated in your browser; keep the private key to decrypt.",
                }
              : {}),
            ...warn,
          },
          sc === "pkcs1" ? "legacy" : undefined,
        );
      }
      const pt = await rsaDecrypt(
        o.str("privateKey", "", true) ?? "",
        o.str("passphrase", "") ?? "",
        parseCt(readInput(o, ctx), ce),
        sc,
        hash,
      );
      const t = strictUtf8(pt);
      return { scheme: sc, ...(t !== null ? { plaintext: t } : {}), plaintextHex: toHex(pt), ...warn };
    },
    { strength: scheme === "pkcs1" ? "legacy" : undefined },
  );

const curveSet = (ids: CurveId[]) => ids;
const keyGen = (ids: CurveId[]): CTool =>
  tool([sel("curve", ids, ids[0]), sel("format", ["pem", "jwk", "hex"])], (o) => {
    const id = o.choice("curve", ids, ids[0]);
    const k = generate(id);
    const base = {
      algorithm: CURVES[id].label,
      publicKeyBits: k.pub.length * 8,
      privateKeyNote: "Generated with the browser CSPRNG; shown once and never stored or logged.",
    };
    const all = {
      privateKeyPem: privatePem(k),
      publicKeyPem: publicPem(k),
      jwk: toJwk(k),
      privateKeyHex: toHex(k.priv!),
      publicKeyHex: toHex(k.pub),
    };
    const f = o.choice("format", ["pem", "jwk", "hex"], "pem");
    return {
      ...base,
      ...(f === "pem"
        ? { privateKey: all.privateKeyPem, publicKey: all.publicKeyPem }
        : f === "jwk"
          ? { jwk: all.jwk }
          : { privateKeyHex: all.privateKeyHex, publicKeyHex: all.publicKeyHex }),
      fingerprintSha256: toHex(sha256(k.pub)),
    };
  });

const sigHash = sel("hash", SIG_HASHES, "sha256");
const SIG_ENC = ["base64", "hex", "base64url"] as const;

function sigTools(slugAlg: SigAlg | null, file: boolean): { gen: CTool; val: CTool } {
  const algOpt = slugAlg ? [] : [sel("algorithm", SIG_ALGS, "ed25519")];
  const pssOpt = slugAlg === "rsa-pss" || !slugAlg ? [num("saltLength", 32, 0, 512)] : [];
  const fmtOpt = slugAlg === "ecdsa" || !slugAlg ? [sel("signatureFormat", ["der", "raw"])] : [];
  const src = file ? [] : [area(), inputEnc];
  const getData = (o: Opts, ctx: { text: string; files: File[] }): Promise<Bytes> | Bytes => (file ? readFile(ctx.files) : bytesIn(o, ctx));
  const alg = (o: Opts): SigAlg => slugAlg ?? o.choice("algorithm", SIG_ALGS, "ed25519");
  const hashFor = (o: Opts, a: SigAlg) => (a === "ecdsa" && !o.raw.hash ? "auto" : o.choice("hash", SIG_HASHES, "sha256"));
  const extra = { ...(file ? { files: { label: "File", accept: ["*/*"], min: 1, max: 1 } } : {}) };
  const gen = tool(
    [...src, ...algOpt, keyArea("privateKey"), pass("passphrase", false), sigHash, ...fmtOpt, ...pssOpt, sel("signatureEncoding", SIG_ENC)],
    async (o, ctx) => {
      const a = alg(o);
      const hash = a === "dsa" || a.startsWith("rsa") || o.raw.hash ? o.choice("hash", SIG_HASHES, "sha256") : hashFor(o, a);
      const out = await signData(
        a,
        o.str("privateKey", "") ?? "",
        o.str("passphrase", "") ?? "",
        await getData(o, ctx),
        hash,
        o.choice("signatureFormat", ["der", "raw"], "der"),
        o.int("saltLength", 32, 0, 512),
      );
      const se = o.choice("signatureEncoding", SIG_ENC, "base64");
      return withStatus(
        {
          algorithm: a,
          hash: a.startsWith("ed") ? "built in (SHA-512 / SHAKE256)" : hash,
          signatureFormat: out.format,
          signature: fmtCt(out.signature, se),
          signatureBytes: out.signature.length,
          publicKey: out.publicKey,
          ...(out.generatedPrivateKey
            ? {
                generatedPrivateKey: out.generatedPrivateKey,
                keyNote: "No private key given: an ephemeral key pair was generated in the browser. Copy it now; nothing is stored.",
              }
            : {}),
        },
        a === "dsa" ? "educational" : hash === "sha1" ? "legacy" : undefined,
      );
    },
    extra,
  );
  const val = tool(
    [
      ...src,
      ...algOpt,
      keyArea("publicKey", true),
      { name: "signature", type: "textarea", required: true },
      sel("signatureEncoding", SIG_ENC),
      sigHash,
      ...fmtOpt,
      ...pssOpt,
    ],
    async (o, ctx) => {
      const a = alg(o);
      const hash = a === "dsa" || a.startsWith("rsa") || o.raw.hash ? o.choice("hash", SIG_HASHES, "sha256") : hashFor(o, a);
      const ok = await verifyData(
        a,
        o.str("publicKey", "", true) ?? "",
        await getData(o, ctx),
        parseCt(o.str("signature", "", true) ?? "", o.choice("signatureEncoding", SIG_ENC, "base64")),
        hash,
        o.choice("signatureFormat", ["der", "raw"], "der"),
        o.int("saltLength", 32, 0, 512),
      );
      const isKhmer = typeof document !== "undefined" && document.documentElement.lang === "km";
      const validMessage = isKhmer
        ? "ហត្ថលេខាមានសុពលភាពសម្រាប់ទិន្នន័យបញ្ចូល និងសោនេះ។"
        : "Signature is valid for this exact input and key.";
      const invalidMessage = isKhmer
        ? "មិនអាចផ្ទៀងផ្ទាត់ហត្ថលេខាបានទេ។ សូមពិនិត្យសោ ទិន្នន័យបញ្ចូល មុខងារហាស និងទម្រង់ហត្ថលេខា ឬពិនិត្យថាតើទិន្នន័យត្រូវបានកែប្រែឬអត់។"
        : "Signature does NOT verify: wrong key, wrong input, wrong hash/format or tampered data.";
      return {
        algorithm: a,
        valid: ok,
        result: ok ? validMessage : invalidMessage,
      };
    },
    extra,
  );
  return { gen, val };
}

async function readFile(files: File[]): Promise<Bytes> {
  if (!files.length) fail("needFile");
  if (files[0].size > 256 * 1024 * 1024) fail("tooLarge", { limit: "256 MiB" });
  return new Uint8Array(await files[0].arrayBuffer()) as Bytes;
}

const ecdhCurves: CurveId[] = ["p256", "p384", "p521", "secp256k1", "x25519", "x448"];
const DH_BITS = ["2048", "3072", "1536"] as const;
/** A hex number typed by the user; anything else is a tool error, not a BigInt crash. */
function hexNumber(value: string, what: string): bigint {
  const hex = value.trim();
  if (!/^[0-9a-f]+$/i.test(hex)) fail("badFormat", { what, reason: "expected hexadecimal digits" });
  return BigInt(`0x${hex}`);
}

const sg = {
  rsa: sigTools("rsa-pkcs1", false),
  pss: sigTools("rsa-pss", false),
  ecdsa: sigTools("ecdsa", false),
  ed25519: sigTools("ed25519", false),
  ed448: sigTools("ed448", false),
  dsa: sigTools("dsa", false),
  generic: sigTools(null, false),
  file: sigTools(null, true),
  message: sigTools(null, false),
};

export const ASYM_TOOLS: Record<string, CTool> = {
  "rsa-encryption-decryption": rsaOp("choose"),
  "rsa-oaep-encryption-decryption": rsaOp("oaep"),
  "rsa-pkcs1-v15-encryption-decryption": rsaOp("pkcs1"),
  "rsa-key-pair-generator": tool([sel("bits", ["2048", "3072", "4096"]), sel("publicExponent", ["65537", "3"])], async (o) => {
    const bits = Number(o.choice("bits", ["2048", "3072", "4096"], "2048"));
    const exp = Number(o.choice("publicExponent", ["65537", "3"], "65537"));
    const p = await generateRsa(bits, exp);
    return {
      algorithm: `RSA-${bits}`,
      publicExponent: exp,
      privateKeyPkcs8: p.privatePkcs8,
      privateKeyPkcs1: p.privatePkcs1,
      publicKeySpki: p.publicSpki,
      publicKeyPkcs1: p.publicPkcs1,
      fingerprintSha256: await fingerprint(p.publicSpki),
      note: "Generated by WebCrypto in your browser; the private key is shown once and never stored.",
    };
  }),
  "rsa-public-key-extractor": tool([keyArea("privateKey", true), pass("passphrase", false)], async (o, ctx) => {
    const k = ctx.text || (o.str("privateKey", "", true) ?? "");
    const p = await rsaPublicPems(k, o.str("passphrase", "") ?? "");
    return { publicKeySpki: p.spki, publicKeyPkcs1: p.pkcs1, fingerprintSha256: await fingerprint(p.spki) };
  }),
  "rsa-key-validator": tool([keyArea("key", true), pass("passphrase", false)], async (o, ctx) =>
    inspectRsa(ctx.text || (o.str("key", "", true) ?? ""), o.str("passphrase", "") ?? ""),
  ),
  "ecc-key-pair-generator": keyGen(curveSet(["p256", "p384", "p521", "secp256k1"])),
  "ed25519-key-pair-generator": keyGen(["ed25519"]),
  "ed448-key-pair-generator": keyGen(["ed448"]),
  "x25519-key-pair-generator": keyGen(["x25519"]),
  "x448-key-pair-generator": keyGen(["x448"]),
  "ecc-key-validator": tool([keyArea("key", true)], (o, ctx) => {
    const k = importKey(ctx.text || (o.str("key", "", true) ?? ""));
    const problems: string[] = [];
    let onCurve = true;
    try {
      if (k.curve.family === "ec") k.curve.impl.Point.fromBytes(k.pub).assertValidity();
    } catch {
      onCurve = false;
      problems.push("public point is not on the curve");
    }
    return {
      type: k.priv ? "private" : "public",
      curve: k.curve.label,
      family: k.curve.family === "ec" ? "ECDSA / ECDH" : k.curve.family === "ed" ? "EdDSA" : "Montgomery ECDH",
      publicKeyBytes: k.pub.length,
      pointOnCurve: onCurve,
      securityBits: Math.floor(k.curve.size * 4),
      valid: problems.length === 0,
      problems,
    };
  }),
  "ecies-encryption-decryption": tool(
    [
      sel("operation", ["encrypt", "decrypt"]),
      area(),
      inputEnc,
      sel("ciphertextEncoding", CT),
      sel("curve", ["x25519", "p256"]),
      keyArea("publicKey"),
      keyArea("privateKey"),
    ],
    (o, ctx) => {
      const curve = o.choice("curve", ["x25519", "p256"], "x25519");
      const ce = o.choice("ciphertextEncoding", CT, "base64");
      if (o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt") {
        let pubText = o.str("publicKey", "") ?? "";
        let generated: string | undefined;
        if (!pubText.trim()) {
          const k = generate(curve);
          pubText = publicPem(k);
          generated = privatePem(k);
        }
        const pub = importKey(pubText);
        if (pub.curve.id !== curve) fail("badKey", { reason: `key is ${pub.curve.label}, expected ${curve}` });
        return {
          construction: "ephemeral ECDH + HKDF-SHA256 + AES-256-GCM (this tool's envelope; not interoperable with other ECIES variants)",
          ciphertext: fmtCt(eciesEncrypt(curve, pub.pub, bytesIn(o, ctx)), ce),
          ...(generated ? { generatedPrivateKey: generated, generatedPublicKey: pubText } : {}),
        };
      }
      const priv = importKey(o.str("privateKey", "", true) ?? "");
      if (!priv.priv) fail("badKey", { reason: "private key required" });
      const pt = eciesDecrypt(curve, priv.priv, parseCt(readInput(o, ctx), ce));
      const t = strictUtf8(pt);
      return { ...(t !== null ? { plaintext: t } : {}), plaintextHex: toHex(pt) };
    },
  ),
  "elgamal-encryption-decryption": tool(
    [
      sel("operation", ["encrypt", "decrypt"]),
      area(),
      sel("groupBits", DH_BITS),
      { name: "publicKey", type: "text" },
      { name: "privateKey", type: "password" },
    ],
    (o, ctx) => {
      const bits = Number(o.choice("groupBits", DH_BITS, "2048")) as 2048;
      if (o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt") {
        const given = o.str("publicKey", "") ?? "";
        const kp = given ? null : elgamalKeyPair(bits);
        const y = given ? hexNumber(given, "public key") : kp!.y;
        const c = elgamalEncrypt(bits, y, utf8(readInput(o, ctx)));
        return {
          educational: "Textbook ElGamal is malleable and not CCA-secure. Learning only.",
          group: `RFC 3526 ${bits}-bit MODP`,
          c1: c.c1.toString(16),
          c2: c.c2.toString(16),
          ciphertext: `${c.c1.toString(16)}:${c.c2.toString(16)}`,
          ...(kp ? { generatedPublicKey: kp.y.toString(16), generatedPrivateKey: kp.x.toString(16) } : {}),
        };
      }
      const [c1, c2] = readInput(o, ctx).trim().split(":");
      if (!c1 || !c2) fail("badFormat", { what: "ciphertext", reason: "expected c1:c2 in hex" });
      const m = elgamalDecrypt(
        bits,
        hexNumber(o.str("privateKey", "", true) ?? "", "private key"),
        hexNumber(c1, "ciphertext"),
        hexNumber(c2, "ciphertext"),
      );
      return { plaintext: strictUtf8(m) ?? undefined, plaintextHex: toHex(m) };
    },
    { strength: "educational" },
  ),
  "diffie-hellman-key-exchange": tool(
    [sel("groupBits", DH_BITS), { name: "privateValue", type: "password" }, { name: "peerPublicValue", type: "text" }],
    (o) => {
      const bits = Number(o.choice("groupBits", DH_BITS, "2048")) as 2048;
      const mine = o.str("privateValue", "") ? { x: hexNumber(o.str("privateValue", "") ?? "", "private value"), y: 0n } : ffKeyPair(bits);
      const p = modpPrime(bits);
      const y = modPow(2n, mine.x, p);
      const out: Record<string, unknown> = {
        group: `RFC 3526 ${bits}-bit MODP (g = 2)`,
        // Whole bytes: an odd number of hex digits is decoded wrongly by byte-oriented peers.
        yourPrivateValueHex: mine.x.toString(16).padStart(Math.ceil(mine.x.toString(16).length / 2) * 2, "0"),
        yourPublicValueHex: y.toString(16).padStart(bits / 4, "0"),
      };
      const peer = o.str("peerPublicValue", "") ?? "";
      if (peer) {
        const s = dhShared(bits, mine.x, hexNumber(peer, "peer public value"));
        const bytes = fromHex(s.toString(16).padStart(bits / 4, "0"));
        out.sharedSecretHex = toHex(bytes);
        out.derivedKeyHkdfSha256 = toHex(hkdf(sha256, bytes, undefined, utf8("dh-key-exchange"), 32));
      } else
        out.note =
          "Send your public value to the peer; paste theirs to compute the shared secret. Plain DH is unauthenticated (man-in-the-middle).";
      return out;
    },
  ),
  "ecdh-key-exchange": tool([sel("curve", ecdhCurves, "x25519"), keyArea("privateKey"), keyArea("peerPublicKey")], (o) => {
    const id = o.choice("curve", ecdhCurves, "x25519");
    const priv = (o.str("privateKey", "") ?? "").trim() ? importKey(o.str("privateKey", "") ?? "") : generate(id);
    if (priv.curve.id !== id || !priv.priv) fail("badKey", { reason: "private key does not match the chosen curve" });
    const out: Record<string, unknown> = {
      curve: CURVES[id].label,
      yourPublicKey: publicPem(priv),
      ...((o.str("privateKey", "") ?? "").trim() ? {} : { generatedPrivateKey: privatePem(priv) }),
    };
    const peerText = (o.str("peerPublicKey", "") ?? "").trim();
    if (peerText) {
      const peer = importKey(peerText);
      if (peer.curve.id !== id) fail("badKey", { reason: "peer key uses a different curve" });
      const secret = new Uint8Array(
        priv.curve.impl.getSharedSecret(priv.priv, peer.pub, ...(priv.curve.family === "ec" ? [true] : [])),
      ) as Bytes;
      const raw = priv.curve.family === "ec" ? secret.slice(1) : secret;
      out.sharedSecretHex = toHex(raw);
      out.derivedKeyHkdfSha256 = toHex(hkdf(sha256, raw, undefined, utf8("ecdh-key-exchange"), 32));
    }
    return out;
  }),
  "hybrid-encryption-decryption": tool(
    [
      sel("operation", ["encrypt", "decrypt"]),
      area(),
      inputEnc,
      sel("method", ["rsa-oaep-aes-256-gcm", "x25519-hkdf-aes-256-gcm"]),
      keyArea("publicKey"),
      keyArea("privateKey"),
      pass("passphrase", false),
    ],
    async (o, ctx) => {
      const method = o.choice("method", ["rsa-oaep-aes-256-gcm", "x25519-hkdf-aes-256-gcm"], "rsa-oaep-aes-256-gcm");
      if (o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt") {
        let pub = o.str("publicKey", "") ?? "";
        let gen: string | undefined;
        if (!pub.trim()) {
          if (method.startsWith("rsa")) {
            const pr = await generateRsa(2048);
            pub = pr.publicSpki;
            gen = pr.privatePkcs8;
          } else {
            const k = generate("x25519");
            pub = publicPem(k);
            gen = privatePem(k);
          }
        }
        const cek = randomBytes(32);
        const iv = randomBytes(12);
        const ct = gcm(cek, iv).encrypt(bytesIn(o, ctx));
        const wrapped = method.startsWith("rsa")
          ? await rsaEncrypt(pub, cek, "oaep", "sha256")
          : eciesEncrypt("x25519", importKey(pub).pub, cek);
        return {
          envelope: JSON.stringify({ v: 1, method, encryptedKey: toBase64(wrapped), iv: toBase64(iv), ciphertext: toBase64(ct) }),
          ...(gen ? { generatedPrivateKey: gen, generatedPublicKey: pub } : {}),
        };
      }
      let env: { method: string; encryptedKey: string; iv: string; ciphertext: string };
      try {
        env = JSON.parse(readInput(o, ctx));
      } catch {
        return fail("badJson", { reason: "envelope" });
      }
      const keyText = o.str("privateKey", "", true) ?? "";
      const wrapped = fromBase64(env.encryptedKey, "encryptedKey");
      const cek = env.method.startsWith("rsa")
        ? await rsaDecrypt(keyText, o.str("passphrase", "") ?? "", wrapped, "oaep", "sha256")
        : eciesDecrypt("x25519", importKey(keyText).priv!, wrapped);
      try {
        const pt = gcm(cek, fromBase64(env.iv, "iv")).decrypt(fromBase64(env.ciphertext, "ciphertext"));
        return { plaintext: strictUtf8(pt) ?? undefined, plaintextHex: toHex(pt), method: env.method };
      } catch {
        return fail("authFailed");
      }
    },
  ),
  "asymmetric-encryption-algorithm-comparison": tool([], () => ({
    algorithms: {
      "RSA-OAEP": {
        type: "encryption",
        keyBits: "2048-4096",
        securityBits: "112-140",
        status: "modern",
        note: "Default RSA encryption; small payloads only, wrap a symmetric key.",
      },
      "RSAES-PKCS1-v1_5": {
        type: "encryption",
        keyBits: "2048-4096",
        status: "legacy",
        note: "Bleichenbacher padding-oracle attacks; compatibility only.",
      },
      "ECIES (X25519 / P-256 + HKDF + AES-GCM)": {
        type: "encryption",
        keyBits: "256",
        securityBits: 128,
        status: "modern",
        note: "Small keys, fast; envelope formats differ between libraries.",
      },
      ElGamal: { type: "encryption", keyBits: "2048+", status: "educational", note: "Malleable; seldom used outside PGP legacy." },
      "Diffie-Hellman (MODP)": {
        type: "key exchange",
        keyBits: "2048+",
        status: "legacy",
        note: "Use only RFC 3526 / 7919 groups; prefer ECDH.",
      },
      "X25519 / X448": {
        type: "key exchange",
        keyBits: "255 / 448",
        securityBits: "128 / 224",
        status: "modern",
        note: "Fast, safe defaults (RFC 7748).",
      },
      "Ed25519 / Ed448": { type: "signature", keyBits: "255 / 448", status: "modern", note: "Deterministic EdDSA (RFC 8032)." },
      "ML-KEM / ML-DSA": { type: "post-quantum", status: "modern", note: "NIST FIPS 203 / 204, resists quantum attacks; large keys." },
    },
    recommendation: "Prefer X25519 + AEAD (or hybrid ML-KEM + X25519) for key agreement; RSA-OAEP or ECIES only when required.",
  })),

  // signatures
  "rsa-signature-generator": sg.rsa.gen,
  "rsa-signature-validator": sg.rsa.val,
  "rsa-pss-signature-generator": sg.pss.gen,
  "rsa-pss-signature-validator": sg.pss.val,
  "ecdsa-signature-generator": sg.ecdsa.gen,
  "ecdsa-signature-validator": sg.ecdsa.val,
  "ed25519-signature-generator": sg.ed25519.gen,
  "ed25519-signature-validator": sg.ed25519.val,
  "ed448-signature-generator": sg.ed448.gen,
  "ed448-signature-validator": sg.ed448.val,
  "dsa-signature-generator": sg.dsa.gen,
  "dsa-signature-validator": sg.dsa.val,
  "digital-signature-generator": sg.generic.gen,
  "digital-signature-validator": sg.generic.val,
  "file-signature-generator": sg.file.gen,
  "file-signature-validator": sg.file.val,
  "message-signature-generator": sg.message.gen,
  "message-signature-validator": sg.message.val,
  "signature-format-converter": tool(
    [
      area("signature"),
      sel("from", ["der", "raw", "hex", "base64"]),
      sel("to", ["raw", "der", "hex", "base64"]),
      num("curveBytes", 32, 28, 66),
      sel("inputEncoding", ["hex", "base64"]),
    ],
    (o, ctx) => {
      const raw = ctx.text || (o.str("signature", "", true) ?? "");
      const sig = parseBytes(raw, o.choice<InEnc>("inputEncoding", ["hex", "base64"], "hex"), "signature");
      const from = o.choice("from", ["der", "raw", "hex", "base64"], "der");
      const cb = o.int("curveBytes", 32, 28, 66);
      const rawSig = from === "der" ? derToRaw(sig, cb) : sig;
      const der = from === "der" ? sig : rawToDer(sig);
      return {
        rawRS: toHex(rawSig),
        der: toHex(der),
        derBase64: toBase64(der),
        rawBase64: toBase64(rawSig),
        note: "Raw is r||s with fixed width (JOSE / WebCrypto); DER is ASN.1 SEQUENCE (OpenSSL / X.509).",
      };
    },
  ),
};

void text;
void isRsaPem;
void parsePublic;
