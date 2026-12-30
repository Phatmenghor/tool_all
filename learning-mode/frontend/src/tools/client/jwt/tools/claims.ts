/* JWT claims and token management: claim builders, inspectors, time calculators, token generators and lifecycle simulators. */
import { b64uEncode, randomBytes, toHex, utf8 } from "../core/bytes";
import { humanDuration, isoUtc, needTime, parseDuration, readTime, REGISTERED_CLAIMS } from "../core/claims";
import { timeClaims } from "../core/decode";
import { failErr } from "../core/errors";
import { FX_NOW, FX_TOKENS } from "../core/fixtures";
import { isObject, type JsonObject } from "../core/jwt";
import { parseScript, runScenario } from "../core/lifecycle";
import { ALG_VALUES, bool, decodeOnly, form, num, select, text, textarea, type JwtTool, type Pair } from "../core/spec";
import {
  DEMO_KEY_WARNING,
  buildClaims,
  halfHash,
  nowOf,
  readClaims,
  readObject,
  signWith,
  sizeFacts,
  splitList,
  tool,
} from "../core/token-build";

const P = (en: string, kh: string): Pair => [en, kh];
const NOW = String(FX_NOW + 600);
const stable = (v: unknown): string =>
  JSON.stringify(v, (_, x) => (isObject(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x));

const SENSITIVE_NAME = /pass(word|wd)?|secret|api[_-]?key|private|credential|card|ssn|token/i;
const PII_NAMES = new Set([
  "email",
  "phone_number",
  "address",
  "birthdate",
  "name",
  "given_name",
  "family_name",
  "middle_name",
  "gender",
  "ssn",
  "national_id",
]);

/** Warnings about claims that should not travel in a readable token. */
export function claimWarnings(claims: JsonObject): string[] {
  const out: string[] = [];
  for (const k of Object.keys(claims)) {
    if (SENSITIVE_NAME.test(k))
      out.push(
        `The claim "${k}" looks like a secret. A JWT payload is only encoded, not encrypted: anyone holding the token can read it. Use JWE or keep it on the server.`,
      );
    else if (PII_NAMES.has(k))
      out.push(`The claim "${k}" is personal data. It is readable by every holder and logger of the token: include it only when needed.`);
  }
  const { bytes, note } = sizeFacts(claims);
  if (bytes > 4000) out.push(`${note} (${bytes} bytes)`);
  return out;
}

const timeStr = (sec: number | null) => (sec === null ? null : { epoch: sec, utc: isoUtc(sec) });

// ------------------------------------------------------------------------------------------ claim builders
const claimsGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត JWT Claims",
  family: "claims",
  overview: P(
    "Builds a correct registered-claims set (iss, sub, aud, iat, nbf, exp, jti) with times computed from a lifetime.",
    "បង្កើតសំណុំ registered claims ត្រឹមត្រូវ (iss, sub, aud, iat, nbf, exp, jti) ដោយគណនាពេលពីអាយុកាល។",
  ),
  purpose: P(
    "Avoids the usual mistakes: milliseconds instead of seconds, exp before iat, audience as the wrong type.",
    "ជៀសវាងកំហុសទូទៅ៖ ប្រើមិល្លីវិនាទីជំនួសវិនាទី exp មុន iat ឬប្រភេទ audience ខុស។",
  ),
  whenToUse: P(
    "Use it before signing a token in a test, a script or a service to get a correct payload to start from.",
    "ប្រើមុនចុះហត្ថលេខា token ក្នុងការសាកល្បង ស្គ្រីប ឬសេវា ដើម្បីទទួលបាន payload ត្រឹមត្រូវ។",
  ),
  useCase: P(
    "Create the claims of a 15 minute API token for user-1234 with a read scope and two audiences.",
    "បង្កើត claims នៃ API token 15 នាទីសម្រាប់ user-1234 ជាមួយ scope read និង audience ពីរ។",
  ),
  options: [
    text("issuer", "https://issuer.example.test"),
    text("subject", "user-1234"),
    text("audience", "https://api.example.test"),
    text("scope", ""),
    text("expiresIn", "15m"),
    text("notBefore", "0s"),
    text("issuedAt", ""),
    bool("addJti", false),
    textarea("extra"),
    text("now", ""),
  ],
  run: form((o) => {
    const now = nowOf(o);
    const { claims, warnings } = buildClaims(o, now);
    return {
      notice: "These are claims only. Nothing is signed: sign them with a JWT generator before use.",
      claims,
      json: JSON.stringify(claims),
      times: timeClaims(claims, now),
      size: sizeFacts(claims),
      warnings: [...warnings, ...claimWarnings(claims)],
    };
  }),
  samples: [
    {
      issuer: "https://issuer.example.test",
      subject: "user-1234",
      audience: "https://api.example.test",
      scope: "read:profile",
      expiresIn: "15m",
      now: NOW,
    },
    {
      subject: "user-1234",
      audience: "https://api.example.test, https://admin.example.test",
      expiresIn: "1h",
      notBefore: "30s",
      extra: '{"roles":["admin"],"email":"demo@example.test"}',
      now: NOW,
    },
  ],
  related: "jwt-claims-editor",
  limits: P(
    "Claims only; use a JWT generator to sign. The browser cannot know your real issuer or audience values.",
    "claims ប៉ុណ្ណោះ; ប្រើឧបករណ៍បង្កើត JWT ដើម្បីចុះហត្ថលេខា។ កម្មវិធីរុករកមិនអាចដឹងតម្លៃ issuer ឬ audience ពិតរបស់អ្នកទេ។",
  ),
});

const claimsEditor = tool({
  nameKh: "កម្មវិធីកែសម្រួល JWT Claims",
  family: "claims",
  overview: P(
    "Edits the claims of a JSON object or a decoded token: set, replace and remove members and see exactly what changed.",
    "កែ claims នៃ JSON object ឬ token ដែលបានឌិកូដ៖ កំណត់ ជំនួស និងលុបសមាជិក ហើយមើលអ្វីដែលបានផ្លាស់ប្តូរ។",
  ),
  purpose: P(
    "Prepares a modified payload for testing. Editing a signed token always invalidates its signature, and the result says so.",
    "រៀបចំ payload ដែលបានកែសម្រាប់សាកល្បង។ ការកែ token ដែលបានចុះហត្ថលេខាតែងតែធ្វើឱ្យហត្ថលេខាអស់សុពលភាព ហើយលទ្ធផលប្រាប់ពីរឿងនេះ។",
  ),
  whenToUse: P(
    "Use it to try a different role, audience or expiry before re-signing a test token.",
    "ប្រើដើម្បីសាកល្បងតួនាទី audience ឬកាលកំណត់ផ្សេង មុនចុះហត្ថលេខា token សាកល្បងឡើងវិញ។",
  ),
  useCase: P(
    "Take a decoded token, set exp one hour later, remove the email claim and copy the new payload.",
    "យក token ដែលបានឌិកូដ កំណត់ exp ក្រោយមួយម៉ោង លុប claim email ហើយចម្លង payload ថ្មី។",
  ),
  options: [textarea("claims", { required: true }), textarea("set"), text("remove", ""), text("now", "")],
  run: form((o) => {
    const src = readClaims(o.str("claims", null, true));
    const before = src.claims;
    const after: JsonObject = { ...before };
    const set = readObject(o.str("set", null), "The set object", false);
    const removed = splitList(o.str("remove", null));
    for (const k of Object.keys(set)) after[k] = set[k];
    for (const k of removed) delete after[k];
    const changes = {
      added: Object.keys(after).filter((k) => !(k in before)),
      changed: Object.keys(after).filter((k) => k in before && stable(after[k]) !== stable(before[k])),
      removed: Object.keys(before).filter((k) => !(k in after)),
    };
    return {
      ...(src.fromToken
        ? {
            verification: decodeOnly(),
            signatureNote: "The original token's signature does NOT cover the edited claims: it must be signed again.",
          }
        : {}),
      before,
      after,
      changes,
      json: JSON.stringify(after),
      times: timeClaims(after, nowOf(o)),
      warnings: [
        ...src.duplicates.map((d) => `Duplicate member "${d}" in the input JSON: the last value was used.`),
        ...claimWarnings(after),
      ],
    };
  }),
  samples: [
    {
      claims: '{"iss":"https://issuer.example.test","sub":"user-1234","exp":1900003600,"email":"demo@example.test"}',
      set: '{"exp":1900007200,"role":"viewer"}',
      remove: "email",
      now: NOW,
    },
    { claims: FX_TOKENS.HS256, set: '{"aud":"https://admin.example.test"}', remove: "scope, jti", now: NOW },
  ],
  related: "jwt-claims-generator",
  limits: P("Edits claims only; it does not re-sign the token.", "កែ claims ប៉ុណ្ណោះ; មិនចុះហត្ថលេខាលើ token ឡើងវិញទេ។"),
});

const IANA_PUBLIC = new Set([
  "name",
  "given_name",
  "family_name",
  "middle_name",
  "nickname",
  "preferred_username",
  "profile",
  "picture",
  "website",
  "email",
  "email_verified",
  "gender",
  "birthdate",
  "zoneinfo",
  "locale",
  "phone_number",
  "phone_number_verified",
  "address",
  "updated_at",
  "azp",
  "nonce",
  "auth_time",
  "at_hash",
  "c_hash",
  "acr",
  "amr",
  "sid",
  "scope",
  "client_id",
  "cnf",
  "act",
  "may_act",
  "roles",
  "groups",
  "entitlements",
]);
const FORBIDDEN_NAMES = new Set(["__proto__", "constructor", "prototype"]);

const customClaimsGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត Custom Claims",
  family: "claims",
  overview: P(
    "Turns name=value lines into custom claims, protecting registered names and namespacing private ones to avoid collisions.",
    "បម្លែងបន្ទាត់ name=value ទៅជា custom claims ដោយការពារឈ្មោះ registered និងដាក់ namespace លើឈ្មោះឯកជនដើម្បីជៀសវាងការជាន់គ្នា។",
  ),
  purpose: P(
    "RFC 7519 asks private claim names to be collision-resistant. This tool applies a URI namespace and flags personal data and secrets.",
    "RFC 7519 ស្នើឱ្យឈ្មោះ claim ឯកជនមិនជាន់គ្នា។ ឧបករណ៍នេះដាក់ URI namespace និងដាក់សញ្ញាលើទិន្នន័យផ្ទាល់ខ្លួន និងសម្ងាត់។",
  ),
  whenToUse: P(
    "Use it when your API needs roles, tenant ids or feature flags in the token.",
    "ប្រើពេល API របស់អ្នកត្រូវការ roles លេខសម្គាល់ tenant ឬ feature flags ក្នុង token។",
  ),
  useCase: P(
    'Add tenant=acme and roles=["admin"] under https://example.test/claims/ so they never clash with standard claims.',
    'បន្ថែម tenant=acme និង roles=["admin"] ក្រោម https://example.test/claims/ ដើម្បីកុំឱ្យជាន់ claims ស្តង់ដារ។',
  ),
  options: [
    textarea("claimLines", { required: true }),
    text("namespace", "https://example.test/claims/"),
    select("namespaceMode", ["auto", "none"], "auto"),
  ],
  run: form((o) => {
    const ns = o.str("namespace", "https://example.test/claims/") ?? "";
    const mode = o.choice("namespaceMode", ["auto", "none"] as const, "auto");
    const lines = (o.str("claimLines", null, true) ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    if (lines.length > 100) failErr("badOption", { name: "claimLines", reason: "use at most 100 claims" });
    const claims: JsonObject = {};
    const renamed: { from: string; to: string }[] = [];
    const rejected: { line: string; reason: string }[] = [];
    for (const line of lines) {
      const i = line.indexOf("=");
      const name = (i < 0 ? line : line.slice(0, i)).trim();
      if (i < 0 || !name) {
        rejected.push({ line: line.slice(0, 60), reason: "expected name=value" });
        continue;
      }
      if (name in REGISTERED_CLAIMS) {
        rejected.push({
          line: name,
          reason: `"${name}" is a registered claim with a fixed meaning: set it with the claims generator, not as a custom claim`,
        });
        continue;
      }
      if (FORBIDDEN_NAMES.has(name) || !/^[A-Za-z0-9_.:/-]{1,200}$/.test(name)) {
        rejected.push({ line: name.slice(0, 40), reason: "the name must be 1-200 characters of letters, digits and _ . : / -" });
        continue;
      }
      const rawValue = line.slice(i + 1).trim();
      let value: unknown;
      try {
        value = JSON.parse(rawValue);
      } catch {
        value = rawValue;
      }
      const isUri = /^[a-z][a-z0-9+.-]*:\/\//i.test(name);
      const final = mode === "auto" && !isUri && !IANA_PUBLIC.has(name) ? ns + name : name;
      if (final in claims) {
        rejected.push({ line: name, reason: "duplicate claim name" });
        continue;
      }
      claims[final] = value;
      if (final !== name) renamed.push({ from: name, to: final });
    }
    return { claims, json: JSON.stringify(claims), renamed, rejected, size: sizeFacts(claims), warnings: claimWarnings(claims) };
  }),
  samples: [
    { claimLines: 'tenant=acme\nroles=["admin","editor"]\nbeta=true' },
    {
      claimLines: 'iss=evil\nemail=demo@example.test\nhttps://example.test/claims/plan="pro"\nbad name=1\napi_key=abc123',
      namespace: "https://example.test/claims/",
      namespaceMode: "auto",
    },
  ],
  related: "jwt-registered-claims-inspector",
  limits: P(
    "A fixed list of public (IANA-registered) names is kept as-is; the full registry is not bundled.",
    "បញ្ជីឈ្មោះសាធារណៈ (IANA) ជាក់លាក់ត្រូវបានរក្សាដដែល; កម្មវិធីមិនបញ្ចូលបញ្ជីពេញលេញទេ។",
  ),
});

