/* OAuth 2.0 / OIDC helpers: request builders (injection-safe), PKCE, scope rules, token classification and an in-memory fake flow server. */
import { Opts } from "../../shared/opts";
import { b64uEncode, randomBytes, utf8 } from "./bytes";
import { isoUtc } from "./claims";
import { failErr, pick } from "./errors";
import { FX_HS_SECRET } from "./fixtures";
import { isObject, parseCompact, signCompact, type JsonObject } from "./jwt";
import type { Jwk } from "./keys";
import { seededRandom, SIM_AUDIENCE, SIM_ISSUER } from "./lifecycle";
import type { JwtOption, JwtTool, Pair } from "./spec";
import { MY, withLabels } from "./token-build";

const P = (en: string, kh: string): Pair => [en, kh];
export { SIM_ISSUER, SIM_AUDIENCE };

// ------------------------------------------------------------------------------------------ labels
export const OA: Record<string, { label: Pair; help: Pair }> = {
  authEndpoint: {
    label: P("Authorization endpoint", "ចំណុចបញ្ចប់ authorization"),
    help: P(
      "HTTPS URL of the authorization endpoint (http is allowed only for localhost).",
      "URL HTTPS របស់ authorization endpoint (http អនុញ្ញាតតែសម្រាប់ localhost)។",
    ),
  },
  tokenEndpoint: {
    label: P("Token endpoint", "ចំណុចបញ្ចប់ token"),
    help: P(
      "HTTPS URL of the token endpoint (http is allowed only for localhost).",
      "URL HTTPS របស់ token endpoint (http អនុញ្ញាតតែសម្រាប់ localhost)។",
    ),
  },
  introspectionEndpoint: {
    label: P("Introspection endpoint", "ចំណុចបញ្ចប់ introspection"),
    help: P("HTTPS URL of the RFC 7662 introspection endpoint.", "URL HTTPS របស់ introspection endpoint តាម RFC 7662។"),
  },
  revocationEndpoint: {
    label: P("Revocation endpoint", "ចំណុចបញ្ចប់ revocation"),
    help: P("HTTPS URL of the RFC 7009 revocation endpoint.", "URL HTTPS របស់ revocation endpoint តាម RFC 7009។"),
  },
  endSessionEndpoint: {
    label: P("End session endpoint", "ចំណុចបញ្ចប់ end session"),
    help: P("HTTPS URL of the OIDC end_session_endpoint.", "URL HTTPS របស់ end_session_endpoint នៃ OIDC។"),
  },
  clientId: {
    label: P("Client ID", "លេខសម្គាល់ client"),
    help: P("The OAuth client identifier. It is public, not a secret.", "លេខសម្គាល់ OAuth client។ វាជាសាធារណៈ មិនមែនសម្ងាត់ទេ។"),
  },
  redirectUri: {
    label: P("Redirect URI", "URI បញ្ជូនបន្ត"),
    help: P(
      "Exact callback URL registered for the client. Must be https (or http on localhost) with no fragment.",
      "URL callback ពិតប្រាកដដែលបានចុះឈ្មោះសម្រាប់ client។ ត្រូវតែជា https (ឬ http លើ localhost) គ្មាន fragment។",
    ),
  },
  postLogoutRedirectUri: {
    label: P("Post-logout redirect URI", "URI បញ្ជូនបន្តក្រោយចាកចេញ"),
    help: P(
      "Where the provider sends the user after logout; it must be registered.",
      "កន្លែងដែលអ្នកផ្តល់សេវាបញ្ជូនអ្នកប្រើក្រោយចាកចេញ ត្រូវតែបានចុះឈ្មោះ។",
    ),
  },
  responseType: {
    label: P("Response type", "ប្រភេទការឆ្លើយតប"),
    help: P("code is the recommended value (authorization code flow).", "code គឺជាតម្លៃដែលណែនាំ (authorization code flow)។"),
  },
  responseMode: {
    label: P("Response mode", "របៀបឆ្លើយតប"),
    help: P(
      "How the provider returns the result: query, fragment or form_post.",
      "របៀបអ្នកផ្តល់សេវាបញ្ជូនលទ្ធផលត្រឡប់៖ query, fragment ឬ form_post។",
    ),
  },
  prompt: {
    label: P("Prompt", "សារជំរុញ (prompt)"),
    help: P(
      "OIDC prompt value: none, login, consent or select_account. Empty omits it.",
      "តម្លៃ prompt របស់ OIDC៖ none, login, consent ឬ select_account។ ទទេ គឺមិនដាក់។",
    ),
  },
  state: {
    label: P("State", "តម្លៃ state"),
    help: P(
      "Unguessable value bound to the user session to prevent CSRF. Empty is flagged.",
      "តម្លៃមិនអាចទាយបានភ្ជាប់នឹងសម័យអ្នកប្រើ ដើម្បីការពារ CSRF។ ទទេ ត្រូវបានដាក់ទង់។",
    ),
  },
  nonce: {
    label: P("Nonce", "តម្លៃ nonce"),
    help: P(
      "OIDC nonce echoed in the ID token to stop replay. Required for implicit flows.",
      "nonce របស់ OIDC ដែលត្រឡប់ក្នុង ID token ដើម្បីបញ្ឈប់ការលេងសាជាថ្មី។",
    ),
  },
  codeVerifier: {
    label: P("Code verifier", "កូដផ្ទៀងផ្ទាត់ (code verifier)"),
    help: P(
      "PKCE verifier, 43 to 128 characters from A-Z a-z 0-9 - . _ ~ (RFC 7636).",
      "PKCE verifier ពី 43 ដល់ 128 តួអក្សរពី A-Z a-z 0-9 - . _ ~ (RFC 7636)។",
    ),
  },
  codeChallenge: {
    label: P("Code challenge", "កូដប្រឈម (code challenge)"),
    help: P("The PKCE challenge sent in the authorization request.", "PKCE challenge ដែលផ្ញើក្នុងសំណើ authorization។"),
  },
  codeMethod: {
    label: P("Challenge method", "វិធីសាស្ត្រ challenge"),
    help: P("S256 is recommended; plain is only for clients that cannot hash.", "S256 ត្រូវបានណែនាំ; plain សម្រាប់តែ client ដែលមិនអាច hash។"),
  },
  length: { label: P("Verifier length", "ប្រវែង verifier"), help: P("Number of characters, 43 to 128.", "ចំនួនតួអក្សរ ពី 43 ដល់ 128។") },
  extraParams: {
    label: P("Extra parameters", "ប៉ារ៉ាម៉ែត្របន្ថែម"),
    help: P(
      "One name=value per line (for example audience=api). Values are percent-encoded; standard names cannot be overridden.",
      "មួយ name=value ក្នុងមួយបន្ទាត់ (ឧទាហរណ៍ audience=api)។ តម្លៃត្រូវបាន percent-encode; មិនអាចជំនួសឈ្មោះស្តង់ដារបានទេ។",
    ),
  },
  grantType: {
    label: P("Grant type", "ប្រភេទ grant"),
    help: P("The OAuth grant the token request uses.", "grant របស់ OAuth ដែលសំណើ token ប្រើ។"),
  },
  code: {
    label: P("Authorization code", "កូដ authorization"),
    help: P("The one-time code returned to the redirect URI.", "កូដប្រើម្តងដែលត្រឡប់ទៅ redirect URI។"),
  },
  refreshToken: {
    label: P("Refresh token", "refresh token (ថូខឹនធ្វើឱ្យថ្មី)"),
    help: P("The refresh token to exchange or revoke. Treat it as a secret.", "refresh token ដែលត្រូវប្តូរ ឬដកហូត។ ចាត់ទុកវាជាសម្ងាត់។"),
  },
  clientAuth: {
    label: P("Client authentication", "ការផ្ទៀងផ្ទាត់ client"),
    help: P(
      "How the client proves itself. The secret is always a placeholder: it is never written out.",
      "របៀប client បញ្ជាក់ខ្លួន។ សម្ងាត់តែងតែជាកន្លែងដាក់ ហើយមិនត្រូវបានសរសេរចេញទេ។",
    ),
  },
  tokenTypeHint: {
    label: P("Token type hint", "ព័ត៌មានប្រភេទ token"),
    help: P("access_token or refresh_token; a hint only.", "access_token ឬ refresh_token; គ្រាន់តែជាព័ត៌មានណែនាំ។"),
  },
  response: {
    label: P("Response JSON", "ការឆ្លើយតប JSON"),
    help: P("The JSON body returned by the endpoint.", "តួ JSON ដែលត្រឡប់ដោយ endpoint។"),
  },
  document: {
    label: P("Discovery document", "ឯកសារ discovery"),
    help: P(
      "The JSON of /.well-known/openid-configuration. Paste it; nothing is fetched.",
      "JSON នៃ /.well-known/openid-configuration។ បិទភ្ជាប់វា គ្មានអ្វីត្រូវបានទាញយកទេ។",
    ),
  },
  expectedIssuer: {
    label: P("Expected issuer", "អ្នកចេញដែលរំពឹង"),
    help: P(
      "The issuer URL you configured; it must equal the document issuer exactly.",
      "URL អ្នកចេញដែលអ្នកបានកំណត់ ត្រូវតែស្មើនឹង issuer ក្នុងឯកសារយ៉ាងពិតប្រាកដ។",
    ),
  },
  idToken: { label: P("ID token", "ID token (ថូខឹនអត្តសញ្ញាណ)"), help: P("The OIDC ID token (a JWT).", "ID token របស់ OIDC (JWT)។") },
  idTokenHint: {
    label: P("ID token hint", "ព័ត៌មាន ID token"),
    help: P(
      "A previously issued ID token that identifies the session to end. Optional.",
      "ID token ដែលបានចេញពីមុនដែលកំណត់អត្តសញ្ញាណសម័យដែលត្រូវបញ្ចប់។ ជាជម្រើស។",
    ),
  },
  uiLocales: {
    label: P("UI locales", "ភាសា UI"),
    help: P("Preferred languages such as km en. Empty omits it.", "ភាសាដែលពេញចិត្ត ដូចជា km en។ ទទេ គឺមិនដាក់។"),
  },
  maxAge: {
    label: P("Maximum auth age (seconds)", "អាយុអតិបរមានៃការផ្ទៀងផ្ទាត់ (វិនាទី)"),
    help: P("When set, auth_time must be recent. 0 disables the check.", "ពេលបានកំណត់ auth_time ត្រូវតែថ្មី។ 0 បិទការពិនិត្យ។"),
  },
  userinfoSub: {
    label: P("ID token subject", "sub របស់ ID token"),
    help: P(
      "The sub of the ID token: the UserInfo sub must equal it (OIDC Core 5.3.2).",
      "sub របស់ ID token៖ sub របស់ UserInfo ត្រូវតែស្មើវា (OIDC Core 5.3.2)។",
    ),
  },
  attack: {
    label: P("Scenario", "សេណារីយ៉ូ"),
    help: P(
      "none runs the happy path; the others inject one realistic failure so you can see how a correct server reacts.",
      "none ដំណើរការផ្លូវត្រឹមត្រូវ; ផ្សេងទៀតបញ្ចូលបរាជ័យជាក់ស្តែងមួយ ដើម្បីមើលថាម៉ាស៊ីនមេត្រឹមត្រូវឆ្លើយតបយ៉ាងណា។",
    ),
  },
  clientType: {
    label: P("Client type", "ប្រភេទ client"),
    help: P(
      "public clients (SPAs, mobile) cannot keep a secret and must use PKCE; confidential clients can.",
      "public client (SPA, ចល័ត) មិនអាចរក្សាសម្ងាត់ ហើយត្រូវតែប្រើ PKCE; confidential client អាចរក្សាបាន។",
    ),
  },
  usePkce: { label: P("Use PKCE", "ប្រើ PKCE"), help: P("Send a PKCE challenge and verifier.", "ផ្ញើ PKCE challenge និង verifier។") },
  rotate: {
    label: P("Rotate refresh tokens", "ប្តូរ refresh token"),
    help: P("Issue a new refresh token on every refresh and detect reuse.", "ចេញ refresh token ថ្មីរាល់ពេល refresh ហើយរកឃើញការប្រើឡើងវិញ។"),
  },
  claimsInput: {
    label: P("Token or claims JSON", "Token ឬ claims JSON"),
    help: P("A compact JWT (decoded, not verified) or a JSON object of claims.", "JWT ទម្រង់ចង្អៀត (ឌិកូដ មិនផ្ទៀងផ្ទាត់) ឬ JSON object នៃ claims។"),
  },
  tokenKind: { label: P("Token kind", "ប្រភេទ token"), help: P("auto detects JWT versus opaque values.", "auto រកឃើញ JWT ឬតម្លៃ opaque។") },
  count: { label: P("How many", "ចំនួន"), help: P("Number of values to generate (1-20).", "ចំនួនតម្លៃដែលត្រូវបង្កើត (1-20)។") },
  format: { label: P("Output format", "ទម្រង់លទ្ធផល"), help: P("How the key or request is written.", "របៀបសរសេរកូនសោ ឬសំណើ។") },
  encoding: {
    label: P("Output encoding", "ការអ៊ិនកូដលទ្ធផល"),
    help: P("How the random bytes are written: base64url, hex or base64.", "របៀបសរសេរបៃចៃដន្យ៖ base64url, hex ឬ base64។"),
  },
  usage: {
    label: P("Key use", "ការប្រើកូនសោ"),
    help: P("sig marks a signing key; enc an encryption key; empty omits use.", "sig សម្គាល់កូនសោចុះហត្ថលេខា; enc កូនសោអ៊ិនគ្រីប; ទទេ គឺមិនដាក់ use។"),
  },
  start: {
    label: P("Simulated start time", "ពេលចាប់ផ្តើមក្លែងធ្វើ"),
    help: P("Unix seconds for the fake clock the simulation starts at.", "វិនាទី Unix សម្រាប់នាឡិកាក្លែងក្លាយដែលការក្លែងធ្វើចាប់ផ្តើម។"),
  },
  hash: {
    label: P("Thumbprint hash", "hash របស់ thumbprint"),
    help: P(
      "Hash for the RFC 7638 thumbprint; SHA-256 is the standard choice.",
      "hash សម្រាប់ thumbprint តាម RFC 7638; SHA-256 គឺជាជម្រើសស្តង់ដារ។",
    ),
  },
};

