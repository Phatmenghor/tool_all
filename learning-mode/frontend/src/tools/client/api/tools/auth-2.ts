/* API Tools: authentication and authorization, part 2 (OAuth 2.0 / OIDC builders, request signers, Digest, mTLS, flow simulator, authorization config, token expiry). */
import { defineTool, fail, fromBoth, fromForm, out, type ApiTool, type ApiToolMap } from "../core/spec";
import { parseHttpUrl, shq } from "../core/request";
import {
  A,
  B,
  GRANTS,
  N,
  P,
  REDACT,
  S,
  T,
  TOKEN_OPTS,
  UNRESERVED,
  b64,
  b64url,
  bullets,
  buildTokenRequest,
  decodeJwt,
  formBody,
  hashBytes,
  humanDuration,
  isoOf,
  need,
  prng,
  randomBytes,
  randomFrom,
  renderRequest,
  report,
  tokenOptsFrom,
  tokenReport,
  utf8,
  utf8 as enc,
  hmacBytes,
  ctEqual,
  toHex,
  type Grant,
  type Section,
} from "../core/authlib";
import {
  CANON_PRESETS,
  ENCODINGS,
  HMAC_ALGS,
  digestResponse,
  hmacSign,
  msgSigBase,
  parseChallenge,
  renderCanonical,
  sigv4,
  type HmacAlg,
  type SigEnc,
} from "../core/signing";

const sens = (t: Omit<ApiTool, "sensitive">): ApiTool => defineTool({ ...t, sensitive: true });
void enc;
void hmacBytes;
void ctEqual;
void b64;

// ---------------------------------------------------------------- shared OAuth pieces
export const pkceChallenge = (verifier: string): string => b64url(hashBytes("sha256", utf8(verifier)));
function checkVerifier(v: string): void {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(v))
    fail("BAD_VERIFIER", [
      "A PKCE code_verifier is 43-128 characters from A-Z a-z 0-9 - . _ ~ (RFC 7636).",
      "PKCE code_verifier មាន 43-128 តួអក្សរពី A-Z a-z 0-9 - . _ ~ (RFC 7636)។",
    ]);
}

const OAUTH2_OPTS = [
  S(
    "grantType",
    GRANTS,
    "authorization_code",
    "OAuth 2.0 grant type to build a token request for.",
    "ប្រភេទ grant OAuth 2.0 ដែលត្រូវបង្កើតសំណើ token ។",
  ),
  ...TOKEN_OPTS.slice(0, 3),
  TOKEN_OPTS[3],
  TOKEN_OPTS[4],
  T("code", "", "Authorization code (authorization_code grant).", "authorization code (grant authorization_code)។"),
  T("redirectUri", "", "redirect_uri used in the authorization request.", "redirect_uri ដែលប្រើក្នុងសំណើ authorization ។"),
  P("codeVerifier", "", "PKCE code_verifier (never stored).", "PKCE code_verifier (មិនរក្សាទុកទេ)។"),
  P("refreshToken", "", "Refresh token (refresh_token grant).", "refresh token (grant refresh_token)។"),
  T("username", "", "Resource owner user name (password grant).", "ឈ្មោះអ្នកប្រើម្ចាស់ធនធាន (grant password)។"),
  P("password", "", "Resource owner password (password grant).", "ពាក្យសម្ងាត់ម្ចាស់ធនធាន (grant password)។"),
  P("assertion", "", "Signed JWT assertion (jwt-bearer grant).", "JWT assertion ដែលបានចុះហត្ថលេខា (grant jwt-bearer)។"),
  T("deviceCode", "", "device_code (device grant).", "device_code (grant device)។"),
  P("subjectToken", "", "subject_token (token-exchange grant).", "subject_token (grant token-exchange)។"),
  T("audience", "", "Target audience (token-exchange grant).", "audience គោលដៅ (grant token-exchange)។"),
  TOKEN_OPTS[5],
  REDACT,
];
const oauth2Builder = sens({
  nameKh: "កម្មវិធីបង្កើត OAuth 2.0 Request",
  desc: [
    "Builds an RFC 6749 token request for any grant (code, client credentials, refresh, password, device, JWT bearer, token exchange) as cURL, raw HTTP and fetch.",
    "បង្កើតសំណើ token តាម RFC 6749 សម្រាប់គ្រប់ grant (code, client credentials, refresh, password, device, JWT bearer, token exchange) ជា cURL, raw HTTP និង fetch ។",
  ],
  use: [
    "Use it when you need the exact wire format of a token request for a grant and client-authentication method.",
    "ប្រើនៅពេលអ្នកត្រូវការទម្រង់ពិតនៃសំណើ token សម្រាប់ grant និងវិធីបញ្ជាក់ client ណាមួយ។",
  ],
  kind: "builder",
  options: OAUTH2_OPTS,
  samples: [
    {
      options: {
        grantType: "client_credentials",
        tokenUrl: "https://auth.example.com/oauth/token",
        clientId: "svc-reports",
        clientSecret: "s3cr3t-test",
        clientAuth: "basic",
        scope: "reports.read",
      },
    },
    {
      options: {
        grantType: "authorization_code",
        tokenUrl: "https://auth.example.com/oauth/token",
        clientId: "web-app",
        clientAuth: "none",
        code: "SplxlOBeZQQYbYS6WxSbIA",
        redirectUri: "https://app.example.com/cb",
        codeVerifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
        redact: true,
      },
    },
  ],
  limits: [
    "Builds the request only; it is not sent. private_key_jwt and mTLS client authentication are not generated.",
    "បង្កើតតែសំណើ មិនផ្ញើទេ។ មិនបង្កើត private_key_jwt និង mTLS client authentication ទេ។",
  ],
  related: [
    "oauth-access-token-request-builder",
    "oauth-refresh-token-request-builder",
    "oauth-client-credentials-request-builder",
    "oauth-authorization-url-generator",
  ],
  run: fromForm((o) => out(tokenReport(tokenOptsFrom(o, o.choice("grantType", GRANTS, "authorization_code")), o), "oauth2-request.txt")),
});

function grantTool(
  grant: Grant,
  nameKh: string,
  desc: ApiTool["desc"],
  use: ApiTool["use"],
  extra: ApiTool["options"],
  samples: ApiTool["samples"],
  related: string[],
): ApiTool {
  return sens({
    nameKh,
    desc,
    use,
    kind: "builder",
    options: [...TOKEN_OPTS.slice(0, 6), ...extra, TOKEN_OPTS[5], REDACT].filter((x, i, a) => a.findIndex((y) => y.name === x.name) === i),
    samples,
    limits: [
      "Builds the request only; it is not sent. Keep client secrets on a backend.",
      "បង្កើតតែសំណើ មិនផ្ញើទេ។ រក្សា client secret នៅ backend ។",
    ],
    related,
    run: fromForm((o) => out(tokenReport(tokenOptsFrom(o, grant), o), `oauth-${grant}.txt`)),
  });
}
const accessTokenBuilder = grantTool(
  "authorization_code",
  "កម្មវិធីបង្កើត OAuth Access Token Request",
  [
    "Builds the authorization-code token request (code, redirect_uri and PKCE code_verifier) with the chosen client authentication.",
    "បង្កើតសំណើ token ដោយ authorization code (code, redirect_uri និង PKCE code_verifier) ជាមួយការបញ្ជាក់ client ដែលបានជ្រើស។",
  ],
  [
    "Use it to exchange the code your redirect URI received for tokens, or to debug an invalid_grant error.",
    "ប្រើដើម្បីប្តូរ code ដែល redirect URI ទទួលបានទៅជា token ឬដោះស្រាយកំហុស invalid_grant ។",
  ],
  [
    T("code", "", "Authorization code returned to the redirect URI.", "authorization code ដែលត្រឡប់ទៅ redirect URI ។"),
    T("redirectUri", "", "The same redirect_uri as in the authorization request.", "redirect_uri ដូចក្នុងសំណើ authorization ។"),
    P("codeVerifier", "", "PKCE code_verifier (never stored).", "PKCE code_verifier (មិនរក្សាទុកទេ)។"),
  ],
  [
    {
      options: {
        tokenUrl: "https://auth.example.com/oauth/token",
        clientId: "spa-client",
        clientAuth: "none",
        code: "SplxlOBeZQQYbYS6WxSbIA",
        redirectUri: "https://app.example.com/cb",
        codeVerifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
      },
    },
    {
      options: {
        tokenUrl: "https://auth.example.com/oauth/token",
        clientId: "web",
        clientSecret: "test-secret",
        clientAuth: "post",
        code: "abc123",
        redirectUri: "https://app.example.com/cb",
        output: "curl",
        redact: true,
      },
    },
  ],
  ["oauth-pkce-generator", "oauth-authorization-url-generator", "oauth2-request-builder"],
);
const refreshBuilder = grantTool(
  "refresh_token",
  "កម្មវិធីបង្កើត OAuth Refresh Token Request",
  [
    "Builds the refresh_token grant request that swaps a refresh token for a new access token, optionally narrowing the scope.",
    "បង្កើតសំណើ grant refresh_token ដែលប្តូរ refresh token ទៅ access token ថ្មី ហើយអាចកំណត់ scope តូចជាងមុន។",
  ],
  [
    "Use it to test token renewal and refresh-token rotation without writing code.",
    "ប្រើដើម្បីសាកល្បងការបន្ត token និង refresh-token rotation ដោយមិនសរសេរកូដ។",
  ],
  [P("refreshToken", "", "The refresh token (never stored).", "refresh token (មិនរក្សាទុកទេ)។")],
  [
    { options: { tokenUrl: "https://auth.example.com/oauth/token", clientId: "mobile", clientAuth: "none", refreshToken: "8xLOxBtZp8" } },
    {
      options: {
        tokenUrl: "https://auth.example.com/oauth/token",
        clientId: "web",
        clientSecret: "test-secret",
        clientAuth: "basic",
        refreshToken: "tGzv3JOkF0XG5Qx2TlKWIA",
        scope: "profile email",
        redact: true,
      },
    },
  ],
  ["oauth-access-token-request-builder", "api-token-expiration-checker", "oauth2-request-builder"],
);
const clientCredsBuilder = grantTool(
  "client_credentials",
  "កម្មវិធីបង្កើត OAuth Client Credentials Request",
  [
    "Builds the machine-to-machine client_credentials request with HTTP Basic or body client authentication.",
    "បង្កើតសំណើ client_credentials សម្រាប់ម៉ាស៊ីនទៅម៉ាស៊ីន ជាមួយ Basic ឬ body client authentication ។",
  ],
  [
    "Use it for service accounts and back-end jobs that call an API without a user.",
    "ប្រើសម្រាប់ service account និងការងារ back-end ដែលហៅ API ដោយគ្មានអ្នកប្រើ។",
  ],
  [],
  [
    {
      options: {
        tokenUrl: "https://auth.example.com/oauth/token",
        clientId: "svc-billing",
        clientSecret: "test-secret",
        clientAuth: "basic",
        scope: "invoices.read invoices.write",
      },
    },
    {
      options: {
        tokenUrl: "https://auth.example.com/oauth/token",
        clientId: "svc-sync",
        clientSecret: "test-secret",
        clientAuth: "post",
        output: "http",
        redact: true,
      },
    },
  ],
  ["oauth2-request-builder", "oauth-scope-builder", "api-token-expiration-checker"],
);

