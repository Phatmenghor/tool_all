/* Keys and secrets: generators, extractors, fingerprints and analyzers. Everything runs in the browser; nothing is stored or logged. */
import { b64uEncode, fromHex, randomBytes, toB64, toHex, utf8, b64Any } from "../core/bytes";
import { failErr } from "../core/errors";
import { FX_HS_SECRET, FX_KEYS } from "../core/fixtures";
import {
  describeJwk,
  generateJwk,
  jwkToPem,
  jwkToSpki,
  parseKeys,
  publicJwk,
  selectKey,
  thumbprint,
  type GenSpec,
  type Jwk,
} from "../core/keys";
import { ALG_TABLE, keyProblem } from "../core/sign";
import { entropyPerChar, otool } from "../core/oauth";
import { ALG_VALUES, form, num, secretBox, select, text, textarea, type JwtTool, type Pair } from "../core/spec";

const P = (en: string, kh: string): Pair => [en, kh];
const THROWAWAY = P(
  "Generate keys only on a device you trust. Keys made here are never stored or sent, but copy them into a secret manager and delete the page output.",
  "បង្កើតកូនសោតែលើឧបករណ៍ដែលអ្នកទុកចិត្ត។ កូនសោដែលបង្កើតនៅទីនេះមិនត្រូវបានរក្សាទុក ឬផ្ញើទេ ប៉ុន្តែចម្លងវាទៅកន្លែងគ្រប់គ្រងសម្ងាត់ ហើយលុបលទ្ធផលពីទំព័រ។",
);
const HASH_BYTES: Record<string, number> = { HS256: 32, HS384: 48, HS512: 64 };

async function keyReport(priv: Jwk, kid: string, usage: string) {
  const pub = publicJwk(priv);
  const tp = await thumbprint(pub ?? priv);
  const id = kid || tp.slice(0, 16);
  const base = (j: Jwk): Jwk => ({ ...j, ...(usage ? { use: usage } : {}), kid: id });
  const privateJwk = base(priv);
  const publicOut = pub ? base(pub) : null;
  const facts = describeJwk(priv);
  return {
    notice:
      "Fresh random key from the browser CSPRNG. It exists only in this result: copy it to a secret manager. Never publish the private key.",
    kid: id,
    type: facts.type,
    bits: facts.bits,
    thumbprintSha256: tp,
    privateJwk,
    ...(publicOut
      ? { publicJwk: publicOut, jwks: { keys: [publicOut] }, privatePem: jwkToPem(priv, "private"), publicPem: jwkToPem(pub!, "public") }
      : {}),
  };
}
const kidOpt = text("kid", "");

// ------------------------------------------------------------------------------------------ generators
const jwtSecretGenerator = otool({
  nameKh: "កម្មវិធីបង្កើតសម្ងាត់ JWT",
  family: "keys",
  overview: P(
    "Creates a random HMAC secret sized for HS256, HS384 or HS512 and shows it as a ready-to-use JWK.",
    "បង្កើតសម្ងាត់ HMAC ចៃដន្យដែលមានទំហំសមស្របសម្រាប់ HS256, HS384 ឬ HS512 ហើយបង្ហាញជា JWK ដែលអាចប្រើបានភ្លាម។",
  ),
  purpose: P(
    "RFC 7518 requires an HMAC key at least as long as the hash output; this tool never produces anything shorter.",
    "RFC 7518 តម្រូវឱ្យកូនសោ HMAC យ៉ាងតិចស្មើប្រវែងលទ្ធផល hash; ឧបករណ៍នេះមិនបង្កើតអ្វីខ្លីជាងនេះទេ។",
  ),
  whenToUse: P(
    "Use it when you set up HS256 signing and need a strong secret instead of a typed password.",
    "ប្រើពេលអ្នកដំឡើងការចុះហត្ថលេខា HS256 ហើយត្រូវការសម្ងាត់ខ្លាំងជំនួសពាក្យសម្ងាត់ដែលវាយ។",
  ),
  useCase: P(
    "Generate a 512-bit secret for an HS512 service and store it in an environment variable.",
    "បង្កើតសម្ងាត់ 512 ប៊ីតសម្រាប់សេវា HS512 ហើយរក្សាទុកក្នុងអថេរបរិស្ថាន។",
  ),
  options: [
    select("algorithm", ["HS256", "HS384", "HS512"], "HS256"),
    num("bytes", 0, 0, 128),
    select("encoding", ["base64url", "hex", "base64"], "base64url"),
  ],
  run: form((o) => {
    const alg = o.choice("algorithm", ["HS256", "HS384", "HS512"] as const, "HS256");
    const want = o.int("bytes", 0, 0, 128);
    const n = want === 0 ? HASH_BYTES[alg] : Math.max(want, HASH_BYTES[alg]);
    const raw = randomBytes(n);
    const enc = o.choice("encoding", ["base64url", "hex", "base64"] as const, "base64url");
    const text = enc === "hex" ? toHex(raw) : enc === "base64" ? toB64(raw) : b64uEncode(raw);
    return {
      notice: "Random secret from the browser CSPRNG. Store it in a secret manager; never commit it to source control.",
      algorithm: alg,
      bytes: n,
      bits: n * 8,
      raisedToMinimum: want !== 0 && want < HASH_BYTES[alg],
      encoding: enc,
      secret: text,
      jwk: { kty: "oct", alg, k: b64uEncode(raw) },
    };
  }),
  samples: [{ algorithm: "HS256" }, { algorithm: "HS512", bytes: 80, encoding: "hex" }],
  random: true,
  emitsKeys: true,
  related: "jwt-secret-strength-analyzer",
  limits: P(
    "A shared secret lets anyone who holds it forge tokens: prefer asymmetric keys when verifiers are separate services.",
    "សម្ងាត់ចែករំលែកអនុញ្ញាតឱ្យអ្នកកាន់វាក្លែងបន្លំ token: ពេញចិត្តកូនសោអសមមាត្រ ពេលអ្នកផ្ទៀងផ្ទាត់ជាសេវាដាច់ដោយឡែក។",
  ),
  verifyCommand: "openssl rand -base64 32",
  verifyLabel: P("Compare with OpenSSL's random generator", "ប្រៀបធៀបជាមួយឧបករណ៍បង្កើតចៃដន្យរបស់ OpenSSL"),
});

