/* Code and configuration generators: validated settings, per-language string escapers and shared option/label sets. */
import type { Opts } from "../../shared/opts";
import { TextOut } from "../../shared/report";
import { failErr, type Pair } from "./errors";
import { ALG_VALUES, num, select, text, type JwtOption } from "./spec";

const P = (en: string, kh: string): Pair => [en, kh];

// ------------------------------------------------------------------------------------------ escapers
const hex4 = (c: number) => c.toString(16).padStart(4, "0");
const surrogates = (c: number): string => {
  const v = c - 0x10000;
  return `\\u${hex4(0xd800 + (v >> 10))}\\u${hex4(0xdc00 + (v & 0x3ff))}`;
};
/** C-family double-quoted body: control and non-ASCII characters become \uXXXX (the backslash is doubled, so it never forms a Java unicode escape). */
function cFamily(s: string, extra: (ch: string) => string | null): string {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    const x = extra(ch);
    if (x !== null) out += x;
    else if (ch === "\\") out += "\\\\";
    else if (ch === '"') out += '\\"';
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20 || c === 0x7f || c > 0x7e) out += c > 0xffff ? surrogates(c) : `\\u${hex4(c)}`;
    else out += ch;
  }
  return out;
}
/** Go, Python and Rust share the shape; only the control-character escape differs. */
function simple(s: string, ctrl: (c: number) => string): string {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ch === "\\") out += "\\\\";
    else if (ch === '"') out += '\\"';
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20 || c === 0x7f) out += ctrl(c);
    else out += ch;
  }
  return out;
}
const x2 = (c: number) => `\\x${c.toString(16).padStart(2, "0")}`;

