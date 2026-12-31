/* Signing algorithm tools: one generator/validator per algorithm (shared factory), the comparison table and the compatibility checker. */
import type { Opts } from "../../shared/opts";
import { checkClaims, nowSeconds, parseDuration, verdictOf } from "../core/claims";
import { failErr, type Pair } from "../core/errors";
import { FX_HS_SECRET, FX_JWKS, FX_KEYS, FX_NOW, FX_PAYLOAD, FX_TOKENS } from "../core/fixtures";
import { isObject, parseCompact, parseJson, signCompact, verifyCompact, type JsonObject } from "../core/jwt";
import { describeJwk, parseKeys, publicJwk, selectKey, type Jwk } from "../core/keys";
import { ALG_TABLE, SIGNING_ALGS, algInfo, keyProblem, type AlgInfo } from "../core/sign";
import { bool, form, jsonOut, num, secretBox, select, text, textarea, type JwtOption, type JwtTool } from "../core/spec";
import { decodeOnly } from "../core/spec";

interface Facts {
  deterministic: boolean;
  speed: "very fast" | "fast" | "medium" | "slow";
  keyHint: string;
  support: string;
  recommendation: Pair;
}
const FACTS: Record<string, Facts> = {
  HS256: {
    deterministic: true,
    speed: "very fast",
    keyHint: "shared secret of at least 32 random bytes",
    support: "WebCrypto, every JWT library",
    recommendation: [
      "Fine when one party both issues and verifies; never share the secret with untrusted verifiers.",
      "សមស្របពេលភាគីតែមួយទាំងចេញ និងផ្ទៀងផ្ទាត់។ កុំចែករំលែកសម្ងាត់ជាមួយអ្នកផ្ទៀងផ្ទាត់ដែលមិនទុកចិត្ត។",
    ],
  },
  HS384: {
    deterministic: true,
    speed: "very fast",
    keyHint: "shared secret of at least 48 random bytes",
    support: "WebCrypto, every JWT library",
    recommendation: ["Same trust model as HS256 with a longer key and tag.", "ម៉ូដែលទុកចិត្តដូច HS256 ប៉ុន្តែមានកូនសោ និង tag វែងជាង។"],
  },
  HS512: {
    deterministic: true,
    speed: "very fast",
    keyHint: "shared secret of at least 64 random bytes",
    support: "WebCrypto, every JWT library",
    recommendation: ["Same trust model as HS256; use a 64-byte random secret.", "ម៉ូដែលទុកចិត្តដូច HS256 ប្រើសម្ងាត់ចៃដន្យ 64 បៃ។"],
  },
  RS256: {
    deterministic: true,
    speed: "medium",
    keyHint: "RSA 2048 bits or more",
    support: "WebCrypto, universal",
    recommendation: [
      "The most interoperable public-key choice; signing is slower than EC.",
      "ជម្រើសកូនសោសាធារណៈដែលដំណើរការជាមួយគ្នាបានច្រើនបំផុត ប៉ុន្តែចុះហត្ថលេខាយឺតជាង EC។",
    ],
  },
  RS384: {
    deterministic: true,
    speed: "medium",
    keyHint: "RSA 2048 bits or more",
    support: "WebCrypto, widely supported",
    recommendation: ["Rarely needed; prefer RS256 or PS256 for RSA.", "កម្របាច់ត្រូវការ ចូលចិត្ត RS256 ឬ PS256 សម្រាប់ RSA។"],
  },
  RS512: {
    deterministic: true,
    speed: "medium",
    keyHint: "RSA 2048 bits or more",
    support: "WebCrypto, widely supported",
    recommendation: ["Rarely needed; prefer RS256 or PS256 for RSA.", "កម្របាច់ត្រូវការ ចូលចិត្ត RS256 ឬ PS256 សម្រាប់ RSA។"],
  },
  PS256: {
    deterministic: false,
    speed: "medium",
    keyHint: "RSA 2048 bits or more",
    support: "WebCrypto, most modern libraries",
    recommendation: [
      "Preferred RSA scheme: PSS has a security proof; support is slightly less universal than RS256.",
      "គម្រោង RSA ដែលគួរចូលចិត្ត៖ PSS មានភស្តុតាងសុវត្ថិភាព ប៉ុន្តែការគាំទ្រតិចជាង RS256 បន្តិច។",
    ],
  },
  PS384: {
    deterministic: false,
    speed: "medium",
    keyHint: "RSA 2048 bits or more",
    support: "WebCrypto, most modern libraries",
    recommendation: ["RSA-PSS with SHA-384; use when policy asks for it.", "RSA-PSS ជាមួយ SHA-384 ប្រើពេលគោលនយោបាយតម្រូវ។"],
  },
  PS512: {
    deterministic: false,
    speed: "medium",
    keyHint: "RSA 2048 bits or more",
    support: "WebCrypto, most modern libraries",
    recommendation: ["RSA-PSS with SHA-512; use when policy asks for it.", "RSA-PSS ជាមួយ SHA-512 ប្រើពេលគោលនយោបាយតម្រូវ។"],
  },
  ES256: {
    deterministic: false,
    speed: "fast",
    keyHint: "EC P-256 key",
    support: "WebCrypto, universal",
    recommendation: [
      "Small tokens and fast signing; a good default for public-key JWTs.",
      "token តូច និងចុះហត្ថលេខាលឿន ជាជម្រើសលំនាំដើមល្អសម្រាប់ JWT កូនសោសាធារណៈ។",
    ],
  },
  ES384: {
    deterministic: false,
    speed: "fast",
    keyHint: "EC P-384 key",
    support: "WebCrypto, common",
    recommendation: ["Higher security margin than ES256 for larger tokens.", "កម្រិតសុវត្ថិភាពខ្ពស់ជាង ES256 ជាមួយ token ធំជាង។"],
  },
  ES512: {
    deterministic: false,
    speed: "fast",
    keyHint: "EC P-521 key (not 512 bits)",
    support: "WebCrypto, common",
    recommendation: [
      "Uses curve P-521 with SHA-512; the 66-byte coordinates trip up some libraries.",
      "ប្រើខ្សែកោង P-521 ជាមួយ SHA-512 កូអរដោនេ 66 បៃ ធ្វើឱ្យបណ្ណាល័យខ្លះមានបញ្ហា។",
    ],
  },
  ES256K: {
    deterministic: true,
    speed: "fast",
    keyHint: "EC secp256k1 key",
    support: "No WebCrypto; this tool uses @noble/curves; libraries vary",
    recommendation: [
      "Only for blockchain and DID ecosystems; otherwise prefer ES256.",
      "សម្រាប់តែប្រព័ន្ធ blockchain និង DID ប៉ុណ្ណោះ ប្រសិនបើមិនដូច្នេះ ចូលចិត្ត ES256។",
    ],
  },
  EdDSA: {
    deterministic: true,
    speed: "very fast",
    keyHint: "Ed25519 (or Ed448) key",
    support: "Modern libraries; WebCrypto Ed25519 is recent; this tool uses @noble/curves",
    recommendation: [
      "Fast, deterministic and misuse-resistant; check that every verifier supports it.",
      "លឿន កំណត់ និងពិបាកប្រើខុស សូមពិនិត្យថាអ្នកផ្ទៀងផ្ទាត់ទាំងអស់គាំទ្រ។",
    ],
  },
};

