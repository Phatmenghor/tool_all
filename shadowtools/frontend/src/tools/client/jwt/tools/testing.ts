/* JWT testing and diagnostics: playgrounds, simulators, test-token generators, comparison, compatibility and error analysis. */
import { b64uDecode, b64uEncode, b64uEncodeText, toHex, utf8 } from "../core/bytes";
import { checkClaims, humanDuration, parseDuration, verdictOf } from "../core/claims";
import { decodeReport } from "../core/decode";
import { failErr, reasonOf } from "../core/errors";
import { FX_HS_SECRET, FX_KEYS, FX_NOW, FX_OTHER_SECRET, FX_TOKENS } from "../core/fixtures";
import { duplicateMembers, parseCompact, signCompact, unsecuredCompact, verifyCompact, type JsonObject } from "../core/jwt";
import { publicJwk, type Jwk } from "../core/keys";
import { ALG_TABLE, signBytes, verifyBytes } from "../core/sign";
import { ALG_VALUES, bool, form, num, select, text, textarea, type JwtTool, type Pair } from "../core/spec";
import { DEMO_KEY_WARNING, demoKeyFor, nowOf, readClaims, readObject, signWith, splitList, tool } from "../core/token-build";
import { SIM_SAMPLE, sim, simLimits } from "./claims";

const P = (en: string, kh: string): Pair => [en, kh];
const NOW = String(FX_NOW + 600);
const ISS = "https://issuer.example.test";
const AUD = "https://api.example.test";
const algOf = (s: string) => (s in ALG_TABLE ? s : failErr("badAlg", { alg: s.slice(0, 20) }));

/** Key text a verifier needs for the demo key of an algorithm: the secret for HMAC, the public JWK otherwise. */
const demoVerifyKey = (alg: string): string => (alg.startsWith("HS") ? FX_HS_SECRET : JSON.stringify(publicJwk(demoKeyFor(alg))));

// ------------------------------------------------------------------------------------------ evaluation used by test generators
interface Evaluation {
  accepted: boolean;
  firstFailure: string | null;
}
/** What a strict verifier would do with a token: size cap, structure, typ, duplicates, signature with a fixed allow-list, claims. */
export async function evaluateToken(token: string, keyText: string, alg: string, now: number): Promise<Evaluation> {
  try {
    if (token.length > 8192) return { accepted: false, firstFailure: "the token is larger than the 8 KB limit a verifier should enforce" };
    const t = parseCompact(token);
    const dup = [...duplicateMembers(t.headerText), ...duplicateMembers(t.payloadText)];
    if (dup.length) return { accepted: false, firstFailure: `duplicate JSON member(s): ${dup.join(", ")}` };
    if (t.header.typ !== undefined && t.header.typ !== "JWT" && t.header.typ !== "at+jwt")
      return { accepted: false, firstFailure: `unexpected typ ${JSON.stringify(t.header.typ).slice(0, 30)}` };
    const v = await verifyCompact(t, { keyText, allowed: [alg] });
    if (!v.verified)
      return {
        accepted: false,
        firstFailure: v.findings.find((f) => f.severity === "error")?.message ?? v.reason ?? "signature not verified",
      };
    const bad = checkClaims(t.payload, { now, issuer: [ISS], audience: [AUD], requireExp: true }).find(
      (c) => c.status === "fail" || c.id.endsWith("-millis"),
    );
    return bad ? { accepted: false, firstFailure: bad.message } : { accepted: true, firstFailure: null };
  } catch (e) {
    return { accepted: false, firstFailure: reasonOf(e) };
  }
}

interface Defect {
  token: string;
  expect: "accept" | "reject";
  reason: string;
}
const DEFECTS = [
  "valid",
  "tampered-signature",
  "tampered-payload",
  "alg-none",
  "alg-swapped",
  "wrong-secret",
  "expired",
  "not-yet-valid",
  "missing-exp",
  "wrong-issuer",
  "wrong-audience",
  "wrong-typ",
  "malformed-base64url",
  "truncated",
  "extra-part",
  "empty-signature",
  "duplicate-keys",
  "milliseconds-exp",
  "oversized",
] as const;
type DefectName = (typeof DEFECTS)[number];

/** Builds every deliberately defective variant of a valid demo token (signed with the public demo key). */
export async function buildDefects(alg: string, now: number, only?: DefectName): Promise<Record<string, Defect>> {
  const payload = (over: JsonObject = {}, drop: string[] = []): JsonObject => {
    const p: JsonObject = { iss: ISS, sub: "user-1234", aud: AUD, iat: now, nbf: now, exp: now + 3600, jti: "demo-0001", ...over };
    for (const k of drop) delete p[k];
    return p;
  };
  const sign = async (p: JsonObject | string, h: JsonObject = { typ: "JWT" }) => (await signWith(alg, "", h, p as JsonObject)).token;
  const valid = await sign(payload());
  const [h, p, s] = valid.split(".");
  const rejectAll = (token: string, reason: string): Defect => ({ token, expect: "reject", reason });
  const flip = (sig: string) => sig.slice(0, -2) + (sig.slice(-2, -1) === "A" ? "B" : "A") + sig.slice(-1);
  const headerOf = (over: JsonObject) => b64uEncodeText(JSON.stringify({ alg, typ: "JWT", ...over }));
  const out: Record<string, Defect> = {
    valid: { token: valid, expect: "accept", reason: "a correctly signed, unexpired token for the expected issuer and audience" },
  };
  const want = (n: DefectName) => !only || only === n;
  if (want("tampered-signature"))
    out["tampered-signature"] = rejectAll(`${h}.${p}.${flip(s)}`, "the signature was altered, so it does not match the header and payload");
  if (want("tampered-payload"))
    out["tampered-payload"] = rejectAll(
      `${h}.${b64uEncodeText(JSON.stringify(payload({ sub: "admin" })))}.${s}`,
      "the payload changed after signing (sub became admin) while the old signature was kept",
    );
  if (want("alg-none"))
    out["alg-none"] = rejectAll(unsecuredCompact({ typ: "JWT" }, payload()), "alg is none: an unsigned token must never be accepted");
  if (want("alg-swapped")) {
    const swapped = alg === "HS256" ? "HS512" : "HS256";
    out["alg-swapped"] = rejectAll(
      `${headerOf({ alg: swapped })}.${p}.${s}`,
      `the header claims ${swapped} but the verifier only allows ${alg}: the header must never choose the algorithm`,
    );
  }
  if (want("wrong-secret") && alg.startsWith("HS"))
    out["wrong-secret"] = rejectAll(
      await signCompact({ alg, typ: "JWT" }, payload(), { kty: "oct", k: b64uEncode(utf8(FX_OTHER_SECRET)) }),
      "signed with a different secret than the verifier holds",
    );
  if (want("expired"))
    out.expired = rejectAll(await sign(payload({ iat: now - 7200, nbf: now - 7200, exp: now - 3600 })), "exp is one hour in the past");
  if (want("not-yet-valid"))
    out["not-yet-valid"] = rejectAll(await sign(payload({ nbf: now + 3600, exp: now + 7200 })), "nbf is one hour in the future");
  if (want("missing-exp")) out["missing-exp"] = rejectAll(await sign(payload({}, ["exp"])), "no exp claim: the token would never expire");
  if (want("wrong-issuer"))
    out["wrong-issuer"] = rejectAll(await sign(payload({ iss: "https://evil.example.test" })), "iss is not the expected issuer");
  if (want("wrong-audience"))
    out["wrong-audience"] = rejectAll(
      await sign(payload({ aud: "https://other.example.test" })),
      "aud does not contain the expected audience",
    );
  if (want("wrong-typ"))
    out["wrong-typ"] = rejectAll(
      await sign(payload(), { typ: "refresh+jwt" }),
      "typ says this is another kind of token (cross-token confusion)",
    );
  if (want("malformed-base64url"))
    out["malformed-base64url"] = rejectAll(`${h}=.${p}+/.${s}`, "the parts use Base64 padding and the + / alphabet, which JWT forbids");
  if (want("truncated")) out.truncated = rejectAll(`${h}.${p}`, "only two parts: the signature is missing");
  if (want("extra-part")) out["extra-part"] = rejectAll(`${h}.${p}.${s}.extra`, "four parts: not a compact JWS");
  if (want("empty-signature"))
    out["empty-signature"] = rejectAll(`${h}.${p}.`, "the signature part is empty while alg demands a signature");
  if (want("duplicate-keys"))
    out["duplicate-keys"] = rejectAll(
      await sign(`{"iss":"${ISS}","sub":"user-1234","sub":"admin","aud":"${AUD}","exp":${now + 3600}}`),
      "the sub member appears twice: parsers disagree on which value wins",
    );
  if (want("milliseconds-exp"))
    out["milliseconds-exp"] = rejectAll(
      await sign(payload({ exp: (now + 3600) * 1000 })),
      "exp is in milliseconds, which puts expiry thousands of years away",
    );
  if (only === "oversized") out.oversized = rejectAll(await sign(payload({ pad: "x".repeat(9000) })), "the token is larger than 8 KB");
  return out;
}

const demoWarn = DEMO_KEY_WARNING;
const note = P(
  "Tokens use the public demo key from the documentation. They are for tests only and the key is known to everyone.",
  "token ប្រើកូនសោសាកល្បងសាធារណៈពីឯកសារ។ វាសម្រាប់តែការសាកល្បង ហើយកូនសោត្រូវបានគេស្គាល់ទាំងអស់គ្នា។",
);

// ------------------------------------------------------------------------------------------ playgrounds
const KEY_VERIFY = (alg: string, key: string) => key.trim() || demoVerifyKey(alg);