const labelFor = (o: JwtOption): JwtOption => {
  const l = OA[o.name] ?? MY[o.name];
  return l ? { label: l.label, help: l.help, ...o } : o;
};
/** Wraps a tool so every option gets EN + KH label/help from OA, then the claims-group dictionary, then core LABELS. */
export const otool = (t: JwtTool): JwtTool => ({ ...t, options: withLabels(t.options.map(labelFor)) });

// ------------------------------------------------------------------------------------------ encoding and quoting
/** RFC 3986 percent-encoding (encodeURIComponent plus !'()*). */
export const pct = (s: string): string =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
export const shq = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;
export const CONTROL = /[\u0000-\u001f\u007f\u2028\u2029]/;

export function checkValue(s: string, name: string, max = 2048): string {
  if (CONTROL.test(s)) failErr("badOption", { name, reason: "contains a control or newline character" });
  if (s.length > max) failErr("badOption", { name, reason: `longer than ${max} characters` });
  return s;
}

/** Validates an endpoint or redirect URL: https (http only for localhost), no credentials, no fragment, no whitespace. */
export function cleanUrl(raw: string | null, name: string, o: { allowQuery?: boolean; required?: boolean } = {}): URL | null {
  const s = (raw ?? "").trim();
  if (!s) {
    if (o.required !== false) failErr("badOption", { name, reason: "a URL is required" });
    return null;
  }
  checkValue(s, name);
  if (/\s/.test(s)) failErr("badOption", { name, reason: "contains whitespace" });
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return failErr("badOption", { name, reason: "not a valid absolute URL" });
  }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]";
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local))
    failErr("badOption", { name, reason: "use https (http is allowed only for localhost)" });
  if (u.username || u.password) failErr("badOption", { name, reason: "must not contain credentials" });
  if (u.hash) failErr("badOption", { name, reason: "must not contain a fragment" });
  return u;
}

