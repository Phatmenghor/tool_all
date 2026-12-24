/* JWE tools: encryption/decryption per algorithm family, inspectors (decode only), serialization converters and nested JWTs. */
import { b64uDecode, b64uEncode, randomBytes, strictUtf8, utf8 } from "../core/bytes";
import { checkClaims, nowSeconds, verdictOf } from "../core/claims";
import { fail, failErr, type Pair } from "../core/errors";
import {
  CEK_BYTES,
  ENCS,
  ENC_FACTS,
  KEY_ALGS,
  KEY_ALG_FACTS,
  MAX_P2C,
  SERIALIZATIONS,
  convertJwe,
  decryptJwe,
  encryptJwe,
  isEnc,
  isKeyAlg,
  jweKey,
  mergedHeader,
  parseJwe,
} from "../core/jwe";
import { JWE_KEYS, JWE_PASSWORD, JWE_PLAINTEXT, JWE_TOKENS } from "../core/jwe-fixtures";
import { FX_KEYS, FX_NOW } from "../core/fixtures";
import { decodeReport } from "../core/decode";
import { isObject, parseCompact, parseJson, signCompact, verifyCompact, type JsonObject } from "../core/jwt";
import { generateJwk, parseKeys, selectKey } from "../core/keys";
import {
  ALG_VALUES,
  decodeOnly,
  form,
  num,
  select,
  secretBox,
  text,
  textarea,
  type JwtOption,
  type JwtTool,
  type SampleValues,
} from "../core/spec";
import { textIn } from "../../shared/opts";
import type { Opts } from "../../shared/opts";

const j = (v: unknown) => JSON.stringify(v);
const NOT_DECRYPTED =
  "Nothing was decrypted: this tool only reads the public structure of the message. Without the recipient key the content stays secret.";
const AUTH_NOTE =
  "Successful decryption proves the message was not modified (authenticated encryption) and that the sender knew the public key or shared secret. It is NOT a signature: it does not prove who sent it.";

// ---------------------------------------------------------------------------------------------- shared options
const inputOpt = (label: Pair, help: Pair): JwtOption => textarea("input", { required: true, label, help });
const MSG = inputOpt(
  ["Message or JWE", "សារ ឬ JWE"],
  [
    "Encrypt: the plaintext to protect. Decrypt: the JWE (compact or JSON serialization).",
    "អ៊ិនគ្រីប៖ អត្ថបទដែលត្រូវការពារ។ ឌិគ្រីប៖ JWE (ទម្រង់ compact ឬ JSON)។",
  ],
);
const modeOpt = select("mode", ["encrypt", "decrypt"], "encrypt", {
  label: ["Mode", "របៀប"],
  help: ["Encrypt a message or decrypt a JWE.", "អ៊ិនគ្រីបសារ ឬឌិគ្រីប JWE។"],
});
const algOpt = (values: readonly string[], def: string): JwtOption =>
  select("algorithm", values, def, {
    label: ["Key management algorithm (alg)", "ក្បួនគ្រប់គ្រងកូនសោ (alg)"],
    help: [
      "How the content key is protected. When decrypting, you choose it: the token header never does.",
      "របៀបការពារកូនសោមាតិកា។ ពេលឌិគ្រីប អ្នកជ្រើសវា៖ header របស់ token មិនជ្រើសទេ។",
    ],
  });
const encOpt = (values: readonly string[], def: string, any = true): JwtOption => ({
  ...select("encryption", any ? [...values, "any"] : values, def, {
    label: ["Content encryption (enc)", "ការអ៊ិនគ្រីបមាតិកា (enc)"],
    help: [
      "The authenticated cipher for the content. Decrypt accepts any (any listed enc).",
      "ការអ៊ិនគ្រីបមាតិកាដែលមានការផ្ទៀងផ្ទាត់។ ឌិគ្រីបអាចទទួលយក any។",
    ],
  }),
});
const keyBox = (): JwtOption =>
  textarea("key", {
    label: ["Recipient key", "កូនសោអ្នកទទួល"],
    help: [
      "Encrypt: the recipient PUBLIC key (JWK, SPKI PEM or certificate) or the shared symmetric key. Decrypt: the PRIVATE key or shared key. Stays in your browser, never stored.",
      "អ៊ិនគ្រីប៖ កូនសោសាធារណៈរបស់អ្នកទទួល ឬកូនសោចែករំលែក។ ឌិគ្រីប៖ កូនសោឯកជន ឬកូនសោចែករំលែក។ នៅក្នុងកម្មវិធីរុករក មិនត្រូវបានរក្សាទុក។",
    ],
  });
const passBox = (): JwtOption =>
  secretBox("password", {
    label: ["Password", "ពាក្យសម្ងាត់"],
    help: [
      "The password for PBES2 algorithms. Use a long random passphrase; it stays in your browser and is never stored.",
      "ពាក្យសម្ងាត់សម្រាប់ PBES2។ ប្រើឃ្លាសម្ងាត់វែងចៃដន្យ។ នៅក្នុងកម្មវិធីរុករក មិនត្រូវបានរក្សាទុក។",
    ],
  });
const serOpt = select("serialization", SERIALIZATIONS, "compact", {
  label: ["Serialization", "ទម្រង់សរសេរ"],
  help: [
    "compact (dot-separated), flattened JSON or general JSON. Only JSON can carry aad or several recipients.",
    "compact (បំបែកដោយចុច) JSON flattened ឬ general។ មានតែ JSON ដែលអាចផ្ទុក aad ឬអ្នកទទួលច្រើន។",
  ],
});
const itersOpt = num("iterations", 600000, 1000, MAX_P2C, {
  label: ["PBKDF2 iterations (p2c)", "ចំនួន PBKDF2 iterations (p2c)"],
  help: [
    "PBES2 iteration count. 600000 or more is recommended for PBKDF2-HMAC-SHA256; decryption refuses counts above 1,000,000.",
    "ចំនួន iteration របស់ PBES2។ 600000 ឡើងទៅត្រូវបានណែនាំ។ ការឌិគ្រីបបដិសេធចំនួនលើស 1,000,000។",
  ],
});
const apuOpt = text("apu", "", {
  label: ["PartyUInfo (apu)", "ព័ត៌មានភាគី U (apu)"],
  help: ["Optional Base64URL producer info for ECDH-ES key derivation.", "ព័ត៌មានអ្នកផលិត Base64URL (ជាជម្រើស) សម្រាប់ ECDH-ES។"],
});
const apvOpt = text("apv", "", {
  label: ["PartyVInfo (apv)", "ព័ត៌មានភាគី V (apv)"],
  help: ["Optional Base64URL recipient info for ECDH-ES key derivation.", "ព័ត៌មានអ្នកទទួល Base64URL (ជាជម្រើស) សម្រាប់ ECDH-ES។"],
});
const aadOpt = text("aad", "", {
  label: ["Additional authenticated data", "ទិន្នន័យបន្ថែមដែលត្រូវផ្ទៀងផ្ទាត់"],
  help: ["Optional text bound to the ciphertext (JSON serializations only).", "អត្ថបទជាជម្រើសដែលភ្ជាប់ជាមួយ ciphertext (JSON តែប៉ុណ្ណោះ)។"],
});
const kidOpt = text("kid", "", {
  label: ["Key ID (kid)", "លេខសម្គាល់កូនសោ (kid)"],
  help: ["Optional kid placed in the JWE header.", "kid ជាជម្រើសដាក់ក្នុង header របស់ JWE។"],
});

interface CryptCfg {
  algs: readonly string[];
  encs: readonly string[];
  defAlg: string;
  defEnc: string;
}
const pbes = (a: string) => KEY_ALG_FACTS[a]?.family === "PBES2";

function cryptOptions(c: CryptCfg): JwtOption[] {
  const hasPbes = c.algs.some(pbes);
  const hasEcdh = c.algs.some((a) => a.startsWith("ECDH-ES"));
  return [
    modeOpt,
    MSG,
    ...(c.algs.length > 1 ? [algOpt(c.algs, c.defAlg)] : []),
    encOpt(c.encs, c.defEnc),
    ...(c.algs.every(pbes) ? [passBox()] : hasPbes ? [keyBox(), passBox()] : [keyBox()]),
    serOpt,
    ...(hasPbes ? [itersOpt] : []),
    ...(hasEcdh ? [apuOpt, apvOpt] : []),
    aadOpt,
    kidOpt,
  ];
}

const plainView = (b: Uint8Array) => {
  const t = strictUtf8(b);
  return t !== null
    ? { plaintext: t, plaintextEncoding: "utf-8" }
    : { plaintext: b64uEncode(b), plaintextEncoding: "base64url (the content is not UTF-8 text)" };
};

