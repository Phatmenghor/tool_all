/* JWT security and analysis: static analyzers over a token and settings, plus a policy generator and a best-practices checklist. */
import { b64uEncode, b64uEncodeText } from "../core/bytes";
import { parseDuration, humanDuration, nowSeconds } from "../core/claims";
import {
  SCOPE_NOTE,
  algFindings,
  fd,
  findSensitive,
  fullAnalysis,
  headerFindings,
  keyFindings,
  lifetimeFindings,
  maskClaims,
  missingClaimFindings,
  num,
  payloadFindings,
  replayFindings,
  sensitiveFindings,
  summarize,
  type Finding,
} from "../core/analysis";
import { failErr, type Pair } from "../core/errors";
import { FX_HS_SECRET, FX_KEYS, FX_NOW, FX_TOKENS } from "../core/fixtures";
import { isObject, parseCompact, type CompactParts } from "../core/jwt";
import { parseKeys } from "../core/keys";
import { bool, form, num as numOpt, select, text, textarea, tokenOpt, type JwtOption, type JwtTool } from "../core/spec";

const P = (en: string, kh: string): Pair => [en, kh];
const NOW = String(FX_NOW + 600);
type Lbl = { label: Pair; help: Pair };

const SL: Record<string, Lbl> = {
  requiredClaims: {
    label: P("Required claims", "claims ដែលត្រូវការ"),
    help: P(
      "Comma-separated claim names the token must carry, for example exp, iss, aud, sub.",
      "ឈ្មោះ claim ដែល token ត្រូវមាន បំបែកដោយក្បៀស ឧទាហរណ៍ exp, iss, aud, sub។",
    ),
  },
  maskMode: {
    label: P("Masking mode", "របៀបបិទបាំង"),
    help: P(
      "mask keeps the first and last characters, redact replaces the value, remove deletes the claim.",
      "mask រក្សាតួអក្សរដើម និងចុង, redact ជំនួសតម្លៃ, remove លុប claim។",
    ),
  },
  maskPaths: {
    label: P("Extra claim paths to mask", "ផ្លូវ claim បន្ថែមដែលត្រូវបិទបាំង"),
    help: P(
      "One path per line (for example profile.nickname) masked even if not detected as sensitive.",
      "មួយផ្លូវក្នុងមួយបន្ទាត់ (ឧទាហរណ៍ profile.nickname) បិទបាំងទោះមិនត្រូវបានរកឃើញថារសើប។",
    ),
  },
  keep: {
    label: P("Visible edge characters", "តួអក្សរដែលនៅបង្ហាញ"),
    help: P("How many characters stay visible at each end in mask mode (0-4).", "ចំនួនតួអក្សរដែលនៅបង្ហាញនៅចុងទាំងពីរក្នុងរបៀប mask (0-4)។"),
  },
  storage: {
    label: P("Where the token is stored", "កន្លែងរក្សាទុក token"),
    help: P("The browser or app storage you use for the token.", "កន្លែងរក្សាទុកក្នុងកម្មវិធីរុករក ឬកម្មវិធីដែលអ្នកប្រើសម្រាប់ token។"),
  },
  tokenKind: {
    label: P("Token kind", "ប្រភេទ token"),
    help: P(
      "access tokens are short lived, refresh tokens are long lived and more dangerous to leak.",
      "access token មានអាយុខ្លី, refresh token មានអាយុវែង ហើយគ្រោះថ្នាក់ជាងពេលលេច។",
    ),
  },
  csrfProtection: {
    label: P("CSRF protection in place", "មានការការពារ CSRF"),
    help: P(
      "Tick when state-changing requests need a CSRF token or SameSite cookies.",
      "ធីកពេលសំណើដែលផ្លាស់ប្តូរស្ថានភាពត្រូវការ CSRF token ឬ cookie SameSite។",
    ),
  },
  cookie: {
    label: P("Set-Cookie header", "ទិន្នន័យ header Set-Cookie"),
    help: P(
      "The Set-Cookie header line as sent by your server. The value is analysed locally and never printed.",
      "បន្ទាត់ header Set-Cookie ដែលម៉ាស៊ីនមេរបស់អ្នកផ្ញើ។ តម្លៃត្រូវបានវិភាគក្នុងកុំព្យូទ័រ ហើយមិនត្រូវបានបង្ហាញទេ។",
    ),
  },
  headerValue: {
    label: P("Authorization header", "ទិន្នន័យ header Authorization"),
    help: P(
      "The full header line or just its value, for example Authorization: Bearer eyJ...",
      "បន្ទាត់ header ពេញ ឬតែតម្លៃរបស់វា ឧទាហរណ៍ Authorization: Bearer eyJ...",
    ),
  },
  configured: {
    label: P("Configured values", "តម្លៃដែលបានកំណត់"),
    help: P(
      "The values your verifier is configured with, one per line or comma-separated.",
      "តម្លៃដែលអ្នកផ្ទៀងផ្ទាត់ត្រូវបានកំណត់ បំបែកដោយបន្ទាត់ ឬក្បៀស។",
    ),
  },
  policyFormat: {
    label: P("Output format", "ទម្រង់លទ្ធផល"),
    help: P("json or yaml.", "json ឬ yaml។"),
  },
  profile: {
    label: P("Application profile", "ប្រភេទកម្មវិធី"),
    help: P(
      "api, spa (browser app), mobile or machine (service to service).",
      "api, spa (កម្មវិធីក្នុងកម្មវិធីរុករក), mobile ឬ machine (សេវាទៅសេវា)។",
    ),
  },
  accessLifetime: {
    label: P("Access token lifetime", "អាយុកាល access token"),
    help: P("For example 10m. The generator refuses values above 1 hour.", "ឧទាហរណ៍ 10m។ ឧបករណ៍បដិសេធតម្លៃលើសពី 1 ម៉ោង។"),
  },
  refreshLifetime: {
    label: P("Refresh token lifetime", "អាយុកាល refresh token"),
    help: P("For example 7d. The generator refuses values above 90 days.", "ឧទាហរណ៍ 7d។ ឧបករណ៍បដិសេធតម្លៃលើសពី 90 ថ្ងៃ។"),
  },
  answers: {
    label: P("Your answers", "ចម្លើយរបស់អ្នក"),
    help: P(
      "One per line as id: yes or id: no for the items the token cannot show, for example validate-audience: yes.",
      "មួយក្នុងមួយបន្ទាត់ជា id: yes ឬ id: no សម្រាប់ធាតុដែល token មិនអាចបង្ហាញ ឧទាហរណ៍ validate-audience: yes។",
    ),
  },
  scenario: {
    label: P("Risk focus", "ការផ្តោតលើហានិភ័យ"),
    help: P("all runs every attack class; or pick one.", "all ដំណើរការគ្រប់ប្រភេទការវាយប្រហារ ឬជ្រើសមួយ។"),
  },
};
const tool = (t: JwtTool): JwtTool => ({
  ...t,
  options: t.options.map((o: JwtOption) => (SL[o.name] ? { label: SL[o.name].label, help: SL[o.name].help, ...o } : o)),
});

const maxLife = text("maxLifetime", "1h");

/** Builds a syntactically valid token with a dummy signature: only for analysis samples (nothing here verifies signatures). */
const fakeSigned = (header: object, payload: object): string =>
  `${b64uEncodeText(JSON.stringify(header))}.${b64uEncodeText(JSON.stringify(payload))}.${b64uEncode(new Uint8Array(32).fill(7))}`;
const BASE = {
  iss: "https://issuer.example.test",
  sub: "user-1234",
  aud: "https://api.example.test",
  iat: FX_NOW,
  exp: FX_NOW + 3600,
  jti: "demo-0001",
};
const RISKY = fakeSigned(
  { alg: "HS256", typ: "JWT", kid: "k1' OR '1'='1", jku: "https://evil.example.test/jwks.json" },
  {
    sub: "user-1234",
    email: "demo@example.test",
    password: "hunter2-demo",
    card: "4111 1111 1111 1111",
    iat: FX_NOW,
    exp: FX_NOW + 31536000 * 2,
  },
);
const LONG = fakeSigned({ alg: "RS256", typ: "JWT" }, { ...BASE, exp: FX_NOW + 86400 * 30 });
const NOEXP = fakeSigned({ alg: "ES256", typ: "JWT" }, { iss: BASE.iss, sub: BASE.sub });

function reportOf(findings: Finding[], extra: Record<string, unknown> = {}) {
  return { scope: SCOPE_NOTE, verification: { performed: false, notice: SCOPE_NOTE }, summary: summarize(findings), findings, ...extra };
}
const tokenOf = (o: { str: (n: string, d?: string | null, r?: boolean) => string | null }): CompactParts =>
  parseCompact(o.str("token", null, true) ?? "");
const listOf = (s: string | null): string[] =>
  (s ?? "")
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
const stdOpts = [tokenOpt, maxLife, text("now", "")];
const noteNow = (o: { str: (n: string, d?: string | null) => string | null }) => nowSeconds(o.str("now", null));
const lim = P(
  "Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English.",
  "ជាការវិភាគឋិតិវន្តតែប៉ុណ្ណោះ៖ វាអាន token ដូចដែលបានបិទភ្ជាប់ ហើយមិនអាចដឹងពីរបៀបដែលម៉ាស៊ីនមេរបស់អ្នកផ្ទៀងផ្ទាត់ទេ។ អត្ថបទរបាយការណ៍ជាភាសាអង់គ្លេស។",
);

