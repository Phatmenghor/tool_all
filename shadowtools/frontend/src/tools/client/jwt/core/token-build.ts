/* Helpers shared by the claims and testing groups: option labels, claim building, demo-key signing, claim/token reading. */
import { Opts } from "../../shared/opts";
import { b64uEncode, randomBytes, toHex, utf8 } from "./bytes";
import { isoUtc, needTime, nowSeconds, parseDuration } from "./claims";
import { failErr } from "./errors";
import { FX_HS_SECRET, FX_KEYS } from "./fixtures";
import { isObject, parseCompact, parseJson, signCompact, duplicateMembers, type JsonObject } from "./jwt";
import { parseKeys, selectKey, type Jwk } from "./keys";
import { algInfo } from "./sign";
import type { JwtOption, Pair } from "./spec";

const P = (en: string, kh: string): Pair => [en, kh];
type Lbl = { label: Pair; help: Pair };

/** Labels of the option names used only by the claims and testing groups. */
export const MY: Record<string, Lbl> = {
  set: {
    label: P("Claims to set", "claims ដែលត្រូវកំណត់"),
    help: P("A JSON object whose members are added to or replace the claims.", "JSON object ដែលសមាជិករបស់វាត្រូវបានបន្ថែម ឬជំនួស claims។"),
  },
  remove: {
    label: P("Claims to remove", "claims ដែលត្រូវលុប"),
    help: P("Comma-separated claim names to delete.", "ឈ្មោះ claim ដែលត្រូវលុប បំបែកដោយក្បៀស។"),
  },
  extra: {
    label: P("Extra claims (JSON)", "claims បន្ថែម (JSON)"),
    help: P("A JSON object with more claims to merge into the payload.", "JSON object មាន claims បន្ថែមដែលត្រូវបញ្ចូលក្នុង payload។"),
  },
  scope: {
    label: P("Scope", "វិសាលភាព (scope)"),
    help: P("Space-separated scopes, for example read:profile write:profile.", "scope បំបែកដោយចន្លោះ ឧទាហរណ៍ read:profile write:profile។"),
  },
  addJti: {
    label: P("Add a random jti", "បន្ថែម jti ចៃដន្យ"),
    help: P("Add a fresh random token id (jti) claim.", "បន្ថែម claim លេខសម្គាល់ token (jti) ចៃដន្យថ្មី។"),
  },
  jti: {
    label: P("Token ID (jti)", "លេខសម្គាល់ token (jti)"),
    help: P("Fixed jti value, or the word auto for a random one. Empty adds none.", "តម្លៃ jti ថេរ ឬពាក្យ auto សម្រាប់ចៃដន្យ។ ទទេ គឺមិនបន្ថែម។"),
  },
  namespace: {
    label: P("Claim namespace", "namespace នៃ claim"),
    help: P(
      "URI prefix for private claim names, for example https://example.test/claims/.",
      "បុព្វបទ URI សម្រាប់ឈ្មោះ claim ឯកជន ឧទាហរណ៍ https://example.test/claims/។",
    ),
  },
  namespaceMode: {
    label: P("Namespacing", "ការដាក់ namespace"),
    help: P(
      "auto prefixes names that are neither registered nor already URIs; none keeps names unchanged.",
      "auto ដាក់បុព្វបទលើឈ្មោះដែលមិនមែនជា registered ឬ URI រួចហើយ; none រក្សាឈ្មោះដដែល។",
    ),
  },
  claimLines: {
    label: P("Custom claims", "claims ផ្ទាល់ខ្លួន"),
    help: P(
      "One claim per line as name=value. Values are read as JSON when possible (numbers, true, arrays), otherwise as text.",
      "មួយ claim ក្នុងមួយបន្ទាត់ជា name=value។ តម្លៃត្រូវបានអានជា JSON បើអាច បើមិនដូច្នោះជាអត្ថបទ។",
    ),
  },
  paths: {
    label: P("Claim paths", "ផ្លូវ claim"),
    help: P(
      "One path per line, for example sub, realm_access.roles or aud[0]. Empty lists every top-level claim.",
      "មួយផ្លូវក្នុងមួយបន្ទាត់ ឧទាហរណ៍ sub, realm_access.roles ឬ aud[0]។ ទទេ បង្ហាញ claims កម្រិតកំពូលទាំងអស់។",
    ),
  },
  value: {
    label: P("Timestamps", "ពេលវេលា"),
    help: P(
      "One value per line: Unix seconds, milliseconds, or an ISO 8601 date.",
      "មួយតម្លៃក្នុងមួយបន្ទាត់៖ វិនាទី Unix មិល្លីវិនាទី ឬកាលបរិច្ឆេទ ISO 8601។",
    ),
  },
  unit: {
    label: P("Unit", "ឯកតា"),
    help: P(
      "auto detects seconds, milliseconds, microseconds or nanoseconds from the number of digits.",
      "auto រកឃើញវិនាទី មិល្លីវិនាទី មីក្រូវិនាទី ឬណាណូវិនាទីពីចំនួនខ្ទង់។",
    ),
  },
  kind: {
    label: P("Token kind", "ប្រភេទ token"),
    help: P("What the token is for; this changes the expected lifetime and claims.", "គោលបំណងរបស់ token ដែលប្តូរអាយុកាល និង claims ដែលរំពឹង។"),
  },
  idFormat: {
    label: P("ID format", "ទម្រង់ ID"),
    help: P(
      "uuidv4 (random), uuidv7 (time-ordered), base64url or hex random bytes.",
      "uuidv4 (ចៃដន្យ) uuidv7 (តាមលំដាប់ពេល) បៃចៃដន្យ base64url ឬ hex។",
    ),
  },
  count: { label: P("How many", "ចំនួន"), help: P("Number of ids to generate (1-50).", "ចំនួន ID ដែលត្រូវបង្កើត (1-50)។") },
  bytes: {
    label: P("Random bytes", "បៃចៃដន្យ"),
    help: P(
      "Bytes of randomness for base64url and hex ids (8-64). 16 bytes gives 128 bits.",
      "បៃចៃដន្យសម្រាប់ ID base64url និង hex (8-64)។ 16 បៃផ្តល់ 128 ប៊ីត។",
    ),
  },
  typ: {
    label: P("Header typ", "typ នៃ header"),
    help: P("The typ header: at+jwt is the RFC 9068 access token type.", "typ នៃ header៖ at+jwt គឺជាប្រភេទ access token របស់ RFC 9068។"),
  },
  clientId: {
    label: P("Client ID", "លេខសម្គាល់ client"),
    help: P("The OAuth client the token is issued to.", "OAuth client ដែល token ត្រូវបានចេញឱ្យ។"),
  },
  nonce: {
    label: P("Nonce", "តម្លៃ nonce"),
    help: P("The nonce from the authentication request, echoed in the ID token.", "nonce ពីសំណើផ្ទៀងផ្ទាត់ ដែលត្រូវបានបញ្ជូនត្រឡប់ក្នុង ID token។"),
  },
  accessToken: {
    label: P("Access token (for at_hash)", "Access token (សម្រាប់ at_hash)"),
    help: P(
      "When set, at_hash is computed from it as OIDC Core 3.1.3.6 describes.",
      "ពេលបានកំណត់ at_hash ត្រូវបានគណនាពីវាតាម OIDC Core 3.1.3.6។",
    ),
  },
  authCode: {
    label: P("Authorization code (for c_hash)", "Authorization code (សម្រាប់ c_hash)"),
    help: P(
      "When set, c_hash is computed from it as OIDC Core 3.3.2.11 describes.",
      "ពេលបានកំណត់ c_hash ត្រូវបានគណនាពីវាតាម OIDC Core 3.3.2.11។",
    ),
  },
  profile: {
    label: P("Profile claims (JSON)", "claims ប្រូហ្វាល (JSON)"),
    help: P(
      "Optional OIDC profile claims such as name or email, as a JSON object.",
      "claims ប្រូហ្វាល OIDC ជាជម្រើស ដូចជា name ឬ email ជា JSON object។",
    ),
  },
  refreshKind: {
    label: P("Refresh token type", "ប្រភេទ refresh token"),
    help: P(
      "opaque is a random string looked up on the server; jwt is a signed, self-contained token.",
      "opaque គឺជាខ្សែអក្សរចៃដន្យដែលមើលរកនៅម៉ាស៊ីនមេ; jwt គឺជា token ដែលបានចុះហត្ថលេខា។",
    ),
  },
  accessExpiresIn: {
    label: P("Access token lifetime", "អាយុកាល access token"),
    help: P("For example 15m. Short lifetimes limit the damage of a leak.", "ឧទាហរណ៍ 15m។ អាយុកាលខ្លីកំណត់ការខូចខាតពេលលេចធ្លាយ។"),
  },
  refreshExpiresIn: { label: P("Refresh token lifetime", "អាយុកាល refresh token"), help: P("For example 30d.", "ឧទាហរណ៍ 30d។") },
  family: {
    label: P("Token family ID", "លេខសម្គាល់ក្រុម token"),
    help: P(
      "Identifier that ties a chain of rotated refresh tokens together. Empty creates one.",
      "លេខសម្គាល់ដែលភ្ជាប់ chain នៃ refresh token ដែលបានបង្វិល។ ទទេ បង្កើតថ្មី។",
    ),
  },
  accessTtl: {
    label: P("Access token lifetime", "អាយុកាល access token"),
    help: P("Lifetime of simulated access tokens, for example 15m.", "អាយុកាលនៃ access token ក្លែងធ្វើ ឧទាហរណ៍ 15m។"),
  },
  refreshTtl: {
    label: P("Refresh token lifetime", "អាយុកាល refresh token"),
    help: P("Lifetime of simulated refresh tokens, for example 7d.", "អាយុកាលនៃ refresh token ក្លែងធ្វើ ឧទាហរណ៍ 7d។"),
  },
  rotate: {
    label: P("Rotate refresh tokens", "បង្វិល refresh token"),
    help: P("Issue a new refresh token on every refresh and spend the old one.", "ចេញ refresh token ថ្មីរាល់ពេល refresh ហើយប្រើអស់ token ចាស់។"),
  },
  reuseDetection: {
    label: P("Reuse detection", "ការរកឃើញការប្រើឡើងវិញ"),
    help: P(
      "Revoke the whole token family when a spent refresh token is presented again.",
      "ដកហូតក្រុម token ទាំងមូលពេល refresh token ដែលបានប្រើរួចត្រូវបានបង្ហាញម្តងទៀត។",
    ),
  },
  script: {
    label: P("Scenario script", "ស្គ្រីបសេណារីយ៉ូ"),
    help: P(
      "One command per line: login, wait 10m, call, call-old, refresh, replay-refresh, revoke-access, logout, introspect. # starts a comment.",
      "មួយពាក្យបញ្ជាក្នុងមួយបន្ទាត់៖ login, wait 10m, call, call-old, refresh, replay-refresh, revoke-access, logout, introspect។ # ចាប់ផ្តើមមតិយោបល់។",
    ),
  },
  action: {
    label: P("Action", "សកម្មភាព"),
    help: P(
      "auto decodes a pasted token and signs when you gave claims instead.",
      "auto ឌិកូដ token ដែលបានបិទភ្ជាប់ ហើយចុះហត្ថលេខាពេលអ្នកផ្តល់ claims ជំនួស។",
    ),
  },
  roles: { label: P("Roles", "តួនាទី"), help: P("Comma-separated roles for the mock identity.", "តួនាទីបំបែកដោយក្បៀសសម្រាប់អត្តសញ្ញាណក្លែងក្លាយ។") },
  tenant: {
    label: P("Tenant", "អង្គការ (tenant)"),
    help: P("Tenant or organization id placed in the tenant claim.", "លេខសម្គាល់ tenant ឬអង្គការដែលដាក់ក្នុង claim tenant។"),
  },
  defect: {
    label: P("Defect", "កំហុស"),
    help: P("Which deliberate defect to build, or all for every one.", "កំហុសដែលចង់បង្កើតដោយចេតនា ឬ all សម្រាប់ទាំងអស់។"),
  },
  expiredAgo: {
    label: P("Expired for", "ផុតកំណត់អស់រយៈពេល"),
    help: P("How long ago the token expired, for example 1h.", "token ផុតកំណត់កាលពីយូរប៉ុណ្ណា ឧទាហរណ៍ 1h។"),
  },
  algorithms: { label: P("Algorithms", "ក្បួនដោះស្រាយ"), help: P("Comma-separated algorithms, or all.", "ក្បួនដោះស្រាយបំបែកដោយក្បៀស ឬ all។") },
  iterations: {
    label: P("Iterations", "ចំនួនដង"),
    help: P(
      "Operations timed per algorithm (1-200). A time cap stops long runs early.",
      "ប្រតិបត្តិការដែលកំណត់ពេលក្នុងមួយក្បួន (1-200)។ ដែនកំណត់ពេលបញ្ឈប់ការដំណើរការវែង។",
    ),
  },
  error: {
    label: P("Error message or log", "សារកំហុស ឬ log"),
    help: P("Paste the error text from your library, gateway or log.", "បិទភ្ជាប់អត្ថបទកំហុសពី library gateway ឬ log របស់អ្នក។"),
  },
  symptom: {
    label: P("Symptom", "រោគសញ្ញា"),
    help: P("What you observe; the troubleshooter orders its checks accordingly.", "អ្វីដែលអ្នកសង្កេតឃើញ; ឧបករណ៍រៀបលំដាប់ការត្រួតពិនិត្យតាមនោះ។"),
  },
  ignore: {
    label: P("Ignore claims", "មិនគិត claims"),
    help: P(
      "Comma-separated claims to ignore when comparing, for example iat,exp,jti.",
      "claims ដែលមិនគិតពេលប្រៀបធៀប បំបែកដោយក្បៀស ឧទាហរណ៍ iat,exp,jti។",
    ),
  },
  token1: {
    label: P("First token", "Token ទីមួយ"),
    help: P("The first token (or claims JSON) to compare.", "token ទីមួយ (ឬ claims JSON) សម្រាប់ប្រៀបធៀប។"),
  },
  tokenType: { label: P("Token type", "ប្រភេទ token"), help: P("Which kind of sample token to build.", "ប្រភេទ token គំរូដែលត្រូវបង្កើត។") },
  user: {
    label: P("Subject (sub)", "ប្រធានបទ (sub)"),
    help: P("The sub claim for the generated token.", "claim sub សម្រាប់ token ដែលបានបង្កើត។"),
  },
  email: {
    label: P("Email", "អ៊ីមែល"),
    help: P("Email claim of the mock identity (fake addresses only).", "claim email នៃអត្តសញ្ញាណក្លែងក្លាយ (អាសយដ្ឋានក្លែងក្លាយប៉ុណ្ណោះ)។"),
  },
  mode: { label: P("Mode", "របៀប"), help: P("Which operation the playground performs.", "ប្រតិបត្តិការដែល playground ធ្វើ។") },
  nbfTime: {
    label: P("Not before (nbf) time", "ពេល nbf"),
    help: P(
      "Absolute nbf as Unix seconds or ISO 8601. Empty reads it from the token or computes it from issuedAt plus the delay.",
      "nbf ពេលពិតប្រាកដជាវិនាទី Unix ឬ ISO 8601។ ទទេ អានពី token ឬគណនាពី issuedAt បូកការពន្យារ។",
    ),
  },
  requireExp: { label: P("Require exp", "តម្រូវ exp"), help: P("Fail when the token has no exp claim.", "បរាជ័យពេល token គ្មាន claim exp។") },
};