/** Every function returns a complete, quoted literal ready to paste into the target language. */
export const q = {
  js: (s: string): string =>
    JSON.stringify(s)
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029"),
  java: (s: string): string => `"${cFamily(s, () => null)}"`,
  kotlin: (s: string): string => `"${cFamily(s, (ch) => (ch === "$" ? "\\$" : null))}"`,
  csharp: (s: string): string => `"${cFamily(s, () => null)}"`,
  python: (s: string): string => `"${simple(s, x2)}"`,
  go: (s: string): string => `"${simple(s, x2)}"`,
  rust: (s: string): string => `"${simple(s, (c) => `\\u{${c.toString(16)}}`)}"`,
  /** single-quoted: no interpolation, only backslash and quote are special */
  php: (s: string): string => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`,
  ruby: (s: string): string => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`,
  /** POSIX shell single quotes */
  sh: (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`,
  /** a JSON string is a valid YAML double-quoted scalar */
  yaml: (s: string): string => JSON.stringify(s),
  json: (s: string): string => JSON.stringify(s),
  /** nginx double-quoted string; callers restrict the character set first */
  nginx: (s: string): string => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`,
};

// ------------------------------------------------------------------------------------------ validated settings
export interface Cfg {
  issuer: string;
  audiences: string[];
  alg: string;
  hmac: boolean;
  jwksUri: string;
  envVariable: string;
  skew: number;
}

const CTRL = /[\u0000-\u001f\u007f\u2028\u2029]/;
/** One line of plain text, bounded. */
export function plain(name: string, v: string, max = 300): string {
  const t = v.trim();
  if (!t) failErr("badOption", { name, reason: "must not be empty" });
  if (t.length > max) failErr("badOption", { name, reason: `is longer than ${max} characters` });
  if (CTRL.test(t)) failErr("badOption", { name, reason: "must be one line without control characters" });
  return t;
}
export function httpUrl(name: string, v: string): string {
  const t = plain(name, v);
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return failErr("badOption", { name, reason: "must be an absolute http(s) URL" });
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") failErr("badOption", { name, reason: "must start with https:// or http://" });
  if (/\s/.test(t)) failErr("badOption", { name, reason: "must not contain spaces" });
  return t;
}
export function envName(name: string, v: string): string {
  const t = v.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(t))
    failErr("badOption", { name, reason: "must be a valid environment variable name such as JWT_SECRET" });
  return t;
}
/** Rejects placeholders that Spring, Postman or templating engines would expand (they cannot be escaped portably). */
export function noPlaceholders(name: string, v: string, tokens: string[] = ["${", "#{", "{{"]): string {
  for (const t of tokens)
    if (v.includes(t)) failErr("badOption", { name, reason: `must not contain ${t} (it would be expanded by the target tool)` });
  return v;
}
export const listOf = (raw: string | null | undefined): string[] =>
  (raw ?? "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

export function readCfg(o: Opts, def: { alg?: string } = {}): Cfg {
  const alg = o.str("algorithm", def.alg ?? "RS256") ?? "RS256";
  if (!(ALG_VALUES as readonly string[]).includes(alg)) failErr("badAlg", { alg: alg.slice(0, 40) });
  const aud = listOf(o.str("audience", "https://api.example.test")).map((a) => plain("audience", a, 200));
  if (aud.length === 0 || aud.length > 10) failErr("badOption", { name: "audience", reason: "give 1 to 10 audiences" });
  return {
    issuer: httpUrl("issuer", o.str("issuer", "https://issuer.example.test") ?? ""),
    audiences: aud,
    alg,
    hmac: alg.startsWith("HS"),
    jwksUri: httpUrl("jwksUri", o.str("jwksUri", "https://issuer.example.test/.well-known/jwks.json") ?? ""),
    envVariable: envName("envVariable", o.str("envVariable", "JWT_SECRET") ?? ""),
    skew: o.int("clockSkew", 30, 0, 300),
  };
}
/** Throws when an algorithm is outside what the target library supports. */
export function supports(c: Cfg, list: string[], lib: string): void {
  if (!list.includes(c.alg))
    failErr("badOption", { name: "algorithm", reason: `${c.alg} is not supported by ${lib}; choose one of ${list.join(", ")}` });
}

export const COMMON_OPTIONS: JwtOption[] = [
  text("issuer", "https://issuer.example.test"),
  text("audience", "https://api.example.test"),
  select("algorithm", ALG_VALUES, "RS256"),
  text("jwksUri", "https://issuer.example.test/.well-known/jwks.json"),
  text("envVariable", "JWT_SECRET"),
  num("clockSkew", 30, 0, 300),
];

/** Labels for the option names used by the generators. */
export const CODEGEN_LABELS: Record<string, { label: Pair; help: Pair }> = {
  jwksUri: {
    label: P("JWKS URL", "URL របស់ JWKS"),
    help: P(
      "The issuer's public key set, used to verify asymmetric signatures. Ignored for HS algorithms.",
      "សំណុំកូនសោសាធារណៈរបស់អ្នកចេញ ប្រើដើម្បីផ្ទៀងផ្ទាត់ហត្ថលេខាអសមមាត្រ។ មិនប្រើសម្រាប់ក្បួន HS ទេ។",
    ),
  },
  envVariable: {
    label: P("Secret environment variable", "អថេរបរិស្ថានសម្ងាត់"),
    help: P(
      "Name of the environment variable that holds the HMAC secret at runtime. The generated code never contains the secret itself.",
      "ឈ្មោះអថេរបរិស្ថានដែលផ្ទុកសម្ងាត់ HMAC ពេលដំណើរការ។ កូដដែលបង្កើតមិនមានសម្ងាត់ខ្លួនវាទេ។",
    ),
  },
  mode: {
    label: P("What to generate", "អ្វីដែលត្រូវបង្កើត"),
    help: P("verify (check incoming tokens), sign (issue tokens) or both.", "verify (ពិនិត្យ token ចូល) sign (ចេញ token) ឬទាំងពីរ។"),
  },
  lifetime: {
    label: P("Token lifetime", "អាយុកាល token"),
    help: P("Lifetime of tokens the sign code creates, for example 15m.", "អាយុកាល token ដែលកូដ sign បង្កើត ឧទាហរណ៍ 15m។"),
  },
  rolesClaim: {
    label: P("Roles claim", "claim តួនាទី"),
    help: P("Claim that holds the user's roles or groups.", "claim ដែលផ្ទុកតួនាទី ឬក្រុមរបស់អ្នកប្រើ។"),
  },
  scope: {
    label: P("Required scope", "scope ដែលត្រូវការ"),
    help: P("Scope the protected endpoints require, for example read.", "scope ដែលចំណុចបញ្ចប់ដែលបានការពារត្រូវការ ឧទាហរណ៍ read។"),
  },
  propsFormat: {
    label: P("Output format", "ទម្រង់លទ្ធផល"),
    help: P("yaml or properties.", "yaml ឬ properties។"),
  },
  registrationId: {
    label: P("Registration ID", "លេខសម្គាល់ការចុះឈ្មោះ"),
    help: P(
      "Short lower-case id of the OAuth client registration, for example my-idp.",
      "លេខសម្គាល់ខ្លីអក្សរតូចនៃការចុះឈ្មោះ OAuth client ឧទាហរណ៍ my-idp។",
    ),
  },
  clientIdEnv: {
    label: P("Client ID environment variable", "អថេរបរិស្ថាន client ID"),
    help: P("Environment variable that holds the OAuth client id.", "អថេរបរិស្ថានដែលផ្ទុក OAuth client id។"),
  },
  clientCredentialEnv: {
    label: P("Client credential environment variable", "អថេរបរិស្ថាន client credential"),
    help: P(
      "Environment variable that holds the OAuth client credential. It is never written into the output.",
      "អថេរបរិស្ថានដែលផ្ទុក OAuth client credential។ វាមិនត្រូវបានសរសេរក្នុងលទ្ធផលទេ។",
    ),
  },
  scopes: {
    label: P("Scopes", "វិសាលភាព (scopes)"),
    help: P(
      "Space or comma separated scopes to request, for example openid profile.",
      "scope ដែលត្រូវស្នើ បំបែកដោយចន្លោះ ឬក្បៀស ឧទាហរណ៍ openid profile។",
    ),
  },
  method: {
    label: P("Method", "វិធីសាស្ត្រ"),
    help: P("The integration method or HTTP method.", "វិធីសាស្ត្រតភ្ជាប់ ឬវិធីសាស្ត្រ HTTP។"),
  },
  upstream: {
    label: P("Upstream address", "អាសយដ្ឋាន upstream"),
    help: P(
      "host:port of your backend, for example 127.0.0.1:8080. Only letters, digits and . : - are accepted.",
      "host:port នៃម៉ាស៊ីនខាងក្រោយរបស់អ្នក ឧទាហរណ៍ 127.0.0.1:8080។ ទទួលតែអក្សរ លេខ និង . : - ប៉ុណ្ណោះ។",
    ),
  },
  location: {
    label: P("Protected path prefix", "ផ្លូវដែលត្រូវការពារ"),
    help: P("The URL prefix to protect, for example /api/.", "បុព្វបទ URL ដែលត្រូវការពារ ឧទាហរណ៍ /api/។"),
  },
  validatorUrl: {
    label: P("Validator service URL", "URL សេវាផ្ទៀងផ្ទាត់"),
    help: P("Internal service that validates the token and answers 2xx or 401.", "សេវាខាងក្នុងដែលផ្ទៀងផ្ទាត់ token ហើយឆ្លើយ 2xx ឬ 401។"),
  },
  gateway: {
    label: P("Gateway", "ម៉ាស៊ីនចេញចូល (gateway)"),
    help: P("The API gateway whose configuration to generate.", "API gateway ដែលត្រូវបង្កើតការកំណត់។"),
  },
  baseUrl: {
    label: P("Keycloak base URL", "URL មូលដ្ឋាន Keycloak"),
    help: P("For example https://keycloak.example.test.", "ឧទាហរណ៍ https://keycloak.example.test។"),
  },
  realm: { label: P("Realm", "ដែន (realm)"), help: P("The Keycloak realm name.", "ឈ្មោះ realm របស់ Keycloak។") },
  clientId: { label: P("Client ID", "លេខសម្គាល់ client"), help: P("The Keycloak client id.", "client id របស់ Keycloak។") },
  accessSeconds: {
    label: P("Access token lifespan (seconds)", "អាយុកាល access token (វិនាទី)"),
    help: P("Keycloak access token lifespan in seconds (60-3600).", "អាយុកាល access token របស់ Keycloak ជាវិនាទី (60-3600)។"),
  },
  tokenSource: {
    label: P("Token source", "ប្រភព token"),
    help: P(
      "env keeps the token out of the command (reads $TOKEN); inline writes the pasted token into the command.",
      "env រក្សា token ក្រៅពីពាក្យបញ្ជា (អាន $TOKEN); inline សរសេរ token ដែលបានបិទភ្ជាប់ក្នុងពាក្យបញ្ជា។",
    ),
  },
  url: { label: P("Request URL", "URL សំណើ"), help: P("The absolute URL of the API endpoint.", "URL ពេញនៃចំណុចបញ្ចប់ API។") },
  body: { label: P("Request body", "តួសំណើ"), help: P("Optional request body, usually JSON.", "តួសំណើជាជម្រើស ជាទូទៅ JSON។") },
  style: {
    label: P("Output style", "រចនាប័ទ្មលទ្ធផល"),
    help: P("header (one line), fetch, axios or curl.", "header (មួយបន្ទាត់) fetch axios ឬ curl។"),
  },
  requestName: { label: P("Request name", "ឈ្មោះសំណើ"), help: P("Name of the request in the collection.", "ឈ្មោះសំណើក្នុងបណ្តុំ។") },
};

export const codeOut = (code: string, filename: string, mime: string, meta: Record<string, unknown> = {}): TextOut =>
  new TextOut(code.trimEnd() + "\n", filename, mime, meta);
export const banner = (comment: string, name: string): string => `${comment} ===== ${name} =====`;