const jwtPlayground = tool({
  nameKh: "កន្លែងសាកល្បង JWT",
  family: "testing",
  overview: P(
    "One page to decode a token, sign claims, verify a signature and check claims, all locally with clear labels for each step.",
    "កន្លែងតែមួយដើម្បីឌិកូដ token ចុះហត្ថលេខា claims ផ្ទៀងផ្ទាត់ហត្ថលេខា និងពិនិត្យ claims ទាំងអស់ក្នុងកម្មវិធីរុករក ជាមួយស្លាកច្បាស់លាស់សម្រាប់ជំហាននីមួយៗ។",
  ),
  purpose: P(
    "Keeps decoding and verification visibly separate: a decoded token is never reported as valid unless a key verified it.",
    "រក្សាការឌិកូដ និងការផ្ទៀងផ្ទាត់ឱ្យដាច់ពីគ្នា៖ token ដែលបានឌិកូដមិនត្រូវបានរាយការណ៍ថាត្រឹមត្រូវទេ លុះត្រាតែមានកូនសោផ្ទៀងផ្ទាត់។",
  ),
  whenToUse: P("Use it to experiment with a token end to end before writing code.", "ប្រើដើម្បីពិសោធន៍ជាមួយ token ពីដើមដល់ចប់ មុនសរសេរកូដ។"),
  useCase: P(
    "Paste a token and a secret to see whether it verifies; or paste claims to sign and immediately verify them.",
    "បិទភ្ជាប់ token និងសម្ងាត់ដើម្បីមើលថាវាផ្ទៀងផ្ទាត់បានឬអត់ ឬបិទភ្ជាប់ claims ដើម្បីចុះហត្ថលេខា ហើយផ្ទៀងផ្ទាត់ភ្លាមៗ។",
  ),
  options: [
    select("action", ["auto", "decode", "sign"], "auto"),
    textarea("token"),
    textarea("header"),
    textarea("payload"),
    select("algorithm", [...ALG_VALUES], "HS256"),
    textarea("key"),
    text("allowedAlgorithms", ""),
    text("now", ""),
  ],
  run: form(async (o) => {
    const now = nowOf(o);
    const alg = o.choice("algorithm", ALG_VALUES, "HS256");
    const key = o.str("key", "") ?? "";
    const tokenIn = o.str("token", null);
    const action = o.choice("action", ["auto", "decode", "sign"] as const, "auto");
    const doSign = action === "sign" || (action === "auto" && !tokenIn);
    let token: string;
    let signedNote: string | undefined;
    const warnings: string[] = [];
    if (doSign) {
      const s = await signWith(
        alg,
        key,
        readObject(o.str("header", null), "The header", false),
        readObject(o.str("payload", null), "The payload"),
      );
      token = s.token;
      if (s.demoKey) warnings.push(demoWarn);
      signedNote = `Signed with ${alg} in your browser${s.demoKey ? " using the public demo key" : ""}.`;
    } else {
      if (!tokenIn) return failErr("empty");
      token = tokenIn;
    }
    const t = parseCompact(token);
    const useAlg = typeof t.header.alg === "string" && t.header.alg in ALG_TABLE ? t.header.alg : alg;
    const demoUsed = doSign && !key.trim();
    const verifyKey = key.trim() || (demoUsed ? demoVerifyKey(alg) : "");
    const decoded = decodeReport(t, now);
    let verification: unknown = {
      performed: false,
      notice: "No key was given, so the signature was NOT verified. Decoding alone proves nothing.",
    };
    let claims: unknown = null;
    if (verifyKey) {
      const allowed = splitList(o.str("allowedAlgorithms", null));
      const v = await verifyCompact(t, { keyText: verifyKey, allowed: allowed.length ? allowed : doSign ? [alg] : undefined });
      verification = {
        performed: true,
        verified: v.verified,
        algorithm: v.alg || useAlg,
        keySource: v.keySource,
        ...(v.reason ? { reason: v.reason } : {}),
        findings: v.findings,
      };
      const checks = checkClaims(t.payload, { now, requireExp: false });
      claims = {
        ...verdictOf(checks),
        checks,
        note: "Claims were checked against the clock only: set issuer and audience in the verification playground.",
      };
    }
    return {
      action: doSign ? "sign" : "decode",
      ...(doSign ? { token, signing: signedNote } : {}),
      decoded,
      verification,
      claims,
      warnings: [...warnings, ...decoded.warnings],
    };
  }),
  samples: [
    { action: "sign", payload: '{"sub":"user-1234","iss":"https://issuer.example.test","exp":1900003600}', algorithm: "HS256", now: NOW },
    { token: FX_TOKENS.HS256, key: FX_HS_SECRET, now: NOW },
  ],
  random: true,
  related: "jwt-signing-playground",
  limits: P(
    "Algorithms that fit the key are allowed by default; set allowedAlgorithms to be stricter. No network use.",
    "ក្បួនដោះស្រាយដែលសមនឹងកូនសោត្រូវបានអនុញ្ញាតតាមលំនាំដើម; កំណត់ allowedAlgorithms ដើម្បីតឹងរ៉ឹងជាង។ មិនប្រើបណ្តាញទេ។",
  ),
});

const jwtSigningPlayground = tool({
  nameKh: "កន្លែងសាកល្បងចុះហត្ថលេខា JWT",
  family: "testing",
  overview: P(
    "Shows signing step by step: the Base64URL header, the Base64URL payload, the signing input and the signature bytes.",
    "បង្ហាញការចុះហត្ថលេខាជាជំហានៗ៖ header Base64URL, payload Base64URL, signing input និងបៃហត្ថលេខា។",
  ),
  purpose: P(
    "Makes it clear that the signature covers the exact text header.payload, so re-serializing JSON invalidates it.",
    "ធ្វើឱ្យច្បាស់ថាហត្ថលេខាគ្របដណ្តប់អត្ថបទ header.payload ពិតប្រាកដ ដូច្នេះការ serialize JSON ឡើងវិញធ្វើឱ្យវាអស់សុពលភាព។",
  ),
  whenToUse: P(
    "Use it to learn the format or to compare your library's output with a reference.",
    "ប្រើដើម្បីរៀនទម្រង់ ឬប្រៀបធៀបលទ្ធផលរបស់ library អ្នកជាមួយឯកសារយោង។",
  ),
  useCase: P(
    'Sign {"sub":"user-1234"} with HS256 and compare each intermediate value with your own code.',
    'ចុះហត្ថលេខា {"sub":"user-1234"} ជាមួយ HS256 ហើយប្រៀបធៀបតម្លៃកណ្តាលនីមួយៗជាមួយកូដរបស់អ្នក។',
  ),
  options: [select("algorithm", [...ALG_VALUES], "HS256"), textarea("key"), textarea("header"), textarea("payload", { required: true })],
  run: form(async (o) => {
    const alg = o.choice("algorithm", ALG_VALUES, "HS256");
    const s = await signWith(
      alg,
      o.str("key", "") ?? "",
      readObject(o.str("header", null), "The header", false),
      readObject(o.str("payload", null), "The payload"),
    );
    const [h, p, sig] = s.token.split(".");
    return {
      steps: [
        { step: 1, name: "header JSON", value: JSON.stringify(s.header) },
        { step: 2, name: "payload JSON", value: JSON.stringify(readObject(o.str("payload", null), "The payload")) },
        { step: 3, name: "Base64URL(header)", value: h },
        { step: 4, name: "Base64URL(payload)", value: p },
        { step: 5, name: "signing input = header.payload (ASCII)", value: `${h}.${p}` },
        { step: 6, name: `signature = ${alg}(signing input)`, hex: toHex(b64uDecode(sig)), bytes: b64uDecode(sig).length },
        { step: 7, name: "Base64URL(signature)", value: sig },
      ],
      token: s.token,
      deterministic: alg.startsWith("HS") || alg.startsWith("RS") || alg === "EdDSA",
      warnings: s.demoKey ? [demoWarn] : [],
    };
  }),
  samples: [
    { algorithm: "HS256", payload: '{"sub":"user-1234"}' },
    { algorithm: "EdDSA", header: '{"kid":"demo-ed25519"}', payload: '{"sub":"user-1234","exp":1900003600}' },
  ],
  related: "jwt-playground",
  limits: P(
    "ES and PS signatures are randomized, so they differ on every run even for identical input.",
    "ហត្ថលេខា ES និង PS មានលក្ខណៈចៃដន្យ ដូច្នេះវាខុសគ្នារាល់ដងទោះបញ្ចូលដូចគ្នា។",
  ),
  random: true,
});