const LIBS: Record<string, string> = {
  jose: "jose (JS)",
  jsonwebtoken: "jsonwebtoken (Node)",
  pyjwt: "PyJWT (Python)",
  nimbus: "Nimbus JOSE+JWT (Java)",
  jjwt: "jjwt (Java)",
  golang: "golang-jwt (Go)",
  jwtrs: "jsonwebtoken (Rust)",
  dotnet: "System.IdentityModel.Tokens.Jwt (.NET)",
};
/** Which common libraries support an algorithm (documented support, not tested here). */
function libSupport(alg: string): string[] {
  const all = [LIBS.jose, LIBS.pyjwt, LIBS.nimbus, LIBS.golang, LIBS.dotnet];
  if (alg === "ES256K")
    return [LIBS.jose + " (needs a Node build with secp256k1)", LIBS.nimbus + " (with BouncyCastle)", LIBS.pyjwt + " (cryptography)"];
  if (alg === "EdDSA")
    return [LIBS.jose, LIBS.pyjwt + " (cryptography)", LIBS.nimbus + " (Tink/Ed25519)", LIBS.golang, LIBS.dotnet + " (limited)"];
  if (alg.startsWith("PS")) return all;
  return [...all, LIBS.jsonwebtoken, LIBS.jjwt];
}

export function algFacts(alg: string, jwk?: Jwk): Record<string, unknown> {
  const a: AlgInfo = algInfo(alg);
  const f = FACTS[alg];
  const rsaBytes = jwk && jwk.kty === "RSA" ? Math.ceil((describeJwk(jwk).bits ?? 0) / 8) : null;
  return {
    algorithm: alg,
    family: a.family,
    hash: a.hash ?? "built into the curve (SHA-512 for Ed25519, SHAKE256 for Ed448)",
    keyType: a.kty,
    ...(a.crv ? { curve: alg === "EdDSA" ? "Ed25519 or Ed448" : a.crv } : {}),
    keyAdvice: f.keyHint,
    signatureBytes: a.sigBytes ?? (alg === "EdDSA" ? "64 (Ed25519) or 114 (Ed448)" : (rsaBytes ?? "equals the RSA modulus size in bytes")),
    signing: f.deterministic
      ? "deterministic: the same input and key give the same signature"
      : "randomized: every signature differs, both are valid",
    ...(a.family === "PS" ? { saltLength: `${HASH_LEN[a.hash!]} bytes (equal to the hash length, RFC 7518 3.5)` } : {}),
    rfc: a.rfc,
    speed: f.speed,
  };
}
const HASH_LEN: Record<string, number> = { "SHA-256": 32, "SHA-384": 48, "SHA-512": 64 };