export const RESERVED_AUTH = new Set([
  "response_type",
  "client_id",
  "redirect_uri",
  "scope",
  "state",
  "nonce",
  "code_challenge",
  "code_challenge_method",
  "response_mode",
  "prompt",
]);

/** Parses `name=value` lines; names are restricted and cannot shadow `reserved` ones. */
export function parseExtra(text: string | null, reserved: Set<string> = RESERVED_AUTH): [string, string][] {
  const out: [string, string][] = [];
  for (const line of (text ?? "").split(/\r?\n/)) {
    const l = line.trim();
    if (!l) continue;
    const i = l.indexOf("=");
    if (i < 1) failErr("badOption", { name: "extraParams", reason: `"${l.slice(0, 30)}" is not name=value` });
    const k = l.slice(0, i).trim();
    const v = checkValue(l.slice(i + 1), "extraParams");
    if (!/^[A-Za-z0-9_.-]{1,64}$/.test(k))
      failErr("badOption", { name: "extraParams", reason: `invalid parameter name "${k.slice(0, 30)}"` });
    if (reserved.has(k))
      failErr("badOption", { name: "extraParams", reason: `${k} is set by its own option and cannot be overridden here` });
    if (out.some(([n]) => n === k)) failErr("badOption", { name: "extraParams", reason: `${k} is given twice` });
    out.push([k, v]);
  }
  if (out.length > 20) failErr("badOption", { name: "extraParams", reason: "at most 20 extra parameters" });
  return out;
}

