/* Known-answer tests (Task A04, batch 4): JWT Integration/Codegen (26) and Reference (28) = 54 slugs.
 * Independent oracles: strict escaping, algorithm allow-list pinning, env-var secret hygiene, JSON/YAML/shell parsing, and RFC citations. */
import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { FX_TOKENS } from "../core/fixtures";

const CAT = "jwt-tools";
const ISS = "https://issuer.example.test";
const AUD = "https://api.example.test";
const JWKS = "https://issuer.example.test/.well-known/jwks.json";

type Rec = Record<string, unknown>;

async function runText(slug: string, options: Rec = {}): Promise<string> {
  return (await run(CAT, slug, options)) as string;
}

describe("A04 JWT batch 4: Integration/Codegen (26) and Reference (28)", () => {
  // ── Integration & Codegen (26) ─────────────────────────────────────────────────────
  kat(CAT, "spring-boot-jwt-configuration-generator", "spring-boot-yaml-and-properties-no-hardcoded-secret", async () => {
    const yml = await runText("spring-boot-jwt-configuration-generator", {
      algorithm: "ES256",
      issuer: ISS,
      audience: AUD,
      jwksUri: JWKS,
      propsFormat: "yaml",
    });
    expect(yml).toContain("jws-algorithms: ES256");
    expect(yml).toContain(`issuer-uri: "${ISS}"`);
    expect(yml).toContain(`jwk-set-uri: "${JWKS}"`);

    const props = await runText("spring-boot-jwt-configuration-generator", {
      algorithm: "HS256",
      envVariable: "MY_JWT_SECRET",
      propsFormat: "properties",
    });
    expect(props).toContain("app.jwt.secret=${MY_JWT_SECRET}");
    expect(props).toContain("jws-algorithms=HS256");
  });

  kat(CAT, "spring-security-jwt-configuration-generator", "spring-security-pinned-alg-and-validators", async () => {
    const rs = await runText("spring-security-jwt-configuration-generator", { algorithm: "RS256", clockSkew: 15 });
    expect(rs).toContain("SignatureAlgorithm.RS256");
    expect(rs).toContain("JwtTimestampValidator(Duration.ofSeconds(15))");
    expect(rs).toContain("JwtIssuerValidator");
    expect(rs).toContain("audienceValidator");

    const hs = await runText("spring-security-jwt-configuration-generator", { algorithm: "HS256", envVariable: "API_SECRET" });
    expect(hs).toContain('System.getenv("API_SECRET")');
    expect(hs).toContain("MacAlgorithm.HS256");
  });

  kat(CAT, "spring-security-oauth2-resource-server-generator", "scope-roles-and-java-escaping", async () => {
    const code = await runText("spring-security-oauth2-resource-server-generator", {
      algorithm: "ES256",
      scope: 'read"x',
      rolesClaim: "realm_access.roles",
    });
    expect(code).toContain('hasAuthority("SCOPE_read\\"x")');
    expect(code).toContain('setAuthoritiesClaimName("realm_access.roles")');
    expect(code).toContain("SignatureAlgorithm.ES256");
  });

  kat(CAT, "spring-security-oauth2-client-generator", "spring-oauth2-client-env-placeholders", async () => {
    const code = await runText("spring-security-oauth2-client-generator", {
      registrationId: "corp-sso",
      issuer: ISS,
      clientIdEnv: "SSO_ID",
      clientCredentialEnv: "SSO_SECRET",
      scopes: "openid profile",
    });
    expect(code).toContain("corp-sso:");
    expect(code).toContain('client-id: "${SSO_ID}"');
    expect(code).toContain('client-secret: "${SSO_SECRET}"');
    expect(code).toContain("authorization-grant-type: authorization_code");
    expect(code).toContain(".oauth2Login(");
  });

  kat(CAT, "java-jwt-code-generator", "nimbus-jose-pinned-alg-and-both-mode", async () => {
    const code = await runText("java-jwt-code-generator", { algorithm: "RS256", mode: "both", lifetime: "10m" });
    expect(code).toContain("JWSAlgorithm.RS256");
    expect(code).toContain("JWSVerificationKeySelector");
    expect(code).toContain("static String sign(String subject)");
    expect(code).toContain("plusSeconds(600)");
  });

  kat(CAT, "javascript-jwt-code-generator", "jose-esm-pinned-alg-and-sign-mode", async () => {
    const code = await runText("javascript-jwt-code-generator", { algorithm: "HS256", mode: "both", lifetime: "15m" });
    expect(code).toContain('from "jose"');
    expect(code).toContain('algorithms: ["HS256"]');
    expect(code).toContain('process.env["JWT_SECRET"]');
    expect(code).toContain("export async function signToken");
    expect(code).toContain('"900s"');
  });

  kat(CAT, "typescript-jwt-code-generator", "jose-typed-verify-and-sign", async () => {
    const code = await runText("typescript-jwt-code-generator", { algorithm: "ES256", mode: "both", lifetime: "1h" });
    expect(code).toContain("Promise<JWTPayload>");
    expect(code).toContain('algorithms: ["ES256"]');
    expect(code).toContain("createRemoteJWKSet");
    expect(code).toContain("importPKCS8");
  });

  kat(CAT, "nodejs-jwt-configuration-generator", "express-middleware-401-and-env-example", async () => {
    const code = await runText("nodejs-jwt-configuration-generator", { algorithm: "RS256" });
    expect(code).toContain("export async function requireAuth");
    expect(code).toContain("res.status(401)");
    expect(code).toContain(".env.example");
  });

  kat(CAT, "nextjs-jwt-configuration-generator", "edge-middleware-matcher-and-401", async () => {
    const code = await runText("nextjs-jwt-configuration-generator", { algorithm: "EdDSA", location: "/dashboard/:path*" });
    expect(code).toContain('from "next/server"');
    expect(code).toContain('algorithms: ["EdDSA"]');
    expect(code).toContain('matcher: ["/dashboard/:path*"]');
  });

  kat(CAT, "python-jwt-code-generator", "pyjwt-algorithms-list-and-sign-token", async () => {
    const code = await runText("python-jwt-code-generator", { algorithm: "RS256", mode: "both", clockSkew: 20 });
    expect(code).toContain('ALGORITHMS = ["RS256"]');
    expect(code).toContain("PyJWKClient");
    expect(code).toContain("leeway=20");
    expect(code).toContain("def sign_token(");
  });

  kat(CAT, "django-jwt-configuration-generator", "drf-simplejwt-settings-pinned-alg", async () => {
    const code = await runText("django-jwt-configuration-generator", { algorithm: "RS256", clockSkew: 10 });
    expect(code).toContain("SIMPLE_JWT = {");
    expect(code).toContain('"ALGORITHM": "RS256"');
    expect(code).toContain('"JWK_URL":');
    expect(code).toContain('"LEEWAY": 10');
    expect(code).toContain('"ROTATE_REFRESH_TOKENS": True');
  });

  kat(CAT, "fastapi-jwt-configuration-generator", "fastapi-httpbearer-dependency-401", async () => {
    const code = await runText("fastapi-jwt-configuration-generator", { algorithm: "ES256" });
    expect(code).toContain("HTTPBearer(auto_error=True)");
    expect(code).toContain("Depends(bearer)");
    expect(code).toContain("status.HTTP_401_UNAUTHORIZED");
    expect(code).toContain('ALGORITHMS = ["ES256"]');
  });

  kat(CAT, "asp-net-core-jwt-configuration-generator", "dotnet-token-validation-parameters", async () => {
    const code = await runText("asp-net-core-jwt-configuration-generator", { algorithm: "RS256", clockSkew: 25 });
    expect(code).toContain("AddJwtBearer(");
    expect(code).toContain("SecurityAlgorithms.RsaSha256");
    expect(code).toContain("ValidateIssuer = true");
    expect(code).toContain("ValidateAudience = true");
    expect(code).toContain("TimeSpan.FromSeconds(25)");
  });

  kat(CAT, "csharp-jwt-code-generator", "identitymodel-jsonwebtokencode-verify-and-sign", async () => {
    const code = await runText("csharp-jwt-code-generator", { algorithm: "HS256", mode: "both" });
    expect(code).toContain("JsonWebTokenHandler");
    expect(code).toContain("SecurityAlgorithms.HmacSha256");
    expect(code).toContain("CreateToken(descriptor)");
  });

  kat(CAT, "php-jwt-code-generator", "firebase-php-jwt-manual-iss-aud-checks", async () => {
    const code = await runText("php-jwt-code-generator", { algorithm: "RS256", mode: "both" });
    expect(code).toContain("Firebase\\JWT\\JWT");
    expect(code).toContain("JWT::decode($token, $keys)");
    expect(code).toContain("($claims['iss'] ?? null) !== JWT_ISSUER");
    expect(code).toContain("JWT::encode(");
  });

  kat(CAT, "laravel-jwt-configuration-generator", "tymon-jwt-auth-env-and-blacklist", async () => {
    const code = await runText("laravel-jwt-configuration-generator", { algorithm: "HS256", clockSkew: 15 });
    expect(code).toContain("env('JWT_SECRET')");
    expect(code).toContain("'algo' => 'HS256'");
    expect(code).toContain("'leeway' => 15");
    expect(code).toContain("'blacklist_enabled' => true");
  });

  kat(CAT, "go-jwt-code-generator", "golang-jwt-v5-with-valid-methods", async () => {
    const code = await runText("go-jwt-code-generator", { algorithm: "RS256", mode: "both" });
    expect(code).toContain('"github.com/golang-jwt/jwt/v5"');
    expect(code).toContain('jwt.WithValidMethods([]string{"RS256"})');
    expect(code).toContain("jwt.WithIssuer(issuer)");
    expect(code).toContain("jwt.WithExpirationRequired()");
    expect(code).toContain("func Sign(subject string)");
  });

  kat(CAT, "kotlin-jwt-code-generator", "auth0-java-jwt-and-dollar-escaping", async () => {
    const code = await runText("kotlin-jwt-code-generator", {
      algorithm: "RS256",
      audience: "api://$HOME",
      mode: "both",
    });
    expect(code).toContain("Algorithm.RSA256(");
    expect(code).toContain("withAnyOfAudience");
    // Kotlin string template injection guard: $ must be escaped as \$
    expect(code).toContain('"api://\\$HOME"');
    expect(code).toContain("fun sign(subject: String)");
  });

  kat(CAT, "ruby-jwt-code-generator", "ruby-jwt-verify-true-and-algorithms-list", async () => {
    const code = await runText("ruby-jwt-code-generator", { algorithm: "RS256", mode: "both" });
    expect(code).toContain("JWT.decode(token, key, true,");
    expect(code).toContain("algorithms: [ALGORITHM],");
    expect(code).toContain("verify_iss: true");
    expect(code).toContain("verify_aud: true");
    expect(code).toContain("def self.sign(subject)");
  });

  kat(CAT, "rust-jwt-code-generator", "jsonwebtoken-crate-validation-new-alg", async () => {
    const code = await runText("rust-jwt-code-generator", { algorithm: "EdDSA", mode: "both" });
    expect(code).toContain("Validation::new(Algorithm::EdDSA)");
    expect(code).toContain("validation.set_issuer");
    expect(code).toContain("validation.set_audience");
    expect(code).toContain("pub fn sign(");
  });

  kat(CAT, "keycloak-jwt-configuration-generator", "keycloak-client-json-pkce-and-audience-mapper", async () => {
    const raw = await runText("keycloak-jwt-configuration-generator", {
      baseUrl: "https://sso.example.test/",
      realm: "corp",
      clientId: "corp-api",
      algorithm: "ES256",
      audience: "https://api-a.example.test, https://api-b.example.test",
      accessSeconds: 180,
    });
    const parsed = JSON.parse(raw) as Rec;
    expect(parsed.clientId).toBe("corp-api");
    expect(parsed.protocol).toBe("openid-connect");
    expect(parsed.implicitFlowEnabled).toBe(false);
    expect((parsed.attributes as Rec)["access.token.signed.response.alg"]).toBe("ES256");
    expect((parsed.attributes as Rec)["access.token.lifespan"]).toBe("180");
    expect((parsed.attributes as Rec)["pkce.code.challenge.method"]).toBe("S256");
    expect((parsed.protocolMappers as Rec[]).length).toBe(2);
  });

  kat(CAT, "nginx-jwt-authentication-configuration-generator", "nginx-auth-request-and-njs-hmac", async () => {
    const ar = await runText("nginx-jwt-authentication-configuration-generator", { method: "auth_request", algorithm: "RS256" });
    expect(ar).toContain("auth_request /_jwt_validate;");
    expect(ar).toContain('X-Allowed-Algorithm "RS256"');

    const njs = await runText("nginx-jwt-authentication-configuration-generator", { method: "njs-hmac", algorithm: "HS256" });
    expect(njs).toContain("if (header.alg !== ALG) return r.return(401);");
    expect(njs).toContain("function equal(a, b)");
  });

  kat(CAT, "api-gateway-jwt-configuration-generator", "envoy-aws-kong-gateway-configs", async () => {
    const envoy = await runText("api-gateway-jwt-configuration-generator", { gateway: "envoy", algorithm: "RS256" });
    expect(envoy).toContain("envoy.filters.http.jwt_authn");
    expect(envoy).toContain("remote_jwks:");

    const aws = await runText("api-gateway-jwt-configuration-generator", { gateway: "aws-http-api", algorithm: "ES256" });
    expect(aws).toContain("AWS::ApiGatewayV2::Authorizer");

    const kong = await runText("api-gateway-jwt-configuration-generator", { gateway: "kong", algorithm: "HS256" });
    expect(kong).toContain('_format_version: "3.0"');
    expect(kong).toContain("{vault://env/jwt-secret}");
  });

  kat(CAT, "jwt-authorization-header-generator", "rfc6750-header-fetch-curl-formatting", async () => {
    const hdr = await runText("jwt-authorization-header-generator", { token: FX_TOKENS.HS256, style: "header" });
    expect(hdr.trimEnd()).toBe(`Authorization: Bearer ${FX_TOKENS.HS256}`);

    const curl = await runText("jwt-authorization-header-generator", { token: FX_TOKENS.HS256, style: "curl" });
    expect(curl).toContain(`'Authorization: Bearer ${FX_TOKENS.HS256}'`);
  });

  kat(CAT, "jwt-curl-request-generator", "env-token-hygiene-and-posix-shell-quoting", async () => {
    const envCmd = await runText("jwt-curl-request-generator", { url: "https://api.example.test/v1/me", tokenSource: "env" });
    expect(envCmd).toContain('"Authorization: Bearer $TOKEN"');

    const inlineCmd = await runText("jwt-curl-request-generator", {
      url: "https://api.example.test/v1/items?q=a'b",
      method: "POST",
      body: `{"name":"it's $HOME"}`,
      tokenSource: "inline",
      token: FX_TOKENS.HS256,
    });
    expect(inlineCmd).toContain("-X POST");
    // Single quote inside single-quoted POSIX shell arg must be escaped as '\''
    expect(inlineCmd).toContain("a'\\''b");
    expect(inlineCmd).toContain("it'\\''s $HOME");
  });

  kat(CAT, "jwt-postman-request-generator", "postman-v2.1-json-and-variable-token", async () => {
    const raw = await runText("jwt-postman-request-generator", {
      requestName: "Create item",
      url: "https://api.example.test:8443/v1/items?x=1&y=2",
      method: "POST",
      body: '{"ok":true}',
    });
    const col = JSON.parse(raw) as Rec;
    expect((col.info as Rec).schema).toBe("https://schema.getpostman.com/json/collection/v2.1.0/collection.json");
    expect(((col.variable as Rec[])[0] as Rec).key).toBe("token");
    expect(((col.variable as Rec[])[0] as Rec).value).toBe("");
    const req = ((col.item as Rec[])[0] as Rec).request as Rec;
    expect(req.method).toBe("POST");
    expect((req.header as { key: string; value: string }[]).find((h) => h.key === "Authorization")?.value).toBe("Bearer {{token}}");
    expect((req.url as Rec).port).toBe("8443");
    expect((req.url as Rec).path).toEqual(["v1", "items"]);
  });

  // ── Reference (28) ─────────────────────────────────────────────────────────────────
  const REF_CHECKS: [string, string, string][] = [
    ["jwt-reference", "RFC 7519", "RFC 7519"],
    ["jwt-structure-reference", "Signing input", "RFC 7515"],
    ["jwt-header-reference", "crit", "RFC 7515"],
    ["jwt-payload-reference", "NumericDate", "RFC 7519"],
    ["jwt-signature-reference", "Algorithm confusion", "RFC 8725"],
    ["jwt-registered-claims-reference", "exp", "RFC 7519"],
    ["jwt-custom-claims-reference", "Public claims", "RFC 7519"],
    ["jwt-signing-algorithms-reference", "ES256", "RFC 7518"],
    ["jwt-expiration-and-lifetime-reference", "Clock skew", "RFC 8725"],
    ["jwt-access-token-reference", "at+jwt", "RFC 9068"],
    ["jwt-refresh-token-reference", "Reuse detection", "RFC 9700"],
    ["jwt-id-token-reference", "at_hash", "OpenID Connect"],
    ["jws-reference", "Detached", "RFC 7515"],
    ["jwe-reference", "RSA-OAEP", "RFC 7518"],
    ["jwk-reference", "Thumbprint", "RFC 7638"],
    ["jwks-reference", "jwks_uri", "RFC 8414"],
    ["oauth2-reference", "Authorization endpoint", "RFC 6749"],
    ["openid-connect-reference", "UserInfo", "OpenID Connect"],
    ["oauth-pkce-reference", "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", "RFC 7636"],
    ["oauth-grant-types-reference", "authorization_code", "RFC 6749"],
    ["bearer-token-reference", "WWW-Authenticate", "RFC 6750"],
    ["jwt-authentication-reference", "HttpOnly", "RFC 6265"],
    ["jwt-authorization-reference", "Scopes", "RFC 9068"],
    ["jwt-token-rotation-reference", "Reuse detection", "RFC 9700"],
    ["jwt-token-revocation-reference", "RFC 7009", "RFC 7009"],
    ["jwt-vs-session-authentication", "Revocation", "RFC 7009"],
    ["jwt-vs-opaque-tokens", "introspection", "RFC 7662"],
    ["jwt-security-best-practices", "RFC 8725", "RFC 8725"],
  ];

  for (const [slug, query, expectedRef] of REF_CHECKS) {
    kat(CAT, slug, `rfc-reference-search-and-bilingual-${slug}`, async () => {
      const full = (await run(CAT, slug, { query: "", language: "both" })) as Rec;
      expect(full.topic).toBe(slug);
      expect(full.language).toBe("both");
      expect(full.totalEntries as number).toBeGreaterThanOrEqual(10);
      expect(full.matchCount).toBe(full.totalEntries);
      const first = (full.matches as Rec[])[0];
      expect(typeof first.en).toBe("string");
      expect(typeof first.kh).toBe("string");

      const filtered = (await run(CAT, slug, { query, language: "en" })) as Rec;
      expect(filtered.matchCount as number).toBeGreaterThanOrEqual(1);
      expect(filtered.matchCount as number).toBeLessThanOrEqual(full.totalEntries as number);
      expect(JSON.stringify(filtered.matches)).toContain(expectedRef);

      const miss = (await run(CAT, slug, { query: "zzzxxyy-no-such-term-9999", language: "en" })) as Rec;
      expect(miss.matchCount).toBe(0);
    });
  }
});