// ------------------------------------------------------------------------------------ per-algorithm generator / validator
const jsonObj = (raw: string | null, what: string): JsonObject => {
  if (!raw || !raw.trim()) return {};
  const v = parseJson(raw, what);
  if (!isObject(v)) return failErr("notObject", { what });
  return v;
};

function keyOptions(alg: string): JwtOption[] {
  return alg.startsWith("HS")
    ? [secretBox("secret", {}), select("secretEncoding", ["utf8", "base64url", "base64", "hex"], "utf8")]
    : [
        textarea("key", {
          help: [
            "Generate: the PRIVATE key as JWK or PKCS#8 PEM. Validate: the PUBLIC key as JWK, JWKS, PEM or certificate. Use throwaway keys only; keys never leave your browser.",
            "បង្កើត៖ កូនសោឯកជនជា JWK ឬ PKCS#8 PEM។ ផ្ទៀងផ្ទាត់៖ កូនសោសាធារណៈជា JWK, JWKS, PEM ឬវិញ្ញាបនបត្រ។ ប្រើតែកូនសោសាកល្បង កូនសោមិនចាកចេញពីកម្មវិធីរុករកទេ។",
          ],
        }),
      ];
}

const modeOpt = select("mode", ["generate", "validate"], "generate", {
  label: ["Mode", "របៀប"],
  help: [
    "generate signs a new token; validate verifies an existing one.",
    "generate ចុះហត្ថលេខា token ថ្មី។ validate ផ្ទៀងផ្ទាត់ token ដែលមានស្រាប់។",
  ],
});

function algorithmOptions(alg: string): JwtOption[] {
  return [
    modeOpt,
    textarea("token", { help: ["Validate mode: the compact JWT to verify.", "របៀបផ្ទៀងផ្ទាត់៖ JWT ទម្រង់ចង្អៀតដែលត្រូវផ្ទៀងផ្ទាត់។"] }),
    textarea("payload", { help: ["Generate mode: the claims as a JSON object.", "របៀបបង្កើត៖ claims ជា JSON object។"] }),
    textarea("header", {
      help: [
        "Generate mode: extra header members as JSON (alg is fixed to " + alg + ").",
        `របៀបបង្កើត៖ សមាជិក header បន្ថែមជា JSON (alg ត្រូវបានកំណត់ទៅ ${alg})។`,
      ],
    }),
    ...keyOptions(alg),
    text("kid", "", {}),
    text("expiresIn", "", {}),
    text("now", "", {}),
    num("clockSkew", 60, 0, 86400),
    bool("requireExp", true, {
      label: ["Require exp when validating", "តម្រូវ exp ពេលផ្ទៀងផ្ទាត់"],
      help: ["Fail validation when the token has no exp claim.", "ធ្វើឱ្យការផ្ទៀងផ្ទាត់បរាជ័យពេល token គ្មាន claim exp។"],
    }),
  ];
}

function readKey(alg: string, o: Opts, purpose: "sign" | "verify", kidHint?: string) {
  const isHs = alg.startsWith("HS");
  const raw = isHs ? o.str("secret", null) : o.str("key", null);
  if (!raw) return failErr("noKey");
  const keys = parseKeys(raw, {
    secretEncoding: isHs ? o.choice("secretEncoding", ["utf8", "base64url", "base64", "hex"] as const, "utf8") : undefined,
  });
  const kid = o.str("kid", "") || kidHint || undefined;
  const k = selectKey(keys, kid);
  const problem = keyProblem(alg, k.jwk, purpose);
  return { parsed: k, problem, raw };
}

async function generate(alg: string, o: Opts) {
  const { parsed, problem } = readKey(alg, o, "sign");
  if (problem) failErr("badKey", { reason: problem });
  const payload = jsonObj(o.str("payload", null), "The payload");
  if (!Object.keys(payload).length && !o.str("payload", null)) failErr("empty");
  const now = nowSeconds(o.str("now", ""));
  const exp = o.str("expiresIn", "");
  if (exp) {
    if (!("iat" in payload)) payload.iat = now;
    if (!("exp" in payload)) payload.exp = now + parseDuration(exp, "expiresIn");
  }
  const extra = jsonObj(o.str("header", null), "The header");
  if ("alg" in extra && extra.alg !== alg) failErr("badOption", { name: "header", reason: `alg is fixed to ${alg} by this tool` });
  const kid = o.str("kid", "") || (typeof parsed.jwk.kid === "string" ? parsed.jwk.kid : undefined);
  const header: JsonObject = { alg, typ: "JWT", ...extra, ...(kid ? { kid } : {}) };
  header.alg = alg;
  const token = await signCompact(header, payload, parsed.jwk);
  // sign-then-verify with the matching verification key proves the pair works
  const verifyKey = alg.startsWith("HS") ? parsed.jwk : publicJwk(parsed.jwk)!;
  const check = await verifyCompact(parseCompact(token), { keyText: JSON.stringify(verifyKey), allowed: [alg] });
  const info = describeJwk(parsed.jwk);
  const warnings: string[] = [];
  if (alg.startsWith("HS") && info.bits !== null && info.bits < (algInfo(alg).sigBytes ?? 32) * 8)
    warnings.push(`The secret is ${info.bits} bits; RFC 7518 3.2 requires at least ${(algInfo(alg).sigBytes ?? 32) * 8} bits for ${alg}.`);
  if (!payload.exp) warnings.push("The payload has no exp claim: the token never expires.");
  if (typeof header.jwk === "object" || "jku" in header || "x5u" in header)
    warnings.push("The header embeds or points to a key (jwk, jku, x5u): verifiers must never trust it.");
  return {
    mode: "generate",
    token,
    header,
    payload,
    selfVerification: { performed: true, signatureValid: check.verified },
    key: { type: info.type, bits: info.bits, strength: info.strength, note: info.note, source: parsed.source },
    algorithm: algFacts(alg, parsed.jwk),
    warnings,
  };
}

