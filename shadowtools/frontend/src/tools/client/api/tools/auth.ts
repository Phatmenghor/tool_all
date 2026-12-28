/* API Tools: authentication and authorization (part 1: HTTP credentials, tokens, API keys, JWT, OAuth 1.0a). Tools 13-25 live in auth-2.ts. */
import { fromBoth, fromForm, defineTool, fail, out, type ApiTool, type ApiToolMap } from "../core/spec";
import type { RequestSpec } from "../core/request";
import { AUTH_TOOLS_2 } from "./auth-2";
import {
  A,
  B,
  BASE62,
  N,
  NET_OPTS,
  P,
  REDACT,
  S,
  T,
  b64,
  b64decode,
  b64url,
  bullets,
  decodeJwt,
  hmacBytes,
  humanDuration,
  isoOf,
  maskSecret,
  need,
  randomBytes,
  randomFrom,
  renderRequest,
  report,
  rfc3986,
  runNetwork,
  sha256Hex,
  toHex,
  utf8,
  ctEqual,
  type Section,
} from "../core/authlib";

const sens = (t: Omit<ApiTool, "sensitive">): ApiTool => defineTool({ ...t, sensitive: true });

// ---------------------------------------------------------------- 1-2 Basic
const basicGenerator = sens({
  nameKh: "កម្មវិធីបង្កើត Basic Authentication",
  desc: [
    "Builds the HTTP Basic Authorization header (RFC 7617): base64 of user-id:password in UTF-8, with a ready cURL command.",
    "បង្កើត header Authorization បែប Basic (RFC 7617)៖ base64 នៃ user-id:password ជា UTF-8 ជាមួយពាក្យបញ្ជា cURL ត្រៀមរួច។",
  ],
  use: [
    "Use it to produce a correct Basic header for a test or script, including non-ASCII passwords and passwords that contain a colon.",
    "ប្រើដើម្បីបង្កើត Basic header ត្រឹមត្រូវសម្រាប់ការសាកល្បង ឬ script រួមទាំងពាក្យសម្ងាត់មិនមែន ASCII និងពាក្យសម្ងាត់មានសញ្ញា colon។",
  ],
  kind: "builder",
  options: [
    T("username", "", "User id. It must not contain a colon (RFC 7617).", "user id ។ មិនត្រូវមានសញ្ញា colon (RFC 7617)។"),
    P("password", "", "Password (may contain colons and Unicode).", "ពាក្យសម្ងាត់ (អាចមាន colon និង Unicode)។"),
    T("url", "https://api.example.com/v1/me", "Optional URL used in the cURL command.", "URL ជាជម្រើសសម្រាប់ពាក្យបញ្ជា cURL។"),
    S("output", ["header", "curl", "both"], "both", "What to print.", "អ្វីដែលត្រូវបង្ហាញ។"),
    REDACT,
  ],
  samples: [
    { options: { username: "Aladdin", password: "open sesame" } },
    { options: { username: "សុខា", password: "p:a:ss wörd!", url: "https://api.example.com/v2/items?x=1", output: "curl" } },
  ],
  limits: [
    "Basic authentication sends the password on every request; it is only acceptable over HTTPS. The tool never tests the credentials.",
    "Basic authentication ផ្ញើពាក្យសម្ងាត់រាល់សំណើ ត្រូវប្រើតែលើ HTTPS ប៉ុណ្ណោះ។ ឧបករណ៍នេះមិនសាកល្បងព័ត៌មានសម្ងាត់ទេ។",
  ],
  related: ["basic-authentication-decoder", "bearer-token-header-builder", "api-key-header-builder"],
  ui: { outputLanguage: "text" },
  verify: { label: ["Check with cURL", "ពិនិត្យជាមួយ cURL"], command: "curl --version" },
  run: fromForm((o) => {
    const user = o.str("username", "") ?? "";
    const pass = o.str("password", "") ?? "";
    if (!user) fail("MISSING_FIELD", ["A user id is required.", "ត្រូវការ user id ។"]);
    if (user.includes(":"))
      fail("INVALID_INPUT", [
        "The user id must not contain a colon: Basic cannot represent it (RFC 7617 section 2).",
        "user id មិនត្រូវមាន colon ទេ៖ Basic មិនអាចតំណាងវាបានទេ (RFC 7617 ផ្នែក 2)។",
      ]);
    if (/[\u0000-\u001f\u007f]/.test(user + pass))
      fail("INVALID_INPUT", ["Control characters are not allowed in credentials.", "មិនអនុញ្ញាតតួអក្សរបញ្ជាក្នុងព័ត៌មានសម្ងាត់ទេ។"]);
    const token = b64(utf8(`${user}:${pass}`));
    const redact = o.bool("redact", false);
    const header = `Authorization: Basic ${redact ? "<redacted>" : token}`;
    const spec: RequestSpec = {
      method: "GET",
      url: o.str("url", "https://api.example.com/") ?? "",
      headers: [],
      body: { kind: "none" },
      auth: { type: "basic", user, pass },
      opts: {},
      warnings: [],
    };
    const warns: string[] = [];
    if (/[^\u0020-\u007e]/.test(user + pass))
      warns.push(
        'Non-ASCII credentials are encoded as UTF-8; older servers may expect ISO-8859-1 (RFC 7617 charset="UTF-8" parameter announces it).',
      );
    if (spec.url.startsWith("http://")) warns.push("The URL is plain HTTP: the password travels in clear (base64 is not encryption).");
    if (!pass) warns.push("The password is empty.");
    const want = o.choice("output", ["header", "curl", "both"] as const, "both");
    return out(
      report([
        want !== "curl" && ["Header", header],
        want !== "header" && ["cURL", renderRequest(spec, redact).curl],
        [
          "Encoding",
          `${user.length + pass.length + 1} characters -> ${utf8(`${user}:${pass}`).length} UTF-8 bytes -> ${token.length} base64 characters`,
        ],
        warns.length ? ["Warnings", bullets(warns)] : null,
      ]),
      "basic-auth.txt",
    );
  }),
});