/** Fills inline label/help from LABELS-independent MY dictionary so the contract test sees EN + KH for every option. */
export function withLabels(options: JwtOption[]): JwtOption[] {
  return options.map((o) => (MY[o.name] ? { label: MY[o.name].label, help: MY[o.name].help, ...o } : o));
}

// ------------------------------------------------------------------------------------------ reading input
export function readObject(text: string | null, what: string, required = true): JsonObject {
  if (!text || !text.trim()) {
    if (required) failErr("empty");
    return {};
  }
  if (text.length > 200_000) failErr("tooLarge", { limit: "200,000 characters" });
  const v = parseJson(text, what);
  if (!isObject(v)) return failErr("notObject", { what });
  return v;
}

export interface ClaimsInput {
  claims: JsonObject;
  header?: JsonObject;
  fromToken: boolean;
  duplicates: string[];
}
/** Accepts either a JSON claims object or a compact token (decoded only, never verified). */
export function readClaims(text: string | null, what = "The claims"): ClaimsInput {
  const t = (text ?? "").trim();
  if (!t) return failErr("empty");
  if (t.startsWith("{")) return { claims: readObject(t, what), fromToken: false, duplicates: duplicateMembers(t) };
  const c = parseCompact(t);
  if (!isObject(c.payload)) return failErr("notObject", { what: "The token payload" });
  return {
    claims: c.payload,
    header: c.header,
    fromToken: true,
    duplicates: [...duplicateMembers(c.headerText), ...duplicateMembers(c.payloadText)],
  };
}