// ------------------------------------------------------------------------------------------ token analyzers
const analyzer = tool({
  nameKh: "កម្មវិធីវិភាគសុវត្ថិភាព JWT",
  family: "security",
  overview: P(
    "Runs every static security check on a pasted token: algorithm, header hazards, claims, lifetime, sensitive data and replay risk.",
    "ដំណើរការការត្រួតពិនិត្យសុវត្ថិភាពឋិតិវន្តទាំងអស់លើ token ដែលបានបិទភ្ជាប់៖ ក្បួនដោះស្រាយ ហានិភ័យ header claims អាយុកាល ទិន្នន័យរសើប និងការចាក់ឡើងវិញ។",
  ),
  purpose: P(
    "Gives one scored report with a fix for every finding, so a token design can be reviewed in seconds.",
    "ផ្តល់របាយការណ៍មានពិន្ទុតែមួយ ជាមួយវិធីដោះស្រាយសម្រាប់រាល់ការរកឃើញ ដើម្បីពិនិត្យការរចនា token បានក្នុងប៉ុន្មានវិនាទី។",
  ),
  whenToUse: P(
    "Use it in code review, before launch, or when a penetration test asks what is wrong with your tokens.",
    "ប្រើក្នុងការពិនិត្យកូដ មុនបើកដំណើរការ ឬពេលការធ្វើតេស្តជ្រៀតចូលសួរថា token របស់អ្នកមានអ្វីខុស។",
  ),
  useCase: P(
    "Paste a token from a staging login and learn that it has no aud, lives 30 days and carries an email address.",
    "បិទភ្ជាប់ token ពីការចូលក្នុង staging ហើយដឹងថាវាគ្មាន aud មានអាយុ 30 ថ្ងៃ និងមានអាសយដ្ឋានអ៊ីមែល។",
  ),
  options: stdOpts,
  run: form((o) => {
    const t = tokenOf(o);
    const f = fullAnalysis(t, noteNow(o), parseDuration(o.str("maxLifetime", "1h"), "maxLifetime"));
    return reportOf(f, { algorithm: typeof t.header.alg === "string" ? t.header.alg : null });
  }),
  samples: [
    { token: LONG, now: NOW },
    { token: RISKY, now: NOW, maxLifetime: "15m" },
  ],
  related: "jwt-vulnerability-risk-analyzer",
  limits: lim,
});

const ATTACKS: [string, string, (t: CompactParts, f: Finding[]) => boolean][] = [
  ["none-algorithm", "Unsigned token accepted (alg none)", (_t, f) => f.some((x) => x.id === "alg-none")],
  ["algorithm-confusion", "RS/ES key abused as HMAC secret", (t) => typeof t.header.alg === "string" && t.header.alg.startsWith("HS")],
  [
    "key-injection",
    "Attacker supplies the key (jwk, jku, x5u, kid)",
    (_t, f) => f.some((x) => /^hdr-(jwk|jku|x5u|kid-injection)$/.test(x.id)),
  ],
  ["weak-secret", "HMAC secret guessed offline", (t) => t.header.alg === "HS256" || t.header.alg === "HS384" || t.header.alg === "HS512"],
  ["replay", "Stolen token reused", (t) => !isObject(t.payload) || !("jti" in t.payload) || !("aud" in t.payload)],
  [
    "long-lived",
    "Leaked token stays useful",
    (t) => (isObject(t.payload) ? (num(t.payload.exp) ?? Infinity) - (num(t.payload.iat) ?? 0) > 86400 : true),
  ],
  ["data-exposure", "Secrets or personal data readable by all holders", (t) => findSensitive(t.payload).length > 0],
  ["cross-service", "Token accepted by the wrong service", (t) => !isObject(t.payload) || !("aud" in t.payload)],
];
const vulnerability = tool({
  nameKh: "កម្មវិធីវិភាគហានិភ័យភាពងាយរងគ្រោះ JWT",
  family: "security",
  overview: P(
    "Maps a token to the known JWT attack classes and says which ones its content makes possible.",
    "ផ្គូផ្គង token ទៅនឹងប្រភេទការវាយប្រហារ JWT ដែលស្គាល់ ហើយប្រាប់ថាមួយណាដែលខ្លឹមសាររបស់វាអាចធ្វើទៅបាន។",
  ),
  purpose: P(
    "Turns a long list of attacks into an exposure table for one concrete token.",
    "បម្លែងបញ្ជីវែងនៃការវាយប្រហារទៅជាតារាងហានិភ័យសម្រាប់ token ជាក់លាក់មួយ។",
  ),
  whenToUse: P("Use it to prioritise hardening work or to explain risk to a team.", "ប្រើដើម្បីរៀបលំដាប់ការពង្រឹង ឬពន្យល់ហានិភ័យដល់ក្រុម។"),
  useCase: P(
    "Show that a token with a jku header and a two-year exp is exposed to key injection and long-lived theft.",
    "បង្ហាញថា token ដែលមាន header jku និង exp ពីរឆ្នាំ ប្រឈមនឹងការចាក់កូនសោ និងការលួចអាយុវែង។",
  ),
  options: [
    ...stdOpts,
    textarea("key"),
    { name: "scenario", type: "select", default: "all", options: [{ value: "all" }, ...ATTACKS.map(([id]) => ({ value: id }))] },
  ],
  run: form((o) => {
    const t = tokenOf(o);
    const f = fullAnalysis(t, noteNow(o), parseDuration(o.str("maxLifetime", "1h"), "maxLifetime"));
    const pick = o.str("scenario", "all");
    const table = ATTACKS.filter(([id]) => pick === "all" || id === pick).map(([id, title, test]) => ({
      attack: id,
      title,
      exposed: test(t, f),
    }));
    return reportOf(f, { exposure: table, exposedCount: table.filter((x) => x.exposed).length });
  }),
  samples: [
    { token: RISKY, now: NOW },
    { token: LONG, now: NOW, scenario: "replay" },
  ],
  related: "jwt-security-analyzer",
  limits: lim,
});

const WEAK_NOTE = (alg: string) => `${alg} is acceptable only with a strong key.`;
const weakAlg = tool({
  nameKh: "កម្មវិធីរកក្បួនដោះស្រាយខ្សោយ JWT",
  family: "security",
  overview: P(
    "Checks the signing algorithm and, when you add the key, its strength: short HMAC secrets, small RSA keys and unsafe algorithms.",
    "ពិនិត្យក្បួនដោះស្រាយចុះហត្ថលេខា ហើយពេលអ្នកបន្ថែមកូនសោ ពិនិត្យកម្លាំងរបស់វា៖ សម្ងាត់ HMAC ខ្លី កូនសោ RSA តូច និងក្បួនដោះស្រាយមិនមានសុវត្ថិភាព។",
  ),
  purpose: P("Finds the weakest link in the signing setup without echoing the secret.", "រកតំណខ្សោយបំផុតក្នុងការកំណត់ចុះហត្ថលេខា ដោយមិនបង្ហាញសម្ងាត់។"),
  whenToUse: P("Use it when auditing an existing system or choosing key sizes.", "ប្រើពេលសវនកម្មប្រព័ន្ធដែលមានស្រាប់ ឬជ្រើសទំហំកូនសោ។"),
  useCase: P(
    "Learn that an HS256 token is signed with a 6 character secret that can be cracked in seconds.",
    "ដឹងថា token HS256 ត្រូវបានចុះហត្ថលេខាដោយសម្ងាត់ 6 តួអក្សរដែលអាចបំបែកបានក្នុងប៉ុន្មានវិនាទី។",
  ),
  options: [tokenOpt, textarea("key")],
  run: form((o) => {
    const t = tokenOf(o);
    const alg = typeof t.header.alg === "string" ? t.header.alg : "";
    const f = [...algFindings(t)];
    let facts: Record<string, unknown>[] = [];
    const k = o.str("key", null);
    if (k && k.trim()) {
      const r = keyFindings(k, alg);
      f.push(...r.findings);
      facts = r.facts;
    } else
      f.push(
        fd(
          "key-not-given",
          "info",
          "No key was given, so only the algorithm name was judged.",
          "Paste the key or secret to check its strength (it never leaves the browser).",
        ),
      );
    return reportOf(f, { algorithm: alg || null, note: alg ? WEAK_NOTE(alg) : null, keyFacts: facts });
  }),
  samples: [
    { token: FX_TOKENS.HS256, key: "secret" },
    { token: FX_TOKENS.RS256, key: JSON.stringify(FX_KEYS.rsa.publicJwk) },
  ],
  related: "jwt-key-configuration-analyzer",
  limits: lim,
});

const unsigned = tool({
  nameKh: "កម្មវិធីរក token JWT គ្មានហត្ថលេខា",
  family: "security",
  overview: P(
    "Detects tokens that are not really signed: alg none in any spelling, empty signature, or a signature of the wrong size.",
    "រក token ដែលមិនបានចុះហត្ថលេខាពិតប្រាកដ៖ alg none គ្រប់ការសរសេរ ហត្ថលេខាទទេ ឬហត្ថលេខាមានទំហំខុស។",
  ),
  purpose: P(
    "Catches the oldest JWT bypass before a lenient library accepts it.",
    "ចាប់បានការជៀសវាង JWT ចំណាស់បំផុត មុនពេល library ដែលអត់ឱនទទួលយក។",
  ),
  whenToUse: P(
    "Use it on tokens that arrive from untrusted sources or in security tests of your login.",
    "ប្រើលើ token ដែលមកពីប្រភពមិនទុកចិត្ត ឬក្នុងការធ្វើតេស្តសុវត្ថិភាពនៃការចូលរបស់អ្នក។",
  ),
  useCase: P(
    "Confirm that a forged admin token with alg none is recognised as unsigned.",
    "បញ្ជាក់ថា token admin ក្លែងក្លាយដែលមាន alg none ត្រូវបានស្គាល់ថាគ្មានហត្ថលេខា។",
  ),
  options: [tokenOpt],
  run: form((o) => {
    const t = tokenOf(o);
    const alg = typeof t.header.alg === "string" ? t.header.alg : "";
    const f: Finding[] = [];
    const none = alg.toLowerCase().replace(/\s/g, "") === "none";
    if (none)
      f.push(
        fd(
          "alg-none",
          "critical",
          `alg is ${JSON.stringify(alg).slice(0, 20)}: the token declares itself unsigned.`,
          "Reject it. Never configure a verifier that accepts none.",
        ),
      );
    if (t.signature.length === 0)
      f.push(fd("sig-empty", none ? "critical" : "high", "The signature part is empty.", "Reject tokens without a signature."));
    if (none && t.signature.length > 0)
      f.push(fd("none-with-signature", "high", "alg none but a signature is present: a classic parser-confusion probe.", "Reject it."));
    const expect: Record<string, number> = { HS256: 32, HS384: 48, HS512: 64, ES256: 64, ES384: 96, ES512: 132, ES256K: 64, EdDSA: 64 };
    if (alg in expect && t.signature.length > 0 && t.signature.length !== expect[alg] && alg !== "EdDSA")
      f.push(
        fd("sig-size", "high", `${alg} signatures are ${expect[alg]} bytes but this one is ${t.signature.length}.`, "Treat it as invalid."),
      );
    return reportOf(f, { unsigned: none || t.signature.length === 0, algorithm: alg || null, signatureBytes: t.signature.length });
  }),
  samples: [{ token: FX_TOKENS.none }, { token: FX_TOKENS.HS256 }],
  related: "jwt-weak-algorithm-detector",
  limits: lim,
});

