/* Bilingual (EN + KH) field labels, select choice labels, empty-select safety and conditional visibility for all 253 JWT Tools. */
import type { OptionValues } from "@/components/tools/options-form";
import type { OptionField } from "@/features/categories";
import type { ToolShape } from "../../lib/types";

type Pair = readonly [en: string, kh: string];
type LegacyOptionField = OptionField & { description?: string; descriptionKh?: string };

/** Non-empty sentinel replacing "" in Radix Select options so optional-empty choices never crash at runtime. */
export const EMPTY_SELECT_SENTINEL = "__jwt_empty__";

const KHMER_RE = /[\u1780-\u17ff]/;

/** Polishes lowercase or English-only labels while preserving tool-specific bilingual labels from V64. */
export const JWT_FIELD_LABELS: Record<string, Pair> = {
  token: ["Token", "ថូខឹន (Token)"],
  jwk: ["JWK", "កូនសោ JWK"],
  jwks: ["JWKS", "សំណុំកូនសោ JWKS"],
  pem: ["PEM", "ទម្រង់ PEM"],
  jws: ["JWS", "ទម្រង់ JWS"],
  jwe: ["JWE", "ទម្រង់ JWE"],
  kid: ["Key ID (kid)", "លេខសម្គាល់កូនសោ (kid)"],
  alg: ["Algorithm (alg)", "ក្បួនដោះស្រាយ (alg)"],
  use: ["Key use (use)", "ការប្រើកូនសោ (use)"],
  kty: ["Key type (kty)", "ប្រភេទកូនសោ (kty)"],
};