const SHARED_KEYS_LIMIT = P(
  "Uses the Encryption & Hashing engine. Each run draws fresh random material.",
  "ប្រើម៉ាស៊ីនរបស់ឧបករណ៍អ៊ិនគ្រីប និងហាស។ រាល់ពេលដំណើរការ វាបង្កើតកូនសោចៃដន្យថ្មី។",
);
const curveFormat = select("format", ["pem", "jwk", "hex"], "pem");
const exponent = select("publicExponent", ["65537", "3"], "65537", {
  label: P("Public exponent", "និទស្សន្តសាធារណៈ"),
  help: P(
    "Use 65537 for new RSA keys. Select 3 only for compatibility requirements.",
    "ប្រើ 65537 សម្រាប់កូនសោ RSA ថ្មី។ ជ្រើស 3 តែពេលត្រូវការភាពឆបគ្នា។",
  ),
});

function sharedPair(
  slug: string,
  nameKh: string,
  overview: Pair,
  useCase: Pair,
  options: JwtTool["options"],
  samples: JwtTool["samples"],
  related: string,
): JwtTool {
  return otool({
    nameKh,
    family: "keys",
    overview,
    purpose: P("Create matching public and private keys for signing tests.", "បង្កើតគូកូនសោសាធារណៈ និងឯកជនសម្រាប់សាកល្បងហត្ថលេខា។"),
    whenToUse: P(
      "Use when setting up a new test issuer with asymmetric verification.",
      "ប្រើពេលរៀបចំអ្នកចេញ token សាកល្បងដែលប្រើការផ្ទៀងផ្ទាត់អសមមាត្រ។",
    ),
    useCase,
    options,
    samples,
    run: async (input) => (await import("../../crypto/tools/asymmetric")).ASYM_TOOLS[slug].run(input),
    random: true,
    emitsKeys: true,
    related,
    limits: SHARED_KEYS_LIMIT,
  });
}

const hmacSecretGenerator = otool({
  nameKh: "កម្មវិធីបង្កើតសម្ងាត់ HMAC",
  family: "keys",
  overview: P("Generates an HMAC secret whose size matches the chosen hash output.", "បង្កើតសម្ងាត់ HMAC ដែលមានទំហំស្មើលទ្ធផលហាសដែលបានជ្រើស។"),
  purpose: P(
    "Get random bytes to use as a shared key for a matching HMAC configuration.",
    "ទទួលបៃចៃដន្យដើម្បីប្រើជាកូនសោរួមសម្រាប់ការកំណត់ HMAC ដែលត្រូវគ្នា។",
  ),
  whenToUse: P(
    "Use when both the signer and verifier are configured to use a shared secret.",
    "ប្រើពេលអ្នកចុះហត្ថលេខា និងអ្នកផ្ទៀងផ្ទាត់ប្រើសម្ងាត់រួម។",
  ),
  useCase: P("Generate 48 bytes as Base64URL for an HS384 test verifier.", "បង្កើត 48 បៃជា Base64URL សម្រាប់កម្មវិធីផ្ទៀងផ្ទាត់ HS384 សាកល្បង។"),
  options: [
    select("hash", ["sha256", "sha384", "sha512", "sha1"], "sha256", {
      label: P("Hash function", "អនុគមន៍ហាស"),
      help: P(
        "The digest size determines key length. Choose SHA-256, SHA-384 or SHA-512 for JWT.",
        "ទំហំលទ្ធផលហាសកំណត់ប្រវែងកូនសោ។ ជ្រើស SHA-256, SHA-384 ឬ SHA-512 សម្រាប់ JWT។",
      ),
    }),
    select("format", ["hex", "base64", "base64url", "HEX"], "hex"),
  ],
  samples: [
    { hash: "sha256", format: "hex" },
    { hash: "sha384", format: "base64url" },
  ],
  run: async (input) => (await import("../../crypto/tools/keygen")).KEYGEN_TOOLS["hmac-secret-generator"].run(input),
  random: true,
  emitsKeys: true,
  related: "jwt-secret-generator",
  limits: SHARED_KEYS_LIMIT,
});