const jwtVerificationPlayground = tool({
  nameKh: "កន្លែងសាកល្បងផ្ទៀងផ្ទាត់ JWT",
  family: "testing",
  overview: P(
    "Verifies a token the safe way: your allow-list of algorithms, your key, then signature and claims, with every finding explained.",
    "ផ្ទៀងផ្ទាត់ token តាមវិធីសុវត្ថិភាព៖ បញ្ជីក្បួនដោះស្រាយរបស់អ្នក កូនសោរបស់អ្នក បន្ទាប់មកហត្ថលេខា និង claims ជាមួយការពន្យល់រាល់ការរកឃើញ។",
  ),
  purpose: P(
    "The token header never decides the algorithm, alg none never passes and an RSA public key cannot be abused as an HMAC secret.",
    "header របស់ token មិនសម្រេចក្បួនដោះស្រាយទេ alg none មិនដែលឆ្លង ហើយកូនសោសាធារណៈ RSA មិនអាចត្រូវបានប្រើជាសម្ងាត់ HMAC បានទេ។",
  ),
  whenToUse: P(
    "Use it to reproduce a failing verification with the exact key and expectations of your service.",
    "ប្រើដើម្បីបង្កើតឡើងវិញនូវការផ្ទៀងផ្ទាត់ដែលបរាជ័យ ជាមួយកូនសោ និងការរំពឹងទុកពិតរបស់សេវារបស់អ្នក។",
  ),
  useCase: P(
    "Check why a token from your provider is rejected: wrong aud, expired, or signed with another kid.",
    "ពិនិត្យថាហេតុអ្វី token ពីអ្នកផ្តល់សេវាត្រូវបានបដិសេធ៖ aud ខុស ផុតកំណត់ ឬចុះហត្ថលេខាដោយ kid ផ្សេង។",
  ),
  options: [
    textarea("token", { required: true }),
    textarea("key", { required: true }),
    text("allowedAlgorithms", ""),
    text("issuer", ""),
    text("audience", ""),
    text("now", ""),
    num("clockSkew", 60, 0, 86400),
  ],
  run: form(async (o) => {
    const now = nowOf(o);
    const t = parseCompact(o.str("token", null, true) ?? "");
    const allowed = splitList(o.str("allowedAlgorithms", null));
    const v = await verifyCompact(t, { keyText: o.str("key", null, true) ?? "", allowed: allowed.length ? allowed : undefined });
    const checks = checkClaims(t.payload, {
      now,
      skew: o.int("clockSkew", 60, 0, 86400),
      issuer: splitList(o.str("issuer", null)),
      audience: splitList(o.str("audience", null)),
      requireExp: true,
    });
    const summary = verdictOf(checks);
    return {
      verification: {
        performed: true,
        verified: v.verified,
        algorithm: v.alg,
        keySource: v.keySource,
        ...(v.reason ? { reason: v.reason } : {}),
        findings: v.findings,
      },
      claims: { ...summary, checks },
      accepted: v.verified && summary.fail === 0,
      note: "accepted means both the signature and every claim check passed. Authorization (scopes, roles) is still your application's job.",
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, key: FX_HS_SECRET, issuer: ISS, audience: AUD, now: NOW },
    {
      token: FX_TOKENS.RS256,
      key: JSON.stringify(FX_KEYS.rsa.publicJwk),
      allowedAlgorithms: "RS256",
      audience: "https://other.example.test",
      now: String(FX_NOW + 7200),
    },
  ],
  related: "jwt-claims-playground",
  limits: P(
    "Checks one key at a time; it does not fetch a JWKS from the network (paste it instead).",
    "ពិនិត្យកូនសោមួយក្នុងមួយដង; វាមិនទាញ JWKS ពីបណ្តាញទេ (សូមបិទភ្ជាប់វាជំនួស)។",
  ),
});

const jwtClaimsPlayground = tool({
  nameKh: "កន្លែងសាកល្បង JWT Claims",
  family: "testing",
  overview: P(
    "Edit claims as JSON and see at once which registered-claim rules they pass or fail at a chosen moment in time.",
    "កែ claims ជា JSON ហើយមើលភ្លាមៗថាវាឆ្លង ឬបរាជ័យច្បាប់ registered claim ណាមួយនៅពេលដែលបានជ្រើស។",
  ),
  purpose: P(
    "Lets you move the clock (now), change exp or aud and learn how a verifier reacts without signing anything.",
    "អនុញ្ញាតឱ្យអ្នកផ្លាស់ប្តូរនាឡិកា (now) ប្តូរ exp ឬ aud និងរៀនថាអ្នកផ្ទៀងផ្ទាត់ឆ្លើយតបយ៉ាងណា ដោយមិនចាំបាច់ចុះហត្ថលេខា។",
  ),
  whenToUse: P("Use it to design claim policies or to write test expectations.", "ប្រើដើម្បីរចនាគោលនយោបាយ claim ឬសរសេរការរំពឹងទុកសាកល្បង។"),
  useCase: P(
    "Check that a token with a 5 minute lifetime is rejected 6 minutes later even with a 60 second skew.",
    "ពិនិត្យថា token ដែលមានអាយុកាល 5 នាទីត្រូវបានបដិសេធក្រោយ 6 នាទី ទោះមាន skew 60 វិនាទី។",
  ),
  options: [
    textarea("claims", { required: true }),
    text("issuer", ""),
    text("audience", ""),
    text("now", ""),
    num("clockSkew", 60, 0, 86400),
    text("maxLifetime", ""),
    bool("requireExp", true),
  ],
  run: form((o) => {
    const src = readClaims(o.str("claims", null, true));
    const ml = o.str("maxLifetime", null);
    const checks = checkClaims(src.claims, {
      now: nowOf(o),
      skew: o.int("clockSkew", 60, 0, 86400),
      issuer: splitList(o.str("issuer", null)),
      audience: splitList(o.str("audience", null)),
      requireExp: o.bool("requireExp", true),
      maxLifetime: ml ? parseDuration(ml, "maxLifetime") : undefined,
    });
    return {
      notice: "Only the claims were checked. No signature is involved, so this says nothing about whether the token is genuine.",
      ...verdictOf(checks),
      checks,
    };
  }),
  samples: [
    {
      claims: '{"iss":"https://issuer.example.test","aud":"https://api.example.test","iat":1900000000,"exp":1900000300}',
      issuer: ISS,
      audience: AUD,
      now: String(FX_NOW + 360),
    },
    { claims: FX_TOKENS.HS256, maxLifetime: "30m", now: NOW },
  ],
  related: "jwt-verification-playground",
  limits: P(
    "Implements the RFC 7519 registered-claim checks, not application rules such as roles.",
    "អនុវត្តការពិនិត្យ registered claim របស់ RFC 7519 មិនមែនច្បាប់កម្មវិធីដូចជា roles ទេ។",
  ),
});

// ------------------------------------------------------------------------------------------ flow simulators
const flowSim = sim("login\ncall\nwait 10m\ncall\nwait 10m\ncall\nrefresh\ncall\nlogout\ncall");
const authenticationFlowSimulator = tool({
  nameKh: "កម្មវិធីក្លែងធ្វើលំហូរផ្ទៀងផ្ទាត់ JWT",
  family: "testing",
  overview: P(
    "Plays a complete JWT authentication flow on a fake server: login, API calls, token expiry, refresh and logout.",
    "លេងលំហូរផ្ទៀងផ្ទាត់ JWT ពេញលេញនៅលើម៉ាស៊ីនមេក្លែងក្លាយ៖ ចូលគណនី ហៅ API token ផុតកំណត់ refresh និងចាកចេញ។",
  ),
  purpose: P(
    "Everything runs in memory with obviously fake issuers and a public demo key: safe to play with.",
    "អ្វីៗដំណើរការក្នុងអង្គចងចាំជាមួយអ្នកចេញក្លែងក្លាយច្បាស់លាស់ និងកូនសោសាកល្បងសាធារណៈ៖ សុវត្ថិភាពក្នុងការសាកល្បង។",
  ),
  whenToUse: P(
    "Use it to explain the flow to a team or to plan client behaviour on 401.",
    "ប្រើដើម្បីពន្យល់លំហូរដល់ក្រុម ឬគ្រោងអាកប្បកិរិយា client ពេល 401។",
  ),
  useCase: P(
    "Edit the script to wait 20 minutes and see exactly when each call is accepted or rejected.",
    "កែស្គ្រីបដើម្បីរង់ចាំ 20 នាទី ហើយមើលពេលដែលការហៅនីមួយៗត្រូវបានទទួលយក ឬបដិសេធ។",
  ),
  ...flowSim,
  samples: [SIM_SAMPLE, { ...SIM_SAMPLE, accessTtl: "30m", script: "login\nwait 20m\ncall\nwait 15m\ncall" }],
  related: "jwt-token-refresh-simulator",
  limits: simLimits,
});
const arSim = sim("login\ncall\nwait 16m\ncall\nrefresh\ncall\nrefresh\nreplay-refresh\ncall");
const accessAndRefreshSimulator = tool({
  nameKh: "កម្មវិធីក្លែងធ្វើ Access និង Refresh Token",
  family: "testing",
  overview: P(
    "Focuses on the access token and refresh token pair: when each expires, how rotation works and what a replay does.",
    "ផ្តោតលើគូ access token និង refresh token៖ ពេលណាវាផុតកំណត់ ការបង្វិលដំណើរការយ៉ាងណា និងអ្វីដែលការប្រើឡើងវិញធ្វើ។",
  ),
  purpose: P(
    "Compare rotation on and off, or reuse detection on and off, and read the consequence in the timeline.",
    "ប្រៀបធៀបការបង្វិលបើក និងបិទ ឬការរកឃើញការប្រើឡើងវិញបើក និងបិទ ហើយអានផលវិបាកក្នុង timeline។",
  ),
  whenToUse: P("Use it to choose lifetimes and rotation settings for a new API.", "ប្រើដើម្បីជ្រើសអាយុកាល និងការកំណត់បង្វិលសម្រាប់ API ថ្មី។"),
  useCase: P(
    "Turn rotation off and watch an old refresh token remain valid, then turn it on and see it spent.",
    "បិទការបង្វិល ហើយមើល refresh token ចាស់នៅតែមានសុពលភាព បន្ទាប់មកបើក ហើយឃើញវាអស់ប្រើ។",
  ),
  ...arSim,
  samples: [SIM_SAMPLE, { ...SIM_SAMPLE, rotate: false, script: "login\nrefresh\nreplay-refresh\ncall" }],
  related: "jwt-token-rotation-simulator",
  limits: simLimits,
});

// ------------------------------------------------------------------------------------------ token generators
const sampleKinds = {
  access: (now: number, sub: string): JsonObject => ({
    iss: ISS,
    sub,
    aud: AUD,
    client_id: "web-app",
    scope: "read:profile",
    iat: now,
    exp: now + 900,
    jti: "sample-access",
  }),
  id: (now: number, sub: string): JsonObject => ({
    iss: ISS,
    sub,
    aud: "web-app",
    iat: now,
    exp: now + 600,
    auth_time: now,
    nonce: "sample-nonce",
  }),
  refresh: (now: number, sub: string): JsonObject => ({
    iss: ISS,
    sub,
    aud: ISS,
    iat: now,
    exp: now + 7 * 86400,
    jti: "sample-refresh",
    use: "refresh",
  }),
  minimal: (now: number, sub: string): JsonObject => ({ sub, iat: now }),
};
const verifyHint = (alg: string, signed: { demoKey: boolean }) =>
  alg.startsWith("HS")
    ? { secret: FX_HS_SECRET, note: "public demo secret" }
    : { publicKey: publicJwk(demoKeyFor(alg)), note: signed.demoKey ? "public demo key" : "" };

const sampleTokenGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត Sample Token",
  family: "testing",
  overview: P(
    "Produces ready-made sample tokens (access, ID, refresh or minimal) signed with the public demo keys, plus the key to verify them.",
    "បង្កើត sample token ដែលរួចរាល់ (access, ID, refresh ឬ minimal) ដែលបានចុះហត្ថលេខាដោយកូនសោសាកល្បងសាធារណៈ ព្រមទាំងកូនសោសម្រាប់ផ្ទៀងផ្ទាត់។",
  ),
  purpose: P(
    "Gives documentation, demos and unit tests a realistic token without involving any real credential.",
    "ផ្តល់ឯកសារ ការបង្ហាញ និងការសាកល្បងឯកតានូវ token ជាក់ស្តែង ដោយមិនពាក់ព័ន្ធអត្តសញ្ញាណប័ត្រពិតទេ។",
  ),
  whenToUse: P("Use it when you need a valid-looking token right now.", "ប្រើពេលអ្នកត្រូវការ token មើលទៅត្រឹមត្រូវភ្លាមៗ។"),
  useCase: P(
    "Create an ES256 ID token for a front-end demo and verify it with the printed public key.",
    "បង្កើត ID token ES256 សម្រាប់ការបង្ហាញ front-end ហើយផ្ទៀងផ្ទាត់ដោយកូនសោសាធារណៈដែលបានបង្ហាញ។",
  ),
  options: [
    select("tokenType", ["access", "id", "refresh", "minimal"], "access"),
    select("algorithm", [...ALG_VALUES], "HS256"),
    text("user", "user-1234"),
    text("now", ""),
  ],
  run: form(async (o) => {
    const now = Math.floor(nowOf(o));
    const alg = o.choice("algorithm", ALG_VALUES, "HS256");
    const kind = o.choice("tokenType", ["access", "id", "refresh", "minimal"] as const, "access");
    const payload = sampleKinds[kind](now, o.str("user", "user-1234") ?? "user-1234");
    const s = await signWith(alg, "", kind === "access" ? { typ: "at+jwt" } : { typ: "JWT" }, payload);
    return { token: s.token, header: s.header, payload, verifyWith: verifyHint(alg, s), warnings: [demoWarn] };
  }),
  samples: [
    { tokenType: "access", algorithm: "HS256", now: String(FX_NOW) },
    { tokenType: "id", algorithm: "ES256", user: "user-5678", now: String(FX_NOW) },
  ],
  random: true,
  emitsKeys: true,
  related: "jwt-mock-token-generator",
  limits: P(note[0], note[1]),
});

const jwtTestCaseGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត JWT Test Case",
  family: "testing",
  overview: P(
    "Builds a ready test suite: one valid token and every common invalid variant, each with the expected accept or reject decision.",
    "បង្កើតសំណុំសាកល្បងដែលរួចរាល់៖ token ត្រឹមត្រូវមួយ និងវ៉ារ្យ៉ង់មិនត្រឹមត្រូវទូទៅទាំងអស់ ជាមួយការសម្រេចទទួលយក ឬបដិសេធដែលរំពឹង។",
  ),
  purpose: P(
    "Each case is also run through this tool's own strict verifier, so the labels are checked, not just claimed.",
    "ករណីនីមួយៗក៏ត្រូវបានដំណើរការតាមអ្នកផ្ទៀងផ្ទាត់តឹងរ៉ឹងរបស់ឧបករណ៍នេះ ដូច្នេះស្លាកត្រូវបានពិនិត្យ មិនគ្រាន់តែអះអាងទេ។",
  ),
  whenToUse: P(
    "Use it to test that your own verifier rejects every classic attack and mistake.",
    "ប្រើដើម្បីសាកល្បងថា verifier របស់អ្នកបដិសេធការវាយប្រហារ និងកំហុសបុរាណទាំងអស់។",
  ),
  useCase: P(
    "Feed all cases to your API and expect 200 for valid and 401 for every other case.",
    "ផ្តល់ករណីទាំងអស់ទៅ API របស់អ្នក ហើយរំពឹង 200 សម្រាប់ valid និង 401 សម្រាប់ករណីផ្សេងទៀតទាំងអស់។",
  ),
  options: [select("algorithm", [...ALG_VALUES], "HS256"), text("now", "")],
  run: form(async (o) => {
    const now = Math.floor(nowOf(o));
    const alg = o.choice("algorithm", ALG_VALUES, "HS256");
    const defects = await buildDefects(alg, now);
    const key = demoVerifyKey(alg);
    const cases = [];
    for (const [name, d] of Object.entries(defects)) {
      const e = await evaluateToken(d.token, key, alg, now);
      cases.push({
        name,
        expect: d.expect,
        reason: d.reason,
        token: d.token,
        verifierDecision: e.accepted ? "accept" : "reject",
        agrees: (d.expect === "accept") === e.accepted,
      });
    }
    return {
      fixedExpectations: { algorithm: alg, issuer: ISS, audience: AUD, now },
      verifyWith: alg.startsWith("HS")
        ? { secret: "public demo secret from the documentation" }
        : { publicKey: publicJwk(demoKeyFor(alg)) },
      cases,
      allAgree: cases.every((c) => c.agrees),
      warnings: [demoWarn],
    };
  }),
  samples: [
    { algorithm: "HS256", now: NOW },
    { algorithm: "EdDSA", now: NOW },
  ],
  random: true,
  emitsKeys: true,
  related: "jwt-invalid-token-generator",
  limits: P(
    "Covers common defects, not every possible attack. The demo key is public.",
    "គ្របដណ្តប់កំហុសទូទៅ មិនមែនការវាយប្រហារដែលអាចមានទាំងអស់ទេ។ កូនសោសាកល្បងជាសាធារណៈ។",
  ),
});

const jwtMockTokenGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត Mock Token",
  family: "testing",
  overview: P(
    "Creates a mock identity token with a subject, email, roles, tenant and scopes for local development and front-end work.",
    "បង្កើត mock identity token ជាមួយ subject, email, roles, tenant និង scopes សម្រាប់ការអភិវឌ្ឍន៍ក្នុងស្រុក និងការងារ front-end។",
  ),
  purpose: P(
    "Lets you log in as any fake user without an identity provider. The token id is derived from the inputs so results repeat.",
    "អនុញ្ញាតឱ្យអ្នកចូលជាអ្នកប្រើក្លែងក្លាយណាមួយដោយគ្មាន identity provider។ លេខសម្គាល់ token ត្រូវបានទាញចេញពីធាតុបញ្ចូល ដូច្នេះលទ្ធផលដដែល។",
  ),
  whenToUse: P(
    "Use it for development environments only; production must use a real provider.",
    "ប្រើសម្រាប់បរិស្ថានអភិវឌ្ឍន៍ប៉ុណ្ណោះ; ផលិតកម្មត្រូវប្រើ provider ពិត។",
  ),
  useCase: P(
    "Mock an admin of tenant acme with roles admin and editor for a UI authorization test.",
    "ក្លែង admin របស់ tenant acme ជាមួយតួនាទី admin និង editor សម្រាប់ការសាកល្បងសិទ្ធិ UI។",
  ),
  options: [
    text("user", "user-1234"),
    text("email", "demo@example.test"),
    text("roles", "user"),
    text("tenant", "acme"),
    text("scope", "read:profile"),
    select("algorithm", [...ALG_VALUES], "HS256"),
    text("expiresIn", "1h"),
    text("now", ""),
  ],
  run: form(async (o) => {
    const now = Math.floor(nowOf(o));
    const sub = o.str("user", "user-1234") ?? "user-1234";
    const jtiBytes = new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(`${sub}|${now}|${o.str("roles", "")}`)));
    const payload: JsonObject = {
      iss: ISS,
      sub,
      aud: AUD,
      iat: now,
      nbf: now,
      exp: now + parseDuration(o.str("expiresIn", "1h"), "expiresIn"),
      jti: b64uEncode(jtiBytes.subarray(0, 12)),
      email: o.str("email", null),
      roles: splitList(o.str("roles", "user")),
      tenant: o.str("tenant", null),
      scope: o.str("scope", null),
      mock: true,
    };
    const alg = o.choice("algorithm", ALG_VALUES, "HS256");
    const s = await signWith(alg, "", { typ: "JWT" }, payload);
    return {
      token: s.token,
      header: s.header,
      payload,
      verifyWith: verifyHint(alg, s),
      warnings: [demoWarn, "The payload has mock: true. Never accept demo-key tokens in production."],
    };
  }),
  samples: [
    { user: "admin-1", roles: "admin, editor", tenant: "acme", now: String(FX_NOW) },
    { user: "viewer-7", email: "viewer@example.test", roles: "viewer", algorithm: "RS256", expiresIn: "15m", now: String(FX_NOW) },
  ],
  random: true,
  emitsKeys: true,
  related: "jwt-sample-token-generator",
  limits: P(note[0], note[1]),
});

const jwtExpiredTokenGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត Expired Token",
  family: "testing",
  overview: P(
    "Builds a correctly signed token whose exp lies in the past, to test how your client and API react to expiry.",
    "បង្កើត token ដែលចុះហត្ថលេខាត្រឹមត្រូវ ហើយ exp នៅអតីតកាល ដើម្បីសាកល្បងថា client និង API របស់អ្នកឆ្លើយតបនឹងការផុតកំណត់យ៉ាងណា។",
  ),
  purpose: P(
    "The signature is valid; only the time is wrong. That isolates expiry handling from signature handling.",
    "ហត្ថលេខាត្រឹមត្រូវ មានតែពេលវេលាខុស។ នេះញែកការដោះស្រាយការផុតកំណត់ចេញពីការដោះស្រាយហត្ថលេខា។",
  ),
  whenToUse: P("Use it for 401 and silent-refresh tests.", "ប្រើសម្រាប់ការសាកល្បង 401 និង silent-refresh។"),
  useCase: P(
    "Generate a token that expired 1 hour ago and confirm the client refreshes instead of retrying forever.",
    "បង្កើត token ដែលបានផុតកំណត់ 1 ម៉ោងមុន ហើយបញ្ជាក់ថា client ធ្វើ refresh ជំនួសការព្យាយាមមិនចេះចប់។",
  ),
  options: [
    select("algorithm", [...ALG_VALUES], "HS256"),
    textarea("key"),
    text("expiredAgo", "1h"),
    text("issuer", ISS),
    text("subject", "user-1234"),
    text("audience", AUD),
    text("now", ""),
  ],
  run: form(async (o) => {
    const now = Math.floor(nowOf(o));
    const ago = parseDuration(o.str("expiredAgo", "1h"), "expiredAgo");
    if (ago <= 0) failErr("badOption", { name: "expiredAgo", reason: "must be longer than zero" });
    const exp = now - ago;
    const alg = o.choice("algorithm", ALG_VALUES, "HS256");
    const key = o.str("key", "") ?? "";
    const payload: JsonObject = {
      iss: o.str("issuer", ISS),
      sub: o.str("subject", "user-1234"),
      aud: o.str("audience", AUD),
      iat: exp - 900,
      nbf: exp - 900,
      exp,
      jti: "expired-demo",
    };
    const s = await signWith(alg, key, { typ: "JWT" }, payload);
    const e = await evaluateToken(s.token, KEY_VERIFY(alg, key), alg, now);
    return {
      token: s.token,
      payload,
      expectedRejection: `exp is ${humanDuration(ago)} in the past: a verifier must answer 401 (token expired).`,
      selfCheck: {
        verifierAccepted: e.accepted,
        firstFailure: e.firstFailure,
        note: "Checked with this tool's own strict verifier using the issuer and audience above.",
      },
      warnings: s.demoKey ? [demoWarn] : [],
    };
  }),
  samples: [
    { algorithm: "HS256", now: NOW },
    { algorithm: "RS256", expiredAgo: "7d", subject: "user-5678", now: NOW },
  ],
  random: true,
  related: "jwt-invalid-token-generator",
  limits: P(
    "Signs in your browser. With your own key the self-check uses that same key.",
    "ចុះហត្ថលេខាក្នុងកម្មវិធីរុករកអ្នក។ ជាមួយកូនសោផ្ទាល់ខ្លួន ការពិនិត្យខ្លួនឯងប្រើកូនសោដដែល។",
  ),
});

const jwtInvalidTokenGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត Invalid Token",
  family: "testing",
  overview: P(
    "Creates deliberately broken tokens (tampered, unsigned, wrong algorithm, malformed, duplicate keys and more), each labelled with why it must be rejected.",
    "បង្កើត token ដែលខូចដោយចេតនា (កែប្រែ គ្មានហត្ថលេខា ក្បួនដោះស្រាយខុស ខុសទម្រង់ ឃ្លាស្ទួន និងច្រើនទៀត) ដោយមានស្លាកពន្យល់ហេតុដែលត្រូវបដិសេធ។",
  ),
  purpose: P(
    "Verifies that your security checks actually fire. The tool also confirms each token is rejected by its own strict verifier.",
    "ផ្ទៀងផ្ទាត់ថាការត្រួតពិនិត្យសុវត្ថិភាពរបស់អ្នកដំណើរការពិតប្រាកដ។ ឧបករណ៍ក៏បញ្ជាក់ថា token នីមួយៗត្រូវបានបដិសេធដោយ verifier តឹងរ៉ឹងរបស់វា។",
  ),
  whenToUse: P("Use it in negative tests, security reviews and CI.", "ប្រើក្នុងការសាកល្បងអវិជ្ជមាន ការពិនិត្យសុវត្ថិភាព និង CI។"),
  useCase: P(
    "Send the alg-none and tampered-payload tokens to your API and expect 401 for both.",
    "ផ្ញើ token alg-none និង tampered-payload ទៅ API របស់អ្នក ហើយរំពឹង 401 សម្រាប់ទាំងពីរ។",
  ),
  options: [
    select("defect", ["all", ...DEFECTS.filter((d) => d !== "valid")], "all"),
    select("algorithm", [...ALG_VALUES], "HS256"),
    text("now", ""),
  ],
  run: form(async (o) => {
    const now = Math.floor(nowOf(o));
    const alg = o.choice("algorithm", ALG_VALUES, "HS256");
    const pickD = o.choice("defect", ["all", ...DEFECTS.filter((d) => d !== "valid")] as unknown as readonly string[], "all");
    const defects = await buildDefects(alg, now, pickD === "all" ? undefined : (pickD as DefectName));
    const key = demoVerifyKey(alg);
    const tokens = [];
    for (const [name, d] of Object.entries(defects)) {
      if (name === "valid" || (pickD === "all" && name === "oversized")) continue;
      const e = await evaluateToken(d.token, key, alg, now);
      tokens.push({
        defect: name,
        token: d.token,
        mustBeRejectedBecause: d.reason,
        verifierRejected: !e.accepted,
        firstFailure: e.firstFailure,
      });
    }
    return {
      algorithm: alg,
      tokens,
      allRejected: tokens.every((t) => t.verifierRejected),
      warnings: [
        demoWarn,
        ...(pickD === "all" ? ["oversized is left out of the full list because it is 12 KB long: choose it explicitly."] : []),
      ],
    };
  }),
  samples: [
    { algorithm: "HS256", now: NOW },
    { algorithm: "ES256", defect: "alg-swapped", now: NOW },
  ],
  random: true,
  emitsKeys: true,
  related: "jwt-test-case-generator",
  limits: P(
    "Defects are built against the public demo key, so a signature-valid but otherwise broken token is only possible with that key.",
    "កំហុសត្រូវបានបង្កើតលើកូនសោសាកល្បងសាធារណៈ ដូច្នេះ token ដែលហត្ថលេខាត្រឹមត្រូវប៉ុន្តែខូចផ្សេងទៀតអាចធ្វើបានតែជាមួយកូនសោនោះ។",
  ),
});

// ------------------------------------------------------------------------------------------ comparison, round trip
const segments = (t: string): string[] =>
  t
    .trim()
    .replace(/^bearer\s+/i, "")
    .split(".");
const stableJson = (v: unknown): string =>
  JSON.stringify(v, (_, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x as object).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : x,
  );