async function validate(alg: string, o: Opts) {
  const token = o.str("token", null, true) as string;
  const t = parseCompact(token);
  const { parsed, problem } = readKey(alg, o, "verify", typeof t.header.kid === "string" ? t.header.kid : undefined);
  const now = nowSeconds(o.str("now", ""));
  const kid = o.str("kid", "") || undefined;
  const r = await verifyCompact(t, {
    keyText: o.str(alg.startsWith("HS") ? "secret" : "key", "") as string,
    allowed: [alg],
    kid,
    keyRead: {
      secretEncoding: alg.startsWith("HS")
        ? o.choice("secretEncoding", ["utf8", "base64url", "base64", "hex"] as const, "utf8")
        : undefined,
    },
  });
  const claimChecks = r.verified
    ? checkClaims(t.payload, { now, skew: o.int("clockSkew", 60, 0, 86400), requireExp: o.bool("requireExp", true) })
    : [];
  const v = verdictOf(claimChecks);
  const warnings: string[] = [];
  if (problem) warnings.push(problem);
  if (alg.startsWith("HS")) {
    const bits = describeJwk(parsed.jwk).bits ?? 0;
    if (bits < (algInfo(alg).sigBytes ?? 32) * 8)
      warnings.push(`The secret is ${bits} bits; RFC 7518 3.2 requires at least ${(algInfo(alg).sigBytes ?? 32) * 8} bits for ${alg}.`);
  }
  const signatureValid = r.verified;
  return {
    mode: "validate",
    verification: {
      performed: true,
      algorithmExpected: alg,
      algorithmInHeader: r.alg,
      signatureValid,
      ...(r.reason ? { reason: r.reason } : {}),
      keySource: r.keySource,
    },
    valid: signatureValid && v.fail === 0,
    findings: r.findings,
    claims: signatureValid
      ? { checkedAt: now, verdict: v.verdict, checks: claimChecks }
      : { skipped: "claims are only trusted after the signature verifies" },
    header: t.header,
    ...(signatureValid
      ? { payload: t.payload ?? t.payloadText }
      : { payload: "withheld: the signature did not verify, so these claims cannot be trusted" }),
    algorithm: algFacts(alg, parsed.jwk),
    warnings,
  };
}

const NOW_S = String(FX_NOW + 600);
const KEY_OF: Record<string, keyof typeof FX_KEYS | "hs"> = {
  HS256: "hs",
  HS384: "hs",
  HS512: "hs",
  RS256: "rsa",
  RS384: "rsa",
  RS512: "rsa",
  PS256: "rsa",
  PS384: "rsa",
  PS512: "rsa",
  ES256: "p256",
  ES384: "p384",
  ES512: "p521",
  ES256K: "k1",
  EdDSA: "ed25519",
};
function sampleFor(alg: string): [Record<string, string | number | boolean>, Record<string, string | number | boolean>] {
  const k = KEY_OF[alg];
  const hs = k === "hs";
  const priv = hs ? FX_HS_SECRET : JSON.stringify((FX_KEYS as Record<string, { privateJwk: unknown }>)[k].privateJwk);
  const pub = hs ? FX_HS_SECRET : JSON.stringify((FX_KEYS as Record<string, { publicJwk: unknown }>)[k].publicJwk);
  const keyName = hs ? "secret" : "key";
  return [
    { mode: "generate", payload: JSON.stringify(FX_PAYLOAD), [keyName]: priv, now: NOW_S },
    { mode: "validate", token: FX_TOKENS[alg as keyof typeof FX_TOKENS], [keyName]: pub, now: NOW_S },
  ];
}