const basicDecoder = sens({
  nameKh: "កម្មវិធីបកស្រាយ Basic Authentication",
  desc: [
    "Decodes an Authorization: Basic header (or the bare base64) back into user id and password, splitting at the first colon.",
    "បកស្រាយ header Authorization: Basic (ឬ base64 ដាច់ដោយឡែក) ទៅជា user id និងពាក្យសម្ងាត់ ដោយបំបែកត្រង់ colon ទីមួយ។",
  ],
  use: [
    "Use it to see which credentials a captured request carries; the password is masked unless you ask to reveal it.",
    "ប្រើដើម្បីមើលព័ត៌មានសម្ងាត់ដែលសំណើដែលចាប់បានកំពុងផ្ទុក ពាក្យសម្ងាត់ត្រូវបានបិទបាំងលុះត្រាតែអ្នកស្នើបង្ហាញ។",
  ],
  kind: "parser",
  options: [
    { name: "input", type: "textarea", required: true },
    B("reveal", false, "Show the password in clear text instead of masking it.", "បង្ហាញពាក្យសម្ងាត់ជាអត្ថបទច្បាស់ជំនួសឱ្យការបិទបាំង។"),
  ],
  samples: [{ input: "Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==" }, { input: "dXNlcjpwYTpzczp3b3Jk", options: { reveal: true } }],
  limits: [
    "Only the Basic scheme is decoded. Credentials are shown only in this tab.",
    "ឌិកូដតែ scheme Basic ប៉ុណ្ណោះ។ ព័ត៌មានសម្ងាត់បង្ហាញតែក្នុងផ្ទាំងនេះ។",
  ],
  related: ["basic-authentication-generator", "api-sensitive-header-detector"],
  run: fromBoth((text, o) => {
    const raw = text
      .trim()
      .replace(/^authorization\s*:\s*/i, "")
      .replace(/^basic\s+/i, "")
      .trim();
    const bytes = b64decode(raw);
    if (!bytes) fail("BAD_BASE64", ["The value is not valid base64.", "តម្លៃមិនមែនជា base64 ត្រឹមត្រូវទេ។"]);
    let decoded: string;
    let charset = "UTF-8";
    try {
      decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      decoded = new TextDecoder("latin1").decode(bytes);
      charset = "ISO-8859-1 (fallback: bytes were not valid UTF-8)";
    }
    const i = decoded.indexOf(":");
    if (i < 0)
      fail("NO_COLON", [
        "The decoded text has no colon, so it is not user-id:password.",
        "អត្ថបទដែលបានឌិកូដគ្មាន colon ដូច្នេះមិនមែនជា user-id:password ទេ។",
      ]);
    const user = decoded.slice(0, i);
    const pass = decoded.slice(i + 1);
    const reveal = o.bool("reveal", false);
    const warns: string[] = [];
    if (!pass) warns.push("Empty password.");
    if (/^(password|admin|123456|test|secret|changeme)$/i.test(pass)) warns.push("The password is a well-known weak value.");
    if (pass.includes(":")) warns.push("The password contains a colon (valid; the split is at the first colon).");
    return out(
      report([
        [
          "Decoded",
          `user: ${user}\npassword: ${reveal ? pass : maskSecret(pass, 0, 0)}\nlength: ${pass.length} characters\ncharset: ${charset}`,
        ],
        warns.length ? ["Warnings", bullets(warns)] : null,
      ]),
      "basic-decoded.txt",
    );
  }),
});

// ---------------------------------------------------------------- 3-4 Bearer
const FORMATS = ["base64url", "hex", "base62"] as const;
function tokenString(fmt: (typeof FORMATS)[number], bytes: number): { value: string; bits: number } {
  if (fmt === "hex") return { value: toHex(randomBytes(bytes)), bits: bytes * 8 };
  if (fmt === "base64url") return { value: b64url(randomBytes(bytes)), bits: bytes * 8 };
  const n = Math.ceil((bytes * 8) / Math.log2(62));
  return { value: randomFrom(BASE62, n), bits: Math.floor(n * Math.log2(62)) };
}
const bearerGenerator = sens({
  nameKh: "កម្មវិធីបង្កើត Bearer Token",
  desc: [
    "Generates opaque, URL-safe bearer tokens from crypto.getRandomValues and shows their entropy and the Authorization header.",
    "បង្កើត bearer token អាថ៌កំបាំង សុវត្ថិភាព URL ពី crypto.getRandomValues ហើយបង្ហាញ entropy និង header Authorization។",
  ],
  use: [
    "Use it to mint random session or API tokens for tests; store only a hash of a real token on the server.",
    "ប្រើដើម្បីបង្កើត session ឬ API token ចៃដន្យសម្រាប់សាកល្បង ហើយរក្សាទុកតែ hash នៃ token ពិតលើម៉ាស៊ីនមេ។",
  ],
  kind: "generator",
  options: [
    N("bytes", 32, 16, 128, "Random bytes of entropy per token (32 = 256 bits).", "ចំនួន byte ចៃដន្យក្នុងមួយ token (32 = 256 bit)។"),
    N("count", 1, 1, 50, "How many tokens to generate.", "ចំនួន token ដែលត្រូវបង្កើត។"),
    S("format", FORMATS, "base64url", "Token alphabet.", "អក្សរក្នុង token។"),
    T(
      "prefix",
      "",
      "Optional readable prefix such as `tok_` (not part of the entropy).",
      "បុព្វបទដែលអាចអានបាន ដូចជា `tok_` (មិនរាប់ក្នុង entropy)។",
    ),
  ],
  samples: [{ options: { bytes: 32 } }, { options: { bytes: 24, count: 3, format: "base62", prefix: "tok_" } }],
  limits: [
    "Tokens are random, not signed or self-describing. Store only a SHA-256 hash server-side.",
    "token ជាអក្សរចៃដន្យ មិនមែនចុះហត្ថលេខា ឬពណ៌នាខ្លួនឯងទេ។ រក្សាទុកតែ SHA-256 hash ក្នុងម៉ាស៊ីនមេ។",
  ],
  related: ["bearer-token-header-builder", "api-key-generator"],
  run: fromForm((o) => {
    const fmt = o.choice("format", FORMATS, "base64url");
    const prefix = o.str("prefix", "") ?? "";
    if (!/^[A-Za-z0-9_.-]{0,24}$/.test(prefix))
      fail("INVALID_INPUT", ["The prefix may only contain letters, digits, _ . - (24 max).", "បុព្វបទអាចមានតែអក្សរ លេខ _ . - (អតិបរមា 24)។"]);
    const rows = Array.from({ length: o.int("count", 1, 1, 50) }, () => tokenString(fmt, o.int("bytes", 32, 16, 128)));
    const body = rows.map((r) => `${prefix}${r.value}`).join("\n");
    return out(
      report([
        ["Tokens", body],
        ["Header", `Authorization: Bearer ${prefix}${rows[0].value}`],
        ["Entropy", `${rows[0].bits} bits per token, ${rows[0].value.length} characters (${fmt})`],
        ["Hash to store", `SHA-256 of the first token: ${sha256Hex(prefix + rows[0].value)}`],
      ]),
      "bearer-tokens.txt",
      "text/plain",
      { entropyBits: rows[0].bits },
    );
  }),
});