const jwtTokenComparisonTester = tool({
  nameKh: "កម្មវិធីសាកល្បងប្រៀបធៀប Token",
  family: "testing",
  overview: P(
    "Compares two tokens segment by segment and gives a verdict: identical, same claims with a different signature, equivalent ignoring times, or different.",
    "ប្រៀបធៀប token ពីរតាមផ្នែក ហើយផ្តល់សេចក្តីសម្រេច៖ ដូចគ្នាទាំងស្រុង claims ដូចគ្នាប៉ុន្តែហត្ថលេខាខុស ស្មើគ្នាបើមិនគិតពេល ឬខុសគ្នា។",
  ),
  purpose: P(
    "Useful in tests where signatures or times differ on each run but the meaning should not.",
    "មានប្រយោជន៍ក្នុងការសាកល្បងដែលហត្ថលេខា ឬពេលវេលាខុសគ្នារាល់ដង ប៉ុន្តែអត្ថន័យមិនគួរខុស។",
  ),
  whenToUse: P("Use it to assert that two code paths issue equivalent tokens.", "ប្រើដើម្បីបញ្ជាក់ថាផ្លូវកូដពីរចេញ token ស្មើគ្នា។"),
  useCase: P(
    "Confirm a refreshed token only differs from the old one in iat, exp and jti.",
    "បញ្ជាក់ថា token ដែលបាន refresh ខុសពីចាស់តែក្នុង iat, exp និង jti។",
  ),
  options: [textarea("token", { required: true }), textarea("token2", { required: true }), text("ignore", "iat,nbf,exp,jti")],
  run: form((o) => {
    const a = segments(o.str("token", null, true) ?? "");
    const b = segments(o.str("token2", null, true) ?? "");
    const pa = parseCompact(a.join("."));
    const pb = parseCompact(b.join("."));
    const ignore = new Set(splitList(o.str("ignore", "iat,nbf,exp,jti")));
    const strip = (v: unknown) =>
      v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as object).filter(([k]) => !ignore.has(k))) : v;
    const sameHeader = stableJson(pa.header) === stableJson(pb.header);
    const sameClaims = stableJson(pa.payload) === stableJson(pb.payload);
    const sameIgnoring = sameHeader && stableJson(strip(pa.payload)) === stableJson(strip(pb.payload));
    const identical = a.join(".") === b.join(".");
    return {
      verification: { performed: false, notice: "Comparison only. Neither signature was verified." },
      verdict: identical
        ? "identical"
        : sameHeader && sameClaims
          ? "same-claims-different-encoding-or-signature"
          : sameIgnoring
            ? "equivalent-ignoring-listed-claims"
            : "different",
      segments: { headerEqual: a[0] === b[0], payloadEqual: a[1] === b[1], signatureEqual: a[2] === b[2] },
      headerSemanticallyEqual: sameHeader,
      claimsSemanticallyEqual: sameClaims,
      ignoredClaims: [...ignore],
      algorithms: { first: pa.header.alg ?? null, second: pb.header.alg ?? null },
      sizes: { first: a.join(".").length, second: b.join(".").length },
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, token2: FX_TOKENS.HS256 },
    { token: FX_TOKENS.HS256, token2: FX_TOKENS.expired },
  ],
  related: "jwt-claims-comparison",
  limits: P(
    "Semantic equality sorts object members, so key order and whitespace differences are ignored.",
    "សមភាពអត្ថន័យតម្រៀបសមាជិក object ដូច្នេះភាពខុសគ្នានៃលំដាប់ key និងចន្លោះត្រូវបានមិនយកចិត្តទុកដាក់។",
  ),
});