/** Readable EN + KH labels for raw select option values across all JWT, JWS, JWE, JWK, OAuth, security and codegen tools. */
export const JWT_CHOICE_LABELS: Record<string, Pair> = {
  auto: ["Auto", "ស្វ័យប្រវត្តិ"],
  all: ["All", "ទាំងអស់"],
  any: ["Any", "ណាមួយ"],
  none: ["None", "គ្មាន"],
  both: ["Both", "ទាំងពីរ"],
  decode: ["Decode", "ឌិកូដ"],
  encode: ["Encode", "អ៊ិនកូដ"],
  generate: ["Generate", "បង្កើត"],
  validate: ["Validate", "ផ្ទៀងផ្ទាត់"],
  encrypt: ["Encrypt", "អ៊ិនគ្រីប"],
  decrypt: ["Decrypt", "ឌិគ្រីប"],
  verify: ["Verify", "ផ្ទៀងផ្ទាត់"],
  sign: ["Sign", "ចុះហត្ថលេខា"],
  threshold: ["Threshold (at least N)", "កម្រិតអប្បបរមា (យ៉ាងតិច N)"],
  mask: ["Mask (keep edge characters)", "បិទបាំង (រក្សាតួអក្សរចុង)"],
  redact: ["Redact (replace value)", "លុបតម្លៃ (ជំនួស)"],
  remove: ["Remove claim", "លុប claim ចេញ"],
  compact: ["Compact (dot-separated)", "ទម្រង់ចង្អៀត (Compact)"],
  flattened: ["Flattened JSON", "JSON ប្រភេទ Flattened"],
  general: ["General JSON (multi-recipient)", "JSON ប្រភេទ General"],
  pretty: ["Pretty JSON", "JSON រៀបចំស្អាត"],
  json: ["JSON", "JSON"],
  yaml: ["YAML", "YAML"],
  properties: ["Properties (.properties)", "Properties (.properties)"],
  text: ["Plain text", "អត្ថបទធម្មតា"],
  utf8: ["UTF-8 text", "អត្ថបទ UTF-8"],
  base64url: ["Base64URL", "Base64URL"],
  base64: ["Base64", "Base64"],
  hex: ["Hexadecimal", "លេខគោល ១៦ (Hex)"],
  pem: ["PEM", "PEM"],
  der: ["DER", "DER"],
  jwk: ["JWK", "JWK"],
  jwks: ["JWKS", "JWKS"],
  public: ["Public", "សាធារណៈ (Public)"],
  private: ["Private", "ឯកជន (Private)"],
  confidential: ["Confidential", "សម្ងាត់ (Confidential)"],
  spki: ["SPKI (public key)", "SPKI (កូនសោសាធារណៈ)"],
  pkcs8: ["PKCS#8 (private key)", "PKCS#8 (កូនសោឯកជន)"],
  "pkcs1-public": ["PKCS#1 (RSA public)", "PKCS#1 (RSA សាធារណៈ)"],
  "pkcs1-private": ["PKCS#1 (RSA private)", "PKCS#1 (RSA ឯកជន)"],
  "sec1-private": ["SEC1 (EC private)", "SEC1 (EC ឯកជន)"],
  en: ["English", "អង់គ្លេស"],
  kh: ["Khmer", "ខ្មែរ"],
  jwt: ["Signed JWT", "JWT ដែលបានចុះហត្ថលេខា"],
  opaque: ["Opaque random token (recommended)", "ថូខឹនចៃដន្យ Opaque (ណែនាំ)"],
  env: ["Environment variable ($TOKEN)", "អថេរបរិស្ថាន ($TOKEN)"],
  inline: ["Inline pasted token", "ដាក់ថូខឹនផ្ទាល់"],
  strict: ["Strict", "តឹងរ៉ឹង"],
  lenient: ["Lenient", "បត់បែន"],
  seconds: ["Seconds (s)", "វិនាទី (s)"],
  milliseconds: ["Milliseconds (ms)", "មិល្លីវិនាទី (ms)"],
  microseconds: ["Microseconds (µs)", "មីក្រូវិនាទី (µs)"],
  nanoseconds: ["Nanoseconds (ns)", "ណាណូវិនាទី (ns)"],
  uuidv4: ["UUID v4 (random)", "UUID v4 (ចៃដន្យ)"],
  uuidv7: ["UUID v7 (time-ordered)", "UUID v7 (តាមលំដាប់ពេល)"],
  "uuid-v4": ["UUID v4 (random)", "UUID v4 (ចៃដន្យ)"],
  thumbprint: ["RFC 7638 thumbprint", "Thumbprint តាម RFC 7638"],
  "thumbprint-sha256": ["SHA-256 thumbprint", "Thumbprint SHA-256"],
  "thumbprint-sha256-short": ["Short SHA-256 thumbprint (16 chars)", "Thumbprint SHA-256 ខ្លី (១៦ តួអក្សរ)"],
  "random-96": ["Random 96-bit ID", "លេខសម្គាល់ចៃដន្យ ៩៦ ប៊ីត"],
  random: ["Random", "ចៃដន្យ"],
  date: ["Date-based", "តាមកាលបរិច្ឆេទ"],
  sig: ["Signing (sig)", "ចុះហត្ថលេខា (sig)"],
  enc: ["Encryption (enc)", "អ៊ិនគ្រីប (enc)"],
  RSA: ["RSA", "RSA"],
  EC: ["Elliptic Curve (EC)", "ខ្សែកោងអេលីបទិក (EC)"],
  OKP: ["Octet Key Pair (OKP / EdDSA)", "គូកូនសោ OKP (EdDSA / X25519)"],
  oct: ["Symmetric (oct)", "កូនសោស៊ីមេទ្រី (oct)"],
  access: ["Access token", "Access token"],
  refresh: ["Refresh token", "Refresh token"],
  id: ["ID token", "ID token"],
  other: ["Other token", "ថូខឹនផ្សេងទៀត"],
  access_token: ["Access token (access_token)", "Access token (access_token)"],
  refresh_token: ["Refresh token (refresh_token)", "Refresh token (refresh_token)"],
  api: ["Backend API", "Backend API"],
  spa: ["Single-Page App (SPA)", "កម្មវិធី SPA ក្នុងកម្មវិធីរុករក"],
  mobile: ["Mobile / Native app", "កម្មវិធីទូរសព្ទ / Native"],
  machine: ["Machine-to-machine (M2M)", "សេវាទៅសេវា (M2M)"],
  header: ["Authorization header line", "បន្ទាត់ Header Authorization"],
  fetch: ["JavaScript fetch()", "JavaScript fetch()"],
  axios: ["Axios request", "សំណើ Axios"],
  curl: ["cURL command", "ពាក្យបញ្ជា cURL"],
  code: ["Authorization code (code)", "កូដអនុញ្ញាត (code)"],
  "code id_token": ["Hybrid (code id_token)", "Hybrid (code id_token)"],
  id_token: ["Implicit ID token (id_token)", "Implicit ID token (id_token)"],
  token: ["Implicit access token (token)", "Implicit access token (token)"],
  query: ["Query string (?code=…)", "Query string (?code=…)"],
  fragment: ["URL fragment (#code=…)", "URL fragment (#code=…)"],
  form_post: ["HTTP POST (form_post)", "HTTP POST (form_post)"],
  login: ["Force login (login)", "តម្រូវឱ្យចូលឡើងវិញ (login)"],
  consent: ["Force consent (consent)", "តម្រូវឱ្យយល់ព្រម (consent)"],
  select_account: ["Account picker (select_account)", "ជ្រើសគណនី (select_account)"],
  S256: ["SHA-256 (S256, recommended)", "SHA-256 (S256, ណែនាំ)"],
  plain: ["Plain (legacy fallback)", "Plain (សម្រាប់ប្រព័ន្ធចាស់)"],
  authorization_code: ["Authorization code", "Authorization code"],
  client_credentials: ["Client credentials", "Client credentials"],
  "urn:ietf:params:oauth:grant-type:device_code": ["Device code (RFC 8628)", "Device code (RFC 8628)"],
  client_secret_basic: ["HTTP Basic (client_secret_basic)", "HTTP Basic (client_secret_basic)"],
  client_secret_post: ["Form body (client_secret_post)", "តួទម្រង់ (client_secret_post)"],
  private_key_jwt: ["Signed JWT assertion (private_key_jwt)", "JWT assertion (private_key_jwt)"],
  "cookie-httponly": ["HttpOnly Secure cookie", "Cookie ប្រភេទ HttpOnly Secure"],
  memory: ["In-memory only", "ក្នុងអង្គចងចាំ (Memory) ប៉ុណ្ណោះ"],
  localstorage: ["localStorage (XSS risk)", "localStorage (ហានិភ័យ XSS)"],
  sessionstorage: ["sessionStorage (XSS risk)", "sessionStorage (ហានិភ័យ XSS)"],
  indexeddb: ["IndexedDB (XSS risk)", "IndexedDB (ហានិភ័យ XSS)"],
  "url-query": ["URL query string (leaks)", "URL query string (ងាយលេចធ្លាយ)"],
  "native-secure": ["OS Keychain / Keystore", "Keychain / Keystore របស់ប្រព័ន្ធ"],
  "none-algorithm": ["Unsigned token (alg: none)", "ថូខឹនគ្មានហត្ថលេខា (alg: none)"],
  "algorithm-confusion": ["Algorithm confusion (RS/ES as HMAC)", "ការច្រឡំក្បួនដោះស្រាយ (RS/ES ជា HMAC)"],
  "key-injection": ["Key injection (jwk / jku / x5u / kid)", "ការបញ្ចូលកូនសោ (jwk / jku / x5u / kid)"],
  "weak-secret": ["Weak HMAC secret", "សម្ងាត់ HMAC ខ្សោយ"],
  replay: ["Token replay", "ការប្រើថូខឹនឡើងវិញ (Replay)"],
  "sensitive-data": ["Sensitive data in payload", "ទិន្នន័យរសើបក្នុង Payload"],
  "excessive-lifetime": ["Excessive lifetime", "អាយុកាលវែងពេក"],
  auth_request: ["NGINX auth_request (open source)", "NGINX auth_request (ប្រភពបើកចំហ)"],
  "nginx-plus": ["NGINX Plus (auth_jwt module)", "NGINX Plus (ម៉ូឌុល auth_jwt)"],
  "njs-hmac": ["NGINX njs (HMAC verify)", "NGINX njs (ផ្ទៀងផ្ទាត់ HMAC)"],
  kong: ["Kong Gateway (jwt plugin)", "Kong Gateway (jwt plugin)"],
  envoy: ["Envoy Proxy (jwt_authn filter)", "Envoy Proxy (តម្រង jwt_authn)"],
  "aws-http-api": ["AWS API Gateway (HTTP API JWT)", "AWS API Gateway (HTTP API JWT)"],
  "bad-state": ["State mismatch (CSRF)", "State មិនត្រូវគ្នា (CSRF)"],
  "bad-verifier": ["Wrong PKCE verifier", "PKCE verifier ខុស"],
  "code-replay": ["Authorization code replay", "ប្រើ authorization code ឡើងវិញ"],
  "wrong-redirect": ["Mismatched redirect_uri", "redirect_uri មិនត្រូវគ្នា"],
  "missing-pkce": ["Missing PKCE", "ខ្វះ PKCE"],
  "wrong-secret": ["Wrong secret / client credential", "សម្ងាត់មិនត្រឹមត្រូវ"],
  "invalid-scope": ["Invalid scope", "Scope មិនត្រឹមត្រូវ"],
  "reuse-detected": ["Refresh token reuse detected", "រកឃើញការប្រើ refresh token ឡើងវិញ"],
  "expired-refresh": ["Expired refresh token", "Refresh token ផុតកំណត់"],
  "revoked-refresh": ["Revoked refresh token", "Refresh token ត្រូវបានដកហូត"],
  "poll-too-fast": ["Polling too fast (slow_down)", "សួរញឹកពេក (slow_down)"],
  "slow-down": ["Slow down backoff", "បន្ថយល្បឿនសួរ (slow_down)"],
  "access-denied": ["User denied access", "អ្នកប្រើបដិសេធសិទ្ធិ"],
  "expired-code": ["Expired device code", "កូដឧបករណ៍ផុតកំណត់"],
  "bad-nonce": ["Nonce mismatch", "Nonce មិនត្រូវគ្នា"],
  "wrong-issuer": ["Wrong issuer (iss)", "អ្នកចេញ (iss) ខុស"],
  "wrong-audience": ["Wrong audience (aud)", "អ្នកទទួល (aud) ខុស"],
  "tampered-id-token": ["Tampered ID token", "ID token ត្រូវបានកែប្រែ"],
  "wrong-at-hash": ["at_hash mismatch", "at_hash មិនត្រូវគ្នា"],
  valid: ["Valid token", "ថូខឹនត្រឹមត្រូវ"],
  "tampered-signature": ["Tampered signature", "ហត្ថលេខាត្រូវបានកែប្រែ"],
  "tampered-payload": ["Tampered payload", "Payload ត្រូវបានកែប្រែ"],
  "alg-none": ["Unsigned (alg: none)", "គ្មានហត្ថលេខា (alg: none)"],
  "alg-swapped": ["Swapped algorithm", "ប្តូរក្បួនដោះស្រាយ"],
  expired: ["Expired (exp in past)", "ផុតកំណត់ (exp ក្នុងអតីតកាល)"],
  "not-yet-valid": ["Not yet valid (nbf in future)", "មិនទាន់មានសុពលភាព (nbf ក្នុងអនាគត)"],
  "missing-exp": ["Missing exp claim", "ខ្វះ claim exp"],
  "wrong-typ": ["Wrong header typ", "typ ក្នុង header ខុស"],
  "malformed-base64url": ["Malformed Base64URL", "Base64URL ខុសទម្រង់"],
  truncated: ["Truncated (missing signature)", "កាត់ខ្លី (ខ្វះហត្ថលេខា)"],
  "extra-part": ["Extra dot-separated part", "មានផ្នែកលើស"],
  "empty-signature": ["Empty signature", "ហត្ថលេខាទទេ"],
  "duplicate-keys": ["Duplicate JSON keys", "សោ JSON ស្ទួនគ្នា"],
  "milliseconds-exp": ["exp in milliseconds", "exp ជាមិល្លីវិនាទី"],
  oversized: ["Oversized token (> 8 KB)", "ថូខឹនធំពេក (> 8 KB)"],
  "invalid-signature": ["Invalid signature", "ហត្ថលេខាមិនត្រឹមត្រូវ"],
  "algorithm-rejected": ["Algorithm rejected", "ក្បួនដោះស្រាយត្រូវបានបដិសេធ"],
  "kid-not-found": ["Key ID (kid) not found", "រកមិនឃើញលេខសម្គាល់កូនសោ (kid)"],
  malformed: ["Malformed token", "ថូខឹនខុសទម្រង់"],
  "works-locally-fails-in-production": ["Works locally, fails in production", "ដំណើរការក្នុងម៉ាស៊ីន បរាជ័យលើផលិតកម្ម"],
  "random-401-after-some-minutes": ["Random 401 after a few minutes", "401 ចៃដន្យក្រោយប៉ុន្មាននាទី"],
  "at+jwt": ["RFC 9068 Access Token (at+jwt)", "Access Token តាម RFC 9068 (at+jwt)"],
  JWT: ["Standard JWT (JWT)", "JWT ស្តង់ដារ (JWT)"],
};