const rsaPair = sharedPair(
  "rsa-key-pair-generator",
  "កម្មវិធីបង្កើតគូកូនសោ RSA",
  P("Generates RSA keys in PKCS #1, PKCS #8 and SPKI PEM forms.", "បង្កើតកូនសោ RSA ជា PEM ទម្រង់ PKCS #1, PKCS #8 និង SPKI។"),
  P("Give a test RS256 verifier the SPKI public key.", "ផ្តល់កូនសោសាធារណៈ SPKI ដល់កម្មវិធីផ្ទៀងផ្ទាត់ RS256 សាកល្បង។"),
  [select("bits", ["2048", "3072", "4096"], "2048"), exponent],
  [{ bits: "2048" }, { bits: "3072", publicExponent: "65537" }],
  "rsa-jwk-generator",
);
const eccPair = sharedPair(
  "ecc-key-pair-generator",
  "កម្មវិធីបង្កើតគូកូនសោ ECC",
  P("Generates an ECC key pair using a selected short Weierstrass curve.", "បង្កើតគូកូនសោ ECC ដោយប្រើខ្សែកោង Weierstrass ដែលបានជ្រើស។"),
  P("Generate a P-384 PEM key pair for an ES384 interoperability test.", "បង្កើតគូកូនសោ PEM P-384 សម្រាប់សាកល្បងភាពឆបគ្នារបស់ ES384។"),
  [select("curve", ["p256", "p384", "p521", "secp256k1"], "p256"), curveFormat],
  [{ curve: "p256" }, { curve: "p384", format: "jwk" }],
  "ec-jwk-generator",
);
const ed25519Pair = sharedPair(
  "ed25519-key-pair-generator",
  "កម្មវិធីបង្កើតគូកូនសោ Ed25519",
  P("Generates an Ed25519 key pair for EdDSA signatures.", "បង្កើតគូកូនសោ Ed25519 សម្រាប់ហត្ថលេខា EdDSA។"),
  P("Export an Ed25519 key as a JWK for a test signer.", "នាំចេញកូនសោ Ed25519 ជា JWK សម្រាប់អ្នកចុះហត្ថលេខាសាកល្បង។"),
  [select("curve", ["ed25519"], "ed25519"), curveFormat],
  [{ format: "pem" }, { format: "jwk" }],
  "okp-jwk-generator",
);
const ed448Pair = sharedPair(
  "ed448-key-pair-generator",
  "កម្មវិធីបង្កើតគូកូនសោ Ed448",
  P("Generates an Ed448 key pair for EdDSA signatures.", "បង្កើតគូកូនសោ Ed448 សម្រាប់ហត្ថលេខា EdDSA។"),
  P("Generate an Ed448 PEM key pair for a verifier that supports Ed448.", "បង្កើតគូកូនសោ PEM Ed448 សម្រាប់កម្មវិធីផ្ទៀងផ្ទាត់ដែលគាំទ្រ Ed448។"),
  [select("curve", ["ed448"], "ed448"), curveFormat],
  [{ format: "pem" }, { format: "jwk" }],
  "okp-jwk-generator",
);