const jwtEncodingRoundTripTester = tool({
  nameKh: "កម្មវិធីសាកល្បង Encoding Round-Trip",
  family: "testing",
  overview: P(
    "Decodes each segment, re-encodes it and compares with the original to reveal whitespace, key order and non-canonical Base64URL.",
    "ឌិកូដផ្នែកនីមួយៗ អ៊ិនកូដឡើងវិញ ហើយប្រៀបធៀបជាមួយដើម ដើម្បីបង្ហាញចន្លោះ លំដាប់ key និង Base64URL មិនស្តង់ដារ។",
  ),
  purpose: P(
    "A signature covers the exact original bytes. If a library re-serializes the JSON, the token changes and no longer verifies.",
    "ហត្ថលេខាគ្របដណ្តប់បៃដើមពិតប្រាកដ។ បើ library serialize JSON ឡើងវិញ token ប្រែប្រួល ហើយលែងផ្ទៀងផ្ទាត់បាន។",
  ),
  whenToUse: P(
    "Use it when a proxy or library seems to break signatures of tokens it merely forwards.",
    "ប្រើពេល proxy ឬ library ហាក់បីដូចជាធ្វើឱ្យហត្ថលេខារបស់ token ដែលវាគ្រាន់តែបញ្ជូនខូច។",
  ),
  useCase: P(
    "Find out that a gateway pretty-prints the payload JSON, which changes every byte after it.",
    "រកឃើញថា gateway ធ្វើទ្រង់ទ្រាយ JSON របស់ payload ដែលប្តូរគ្រប់បៃបន្ទាប់ពីវា។",
  ),
  options: [textarea("token", { required: true })],
  run: form((o) => {
    const t = parseCompact(o.str("token", null, true) ?? "");
    const [h, p, s] = t.parts;
    const one = (name: string, seg: string, text: string, json: boolean) => {
      const bytes = b64uDecode(seg);
      const canonicalB64 = b64uEncode(bytes) === seg;
      const reencoded = json ? b64uEncodeText(JSON.stringify(JSON.parse(text))) : seg;
      return {
        segment: name,
        base64urlCanonical: canonicalB64,
        utf8RoundTrip: b64uEncodeText(text) === seg,
        jsonReserializesIdentically: json ? reencoded === seg : null,
        reencoded: json && reencoded !== seg ? reencoded : undefined,
        whitespaceInJson: json ? /[\n\r\t]|"\s*:\s|,\s/.test(text) : null,
      };
    };
    const header = one("header", h, t.headerText, true);
    const payload = t.payload !== null ? one("payload", p, t.payloadText, true) : one("payload", p, t.payloadText, false);
    const sigBytes = b64uDecode(s);
    const signature = { segment: "signature", base64urlCanonical: b64uEncode(sigBytes) === s, bytes: sigBytes.length };
    const changed = header.jsonReserializesIdentically === false || payload.jsonReserializesIdentically === false;
    return {
      verification: { performed: false, notice: "Encoding test only. The signature was NOT verified." },
      header,
      payload,
      signature,
      reserializedToken: changed ? `${header.reencoded ?? h}.${payload.reencoded ?? p}.${s}` : t.raw,
      conclusion: changed
        ? "Re-serializing the JSON changes the token: the original signature would NOT verify against the re-serialized segments. Forward tokens byte for byte."
        : "The JSON re-serializes to the identical bytes: no information is lost by decoding and encoding.",
      canonicalNote: "Canonical JSON (RFC 8785) is not used by JWT: the signed bytes are whatever the issuer wrote.",
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256 },
    { token: `${b64uEncodeText('{ "alg": "HS256", "typ": "JWT" }')}.${b64uEncodeText('{\n  "sub": "user-1234"\n}')}.c2ln` },
  ],
  related: "jwt-base64url-encoder-decoder",
  limits: P(
    "Compares segments to this browser's JSON serializer; another library may order or escape differently.",
    "ប្រៀបធៀបផ្នែកជាមួយ JSON serializer នៃកម្មវិធីរុករកនេះ; library ផ្សេងអាចតម្រៀប ឬ escape ខុស។",
  ),
});

// ------------------------------------------------------------------------------------------ compatibility + benchmark
async function loadJose() {
  return import("jose");
}
type JoseMod = Awaited<ReturnType<typeof loadJose>>;
const joseKey = async (jose: JoseMod, jwk: Jwk, alg: string) =>
  jwk.kty === "oct" ? (jwk as never) : await jose.importJWK(jwk as never, alg);

const jwtSignatureCompatibilityTester = tool({
  nameKh: "កម្មវិធីសាកល្បងភាពឆបគ្នានៃហត្ថលេខា JWT",
  family: "testing",
  overview: P(
    "Cross-checks signing algorithms: sign here and verify with the independent jose library, and sign with jose and verify here.",
    "ពិនិត្យឆ្លងក្បួនដោះស្រាយចុះហត្ថលេខា៖ ចុះហត្ថលេខានៅទីនេះ ហើយផ្ទៀងផ្ទាត់ដោយ library jose ឯករាជ្យ និងចុះហត្ថលេខាដោយ jose ហើយផ្ទៀងផ្ទាត់នៅទីនេះ។",
  ),
  purpose: P(
    "Agreement between two implementations is real evidence that tokens will interoperate with other systems.",
    "ការឯកភាពរវាងការអនុវត្តពីរគឺជាភស្តុតាងពិតថា token នឹងធ្វើការជាមួយប្រព័ន្ធផ្សេងបាន។",
  ),
  whenToUse: P(
    "Use it to confirm an algorithm works in this browser before depending on it.",
    "ប្រើដើម្បីបញ្ជាក់ថាក្បួនដោះស្រាយដំណើរការក្នុងកម្មវិធីរុករកនេះ មុនពឹងផ្អែកលើវា។",
  ),
  useCase: P(
    "Check that ES256K and EdDSA tokens made here are accepted by a second implementation.",
    "ពិនិត្យថា token ES256K និង EdDSA ដែលបង្កើតនៅទីនេះត្រូវបានទទួលដោយការអនុវត្តទីពីរ។",
  ),
  options: [text("algorithms", "all")],
  run: form(async (o) => {
    const jose = await loadJose();
    const raw = splitList(o.str("algorithms", "all"));
    const list = raw.length === 0 || raw[0].toLowerCase() === "all" ? Object.keys(ALG_TABLE) : raw.map(algOf);
    if (list.length > 20) failErr("badOption", { name: "algorithms", reason: "too many" });
    const input = utf8("compatibility-test");
    const rows = [];
    for (const alg of list) {
      const priv = demoKeyFor(alg);
      const pub = alg.startsWith("HS") ? priv : (publicJwk(priv) as Jwk);
      const row: Record<string, unknown> = {
        alg,
        ourSignOurVerify: false,
        ourSignIndependentVerify: "n/a",
        independentSignOurVerify: "n/a",
        independent: "jose",
      };
      const sig = await signBytes(alg, priv, input);
      row.ourSignOurVerify = (await verifyBytes(alg, pub, input, sig)).valid;
      const payload = { sub: "compat" };
      if (alg === "ES256K") {
        row.independent = "none: jose and WebCrypto do not implement secp256k1 (only the @noble/curves path is available)";
        rows.push(row);
        continue;
      }
      try {
        const ours = await signWith(alg, "", { typ: "JWT" }, payload);
        const kPub = await joseKey(jose, pub, alg);
        row.ourSignIndependentVerify = !!(await jose.compactVerify(ours.token, kPub as never, { algorithms: [alg] }));
        const theirs = await new jose.SignJWT(payload).setProtectedHeader({ alg }).sign((await joseKey(jose, priv, alg)) as never);
        row.independentSignOurVerify = (
          await verifyCompact(parseCompact(theirs), { keyText: alg.startsWith("HS") ? FX_HS_SECRET : JSON.stringify(pub), allowed: [alg] })
        ).verified;
      } catch (e) {
        row.independent = `jose could not run this algorithm in this browser: ${reasonOf(e).slice(0, 80)}`;
        row.ourSignIndependentVerify = false;
        row.independentSignOurVerify = false;
      }
      rows.push(row);
    }
    const ok = (r: Record<string, unknown>) =>
      r.ourSignOurVerify === true && [r.ourSignIndependentVerify, r.independentSignOurVerify].every((v) => v === true || v === "n/a");
    return {
      method: "Keys are the public demo keys. 'independent' is the jose library, a separate code path from this tool's own signer.",
      results: rows,
      allCompatible: rows.every(ok),
    };
  }),
  samples: [{ algorithms: "all" }, { algorithms: "HS256, RS256, ES256, EdDSA, ES256K" }],
  related: "jwt-signing-algorithm-comparison",
  limits: P(
    "ES256K has no second implementation here, so it is only round-tripped with this tool's own code. An algorithm the browser lacks is reported, not hidden.",
    "ES256K គ្មានការអនុវត្តទីពីរនៅទីនេះ ដូច្នេះវាត្រូវបានសាកល្បងតែជាមួយកូដរបស់ឧបករណ៍នេះ។ ក្បួនដោះស្រាយដែលកម្មវិធីរុករកខ្វះត្រូវបានរាយការណ៍ មិនលាក់។",
  ),
});

const jwtAlgorithmPerformanceBenchmark = tool({
  nameKh: "កម្មវិធីវាស់ល្បឿនក្បួនដោះស្រាយ JWT",
  family: "testing",
  overview: P(
    "Times real sign and verify operations for the algorithms you pick on this device, with a hard time cap so the page never freezes.",
    "វាស់ពេលប្រតិបត្តិការចុះហត្ថលេខា និងផ្ទៀងផ្ទាត់ពិតសម្រាប់ក្បួនដោះស្រាយដែលអ្នកជ្រើសលើឧបករណ៍នេះ ជាមួយដែនកំណត់ពេលតឹងរ៉ឹង ដើម្បីកុំឱ្យទំព័រគាំង។",
  ),
  purpose: P(
    "Shows relative cost: HMAC and EdDSA are fast, RSA signing is slow, RSA verification is fast.",
    "បង្ហាញថ្លៃដើមធៀប៖ HMAC និង EdDSA លឿន ការចុះហត្ថលេខា RSA យឺត ការផ្ទៀងផ្ទាត់ RSA លឿន។",
  ),
  whenToUse: P(
    "Use it when choosing an algorithm for a high-traffic API or a low-power device.",
    "ប្រើពេលជ្រើសក្បួនដោះស្រាយសម្រាប់ API ចរាចរណ៍ខ្ពស់ ឬឧបករណ៍ថាមពលទាប។",
  ),
  useCase: P(
    "Compare RS256 and ES256 verification speed to decide what a gateway should accept.",
    "ប្រៀបធៀបល្បឿនផ្ទៀងផ្ទាត់ RS256 និង ES256 ដើម្បីសម្រេចអ្វីដែល gateway គួរទទួល។",
  ),
  options: [text("algorithms", "HS256,RS256,ES256,EdDSA"), num("iterations", 20, 1, 200)],
  run: form(async (o) => {
    const raw = splitList(o.str("algorithms", "HS256,RS256,ES256,EdDSA"));
    const list = raw.length === 0 || raw[0].toLowerCase() === "all" ? Object.keys(ALG_TABLE) : raw.map(algOf);
    if (list.length > 20) failErr("badOption", { name: "algorithms", reason: "too many" });
    const n = o.int("iterations", 20, 1, 200);
    const input = utf8("benchmark-input-0123456789");
    const budget = 5000;
    const started = performance.now();
    const results = [];
    let truncated = false;
    for (const alg of list) {
      const priv = demoKeyFor(alg);
      const pub = alg.startsWith("HS") ? priv : (publicJwk(priv) as Jwk);
      let sig = await signBytes(alg, priv, input);
      let done = 0;
      let t0 = performance.now();
      for (; done < n && performance.now() - started < budget; done++) sig = await signBytes(alg, priv, input);
      const signMs = done ? (performance.now() - t0) / done : 0;
      let vdone = 0;
      t0 = performance.now();
      for (; vdone < n && performance.now() - started < budget; vdone++) await verifyBytes(alg, pub, input, sig);
      const verifyMs = vdone ? (performance.now() - t0) / vdone : 0;
      if (done < n || vdone < n) truncated = true;
      results.push({
        alg,
        signIterations: done,
        verifyIterations: vdone,
        signMsAvg: Math.round(signMs * 1000) / 1000,
        verifyMsAvg: Math.round(verifyMs * 1000) / 1000,
        signPerSecond: signMs ? Math.round(1000 / signMs) : 0,
        verifyPerSecond: verifyMs ? Math.round(1000 / verifyMs) : 0,
        signatureBytes: sig.length,
      });
    }
    return {
      device:
        "Timings depend on this device, browser and current load. Compare algorithms with each other, not with numbers from other machines.",
      timeCapMs: budget,
      truncatedByCap: truncated,
      results,
      totalMs: Math.round(performance.now() - started),
    };
  }),
  samples: [
    { algorithms: "HS256,ES256", iterations: 3 },
    { algorithms: "RS256,EdDSA", iterations: 2 },
  ],
  random: true,
  related: "jwt-signing-algorithm-comparison",
  limits: P(
    "Measures this browser's crypto (WebCrypto and a JavaScript curve library), not a server library. Results vary from run to run.",
    "វាស់គ្រីបតូក្រាហ្វីនៃកម្មវិធីរុករកនេះ (WebCrypto និង library ខ្សែកោង JavaScript) មិនមែន library ម៉ាស៊ីនមេទេ។ លទ្ធផលប្រែប្រួលរាល់ការដំណើរការ។",
  ),
});

// ------------------------------------------------------------------------------------------ error analysis
interface Rule {
  id: string;
  title: string;
  patterns: RegExp[];
  libraries: string;
  causes: string[];
  fixes: string[];
  checks: string[];
}
export const ERROR_RULES: Rule[] = [
  {
    id: "expired",
    title: "Token expired",
    patterns: [
      /jwt expired/i,
      /TokenExpiredError/i,
      /ExpiredJwtException/i,
      /Signature has expired/i,
      /ExpiredSignatureError/i,
      /IDX10223/i,
      /token is expired/i,
      /Jwt is expired/i,
      /exp claim/i,
      /token has expired/i,
    ],
    libraries: "jsonwebtoken, PyJWT, jjwt, .NET, golang-jwt, jose",
    causes: [
      "exp is in the past on the verifier's clock.",
      "The client kept using an access token without refreshing it.",
      "The two machines' clocks differ by more than the allowed skew.",
    ],
    fixes: [
      "Refresh the token before exp (at about 80 percent of its life).",
      "Synchronize clocks with NTP and allow a small skew (60 seconds at most).",
      "Check exp is in seconds, not milliseconds.",
    ],
    checks: ["Decode the token and read exp.", "Compare with the server time in UTC.", "Use the remaining lifetime calculator."],
  },
  {
    id: "not-yet-valid",
    title: "Token not valid yet (nbf or iat in the future)",
    patterns: [
      /jwt not active/i,
      /NotBeforeError/i,
      /ImmatureSignatureError/i,
      /not yet valid/i,
      /IDX10222/i,
      /nbf/i,
      /Token used before issued/i,
      /iat.*future/i,
      /issued in the future/i,
      /Token is not valid yet/i,
    ],
    libraries: "jsonwebtoken, PyJWT, .NET, golang-jwt, jose",
    causes: [
      "The verifier's clock is behind the issuer's clock.",
      "nbf or iat was set in the future on purpose or by a time-zone mistake.",
    ],
    fixes: ["Fix clock drift with NTP.", "Allow a small clock skew.", "Issue nbf equal to iat unless a delay is intended."],
    checks: ["Decode nbf and iat and compare with the verifier's UTC time."],
  },
  {
    id: "bad-signature",
    title: "Signature does not verify",
    patterns: [
      /invalid signature/i,
      /signature verification failed/i,
      /SignatureVerificationFailed/i,
      /JWSInvalidSignature/i,
      /signature is invalid/i,
      /IDX10511/i,
      /IDX10503/i,
      /JwtSignatureException/i,
      /crypto\/rsa: verification error/i,
      /signature mismatch/i,
      /Signature verification raised/i,
      /InvalidSignatureError/i,
      /JWS signature verification failed/i,
    ],
    libraries: "jsonwebtoken, jose, PyJWT, jjwt, .NET, golang-jwt, Spring",
    causes: [
      "The verifier uses a different key or secret than the issuer signed with.",
      "The key rotated and the verifier has an old JWKS.",
      "The token was modified or re-serialized after signing.",
      "The secret was read with a different encoding (UTF-8 text versus Base64).",
      "A proxy or log pipeline changed the token (whitespace, truncation, URL decoding).",
    ],
    fixes: [
      "Verify with the issuer's current public key or JWKS, selecting by kid.",
      "Check the secret encoding on both sides.",
      "Forward the token byte for byte; compare its length at both ends.",
    ],
    checks: [
      "Verify the token in the verification playground with the expected key.",
      "Compare the header kid with your key set.",
      "Run the encoding round-trip tester.",
    ],
  },
  {
    id: "malformed",
    title: "Malformed token",
    patterns: [
      /jwt malformed/i,
      /Not enough segments/i,
      /DecodeError/i,
      /MalformedJwtException/i,
      /IDX12709/i,
      /IDX14100/i,
      /invalid number of segments/i,
      /token contains an invalid number of segments/i,
      /compact JWS/i,
      /JWSInvalid/i,
      /Invalid token/i,
      /segments/i,
    ],
    libraries: "jsonwebtoken, PyJWT, jjwt, .NET, golang-jwt, jose",
    causes: [
      "The value is not a JWT (an opaque token, an empty string or the word undefined).",
      "The Bearer prefix, quotes or line breaks are still in the string.",
      "The token was truncated by a header size limit or a copy mistake.",
    ],
    fixes: [
      "Send only the three dot-separated parts after Authorization: Bearer.",
      "Make sure the client really stores a JWT and not an opaque token.",
      "Raise header size limits if the token is long.",
    ],
    checks: ["Run the token structure validator.", "Count the dots: a signed JWT has exactly two, a JWE has four."],
  },
  {
    id: "audience",
    title: "Audience mismatch",
    patterns: [
      /jwt audience invalid/i,
      /InvalidAudienceError/i,
      /Invalid audience/i,
      /IDX10214/i,
      /aud claim/i,
      /audience.*(not|invalid|mismatch)/i,
      /InvalidAudience/i,
    ],
    libraries: "jsonwebtoken, PyJWT, jjwt, .NET, golang-jwt, jose, Spring Security",
    causes: [
      "aud of the token does not contain the value your service expects.",
      "aud is an array and the verifier compares it as a string, or the reverse.",
      "The client requested a token for a different API or resource.",
    ],
    fixes: [
      "Request the token with the right audience or resource parameter.",
      "Configure the verifier with the exact audience string (no trailing slash difference).",
      "Accept either a string or an array of strings in your own code.",
    ],
    checks: ["Decode aud and compare it character by character with your configured value."],
  },
  {
    id: "issuer",
    title: "Issuer mismatch",
    patterns: [
      /jwt issuer invalid/i,
      /InvalidIssuerError/i,
      /Invalid issuer/i,
      /IDX10205/i,
      /iss claim/i,
      /issuer.*(not|invalid|mismatch)/i,
      /InvalidIssuer/i,
    ],
    libraries: "jsonwebtoken, PyJWT, jjwt, .NET, golang-jwt, jose, Spring Security",
    causes: [
      "iss differs from the configured issuer (http versus https, trailing slash, tenant or realm name).",
      "The token comes from another environment.",
    ],
    fixes: [
      "Use the exact iss value from the provider's discovery document.",
      "Do not normalize or lower-case iss: compare it as an exact string.",
    ],
    checks: ["Decode iss and compare with the issuer in /.well-known/openid-configuration."],
  },
  {
    id: "alg-not-allowed",
    title: "Algorithm not allowed or mismatched",
    patterns: [
      /invalid algorithm/i,
      /algorithm not allowed/i,
      /alg.*not allowed/i,
      /IDX10518/i,
      /InvalidAlgorithmError/i,
      /unexpected signing method/i,
      /JOSEAlgNotAllowed/i,
      /"alg" .*not.*allowed/i,
      /Unsupported algorithm/i,
      /signing method .* is invalid/i,
    ],
    libraries: "jsonwebtoken, PyJWT, golang-jwt, jose",
    causes: [
      "The token header alg is not in the allow-list the verifier set (a correct, secure rejection).",
      "The issuer switched, for example from HS256 to RS256.",
      "An HMAC secret is being used with an RSA token or the reverse.",
    ],
    fixes: [
      "Set the expected algorithm explicitly on the verifier.",
      "Align issuer and verifier on one algorithm.",
      "Never widen the list just to make an error disappear.",
    ],
    checks: ["Compare the header alg with your allow-list.", "Run the algorithm compatibility checker."],
  },
  {
    id: "alg-none",
    title: "Unsigned token (alg none)",
    patterns: [/alg.{0,12}none/i, /unsigned/i, /none algorithm/i, /JWS is unsecured/i],
    libraries: "all",
    causes: ["The token was created without a signature, possibly as an attack."],
    fixes: ["Reject alg none always.", "Require a signature and an explicit allowed algorithm."],
    checks: ["Run the unsigned token detector."],
  },
  {
    id: "kid",
    title: "Key not found (kid)",
    patterns: [
      /no matching key/i,
      /JWKSNoMatchingKey/i,
      /kid/i,
      /Unable to find a signing key/i,
      /IDX10501/i,
      /IDX10516/i,
      /Unable to find key/i,
      /key.*not found/i,
      /JWKSNoMatchingKey/i,
      /no key found/i,
    ],
    libraries: "jose, jsonwebtoken (jwks-rsa), .NET, Spring Security, Go",
    causes: [
      "The token's kid is not in the JWKS the verifier cached (key rotation).",
      "The verifier fetched the JWKS of the wrong issuer or environment.",
      "The token has no kid and the JWKS has several keys.",
    ],
    fixes: [
      "Refresh the JWKS cache when an unknown kid appears (rate limited).",
      "Check the jwks_uri of the issuer.",
      "Issue tokens with a kid.",
    ],
    checks: ["Decode the header kid.", "Search it in the JWKS with the JWKS key finder."],
  },
  {
    id: "no-key",
    title: "No key or secret configured",
    patterns: [
      /secretOrPublicKey must be provided/i,
      /secret or public key must be provided/i,
      /secret must be provided/i,
      /Key must not be null/i,
      /IDX10500/i,
      /no key/i,
      /Signing key.*(null|missing)/i,
      /key is empty/i,
      /JWT secret.*(empty|missing)/i,
    ],
    libraries: "jsonwebtoken, PyJWT, jjwt, .NET",
    causes: ["An environment variable holding the secret or key is unset.", "The key file path is wrong or empty."],
    fixes: ["Check the configuration is loaded before the verifier is created.", "Fail at startup when the key is missing."],
    checks: ["Log whether the key variable is set (never its value)."],
  },
  {
    id: "weak-key",
    title: "Key too short",
    patterns: [
      /WeakKeyException/i,
      /key size/i,
      /too short/i,
      /IDX10653/i,
      /IDX10720/i,
      /HMAC key.*(short|small)/i,
      /minimum.*bits/i,
      /not secure enough/i,
    ],
    libraries: "jjwt, .NET, jose, PyJWT",
    causes: ["An HS256 secret has fewer than 256 bits (RFC 7518 section 3.2).", "An RSA key is smaller than 2048 bits."],
    fixes: ["Generate a 256-bit or longer random secret.", "Use RSA 2048 bits or more."],
    checks: ["Use the secret strength analyzer."],
  },
  {
    id: "base64",
    title: "Base64URL decoding problem",
    patterns: [
      /Incorrect padding/i,
      /Invalid base64/i,
      /Illegal base64 character/i,
      /IDX10400/i,
      /IDX12723/i,
      /base64url/i,
      /Invalid character.*base64/i,
      /InvalidCharacterError/i,
    ],
    libraries: "PyJWT, jjwt, .NET, jose",
    causes: [
      "The token was altered by URL encoding, padding (=) or the standard alphabet (+ and /).",
      "A secret given as Base64 is being read as text, or the reverse.",
    ],
    fixes: ["Pass the token unchanged; JWT uses unpadded Base64URL.", "Decide once whether the HMAC secret is text or Base64."],
    checks: ["Run the Base64URL validator."],
  },
  {
    id: "typ",
    title: "Unexpected token type (typ)",
    patterns: [/typ/i, /Unexpected "typ"/i, /JWTInvalid.*typ/i, /expected type/i],
    libraries: "jose, Spring Security, .NET",
    causes: ["An ID token or refresh token is being sent where an access token is expected (RFC 8725 token confusion)."],
    fixes: ["Send the correct kind of token to each endpoint.", "Verify typ (for example at+jwt) on the server."],
    checks: ["Decode the header typ and the aud of the token."],
  },
  {
    id: "jwks-fetch",
    title: "JWKS or discovery fetch failed",
    patterns: [
      /ECONNREFUSED/i,
      /ENOTFOUND/i,
      /getaddrinfo/i,
      /certificate/i,
      /jwks.*(fetch|download|load|retriev)/i,
      /Unable to retrieve/i,
      /IDX20803/i,
      /IDX20804/i,
      /SSL/i,
      /timeout/i,
    ],
    libraries: "jwks-rsa, .NET, Spring Security, Go",
    causes: ["The service cannot reach the issuer's jwks_uri (network policy, DNS, proxy).", "A TLS certificate problem or a wrong URL."],
    fixes: [
      "Test the jwks_uri from the same container or host.",
      "Cache JWKS, but refresh on unknown kid.",
      "Fix the proxy or trust store.",
    ],
    checks: ["curl the jwks_uri from the service's own network."],
  },
  {
    id: "issued-at",
    title: "Token too old (max age)",
    patterns: [/maxAge/i, /max age/i, /older than/i, /too old/i],
    libraries: "jsonwebtoken, jose",
    causes: ["The verifier enforces a maximum age and the token is older than it."],
    fixes: ["Request a new token or raise maxAge consciously."],
    checks: ["Use the issued-at calculator."],
  },
  {
    id: "clock-skew",
    title: "Clock skew",
    patterns: [/clock skew/i, /ClockSkew/i, /leeway/i, /clock tolerance/i, /clockTolerance/i],
    libraries: "all",
    causes: ["The issuer and verifier clocks disagree by more than the tolerance."],
    fixes: ["Run NTP on every host.", "Allow a small tolerance (60 seconds is common; more hides problems)."],
    checks: ["Compare iat with the verifier's UTC time."],
  },
];

function redact(s: string): string {
  return s
    .replace(/eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]*\.?[A-Za-z0-9_-]*/g, "[JWT]")
    .replace(/[A-Za-z0-9+/_-]{40,}/g, "[LONG-VALUE]")
    .slice(0, 300);
}

