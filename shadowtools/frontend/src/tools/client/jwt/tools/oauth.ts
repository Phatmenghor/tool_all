/* OAuth 2.0 and OpenID Connect: request builders, PKCE, inspectors, validators and flow simulators. Nothing here contacts a server. */
import { Opts } from "../../shared/opts";
import { checkClaims, ck, humanDuration, verdictOf, type Check } from "../core/claims";
import { decodeReport, timeClaims } from "../core/decode";
import { failErr } from "../core/errors";
import { FX_HS_SECRET, FX_NOW } from "../core/fixtures";
import { parseCompact, verifyCompact, isObject, type JsonObject } from "../core/jwt";
import {
  FX_ACCESS_JWT,
  FX_ACCESS_TOKEN_VALUE,
  FX_ID_TOKEN,
  FX_ID_TOKEN_BAD,
  FX_ID_TOKEN_ES256,
  FX_OPAQUE_TOKEN,
} from "../core/oauth-fixtures";
import {
  CONTROL,
  OIDC_SCOPES,
  RISKY_SCOPES,
  SCOPE_TOKEN,
  checkValue,
  classifyToken,
  cleanUrl,
  entropyPerChar,
  flowOpts,
  isValidVerifier,
  jsonFrom,
  mask,
  otool,
  parseExtra,
  pct,
  pkceChallenge,
  randomB64u,
  randomVerifier,
  runFlow,
  shq,
  splitScopes,
  withQuery,
  type FlowKind,
} from "../core/oauth";
import { bool, decodeOnly, form, num, select, text, textarea, type JwtTool, type Pair, type SampleValues } from "../core/spec";
import { halfHash, nowOf } from "../core/token-build";

const P = (en: string, kh: string): Pair => [en, kh];
const NOW = String(FX_NOW + 100);
const AUTH_EP = "https://issuer.example.test/authorize";
const TOKEN_EP = "https://issuer.example.test/token";
const REDIRECT = "https://app.example.test/callback";
const RFC_VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const RFC_CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
const LIMIT_SIM = P(
  "A teaching simulation on an imaginary in-memory server with fake issuer https://issuer.example.test. It shows the protocol rules, not your provider's behaviour.",
  "ការក្លែងធ្វើសម្រាប់បង្រៀនលើម៉ាស៊ីនមេស្រមើស្រមៃក្នុងអង្គចងចាំ ជាមួយអ្នកចេញក្លែងក្លាយ https://issuer.example.test។ វាបង្ហាញច្បាប់ពិធីការ មិនមែនឥរិយាបថរបស់អ្នកផ្តល់សេវារបស់អ្នកទេ។",
);

// ------------------------------------------------------------------------------------------ token inspectors
const AT_REQUIRED = ["iss", "exp", "aud", "sub", "client_id", "iat", "jti"];

function tokenInspector(refresh: boolean): JwtTool {
  return otool({
    nameKh: refresh ? "កម្មវិធីពិនិត្យ OAuth Refresh Token" : "កម្មវិធីពិនិត្យ OAuth Access Token",
    family: "oauth",
    overview: refresh
      ? P(
          "Tells whether a refresh token is an opaque handle or a readable JWT and what that means for its safety.",
          "ប្រាប់ថា refresh token ជា handle opaque ឬ JWT ដែលអាចអានបាន និងអត្ថន័យសម្រាប់សុវត្ថិភាពរបស់វា។",
        )
      : P(
          "Inspects an OAuth access token: a JWT is decoded (not verified) and checked against RFC 9068; an opaque value is classified.",
          "ពិនិត្យ OAuth access token៖ JWT ត្រូវបានឌិកូដ (មិនផ្ទៀងផ្ទាត់) ហើយពិនិត្យតាម RFC 9068; តម្លៃ opaque ត្រូវបានចាត់ថ្នាក់។",
        ),
    purpose: refresh
      ? P(
          "Refresh tokens are long-lived credentials and are usually opaque. A JWT refresh token exposes claims to anyone who sees it.",
          "Refresh token ជាអត្តសញ្ញាណរយៈពេលវែង ហើយភាគច្រើនជា opaque។ Refresh token ជា JWT បង្ហាញ claims ដល់អ្នកដែលឃើញវា។",
        )
      : P(
          "Shows what the client can learn from an access token and what only the issuer can answer.",
          "បង្ហាញអ្វីដែល client អាចរៀនពី access token និងអ្វីដែលមានតែអ្នកចេញអាចឆ្លើយ។",
        ),
    whenToUse: P(
      "Use it while debugging 401 or 403 responses, or when reviewing what your provider issues.",
      "ប្រើពេលដោះស្រាយ 401 ឬ 403 ឬពេលត្រួតពិនិត្យអ្វីដែលអ្នកផ្តល់សេវារបស់អ្នកចេញ។",
    ),
    useCase: refresh
      ? P(
          "Confirm a provider's refresh token is opaque and has enough randomness.",
          "បញ្ជាក់ថា refresh token របស់អ្នកផ្តល់សេវាជា opaque និងមានភាពចៃដន្យគ្រប់គ្រាន់។",
        )
      : P(
          "See which scopes and audience an API token carries and when it expires.",
          "មើល scope និង audience ដែល API token មាន និងពេលវាផុតកំណត់។",
        ),
    options: [textarea("token", { required: true }), text("now", "")],
    run: form((o) => {
      const token = o.str("token", null, true) ?? "";
      const now = nowOf(o);
      const kind = classifyToken(token);
      const clean = token.trim().replace(/^bearer\s+/i, "");
      if (kind.kind !== "jwt") {
        const ent = entropyPerChar(clean);
        const notes = [kind.note];
        if (clean.length < 20)
          notes.push(
            "Shorter than 20 characters: too short to be unguessable (RFC 6749 10.10 asks for a negligible guessing probability).",
          );
        if (refresh) notes.push("An opaque refresh token is the recommended form: its meaning stays on the server.");
        return {
          verification: decodeOnly(),
          kind: kind.kind,
          preview: mask(clean),
          length: clean.length,
          entropyBitsPerChar: Number(ent.toFixed(2)),
          notes,
        };
      }
      const d = decodeReport(clean, now);
      const p = (isObject(d.payload) ? d.payload : {}) as JsonObject;
      const checks: Check[] = [];
      const typ = String(d.header.typ ?? "");
      checks.push(
        /^(application\/)?at\+jwt$/i.test(typ)
          ? ck("typ", "pass", `typ is ${typ}, the RFC 9068 access token type.`)
          : ck("typ", "info", `typ is ${JSON.stringify(typ)}; RFC 9068 access tokens use at+jwt.`),
      );
      if (!refresh)
        for (const c of AT_REQUIRED)
          checks.push(
            c in p
              ? ck(`claim-${c}`, "pass", `${c} is present.`)
              : ck(`claim-${c}`, "warn", `${c} is missing (required by RFC 9068 for JWT access tokens).`),
          );
      const scopes = typeof p.scope === "string" ? p.scope.split(/ +/).filter(Boolean) : Array.isArray(p.scp) ? p.scp : [];
      if (refresh)
        checks.push(
          ck(
            "refresh-jwt",
            "warn",
            "This refresh token is a readable JWT: anything inside it is visible to the client and to anyone who steals it. Prefer opaque values.",
          ),
        );
      return {
        verification: decodeOnly(),
        kind: "jwt",
        header: d.header,
        payload: d.payload,
        times: d.times,
        scopes,
        checks,
        warnings: d.warnings,
      };
    }),
    samples: refresh
      ? [
          { token: FX_OPAQUE_TOKEN, now: NOW },
          { token: FX_ACCESS_JWT, now: NOW },
        ]
      : [
          { token: FX_ACCESS_JWT, now: NOW },
          { token: FX_OPAQUE_TOKEN, now: NOW },
        ],
    related: refresh ? "oauth-access-token-inspector" : "oauth-refresh-token-inspector",
    limits: P(
      "Decode only. Whether a token is valid, revoked or accepted is known only to the issuer (introspection) or to a verifier holding the key.",
      "ឌិកូដតែប៉ុណ្ណោះ។ ថា token ត្រឹមត្រូវ ត្រូវបានដកហូត ឬទទួលយក គឺដឹងតែដោយអ្នកចេញ (introspection) ឬអ្នកផ្ទៀងផ្ទាត់ដែលមានកូនសោ។",
    ),
    verifyCommand: 'curl -s -u "$CLIENT_ID:$CLIENT_SECRET" -d "token=$TOKEN" https://issuer.example.test/introspect',
    verifyLabel: P("Ask the issuer whether the token is active (RFC 7662)", "សួរអ្នកចេញថា token នៅសកម្មឬអត់ (RFC 7662)"),
  });
}

const tokenResponseViewer = otool({
  nameKh: "កម្មវិធីមើលការឆ្លើយតប OAuth Token",
  family: "oauth",
  overview: P(
    "Reads a token endpoint response, checks it against RFC 6749 section 5 and shows each token without printing it in full.",
    "អានការឆ្លើយតបរបស់ token endpoint ពិនិត្យតាម RFC 6749 ផ្នែក 5 ហើយបង្ហាញ token នីមួយៗដោយមិនបោះពុម្ពទាំងស្រុង។",
  ),
  purpose: P(
    "Finds missing token_type, bad expires_in and error responses, and decodes JWT-shaped tokens without verifying them.",
    "រកឃើញ token_type ដែលបាត់ expires_in ខុស និងការឆ្លើយតបកំហុស ហើយឌិកូដ token ទម្រង់ JWT ដោយមិនផ្ទៀងផ្ទាត់។",
  ),
  whenToUse: P(
    "Use it on a pasted response from curl or your browser's network tab.",
    "ប្រើលើការឆ្លើយតបដែលបិទភ្ជាប់ពី curl ឬផ្ទាំងបណ្តាញរបស់កម្មវិធីរុករក។",
  ),
  useCase: P(
    "Work out why a login returns no refresh token: the scope lacks offline_access.",
    "រកមូលហេតុដែលការចូលមិនផ្តល់ refresh token៖ scope ខ្វះ offline_access។",
  ),
  options: [textarea("response", { required: true }), text("now", "")],
  run: form((o) => {
    const r = jsonFrom(o.str("response", null, true), "The response");
    const now = nowOf(o);
    const checks: Check[] = [];
    if (typeof r.error === "string") {
      checks.push(
        ck(
          "error",
          "fail",
          `Error response: ${r.error}${typeof r.error_description === "string" ? ` - ${r.error_description.slice(0, 160)}` : ""}.`,
        ),
      );
      const known = [
        "invalid_request",
        "invalid_client",
        "invalid_grant",
        "unauthorized_client",
        "unsupported_grant_type",
        "invalid_scope",
        "authorization_pending",
        "slow_down",
        "access_denied",
        "expired_token",
      ];
      checks.push(
        known.includes(r.error)
          ? ck("error-code", "info", `${r.error} is a registered error code.`)
          : ck("error-code", "warn", `${r.error} is not a registered OAuth error code.`),
      );
      return { verification: decodeOnly(), isError: true, checks };
    }
    checks.push(
      typeof r.access_token === "string" && r.access_token
        ? ck("access_token", "pass", "access_token is present.")
        : ck("access_token", "fail", "access_token is missing."),
    );
    checks.push(
      typeof r.token_type === "string"
        ? r.token_type.toLowerCase() === "bearer"
          ? ck("token_type", "pass", "token_type is Bearer.")
          : ck("token_type", "info", `token_type is ${r.token_type}.`)
        : ck("token_type", "fail", "token_type is missing (REQUIRED by RFC 6749 5.1)."),
    );
    if ("expires_in" in r)
      checks.push(
        typeof r.expires_in === "number" && r.expires_in > 0
          ? ck("expires_in", "pass", `Access token lives ${humanDuration(r.expires_in)}.`)
          : ck("expires_in", "fail", "expires_in must be a positive number of seconds."),
      );
    else checks.push(ck("expires_in", "warn", "expires_in is absent: the lifetime is unknown to the client."));
    if (!("refresh_token" in r))
      checks.push(
        ck(
          "refresh_token",
          "info",
          "No refresh_token: normal for client credentials; for user flows request offline_access where the provider requires it.",
        ),
      );
    if (typeof r.scope === "string") checks.push(ck("scope", "info", `Granted scope: ${r.scope}`));
    const tokens: Record<string, unknown> = {};
    for (const k of ["access_token", "refresh_token", "id_token"]) {
      const v = r[k];
      if (typeof v !== "string") continue;
      const kind = classifyToken(v);
      tokens[k] =
        kind.kind === "jwt"
          ? { kind: "jwt", preview: mask(v), header: parseCompact(v).header, times: timeClaims(parseCompact(v).payload, now) }
          : { kind: kind.kind, preview: mask(v) };
    }
    if ("id_token" in r && !(typeof r.scope === "string" && r.scope.split(" ").includes("openid")))
      checks.push(ck("id_token-scope", "warn", "An id_token came back but the granted scope does not list openid."));
    checks.push(
      ck(
        "transport",
        "info",
        "The response must be sent with Cache-Control: no-store and Pragma: no-cache (RFC 6749 5.1); check the headers separately.",
      ),
    );
    return { verification: decodeOnly(), isError: false, verdict: verdictOf(checks).verdict, tokens, checks };
  }),
  samples: [
    {
      response: JSON.stringify({
        access_token: FX_ACCESS_JWT,
        token_type: "Bearer",
        expires_in: 900,
        id_token: FX_ID_TOKEN,
        scope: "openid read:profile",
      }),
      now: NOW,
    },
    { response: '{"error":"invalid_grant","error_description":"The authorization code has expired."}' },
  ],
  related: "oauth-access-token-inspector",
  limits: P(
    "Headers are not part of a pasted body, so cache headers cannot be checked here.",
    "header មិនស្ថិតក្នុងតួដែលបិទភ្ជាប់ ដូច្នេះមិនអាចពិនិត្យ header cache នៅទីនេះបានទេ។",
  ),
});