const confusion = tool({
  nameKh: "កម្មវិធីពិនិត្យហានិភ័យការភ័ន្តច្រឡំក្បួនដោះស្រាយ JWT",
  family: "security",
  overview: P(
    "Flags a mismatch between the algorithm declared by a token and the verifier’s configured key type.",
    "បង្ហាញភាពមិនត្រូវគ្នារវាងក្បួនដោះស្រាយក្នុង token និងប្រភេទកូនសោដែលបានកំណត់សម្រាប់ផ្ទៀងផ្ទាត់។",
  ),
  purpose: P(
    "Checks the header algorithm, the key family and the verifier’s explicit allow-list.",
    "ពិនិត្យក្បួនដោះស្រាយក្នុង header ប្រភេទកូនសោ និងបញ្ជីក្បួនដែលអនុញ្ញាត។",
  ),
  whenToUse: P("Use it when a service verifies tokens with a public key or JWKS.", "ប្រើពេលសេវាផ្ទៀងផ្ទាត់ token ដោយកូនសោសាធារណៈ ឬ JWKS។"),
  useCase: P(
    "Check that an RSA-only verifier rejects tokens that declare an HMAC algorithm.",
    "ពិនិត្យថាកម្មវិធីផ្ទៀងផ្ទាត់សម្រាប់ RSA បដិសេធ token ដែលប្រកាសក្បួន HMAC។",
  ),
  options: [tokenOpt, { ...keyOpt2(), required: true }, text("allowedAlgorithms", "")],
  run: form((o) => {
    const t = tokenOf(o);
    const alg = typeof t.header.alg === "string" ? t.header.alg : "";
    const keyText = o.str("key", null, true) ?? "";
    const keys = parseKeys(keyText);
    const f: Finding[] = [];
    const asym = keys.some((k) => k.jwk.kty !== "oct");
    const allowed = listOf(o.str("allowedAlgorithms", ""));
    if (asym && alg.startsWith("HS")) {
      f.push(
        fd(
          "confusion-header",
          "critical",
          `The key is asymmetric but the header asks for ${alg}: this is the algorithm-confusion pattern.`,
          "Fix the algorithm per key on the server; never read it from the token.",
        ),
      );
    }
    if (allowed.some((a) => a.startsWith("HS")) && allowed.some((a) => !a.startsWith("HS")))
      f.push(
        fd(
          "mixed-allow-list",
          "high",
          "The allow-list mixes HMAC and asymmetric algorithms, which is what makes confusion possible.",
          "Allow one algorithm family per key.",
        ),
      );
    if (!allowed.length)
      f.push(
        fd("no-allow-list", "medium", "No algorithm allow-list was given.", "Pin the accepted algorithms in the verifier configuration."),
      );
    if (!asym && alg && !alg.startsWith("HS"))
      f.push(fd("key-type", "high", `${alg} cannot be verified with a shared secret.`, "Use the matching public key."));
    return reportOf(f, { algorithm: alg || null, keyTypes: keys.map((k) => k.jwk.kty) });
  }),
  samples: [
    { token: FX_TOKENS.RS256, key: JSON.stringify(FX_KEYS.rsa.publicJwk), allowedAlgorithms: "RS256" },
    { token: FX_TOKENS.HS256, key: FX_KEYS.rsa.publicPem, allowedAlgorithms: "HS256, RS256" },
  ],
  related: "jwt-algorithm-validator",
  limits: P(
    "Static configuration check. Verify signatures separately with the configured key and explicit algorithm allow-list.",
    "ពិនិត្យតែការកំណត់។ ផ្ទៀងផ្ទាត់ហត្ថលេខាដោយប្រើកូនសោ និងបញ្ជីក្បួនដែលបានកំណត់។",
  ),
});
function keyOpt2(): JwtOption {
  return textarea("key");
}

const missing = tool({
  nameKh: "កម្មវិធីរក claims ដែលបាត់ក្នុង JWT",
  family: "security",
  overview: P(
    "Lists required claims that a token lacks and explains the risk of each missing one.",
    "រាយ claims ដែលត្រូវការហើយ token បាត់ និងពន្យល់ហានិភ័យនៃម្នាក់ៗដែលបាត់។",
  ),
  purpose: P("Makes sure the token carries the claims your verifier relies on.", "ធានាថា token មាន claims ដែលអ្នកផ្ទៀងផ្ទាត់ពឹងផ្អែក។"),
  whenToUse: P(
    "Use it when designing tokens or debugging why a verifier rejects them.",
    "ប្រើពេលរចនា token ឬដោះស្រាយមូលហេតុដែលអ្នកផ្ទៀងផ្ទាត់បដិសេធវា។",
  ),
  useCase: P(
    "Find that a staging token has no aud, so every service would accept it.",
    "រកឃើញថា token ក្នុង staging គ្មាន aud ដូច្នេះគ្រប់សេវាទទួលយកវា។",
  ),
  options: [tokenOpt, text("requiredClaims", "exp, iat, iss, aud, sub, jti")],
  run: form((o) => {
    const t = tokenOf(o);
    const req = listOf(o.str("requiredClaims", "exp, iat, iss, aud, sub, jti")).slice(0, 50);
    const f = missingClaimFindings(t.payload, req);
    return reportOf(f, {
      required: req,
      present: isObject(t.payload) ? Object.keys(t.payload).filter((k) => req.includes(k)) : [],
      missing: f.map((x) => x.id.replace("missing-", "")),
    });
  }),
  samples: [{ token: FX_TOKENS.minimal }, { token: FX_TOKENS.HS256, requiredClaims: "exp, iss, aud, sub, jti, scope, tenant" }],
  related: "jwt-claims-validator",
  limits: lim,
});

const sensitiveDetector = tool({
  nameKh: "កម្មវិធីរកទិន្នន័យរសើបក្នុង JWT",
  family: "security",
  overview: P(
    "Scans claim names and values for passwords, secrets, card numbers, emails, phone numbers, ID numbers and embedded keys, without printing the values.",
    "ស្កេនឈ្មោះ និងតម្លៃ claim រក ពាក្យសម្ងាត់ សម្ងាត់ លេខកាត អ៊ីមែល លេខទូរស័ព្ទ លេខអត្តសញ្ញាណ និងកូនសោដែលបង្កប់ ដោយមិនបង្ហាញតម្លៃ។",
  ),
  purpose: P(
    "A JWT payload is readable by everyone who holds it; this finds data that should not be there.",
    "payload របស់ JWT អាចអានបានដោយអ្នកកាន់ទាំងអស់; ឧបករណ៍នេះរកទិន្នន័យដែលមិនគួរមាននៅទីនោះ។",
  ),
  whenToUse: P(
    "Use it before logging tokens, sharing them in tickets, or choosing between JWT and JWE.",
    "ប្រើមុនកត់ត្រា token ចែករំលែកក្នុង ticket ឬជ្រើសរវាង JWT និង JWE។",
  ),
  useCase: P(
    "Discover that a profile claim contains a credit card number that passes the Luhn check.",
    "រកឃើញថា claim ប្រូហ្វាលមានលេខកាតឥណទានដែលឆ្លងការត្រួតពិនិត្យ Luhn។",
  ),
  options: [tokenOpt],
  run: form((o) => {
    const t = tokenOf(o);
    const hits = findSensitive(t.payload);
    return reportOf(sensitiveFindings(t.payload), { hits, hitCount: hits.length });
  }),
  samples: [{ token: RISKY }, { token: FX_TOKENS.HS256 }],
  related: "jwt-sensitive-data-masking",
  limits: P(
    "Pattern based: it cannot recognise every kind of personal data and may flag harmless numbers.",
    "ផ្អែកលើលំនាំ៖ វាមិនអាចស្គាល់ទិន្នន័យផ្ទាល់ខ្លួនគ្រប់ប្រភេទទេ ហើយអាចសម្គាល់លេខគ្មានគ្រោះថ្នាក់។",
  ),
});