export function withQuery(u: URL, params: [string, string][]): string {
  const base = u.toString();
  const sep = u.search ? "&" : "?";
  return base + sep + params.map(([k, v]) => `${pct(k)}=${pct(v)}`).join("&");
}

// ------------------------------------------------------------------------------------------ PKCE
const VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/;
export const isValidVerifier = (v: string) => VERIFIER_RE.test(v);
export async function pkceChallenge(verifier: string, method: "S256" | "plain"): Promise<string> {
  if (!isValidVerifier(verifier))
    failErr("badOption", { name: "codeVerifier", reason: "must be 43-128 characters from A-Z a-z 0-9 - . _ ~" });
  if (method === "plain") return verifier;
  return b64uEncode(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(verifier))));
}
const UNRESERVED = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
/** Random verifier with unbiased character selection (rejection sampling over 66 characters). */
export function randomVerifier(length: number): string {
  let out = "";
  while (out.length < length) for (const b of randomBytes(length * 2)) if (b < 198 && out.length < length) out += UNRESERVED[b % 66];
  return out;
}
export const randomB64u = (bytes: number): string => b64uEncode(randomBytes(bytes));

// ------------------------------------------------------------------------------------------ scopes
export const OIDC_SCOPES: Record<string, string> = {
  openid: "Marks an OpenID Connect request (required for an ID token).",
  profile: "Name, family_name, given_name, preferred_username, picture and similar.",
  email: "email and email_verified.",
  address: "The postal address claim.",
  phone: "phone_number and phone_number_verified.",
  offline_access: "Asks for a refresh token that outlives the user session.",
};
export const RISKY_SCOPES: [RegExp, string][] = [
  [/^\*$|^all$|^admin$|^root$/i, "A catch-all or administrator scope: grant the narrowest scope that works."],
  [/(^|[:._-])(admin|write|delete|manage|full)([:._-]|$)/i, "A write or administrative capability: confirm the client truly needs it."],
  [/offline_access/, "Long-lived access through refresh tokens: store them securely and rotate."],
  [/(^|[:._-])(sensitive|pii|financial|payment)([:._-]|$)/i, "Touches sensitive data: require explicit user consent."],
];
export const SCOPE_TOKEN = /^[\x21\x23-\x5b\x5d-\x7e]+$/;
export function splitScopes(s: string): string[] {
  checkValue(s, "scope", 4096);
  return s.split(/ +/).filter(Boolean);
}