// ---------------------------------------------------------------- authorization URL
interface AuthUrlIn {
  endpoint: string;
  clientId: string;
  redirectUri: string;
  responseType: string;
  scope: string;
  state: string;
  pkce: boolean;
  verifier: string;
  extra: [string, string][];
}
function buildAuthUrl(i: AuthUrlIn): { url: string; state: string; verifier: string; challenge: string; warnings: string[] } {
  const u = parseHttpUrl(need(i.endpoint, "authEndpoint"));
  const warnings: string[] = [];
  const state = i.state || randomFrom(UNRESERVED, 32);
  const verifier = i.pkce ? i.verifier || randomFrom(UNRESERVED, 64) : "";
  if (verifier) checkVerifier(verifier);
  const challenge = verifier ? pkceChallenge(verifier) : "";
  const p: [string, string][] = [
    ["response_type", i.responseType],
    ["client_id", need(i.clientId, "clientId")],
  ];
  if (i.redirectUri) p.push(["redirect_uri", i.redirectUri]);
  else warnings.push("No redirect_uri: the server uses the registered one; always send it explicitly and register it exactly.");
  if (i.scope) p.push(["scope", i.scope]);
  p.push(["state", state]);
  if (challenge) p.push(["code_challenge", challenge], ["code_challenge_method", "S256"]);
  p.push(...i.extra);
  for (const [k] of u.searchParams)
    if (p.some(([x]) => x === k))
      fail("DUPLICATE_PARAM", ["The endpoint URL already contains `{k}`.", "URL endpoint មាន `{k}` រួចហើយ។"], { k });
  const sep = u.search ? "&" : "?";
  const url = `${u.origin}${u.pathname}${u.search}${sep}${formBody(p).replace(/\+/g, "%20")}${u.hash}`;
  if (/token/.test(i.responseType))
    warnings.push(
      "response_type containing `token` is the implicit flow: removed from OAuth 2.1 because tokens leak via the URL. Use `code` with PKCE.",
    );
  if (!i.pkce && i.responseType === "code") warnings.push("No PKCE: required for public clients and recommended for all (RFC 9700).");
  if (i.redirectUri.startsWith("http://") && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/.test(i.redirectUri))
    warnings.push("The redirect_uri is plain HTTP: only loopback addresses may use it.");
  if (/\*/.test(i.redirectUri)) warnings.push("Wildcards in redirect_uri enable open-redirect token theft: register exact URIs.");
  return { url, state, verifier, challenge, warnings };
}
const authUrlOptions = [
  T("authEndpoint", "https://auth.example.com/authorize", "The authorization endpoint URL.", "URL នៃ authorization endpoint ។"),
  T("clientId", "", "OAuth client identifier.", "លេខសម្គាល់ OAuth client ។"),
  T("redirectUri", "", "Registered redirect URI.", "redirect URI ដែលបានចុះឈ្មោះ។"),
  S(
    "responseType",
    ["code", "token", "id_token", "code id_token"],
    "code",
    "response_type (`token` is the deprecated implicit flow).",
    "response_type (`token` ជា implicit flow ដែលលែងប្រើ)។",
  ),
  T("scope", "", "Space-separated scopes.", "scope បំបែកដោយដកឃ្លា។"),
  T("state", "", "CSRF state; empty generates a random one.", "state ការពារ CSRF ទទេនឹងបង្កើតចៃដន្យ។"),
  B("pkce", true, "Add a PKCE S256 code_challenge.", "បន្ថែម PKCE S256 code_challenge ។"),
  P("codeVerifier", "", "Existing code_verifier (empty generates one).", "code_verifier ដែលមានរួច (ទទេនឹងបង្កើត)។"),
  A(
    "extra",
    "",
    "Extra parameters, one `name=value` per line (prompt, login_hint, audience ...).",
    "ប៉ារ៉ាម៉ែត្របន្ថែម មួយបន្ទាត់ `ឈ្មោះ=តម្លៃ` (prompt, login_hint, audience ...)។",
  ),
];
const extraPairs = (raw: string): [string, string][] =>
  raw
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => {
      const i = l.indexOf("=");
      if (i < 1)
        return fail("BAD_LINE", ["Extra parameter must look like name=value: {l}", "ប៉ារ៉ាម៉ែត្របន្ថែមត្រូវមានទម្រង់ ឈ្មោះ=តម្លៃ៖ {l}"], {
          l: l.slice(0, 50),
        });
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()] as [string, string];
    });
const authUrlTool = sens({
  nameKh: "កម្មវិធីបង្កើត OAuth Authorization URL",
  desc: [
    "Builds the /authorize redirect URL with correctly encoded parameters, a random state and an optional PKCE S256 challenge.",
    "បង្កើត URL ប្តូរទិសទៅ /authorize ជាមួយប៉ារ៉ាម៉ែត្រដែលបាន encode ត្រឹមត្រូវ state ចៃដន្យ និង PKCE S256 challenge ជាជម្រើស។",
  ],
  use: [
    "Use it to start the authorization code flow by hand and keep the state and verifier you must check later.",
    "ប្រើដើម្បីចាប់ផ្តើម authorization code flow ដោយដៃ ហើយរក្សា state និង verifier ដែលត្រូវផ្ទៀងផ្ទាត់ពេលក្រោយ។",
  ],
  kind: "builder",
  options: authUrlOptions,
  samples: [
    {
      options: {
        clientId: "web-app",
        redirectUri: "https://app.example.com/cb",
        scope: "openid profile email",
        state: "af0ifjsldkj",
        codeVerifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
      },
    },
    {
      options: {
        authEndpoint: "https://auth.example.com/oauth2/v2/authorize?tenant=acme",
        clientId: "native",
        redirectUri: "http://127.0.0.1:8080/cb",
        scope: "offline_access",
        pkce: false,
        extra: "prompt=consent\nlogin_hint=a@b.example",
      },
    },
  ],
  limits: [
    "Only builds the URL: opening it, receiving the redirect and checking `state` must happen in your application.",
    "គ្រាន់តែបង្កើត URL ៖ ការបើក ការទទួល redirect និងការពិនិត្យ `state` ត្រូវធ្វើក្នុងកម្មវិធីរបស់អ្នក។",
  ],
  related: ["oauth-pkce-generator", "oauth-access-token-request-builder", "openid-connect-request-builder", "oauth-scope-builder"],
  run: fromForm((o) => {
    const r = buildAuthUrl({
      endpoint: o.str("authEndpoint", "") ?? "",
      clientId: o.str("clientId", "") ?? "",
      redirectUri: o.str("redirectUri", "") ?? "",
      responseType: o.str("responseType", "code") ?? "code",
      scope: (o.str("scope", "") ?? "").trim(),
      state: o.str("state", "") ?? "",
      pkce: o.bool("pkce", true),
      verifier: o.str("codeVerifier", "") ?? "",
      extra: extraPairs(o.str("extra", "") ?? ""),
    });
    return out(
      report([
        ["Authorization URL", r.url],
        [
          "Keep for the callback",
          `state=${r.state}${r.verifier ? `\ncode_verifier=${r.verifier}\ncode_challenge=${r.challenge} (S256)` : ""}`,
        ],
        r.warnings.length ? ["Warnings", bullets(r.warnings)] : null,
      ]),
      "authorization-url.txt",
      "text/plain",
      { url: r.url },
    );
  }),
});