const masking = tool({
  nameKh: "កម្មវិធីបិទបាំងទិន្នន័យរសើបក្នុង JWT",
  family: "security",
  overview: P(
    "Produces a safe-to-share copy of a token's claims with sensitive values masked, redacted or removed. The token itself is never printed.",
    "បង្កើតច្បាប់ចម្លងដែលអាចចែករំលែកបាននៃ claims ដោយបិទបាំង លុបតម្លៃ ឬដកតម្លៃរសើបចេញ។ token ខ្លួនវាមិនត្រូវបានបង្ហាញទេ។",
  ),
  purpose: P(
    "Lets you paste a token's content into a ticket or chat without leaking personal data.",
    "អនុញ្ញាតឱ្យបិទភ្ជាប់ខ្លឹមសារ token ក្នុង ticket ឬ chat ដោយមិនលេចទិន្នន័យផ្ទាល់ខ្លួន។",
  ),
  whenToUse: P("Use it before sharing a bug report that contains a token.", "ប្រើមុនចែករំលែករបាយការណ៍កំហុសដែលមាន token។"),
  useCase: P(
    "Share the structure of a production token with support while hiding email and phone.",
    "ចែករំលែករចនាសម្ព័ន្ធ token ផលិតកម្មជាមួយផ្នែកជំនួយ ខណៈបិទអ៊ីមែល និងទូរស័ព្ទ។",
  ),
  options: [
    tokenOpt,
    { name: "maskMode", type: "select", default: "mask", options: [{ value: "mask" }, { value: "redact" }, { value: "remove" }] },
    textarea("maskPaths"),
    numOpt("keep", 1, 0, 4),
  ],
  run: form((o) => {
    const t = tokenOf(o);
    const mode = o.choice("maskMode", ["mask", "redact", "remove"] as const, "mask");
    const { masked, masks } = maskClaims(t.payload, mode, listOf(o.str("maskPaths", "")).slice(0, 100), o.int("keep", 1, 0, 4));
    return {
      notice: "Claims only. The token and its signature are not included, and the masked copy cannot be verified.",
      header: { alg: t.header.alg ?? null, typ: t.header.typ ?? null },
      maskedClaims: masked,
      maskedPaths: masks,
      mode,
    };
  }),
  samples: [{ token: RISKY }, { token: RISKY, maskMode: "remove", maskPaths: "sub" }],
  related: "jwt-sensitive-data-detector",
  limits: P(
    "Masking is pattern based: review the result before sharing. The original token must still be treated as compromised if it was exposed.",
    "ការបិទបាំងផ្អែកលើលំនាំ៖ ពិនិត្យលទ្ធផលមុនចែករំលែក។ token ដើមត្រូវចាត់ទុកថាត្រូវបានលេចប្រសិនបើវាត្រូវបានបង្ហាញ។",
  ),
});

const expRisk = tool({
  nameKh: "កម្មវិធីពិនិត្យហានិភ័យផុតកំណត់ JWT",
  family: "security",
  overview: P(
    "Judges the expiry setup: missing exp, millisecond values, already expired, expiring far in the future, nbf after exp.",
    "វិនិច្ឆ័យការកំណត់ផុតកំណត់៖ បាត់ exp តម្លៃមិល្លីវិនាទី ផុតកំណត់រួច ផុតកំណត់ឆ្ងាយពេក nbf ក្រោយ exp។",
  ),
  purpose: P("Catches expiry mistakes that silently disable the protection.", "ចាប់កំហុសផុតកំណត់ដែលបិទការការពារដោយស្ងាត់ៗ។"),
  whenToUse: P("Use it when tokens seem to never expire or expire immediately.", "ប្រើពេល token ហាក់ដូចជាមិនដែលផុត ឬផុតភ្លាមៗ។"),
  useCase: P("Spot that exp is in milliseconds, putting expiry in the year 50000.", "ឃើញថា exp ជាមិល្លីវិនាទី ដែលដាក់ការផុតកំណត់ក្នុងឆ្នាំ 50000។"),
  options: stdOpts,
  run: form((o) => {
    const t = tokenOf(o);
    const now = noteNow(o);
    return reportOf(lifetimeFindings(t.payload, now, parseDuration(o.str("maxLifetime", "1h"), "maxLifetime")), { now });
  }),
  samples: [
    { token: FX_TOKENS.expired, now: NOW },
    { token: NOEXP, now: NOW },
  ],
  related: "jwt-excessive-lifetime-detector",
  limits: lim,
});

const lifetime = tool({
  nameKh: "កម្មវិធីរកអាយុកាល JWT វែងពេក",
  family: "security",
  overview: P(
    "Compares the token lifetime (exp minus iat) with the maximum you allow and rates the excess.",
    "ប្រៀបធៀបអាយុកាល token (exp ដកនឹង iat) ជាមួយអតិបរមាដែលអ្នកអនុញ្ញាត ហើយវាយតម្លៃការលើស។",
  ),
  purpose: P(
    "Long lifetimes turn a leaked token into a long-term key; this keeps them short.",
    "អាយុកាលវែងធ្វើឱ្យ token ដែលលេចក្លាយជាកូនសោរយៈពេលវែង; ឧបករណ៍នេះរក្សាវាខ្លី។",
  ),
  whenToUse: P("Use it while setting token lifetimes or reviewing SSO configuration.", "ប្រើពេលកំណត់អាយុកាល token ឬពិនិត្យការកំណត់ SSO។"),
  useCase: P(
    "Show that a 30 day access token is 720 times the recommended 1 hour.",
    "បង្ហាញថា access token 30 ថ្ងៃគឺ 720 ដងនៃ 1 ម៉ោងដែលបានណែនាំ។",
  ),
  options: [tokenOpt, text("maxLifetime", "15m"), text("now", "")],
  run: form((o) => {
    const t = tokenOf(o);
    const max = parseDuration(o.str("maxLifetime", "15m"), "maxLifetime");
    const p = isObject(t.payload) ? t.payload : {};
    const life = num(p.exp) !== null && num(p.iat) !== null ? (num(p.exp) as number) - (num(p.iat) as number) : null;
    return reportOf(
      lifetimeFindings(t.payload, noteNow(o), max).filter((f) => /lifetime|exp/.test(f.id)),
      {
        lifetimeSeconds: life,
        lifetime: life === null ? null : humanDuration(life),
        allowed: humanDuration(max),
        ratio: life === null ? null : Math.round((life / max) * 100) / 100,
      },
    );
  }),
  samples: [
    { token: LONG, now: NOW },
    { token: FX_TOKENS.HS256, now: NOW, maxLifetime: "30m" },
  ],
  related: "jwt-expiration-risk-checker",
  limits: lim,
});

const replay = tool({
  nameKh: "កម្មវិធីវិភាគហានិភ័យការចាក់ឡើងវិញ JWT",
  family: "security",
  overview: P(
    "Rates how easily a stolen copy of the token could be replayed: jti, aud, exp window and sender binding.",
    "វាយតម្លៃថា ច្បាប់ចម្លង token ដែលត្រូវបានលួចអាចចាក់ឡើងវិញបានងាយប៉ុណ្ណា៖ jti aud រយៈពេល exp និងការចងអ្នកផ្ញើ។",
  ),
  purpose: P(
    "Shows which controls are missing to make replays detectable or useless.",
    "បង្ហាញថាការគ្រប់គ្រងមួយណាដែលបាត់ ដើម្បីធ្វើឱ្យការចាក់ឡើងវិញអាចរកឃើញ ឬគ្មានប្រយោជន៍។",
  ),
  whenToUse: P("Use it for tokens that authorise payments or admin actions.", "ប្រើសម្រាប់ token ដែលអនុញ្ញាតការបង់ប្រាក់ ឬសកម្មភាព admin។"),
  useCase: P("Decide whether a one-hour token needs DPoP or a jti cache.", "សម្រេចថា token មួយម៉ោងត្រូវការ DPoP ឬ jti cache ដែរឬទេ។"),
  options: [tokenOpt, text("now", "")],
  run: form((o) => reportOf(replayFindings(tokenOf(o), noteNow(o)))),
  samples: [
    { token: FX_TOKENS.minimal, now: NOW },
    { token: FX_TOKENS.HS256, now: NOW },
  ],
  related: "jwt-security-analyzer",
  limits: lim,
});

const headerAnalyzer = tool({
  nameKh: "កម្មវិធីវិភាគសុវត្ថិភាព header JWT",
  family: "security",
  overview: P(
    "Inspects the JWT header for attacker-controlled key sources (jku, x5u, jwk), kid injection, crit, zip and weak algorithms.",
    "ត្រួតពិនិត្យ header JWT រកប្រភពកូនសោដែលអ្នកវាយប្រហារគ្រប់គ្រង (jku, x5u, jwk) ការចាក់ kid crit zip និងក្បួនដោះស្រាយខ្សោយ។",
  ),
  purpose: P(
    "The header is read before the signature is checked, so its fields are the first attack surface.",
    "header ត្រូវបានអានមុនពេលពិនិត្យហត្ថលេខា ដូច្នេះវាលរបស់វាគឺផ្ទៃវាយប្រហារដំបូង។",
  ),
  whenToUse: P(
    "Use it on suspicious tokens or when writing verifier code that reads header fields.",
    "ប្រើលើ token គួរឱ្យសង្ស័យ ឬពេលសរសេរកូដផ្ទៀងផ្ទាត់ដែលអាចវាលក្នុង header។",
  ),
  useCase: P("Detect a kid value that carries an SQL injection payload.", "រក kid ដែលមាន payload ចាក់ SQL injection។"),
  options: [tokenOpt],
  run: form((o) => {
    const t = tokenOf(o);
    return reportOf(headerFindings(t), { header: t.header });
  }),
  samples: [{ token: RISKY }, { token: FX_TOKENS.RS256 }],
  related: "jwt-header-validator",
  limits: lim,
});