const ALG_KEYSPEC: Record<string, GenSpec> = {
  RS: { kty: "RSA", bits: 2048 },
  ES256: { kty: "EC", crv: "P-256" },
  ES384: { kty: "EC", crv: "P-384" },
  ES512: { kty: "EC", crv: "P-521" },
  ES256K: { kty: "EC", crv: "secp256k1" },
  EdDSA: { kty: "OKP", crv: "Ed25519" },
};
const signingKeyGenerator = otool({
  nameKh: "កម្មវិធីបង្កើតកូនសោចុះហត្ថលេខា JWT",
  family: "keys",
  overview: P(
    "Creates a signing key that fits the algorithm you pick, with the right type, size and curve.",
    "បង្កើតកូនសោចុះហត្ថលេខាដែលសមនឹងក្បួនដោះស្រាយដែលអ្នកជ្រើស ជាមួយប្រភេទ ទំហំ និងខ្សែកោងត្រឹមត្រូវ។",
  ),
  purpose: P(
    "Picking the wrong key type for an alg is a frequent cause of failed verification; this chooses the correct one.",
    "ការជ្រើសប្រភេទកូនសោខុសសម្រាប់ alg គឺជាមូលហេតុទូទៅនៃការផ្ទៀងផ្ទាត់បរាជ័យ; ឧបករណ៍នេះជ្រើសត្រឹមត្រូវ។",
  ),
  whenToUse: P(
    "Use it when you know the alg you must support and need a matching key now.",
    "ប្រើពេលអ្នកដឹង alg ដែលត្រូវគាំទ្រ ហើយត្រូវការកូនសោដែលត្រូវគ្នាភ្លាម។",
  ),
  useCase: P(
    "Create the key for an ES384 issuer and get its kid and public JWKS entry.",
    "បង្កើតកូនសោសម្រាប់អ្នកចេញ ES384 ហើយទទួលបាន kid និងធាតុ JWKS សាធារណៈរបស់វា។",
  ),
  options: [select("algorithm", ALG_VALUES, "ES256"), kidOpt],
  run: form(async (o) => {
    const alg = o.choice("algorithm", ALG_VALUES, "ES256");
    const kid = o.str("kid", "") ?? "";
    if (alg.startsWith("HS")) {
      const raw = randomBytes(HASH_BYTES[alg]);
      return {
        notice: "Symmetric key: the same secret signs and verifies, so keep it private.",
        algorithm: alg,
        kid: kid || null,
        bits: raw.length * 8,
        jwk: { kty: "oct", alg, ...(kid ? { kid } : {}), k: b64uEncode(raw) },
      };
    }
    const spec = ALG_KEYSPEC[alg.startsWith("RS") || alg.startsWith("PS") ? "RS" : alg];
    return { algorithm: alg, ...(await keyReport(await generateJwk(spec), kid, "sig")) };
  }),
  samples: [{ algorithm: "ES256", kid: "demo-signing" }, { algorithm: "HS384" }],
  random: true,
  emitsKeys: true,
  related: "jwt-verification-key-generator",
  limits: THROWAWAY,
});

// ------------------------------------------------------------------------------------------ derived keys
const verificationKeyGenerator = otool({
  nameKh: "កម្មវិធីបង្កើតកូនសោផ្ទៀងផ្ទាត់ JWT",
  family: "keys",
  overview: P(
    "Derives the verification (public) key and a JWKS entry from a signing key, safe to hand to verifiers.",
    "បង្កើតកូនសោផ្ទៀងផ្ទាត់ (សាធារណៈ) និងធាតុ JWKS ពីកូនសោចុះហត្ថលេខា ដែលសុវត្ថិភាពក្នុងការប្រគល់ឱ្យអ្នកផ្ទៀងផ្ទាត់។",
  ),
  purpose: P(
    "Removes every private member so only public material leaves your secret store. HMAC keys have no public half: this says so.",
    "ដកសមាជិកឯកជនទាំងអស់ដើម្បីឱ្យតែសម្ភារៈសាធារណៈចេញពីកន្លែងសម្ងាត់។ កូនសោ HMAC គ្មានពាក់កណ្តាលសាធារណៈ៖ ឧបករណ៍នេះប្រាប់ពីរឿងនេះ។",
  ),
  whenToUse: P("Use it before publishing a JWKS or giving a verifier its key.", "ប្រើមុនផ្សព្វផ្សាយ JWKS ឬប្រគល់កូនសោឱ្យអ្នកផ្ទៀងផ្ទាត់។"),
  useCase: P(
    "Turn an RSA private PEM into the public JWKS your resource servers download.",
    "បម្លែង PEM ឯកជន RSA ទៅជា JWKS សាធារណៈដែល resource server របស់អ្នកទាញយក។",
  ),
  options: [textarea("key", { required: true }), kidOpt],
  run: form((o) => {
    const k = selectKey(parseKeys(o.str("key", null, true) ?? ""), o.str("kid", "") || undefined);
    if (k.jwk.kty === "oct")
      return {
        notice: "An HMAC secret has no public key: verifiers need the same secret, so it cannot be published.",
        verificationKey: null,
        keyType: "oct",
        shared: true,
      };
    const pub = publicJwk(k.jwk)!;
    return {
      notice: "Only public members are in this result.",
      sourceHadPrivatePart: typeof k.jwk.d === "string",
      publicJwk: pub,
      jwks: { keys: [pub] },
      publicPem: jwkToPem(pub, "public"),
    };
  }),
  samples: [{ key: JSON.stringify(FX_KEYS.p256.privateJwk) }, { key: FX_KEYS.rsa.privatePem }],
  related: "jwt-public-key-extractor",
  limits: P(
    "Works on unencrypted keys only; encrypted PKCS#8 must be decrypted first.",
    "ដំណើរការលើកូនសោមិនអ៊ិនគ្រីបតែប៉ុណ្ណោះ; PKCS#8 ដែលបានអ៊ិនគ្រីបត្រូវឌិគ្រីបជាមុន។",
  ),
  verifyCommand: "openssl pkey -in private.pem -pubout",
  verifyLabel: P("Derive the public key with OpenSSL and compare", "បង្កើតកូនសោសាធារណៈដោយ OpenSSL ហើយប្រៀបធៀប"),
});