const scopeInspector = otool({
  nameKh: "កម្មវិធីពិនិត្យ OAuth Scope",
  family: "oauth",
  overview: P(
    "Splits a scope string, validates its syntax, explains OIDC scopes and flags risky or duplicated values.",
    "បំបែកខ្សែ scope ផ្ទៀងផ្ទាត់វាក្យសម្ព័ន្ធ ពន្យល់ scope របស់ OIDC និងដាក់ទង់តម្លៃប្រថុយប្រថាន ឬស្ទួន។",
  ),
  purpose: P(
    "Least privilege starts with reading exactly what a client asks for; optionally compare requested against granted.",
    "ឯកសិទ្ធិតិចបំផុតចាប់ផ្តើមពីការអានអ្វីដែល client សុំឱ្យច្បាស់ ហើយប្រៀបធៀបអ្វីដែលបានសុំជាមួយអ្វីដែលបានផ្តល់។",
  ),
  whenToUse: P(
    "Use it in a consent-screen review or when an API returns insufficient_scope.",
    "ប្រើក្នុងការត្រួតពិនិត្យអេក្រង់ការយល់ព្រម ឬពេល API ត្រឡប់ insufficient_scope។",
  ),
  useCase: P(
    "Spot that a mobile app requests admin when it only needs read:profile.",
    "រកឃើញថាកម្មវិធីទូរស័ព្ទសុំ admin ទោះត្រូវការតែ read:profile។",
  ),
  options: [
    textarea("scope", { required: true }),
    text("granted", "", {
      label: P("Granted scope (optional)", "scope ដែលបានផ្តល់ (ជាជម្រើស)"),
      help: P("The scope the server returned, to compare with the requested one.", "scope ដែលម៉ាស៊ីនមេត្រឡប់ ដើម្បីប្រៀបធៀបជាមួយ scope ដែលបានសុំ។"),
    }),
  ],
  run: form((o) => {
    const list = splitScopes(o.str("scope", null, true) ?? "");
    const seen = new Set<string>();
    const rows = list.map((s) => {
      const notes: string[] = [];
      if (!SCOPE_TOKEN.test(s)) notes.push("Contains characters not allowed in a scope token (RFC 6749 3.3).");
      if (seen.has(s)) notes.push("Duplicate.");
      seen.add(s);
      if (OIDC_SCOPES[s]) notes.push(OIDC_SCOPES[s]);
      for (const [re, msg] of RISKY_SCOPES) if (re.test(s)) notes.push(msg);
      return { scope: s, standard: s in OIDC_SCOPES, notes };
    });
    const out: Record<string, unknown> = { count: list.length, unique: seen.size, openid: seen.has("openid"), scopes: rows };
    const hints: string[] = [];
    if (seen.has("offline_access") && !seen.has("openid")) hints.push("offline_access is defined by OIDC and normally accompanies openid.");
    if (!seen.has("openid") && ["profile", "email", "address", "phone"].some((s) => seen.has(s)))
      hints.push("profile/email/address/phone only have meaning together with openid.");
    out.hints = hints;
    const granted = o.str("granted", "") ?? "";
    if (granted.trim()) {
      const g = new Set(splitScopes(granted));
      out.comparison = {
        requestedOnly: [...seen].filter((s) => !g.has(s)),
        grantedOnly: [...g].filter((s) => !seen.has(s)),
        note: "A server may grant fewer scopes than requested (RFC 6749 3.3); the client must use the granted scope.",
      };
    }
    return out;
  }),
  samples: [
    { scope: "openid profile email offline_access" },
    { scope: "read:profile admin write:orders read:profile", granted: "read:profile" },
  ],
  related: "oauth-authorization-request-builder",
});

// ------------------------------------------------------------------------------------------ authorization request
const RESPONSE_TYPES = ["code", "code id_token", "id_token", "token"] as const;
const authOptions = [
  textarea("authEndpoint", { required: true, label: undefined }),
  text("clientId", "demo-client"),
  text("redirectUri", REDIRECT, { required: true }),
  text("scope", "openid profile"),
  select("responseType", RESPONSE_TYPES, "code"),
  text("state", ""),
  text("nonce", ""),
  text("codeVerifier", ""),
  select("codeMethod", ["S256", "plain", "none"], "S256"),
  select("prompt", ["", "none", "login", "consent", "select_account"], ""),
  select("responseMode", ["", "query", "fragment", "form_post"], ""),
  textarea("extraParams"),
];
async function buildAuth(o: Opts) {
  const ep = cleanUrl(o.str("authEndpoint", null, true), "authEndpoint")!;
  const clientId = checkValue(o.str("clientId", "demo-client") ?? "demo-client", "clientId", 256);
  const redirect = cleanUrl(o.str("redirectUri", null, true), "redirectUri")!;
  const scope = splitScopes(o.str("scope", "") ?? "").join(" ");
  const rt = o.choice("responseType", RESPONSE_TYPES, "code");
  const state = checkValue(o.str("state", "") ?? "", "state", 512);
  const nonce = checkValue(o.str("nonce", "") ?? "", "nonce", 512);
  const method = o.choice("codeMethod", ["S256", "plain", "none"] as const, "S256");
  const verifier = o.str("codeVerifier", "") ?? "";
  const params: [string, string][] = [
    ["response_type", rt],
    ["client_id", clientId],
    ["redirect_uri", redirect.toString()],
  ];
  if (scope) params.push(["scope", scope]);
  if (state) params.push(["state", state]);
  if (nonce) params.push(["nonce", nonce]);
  const checks: Check[] = [];
  if (method !== "none") {
    if (!verifier)
      failErr("badOption", {
        name: "codeVerifier",
        reason: "give a verifier (use the PKCE verifier generator) or set the challenge method to none",
      });
    params.push(["code_challenge", await pkceChallenge(verifier, method)], ["code_challenge_method", method]);
  }
  const prompt = o.str("prompt", "") ?? "";
  if (prompt) params.push(["prompt", prompt]);
  const mode = o.str("responseMode", "") ?? "";
  if (mode) params.push(["response_mode", mode]);
  const extra = parseExtra(o.str("extraParams", ""));
  params.push(...extra);
  const oidc = scope.split(" ").includes("openid");
  checks.push(
    state
      ? ck("state", "pass", "state is set: verify it on return to stop CSRF.")
      : ck("state", "warn", "No state: the callback cannot be tied to this request (CSRF risk) unless PKCE or another binding is used."),
  );
  checks.push(
    rt === "code"
      ? ck("response_type", "pass", "Authorization code flow.")
      : ck(
          "response_type",
          "warn",
          `response_type ${rt} returns tokens in the front channel; OAuth 2.1 removes the implicit flow. Use code with PKCE.`,
        ),
  );
  if (rt === "code")
    checks.push(
      method === "S256"
        ? ck("pkce", "pass", "PKCE with S256.")
        : method === "plain"
          ? ck("pkce", "warn", "PKCE method plain exposes the verifier; use S256.")
          : ck("pkce", "warn", "No PKCE: required for public clients and recommended for all (RFC 9700)."),
    );
  if (oidc && !nonce && rt !== "code") checks.push(ck("nonce", "fail", "OIDC implicit and hybrid flows require a nonce."));
  else if (oidc && !nonce) checks.push(ck("nonce", "info", "A nonce is recommended with openid: it binds the ID token to this request."));
  if (redirect.protocol === "http:") checks.push(ck("redirect", "warn", "http redirect URI on localhost: fine for development only."));
  if (prompt === "none" && !oidc) checks.push(ck("prompt", "warn", "prompt=none is an OIDC parameter."));
  if (mode === "form_post" && rt === "code")
    checks.push(ck("response_mode", "info", "form_post makes the provider POST the result to your redirect URI."));
  return { url: withQuery(ep, params), params, checks, ep };
}

const authUrlGenerator = otool({
  nameKh: "កម្មវិធីបង្កើត OAuth Authorization URL",
  family: "oauth",
  overview: P(
    "Builds a correct authorization request URL with every value percent-encoded and unsafe input refused.",
    "បង្កើត URL សំណើ authorization ត្រឹមត្រូវ ដោយតម្លៃទាំងអស់ត្រូវបាន percent-encode និងបដិសេធធាតុចូលមិនមានសុវត្ថិភាព។",
  ),
  purpose: P(
    "Hand-built authorization URLs break on spaces in scope and on unencoded redirect URIs; this encodes per RFC 3986.",
    "URL authorization ដែលសរសេរដោយដៃខូចដោយសារដកឃ្លាក្នុង scope និង redirect URI មិនបាន encode; ឧបករណ៍នេះ encode តាម RFC 3986។",
  ),
  whenToUse: P(
    "Use it to test a provider configuration or to craft a login link for a demo.",
    "ប្រើដើម្បីសាកល្បងការកំណត់អ្នកផ្តល់សេវា ឬបង្កើតតំណចូលសម្រាប់ការបង្ហាញ។",
  ),
  useCase: P(
    "Produce the authorization link with S256 PKCE for the RFC 7636 example verifier.",
    "បង្កើតតំណ authorization ជាមួយ PKCE S256 សម្រាប់ verifier ឧទាហរណ៍ RFC 7636។",
  ),
  options: authOptions.map((x) => (x.name === "authEndpoint" ? text("authEndpoint", AUTH_EP, { required: true }) : x)),
  run: form(async (o) => {
    const r = await buildAuth(o);
    return {
      url: r.url,
      notice: "Open this URL in a browser to start the flow. Nothing was sent anywhere.",
      warnings: r.checks.filter((c) => c.status !== "pass" && c.status !== "info").map((c) => c.message),
    };
  }),
  samples: [
    {
      authEndpoint: AUTH_EP,
      clientId: "demo-client",
      redirectUri: REDIRECT,
      scope: "openid profile",
      state: "af0ifjsldkj",
      nonce: "n-0S6_WzA2Mj",
      codeVerifier: RFC_VERIFIER,
    },
    {
      authEndpoint: AUTH_EP,
      clientId: "spa client",
      redirectUri: REDIRECT,
      scope: "read:profile write:profile",
      state: "xyz",
      codeMethod: "none",
      extraParams: "audience=https://api.example.test\nlogin_hint=a b@example.test",
    },
  ],
  related: "oauth-authorization-request-builder",
  limits: P(
    "It does not know your provider's registered redirect URIs; the server rejects an unregistered one.",
    "វាមិនស្គាល់ redirect URI ដែលបានចុះឈ្មោះរបស់អ្នកផ្តល់សេវាទេ; ម៉ាស៊ីនមេបដិសេធ URI ដែលមិនបានចុះឈ្មោះ។",
  ),
});