const payloadAnalyzer = tool({
  nameKh: "កម្មវិធីវិភាគសុវត្ថិភាព payload JWT",
  family: "security",
  overview: P(
    "Checks the payload for missing registered claims, bad lifetimes and sensitive data.",
    "ពិនិត្យ payload រក registered claims ដែលបាត់ អាយុកាលមិនល្អ និងទិន្នន័យរសើប។",
  ),
  purpose: P(
    "Concentrates on the claims part of the token, separate from algorithm and key issues.",
    "ផ្តោតលើផ្នែក claims នៃ token ដោយដាច់ពីបញ្ហាក្បួនដោះស្រាយ និងកូនសោ។",
  ),
  whenToUse: P("Use it when reviewing what your identity provider puts into tokens.", "ប្រើពេលពិនិត្យអ្វីដែលអ្នកផ្តល់អត្តសញ្ញាណដាក់ក្នុង token។"),
  useCase: P(
    "Check that a Keycloak access token has aud, a short exp and no personal data.",
    "ពិនិត្យថា access token របស់ Keycloak មាន aud exp ខ្លី និងគ្មានទិន្នន័យផ្ទាល់ខ្លួន។",
  ),
  options: stdOpts,
  run: form((o) => {
    const t = tokenOf(o);
    return reportOf(payloadFindings(t, noteNow(o), parseDuration(o.str("maxLifetime", "1h"), "maxLifetime")), {
      claimNames: isObject(t.payload) ? Object.keys(t.payload).slice(0, 100) : [],
    });
  }),
  samples: [
    { token: RISKY, now: NOW },
    { token: FX_TOKENS.HS256, now: NOW },
  ],
  related: "jwt-payload-validator",
  limits: lim,
});

// ------------------------------------------------------------------------------------------ settings analyzers
const keyConfig = tool({
  nameKh: "កម្មវិធីវិភាគការកំណត់កូនសោ JWT",
  family: "security",
  overview: P(
    "Analyses a key, JWK, JWKS, PEM or secret: type, size, strength, private parts, missing kid and key use.",
    "វិភាគកូនសោ JWK JWKS PEM ឬសម្ងាត់៖ ប្រភេទ ទំហំ កម្លាំង ផ្នែកឯកជន kid ដែលបាត់ និងការប្រើកូនសោ។",
  ),
  purpose: P(
    "Tells whether a key is fit to sign tokens, without printing it.",
    "ប្រាប់ថាកូនសោសមស្របក្នុងការចុះហត្ថលេខា token ដែរឬទេ ដោយមិនបង្ហាញវា។",
  ),
  whenToUse: P("Use it before deploying a new key or auditing an old one.", "ប្រើមុនដាក់ពង្រាយកូនសោថ្មី ឬសវនកម្មកូនសោចាស់។"),
  useCase: P(
    "Find that a JWKS published for verifiers still contains a private key.",
    "រកឃើញថា JWKS ដែលបានផ្សព្វផ្សាយសម្រាប់អ្នកផ្ទៀងផ្ទាត់នៅតែមានកូនសោឯកជន។",
  ),
  options: [
    { ...keyOpt2(), required: true },
    select("algorithm", ["", "HS256", "HS384", "HS512", "RS256", "PS256", "ES256", "ES384", "ES512", "EdDSA"], ""),
  ],
  run: form((o) => {
    const r = keyFindings(o.str("key", null, true) ?? "", o.str("algorithm", "") || undefined);
    return reportOf(r.findings, { keys: r.facts });
  }),
  samples: [
    { key: FX_HS_SECRET, algorithm: "HS256" },
    { key: JSON.stringify(FX_KEYS.p256.privateJwk), algorithm: "ES256" },
  ],
  related: "jwt-key-strength-analyzer",
  limits: P(
    "Strength is judged from size and simple patterns; it cannot prove a key is random.",
    "កម្លាំងត្រូវបានវិនិច្ឆ័យពីទំហំ និងលំនាំសាមញ្ញ; វាមិនអាចបញ្ជាក់ថាកូនសោចៃដន្យទេ។",
  ),
});