const EMPTY_OPTION_BY_SLUG: Record<string, Pair> = {
  "jwks-key-finder": ["Any", "ណាមួយ"],
  "jwe-algorithm-inspector": ["All (or from JWE)", "ទាំងអស់ (ឬពី JWE)"],
  "jwt-signing-key-compatibility-checker": ["All algorithms", "ក្បួនដោះស្រាយទាំងអស់"],
  "jwt-key-configuration-analyzer": ["Auto (from token/key)", "ស្វ័យប្រវត្តិ (ពីថូខឹន ឬកូនសោ)"],
};

const DEFAULT_EMPTY_OPTION: Pair = ["None (omit)", "គ្មាន (មិនដាក់)"];

const CONTEXT_CHOICE_LABELS: Record<string, Record<string, Pair>> = {
  algorithm: {
    none: ["none (unsigned demo)", "none (គ្មានហត្ថលេខា សាកល្បង)"],
  },
  attack: {
    none: ["None (happy path)", "គ្មាន (ផ្លូវធម្មតា)"],
  },
  prompt: {
    none: ["Silent check (none)", "ពិនិត្យស្ងាត់ (none)"],
  },
  clientAuth: {
    none: ["None (public client)", "គ្មាន (public client)"],
  },
  codeMethod: {
    none: ["None (no PKCE)", "គ្មាន (មិនប្រើ PKCE)"],
  },
  namespaceMode: {
    none: ["None (keep names)", "គ្មាន (រក្សាឈ្មោះដើម)"],
    auto: ["Auto (prefix private claims)", "ស្វ័យប្រវត្តិ (ដាក់បុព្វបទ claim ឯកជន)"],
  },
  kidMode: {
    none: ["None (omit kid)", "គ្មាន (មិនដាក់ kid)"],
  },
  encryption: {
    any: ["Any listed cipher (decrypt)", "ការអ៊ិនគ្រីបណាមួយ (ឌិគ្រីប)"],
  },
  policy: {
    all: ["All signatures must verify", "ហត្ថលេខាទាំងអស់ត្រូវផ្ទៀងផ្ទាត់"],
    any: ["Any single signature", "ហត្ថលេខាណាមួយ"],
    threshold: ["At least N signatures (threshold)", "យ៉ាងតិច N ហត្ថលេខា (threshold)"],
  },
  grantType: {
    refresh_token: ["Refresh token grant", "Grant ប្រភេទ Refresh token"],
  },
};