const authRequestBuilder = otool({
  ...authUrlGenerator,
  nameKh: "កម្មវិធីបង្កើតសំណើ OAuth Authorization",
  overview: P(
    "Builds the whole authorization request: parameter table, URL, raw HTTP request, pushed-request (PAR) body and a security review.",
    "បង្កើតសំណើ authorization ទាំងមូល៖ តារាងប៉ារ៉ាម៉ែត្រ URL សំណើ HTTP ឆៅ តួសំណើ PAR និងការត្រួតពិនិត្យសុវត្ថិភាព។",
  ),
  useCase: P(
    "Review a SPA login request for missing PKCE and state before shipping.",
    "ត្រួតពិនិត្យសំណើចូលរបស់ SPA ដែលខ្វះ PKCE និង state មុនចេញផ្សាយ។",
  ),
  run: form(async (o) => {
    const r = await buildAuth(o);
    const q = r.params.map(([k, v]) => `${pct(k)}=${pct(v)}`).join("&");
    const u = new URL(r.url);
    return {
      verdict: verdictOf(r.checks).verdict,
      url: r.url,
      parameters: Object.fromEntries(r.params),
      http: `GET ${u.pathname}${u.search} HTTP/1.1\nHost: ${u.host}`,
      pushedAuthorizationRequest: {
        note: "RFC 9126: POST these parameters to the pushed_authorization_request_endpoint instead of exposing them in the URL.",
        body: q,
      },
      checks: r.checks,
    };
  }),
  related: "oauth-authorization-url-generator",
});

// ------------------------------------------------------------------------------------------ token endpoint requests
const GRANTS = ["authorization_code", "refresh_token", "client_credentials", "urn:ietf:params:oauth:grant-type:device_code"] as const;
const CLIENT_AUTH = ["client_secret_basic", "client_secret_post", "none", "private_key_jwt"] as const;

function requestFor(endpoint: string, params: [string, string][], auth: (typeof CLIENT_AUTH)[number], clientId: string) {
  const body = [...params];
  const lines = [`CLIENT_ID=${shq(clientId)}`, "CLIENT_SECRET='<your-client-secret>'   # placeholder: load it from your secret store"];
  const headers = ["Content-Type: application/x-www-form-urlencoded", "Accept: application/json"];
  const curl: string[] = [`curl -sS -X POST ${shq(endpoint)}`, `  -H ${shq(headers[0])}`, `  -H ${shq(headers[1])}`];
  let httpAuth = "";
  if (auth === "client_secret_basic") {
    curl.push('  -u "$CLIENT_ID:$CLIENT_SECRET"');
    httpAuth = "Authorization: Basic <base64(urlencode(client_id):urlencode(client_secret))>\n";
  } else {
    body.unshift(["client_id", clientId]);
    if (auth === "client_secret_post") {
      body.push(["client_secret", "$CLIENT_SECRET"]);
    }
    if (auth === "private_key_jwt")
      body.push(
        ["client_assertion_type", "urn:ietf:params:oauth:client-assertion-type:jwt-bearer"],
        ["client_assertion", "<signed client assertion JWT>"],
      );
  }
  for (const [k, v] of body)
    curl.push(v === "$CLIENT_SECRET" ? `  --data-urlencode "${k}=$CLIENT_SECRET"` : `  --data-urlencode ${shq(`${k}=${v}`)}`);
  const u = new URL(endpoint);
  const formBody = body.map(([k, v]) => `${pct(k)}=${v.startsWith("<") || v === "$CLIENT_SECRET" ? v : pct(v)}`).join("&");
  const http = `POST ${u.pathname}${u.search} HTTP/1.1\nHost: ${u.host}\n${httpAuth}Content-Type: application/x-www-form-urlencoded\nAccept: application/json\n\n${formBody}`;
  return {
    curl: [...(auth === "none" ? [lines[0]] : lines), ...curl]
      .join(" \\\n")
      .replace(/\\\n(CLIENT_SECRET|curl)/, "\n$1")
      .replace(/(CLIENT_ID=[^\n]*) \\\n/, "$1\n"),
    http,
    body,
  };
}
const authNotes = (a: string) => [
  a === "client_secret_basic"
    ? "Client ID and secret are form-urlencoded and then Base64 encoded (RFC 6749 2.3.1); curl -u does the Base64 step."
    : a === "none"
      ? "Public client: no secret; PKCE protects the code."
      : "Use a placeholder; the real secret is never written into the request text.",
  "Send this from a server or a trusted device, never from code that a user can read when it contains a secret.",
];

const tokenRequestBuilder = otool({
  nameKh: "កម្មវិធីបង្កើតសំណើ OAuth Token",
  family: "oauth",
  overview: P(
    "Builds a token endpoint request for authorization code, refresh, client credentials or device grants, as curl and raw HTTP.",
    "បង្កើតសំណើ token endpoint សម្រាប់ grant authorization code, refresh, client credentials ឬ device ជា curl និង HTTP ឆៅ។",
  ),
  purpose: P(
    "Gets the parameter names, encoding and client authentication right; the client secret stays a placeholder.",
    "ធ្វើឱ្យឈ្មោះប៉ារ៉ាម៉ែត្រ ការអ៊ិនកូដ និងការផ្ទៀងផ្ទាត់ client ត្រឹមត្រូវ; សម្ងាត់ client នៅតែជាកន្លែងដាក់។",
  ),
  whenToUse: P("Use it to test a provider with curl before writing code.", "ប្រើដើម្បីសាកល្បងអ្នកផ្តល់សេវាដោយ curl មុនសរសេរកូដ។"),
  useCase: P("Exchange an authorization code with PKCE from a public client.", "ប្តូរ authorization code ជាមួយ PKCE ពី public client។"),
  options: [
    text("tokenEndpoint", TOKEN_EP, { required: true }),
    text("clientId", "demo-client"),
    select("grantType", GRANTS, "authorization_code"),
    select("clientAuth", CLIENT_AUTH, "none"),
    text("code", ""),
    text("redirectUri", REDIRECT),
    text("codeVerifier", ""),
    text("refreshToken", ""),
    text("scope", ""),
  ],
  run: form((o) => {
    const ep = cleanUrl(o.str("tokenEndpoint", null, true), "tokenEndpoint")!.toString();
    const grant = o.choice("grantType", GRANTS, "authorization_code");
    const params: [string, string][] = [["grant_type", grant]];
    const need = (name: string, key: string) => {
      const v = checkValue(o.str(name, "") ?? "", name);
      if (!v) failErr("badOption", { name, reason: `${key} is required for ${grant}` });
      params.push([key, v]);
    };
    if (grant === "authorization_code") {
      need("code", "code");
      params.push(["redirect_uri", cleanUrl(o.str("redirectUri", null, true), "redirectUri")!.toString()]);
      const v = o.str("codeVerifier", "") ?? "";
      if (v) {
        if (!isValidVerifier(v))
          failErr("badOption", { name: "codeVerifier", reason: "must be 43-128 characters from A-Z a-z 0-9 - . _ ~" });
        params.push(["code_verifier", v]);
      }
    } else if (grant === "refresh_token") need("refreshToken", "refresh_token");
    else if (grant.includes("device_code")) need("code", "device_code");
    const scope = o.str("scope", "") ?? "";
    if (scope && grant !== "authorization_code") params.push(["scope", splitScopes(scope).join(" ")]);
    const auth = o.choice("clientAuth", CLIENT_AUTH, "none");
    const r = requestFor(ep, params, auth, checkValue(o.str("clientId", "demo-client") ?? "demo-client", "clientId", 256));
    return { endpoint: ep, grantType: grant, clientAuthentication: auth, curl: r.curl, http: r.http, notes: authNotes(auth) };
  }),
  samples: [
    {
      tokenEndpoint: TOKEN_EP,
      grantType: "authorization_code",
      code: "SplxlOBeZQQYbYS6WxSbIA",
      redirectUri: REDIRECT,
      codeVerifier: RFC_VERIFIER,
      clientAuth: "none",
    },
    {
      tokenEndpoint: TOKEN_EP,
      grantType: "refresh_token",
      refreshToken: "tGzv3JOkF0XG5Qx2TlKWIA",
      scope: "read:profile",
      clientAuth: "client_secret_basic",
    },
  ],
  related: "oauth-client-credentials-request-generator",
  limits: P(
    "It only writes the request text; it cannot send it (browsers block cross-origin calls to most token endpoints).",
    "វាសរសេរតែអត្ថបទសំណើ; វាមិនអាចផ្ញើបានទេ (កម្មវិធីរុករកទប់ស្កាត់ការហៅ cross-origin ទៅ token endpoint ភាគច្រើន)។",
  ),
});