const jwtAuthenticationErrorAnalyzer = tool({
  nameKh: "កម្មវិធីវិភាគកំហុសផ្ទៀងផ្ទាត់ JWT",
  family: "testing",
  overview: P(
    "Reads an error message or log line from a JWT library and explains the likely causes, fixes and checks, recognizing messages from jsonwebtoken, jose, PyJWT, jjwt, .NET, Spring and Go.",
    "អានសារកំហុស ឬបន្ទាត់ log ពី library JWT ហើយពន្យល់មូលហេតុ ដំណោះស្រាយ និងការត្រួតពិនិត្យដែលអាចកើតមាន ដោយស្គាល់សារពី jsonwebtoken, jose, PyJWT, jjwt, .NET, Spring និង Go។",
  ),
  purpose: P(
    "When you also paste the token, the tool runs real checks on it and tells you whether the symptom is actually visible in the token.",
    "ពេលអ្នកបិទភ្ជាប់ token ផងដែរ ឧបករណ៍ដំណើរការការត្រួតពិនិត្យពិតលើវា ហើយប្រាប់ថារោគសញ្ញាអាចមើលឃើញក្នុង token ឬអត់។",
  ),
  whenToUse: P("Use it when a 401 or a library exception is unclear.", "ប្រើពេល 401 ឬ exception របស់ library មិនច្បាស់លាស់។"),
  useCase: P(
    "Paste 'JsonWebTokenError: invalid signature' and a token to learn whether the key, the encoding or the token is at fault.",
    "បិទភ្ជាប់ 'JsonWebTokenError: invalid signature' និង token ដើម្បីដឹងថាកូនសោ ការអ៊ិនកូដ ឬ token ជាមូលហេតុ។",
  ),
  options: [textarea("error", { required: true }), textarea("token"), text("now", "")],
  run: form((o) => {
    const err = o.str("error", null, true) ?? "";
    if (err.length > 20000) failErr("tooLarge", { limit: "20,000 characters" });
    const matches = ERROR_RULES.map((r) => ({ r, hits: r.patterns.filter((p) => p.test(err)).length }))
      .filter((m) => m.hits > 0)
      .sort((a, b) => b.hits - a.hits);
    const strong = matches.filter((m) =>
      m.r.id !== "kid" && m.r.id !== "typ" && m.r.id !== "malformed" && m.r.id !== "not-yet-valid" ? true : m.hits >= 1,
    );
    const tokenIn = o.str("token", null);
    let tokenChecks: unknown = null;
    if (tokenIn && tokenIn.trim()) {
      const now = nowOf(o);
      const t = parseCompact(tokenIn);
      const d = decodeReport(t, now);
      const checks = checkClaims(t.payload, { now, requireExp: true });
      tokenChecks = {
        verification: d.verification,
        algorithm: d.signature.algorithm,
        kid: t.header.kid ?? null,
        claimChecks: checks,
        headerWarnings: d.warnings,
        note: "These checks come from the token alone. A signature problem can only be tested with the key.",
      };
    }
    return {
      input: {
        characters: err.length,
        preview: redact(err),
        note: "Tokens and long values in the preview are redacted. Nothing was stored or sent.",
      },
      matches: strong.slice(0, 5).map((m) => ({
        id: m.r.id,
        title: m.r.title,
        confidence: m.hits >= 2 ? "high" : "medium",
        libraries: m.r.libraries,
        likelyCauses: m.r.causes,
        fixes: m.r.fixes,
        checksToRun: m.r.checks,
      })),
      recognized: strong.length > 0,
      ...(strong.length === 0
        ? {
            advice: "No known pattern matched. Decode the token, check alg, kid, iss, aud, exp and nbf, then verify with the expected key.",
          }
        : {}),
      tokenChecks,
    };
  }),
  samples: [
    { error: "JsonWebTokenError: invalid signature", token: FX_TOKENS.HS256, now: NOW },
    {
      error:
        "io.jsonwebtoken.ExpiredJwtException: JWT expired at 2030-03-17T18:46:40Z. Current time: 2030-03-17T19:00:00Z\nIDX10214: Audience validation failed.",
      token: FX_TOKENS.expired,
      now: NOW,
    },
  ],
  related: "jwt-error-troubleshooter",
  limits: P(
    "Pattern matching on common library messages (about 16 known causes). Messages from custom wrappers may not match. Report text is in English.",
    "ផ្គូផ្គងលំនាំលើសារ library ទូទៅ (មូលហេតុដែលស្គាល់ប្រហែល 16)។ សារពី wrapper ផ្ទាល់ខ្លួនអាចមិនត្រូវគ្នា។ អត្ថបទរបាយការណ៍ជាភាសាអង់គ្លេស។",
  ),
});