const publicKeyExtractor = otool({
  ...verificationKeyGenerator,
  nameKh: "កម្មវិធីស្រង់កូនសោសាធារណៈ JWT",
  overview: P(
    "Extracts the public key from a private key, a certificate or a JWKS and writes it as JWK, PEM and DER.",
    "ស្រង់កូនសោសាធារណៈពីកូនសោឯកជន វិញ្ញាបនបត្រ ឬ JWKS ហើយសរសេរជា JWK, PEM និង DER។",
  ),
  useCase: P(
    "Pull the RSA public key out of an X.509 certificate to verify RS256 tokens.",
    "ទាញកូនសោសាធារណៈ RSA ចេញពីវិញ្ញាបនបត្រ X.509 ដើម្បីផ្ទៀងផ្ទាត់ token RS256។",
  ),
  run: form((o) => {
    const k = selectKey(parseKeys(o.str("key", null, true) ?? ""), o.str("kid", "") || undefined);
    const pub = publicJwk(k.jwk);
    if (!pub) return failErr("badKey", { reason: "an HMAC secret has no public key" });
    return { source: k.source, publicJwk: pub, publicPem: jwkToPem(pub, "public"), publicDerBase64: toB64(jwkToSpki(pub)) };
  }),
  samples: [
    { key: FX_KEYS.ed25519.privatePem },
    { key: JSON.stringify({ keys: [FX_KEYS.p384.publicJwk, FX_KEYS.p256.publicJwk] }), kid: "demo-p256" },
  ],
  related: "jwk-public-key-extractor",
});

const fingerprint = otool({
  nameKh: "កម្មវិធីបង្កើត fingerprint កូនសោ JWT",
  family: "keys",
  overview: P(
    "Computes the RFC 7638 JWK thumbprint and the SHA-256 fingerprint of the public key's DER form.",
    "គណនា JWK thumbprint តាម RFC 7638 និង fingerprint SHA-256 នៃទម្រង់ DER របស់កូនសោសាធារណៈ។",
  ),
  purpose: P(
    "A stable identifier for a key, the same wherever the key is written, ideal for a kid.",
    "អត្តសញ្ញាណស្ថិរភាពនៃកូនសោ ដូចគ្នាទោះសរសេរនៅទីណា សមស្របសម្រាប់ kid។",
  ),
  whenToUse: P(
    "Use it to name keys in a JWKS or to check two systems hold the same key.",
    "ប្រើដើម្បីដាក់ឈ្មោះកូនសោក្នុង JWKS ឬពិនិត្យថាប្រព័ន្ធពីរមានកូនសោដូចគ្នា។",
  ),
  useCase: P(
    "Compare the thumbprint printed by your identity provider with the key in your service.",
    "ប្រៀបធៀប thumbprint ដែលបោះពុម្ពដោយអ្នកផ្តល់អត្តសញ្ញាណជាមួយកូនសោក្នុងសេវារបស់អ្នក។",
  ),
  options: [textarea("key", { required: true }), select("hash", ["SHA-256", "SHA-384", "SHA-512"], "SHA-256")],
  run: form(async (o) => {
    const k = selectKey(parseKeys(o.str("key", null, true) ?? ""), undefined);
    const hash = o.choice("hash", ["SHA-256", "SHA-384", "SHA-512"] as const, "SHA-256");
    const pub = publicJwk(k.jwk) ?? k.jwk;
    const out: Record<string, unknown> = { keyType: k.jwk.kty, hash, thumbprint: await thumbprint(pub, hash) };
    if (k.jwk.kty !== "oct") {
      const d = new Uint8Array(await crypto.subtle.digest("SHA-256", jwkToSpki(pub)));
      out.spkiSha256Hex = toHex(d).replace(/(..)(?!$)/g, "$1:");
      out.spkiSha256Base64 = toB64(d);
    } else out.note = "An HMAC secret has no public form; the thumbprint above is of the secret itself, so treat it as sensitive.";
    return out;
  }),
  samples: [{ key: JSON.stringify(FX_KEYS.rsa.publicJwk) }, { key: FX_KEYS.p256.publicPem, hash: "SHA-512" }],
  related: "jwk-thumbprint-generator",
  verifyCommand: "openssl pkey -pubin -in public.pem -outform DER | openssl dgst -sha256",
  verifyLabel: P("Check the SPKI fingerprint with OpenSSL", "ពិនិត្យ fingerprint SPKI ដោយ OpenSSL"),
});

