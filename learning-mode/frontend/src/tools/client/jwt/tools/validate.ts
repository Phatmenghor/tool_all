/* Group: JWT Validation & Verification (15 tools). Every tool here either verifies the signature or says clearly that it did not. */
import { Opts } from "../../shared/opts";
import { MAX_TOKEN_CHARS } from "../core/bytes";
import { checkClaims, ck, isoUtc, nowSeconds, parseDuration, verdictOf, type Check, type ClaimRules } from "../core/claims";
import { reasonOf, type Pair } from "../core/errors";
import { FX_HS_SECRET, FX_JWKS_TEXT, FX_KEYS, FX_NOW, FX_TOKENS } from "../core/fixtures";
import { isObject, parseCompact, verifyCompact, type CompactParts, type VerifyOutcome } from "../core/jwt";
import { parseKeys, type Jwk } from "../core/keys";
import { ALG_TABLE } from "../core/sign";
import { bool, form, num, text, textarea, type JwtOption, type JwtTool } from "../core/spec";
import {
  algorithmChecks,
  allowedOf,
  headerChecks,
  keyReadOf,
  listOf,
  notVerified,
  payloadChecks,
  SECRET_ENCODINGS,
  structureChecks,
  verdictReport,
  verifyChecks,
  verificationInfo,
} from "../core/validate-lib";
import { select } from "../core/spec";

const P = (en: string, kh: string): Pair => [en, kh];
const NOW = String(FX_NOW + 600);
const NOTICE_DECODED = "The signature was NOT verified: the checks below read the token as-is. Add the key to verify it too.";

const rawIn = (o: Opts): string => o.str("token", null, true, null, MAX_TOKEN_CHARS)!;
const nowOf = (o: Opts) => nowSeconds(o.str("now", ""));
const encOpt = select("secretEncoding", SECRET_ENCODINGS, "utf8");
const keyReq = textarea("key", { required: true });
const keyOpt = textarea("key");
const kidOpt = text("kid", "");
const allowOpt = text("allowedAlgorithms", "");
const tokenReq = textarea("token", { required: true });
const nowOpt = text("now", "");
const skewOpt = num("clockSkew", 60, 0, 86400);
const reqBool = (name: string, def: boolean) => bool(name, def);
const VERIFY_HINT = `node -e "const [h,p,s]=process.argv[1].split('.');console.log(require('crypto').createHmac('sha256',process.argv[2]).update(h+'.'+p).digest('base64url')===s)" "$TOKEN" "$SECRET"`;
const HS_LABEL = P(
  "Recompute an HS256 signature with Node.js (prints true when it matches)",
  "គណនាហត្ថលេខា HS256 ឡើងវិញដោយ Node.js (បោះពុម្ព true ពេលត្រូវគ្នា)",
);

function rulesOf(o: Opts): ClaimRules {
  const life = o.str("maxLifetime", "");
  return {
    now: nowOf(o),
    skew: o.int("clockSkew", 60, 0, 86400),
    issuer: listOf(o.str("issuer", "")),
    audience: listOf(o.str("audience", "")),
    subject: listOf(o.str("subject", "")),
    requireExp: o.bool("requireExp", true),
    requireIat: o.bool("requireIat", false),
    requireNbf: o.bool("requireNbf", false),
    requireJti: o.bool("requireJti", false),
    maxLifetime: life ? parseDuration(life, "maxLifetime") : undefined,
  };
}

async function verifyWith(o: Opts, t: CompactParts, keyText: string): Promise<VerifyOutcome> {
  const allowed = allowedOf(o);
  return verifyCompact(t, {
    keyText,
    keyRead: keyReadOf(o),
    kid: o.str("kid", "") || undefined,
    allowed: allowed.length ? allowed : undefined,
  });
}

/** Structure first: a malformed token yields a report of failures instead of an exception. */
function structureGate(raw: string): { fail: Check[] | null; checks: Check[] } {
  const s = structureChecks(raw);
  return { fail: s.checks.some((c) => c.status === "fail") ? s.checks : null, checks: s.checks };
}

// ---------------------------------------------------------------------------------------------- full validators
const validator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ JWT",
  family: "validate",
  overview: P(
    "The complete check: structure, header, signature with your key and allow-list, and every claim, in one report.",
    "ការពិនិត្យពេញលេញ៖ រចនាសម្ព័ន្ធ header ហត្ថលេខាដោយកូនសោ និងបញ្ជីអនុញ្ញាតរបស់អ្នក និង claims ទាំងអស់ ក្នុងរបាយការណ៍តែមួយ។",
  ),
  purpose: P(
    "Decide whether a token should be accepted: it passes only if the signature verifies and the claims are acceptable.",
    "សម្រេចថាគួរទទួល token ឬអត់៖ វាឆ្លងតែនៅពេលហត្ថលេខាត្រូវ និង claims អាចទទួលយកបាន។",
  ),
  whenToUse: P(
    "Use it to test your issuer, key and audience settings the way a resource server would.",
    "ប្រើដើម្បីសាកល្បងការកំណត់ issuer កូនសោ និង audience ដូចម៉ាស៊ីនមេធនធាន។",
  ),
  useCase: P(
    "Confirm that a token from staging verifies with the staging JWKS and the right audience.",
    "បញ្ជាក់ថា token ពី staging ផ្ទៀងផ្ទាត់បានជាមួយ JWKS របស់ staging និង audience ត្រឹមត្រូវ។",
  ),
  options: [
    tokenReq,
    keyReq,
    encOpt,
    kidOpt,
    allowOpt,
    nowOpt,
    skewOpt,
    text("issuer", ""),
    text("audience", ""),
    text("subject", ""),
    reqBool("requireExp", true),
    reqBool("requireIat", false),
    reqBool("requireNbf", false),
    reqBool("requireJti", false),
    text("maxLifetime", ""),
  ],
  run: form(async (o) => {
    const raw = rawIn(o);
    const g = structureGate(raw);
    if (g.fail)
      return verdictReport(g.fail, { verification: notVerified("The token is malformed, so nothing could be verified."), checks: g.fail });
    const t = parseCompact(raw);
    const v = await verifyWith(o, t, o.str("key", null, true, null, 100_000)!);
    const rules = rulesOf(o);
    const checks = [...headerChecks(t.header, t.headerText), ...verifyChecks(v), ...checkClaims(t.payload, rules)];
    return verdictReport(checks, {
      verification: verificationInfo(v),
      accepted: verdictOf(checks).verdict !== "fail",
      evaluatedAt: isoUtc(rules.now),
      clockSkewSeconds: rules.skew,
      checks,
    });
  }),
  samples: [
    { token: FX_TOKENS.HS256, key: FX_HS_SECRET, now: NOW },
    {
      token: FX_TOKENS.RS256,
      key: FX_JWKS_TEXT,
      allowedAlgorithms: "RS256",
      issuer: "https://issuer.example.test",
      audience: "https://api.example.test",
      requireJti: true,
      now: NOW,
    },
  ],
  related: "jwt-signature-validator",
  limits: P(
    "Checks what you configure. It cannot know your revocation list, session state or tenant rules.",
    "ពិនិត្យតាមអ្វីដែលអ្នកកំណត់។ វាមិនដឹងបញ្ជីដកហូត ស្ថានភាពសម័យ ឬច្បាប់ tenant របស់អ្នកទេ។",
  ),
  verifyLabel: HS_LABEL,
  verifyCommand: VERIFY_HINT,
};

const signatureValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ហត្ថលេខា JWT",
  family: "validate",
  overview: P(
    "Verify only the signature, with an allow-list you control. The token header never chooses the algorithm.",
    "ផ្ទៀងផ្ទាត់តែហត្ថលេខា ដោយបញ្ជីអនុញ្ញាតដែលអ្នកគ្រប់គ្រង។ header របស់ token មិនជ្រើសក្បួនទេ។",
  ),
  purpose: P(
    "Answer one question: was this token signed by this key with an accepted algorithm?",
    "ឆ្លើយសំណួរមួយ៖ តើ token នេះត្រូវបានចុះហត្ថលេខាដោយកូនសោនេះ និងក្បួនដែលទទួលយកដែរឬទេ?",
  ),
  whenToUse: P(
    "Use it to isolate signature problems from claim problems during an incident.",
    "ប្រើដើម្បីញែកបញ្ហាហត្ថលេខាពីបញ្ហា claims ក្នុងពេលមានឧប្បត្តិហេតុ។",
  ),
  useCase: P(
    "Check that a JWKS key really verifies a token before debugging the claims.",
    "ពិនិត្យថាកូនសោ JWKS ផ្ទៀងផ្ទាត់ token ពិតមុនដោះស្រាយ claims។",
  ),
  options: [tokenReq, keyReq, encOpt, kidOpt, allowOpt],
  run: form(async (o) => {
    const raw = rawIn(o);
    const g = structureGate(raw);
    if (g.fail)
      return verdictReport(g.fail, { verification: notVerified("The token is malformed, so nothing could be verified."), checks: g.fail });
    const t = parseCompact(raw);
    const v = await verifyWith(o, t, o.str("key", null, true, null, 100_000)!);
    const checks = verifyChecks(v);
    return verdictReport(checks, {
      verification: verificationInfo(v),
      claimsChecked: false,
      note: "Only the signature was checked. The claims (exp, aud, iss ...) were NOT validated.",
      checks,
    });
  }),
  samples: [
    { token: FX_TOKENS.HS256, key: FX_HS_SECRET },
    { token: FX_TOKENS.ES256, key: FX_JWKS_TEXT, allowedAlgorithms: "ES256" },
  ],
  related: "jwt-claims-validator",
  limits: P(
    "A valid signature proves who signed, not that the claims are acceptable. ES, PS and EdDSA are checked with WebCrypto or noble.",
    "ហត្ថលេខាត្រឹមត្រូវបញ្ជាក់អ្នកចុះហត្ថលេខា មិនមែន claims អាចទទួលយកបានទេ។ ES, PS និង EdDSA ត្រូវបានពិនិត្យដោយ WebCrypto ឬ noble។",
  ),
  verifyLabel: HS_LABEL,
  verifyCommand: VERIFY_HINT,
};

const headerValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Header JWT",
  family: "validate",
  overview: P(
    "Check the header against RFC 7515: alg, typ, kid, crit, and dangerous members like jku, x5u and jwk.",
    "ពិនិត្យ header តាម RFC 7515៖ alg, typ, kid, crit និងសមាជិកគ្រោះថ្នាក់ដូចជា jku, x5u និង jwk។",
  ),
  purpose: P(
    "Catch alg none, unknown algorithms, duplicate names and key-injection hazards before verifying.",
    "ចាប់ alg none ក្បួនមិនស្គាល់ ឈ្មោះស្ទួន និងហានិភ័យបញ្ចូលកូនសោ មុនផ្ទៀងផ្ទាត់។",
  ),
  whenToUse: P(
    "Use it as a pre-flight check in a gateway or when reviewing tokens from a new issuer.",
    "ប្រើជាការពិនិត្យមុនក្នុង gateway ឬពេលពិនិត្យ token ពីអ្នកចេញថ្មី។",
  ),
  useCase: P(
    "Find out that a partner token sends a jku URL your service must never fetch.",
    "រកឃើញថា token របស់ដៃគូផ្ញើ URL jku ដែលសេវារបស់អ្នកមិនត្រូវទាញយកទេ។",
  ),
  options: [tokenReq, allowOpt],
  run: form((o) => {
    const t = parseCompact(rawIn(o));
    const allowed = allowedOf(o);
    const checks = [...headerChecks(t.header, t.headerText)];
    if (allowed.length) checks.push(...algorithmChecks(t.header, allowed).filter((c) => c.id === "allowed"));
    return verdictReport(checks, { verification: notVerified(NOTICE_DECODED), header: t.header, checks });
  }),
  samples: [{ token: FX_TOKENS.RS256 }, { token: FX_TOKENS.none, allowedAlgorithms: "HS256,RS256" }],
  related: "jwt-algorithm-validator",
  limits: P("Structure and hazards only. It does not verify the signature.", "តែរចនាសម្ព័ន្ធ និងហានិភ័យប៉ុណ្ណោះ។ វាមិនផ្ទៀងផ្ទាត់ហត្ថលេខាទេ។"),
  verifyLabel: P("Print the header with Node.js", "បោះពុម្ព header ដោយ Node.js"),
  verifyCommand: `node -e "console.log(Buffer.from(process.argv[1].split('.')[0],'base64url').toString())" "$TOKEN"`,
};

const payloadValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Payload JWT",
  family: "validate",
  overview: P(
    "Check that the payload is a JSON object and that registered claims have the right types.",
    "ពិនិត្យថា payload ជា JSON object ហើយ claims ដែលបានចុះបញ្ជីមានប្រភេទត្រឹមត្រូវ។",
  ),
  purpose: P(
    "Find string-vs-number mistakes, millisecond timestamps and duplicate claim names.",
    "រកកំហុសអក្សរជំនួសលេខ ពេលវេលាជាមិល្លីវិនាទី និងឈ្មោះ claim ស្ទួន។",
  ),
  whenToUse: P(
    "Use it when building an issuer, to catch claim type bugs before clients do.",
    "ប្រើពេលបង្កើតអ្នកចេញ ដើម្បីចាប់កំហុសប្រភេទ claim មុនអតិថិជនឃើញ។",
  ),
  useCase: P(
    "Detect exp written in milliseconds (13 digits), which makes the token last forever.",
    "រកឃើញ exp សរសេរជាមិល្លីវិនាទី (13 ខ្ទង់) ដែលធ្វើឱ្យ token មានអាយុរហូត។",
  ),
  options: [tokenReq],
  run: form((o) => {
    const t = parseCompact(rawIn(o));
    const checks = payloadChecks(t.payload, t.payloadText);
    return verdictReport(checks, {
      verification: notVerified(NOTICE_DECODED),
      claimNames: isObject(t.payload) ? Object.keys(t.payload) : [],
      checks,
    });
  }),
  samples: [{ token: FX_TOKENS.HS256 }, { token: FX_TOKENS.minimal }],
  related: "jwt-claims-validator",
  limits: P(
    "Checks types, not meaning. Application-specific claims are not interpreted.",
    "ពិនិត្យប្រភេទ មិនមែនអត្ថន័យទេ។ claims ជាក់លាក់នៃកម្មវិធីមិនត្រូវបានបកស្រាយទេ។",
  ),
  verifyLabel: P("Print the payload with Node.js", "បោះពុម្ព payload ដោយ Node.js"),
  verifyCommand: `node -e "console.log(Buffer.from(process.argv[1].split('.')[1],'base64url').toString())" "$TOKEN"`,
};

const claimOptions: JwtOption[] = [tokenReq, nowOpt, skewOpt];

/** Runs claim checks and optional signature verification for the claim-focused validators. */
function claimTool(
  o: Opts,
  filter: (id: string) => boolean,
  rules: ClaimRules,
  extra: (t: CompactParts, rules: ClaimRules, checks: Check[]) => void = () => {},
) {
  return (async () => {
    const t = parseCompact(rawIn(o));
    const checks = checkClaims(t.payload, rules).filter((c) => filter(c.id));
    extra(t, rules, checks);
    const keyText = o.str("key", "", false, null, 100_000);
    let verification: Record<string, unknown> = notVerified(NOTICE_DECODED);
    if (keyText) {
      const v = await verifyWith(o, t, keyText);
      verification = verificationInfo(v);
      checks.unshift(...verifyChecks(v).filter((c) => c.id === "signature"));
    }
    return verdictReport(checks, { verification, evaluatedAt: isoUtc(rules.now), clockSkewSeconds: rules.skew, checks });
  })();
}
const withKey = (list: JwtOption[]): JwtOption[] => [...list, keyOpt, encOpt, kidOpt, allowOpt];
const starts =
  (...p: string[]) =>
  (id: string) =>
    p.some((x) => id === x || id.startsWith(x + "-"));

const claimsValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Claims JWT",
  family: "validate",
  overview: P(
    "Validate all registered claims (iss, sub, aud, exp, nbf, iat, jti) against your expectations, with a clock skew.",
    "ផ្ទៀងផ្ទាត់ claims ដែលបានចុះបញ្ជីទាំងអស់ (iss, sub, aud, exp, nbf, iat, jti) តាមការរំពឹងរបស់អ្នក ជាមួយ clock skew។",
  ),
  purpose: P(
    "Show every claim problem in one report instead of stopping at the first.",
    "បង្ហាញបញ្ហា claim ទាំងអស់ក្នុងរបាយការណ៍តែមួយ ជំនួសឱ្យឈប់នៅបញ្ហាដំបូង។",
  ),
  whenToUse: P(
    "Use it when the signature is known good and you need to find why a token is refused.",
    "ប្រើពេលដឹងថាហត្ថលេខាល្អ ហើយអ្នកត្រូវរកមូលហេតុដែល token ត្រូវបានបដិសេធ។",
  ),
  useCase: P("See that the token has the wrong aud and is also 2 minutes past exp.", "ឃើញថា token មាន aud ខុស ហើយក៏ហួស exp 2 នាទី។"),
  options: withKey([
    ...claimOptions,
    text("issuer", ""),
    text("audience", ""),
    text("subject", ""),
    reqBool("requireExp", true),
    reqBool("requireIat", false),
    reqBool("requireNbf", false),
    reqBool("requireJti", false),
    text("maxLifetime", ""),
  ]),
  run: form((o) => claimTool(o, () => true, rulesOf(o))),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW, issuer: "https://issuer.example.test", audience: "https://api.example.test" },
    { token: FX_TOKENS.expired, now: NOW, audience: "https://other.example.test", key: FX_HS_SECRET },
  ],
  related: "jwt-validator",
  limits: P(
    "Without a key the claims are read from an unverified token. Compare issuer and audience as exact strings.",
    "បើគ្មានកូនសោ claims ត្រូវបានអានពី token ដែលមិនទាន់ផ្ទៀងផ្ទាត់។ ប្រៀបធៀប issuer និង audience ជាអក្សរពិតប្រាកដ។",
  ),
  verifyLabel: P("Print the payload with Node.js", "បោះពុម្ព payload ដោយ Node.js"),
  verifyCommand: `node -e "console.log(Buffer.from(process.argv[1].split('.')[1],'base64url').toString())" "$TOKEN"`,
};

const algorithmValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ក្បួន JWT",
  family: "validate",
  overview: P(
    "Check the token alg against your allow-list and, optionally, against the key type to expose algorithm confusion.",
    "ពិនិត្យ alg របស់ token ប្រឆាំងនឹងបញ្ជីអនុញ្ញាតរបស់អ្នក និងប្រភេទកូនសោ ដើម្បីបង្ហាញការច្រឡំក្បួន។",
  ),
  purpose: P(
    "Make sure alg is supported, allowed, not none and compatible with the key.",
    "ធានាថា alg ត្រូវបានគាំទ្រ អនុញ្ញាត មិនមែន none និងឆបគ្នានឹងកូនសោ។",
  ),
  whenToUse: P(
    "Use it when configuring a verifier, and when a token with HS256 meets an RSA public key.",
    "ប្រើពេលកំណត់ verifier និងពេល token HS256 ជួបកូនសោសាធារណៈ RSA។",
  ),
  useCase: P(
    "Prove that an HS256 token cannot be accepted by a service that only holds an RSA public key.",
    "បង្ហាញថា token HS256 មិនអាចទទួលយកដោយសេវាដែលមានតែកូនសោសាធារណៈ RSA។",
  ),
  options: [tokenReq, allowOpt, keyOpt, encOpt, kidOpt],
  run: form((o) => {
    const t = parseCompact(rawIn(o));
    const keyText = o.str("key", "", false, null, 100_000);
    let jwk: Jwk | undefined;
    if (keyText) {
      const keys = parseKeys(keyText, keyReadOf(o));
      const kid = o.str("kid", "") || (typeof t.header.kid === "string" ? t.header.kid : undefined);
      jwk = (kid ? keys.find((k) => k.kid === kid) : undefined)?.jwk ?? keys[0].jwk;
    }
    const checks = algorithmChecks(t.header, allowedOf(o), jwk);
    const alg = typeof t.header.alg === "string" ? t.header.alg : null;
    return verdictReport(checks, {
      verification: notVerified(NOTICE_DECODED),
      algorithm: alg,
      details: alg && ALG_TABLE[alg] ? ALG_TABLE[alg] : null,
      checks,
    });
  }),
  samples: [
    { token: FX_TOKENS.RS256, allowedAlgorithms: "RS256,PS256", key: FX_KEYS.rsa.publicPem },
    { token: FX_TOKENS.HS256, allowedAlgorithms: "RS256", key: FX_KEYS.rsa.publicPem },
  ],
  related: "jwt-algorithm-compatibility-checker",
  limits: P(
    "Static check of header and key type; the signature is not verified.",
    "ការពិនិត្យឋិតិវន្តនៃ header និងប្រភេទកូនសោ។ ហត្ថលេខាមិនត្រូវបានផ្ទៀងផ្ទាត់ទេ។",
  ),
  verifyLabel: P("Print the header with Node.js", "បោះពុម្ព header ដោយ Node.js"),
  verifyCommand: `node -e "console.log(Buffer.from(process.argv[1].split('.')[0],'base64url').toString())" "$TOKEN"`,
};

const needExpect = (name: string, list: string[]): Check[] =>
  list.length
    ? []
    : [
        ck(
          `${name}-config`,
          "warn",
          `No expected ${name} was given, so this check validates nothing. Always set the value your service expects.`,
        ),
      ];

const expirationValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ការផុតកំណត់ JWT",
  family: "validate",
  overview: P(
    "Check exp: present, numeric, in seconds, not expired (with skew), and not longer-lived than you allow.",
    "ពិនិត្យ exp៖ មាន ជាលេខ ជាវិនាទី មិនទាន់ផុត (ជាមួយ skew) និងមិនមានអាយុវែងជាងអ្វីដែលអ្នកអនុញ្ញាត។",
  ),
  purpose: P("Answer: is this token still valid at the chosen moment?", "ឆ្លើយថា៖ តើ token នេះនៅមានសុពលភាពនៅពេលដែលបានជ្រើសឬទេ?"),
  whenToUse: P(
    "Use it to explain 401 errors caused by expired tokens or unexpectedly long lifetimes.",
    "ប្រើដើម្បីពន្យល់កំហុស 401 ដែលបណ្តាលមកពី token ផុតកំណត់ ឬអាយុវែងមិនរំពឹង។",
  ),
  useCase: P("Check that access tokens live at most 15 minutes.", "ពិនិត្យថា access token មានអាយុយ៉ាងច្រើន 15 នាទី។"),
  options: withKey([...claimOptions, reqBool("requireExp", true), text("maxLifetime", "")]),
  run: form((o) => claimTool(o, starts("exp", "lifetime", "nbf-exp"), rulesOf(o))),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW, maxLifetime: "15m" },
    { token: FX_TOKENS.expired, now: NOW, clockSkew: 0, key: FX_HS_SECRET },
  ],
  related: "jwt-clock-skew-validator",
  limits: P("Time comes from your device clock unless you set 'now'.", "ពេលវេលាមកពីនាឡិកាឧបករណ៍របស់អ្នក លុះត្រាតែអ្នកកំណត់ 'now'។"),
  verifyLabel: P("Print exp as a date with Node.js", "បោះពុម្ព exp ជាកាលបរិច្ឆេទដោយ Node.js"),
  verifyCommand: `node -e "const p=JSON.parse(Buffer.from(process.argv[1].split('.')[1],'base64url'));console.log(new Date(p.exp*1000).toISOString())" "$TOKEN"`,
};

const issuerValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Issuer JWT",
  family: "validate",
  overview: P(
    "Check iss against the exact issuer(s) you trust. Comparison is by exact string.",
    "ពិនិត្យ iss ប្រឆាំងនឹង issuer ដែលអ្នកទុកចិត្ត។ ការប្រៀបធៀបជាអក្សរពិតប្រាកដ។",
  ),
  purpose: P(
    "Make sure a token was issued by your identity provider and not another tenant.",
    "ធានាថា token ត្រូវបានចេញដោយអ្នកផ្តល់អត្តសញ្ញាណរបស់អ្នក មិនមែន tenant ផ្សេងទេ។",
  ),
  whenToUse: P("Use it when tokens from several tenants or environments could be confused.", "ប្រើពេល token ពី tenant ឬបរិស្ថានច្រើនអាចច្រឡំគ្នា។"),
  useCase: P("Catch a staging token being presented to production by its iss.", "ចាប់ token staging ដែលត្រូវបានបង្ហាញដល់ production តាម iss។"),
  options: withKey([tokenReq, text("issuer", ""), nowOpt]),
  run: form((o) =>
    claimTool(o, starts("iss"), { ...rulesOf(o), requireIss: true } as ClaimRules, (_t, r, c) =>
      c.push(...needExpect("issuer", r.issuer ?? [])),
    ),
  ),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW, issuer: "https://issuer.example.test" },
    { token: FX_TOKENS.HS256, now: NOW, issuer: "https://issuer.example.test/ , https://other.example.test", key: FX_HS_SECRET },
  ],
  related: "jwt-audience-validator",
  limits: P(
    "Trailing slashes and case matter: https://a/ and https://a differ. No discovery document is fetched.",
    "សញ្ញា / នៅចុង និងអក្សរធំតូចសំខាន់៖ https://a/ និង https://a ខុសគ្នា។ គ្មានឯកសារ discovery ត្រូវបានទាញយកទេ។",
  ),
  verifyLabel: P("Print iss with Node.js", "បោះពុម្ព iss ដោយ Node.js"),
  verifyCommand: `node -e "console.log(JSON.parse(Buffer.from(process.argv[1].split('.')[1],'base64url')).iss)" "$TOKEN"`,
};

const audienceValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Audience JWT",
  family: "validate",
  overview: P(
    "Check aud (string or array) contains an audience that identifies your service.",
    "ពិនិត្យថា aud (string ឬ array) មាន audience ដែលកំណត់អត្តសញ្ញាណសេវារបស់អ្នក។",
  ),
  purpose: P(
    "Stop tokens meant for another API from being accepted by yours (confused deputy).",
    "ការពារ token សម្រាប់ API ផ្សេងមិនឱ្យត្រូវបានទទួលដោយ API របស់អ្នក (confused deputy)។",
  ),
  whenToUse: P(
    "Use it for every resource server; a signature alone does not say who the token is for.",
    "ប្រើសម្រាប់ resource server ទាំងអស់៖ ហត្ថលេខាតែមួយមិនប្រាប់ថា token សម្រាប់អ្នកណាទេ។",
  ),
  useCase: P(
    "Reject a token whose aud lists only the billing API when called on the profile API.",
    "បដិសេធ token ដែល aud រាយតែ API billing ពេលហៅលើ API profile។",
  ),
  options: withKey([tokenReq, text("audience", ""), nowOpt]),
  run: form((o) =>
    claimTool(o, starts("aud"), { ...rulesOf(o), requireAud: true } as ClaimRules, (_t, r, c) =>
      c.push(...needExpect("audience", r.audience ?? [])),
    ),
  ),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW, audience: "https://api.example.test" },
    { token: FX_TOKENS.HS256, now: NOW, audience: "https://billing.example.test", key: FX_HS_SECRET },
  ],
  related: "jwt-issuer-validator",
  limits: P("Matches exact strings; it does not resolve URLs or wildcards.", "ត្រូវគ្នាអក្សរពិតប្រាកដ។ វាមិនដោះស្រាយ URL ឬ wildcard ទេ។"),
  verifyLabel: P("Print aud with Node.js", "បោះពុម្ព aud ដោយ Node.js"),
  verifyCommand: `node -e "console.log(JSON.parse(Buffer.from(process.argv[1].split('.')[1],'base64url')).aud)" "$TOKEN"`,
};

const subjectValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Subject JWT",
  family: "validate",
  overview: P(
    "Check sub is present, a non-empty string and, when you give expected values, one of them.",
    "ពិនិត្យថា sub មាន ជា string មិនទទេ ហើយបើអ្នកផ្តល់តម្លៃរំពឹង វាជាមួយក្នុងចំណោមនោះ។",
  ),
  purpose: P(
    "Validate the identity a token is about, for example a service account allow-list.",
    "ផ្ទៀងផ្ទាត់អត្តសញ្ញាណដែល token និយាយអំពី ឧទាហរណ៍បញ្ជីអនុញ្ញាត service account។",
  ),
  whenToUse: P(
    "Use it for machine-to-machine tokens where only known subjects may call.",
    "ប្រើសម្រាប់ token ម៉ាស៊ីនទៅម៉ាស៊ីន ដែលតែ subject ស្គាល់ប៉ុណ្ណោះអាចហៅ។",
  ),
  useCase: P("Confirm that only svc-billing may call the invoice endpoint.", "បញ្ជាក់ថាមានតែ svc-billing ប៉ុណ្ណោះអាចហៅ endpoint វិក្កយបត្រ។"),
  options: withKey([
    tokenReq,
    text("subject", ""),
    nowOpt,
    bool("requireSub", true, {
      label: P("Require sub", "តម្រូវ sub"),
      help: P("Fail when the token has no sub claim.", "បរាជ័យពេល token គ្មាន claim sub។"),
    }),
  ]),
  run: form((o) => claimTool(o, starts("sub"), { ...rulesOf(o), requireSub: o.bool("requireSub", true) })),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW, subject: "user-1234" },
    { token: FX_TOKENS.HS256, now: NOW, subject: "svc-billing,svc-reports", key: FX_HS_SECRET },
  ],
  related: "jwt-claims-validator",
  limits: P("sub is only unique within its issuer; combine it with iss.", "sub មានតែមួយគត់ក្នុង issuer របស់វា៖ ផ្សំវាជាមួយ iss។"),
  verifyLabel: P("Print sub with Node.js", "បោះពុម្ព sub ដោយ Node.js"),
  verifyCommand: `node -e "console.log(JSON.parse(Buffer.from(process.argv[1].split('.')[1],'base64url')).sub)" "$TOKEN"`,
};

const notBeforeValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Not Before JWT",
  family: "validate",
  overview: P(
    "Check nbf: numeric, in seconds, already reached (with skew) and before exp.",
    "ពិនិត្យ nbf៖ ជាលេខ ជាវិនាទី ឈានដល់ហើយ (ជាមួយ skew) និងមុន exp។",
  ),
  purpose: P(
    "Explain 'token not yet valid' errors caused by clock differences.",
    "ពន្យល់កំហុស 'token មិនទាន់មានសុពលភាព' ដែលបណ្តាលមកពីភាពខុសគ្នានាឡិកា។",
  ),
  whenToUse: P(
    "Use it when tokens fail right after being issued, which points to clock skew.",
    "ប្រើពេល token បរាជ័យភ្លាមបន្ទាប់ពីចេញ ដែលបង្ហាញពី clock skew។",
  ),
  useCase: P("Find that the issuer clock is 40 seconds ahead of your server.", "រកឃើញថានាឡិកាអ្នកចេញលឿនជាងម៉ាស៊ីនមេរបស់អ្នក 40 វិនាទី។"),
  options: withKey([...claimOptions, reqBool("requireNbf", false)]),
  run: form((o) => claimTool(o, starts("nbf"), rulesOf(o))),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { token: FX_TOKENS.HS256, now: String(FX_NOW - 30), clockSkew: 0, requireNbf: true, key: FX_HS_SECRET },
  ],
  related: "jwt-clock-skew-validator",
  limits: P("Tokens without nbf pass unless you tick 'Require nbf'.", "token គ្មាន nbf ឆ្លង លុះត្រាតែអ្នកធីក 'តម្រូវ nbf'។"),
  verifyLabel: P("Print nbf as a date with Node.js", "បោះពុម្ព nbf ជាកាលបរិច្ឆេទដោយ Node.js"),
  verifyCommand: `node -e "const p=JSON.parse(Buffer.from(process.argv[1].split('.')[1],'base64url'));console.log(new Date(p.nbf*1000).toISOString())" "$TOKEN"`,
};

const issuedAtValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Issued At JWT",
  family: "validate",
  overview: P(
    "Check iat: numeric, in seconds, not in the future (with skew) and optionally not too old.",
    "ពិនិត្យ iat៖ ជាលេខ ជាវិនាទី មិនស្ថិតក្នុងអនាគត (ជាមួយ skew) និងមិនចាស់ពេកតាមជម្រើស។",
  ),
  purpose: P(
    "Detect forged future dates and tokens older than your policy allows.",
    "រកឃើញកាលបរិច្ឆេទអនាគតក្លែងក្លាយ និង token ចាស់ជាងគោលការណ៍របស់អ្នក។",
  ),
  whenToUse: P(
    "Use it to enforce a maximum token age, for instance for step-up authentication.",
    "ប្រើដើម្បីបង្ខំអាយុ token អតិបរមា ឧទាហរណ៍សម្រាប់ការផ្ទៀងផ្ទាត់កម្រិតខ្ពស់។",
  ),
  useCase: P(
    "Require that a sensitive action uses a token issued within the last 5 minutes.",
    "តម្រូវឱ្យសកម្មភាពរសើបប្រើ token ដែលចេញក្នុង 5 នាទីចុងក្រោយ។",
  ),
  options: withKey([
    ...claimOptions,
    reqBool("requireIat", false),
    text("maxAge", "", {
      label: P("Maximum age", "អាយុអតិបរមា"),
      help: P("Longest allowed now - iat, for example 5m or 1h.", "now - iat វែងបំផុតដែលអនុញ្ញាត ឧទាហរណ៍ 5m ឬ 1h។"),
    }),
  ]),
  run: form((o) => {
    const age = o.str("maxAge", "");
    return claimTool(o, starts("iat", "max-age"), { ...rulesOf(o), maxAge: age ? parseDuration(age, "maxAge") : undefined });
  }),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { token: FX_TOKENS.HS256, now: NOW, maxAge: "5m", requireIat: true, key: FX_HS_SECRET },
  ],
  related: "jwt-clock-skew-validator",
  limits: P(
    "iat is set by the issuer and is only as honest as the signature makes it.",
    "iat ត្រូវបានកំណត់ដោយអ្នកចេញ ហើយគួរទុកចិត្តបានតែតាមហត្ថលេខា។",
  ),
  verifyLabel: P("Print iat as a date with Node.js", "បោះពុម្ព iat ជាកាលបរិច្ឆេទដោយ Node.js"),
  verifyCommand: `node -e "const p=JSON.parse(Buffer.from(process.argv[1].split('.')[1],'base64url'));console.log(new Date(p.iat*1000).toISOString())" "$TOKEN"`,
};

// ---------------------------------------------------------------------------------------------- clock skew
const clockSkewValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Clock Skew JWT",
  family: "validate",
  overview: P(
    "Show how exp, nbf and iat behave with no skew and with your skew, and how much skew a token would need.",
    "បង្ហាញថា exp, nbf និង iat ដំណើរការយ៉ាងណាដោយគ្មាន skew និងជាមួយ skew របស់អ្នក ហើយ token ត្រូវការ skew ប៉ុន្មាន។",
  ),
  purpose: P(
    "Pick a small, justified clock skew instead of a big guess that widens the attack window.",
    "ជ្រើស clock skew តូច និងមានហេតុផល ជំនួសឱ្យការទាយធំដែលពង្រីកបង្អួចវាយប្រហារ។",
  ),
  whenToUse: P(
    "Use it when tokens fail by a few seconds between services with unsynchronised clocks.",
    "ប្រើពេល token បរាជ័យដោយប៉ុន្មានវិនាទីរវាងសេវាដែលនាឡិកាមិនស៊ីសង្វាក់។",
  ),
  useCase: P(
    "Learn that the token is 12 seconds early, so a 30 second skew is enough.",
    "ដឹងថា token មុន 12 វិនាទី ដូច្នេះ skew 30 វិនាទីគ្រប់គ្រាន់។",
  ),
  options: [tokenReq, nowOpt, skewOpt],
  run: form((o) => {
    const t = parseCompact(rawIn(o));
    const now = nowOf(o);
    const skew = o.int("clockSkew", 60, 0, 86400);
    const p = isObject(t.payload) ? t.payload : {};
    const num = (k: string) => (typeof p[k] === "number" && Number.isFinite(p[k]) ? (p[k] as number) : null);
    const exp = num("exp");
    const nbf = num("nbf");
    const iat = num("iat");
    const rows: { claim: string; secondsFromNow: number; atZeroSkew: string; atYourSkew: string; skewNeeded: number }[] = [];
    const at = (ok0: boolean, ok1: boolean) => [ok0 ? "pass" : "fail", ok1 ? "pass" : "fail"] as const;
    if (exp !== null) {
      const [a, b] = at(now < exp, now < exp + skew);
      rows.push({ claim: "exp", secondsFromNow: exp - now, atZeroSkew: a, atYourSkew: b, skewNeeded: Math.max(0, now - exp + 1) });
    }
    if (nbf !== null) {
      const [a, b] = at(now >= nbf, now >= nbf - skew);
      rows.push({ claim: "nbf", secondsFromNow: nbf - now, atZeroSkew: a, atYourSkew: b, skewNeeded: Math.max(0, nbf - now) });
    }
    if (iat !== null) {
      const [a, b] = at(iat <= now, iat <= now + skew);
      rows.push({ claim: "iat", secondsFromNow: iat - now, atZeroSkew: a, atYourSkew: b, skewNeeded: Math.max(0, iat - now) });
    }
    const needed = rows.reduce((m, r) => Math.max(m, r.skewNeeded), 0);
    const checks: Check[] = [];
    if (!rows.length) checks.push(ck("claims", "warn", "The token has no exp, nbf or iat, so clock skew is irrelevant."));
    if (needed === 0 && rows.length) checks.push(ck("needed", "pass", "No skew is needed at this moment."));
    if (needed > 0)
      checks.push(
        ck(
          "needed",
          needed <= skew ? "info" : "fail",
          `This token needs at least ${needed} seconds of skew at ${isoUtc(now)}${needed <= skew ? "; your setting covers it." : "; your setting is too small."}`,
        ),
      );
    if (skew > 300)
      checks.push(
        ck(
          "too-large",
          "warn",
          `A skew of ${skew}s is large: it extends every token's life and widens replay windows. Fix the clocks (NTP) instead.`,
        ),
      );
    if (skew === 0)
      checks.push(ck("zero", "info", "With skew 0 any clock difference between services causes failures; 30 to 60 seconds is typical."));
    return verdictReport(checks, {
      verification: notVerified(NOTICE_DECODED),
      evaluatedAt: isoUtc(now),
      clockSkewSeconds: skew,
      recommendedSkewSeconds: Math.min(300, Math.max(needed > 0 ? Math.ceil(needed / 5) * 5 : 0, 30)),
      claims: rows,
      checks,
    });
  }),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { token: FX_TOKENS.HS256, now: String(FX_NOW - 12), clockSkew: 30 },
  ],
  related: "jwt-expiration-validator",
  limits: P(
    "Skew is a workaround for unsynchronised clocks. It cannot say whose clock is wrong.",
    "Skew គឺជាដំណោះស្រាយបណ្តោះអាសន្នសម្រាប់នាឡិកាមិនស៊ីសង្វាក់។ វាមិនអាចប្រាប់ថានាឡិកាអ្នកណាខុសទេ។",
  ),
  verifyLabel: P("Print the current Unix time to compare", "បោះពុម្ពពេល Unix បច្ចុប្បន្នដើម្បីប្រៀបធៀប"),
  verifyCommand: "date -u +%s",
};