// ------------------------------------------------------------------------------------------ inspectors
const registeredClaimsInspector = tool({
  nameKh: "កម្មវិធីពិនិត្យ Registered Claims",
  family: "claims",
  overview: P(
    "Lists every registered claim (iss, sub, aud, exp, nbf, iat, jti) of a token or claims JSON with its type check and meaning.",
    "រាយ registered claim ទាំងអស់ (iss, sub, aud, exp, nbf, iat, jti) នៃ token ឬ claims JSON ជាមួយការពិនិត្យប្រភេទ និងអត្ថន័យ។",
  ),
  purpose: P(
    "Shows which standard claims are present, whether each has the type RFC 7519 requires and which custom claims are extra.",
    "បង្ហាញថា claims ស្តង់ដារណាមាន ប្រភេទត្រូវតាម RFC 7519 ឬអត់ និង claims ផ្ទាល់ខ្លួនណាបន្ថែម។",
  ),
  whenToUse: P(
    "Use it to review what a token claims about itself. It does not verify the signature.",
    "ប្រើដើម្បីពិនិត្យអ្វីដែល token និយាយអំពីខ្លួនវា។ វាមិនផ្ទៀងផ្ទាត់ហត្ថលេខាទេ។",
  ),
  useCase: P(
    "Find out why an API rejects a token: aud may be a number, or exp may be in milliseconds.",
    "រកមូលហេតុដែល API បដិសេធ token៖ aud អាចជាលេខ ឬ exp អាចជាមិល្លីវិនាទី។",
  ),
  options: [textarea("token", { required: true }), text("now", "")],
  run: form((o) => {
    const src = readClaims(o.str("token", null, true));
    const now = nowOf(o);
    const c = src.claims;
    const rows = Object.entries(REGISTERED_CLAIMS).map(([name, info]) => {
      const v = c[name];
      const present = name in c;
      let typeOk = true;
      if (present) {
        if (["exp", "nbf", "iat"].includes(name)) typeOk = typeof v === "number" && Number.isFinite(v) && v <= 1e11;
        else if (name === "aud")
          typeOk = typeof v === "string" || (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string"));
        else typeOk = typeof v === "string" && v !== "";
      }
      return {
        claim: name,
        present,
        typeOk,
        expectedType: info.type,
        meaning: info.desc[0],
        value: present ? v : undefined,
        ...(present && ["exp", "nbf", "iat"].includes(name) && typeof v === "number"
          ? { utc: isoUtc(v), millisecondsSuspected: v > 1e11 }
          : {}),
      };
    });
    return {
      verification: decodeOnly(),
      source: src.fromToken ? "token payload" : "claims JSON",
      registered: rows,
      missing: rows.filter((r) => !r.present).map((r) => r.claim),
      typeProblems: rows.filter((r) => r.present && !r.typeOk).map((r) => r.claim),
      customClaims: Object.keys(c).filter((k) => !(k in REGISTERED_CLAIMS)),
      times: timeClaims(c, now),
      warnings: src.duplicates.map((d) => `Duplicate member "${d}": parsers disagree on which value wins.`),
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { token: '{"iss":1,"sub":"u","aud":["a",2],"exp":1900003600000,"role":"x"}', now: NOW },
  ],
  related: "jwt-claims-extractor",
  limits: P(
    "Reads claims only: no signature check, no semantic check of iss/aud values.",
    "អាន claims ប៉ុណ្ណោះ៖ មិនពិនិត្យហត្ថលេខា ឬតម្លៃ iss/aud ទេ។",
  ),
});

const claimsComparison = tool({
  nameKh: "កម្មវិធីប្រៀបធៀប JWT Claims",
  family: "claims",
  overview: P(
    "Compares the claims and headers of two tokens (or JSON objects) and lists added, removed, changed and equal claims.",
    "ប្រៀបធៀប claims និង header នៃ token ពីរ (ឬ JSON object) ហើយរាយ claims ដែលបន្ថែម លុប ផ្លាស់ប្តូរ និងដូចគ្នា។",
  ),
  purpose: P(
    "Explains why two tokens behave differently, for example before and after a role change or a refresh.",
    "ពន្យល់ហេតុអ្វី token ពីរមានអាកប្បកិរិយាខុសគ្នា ឧទាហរណ៍មុន និងក្រោយការប្តូរតួនាទី ឬ refresh។",
  ),
  whenToUse: P("Use it when a user reports different access with two tokens.", "ប្រើពេលអ្នកប្រើរាយការណ៍ថាទទួលបានសិទ្ធិខុសគ្នាជាមួយ token ពីរ។"),
  useCase: P(
    "Compare an access token issued before and after a refresh to see that only iat, exp and jti changed.",
    "ប្រៀបធៀប access token មុន និងក្រោយ refresh ដើម្បីឃើញថាមានតែ iat, exp និង jti ដែលប្តូរ។",
  ),
  options: [textarea("token", { required: true }), textarea("token2", { required: true }), text("ignore", "")],
  run: form((o) => {
    const a = readClaims(o.str("token", null, true));
    const b = readClaims(o.str("token2", null, true));
    const ignore = new Set(splitList(o.str("ignore", null)));
    const keys = [...new Set([...Object.keys(a.claims), ...Object.keys(b.claims)])].filter((k) => !ignore.has(k));
    const changed = keys
      .filter((k) => k in a.claims && k in b.claims && stable(a.claims[k]) !== stable(b.claims[k]))
      .map((k) => ({ claim: k, first: a.claims[k], second: b.claims[k] }));
    const onlyFirst = keys.filter((k) => k in a.claims && !(k in b.claims));
    const onlySecond = keys.filter((k) => !(k in a.claims) && k in b.claims);
    const same = keys.filter((k) => k in a.claims && k in b.claims && stable(a.claims[k]) === stable(b.claims[k]));
    const hk = [...new Set([...Object.keys(a.header ?? {}), ...Object.keys(b.header ?? {})])];
    const headerChanged = hk
      .filter((k) => stable(a.header?.[k]) !== stable(b.header?.[k]))
      .map((k) => ({ member: k, first: a.header?.[k], second: b.header?.[k] }));
    return {
      verification: decodeOnly(),
      identical: !changed.length && !onlyFirst.length && !onlySecond.length,
      ignored: [...ignore],
      claims: { onlyInFirst: onlyFirst, onlyInSecond: onlySecond, changed, same },
      header: a.header && b.header ? { changed: headerChanged } : "a header is only available when both inputs are tokens",
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, token2: FX_TOKENS.expired },
    { token: FX_TOKENS.HS256, token2: FX_TOKENS.expired, ignore: "iat,nbf,exp" },
  ],
  related: "jwt-token-comparison",
  limits: P(
    "Compares decoded claims; it says nothing about which signature is valid.",
    "ប្រៀបធៀប claims ដែលបានឌិកូដ; មិនប្រាប់ថាហត្ថលេខាណាត្រឹមត្រូវទេ។",
  ),
});

/** Resolves a path such as a.b[0].c without ever touching prototype members. */
export function resolvePath(root: unknown, path: string): { found: boolean; value?: unknown } {
  const segs = [...path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)].map((m) => (m[2] !== undefined ? Number(m[2]) : m[1]));
  if (!segs.length) return { found: false };
  let cur: unknown = root;
  for (const s of segs) {
    if (typeof s === "string" && FORBIDDEN_NAMES.has(s)) return { found: false };
    if (typeof s === "number") {
      if (!Array.isArray(cur) || s >= cur.length) return { found: false };
      cur = cur[s];
    } else {
      if (!isObject(cur) || !Object.prototype.hasOwnProperty.call(cur, s)) return { found: false };
      cur = cur[s];
    }
  }
  return { found: true, value: cur };
}

const claimsExtractor = tool({
  nameKh: "កម្មវិធីស្រង់ JWT Claims",
  family: "claims",
  overview: P(
    "Extracts chosen claims from a token or claims JSON by path, including nested objects and array positions.",
    "ស្រង់ claims ដែលបានជ្រើសពី token ឬ claims JSON តាមផ្លូវ រួមទាំង object ជាន់ក្នុង និងទីតាំង array។",
  ),
  purpose: P(
    "Pulls out only the values you need, such as realm_access.roles or aud[0], without reading the whole payload.",
    "ទាញយកតែតម្លៃដែលអ្នកត្រូវការ ដូចជា realm_access.roles ឬ aud[0] ដោយមិនអានទាំង payload។",
  ),
  whenToUse: P(
    "Use it to check one claim across many tokens or to copy values into a script.",
    "ប្រើដើម្បីពិនិត្យ claim មួយក្នុង token ច្រើន ឬចម្លងតម្លៃទៅស្គ្រីប។",
  ),
  useCase: P(
    "Extract sub and the roles list from a Keycloak style token to build an authorization test.",
    "ស្រង់ sub និងបញ្ជី roles ពី token ស្ទីល Keycloak ដើម្បីបង្កើតការសាកល្បងសិទ្ធិ។",
  ),
  options: [textarea("token", { required: true }), textarea("paths")],
  run: form((o) => {
    const src = readClaims(o.str("token", null, true));
    const paths = (o.str("paths", null) ?? "")
      .split(/\r?\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (paths.length > 200) failErr("badOption", { name: "paths", reason: "use at most 200 paths" });
    const list = paths.length ? paths : Object.keys(src.claims);
    const values: Record<string, unknown> = {};
    const missing: string[] = [];
    for (const p of list) {
      const r = paths.length ? resolvePath(src.claims, p) : { found: true, value: src.claims[p] };
      if (r.found) values[p] = r.value;
      else missing.push(p);
    }
    return { verification: decodeOnly(), values, missing };
  }),
  samples: [
    { token: FX_TOKENS.HS256, paths: "sub\nscope\nexp" },
    {
      token: '{"sub":"u1","realm_access":{"roles":["admin","user"]},"aud":["a","b"]}',
      paths: "realm_access.roles\naud[1]\nrealm_access.roles[0]\nmissing.path\n__proto__.x",
    },
  ],
  related: "jwt-registered-claims-inspector",
  limits: P("Supports dotted and [n] paths only, not wildcards or filters.", "គាំទ្រតែផ្លូវជាចុច និង [n]៖ មិនគាំទ្រ wildcard ឬ filter ទេ។"),
});

// ------------------------------------------------------------------------------------------ time calculators
function claimTimes(src: ReturnType<typeof readClaims> | null) {
  const c = src?.claims ?? {};
  const n = (k: string) => (typeof c[k] === "number" ? (c[k] as number) : null);
  return { iat: n("iat"), nbf: n("nbf"), exp: n("exp") };
}
const rel = (target: number, now: number) => (target >= now ? `in ${humanDuration(target - now)}` : `${humanDuration(now - target)} ago`);
const optToken = (o: { str: (n: string, d: null) => string | null }) => {
  const t = o.str("token", null);
  return t && t.trim() ? readClaims(t) : null;
};

const expirationCalculator = tool({
  nameKh: "កម្មវិធីគណនាពេលផុតកំណត់ JWT",
  family: "claims",
  overview: P(
    "Computes exp from an issue time and a lifetime, or reads exp from a token, and shows it as seconds, milliseconds and UTC.",
    "គណនា exp ពីពេលចេញ និងអាយុកាល ឬអាន exp ពី token ហើយបង្ហាញជាវិនាទី មិល្លីវិនាទី និង UTC។",
  ),
  purpose: P(
    "Gets the exp value right: JWT time is whole seconds since 1970 in UTC, not milliseconds.",
    "ធ្វើឱ្យតម្លៃ exp ត្រឹមត្រូវ៖ ពេលវេលា JWT គឺវិនាទីពេញចាប់ពី 1970 ជា UTC មិនមែនមិល្លីវិនាទីទេ។",
  ),
  whenToUse: P(
    "Use it when choosing token lifetimes or when a token expires earlier or later than expected.",
    "ប្រើពេលជ្រើសអាយុកាល token ឬពេល token ផុតកំណត់មុន ឬក្រោយការរំពឹង។",
  ),
  useCase: P(
    "A 1 hour token issued at a known instant: get the exact exp to paste into a test payload.",
    "token 1 ម៉ោងដែលចេញនៅពេលដែលស្គាល់៖ ទទួល exp ពិតប្រាកដដើម្បីបិទភ្ជាប់ក្នុង payload សាកល្បង។",
  ),
  options: [textarea("token"), text("issuedAt", ""), text("expiresIn", "15m"), text("now", "")],
  run: form((o) => {
    const now = nowOf(o);
    const src = optToken(o);
    const t = claimTimes(src);
    let iat: number;
    let exp: number;
    if (src && t.exp !== null) {
      iat = t.iat ?? now;
      exp = t.exp;
    } else {
      const raw = o.str("issuedAt", null);
      iat = raw ? needTime(raw, "issuedAt") : now;
      exp = iat + parseDuration(o.str("expiresIn", "15m"), "expiresIn");
    }
    return {
      ...(src ? { verification: decodeOnly() } : {}),
      source: src && t.exp !== null ? "token" : "computed from issuedAt + expiresIn",
      issuedAt: timeStr(iat),
      exp: { ...timeStr(Math.floor(exp)), milliseconds: Math.floor(exp) * 1000 },
      lifetime: { seconds: exp - iat, human: humanDuration(exp - iat) },
      now: timeStr(now),
      status: now >= exp ? `expired ${rel(exp, now)}` : `valid, expires ${rel(exp, now)}`,
      note: "exp must be whole seconds since 1970-01-01T00:00:00Z. A 13-digit number is milliseconds and would put the expiry thousands of years away.",
    };
  }),
  samples: [
    { issuedAt: String(FX_NOW), expiresIn: "1h", now: NOW },
    { token: FX_TOKENS.HS256, now: String(FX_NOW + 4000) },
  ],
  related: "jwt-remaining-lifetime-calculator",
  limits: P("Times are UTC and use your device clock unless you set now.", "ពេលវេលាជា UTC ហើយប្រើនាឡិកាឧបករណ៍របស់អ្នក លុះត្រាតែអ្នកកំណត់ now។"),
});

const remainingLifetime = tool({
  nameKh: "កម្មវិធីគណនាអាយុកាលនៅសល់ JWT",
  family: "claims",
  overview: P(
    "Shows how much lifetime a token has left, how much is used and whether it is valid, expired or not yet active.",
    "បង្ហាញថា token នៅសល់អាយុកាលប៉ុន្មាន ប្រើអស់ប៉ុន្មាន និងមានសុពលភាព ផុតកំណត់ ឬមិនទាន់សកម្ម។",
  ),
  purpose: P(
    "Helps decide when a client should refresh a token, and applies a clock skew the same way a verifier would.",
    "ជួយសម្រេចពេលដែល client គួរ refresh token និងអនុវត្ត clock skew ដូចអ្នកផ្ទៀងផ្ទាត់។",
  ),
  whenToUse: P(
    "Use it while debugging 401 errors that appear a few minutes after login.",
    "ប្រើពេលដោះស្រាយកំហុស 401 ដែលលេចឡើងប៉ុន្មាននាទីក្រោយចូលគណនី។",
  ),
  useCase: P(
    "Check that a 15 minute token has 5 minutes left and plan a refresh at 80 percent of its life.",
    "ពិនិត្យថា token 15 នាទីនៅសល់ 5 នាទី ហើយគ្រោង refresh នៅ 80 ភាគរយនៃអាយុកាល។",
  ),
  options: [textarea("token", { required: true }), text("now", ""), num("clockSkew", 0, 0, 86400)],
  run: form((o) => {
    const now = nowOf(o);
    const skew = o.int("clockSkew", 0, 0, 86400);
    const t = claimTimes(readClaims(o.str("token", null, true)));
    if (t.exp === null)
      return { verification: decodeOnly(), state: "no-exp", message: "The token has no exp claim: it never expires on its own." };
    const remaining = t.exp - now;
    const life = t.iat !== null ? t.exp - t.iat : null;
    const state =
      t.nbf !== null && now < t.nbf - skew
        ? "not-yet-valid"
        : now >= t.exp + skew
          ? "expired"
          : now >= t.exp
            ? "expired-within-skew"
            : "valid";
    return {
      verification: decodeOnly(),
      state,
      exp: timeStr(t.exp),
      remaining: { seconds: remaining, human: remaining >= 0 ? humanDuration(remaining) : `expired ${humanDuration(-remaining)} ago` },
      ...(life && life > 0
        ? {
            percentUsed: Math.min(100, Math.max(0, Math.round(((now - (t.iat as number)) / life) * 1000) / 10)),
            suggestedRefreshAt: timeStr(Math.floor((t.iat as number) + life * 0.8)),
          }
        : {}),
      clockSkew: skew,
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { token: FX_TOKENS.HS256, now: String(FX_NOW + 3630), clockSkew: 60 },
  ],
  related: "jwt-expiration-calculator",
  limits: P(
    "The token is only decoded: an expired state here is a reading of exp, not a verification.",
    "token ត្រូវបានឌិកូដប៉ុណ្ណោះ៖ ស្ថានភាពផុតកំណត់នៅទីនេះជាការអាន exp មិនមែនការផ្ទៀងផ្ទាត់ទេ។",
  ),
});

const issuedAtCalculator = tool({
  nameKh: "កម្មវិធីគណនាពេលចេញ JWT (iat)",
  family: "claims",
  overview: P(
    "Reads or converts the issued-at (iat) time and shows the token age, with a future-dated check.",
    "អាន ឬបម្លែងពេលចេញ (iat) ហើយបង្ហាញអាយុ token ជាមួយការពិនិត្យថា iat នៅអនាគតឬអត់។",
  ),
  purpose: P(
    "An iat in the future means the issuer clock is ahead or the token was forged; this tool makes that visible.",
    "iat នៅអនាគតមានន័យថានាឡិកាអ្នកចេញលឿន ឬ token ក្លែង; ឧបករណ៍នេះធ្វើឱ្យឃើញច្បាស់។",
  ),
  whenToUse: P(
    "Use it to compute token age for max-age rules or to find clock drift between services.",
    "ប្រើដើម្បីគណនាអាយុ token សម្រាប់ច្បាប់ max-age ឬរកការរសាត់នាឡិកាក្នុងសេវា។",
  ),
  useCase: P(
    "Confirm a token was issued 10 minutes ago and is within a 15 minute max-age policy.",
    "បញ្ជាក់ថា token ត្រូវបានចេញ 10 នាទីមុន និងស្ថិតក្នុងគោលនយោបាយ max-age 15 នាទី។",
  ),
  options: [textarea("token"), text("issuedAt", ""), text("now", ""), num("clockSkew", 60, 0, 86400)],
  run: form((o) => {
    const now = nowOf(o);
    const src = optToken(o);
    const raw = o.str("issuedAt", null);
    const iat = raw ? needTime(raw, "issuedAt") : src ? claimTimes(src).iat : null;
    if (iat === null) return failErr("badOption", { name: "issuedAt", reason: "give a token with an iat claim or an issuedAt time" });
    const skew = o.int("clockSkew", 60, 0, 86400);
    return {
      ...(src && !raw ? { verification: decodeOnly() } : {}),
      iat: timeStr(Math.floor(iat)),
      now: timeStr(now),
      age: { seconds: now - iat, human: now >= iat ? humanDuration(now - iat) : `${humanDuration(iat - now)} in the future` },
      inFuture: iat > now + skew,
      verdict:
        iat > now + skew
          ? `iat is ${humanDuration(iat - now)} ahead of this clock (more than the ${skew}s skew): check clock drift or forgery.`
          : "iat is in the past or within the allowed clock skew.",
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { issuedAt: String(FX_NOW + 900), now: NOW, clockSkew: 30 },
  ],
  related: "jwt-not-before-calculator",
  limits: P(
    "Reads iat only; it cannot tell whether the issuer's clock or yours is wrong.",
    "អាន iat ប៉ុណ្ណោះ; មិនអាចប្រាប់ថានាឡិកាអ្នកចេញ ឬនាឡិកាអ្នកខុសទេ។",
  ),
});

const notBeforeCalculator = tool({
  nameKh: "កម្មវិធីគណនា JWT Not Before (nbf)",
  family: "claims",
  overview: P(
    "Reads or computes the not-before (nbf) time and tells when the token becomes usable, with clock skew applied.",
    "អាន ឬគណនាពេល nbf ហើយប្រាប់ថា token អាចប្រើបានពេលណា ដោយអនុវត្ត clock skew។",
  ),
  purpose: P(
    "Explains 401 errors from tokens used a few seconds too early, a common cause of clock-drift bugs.",
    "ពន្យល់កំហុស 401 ពី token ដែលប្រើមុនពេលប៉ុន្មានវិនាទី ដែលជាមូលហេតុទូទៅនៃកំហុសនាឡិការសាត់។",
  ),
  whenToUse: P("Use it when a freshly issued token is rejected as not yet valid.", "ប្រើពេល token ដែលទើបចេញត្រូវបានបដិសេធថាមិនទាន់មានសុពលភាព។"),
  useCase: P(
    "A token with nbf 30 seconds ahead: see when it activates and whether a 60 second skew would accept it.",
    "token ដែល nbf នៅមុខ 30 វិនាទី៖ មើលពេលវាសកម្ម និងថា skew 60 វិនាទីនឹងទទួលយកវាឬអត់។",
  ),
  options: [
    textarea("token"),
    text("nbfTime", ""),
    text("issuedAt", ""),
    text("notBefore", "0s"),
    text("now", ""),
    num("clockSkew", 0, 0, 86400),
  ],
  run: form((o) => {
    const now = nowOf(o);
    const src = optToken(o);
    const skew = o.int("clockSkew", 0, 0, 86400);
    let nbf: number | null = null;
    let source = "";
    const given = o.str("nbfTime", null);
    if (given) {
      nbf = needTime(given, "nbfTime");
      source = "nbfTime option";
    } else if (src && claimTimes(src).nbf !== null) {
      nbf = claimTimes(src).nbf;
      source = "token nbf claim";
    } else {
      const iatRaw = o.str("issuedAt", null);
      const iat = iatRaw ? needTime(iatRaw, "issuedAt") : (claimTimes(src).iat ?? now);
      nbf = iat + parseDuration(o.str("notBefore", "0s"), "notBefore");
      source = "issuedAt + notBefore delay";
    }
    const active = now >= (nbf as number);
    return {
      ...(src && source === "token nbf claim" ? { verification: decodeOnly() } : {}),
      source,
      nbf: timeStr(Math.floor(nbf as number)),
      now: timeStr(now),
      active,
      activeAcceptedWithSkew: now >= (nbf as number) - skew,
      message: active
        ? `nbf passed ${humanDuration(now - (nbf as number))} ago.`
        : `The token activates in ${humanDuration((nbf as number) - now)}${now >= (nbf as number) - skew ? ", but the clock skew would accept it now" : ""}.`,
    };
  }),
  samples: [
    { nbfTime: String(FX_NOW + 630), now: NOW, clockSkew: 60 },
    { token: FX_TOKENS.HS256, now: String(FX_NOW - 30) },
  ],
  related: "jwt-issued-at-calculator",
  limits: P(
    "Reads or computes nbf only; it does not decide whether skew is acceptable for your service.",
    "អាន ឬគណនា nbf ប៉ុណ្ណោះ; មិនសម្រេចថា skew អាចទទួលយកបានសម្រាប់សេវារបស់អ្នកទេ។",
  ),
});

const UNITS = { seconds: 1, milliseconds: 1e3, microseconds: 1e6, nanoseconds: 1e9 } as const;
const timestampConverter = tool({
  nameKh: "កម្មវិធីបម្លែងពេលវេលា JWT",
  family: "claims",
  overview: P(
    "Converts Unix timestamps and ISO 8601 dates both ways and detects seconds, milliseconds, microseconds or nanoseconds.",
    "បម្លែង Unix timestamp និងកាលបរិច្ឆេទ ISO 8601 ទាំងពីរទិស ហើយរកឃើញវិនាទី មិល្លីវិនាទី មីក្រូវិនាទី ឬណាណូវិនាទី។",
  ),
  purpose: P(
    "Catches the most common JWT time bug: a millisecond timestamp (13 digits) used where seconds are required.",
    "ចាប់កំហុសពេលវេលា JWT ទូទៅបំផុត៖ timestamp មិល្លីវិនាទី (13 ខ្ទង់) ដែលប្រើជំនួសវិនាទី។",
  ),
  whenToUse: P("Use it to read exp, nbf and iat values or to create them from a date.", "ប្រើដើម្បីអានតម្លៃ exp, nbf និង iat ឬបង្កើតពីកាលបរិច្ឆេទ។"),
  useCase: P(
    "Convert 1900003600 and 1900003600000 and see that the second one is milliseconds.",
    "បម្លែង 1900003600 និង 1900003600000 ហើយឃើញថាលេខទីពីរជាមិល្លីវិនាទី។",
  ),
  options: [
    textarea("value", { required: true }),
    select("unit", ["auto", "seconds", "milliseconds", "microseconds", "nanoseconds"], "auto"),
    text("now", ""),
  ],
  run: form((o) => {
    const now = nowOf(o);
    const unit = o.choice("unit", ["auto", "seconds", "milliseconds", "microseconds", "nanoseconds"] as const, "auto");
    const lines = (o.str("value", null, true) ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 200) failErr("badOption", { name: "value", reason: "use at most 200 lines" });
    const rows = lines.map((input) => {
      if (!/^-?\d+(\.\d+)?$/.test(input)) {
        const s = readTime(input);
        return s === null
          ? { input, error: "not a Unix number or an ISO 8601 date" }
          : {
              input,
              interpretedAs: "ISO 8601 date",
              seconds: Math.floor(s),
              milliseconds: Math.floor(s) * 1000,
              utc: isoUtc(s),
              relative: rel(s, now),
            };
      }
      const n = Number(input);
      const detected =
        Math.abs(n) < 1e11 ? "seconds" : Math.abs(n) < 1e14 ? "milliseconds" : Math.abs(n) < 1e17 ? "microseconds" : "nanoseconds";
      const u = unit === "auto" ? detected : unit;
      const sec = n / UNITS[u];
      return {
        input,
        interpretedAs: u,
        seconds: Math.floor(sec),
        milliseconds: Math.floor(sec * 1000),
        utc: isoUtc(sec),
        relative: isoUtc(sec) ? rel(sec, now) : null,
        ...(u !== "seconds"
          ? { warning: `This looks like ${u}. JWT claims (exp, nbf, iat) must be whole seconds: use ${Math.floor(sec)}.` }
          : {}),
      };
    });
    return { timezone: "All output is UTC. JWT NumericDate has no time zone.", now: timeStr(now), results: rows };
  }),
  samples: [
    { value: "1900003600\n1900003600000\n2030-03-17T17:46:40Z", now: NOW },
    { value: "1900003600000", unit: "seconds", now: NOW },
  ],
  related: "jwt-expiration-calculator",
  limits: P(
    "Dates before year 1 or after 9999 are shown without a UTC string. Auto detection is a digit-count heuristic.",
    "កាលបរិច្ឆេទមុនឆ្នាំ 1 ឬក្រោយ 9999 មិនបង្ហាញខ្សែ UTC។ ការរកឃើញស្វ័យប្រវត្តិជាការប៉ាន់ស្មានតាមចំនួនខ្ទង់។",
  ),
});

const LIFE_RULES: Record<string, { max: number; ideal: string }> = {
  access: { max: 3600, ideal: "5-15 minutes" },
  id: { max: 3600, ideal: "5-10 minutes" },
  refresh: { max: 30 * 86400, ideal: "hours to 30 days with rotation" },
  other: { max: 86400, ideal: "as short as practical" },
};
const tokenLifetimeCalculator = tool({
  nameKh: "កម្មវិធីគណនាអាយុកាល Token",
  family: "claims",
  overview: P(
    "Calculates the lifetime parts of a token (iat to exp, nbf delay, age, remaining) and rates them for the kind of token.",
    "គណនាផ្នែកអាយុកាលរបស់ token (iat ដល់ exp, ការពន្យារ nbf, អាយុ, នៅសល់) ហើយវាយតម្លៃតាមប្រភេទ token។",
  ),
  purpose: P(
    "Long-lived access tokens are the main reason a leaked token stays dangerous; this tool flags them.",
    "access token អាយុវែងគឺជាមូលហេតុចម្បងដែល token ដែលលេចធ្លាយនៅតែគ្រោះថ្នាក់; ឧបករណ៍នេះដាក់សញ្ញាលើវា។",
  ),
  whenToUse: P("Use it in a security review or when tuning token lifetimes.", "ប្រើក្នុងការពិនិត្យសុវត្ថិភាព ឬពេលកែអាយុកាល token។"),
  useCase: P(
    "Rate a 24 hour access token and learn it is far above the 1 hour guideline.",
    "វាយតម្លៃ access token 24 ម៉ោង ហើយដឹងថាវាលើសគោលការណ៍ 1 ម៉ោងឆ្ងាយ។",
  ),
  options: [textarea("token", { required: true }), select("kind", ["access", "id", "refresh", "other"], "access"), text("now", "")],
  run: form((o) => {
    const now = nowOf(o);
    const kind = o.choice("kind", ["access", "id", "refresh", "other"] as const, "access");
    const t = claimTimes(readClaims(o.str("token", null, true)));
    const rule = LIFE_RULES[kind];
    const life = t.exp !== null && t.iat !== null ? t.exp - t.iat : null;
    const rating =
      t.exp === null ? "unlimited" : life === null ? "unknown (no iat)" : life <= 0 ? "invalid" : life > rule.max ? "too long" : "ok";
    return {
      verification: decodeOnly(),
      kind,
      iat: timeStr(t.iat),
      nbf: timeStr(t.nbf),
      exp: timeStr(t.exp),
      lifetime: life === null ? null : { seconds: life, human: humanDuration(life) },
      nbfDelay: t.nbf !== null && t.iat !== null ? { seconds: t.nbf - t.iat } : null,
      age: t.iat !== null ? { seconds: now - t.iat, human: humanDuration(now - t.iat) } : null,
      remaining: t.exp !== null ? { seconds: t.exp - now, human: humanDuration(t.exp - now) } : null,
      guideline: { maxSeconds: rule.max, ideal: rule.ideal },
      rating,
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, kind: "access", now: NOW },
    { token: FX_TOKENS.HS256, kind: "id", now: NOW },
  ],
  related: "jwt-expiration-calculator",
  limits: P(
    "Guideline limits are common practice, not a standard: your threat model decides.",
    "ដែនកំណត់គោលការណ៍ជាការអនុវត្តទូទៅ មិនមែនស្តង់ដារទេ៖ គំរូហានិភ័យរបស់អ្នកជាអ្នកសម្រេច។",
  ),
});

// ------------------------------------------------------------------------------------------ token id generator
function uuidV4(): string {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = toHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export function uuidV7(ms: number): string {
  const b = randomBytes(16);
  let t = BigInt(Math.floor(ms));
  for (let i = 5; i >= 0; i--) {
    b[i] = Number(t & 0xffn);
    t >>= 8n;
  }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = toHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
const tokenIdGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត Token ID (jti)",
  family: "claims",
  overview: P(
    "Generates unique token identifiers (jti) with the browser's secure random generator: UUIDv4, UUIDv7, Base64URL or hex.",
    "បង្កើតលេខសម្គាល់ token ពិសេស (jti) ដោយប្រើម៉ាស៊ីនបង្កើតចៃដន្យសុវត្ថិភាពរបស់កម្មវិធីរុករក៖ UUIDv4 UUIDv7 Base64URL ឬ hex។",
  ),
  purpose: P(
    "A jti lets a server detect replay and revoke one token. The result shows how many random bits each id carries.",
    "jti ជួយឱ្យម៉ាស៊ីនមេរកឃើញការប្រើឡើងវិញ និងដកហូត token មួយ។ លទ្ធផលបង្ហាញចំនួនប៊ីតចៃដន្យនៃ id នីមួយៗ។",
  ),
  whenToUse: P(
    "Use it when adding jti to claims or when seeding a denylist in tests.",
    "ប្រើពេលបន្ថែម jti ក្នុង claims ឬបញ្ចូលទិន្នន័យ denylist ក្នុងការសាកល្បង។",
  ),
  useCase: P(
    "Create 5 UUIDv7 ids that sort by creation time to index a revocation table efficiently.",
    "បង្កើត UUIDv7 ចំនួន 5 ដែលរៀបតាមពេលបង្កើត ដើម្បីដាក់លិបិក្រមតារាងដកហូតបានល្អ។",
  ),
  options: [
    select("idFormat", ["uuidv4", "uuidv7", "base64url", "hex"], "uuidv4"),
    num("count", 3, 1, 50),
    num("bytes", 16, 8, 64),
    text("now", ""),
  ],
  run: form((o) => {
    const fmt = o.choice("idFormat", ["uuidv4", "uuidv7", "base64url", "hex"] as const, "uuidv4");
    const count = o.int("count", 3, 1, 50);
    const bytes = o.int("bytes", 16, 8, 64);
    const ms = (o.str("now", null) ? nowOf(o) : Date.now() / 1000) * 1000;
    const ids = Array.from({ length: count }, () =>
      fmt === "uuidv4"
        ? uuidV4()
        : fmt === "uuidv7"
          ? uuidV7(ms)
          : fmt === "base64url"
            ? b64uEncode(randomBytes(bytes))
            : toHex(randomBytes(bytes)),
    );
    const bits = fmt === "uuidv4" ? 122 : fmt === "uuidv7" ? 74 : bytes * 8;
    return {
      format: fmt,
      ids,
      randomBits: bits,
      note:
        bits >= 96
          ? "Enough randomness that accidental collisions are practically impossible."
          : "Few random bits: collisions become likely at large volumes.",
      guidance: "Treat a jti as unique per issuer. A jti is an identifier, not a secret: do not use it as a password or session key.",
    };
  }),
  samples: [
    { idFormat: "uuidv4", count: 3 },
    { idFormat: "base64url", count: 2, bytes: 32 },
  ],
  random: true,
  related: "jwt-claims-generator",
  limits: P(
    "Uses crypto.getRandomValues. UUIDv7 embeds a millisecond timestamp, which reveals the creation time.",
    "ប្រើ crypto.getRandomValues។ UUIDv7 បង្កប់ timestamp មិល្លីវិនាទី ដែលបង្ហាញពេលបង្កើត។",
  ),
});

// ------------------------------------------------------------------------------------------ token generators
const signOpts = [select("algorithm", [...ALG_VALUES], "HS256"), textarea("key"), text("kid", "")];
function header(o: { str: (n: string, d: string | null) => string | null }, typ: string): JsonObject {
  const h: JsonObject = { typ };
  const kid = o.str("kid", null);
  if (kid) h.kid = kid;
  return h;
}
const signedReport = async (alg: string, key: string, h: JsonObject, claims: JsonObject, extra: Record<string, unknown> = {}) => {
  const s = await signWith(alg, key, h, claims);
  const warnings = [...(s.demoKey ? [DEMO_KEY_WARNING] : []), ...claimWarnings(claims)];
  if (alg.startsWith("HS") && !s.demoKey && key.trim().length < 32 && !key.trim().startsWith("{"))
    warnings.push("The HMAC secret is shorter than 32 bytes: RFC 7518 requires at least the hash size.");
  return { token: s.token, header: s.header, payload: claims, usedDemoKey: s.demoKey, ...extra, warnings };
};
const tokenLimits = P(
  "Signing happens in your browser. Without a key it uses the public demo key: that token is for tests only.",
  "ការចុះហត្ថលេខាធ្វើក្នុងកម្មវិធីរុករកអ្នក។ បើគ្មានកូនសោ វាប្រើកូនសោសាកល្បងសាធារណៈ៖ token នោះសម្រាប់ការសាកល្បងប៉ុណ្ណោះ។",
);

const accessTokenGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត Access Token",
  family: "claims",
  overview: P(
    "Builds and signs a JWT access token shaped after RFC 9068: typ at+jwt, iss, sub, aud, client_id, scope, iat, exp and jti.",
    "បង្កើត និងចុះហត្ថលេខា access token JWT តាមរចនាសម្ព័ន្ធ RFC 9068៖ typ at+jwt, iss, sub, aud, client_id, scope, iat, exp និង jti។",
  ),
  purpose: P(
    "Gives test suites and local services a realistic bearer token with short, correct times and secure algorithm choices.",
    "ផ្តល់ការសាកល្បង និងសេវាក្នុងស្រុកនូវ bearer token ជាក់ស្តែងដែលមានពេលខ្លីត្រឹមត្រូវ និងជម្រើសក្បួនដោះស្រាយសុវត្ថិភាព។",
  ),
  whenToUse: P(
    "Use it to call a protected API in development or to build fixtures for authorization tests.",
    "ប្រើដើម្បីហៅ API ដែលការពារក្នុងការអភិវឌ្ឍន៍ ឬបង្កើត fixture សម្រាប់ការសាកល្បងសិទ្ធិ។",
  ),
  useCase: P(
    "Mint a 15 minute token with scope read:profile for client web-app to test a resource server.",
    "បង្កើត token 15 នាទីជាមួយ scope read:profile សម្រាប់ client web-app ដើម្បីសាកល្បង resource server។",
  ),
  options: [
    ...signOpts,
    text("issuer", "https://issuer.example.test"),
    text("subject", "user-1234"),
    text("audience", "https://api.example.test"),
    text("scope", "read:profile"),
    text("clientId", "web-app"),
    text("expiresIn", "15m"),
    text("jti", ""),
    select("typ", ["at+jwt", "JWT"], "at+jwt"),
    textarea("extra"),
    text("now", ""),
  ],
  run: form(async (o) => {
    const now = nowOf(o);
    const { claims, warnings } = buildClaims(o, now);
    delete claims.nbf;
    const cid = o.str("clientId", "web-app");
    if (cid) claims.client_id = cid;
    const alg = o.choice("algorithm", ALG_VALUES, "HS256");
    const r = await signedReport(alg, o.str("key", "") ?? "", header(o, o.choice("typ", ["at+jwt", "JWT"] as const, "at+jwt")), claims);
    return { ...r, warnings: [...warnings, ...r.warnings] };
  }),
  samples: [
    { algorithm: "HS256", jti: "demo-0001", now: String(FX_NOW) },
    {
      algorithm: "EdDSA",
      subject: "service-42",
      scope: "read:orders write:orders",
      audience: "https://orders.example.test",
      expiresIn: "5m",
      jti: "demo-0002",
      extra: '{"roles":["ci"]}',
      now: String(FX_NOW),
    },
  ],
  random: true,
  related: "jwt-refresh-token-generator",
  limits: tokenLimits,
});

const refreshTokenGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត Refresh Token",
  family: "claims",
  overview: P(
    "Creates a refresh token: a random opaque string (recommended) or a signed JWT, with a family id for rotation tracking.",
    "បង្កើត refresh token៖ ខ្សែអក្សរចៃដន្យ opaque (ណែនាំ) ឬ JWT ដែលបានចុះហត្ថលេខា ជាមួយលេខសម្គាល់ក្រុមសម្រាប់តាមដានការបង្វិល។",
  ),
  purpose: P(
    "Refresh tokens are long-lived credentials. An opaque value stored hashed on the server can be revoked and never leaks claims.",
    "refresh token ជាអត្តសញ្ញាណប័ត្រអាយុវែង។ តម្លៃ opaque ដែលរក្សាទុកជា hash នៅម៉ាស៊ីនមេអាចដកហូតបាន ហើយមិនលេចធ្លាយ claims។",
  ),
  whenToUse: P("Use it to prepare tokens for refresh and rotation tests.", "ប្រើដើម្បីរៀបចំ token សម្រាប់ការសាកល្បង refresh និងការបង្វិល។"),
  useCase: P(
    "Generate an opaque refresh token and the SHA-256 value your database should store instead of the token.",
    "បង្កើត refresh token opaque និងតម្លៃ SHA-256 ដែលមូលដ្ឋានទិន្នន័យគួររក្សាទុកជំនួស token។",
  ),
  options: [
    select("refreshKind", ["opaque", "jwt"], "opaque"),
    ...signOpts,
    text("issuer", "https://issuer.example.test"),
    text("subject", "user-1234"),
    text("audience", "https://issuer.example.test"),
    text("clientId", "web-app"),
    text("refreshExpiresIn", "30d"),
    text("family", ""),
    text("jti", ""),
    text("now", ""),
  ],
  run: form(async (o) => {
    const now = nowOf(o);
    const kind = o.choice("refreshKind", ["opaque", "jwt"] as const, "opaque");
    const life = parseDuration(o.str("refreshExpiresIn", "30d"), "refreshExpiresIn");
    const family = o.str("family", null) || b64uEncode(randomBytes(9));
    const base = { type: kind, family, expiresAt: timeStr(now + life), lifetime: humanDuration(life) };
    if (kind === "opaque") {
      const token = b64uEncode(randomBytes(32));
      const hash = b64uEncode(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(token))));
      return {
        ...base,
        token,
        storeOnServer: { sha256Base64url: hash, expiresAt: base.expiresAt, family },
        guidance: [
          "Store only the hash, never the token.",
          "Rotate on every use and revoke the family when a spent token is replayed.",
          "Bind it to the client and send it only over TLS (httpOnly, Secure, SameSite cookie in browsers).",
        ],
        randomBits: 256,
      };
    }
    const claims: JsonObject = {
      iss: o.str("issuer", "https://issuer.example.test"),
      sub: o.str("subject", "user-1234"),
      aud: o.str("audience", "https://issuer.example.test"),
      client_id: o.str("clientId", "web-app"),
      iat: Math.floor(now),
      exp: Math.floor(now + life),
      jti: o.str("jti", null) === "auto" || !o.str("jti", null) ? b64uEncode(randomBytes(12)) : o.str("jti", ""),
      fam: family,
      use: "refresh",
    };
    const r = await signedReport(o.choice("algorithm", ALG_VALUES, "HS256"), o.str("key", "") ?? "", header(o, "JWT"), claims, base);
    return {
      ...r,
      guidance: [
        "A JWT refresh token cannot be revoked by itself: keep a server-side list by jti or family.",
        "Its payload is readable: prefer an opaque token.",
      ],
    };
  }),
  samples: [
    { refreshKind: "jwt", jti: "demo-r-0001", family: "fam-demo-1", now: String(FX_NOW) },
    { refreshKind: "opaque", family: "fam-demo-2", refreshExpiresIn: "7d", now: String(FX_NOW) },
  ],
  random: true,
  related: "jwt-token-pair-generator",
  limits: tokenLimits,
});

const idTokenGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត ID Token",
  family: "claims",
  overview: P(
    "Builds an OpenID Connect ID token with the required claims (iss, sub, aud, exp, iat), nonce and optional at_hash and c_hash.",
    "បង្កើត ID token របស់ OpenID Connect ជាមួយ claims ចាំបាច់ (iss, sub, aud, exp, iat) nonce និង at_hash និង c_hash ជាជម្រើស។",
  ),
  purpose: P(
    "at_hash and c_hash are computed exactly as OIDC Core 3.1.3.6 specifies: the left half of the hash of the token or code.",
    "at_hash និង c_hash ត្រូវបានគណនាតាម OIDC Core 3.1.3.6៖ ពាក់កណ្តាលខាងឆ្វេងនៃ hash របស់ token ឬ code។",
  ),
  whenToUse: P(
    "Use it to test a relying party that validates ID tokens, including its nonce and hash checks.",
    "ប្រើដើម្បីសាកល្បង relying party ដែលផ្ទៀងផ្ទាត់ ID token រួមទាំងការពិនិត្យ nonce និង hash។",
  ),
  useCase: P(
    "Create an RS256 ID token for client s6BhdRkqt3 with nonce and an at_hash for a given access token.",
    "បង្កើត ID token RS256 សម្រាប់ client s6BhdRkqt3 ជាមួយ nonce និង at_hash សម្រាប់ access token ដែលបានផ្តល់។",
  ),
  options: [
    select("algorithm", [...ALG_VALUES], "RS256"),
    textarea("key"),
    text("kid", ""),
    text("issuer", "https://issuer.example.test"),
    text("subject", "user-1234"),
    text("audience", "s6BhdRkqt3"),
    text("expiresIn", "10m"),
    text("nonce", ""),
    text("accessToken", ""),
    text("authCode", ""),
    textarea("profile"),
    text("now", ""),
  ],
  run: form(async (o) => {
    const now = nowOf(o);
    const alg = o.choice("algorithm", ALG_VALUES, "RS256");
    const life = parseDuration(o.str("expiresIn", "10m"), "expiresIn");
    const claims: JsonObject = {
      iss: o.str("issuer", null),
      sub: o.str("subject", null),
      aud: o.str("audience", null),
      exp: Math.floor(now + life),
      iat: Math.floor(now),
      auth_time: Math.floor(now),
    };
    const nonce = o.str("nonce", null);
    if (nonce) claims.nonce = nonce;
    const at = o.str("accessToken", null);
    if (at) claims.at_hash = await halfHash(alg, at);
    const code = o.str("authCode", null);
    if (code) claims.c_hash = await halfHash(alg, code);
    Object.assign(claims, readObject(o.str("profile", null), "The profile claims", false));
    const warn = nonce ? null : "No nonce: with the implicit or hybrid flow the nonce is required to stop replay (OIDC Core 3.1.2.1).";
    const r = await signedReport(alg, o.str("key", "") ?? "", header(o, "JWT"), claims);
    return {
      ...r,
      requiredClaimsPresent: ["iss", "sub", "aud", "exp", "iat"].every((k) => k in claims),
      warnings: [...r.warnings, ...(warn ? [warn] : [])],
    };
  }),
  samples: [
    {
      algorithm: "RS256",
      audience: "s6BhdRkqt3",
      nonce: "n-0S6_WzA2Mj",
      accessToken: "jHkWEdUXMU1BwAsC4vtUsZwnNvTIxEl0z9K3vx5KF0Y",
      now: String(FX_NOW),
    },
    {
      algorithm: "ES256",
      authCode: "Qcb0Orv1zh30vL1MPRsbm-diHiMwcLyZvn1arpZv-Jxf_11jnpEX3Tgfvk",
      nonce: "abc",
      profile: '{"name":"Demo User","email":"demo@example.test"}',
      now: String(FX_NOW),
    },
  ],
  random: true,
  related: "openid-connect-id-token-validator",
  limits: P(
    "A real ID token must be issued by your provider after authentication; this builds test tokens only. The demo key is public.",
    "ID token ពិតត្រូវចេញដោយអ្នកផ្តល់សេវារបស់អ្នកក្រោយការផ្ទៀងផ្ទាត់៖ ឧបករណ៍នេះបង្កើតតែ token សាកល្បង។ កូនសោសាកល្បងជាសាធារណៈ។",
  ),
});

const tokenPairGenerator = tool({
  nameKh: "កម្មវិធីបង្កើត Token Pair",
  family: "claims",
  overview: P(
    "Creates an access token and a refresh token together, in the shape of an OAuth 2.0 token response.",
    "បង្កើត access token និង refresh token ជាមួយគ្នា ក្នុងទម្រង់ការឆ្លើយតប token របស់ OAuth 2.0។",
  ),
  purpose: P(
    "Both tokens share a family id so rotation and reuse detection can be tested end to end.",
    "token ទាំងពីរចែករំលែកលេខសម្គាល់ក្រុម ដូច្នេះអាចសាកល្បងការបង្វិល និងការរកឃើញការប្រើឡើងវិញពីដើមដល់ចប់។",
  ),
  whenToUse: P(
    "Use it to produce the login response your mock identity provider should return.",
    "ប្រើដើម្បីបង្កើតការឆ្លើយតបចូលគណនីដែល identity provider ក្លែងក្លាយរបស់អ្នកគួរត្រឡប់។",
  ),
  useCase: P(
    "Generate a 15 minute access token and a 7 day opaque refresh token for a mobile client.",
    "បង្កើត access token 15 នាទី និង refresh token opaque 7 ថ្ងៃសម្រាប់ mobile client។",
  ),
  options: [
    ...signOpts,
    text("issuer", "https://issuer.example.test"),
    text("subject", "user-1234"),
    text("audience", "https://api.example.test"),
    text("scope", "read:profile"),
    text("clientId", "web-app"),
    text("accessExpiresIn", "15m"),
    text("refreshExpiresIn", "7d"),
    select("refreshKind", ["opaque", "jwt"], "opaque"),
    text("family", ""),
    text("jti", ""),
    text("now", ""),
  ],
  run: form(async (o) => {
    const now = nowOf(o);
    const family = o.str("family", null) || b64uEncode(randomBytes(9));
    const aLife = parseDuration(o.str("accessExpiresIn", "15m"), "accessExpiresIn");
    const rLife = parseDuration(o.str("refreshExpiresIn", "7d"), "refreshExpiresIn");
    const jti = o.str("jti", null);
    const claims: JsonObject = {
      iss: o.str("issuer", null),
      sub: o.str("subject", null),
      aud: o.str("audience", null),
      client_id: o.str("clientId", "web-app"),
      scope: o.str("scope", null),
      iat: Math.floor(now),
      exp: Math.floor(now + aLife),
      jti: jti && jti !== "auto" ? jti : b64uEncode(randomBytes(12)),
      sid: family,
    };
    const alg = o.choice("algorithm", ALG_VALUES, "HS256");
    const key = o.str("key", "") ?? "";
    const at = await signedReport(alg, key, header(o, "at+jwt"), claims);
    let refresh: string;
    if (o.choice("refreshKind", ["opaque", "jwt"] as const, "opaque") === "opaque") refresh = b64uEncode(randomBytes(32));
    else
      refresh = (
        await signedReport(
          alg,
          key,
          { typ: "JWT" },
          {
            iss: claims.iss,
            sub: claims.sub,
            aud: claims.iss,
            iat: Math.floor(now),
            exp: Math.floor(now + rLife),
            jti: (jti && jti !== "auto" ? jti : b64uEncode(randomBytes(12))) + "-r",
            fam: family,
            use: "refresh",
          },
        )
      ).token;
    return {
      response: { access_token: at.token, token_type: "Bearer", expires_in: aLife, refresh_token: refresh, scope: claims.scope },
      refreshExpiresIn: rLife,
      family,
      accessPayload: claims,
      usedDemoKey: at.usedDemoKey,
      warnings: at.warnings,
    };
  }),
  samples: [
    { algorithm: "HS256", jti: "demo-0001", family: "fam-demo-1", refreshKind: "jwt", now: String(FX_NOW) },
    {
      algorithm: "EdDSA",
      refreshKind: "opaque",
      accessExpiresIn: "5m",
      refreshExpiresIn: "1d",
      family: "fam-demo-2",
      jti: "demo-0002",
      now: String(FX_NOW),
    },
  ],
  random: true,
  related: "jwt-token-refresh-simulator",
  limits: tokenLimits,
});

// ------------------------------------------------------------------------------------------ lifecycle simulators
const simOptions = [
  text("accessTtl", "15m"),
  text("refreshTtl", "7d"),
  bool("rotate", true),
  bool("reuseDetection", true),
  text("seed", "demo"),
  text("now", ""),
  textarea("script"),
];
function sim(def: string, overrides: Partial<{ rotate: boolean; reuseDetection: boolean; refreshTtl: string }> = {}) {
  const options = simOptions.map((x) =>
    x.name === "script" ? { ...x, default: def } : x.name in overrides ? { ...x, default: overrides[x.name as keyof typeof overrides] } : x,
  );
  const run = form(async (o) => {
    const start = o.str("now", null) ? nowOf(o) : Math.floor(Date.now() / 1000);
    const script = parseScript(o.str("script", null) || def);
    return runScenario({
      accessTtl: parseDuration(o.str("accessTtl", "15m"), "accessTtl"),
      refreshTtl: parseDuration(o.str("refreshTtl", overrides.refreshTtl ?? "7d"), "refreshTtl"),
      rotate: o.bool("rotate", overrides.rotate ?? true),
      reuseDetection: o.bool("reuseDetection", overrides.reuseDetection ?? true),
      seed: o.str("seed", "demo") ?? "demo",
      start,
      script,
    });
  });
  return { options, run };
}
const simLimits = P(
  "A deterministic in-memory model with a fake server: it teaches the flow but is not your real provider, storage or network.",
  "ម៉ូដែលក្នុងអង្គចងចាំដែលកំណត់ជាមុនជាមួយម៉ាស៊ីនមេក្លែងក្លាយ៖ វាបង្រៀនលំហូរ ប៉ុន្តែមិនមែនជា provider ការផ្ទុក ឬបណ្តាញពិតរបស់អ្នកទេ។",
);
const SAMPLE = { now: String(FX_NOW) };

const refreshSim = sim("login\nwait 10m\ncall\nwait 6m\ncall\nrefresh\ncall\nreplay-refresh\ncall");
const revokeSim = sim("login\ncall\nrevoke-access\ncall\nrefresh\ncall\nlogout\ncall\nrefresh", { rotate: true });
const rotationSim = sim("login\nrefresh\ncall\nreplay-refresh\ncall\nrefresh", { rotate: true, reuseDetection: true });
const lifecycleSim = sim("login\ncall\nwait 14m\ncall\nrefresh\ncall\nwait 8d\nrefresh\ncall\nlogin\nlogout\ncall", { refreshTtl: "7d" });

const tokenRefreshSimulator = tool({
  nameKh: "កម្មវិធីក្លែងធ្វើ Token Refresh",
  family: "lifecycle",
  overview: P(
    "Simulates an access token expiring and a refresh token obtaining a new one, on a fake in-memory server with a controllable clock.",
    "ក្លែងធ្វើ access token ផុតកំណត់ និង refresh token ទទួលបានថ្មី នៅលើម៉ាស៊ីនមេក្លែងក្លាយក្នុងអង្គចងចាំដែលមាននាឡិកាអាចគ្រប់គ្រងបាន។",
  ),
  purpose: P(
    "Shows the 401 that follows expiry, the refresh call and what happens when an old refresh token is replayed.",
    "បង្ហាញ 401 ដែលកើតមានក្រោយផុតកំណត់ ការហៅ refresh និងអ្វីដែលកើតឡើងពេល refresh token ចាស់ត្រូវបានប្រើឡើងវិញ។",
  ),
  whenToUse: P(
    "Use it to design client refresh logic before touching a real identity provider.",
    "ប្រើដើម្បីរចនាតក្កវិជ្ជា refresh របស់ client មុនប៉ះ identity provider ពិត។",
  ),
  useCase: P(
    "Verify a 15 minute token fails at minute 16 and succeeds after a refresh.",
    "ផ្ទៀងផ្ទាត់ថា token 15 នាទីបរាជ័យនៅនាទីទី 16 ហើយជោគជ័យក្រោយ refresh។",
  ),
  ...refreshSim,
  samples: [SAMPLE, { ...SAMPLE, accessTtl: "5m", script: "login\nwait 6m\ncall\nrefresh\ncall" }],
  related: "jwt-token-rotation-simulator",
  limits: simLimits,
});
const tokenRevocationSimulator = tool({
  nameKh: "កម្មវិធីក្លែងធ្វើ Token Revocation",
  family: "lifecycle",
  overview: P(
    "Simulates revoking a single access token by jti and ending a whole session, and shows which later calls are rejected.",
    "ក្លែងធ្វើការដកហូត access token មួយតាម jti និងបញ្ចប់សម្រង់ទាំងមូល ហើយបង្ហាញការហៅក្រោយៗដែលត្រូវបានបដិសេធ។",
  ),
  purpose: P(
    "A signed JWT stays valid until exp unless the resource server checks a revocation list: this makes that cost visible.",
    "JWT ដែលបានចុះហត្ថលេខានៅតែមានសុពលភាពរហូតដល់ exp លុះត្រាតែ resource server ពិនិត្យបញ្ជីដកហូត៖ ឧបករណ៍នេះបង្ហាញថ្លៃដើមនោះ។",
  ),
  whenToUse: P(
    "Use it to decide between short lifetimes, a jti denylist and token introspection.",
    "ប្រើដើម្បីសម្រេចរវាងអាយុកាលខ្លី denylist jti និង token introspection។",
  ),
  useCase: P(
    "Revoke a stolen access token's jti and prove the next call returns 401 while a refreshed token works.",
    "ដកហូត jti នៃ access token ដែលត្រូវបានលួច ហើយបង្ហាញថាការហៅបន្ទាប់ត្រឡប់ 401 ខណៈ token ថ្មីដំណើរការ។",
  ),
  ...revokeSim,
  samples: [SAMPLE, { ...SAMPLE, script: "login\nrevoke-access\ncall\nlogout\nrefresh" }],
  related: "jwt-token-revocation-reference",
  limits: simLimits,
});
const tokenRotationSimulator = tool({
  nameKh: "កម្មវិធីក្លែងធ្វើ Token Rotation",
  family: "lifecycle",
  overview: P(
    "Simulates refresh token rotation with reuse detection: a spent refresh token that is replayed revokes the whole family.",
    "ក្លែងធ្វើការបង្វិល refresh token ជាមួយការរកឃើញការប្រើឡើងវិញ៖ refresh token ដែលបានប្រើរួចហើយត្រូវបានប្រើម្តងទៀត នឹងដកហូតក្រុមទាំងមូល។",
  ),
  purpose: P(
    "Turn reuse detection off to see how a stolen refresh token keeps working without it.",
    "បិទការរកឃើញការប្រើឡើងវិញដើម្បីមើលថា refresh token ដែលត្រូវបានលួចនៅតែដំណើរការដូចម្តេចបើគ្មានវា។",
  ),
  whenToUse: P("Use it to explain or test your refresh token rotation policy.", "ប្រើដើម្បីពន្យល់ ឬសាកល្បងគោលនយោបាយបង្វិល refresh token របស់អ្នក។"),
  useCase: P(
    "Replay an old refresh token and watch the legitimate session get logged out as well.",
    "ប្រើ refresh token ចាស់ឡើងវិញ ហើយមើលសម្រង់ស្របច្បាប់ត្រូវចេញពីគណនីដែរ។",
  ),
  ...rotationSim,
  samples: [SAMPLE, { ...SAMPLE, reuseDetection: false }],
  related: "jwt-token-rotation-reference",
  limits: simLimits,
});
const sessionLifecycleSimulator = tool({
  nameKh: "កម្មវិធីក្លែងធ្វើ Session Lifecycle",
  family: "lifecycle",
  overview: P(
    "Runs a full session timeline: login, calls, expiry, refresh, refresh token expiry, new login and logout.",
    "ដំណើរការ timeline សម្រង់ពេញលេញ៖ ចូលគណនី ការហៅ ផុតកំណត់ refresh refresh token ផុតកំណត់ ចូលថ្មី និងចេញ។",
  ),
  purpose: P(
    "Shows when users must sign in again and how access and refresh lifetimes combine.",
    "បង្ហាញពេលដែលអ្នកប្រើត្រូវចូលគណនីម្តងទៀត និងរបៀបដែលអាយុកាល access និង refresh រួមគ្នា។",
  ),
  whenToUse: P("Use it when choosing session lengths or documenting them for a team.", "ប្រើពេលជ្រើសរយៈពេលសម្រង់ ឬចងក្រងឯកសារឱ្យក្រុម។"),
  useCase: P(
    "Confirm a 7 day refresh lifetime forces re-login after 8 idle days.",
    "បញ្ជាក់ថាអាយុកាល refresh 7 ថ្ងៃបង្ខំឱ្យចូលគណនីឡើងវិញក្រោយ 8 ថ្ងៃដែលមិនប្រើ។",
  ),
  ...lifecycleSim,
  samples: [SAMPLE, { ...SAMPLE, refreshTtl: "1d", script: "login\nwait 2d\nrefresh\ncall" }],
  related: "jwt-token-refresh-simulator",
  limits: simLimits,
});

export { sim, SAMPLE as SIM_SAMPLE, simLimits, claimWarnings as claimWarningsOf };

export const claimsTools: Record<string, JwtTool> = {
  "jwt-claims-generator": claimsGenerator,
  "jwt-claims-editor": claimsEditor,
  "jwt-custom-claims-generator": customClaimsGenerator,
  "jwt-registered-claims-inspector": registeredClaimsInspector,
  "jwt-claims-comparison": claimsComparison,
  "jwt-claims-extractor": claimsExtractor,
  "jwt-expiration-calculator": expirationCalculator,
  "jwt-remaining-lifetime-calculator": remainingLifetime,
  "jwt-issued-at-calculator": issuedAtCalculator,
  "jwt-not-before-calculator": notBeforeCalculator,
  "jwt-timestamp-converter": timestampConverter,
  "jwt-token-lifetime-calculator": tokenLifetimeCalculator,
  "jwt-token-id-generator": tokenIdGenerator,
  "jwt-access-token-generator": accessTokenGenerator,
  "jwt-refresh-token-generator": refreshTokenGenerator,
  "jwt-id-token-generator": idTokenGenerator,
  "jwt-token-pair-generator": tokenPairGenerator,
  "jwt-token-refresh-simulator": tokenRefreshSimulator,
  "jwt-token-revocation-simulator": tokenRevocationSimulator,
  "jwt-token-rotation-simulator": tokenRotationSimulator,
  "jwt-session-lifecycle-simulator": sessionLifecycleSimulator,
};