// ------------------------------------------------------------------------------------------ analyzers
const keyStrength = otool({
  nameKh: "កម្មវិធីវិភាគកម្លាំងកូនសោ JWT",
  family: "keys",
  overview: P(
    "Rates a key's type and size against current guidance and lists the algorithms it can serve.",
    "វាយតម្លៃប្រភេទ និងទំហំកូនសោតាមការណែនាំបច្ចុប្បន្ន ហើយរាយក្បួនដោះស្រាយដែលវាអាចបម្រើ។",
  ),
  purpose: P(
    "RSA below 2048 bits and short HMAC secrets are the weaknesses attackers hit first; this finds them.",
    "RSA តិចជាង 2048 ប៊ីត និងសម្ងាត់ HMAC ខ្លី គឺជាចំណុចខ្សោយដែលអ្នកវាយប្រហារវាយមុន; ឧបករណ៍នេះរកឃើញវា។",
  ),
  whenToUse: P(
    "Use it in a security review of the keys your issuer or verifier loads.",
    "ប្រើក្នុងការត្រួតពិនិត្យសុវត្ថិភាពនៃកូនសោដែលអ្នកចេញ ឬអ្នកផ្ទៀងផ្ទាត់ផ្ទុក។",
  ),
  useCase: P("Confirm a legacy 1024-bit RSA key must be replaced.", "បញ្ជាក់ថាកូនសោ RSA 1024 ប៊ីតបុរាណត្រូវតែជំនួស។"),
  options: [textarea("key", { required: true })],
  run: form((o) => {
    const k = selectKey(parseKeys(o.str("key", null, true) ?? ""), undefined);
    const f = describeJwk(k.jwk);
    const algs = Object.keys(ALG_TABLE).filter((a) => !keyProblem(a, k.jwk, "verify"));
    const advice: string[] = [];
    if (f.strength === "weak") advice.push("Replace this key: it is below the minimum accepted by RFC 7518.");
    if (k.jwk.kty === "RSA" && (f.bits ?? 0) < 3072)
      advice.push("2048-bit RSA is acceptable today; plan 3072 bits or an EC/EdDSA key for long-lived deployments.");
    if (k.jwk.kty === "oct") advice.push("Shared secrets must stay on servers; use asymmetric keys when other parties verify.");
    if (k.jwk.kty === "EC" && k.jwk.crv === "secp256k1")
      advice.push("secp256k1 is common in blockchains but less supported by JWT libraries than P-256.");
    return {
      keySource: k.source,
      type: f.type,
      bits: f.bits,
      strength: f.strength,
      note: f.note,
      hasPrivatePart: typeof k.jwk.d === "string" || k.jwk.kty === "oct",
      algorithms: algs,
      advice,
    };
  }),
  samples: [
    { key: JSON.stringify(FX_KEYS.rsa.publicJwk) },
    { key: JSON.stringify({ kty: "oct", k: b64uEncode(utf8("short-secret-16by")) }) },
  ],
  related: "jwt-secret-strength-analyzer",
  limits: P(
    "Judges size and type only; it cannot know whether a key was generated with a good random source.",
    "វិនិច្ឆ័យតែទំហំ និងប្រភេទ; វាមិនអាចដឹងថាកូនសោត្រូវបានបង្កើតដោយប្រភពចៃដន្យល្អឬអត់ទេ។",
  ),
});