function algTool(alg: string, kh: string, overview: Pair, extraLimits?: Pair): JwtTool {
  const f = FACTS[alg];
  const random = !f.deterministic;
  return {
    nameKh: kh,
    family: "algorithm",
    overview,
    purpose: [
      `Create and check ${alg} signed JWTs with algorithm-specific key checks, and see the facts of ${alg} next to the result.`,
      `បង្កើត និងពិនិត្យ JWT ដែលចុះហត្ថលេខាដោយ ${alg} ជាមួយការត្រួតពិនិត្យកូនសោតាមក្បួនដោះស្រាយ និងបង្ហាញព័ត៌មាន ${alg} ក្បែរលទ្ធផល។`,
    ],
    whenToUse: [
      `Use it when a service must issue or accept ${alg} tokens and you want to test keys, signatures and claims safely.`,
      `ប្រើពេលសេវាកម្មត្រូវចេញ ឬទទួលយក token ${alg} ហើយអ្នកចង់សាកល្បងកូនសោ ហត្ថលេខា និង claims ដោយសុវត្ថិភាព។`,
    ],
    useCase: [
      `Reproduce a failing ${alg} login: paste the token and the verification key, then read exactly which check failed.`,
      `ស្រង់បញ្ហាចូលប្រព័ន្ធ ${alg}៖ បិទភ្ជាប់ token និងកូនសោផ្ទៀងផ្ទាត់ រួចអានថាការត្រួតពិនិត្យណាបរាជ័យ។`,
    ],
    options: algorithmOptions(alg),
    run: form(async (o) => {
      const mode = o.choice("mode", ["generate", "validate"] as const, "generate");
      return jsonOut(mode === "generate" ? await generate(alg, o) : await validate(alg, o), `jwt-${alg.toLowerCase()}.json`);
    }),
    samples: sampleFor(alg),
    random,
    related: alg === "EdDSA" ? "jwt-signing-algorithm-comparison" : "jwt-algorithm-compatibility-checker",
    limits: extraLimits ?? [
      `Validation never reads the algorithm from the token: only ${alg} is accepted. Keys and tokens are processed in your browser and are not stored.`,
      `ការផ្ទៀងផ្ទាត់មិនអានក្បួនដោះស្រាយពី token ទេ៖ ទទួលយកតែ ${alg} ប៉ុណ្ណោះ។ កូនសោ និង token ដំណើរការក្នុងកម្មវិធីរុករក ហើយមិនត្រូវបានរក្សាទុកទេ។`,
    ],
    verifyCommand: alg.startsWith("HS")
      ? `printf '%s' "$TOKEN" | node -e "const[h,p,s]=require('fs').readFileSync(0,'utf8').trim().split('.');const c=require('crypto');console.log(c.createHmac('sha${alg.slice(2)}',process.env.SECRET).update(h+'.'+p).digest('base64url')===s)"`
      : `node -e "const c=require('crypto');const[h,p,s]=process.argv[1].split('.');console.log(c.verify(${alg === "EdDSA" ? "null" : `'sha${alg.slice(2, 5)}'`},Buffer.from(h+'.'+p),{key:c.createPublicKey(require('fs').readFileSync('public.pem')),dsaEncoding:'ieee-p1363'${alg.startsWith("PS") ? ",padding:c.constants.RSA_PKCS1_PSS_PADDING,saltLength:c.constants.RSA_PSS_SALTLEN_DIGEST" : ""}},Buffer.from(s,'base64url')))" "$TOKEN"`,
    verifyLabel: [`Verify the ${alg} signature independently with Node.js crypto`, `ផ្ទៀងផ្ទាត់ហត្ថលេខា ${alg} ដោយឯករាជ្យជាមួយ Node.js crypto`],
  };
}