// ---------------------------------------------------------------------------------------------- structure
const structureValidator: JwtTool = {
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធ Token JWT",
  family: "validate",
  overview: P(
    "Check the shape of a token: three parts, strict Base64URL, JSON header and payload, no whitespace, no padding.",
    "ពិនិត្យរូបរាង token៖ បីផ្នែក Base64URL តឹងរ៉ឹង header និង payload ជា JSON គ្មានចន្លោះ គ្មាន padding។",
  ),
  purpose: P(
    "Explain why a decoder rejects a string, and detect an encrypted JWE (five parts) pasted by mistake.",
    "ពន្យល់មូលហេតុដែល decoder បដិសេធខ្សែអក្សរ និងរកឃើញ JWE (ប្រាំផ្នែក) ដែលបិទភ្ជាប់ខុស។",
  ),
  whenToUse: P(
    "Use it first when a library says 'malformed token', before suspecting keys.",
    "ប្រើមុនគេពេលបណ្ណាល័យនិយាយថា 'malformed token' មុនសង្ស័យកូនសោ។",
  ),
  useCase: P("Find a trailing newline or a copied quote that breaks parsing.", "រកឃើញបន្ទាត់ថ្មីនៅចុង ឬសញ្ញាសម្រង់ដែលចម្លងមក ដែលធ្វើឱ្យ parsing ខូច។"),
  options: [tokenReq],
  run: form((o) => {
    const { checks } = structureChecks(rawIn(o));
    return verdictReport(checks, { verification: notVerified("Structure only: nothing was verified."), checks });
  }),
  samples: [{ token: FX_TOKENS.HS256 }, { token: FX_TOKENS.HS256.split(".").slice(0, 2).join(".") + "=\n" }],
  related: "jwt-token-verification-tester",
  limits: P("Checks shape only. A well-formed token can still be forged.", "ពិនិត្យតែរូបរាង។ token ដែលមានរូបរាងត្រឹមត្រូវនៅតែអាចក្លែងបាន។"),
  verifyLabel: P("Count the dot-separated parts", "រាប់ផ្នែកដែលបំបែកដោយចុច"),
  verifyCommand: `printf '%s' "$TOKEN" | tr '.' '\\n' | wc -l`,
};

// ---------------------------------------------------------------------------------------------- verification tester
interface Attempt {
  key: string;
  kid: string | null;
  type: string;
  secretEncoding?: string;
  verified: boolean;
  reason?: string;
  findings: string[];
}