function choiceLabelsFor(fieldName: string, value: string, slug?: string): Pair | null {
  if (value === "") return (slug && EMPTY_OPTION_BY_SLUG[slug]) || DEFAULT_EMPTY_OPTION;
  return CONTEXT_CHOICE_LABELS[fieldName]?.[value] ?? JWT_CHOICE_LABELS[value] ?? null;
}

/** Normalizes one JWT OptionField: maps description->help, adds EN/KH choice labels and replaces "" select values with a safe sentinel. */
export function enrichJwtField(field: LegacyOptionField, slug?: string): OptionField {
  const override = JWT_FIELD_LABELS[field.name];
  const rawLabel = field.label?.trim() ?? "";
  const rawLabelKh = field.labelKh?.trim() ?? "";
  const label = override && (!rawLabel || rawLabel === field.name) ? override[0] : field.label;
  const labelKh =
    override && (!rawLabelKh || (!KHMER_RE.test(rawLabelKh) && (rawLabelKh === field.label || rawLabelKh === field.name)))
      ? override[1]
      : field.labelKh;

  let hasEmptyChoice = false;
  const options = field.options?.map((choice) => {
    const isEmpty = choice.value === "";
    if (isEmpty) hasEmptyChoice = true;
    const mapped = choiceLabelsFor(field.name, choice.value, slug);
    const nextValue = isEmpty ? EMPTY_SELECT_SENTINEL : choice.value;
    if (!mapped) {
      return isEmpty ? { ...choice, value: nextValue, label: DEFAULT_EMPTY_OPTION[0], labelKh: DEFAULT_EMPTY_OPTION[1] } : choice;
    }
    const enRaw = choice.label?.trim() ?? "";
    const khRaw = choice.labelKh?.trim() ?? "";
    const enChoice = !enRaw || enRaw === choice.value ? mapped[0] : choice.label;
    const khChoice = !khRaw || khRaw === choice.value || khRaw === choice.label ? mapped[1] : choice.labelKh;
    return { ...choice, value: nextValue, label: enChoice, labelKh: khChoice };
  });

  const nextDefault = hasEmptyChoice && field.default === "" ? EMPTY_SELECT_SENTINEL : field.default;

  return {
    ...field,
    label,
    labelKh,
    default: nextDefault,
    help: field.help?.trim() || field.description,
    helpKh: field.helpKh?.trim() || field.descriptionKh,
    ...(options ? { options } : {}),
  };
}