export const splitList = (s: string | null | undefined): string[] =>
  (s ?? "")
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

export const nowOf = (o: Opts): number => nowSeconds(o.str("now", null, false, null, 64));

// ------------------------------------------------------------------------------------------ claim building
const ALG_KEY: Record<string, keyof typeof FX_KEYS> = {
  RS: "rsa",
  PS: "rsa",
  ES256: "p256",
  ES384: "p384",
  ES512: "p521",
  ES256K: "k1",
  EdDSA: "ed25519",
};

/** The public demo key for an algorithm (fixtures): HMAC secret or the matching private JWK. */
export function demoKeyFor(alg: string): Jwk {
  const a = algInfo(alg);
  if (a.family === "HS") return { kty: "oct", k: b64uEncode(utf8(FX_HS_SECRET)) };
  const k = a.family === "RS" || a.family === "PS" ? "rsa" : ALG_KEY[alg];
  return FX_KEYS[k].privateJwk as unknown as Jwk;
}

export interface Signed {
  token: string;
  header: JsonObject;
  demoKey: boolean;
}
/** Signs with the caller's key text, or with the public demo key when empty (flagged so tools can warn). */
export async function signWith(alg: string, keyText: string, header: JsonObject, payload: JsonObject): Promise<Signed> {
  const demo = !keyText.trim();
  const jwk = demo ? demoKeyFor(alg) : selectKey(parseKeys(keyText), typeof header.kid === "string" ? header.kid : undefined).jwk;
  const h: JsonObject = { alg, ...header };
  if (demo && jwk.kid && !("kid" in h)) h.kid = jwk.kid;
  if (!demo && typeof jwk.kid === "string" && !("kid" in h)) h.kid = jwk.kid;
  return { token: await signCompact(h, payload, jwk), header: h, demoKey: demo };
}