const TOKEN68 = /^[A-Za-z0-9\-._~+/]+=*$/;
const bearerHeaderBuilder = sens({
  nameKh: "កម្មវិធីបង្កើត Bearer Token Header",
  desc: [
    "Builds a valid Authorization: Bearer header (RFC 6750 token68 syntax) and a cURL command, with warnings for risky tokens.",
    "បង្កើត header Authorization: Bearer ត្រឹមត្រូវ (វាក្យសម្ព័ន្ធ token68 តាម RFC 6750) និងពាក្យបញ្ជា cURL ព្រមទាំងការព្រមានអំពី token ហានិភ័យ។",
  ],
  use: [
    "Use it to attach a token to a request without typos in the scheme or stray whitespace and to check what the token looks like.",
    "ប្រើដើម្បីភ្ជាប់ token ទៅសំណើដោយគ្មានកំហុសក្នុង scheme ឬដកឃ្លាលើស ហើយពិនិត្យរូបរាង token ។",
  ],
  kind: "builder",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: ["The token (also accepts a full `Authorization: Bearer ...` line).", "token (ក៏ទទួលបន្ទាត់ `Authorization: Bearer ...` ពេញលេញ)។"],
    },
    T("url", "https://api.example.com/v1/me", "URL used in the cURL command.", "URL សម្រាប់ពាក្យបញ្ជា cURL។"),
    T("method", "GET", "HTTP method.", "វិធីសាស្ត្រ HTTP។"),
    REDACT,
  ],
  samples: [
    { input: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl" },
    {
      input: "Authorization: Bearer abc123_DEF-456.xyz~+/==",
      options: { url: "https://api.example.com/v1/orders", method: "POST", redact: true },
    },
  ],
  limits: [
    "The token is not validated against any server. Never send a bearer token over plain HTTP or in a URL query.",
    "token មិនត្រូវបានផ្ទៀងផ្ទាត់ជាមួយម៉ាស៊ីនមេទេ។ កុំផ្ញើ bearer token តាម HTTP ធម្មតា ឬក្នុង query ។",
  ],
  related: ["bearer-token-generator", "jwt-authentication-tester", "api-key-header-builder"],
  run: fromBoth((text, o) => {
    const token = text
      .trim()
      .replace(/^authorization\s*:\s*/i, "")
      .replace(/^bearer\s+/i, "")
      .trim();
    if (!token) fail("MISSING_INPUT", ["Enter the token first.", "សូមបញ្ចូល token ជាមុន។"]);
    if (/\s/.test(token))
      fail("INVALID_INPUT", [
        "The token contains whitespace; a Bearer credential is a single token68 value.",
        "token មានដកឃ្លា៖ Bearer credential ជាតម្លៃ token68 តែមួយ។",
      ]);
    const warns: string[] = [];
    if (!TOKEN68.test(token))
      warns.push("The token has characters outside the token68 set (A-Z a-z 0-9 - . _ ~ + / =); some servers reject it.");
    if (token.split(".").length === 3) warns.push("It looks like a JWT: use the JWT Authentication Tester to inspect claims and expiry.");
    if (token.length < 20) warns.push("Short token: real bearer tokens carry at least 128 bits of entropy.");
    const url = o.str("url", "https://api.example.com/") ?? "";
    if (url.startsWith("http://")) warns.push("Plain HTTP: the bearer token can be stolen from the wire.");
    const spec: RequestSpec = {
      method: (o.str("method", "GET") ?? "GET").toUpperCase(),
      url,
      headers: [],
      body: { kind: "none" },
      auth: { type: "bearer", token },
      opts: {},
      warnings: [],
    };
    const redact = o.bool("redact", false);
    return out(
      report([
        ["Header", `Authorization: Bearer ${redact ? "<redacted>" : token}`],
        ["cURL", renderRequest(spec, redact).curl],
        warns.length ? ["Warnings", bullets(warns)] : null,
      ]),
      "bearer-header.txt",
    );
  }),
});