const COMMON = new Set([
  "secret",
  "password",
  "123456",
  "changeme",
  "jwtsecret",
  "mysecret",
  "supersecret",
  "admin",
  "letmein",
  "qwerty",
  "your-256-bit-secret",
  "secretkey",
  "test",
  "default",
  "token",
]);
const secretStrength = otool({
  nameKh: "កម្មវិធីវិភាគកម្លាំងសម្ងាត់ JWT",
  family: "keys",
  overview: P(
    "Estimates how strong an HMAC secret is: length against the algorithm, character variety, entropy and known weak values.",
    "ប៉ាន់ស្មានភាពរឹងមាំនៃសម្ងាត់ HMAC៖ ប្រវែងធៀបនឹងក្បួន ភាពចម្រុះតួអក្សរ entropy និងតម្លៃខ្សោយដែលស្គាល់។",
  ),
  purpose: P(
    "Weak HS256 secrets can be guessed offline from any captured token. The secret is analysed locally and never shown again.",
    "សម្ងាត់ HS256 ខ្សោយអាចទាយបានក្រៅបណ្តាញពី token ណាមួយដែលចាប់បាន។ សម្ងាត់ត្រូវបានវិភាគក្នុងស្រុក ហើយមិនបង្ហាញម្តងទៀតទេ។",
  ),
  whenToUse: P("Use it to audit the secret in a config before go-live.", "ប្រើដើម្បីត្រួតពិនិត្យសម្ងាត់ក្នុងការកំណត់ មុនចាប់ផ្តើមប្រើពិត។"),
  useCase: P("Check that a 20-character team secret is too short for HS512.", "ពិនិត្យថាសម្ងាត់ក្រុម 20 តួអក្សរខ្លីពេកសម្រាប់ HS512។"),
  options: [
    secretBox("secret", { required: true }),
    select("secretEncoding", ["utf8", "base64url", "base64", "hex"], "utf8"),
    select("algorithm", ["HS256", "HS384", "HS512"], "HS256"),
  ],
  run: form((o) => {
    const s = o.str("secret", null, true) ?? "";
    const enc = o.choice("secretEncoding", ["utf8", "base64url", "base64", "hex"] as const, "utf8");
    const alg = o.choice("algorithm", ["HS256", "HS384", "HS512"] as const, "HS256");
    const bytes = enc === "utf8" ? utf8(s) : enc === "hex" ? fromHex(s) : b64Any(s);
    if (!bytes || bytes.length === 0) return failErr("badKey", { reason: `the secret is not valid ${enc}` });
    const need = HASH_BYTES[alg];
    const pool = (/[a-z]/.test(s) ? 26 : 0) + (/[A-Z]/.test(s) ? 26 : 0) + (/\d/.test(s) ? 10 : 0) + (/[^A-Za-z0-9]/.test(s) ? 33 : 0);
    const shannon = enc === "utf8" ? entropyPerChar(s) : bytes.length ? Math.log2(new Set(bytes).size || 1) : 0;
    const estimated = enc === "utf8" ? Math.min(Math.log2(Math.max(pool, 2)) * s.length, shannon * s.length * 1.5) : bytes.length * 8;
    const problems: string[] = [];
    if (bytes.length < need) problems.push(`${alg} needs at least ${need} bytes (RFC 7518 3.2); this is ${bytes.length}.`);
    if (COMMON.has(s.toLowerCase()))
      problems.push("This is a well-known default or example secret: it will be in every attacker's wordlist.");
    if (/^(.)\1+$/.test(s) || new Set(bytes).size < Math.min(8, bytes.length))
      problems.push("Very few distinct characters: the secret looks repetitive.");
    if (enc === "utf8" && /^[a-z]+$/i.test(s) && s.length < 40)
      problems.push("Only letters: a passphrase-like secret is guessable; use random bytes instead.");
    if (enc === "utf8" && pool > 0 && estimated < 128)
      problems.push(`Estimated strength about ${Math.round(estimated)} bits, below the 128 bits a strong secret should have.`);
    const verdict = problems.length === 0 ? "strong" : bytes.length < need || COMMON.has(s.toLowerCase()) ? "weak" : "acceptable";
    return {
      verdict,
      algorithm: alg,
      bytes: bytes.length,
      requiredBytes: need,
      estimatedBits: Math.round(estimated),
      shannonBitsPerChar: Number(shannon.toFixed(2)),
      characterClasses: pool,
      problems,
      advice: "Generate a random secret with the JWT secret generator instead of choosing one by hand.",
      secretShown: false,
    };
  }),
  samples: [
    { secret: "secret", algorithm: "HS256" },
    { secret: FX_HS_SECRET, algorithm: "HS512" },
  ],
  related: "jwt-secret-generator",
  limits: P(
    "A statistical estimate: it cannot know if a secret was copied from a leaked list beyond a few well-known values.",
    "ជាការប៉ាន់ស្មានស្ថិតិ៖ វាមិនអាចដឹងថាសម្ងាត់ត្រូវបានចម្លងពីបញ្ជីលេចធ្លាយលើសពីតម្លៃល្បីៗមួយចំនួនទេ។",
  ),
});

const compatibility = otool({
  nameKh: "កម្មវិធីពិនិត្យភាពឆបគ្នាកូនសោចុះហត្ថលេខា JWT",
  family: "keys",
  overview: P(
    "Shows which JWS algorithms a key can sign and verify with, and why the others do not fit.",
    "បង្ហាញក្បួនដោះស្រាយ JWS ណាដែលកូនសោអាចចុះហត្ថលេខា និងផ្ទៀងផ្ទាត់ និងមូលហេតុដែលផ្សេងទៀតមិនសម។",
  ),
  purpose: P(
    "Answers 'why does my library reject this key for ES256?' with the exact mismatch (type, curve, size, missing private part).",
    "ឆ្លើយសំណួរ 'ហេតុអ្វីបណ្ណាល័យបដិសេធកូនសោនេះសម្រាប់ ES256?' ដោយភាពមិនត្រូវគ្នាពិតប្រាកដ។",
  ),
  whenToUse: P(
    "Use it when configuring a signer or verifier and the key and alg must agree.",
    "ប្រើពេលកំណត់អ្នកចុះហត្ថលេខា ឬអ្នកផ្ទៀងផ្ទាត់ ហើយកូនសោ និង alg ត្រូវស្របគ្នា។",
  ),
  useCase: P("Find out that a P-384 key can only serve ES384.", "រកឃើញថាកូនសោ P-384 អាចបម្រើបានតែ ES384។"),
  options: [textarea("key", { required: true }), select("algorithm", ["", ...ALG_VALUES], "")],
  run: form((o) => {
    const k = selectKey(parseKeys(o.str("key", null, true) ?? ""), undefined);
    const only = o.str("algorithm", "") ?? "";
    const rows = Object.keys(ALG_TABLE)
      .filter((a) => !only || a === only)
      .map((a) => ({
        algorithm: a,
        canVerify: !keyProblem(a, k.jwk, "verify"),
        canSign: !keyProblem(a, k.jwk, "sign"),
        problem: keyProblem(a, k.jwk, "sign") ?? keyProblem(a, k.jwk, "verify"),
      }));
    return {
      keyType: k.jwk.kty,
      curve: k.jwk.crv ?? null,
      hasPrivatePart: typeof k.jwk.d === "string" || k.jwk.kty === "oct",
      signWith: rows.filter((r) => r.canSign).map((r) => r.algorithm),
      verifyWith: rows.filter((r) => r.canVerify).map((r) => r.algorithm),
      details: rows,
    };
  }),
  samples: [{ key: JSON.stringify(FX_KEYS.p384.publicJwk) }, { key: FX_KEYS.rsa.privatePem, algorithm: "PS256" }],
  related: "jwt-algorithm-compatibility-checker",
});