function simpleRequest(
  nameKh: string,
  en: Pair,
  kh: Pair,
  use: Pair,
  extraParams: JwtTool["options"],
  build: (o: Opts) => [string, string][],
  endpointName: string,
  endpointDef: string,
  rel: string,
  samples: SampleValues[],
): JwtTool {
  return otool({
    nameKh,
    family: "oauth",
    overview: en,
    purpose: kh,
    whenToUse: P("Use it to script or test the call with curl.", "ប្រើដើម្បីសរសេរស្គ្រីប ឬសាកល្បងការហៅដោយ curl។"),
    useCase: use,
    options: [
      text(endpointName, endpointDef, { required: true }),
      text("clientId", "demo-client"),
      select("clientAuth", ["client_secret_basic", "client_secret_post", "private_key_jwt"], "client_secret_basic"),
      ...extraParams,
    ],
    run: form((o) => {
      const ep = cleanUrl(o.str(endpointName, null, true), endpointName)!.toString();
      const auth = o.choice("clientAuth", ["client_secret_basic", "client_secret_post", "private_key_jwt"] as const, "client_secret_basic");
      const r = requestFor(ep, build(o), auth, checkValue(o.str("clientId", "demo-client") ?? "demo-client", "clientId", 256));
      return { endpoint: ep, clientAuthentication: auth, curl: r.curl, http: r.http, notes: authNotes(auth) };
    }),
    samples: samples as unknown as JwtTool["samples"],
    related: rel,
    limits: P(
      "Writes the request only; the secret is a placeholder and nothing is sent.",
      "សរសេរតែសំណើ; សម្ងាត់ជាកន្លែងដាក់ ហើយគ្មានអ្វីត្រូវបានផ្ញើទេ។",
    ),
  });
}
const tokenField = (name: string, key: string, o: Opts): [string, string] => {
  const v = checkValue(o.str(name, "") ?? "", name, 8192);
  if (!v) failErr("badOption", { name, reason: "a token is required" });
  return [key, v];
};
const tokenArg = text("token", "", {
  required: true,
  label: P("Token", "Token"),
  help: P("The access or refresh token to send. Treat it as a secret.", "access ឬ refresh token ដែលត្រូវផ្ញើ។ ចាត់ទុកវាជាសម្ងាត់។"),
});
const hint = select("tokenTypeHint", ["", "access_token", "refresh_token"], "");
const introspection = simpleRequest(
  "កម្មវិធីបង្កើតសំណើ Token Introspection",
  P(
    "Builds an RFC 7662 introspection request so a resource server can ask the issuer whether an opaque token is active.",
    "បង្កើតសំណើ introspection តាម RFC 7662 ដើម្បីឱ្យ resource server សួរអ្នកចេញថា token opaque នៅសកម្មឬអត់។",
  ),
  P(
    "Only the issuer knows if an opaque token is revoked; introspection is the authoritative answer.",
    "មានតែអ្នកចេញដែលដឹងថា token opaque ត្រូវបានដកហូតឬអត់; introspection ជាចម្លើយដែលមានសិទ្ធិអំណាច។",
  ),
  P("Check a bearer token before honouring a payment API call.", "ពិនិត្យ bearer token មុនទទួលយកការហៅ API ទូទាត់។"),
  [tokenArg, hint],
  (o) => [
    tokenField("token", "token", o),
    ...(o.str("tokenTypeHint", "") ? ([["token_type_hint", o.str("tokenTypeHint", "") ?? ""]] as [string, string][]) : []),
  ],
  "introspectionEndpoint",
  "https://issuer.example.test/introspect",
  "oauth-token-revocation-request-generator",
  [
    { introspectionEndpoint: "https://issuer.example.test/introspect", token: "2YotnFZFEjr1zCsicMWpAA", tokenTypeHint: "access_token" },
    { introspectionEndpoint: "https://issuer.example.test/introspect", token: "tGzv3JOkF0XG5Qx2TlKWIA", clientAuth: "client_secret_post" },
  ],
);
const revocation = simpleRequest(
  "កម្មវិធីបង្កើតសំណើ Token Revocation",
  P(
    "Builds an RFC 7009 revocation request that invalidates an access or refresh token at logout.",
    "បង្កើតសំណើ revocation តាម RFC 7009 ដែលធ្វើឱ្យ access ឬ refresh token អស់សុពលភាពពេលចាកចេញ។",
  ),
  P(
    "Logging out locally is not enough: a stolen refresh token still works until it is revoked.",
    "ការចាកចេញក្នុងស្រុកមិនគ្រប់គ្រាន់ទេ៖ refresh token ដែលត្រូវបានលួចនៅតែប្រើបានរហូតទាល់តែត្រូវបានដកហូត។",
  ),
  P("Revoke the refresh token when a user signs out of a mobile app.", "ដកហូត refresh token ពេលអ្នកប្រើចាកចេញពីកម្មវិធីទូរស័ព្ទ។"),
  [tokenArg, hint],
  (o) => [
    tokenField("token", "token", o),
    ...(o.str("tokenTypeHint", "") ? ([["token_type_hint", o.str("tokenTypeHint", "") ?? ""]] as [string, string][]) : []),
  ],
  "revocationEndpoint",
  "https://issuer.example.test/revoke",
  "oauth-token-introspection-request-generator",
  [
    { revocationEndpoint: "https://issuer.example.test/revoke", token: "tGzv3JOkF0XG5Qx2TlKWIA", tokenTypeHint: "refresh_token" },
    { revocationEndpoint: "https://issuer.example.test/revoke", token: "2YotnFZFEjr1zCsicMWpAA", clientAuth: "client_secret_post" },
  ],
);
const clientCredentials = simpleRequest(
  "កម្មវិធីបង្កើតសំណើ Client Credentials",
  P(
    "Builds a client credentials grant request (RFC 6749 4.4) for machine-to-machine access.",
    "បង្កើតសំណើ client credentials grant (RFC 6749 4.4) សម្រាប់ការចូលប្រើរវាងម៉ាស៊ីន។",
  ),
  P(
    "Service accounts need no user: the client authenticates and receives an access token directly.",
    "គណនីសេវាមិនត្រូវការអ្នកប្រើ៖ client ផ្ទៀងផ្ទាត់ ហើយទទួល access token ដោយផ្ទាល់។",
  ),
  P("Get a token for a nightly batch job that calls an internal API.", "ទទួល token សម្រាប់ការងារបាច់ពេលយប់ដែលហៅ API ខាងក្នុង។"),
  [text("scope", "read:data"), text("audience", "")],
  (o) => {
    const out: [string, string][] = [["grant_type", "client_credentials"]];
    const s = o.str("scope", "") ?? "";
    if (s) out.push(["scope", splitScopes(s).join(" ")]);
    const a = checkValue(o.str("audience", "") ?? "", "audience");
    if (a) out.push(["audience", a]);
    return out;
  },
  "tokenEndpoint",
  TOKEN_EP,
  "oauth-client-credentials-flow-simulator",
  [
    { tokenEndpoint: TOKEN_EP, scope: "read:data" },
    { tokenEndpoint: TOKEN_EP, clientAuth: "private_key_jwt", scope: "read:data write:data", audience: "https://api.example.test" },
  ],
);

// ------------------------------------------------------------------------------------------ random values and PKCE
function randomTool(slug: string, nameKh: string, en: Pair, kh: Pair, use: Pair, label: string): JwtTool {
  void slug;
  return otool({
    nameKh,
    family: "oauth",
    overview: en,
    purpose: kh,
    whenToUse: P("Use it for each new authorization request; never reuse a value.", "ប្រើសម្រាប់សំណើ authorization ថ្មីនីមួយៗ កុំប្រើតម្លៃឡើងវិញ។"),
    useCase: use,
    options: [
      num("bytes", 16, 16, 64, {
        label: P("Random bytes", "បៃចៃដន្យ"),
        help: P("Bytes of randomness (16 to 64); 16 gives 128 bits.", "បៃចៃដន្យ (16 ដល់ 64); 16 ផ្តល់ 128 ប៊ីត។"),
      }),
      num("count", 1, 1, 20),
    ],
    run: form((o) => {
      const n = o.int("bytes", 16, 16, 64);
      const values = Array.from({ length: o.int("count", 1, 1, 20) }, () => randomB64u(n));
      return { purpose: label, bits: n * 8, encoding: "base64url", values };
    }),
    samples: [{ bytes: 16 }, { bytes: 32, count: 3 }],
    random: true,
    emitsKeys: true,
    related: "oauth-authorization-request-builder",
    limits: P(
      "Values come from the browser CSPRNG and differ on every run. Store them in the user session, not in the URL history.",
      "តម្លៃមកពី CSPRNG របស់កម្មវិធីរុករក និងខុសគ្នារាល់ពេល។ រក្សាទុកក្នុងសម័យអ្នកប្រើ មិនមែនក្នុងប្រវត្តិ URL ទេ។",
    ),
  });
}
const stateGenerator = randomTool(
  "state",
  "កម្មវិធីបង្កើត OAuth State",
  P(
    "Generates unguessable state values that bind a callback to the user's session.",
    "បង្កើតតម្លៃ state មិនអាចទាយបានដែលភ្ជាប់ callback ទៅសម័យអ្នកប្រើ។",
  ),
  P("state stops cross-site request forgery on the redirect URI.", "state បញ្ឈប់ការក្លែងសំណើឆ្លងគេហទំព័រលើ redirect URI។"),
  P("Create a state before redirecting to the provider and compare it on return.", "បង្កើត state មុនបញ្ជូនទៅអ្នកផ្តល់សេវា ហើយប្រៀបធៀបពេលត្រឡប់។"),
  "state",
);
const nonceGenerator = randomTool(
  "nonce",
  "កម្មវិធីបង្កើត OIDC Nonce",
  P(
    "Generates unguessable nonce values for OpenID Connect authentication requests.",
    "បង្កើតតម្លៃ nonce មិនអាចទាយបានសម្រាប់សំណើផ្ទៀងផ្ទាត់ OpenID Connect។",
  ),
  P(
    "The nonce comes back inside the ID token and ties it to one request, stopping replay.",
    "nonce ត្រឡប់មកក្នុង ID token ហើយភ្ជាប់វាទៅសំណើមួយ បញ្ឈប់ការលេងសាជាថ្មី។",
  ),
  P(
    "Store a nonce in the session and compare it with the ID token's nonce claim.",
    "រក្សាទុក nonce ក្នុងសម័យ ហើយប្រៀបធៀបជាមួយ claim nonce របស់ ID token។",
  ),
  "nonce",
);