// ---------------------------------------------------------------- 5-7 API keys
const apiKeyGenerator = sens({
  nameKh: "កម្មវិធីបង្កើត API Key",
  desc: [
    "Generates API keys with a readable prefix, a random secret part and the SHA-256 hash you should store instead of the key.",
    "បង្កើត API key ដែលមានបុព្វបទអាចអានបាន ផ្នែកសម្ងាត់ចៃដន្យ និង SHA-256 hash ដែលត្រូវរក្សាទុកជំនួស key ។",
  ],
  use: [
    "Use it to design and mint keys for an API: choose entropy and format, and see the lookup id plus storage hash pattern.",
    "ប្រើដើម្បីរចនា និងបង្កើត key សម្រាប់ API៖ ជ្រើស entropy និងទម្រង់ ហើយមើលលំនាំ lookup id និង hash សម្រាប់រក្សាទុក។",
  ],
  kind: "generator",
  options: [
    T(
      "prefix",
      "sk_test_",
      "Readable prefix (identifies the key type; 24 characters max).",
      "បុព្វបទអាចអានបាន (កំណត់ប្រភេទ key អតិបរមា 24 តួអក្សរ)។",
    ),
    N("bytes", 32, 16, 64, "Random bytes of the secret part.", "ចំនួន byte ចៃដន្យនៃផ្នែកសម្ងាត់។"),
    S("format", FORMATS, "base62", "Alphabet of the secret part.", "អក្សរនៃផ្នែកសម្ងាត់។"),
    N("count", 1, 1, 50, "How many keys to generate.", "ចំនួន key ដែលត្រូវបង្កើត។"),
  ],
  samples: [{ options: { prefix: "sk_test_" } }, { options: { prefix: "live_", bytes: 48, format: "hex", count: 2 } }],
  limits: [
    "Keys are random and unsigned; the server must look them up. Show a key only once and keep only its hash.",
    "key ជាអក្សរចៃដន្យមិនចុះហត្ថលេខា ម៉ាស៊ីនមេត្រូវស្វែងរកវា។ បង្ហាញ key តែម្តង ហើយរក្សាតែ hash ។",
  ],
  related: ["api-key-header-builder", "bearer-token-generator", "api-key-authentication-tester"],
  run: fromForm((o) => {
    const prefix = o.str("prefix", "") ?? "";
    if (!/^[A-Za-z0-9_.-]{0,24}$/.test(prefix))
      fail("INVALID_INPUT", ["The prefix may only contain letters, digits, _ . - (24 max).", "បុព្វបទអាចមានតែអក្សរ លេខ _ . - (អតិបរមា 24)។"]);
    const fmt = o.choice("format", FORMATS, "base62");
    const lines: string[] = [];
    let bits = 0;
    for (let i = 0; i < o.int("count", 1, 1, 50); i++) {
      const t = tokenString(fmt, o.int("bytes", 32, 16, 64));
      bits = t.bits;
      const key = `${prefix}${t.value}`;
      lines.push(
        `key:       ${key}\nlookup id: ${t.value.slice(0, 8)} (store next to the hash for O(1) lookup)\nstore:     sha256=${sha256Hex(key)}`,
      );
    }
    return out(
      report([
        ["API keys", lines.join("\n\n")],
        ["Entropy", `${bits} bits of randomness per key`],
        [
          "Guidance",
          bullets([
            "Show the key once; keep only the hash and a short lookup id.",
            "A fast SHA-256 is fine for high-entropy keys; never use it for user-chosen passwords.",
            "Support rotation: allow two active keys per client and an expiry date.",
            "A recognisable prefix lets secret scanners find leaked keys.",
          ]),
        ],
      ]),
      "api-keys.txt",
      "text/plain",
      { entropyBits: bits },
    );
  }),
});

const PLACEMENTS = ["header", "query", "cookie"] as const;
function keyedSpec(
  name: string,
  value: string,
  place: (typeof PLACEMENTS)[number],
  url: string,
  method: string,
): { spec: RequestSpec; warns: string[] } {
  const warns: string[] = [];
  if (!/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(name))
    fail("INVALID_INPUT", ["The key name is not a valid HTTP token.", "ឈ្មោះ key មិនមែនជា HTTP token ត្រឹមត្រូវទេ។"]);
  const spec: RequestSpec = { method: method.toUpperCase(), url, headers: [], body: { kind: "none" }, opts: {}, warnings: [] };
  if (place === "header") spec.headers.push({ name, value });
  else if (place === "cookie") {
    spec.opts.cookie = `${name}=${encodeURIComponent(value)}`;
    warns.push("Cookie placement makes the API key subject to CSRF; use SameSite and a CSRF defence.");
  } else {
    const u = new URL(url);
    u.searchParams.set(name, value);
    spec.url = u.toString();
    warns.push("Query placement leaks the key into server logs, browser history and Referer headers: prefer a header.");
  }
  if (url.startsWith("http://")) warns.push("Plain HTTP: the key is visible on the network.");
  return { spec, warns };
}
const apiKeyHeaderBuilder = sens({
  nameKh: "កម្មវិធីបង្កើត API Key Header",
  desc: [
    "Places an API key in a header, a query parameter or a cookie and prints the request as cURL, raw HTTP and fetch.",
    "ដាក់ API key ក្នុង header, query parameter ឬ cookie ហើយបង្ហាញសំណើជា cURL, raw HTTP និង fetch ។",
  ],
  use: [
    "Use it to see exactly how a key is sent in each placement and which placement is the safest.",
    "ប្រើដើម្បីមើលថា key ត្រូវបានផ្ញើយ៉ាងដូចម្តេចក្នុងការដាក់នីមួយៗ និងការដាក់ណាមានសុវត្ថិភាពបំផុត។",
  ],
  kind: "builder",
  options: [
    T("keyName", "X-API-Key", "Header, query or cookie name.", "ឈ្មោះ header, query ឬ cookie។"),
    P("keyValue", "", "The API key value (test value; never stored).", "តម្លៃ API key (តម្លៃសាកល្បង មិនរក្សាទុកទេ)។"),
    S("placement", PLACEMENTS, "header", "Where the key travels.", "កន្លែងដែល key ធ្វើដំណើរ។"),
    T("url", "https://api.example.com/v1/items", "Target URL.", "URL គោលដៅ។"),
    T("method", "GET", "HTTP method.", "វិធីសាស្ត្រ HTTP។"),
    S("output", ["all", "curl", "http", "fetch"], "all", "Which rendering to print.", "ទម្រង់ដែលត្រូវបង្ហាញ។"),
    REDACT,
  ],
  samples: [
    { options: { keyValue: "k_test_123456", placement: "header" } },
    {
      options: {
        keyName: "api_key",
        keyValue: "k_test_987654",
        placement: "query",
        url: "https://api.example.com/v1/items?limit=5",
        redact: true,
      },
    },
  ],
  limits: [
    "The key is placed as given; no server is contacted. Headers are the recommended placement.",
    "key ត្រូវបានដាក់ដូចដែលផ្តល់ មិនទាក់ទងម៉ាស៊ីនមេទេ។ ណែនាំឱ្យដាក់ក្នុង header ។",
  ],
  related: ["api-key-generator", "api-key-authentication-tester", "bearer-token-header-builder"],
  run: fromForm((o) => {
    const { spec, warns } = keyedSpec(
      o.str("keyName", "X-API-Key") ?? "",
      need(o.str("keyValue", "") ?? "", "keyValue"),
      o.choice("placement", PLACEMENTS, "header"),
      o.str("url", "https://api.example.com/") ?? "",
      o.str("method", "GET") ?? "GET",
    );
    new URL(spec.url);
    const v = renderRequest(spec, o.bool("redact", false));
    const w = o.choice("output", ["all", "curl", "http", "fetch"] as const, "all");
    return out(
      report([
        (w === "all" || w === "curl") && ["cURL", v.curl],
        (w === "all" || w === "http") && ["HTTP request", v.http],
        (w === "all" || w === "fetch") && ["JavaScript fetch", v.fetch],
        warns.length ? ["Warnings", bullets(warns)] : null,
      ]),
      "api-key-request.txt",
    );
  }),
});