const matcher = otool({
  nameKh: "កម្មវិធីផ្គូផ្គងកូនសោសាធារណៈ និងឯកជន JWT",
  family: "keys",
  overview: P(
    "Checks that a public key really belongs to a private key by deriving the public half and comparing.",
    "ពិនិត្យថាកូនសោសាធារណៈពិតជាជារបស់កូនសោឯកជន ដោយបង្កើតពាក់កណ្តាលសាធារណៈហើយប្រៀបធៀប។",
  ),
  purpose: P(
    "A mismatched pair is a classic cause of 'invalid signature' right after a key rotation.",
    "គូមិនត្រូវគ្នាគឺជាមូលហេតុបុរាណនៃ 'invalid signature' ភ្លាមៗក្រោយការប្តូរកូនសោ។",
  ),
  whenToUse: P(
    "Use it before deploying a new private key and publishing its public key.",
    "ប្រើមុនដាក់ពង្រាយកូនសោឯកជនថ្មី និងផ្សព្វផ្សាយកូនសោសាធារណៈរបស់វា។",
  ),
  useCase: P(
    "Confirm that the PEM in the vault matches the JWKS entry served to clients.",
    "បញ្ជាក់ថា PEM ក្នុងឃ្លាំងត្រូវនឹងធាតុ JWKS ដែលបម្រើដល់ client។",
  ),
  options: [textarea("key", { required: true }), textarea("publicKey", { required: true })],
  run: form(async (o) => {
    const priv = selectKey(parseKeys(o.str("key", null, true) ?? ""), undefined).jwk;
    const pubIn = selectKey(parseKeys(o.str("publicKey", null, true) ?? ""), undefined).jwk;
    if (priv.kty === "oct" || pubIn.kty === "oct") return failErr("badKey", { reason: "HMAC secrets have no key pair" });
    if (typeof priv.d !== "string") return failErr("badKey", { reason: "the first key has no private part (swapped inputs?)" });
    const derived = publicJwk(priv)!;
    const other = publicJwk(pubIn)!;
    const [a, b] = [await thumbprint(derived), await thumbprint(other)];
    return {
      match: a === b,
      privateKeyType: priv.kty,
      publicKeyType: pubIn.kty,
      derivedThumbprint: a,
      givenThumbprint: b,
      explanation:
        a === b
          ? "The public key is the one derived from the private key."
          : priv.kty !== pubIn.kty
            ? "Different key types."
            : "Same type but different key material: the public key does not belong to this private key.",
    };
  }),
  samples: [
    { key: FX_KEYS.p256.privatePem, publicKey: FX_KEYS.p256.publicPem },
    { key: JSON.stringify(FX_KEYS.ed25519.privateJwk), publicKey: JSON.stringify(FX_KEYS.ed448.publicJwk) },
  ],
  related: "jwk-key-comparison",
  verifyCommand: "diff <(openssl pkey -in private.pem -pubout) public.pem",
  verifyLabel: P("Compare with OpenSSL", "ប្រៀបធៀបដោយ OpenSSL"),
});

export const keyTools: Record<string, JwtTool> = {
  "jwt-secret-generator": jwtSecretGenerator,
  "hmac-secret-generator": hmacSecretGenerator,
  "rsa-key-pair-generator": rsaPair,
  "ecc-key-pair-generator": eccPair,
  "ed25519-key-pair-generator": ed25519Pair,
  "ed448-key-pair-generator": ed448Pair,
  "jwt-signing-key-generator": signingKeyGenerator,
  "jwt-verification-key-generator": verificationKeyGenerator,
  "jwt-key-fingerprint-generator": fingerprint,
  "jwt-public-key-extractor": publicKeyExtractor,
  "jwt-key-strength-analyzer": keyStrength,
  "jwt-secret-strength-analyzer": secretStrength,
  "jwt-signing-key-compatibility-checker": compatibility,
  "jwt-public-and-private-key-matcher": matcher,
};