const SECRET_TRIES = ["utf8", "base64url", "base64", "hex"] as const;
const tester: JwtTool = {
  nameKh: "កម្មវិធីសាកល្បងការផ្ទៀងផ្ទាត់ Token JWT",
  family: "validate",
  overview: P(
    "Try every key you supply (and every way of reading a secret) and explain exactly why verification succeeds or fails.",
    "សាកគ្រប់កូនសោដែលអ្នកផ្តល់ (និងរបៀបអានសម្ងាត់ទាំងអស់) ហើយពន្យល់ច្បាស់ថាហេតុអ្វីការផ្ទៀងផ្ទាត់ជោគជ័យ ឬបរាជ័យ។",
  ),
  purpose: P(
    "Separate wrong key, wrong secret encoding, wrong algorithm, bad signature size and tampering.",
    "ញែកកូនសោខុស ការអ៊ិនកូដសម្ងាត់ខុស ក្បួនខុស ទំហំហត្ថលេខាខុស និងការកែប្រែ។",
  ),
  whenToUse: P(
    "Use it when verification fails and you do not know whether the key, the algorithm or the token is at fault.",
    "ប្រើពេលការផ្ទៀងផ្ទាត់បរាជ័យ ហើយអ្នកមិនដឹងថាកូនសោ ក្បួន ឬ token ជាមូលហេតុ។",
  ),
  useCase: P(
    "Learn that a secret only verifies when read as Base64, not as UTF-8 text.",
    "ដឹងថាសម្ងាត់ផ្ទៀងផ្ទាត់បានតែពេលអានជា Base64 មិនមែនអត្ថបទ UTF-8។",
  ),
  options: [tokenReq, keyReq, allowOpt],
  run: form(async (o) => {
    const raw = rawIn(o);
    const g = structureGate(raw);
    if (g.fail)
      return verdictReport(g.fail, {
        verified: false,
        attempts: [],
        diagnosis: ["The token is malformed: fix the structure first."],
        checks: g.fail,
      });
    const t = parseCompact(raw);
    const allowed = allowedOf(o);
    const keyText = o.str("key", null, true, null, 100_000)!;
    const candidates: { jwk: Jwk; label: string; enc?: string; kid: string | null; source: string }[] = [];
    const first = (() => {
      try {
        return parseKeys(keyText, { secretEncoding: "utf8" });
      } catch (e) {
        return reasonOf(e);
      }
    })();
    if (typeof first === "string")
      return verdictReport([ck("key", "fail", `The key could not be read: ${first}`)], {
        verified: false,
        attempts: [],
        diagnosis: [first],
        checks: [ck("key", "fail", `The key could not be read: ${first}`)],
      });
    if (first[0].source === "secret") {
      for (const enc of SECRET_TRIES) {
        try {
          const k = parseKeys(keyText, { secretEncoding: enc })[0];
          candidates.push({ jwk: k.jwk, label: `secret read as ${enc}`, enc, kid: null, source: "secret" });
        } catch {
          /* this reading is not valid for the text: skip it */
        }
      }
    } else
      first.forEach((k, i) =>
        candidates.push({
          jwk: k.jwk,
          label: `key ${i + 1} (${k.jwk.kty}${k.jwk.crv ? " " + String(k.jwk.crv) : ""})`,
          kid: k.kid ?? null,
          source: k.source,
        }),
      );
    const attempts: Attempt[] = [];
    for (const c of candidates) {
      try {
        const v = await verifyCompact(t, { keyText: JSON.stringify(c.jwk), allowed: allowed.length ? allowed : undefined });
        attempts.push({
          key: c.label,
          kid: c.kid,
          type: c.jwk.kty,
          ...(c.enc ? { secretEncoding: c.enc } : {}),
          verified: v.verified,
          ...(v.reason ? { reason: v.reason } : {}),
          findings: v.findings.map((f) => f.message),
        });
      } catch (e) {
        attempts.push({ key: c.label, kid: c.kid, type: c.jwk.kty, verified: false, reason: reasonOf(e), findings: [] });
      }
    }
    const win = attempts.filter((a) => a.verified);
    const alg = typeof t.header.alg === "string" ? t.header.alg : "";
    const diagnosis: string[] = [];
    const checks: Check[] = [];
    if (win.length) {
      const w = win[0];
      checks.push(ck("result", "pass", `Verification succeeds with ${w.key}.`));
      diagnosis.push(`Verified with ${w.key}.`);
      if (w.secretEncoding && w.secretEncoding !== "utf8")
        diagnosis.push(
          `The secret only works when read as ${w.secretEncoding}: set the secret encoding to ${w.secretEncoding} in your verifier.`,
        );
    } else {
      checks.push(ck("result", "fail", "No supplied key verifies this token."));
      if (alg.toLowerCase() === "none" || t.unsecured)
        diagnosis.push("The token is unsecured (alg none or empty signature); it can never verify.");
      else if (!(alg in ALG_TABLE)) diagnosis.push(`alg ${JSON.stringify(alg).slice(0, 40)} is not supported.`);
      else {
        const info = ALG_TABLE[alg];
        if (allowed.length && !allowed.includes(alg))
          diagnosis.push(`Wrong algorithm: the token uses ${alg} but your allow-list is ${allowed.join(", ")}.`);
        if (info.sigBytes && t.signature.length !== info.sigBytes)
          diagnosis.push(`Bad signature size: ${alg} needs ${info.sigBytes} bytes but the token has ${t.signature.length}.`);
        const kind = candidates.filter((c) => c.jwk.kty === info.kty);
        if (!kind.length)
          diagnosis.push(
            `Wrong key type: ${alg} needs a ${info.kty} key but you supplied ${[...new Set(candidates.map((c) => c.jwk.kty))].join(", ")}.`,
          );
        if (typeof t.header.kid === "string" && candidates.some((c) => c.kid) && !candidates.some((c) => c.kid === t.header.kid))
          diagnosis.push(`No supplied key has the token's kid "${String(t.header.kid).slice(0, 40)}".`);
        if (kind.length && !diagnosis.length)
          diagnosis.push(
            "The key type and size fit, so either the key is a different one than the issuer used, or the token was modified after signing (header or payload changed).",
          );
      }
      for (const d of diagnosis) checks.push(ck("diagnosis", "info", d));
    }
    return verdictReport(checks, {
      verified: win.length > 0,
      algorithm: alg || null,
      signatureBytes: t.signature.length,
      attempts,
      diagnosis,
      checks,
    });
  }),
  samples: [
    { token: FX_TOKENS.HS256, key: FX_HS_SECRET },
    { token: FX_TOKENS.wrongSecret, key: FX_HS_SECRET },
  ],
  related: "jwt-signature-validator",
  limits: P(
    "Cannot recover a missing key. It reports reasons from what it can check locally; tampering and a different key look identical to a signature check.",
    "មិនអាចរកកូនសោដែលបាត់វិញទេ។ វារាយការណ៍មូលហេតុពីអ្វីដែលអាចពិនិត្យក្នុងម៉ាស៊ីន៖ ការកែប្រែ និងកូនសោផ្សេងមើលទៅដូចគ្នាចំពោះការពិនិត្យហត្ថលេខា។",
  ),
  verifyLabel: HS_LABEL,
  verifyCommand: VERIFY_HINT,
};

export const validateTools: Record<string, JwtTool> = {
  "jwt-validator": validator,
  "jwt-signature-validator": signatureValidator,
  "jwt-header-validator": headerValidator,
  "jwt-payload-validator": payloadValidator,
  "jwt-claims-validator": claimsValidator,
  "jwt-algorithm-validator": algorithmValidator,
  "jwt-expiration-validator": expirationValidator,
  "jwt-issuer-validator": issuerValidator,
  "jwt-audience-validator": audienceValidator,
  "jwt-subject-validator": subjectValidator,
  "jwt-not-before-validator": notBeforeValidator,
  "jwt-issued-at-validator": issuedAtValidator,
  "jwt-clock-skew-validator": clockSkewValidator,
  "jwt-token-structure-validator": structureValidator,
  "jwt-token-verification-tester": tester,
};