const apiKeyTester = sens({
  nameKh: "កម្មវិធីសាកល្បង API Key Authentication",
  desc: [
    "Sends one request with the key and, optionally, one without it, and tells you whether the API really enforces the key.",
    "ផ្ញើសំណើមួយដែលមាន key និងមួយទៀតដែលគ្មាន key (ជាជម្រើស) ហើយប្រាប់ថា API ពិតជាតម្រូវ key ឬអត់។",
  ],
  use: [
    "Use it to verify that a protected endpoint rejects a missing or wrong key (401/403) and accepts the right one.",
    "ប្រើដើម្បីផ្ទៀងផ្ទាត់ថា endpoint ការពារបដិសេធ key ដែលបាត់ ឬខុស (401/403) ហើយទទួល key ត្រឹមត្រូវ។",
  ],
  kind: "network",
  options: [
    T("url", "https://api.example.com/v1/me", "Endpoint to test.", "endpoint ដែលត្រូវសាកល្បង។"),
    T("keyName", "X-API-Key", "Header, query or cookie name.", "ឈ្មោះ header, query ឬ cookie។"),
    P("keyValue", "", "The API key (never stored).", "API key (មិនរក្សាទុកទេ)។"),
    S(
      "placement",
      ["header", "query"],
      "header",
      "Where the key travels (cookies cannot be set by fetch).",
      "កន្លែងដែល key ធ្វើដំណើរ (fetch មិនអាចកំណត់ cookie ទេ)។",
    ),
    T("method", "GET", "HTTP method.", "វិធីសាស្ត្រ HTTP។"),
    B("compareWithout", true, "Also send a request without the key to check enforcement.", "ផ្ញើសំណើដោយគ្មាន key ផងដែរ ដើម្បីពិនិត្យការតម្រូវ។"),
    ...NET_OPTS,
  ],
  samples: [
    { options: { keyValue: "test_key_1", dryRun: true } },
    {
      options: {
        url: "https://api.example.com/v2/items?page=1",
        keyName: "api_key",
        keyValue: "test_key_2",
        placement: "query",
        method: "GET",
        compareWithout: false,
        dryRun: true,
      },
    },
  ],
  limits: [
    "The browser sends the request itself: the API must allow CORS and a public HTTPS target works best. Redirect and cookie behaviour is the browser's.",
    "កម្មវិធីរុករកផ្ញើសំណើដោយខ្លួនឯង៖ API ត្រូវអនុញ្ញាត CORS ។ ការបញ្ជូនបន្ត និង cookie ជាឥរិយាបថរបស់កម្មវិធីរុករក។",
  ],
  related: ["api-key-header-builder", "api-key-generator", "jwt-authentication-tester"],
  run: fromForm(async (o) => {
    const place = o.choice("placement", ["header", "query"] as const, "header");
    const url = o.str("url", "") ?? "";
    const method = o.str("method", "GET") ?? "GET";
    const withKey = keyedSpec(o.str("keyName", "X-API-Key") ?? "", need(o.str("keyValue", "") ?? "", "keyValue"), place, url, method);
    const steps = [{ label: "With key", spec: withKey.spec }];
    if (o.bool("compareWithout", true)) steps.push({ label: "Without key", spec: { ...withKey.spec, url, headers: [], opts: {} } });
    const r = await runNetwork(steps, o);
    const [a, b] = r.outcomes;
    let verdict = "";
    if (a && b && a.status !== undefined && b.status !== undefined) {
      verdict =
        a.status >= 200 && a.status < 300 && (b.status === 401 || b.status === 403)
          ? "PASS: the key is accepted and the keyless request is rejected."
          : a.status >= 200 && a.status < 300 && b.status >= 200 && b.status < 300
            ? "FAIL: the request succeeds WITHOUT a key; the endpoint does not enforce it."
            : a.status === 401 || a.status === 403
              ? "The key was rejected: check the value, the header name and the scope."
              : `Inconclusive: with key ${a.status}, without key ${b.status}.`;
    } else if (a?.status !== undefined) verdict = a.status === 401 || a.status === 403 ? "The key was rejected." : `Status ${a.status}.`;
    return out(verdict ? `${verdict}\n\n${r.text}` : r.text, "api-key-test.txt");
  }),
});