function claimConfig(kind: "audience" | "issuer"): JwtTool {
  const aud = kind === "audience";
  const name = aud ? "aud" : "iss";
  return tool({
    nameKh: aud ? "កម្មវិធីវិភាគការកំណត់ audience JWT" : "កម្មវិធីវិភាគការកំណត់ issuer JWT",
    family: "security",
    overview: aud
      ? P(
          "Reviews the audience values your verifier accepts: empty lists, wildcards, plain http, odd formats, and mismatches with a token.",
          "ពិនិត្យតម្លៃ audience ដែលអ្នកផ្ទៀងផ្ទាត់ទទួលយក៖ បញ្ជីទទេ wildcard http ទម្រង់ចម្លែក និងការមិនត្រូវគ្នាជាមួយ token។",
        )
      : P(
          "Reviews the issuer values your verifier trusts: empty lists, wildcards, plain http, query strings, trailing slash and case mismatches.",
          "ពិនិត្យតម្លៃ issuer ដែលអ្នកផ្ទៀងផ្ទាត់ទុកចិត្ត៖ បញ្ជីទទេ wildcard http query string ស្លាស្សចុង និងភាពខុសគ្នាអក្សរធំតូច។",
        ),
    purpose: aud
      ? P(
          "A missing or wildcard audience check lets a token for one service work on all others.",
          "ការមិនត្រួតពិនិត្យ audience ឬប្រើ wildcard អនុញ្ញាតឱ្យ token សម្រាប់សេវាមួយប្រើបានលើទាំងអស់។",
        )
      : P(
          "A loose issuer check lets another identity provider mint tokens your service accepts.",
          "ការត្រួតពិនិត្យ issuer រលុងអនុញ្ញាតឱ្យអ្នកផ្តល់អត្តសញ្ញាណផ្សេងបង្កើត token ដែលសេវារបស់អ្នកទទួលយក។",
        ),
    whenToUse: P(
      "Use it when configuring or auditing JWT validation in a service or gateway.",
      "ប្រើពេលកំណត់ ឬសវនកម្មការផ្ទៀងផ្ទាត់ JWT ក្នុងសេវា ឬ gateway។",
    ),
    useCase: aud
      ? P(
          "Confirm the audience configured in the gateway matches what the identity provider puts in tokens.",
          "បញ្ជាក់ថា audience ដែលបានកំណត់ក្នុង gateway ត្រូវនឹងអ្វីដែលអ្នកផ្តល់អត្តសញ្ញាណដាក់ក្នុង token។",
        )
      : P(
          "Spot that the issuer is configured without the trailing slash the provider uses.",
          "ឃើញថា issuer ត្រូវបានកំណត់ដោយគ្មានស្លាស្សចុងដែលអ្នកផ្តល់ប្រើ។",
        ),
    options: [textarea("configured", { required: true }), textarea("token")],
    run: form((o) => {
      const cfg = listOf(o.str("configured", null, true));
      const f: Finding[] = [];
      if (cfg.length === 0)
        f.push(
          fd(
            `${name}-none`,
            "critical",
            `No ${kind} is configured: the claim is not checked at all.`,
            `Configure the exact ${kind} values to accept.`,
          ),
        );
      for (const v of cfg.slice(0, 50)) {
        if (/^\*|\*$|^(any|all)$/i.test(v))
          f.push(fd(`${name}-wildcard`, "critical", `A wildcard-like ${kind} value is configured.`, "List exact values."));
        if (/\s/.test(v)) f.push(fd(`${name}-space`, "medium", `A ${kind} value contains whitespace.`, "Remove stray spaces."));
        if (/^http:\/\//i.test(v) && !/localhost|127\.0\.0\.1/.test(v))
          f.push(fd(`${name}-http`, "medium", `A ${kind} value uses plain http.`, "Use https."));
        if (!aud && /[?#]/.test(v))
          f.push(fd("iss-query", "medium", "An issuer contains a query or fragment, which OIDC forbids.", "Use a bare https URL."));
        if (/localhost|127\.0\.0\.1|\.test\b|example\.com/i.test(v) && !/\.example\.test/.test(v))
          f.push(
            fd(
              `${name}-dev`,
              "low",
              `A ${kind} value looks like a development host.`,
              "Make sure production does not trust development values.",
            ),
          );
      }
      if (new Set(cfg).size !== cfg.length) f.push(fd(`${name}-dup`, "low", "Duplicate values are configured.", "Remove duplicates."));
      if (!aud && cfg.length > 1)
        f.push(
          fd(
            "iss-multi",
            "info",
            "Several issuers are trusted: keep a separate key set per issuer to avoid issuer mix-up.",
            "Map each issuer to its own JWKS.",
          ),
        );
      let compare: unknown = null;
      const tokenText = o.str("token", null);
      if (tokenText && tokenText.trim()) {
        const t = parseCompact(tokenText);
        const v = isObject(t.payload) ? t.payload[name] : undefined;
        const got = typeof v === "string" ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
        const hit = got.some((g) => cfg.includes(g));
        compare = { tokenValue: got.slice(0, 10), matches: hit };
        if (!got.length) f.push(fd(`${name}-token-missing`, "high", `The token has no ${name} claim.`, `Issue tokens with ${name}.`));
        else if (!hit) {
          const near = got.some((g) => cfg.some((c) => c.replace(/\/$/, "").toLowerCase() === g.replace(/\/$/, "").toLowerCase()));
          f.push(
            fd(
              `${name}-mismatch`,
              "high",
              near
                ? `The token ${name} differs only by trailing slash or case: exact comparison fails.`
                : `The token ${name} is not among the configured values.`,
              "Make the configured value identical to the token claim.",
            ),
          );
        }
      }
      return reportOf(f, { configured: cfg.slice(0, 50), comparison: compare });
    }),
    samples: aud
      ? [
          { configured: "https://api.example.test", token: FX_TOKENS.HS256 },
          { configured: "*\nhttp://api.example.test", token: FX_TOKENS.HS256 },
        ]
      : [
          { configured: "https://issuer.example.test", token: FX_TOKENS.HS256 },
          { configured: "https://issuer.example.test/\nhttp://issuer.example.test?x=1", token: FX_TOKENS.HS256 },
        ],
    related: aud ? "jwt-audience-validator" : "jwt-issuer-validator",
    limits: lim,
  });
}

// ------------------------------------------------------------------------------------------ transport and storage
const STORE: Record<string, { risk: string; xss: string; csrf: string; verdict: string }> = {
  localStorage: {
    risk: "high",
    xss: "Any script on the page can read it, including a compromised third-party script.",
    csrf: "Not sent automatically, so CSRF does not apply.",
    verdict: "Avoid for refresh tokens; acceptable for short access tokens only with a strict Content-Security-Policy.",
  },
  sessionStorage: {
    risk: "high",
    xss: "Readable by any script on the page, but cleared when the tab closes.",
    csrf: "Not sent automatically.",
    verdict: "Slightly better than localStorage; still exposed to XSS.",
  },
  memory: {
    risk: "low",
    xss: "Not persistent; XSS can still use the token while the page runs.",
    csrf: "Not sent automatically.",
    verdict: "Best for access tokens in single-page apps; renew through a secure refresh cookie.",
  },
  "cookie-httponly": {
    risk: "medium",
    xss: "Scripts cannot read it, though they can still make requests that carry it.",
    csrf: "Sent automatically: needs SameSite and CSRF protection.",
    verdict: "Good for refresh tokens and session-like use with Secure, HttpOnly and SameSite.",
  },
  "cookie-js": {
    risk: "high",
    xss: "Readable by scripts (no HttpOnly).",
    csrf: "Sent automatically.",
    verdict: "Combines both weaknesses: set HttpOnly or move the token to memory.",
  },
  indexedDB: {
    risk: "high",
    xss: "Readable by any script on the origin.",
    csrf: "Not sent automatically.",
    verdict: "Same exposure as localStorage.",
  },
  "mobile-keystore": {
    risk: "low",
    xss: "Not applicable.",
    csrf: "Not applicable.",
    verdict: "Use the platform Keychain or Keystore with biometric protection where possible.",
  },
};
const storageChecker = tool({
  nameKh: "កម្មវិធីពិនិត្យសុវត្ថិភាពកន្លែងរក្សាទុក token JWT",
  family: "security",
  overview: P(
    "Rates where a token is stored (localStorage, memory, cookies, keystore) against XSS and CSRF and gives concrete guidance.",
    "វាយតម្លៃកន្លែងរក្សាទុក token (localStorage អង្គចងចាំ cookie keystore) ទល់នឹង XSS និង CSRF ហើយផ្តល់ការណែនាំជាក់ស្តែង។",
  ),
  purpose: P("Helps choose a storage that matches the token's value and lifetime.", "ជួយជ្រើសកន្លែងរក្សាទុកដែលស្របនឹងតម្លៃ និងអាយុកាលរបស់ token។"),
  whenToUse: P("Use it when designing the login flow of a browser or mobile app.", "ប្រើពេលរចនាលំហូរចូលរបស់កម្មវិធីក្នុងកម្មវិធីរុករក ឬទូរស័ព្ទ។"),
  useCase: P("Decide where a single-page app should keep its refresh token.", "សម្រេចថាកម្មវិធីទំព័រតែមួយគួររក្សា refresh token ត្រង់ណា។"),
  options: [
    select("storage", Object.keys(STORE), "localStorage"),
    select("tokenKind", ["access", "refresh", "id"], "access"),
    bool("csrfProtection", false),
  ],
  run: form((o) => {
    const s = o.str("storage", "localStorage") ?? "localStorage";
    const kind = o.str("tokenKind", "access") ?? "access";
    const facts = STORE[s];
    if (!facts) return failErr("badOption", { name: "storage", reason: "unknown storage" });
    const f: Finding[] = [];
    if (facts.risk === "high") f.push(fd("storage-xss", kind === "refresh" ? "critical" : "high", `${s}: ${facts.xss}`, facts.verdict));
    if (/^cookie/.test(s) && !o.bool("csrfProtection"))
      f.push(
        fd(
          "storage-csrf",
          "high",
          facts.csrf + " No CSRF protection is declared.",
          "Use SameSite=Lax or Strict and a CSRF token for state-changing requests.",
        ),
      );
    if (kind === "refresh" && !/cookie-httponly|mobile-keystore|memory/.test(s))
      f.push(
        fd(
          "refresh-exposed",
          "critical",
          "A refresh token is long lived: its storage must resist XSS.",
          "Keep refresh tokens in an HttpOnly Secure cookie or the platform keystore, and rotate them.",
        ),
      );
    if (kind === "id")
      f.push(
        fd("id-not-api", "info", "ID tokens are for the client, not for calling APIs.", "Send access tokens to APIs, never ID tokens."),
      );
    f.push(fd("storage-verdict", "info", facts.verdict, "Combine with a strict Content-Security-Policy and short lifetimes."));
    return reportOf(f, { storage: s, tokenKind: kind, xss: facts.xss, csrf: facts.csrf, exposure: facts.risk });
  }),
  samples: [
    { storage: "localStorage", tokenKind: "refresh" },
    { storage: "cookie-httponly", tokenKind: "refresh", csrfProtection: true },
  ],
  related: "jwt-cookie-security-checker",
  limits: P(
    "Guidance from general web security practice; it cannot inspect your application.",
    "ការណែនាំពីការអនុវត្តសុវត្ថិភាពគេហទំព័រទូទៅ; វាមិនអាចត្រួតពិនិត្យកម្មវិធីរបស់អ្នកទេ។",
  ),
});

const cookieChecker = tool({
  nameKh: "កម្មវិធីពិនិត្យសុវត្ថិភាព cookie JWT",
  family: "security",
  overview: P(
    "Parses a Set-Cookie header that carries a token and checks HttpOnly, Secure, SameSite, Path, Domain, lifetime, prefixes and size.",
    "ញែក header Set-Cookie ដែលមាន token ហើយពិនិត្យ HttpOnly Secure SameSite Path Domain អាយុកាល បុព្វបទ និងទំហំ។",
  ),
  purpose: P(
    "A well-configured cookie is the safest browser home for a token; this shows what is missing.",
    "cookie ដែលកំណត់បានល្អគឺជាកន្លែងសុវត្ថិភាពបំផុតសម្រាប់ token ក្នុងកម្មវិធីរុករក; ឧបករណ៍នេះបង្ហាញអ្វីដែលបាត់។",
  ),
  whenToUse: P(
    "Use it on the exact Set-Cookie line copied from your server response.",
    "ប្រើលើបន្ទាត់ Set-Cookie ពិតប្រាកដដែលចម្លងពីការឆ្លើយតបម៉ាស៊ីនមេរបស់អ្នក។",
  ),
  useCase: P("Find out that the session cookie lacks SameSite and Secure.", "រកឃើញថា cookie សម័យបាត់ SameSite និង Secure។"),
  options: [textarea("cookie", { required: true }), text("now", "")],
  run: form((o) => {
    const raw = (o.str("cookie", null, true) ?? "").replace(/^\s*set-cookie\s*:\s*/i, "").split(/\r?\n/)[0];
    const parts = raw
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    const [pair, ...attrs] = parts;
    const eq = pair?.indexOf("=") ?? -1;
    if (!pair || eq < 1) return failErr("badOption", { name: "cookie", reason: "expected name=value; attributes" });
    const cname = pair.slice(0, eq);
    const value = pair.slice(eq + 1);
    const at = new Map<string, string>();
    for (const a of attrs) {
      const i = a.indexOf("=");
      at.set((i < 0 ? a : a.slice(0, i)).toLowerCase(), i < 0 ? "" : a.slice(i + 1));
    }
    const f: Finding[] = [];
    if (!at.has("httponly")) f.push(fd("cookie-httponly", "high", "No HttpOnly: scripts (and XSS) can read the cookie.", "Add HttpOnly."));
    if (!at.has("secure")) f.push(fd("cookie-secure", "high", "No Secure: the cookie can travel over plain http.", "Add Secure."));
    const ss = (at.get("samesite") ?? "").toLowerCase();
    if (!at.has("samesite"))
      f.push(
        fd(
          "cookie-samesite-missing",
          "medium",
          "No SameSite attribute: browsers default to Lax, older ones to None.",
          "Set SameSite=Lax or Strict.",
        ),
      );
    else if (ss === "none")
      f.push(
        fd(
          "cookie-samesite-none",
          at.has("secure") ? "medium" : "high",
          at.has("secure")
            ? "SameSite=None sends the cookie cross-site: CSRF protection is required."
            : "SameSite=None requires Secure; browsers reject it otherwise.",
          "Use Lax or Strict unless cross-site use is essential.",
        ),
      );
    else if (!["lax", "strict"].includes(ss))
      f.push(fd("cookie-samesite-bad", "medium", "SameSite has an unknown value.", "Use Lax or Strict."));
    if (!at.has("path") || at.get("path") === "")
      f.push(
        fd(
          "cookie-path",
          "low",
          "No Path: the cookie scope defaults to the request path.",
          "Set Path=/ explicitly (required for the __Host- prefix).",
        ),
      );
    if (at.has("domain"))
      f.push(fd("cookie-domain", "low", "A Domain attribute shares the cookie with every subdomain.", "Omit Domain to keep it host-only."));
    if (cname.startsWith("__Host-") && (!at.has("secure") || at.has("domain") || at.get("path") !== "/"))
      f.push(
        fd(
          "cookie-host-prefix",
          "high",
          "The __Host- prefix needs Secure, Path=/ and no Domain: browsers drop this cookie.",
          "Fix the attributes.",
        ),
      );
    if (cname.startsWith("__Secure-") && !at.has("secure"))
      f.push(fd("cookie-secure-prefix", "high", "The __Secure- prefix needs Secure.", "Add Secure."));
    if (!/^__(Host|Secure)-/.test(cname))
      f.push(
        fd(
          "cookie-prefix",
          "info",
          "Consider the __Host- name prefix for host-locked cookies.",
          "Rename to __Host-<name> with Secure, Path=/ and no Domain.",
        ),
      );
    if (!at.has("max-age") && !at.has("expires"))
      f.push(
        fd(
          "cookie-session",
          "info",
          "No Max-Age or Expires: a session cookie that ends with the browser.",
          "Set Max-Age no longer than the token lifetime.",
        ),
      );
    const size = raw.length;
    if (size > 4096)
      f.push(
        fd(
          "cookie-size",
          "high",
          `The cookie is ${size} bytes; browsers drop cookies over about 4096 bytes.`,
          "Shrink the token or keep it server side.",
        ),
      );
    let jwtShape = false;
    try {
      const t = parseCompact(value);
      jwtShape = true;
      const exp = isObject(t.payload) ? num(t.payload.exp) : null;
      const ma = at.get("max-age");
      if (exp !== null && ma && /^\d+$/.test(ma) && nowSeconds(o.str("now", null)) + Number(ma) > exp + 60)
        f.push(fd("cookie-outlives-token", "medium", "Max-Age outlasts the token's exp.", "Keep the cookie lifetime at or below exp."));
    } catch {
      /* the value is not a JWT: nothing more to check */
    }
    return reportOf(f, { name: cname, valueLooksLikeJwt: jwtShape, bytes: size, attributes: [...at.keys()] });
  }),
  samples: [
    { cookie: `Set-Cookie: session=${FX_TOKENS.HS256}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=3600`, now: NOW },
    { cookie: `Set-Cookie: token=${FX_TOKENS.HS256}; Domain=example.test; SameSite=None`, now: NOW },
  ],
  related: "jwt-token-storage-security-checker",
  limits: P(
    "Parses one Set-Cookie line with simple rules; it does not apply every browser's quirks.",
    "ញែកបន្ទាត់ Set-Cookie មួយដោយច្បាប់សាមញ្ញ; វាមិនអនុវត្តលក្ខណៈពិសេសរបស់កម្មវិធីរុករកទាំងអស់ទេ។",
  ),
});

const authHeader = tool({
  nameKh: "កម្មវិធីត្រួតពិនិត្យ header Authorization JWT",
  family: "security",
  overview: P(
    "Inspects an Authorization header: scheme, spacing, hidden whitespace or line breaks, token shape and size. The payload is not decoded.",
    "ត្រួតពិនិត្យ header Authorization៖ scheme ចន្លោះ ចន្លោះ ឬការបំបែកបន្ទាត់ដែលលាក់ រូបរាង និងទំហំ token។ payload មិនត្រូវបានឌិកូដទេ។",
  ),
  purpose: P("Explains why a server answers 401 to a header that looks right.", "ពន្យល់ហេតុអ្វីម៉ាស៊ីនមេឆ្លើយ 401 ចំពោះ header ដែលមើលទៅត្រឹមត្រូវ។"),
  whenToUse: P(
    "Use it on headers copied from curl, Postman, logs or browser tools.",
    "ប្រើលើ header ដែលចម្លងពី curl, Postman, logs ឬឧបករណ៍កម្មវិធីរុករក។",
  ),
  useCase: P("Spot a doubled space or a trailing newline after Bearer.", "ឃើញចន្លោះពីរដង ឬបន្ទាត់ថ្មីនៅចុងក្រោយ Bearer។"),
  options: [textarea("headerValue", { required: true })],
  run: form((o) => {
    const raw = o.str("headerValue", null, true) ?? "";
    const f: Finding[] = [];
    const line = raw.replace(/^\s*authorization\s*:/i, "");
    if (/\r|\n/.test(line.trim()))
      f.push(fd("hdr-multiline", "high", "The value contains a line break: header injection or a paste accident.", "Send a single line."));
    const v = line.replace(/^[ \t]+/, "");
    const m = /^([A-Za-z]+)( *)(.*)$/s.exec(v.split(/[\r\n]/)[0]);
    const scheme = m?.[1] ?? "";
    const token = (m?.[3] ?? "").trim();
    if (!m) f.push(fd("hdr-empty", "high", "No scheme found.", "Use: Authorization: Bearer <token>."));
    else {
      if (scheme.toLowerCase() === "basic") f.push(fd("hdr-basic", "medium", "Basic is not a JWT scheme.", "Use Bearer for JWTs."));
      else if (scheme.toLowerCase() !== "bearer")
        f.push(fd("hdr-scheme", "high", `The scheme ${JSON.stringify(scheme).slice(0, 20)} is not Bearer.`, "Use Bearer."));
      else if (scheme !== "Bearer")
        f.push(
          fd(
            "hdr-case",
            "low",
            "The scheme is not written Bearer; it is case-insensitive in the standard but some servers are strict.",
            "Write Bearer exactly.",
          ),
        );
      if (m[2].length !== 1) f.push(fd("hdr-space", "medium", "Bearer must be followed by exactly one space.", "Use one space."));
    }
    if (/\s$/.test(v.replace(/[\r\n]+$/, "")) || /[\r\n]$/.test(raw))
      f.push(fd("hdr-trailing", "medium", "There is trailing whitespace or a newline after the token.", "Trim the token before sending."));
    if (token.startsWith('"') || token.endsWith('"'))
      f.push(fd("hdr-quotes", "medium", "The token is wrapped in quotes.", "Send the bare token."));
    if (token && !/^[A-Za-z0-9._~+/=-]+$/.test(token.replace(/^"|"$/g, "")))
      f.push(fd("hdr-charset", "high", "The token has characters outside the token68 set.", "Remove stray characters."));
    let shape: Record<string, unknown> = { parts: token.split(".").length, characters: token.length };
    if (token) {
      try {
        const t = parseCompact(token);
        shape = { ...shape, algorithm: t.header.alg ?? null, typ: t.header.typ ?? null, signatureBytes: t.signature.length };
      } catch {
        f.push(fd("hdr-not-jwt", "high", "The token is not a well-formed compact JWT.", "Check that the whole token was copied."));
      }
    }
    if (token.length > 8000)
      f.push(fd("hdr-big", "medium", `The token is ${token.length} characters; many servers cap headers at 8 KB.`, "Shrink the token."));
    return reportOf(f, { scheme: scheme || null, tokenShape: shape });
  }),
  samples: [{ headerValue: `Authorization: Bearer ${FX_TOKENS.HS256}` }, { headerValue: `authorization:  bearer  "${FX_TOKENS.HS256}" ` }],
  related: "jwt-authorization-header-generator",
  limits: P(
    "It checks one header line and does not decode or verify the token's content.",
    "វាពិនិត្យបន្ទាត់ header មួយ ហើយមិនឌិកូដ ឬផ្ទៀងផ្ទាត់ខ្លឹមសារ token ទេ។",
  ),
});

// ------------------------------------------------------------------------------------------ policy and checklist
const yamlScalar = (v: unknown): string => (typeof v === "string" ? JSON.stringify(v) : String(v));
function toYaml(v: unknown, ind = 0): string {
  const pad = "  ".repeat(ind);
  if (Array.isArray(v)) return v.map((x) => (isObject(x) ? `${pad}-\n${toYaml(x, ind + 1)}` : `${pad}- ${yamlScalar(x)}`)).join("\n");
  if (isObject(v))
    return Object.entries(v)
      .map(([k, x]) =>
        isObject(x) || Array.isArray(x)
          ? `${pad}${JSON.stringify(k)}:\n${toYaml(x, ind + 1)}`
          : `${pad}${JSON.stringify(k)}: ${yamlScalar(x)}`,
      )
      .join("\n");
  return `${pad}${yamlScalar(v)}`;
}
const policyGen = tool({
  nameKh: "កម្មវិធីបង្កើតការកំណត់សុវត្ថិភាព JWT",
  family: "security",
  overview: P(
    "Generates a safe-by-default JWT security policy (algorithms, required claims, lifetimes, storage, rotation) as JSON or YAML for an api, spa, mobile or machine profile.",
    "បង្កើតគោលនយោបាយសុវត្ថិភាព JWT សុវត្ថិភាពតាមលំនាំដើម (ក្បួនដោះស្រាយ claims ត្រូវការ អាយុកាល ការរក្សាទុក ការបង្វិល) ជា JSON ឬ YAML សម្រាប់ប្រូហ្វាល api spa mobile ឬ machine។",
  ),
  purpose: P("Gives a team one agreed document to implement and review against.", "ផ្តល់ឯកសារដែលបានព្រមព្រៀងមួយដល់ក្រុមដើម្បីអនុវត្ត និងពិនិត្យតាម។"),
  whenToUse: P("Use it at the start of a project or when standardising several services.", "ប្រើនៅដើមគម្រោង ឬពេលធ្វើស្តង់ដារសេវាច្រើន។"),
  useCase: P("Produce the policy file a gateway and two services all load.", "បង្កើតឯកសារគោលនយោបាយដែល gateway និងសេវាពីរផ្ទុកទាំងអស់។"),
  options: [
    select("profile", ["api", "spa", "mobile", "machine"], "api"),
    select("algorithm", ["ES256", "RS256", "PS256", "EdDSA", "HS256"], "ES256"),
    text("issuer", "https://issuer.example.test"),
    text("audience", "https://api.example.test"),
    text("accessLifetime", "10m"),
    text("refreshLifetime", "7d"),
    select("policyFormat", ["json", "yaml"], "json"),
  ],
  run: form((o) => {
    const profile = o.str("profile", "api") ?? "api";
    const access = parseDuration(o.str("accessLifetime", "10m"), "accessLifetime");
    const refresh = parseDuration(o.str("refreshLifetime", "7d"), "refreshLifetime");
    if (access < 30 || access > 3600) failErr("badOption", { name: "accessLifetime", reason: "choose between 30 seconds and 1 hour" });
    if (refresh < access || refresh > 90 * 86400)
      failErr("badOption", { name: "refreshLifetime", reason: "choose between the access lifetime and 90 days" });
    const alg = o.str("algorithm", "ES256") ?? "ES256";
    const clean = (n: string, d: string) => {
      const v = (o.str(n, d) ?? d).trim();
      if (/[\u0000-\u001f\u007f]/.test(v) || v.length > 300)
        failErr("badOption", { name: n, reason: "must be a single line of plain text" });
      return v;
    };
    const policy = {
      version: 1,
      profile,
      note: "Generated starting point. Review against your threat model; no secret belongs in this file.",
      validation: {
        algorithms: { allow: [alg], rejectNone: true, algorithmFromToken: false },
        issuer: clean("issuer", "https://issuer.example.test"),
        audience: [clean("audience", "https://api.example.test")],
        requiredClaims: ["iss", "sub", "aud", "exp", "iat", ...(profile === "machine" ? [] : ["jti"])],
        clockSkewSeconds: 30,
        typ: "at+jwt",
        keyLookup: "kid -> configured JWKS only; ignore jku, x5u and jwk headers",
      },
      lifetimes: { accessSeconds: access, refreshSeconds: profile === "machine" ? 0 : refresh, maxAccessSeconds: 3600 },
      keys: {
        source: "configured JWKS URL with cache and rotation",
        minRsaBits: 3072,
        minHmacBytes: 32,
        separateSigningAndEncryptionKeys: true,
        secrets: "environment or secret manager only",
      },
      storage: {
        spa: "access token in memory, refresh token in __Host- HttpOnly Secure SameSite=Strict cookie",
        mobile: "platform Keychain or Keystore",
        api: "never persisted by the server",
        machine: "memory only",
      }[profile],
      rotation: { refreshTokenRotation: profile !== "machine", reuseDetectionRevokesFamily: true, signingKeyRotationDays: 90 },
      revocation: { strategy: "short access tokens plus refresh revocation; jti denylist for emergencies" },
      transport: { tlsOnly: true, tokenInUrl: false, tokenInLogs: false },
    };
    const body = o.str("policyFormat", "json") === "yaml" ? toYaml(policy) : JSON.stringify(policy, null, 2);
    return {
      notice: "Policy document only: nothing is verified or enforced by this tool.",
      format: o.str("policyFormat", "json"),
      policy: body,
      parsed: policy,
    };
  }),
  samples: [
    { profile: "api", algorithm: "ES256" },
    { profile: "spa", algorithm: "EdDSA", policyFormat: "yaml", accessLifetime: "5m", refreshLifetime: "14d" },
  ],
  related: "jwt-security-best-practices-checker",
  limits: P(
    "A generic template: it cannot know your regulatory or product requirements.",
    "ជាគំរូទូទៅ៖ វាមិនអាចដឹងតម្រូវការបទប្បញ្ញត្តិ ឬផលិតផលរបស់អ្នកទេ។",
  ),
});

const ITEMS: [string, string, string][] = [
  ["verify-before-trust", "Verify the signature before reading any claim (3.3)", "RFC 8725 3.3"],
  ["algorithm-allowlist", "Verifier pins an explicit algorithm allow-list (3.1)", "RFC 8725 3.1"],
  ["no-none", "alg none is rejected (3.2)", "RFC 8725 3.2"],
  ["strong-keys", "Keys have enough entropy and size (3.5)", "RFC 8725 3.5"],
  ["no-compression", "No compression (zip) is used (3.6)", "RFC 8725 3.6"],
  ["validate-issuer", "iss is validated (3.8)", "RFC 8725 3.8"],
  ["validate-audience", "aud is validated by every service (3.9)", "RFC 8725 3.9"],
  ["kid-opaque", "kid is treated as opaque and never put in queries or paths (3.10)", "RFC 8725 3.10"],
  ["explicit-typing", "typ is used and checked (3.11)", "RFC 8725 3.11"],
  ["distinct-rules", "Different token kinds use different validation rules and keys (3.12)", "RFC 8725 3.12"],
  ["exp-present", "Tokens carry exp", "RFC 7519 4.1.4"],
  ["short-lifetime", "Access tokens live one hour or less", "RFC 9700"],
  ["no-sensitive-data", "No secrets or personal data in the payload", "RFC 8725 3.11 / 6"],
  ["tls-only", "Tokens travel only over TLS", "RFC 6750"],
  ["safe-storage", "Tokens are stored with XSS and CSRF in mind", "RFC 9700"],
  ["refresh-rotation", "Refresh tokens rotate with reuse detection", "RFC 9700"],
  ["no-key-from-token", "jku, x5u and jwk headers are ignored", "RFC 8725 3.10"],
];
const bestPractice = tool({
  nameKh: "កម្មវិធីពិនិត្យការអនុវត្តល្អបំផុតសុវត្ថិភាព JWT",
  family: "security",
  overview: P(
    "A scored checklist based on RFC 8725 (JWT BCP). Items the pasted token can answer are checked automatically; you answer the rest.",
    "បញ្ជីត្រួតពិនិត្យមានពិន្ទុផ្អែកលើ RFC 8725 (JWT BCP)។ ធាតុដែល token អាចឆ្លើយត្រូវបានពិនិត្យដោយស្វ័យប្រវត្តិ ហើយអ្នកឆ្លើយផ្នែកដែលនៅសល់។",
  ),
  purpose: P("Shows which recommendations your design meets and which are open.", "បង្ហាញថាអនុសាសន៍ណាដែលការរចនារបស់អ្នកបំពេញ និងណាដែលនៅបើកចំហ។"),
  whenToUse: P("Use it in design reviews and before a security audit.", "ប្រើក្នុងការពិនិត្យការរចនា និងមុនសវនកម្មសុវត្ថិភាព។"),
  useCase: P(
    "Answer the server-side items for your API and see a score together with the token's own results.",
    "ឆ្លើយធាតុផ្នែកម៉ាស៊ីនមេសម្រាប់ API របស់អ្នក ហើយមើលពិន្ទុរួមជាមួយលទ្ធផលរបស់ token។",
  ),
  options: [textarea("token"), textarea("answers"), text("now", "")],
  run: form((o) => {
    const ans = new Map<string, boolean>();
    for (const line of (o.str("answers", "") ?? "").split(/\r?\n/).slice(0, 200)) {
      const m = /^\s*([a-z-]+)\s*[:=]\s*(yes|no|true|false)\s*$/i.exec(line);
      if (m) ans.set(m[1].toLowerCase(), /^(yes|true)$/i.test(m[2]));
    }
    const auto = new Map<string, boolean>();
    const tokenText = o.str("token", null);
    if (tokenText && tokenText.trim()) {
      const t = parseCompact(tokenText);
      const now = noteNow(o);
      const h = headerFindings(t);
      const p = isObject(t.payload) ? t.payload : {};
      auto.set("no-none", !h.some((x) => x.id === "alg-none"));
      auto.set("no-compression", !("zip" in t.header));
      auto.set("no-key-from-token", !["jku", "x5u", "jwk"].some((k) => k in t.header));
      auto.set("explicit-typing", typeof t.header.typ === "string" && t.header.typ !== "JWT");
      auto.set("exp-present", num(p.exp) !== null);
      auto.set("short-lifetime", num(p.exp) !== null && (num(p.exp) as number) - (num(p.iat) ?? now) <= 3600);
      auto.set("no-sensitive-data", findSensitive(t.payload).length === 0);
      auto.set("validate-audience", "aud" in p);
      auto.set("validate-issuer", "iss" in p);
    }
    const rows = ITEMS.map(([id, title, ref]) => {
      const a = auto.get(id);
      const b = ans.get(id);
      const source = b !== undefined ? "answer" : a !== undefined ? "token" : "none";
      const status = b !== undefined ? (b ? "pass" : "fail") : a !== undefined ? (a ? "pass" : "fail") : "unknown";
      return { id, title, reference: ref, status, source };
    });
    const pass = rows.filter((r) => r.status === "pass").length;
    const fail = rows.filter((r) => r.status === "fail").length;
    const findings = rows
      .filter((r) => r.status === "fail")
      .map((r) => fd(`bcp-${r.id}`, "medium", `Not met: ${r.title}.`, `See ${r.reference}.`));
    return {
      scope: SCOPE_NOTE,
      score: pass + fail === 0 ? null : Math.round((pass / (pass + fail)) * 100),
      pass,
      fail,
      unknown: rows.length - pass - fail,
      checklist: rows,
      findings,
      hint: "Add answers such as validate-audience: yes for the unknown items.",
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { token: LONG, now: NOW, answers: "algorithm-allowlist: yes\nverify-before-trust: yes\ntls-only: yes\nvalidate-issuer: no" },
  ],
  related: "jwt-security-configuration-generator",
  limits: P(
    "It only knows what the token and your answers say; unknown items do not count toward the score.",
    "វាដឹងតែអ្វីដែល token និងចម្លើយរបស់អ្នកប្រាប់; ធាតុមិនស្គាល់មិនរាប់ក្នុងពិន្ទុទេ។",
  ),
});

export const securityTools: Record<string, JwtTool> = {
  "jwt-security-analyzer": analyzer,
  "jwt-vulnerability-risk-analyzer": vulnerability,
  "jwt-weak-algorithm-detector": weakAlg,
  "jwt-unsigned-token-detector": unsigned,
  "jwt-algorithm-confusion-risk-checker": confusion,
  "jwt-missing-claims-detector": missing,
  "jwt-sensitive-data-detector": sensitiveDetector,
  "jwt-sensitive-data-masking": masking,
  "jwt-expiration-risk-checker": expRisk,
  "jwt-excessive-lifetime-detector": lifetime,
  "jwt-replay-risk-analyzer": replay,
  "jwt-header-security-analyzer": headerAnalyzer,
  "jwt-payload-security-analyzer": payloadAnalyzer,
  "jwt-key-configuration-analyzer": keyConfig,
  "jwt-audience-configuration-analyzer": claimConfig("audience"),
  "jwt-issuer-configuration-analyzer": claimConfig("issuer"),
  "jwt-token-storage-security-checker": storageChecker,
  "jwt-cookie-security-checker": cookieChecker,
  "jwt-authorization-header-inspector": authHeader,
  "jwt-security-configuration-generator": policyGen,
  "jwt-security-best-practices-checker": bestPractice,
};