const OV = (alg: string, en: string, kh: string): Pair => [
  `Generate and validate ${alg} JWTs: ${en}`,
  `បង្កើត និងផ្ទៀងផ្ទាត់ JWT ${alg}៖ ${kh}`,
];
const defs: [string, string, string, string, string][] = [
  [
    "HS256",
    "jwt-hs256-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT HS256",
    "HMAC with SHA-256 and a shared secret of at least 32 bytes.",
    "HMAC ជាមួយ SHA-256 និងសម្ងាត់ចែករំលែកយ៉ាងតិច 32 បៃ។",
  ],
  [
    "HS384",
    "jwt-hs384-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT HS384",
    "HMAC with SHA-384 and a shared secret of at least 48 bytes.",
    "HMAC ជាមួយ SHA-384 និងសម្ងាត់ចែករំលែកយ៉ាងតិច 48 បៃ។",
  ],
  [
    "HS512",
    "jwt-hs512-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT HS512",
    "HMAC with SHA-512 and a shared secret of at least 64 bytes.",
    "HMAC ជាមួយ SHA-512 និងសម្ងាត់ចែករំលែកយ៉ាងតិច 64 បៃ។",
  ],
  [
    "RS256",
    "jwt-rs256-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT RS256",
    "RSASSA-PKCS1-v1_5 with SHA-256 and an RSA key of 2048 bits or more.",
    "RSASSA-PKCS1-v1_5 ជាមួយ SHA-256 និងកូនសោ RSA 2048 ប៊ីត ឬច្រើនជាងនេះ។",
  ],
  [
    "RS384",
    "jwt-rs384-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT RS384",
    "RSASSA-PKCS1-v1_5 with SHA-384 and an RSA key of 2048 bits or more.",
    "RSASSA-PKCS1-v1_5 ជាមួយ SHA-384 និងកូនសោ RSA 2048 ប៊ីត ឬច្រើនជាងនេះ។",
  ],
  [
    "RS512",
    "jwt-rs512-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT RS512",
    "RSASSA-PKCS1-v1_5 with SHA-512 and an RSA key of 2048 bits or more.",
    "RSASSA-PKCS1-v1_5 ជាមួយ SHA-512 និងកូនសោ RSA 2048 ប៊ីត ឬច្រើនជាងនេះ។",
  ],
  [
    "PS256",
    "jwt-ps256-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT PS256",
    "RSASSA-PSS with SHA-256, MGF1 and a 32-byte salt.",
    "RSASSA-PSS ជាមួយ SHA-256, MGF1 និង salt 32 បៃ។",
  ],
  [
    "PS384",
    "jwt-ps384-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT PS384",
    "RSASSA-PSS with SHA-384, MGF1 and a 48-byte salt.",
    "RSASSA-PSS ជាមួយ SHA-384, MGF1 និង salt 48 បៃ។",
  ],
  [
    "PS512",
    "jwt-ps512-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT PS512",
    "RSASSA-PSS with SHA-512, MGF1 and a 64-byte salt.",
    "RSASSA-PSS ជាមួយ SHA-512, MGF1 និង salt 64 បៃ។",
  ],
  [
    "ES256",
    "jwt-es256-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT ES256",
    "ECDSA on curve P-256 with SHA-256 (64-byte raw r||s signature).",
    "ECDSA លើខ្សែកោង P-256 ជាមួយ SHA-256 (ហត្ថលេខា r||s ឆៅ 64 បៃ)។",
  ],
  [
    "ES384",
    "jwt-es384-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT ES384",
    "ECDSA on curve P-384 with SHA-384 (96-byte raw r||s signature).",
    "ECDSA លើខ្សែកោង P-384 ជាមួយ SHA-384 (ហត្ថលេខា r||s ឆៅ 96 បៃ)។",
  ],
  [
    "ES512",
    "jwt-es512-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT ES512",
    "ECDSA on curve P-521 with SHA-512 (132-byte raw r||s signature).",
    "ECDSA លើខ្សែកោង P-521 ជាមួយ SHA-512 (ហត្ថលេខា r||s ឆៅ 132 បៃ)។",
  ],
  [
    "ES256K",
    "jwt-es256k-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT ES256K",
    "ECDSA on curve secp256k1 with SHA-256 (RFC 8812), computed with @noble/curves.",
    "ECDSA លើខ្សែកោង secp256k1 ជាមួយ SHA-256 (RFC 8812) គណនាដោយ @noble/curves។",
  ],
  [
    "EdDSA",
    "jwt-eddsa-generator-validator",
    "កម្មវិធីបង្កើត/ផ្ទៀងផ្ទាត់ JWT EdDSA",
    "Ed25519 or Ed448 signatures (RFC 8037), computed with @noble/curves.",
    "ហត្ថលេខា Ed25519 ឬ Ed448 (RFC 8037) គណនាដោយ @noble/curves។",
  ],
];

const generated: Record<string, JwtTool> = {};
for (const [alg, slug, kh, en, khd] of defs) generated[slug] = algTool(alg, kh, OV(alg, en, khd));

// ------------------------------------------------------------------------------------ comparison
function compare(o: Opts) {
  const wanted = (o.str("algorithms", "") ?? "").split(/[\s,]+/).filter(Boolean);
  for (const w of wanted) if (!(w in ALG_TABLE)) failErr("badAlg", { alg: w.slice(0, 20) });
  const list = wanted.length ? wanted : SIGNING_ALGS;
  const rsaBits = o.int("rsaBits", 2048, 2048, 4096);
  const rows = list.map((alg) => {
    const a = ALG_TABLE[alg];
    const f = FACTS[alg];
    const keyBits =
      a.family === "HS"
        ? `${a.sigBytes! * 8}+ (secret)`
        : a.kty === "RSA"
          ? `${rsaBits}+`
          : a.crv === "P-521"
            ? 521
            : a.crv === "P-384"
              ? 384
              : a.family === "EdDSA"
                ? "255 (Ed25519) / 448 (Ed448)"
                : 256;
    return {
      algorithm: alg,
      family: a.family,
      hash: a.hash ?? "intrinsic",
      keyType: a.kty + (a.crv ? ` ${alg === "EdDSA" ? "Ed25519/Ed448" : a.crv}` : ""),
      keyBits,
      signatureBytes: a.sigBytes ?? (a.family === "EdDSA" ? "64 / 114" : Math.ceil(rsaBits / 8)),
      encodedSignatureChars: a.sigBytes
        ? Math.ceil((a.sigBytes * 4) / 3)
        : a.family === "EdDSA"
          ? "86 / 152"
          : Math.ceil(((rsaBits / 8) * 4) / 3),
      deterministic: f.deterministic,
      verifierNeeds: a.family === "HS" ? "the same secret (can also forge tokens)" : "only the public key",
      speedClass: f.speed,
      support: f.support,
      rfc: a.rfc,
      recommendation: f.recommendation[0],
    };
  });
  return jsonOut(
    {
      note: "Facts come from RFC 7518, RFC 8037 and RFC 8812. Speed classes are qualitative; use the benchmark tool to measure this browser.",
      rsaBitsForSizes: rsaBits,
      count: rows.length,
      algorithms: rows,
      guidance: [
        "Prefer ES256 or EdDSA for new public-key designs, PS256 when RSA is required, and RS256 for maximum interoperability.",
        "Use HS* only when issuer and verifier are the same trust domain; never publish an HMAC secret.",
        "Never accept alg none and always fix the allowed algorithm list on the verifier.",
      ],
    },
    "jwt-signing-algorithm-comparison.json",
  );
}