const SYMPTOMS = [
  "invalid-signature",
  "expired",
  "not-yet-valid",
  "wrong-audience",
  "wrong-issuer",
  "algorithm-rejected",
  "kid-not-found",
  "malformed",
  "works-locally-fails-in-production",
  "random-401-after-some-minutes",
] as const;
const FOCUS: Record<(typeof SYMPTOMS)[number], string[]> = {
  "invalid-signature": ["structure", "algorithm", "kid", "signature"],
  expired: ["claims-time", "clock"],
  "not-yet-valid": ["claims-time", "clock"],
  "wrong-audience": ["claims-aud"],
  "wrong-issuer": ["claims-iss"],
  "algorithm-rejected": ["algorithm"],
  "kid-not-found": ["kid"],
  malformed: ["structure"],
  "works-locally-fails-in-production": ["signature", "kid", "claims-iss", "claims-aud", "clock"],
  "random-401-after-some-minutes": ["claims-time", "clock"],
};

const jwtErrorTroubleshooter = tool({
  nameKh: "កម្មវិធីដោះស្រាយបញ្ហា JWT",
  family: "testing",
  overview: P(
    "A guided checklist: pick the symptom, optionally paste the token, key and expectations, and get ordered checks with a real pass or fail for each.",
    "បញ្ជីត្រួតពិនិត្យដែលមានការណែនាំ៖ ជ្រើសរោគសញ្ញា បិទភ្ជាប់ token កូនសោ និងការរំពឹងទុកជាជម្រើស ហើយទទួលការត្រួតពិនិត្យតាមលំដាប់ ជាមួយលទ្ធផលជាប់ ឬធ្លាក់ពិតសម្រាប់នីមួយៗ។",
  ),
  purpose: P(
    "Finds the first thing that is actually wrong: structure, algorithm, key id, signature, time claims, issuer, audience.",
    "រកអ្វីដែលខុសពិតមុនគេ៖ រចនាសម្ព័ន្ធ ក្បួនដោះស្រាយ លេខសម្គាល់កូនសោ ហត្ថលេខា claims ពេលវេលា issuer audience។",
  ),
  whenToUse: P(
    "Use it when you know the symptom (for example 401 after 15 minutes) but not the cause.",
    "ប្រើពេលអ្នកដឹងរោគសញ្ញា (ឧទាហរណ៍ 401 ក្រោយ 15 នាទី) ប៉ុន្តែមិនដឹងមូលហេតុ។",
  ),
  useCase: P(
    "Paste a rejected token and your JWKS: the checklist shows whether kid, signature or aud is the first failure.",
    "បិទភ្ជាប់ token ដែលត្រូវបានបដិសេធ និង JWKS របស់អ្នក៖ បញ្ជីត្រួតពិនិត្យបង្ហាញថា kid ហត្ថលេខា ឬ aud ជាការបរាជ័យដំបូង។",
  ),
  options: [
    select("symptom", [...SYMPTOMS], "invalid-signature"),
    textarea("token"),
    textarea("key"),
    text("allowedAlgorithms", ""),
    text("issuer", ""),
    text("audience", ""),
    text("now", ""),
    num("clockSkew", 60, 0, 86400),
  ],
  run: form(async (o) => {
    const symptom = o.choice("symptom", SYMPTOMS, "invalid-signature");
    const focus = new Set(FOCUS[symptom]);
    const steps: { step: string; relevant: boolean; result: "pass" | "fail" | "skip" | "info"; detail: string }[] = [];
    const add = (step: string, result: "pass" | "fail" | "skip" | "info", detail: string) =>
      steps.push({ step, relevant: focus.has(step), result, detail });
    const tokenIn = (o.str("token", null) ?? "").trim();
    if (!tokenIn) {
      return {
        symptom,
        note: "No token was given, so no check could run. Paste the rejected token to get real results.",
        generalChecklist: [
          "Is it a three-part JWT? (jwt-token-structure-validator)",
          "Is alg allowed by the verifier?",
          "Does kid exist in the verifier's key set?",
          "Does the signature verify with the issuer's current key?",
          "Are exp, nbf and iat right in UTC?",
          "Do iss and aud match exactly?",
          "Do client and server clocks agree?",
        ],
      };
    }
    const now = nowOf(o);
    let t: ReturnType<typeof parseCompact>;
    try {
      t = parseCompact(tokenIn);
    } catch (e) {
      add("structure", "fail", reasonOf(e));
      return {
        symptom,
        firstFailure: steps[0],
        steps,
        mostLikelyCause:
          "The value is not a well-formed compact JWT. Send exactly header.payload.signature without Bearer, quotes or line breaks.",
      };
    }
    add("structure", "pass", "Three Base64URL parts with a JSON header.");
    const alg = typeof t.header.alg === "string" ? t.header.alg : "";
    const allowed = splitList(o.str("allowedAlgorithms", null));
    if (alg.toLowerCase() === "none" || t.unsecured) add("algorithm", "fail", "Unsigned token (alg none): must always be rejected.");
    else if (!(alg in ALG_TABLE))
      add("algorithm", "fail", `alg ${JSON.stringify(alg).slice(0, 30)} is not a supported signature algorithm.`);
    else if (allowed.length && !allowed.includes(alg))
      add("algorithm", "fail", `alg ${alg} is not in your allowed list (${allowed.join(", ")}).`);
    else add("algorithm", "pass", `alg ${alg}${allowed.length ? " is allowed" : " is a supported signature algorithm"}.`);
    const keyText = (o.str("key", null) ?? "").trim();
    let keys: { kid?: string }[] = [];
    if (keyText) {
      try {
        const { parseKeys } = await import("../core/keys");
        keys = parseKeys(keyText);
      } catch (e) {
        add("signature", "fail", `The key could not be read: ${reasonOf(e)}`);
      }
    }
    const kid = typeof t.header.kid === "string" ? t.header.kid : null;
    if (keys.length > 1 || (keys.length === 1 && kid))
      add(
        "kid",
        kid && keys.some((k) => k.kid === kid) ? "pass" : keys.length > 1 && !kid ? "fail" : kid ? "fail" : "info",
        kid
          ? keys.some((k) => k.kid === kid)
            ? `kid ${kid} found in the key set.`
            : `kid ${kid.slice(0, 40)} is NOT in the key set (rotation or wrong environment).`
          : "The token has no kid but the key set has several keys.",
      );
    else
      add("kid", "info", kid ? `Header kid is ${kid.slice(0, 40)}. Paste your JWKS in the key box to check it.` : "The token has no kid.");
    if (keys.length && !steps.some((s) => s.step === "signature")) {
      try {
        const v = await verifyCompact(t, { keyText, allowed: allowed.length ? allowed : undefined });
        add(
          "signature",
          v.verified ? "pass" : "fail",
          v.verified
            ? "Signature verifies with the key."
            : (v.findings.find((f) => f.severity === "error")?.message ?? v.reason ?? "The signature does not verify with this key."),
        );
      } catch (e) {
        add("signature", "fail", reasonOf(e));
      }
    } else if (!keys.length) add("signature", "skip", "No key given: signature not tested.");
    const skew = o.int("clockSkew", 60, 0, 86400);
    const claimChecks = checkClaims(t.payload, {
      now,
      skew,
      issuer: splitList(o.str("issuer", null)),
      audience: splitList(o.str("audience", null)),
      requireExp: true,
    });
    const pick = (ids: string[]) => claimChecks.filter((c) => ids.includes(c.id));
    for (const c of pick(["exp", "exp-present", "nbf", "iat", "lifetime", "exp-millis", "nbf-exp"]))
      add("claims-time", c.status === "fail" ? "fail" : c.status === "warn" ? "fail" : "pass", c.message);
    for (const c of pick(["iss", "iss-present"]))
      add("claims-iss", c.status === "fail" ? "fail" : c.status === "info" ? "info" : "pass", c.message);
    for (const c of pick(["aud", "aud-present"]))
      add("claims-aud", c.status === "fail" ? "fail" : c.status === "info" ? "info" : "pass", c.message);
    const iat = typeof (t.payload as JsonObject | null)?.iat === "number" ? ((t.payload as JsonObject).iat as number) : null;
    add(
      "clock",
      iat !== null && iat > now + skew ? "fail" : "info",
      iat !== null && iat > now + skew
        ? `iat is ${humanDuration(iat - now)} ahead of this clock: clock drift.`
        : `Checked at ${new Date(now * 1000).toISOString()}. Compare this with the verifier's clock (NTP).`,
    );
    const order = (s: { relevant: boolean; result: string }) => (s.result === "fail" ? 0 : 1) + (s.relevant ? 0 : 2);
    const first = [...steps].sort((a, b) => order(a) - order(b)).find((s) => s.result === "fail");
    return {
      symptom,
      steps,
      summary: { failed: steps.filter((s) => s.result === "fail").length, passed: steps.filter((s) => s.result === "pass").length },
      firstFailure: first ?? null,
      mostLikelyCause: first
        ? `${first.step}: ${first.detail}`
        : "Nothing in the token itself explains the symptom. Check the verifier configuration (key, issuer, audience, clock) and where the token is altered in transit.",
    };
  }),
  samples: [
    { symptom: "expired", token: FX_TOKENS.expired, allowedAlgorithms: "HS256", issuer: ISS, audience: AUD, now: NOW },
    {
      symptom: "invalid-signature",
      token: FX_TOKENS.RS256,
      key: JSON.stringify(FX_KEYS.rsa.publicJwk),
      allowedAlgorithms: "RS256",
      audience: "https://other.example.test",
      now: NOW,
    },
  ],
  related: "jwt-authentication-error-analyzer",
  limits: P(
    "Runs the checks this browser can run on the pasted token and key. It cannot see your server configuration. Report text is in English.",
    "ដំណើរការការត្រួតពិនិត្យដែលកម្មវិធីរុករកអាចធ្វើលើ token និងកូនសោដែលបានបិទភ្ជាប់។ វាមិនអាចឃើញការកំណត់ម៉ាស៊ីនមេរបស់អ្នកទេ។ អត្ថបទរបាយការណ៍ជាភាសាអង់គ្លេស។",
  ),
});

export const testingTools: Record<string, JwtTool> = {
  "jwt-playground": jwtPlayground,
  "jwt-signing-playground": jwtSigningPlayground,
  "jwt-verification-playground": jwtVerificationPlayground,
  "jwt-claims-playground": jwtClaimsPlayground,
  "jwt-authentication-flow-simulator": authenticationFlowSimulator,
  "jwt-access-and-refresh-token-simulator": accessAndRefreshSimulator,
  "jwt-sample-token-generator": sampleTokenGenerator,
  "jwt-test-case-generator": jwtTestCaseGenerator,
  "jwt-mock-token-generator": jwtMockTokenGenerator,
  "jwt-expired-token-generator": jwtExpiredTokenGenerator,
  "jwt-invalid-token-generator": jwtInvalidTokenGenerator,
  "jwt-token-comparison-tester": jwtTokenComparisonTester,
  "jwt-signature-compatibility-tester": jwtSignatureCompatibilityTester,
  "jwt-encoding-round-trip-tester": jwtEncodingRoundTripTester,
  "jwt-algorithm-performance-benchmark": jwtAlgorithmPerformanceBenchmark,
  "jwt-authentication-error-analyzer": jwtAuthenticationErrorAnalyzer,
  "jwt-error-troubleshooter": jwtErrorTroubleshooter,
};