// ---------------------------------------------------------------- PKCE
const pkceTool = sens({
  nameKh: "កម្មវិធីបង្កើត OAuth PKCE",
  desc: [
    "Generates a PKCE code_verifier and its S256 (or plain) code_challenge per RFC 7636, or checks that a verifier matches a challenge.",
    "បង្កើត PKCE code_verifier និង code_challenge S256 (ឬ plain) តាម RFC 7636 ឬពិនិត្យថា verifier ត្រូវនឹង challenge ។",
  ],
  use: [
    "Use it to protect an authorization code flow, or to find out why the server answers invalid_grant on the verifier.",
    "ប្រើដើម្បីការពារ authorization code flow ឬរកមូលហេតុដែលម៉ាស៊ីនមេឆ្លើយ invalid_grant លើ verifier ។",
  ],
  kind: "generator",
  options: [
    N("length", 64, 43, 128, "Verifier length in characters (43-128).", "ប្រវែង verifier គិតជាតួអក្សរ (43-128)។"),
    S(
      "method",
      ["S256", "plain"],
      "S256",
      "code_challenge_method (plain is for legacy servers only).",
      "code_challenge_method (plain សម្រាប់ម៉ាស៊ីនមេចាស់ប៉ុណ្ណោះ)។",
    ),
    P("verifier", "", "Existing verifier to convert (empty generates a new one).", "verifier ដែលមានរួចត្រូវបំលែង (ទទេនឹងបង្កើតថ្មី)។"),
    T(
      "challenge",
      "",
      "A challenge to compare with the verifier (verification mode).",
      "challenge សម្រាប់ប្រៀបធៀបជាមួយ verifier (របៀបផ្ទៀងផ្ទាត់)។",
    ),
  ],
  samples: [{ options: { verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk" } }, { options: { length: 96, method: "S256" } }],
  limits: [
    "The verifier is generated by crypto.getRandomValues; keep it only until the token request is done.",
    "verifier ត្រូវបានបង្កើតដោយ crypto.getRandomValues ។ រក្សាវារហូតដល់សំណើ token ចប់។",
  ],
  related: ["oauth-authorization-url-generator", "oauth-access-token-request-builder", "api-authentication-flow-simulator"],
  run: fromForm((o) => {
    const method = o.choice("method", ["S256", "plain"] as const, "S256");
    const verifier = o.str("verifier", "") || randomFrom(UNRESERVED, o.int("length", 64, 43, 128));
    checkVerifier(verifier);
    const challenge = method === "S256" ? pkceChallenge(verifier) : verifier;
    const given = (o.str("challenge", "") ?? "").trim();
    const parts: (Section | null)[] = [
      ["code_verifier", verifier],
      ["code_challenge", challenge],
      ["Authorization request parameters", `code_challenge=${challenge}&code_challenge_method=${method}`],
      ["Token request parameter", `code_verifier=${verifier}`],
    ];
    if (given)
      parts.push([
        "Verification",
        given === challenge
          ? "MATCH: the challenge belongs to this verifier."
          : "MISMATCH: the challenge does not belong to this verifier.",
      ]);
    if (method === "plain") parts.push(["Warning", "plain exposes the verifier in the authorization request; use S256."]);
    return out(report(parts), "pkce.txt", "text/plain", { challenge });
  }),
});

// ---------------------------------------------------------------- scope builder
const SCOPE_PRESETS: Record<string, string[]> = {
  none: [],
  openid: ["openid", "profile", "email"],
  google: ["openid", "email", "profile"],
  github: ["read:user", "user:email"],
  microsoft: ["openid", "profile", "offline_access", "User.Read"],
};
const scopeTool = sens({
  nameKh: "កម្មវិធីបង្កើត OAuth Scope",
  desc: [
    "Normalises a list of OAuth scopes: validates the RFC 6749 scope-token syntax, removes duplicates, sorts and flags over-broad scopes.",
    "ធ្វើឱ្យបញ្ជី OAuth scope មានលំនាំតែមួយ៖ ផ្ទៀងផ្ទាត់វាក្យសម្ព័ន្ធ scope-token តាម RFC 6749 លុបស្ទួន តម្រៀប និងចង្អុលបង្ហាញ scope ធំពេក។",
  ],
  use: [
    "Use it to prepare the `scope` parameter (space separated) and apply least privilege before requesting consent.",
    "ប្រើដើម្បីរៀបចំប៉ារ៉ាម៉ែត្រ `scope` (បំបែកដោយដកឃ្លា) និងអនុវត្តសិទ្ធិតិចបំផុតមុនសុំការយល់ព្រម។",
  ],
  kind: "builder",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: ["Scopes separated by spaces, commas or new lines.", "scope បំបែកដោយដកឃ្លា សញ្ញាក្បៀស ឬបន្ទាត់ថ្មី។"],
    },
    S("preset", Object.keys(SCOPE_PRESETS), "none", "Add the usual scopes of a provider.", "បន្ថែម scope ទូទៅរបស់អ្នកផ្តល់សេវា។"),
    B("sort", true, "Sort the scopes alphabetically.", "តម្រៀប scope តាមអក្ខរក្រម។"),
    S("format", ["space", "urlencoded", "json", "lines"], "space", "Output format.", "ទម្រង់លទ្ធផល។"),
  ],
  samples: [
    { input: "read:orders, write:orders\nread:orders", options: { preset: "openid" } },
    { input: "openid profile admin *", options: { format: "urlencoded", sort: false } },
  ],
  limits: [
    "Scope names are provider specific; the checks are generic syntax and risk heuristics.",
    "ឈ្មោះ scope ខុសគ្នាតាមអ្នកផ្តល់សេវា។ ការពិនិត្យជាវាក្យសម្ព័ន្ធទូទៅ និងការវាយតម្លៃហានិភ័យប៉ុណ្ណោះ។",
  ],
  related: ["oauth-authorization-url-generator", "api-authorization-configuration-generator", "openid-connect-request-builder"],
  run: fromBoth((text, o) => {
    const list = [...text.split(/[\s,]+/).filter(Boolean), ...SCOPE_PRESETS[o.str("preset", "none") ?? "none"]];
    const seen = new Set<string>();
    const dups: string[] = [];
    const uniq = list.filter((s) => (seen.has(s) ? (dups.push(s), false) : (seen.add(s), true)));
    const bad = uniq.filter((s) => !/^[\x21\x23-\x5b\x5d-\x7e]+$/.test(s));
    if (bad.length)
      fail(
        "BAD_SCOPE",
        [
          "Invalid scope token(s): {bad}. Scopes may not contain spaces, quotes or backslashes (RFC 6749 section 3.3).",
          "scope មិនត្រឹមត្រូវ៖ {bad}។ scope មិនអាចមានដកឃ្លា សញ្ញាសម្រង់ ឬ backslash (RFC 6749 ផ្នែក 3.3)។",
        ],
        { bad: bad.map((b) => JSON.stringify(b)).join(", ") },
      );
    if (uniq.length > 100) fail("TOO_MANY", ["At most 100 scopes.", "អតិបរមា 100 scope ។"]);
    if (o.bool("sort", true)) uniq.sort();
    const warns: string[] = [];
    for (const s of uniq) {
      if (/^(\*|all|admin|root|full[_-]?access|.*:\*|.*\.all)$/i.test(s))
        warns.push(`"${s}" is a broad scope: request only what the client needs.`);
      if (/^(repo|write:org|admin:.*)$/.test(s)) warns.push(`"${s}" grants wide write access.`);
    }
    if (uniq.includes("offline_access")) warns.push("offline_access yields a refresh token: store it securely and rotate it.");
    if ((uniq.includes("profile") || uniq.includes("email")) && !uniq.includes("openid"))
      warns.push("profile/email are OpenID Connect scopes: add `openid` to receive an id_token.");
    const f = o.choice("format", ["space", "urlencoded", "json", "lines"] as const, "space");
    const rendered =
      f === "space"
        ? uniq.join(" ")
        : f === "urlencoded"
          ? "scope=" + encodeURIComponent(uniq.join(" "))
          : f === "json"
            ? JSON.stringify(uniq)
            : uniq.join("\n");
    return out(
      report([
        ["Scope", rendered],
        ["Summary", `${uniq.length} unique scope(s)${dups.length ? `, removed duplicates: ${dups.join(", ")}` : ""}`],
        warns.length ? ["Warnings", bullets(warns)] : null,
      ]),
      "scopes.txt",
      "text/plain",
      { count: uniq.length },
    );
  }),
});

// ---------------------------------------------------------------- OpenID Connect
const oidcTool = sens({
  nameKh: "កម្មវិធីបង្កើត OpenID Connect Request",
  desc: [
    "Builds an OpenID Connect authentication request (openid scope, nonce, state, PKCE, prompt, max_age, id_token_hint) and the discovery document URL.",
    "បង្កើតសំណើ authentication របស់ OpenID Connect (openid scope, nonce, state, PKCE, prompt, max_age, id_token_hint) និង URL នៃ discovery document ។",
  ],
  use: [
    "Use it to start a login with an identity provider and to know which id_token claims to validate on return.",
    "ប្រើដើម្បីចាប់ផ្តើមការចូលជាមួយអ្នកផ្តល់អត្តសញ្ញាណ ហើយដឹងថា id_token claim ណាត្រូវផ្ទៀងផ្ទាត់ពេលត្រឡប់មកវិញ។",
  ],
  kind: "builder",
  options: [
    T(
      "issuer",
      "https://accounts.example.com",
      "Issuer URL (used to derive the discovery URL).",
      "URL របស់ issuer (ប្រើដើម្បីទាញ discovery URL)។",
    ),
    T(
      "authEndpoint",
      "",
      "authorization_endpoint from the discovery document (empty uses {issuer}/authorize).",
      "authorization_endpoint ពី discovery document (ទទេប្រើ {issuer}/authorize)។",
    ),
    T("clientId", "", "OAuth client identifier.", "លេខសម្គាល់ OAuth client ។"),
    T("redirectUri", "", "Registered redirect URI.", "redirect URI ដែលបានចុះឈ្មោះ។"),
    T("scope", "openid profile email", "Scopes (`openid` is added when missing).", "scope (`openid` ត្រូវបានបន្ថែមបើបាត់)។"),
    S("responseType", ["code", "id_token", "code id_token"], "code", "response_type.", "response_type ។"),
    T("nonce", "", "Nonce; empty generates a random one.", "nonce ទទេនឹងបង្កើតចៃដន្យ។"),
    T("state", "", "State; empty generates a random one.", "state ទទេនឹងបង្កើតចៃដន្យ។"),
    B("pkce", true, "Add PKCE S256.", "បន្ថែម PKCE S256 ។"),
    S("prompt", ["", "none", "login", "consent", "select_account"], "", "prompt parameter.", "ប៉ារ៉ាម៉ែត្រ prompt ។"),
    N("maxAge", 0, 0, 86400, "max_age in seconds (0 omits it).", "max_age គិតជាវិនាទី (0 មិនដាក់)។"),
    P("idTokenHint", "", "id_token_hint of a previous session (never stored).", "id_token_hint នៃ session មុន (មិនរក្សាទុកទេ)។"),
    T("loginHint", "", "login_hint (e-mail or user name).", "login_hint (អ៊ីមែល ឬឈ្មោះអ្នកប្រើ)។"),
  ],
  samples: [
    {
      options: {
        issuer: "https://accounts.example.com",
        clientId: "my-client",
        redirectUri: "https://app.example.com/cb",
        nonce: "n-0S6_WzA2Mj",
        state: "af0ifjsldkj",
        codeVerifier: "x",
        pkce: false,
      },
    },
    {
      options: {
        issuer: "https://login.example.org/realms/main/",
        authEndpoint: "https://login.example.org/realms/main/protocol/openid-connect/auth",
        clientId: "spa",
        redirectUri: "http://localhost:3000/cb",
        scope: "profile",
        prompt: "login",
        maxAge: 300,
        loginHint: "user@example.org",
      },
    },
  ],
  limits: [
    "Only builds the request. The id_token must be validated by your backend: signature (JWKS), iss, aud, exp, nonce.",
    "គ្រាន់តែបង្កើតសំណើ។ id_token ត្រូវផ្ទៀងផ្ទាត់ដោយ backend ៖ ហត្ថលេខា (JWKS) iss aud exp nonce ។",
  ],
  related: ["oauth-authorization-url-generator", "oauth-pkce-generator", "jwt-authentication-tester"],
  run: fromForm((o) => {
    const issuer = (o.str("issuer", "") ?? "").replace(/\/+$/, "");
    parseHttpUrl(need(issuer, "issuer"));
    const scopes = (o.str("scope", "") ?? "").split(/\s+/).filter(Boolean);
    if (!scopes.includes("openid")) scopes.unshift("openid");
    const nonce = o.str("nonce", "") || randomFrom(UNRESERVED, 24);
    const extra: [string, string][] = [["nonce", nonce]];
    const prompt = o.str("prompt", "") ?? "";
    if (prompt) extra.push(["prompt", prompt]);
    const maxAge = o.int("maxAge", 0, 0, 86400);
    if (maxAge) extra.push(["max_age", String(maxAge)]);
    for (const [k, n] of [
      ["id_token_hint", "idTokenHint"],
      ["login_hint", "loginHint"],
    ] as const)
      if (o.str(n, "")) extra.push([k, o.str(n, "") ?? ""]);
    const r = buildAuthUrl({
      endpoint: o.str("authEndpoint", "") || `${issuer}/authorize`,
      clientId: o.str("clientId", "") ?? "",
      redirectUri: o.str("redirectUri", "") ?? "",
      responseType: o.str("responseType", "code") ?? "code",
      scope: scopes.join(" "),
      state: o.str("state", "") ?? "",
      pkce: o.bool("pkce", true),
      verifier: "",
      extra,
    });
    const warns = [...r.warnings];
    if (prompt === "none") warns.push("prompt=none fails with login_required when there is no session: use it only for silent renewal.");
    if (/id_token/.test(o.str("responseType", "code") ?? ""))
      warns.push("An id_token in the front channel requires a nonce check; prefer the code flow.");
    return out(
      report([
        ["Discovery document", `${issuer}/.well-known/openid-configuration`],
        ["Authentication request", r.url],
        ["Keep for the callback", `state=${r.state}\nnonce=${nonce}${r.verifier ? `\ncode_verifier=${r.verifier}` : ""}`],
        [
          "Validate the id_token",
          bullets([
            "Signature against the provider JWKS (jwks_uri) with an allow-listed algorithm",
            `iss equals ${issuer}`,
            "aud contains your client_id",
            "exp is in the future, iat is plausible",
            "nonce equals the stored value",
            "at_hash/c_hash when present",
          ]),
        ],
        warns.length ? ["Warnings", bullets(warns)] : null,
      ]),
      "oidc-request.txt",
    );
  }),
});

// ---------------------------------------------------------------- HMAC API request signer
const parseTs = (raw: string): string => raw.trim() || String(Math.floor(Date.now() / 1000));
const hmacSigner = sens({
  nameKh: "កម្មវិធីចុះហត្ថលេខា HMAC API Request",
  desc: [
    "Signs an API request with HMAC over a canonical string you control (method, path, query, timestamp, nonce, body hash) and prints the signature headers.",
    "ចុះហត្ថលេខាសំណើ API ដោយ HMAC លើ canonical string ដែលអ្នកគ្រប់គ្រង (method, path, query, timestamp, nonce, body hash) ហើយបង្ហាញ header ហត្ថលេខា។",
  ],
  use: [
    "Use it to build or debug a custom HMAC authentication scheme (webhooks, partner APIs) and compare the canonical string byte for byte.",
    "ប្រើដើម្បីបង្កើត ឬដោះស្រាយ HMAC authentication ផ្ទាល់ខ្លួន (webhook, partner API) ហើយប្រៀបធៀប canonical string តាម byte។",
  ],
  kind: "builder",
  options: [
    T("method", "POST", "HTTP method.", "វិធីសាស្ត្រ HTTP។"),
    T(
      "url",
      "https://api.example.com/v1/payments?b=2&a=1",
      "Request URL (path and query are taken from it).",
      "URL នៃសំណើ (path និង query យកពីវា)។",
    ),
    A("body", "", "Request body exactly as it will be sent.", "ខ្លឹមសារសំណើដូចពេលផ្ញើ។"),
    S(
      "preset",
      Object.keys(CANON_PRESETS).concat("custom"),
      "method-path-query-timestamp-nonce-bodyhash",
      "Canonical string layout.",
      "ទម្រង់ canonical string ។",
    ),
    T(
      "template",
      "",
      "Custom template when preset is `custom`: placeholders {method} {path} {query} {timestamp} {nonce} {body} {bodyhash} {host} {keyid}, `\\n` is a new line.",
      "template ផ្ទាល់ខ្លួនពេល preset ជា `custom`៖ placeholder {method} {path} {query} {timestamp} {nonce} {body} {bodyhash} {host} {keyid}, `\\n` ជាបន្ទាត់ថ្មី។",
    ),
    P("secret", "", "Shared secret (never stored).", "សម្ងាត់ចែករំលែក (មិនរក្សាទុកទេ)។"),
    T("keyId", "", "Key identifier sent with the signature.", "សម្គាល់ key ដែលផ្ញើជាមួយហត្ថលេខា។"),
    T("timestamp", "", "Timestamp (epoch seconds); empty uses now.", "timestamp (epoch វិនាទី) ទទេប្រើពេលបច្ចុប្បន្ន។"),
    T("nonce", "", "Nonce; empty generates one.", "nonce ទទេនឹងបង្កើត។"),
    S("algorithm", HMAC_ALGS, "sha256", "HMAC hash (sha1 is legacy).", "hash របស់ HMAC (sha1 ចាស់)។"),
    S("encoding", ENCODINGS, "hex", "Signature encoding.", "ការ encode ហត្ថលេខា។"),
  ],
  samples: [
    {
      options: {
        method: "POST",
        url: "https://api.example.com/v1/payments?b=2&a=1",
        body: '{"amount":1200}',
        secret: "test-shared-secret",
        keyId: "key_1",
        timestamp: "1700000000",
        nonce: "n1",
      },
    },
    {
      options: {
        method: "GET",
        url: "https://api.example.com/v1/items",
        preset: "custom",
        template: "{timestamp}.{method}.{path}",
        secret: "another-test-secret",
        algorithm: "sha512",
        encoding: "base64",
        timestamp: "1700000500",
      },
    },
  ],
  limits: [
    "The scheme is defined by you; the server must build the identical canonical string. Compare timestamps with a short window and keep nonces to stop replay.",
    "scheme ត្រូវកំណត់ដោយអ្នក ម៉ាស៊ីនមេត្រូវបង្កើត canonical string ដូចគ្នា។ ប្រៀបធៀប timestamp ក្នុងចន្លោះខ្លី ហើយរក្សា nonce ដើម្បីបងា្ករ replay ។",
  ],
  related: [
    "api-request-signing-tester",
    "api-signature-verification-tester",
    "aws-signature-version-4-request-signer",
    "http-message-signature-generator",
  ],
  run: fromForm((o) => {
    const u = new URL(parseHttpUrl(o.str("url", "") ?? "").toString());
    const preset = o.str("preset", "method-path-query-timestamp-nonce-bodyhash") ?? "";
    const tpl = preset === "custom" ? need(o.str("template", "") ?? "", "template") : CANON_PRESETS[preset];
    if (!tpl) fail("BAD_PRESET", ["Unknown preset.", "preset មិនស្គាល់។"]);
    const ts = parseTs(o.str("timestamp", "") ?? "");
    const nonce = o.str("nonce", "") || randomFrom(UNRESERVED, 16);
    const canonical = renderCanonical(tpl, {
      method: o.str("method", "GET") ?? "GET",
      path: u.pathname,
      query: u.search,
      timestamp: ts,
      nonce,
      body: o.str("body", "") ?? "",
      host: u.host,
      keyid: o.str("keyId", "") ?? "",
    });
    const alg = o.choice("algorithm", HMAC_ALGS, "sha256") as HmacAlg;
    const enc = o.choice("encoding", ENCODINGS, "hex") as SigEnc;
    const sig = hmacSign(alg, need(o.str("secret", "") ?? "", "secret"), canonical, enc);
    const headers = [
      `X-Key-Id: ${o.str("keyId", "") || "<key id>"}`,
      `X-Timestamp: ${ts}`,
      `X-Nonce: ${nonce}`,
      `X-Signature: ${sig}`,
    ].join("\n");
    return out(
      report([
        ["Canonical string (between the markers)", `<<<\n${canonical}\n>>>`],
        ["Signature", `HMAC-${alg.toUpperCase()} (${enc}): ${sig}`],
        ["Headers", headers],
        alg === "sha1" ? ["Warnings", "HMAC-SHA1 is still safe as a MAC but legacy: prefer SHA-256."] : null,
      ]),
      "hmac-signature.txt",
      "text/plain",
      { signature: sig },
    );
  }),
});

// ---------------------------------------------------------------- AWS SigV4
const sigv4Tool = sens({
  nameKh: "កម្មវិធីចុះហត្ថលេខា AWS Signature Version 4",
  desc: [
    "Computes the AWS SigV4 canonical request, string to sign, signing key chain, signature and Authorization header, verified against AWS published vectors.",
    "គណនា canonical request, string to sign, signing key chain, ហត្ថលេខា និង header Authorization របស់ AWS SigV4 ដែលបានផ្ទៀងផ្ទាត់ជាមួយ vector ផ្លូវការរបស់ AWS ។",
  ],
  use: [
    "Use it to find out why AWS answers SignatureDoesNotMatch: compare your canonical request and string to sign with these.",
    "ប្រើដើម្បីរកមូលហេតុដែល AWS ឆ្លើយ SignatureDoesNotMatch ដោយប្រៀបធៀប canonical request និង string to sign របស់អ្នក។",
  ],
  kind: "builder",
  options: [
    T("method", "GET", "HTTP method.", "វិធីសាស្ត្រ HTTP។"),
    T("url", "https://example.amazonaws.com/", "Full request URL.", "URL ពេញលេញនៃសំណើ។"),
    T("region", "us-east-1", "AWS region of the credential scope.", "តំបន់ AWS នៃ credential scope ។"),
    T("service", "service", "AWS service name (s3, execute-api, iam ...).", "ឈ្មោះសេវា AWS (s3, execute-api, iam ...)។"),
    T("accessKey", "AKIDEXAMPLE", "Access key id.", "access key id ។"),
    P("secretKey", "", "Secret access key (never stored; use a test key).", "secret access key (មិនរក្សាទុកទេ ប្រើ key សាកល្បង)។"),
    P("sessionToken", "", "Session token for temporary credentials (optional).", "session token សម្រាប់ព័ត៌មានបណ្តោះអាសន្ន (ជាជម្រើស)។"),
    T("amzDate", "", "Signing time as 20150830T123600Z; empty uses now.", "ពេលចុះហត្ថលេខាជា 20150830T123600Z ទទេប្រើពេលបច្ចុប្បន្ន។"),
    A("headers", "", "Extra headers to sign, one `Name: value` per line.", "header បន្ថែមដែលត្រូវចុះហត្ថលេខា មួយបន្ទាត់ `ឈ្មោះ: តម្លៃ`។"),
    A("body", "", "Request body (hashed with SHA-256).", "ខ្លឹមសារសំណើ (hash ដោយ SHA-256)។"),
    B(
      "unsignedPayload",
      false,
      "Use UNSIGNED-PAYLOAD instead of hashing the body (S3, streaming).",
      "ប្រើ UNSIGNED-PAYLOAD ជំនួសការ hash ខ្លឹមសារ (S3, streaming)។",
    ),
  ],
  samples: [
    { options: { secretKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", amzDate: "20150830T123600Z" } },
    {
      options: {
        method: "POST",
        url: "https://sqs.eu-west-1.amazonaws.com/123456789012/queue?Action=SendMessage&MessageBody=hello%20world",
        region: "eu-west-1",
        service: "sqs",
        accessKey: "AKIAIOSFODNN7EXAMPLE",
        secretKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        amzDate: "20240131T101500Z",
        headers: "Content-Type: application/x-www-form-urlencoded",
        body: "",
        sessionToken: "TESTTOKEN",
      },
    },
  ],
  limits: [
    "Header-based signing only (no presigned URLs, no chunked streaming signatures). S3 uses single-encoded paths as AWS requires.",
    "ចុះហត្ថលេខាតាម header ប៉ុណ្ណោះ (គ្មាន presigned URL ឬ chunked streaming)។ S3 ប្រើ path encode ម្តងតាម AWS ។",
  ],
  related: ["hmac-api-request-signer", "http-message-signature-generator", "api-request-signing-tester"],
  run: fromForm((o) => {
    const date = (o.str("amzDate", "") ?? "").trim() || new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
    const hdrs = (o.str("headers", "") ?? "")
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .map((l) => {
        const i = l.indexOf(":");
        if (i < 1) return fail("BAD_HEADER", ["Header line needs `Name: value`.", "បន្ទាត់ header ត្រូវមាន `ឈ្មោះ: តម្លៃ`។"]);
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()] as [string, string];
      });
    const r = sigv4({
      method: o.str("method", "GET") ?? "GET",
      url: parseHttpUrl(o.str("url", "") ?? "").toString(),
      region: need(o.str("region", "") ?? "", "region"),
      service: need(o.str("service", "") ?? "", "service"),
      accessKey: need(o.str("accessKey", "") ?? "", "accessKey"),
      secretKey: need(o.str("secretKey", "") ?? "", "secretKey"),
      sessionToken: o.str("sessionToken", "") ?? "",
      amzDate: date,
      headers: hdrs,
      body: o.str("body", "") ?? "",
      unsignedPayload: o.bool("unsignedPayload", false),
    });
    const headerLines = [`Authorization: ${r.authorization}`, ...r.headers.map(([n, v]) => `${n}: ${v}`)].join("\n");
    return out(
      report([
        ["Canonical request", r.canonicalRequest],
        ["String to sign", r.stringToSign],
        ["Credential scope", r.scope],
        ["Signature", r.signature],
        ["Headers to send", headerLines],
      ]),
      "sigv4.txt",
      "text/plain",
      { signature: r.signature },
    );
  }),
});

// ---------------------------------------------------------------- RFC 9421
const msgSigTool = sens({
  nameKh: "កម្មវិធីបង្កើត HTTP Message Signature",
  desc: [
    "Builds the RFC 9421 signature base for the covered components, signs it with hmac-sha256 and prints the Signature-Input, Signature and Content-Digest headers.",
    "បង្កើត signature base តាម RFC 9421 សម្រាប់ component ដែលគ្របដណ្តប់ ចុះហត្ថលេខាដោយ hmac-sha256 ហើយបង្ហាញ header Signature-Input, Signature និង Content-Digest ។",
  ],
  use: [
    "Use it to understand and debug the HTTP Message Signatures standard: which lines go into the base and what the parameters mean.",
    "ប្រើដើម្បីយល់ និងដោះស្រាយស្តង់ដារ HTTP Message Signatures ៖ បន្ទាត់ណាចូល base និងអត្ថន័យប៉ារ៉ាម៉ែត្រ។",
  ],
  kind: "builder",
  options: [
    T("method", "POST", "HTTP method.", "វិធីសាស្ត្រ HTTP។"),
    T("url", "https://example.com/foo?param=Value&Pet=dog", "Request URL.", "URL នៃសំណើ។"),
    A("headers", "", "Request headers, one `Name: value` per line.", "header នៃសំណើ មួយបន្ទាត់ `ឈ្មោះ: តម្លៃ`។"),
    A("body", "", "Request body (used for Content-Digest).", "ខ្លឹមសារសំណើ (ប្រើសម្រាប់ Content-Digest)។"),
    T(
      "components",
      '"@method" "@authority" "@path" "content-digest"',
      "Covered components separated by spaces or commas, e.g. @method @authority @path content-digest date.",
      "component ដែលគ្របដណ្តប់ បំបែកដោយដកឃ្លា ឬក្បៀស ឧ. @method @authority @path content-digest date ។",
    ),
    T("keyId", "test-shared-secret", "keyid parameter.", "ប៉ារ៉ាម៉ែត្រ keyid ។"),
    P("secret", "", "HMAC key as base64 (hmac-sha256); never stored.", "HMAC key ជា base64 (hmac-sha256) មិនរក្សាទុកទេ។"),
    T("created", "", "created parameter (epoch seconds); empty uses now.", "ប៉ារ៉ាម៉ែត្រ created (epoch វិនាទី) ទទេប្រើពេលបច្ចុប្បន្ន។"),
    T("label", "sig1", "Signature label.", "ស្លាកហត្ថលេខា។"),
    B("includeAlg", true, 'Add alg="hmac-sha256" to the parameters.', 'បន្ថែម alg="hmac-sha256" ទៅប៉ារ៉ាម៉ែត្រ។'),
  ],
  samples: [
    {
      options: {
        method: "POST",
        url: "https://example.com/foo?param=Value&Pet=dog",
        headers: "Date: Tue, 20 Apr 2021 02:07:55 GMT\nContent-Type: application/json",
        components: "date @authority content-type",
        keyId: "test-shared-secret",
        secret: "uzvJfB4u3N0Jy4T7NZ75MDVcr8zSTInedJtkgcu46YW4XByzNJjxBdtjUkdJPBtbmHhIDi6pcl8jsasjlTMtDQ==",
        created: "1618884473",
        includeAlg: false,
        body: '{"hello": "world"}',
      },
    },
    {
      options: {
        method: "GET",
        url: "https://api.example.com/v1/items?id=7",
        headers: "Accept: application/json",
        components: '"@method", "@path", "@query-param";name="id", accept',
        secret: "dGVzdC1zZWNyZXQtMTIzNDU2Nzg5MDEyMzQ1Ng==",
        created: "1700000000",
      },
    },
  ],
  limits: [
    "Only hmac-sha256 is signed (asymmetric algorithms need private keys that should not be pasted). Structured-field headers are covered as plain strings.",
    "ចុះហត្ថលេខាតែ hmac-sha256 (algorithm អសមមាត្រត្រូវការ private key ដែលមិនគួរបិទភ្ជាប់)។ header structured-field ត្រូវបានចាត់ទុកជាអក្សរធម្មតា។",
  ],
  related: ["hmac-api-request-signer", "api-signature-verification-tester", "aws-signature-version-4-request-signer"],
  run: fromForm((o) => {
    const comps =
      (o.str("components", "") ?? "")
        .match(/(?:@query-param;name="[^"]*"|"@query-param";name="[^"]*"|"[^"]*"|[^\s,]+)/g)
        ?.map((c) => c.replace(/^"(@query-param)"/, "$1").replace(/^"([^"]*)"$/, "$1")) ?? [];
    const hdrs = (o.str("headers", "") ?? "")
      .split(/\r?\n/)
      .filter((l) => l.includes(":"))
      .map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()] as [string, string]);
    const key = utf8String(o.str("secret", "") ?? "");
    const created = Number(o.str("created", "") || Math.floor(Date.now() / 1000));
    const r = msgSigBase({
      components: comps,
      method: o.str("method", "GET") ?? "GET",
      url: parseHttpUrl(o.str("url", "") ?? "").toString(),
      headers: hdrs,
      body: o.str("body", "") ?? "",
      keyId: o.str("keyId", "") ?? "",
      created,
      alg: o.bool("includeAlg", true) ? "hmac-sha256" : undefined,
      label: o.str("label", "sig1") || "sig1",
      digest: true,
    });
    const sig = b64(hmacBytes("sha256", key, utf8(r.base)));
    const label = o.str("label", "sig1") || "sig1";
    const added = r.headers.slice(hdrs.length).map(([n, v]) => `${n}: ${v}`);
    return out(
      report([
        ["Signature base", r.base],
        ["Headers", [...added, `Signature-Input: ${r.input}`, `Signature: ${label}=:${sig}:`].join("\n")],
      ]),
      "http-message-signature.txt",
      "text/plain",
      { signature: sig },
    );
  }),
});
function utf8String(b64key: string): Uint8Array {
  const k = need(b64key, "secret");
  const bytes = Uint8Array.from(atob(k.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  if (!bytes.length) fail("BAD_KEY", ["The key is empty.", "key ទទេ។"]);
  return bytes;
}

// ---------------------------------------------------------------- Digest
const digestTool = sens({
  nameKh: "កម្មវិធីបង្កើត Digest Authentication Request",
  desc: [
    "Computes the HTTP Digest response (RFC 7616 / 2617) for a WWW-Authenticate challenge with MD5, MD5-sess, SHA-256 or SHA-512-256 and builds the Authorization header.",
    "គណនា response របស់ HTTP Digest (RFC 7616 / 2617) សម្រាប់ challenge WWW-Authenticate ដោយ MD5, MD5-sess, SHA-256 ឬ SHA-512-256 ហើយបង្កើត header Authorization ។",
  ],
  use: [
    "Use it to answer a 401 Digest challenge by hand or to debug a server that rejects a computed response.",
    "ប្រើដើម្បីឆ្លើយ challenge Digest 401 ដោយដៃ ឬដោះស្រាយម៉ាស៊ីនមេដែលបដិសេធ response ដែលគណនា។",
  ],
  kind: "builder",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: ["The WWW-Authenticate: Digest challenge line.", "បន្ទាត់ challenge WWW-Authenticate: Digest ។"],
    },
    T("username", "", "User name.", "ឈ្មោះអ្នកប្រើ។"),
    P("password", "", "Password (never stored).", "ពាក្យសម្ងាត់ (មិនរក្សាទុកទេ)។"),
    T("method", "GET", "HTTP method of the request.", "វិធីសាស្ត្រ HTTP នៃសំណើ។"),
    T("uri", "/", "Request-target (path and query) exactly as in the request line.", "request-target (path និង query) ដូចក្នុងបន្ទាត់សំណើ។"),
    T("cnonce", "", "Client nonce; empty generates one.", "client nonce ទទេនឹងបង្កើត។"),
    T("nc", "00000001", "Nonce count, 8 hex digits.", "nonce count 8 ខ្ទង់ hex ។"),
    S(
      "qop",
      ["auto", "auth", "auth-int", "none"],
      "auto",
      "Quality of protection (auto picks from the challenge).",
      "quality of protection (auto ជ្រើសពី challenge)។",
    ),
    A("body", "", "Request body (auth-int only).", "ខ្លឹមសារសំណើ (auth-int ប៉ុណ្ណោះ)។"),
  ],
  samples: [
    {
      input:
        'WWW-Authenticate: Digest realm="testrealm@host.com", qop="auth,auth-int", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", opaque="5ccc069c403ebaf9f0171e9517f40e41"',
      options: { username: "Mufasa", password: "Circle Of Life", uri: "/dir/index.html", cnonce: "0a4f113b" },
    },
    {
      input:
        'Digest realm="api@example.com", nonce="7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v", algorithm=SHA-256, qop="auth", opaque="FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS"',
      options: {
        username: "user",
        password: "test-pass",
        method: "POST",
        uri: "/api/v1/items?x=1",
        cnonce: "f2/wE4q74E6zIJEtWaHKaf5wv/H5QzzpXusqGemxURZJ",
        nc: "00000002",
      },
    },
  ],
  limits: [
    "Computes the client response only; it does not perform the request. userhash and username* (RFC 7616 extensions) are not implemented.",
    "គណនា response ខាង client ប៉ុណ្ណោះ មិនផ្ញើសំណើទេ។ មិនមាន userhash និង username* (RFC 7616) ទេ។",
  ],
  related: ["basic-authentication-generator", "api-authentication-flow-simulator", "hmac-api-request-signer"],
  run: fromBoth((text, o) => {
    const ch = parseChallenge(text);
    const offered = (ch.qop ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const want = o.choice("qop", ["auto", "auth", "auth-int", "none"] as const, "auto");
    const qop = want === "none" ? "" : want === "auto" ? (offered.includes("auth") ? "auth" : (offered[0] ?? "")) : want;
    const cnonce = o.str("cnonce", "") || toHex(randomBytes(8));
    const nc = o.str("nc", "00000001") ?? "00000001";
    if (!/^[0-9a-fA-F]{8}$/.test(nc)) fail("BAD_NC", ["nc must be 8 hex digits.", "nc ត្រូវមាន 8 ខ្ទង់ hex ។"]);
    const uri = o.str("uri", "/") ?? "/";
    const user = need(o.str("username", "") ?? "", "username");
    const r = digestResponse(ch, {
      user,
      pass: o.str("password", "") ?? "",
      method: (o.str("method", "GET") ?? "GET").toUpperCase(),
      uri,
      cnonce,
      nc,
      qop,
      body: o.str("body", "") ?? "",
    });
    const q = (s: string) => `"${s.replace(/["\\]/g, "\\$&")}"`;
    const fields = [
      `username=${q(user)}`,
      `realm=${q(ch.realm)}`,
      `nonce=${q(ch.nonce)}`,
      `uri=${q(uri)}`,
      `algorithm=${ch.algorithm}`,
      `response=${q(r.response)}`,
    ];
    if (qop) fields.push(`qop=${qop}`, `nc=${nc}`, `cnonce=${q(cnonce)}`);
    if (ch.opaque) fields.push(`opaque=${q(ch.opaque)}`);
    const warns: string[] = [];
    if (/^md5/i.test(ch.algorithm))
      warns.push(
        "MD5 is cryptographically broken; Digest also needs the server to keep a password-equivalent. Prefer Bearer or OAuth over HTTPS.",
      );
    if (!qop) warns.push("No qop: the legacy RFC 2069 mode has no client nonce and is replayable.");
    return out(
      report([
        ["Authorization header", `Authorization: Digest ${fields.join(", ")}`],
        ["Intermediate values", `HA1 = ${r.ha1}\nHA2 = ${r.ha2}\nresponse = ${r.response}`],
        warns.length ? ["Warnings", bullets(warns)] : null,
      ]),
      "digest-auth.txt",
      "text/plain",
      { response: r.response },
    );
  }),
});

// ---------------------------------------------------------------- mutual TLS
const PATH_OK = /^[\w@%+=:,./\\ ~-]{1,200}$/;
const mtlsTool = sens({
  nameKh: "កម្មវិធីបង្កើត Mutual TLS Configuration",
  desc: [
    "Generates mutual TLS client-certificate setups: cURL flags, Nginx, Spring Boot, Node.js and openssl/keytool commands for PKCS#12 and Java keystores.",
    "បង្កើតការកំណត់ mutual TLS ដោយ client certificate ៖ ជម្រើស cURL, Nginx, Spring Boot, Node.js និងពាក្យបញ្ជា openssl/keytool សម្រាប់ PKCS#12 និង Java keystore ។",
  ],
  use: [
    "Use it to secure service-to-service APIs with client certificates without memorising each stack's directives.",
    "ប្រើដើម្បីធានាសុវត្ថិភាព API ពីសេវាទៅសេវាដោយ client certificate ដោយមិនចាំ directive នៃ stack នីមួយៗ។",
  ],
  kind: "generator",
  options: [
    S(
      "target",
      ["all", "curl", "nginx", "spring-boot", "node", "java-keystore"],
      "all",
      "Which configuration to generate.",
      "ការកំណត់ណាដែលត្រូវបង្កើត។",
    ),
    T("hostname", "api.example.com", "Server host name.", "ឈ្មោះម៉ាស៊ីនមេ។"),
    T("clientCert", "client.crt", "Path of the client certificate (PEM).", "ផ្លូវនៃ client certificate (PEM)។"),
    T(
      "clientKey",
      "client.key",
      "Path of the client private key (a path only: never paste key material).",
      "ផ្លូវនៃ client private key (ផ្លូវប៉ុណ្ណោះ កុំបិទភ្ជាប់ key)។",
    ),
    T("caCert", "ca.crt", "Path of the CA certificate that signed the other side.", "ផ្លូវនៃ CA certificate ដែលបានចុះហត្ថលេខាភាគីម្ខាងទៀត។"),
    T("keystore", "client.p12", "PKCS#12 keystore path.", "ផ្លូវ PKCS#12 keystore ។"),
    T("truststore", "truststore.jks", "Java truststore path.", "ផ្លូវ Java truststore ។"),
    B(
      "requireClientCert",
      true,
      "Server rejects clients without a valid certificate (not just optional).",
      "ម៉ាស៊ីនមេបដិសេធ client ដែលគ្មានវិញ្ញាបនបត្រត្រឹមត្រូវ (មិនមែនជាជម្រើស)។",
    ),
  ],
  samples: [
    { options: {} },
    {
      options: {
        target: "spring-boot",
        hostname: "payments.internal.example.com",
        clientCert: "certs/svc.crt",
        clientKey: "certs/svc.key",
        caCert: "certs/internal-ca.crt",
        keystore: "certs/svc.p12",
        truststore: "certs/trust.jks",
      },
    },
  ],
  limits: [
    "Paths and placeholders only: private keys and passwords are never accepted. Passwords are read from environment variables.",
    "ផ្លូវ និង placeholder ប៉ុណ្ណោះ៖ មិនទទួល private key និងពាក្យសម្ងាត់ទេ។ ពាក្យសម្ងាត់អានពី environment variable ។",
  ],
  related: ["api-authorization-configuration-generator", "api-tls-certificate-inspector", "api-gateway-security-configuration-generator"],
  run: fromForm((o) => {
    const host = o.str("hostname", "") ?? "";
    if (!/^[A-Za-z0-9.-]{1,253}$/.test(host)) fail("BAD_HOST", ["Invalid host name.", "ឈ្មោះម៉ាស៊ីនមិនត្រឹមត្រូវ។"]);
    const p = (name: string): string => {
      const v = o.str(name, "") ?? "";
      if (/-----BEGIN|PRIVATE KEY/.test(v))
        fail("KEY_MATERIAL", [
          "Do not paste certificates or keys here: give a file path only.",
          "កុំបិទភ្ជាប់វិញ្ញាបនបត្រ ឬ key នៅទីនេះ៖ ផ្តល់តែផ្លូវឯកសារ។",
        ]);
      if (!PATH_OK.test(v) || /\.\.[/\\]/.test(v))
        fail("BAD_PATH", ["`{name}` must be a plain file path.", "`{name}` ត្រូវតែជាផ្លូវឯកសារធម្មតា។"], { name });
      return v;
    };
    const [cert, key, ca, ks, ts] = [p("clientCert"), p("clientKey"), p("caCert"), p("keystore"), p("truststore")];
    const need1 = o.bool("requireClientCert", true);
    const t = o.str("target", "all") ?? "all";
    const all: Section[] = [
      [
        "cURL (client side)",
        `curl --cert ${shq(cert)} --key ${shq(key)} --cacert ${shq(ca)} https://${host}/\n# PKCS#12 instead: curl --cert-type P12 --cert ${shq(ks)}:"$P12_PASS" --cacert ${shq(ca)} https://${host}/`,
      ],
      [
        "Nginx (server side)",
        `server {\n    listen 443 ssl;\n    server_name ${host};\n    ssl_certificate     /etc/nginx/tls/server.crt;\n    ssl_certificate_key /etc/nginx/tls/server.key;\n    ssl_protocols TLSv1.2 TLSv1.3;\n    ssl_client_certificate ${ca};\n    ssl_verify_client ${need1 ? "on" : "optional"};\n    ssl_verify_depth 2;\n    location / {\n        if ($ssl_client_verify != SUCCESS) { return 403; }\n        proxy_set_header X-Client-DN $ssl_client_s_dn;\n        proxy_pass http://backend;\n    }\n}`,
      ],
      [
        "Spring Boot application.yml (server side)",
        `server:\n  ssl:\n    enabled: true\n    key-store: classpath:server.p12\n    key-store-password: \${SSL_KEYSTORE_PASSWORD}\n    key-store-type: PKCS12\n    trust-store: ${ts}\n    trust-store-password: \${SSL_TRUSTSTORE_PASSWORD}\n    client-auth: ${need1 ? "need" : "want"}`,
      ],
      [
        "Node.js (client and server)",
        `import https from "node:https";\nimport fs from "node:fs";\n\n// client\nconst agent = new https.Agent({\n  cert: fs.readFileSync(${JSON.stringify(cert)}),\n  key: fs.readFileSync(${JSON.stringify(key)}),\n  ca: fs.readFileSync(${JSON.stringify(ca)}),\n  rejectUnauthorized: true,\n});\nhttps.get({ host: ${JSON.stringify(host)}, path: "/", agent }, (res) => console.log(res.statusCode));\n\n// server\nhttps.createServer({ cert: fs.readFileSync("server.crt"), key: fs.readFileSync("server.key"), ca: fs.readFileSync(${JSON.stringify(ca)}), requestCert: true, rejectUnauthorized: ${need1} }, (req, res) => {\n  res.end(req.socket.authorized ? "hello " + req.socket.getPeerCertificate().subject.CN : "no certificate");\n}).listen(8443);`,
      ],
      [
        "Keystore commands (openssl and keytool)",
        `openssl pkcs12 -export -inkey ${shq(key)} -in ${shq(cert)} -certfile ${shq(ca)} -name client -out ${shq(ks)} -passout env:P12_PASS\nkeytool -importcert -alias internal-ca -file ${shq(ca)} -keystore ${shq(ts)} -storepass:env TRUST_PASS -noprompt\nkeytool -list -keystore ${shq(ks)} -storetype PKCS12 -storepass:env P12_PASS`,
      ],
    ];
    const pick1: Record<string, number> = { curl: 0, nginx: 1, "spring-boot": 2, node: 3, "java-keystore": 4 };
    return out(
      report(
        t === "all"
          ? [
              ...all,
              [
                "Notes",
                bullets([
                  "Passwords come from the environment variables P12_PASS, TRUST_PASS, SSL_KEYSTORE_PASSWORD and SSL_TRUSTSTORE_PASSWORD; set them in your shell or secret manager.",
                  "Keep private keys out of source control; use short-lived client certificates and revocation (CRL/OCSP).",
                ]),
              ],
            ]
          : [all[pick1[t]]],
      ),
      "mtls-config.txt",
    );
  }),
});

// ---------------------------------------------------------------- flow simulator
const FLOWS = ["authorization-code-pkce", "client-credentials", "device-code", "implicit", "password", "refresh-token"] as const;
const TAMPER = ["none", "wrong-verifier", "wrong-state", "reuse-code", "expired-code"] as const;
const flowSimulator = sens({
  nameKh: "កម្មវិធីក្លែងធ្វើ API Authentication Flow",
  desc: [
    "Runs a deterministic in-memory simulation of an OAuth 2.0 flow between client, authorization server and API, with real PKCE and state checks and optional tampering.",
    "ដំណើរការការក្លែងធ្វើ OAuth 2.0 flow ក្នុងអង្គចងចាំរវាង client, authorization server និង API ដោយមាន PKCE និង state ពិតៗ និងការកែប្រែដោយចេតនា។",
  ],
  use: [
    "Use it to learn or teach what each step of a flow sends and why a tampered request is rejected. It is a simulation, not a real server.",
    "ប្រើដើម្បីរៀន ឬបង្រៀនអ្វីដែលជំហាននីមួយៗផ្ញើ និងមូលហេតុដែលសំណើត្រូវបានកែប្រែត្រូវបានបដិសេធ។ នេះជាការក្លែងធ្វើ មិនមែនម៉ាស៊ីនមេពិតទេ។",
  ],
  kind: "inspector",
  options: [
    S("flow", FLOWS, "authorization-code-pkce", "Flow to simulate.", "flow ដែលត្រូវក្លែងធ្វើ។"),
    S(
      "tamper",
      TAMPER,
      "none",
      "Break one thing to see the server reject it (authorization-code flow).",
      "បំបែកអ្វីមួយដើម្បីមើលម៉ាស៊ីនមេបដិសេធ (authorization-code flow)។",
    ),
    N(
      "seed",
      1,
      0,
      1000000,
      "Seed of the deterministic generator (same seed, same run).",
      "seed នៃម៉ាស៊ីនបង្កើតកំណត់ (seed ដូចគ្នា ដំណើរការដូចគ្នា)។",
    ),
    T("scope", "orders.read", "Scope requested in the simulation.", "scope ដែលស្នើក្នុងការក្លែងធ្វើ។"),
  ],
  samples: [
    { options: { flow: "authorization-code-pkce", seed: 7 } },
    { options: { flow: "authorization-code-pkce", tamper: "wrong-verifier", seed: 9, scope: "orders.read profile" } },
  ],
  limits: [
    "SIMULATION ONLY: every value is fake and no network is used. It models the happy path and the listed failures, not provider quirks.",
    "ការក្លែងធ្វើប៉ុណ្ណោះ៖ តម្លៃទាំងអស់ក្លែងក្លាយ ហើយមិនប្រើបណ្តាញទេ។ វាបង្ហាញផ្លូវត្រឹមត្រូវ និងកំហុសដែលបានរាយ មិនមែនភាពខុសប្លែករបស់អ្នកផ្តល់សេវាទេ។",
  ],
  related: ["oauth-pkce-generator", "oauth-authorization-url-generator", "oauth2-request-builder"],
  run: fromForm((o) => {
    const rnd = prng(o.int("seed", 1, 0, 1_000_000));
    const rs = (n: number, al = UNRESERVED): string => Array.from({ length: n }, () => al[Math.floor(rnd() * al.length)]).join("");
    const flow = o.choice("flow", FLOWS, "authorization-code-pkce");
    const tamper = o.choice("tamper", TAMPER, "none");
    const scope = o.str("scope", "orders.read") ?? "";
    const steps: string[] = [];
    const log = (s: string) => steps.push(`${steps.length + 1}. ${s}`);
    const warns: string[] = [];
    let now = 1_700_000_000;
    const accessToken = `at_${rs(24)}`;
    const issue = (kind: string, refresh = false): string => {
      const body = {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 3600,
        scope,
        ...(refresh ? { refresh_token: `rt_${rs(24)}` } : {}),
      };
      log(`AS -> Client: 200 ${kind} ${JSON.stringify(body)}`);
      return JSON.stringify(body);
    };
    if (flow === "authorization-code-pkce") {
      const verifier = rs(64);
      const challenge = pkceChallenge(verifier);
      const state = rs(16);
      log(`Client: creates code_verifier=${verifier.slice(0, 12)}... and code_challenge=${challenge} (S256), state=${state}`);
      log(
        `Client -> Browser -> AS: GET /authorize?response_type=code&client_id=app&scope=${encodeURIComponent(scope)}&state=${state}&code_challenge=${challenge}&code_challenge_method=S256`,
      );
      log("AS: authenticates the user, asks for consent, stores the challenge with a one-time code");
      const code = `code_${rs(16)}`;
      const issuedAt = now;
      log(`AS -> Browser -> Client: 302 redirect_uri?code=${code}&state=${tamper === "wrong-state" ? rs(16) : state}`);
      const returnedState = tamper === "wrong-state" ? "different" : state;
      if (returnedState !== state) {
        log("Client: state does not match the stored value -> aborts (CSRF protection). No token request is sent.");
      } else {
        const sendVerifier = tamper === "wrong-verifier" ? rs(64) : verifier;
        if (tamper === "expired-code") now += 700;
        log(`Client -> AS: POST /token grant_type=authorization_code&code=${code}&code_verifier=${sendVerifier.slice(0, 12)}...`);
        if (now - issuedAt > 600) log("AS: 400 invalid_grant (the code expired after 10 minutes at most, RFC 6749 section 4.1.2)");
        else if (pkceChallenge(sendVerifier) !== challenge)
          log("AS: SHA-256(code_verifier) != stored code_challenge -> 400 invalid_grant (PKCE protects a stolen code)");
        else {
          const body = issue("tokens", true);
          log("Client -> API: GET /orders with Authorization: Bearer <access_token>");
          log("API: validates signature, exp, aud, scope -> 200");
          if (tamper === "reuse-code") {
            log(`Attacker -> AS: POST /token with the SAME code ${code}`);
            log("AS: 400 invalid_grant, and revokes the tokens already issued for this code (RFC 6749 section 4.1.2)");
          }
          void body;
        }
      }
    } else if (flow === "client-credentials") {
      log("Client -> AS: POST /token grant_type=client_credentials (client authenticates with Basic or private_key_jwt)");
      issue("access token (no refresh token, no user)");
      log("Client -> API: GET /reports with Bearer token -> 200");
    } else if (flow === "device-code") {
      const user = rs(8, "BCDFGHJKLMNPQRSTVWXZ");
      log(`Device -> AS: POST /device_authorization -> user_code=${user.slice(0, 4)}-${user.slice(4)}, verification_uri, interval=5`);
      log("User: opens the verification_uri on a phone and enters the code, then approves");
      log("Device -> AS: POST /token (polling every 5 s) -> authorization_pending, then slow_down if too fast");
      issue("tokens after approval", true);
    } else if (flow === "implicit") {
      warns.push(
        "The implicit flow is deprecated (removed in OAuth 2.1): the token is exposed in the URL fragment, history and referrers and cannot be bound to the client. Use authorization code + PKCE.",
      );
      log(`Client -> AS: GET /authorize?response_type=token&client_id=app&state=${rs(8)}`);
      log(`AS -> Browser: 302 redirect_uri#access_token=${accessToken}&token_type=Bearer&expires_in=3600`);
      log("Anything running in the page (extensions, third-party scripts) can read that token.");
    } else if (flow === "password") {
      warns.push(
        "The resource owner password credentials grant is removed from OAuth 2.1: the client sees the user's password and MFA does not work. Use authorization code + PKCE.",
      );
      log("Client -> AS: POST /token grant_type=password&username=alice&password=******");
      issue("tokens", true);
    } else {
      const rt = `rt_${rs(24)}`;
      log(`Client -> AS: POST /token grant_type=refresh_token&refresh_token=${rt}`);
      const next = `rt_${rs(24)}`;
      log(
        `AS -> Client: 200 {"access_token":"${accessToken}","expires_in":3600,"refresh_token":"${next}"} (refresh token rotation: the old one is now invalid)`,
      );
      log(`Replay of the old refresh token ${rt.slice(0, 8)}... -> 400 invalid_grant and the whole token family is revoked`);
    }
    return out(
      report([["SIMULATION (no network, fake values)", steps.join("\n")], warns.length ? ["Warnings", bullets(warns)] : null], true),
      "flow-simulation.txt",
    );
  }),
});

// ---------------------------------------------------------------- authorization config generator
interface Rule {
  method: string;
  path: string;
  needs: string[];
}
function parseRules(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(\*|GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\/\S*)\s*(?:=>|:)\s*(.+)$/i.exec(line);
    if (!m)
      fail(
        "BAD_RULE",
        [
          "Rule must look like `GET /orders/{id} => scope:orders.read, role:admin`: {line}",
          "rule ត្រូវមានទម្រង់ `GET /orders/{id} => scope:orders.read, role:admin`៖ {line}",
        ],
        { line: line.slice(0, 60) },
      );
    const needs = m[3].split(/[,\s]+/).filter(Boolean);
    for (const n of needs)
      if (!/^(public|authenticated|(scope|role):[\w.:-]+)$/.test(n))
        fail(
          "BAD_RULE",
          [
            "Unknown requirement `{n}`: use scope:x, role:x, authenticated or public.",
            "requirement `{n}` មិនស្គាល់៖ ប្រើ scope:x, role:x, authenticated ឬ public ។",
          ],
          { n },
        );
    rules.push({ method: m[1].toUpperCase(), path: m[2], needs });
  }
  if (!rules.length) fail("MISSING_INPUT", ["Add at least one rule.", "សូមបន្ថែម rule យ៉ាងតិចមួយ។"]);
  if (rules.length > 500) fail("TOO_LARGE", ["At most 500 rules.", "អតិបរមា 500 rule ។"]);
  return rules;
}
const jstr = (s: string): string => JSON.stringify(s);
const authzConfig = sens({
  nameKh: "កម្មវិធីបង្កើត API Authorization Configuration",
  desc: [
    "Turns a list of endpoint rules (method, path, scopes, roles) into a Spring Security filter chain, Express middleware or a permission matrix, deny by default.",
    "បំលែងបញ្ជី rule របស់ endpoint (method, path, scope, role) ទៅជា Spring Security filter chain, Express middleware ឬ permission matrix ដោយបដិសេធតាមលំនាំដើម។",
  ],
  use: [
    "Use it to start an access-control layer from one readable table and to review who may call what.",
    "ប្រើដើម្បីចាប់ផ្តើមស្រទាប់ access-control ពីតារាងដែលអាចអានបាន ហើយពិនិត្យថានរណាអាចហៅអ្វី។",
  ],
  kind: "generator",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: [
        "One rule per line: `METHOD /path => scope:x, role:y` (or `public`, `authenticated`).",
        "មួយ rule ក្នុងមួយបន្ទាត់៖ `METHOD /path => scope:x, role:y` (ឬ `public`, `authenticated`)។",
      ],
    },
    S("target", ["spring-security", "express", "matrix"], "spring-security", "Output.", "លទ្ធផល។"),
  ],
  samples: [
    {
      input:
        "GET /orders => scope:orders.read, role:admin\nPOST /orders => scope:orders.write\nDELETE /orders/{id} => role:admin\nGET /health => public",
    },
    {
      input: "GET /reports/{id} => authenticated\nPUT /reports/{id} => scope:reports.write\n* /admin/** => role:admin",
      options: { target: "express" },
    },
  ],
  limits: [
    "Several requirements on one rule mean ANY of them (OR). Object-level checks (is this order yours?) must be coded in the handler.",
    "requirement ច្រើនក្នុង rule មួយមានន័យថា មួយណាក៏បាន (OR)។ ការពិនិត្យកម្រិត object (តើ order នេះជារបស់អ្នកឬ?) ត្រូវសរសេរក្នុង handler ។",
  ],
  related: ["oauth-scope-builder", "api-authorization-configuration-checker", "mutual-tls-configuration-generator"],
  run: fromBoth((text, o) => {
    const rules = parseRules(text);
    const t = o.choice("target", ["spring-security", "express", "matrix"] as const, "spring-security");
    if (t === "matrix") {
      const rows = rules.map((r) => `| ${r.method} | \`${r.path}\` | ${r.needs.join(", ")} |`);
      return out(
        report([["Permission matrix", ["| Method | Path | Requires (any of) |", "|---|---|---|", ...rows].join("\n")]], false),
        "permissions.md",
        "text/markdown",
      );
    }
    if (t === "express") {
      const lines = rules.map((r) => {
        const path = r.path.replace(/\{(\w+)\}/g, ":$1").replace(/\/\*\*$/, "/*splat");
        const guard = r.needs.includes("public") ? "" : `requireAny(${r.needs.map((n) => jstr(n)).join(", ")}), `;
        return `app.${r.method === "*" ? "all" : r.method.toLowerCase()}(${jstr(path)}, ${guard}(req, res) => res.sendStatus(501)); // TODO handler`;
      });
      const code = `// req.auth = { scopes: string[], roles: string[] } is filled by your JWT middleware\nfunction requireAny(...needs) {\n  return (req, res, next) => {\n    const a = req.auth;\n    if (!a) return res.status(401).set("WWW-Authenticate", "Bearer").end();\n    const ok = needs.some((n) => n === "authenticated" || (n.startsWith("scope:") && a.scopes.includes(n.slice(6))) || (n.startsWith("role:") && a.roles.includes(n.slice(5))));\n    return ok ? next() : res.sendStatus(403);\n  };\n}\n\n${lines.join("\n")}\napp.use((req, res) => res.sendStatus(404)); // deny by default`;
      return out(report([["Express", code]], false), "authorization.js", "text/javascript");
    }
    const lines = rules.map((r) => {
      const m = r.method === "*" ? "" : `HttpMethod.${r.method}, `;
      const auth = r.needs.includes("public")
        ? "permitAll()"
        : r.needs.includes("authenticated")
          ? "authenticated()"
          : (() => {
              const a = r.needs.map((n) =>
                n.startsWith("scope:")
                  ? `"SCOPE_${n.slice(6).replace(/["\\]/g, "")}"`
                  : `"ROLE_${n.slice(5).toUpperCase().replace(/["\\]/g, "")}"`,
              );
              return a.length === 1 ? `hasAuthority(${a[0]})` : `hasAnyAuthority(${a.join(", ")})`;
            })();
      return `            .requestMatchers(${m}${jstr(r.path)}).${auth}`;
    });
    const code = `@Bean\nSecurityFilterChain api(HttpSecurity http) throws Exception {\n    return http\n        .authorizeHttpRequests(a -> a\n${lines.join("\n")}\n            .anyRequest().denyAll())\n        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))\n        .csrf(c -> c.disable()) // stateless bearer-token API\n        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))\n        .build();\n}`;
    return out(
      report(
        [
          ["Spring Security", code],
          ["Note", "ROLE_ authorities come from your JwtAuthenticationConverter; scopes map to SCOPE_ by default."],
        ],
        false,
      ),
      "SecurityConfig.java",
      "text/x-java",
    );
  }),
});