// ------------------------------------------------------------------------------------------ token classification
export interface TokenKind {
  kind: "jwt" | "jwe" | "opaque";
  note: string;
}
export function classifyToken(t: string): TokenKind {
  const s = t.trim().replace(/^bearer\s+/i, "");
  const parts = s.split(".");
  if (parts.length === 5 && parts.every((p, i) => /^[A-Za-z0-9_-]*$/.test(p) && (i === 1 || p)))
    return { kind: "jwe", note: "Five dot-separated parts: an encrypted JWE. Only the holder of the key can read it." };
  if (parts.length === 3 && /^[A-Za-z0-9_-]+$/.test(parts[0]) && /^[A-Za-z0-9_-]+$/.test(parts[1])) {
    try {
      parseCompact(s);
      return { kind: "jwt", note: "A signed JWT (JWS compact)." };
    } catch {
      /* falls through to opaque */
    }
  }
  return {
    kind: "opaque",
    note: "Not a JWT: an opaque reference value. Its content is only known to the issuer; use the introspection endpoint (RFC 7662) to learn about it.",
  };
}
/** Shannon entropy in bits per character (a rough randomness indicator only). */
export function entropyPerChar(s: string): number {
  const c = new Map<string, number>();
  for (const ch of s) c.set(ch, (c.get(ch) ?? 0) + 1);
  let h = 0;
  for (const n of c.values()) h -= (n / s.length) * Math.log2(n / s.length);
  return h;
}
/** A masked preview of a credential: enough to recognise it, never the whole value. */
export const mask = (s: string): string =>
  s.length <= 12 ? "***" : `${s.slice(0, 6)}...${s.slice(-4)} (${s.length} ${pick(["chars", "តួអក្សរ"])})`;

export const jsonFrom = (text: string | null, what: string): JsonObject => {
  if (!text || !text.trim()) return failErr("empty");
  if (text.length > 500_000) failErr("tooLarge", { limit: "500,000 characters" });
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (e) {
    return failErr("badJson", { what, reason: (e instanceof Error ? e.message : "invalid").slice(0, 100) });
  }
  if (!isObject(v)) return failErr("notObject", { what });
  return v;
};

// ------------------------------------------------------------------------------------------ fake flow server
export type FlowKind = "authorization-code" | "client-credentials" | "refresh" | "device" | "oidc";
export interface FlowEvent {
  step: number;
  at: string;
  actor: "user" | "client" | "authorization-server" | "resource-server";
  outcome: "ok" | "rejected" | "info";
  action: string;
  detail: string;
  data?: Record<string, unknown>;
}
export interface FlowCfg {
  kind: FlowKind;
  seed: string;
  start: number;
  attack: string;
  clientType: "public" | "confidential";
  usePkce: boolean;
  scope: string;
  rotate: boolean;
}
const DEMO_JWK: Jwk = { kty: "oct", k: b64uEncode(utf8(FX_HS_SECRET)) };
const SIM_REDIRECT = "https://app.example.test/callback";