// ------------------------------------------------------------------------------------ compatibility checker
function checkCompat(o: Opts) {
  const raw = o.str("key", null, true) as string;
  const keys = parseKeys(raw, { secretEncoding: o.choice("secretEncoding", ["utf8", "base64url", "base64", "hex"] as const, "utf8") });
  const wanted = (o.str("algorithms", "") ?? "").split(/[\s,]+/).filter(Boolean);
  for (const w of wanted) if (!(w in ALG_TABLE)) failErr("badAlg", { alg: w.slice(0, 20) });
  const results = keys.map((k, i) => {
    const info = describeJwk(k.jwk);
    const priv = k.jwk.kty === "oct" || typeof k.jwk.d === "string";
    const table = (wanted.length ? wanted : SIGNING_ALGS).map((alg) => {
      const sign = priv ? keyProblem(alg, k.jwk, "sign") : "no private part";
      const verify = keyProblem(alg, k.jwk, "verify");
      return {
        algorithm: alg,
        canSign: sign === null,
        canVerify: verify === null,
        ...(verify ? { reason: verify } : {}),
        ...(verify === null ? { libraries: libSupport(alg) } : {}),
      };
    });
    const ok = table.filter((t) => t.canVerify).map((t) => t.algorithm);
    return {
      index: i,
      source: k.source,
      ...(k.kid ? { kid: k.kid } : {}),
      key: { type: info.type, bits: info.bits, strength: info.strength, note: info.note, hasPrivatePart: priv },
      compatibleAlgorithms: ok,
      table,
      notes: [
        ...(k.jwk.kty === "EC" && k.jwk.crv === "secp256k1"
          ? ["secp256k1 is not in WebCrypto: only ES256K tools using @noble/curves can use it."]
          : []),
        ...(k.jwk.kty === "OKP" ? ["EdDSA support in verifiers is newer: check every consumer before choosing it."] : []),
        ...(k.jwk.kty === "RSA" && ok.length
          ? ["Choose PS256 over RS256 when all verifiers support it; RS256 is the interoperable default."]
          : []),
        ...(k.jwk.kty === "oct" ? ["An HMAC key cannot be published: every verifier can also forge tokens."] : []),
        ...(typeof k.jwk.alg === "string" ? [`The JWK declares alg ${k.jwk.alg}: verifiers should only use it with that algorithm.`] : []),
      ],
    };
  });
  const out: Record<string, unknown> = { keys: results.length, results };
  const tok = o.str("token", "");
  if (tok && tok.trim()) {
    const t = parseCompact(tok);
    const alg = typeof t.header.alg === "string" ? t.header.alg : "";
    const first = keys[0].jwk;
    const fit = alg in ALG_TABLE ? keyProblem(alg, first, "verify") : "unknown algorithm";
    out.token = {
      verification: decodeOnly(),
      headerAlg: alg,
      fitsFirstKey: fit === null,
      ...(fit ? { problem: fit } : {}),
      ...(alg.startsWith("HS") && first.kty !== "oct"
        ? {
            warning:
              "The token asks for an HMAC but the key is asymmetric: this is the algorithm-confusion pattern. A correct verifier rejects it.",
          }
        : {}),
    };
  }
  return jsonOut(out, "jwt-algorithm-compatibility.json");
}