/** Enriches every option field inside a JWT tool's ToolShape. */
export function enrichJwtShape(shape: ToolShape, slug?: string): ToolShape {
  return {
    ...shape,
    inputs: shape.inputs.map((input) => (input.kind === "field" ? { ...input, field: enrichJwtField(input.field, slug) } : input)),
    formFields: shape.formFields.map((field) => enrichJwtField(field, slug)),
    inlineFields: shape.inlineFields.map((field) => enrichJwtField(field, slug)),
    optionFields: shape.optionFields.map((field) => enrichJwtField(field, slug)),
  };
}

/** Returns field names in a shape whose select options include the empty-value sentinel. */
export function emptySentinelFieldsOf(shape: ToolShape): Set<string> {
  const names = new Set<string>();
  for (const field of [...shape.formFields, ...shape.inlineFields, ...shape.optionFields]) {
    if (field.type === "select" && field.options?.some((choice) => choice.value === EMPTY_SELECT_SENTINEL)) {
      names.add(field.name);
    }
  }
  return names;
}

/** Maps "" / undefined to EMPTY_SELECT_SENTINEL for UI select controls so Radix Select always receives a non-empty item value. */
export function adaptJwtValuesForUi(values: OptionValues, sentinelFields: ReadonlySet<string>): OptionValues {
  if (sentinelFields.size === 0) return values;
  let changed = false;
  const next: OptionValues = { ...values };
  for (const name of sentinelFields) {
    const raw = next[name];
    if (raw === "" || raw === undefined) {
      next[name] = EMPTY_SELECT_SENTINEL;
      changed = true;
    }
  }
  return changed ? next : values;
}