async function cryptRun(o: Opts, c: CryptCfg) {
  const mode = o.choice("mode", ["encrypt", "decrypt"], "encrypt");
  const alg = c.algs.length > 1 ? o.choice("algorithm", c.algs, c.defAlg) : c.algs[0];
  const encSel = o.choice("encryption", [...c.encs, "any"], c.defEnc);
  const input = textIn(o, "input", true, undefined, "a message or JWE");
  const secret = pbes(alg) ? o.str("password", null, true) : o.str("key", null, true);
  if (mode === "encrypt") {
    if (encSel === "any") failErr("badOption", { name: "encryption", reason: "choose one cipher to encrypt (any is for decrypting)" });
    const key = jweKey(secret!, alg, encSel, { purpose: "encrypt" });
    const serialization = o.choice("serialization", SERIALIZATIONS, "compact");
    const kid = o.str("kid", "") ?? "";
    const aad = o.str("aad", "") ?? "";
    if (aad && serialization === "compact")
      failErr("badOption", { name: "aad", reason: "compact serialization cannot carry aad; choose a JSON serialization" });
    const jwe = await encryptJwe({
      alg,
      enc: encSel,
      key,
      plaintext: input,
      serialization,
      extraHeader: kid ? { kid } : {},
      p2c: o.int("iterations", 600000, 1000, MAX_P2C),
      apu: o.str("apu", "") || undefined,
      apv: o.str("apv", "") || undefined,
      aad: aad || undefined,
    });
    const p = parseJwe(jwe);
    return {
      operation: "encrypt",
      algorithm: alg,
      encryption: encSel,
      serialization,
      jwe,
      header: p.protectedHeader,
      plaintextBytes: utf8(input).length,
      authenticity: AUTH_NOTE,
    };
  }
  let enc = encSel;
  if (encSel === "any") {
    const p = parseJwe(input);
    const h = mergedHeader(p).header;
    enc = typeof h.enc === "string" && isEnc(h.enc) ? h.enc : c.defEnc;
  }
  const key = jweKey(secret!, alg, enc, { purpose: "decrypt" });
  const r = await decryptJwe(input, key, { algs: [alg], encs: encSel === "any" ? [...ENCS] : [encSel], maxP2c: MAX_P2C });
  return {
    operation: "decrypt",
    algorithm: alg,
    encryption: String(r.header.enc),
    serialization: r.serialization,
    ...plainView(r.plaintext),
    header: r.header,
    authenticity: AUTH_NOTE,
  };
}

const sampleKey = (v: unknown) => j(v);
const cryptSamples = (a: SampleValues, b: SampleValues): readonly [SampleValues, SampleValues] => [a, b];

interface CryptDef {
  nameKh: string;
  cfg: CryptCfg;
  overview: Pair;
  purpose: Pair;
  whenToUse: Pair;
  useCase: Pair;
  samples: readonly [SampleValues, SampleValues];
  related: string;
  limits?: Pair;
  verifyCommand?: string;
  verifyLabel?: Pair;
}
function cryptTool(d: CryptDef): JwtTool {
  return {
    nameKh: d.nameKh,
    family: "jwe",
    overview: d.overview,
    purpose: d.purpose,
    whenToUse: d.whenToUse,
    useCase: d.useCase,
    options: cryptOptions(d.cfg),
    run: form((o) => cryptRun(o, d.cfg)),
    samples: d.samples,
    random: true,
    related: d.related,
    limits: d.limits,
    verifyCommand: d.verifyCommand,
    verifyLabel: d.verifyLabel,
  };
}
const NOTE_LIMIT: Pair = [
  "RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library.",
  "RSA1_5 មិនត្រូវបានផ្តល់ជូនដោយចេតនា (ការវាយប្រហារ Bleichenbacher)។ មិនបង្កើត និងមិនទទួលមាតិកាបង្ហាប់ (zip) ដើម្បីជៀសវាង decompression bomb។ ដំណើរការក្នុងកម្មវិធីរុករកទាំងស្រុងជាមួយ jose។",
];
const JOSE_VERIFY =
  'node -e "const jose=require(\'jose\');jose.compactDecrypt(process.argv[1],{kty:\'oct\',k:process.argv[2]}).then(r=>console.log(new TextDecoder().decode(r.plaintext)))" "$JWE" "$KEY_B64URL"';
const JOSE_VERIFY_LABEL: Pair = ["Decrypt the result independently with the jose npm package", "ឌិគ្រីបលទ្ធផលដោយឯករាជ្យជាមួយកញ្ចប់ jose npm"];

const ECDH_ALGS = ["ECDH-ES", "ECDH-ES+A128KW", "ECDH-ES+A192KW", "ECDH-ES+A256KW"] as const;
const PBES_ALGS = ["PBES2-HS256+A128KW", "PBES2-HS384+A192KW", "PBES2-HS512+A256KW"] as const;

// ---------------------------------------------------------------------------------------------- inspectors
function lengthFindings(p: ReturnType<typeof parseJwe>, enc: string | undefined): string[] {
  const out: string[] = [];
  if (!enc || !isEnc(enc)) return out;
  const ivLen = p.iv ? b64uDecode(p.iv, "iv").length : 0;
  const tagLen = p.tag ? b64uDecode(p.tag, "tag").length : 0;
  const want = enc.includes("GCM") ? { iv: 12, tag: 16 } : { iv: 16, tag: Number(enc.split("-HS")[1]) / 16 };
  if (ivLen !== want.iv) out.push(`iv is ${ivLen} bytes but ${enc} uses ${want.iv}.`);
  if (tagLen !== want.tag) out.push(`tag is ${tagLen} bytes but ${enc} uses ${want.tag}.`);
  return out;
}

function structureReport(input: string) {
  const p = parseJwe(input);
  const { header, duplicates } = mergedHeader(p);
  const warnings: string[] = [];
  const alg = typeof header.alg === "string" ? header.alg : undefined;
  const enc = typeof header.enc === "string" ? header.enc : undefined;
  if (!alg) warnings.push("The header has no alg member.");
  else if (alg === "RSA1_5") warnings.push("RSA1_5 is vulnerable to padding-oracle attacks (Bleichenbacher): do not accept it.");
  else if (alg === "none") warnings.push("alg none is not valid for JWE.");
  else if (!isKeyAlg(alg)) warnings.push(`alg ${JSON.stringify(alg).slice(0, 40)} is not an algorithm this site can process.`);
  if (!enc) warnings.push("The header has no enc member.");
  else if (!isEnc(enc)) warnings.push(`enc ${JSON.stringify(enc).slice(0, 40)} is not an algorithm this site can process.`);
  if (header.zip !== undefined)
    warnings.push("zip is set: compressed plaintext can be a decompression bomb; this site refuses compressed content.");
  for (const k of ["jku", "x5u", "jwk"])
    if (k in header) warnings.push(`The header carries ${k}: never trust a key location or key embedded in the message.`);
  if (duplicates.length)
    warnings.push(
      `Header parameter names repeated across protected, shared and per-recipient headers (${duplicates.join(", ")}): this is forbidden (RFC 7516 5.3).`,
    );
  if (alg === "dir" && p.recipients[0]?.encryptedKey) warnings.push("alg dir must have an empty encrypted_key.");
  if (alg === "ECDH-ES" && p.recipients[0]?.encryptedKey) warnings.push("alg ECDH-ES must have an empty encrypted_key.");
  if (alg && alg !== "dir" && alg !== "ECDH-ES" && isKeyAlg(alg) && !p.recipients[0]?.encryptedKey)
    warnings.push(`alg ${alg} needs an encrypted_key but it is empty.`);
  if (alg?.startsWith("ECDH-ES") && !isObject(header.epk)) warnings.push("ECDH-ES needs an epk (ephemeral public key) header member.");
  if (pbes(alg ?? "")) {
    if (typeof header.p2c !== "number") warnings.push("PBES2 needs a numeric p2c header member.");
    else if (header.p2c < 310000)
      warnings.push(
        `p2c ${header.p2c} is low; current guidance is 600000 or more for PBKDF2-HMAC-SHA256 (decrypting very high counts is refused above ${MAX_P2C}).`,
      );
    if (typeof header.p2c === "number" && header.p2c > MAX_P2C)
      warnings.push(`p2c ${header.p2c} is above the safe cap of ${MAX_P2C}: this site refuses it (CPU denial of service).`);
  }
  warnings.push(...lengthFindings(p, enc));
  const sizes = (b64: string) => (b64 ? b64uDecode(b64, "part").length : 0);
  return {
    verification: decodeOnly(),
    decryption: { performed: false, notice: NOT_DECRYPTED },
    serialization: p.serialization,
    protectedHeader: p.protectedHeader,
    ...(p.unprotected ? { sharedUnprotectedHeader: p.unprotected } : {}),
    recipients: p.recipients.map((r, i) => ({
      index: i,
      ...(r.header ? { header: r.header } : {}),
      encryptedKeyBytes: sizes(r.encryptedKey),
    })),
    parts: {
      ivBytes: sizes(p.iv),
      ciphertextBytes: sizes(p.ciphertext),
      tagBytes: sizes(p.tag),
      ...(p.aad !== undefined ? { aadBytes: sizes(p.aad) } : {}),
    },
    algorithm: alg ?? null,
    encryption: enc ?? null,
    warnings,
  };
}