export const algorithmTools: Record<string, JwtTool> = {
  ...generated,
  "jwt-signing-algorithm-comparison": {
    nameKh: "ការប្រៀបធៀបក្បួនដោះស្រាយចុះហត្ថលេខា JWT",
    family: "algorithm",
    overview: [
      "Compare all 14 JWS signing algorithms side by side: key and signature sizes, determinism, who can verify, speed class and recommendation.",
      "ប្រៀបធៀបក្បួនដោះស្រាយចុះហត្ថលេខា JWS ទាំង 14 ទទឹងគ្នា៖ ទំហំកូនសោ និងហត្ថលេខា ភាពកំណត់ អ្នកផ្ទៀងផ្ទាត់ ល្បឿន និងអនុសាសន៍។",
    ],
    purpose: [
      "Choose a signing algorithm with real numbers instead of folklore.",
      "ជ្រើសរើសក្បួនដោះស្រាយចុះហត្ថលេខាដោយប្រើលេខពិត ជំនួសឱ្យការនិយាយតៗគ្នា។",
    ],
    whenToUse: [
      "Use it when designing a new token service or reviewing an inherited one.",
      "ប្រើពេលរចនាសេវាកម្ម token ថ្មី ឬពិនិត្យសេវាដែលទទួលមរតក។",
    ],
    useCase: [
      "Decide between RS256 and ES256 by comparing token size and verifier requirements.",
      "សម្រេចរវាង RS256 និង ES256 ដោយប្រៀបធៀបទំហំ token និងតម្រូវការអ្នកផ្ទៀងផ្ទាត់។",
    ],
    options: [
      text("algorithms", "", {
        label: ["Algorithms to compare", "ក្បួនដោះស្រាយដែលត្រូវប្រៀបធៀប"],
        help: [
          "Comma-separated list such as RS256,ES256,EdDSA. Empty compares all.",
          "បញ្ជីបំបែកដោយក្បៀស ដូចជា RS256,ES256,EdDSA។ ទទេប្រៀបធៀបទាំងអស់។",
        ],
      }),
      num("rsaBits", 2048, 2048, 4096, {
        label: ["RSA key size for size columns", "ទំហំកូនសោ RSA សម្រាប់ជួរទំហំ"],
        help: ["RSA modulus size used to compute RSA signature sizes (2048 to 4096).", "ទំហំម៉ូឌុល RSA សម្រាប់គណនាទំហំហត្ថលេខា RSA (2048 ដល់ 4096)។"],
      }),
    ],
    run: form(async (o) => compare(o)),
    samples: [{}, { algorithms: "RS256,PS256,ES256,EdDSA", rsaBits: 3072 }],
    related: "jwt-algorithm-compatibility-checker",
    limits: [
      "Speed classes are qualitative and the data is static reference knowledge; measure with the benchmark tool for your browser.",
      "ថ្នាក់ល្បឿនជាគុណភាព ហើយទិន្នន័យជាចំណេះដឹងយោងថេរ សូមវាស់ជាមួយឧបករណ៍ benchmark សម្រាប់កម្មវិធីរុករករបស់អ្នក។",
    ],
  },
  "jwt-algorithm-compatibility-checker": {
    nameKh: "កម្មវិធីពិនិត្យភាពឆបគ្នានៃក្បួនដោះស្រាយ JWT",
    family: "algorithm",
    overview: [
      "Paste a key and see which JWS algorithms it can sign and verify with, why others are refused, and which libraries support them.",
      "បិទភ្ជាប់កូនសោ ហើយមើលថាក្បួនដោះស្រាយ JWS ណាអាចចុះហត្ថលេខា និងផ្ទៀងផ្ទាត់ហេតុអ្វីបានបដិសេធក្បួនផ្សេង និងបណ្ណាល័យណាគាំទ្រ។",
    ],
    purpose: [
      "Match keys to algorithms before they cause a production failure or an algorithm-confusion bug.",
      "ផ្គូផ្គងកូនសោទៅក្បួនដោះស្រាយមុនពេលវាបង្កបញ្ហាផលិតកម្ម ឬកំហុស algorithm confusion។",
    ],
    whenToUse: [
      "Use it when a key arrives from a vendor, a certificate or a KMS export and you must choose alg.",
      "ប្រើពេលកូនសោមកពីអ្នកលក់ វិញ្ញាបនបត្រ ឬ KMS ហើយអ្នកត្រូវជ្រើស alg។",
    ],
    useCase: ["Confirm that a P-384 certificate can only be used with ES384.", "បញ្ជាក់ថាវិញ្ញាបនបត្រ P-384 អាចប្រើបានតែជាមួយ ES384។"],
    options: [
      textarea("key", { required: true }),
      select("secretEncoding", ["utf8", "base64url", "base64", "hex"], "utf8"),
      textarea("token", {
        help: [
          "Optional token: its header alg is checked against the first key (decode only, the signature is not verified).",
          "token ជាជម្រើស៖ alg ក្នុង header ត្រូវបានពិនិត្យជាមួយកូនសោទីមួយ (ដកស្រង់ប៉ុណ្ណោះ មិនផ្ទៀងផ្ទាត់ហត្ថលេខាទេ)។",
        ],
      }),
      text("algorithms", "", {
        label: ["Algorithms to test", "ក្បួនដោះស្រាយដែលត្រូវសាកល្បង"],
        help: ["Comma-separated; empty tests all 14.", "បំបែកដោយក្បៀស ទទេសាកល្បងទាំង 14។"],
      }),
    ],
    run: form(async (o) => checkCompat(o)),
    samples: [
      { key: JSON.stringify(FX_KEYS.p256.publicJwk) },
      { key: JSON.stringify(FX_JWKS), token: FX_TOKENS.RS256, algorithms: "RS256,PS256,ES256,HS256" },
    ],
    related: "jwt-signing-algorithm-comparison",
    limits: [
      "Library notes reflect documented support and are not tested here. Only the first key is compared with the token.",
      "កំណត់ចំណាំបណ្ណាល័យឆ្លុះបញ្ចាំងការគាំទ្រក្នុងឯកសារ ហើយមិនត្រូវបានសាកល្បងនៅទីនេះ។ ប្រៀបធៀបតែកូនសោទីមួយជាមួយ token។",
    ],
  },
};