/** Converts EMPTY_SELECT_SENTINEL back to "" before storing into the tool session or running the engine. */
export function unadaptJwtValuesFromUi(values: OptionValues, sentinelFields: ReadonlySet<string>): OptionValues {
  if (sentinelFields.size === 0) return values;
  let changed = false;
  const next: OptionValues = { ...values };
  for (const name of sentinelFields) {
    if (next[name] === EMPTY_SELECT_SENTINEL) {
      next[name] = "";
      changed = true;
    }
  }
  return changed ? next : values;
}

/** Converts a single UI field value from EMPTY_SELECT_SENTINEL back to "". */
export function unadaptJwtValueFromUi(
  name: string,
  value: OptionValues[string],
  sentinelFields: ReadonlySet<string>,
): OptionValues[string] {
  return sentinelFields.has(name) && value === EMPTY_SELECT_SENTINEL ? "" : value;
}

/** Identifies the 28 offline RFC reference tools that take only a search query (no token or key). */
export function isJwtReferenceSlug(slug: string): boolean {
  return (
    slug.endsWith("-reference") ||
    slug === "jwt-vs-session-authentication" ||
    slug === "jwt-vs-opaque-tokens" ||
    slug === "jwt-security-best-practices"
  );
}

function effectiveStr(fields: OptionField[], values: OptionValues, name: string): string {
  const field = fields.find((f) => f.name === name);
  const raw = values[name];
  const resolved = raw === undefined || raw === "" ? field?.default : raw;
  if (resolved === EMPTY_SELECT_SENTINEL || resolved === undefined) return "";
  return String(resolved);
}