export const DEMO_KEY_WARNING =
  "Signed with the PUBLIC demo key from the documentation: anyone can forge tokens with it. Use it only for tests and demos.";

/** The common registered claims from options, with times derived from `now`. */
export function buildClaims(o: Opts, now: number, def: { expiresIn?: string } = {}): { claims: JsonObject; warnings: string[] } {
  const warnings: string[] = [];
  const claims: JsonObject = {};
  const iss = o.str("issuer", "https://issuer.example.test");
  if (iss) claims.iss = iss;
  const sub = o.str("subject", "user-1234") ?? o.str("user", null);
  if (sub) claims.sub = sub;
  const aud = (o.str("audience", "https://api.example.test") ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (aud.length) claims.aud = aud.length === 1 ? aud[0] : aud;
  const iatRaw = o.str("issuedAt", null);
  const iat = iatRaw ? needTime(iatRaw, "issuedAt") : now;
  claims.iat = Math.floor(iat);
  const nbfDelay = parseDuration(o.str("notBefore", "0s"), "notBefore");
  claims.nbf = Math.floor(iat + nbfDelay);
  const life = parseDuration(o.str("expiresIn", def.expiresIn ?? "15m"), "expiresIn");
  if (life <= 0) failErr("badOption", { name: "expiresIn", reason: "must be longer than zero" });
  claims.exp = Math.floor(iat + life);
  const scope = o.str("scope", null);
  if (scope) claims.scope = scope;
  const jti = o.str("jti", null);
  if (jti) claims.jti = jti === "auto" ? b64uEncode(randomBytes(12)) : jti;
  if (o.bool("addJti", false) && !claims.jti) claims.jti = b64uEncode(randomBytes(12));
  const extra = o.str("extra", null);
  if (extra) Object.assign(claims, readObject(extra, "The extra claims"));
  if (life > 86400 * 7)
    warnings.push(`A lifetime of ${Math.round(life / 86400)} days is long for an access token: a leaked token stays usable that long.`);
  return { claims, warnings };
}

export function sizeFacts(payload: unknown): { bytes: number; note: string } {
  const bytes = utf8(JSON.stringify(payload)).length;
  return {
    bytes,
    note: bytes > 4000 ? "The payload is large: cookies and headers commonly cap near 4-8 KB." : "Size is fine for headers and cookies.",
  };
}

/** OIDC Core 3.1.3.6: left-most half of the hash of the value, base64url. Hash follows the alg (EdDSA uses SHA-512 for Ed25519). */
export async function halfHash(alg: string, value: string): Promise<string> {
  const a = algInfo(alg);
  const hash = a.hash ?? "SHA-512";
  const d = new Uint8Array(await crypto.subtle.digest(hash, utf8(value)));
  return b64uEncode(d.subarray(0, d.length / 2));
}

export const hex = toHex;
export { isoUtc };

import type { JwtTool } from "./spec";
/** Adds the inline EN + KH labels to a tool's options. */
export const tool = (t: JwtTool): JwtTool => ({ ...t, options: withLabels([...t.options]) });
