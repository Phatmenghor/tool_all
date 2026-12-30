/* One-time password tools (HOTP / TOTP / otpauth URIs / QR) and post-quantum tools (ML-KEM, ML-DSA, SLH-DSA via @noble/post-quantum). */
import qrcode from "qrcode-generator";
import { ml_dsa44, ml_dsa65, ml_dsa87 } from "@noble/post-quantum/ml-dsa.js";
import { ml_kem1024, ml_kem512, ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import {
  slh_dsa_sha2_128f,
  slh_dsa_sha2_128s,
  slh_dsa_sha2_192f,
  slh_dsa_sha2_192s,
  slh_dsa_sha2_256f,
  slh_dsa_sha2_256s,
  slh_dsa_shake_128f,
  slh_dsa_shake_128s,
  slh_dsa_shake_192f,
  slh_dsa_shake_192s,
  slh_dsa_shake_256f,
  slh_dsa_shake_256s,
} from "@noble/post-quantum/slh-dsa.js";
import { base32Decode, base32Encode, buildUri, hotp, parseTime, parseUri, totp, totpCounter, type OtpAlg } from "../algos/otp";
import { fromBase64, fromHex, parseBytes, randomBytes, toBase64, toHex, type Bytes, type InEnc } from "../core/bytes";
import { fail } from "../core/errors";
import { area, bytesIn, inputEnc, num, pass, readInput, sel, tool, type COption, type CTool } from "../core/spec";

const ALG = ["sha1", "sha256", "sha512"] as const;
const otpMessage = (en: string, kh: string) =>
  typeof document !== "undefined" && document.documentElement.lang === "km" ? kh : en;
const secretOpt = (): COption => ({ name: "secret", type: "password", required: true });
const secretOf = (o: { str: (n: string, d?: string | null, r?: boolean) => string | null }) =>
  base32Decode(o.str("secret", "", true) ?? "");
const common = [secretOpt(), sel("algorithm", ALG), num("digits", 6, 6, 10)];

const uriOpts: COption[] = [
  sel("type", ["totp", "hotp"]),
  { name: "label", type: "text", required: true, default: "alice@example.com" },
  { name: "issuer", type: "text", default: "Example" },
  secretOpt(),
  sel("algorithm", ALG),
  num("digits", 6, 6, 8),
  num("period", 30, 1, 3600),
  num("counter", 0, 0, 2147483647),
];

export const OTP_TOOLS: Record<string, CTool> = {
  "totp-generator": tool([...common, num("period", 30, 1, 3600), { name: "time", type: "text" }], async (o) => {
    const t = parseTime(o.str("time", "") ?? "");
    const period = o.int("period", 30, 1, 3600);
    const alg = o.choice<OtpAlg>("algorithm", ALG, "sha1");
    return {
      code: await totp(secretOf(o), t, o.int("digits", 6, 6, 10), period, alg),
      timeStepCounter: Number(totpCounter(t, period)),
      validForSeconds: period - (t % period),
      algorithm: `HMAC-${alg.toUpperCase()}`,
      unixTime: t,
    };
  }),
  "totp-validator": tool(
    [
      ...common,
      num("period", 30, 1, 3600),
      { name: "code", type: "text", required: true },
      { name: "time", type: "text" },
      num("window", 1, 0, 10),
    ],
    async (o) => {
      const t = parseTime(o.str("time", "") ?? "");
      const period = o.int("period", 30, 1, 3600);
      const win = o.int("window", 1, 0, 10);
      const code = (o.str("code", "", true) ?? "").trim();
      const s = secretOf(o);
      const alg = o.choice<OtpAlg>("algorithm", ALG, "sha1");
      let matched: number | null = null;
      for (let d = Math.max(-win, -Math.floor(t / period)); d <= win; d++)
        if ((await totp(s, t + d * period, o.int("digits", 6, 6, 10), period, alg)) === code) matched = matched ?? d;
      return {
        valid: matched !== null,
        stepOffset: matched,
        window: win,
        note: win > 1 ? "A wide window weakens the second factor." : undefined,
      };
    },
  ),
  "hotp-generator": tool([...common, num("counter", 0, 0, Number.MAX_SAFE_INTEGER), num("count", 1, 1, 100)], async (o) => {
    const s = secretOf(o);
    const start = BigInt(o.int("counter", 0));
    const codes = await Promise.all(
      Array.from({ length: o.int("count", 1, 1, 100) }, async (_, i) => ({
        counter: Number(start) + i,
        code: await hotp(s, start + BigInt(i), o.int("digits", 6, 6, 10), o.choice<OtpAlg>("algorithm", ALG, "sha1")),
      })),
    );
    return { codes };
  }),
  "hotp-validator": tool(
    [
      ...common,
      num("counter", 0, 0, Number.MAX_SAFE_INTEGER),
      { name: "code", type: "text", required: true },
      num("lookAhead", 10, 0, 100),
    ],
    async (o) => {
      const s = secretOf(o);
      const start = o.int("counter", 0);
      const code = (o.str("code", "", true) ?? "").trim();
      for (let i = 0; i <= o.int("lookAhead", 10, 0, 100); i++)
        if ((await hotp(s, BigInt(start + i), o.int("digits", 6, 6, 10), o.choice<OtpAlg>("algorithm", ALG, "sha1"))) === code)
          return { valid: true, matchedCounter: start + i, nextCounterToStore: start + i + 1 };
      return { valid: false, note: "No code matched inside the look-ahead window." };
    },
  ),
  "otp-secret-generator": tool([num("bytes", 20, 10, 64), sel("format", ["base32", "base32-grouped", "hex"])], (o) => {
    const b = randomBytes(o.int("bytes", 20, 10, 64));
    const b32 = base32Encode(b);
    return {
      secret:
        o.choice("format", ["base32", "base32-grouped", "hex"], "base32") === "hex"
          ? toHex(b)
          : o.choice("format", ["base32", "base32-grouped", "hex"], "base32") === "base32-grouped"
            ? b32.match(/.{1,4}/g)!.join(" ")
            : b32,
      bits: b.length * 8,
      note: otpMessage(
        "RFC 4226 recommends at least 128 bits (160 bits for HOTP/TOTP-SHA1). Generated by the browser CSPRNG; never stored.",
        "RFC 4226 ណែនាំឱ្យប្រើយ៉ាងតិច 128 ប៊ីត (160 ប៊ីតសម្រាប់ HOTP/TOTP-SHA1)។ កម្មវិធីរុករកបង្កើតសោសម្ងាត់នេះដោយប្រើ CSPRNG ហើយមិនរក្សាទុកវាទេ។",
      ),
    };
  }),
  "otp-authentication-uri-generator": tool(uriOpts, (o) => ({
    uri: buildUri({
      type: o.choice("type", ["totp", "hotp"], "totp"),
      label: o.str("label", "", true) ?? "",
      issuer: o.str("issuer", "") || undefined,
      secret: o.str("secret", "", true) ?? "",
      algorithm: o.choice("algorithm", ALG, "sha1"),
      digits: o.int("digits", 6, 6, 8),
      period: o.int("period", 30, 1, 3600),
      counter: o.int("counter", 0),
    }),
    note: otpMessage(
      "Authenticator apps ignore algorithm / digits other than SHA1 / 6 in some cases; test with your app.",
      "កម្មវិធីផ្ទៀងផ្ទាត់មួយចំនួនមិនគាំទ្រក្បួនដោះស្រាយផ្សេងពី SHA1 ឬកូដដែលមិនមាន 6 ខ្ទង់ទេ។ សូមសាកល្បងជាមួយកម្មវិធីរបស់អ្នក។",
    ),
  })),
  "otp-authentication-qr-code-generator": tool(uriOpts, (o) => {
    const uri = buildUri({
      type: o.choice("type", ["totp", "hotp"], "totp"),
      label: o.str("label", "", true) ?? "",
      issuer: o.str("issuer", "") || undefined,
      secret: o.str("secret", "", true) ?? "",
      algorithm: o.choice("algorithm", ALG, "sha1"),
      digits: o.int("digits", 6, 6, 8),
      period: o.int("period", 30, 1, 3600),
      counter: o.int("counter", 0),
    });
    const qr = qrcode(0, "M");
    qr.addData(uri);
    qr.make();
    return {
      uri,
      qrSvg: qr.createSvgTag({ cellSize: 6, margin: 4, scalable: true }),
      qrModules: qr.getModuleCount(),
      note: otpMessage(
        "The QR code contains the secret: scan it once, never share or screenshot it.",
        "កូដ QR មានសោសម្ងាត់។ សូមស្កេនវាមួយដង ហើយកុំចែករំលែក ឬថតរូបអេក្រង់។",
      ),
    };
  }),
  "otp-authentication-uri-parser": tool([area("uri")], (o, ctx) => {
    const u = parseUri(ctx.text || (o.str("uri", "", true) ?? ""));
    return {
      ...u,
      secretBytes: base32Decode(u.secret).length,
      warnings: [
        ...(u.algorithm !== "SHA1"
          ? [otpMessage("Many authenticator apps only support SHA1.", "កម្មវិធីផ្ទៀងផ្ទាត់ជាច្រើនគាំទ្រតែ SHA1 ប៉ុណ្ណោះ។")]
          : []),
        ...(base32Decode(u.secret).length < 16
          ? [otpMessage("Secret shorter than 128 bits.", "សោសម្ងាត់មានប្រវែងតិចជាង 128 ប៊ីត។")]
          : []),
      ],
    };
  }),
  "totp-time-step-calculator": tool([{ name: "time", type: "text" }, num("period", 30, 1, 86400), num("t0", 0, 0, 4102444800)], (o) => {
    const t = parseTime(o.str("time", "") ?? "");
    const period = o.int("period", 30, 1, 86400);
    const t0 = o.int("t0", 0);
    const c = totpCounter(t, period, t0);
    const start = Number(c) * period + t0;
    return {
      unixTime: t,
      iso: new Date(t * 1000).toISOString(),
      counter: Number(c),
      counterHex: c.toString(16).padStart(16, "0"),
      stepStart: new Date(start * 1000).toISOString(),
      stepEnd: new Date((start + period) * 1000).toISOString(),
      secondsRemaining: start + period - t,
    };
  }),
  "hotp-counter-calculator": tool([num("counter", 0, 0, Number.MAX_SAFE_INTEGER), num("resyncWindow", 10, 0, 1000)], (o) => {
    const c = BigInt(o.int("counter", 0));
    return {
      counter: Number(c),
      bigEndian8Bytes: c.toString(16).padStart(16, "0"),
      nextCounter: Number(c) + 1,
      resyncRange: [Number(c), Number(c) + o.int("resyncWindow", 10, 0, 1000)],
      note: "Servers store the next expected counter and accept a look-ahead window, then resynchronize.",
    };
  }),
};

const KEMS = { "ml-kem-512": ml_kem512, "ml-kem-768": ml_kem768, "ml-kem-1024": ml_kem1024 } as const;
const DSAS = { "ml-dsa-44": ml_dsa44, "ml-dsa-65": ml_dsa65, "ml-dsa-87": ml_dsa87 } as const;
const SLH = {
  "slh-dsa-sha2-128f": slh_dsa_sha2_128f,
  "slh-dsa-sha2-128s": slh_dsa_sha2_128s,
  "slh-dsa-sha2-192f": slh_dsa_sha2_192f,
  "slh-dsa-sha2-192s": slh_dsa_sha2_192s,
  "slh-dsa-sha2-256f": slh_dsa_sha2_256f,
  "slh-dsa-sha2-256s": slh_dsa_sha2_256s,
  "slh-dsa-shake-128f": slh_dsa_shake_128f,
  "slh-dsa-shake-128s": slh_dsa_shake_128s,
  "slh-dsa-shake-192f": slh_dsa_shake_192f,
  "slh-dsa-shake-192s": slh_dsa_shake_192s,
  "slh-dsa-shake-256f": slh_dsa_shake_256f,
  "slh-dsa-shake-256s": slh_dsa_shake_256s,
} as const;
const E2 = sel("keyEncoding", ["hex", "base64"]);
const enc = (b: Uint8Array, e: string) => (e === "base64" ? toBase64(b) : toHex(b));
const dec = (s: string, e: string, f: string): Bytes => (e === "base64" ? fromBase64(s, f) : fromHex(s, f));

const keyPair = (
  names: string[],
  table: Record<string, { keygen: () => { publicKey: Uint8Array; secretKey: Uint8Array } }>,
  std: string,
): CTool =>
  tool([sel("parameterSet", names), E2], (o) => {
    const n = o.choice("parameterSet", names, names[0]);
    const k = table[n].keygen();
    const e = o.choice("keyEncoding", ["hex", "base64"], "hex");
    return {
      algorithm: n.toUpperCase(),
      standard: std,
      publicKeyBytes: k.publicKey.length,
      secretKeyBytes: k.secretKey.length,
      publicKey: enc(k.publicKey, e),
      secretKey: enc(k.secretKey, e),
      note: "Generated with the browser CSPRNG; shown once and never stored.",
    };
  });

const sigGen = (
  names: string[],
  table: Record<
    string,
    { keygen: () => { publicKey: Uint8Array; secretKey: Uint8Array }; sign: (m: Uint8Array, k: Uint8Array) => Uint8Array }
  >,
): CTool =>
  tool([area(), inputEnc, sel("parameterSet", names), { name: "secretKey", type: "password" }, E2], (o, ctx) => {
    const n = o.choice("parameterSet", names, names[0]);
    const e = o.choice("keyEncoding", ["hex", "base64"], "hex");
    const given = (o.str("secretKey", "") ?? "").trim();
    const kp = given ? null : table[n].keygen();
    const sk = given ? dec(given, e, "secretKey") : kp!.secretKey;
    const sig = table[n].sign(bytesIn(o, ctx), sk);
    return {
      algorithm: n.toUpperCase(),
      signatureBytes: sig.length,
      signature: enc(sig, e),
      ...(kp
        ? {
            generatedPublicKey: enc(kp.publicKey, e),
            generatedSecretKey: enc(kp.secretKey, e),
            keyNote: "No secret key given: an ephemeral pair was generated; nothing is stored.",
          }
        : {}),
    };
  });

const sigVal = (names: string[], table: Record<string, { verify: (s: Uint8Array, m: Uint8Array, k: Uint8Array) => boolean }>): CTool =>
  tool(
    [
      area(),
      inputEnc,
      sel("parameterSet", names),
      { name: "publicKey", type: "textarea", required: true },
      { name: "signature", type: "textarea", required: true },
      E2,
    ],
    (o, ctx) => {
      const n = o.choice("parameterSet", names, names[0]);
      const e = o.choice("keyEncoding", ["hex", "base64"], "hex");
      let ok = false;
      try {
        ok = table[n].verify(
          dec(o.str("signature", "", true) ?? "", e, "signature"),
          bytesIn(o, ctx),
          dec(o.str("publicKey", "", true) ?? "", e, "publicKey"),
        );
      } catch {
        ok = false;
      }
      return { algorithm: n.toUpperCase(), valid: ok };
    },
  );

const kemNames = Object.keys(KEMS);
const dsaNames = Object.keys(DSAS);
const slhNames = Object.keys(SLH);

export const PQ_TOOLS: Record<string, CTool> = {
  "ml-kem-key-pair-generator": keyPair(kemNames, KEMS, "NIST FIPS 203"),
  "ml-kem-encapsulation-decapsulation": tool(
    [
      sel("operation", ["encapsulate", "decapsulate"]),
      sel("parameterSet", kemNames, "ml-kem-768"),
      { name: "publicKey", type: "textarea" },
      { name: "secretKey", type: "password" },
      { name: "cipherText", type: "textarea" },
      E2,
    ],
    (o) => {
      const n = o.choice("parameterSet", kemNames, "ml-kem-768") as keyof typeof KEMS;
      const e = o.choice("keyEncoding", ["hex", "base64"], "hex");
      const kem = KEMS[n];
      if (o.choice("operation", ["encapsulate", "decapsulate"], "encapsulate") === "encapsulate") {
        const given = (o.str("publicKey", "") ?? "").trim();
        const kp = given ? null : kem.keygen();
        const r = kem.encapsulate(given ? dec(given, e, "publicKey") : kp!.publicKey);
        return {
          algorithm: n.toUpperCase(),
          cipherText: enc(r.cipherText, e),
          sharedSecret: enc(r.sharedSecret, e),
          sharedSecretBytes: r.sharedSecret.length,
          ...(kp
            ? {
                generatedPublicKey: enc(kp.publicKey, e),
                generatedSecretKey: enc(kp.secretKey, e),
                keyNote: "Ephemeral pair generated because no public key was given.",
              }
            : {}),
        };
      }
      const ss = kem.decapsulate(
        dec(o.str("cipherText", "", true) ?? "", e, "cipherText"),
        dec(o.str("secretKey", "", true) ?? "", e, "secretKey"),
      );
      return {
        algorithm: n.toUpperCase(),
        sharedSecret: enc(ss, e),
        note: "ML-KEM decapsulation never fails on a wrong ciphertext (implicit rejection): compare the shared secret with the sender's.",
      };
    },
  ),
  "ml-dsa-key-pair-generator": keyPair(dsaNames, DSAS, "NIST FIPS 204"),
  "ml-dsa-signature-generator": sigGen(dsaNames, DSAS),
  "ml-dsa-signature-validator": sigVal(dsaNames, DSAS),
  "slh-dsa-key-pair-generator": keyPair(slhNames, SLH, "NIST FIPS 205"),
  "slh-dsa-signature-generator": sigGen(slhNames, SLH),
  "slh-dsa-signature-validator": sigVal(slhNames, SLH),
  "post-quantum-algorithm-comparison": tool([], () => ({
    algorithms: {
      "ML-KEM-512/768/1024": {
        type: "KEM",
        standard: "FIPS 203",
        publicKeyBytes: [800, 1184, 1568],
        ciphertextBytes: [768, 1088, 1568],
        category: [1, 3, 5],
      },
      "ML-DSA-44/65/87": {
        type: "signature",
        standard: "FIPS 204",
        publicKeyBytes: [1312, 1952, 2592],
        signatureBytes: [2420, 3309, 4627],
        category: [2, 3, 5],
      },
      "SLH-DSA (SPHINCS+)": {
        type: "signature (hash-based)",
        standard: "FIPS 205",
        publicKeyBytes: [32, 48, 64],
        signatureBytes: "7,856 - 49,856",
        note: "'s' sets are small and slow, 'f' sets are fast and larger.",
      },
    },
    guidance: "Use hybrid key exchange (ML-KEM + X25519) during the transition; RSA / ECC are broken by large quantum computers (Shor).",
  })),
};
void fail;
void parseBytes;
void readInput;
void pass;
void fromBase64;
export type { InEnc };