const verifierGenerator = otool({
  nameKh: "កម្មវិធីបង្កើត PKCE Code Verifier",
  family: "oauth",
  overview: P(
    "Generates an RFC 7636 code verifier with unbiased random characters and shows its S256 challenge.",
    "បង្កើត code verifier តាម RFC 7636 ដោយតួអក្សរចៃដន្យគ្មានភាពលម្អៀង ហើយបង្ហាញ challenge S256 របស់វា។",
  ),
  purpose: P(
    "The verifier is the secret half of PKCE: the provider only ever sees its hash until the token exchange.",
    "verifier គឺជាពាក់កណ្តាលសម្ងាត់របស់ PKCE៖ អ្នកផ្តល់សេវាឃើញតែ hash របស់វារហូតដល់ការប្តូរ token។",
  ),
  whenToUse: P("Use it for every authorization code request from a public client.", "ប្រើសម្រាប់រាល់សំណើ authorization code ពី public client។"),
  useCase: P("Create a 64 character verifier for a single page app login.", "បង្កើត verifier 64 តួអក្សរសម្រាប់ការចូលកម្មវិធីទំព័រតែមួយ។"),
  options: [num("length", 64, 43, 128)],
  run: form(async (o) => {
    const v = randomVerifier(o.int("length", 64, 43, 128));
    return {
      codeVerifier: v,
      length: v.length,
      codeChallengeS256: await pkceChallenge(v, "S256"),
      method: "S256",
      note: "Keep the verifier in memory or the session; send only the challenge in the authorization request.",
    };
  }),
  samples: [{ length: 43 }, { length: 128 }],
  random: true,
  emitsKeys: true,
  related: "oauth-pkce-code-challenge-generator",
  limits: P("Random on every run; keep it client-side until the token request.", "ចៃដន្យរាល់ពេល; រក្សាវាក្នុង client រហូតដល់សំណើ token។"),
});
const challengeGenerator = otool({
  nameKh: "កម្មវិធីបង្កើត PKCE Code Challenge",
  family: "oauth",
  overview: P(
    "Computes the PKCE code challenge for a verifier: BASE64URL(SHA-256(verifier)) for S256.",
    "គណនា code challenge របស់ PKCE សម្រាប់ verifier៖ BASE64URL(SHA-256(verifier)) សម្រាប់ S256។",
  ),
  purpose: P(
    "Reproduces the transformation your library performs, so you can debug a PKCE mismatch (invalid_grant).",
    "ផលិតឡើងវិញនូវការបម្លែងដែលបណ្ណាល័យរបស់អ្នកធ្វើ ដើម្បីដោះស្រាយ PKCE មិនត្រូវគ្នា (invalid_grant)។",
  ),
  whenToUse: P("Use it when the server says the code_verifier does not match.", "ប្រើពេលម៉ាស៊ីនមេនិយាយថា code_verifier មិនត្រូវគ្នា។"),
  useCase: P("Verify the RFC 7636 Appendix B pair yourself.", "ផ្ទៀងផ្ទាត់គូឧទាហរណ៍ RFC 7636 ឧបសម្ព័ន្ធ B ដោយខ្លួនឯង។"),
  options: [text("codeVerifier", "", { required: true }), select("codeMethod", ["S256", "plain"], "S256")],
  run: form(async (o) => {
    const m = o.choice("codeMethod", ["S256", "plain"] as const, "S256");
    const v = o.str("codeVerifier", null, true) ?? "";
    return {
      codeChallenge: await pkceChallenge(v, m),
      method: m,
      verifierLength: v.length,
      ...(m === "plain" ? { warning: "plain sends the verifier itself; use S256." } : {}),
    };
  }),
  samples: [
    { codeVerifier: RFC_VERIFIER, codeMethod: "S256" },
    { codeVerifier: "a".repeat(43), codeMethod: "plain" },
  ],
  related: "oauth-pkce-validator",
  verifyCommand: "printf %s \"$VERIFIER\" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '='",
  verifyLabel: P("Compute S256 with OpenSSL", "គណនា S256 ដោយ OpenSSL"),
});
const pkceValidator = otool({
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ PKCE",
  family: "oauth",
  overview: P(
    "Checks that a verifier matches a challenge and that the verifier follows the RFC 7636 character and length rules.",
    "ពិនិត្យថា verifier ត្រូវនឹង challenge និង verifier ធ្វើតាមច្បាប់តួអក្សរ និងប្រវែងរបស់ RFC 7636។",
  ),
  purpose: P(
    "Explains exactly why a PKCE exchange fails: wrong method, wrong encoding, padding, length.",
    "ពន្យល់យ៉ាងពិតប្រាកដថាហេតុអ្វីការប្តូរ PKCE បរាជ័យ៖ វិធីសាស្ត្រខុស ការអ៊ិនកូដខុស padding ប្រវែង។",
  ),
  whenToUse: P("Use it to debug invalid_grant on the token endpoint.", "ប្រើដើម្បីដោះស្រាយ invalid_grant នៅ token endpoint។"),
  useCase: P(
    "Find that the challenge was Base64 with padding instead of Base64URL without it.",
    "រកឃើញថា challenge ជា Base64 មាន padding ជំនួស Base64URL គ្មាន padding។",
  ),
  options: [
    text("codeVerifier", "", { required: true }),
    text("codeChallenge", "", { required: true }),
    select("codeMethod", ["S256", "plain"], "S256"),
  ],
  run: form(async (o) => {
    const v = o.str("codeVerifier", null, true) ?? "";
    const c = (o.str("codeChallenge", null, true) ?? "").trim();
    const m = o.choice("codeMethod", ["S256", "plain"] as const, "S256");
    const checks: Check[] = [
      isValidVerifier(v)
        ? ck("verifier-format", "pass", "Verifier uses 43-128 unreserved characters.")
        : ck("verifier-format", "fail", "Verifier must be 43-128 characters from A-Z a-z 0-9 - . _ ~."),
    ];
    let expected = "";
    if (isValidVerifier(v)) {
      expected = await pkceChallenge(v, m);
      checks.push(
        expected === c
          ? ck("match", "pass", `The challenge equals ${m === "S256" ? "BASE64URL(SHA-256(verifier))" : "the verifier"}.`)
          : ck("match", "fail", "The challenge does not match the verifier for this method."),
      );
      if (expected !== c && m === "S256") {
        const other = await pkceChallenge(v, "plain");
        if (other === c)
          checks.push(ck("method", "fail", "The challenge equals the plain verifier: the client used plain but the server expects S256."));
        if (/[=+/]/.test(c))
          checks.push(ck("encoding", "fail", "The challenge has =, + or /: it is standard Base64, not Base64URL without padding."));
      }
    }
    return { valid: checks.every((x) => x.status !== "fail"), method: m, checks };
  }),
  samples: [
    { codeVerifier: RFC_VERIFIER, codeChallenge: RFC_CHALLENGE },
    { codeVerifier: RFC_VERIFIER, codeChallenge: RFC_CHALLENGE + "=" },
  ],
  related: "oauth-pkce-code-challenge-generator",
});

// ------------------------------------------------------------------------------------------ simulators
function simulator(
  nameKh: string,
  kind: FlowKind,
  en: Pair,
  kh: Pair,
  use: Pair,
  attacks: string[],
  scope: string,
  rel: string,
  extra: JwtTool["options"],
  samples: SampleValues[],
): JwtTool {
  return otool({
    nameKh,
    family: "oauth",
    overview: en,
    purpose: kh,
    whenToUse: P(
      "Use it to learn the message order and to see how a correct server reacts to common attacks.",
      "ប្រើដើម្បីរៀនលំដាប់សារ និងមើលថាម៉ាស៊ីនមេត្រឹមត្រូវឆ្លើយតបយ៉ាងណាចំពោះការវាយប្រហារទូទៅ។",
    ),
    useCase: use,
    options: [
      text("seed", "demo"),
      num("start", 1900000000, 0, 4102444800),
      select("attack", attacks, attacks[0]),
      text("scope", scope),
      ...extra,
    ],
    run: form(async (o) => {
      const r = await runFlow(flowOpts(o, kind, scope, attacks));
      return {
        simulation: true,
        notice: "Everything below happened on an imaginary server inside this page. No network request was made.",
        verdict: r.verdict,
        summary: r.summary,
        timeline: r.events,
      };
    }),
    samples: samples as unknown as JwtTool["samples"],
    related: rel,
    limits: LIMIT_SIM,
  });
}
const flowSamples = (a: string, extra: SampleValues = {}): SampleValues[] => [
  { seed: "demo", ...extra },
  { seed: "demo", attack: a, ...extra },
];
const acSim = simulator(
  "កម្មវិធីក្លែងធ្វើ OAuth Authorization Code Flow",
  "authorization-code",
  P(
    "Walks the authorization code flow with PKCE step by step on a fake in-memory server.",
    "ដើរតាមជំហាន authorization code flow ជាមួយ PKCE លើម៉ាស៊ីនមេក្លែងក្លាយក្នុងអង្គចងចាំ។",
  ),
  P(
    "Seeing state, the code, PKCE and the token exchange in order makes the security rules concrete.",
    "ការឃើញ state, code, PKCE និងការប្តូរ token តាមលំដាប់ ធ្វើឱ្យច្បាប់សុវត្ថិភាពច្បាស់លាស់។",
  ),
  P(
    "Show a teammate why a replayed authorization code is rejected.",
    "បង្ហាញមិត្តរួមការងារថាហេតុអ្វី authorization code ដែលលេងសាជាថ្មីត្រូវបានបដិសេធ។",
  ),
  ["none", "wrong-verifier", "replay-code", "wrong-redirect", "state-mismatch"],
  "read:profile offline_access",
  "oauth-pkce-validator",
  [select("clientType", ["public", "confidential"], "public"), bool("usePkce", true)],
  flowSamples("replay-code"),
);
const ccSim = simulator(
  "កម្មវិធីក្លែងធ្វើ OAuth Client Credentials Flow",
  "client-credentials",
  P(
    "Simulates a machine-to-machine token request, including a wrong secret and scope escalation.",
    "ក្លែងធ្វើសំណើ token រវាងម៉ាស៊ីនទៅម៉ាស៊ីន រួមទាំងសម្ងាត់ខុស និងការបង្កើនឯកសិទ្ធិ scope។",
  ),
  P(
    "Service accounts have no user and no refresh token; the simulation shows what a server must still enforce.",
    "គណនីសេវាគ្មានអ្នកប្រើ និងគ្មាន refresh token; ការក្លែងធ្វើបង្ហាញអ្វីដែលម៉ាស៊ីនមេត្រូវតែអនុវត្តនៅតែ។",
  ),
  P("Check how a bad client secret is answered (401 invalid_client).", "ពិនិត្យថាសម្ងាត់ client ខុសត្រូវបានឆ្លើយតបយ៉ាងណា (401 invalid_client)។"),
  ["none", "bad-secret", "scope-escalation"],
  "read:data",
  "oauth-client-credentials-request-generator",
  [],
  [{ seed: "demo" }, { seed: "demo", attack: "scope-escalation", scope: "read:data admin" }],
);
const rfSim = simulator(
  "កម្មវិធីក្លែងធ្វើ OAuth Refresh Token Flow",
  "refresh",
  P(
    "Simulates refreshing an expired access token, with rotation and reuse detection.",
    "ក្លែងធ្វើការ refresh access token ដែលផុតកំណត់ ជាមួយការប្តូរ និងការរកឃើញការប្រើឡើងវិញ។",
  ),
  P(
    "Shows why a refresh token that is replayed after rotation must revoke the whole family.",
    "បង្ហាញហេតុអ្វី refresh token ដែលលេងសាជាថ្មីក្រោយការប្តូរត្រូវដកហូតគ្រួសារទាំងមូល។",
  ),
  P("Demonstrate how reuse detection limits a stolen refresh token.", "បង្ហាញថាការរកឃើញការប្រើឡើងវិញកំណត់ refresh token ដែលត្រូវបានលួចយ៉ាងណា។"),
  ["none", "reuse", "scope-escalation"],
  "read:profile",
  "jwt-token-rotation-simulator",
  [bool("rotate", true)],
  flowSamples("reuse"),
);
const devSim = simulator(
  "កម្មវិធីក្លែងធ្វើ OAuth Device Authorization Flow",
  "device",
  P(
    "Simulates the RFC 8628 device flow: user code, polling, slow_down and approval on a second device.",
    "ក្លែងធ្វើ device flow តាម RFC 8628៖ user code ការ poll slow_down និងការយល់ព្រមលើឧបករណ៍ទីពីរ។",
  ),
  P(
    "TVs and CLIs cannot show a browser; the device flow lets the user approve elsewhere.",
    "ទូរទស្សន៍ និង CLI មិនអាចបង្ហាញកម្មវិធីរុករក; device flow អនុញ្ញាតឱ្យអ្នកប្រើយល់ព្រមនៅកន្លែងផ្សេង។",
  ),
  P(
    "See what a correct client does on authorization_pending and slow_down.",
    "មើលអ្វីដែល client ត្រឹមត្រូវធ្វើពេល authorization_pending និង slow_down។",
  ),
  ["none", "expired", "denied", "poll-too-fast"],
  "read:profile",
  "oauth-authorization-code-flow-simulator",
  [],
  flowSamples("poll-too-fast"),
);
const oidcSim = simulator(
  "កម្មវិធីក្លែងធ្វើលំហូរផ្ទៀងផ្ទាត់ OpenID Connect",
  "oidc",
  P(
    "Simulates OpenID Connect login: authorization code with PKCE, ID token validation and UserInfo.",
    "ក្លែងធ្វើការចូល OpenID Connect៖ authorization code ជាមួយ PKCE ការផ្ទៀងផ្ទាត់ ID token និង UserInfo។",
  ),
  P(
    "Shows which ID token checks the client must make (iss, aud, exp, nonce) before it trusts the login.",
    "បង្ហាញការពិនិត្យ ID token ដែល client ត្រូវធ្វើ (iss, aud, exp, nonce) មុនជឿជាក់លើការចូល។",
  ),
  P("Demonstrate nonce mismatch rejection.", "បង្ហាញការបដិសេធ nonce មិនត្រូវគ្នា។"),
  ["none", "nonce-mismatch", "wrong-verifier", "state-mismatch"],
  "openid profile email",
  "openid-connect-id-token-validator",
  [select("clientType", ["public", "confidential"], "public"), bool("usePkce", true)],
  flowSamples("nonce-mismatch"),
);