/** Runs one complete OAuth/OIDC scenario against an imaginary server held in memory. Nothing leaves the browser. */
export async function runFlow(cfg: FlowCfg): Promise<{ verdict: string; events: FlowEvent[]; summary: Record<string, unknown> }> {
  const rnd = seededRandom(cfg.seed);
  const rid = (n = 16) => b64uEncode(Uint8Array.from({ length: n }, () => Math.floor(rnd() * 256)));
  let clock = cfg.start;
  const events: FlowEvent[] = [];
  const push = (
    actor: FlowEvent["actor"],
    outcome: FlowEvent["outcome"],
    action: string,
    detail: string,
    data?: Record<string, unknown>,
    advance = 1,
  ) => {
    events.push({ step: events.length + 1, at: isoUtc(clock) ?? String(clock), actor, outcome, action, detail, ...(data ? { data } : {}) });
    clock += advance;
  };
  const scopes = splitScopes(cfg.scope);
  const oidc = cfg.kind === "oidc" || scopes.includes("openid");
  const clientId = "demo-client";
  const issueAccess = (sub: string, scope: string, ttl = 900) =>
    signCompact(
      { alg: "HS256", typ: "at+jwt" },
      { iss: SIM_ISSUER, sub, aud: SIM_AUDIENCE, client_id: clientId, scope, iat: clock, exp: clock + ttl, jti: rid(8) },
      DEMO_JWK,
    );
  const mkResult = (verdict: string, summary: Record<string, unknown> = {}) => ({
    verdict,
    events,
    summary: { issuer: SIM_ISSUER, simulated: true, ...summary },
  });
  const refreshStore = new Map<string, { used: boolean; family: string; scope: string }>();
  const revokedFamilies = new Set<string>();
  const callApi = async (token: string, label: string) => {
    const p = parseCompact(token).payload as JsonObject;
    const expired = typeof p.exp === "number" && clock >= p.exp;
    push(
      "resource-server",
      expired ? "rejected" : "ok",
      label,
      expired ? "401 invalid_token: the access token expired" : "200 OK: signature, exp, aud and scope accepted",
      { status: expired ? 401 : 200 },
    );
  };

  // ---------------- client credentials
  if (cfg.kind === "client-credentials") {
    push(
      "client",
      "info",
      "POST /token",
      "grant_type=client_credentials with client authentication (secret is a placeholder, never shown)",
      { grant_type: "client_credentials", scope: cfg.scope },
    );
    if (cfg.attack === "bad-secret") {
      push(
        "authorization-server",
        "rejected",
        "401 invalid_client",
        "The client secret does not match. The server answers 401 and does not say which part was wrong.",
        { error: "invalid_client" },
      );
      return mkResult("rejected as expected", { reason: "invalid_client" });
    }
    const allowed = ["read:data"];
    if (cfg.attack === "scope-escalation" && scopes.some((s) => !allowed.includes(s))) {
      push(
        "authorization-server",
        "rejected",
        "400 invalid_scope",
        `The client may only receive ${allowed.join(" ")}; extra scopes are refused.`,
        { error: "invalid_scope" },
      );
      return mkResult("rejected as expected", { reason: "invalid_scope" });
    }
    const at = await issueAccess(clientId, scopes.join(" "));
    push(
      "authorization-server",
      "ok",
      "200 token response",
      "Access token issued. A client-credentials response has no refresh token and no ID token (RFC 6749 4.4.3).",
      { token_type: "Bearer", expires_in: 900, access_token: mask(at) },
    );
    await callApi(at, "GET /api/data");
    return mkResult("success", { tokenType: "Bearer", refreshToken: false });
  }

  // ---------------- device authorization
  if (cfg.kind === "device") {
    const deviceCode = rid(24);
    const userCode = (
      rid(5)
        .replace(/[^A-Za-z0-9]/g, "A")
        .slice(0, 8) || "ABCDWXYZ"
    )
      .toUpperCase()
      .replace(/(.{4})(.{0,4})/, "$1-$2")
      .replace(/-$/, "");
    push("client", "info", "POST /device_authorization", "The device asks for a device code (RFC 8628 3.1).", {
      client_id: clientId,
      scope: cfg.scope,
    });
    push(
      "authorization-server",
      "ok",
      "200 device authorization response",
      "Show the user_code and verification_uri to the user; poll with the device_code.",
      {
        user_code: userCode,
        verification_uri: "https://issuer.example.test/device",
        device_code: mask(deviceCode),
        expires_in: 600,
        interval: 5,
      },
      0,
    );
    let interval = 5;
    const approveAt = clock + 12;
    const expireAt = clock + 600;
    if (cfg.attack === "poll-too-fast") {
      clock += 1;
      push("client", "info", "POST /token (poll)", "The device polls after only 1 second, faster than interval 5.", {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      });
      interval = 10;
      push(
        "authorization-server",
        "rejected",
        "400 slow_down",
        "Polling too fast: the server asks the device to add 5 seconds to the interval.",
        { error: "slow_down", new_interval: interval },
      );
    }
    let approved = false;
    for (let i = 0; i < 12 && !approved; i++) {
      clock += interval;
      push(
        "client",
        "info",
        "POST /token (poll)",
        `Poll after ${interval}s.`,
        { grant_type: "urn:ietf:params:oauth:grant-type:device_code" },
        0,
      );
      if (cfg.attack === "expired" && i === 2) {
        clock = expireAt + 1;
        push("authorization-server", "rejected", "400 expired_token", "The device code expired before the user finished. Start again.", {
          error: "expired_token",
        });
        return mkResult("rejected as expected", { reason: "expired_token" });
      }
      if (cfg.attack === "denied" && clock >= approveAt) {
        push("authorization-server", "rejected", "400 access_denied", "The user refused the request.", { error: "access_denied" });
        return mkResult("rejected as expected", { reason: "access_denied" });
      }
      if (clock >= approveAt) approved = true;
      else
        push(
          "authorization-server",
          "info",
          "400 authorization_pending",
          "The user has not approved yet: keep polling.",
          { error: "authorization_pending" },
          0,
        );
    }
    if (!approved) return mkResult("incomplete", { reason: "user never approved" });
    push("user", "ok", "Approve on second device", `The user enters ${userCode} at the verification URI and approves.`, undefined, 0);
    const at = await issueAccess("demo-user", scopes.join(" "));
    push("authorization-server", "ok", "200 token response", "Tokens issued to the device.", {
      token_type: "Bearer",
      expires_in: 900,
      access_token: mask(at),
      refresh_token: mask(rid(24)),
    });
    await callApi(at, "GET /api/me");
    return mkResult("success", { polls: events.filter((e) => e.action.startsWith("POST /token")).length });
  }

  // ---------------- refresh token flow
  if (cfg.kind === "refresh") {
    const family = rid(6);
    let rt = rid(24);
    refreshStore.set(rt, { used: false, family, scope: scopes.join(" ") });
    let at = await issueAccess("demo-user", scopes.join(" "), 300);
    push(
      "authorization-server",
      "info",
      "Earlier login",
      "The user logged in earlier; the client holds a 5 minute access token and a refresh token.",
      { access_token: mask(at), refresh_token: mask(rt) },
    );
    clock += 600;
    await callApi(at, "GET /api/me");
    const doRefresh = async (token: string, scope?: string) => {
      push("client", "info", "POST /token", "grant_type=refresh_token", {
        grant_type: "refresh_token",
        refresh_token: mask(token),
        ...(scope ? { scope } : {}),
      });
      const rec = refreshStore.get(token);
      if (!rec) {
        push("authorization-server", "rejected", "400 invalid_grant", "Unknown or expired refresh token.", { error: "invalid_grant" });
        return null;
      }
      if (revokedFamilies.has(rec.family)) {
        push("authorization-server", "rejected", "400 invalid_grant", "The token family was revoked after reuse was detected.", {
          error: "invalid_grant",
        });
        return null;
      }
      if (rec.used && cfg.rotate) {
        revokedFamilies.add(rec.family);
        push(
          "authorization-server",
          "rejected",
          "400 invalid_grant",
          "A used refresh token was presented again: reuse detected, so the whole family (including the newest token) is revoked.",
          { error: "invalid_grant", familyRevoked: true },
        );
        return null;
      }
      if (scope && !rec.scope.split(" ").includes(scope)) {
        push("authorization-server", "rejected", "400 invalid_scope", "A refresh may not widen the scope granted at login (RFC 6749 6).", {
          error: "invalid_scope",
        });
        return null;
      }
      rec.used = true;
      const newAt = await issueAccess("demo-user", scope ?? rec.scope, 300);
      let newRt = token;
      if (cfg.rotate) {
        newRt = rid(24);
        refreshStore.set(newRt, { used: false, family: rec.family, scope: rec.scope });
      } else rec.used = false;
      push(
        "authorization-server",
        "ok",
        "200 token response",
        cfg.rotate
          ? "New access token and a NEW refresh token (rotation): the old one is now single-use spent."
          : "New access token; the same refresh token stays valid (no rotation: a stolen token works until it expires).",
        { access_token: mask(newAt), refresh_token: mask(newRt) },
      );
      return { at: newAt, rt: newRt, old: token };
    };
    const r1 = await doRefresh(rt, cfg.attack === "scope-escalation" ? "admin" : undefined);
    if (!r1) return mkResult("rejected as expected", { reason: "refresh refused" });
    at = r1.at;
    rt = r1.rt;
    await callApi(at, "GET /api/me");
    if (cfg.attack === "reuse") {
      push(
        "client",
        "info",
        "Attacker replays old token",
        "An attacker who copied the first refresh token tries it after the legitimate client already used it.",
        undefined,
        0,
      );
      await doRefresh(r1.old);
      if (cfg.rotate) await doRefresh(rt);
    }
    return mkResult(cfg.attack === "reuse" ? "rejected as expected" : "success", {
      rotation: cfg.rotate,
      familyRevoked: revokedFamilies.size > 0,
    });
  }

  // ---------------- authorization code (and OIDC)
  const verifier = randomVerifierSeeded(rnd);
  const challenge = cfg.usePkce ? await pkceChallenge(verifier, "S256") : "";
  const state = rid(12);
  const nonce = rid(12);
  push(
    "client",
    "info",
    "Prepare request",
    cfg.usePkce ? "Create state, nonce and a PKCE verifier; send only its SHA-256 challenge." : "Create state and nonce. PKCE is OFF.",
    { state, ...(oidc ? { nonce } : {}), ...(cfg.usePkce ? { code_challenge: challenge, code_challenge_method: "S256" } : {}) },
    0,
  );
  push("client", "info", "GET /authorize", "Redirect the user agent to the authorization endpoint.", {
    response_type: "code",
    client_id: clientId,
    redirect_uri: SIM_REDIRECT,
    scope: cfg.scope,
  });
  if (!cfg.usePkce && cfg.clientType === "public") {
    push(
      "authorization-server",
      "rejected",
      "400 invalid_request",
      "A public client must use PKCE (RFC 9700 / OAuth 2.1): code_challenge is missing.",
      { error: "invalid_request", error_description: "code_challenge required" },
    );
    return mkResult("rejected as expected", { reason: "pkce required" });
  }
  push("user", "ok", "Log in and consent", "The user authenticates at the server and approves the requested scopes.", undefined, 2);
  const code = rid(18);
  const issuedAt = clock;
  push("authorization-server", "ok", "302 redirect_uri", "Redirect back with a single-use code that is valid for 60 seconds.", {
    code: mask(code),
    state: cfg.attack === "state-mismatch" ? "attacker-chosen-state" : state,
  });
  if (cfg.attack === "state-mismatch") {
    push(
      "client",
      "rejected",
      "Check state",
      "The returned state does not match the one stored for this session: stop (CSRF protection). The code is never exchanged.",
      undefined,
      0,
    );
    return mkResult("rejected as expected", { reason: "state mismatch" });
  }
  push("client", "ok", "Check state", "state matches the stored value.", undefined, 0);
  const sendVerifier = cfg.attack === "wrong-verifier" ? randomVerifierSeeded(rnd) : verifier;
  const redirectSent = cfg.attack === "wrong-redirect" ? "https://evil.example.test/callback" : SIM_REDIRECT;
  const exchange = async (label: string) => {
    push("client", "info", label, "Exchange the code at the token endpoint.", {
      grant_type: "authorization_code",
      redirect_uri: redirectSent,
      ...(cfg.usePkce ? { code_verifier: mask(sendVerifier) } : {}),
    });
    if (clock - issuedAt > 60) return reject("invalid_grant", "The code expired (60 second lifetime).");
    if (redirectSent !== SIM_REDIRECT) return reject("invalid_grant", "redirect_uri differs from the one used at /authorize.");
    if (cfg.usePkce && (await pkceChallenge(sendVerifier, "S256")) !== challenge)
      return reject("invalid_grant", "PKCE verification failed: SHA-256(code_verifier) does not equal the stored code_challenge.");
    return null;
  };
  const reject = (err: string, why: string) => {
    push("authorization-server", "rejected", `400 ${err}`, why, { error: err });
    return err;
  };
  const failed = await exchange("POST /token");
  if (failed) return mkResult("rejected as expected", { reason: failed });
  const at = await issueAccess("demo-user", scopes.join(" "));
  const rt = scopes.includes("offline_access") || cfg.kind === "authorization-code" ? rid(24) : null;
  const data: Record<string, unknown> = {
    token_type: "Bearer",
    expires_in: 900,
    access_token: mask(at),
    ...(rt ? { refresh_token: mask(rt) } : {}),
  };
  let idt = "";
  if (oidc) {
    idt = await signCompact(
      { alg: "HS256", typ: "JWT" },
      {
        iss: SIM_ISSUER,
        sub: "demo-user",
        aud: clientId,
        iat: clock,
        exp: clock + 300,
        nonce: cfg.attack === "nonce-mismatch" ? "other-nonce" : nonce,
        auth_time: issuedAt,
      },
      DEMO_JWK,
    );
    data.id_token = mask(idt);
  }
  push("authorization-server", "ok", "200 token response", "Tokens issued.", data);
  if (cfg.attack === "replay-code") {
    push("client", "info", "Attacker replays the code", "A second exchange of the same code is attempted.", undefined, 0);
    reject("invalid_grant", "The code was already used: it is rejected and the tokens issued from it SHOULD be revoked (RFC 6749 4.1.2).");
    return mkResult("rejected as expected", { reason: "code replay" });
  }
  if (oidc) {
    const p = parseCompact(idt).payload as JsonObject;
    if (p.nonce !== nonce) {
      push(
        "client",
        "rejected",
        "Validate ID token",
        "nonce does not match the one sent: the ID token is rejected (replay or injection).",
        undefined,
        0,
      );
      return mkResult("rejected as expected", { reason: "nonce mismatch" });
    }
    push(
      "client",
      "ok",
      "Validate ID token",
      "iss, aud, exp, nonce checked; signature checked against the server key (here the public demo key).",
      { iss: p.iss, aud: p.aud, nonce: "matches" },
      0,
    );
    push(
      "resource-server",
      "ok",
      "GET /userinfo",
      "UserInfo returns the claims for scopes granted; its sub equals the ID token sub.",
      { sub: "demo-user" },
      0,
    );
  }
  await callApi(at, "GET /api/me");
  return mkResult("success", { pkce: cfg.usePkce, oidc, refreshToken: Boolean(rt) });
}

function randomVerifierSeeded(rnd: () => number): string {
  let out = "";
  for (let i = 0; i < 64; i++) out += UNRESERVED[Math.floor(rnd() * 66)];
  return out;
}

export const flowOpts = (o: Opts, kind: FlowKind, scope: string, attacks: string[]): FlowCfg => ({
  kind,
  seed: o.str("seed", "demo", false, null, 64) || "demo",
  start: o.int("start", 1900000000, 0, 4102444800),
  attack: o.choice("attack", attacks as readonly string[], attacks[0]) as string,
  clientType: o.choice("clientType", ["public", "confidential"] as const, "public"),
  usePkce: o.bool("usePkce", true),
  scope: o.str("scope", scope, false, null, 512) || scope,
  rotate: o.bool("rotate", true),
});