/** Hides non-required fields that are provably unused or rejected under the active mode, algorithm or grant type. */
export function filterVisibleJwtFields(
  slug: string,
  fields: OptionField[],
  values: OptionValues,
  allFields: OptionField[] = fields,
): OptionField[] {
  const names = new Set(allFields.map((f) => f.name));
  const val = (name: string) => effectiveStr(allFields, values, name);
  const hidden = new Set<string>();

  if (/^jwt-[a-z0-9]+-generator-validator$/.test(slug) && names.has("mode")) {
    const mode = val("mode");
    if (mode === "generate") {
      hidden.add("token");
      hidden.add("clockSkew");
      hidden.add("requireExp");
    } else if (mode === "validate") {
      hidden.add("payload");
      hidden.add("header");
      hidden.add("expiresIn");
    }
  }

  if (slug === "jwt-encoder-decoder") {
    const mode = val("mode");
    if (mode === "decode") {
      for (const n of [
        "header",
        "payload",
        "algorithm",
        "secret",
        "secretEncoding",
        "key",
        "kid",
        "allowUnsigned",
        "expiresIn",
        "notBefore",
        "addJti",
      ]) {
        hidden.add(n);
      }
    } else if (mode === "encode") {
      hidden.add("token");
    }
  }

  if (
    (slug === "jwt-encoder" || slug === "jwt-generator" || slug === "jwt-encoder-decoder") &&
    names.has("algorithm") &&
    names.has("secret") &&
    names.has("key")
  ) {
    const alg = val("algorithm");
    if (alg === "none") {
      hidden.add("secret");
      hidden.add("secretEncoding");
      hidden.add("key");
    } else if (alg.startsWith("HS")) {
      hidden.add("key");
      hidden.add("allowUnsigned");
    } else if (alg) {
      hidden.add("secret");
      hidden.add("secretEncoding");
      hidden.add("allowUnsigned");
    }
  }

  if (slug === "jwt-base64url-encoder-decoder") {
    const mode = val("mode");
    if (mode === "encode") {
      hidden.add("outputFormat");
      hidden.add("strict");
    } else if (mode === "decode") {
      hidden.add("inputFormat");
    } else if (mode === "validate") {
      hidden.add("inputFormat");
      hidden.add("outputFormat");
    }
  }

  if (slug === "jwt-playground") {
    const action = val("action");
    if (action === "decode") {
      hidden.add("header");
      hidden.add("payload");
    } else if (action === "sign") {
      hidden.add("token");
      hidden.add("allowedAlgorithms");
    }
  }

  if (slug === "jws-generator" && val("serialization") === "compact") {
    hidden.add("unprotectedHeader");
  }

  if ((slug === "jws-validator" || slug === "jws-multiple-signature-validator") && val("policy") !== "threshold") {
    hidden.add("minSignatures");
  }

  if (slug.startsWith("jwe-")) {
    const mode = names.has("mode") ? val("mode") : "";
    const alg = names.has("algorithm") ? val("algorithm") : "";
    if (mode === "decrypt") {
      for (const n of ["serialization", "iterations", "apu", "apv", "aad", "kid"]) hidden.add(n);
    }
    if (names.has("key") && names.has("password") && alg) {
      if (alg.startsWith("PBES2")) hidden.add("key");
      else {
        hidden.add("password");
        hidden.add("iterations");
      }
    }
    if (alg && !alg.startsWith("ECDH-ES")) {
      hidden.add("apu");
      hidden.add("apv");
    }
    if (names.has("serialization") && val("serialization") === "compact") {
      hidden.add("aad");
    }
  }

  if (slug === "jwk-generator") {
    const kty = val("kty");
    if (kty === "RSA" || kty === "oct") hidden.add("curve");
    else if (kty === "EC" || kty === "OKP") hidden.add("bits");
  }

  if (slug === "jwk-key-id-generator") {
    const method = val("method");
    if (!method.startsWith("thumbprint")) hidden.add("jwk");
    if (method !== "date") hidden.add("now");
  }

  if (slug === "jwt-token-id-generator") {
    const idFormat = val("idFormat");
    if (idFormat === "uuidv4" || idFormat === "uuidv7") hidden.add("bytes");
    if (idFormat !== "uuidv7") hidden.add("now");
  }

  if (slug === "jwt-refresh-token-generator" && val("refreshKind") === "opaque") {
    for (const n of ["algorithm", "key", "kid", "issuer", "subject", "audience", "clientId", "jti"]) hidden.add(n);
  }

  if (slug === "jwt-curl-request-generator" && val("tokenSource") !== "inline") {
    hidden.add("token");
  }

  if (slug === "nginx-jwt-authentication-configuration-generator") {
    const method = val("method");
    if (method === "auth_request") {
      hidden.add("jwksUri");
      hidden.add("envVariable");
    } else if (method === "nginx-plus") {
      hidden.add("validatorUrl");
      hidden.add("envVariable");
    } else if (method === "njs-hmac") {
      hidden.add("validatorUrl");
      hidden.add("jwksUri");
    }
  } else if (slug === "api-gateway-jwt-configuration-generator") {
    const gw = val("gateway");
    if (gw === "aws-http-api" || gw === "kong") hidden.add("jwksUri");
  } else if (names.has("algorithm") && names.has("jwksUri") && names.has("envVariable")) {
    const alg = val("algorithm");
    if (alg.startsWith("HS")) hidden.add("jwksUri");
    else if (alg) hidden.add("envVariable");
    if (names.has("mode") && names.has("lifetime") && val("mode") === "verify") {
      hidden.add("lifetime");
    }
  }

  if (slug === "oauth-token-request-builder") {
    const grant = val("grantType");
    if (grant === "authorization_code") {
      hidden.add("refreshToken");
      hidden.add("scope");
    } else if (grant === "client_credentials") {
      hidden.add("code");
      hidden.add("redirectUri");
      hidden.add("codeVerifier");
      hidden.add("refreshToken");
    } else if (grant === "refresh_token") {
      hidden.add("code");
      hidden.add("redirectUri");
      hidden.add("codeVerifier");
    } else if (grant.includes("device_code")) {
      hidden.add("redirectUri");
      hidden.add("codeVerifier");
      hidden.add("refreshToken");
    }
  }

  if ((slug === "oauth-authorization-url-generator" || slug === "oauth-authorization-request-builder") && val("codeMethod") === "none") {
    hidden.add("codeVerifier");
  }

  if (slug === "jwt-sensitive-data-masking" && val("maskMode") !== "mask") {
    hidden.add("keep");
  }

  if (slug === "jwt-security-configuration-generator" && val("profile") === "machine") {
    hidden.add("refreshLifetime");
  }

  if (hidden.size === 0) return fields;
  return fields.filter((field) => field.required === true || !hidden.has(field.name));
}