// ------------------------------------------------------------------------------------------ OIDC tokens
const OIDC_CLAIMS: Record<string, string> = {
  iss: "Issuer",
  sub: "Subject (stable user id)",
  aud: "Audience (client id)",
  exp: "Expiry",
  iat: "Issued at",
  auth_time: "When the user authenticated",
  nonce: "Request nonce",
  acr: "Authentication context class",
  amr: "Authentication methods",
  azp: "Authorized party",
  at_hash: "Access token hash",
  c_hash: "Code hash",
  sid: "Session id",
  name: "Full name",
  given_name: "Given name",
  family_name: "Family name",
  middle_name: "Middle name",
  nickname: "Nickname",
  preferred_username: "Preferred username",
  profile: "Profile page",
  picture: "Picture URL",
  website: "Website",
  email: "Email",
  email_verified: "Email verified",
  gender: "Gender",
  birthdate: "Birthdate",
  zoneinfo: "Time zone",
  locale: "Locale",
  phone_number: "Phone number",
  phone_number_verified: "Phone verified",
  address: "Postal address",
  updated_at: "Profile updated at",
};
const PII = new Set([
  "name",
  "given_name",
  "family_name",
  "middle_name",
  "email",
  "birthdate",
  "phone_number",
  "address",
  "gender",
  "picture",
]);

function annotate(p: JsonObject) {
  return Object.entries(p).map(([k, v]) => ({
    claim: k,
    meaning: OIDC_CLAIMS[k] ?? null,
    standard: k in OIDC_CLAIMS,
    personalData: PII.has(k),
    value: v,
  }));
}
function claimTypeChecks(p: JsonObject): Check[] {
  const c: Check[] = [];
  const bad = (k: string, msg: string) => c.push(ck(`type-${k}`, "warn", msg));
  if ("email_verified" in p && typeof p.email_verified !== "boolean")
    bad("email_verified", 'email_verified must be a JSON boolean (some providers send the string "true").');
  if ("phone_number_verified" in p && typeof p.phone_number_verified !== "boolean")
    bad("phone_number_verified", "phone_number_verified must be a boolean.");
  if ("updated_at" in p && typeof p.updated_at !== "number") bad("updated_at", "updated_at must be a number of seconds.");
  if ("address" in p && !isObject(p.address)) bad("address", "address must be a JSON object.");
  if ("birthdate" in p && !(typeof p.birthdate === "string" && /^(\d{4}|0000)(-\d{2}-\d{2})?$/.test(p.birthdate)))
    bad("birthdate", "birthdate must be YYYY-MM-DD, YYYY or 0000-MM-DD.");
  if ("sub" in p && (typeof p.sub !== "string" || p.sub.length > 255 || !p.sub))
    bad("sub", "sub must be a non-empty string of at most 255 ASCII characters.");
  if ("amr" in p && !Array.isArray(p.amr)) bad("amr", "amr must be an array of strings.");
  return c;
}

const idDecoder = otool({
  nameKh: "កម្មវិធីឌិកូដ OpenID Connect ID Token",
  family: "oauth",
  overview: P(
    "Decodes an ID token and explains each claim by its OpenID Connect meaning. The signature is not verified.",
    "ឌិកូដ ID token ហើយពន្យល់ claim នីមួយៗតាមអត្ថន័យ OpenID Connect។ ហត្ថលេខាមិនត្រូវបានផ្ទៀងផ្ទាត់ទេ។",
  ),
  purpose: P(
    "Readable ID tokens help debugging, but reading one never proves the user logged in.",
    "ID token ដែលអានបានជួយដោះស្រាយបញ្ហា ប៉ុន្តែការអានមិនបញ្ជាក់ថាអ្នកប្រើបានចូលទេ។",
  ),
  whenToUse: P(
    "Use it to see why a login lacks an email claim or has the wrong audience.",
    "ប្រើដើម្បីមើលហេតុអ្វីការចូលខ្វះ claim email ឬមាន audience ខុស។",
  ),
  useCase: P(
    "Decode an ID token from a login redirect and check its nonce and auth_time.",
    "ឌិកូដ ID token ពីការបញ្ជូនបន្តការចូល ហើយពិនិត្យ nonce និង auth_time។",
  ),
  options: [textarea("token", { required: true }), text("now", "")],
  run: form((o) => {
    const t = o.str("token", null, true) ?? "";
    const d = decodeReport(t, nowOf(o));
    const p = (isObject(d.payload) ? d.payload : {}) as JsonObject;
    const miss = ["iss", "sub", "aud", "exp", "iat"].filter((c) => !(c in p));
    return {
      verification: decodeOnly(),
      header: d.header,
      times: d.times,
      claims: annotate(p),
      missingRequiredClaims: miss,
      typeWarnings: claimTypeChecks(p).map((c) => c.message),
      warnings: d.warnings,
    };
  }),
  samples: [
    { token: FX_ID_TOKEN, now: NOW },
    { token: FX_ID_TOKEN_ES256, now: NOW },
  ],
  related: "openid-connect-id-token-validator",
  limits: P(
    "Decode only: use the ID token validator with the provider's JWKS key to verify it.",
    "ឌិកូដតែប៉ុណ្ណោះ៖ ប្រើកម្មវិធីផ្ទៀងផ្ទាត់ ID token ជាមួយកូនសោ JWKS របស់អ្នកផ្តល់សេវាដើម្បីផ្ទៀងផ្ទាត់។",
  ),
});