// ---------------------------------------------------------------- 8 JWT tester
const ALG_HMAC = { HS256: "sha256", HS384: "sha384", HS512: "sha512" } as const;
const jwtTester = sens({
  nameKh: "កម្មវិធីសាកល្បង JWT Authentication",
  desc: [
    "Decodes a JWT without trusting it, checks exp, nbf, iat, iss and aud, flags alg none and weak algorithms, verifies HS256/384/512 with a secret and can send it as a Bearer token.",
    "ឌិកូដ JWT ដោយមិនទុកចិត្ត ពិនិត្យ exp, nbf, iat, iss និង aud ចង្អុលបង្ហាញ alg none និងក្បួនខ្សោយ ផ្ទៀងផ្ទាត់ HS256/384/512 ជាមួយ secret និងអាចផ្ញើជា Bearer token ។",
  ],
  use: [
    "Use it to debug 401 responses: is the token expired, for the wrong audience or signed with the wrong secret?",
    "ប្រើដើម្បីដោះស្រាយ 401៖ តើ token ផុតកំណត់ សម្រាប់ audience ខុស ឬចុះហត្ថលេខាដោយ secret ខុស?",
  ],
  kind: "network",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: ["The JWT (a leading `Bearer ` is accepted).", "JWT (អាចមាន `Bearer ` នៅពីមុខ)។"],
    },
    P("secret", "", "HMAC secret to verify HS256/HS384/HS512 (never stored).", "HMAC secret សម្រាប់ផ្ទៀងផ្ទាត់ HS256/HS384/HS512 (មិនរក្សាទុកទេ)។"),
    T("issuer", "", "Expected iss claim (optional).", "iss ដែលរំពឹង (ជាជម្រើស)។"),
    T("audience", "", "Expected aud claim (optional).", "aud ដែលរំពឹង (ជាជម្រើស)។"),
    N("skewSec", 60, 0, 3600, "Allowed clock skew in seconds.", "ភាពខុសគ្នានៃនាឡិកាដែលអនុញ្ញាត គិតជាវិនាទី។"),
    T(
      "now",
      "",
      "Evaluate at this time (epoch seconds or ISO date); empty uses the clock.",
      "វាយតម្លៃនៅពេលនេះ (epoch វិនាទី ឬកាលបរិច្ឆេទ ISO) ទទេប្រើនាឡិកា។",
    ),
    T("url", "", "Optional: send the token as a Bearer header to this URL.", "ជាជម្រើស៖ ផ្ញើ token ជា Bearer header ទៅ URL នេះ។"),
    ...NET_OPTS,
  ],
  samples: [
    {
      input:
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
      options: { secret: "your-256-bit-secret", now: "1516239100", dryRun: true },
    },
    {
      input: "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJpc3MiOiJodHRwczovL2lkLmV4YW1wbGUuY29tIiwiYXVkIjoiYXBpIiwiZXhwIjoxNzAwMDAwMDAwfQ.",
      options: {
        issuer: "https://id.example.com",
        audience: "other-api",
        now: "1700000100",
        url: "https://api.example.com/v1/me",
        dryRun: true,
      },
    },
  ],
  limits: [
    "Only HMAC (HS*) signatures are verified here; RS*/ES*/EdDSA need the JWT tools. Claims are decoded but never trusted without verification.",
    "ផ្ទៀងផ្ទាត់តែហត្ថលេខា HMAC (HS*) ប៉ុណ្ណោះ។ RS*/ES*/EdDSA ត្រូវការឧបករណ៍ JWT ។ claim ត្រូវបានឌិកូដ តែមិនគួរទុកចិត្តដោយគ្មានការផ្ទៀងផ្ទាត់។",
  ],
  related: ["api-token-expiration-checker", "bearer-token-header-builder", "api-key-authentication-tester"],
  ui: { inputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const jwt = decodeJwt(text);
    const nowRaw = (o.str("now", "") ?? "").trim();
    const now = nowRaw ? (/^\d+(\.\d+)?$/.test(nowRaw) ? Number(nowRaw) : Date.parse(nowRaw) / 1000) : Math.floor(Date.now() / 1000);
    if (!Number.isFinite(now)) fail("BAD_TIME", ["`now` is not an epoch or a date.", "`now` មិនមែនជា epoch ឬកាលបរិច្ឆេទទេ។"]);
    const skew = o.int("skewSec", 60, 0, 3600);
    const alg = String(jwt.header.alg ?? "");
    const issues: string[] = [];
    const oks: string[] = [];
    if (/^none$/i.test(alg)) issues.push("alg is none: the token is unsigned. A server must never accept it as proof of identity.");
    else if (!(alg in ALG_HMAC) && !/^(RS|PS|ES)(256|384|512)$|^EdDSA$/.test(alg)) issues.push(`Unknown or unusual alg "${alg}".`);
    if (/^HS/.test(alg))
      issues.push(
        "HMAC token: anybody holding the secret can mint tokens; make sure the secret is long (32+ random bytes) and not shared with clients.",
      );
    if ("jku" in jwt.header || "x5u" in jwt.header || "jwk" in jwt.header)
      issues.push("The header carries jku/x5u/jwk: servers must not fetch or trust keys named by the token itself.");
    const num = (k: string): number | undefined => (typeof jwt.payload[k] === "number" ? (jwt.payload[k] as number) : undefined);
    const exp = num("exp");
    const nbf = num("nbf");
    const iat = num("iat");
    if (exp === undefined) issues.push("No exp claim: the token never expires.");
    else if (now > exp + skew) issues.push(`Expired ${humanDuration(now - exp)} ago (exp ${isoOf(exp)}).`);
    else oks.push(`Not expired: ${exp >= now ? humanDuration(exp - now) + " left" : "inside the clock-skew window"} (exp ${isoOf(exp)}).`);
    if (nbf !== undefined)
      (now + skew < nbf ? issues : oks).push(
        now + skew < nbf ? `Not valid yet: nbf is ${humanDuration(nbf - now)} in the future.` : `nbf ${isoOf(nbf)} has passed.`,
      );
    if (iat !== undefined)
      (iat > now + skew ? issues : oks).push(
        iat > now + skew
          ? `iat is ${humanDuration(iat - now)} in the future (clock skew or forged).`
          : `Issued ${humanDuration(now - iat)} ago.`,
      );
    if (exp !== undefined && iat !== undefined && exp - iat > 86400 * 30)
      issues.push(`Very long lifetime (${humanDuration(exp - iat)}); prefer short-lived access tokens.`);
    const iss = o.str("issuer", "") ?? "";
    if (iss)
      (jwt.payload.iss === iss ? oks : issues).push(
        jwt.payload.iss === iss
          ? "iss matches."
          : `iss mismatch: token has ${JSON.stringify(jwt.payload.iss ?? null)}, expected ${JSON.stringify(iss)}.`,
      );
    const aud = o.str("audience", "") ?? "";
    if (aud) {
      const list = Array.isArray(jwt.payload.aud) ? jwt.payload.aud : jwt.payload.aud === undefined ? [] : [jwt.payload.aud];
      (list.includes(aud) ? oks : issues).push(
        list.includes(aud)
          ? "aud matches."
          : `aud mismatch: token has ${JSON.stringify(jwt.payload.aud ?? null)}, expected ${JSON.stringify(aud)}.`,
      );
    }
    const secret = o.str("secret", "") ?? "";
    let sig = "Signature not verified (no secret supplied or the algorithm is asymmetric).";
    if (secret && alg in ALG_HMAC) {
      const expect = hmacBytes(ALG_HMAC[alg as keyof typeof ALG_HMAC], utf8(secret), utf8(jwt.signingInput));
      const good = ctEqual(expect, jwt.signature);
      sig = good ? `Signature VALID (${alg}).` : `Signature INVALID for ${alg} with this secret.`;
      (good ? oks : issues).push(sig);
      if (good && secret.length < 32) issues.push("The secret is shorter than 32 characters: brute-forceable.");
    } else if (secret) sig = `A secret was supplied but alg ${alg} is not HMAC; nothing was verified.`;
    const parts: Section[] = [
      ["Header", JSON.stringify(jwt.header, null, 2)],
      ["Payload", JSON.stringify(jwt.payload, null, 2)],
      ["Signature", sig],
      ["Passed", oks.length ? bullets(oks) : "none"],
      ["Problems", issues.length ? bullets(issues) : "none"],
    ];
    const url = (o.str("url", "") ?? "").trim();
    if (url) {
      const spec: RequestSpec = {
        method: "GET",
        url,
        headers: [],
        body: { kind: "none" },
        auth: { type: "bearer", token: text.trim().replace(/^Bearer\s+/i, "") },
        opts: {},
        warnings: [],
      };
      const net = await runNetwork([{ label: "Authenticated request", spec }], o);
      parts.push(["Network test", net.text]);
    }
    return out(report(parts), "jwt-test.txt", "text/plain", { problems: issues.length });
  }),
});