// ---------------------------------------------------------------- token expiration checker
const expiryTool = sens({
  nameKh: "កម្មវិធីពិនិត្យ API Token Expiration",
  desc: [
    "Reads exp, iat and nbf from a JWT, plain epoch values (seconds or milliseconds) or expires_in, and reports status, time left and clock-skew effects.",
    "អាន exp, iat និង nbf ពី JWT តម្លៃ epoch ធម្មតា (វិនាទី ឬមិល្លីវិនាទី) ឬ expires_in ហើយរាយការណ៍ស្ថានភាព ពេលនៅសល់ និងផលប៉ះពាល់នៃភាពខុសគ្នានាឡិកា។",
  ],
  use: [
    "Use it to check whether a token is expired, how long it lives and when to refresh it.",
    "ប្រើដើម្បីពិនិត្យថា token ផុតកំណត់ឬនៅ មានអាយុកាលប៉ុន្មាន និងពេលណាត្រូវធ្វើ refresh ។",
  ],
  kind: "analyzer",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: [
        "One item per line: a JWT, an epoch (s or ms), an ISO date, or `iat=... expires_in=3600`.",
        "មួយធាតុក្នុងមួយបន្ទាត់៖ JWT, epoch (s ឬ ms), កាលបរិច្ឆេទ ISO ឬ `iat=... expires_in=3600` ។",
      ],
    },
    T("now", "", "Evaluate at this time (epoch or ISO); empty uses the clock.", "វាយតម្លៃនៅពេលនេះ (epoch ឬ ISO) ទទេប្រើនាឡិកា។"),
    N("skewSec", 60, 0, 3600, "Allowed clock skew in seconds.", "ភាពខុសគ្នានៃនាឡិកាដែលអនុញ្ញាត គិតជាវិនាទី។"),
    N("refreshBeforeSec", 300, 0, 86400, "Refresh this many seconds before expiry.", "ធ្វើ refresh មុនផុតកំណត់ប៉ុន្មានវិនាទី។"),
  ],
  samples: [
    { input: "1700003600", options: { now: "1700000000" } },
    {
      input:
        "iat=1700000000 expires_in=3600\n2024-03-01T12:00:00Z\neyJhbGciOiJIUzI1NiJ9.eyJleHAiOjE3MDAwMDM2MDAsImlhdCI6MTcwMDAwMDAwMH0.c2ln",
      options: { now: "2024-03-01T11:59:30Z", skewSec: 30 },
    },
  ],
  limits: [
    "The JWT is decoded, not verified. Epoch values above 1e11 are read as milliseconds.",
    "JWT ត្រូវបានឌិកូដ មិនត្រូវបានផ្ទៀងផ្ទាត់ទេ។ តម្លៃ epoch លើស 1e11 ត្រូវបានអានជាមិល្លីវិនាទី។",
  ],
  related: ["jwt-authentication-tester", "oauth-refresh-token-request-builder", "api-timestamp-validation-tester"],
  run: fromBoth((text, o) => {
    const nowRaw = (o.str("now", "") ?? "").trim();
    const parseT = (s: string): number => {
      if (/^-?\d+(\.\d+)?$/.test(s)) {
        const n = Number(s);
        return n >= 1e11 ? n / 1000 : n;
      }
      const d = Date.parse(s);
      return Number.isFinite(d)
        ? d / 1000
        : fail("BAD_TIME", ["Cannot read `{s}` as a time.", "មិនអាចអាន `{s}` ជាពេលវេលា។"], { s: s.slice(0, 40) });
    };
    const now = nowRaw ? parseT(nowRaw) : Math.floor(Date.now() / 1000);
    const skew = o.int("skewSec", 60, 0, 3600);
    const before = o.int("refreshBeforeSec", 300, 0, 86400);
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 200) fail("TOO_LARGE", ["At most 200 lines.", "អតិបរមា 200 បន្ទាត់។"]);
    const rows = lines.map((line, idx) => {
      let exp: number | undefined;
      let iat: number | undefined;
      let nbf: number | undefined;
      let label = line.length > 28 ? line.slice(0, 25) + "..." : line;
      if (line.split(".").length === 3 && !/\s/.test(line)) {
        const j = decodeJwt(line);
        const g = (k: string): number | undefined => (typeof j.payload[k] === "number" ? (j.payload[k] as number) : undefined);
        [exp, iat, nbf] = [g("exp"), g("iat"), g("nbf")];
        label = `JWT ${label.slice(0, 12)}...`;
      } else if (/[a-z_]\s*=/.test(line)) {
        const kv = Object.fromEntries([...line.matchAll(/([a-z_]{1,64})\s*=\s*(\S+)/gi)].map((m) => [m[1].toLowerCase(), m[2]]));
        if (kv.exp) exp = parseT(kv.exp);
        if (kv.iat) iat = parseT(kv.iat);
        if (kv.nbf) nbf = parseT(kv.nbf);
        if (kv.expires_in) {
          if (iat === undefined)
            fail("NO_IAT", ["`expires_in` needs `iat=` on the same line.", "`expires_in` ត្រូវការ `iat=` នៅបន្ទាត់ដូចគ្នា។"]);
          exp = iat + Number(kv.expires_in);
        }
      } else exp = parseT(line);
      const res: string[] = [];
      if (exp === undefined) res.push("no expiry (never expires)");
      else {
        const left = exp - now;
        res.push(
          left >= 0
            ? `valid, ${humanDuration(left)} left${left <= before ? " (refresh now)" : ""}`
            : left >= -skew
              ? `expired ${humanDuration(-left)} ago, inside the ${skew}s skew window`
              : `EXPIRED ${humanDuration(-left)} ago`,
        );
        res.push(`exp ${isoOf(exp)}`);
      }
      if (nbf !== undefined && nbf > now + skew) res.push(`not valid for another ${humanDuration(nbf - now)}`);
      if (iat !== undefined && exp !== undefined) res.push(`lifetime ${humanDuration(exp - iat)}`);
      return `${idx + 1}. ${label}: ${res.join("; ")}`;
    });
    return out(
      report([
        ["Evaluated at", `${isoOf(now)} (epoch ${Math.floor(now)})`],
        ["Result", rows.join("\n")],
      ]),
      "token-expiry.txt",
    );
  }),
});

export const AUTH_TOOLS_2: ApiToolMap = {
  "oauth2-request-builder": oauth2Builder,
  "oauth-authorization-url-generator": authUrlTool,
  "oauth-access-token-request-builder": accessTokenBuilder,
  "oauth-refresh-token-request-builder": refreshBuilder,
  "oauth-client-credentials-request-builder": clientCredsBuilder,
  "oauth-pkce-generator": pkceTool,
  "oauth-scope-builder": scopeTool,
  "openid-connect-request-builder": oidcTool,
  "hmac-api-request-signer": hmacSigner,
  "aws-signature-version-4-request-signer": sigv4Tool,
  "http-message-signature-generator": msgSigTool,
  "digest-authentication-request-builder": digestTool,
  "mutual-tls-configuration-generator": mtlsTool,
  "api-authentication-flow-simulator": flowSimulator,
  "api-authorization-configuration-generator": authzConfig,
  "api-token-expiration-checker": expiryTool,
};
void buildTokenRequest;
void renderRequest;