const idValidator = otool({
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ OpenID Connect ID Token",
  family: "oauth",
  overview: P(
    "Validates an ID token by the OIDC Core 3.1.3.7 checklist: signature (with your key), iss, aud, azp, exp, iat, nonce, at_hash and max age.",
    "ផ្ទៀងផ្ទាត់ ID token តាមបញ្ជី OIDC Core 3.1.3.7៖ ហត្ថលេខា (ជាមួយកូនសោរបស់អ្នក) iss, aud, azp, exp, iat, nonce, at_hash និងអាយុអតិបរមា។",
  ),
  purpose: P(
    "Without a key only the claims are checked and the verdict is incomplete, never pass: a valid-looking token may be forged.",
    "បើគ្មានកូនសោ មានតែ claims ត្រូវបានពិនិត្យ ហើយលទ្ធផលគឺមិនពេញលេញ មិនមែន pass ទេ៖ token ដែលមើលទៅត្រឹមត្រូវអាចក្លែងបន្លំ។",
  ),
  whenToUse: P(
    "Use it to reproduce the checks your relying party performs after login.",
    "ប្រើដើម្បីផលិតឡើងវិញនូវការពិនិត្យដែល relying party របស់អ្នកធ្វើក្រោយការចូល។",
  ),
  useCase: P(
    "Find out an ID token is rejected because its aud lacks your client id.",
    "រកឃើញថា ID token ត្រូវបានបដិសេធព្រោះ aud របស់វាខ្វះ client id របស់អ្នក។",
  ),
  options: [
    textarea("token", { required: true }),
    text("expectedIssuer", "https://issuer.example.test"),
    text("clientId", "demo-client", { required: true }),
    text("nonce", ""),
    textarea("key"),
    text("allowedAlgorithms", ""),
    text("accessToken", ""),
    num("maxAge", 0, 0, 31536000),
    num("clockSkew", 60, 0, 600),
    text("now", ""),
  ],
  run: form(async (o) => {
    const t = parseCompact(o.str("token", null, true) ?? "");
    const now = nowOf(o);
    const clientId = o.str("clientId", "demo-client") ?? "demo-client";
    const p = (isObject(t.payload) ? t.payload : {}) as JsonObject;
    const issuer = o.str("expectedIssuer", "") ?? "";
    const checks = checkClaims(t.payload, {
      now,
      skew: o.int("clockSkew", 60, 0, 600),
      issuer: issuer ? [issuer] : undefined,
      audience: [clientId],
      requireExp: true,
      requireIat: true,
      requireIss: true,
      requireSub: true,
      requireAud: true,
    });
    const aud = Array.isArray(p.aud) ? p.aud : [p.aud];
    if (aud.length > 1)
      checks.push(
        p.azp === clientId
          ? ck("azp", "pass", "azp equals the client id.")
          : ck("azp", "fail", "With several audiences azp must be present and equal the client id."),
      );
    else if ("azp" in p && p.azp !== clientId) checks.push(ck("azp", "fail", "azp does not equal the client id."));
    const nonce = o.str("nonce", "") ?? "";
    if (nonce)
      checks.push(
        p.nonce === nonce
          ? ck("nonce", "pass", "nonce matches the request.")
          : ck("nonce", "fail", "nonce is missing or different from the value you sent: reject (replay or injection)."),
      );
    else checks.push(ck("nonce", "warn", "No nonce was given to compare; if the request carried a nonce it MUST be checked."));
    const access = o.str("accessToken", "") ?? "";
    const alg = typeof t.header.alg === "string" ? t.header.alg : "";
    if (access && typeof p.at_hash === "string" && alg && alg !== "none") {
      try {
        checks.push(
          (await halfHash(alg, access)) === p.at_hash
            ? ck("at_hash", "pass", "at_hash matches the access token.")
            : ck("at_hash", "fail", "at_hash does not match the access token."),
        );
      } catch {
        checks.push(ck("at_hash", "warn", "at_hash could not be computed for this algorithm."));
      }
    } else if (access && !("at_hash" in p)) checks.push(ck("at_hash", "info", "The ID token has no at_hash (optional for the code flow)."));
    const maxAge = o.int("maxAge", 0, 0, 31536000);
    if (maxAge > 0)
      checks.push(
        typeof p.auth_time !== "number"
          ? ck("auth_time", "fail", "max_age was requested so auth_time is required.")
          : now - p.auth_time > maxAge + 60
            ? ck("auth_time", "fail", `The user authenticated ${humanDuration(now - p.auth_time)} ago, more than max_age.`)
            : ck("auth_time", "pass", "auth_time is recent enough."),
      );
    let signature: Record<string, unknown>;
    const keyText = o.str("key", "") ?? "";
    if (keyText.trim()) {
      const allowed = (o.str("allowedAlgorithms", "") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const v = await verifyCompact(t, { keyText, allowed: allowed.length ? allowed : undefined });
      signature = { performed: true, verified: v.verified, algorithm: v.alg, reason: v.reason ?? null, findings: v.findings };
      checks.push(
        v.verified
          ? ck("signature", "pass", `Signature verified with ${v.alg}.`)
          : ck("signature", "fail", `Signature NOT verified: ${v.reason ?? "unknown reason"}.`),
      );
    } else {
      signature = {
        performed: false,
        notice: "No key was given, so the signature was NOT checked. Provide the provider's JWKS (or key) to verify.",
      };
      checks.push(ck("signature", "warn", "Signature not checked (no key). The claims below could have been forged."));
      if (alg.toLowerCase() === "none") checks.push(ck("alg", "fail", "alg none: an unsigned ID token must be rejected."));
    }
    const v = verdictOf(checks);
    return {
      verdict: v.verdict !== "fail" && !signature.performed ? "incomplete" : v.verdict,
      signature,
      times: timeClaims(p, now),
      checks,
    };
  }),
  samples: [
    {
      token: FX_ID_TOKEN,
      expectedIssuer: "https://issuer.example.test",
      clientId: "demo-client",
      nonce: "n-0S6_WzA2Mj",
      key: FX_HS_SECRET,
      accessToken: FX_ACCESS_TOKEN_VALUE,
      now: NOW,
    },
    { token: FX_ID_TOKEN_BAD, expectedIssuer: "https://issuer.example.test", clientId: "demo-client", nonce: "n-0S6_WzA2Mj", now: NOW },
  ],
  related: "openid-connect-id-token-decoder",
  limits: P(
    "It cannot fetch the provider's JWKS (nothing is sent): paste the key. The key set must come from the provider's discovery document, never from the token.",
    "វាមិនអាចទាញយក JWKS របស់អ្នកផ្តល់សេវា (គ្មានអ្វីត្រូវបានផ្ញើ)៖ បិទភ្ជាប់កូនសោ។ សំណុំកូនសោត្រូវមកពីឯកសារ discovery របស់អ្នកផ្តល់សេវា មិនមែនពី token ទេ។",
  ),
});

// ------------------------------------------------------------------------------------------ discovery, userinfo, claims, logout
const DISCOVERY_SAMPLE = {
  issuer: "https://issuer.example.test",
  authorization_endpoint: AUTH_EP,
  token_endpoint: TOKEN_EP,
  userinfo_endpoint: "https://issuer.example.test/userinfo",
  jwks_uri: "https://issuer.example.test/jwks.json",
  end_session_endpoint: "https://issuer.example.test/logout",
  revocation_endpoint: "https://issuer.example.test/revoke",
  introspection_endpoint: "https://issuer.example.test/introspect",
  response_types_supported: ["code"],
  subject_types_supported: ["public"],
  id_token_signing_alg_values_supported: ["RS256", "ES256"],
  scopes_supported: ["openid", "profile", "email", "offline_access"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  token_endpoint_auth_methods_supported: ["client_secret_basic", "none"],
  code_challenge_methods_supported: ["S256"],
};
const discoveryViewer = otool({
  nameKh: "កម្មវិធីមើលឯកសារ OpenID Connect Discovery",
  family: "oauth",
  overview: P(
    "Organises a pasted discovery document into endpoints, supported features and security capabilities.",
    "រៀបចំឯកសារ discovery ដែលបិទភ្ជាប់ជា endpoint លក្ខណៈពិសេសដែលគាំទ្រ និងសមត្ថភាពសុវត្ថិភាព។",
  ),
  purpose: P(
    "The /.well-known/openid-configuration file is long; this shows what a provider offers at a glance. Nothing is fetched.",
    "ឯកសារ /.well-known/openid-configuration វែង; ឧបករណ៍នេះបង្ហាញអ្វីដែលអ្នកផ្តល់សេវាផ្តល់ឱ្យមើលភ្លាមៗ។ គ្មានអ្វីត្រូវបានទាញយកទេ។",
  ),
  whenToUse: P("Use it when integrating a new identity provider.", "ប្រើពេលភ្ជាប់អ្នកផ្តល់អត្តសញ្ញាណថ្មី។"),
  useCase: P("Check whether a provider supports PKCE S256 and refresh tokens.", "ពិនិត្យថាអ្នកផ្តល់សេវាគាំទ្រ PKCE S256 និង refresh token ឬអត់។"),
  options: [textarea("document", { required: true })],
  run: form((o) => {
    const d = jsonFrom(o.str("document", null, true), "The discovery document");
    const pick = (keys: string[]) => Object.fromEntries(keys.filter((k) => k in d).map((k) => [k, d[k]]));
    const list = (k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[]).map(String) : []);
    const known = new Set([
      "issuer",
      "authorization_endpoint",
      "token_endpoint",
      "userinfo_endpoint",
      "jwks_uri",
      "end_session_endpoint",
      "revocation_endpoint",
      "introspection_endpoint",
      "device_authorization_endpoint",
      "registration_endpoint",
      "pushed_authorization_request_endpoint",
    ]);
    return {
      issuer: d.issuer ?? null,
      endpoints: Object.fromEntries(Object.entries(d).filter(([k]) => k.endsWith("_endpoint") || k === "jwks_uri")),
      capabilities: {
        pkceS256: list("code_challenge_methods_supported").includes("S256"),
        refreshTokens: list("grant_types_supported").includes("refresh_token") || !("grant_types_supported" in d),
        deviceFlow: "device_authorization_endpoint" in d,
        logout: "end_session_endpoint" in d,
        parPushedRequests: "pushed_authorization_request_endpoint" in d,
      },
      supported: pick([
        "response_types_supported",
        "response_modes_supported",
        "grant_types_supported",
        "scopes_supported",
        "claims_supported",
        "subject_types_supported",
        "id_token_signing_alg_values_supported",
        "token_endpoint_auth_methods_supported",
        "code_challenge_methods_supported",
        "acr_values_supported",
      ]),
      otherMembers: Object.keys(d).filter((k) => !known.has(k) && !k.endsWith("_supported") && !k.endsWith("_endpoint")),
      note: "Viewing only: see the validator for the OIDC Discovery 1.0 checks.",
    };
  }),
  samples: [
    { document: JSON.stringify(DISCOVERY_SAMPLE) },
    {
      document: JSON.stringify({
        issuer: "https://issuer.example.test",
        authorization_endpoint: AUTH_EP,
        device_authorization_endpoint: "https://issuer.example.test/device",
        grant_types_supported: ["urn:ietf:params:oauth:grant-type:device_code"],
      }),
    },
  ],
  related: "openid-connect-discovery-document-validator",
  limits: P(
    "Works on pasted JSON only. Fetching a live document needs the provider's CORS headers and is deliberately not done here.",
    "ដំណើរការលើ JSON ដែលបិទភ្ជាប់តែប៉ុណ្ណោះ។ ការទាញយកឯកសារផ្ទាល់ត្រូវការ header CORS របស់អ្នកផ្តល់សេវា ហើយមិនត្រូវបានធ្វើនៅទីនេះដោយចេតនាទេ។",
  ),
});
const discoveryValidator = otool({
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ឯកសារ OpenID Connect Discovery",
  family: "oauth",
  overview: P(
    "Checks a discovery document against OIDC Discovery 1.0 section 3 and current OAuth security guidance.",
    "ពិនិត្យឯកសារ discovery តាម OIDC Discovery 1.0 ផ្នែក 3 និងការណែនាំសុវត្ថិភាព OAuth បច្ចុប្បន្ន។",
  ),
  purpose: P(
    "Catches a missing jwks_uri, an issuer mismatch, http endpoints and weak signing options before they break login.",
    "ចាប់បាន jwks_uri ដែលបាត់ issuer មិនត្រូវគ្នា endpoint http និងជម្រើសហត្ថលេខាខ្សោយ មុនវាបំបែកការចូល។",
  ),
  whenToUse: P(
    "Use it when you host an identity provider or review a vendor's configuration.",
    "ប្រើពេលអ្នកបម្រើអ្នកផ្តល់អត្តសញ្ញាណ ឬត្រួតពិនិត្យការកំណត់របស់អ្នកលក់។",
  ),
  useCase: P(
    "Verify that issuer equals the URL you configured, character for character.",
    "ផ្ទៀងផ្ទាត់ថា issuer ស្មើនឹង URL ដែលអ្នកបានកំណត់ តួអក្សរតាមតួអក្សរ។",
  ),
  options: [textarea("document", { required: true }), text("expectedIssuer", "")],
  run: form((o) => {
    const d = jsonFrom(o.str("document", null, true), "The discovery document");
    const checks: Check[] = [];
    for (const k of [
      "issuer",
      "authorization_endpoint",
      "token_endpoint",
      "jwks_uri",
      "response_types_supported",
      "subject_types_supported",
      "id_token_signing_alg_values_supported",
    ])
      checks.push(
        k in d ? ck(`has-${k}`, "pass", `${k} is present.`) : ck(`has-${k}`, "fail", `${k} is REQUIRED by OIDC Discovery 1.0 section 3.`),
      );
    const iss = typeof d.issuer === "string" ? d.issuer : "";
    if (iss) {
      let u: URL | null = null;
      try {
        u = new URL(iss);
      } catch {
        checks.push(ck("issuer-url", "fail", "issuer is not a valid URL."));
      }
      if (u) {
        if (u.protocol !== "https:") checks.push(ck("issuer-https", "fail", "issuer must use https."));
        if (u.search || u.hash) checks.push(ck("issuer-shape", "fail", "issuer must not contain a query or fragment."));
        if (iss.endsWith("/") && u.pathname === "/")
          checks.push(ck("issuer-slash", "info", "issuer ends with a slash: tokens must carry exactly the same string."));
      }
      const expected = (o.str("expectedIssuer", "") ?? "").trim();
      if (expected)
        checks.push(
          expected === iss
            ? ck("issuer-match", "pass", "issuer equals the configured issuer exactly.")
            : ck(
                "issuer-match",
                "fail",
                "issuer differs from the configured one: a mismatch can enable token confusion, so reject the document.",
              ),
        );
    }
    for (const [k, v] of Object.entries(d))
      if ((k.endsWith("_endpoint") || k === "jwks_uri") && typeof v === "string") {
        try {
          if (new URL(v).protocol !== "https:") checks.push(ck(`https-${k}`, "fail", `${k} must use https.`));
        } catch {
          checks.push(ck(`url-${k}`, "fail", `${k} is not a valid URL.`));
        }
      }
    const algs = Array.isArray(d.id_token_signing_alg_values_supported)
      ? (d.id_token_signing_alg_values_supported as unknown[]).map(String)
      : [];
    if (algs.length && !algs.includes("RS256"))
      checks.push(ck("alg-rs256", "fail", "id_token_signing_alg_values_supported MUST include RS256."));
    if (algs.includes("none"))
      checks.push(ck("alg-none", "warn", "The provider advertises alg none: clients must still reject unsigned ID tokens."));
    const rts = Array.isArray(d.response_types_supported) ? (d.response_types_supported as unknown[]).map(String) : [];
    if (rts.some((r) => r.includes("token") && !r.includes("code")))
      checks.push(ck("implicit", "warn", "Implicit response types are advertised; OAuth 2.1 removes them."));
    const pk = Array.isArray(d.code_challenge_methods_supported) ? (d.code_challenge_methods_supported as unknown[]).map(String) : [];
    checks.push(
      pk.includes("S256")
        ? ck("pkce", "pass", "PKCE S256 is supported.")
        : ck("pkce", "warn", "code_challenge_methods_supported does not list S256: PKCE support is unknown."),
    );
    if (Array.isArray(d.scopes_supported) && !(d.scopes_supported as unknown[]).includes("openid"))
      checks.push(ck("scope-openid", "warn", "scopes_supported does not list openid."));
    if (!("userinfo_endpoint" in d)) checks.push(ck("userinfo", "info", "No userinfo_endpoint: all claims must come in the ID token."));
    const v = verdictOf(checks);
    return { verdict: v.verdict, summary: { pass: v.pass, warn: v.warn, fail: v.fail }, checks };
  }),
  samples: [
    { document: JSON.stringify(DISCOVERY_SAMPLE), expectedIssuer: "https://issuer.example.test" },
    {
      document: JSON.stringify({
        issuer: "http://issuer.example.test/?x=1",
        authorization_endpoint: "http://issuer.example.test/auth",
        id_token_signing_alg_values_supported: ["none"],
        response_types_supported: ["id_token token"],
      }),
      expectedIssuer: "https://issuer.example.test",
    },
  ],
  related: "openid-connect-discovery-document-viewer",
  limits: P(
    "Static checks of the pasted JSON; it cannot reach the endpoints to see whether they respond.",
    "ការពិនិត្យឋិតិវន្តលើ JSON ដែលបិទភ្ជាប់; វាមិនអាចទៅដល់ endpoint ដើម្បីមើលថាវាឆ្លើយតបឬអត់ទេ។",
  ),
});
const userinfoViewer = otool({
  nameKh: "កម្មវិធីមើលការឆ្លើយតប OpenID Connect UserInfo",
  family: "oauth",
  overview: P(
    "Reads a UserInfo response, groups its claims by scope and checks the sub rule and claim types.",
    "អានការឆ្លើយតប UserInfo ដាក់ក្រុម claims តាម scope ហើយពិនិត្យច្បាប់ sub និងប្រភេទ claim។",
  ),
  purpose: P(
    "The UserInfo sub must equal the ID token sub, otherwise the response must not be used (OIDC Core 5.3.2).",
    "sub របស់ UserInfo ត្រូវតែស្មើ sub របស់ ID token បើមិនដូច្នោះមិនត្រូវប្រើការឆ្លើយតបទេ (OIDC Core 5.3.2)។",
  ),
  whenToUse: P("Use it when a profile field is missing or wrongly typed after login.", "ប្រើពេលវាលប្រវត្តិរូបបាត់ ឬមានប្រភេទខុសក្រោយការចូល។"),
  useCase: P('Detect email_verified sent as the string "true".', 'រកឃើញ email_verified ដែលផ្ញើជាខ្សែ "true"។'),
  options: [textarea("response", { required: true }), text("userinfoSub", "")],
  run: form((o) => {
    const raw = (o.str("response", null, true) ?? "").trim();
    let r: JsonObject;
    let signed: Record<string, unknown> | null = null;
    if (!raw.startsWith("{") && classifyToken(raw).kind === "jwt") {
      const t = parseCompact(raw);
      r = (isObject(t.payload) ? t.payload : {}) as JsonObject;
      signed = { note: "A signed UserInfo response (JWT): decoded only, the signature was not verified.", header: t.header };
    } else r = jsonFrom(raw, "The response");
    const checks: Check[] = [
      typeof r.sub === "string" && r.sub
        ? ck("sub", "pass", "sub is present.")
        : ck("sub", "fail", "sub is REQUIRED in a UserInfo response."),
      ...claimTypeChecks(r),
    ];
    const ids = (o.str("userinfoSub", "") ?? "").trim();
    if (ids)
      checks.push(
        ids === r.sub
          ? ck("sub-match", "pass", "sub equals the ID token sub.")
          : ck("sub-match", "fail", "sub differs from the ID token sub: do not use this response (OIDC Core 5.3.2)."),
      );
    const groups: Record<string, string[]> = { profile: [], email: [], phone: [], address: [], other: [] };
    for (const k of Object.keys(r))
      groups[
        [
          "name",
          "family_name",
          "given_name",
          "middle_name",
          "nickname",
          "preferred_username",
          "profile",
          "picture",
          "website",
          "gender",
          "birthdate",
          "zoneinfo",
          "locale",
          "updated_at",
        ].includes(k)
          ? "profile"
          : k.startsWith("email")
            ? "email"
            : k.startsWith("phone")
              ? "phone"
              : k === "address"
                ? "address"
                : "other"
      ].push(k);
    return {
      verification: decodeOnly(),
      ...(signed ? { signed } : {}),
      claimsByScope: groups,
      personalData: Object.keys(r).filter((k) => PII.has(k)),
      claims: r,
      checks,
    };
  }),
  samples: [
    {
      response: JSON.stringify({
        sub: "user-1234",
        name: "Demo User",
        email: "demo@example.test",
        email_verified: "true",
        updated_at: FX_NOW,
      }),
      userinfoSub: "user-1234",
    },
    {
      response: JSON.stringify({ sub: "someone-else", phone_number: "+85500000000", address: { country: "KH" } }),
      userinfoSub: "user-1234",
    },
  ],
  related: "openid-connect-claims-inspector",
});
const claimsInspector = otool({
  nameKh: "កម្មវិធីពិនិត្យ OpenID Connect Claims",
  family: "oauth",
  overview: P(
    "Classifies every claim of an ID token or JSON as registered, OIDC standard or custom and checks standard claim types.",
    "ចាត់ថ្នាក់ claim នីមួយៗនៃ ID token ឬ JSON ជា registered, OIDC ស្តង់ដារ ឬផ្ទាល់ខ្លួន ហើយពិនិត្យប្រភេទ claim ស្តង់ដារ។",
  ),
  purpose: P(
    "Shows which claims carry personal data and which are non-standard, helping privacy and mapping reviews.",
    "បង្ហាញ claims ណាមានទិន្នន័យផ្ទាល់ខ្លួន និងណាមិនស្តង់ដារ ជួយការត្រួតពិនិត្យភាពឯកជន និងការផ្គូផ្គង។",
  ),
  whenToUse: P("Use it when mapping provider claims to your user model.", "ប្រើពេលផ្គូផ្គង claims របស់អ្នកផ្តល់សេវាទៅគំរូអ្នកប្រើរបស់អ្នក។"),
  useCase: P("Find the custom claims a provider adds next to the standard ones.", "រក claims ផ្ទាល់ខ្លួនដែលអ្នកផ្តល់សេវាបន្ថែមក្រៅពីស្តង់ដារ។"),
  options: [textarea("claimsInput", { required: true })],
  run: form((o) => {
    const raw = (o.str("claimsInput", null, true) ?? "").trim();
    const isTok = !raw.startsWith("{");
    const p = isTok ? ((parseCompact(raw).payload ?? {}) as JsonObject) : jsonFrom(raw, "The claims");
    const rows = annotate(p);
    return {
      verification: decodeOnly(),
      source: isTok ? "token payload (not verified)" : "JSON",
      standard: rows.filter((r) => r.standard).map((r) => r.claim),
      custom: rows.filter((r) => !r.standard).map((r) => r.claim),
      personalData: rows.filter((r) => r.personalData).map((r) => r.claim),
      claims: rows,
      typeWarnings: claimTypeChecks(p).map((c) => c.message),
    };
  }),
  samples: [
    { claimsInput: FX_ID_TOKEN },
    {
      claimsInput: JSON.stringify({
        sub: "u1",
        email: "a@example.test",
        email_verified: "yes",
        "https://example.test/roles": ["admin"],
        birthdate: "1990",
      }),
    },
  ],
  related: "openid-connect-userinfo-response-viewer",
});
const logoutUrl = otool({
  nameKh: "កម្មវិធីបង្កើត OpenID Connect Logout URL",
  family: "oauth",
  overview: P(
    "Builds an RP-Initiated Logout URL with id_token_hint, post_logout_redirect_uri and state, all percent-encoded.",
    "បង្កើត URL RP-Initiated Logout ជាមួយ id_token_hint, post_logout_redirect_uri និង state ដែលទាំងអស់ត្រូវបាន percent-encode។",
  ),
  purpose: P(
    "Ending only the local session leaves the provider session open; this URL signs the user out at the provider.",
    "ការបញ្ចប់តែសម័យក្នុងស្រុកទុកសម័យអ្នកផ្តល់សេវាបើកចំហ; URL នេះចេញអ្នកប្រើនៅអ្នកផ្តល់សេវា។",
  ),
  whenToUse: P("Use it to implement or test single logout from a web app.", "ប្រើដើម្បីអនុវត្ត ឬសាកល្បងការចាកចេញតែមួយពីកម្មវិធីគេហទំព័រ។"),
  useCase: P(
    "Create the logout link that returns the user to the app's signed-out page.",
    "បង្កើតតំណចាកចេញដែលនាំអ្នកប្រើត្រឡប់ទៅទំព័រចាកចេញរបស់កម្មវិធី។",
  ),
  options: [
    text("endSessionEndpoint", "https://issuer.example.test/logout", { required: true }),
    textarea("idTokenHint"),
    text("clientId", "demo-client"),
    text("postLogoutRedirectUri", "https://app.example.test/signed-out"),
    text("state", ""),
    text("uiLocales", ""),
  ],
  run: form((o) => {
    const ep = cleanUrl(o.str("endSessionEndpoint", null, true), "endSessionEndpoint")!;
    const params: [string, string][] = [];
    const hint = (o.str("idTokenHint", "") ?? "").trim();
    if (hint) {
      if (CONTROL.test(hint) || classifyToken(hint).kind !== "jwt")
        failErr("badOption", { name: "idTokenHint", reason: "must be a compact JWT" });
      params.push(["id_token_hint", hint]);
    }
    const cid = checkValue(o.str("clientId", "") ?? "", "clientId", 256);
    if (cid) params.push(["client_id", cid]);
    const post = cleanUrl(o.str("postLogoutRedirectUri", ""), "postLogoutRedirectUri", { required: false });
    if (post) params.push(["post_logout_redirect_uri", post.toString()]);
    const state = checkValue(o.str("state", "") ?? "", "state", 512);
    if (state) params.push(["state", state]);
    const ui = checkValue(o.str("uiLocales", "") ?? "", "uiLocales", 128);
    if (ui) params.push(["ui_locales", ui]);
    const checks: Check[] = [];
    if (post && !hint && !cid)
      checks.push(
        ck("identify", "warn", "post_logout_redirect_uri needs id_token_hint or client_id so the provider can check it is registered."),
      );
    if (state && !post) checks.push(ck("state", "info", "state is only returned together with post_logout_redirect_uri."));
    if (!hint) checks.push(ck("hint", "info", "Without id_token_hint the provider usually shows a confirmation page."));
    return {
      url: withQuery(ep, params),
      parameters: Object.fromEntries(params.map(([k, v]) => [k, k === "id_token_hint" ? mask(v) : v])),
      checks,
    };
  }),
  samples: [
    {
      endSessionEndpoint: "https://issuer.example.test/logout",
      idTokenHint: FX_ID_TOKEN,
      postLogoutRedirectUri: "https://app.example.test/signed-out",
      state: "af0ifjsldkj",
    },
    {
      endSessionEndpoint: "https://issuer.example.test/logout",
      clientId: "demo-client",
      postLogoutRedirectUri: "https://app.example.test/signed-out",
      uiLocales: "km en",
    },
  ],
  related: "openid-connect-authentication-flow-simulator",
  limits: P(
    "The post-logout URI must be registered with the provider; this tool cannot know that.",
    "URI post-logout ត្រូវតែបានចុះឈ្មោះនៅអ្នកផ្តល់សេវា; ឧបករណ៍នេះមិនអាចដឹងបានទេ។",
  ),
});

export const oauthTools: Record<string, JwtTool> = {
  "oauth-access-token-inspector": tokenInspector(false),
  "oauth-refresh-token-inspector": tokenInspector(true),
  "oauth-token-response-viewer": tokenResponseViewer,
  "oauth-scope-inspector": scopeInspector,
  "oauth-authorization-url-generator": authUrlGenerator,
  "oauth-authorization-request-builder": authRequestBuilder,
  "oauth-token-request-builder": tokenRequestBuilder,
  "oauth-state-generator": stateGenerator,
  "oauth-nonce-generator": nonceGenerator,
  "oauth-pkce-code-verifier-generator": verifierGenerator,
  "oauth-pkce-code-challenge-generator": challengeGenerator,
  "oauth-pkce-validator": pkceValidator,
  "oauth-token-introspection-request-generator": introspection,
  "oauth-token-revocation-request-generator": revocation,
  "oauth-client-credentials-request-generator": clientCredentials,
  "oauth-authorization-code-flow-simulator": acSim,
  "oauth-client-credentials-flow-simulator": ccSim,
  "oauth-refresh-token-flow-simulator": rfSim,
  "oauth-device-authorization-flow-simulator": devSim,
  "openid-connect-id-token-decoder": idDecoder,
  "openid-connect-id-token-validator": idValidator,
  "openid-connect-discovery-document-viewer": discoveryViewer,
  "openid-connect-discovery-document-validator": discoveryValidator,
  "openid-connect-userinfo-response-viewer": userinfoViewer,
  "openid-connect-claims-inspector": claimsInspector,
  "openid-connect-logout-url-generator": logoutUrl,
  "openid-connect-authentication-flow-simulator": oidcSim,
};