// ---------------------------------------------------------------- 9 OAuth 1.0a
export interface OAuth1In {
  method: string;
  url: string;
  consumerKey: string;
  consumerSecret: string;
  token: string;
  tokenSecret: string;
  signatureMethod: "HMAC-SHA1" | "HMAC-SHA256" | "PLAINTEXT";
  nonce: string;
  timestamp: string;
  params: [string, string][];
  realm: string;
  callback?: string;
  verifier?: string;
}
/** RFC 5849 section 3.4.1: signature base string and the OAuth parameters used. */
export function oauth1Base(i: OAuth1In): { base: string; normalizedUrl: string; oauth: [string, string][]; paramString: string } {
  if (!URL.canParse(i.url))
    fail("BAD_URL", ["Enter a full URL such as https://api.example.com/path.", "សូមបញ្ចូល URL ពេញ ដូចជា https://api.example.com/path។"]);
  const u = new URL(i.url);
  if (u.protocol !== "http:" && u.protocol !== "https:")
    fail("BAD_URL", ["Only http and https URLs can be signed.", "អាចចុះហត្ថលេខាបានតែ URL http និង https ប៉ុណ្ណោះ។"]);
  const port =
    u.port && !((u.protocol === "http:" && u.port === "80") || (u.protocol === "https:" && u.port === "443")) ? `:${u.port}` : "";
  const normalizedUrl = `${u.protocol}//${u.hostname.toLowerCase()}${port}${u.pathname || "/"}`;
  const oauth: [string, string][] = [
    ["oauth_consumer_key", i.consumerKey],
    ["oauth_nonce", i.nonce],
    ["oauth_signature_method", i.signatureMethod],
    ["oauth_timestamp", i.timestamp],
  ];
  if (i.token) oauth.push(["oauth_token", i.token]);
  oauth.push(["oauth_version", "1.0"]);
  if (i.callback) oauth.push(["oauth_callback", i.callback]);
  if (i.verifier) oauth.push(["oauth_verifier", i.verifier]);
  const all: [string, string][] = [...[...u.searchParams.entries()], ...i.params, ...oauth];
  const enc = all
    .map(([k, v]) => [rfc3986(k), rfc3986(v)] as [string, string])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  const paramString = enc.map(([k, v]) => `${k}=${v}`).join("&");
  return { base: `${i.method.toUpperCase()}&${rfc3986(normalizedUrl)}&${rfc3986(paramString)}`, normalizedUrl, oauth, paramString };
}
export function oauth1Sign(i: OAuth1In): { base: string; key: string; signature: string; header: string } {
  const { base, oauth } = oauth1Base(i);
  const key = `${rfc3986(i.consumerSecret)}&${rfc3986(i.tokenSecret)}`;
  const signature =
    i.signatureMethod === "PLAINTEXT" ? key : b64(hmacBytes(i.signatureMethod === "HMAC-SHA1" ? "sha1" : "sha256", utf8(key), utf8(base)));
  const fields: [string, string][] = [
    ...(i.realm ? ([["realm", i.realm]] as [string, string][]) : []),
    ...[...oauth, ["oauth_signature", signature] as [string, string]].sort((a, b) => (a[0] < b[0] ? -1 : 1)),
  ];
  return {
    base,
    key,
    signature,
    header:
      "OAuth " +
      fields.map(([k, v]) => `${k === "realm" ? k : rfc3986(k)}="${k === "realm" ? v.replace(/["\\]/g, "") : rfc3986(v)}"`).join(", "),
  };
}
const oauth1Signer = sens({
  nameKh: "កម្មវិធីចុះហត្ថលេខា OAuth 1.0 Request",
  desc: [
    "Signs a request with OAuth 1.0a (RFC 5849): normalised parameters, signature base string, HMAC-SHA1/SHA256 or PLAINTEXT signature and the Authorization header.",
    "ចុះហត្ថលេខាលើសំណើដោយ OAuth 1.0a (RFC 5849)៖ ប៉ារ៉ាម៉ែត្រធម្មតា signature base string ហត្ថលេខា HMAC-SHA1/SHA256 ឬ PLAINTEXT និង header Authorization ។",
  ],
  use: [
    "Use it to debug an OAuth 1.0 signature mismatch by comparing the base string with the one your server or SDK builds.",
    "ប្រើដើម្បីដោះស្រាយការមិនត្រូវគ្នានៃហត្ថលេខា OAuth 1.0 ដោយប្រៀបធៀប base string ជាមួយអ្វីដែលម៉ាស៊ីនមេ ឬ SDK បង្កើត។",
  ],
  kind: "builder",
  options: [
    T("method", "POST", "HTTP method.", "វិធីសាស្ត្រ HTTP។"),
    T(
      "url",
      "https://api.twitter.com/1.1/statuses/update.json?include_entities=true",
      "Request URL (query parameters are signed too).",
      "URL នៃសំណើ (query parameter ក៏ត្រូវចុះហត្ថលេខាដែរ)។",
    ),
    A(
      "params",
      "",
      "Form body parameters, one `name=value` per line (only for application/x-www-form-urlencoded bodies).",
      "form body parameter មួយបន្ទាត់ `ឈ្មោះ=តម្លៃ` (សម្រាប់តែ application/x-www-form-urlencoded)។",
    ),
    T("consumerKey", "", "oauth_consumer_key.", "oauth_consumer_key ។"),
    P("consumerSecret", "", "Consumer secret (never stored).", "Consumer secret (មិនរក្សាទុកទេ)។"),
    T("token", "", "oauth_token (empty for the request-token step).", "oauth_token (ទទេសម្រាប់ជំហាន request-token)។"),
    P("tokenSecret", "", "Token secret (never stored).", "Token secret (មិនរក្សាទុកទេ)។"),
    S("signatureMethod", ["HMAC-SHA1", "HMAC-SHA256", "PLAINTEXT"], "HMAC-SHA1", "oauth_signature_method.", "oauth_signature_method ។"),
    T("nonce", "", "oauth_nonce; empty generates a random one.", "oauth_nonce ទទេនឹងបង្កើតចៃដន្យ។"),
    T("timestamp", "", "oauth_timestamp in epoch seconds; empty uses now.", "oauth_timestamp ជា epoch វិនាទី ទទេប្រើពេលបច្ចុប្បន្ន។"),
    T("realm", "", "Optional realm (not part of the signature).", "realm ជាជម្រើស (មិនរាប់ក្នុងហត្ថលេខា)។"),
  ],
  samples: [
    {
      options: {
        consumerKey: "xvz1evFS4wEEPTGEFPHBog",
        consumerSecret: "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw",
        token: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb",
        tokenSecret: "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE",
        nonce: "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg",
        timestamp: "1318622958",
        params: "status=Hello Ladies + Gentlemen, a signed OAuth request!",
      },
    },
    {
      options: {
        method: "GET",
        url: "https://photos.example.net/photos?file=vacation.jpg&size=original",
        consumerKey: "dpf43f3p2l4k3l03",
        consumerSecret: "kd94hf93k423kf44",
        token: "nnch734d00sl2jdk",
        tokenSecret: "pfkkdhi9sl3r4s00",
        nonce: "kllo9940pd9333jh",
        timestamp: "1191242096",
        signatureMethod: "HMAC-SHA1",
        realm: "Photos",
      },
    },
  ],
  limits: [
    "Supports form-encoded bodies and query parameters; JSON and multipart bodies are not part of an OAuth 1.0 signature. RSA-SHA1 is not offered.",
    "គាំទ្រ form body និង query parameter ។ JSON និង multipart មិនរួមក្នុងហត្ថលេខា OAuth 1.0 ទេ។ មិនមាន RSA-SHA1 ទេ។",
  ],
  related: ["hmac-api-request-signer", "oauth2-request-builder", "aws-signature-version-4-request-signer"],
  run: fromForm((o) => {
    const method = (o.str("method", "GET") ?? "GET").toUpperCase();
    const sm = o.choice("signatureMethod", ["HMAC-SHA1", "HMAC-SHA256", "PLAINTEXT"] as const, "HMAC-SHA1");
    const params = (o.str("params", "") ?? "")
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .map((l) => {
        const i = l.indexOf("=");
        return (i < 0 ? [l, ""] : [l.slice(0, i), l.slice(i + 1)]) as [string, string];
      });
    const r = oauth1Sign({
      method,
      url: o.str("url", "") ?? "",
      consumerKey: need(o.str("consumerKey", "") ?? "", "consumerKey"),
      consumerSecret: o.str("consumerSecret", "") ?? "",
      token: o.str("token", "") ?? "",
      tokenSecret: o.str("tokenSecret", "") ?? "",
      signatureMethod: sm,
      nonce: o.str("nonce", "") || randomFrom(BASE62, 32),
      timestamp: o.str("timestamp", "") || String(Math.floor(Date.now() / 1000)),
      params,
      realm: o.str("realm", "") ?? "",
    });
    const warns =
      sm === "PLAINTEXT"
        ? ["PLAINTEXT sends the secrets in the signature: use it only over HTTPS."]
        : sm === "HMAC-SHA1"
          ? ["HMAC-SHA1 is what most OAuth 1.0 services still require; prefer HMAC-SHA256 where supported."]
          : [];
    return out(
      report([
        ["Signature base string", r.base],
        ["Signing key", "<percent-encoded consumer secret>&<percent-encoded token secret> (not printed)"],
        ["oauth_signature", r.signature],
        ["Authorization header", `Authorization: ${r.header}`],
        warns.length ? ["Notes", bullets(warns)] : null,
      ]),
      "oauth1-signature.txt",
      "text/plain",
      { signature: r.signature },
    );
  }),
});

export const AUTH_TOOLS: ApiToolMap = {
  "basic-authentication-generator": basicGenerator,
  "basic-authentication-decoder": basicDecoder,
  "bearer-token-generator": bearerGenerator,
  "bearer-token-header-builder": bearerHeaderBuilder,
  "api-key-generator": apiKeyGenerator,
  "api-key-header-builder": apiKeyHeaderBuilder,
  "api-key-authentication-tester": apiKeyTester,
  "jwt-authentication-tester": jwtTester,
  "oauth1-request-signer": oauth1Signer,
  ...AUTH_TOOLS_2,
};