const TOKEN_ONLY = (label?: Pair, help?: Pair): JwtOption =>
  textarea("token", { required: true, ...(label ? { label } : {}), ...(help ? { help } : {}) });
const JWE_TOKEN = TOKEN_ONLY(
  ["JWE", "JWE"],
  ["A JWE in compact (five parts) or JSON serialization.", "JWE ក្នុងទម្រង់ compact (ប្រាំផ្នែក) ឬ JSON។"],
);

function algorithmReport(o: Opts) {
  const token = o.str("token", "") ?? "";
  let alg = o.str("algorithm", "") ?? "";
  let enc = o.str("encryption", "") ?? "";
  let source = "options";
  if (token.trim()) {
    const h = mergedHeader(parseJwe(token)).header;
    alg = typeof h.alg === "string" ? h.alg : "";
    enc = typeof h.enc === "string" ? h.enc : "";
    source = "token header";
  }
  if (!alg && !enc) failErr("badOption", { name: "token", reason: "paste a JWE or choose an algorithm" });
  const a = KEY_ALG_FACTS[alg];
  const e = ENC_FACTS[enc];
  const keyNeed = a
    ? a.family === "RSA-OAEP"
      ? "RSA key, 2048 bits or more (private key to decrypt)"
      : a.family === "ECDH-ES"
        ? "EC P-256/P-384/P-521 or X25519/X448 recipient key"
        : a.family === "PBES2"
          ? "a password (use 600000+ iterations)"
          : a.family === "direct"
            ? `a symmetric key of exactly the CEK size${e ? ` (${e.cek * 8} bits for ${enc})` : ""}`
            : `a symmetric key of ${Number(alg.slice(1, 4))} bits`
    : null;
  const headers = a
    ? ({
        RSA: [],
        "AES-GCM-KW": ["iv", "tag"],
        ECDH: ["epk", "apu (optional)", "apv (optional)"],
        PBES2: ["p2s", "p2c"],
        direct: [],
        "AES-KW": [],
        "RSA-OAEP": [],
        "ECDH-ES": ["epk", "apu (optional)", "apv (optional)"],
      }[a.family] ?? [])
    : [];
  return {
    verification: decodeOnly(),
    source,
    keyManagement: a
      ? {
          alg,
          family: a.family,
          keyType: a.kty,
          rfc: a.rfc,
          status: a.status,
          requires: keyNeed,
          extraHeaderMembers: headers,
          note: a.note[0],
        }
      : {
          alg: alg || null,
          recognized: false,
          note:
            alg === "RSA1_5"
              ? "RSA1_5 is legacy and vulnerable to Bleichenbacher padding-oracle attacks; this site never uses it."
              : "Not an algorithm this site can process.",
        },
    contentEncryption: e ? { enc, mode: e.mode, cekBits: e.cek * 8, rfc: e.rfc, note: e.note[0] } : { enc: enc || null, recognized: false },
    compatibleCombination: !!(a && e) && (a.family !== "direct" || true),
    recommendation: "RSA-OAEP-256 or ECDH-ES+A256KW with A256GCM for new designs; use dir or AES-KW only for keys you share securely.",
  };
}

function convertReport(o: Opts, def: "compact" | "flattened" | "general") {
  const p = parseJwe(textIn(o, "token", true, undefined, "a JWE"));
  const to = o.choice("target", SERIALIZATIONS, def);
  const out = convertJwe(p, to);
  return {
    decryption: { performed: false, notice: NOT_DECRYPTED },
    from: p.serialization,
    to,
    recipients: p.recipients.length,
    lossless: true,
    jwe: out,
  };
}
const targetOpt = (def: string) =>
  select("target", SERIALIZATIONS, def, {
    label: ["Target serialization", "ទម្រង់គោលដៅ"],
    help: [
      "The serialization to write. Conversion never touches the cryptographic parts; it refuses when information would be lost.",
      "ទម្រង់ដែលត្រូវសរសេរ។ ការបម្លែងមិនប៉ះផ្នែក cryptographic ទេ ហើយបដិសេធពេលព័ត៌មានអាចបាត់។",
    ],
  });

// ---------------------------------------------------------------------------------------------- generator
function defaultGenSpec(alg: string, enc: string) {
  const f = KEY_ALG_FACTS[alg];
  if (f.family === "RSA-OAEP") return { kty: "RSA", bits: 2048 } as const;
  if (f.family === "ECDH-ES") return { kty: "EC", crv: "P-256" } as const;
  if (f.family === "direct") return { kty: "oct", bits: CEK_BYTES[enc] * 8 } as const;
  return { kty: "oct", bits: Number(alg.slice(1, 4)) } as const;
}
async function generatorRun(o: Opts) {
  const alg = o.choice("algorithm", KEY_ALGS, "RSA-OAEP-256");
  const enc = o.choice("encryption", ENCS, "A256GCM");
  const input = textIn(o, "input", true, undefined, "a message");
  const given = (pbes(alg) ? o.str("password", "") : o.str("key", "")) ?? "";
  let generated: unknown = null;
  let secret = given;
  if (!given.trim()) {
    if (pbes(alg)) {
      secret = b64uEncode(randomBytes(18));
      generated = { password: secret };
    } else {
      const k = await generateJwk(defaultGenSpec(alg, enc));
      secret = j(k);
      generated = { recipientKey: k };
    }
  }
  const key = jweKey(secret, alg, enc, { purpose: "encrypt" });
  const serialization = o.choice("serialization", SERIALIZATIONS, "compact");
  const kid = o.str("kid", "") ?? "";
  const jwe = await encryptJwe({
    alg,
    enc,
    key,
    plaintext: input,
    serialization,
    extraHeader: kid ? { kid } : {},
    p2c: o.int("iterations", 600000, 1000, MAX_P2C),
  });
  return {
    operation: "generate",
    algorithm: alg,
    encryption: enc,
    serialization,
    jwe,
    ...(generated
      ? {
          generatedForThisRun: generated,
          note: "A throwaway recipient key was generated because you gave none. Copy it now: it is not stored anywhere and the message cannot be decrypted without it.",
        }
      : { note: "Encrypted to the key you supplied. Nothing was stored." }),
    authenticity: AUTH_NOTE,
  };
}

// ---------------------------------------------------------------------------------------------- nested JWT
async function nestedGenRun(o: Opts) {
  const payload = parseJson(textIn(o, "payload", true, undefined, "claims JSON"), "The claims");
  if (!isObject(payload)) failErr("notObject", { what: "The claims" });
  const signAlg = o.choice("signAlgorithm", ALG_VALUES, "RS256");
  const sk = selectKey(parseKeys(o.str("signingKey", null, true)!), undefined).jwk;
  const alg = o.choice("algorithm", KEY_ALGS, "RSA-OAEP-256");
  const enc = o.choice("encryption", ENCS, "A256GCM");
  const key = jweKey((pbes(alg) ? o.str("password", null, true) : o.str("key", null, true))!, alg, enc, { purpose: "encrypt" });
  const sigKid = typeof sk.kid === "string" ? sk.kid : undefined;
  const inner = await signCompact({ alg: signAlg, typ: "JWT", ...(sigKid ? { kid: sigKid } : {}) }, payload as JsonObject, sk);
  const jwe = await encryptJwe({ alg, enc, key, plaintext: inner, extraHeader: { cty: "JWT" } });
  return {
    order: "sign first, then encrypt (RFC 7519 section 11.2)",
    innerAlgorithm: signAlg,
    algorithm: alg,
    encryption: enc,
    outerHeader: parseJwe(jwe).protectedHeader,
    innerTokenChars: inner.length,
    jwe,
    note: "The outer header carries cty JWT so the receiver knows to treat the decrypted content as another token. The receiver must decrypt, then verify the inner signature and claims.",
  };
}
async function nestedDecRun(o: Opts) {
  const token = textIn(o, "token", true, undefined, "a JWE");
  const alg = o.choice("algorithm", KEY_ALGS, "RSA-OAEP-256");
  const enc = o.choice("encryption", [...ENCS, "any"], "any");
  const secret = (pbes(alg) ? o.str("password", null, true) : o.str("key", null, true))!;
  let encForKey: string = enc;
  if (enc === "any") {
    const h = mergedHeader(parseJwe(token)).header;
    encForKey = typeof h.enc === "string" && isEnc(h.enc) ? h.enc : "A256GCM";
  }
  const key = jweKey(secret, alg, encForKey, { purpose: "decrypt" });
  const r = await decryptJwe(token, key, { algs: [alg], encs: enc === "any" ? [...ENCS] : [enc] });
  const inner = strictUtf8(r.plaintext) ?? "";
  const warnings: string[] = [];
  if (String(r.header.cty ?? "").toUpperCase() !== "JWT") warnings.push("The outer header has no cty JWT: this may not be a nested JWT.");
  let decoded;
  try {
    decoded = decodeReport(inner, nowSeconds(o.str("now", "")));
  } catch {
    return fail("NOT_NESTED", [
      "The decrypted content is not a compact JWT, so this is not a nested JWT.",
      "មាតិកាដែលបានឌិគ្រីបមិនមែនជា JWT ទម្រង់ compact ទេ ដូច្នេះនេះមិនមែនជា JWT ដែលដាក់ជាន់គ្នាទេ។",
    ]);
  }
  const vk = o.str("verificationKey", "") ?? "";
  let inside: unknown = {
    performed: false,
    notice:
      "The inner signature was NOT verified because no verification key was given. The JWE only proves the content was not altered in transit; it does not prove who signed the inner token.",
  };
  if (vk.trim()) {
    const allowed = (o.str("allowedAlgorithms", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const v = await verifyCompact(parseCompact(inner), { keyText: vk, allowed: allowed.length ? allowed : undefined });
    const claims = v.verified
      ? checkClaims((parseCompact(inner) as { payload: unknown }).payload, {
          now: nowSeconds(o.str("now", "")),
          skew: o.int("clockSkew", 60, 0, 86400),
        })
      : [];
    inside = {
      performed: true,
      verified: v.verified,
      algorithm: v.alg,
      ...(v.reason ? { reason: v.reason } : {}),
      findings: v.findings,
      ...(v.verified ? { claims: { ...verdictOf(claims), checks: claims } } : {}),
    };
  }
  return {
    step1_decrypt: { performed: true, algorithm: alg, encryption: String(r.header.enc), outerHeader: r.header, authenticity: AUTH_NOTE },
    step2_innerToken: decoded,
    step3_innerVerification: inside,
    warnings,
  };
}

// ---------------------------------------------------------------------------------------------- samples
const PT = JWE_PLAINTEXT;
const rsaPriv = j(FX_KEYS.rsa.privateJwk);
const rsaPub = j(FX_KEYS.rsa.publicJwk);
const p256Priv = j(FX_KEYS.p256.privateJwk);
const p256Pub = j(FX_KEYS.p256.publicJwk);
const k = (n: keyof typeof JWE_KEYS) => sampleKey(JWE_KEYS[n]);

const rsaCfg = (alg: string): CryptCfg => ({ algs: [alg], encs: ENCS, defAlg: alg, defEnc: "A256GCM" });
const rsaTool = (alg: "RSA-OAEP" | "RSA-OAEP-256"): JwtTool => {
  const dec = alg === "RSA-OAEP" ? JWE_TOKENS.rsaOaep : JWE_TOKENS.rsaOaep256;
  return cryptTool({
    nameKh: alg === "RSA-OAEP" ? "ការអ៊ិនគ្រីប/ឌិគ្រីប JWE ជាមួយ RSA-OAEP" : "ការអ៊ិនគ្រីប/ឌិគ្រីប JWE ជាមួយ RSA-OAEP-256",
    cfg: rsaCfg(alg),
    overview: [
      `Encrypt a message to an RSA public key as a JWE with ${alg} key management, or decrypt it with the private key.`,
      `អ៊ិនគ្រីបសារទៅកូនសោសាធារណៈ RSA ជា JWE ដោយប្រើ ${alg} ឬឌិគ្រីបវាដោយកូនសោឯកជន។`,
    ],
    purpose: [
      `Protect a content key with RSAES-OAEP${alg.endsWith("256") ? " using SHA-256" : " using SHA-1"} so only the holder of the private key can read the message.`,
      `ការពារកូនសោមាតិកាដោយ RSAES-OAEP${alg.endsWith("256") ? " ជាមួយ SHA-256" : " ជាមួយ SHA-1"} ដើម្បីឱ្យតែម្ចាស់កូនសោឯកជនអាចអានសារបាន។`,
    ],
    whenToUse: [
      alg === "RSA-OAEP"
        ? "Use for interoperability with systems that only offer RSA-OAEP; prefer RSA-OAEP-256 for new work."
        : "Use as the default for sending a secret to a party you only know by public key.",
      alg === "RSA-OAEP"
        ? "ប្រើសម្រាប់ដំណើរការជាមួយប្រព័ន្ធដែលផ្តល់តែ RSA-OAEP។ សម្រាប់ការងារថ្មីសូមប្រើ RSA-OAEP-256។"
        : "ប្រើជាលំនាំដើមពេលផ្ញើសម្ងាត់ទៅភាគីដែលអ្នកស្គាល់តែកូនសោសាធារណៈ។",
    ],
    useCase: [
      "Send an API credential to a partner using the RSA public key from their JWKS.",
      "ផ្ញើអត្តសញ្ញាណ API ទៅដៃគូដោយប្រើកូនសោសាធារណៈ RSA ពី JWKS របស់ពួកគេ។",
    ],
    samples: cryptSamples(
      { mode: "encrypt", input: PT, encryption: "A256GCM", key: rsaPub },
      { mode: "decrypt", input: dec, encryption: "any", key: rsaPriv },
    ),
    related: "jwe-generator",
    limits: NOTE_LIMIT,
    verifyCommand: "openssl pkey -in private.pem -text -noout | head -3   # check the key, then decrypt the JWE with any JOSE library",
    verifyLabel: ["Check the private key with OpenSSL", "ពិនិត្យកូនសោឯកជនដោយ OpenSSL"],
  });
};

const kwTool = (
  nameKh: string,
  algs: readonly string[],
  defAlg: string,
  family: string,
  encDefault: string,
  dec: string,
  decKey: string,
  related: string,
  ov: Pair,
  pu: Pair,
  wu: Pair,
  uc: Pair,
): JwtTool =>
  cryptTool({
    nameKh,
    cfg: { algs, encs: ENCS, defAlg, defEnc: encDefault },
    overview: ov,
    purpose: pu,
    whenToUse: wu,
    useCase: uc,
    samples: cryptSamples(
      { mode: "encrypt", input: PT, algorithm: defAlg, encryption: encDefault, key: decKey },
      { mode: "decrypt", input: dec, algorithm: defAlg, encryption: "any", key: decKey },
    ),
    related,
    limits: [
      `${family}: the shared key must be exactly the size of the chosen algorithm and must stay secret on both sides. ${NOTE_LIMIT[0]}`,
      `${family}៖ កូនសោចែករំលែកត្រូវមានទំហំត្រូវតាមក្បួនដោះស្រាយ ហើយត្រូវរក្សាសម្ងាត់ទាំងសងខាង។ ${NOTE_LIMIT[1]}`,
    ],
    verifyCommand: JOSE_VERIFY,
    verifyLabel: JOSE_VERIFY_LABEL,
  });

// A128KW sample uses a 128-bit key
export const jweTools: Record<string, JwtTool> = {
  "jwe-encryption-decryption": cryptTool({
    nameKh: "ការអ៊ិនគ្រីប និងឌិគ្រីប JWE",
    cfg: {
      algs: [...KEY_ALGS],
      encs: ENCS,
      defAlg: "RSA-OAEP-256",
      defEnc: "A256GCM",
    },
    overview: [
      "Encrypt a message into a JWE or decrypt a JWE with any of the 16 key-management algorithms and 6 content ciphers.",
      "អ៊ិនគ្រីបសារទៅជា JWE ឬឌិគ្រីប JWE ដោយប្រើក្បួនគ្រប់គ្រងកូនសោ 16 និងអ៊ិនគ្រីបមាតិកា 6។",
    ],
    purpose: [
      "One tool for the complete JWE round trip, for when you do not need a specialised tool for one algorithm family.",
      "ឧបករណ៍មួយសម្រាប់ដំណើរការ JWE ពេញលេញ ពេលអ្នកមិនត្រូវការឧបករណ៍ឯកទេសតាមក្រុមក្បួនដោះស្រាយ។",
    ],
    whenToUse: [
      "Use it to try an algorithm combination or to read a JWE you were sent when you hold the key.",
      "ប្រើដើម្បីសាកល្បងការផ្សំក្បួនដោះស្រាយ ឬអាន JWE ដែលគេផ្ញើមកពេលអ្នកមានកូនសោ។",
    ],
    useCase: [
      "Check that a JWE produced by your service can be decrypted with the recipient key before shipping.",
      "ពិនិត្យថា JWE ដែលសេវារបស់អ្នកផលិតអាចឌិគ្រីបបានដោយកូនសោអ្នកទទួលមុនដាក់ដំណើរការ។",
    ],
    samples: cryptSamples(
      { mode: "encrypt", input: PT, algorithm: "A256KW", encryption: "A256GCM", key: k("k256") },
      { mode: "decrypt", input: JWE_TOKENS.a256kw, algorithm: "A256KW", encryption: "any", key: k("k256") },
    ),
    related: "jwe-generator",
    limits: NOTE_LIMIT,
    verifyCommand: JOSE_VERIFY,
    verifyLabel: JOSE_VERIFY_LABEL,
  }),
  "jwe-generator": {
    nameKh: "កម្មវិធីបង្កើត JWE",
    family: "jwe",
    overview: [
      "Generate a JWE from a message, creating a throwaway recipient key for you when you do not have one.",
      "បង្កើត JWE ពីសារ ហើយបង្កើតកូនសោអ្នកទទួលបណ្តោះអាសន្នឱ្យអ្នកពេលអ្នកមិនមាន។",
    ],
    purpose: [
      "Produce test messages and learn what each algorithm puts into the header, without any setup.",
      "បង្កើតសារសាកល្បង និងរៀនថាក្បួនដោះស្រាយនីមួយៗដាក់អ្វីក្នុង header ដោយមិនចាំបាច់រៀបចំ។",
    ],
    whenToUse: [
      "Use it when you need a fresh encrypted message and a key pair to test a decryption path.",
      "ប្រើពេលអ្នកត្រូវការសារអ៊ិនគ្រីបថ្មី និងគូកូនសោដើម្បីសាកល្បងផ្លូវឌិគ្រីប។",
    ],
    useCase: [
      "Create a fixture JWE for an integration test and keep the generated key next to it.",
      "បង្កើត JWE សម្រាប់ការធ្វើតេស្តរួមបញ្ចូល ហើយរក្សាកូនសោដែលបានបង្កើតនៅជាប់វា។",
    ],
    options: [MSG, algOpt(KEY_ALGS, "RSA-OAEP-256"), encOpt(ENCS, "A256GCM", false), keyBox(), passBox(), serOpt, itersOpt, kidOpt],
    run: form(generatorRun),
    samples: [
      { input: PT, algorithm: "A256KW", encryption: "A256GCM" },
      { input: PT, algorithm: "RSA-OAEP-256", encryption: "A128CBC-HS256", key: rsaPub, serialization: "flattened", kid: "demo-rsa" },
    ],
    random: true,
    emitsKeys: true,
    related: "jwe-encryption-decryption",
    limits: [
      `When no key is given the generated key is shown once and never stored. ${NOTE_LIMIT[0]}`,
      `ពេលមិនផ្តល់កូនសោ កូនសោដែលបានបង្កើតត្រូវបានបង្ហាញម្តង ហើយមិនត្រូវបានរក្សាទុកទេ។ ${NOTE_LIMIT[1]}`,
    ],
    verifyCommand: JOSE_VERIFY,
    verifyLabel: JOSE_VERIFY_LABEL,
  },
  "jwe-structure-inspector": {
    nameKh: "កម្មវិធីពិនិត្យរចនាសម្ព័ន្ធ JWE",
    family: "jwe",
    overview: [
      "Break a JWE into its parts and check the structure: header, recipients, iv, ciphertext and tag sizes.",
      "បំបែក JWE ជាផ្នែក ហើយពិនិត្យរចនាសម្ព័ន្ធ៖ header អ្នកទទួល ទំហំ iv ciphertext និង tag។",
    ],
    purpose: [
      "Find malformed or risky messages (wrong iv size, repeated header names, zip, embedded keys) without decrypting.",
      "រកសារខុសទម្រង់ ឬមានហានិភ័យ (iv ខុសទំហំ ឈ្មោះ header ស្ទួន zip កូនសោបង្កប់) ដោយមិនឌិគ្រីប។",
    ],
    whenToUse: [
      "Use it first when a JWE is rejected and you need to know what is inside the envelope.",
      "ប្រើមុនគេពេល JWE ត្រូវបានបដិសេធ ហើយអ្នកចង់ដឹងអ្វីនៅក្នុងស្រោម។",
    ],
    useCase: [
      "Confirm that a partner sends a 12-byte iv and a 16-byte tag for A256GCM.",
      "បញ្ជាក់ថាដៃគូផ្ញើ iv 12 បៃ និង tag 16 បៃសម្រាប់ A256GCM។",
    ],
    options: [JWE_TOKEN],
    run: form((o) => structureReport(textIn(o, "token", true, undefined, "a JWE"))),
    samples: [{ token: JWE_TOKENS.rsaOaep256 }, { token: JWE_TOKENS.flat }],
    related: "jwe-header-decoder",
    limits: [
      "Decode only: a JWE cannot be read or checked for authenticity without the recipient key.",
      "ឌិកូដតែប៉ុណ្ណោះ៖ មិនអាចអាន ឬពិនិត្យភាពពិតបានដោយគ្មានកូនសោអ្នកទទួលទេ។",
    ],
  },
  "jwe-header-decoder": {
    nameKh: "កម្មវិធីឌិកូដ header JWE",
    family: "jwe",
    overview: [
      "Decode the protected and unprotected headers of a JWE and show alg, enc, kid and the parameters each algorithm adds.",
      "ឌិកូដ header ដែលការពារ និងមិនការពារនៃ JWE ហើយបង្ហាញ alg enc kid និងប៉ារ៉ាម៉ែត្រដែលក្បួននីមួយៗបន្ថែម។",
    ],
    purpose: [
      "Read what a JWE announces about itself so you can pick the right key and algorithm settings.",
      "អានអ្វីដែល JWE ប្រកាសអំពីខ្លួនវា ដើម្បីជ្រើសកូនសោ និងការកំណត់ក្បួនដោះស្រាយឱ្យត្រូវ។",
    ],
    whenToUse: ["Use it before decrypting, to learn which alg and kid a message needs.", "ប្រើមុនឌិគ្រីប ដើម្បីដឹងថាសារត្រូវការ alg និង kid អ្វី។"],
    useCase: [
      "Look up the kid in a JWE and fetch the matching private key from your key store.",
      "រក kid ក្នុង JWE ហើយយកកូនសោឯកជនដែលត្រូវគ្នាពីឃ្លាំងកូនសោ។",
    ],
    options: [JWE_TOKEN],
    run: form((o) => {
      const p = parseJwe(textIn(o, "token", true, undefined, "a JWE"));
      const { header, duplicates } = mergedHeader(p);
      return {
        verification: decodeOnly(),
        decryption: { performed: false, notice: NOT_DECRYPTED },
        serialization: p.serialization,
        protectedHeader: p.protectedHeader,
        ...(p.unprotected ? { sharedUnprotectedHeader: p.unprotected } : {}),
        ...(p.recipients[0]?.header ? { recipientHeader: p.recipients[0].header } : {}),
        summary: {
          alg: header.alg ?? null,
          enc: header.enc ?? null,
          kid: header.kid ?? null,
          cty: header.cty ?? null,
          zip: header.zip ?? null,
        },
        duplicateParameters: duplicates,
      };
    }),
    samples: [{ token: JWE_TOKENS.a256kw }, { token: JWE_TOKENS.ecdh }],
    related: "jwe-structure-inspector",
    limits: [
      "Decode only: it never claims the message is authentic, and an unprotected header can be changed by anyone.",
      "ឌិកូដតែប៉ុណ្ណោះ៖ មិនអះអាងថាសារពិតទេ ហើយ header ដែលមិនការពារអាចត្រូវបានកែដោយនរណាក៏បាន។",
    ],
  },
  "jwe-algorithm-inspector": {
    nameKh: "កម្មវិធីពិនិត្យក្បួនដោះស្រាយ JWE",
    family: "jwe",
    overview: [
      "Explain the key-management and content-encryption algorithms of a JWE, or of any pair you choose: key type, sizes, RFC and status.",
      "ពន្យល់ក្បួនគ្រប់គ្រងកូនសោ និងអ៊ិនគ្រីបមាតិកានៃ JWE ឬគូណាមួយដែលអ្នកជ្រើស៖ ប្រភេទកូនសោ ទំហំ RFC និងស្ថានភាព។",
    ],
    purpose: [
      "Show which key a message needs and whether the algorithms are still recommended.",
      "បង្ហាញថាសារត្រូវការកូនសោអ្វី និងថាក្បួនដោះស្រាយនៅតែត្រូវបានណែនាំឬអត់។",
    ],
    whenToUse: [
      "Use it when reviewing an integration or choosing algorithms for a new service.",
      "ប្រើពេលពិនិត្យការរួមបញ្ចូល ឬជ្រើសក្បួនដោះស្រាយសម្រាប់សេវាថ្មី។",
    ],
    useCase: [
      "Confirm that dir with A128CBC-HS256 needs a 256-bit key, not 128.",
      "បញ្ជាក់ថា dir ជាមួយ A128CBC-HS256 ត្រូវការកូនសោ 256 ប៊ីត មិនមែន 128 ទេ។",
    ],
    options: [
      textarea("token", {
        label: ["JWE (optional)", "JWE (ជាជម្រើស)"],
        help: [
          "Paste a JWE to read its algorithms, or leave empty and choose below.",
          "បិទភ្ជាប់ JWE ដើម្បីអានក្បួនដោះស្រាយរបស់វា ឬទុកទទេហើយជ្រើសខាងក្រោម។",
        ],
      }),
      select("algorithm", ["", ...KEY_ALGS], "", {
        label: ["Key management algorithm (alg)", "ក្បួនគ្រប់គ្រងកូនសោ (alg)"],
        help: ["Used when no JWE is pasted.", "ប្រើពេលមិនបានបិទភ្ជាប់ JWE។"],
      }),
      select("encryption", ["", ...ENCS], "", {
        label: ["Content encryption (enc)", "ការអ៊ិនគ្រីបមាតិកា (enc)"],
        help: ["Used when no JWE is pasted.", "ប្រើពេលមិនបានបិទភ្ជាប់ JWE។"],
      }),
    ],
    run: form(algorithmReport),
    samples: [{ token: JWE_TOKENS.ecdh }, { token: "", algorithm: "dir", encryption: "A128CBC-HS256" }],
    related: "jwe-header-decoder",
    limits: ["Reference information from RFC 7518; it does not test a key or a message.", "ព័ត៌មានយោងពី RFC 7518៖ មិនសាកល្បងកូនសោ ឬសារទេ។"],
  },
  "jwe-compact-serialization-converter": {
    nameKh: "កម្មវិធីបម្លែងទម្រង់ JWE Compact",
    family: "jwe",
    overview: [
      "Convert a JWE in JSON serialization (flattened or general) to the compact five-part form.",
      "បម្លែង JWE ទម្រង់ JSON (flattened ឬ general) ទៅទម្រង់ compact ប្រាំផ្នែក។",
    ],
    purpose: [
      "Get a single dotted string that fits in an HTTP header or URL, without touching the ciphertext.",
      "ទទួលបានខ្សែអក្សរមួយដែលសមក្នុង HTTP header ឬ URL ដោយមិនប៉ះ ciphertext។",
    ],
    whenToUse: ["Use it when a library hands you JSON but the receiver expects compact.", "ប្រើពេលបណ្ណាល័យឱ្យ JSON តែអ្នកទទួលរំពឹង compact។"],
    useCase: [
      "Convert a single-recipient general JWE to compact for a Bearer-style header.",
      "បម្លែង JWE general អ្នកទទួលតែមួយទៅ compact សម្រាប់ header ស្ទាយ Bearer។",
    ],
    options: [JWE_TOKEN, targetOpt("compact")],
    run: form((o) => convertReport(o, "compact")),
    samples: [
      { token: JWE_TOKENS.general, target: "compact" },
      { token: JWE_TOKENS.a256kw, target: "flattened" },
    ],
    related: "jwe-json-serialization-converter",
    limits: [
      "Compact cannot carry aad, several recipients or unprotected headers: the tool refuses instead of dropping them.",
      "Compact មិនអាចផ្ទុក aad អ្នកទទួលច្រើន ឬ header មិនការពារទេ៖ ឧបករណ៍បដិសេធជំនួសឱ្យការលុប។",
    ],
  },
  "jwe-json-serialization-converter": {
    nameKh: "កម្មវិធីបម្លែងទម្រង់ JWE JSON",
    family: "jwe",
    overview: ["Convert a compact JWE to flattened or general JSON serialization.", "បម្លែង JWE compact ទៅទម្រង់ JSON flattened ឬ general។"],
    purpose: [
      "Read the parts as named JSON members and prepare a message for multi-recipient or aad use.",
      "អានផ្នែកជាសមាជិក JSON មានឈ្មោះ ហើយរៀបចំសារសម្រាប់អ្នកទទួលច្រើន ឬ aad។",
    ],
    whenToUse: [
      "Use it when an API expects the JSON serialization of a token you have in compact form.",
      "ប្រើពេល API រំពឹងទម្រង់ JSON នៃ token ដែលអ្នកមានជា compact។",
    ],
    useCase: [
      "Turn a compact JWE into the flattened JSON body an endpoint accepts.",
      "បម្លែង JWE compact ទៅជា JSON flattened ដែល endpoint ទទួល។",
    ],
    options: [JWE_TOKEN, targetOpt("flattened")],
    run: form((o) => convertReport(o, "flattened")),
    samples: [
      { token: JWE_TOKENS.rsaOaep, target: "flattened" },
      { token: JWE_TOKENS.dir, target: "general" },
    ],
    related: "jwe-compact-serialization-converter",
    limits: [
      "Converting does not add recipients: to encrypt to several recipients use an encryption tool with a general serialization per key.",
      "ការបម្លែងមិនបន្ថែមអ្នកទទួលទេ។",
    ],
  },
  "jwe-rsa-oaep-encryption-decryption": rsaTool("RSA-OAEP"),
  "jwe-rsa-oaep-256-encryption-decryption": rsaTool("RSA-OAEP-256"),
  "jwe-aes-key-wrap-encryption-decryption": kwTool(
    "ការអ៊ិនគ្រីប/ឌិគ្រីប JWE ជាមួយ AES Key Wrap",
    ["A128KW", "A192KW", "A256KW"],
    "A256KW",
    "AES Key Wrap",
    "A256GCM",
    JWE_TOKENS.a256kw,
    k("k256"),
    "jwe-aes-gcm-key-wrap-encryption-decryption",
    [
      "Encrypt or decrypt a JWE whose content key is wrapped with AES Key Wrap (A128KW, A192KW, A256KW) under a shared secret.",
      "អ៊ិនគ្រីប ឬឌិគ្រីប JWE ដែលកូនសោមាតិកាត្រូវបាន wrap ដោយ AES Key Wrap (A128KW A192KW A256KW) ក្រោមសម្ងាត់ចែករំលែក។",
    ],
    [
      "Share confidential data between two systems that already hold the same symmetric key.",
      "ចែករំលែកទិន្នន័យសម្ងាត់រវាងប្រព័ន្ធពីរដែលមានកូនសោស៊ីមេទ្រីដូចគ្នា។",
    ],
    [
      "Use it for service-to-service messages where distributing public keys is not needed.",
      "ប្រើសម្រាប់សារសេវាទៅសេវា ដែលមិនចាំបាច់ចែកចាយកូនសោសាធារណៈ។",
    ],
    [
      "Protect a session payload passed between two backend services with a 256-bit key.",
      "ការពារទិន្នន័យសម័យដែលបញ្ជូនរវាងសេវាក្រោយពីរដោយកូនសោ 256 ប៊ីត។",
    ],
  ),
  "jwe-aes-gcm-encryption-decryption": cryptTool({
    nameKh: "ការអ៊ិនគ្រីប/ឌិគ្រីប JWE ជាមួយ AES-GCM",
    cfg: { algs: ["dir", "A128KW", "A192KW", "A256KW"], encs: ["A128GCM", "A192GCM", "A256GCM"], defAlg: "dir", defEnc: "A256GCM" },
    overview: [
      "Encrypt or decrypt a JWE using AES-GCM for the content, with direct keys or AES Key Wrap.",
      "អ៊ិនគ្រីប ឬឌិគ្រីប JWE ដោយប្រើ AES-GCM សម្រាប់មាតិកា ជាមួយកូនសោផ្ទាល់ ឬ AES Key Wrap។",
    ],
    purpose: [
      "Use the fast authenticated AES-GCM cipher (128, 192 or 256 bit) for the message body.",
      "ប្រើ AES-GCM ដែលលឿន និងមានការផ្ទៀងផ្ទាត់ (128 192 ឬ 256 ប៊ីត) សម្រាប់តួសារ។",
    ],
    whenToUse: ["Use it when you want AES-GCM content encryption and a shared key.", "ប្រើពេលអ្នកចង់បានការអ៊ិនគ្រីបមាតិកា AES-GCM និងកូនសោចែករំលែក។"],
    useCase: [
      "Encrypt a cookie value with a 256-bit direct key so the browser cannot read it.",
      "អ៊ិនគ្រីបតម្លៃ cookie ដោយកូនសោផ្ទាល់ 256 ប៊ីត ដើម្បីកុំឱ្យកម្មវិធីរុករកអានបាន។",
    ],
    samples: cryptSamples(
      { mode: "encrypt", input: PT, algorithm: "dir", encryption: "A256GCM", key: k("k256") },
      { mode: "decrypt", input: JWE_TOKENS.dir, algorithm: "dir", encryption: "any", key: k("k256") },
    ),
    related: "jwe-direct-encryption-decryption",
    limits: [
      `With dir the same key encrypts every message: AES-GCM random 96-bit nonces are safe only up to about 2^32 messages per key. ${NOTE_LIMIT[0]}`,
      `ជាមួយ dir កូនសោតែមួយអ៊ិនគ្រីបគ្រប់សារ៖ nonce 96 ប៊ីតចៃដន្យមានសុវត្ថិភាពត្រឹមប្រហែល 2^32 សារក្នុងមួយកូនសោ។ ${NOTE_LIMIT[1]}`,
    ],
    verifyCommand: JOSE_VERIFY,
    verifyLabel: JOSE_VERIFY_LABEL,
  }),
  "jwe-aes-gcm-key-wrap-encryption-decryption": kwTool(
    "ការអ៊ិនគ្រីប/ឌិគ្រីប JWE ជាមួយ AES-GCM Key Wrap",
    ["A128GCMKW", "A192GCMKW", "A256GCMKW"],
    "A128GCMKW",
    "AES-GCM Key Wrap",
    "A128GCM",
    JWE_TOKENS.a128gcmkw,
    k("k128"),
    "jwe-aes-key-wrap-encryption-decryption",
    [
      "Encrypt or decrypt a JWE whose content key is wrapped with AES-GCM (A128GCMKW, A192GCMKW, A256GCMKW); the iv and tag appear in the header.",
      "អ៊ិនគ្រីប ឬឌិគ្រីប JWE ដែលកូនសោមាតិកាត្រូវបាន wrap ដោយ AES-GCM (A128GCMKW A192GCMKW A256GCMKW)។ iv និង tag ស្ថិតក្នុង header។",
    ],
    [
      "Wrap the content key with an authenticated cipher instead of RFC 3394 key wrap.",
      "wrap កូនសោមាតិកាដោយ cipher ដែលមានការផ្ទៀងផ្ទាត់ ជំនួស RFC 3394 key wrap។",
    ],
    ["Use it when your counterpart requires the GCMKW family.", "ប្រើពេលដៃគូរបស់អ្នកតម្រូវក្រុម GCMKW។"],
    [
      "Interoperate with a library that defaults to A128GCMKW for shared-secret messages.",
      "ធ្វើការជាមួយបណ្ណាល័យដែលលំនាំដើម A128GCMKW សម្រាប់សារសម្ងាត់ចែករំលែក។",
    ],
  ),
  "jwe-ecdh-es-encryption-decryption": cryptTool({
    nameKh: "ការអ៊ិនគ្រីប/ឌិគ្រីប JWE ជាមួយ ECDH-ES",
    cfg: { algs: ECDH_ALGS, encs: ENCS, defAlg: "ECDH-ES+A256KW", defEnc: "A256GCM" },
    overview: [
      "Encrypt to an elliptic-curve public key (P-256, P-384, P-521, X25519) with ECDH-ES, or decrypt with the private key.",
      "អ៊ិនគ្រីបទៅកូនសោសាធារណៈ elliptic-curve (P-256 P-384 P-521 X25519) ដោយ ECDH-ES ឬឌិគ្រីបដោយកូនសោឯកជន។",
    ],
    purpose: [
      "Agree on a fresh content key with an ephemeral key pair so each message has its own key material.",
      "ព្រមព្រៀងកូនសោមាតិកាថ្មីដោយប្រើគូកូនសោបណ្តោះអាសន្ន ដូច្នេះសារនីមួយៗមានសម្ភារកូនសោផ្ទាល់ខ្លួន។",
    ],
    whenToUse: [
      "Use it for small keys and fast operations, with or without an extra AES key wrap.",
      "ប្រើសម្រាប់កូនសោតូច និងប្រតិបត្តិការលឿន ដោយមាន ឬគ្មាន AES key wrap បន្ថែម។",
    ],
    useCase: [
      "Send a payload to a mobile app that publishes a P-256 key in its JWKS.",
      "ផ្ញើទិន្នន័យទៅកម្មវិធីទូរស័ព្ទដែលបោះពុម្ពកូនសោ P-256 ក្នុង JWKS របស់វា។",
    ],
    samples: cryptSamples(
      { mode: "encrypt", input: PT, algorithm: "ECDH-ES+A256KW", encryption: "A256GCM", key: p256Pub },
      { mode: "decrypt", input: JWE_TOKENS.ecdh, algorithm: "ECDH-ES+A256KW", encryption: "any", key: p256Priv },
    ),
    related: "jwe-generator",
    limits: [
      `Only NIST P-256/384/521 and X25519/X448 recipient keys; the ephemeral key is generated by the library (no fixed epk), so output differs every run. secp256k1 is not valid for JWE ECDH-ES. ${NOTE_LIMIT[0]}`,
      `តែកូនសោអ្នកទទួល NIST P-256/384/521 និង X25519/X448 ប៉ុណ្ណោះ។ កូនសោបណ្តោះអាសន្នត្រូវបានបង្កើតដោយបណ្ណាល័យ ដូច្នេះលទ្ធផលខុសគ្នារាល់ពេល។ ${NOTE_LIMIT[1]}`,
    ],
    verifyCommand: "jq -r '.keys[0]' jwks.json   # then decrypt with any JOSE library using the matching private key",
    verifyLabel: ["Inspect the recipient key with jq", "ពិនិត្យកូនសោអ្នកទទួលដោយ jq"],
  }),
  "jwe-pbes2-encryption-decryption": cryptTool({
    nameKh: "ការអ៊ិនគ្រីប/ឌិគ្រីប JWE ជាមួយ PBES2",
    cfg: { algs: PBES_ALGS, encs: ENCS, defAlg: "PBES2-HS256+A128KW", defEnc: "A256GCM" },
    overview: [
      "Encrypt or decrypt a JWE with a password using PBES2 (PBKDF2 then AES key wrap).",
      "អ៊ិនគ្រីប ឬឌិគ្រីប JWE ដោយពាក្យសម្ងាត់ដោយប្រើ PBES2 (PBKDF2 បន្ទាប់មក AES key wrap)។",
    ],
    purpose: [
      "Protect data with a human-chosen password, with a random salt and an iteration count in the header.",
      "ការពារទិន្នន័យដោយពាក្យសម្ងាត់ដែលមនុស្សជ្រើស ជាមួយ salt ចៃដន្យ និងចំនួន iteration ក្នុង header។",
    ],
    whenToUse: ["Use it for exports or backups a person unlocks with a passphrase.", "ប្រើសម្រាប់ការនាំចេញ ឬការបម្រុងទុកដែលមនុស្សដោះសោដោយឃ្លាសម្ងាត់។"],
    useCase: [
      "Encrypt a recovery file with a long passphrase and 600000 iterations.",
      "អ៊ិនគ្រីបឯកសារស្តារដោយឃ្លាសម្ងាត់វែង និង 600000 iterations។",
    ],
    samples: cryptSamples(
      { mode: "encrypt", input: PT, algorithm: "PBES2-HS256+A128KW", encryption: "A256GCM", password: JWE_PASSWORD, iterations: 10000 },
      { mode: "decrypt", input: JWE_TOKENS.pbes2, algorithm: "PBES2-HS256+A128KW", encryption: "any", password: JWE_PASSWORD },
    ),
    related: "jwe-generator",
    limits: [
      `Decryption refuses p2c above ${MAX_P2C} (denial-of-service guard) and the strength is only as good as the password. Samples use 10000 iterations for speed; use 600000 or more. ${NOTE_LIMIT[0]}`,
      `ការឌិគ្រីបបដិសេធ p2c លើស ${MAX_P2C} ហើយកម្លាំងអាស្រ័យលើពាក្យសម្ងាត់។ គំរូប្រើ 10000 iterations ដើម្បីលឿន សូមប្រើ 600000 ឡើងទៅ។ ${NOTE_LIMIT[1]}`,
    ],
    verifyCommand:
      'node -e "require(\'jose\').compactDecrypt(process.argv[1],new TextEncoder().encode(process.argv[2])).then(r=>console.log(new TextDecoder().decode(r.plaintext)))" "$JWE" "$PASSWORD"',
    verifyLabel: JOSE_VERIFY_LABEL,
  }),
  "jwe-direct-encryption-decryption": cryptTool({
    nameKh: "ការអ៊ិនគ្រីប/ឌិគ្រីប JWE ដោយកូនសោផ្ទាល់ (dir)",
    cfg: { algs: ["dir"], encs: ENCS, defAlg: "dir", defEnc: "A256GCM" },
    overview: [
      "Encrypt or decrypt a JWE with direct encryption (alg dir): the shared key is the content key.",
      "អ៊ិនគ្រីប ឬឌិគ្រីប JWE ដោយការអ៊ិនគ្រីបផ្ទាល់ (alg dir)៖ កូនសោចែករំលែកគឺជាកូនសោមាតិកា។",
    ],
    purpose: [
      "Skip key wrapping: the encrypted_key part is empty and the key must match the chosen cipher size exactly.",
      "រំលង key wrapping៖ ផ្នែក encrypted_key ទទេ ហើយកូនសោត្រូវតែត្រូវទំហំ cipher ដែលបានជ្រើស។",
    ],
    whenToUse: ["Use it when both sides control the key and want the smallest message.", "ប្រើពេលភាគីទាំងពីរគ្រប់គ្រងកូនសោ ហើយចង់បានសារតូចបំផុត។"],
    useCase: [
      "Encrypt a short-lived state parameter with a server-only 256-bit key.",
      "អ៊ិនគ្រីបប៉ារ៉ាម៉ែត្រ state អាយុខ្លីដោយកូនសោ 256 ប៊ីតសម្រាប់តែម៉ាស៊ីនមេ។",
    ],
    samples: cryptSamples(
      { mode: "encrypt", input: PT, encryption: "A256GCM", key: k("k256") },
      { mode: "decrypt", input: JWE_TOKENS.dir, encryption: "any", key: k("k256") },
    ),
    related: "jwe-aes-gcm-encryption-decryption",
    limits: [
      `dir needs a key of exactly 128, 192, 256, 384 or 512 bits to match enc and the same key is reused for every message. ${NOTE_LIMIT[0]}`,
      `dir ត្រូវការកូនសោទំហំពិតប្រាកដតាម enc ហើយកូនសោតែមួយប្រើគ្រប់សារ។ ${NOTE_LIMIT[1]}`,
    ],
    verifyCommand: JOSE_VERIFY,
    verifyLabel: JOSE_VERIFY_LABEL,
  }),
  "jwe-nested-jwt-generator": {
    nameKh: "កម្មវិធីបង្កើត JWT ដាក់ជាន់គ្នា (Nested JWT)",
    family: "jwe",
    overview: [
      "Sign claims into a JWT, then encrypt that JWT into a JWE with cty JWT (sign then encrypt).",
      "ចុះហត្ថលេខាលើ claims ជា JWT បន្ទាប់មកអ៊ិនគ្រីប JWT នោះជា JWE ដែលមាន cty JWT (ចុះហត្ថលេខាមុន អ៊ិនគ្រីបក្រោយ)។",
    ],
    purpose: [
      "Get both properties: the receiver knows who signed the claims, and nobody else can read them.",
      "ទទួលបានលក្ខណៈទាំងពីរ៖ អ្នកទទួលដឹងថានរណាចុះហត្ថលេខា ហើយអ្នកដទៃមិនអាចអានបាន។",
    ],
    whenToUse: [
      "Use it when claims contain personal data and must be both authentic and confidential.",
      "ប្រើពេល claims មានទិន្នន័យផ្ទាល់ខ្លួន ហើយត្រូវតែពិត និងសម្ងាត់។",
    ],
    useCase: [
      "Build the encrypted ID token a relying party expects from an OpenID provider.",
      "បង្កើត ID token អ៊ិនគ្រីបដែល relying party រំពឹងពី OpenID provider។",
    ],
    options: [
      textarea("payload", {
        required: true,
        label: ["Claims JSON", "claims ជា JSON"],
        help: ["The claims to sign, as a JSON object.", "claims ដែលត្រូវចុះហត្ថលេខា ជា JSON object។"],
      }),
      textarea("signingKey", {
        required: true,
        label: ["Signing private key", "កូនសោឯកជនសម្រាប់ចុះហត្ថលេខា"],
        help: [
          "Your private key (JWK or PKCS#8 PEM) that signs the inner token. Stays in your browser.",
          "កូនសោឯកជនរបស់អ្នក (JWK ឬ PKCS#8 PEM) ដែលចុះហត្ថលេខា token ខាងក្នុង។ នៅក្នុងកម្មវិធីរុករក។",
        ],
      }),
      select("signAlgorithm", ALG_VALUES, "RS256", {
        label: ["Signature algorithm", "ក្បួនដោះស្រាយហត្ថលេខា"],
        help: ["The JWS algorithm of the inner token; it must fit the signing key.", "ក្បួនដោះស្រាយ JWS នៃ token ខាងក្នុង ត្រូវតែសមនឹងកូនសោ។"],
      }),
      algOpt(KEY_ALGS, "RSA-OAEP-256"),
      encOpt(ENCS, "A256GCM", false),
      keyBox(),
      passBox(),
    ],
    run: form(nestedGenRun),
    samples: [
      {
        payload: j({ iss: "https://issuer.example.test", sub: "user-1234", aud: "https://api.example.test", exp: FX_NOW + 3600 }),
        signingKey: j(FX_KEYS.rsa.privateJwk),
        signAlgorithm: "RS256",
        algorithm: "RSA-OAEP-256",
        encryption: "A256GCM",
        key: rsaPub,
      },
      {
        payload: j({ sub: "user-1234", scope: "read:profile" }),
        signingKey: j(FX_KEYS.p256.privateJwk),
        signAlgorithm: "ES256",
        algorithm: "A256KW",
        encryption: "A256GCM",
        key: k("k256"),
      },
    ],
    random: true,
    related: "jwe-nested-jwt-decoder",
    limits: [
      `Sign-then-encrypt only (the recommended order); the inner token is signed with a fresh signature each run for randomized algorithms. ${NOTE_LIMIT[0]}`,
      `ចុះហត្ថលេខាមុនអ៊ិនគ្រីបក្រោយតែប៉ុណ្ណោះ។ ${NOTE_LIMIT[1]}`,
    ],
  },
  "jwe-nested-jwt-decoder": {
    nameKh: "កម្មវិធីឌិកូដ JWT ដាក់ជាន់គ្នា (Nested JWT)",
    family: "jwe",
    overview: [
      "Decrypt a nested JWT, decode the inner token, and verify its signature and claims when you give a verification key.",
      "ឌិគ្រីប JWT ដាក់ជាន់គ្នា ឌិកូដ token ខាងក្នុង ហើយផ្ទៀងផ្ទាត់ហត្ថលេខា និង claims ពេលអ្នកផ្តល់កូនសោផ្ទៀងផ្ទាត់។",
    ],
    purpose: [
      "Show the correct order (decrypt, then verify) and keep decrypting separate from verifying in the report.",
      "បង្ហាញលំដាប់ត្រឹមត្រូវ (ឌិគ្រីប បន្ទាប់មកផ្ទៀងផ្ទាត់) ហើយញែកការឌិគ្រីបចេញពីការផ្ទៀងផ្ទាត់ក្នុងរបាយការណ៍។",
    ],
    whenToUse: [
      "Use it to debug encrypted ID tokens or any JWE that carries a JWT.",
      "ប្រើដើម្បីដោះស្រាយបញ្ហា ID token អ៊ិនគ្រីប ឬ JWE ណាដែលផ្ទុក JWT។",
    ],
    useCase: [
      "Decrypt a partner token with your private key and verify it against the partner JWKS.",
      "ឌិគ្រីប token ដៃគូដោយកូនសោឯកជនរបស់អ្នក ហើយផ្ទៀងផ្ទាត់ជាមួយ JWKS ដៃគូ។",
    ],
    options: [
      JWE_TOKEN,
      algOpt(KEY_ALGS, "RSA-OAEP-256"),
      encOpt(ENCS, "any"),
      keyBox(),
      passBox(),
      textarea("verificationKey", {
        label: ["Verification key (optional)", "កូនសោផ្ទៀងផ្ទាត់ (ជាជម្រើស)"],
        help: [
          "The issuer's PUBLIC key, JWKS or shared secret. Without it the inner signature is not verified and the report says so.",
          "កូនសោសាធារណៈ JWKS ឬសម្ងាត់ចែករំលែករបស់អ្នកចេញ។ បើគ្មានវា ហត្ថលេខាខាងក្នុងមិនត្រូវបានផ្ទៀងផ្ទាត់ ហើយរបាយការណ៍និយាយដូច្នេះ។",
        ],
      }),
      text("allowedAlgorithms", "", {
        label: ["Allowed signature algorithms", "ក្បួនដោះស្រាយហត្ថលេខាដែលអនុញ្ញាត"],
        help: [
          "Comma-separated list you accept for the inner token. Empty means the algorithms that fit the key type.",
          "បញ្ជីដែលអ្នកទទួលយកសម្រាប់ token ខាងក្នុង បំបែកដោយក្បៀស។ ទទេមានន័យថាក្បួនដែលសមនឹងប្រភេទកូនសោ។",
        ],
      }),
      text("now", "", {
        label: ["Current time (override)", "ពេលវេលាបច្ចុប្បន្ន (កំណត់ដោយខ្លួនឯង)"],
        help: ["Leave empty for the real clock, or give Unix seconds or ISO 8601.", "ទុកទទេសម្រាប់នាឡិកាពិត ឬបញ្ចូលវិនាទី Unix ឬ ISO 8601។"],
      }),
    ],
    run: form(nestedDecRun),
    samples: [
      { token: JWE_TOKENS.nested, algorithm: "RSA-OAEP-256", encryption: "any", key: rsaPriv, now: FX_NOW + 10 },
      {
        token: JWE_TOKENS.nested,
        algorithm: "RSA-OAEP-256",
        encryption: "any",
        key: rsaPriv,
        verificationKey: rsaPub,
        allowedAlgorithms: "RS256",
        now: FX_NOW + 10,
      },
    ],
    related: "jwe-nested-jwt-generator",
    limits: [
      "Decrypting proves integrity of the envelope only; the inner signature is verified only when a verification key is supplied. Compressed JWE content is refused.",
      "ការឌិគ្រីបបញ្ជាក់តែភាពមិនប្រែប្រួលនៃស្រោមប៉ុណ្ណោះ។ ហត្ថលេខាខាងក្នុងត្រូវបានផ្ទៀងផ្ទាត់តែពេលមានកូនសោផ្ទៀងផ្ទាត់។",
    ],
  },
};
