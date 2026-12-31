/* JWT integration and configuration generators: copy-ready code and config for common stacks. Secrets are placeholders (environment variables), algorithms are an explicit allow-list, and every value is escaped for its target language. */
import { parseDuration } from "../core/claims";
import {
  CODEGEN_LABELS,
  COMMON_OPTIONS,
  banner,
  codeOut,
  httpUrl,
  listOf,
  noPlaceholders,
  plain,
  q,
  readCfg,
  supports,
  envName,
  type Cfg,
} from "../core/codegen";
import { khKnownLine } from "../core/kh-lines";
import { failErr, isKhmer, type Pair } from "../core/errors";
import { FX_TOKENS } from "../core/fixtures";
import { Opts } from "../../shared/opts";
import { form, num, select, text, textarea, type JwtOption, type JwtTool, type SampleValues } from "../core/spec";

const configComment = (line: string) => (isKhmer() ? (khKnownLine(line) ?? line) : line);
const P = (en: string, kh: string): Pair => [en, kh];
const HS_NOTE =
  "Requires a secret of at least 32 random bytes (48 for HS384, 64 for HS512) in the environment variable; HMAC keys are shared by every verifier.";

const tool = (t: JwtTool): JwtTool => ({
  ...t,
  options: t.options.map((o: JwtOption) =>
    CODEGEN_LABELS[o.name] ? { label: CODEGEN_LABELS[o.name].label, help: CODEGEN_LABELS[o.name].help, ...o } : o,
  ),
});
const common = (alg: string): JwtOption[] => COMMON_OPTIONS.map((o) => (o.name === "algorithm" ? { ...o, default: alg } : o));
const uniq = (a: string[]) => [...new Set(a)];
const secs = (o: Opts) => Math.round(parseDuration(o.str("lifetime", "15m"), "lifetime"));
const modeOpt: JwtOption = select("mode", ["verify", "sign", "both"], "verify");
const lifeOpt = text("lifetime", "15m");
const lim = (extra: string, khExtra: string): Pair =>
  P(`Generated text, not executed here. ${extra}`, `អត្ថបទដែលបានបង្កើត មិនត្រូវបានដំណើរការនៅទីនេះទេ។ ${khExtra}`);
const STRUCT = lim(
  "Only the syntax was checked automatically; build and test it in your project.",
  "មានតែវាក្យសម្ពន្ធប៉ុណ្ណោះដែលត្រូវបានត្រួតពិនិត្យដោយស្វ័យប្រវត្តិ; សូមបង្កើត និងសាកល្បងក្នុងគម្រោងរបស់អ្នក។",
);

interface GenSpec {
  nameKh: string;
  overview: Pair;
  purpose: Pair;
  whenToUse: Pair;
  useCase: Pair;
  related: string;
  family?: JwtTool["family"];
  extra?: JwtOption[];
  alg?: string;
  /** algorithms the target library supports */
  algs?: string[];
  lib: string;
  filename: string;
  mime?: string;
  language: string;
  build: (c: Cfg, o: Opts) => string;
  samples: readonly [SampleValues, SampleValues];
  limits?: Pair;
  verifyCommand?: string;
  verifyLabel?: Pair;
}
function gen(s: GenSpec): JwtTool {
  return tool({
    nameKh: s.nameKh,
    family: s.family ?? "codegen",
    overview: s.overview,
    purpose: s.purpose,
    whenToUse: s.whenToUse,
    useCase: s.useCase,
    options: [...common(s.alg ?? "RS256"), ...(s.extra ?? [])],
    run: form((o) => {
      const c = readCfg(o, { alg: s.alg });
      if (s.algs) supports(c, s.algs, s.lib);
      const code = s.build(c, o);
      return codeOut(code, s.filename, s.mime ?? "text/plain", {
        language: s.language,
        algorithm: c.alg,
        secretsInOutput: "none (environment variables only)",
      });
    }),
    samples: s.samples,
    related: s.related,
    limits: s.limits ?? STRUCT,
    ...(s.verifyCommand ? { verifyCommand: s.verifyCommand, verifyLabel: s.verifyLabel } : {}),
  });
}
const advanced = (alg: string, extra: SampleValues = {}): SampleValues => ({
  algorithm: alg,
  audience: `https://api.example.test, api://x"y\\z'$HOME`,
  clockSkew: 10,
  ...extra,
});

// ------------------------------------------------------------------------------------------ Java / Spring
const SPRING_ALGS = ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512"];
const javaSig = (a: string) => `SignatureAlgorithm.${a}`;
const macAlg = (a: string) => `MacAlgorithm.${a}`;

function springDecoder(c: Cfg): string {
  const aud = uniq(c.audiences).map(q.java).join(", ");
  const key = c.hmac
    ? [
        `    String secret = System.getenv(${q.java(c.envVariable)});`,
        "    if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {",
        '      throw new IllegalStateException("The JWT secret is missing or shorter than 32 bytes");',
        "    }",
        `    NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA${c.alg.slice(2)}"))`,
        `        .macAlgorithm(${macAlg(c.alg)})`,
        "        .build();",
      ]
    : [
        `    NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(${q.java(c.jwksUri)})`,
        `        .jwsAlgorithm(${javaSig(c.alg)})`,
        "        .build();",
      ];
  return [
    "  @Bean",
    "  JwtDecoder jwtDecoder() {",
    ...key,
    `    Set<String> audiences = Set.of(${aud});`,
    "    OAuth2TokenValidator<Jwt> audienceValidator = jwt ->",
    "        jwt.getAudience() != null && jwt.getAudience().stream().anyMatch(audiences::contains)",
    "            ? OAuth2TokenValidatorResult.success()",
    '            : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "The required audience is missing", null));',
    "    decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(",
    `        new JwtTimestampValidator(Duration.ofSeconds(${c.skew})),`,
    `        new JwtIssuerValidator(${q.java(c.issuer)}),`,
    "        audienceValidator));",
    "    return decoder;",
    "  }",
  ].join("\n");
}
const SPRING_IMPORTS = [
  "import java.nio.charset.StandardCharsets;",
  "import java.time.Duration;",
  "import java.util.Set;",
  "import javax.crypto.spec.SecretKeySpec;",
  "import org.springframework.context.annotation.Bean;",
  "import org.springframework.context.annotation.Configuration;",
  "import org.springframework.security.config.Customizer;",
  "import org.springframework.security.config.annotation.web.builders.HttpSecurity;",
  "import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;",
  "import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;",
  "import org.springframework.security.oauth2.core.OAuth2Error;",
  "import org.springframework.security.oauth2.core.OAuth2TokenValidator;",
  "import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;",
  "import org.springframework.security.oauth2.jose.jws.MacAlgorithm;",
  "import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;",
  "import org.springframework.security.oauth2.jwt.Jwt;",
  "import org.springframework.security.oauth2.jwt.JwtDecoder;",
  "import org.springframework.security.oauth2.jwt.JwtIssuerValidator;",
  "import org.springframework.security.oauth2.jwt.JwtTimestampValidator;",
  "import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;",
  "import org.springframework.security.web.SecurityFilterChain;",
];

const springBoot = gen({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ JWT សម្រាប់ Spring Boot",
  overview: P(
    "Generates application.yml or application.properties for a Spring Boot resource server: issuer, JWK set URI, accepted algorithm and audiences.",
    "បង្កើត application.yml ឬ application.properties សម្រាប់ Spring Boot resource server៖ issuer JWK set URI ក្បួនដោះស្រាយដែលទទួលយក និង audiences។",
  ),
  purpose: P(
    "Gives a correct starting configuration with an explicit algorithm and no secret in the file.",
    "ផ្តល់ការកំណត់ចាប់ផ្តើមត្រឹមត្រូវ ជាមួយក្បួនដោះស្រាយច្បាស់លាស់ និងគ្មានសម្ងាត់ក្នុងឯកសារ។",
  ),
  whenToUse: P(
    "Use it when adding spring-boot-starter-oauth2-resource-server to a service.",
    "ប្រើពេលបន្ថែម spring-boot-starter-oauth2-resource-server ទៅសេវា។",
  ),
  useCase: P(
    "Protect a REST API that trusts tokens from your identity provider's JWKS.",
    "ការពារ REST API ដែលទុកចិត្ត token ពី JWKS របស់អ្នកផ្តល់អត្តសញ្ញាណ។",
  ),
  lib: "Spring Boot",
  algs: SPRING_ALGS,
  filename: "application.yml",
  language: "yaml",
  extra: [select("propsFormat", ["yaml", "properties"], "yaml")],
  related: "spring-security-jwt-configuration-generator",
  build: (c, o) => {
    [c.issuer, c.jwksUri, ...c.audiences].forEach((v) => noPlaceholders("value", v));
    const props = o.str("propsFormat", "yaml") === "properties";
    const secretRef = "${" + c.envVariable + "}";
    if (props) {
      const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/([:=#! ])/g, "\\$1");
      const base = "spring.security.oauth2.resourceserver.jwt";
      return [
        configComment("# Spring Boot resource server. No secret is stored here."),
        c.hmac ? `app.jwt.secret=${secretRef}` : `${base}.jwk-set-uri=${esc(c.jwksUri)}`,
        `${base}.issuer-uri=${esc(c.issuer)}`,
        `${base}.jws-algorithms=${c.alg}`,
        ...c.audiences.map((a, i) => `${base}.audiences[${i}]=${esc(a)}`),
      ].join("\n");
    }
    const lines = [
      configComment("# Spring Boot resource server. No secret is stored here."),
      "spring:",
      "  security:",
      "    oauth2:",
      "      resourceserver:",
      "        jwt:",
    ];
    if (!c.hmac) lines.push(`          jwk-set-uri: ${q.yaml(c.jwksUri)}`);
    lines.push(
      `          issuer-uri: ${q.yaml(c.issuer)}`,
      `          jws-algorithms: ${c.alg}`,
      "          audiences:",
      ...c.audiences.map((a) => `            - ${q.yaml(a)}`),
    );
    if (c.hmac)
      lines.push(
        "",
        "app:",
        "  jwt:",
        `    secret: ${q.yaml(secretRef)}  # read from the environment; build a JwtDecoder bean from it (see the Spring Security generator)`,
      );
    return lines.join("\n");
  },
  samples: [{ algorithm: "RS256" }, advanced("ES256", { propsFormat: "properties" })],
  verifyCommand: "python3 -c \"import yaml,sys; yaml.safe_load(open('application.yml'))\"",
  verifyLabel: P("Check that the YAML parses", "ពិនិត្យថា YAML អាចញែកបាន"),
});

const springSecurity = gen({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ Spring Security JWT",
  overview: P(
    "Generates a Spring Security configuration class: a JwtDecoder with algorithm, timestamp, issuer and audience validators and a stateless filter chain.",
    "បង្កើតថ្នាក់កំណត់ Spring Security៖ JwtDecoder ជាមួយ validator ក្បួនដោះស្រាយ ពេលវេលា issuer audience និង filter chain គ្មានសម័យ។",
  ),
  purpose: P(
    "Replaces the default decoder, which checks only the signature and expiry, with one that also checks issuer and audience.",
    "ជំនួស decoder លំនាំដើមដែលពិនិត្យតែហត្ថលេខា និងផុតកំណត់ ដោយមួយដែលពិនិត្យ issuer និង audience ផងដែរ។",
  ),
  whenToUse: P(
    "Use it when the Boot properties are not enough, or when you use an HMAC secret.",
    "ប្រើពេលលក្ខណៈសម្បត្តិ Boot មិនគ្រប់គ្រាន់ ឬប្រើសម្ងាត់ HMAC។",
  ),
  useCase: P(
    "Add an audience check so a token meant for another API is rejected.",
    "បន្ថែមការពិនិត្យ audience ដើម្បីបដិសេធ token ដែលសម្រាប់ API ផ្សេង។",
  ),
  lib: "Spring Security",
  algs: SPRING_ALGS,
  filename: "JwtSecurityConfig.java",
  language: "java",
  related: "spring-security-oauth2-resource-server-generator",
  build: (c) =>
    [
      ...SPRING_IMPORTS,
      "",
      "@Configuration",
      "@EnableWebSecurity",
      "public class JwtSecurityConfig {",
      "",
      "  @Bean",
      "  SecurityFilterChain filterChain(HttpSecurity http) throws Exception {",
      "    http",
      "        .csrf(csrf -> csrf.disable()) // stateless bearer API: no cookies, so no CSRF",
      "        .authorizeHttpRequests(a -> a.anyRequest().authenticated())",
      "        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));",
      "    return http.build();",
      "  }",
      "",
      springDecoder(c),
      "}",
    ].join("\n"),
  samples: [{ algorithm: "RS256" }, advanced("HS256")],
});

const springResource = gen({
  nameKh: "កម្មវិធីបង្កើត Spring Security OAuth2 Resource Server",
  overview: P(
    "Generates a Spring Security OAuth2 resource server: JWKS decoder, scope based authorization and a roles-claim authority converter.",
    "បង្កើត Spring Security OAuth2 resource server៖ decoder JWKS ការអនុញ្ញាតតាម scope និងអ្នកបម្លែងសិទ្ធិពី claim តួនាទី។",
  ),
  purpose: P(
    "Maps token scopes and roles to Spring authorities and protects endpoints with them.",
    "ផ្គូផ្គង scope និងតួនាទីរបស់ token ទៅសិទ្ធិ Spring ហើយការពារចំណុចបញ្ចប់ដោយវា។",
  ),
  whenToUse: P(
    "Use it for APIs that authorise by scope or role instead of just by being logged in.",
    "ប្រើសម្រាប់ API ដែលអនុញ្ញាតតាម scope ឬតួនាទី ជំនួសការគ្រាន់តែចូលប្រើ។",
  ),
  useCase: P(
    "Require scope read for GET /api/** and the claim roles for admin endpoints.",
    "តម្រូវ scope read សម្រាប់ GET /api/** និង claim roles សម្រាប់ចំណុចបញ្ចប់ admin។",
  ),
  lib: "Spring Security",
  algs: SPRING_ALGS,
  filename: "ResourceServerConfig.java",
  language: "java",
  extra: [text("scope", "read"), text("rolesClaim", "roles")],
  related: "spring-security-jwt-configuration-generator",
  build: (c, o) => {
    const scope = plain("scope", o.str("scope", "read") ?? "read", 100);
    const roles = plain("rolesClaim", o.str("rolesClaim", "roles") ?? "roles", 100);
    return [
      ...SPRING_IMPORTS,
      "import org.springframework.http.HttpMethod;",
      "import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;",
      "import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;",
      "",
      "@Configuration",
      "@EnableWebSecurity",
      "public class ResourceServerConfig {",
      "",
      "  @Bean",
      "  SecurityFilterChain api(HttpSecurity http) throws Exception {",
      "    http",
      "        .authorizeHttpRequests(a -> a",
      `            .requestMatchers(HttpMethod.GET, "/api/**").hasAuthority(${q.java("SCOPE_" + scope)})`,
      `            .requestMatchers("/admin/**").hasAuthority(${q.java("ROLE_ADMIN")})`,
      "            .anyRequest().authenticated())",
      "        .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(converter())));",
      "    return http.build();",
      "  }",
      "",
      "  JwtAuthenticationConverter converter() {",
      "    JwtGrantedAuthoritiesConverter scopes = new JwtGrantedAuthoritiesConverter(); // SCOPE_ from scope/scp",
      "    JwtGrantedAuthoritiesConverter roles = new JwtGrantedAuthoritiesConverter();",
      `    roles.setAuthoritiesClaimName(${q.java(roles)});`,
      '    roles.setAuthorityPrefix("ROLE_");',
      "    JwtAuthenticationConverter c = new JwtAuthenticationConverter();",
      "    c.setJwtGrantedAuthoritiesConverter(jwt -> {",
      "      var all = new java.util.ArrayList<org.springframework.security.core.GrantedAuthority>(scopes.convert(jwt));",
      "      all.addAll(roles.convert(jwt));",
      "      return all;",
      "    });",
      "    return c;",
      "  }",
      "",
      springDecoder(c),
      "}",
    ].join("\n");
  },
  samples: [{ algorithm: "RS256", scope: "read" }, advanced("ES256", { scope: 'read"; DROP', rolesClaim: "realm_access.roles" })],
});

const springClient = tool({
  nameKh: "កម្មវិធីបង្កើត Spring Security OAuth2 Client",
  family: "codegen",
  overview: P(
    "Generates the application.yml registration and the SecurityFilterChain for an OAuth2 / OpenID Connect login client.",
    "បង្កើតការចុះឈ្មោះ application.yml និង SecurityFilterChain សម្រាប់ OAuth2 / OpenID Connect login client។",
  ),
  purpose: P(
    "Wires authorization code login with PKCE and reads the client id and credential from the environment.",
    "តភ្ជាប់ការចូលដោយ authorization code ជាមួយ PKCE ហើយអាន client id និង credential ពីបរិស្ថាន។",
  ),
  whenToUse: P(
    "Use it for a web application that signs users in through an identity provider.",
    "ប្រើសម្រាប់កម្មវិធីគេហទំព័រដែលចូលអ្នកប្រើតាមរយៈអ្នកផ្តល់អត្តសញ្ញាណ។",
  ),
  useCase: P("Add Sign in with your company SSO to a Spring MVC application.", "បន្ថែម Sign in with SSO របស់ក្រុមហ៊ុនទៅកម្មវិធី Spring MVC។"),
  options: [
    text("registrationId", "my-idp"),
    text("issuer", "https://issuer.example.test"),
    text("clientIdEnv", "OAUTH_CLIENT_ID"),
    text("clientCredentialEnv", "OAUTH_CLIENT_SECRET"),
    text("scopes", "openid profile email"),
  ],
  run: form((o) => {
    const id = (o.str("registrationId", "my-idp") ?? "").trim();
    if (!/^[a-z][a-z0-9-]{0,30}$/.test(id))
      failErr("badOption", { name: "registrationId", reason: "use lower-case letters, digits and hyphens" });
    const issuer = noPlaceholders("issuer", httpUrl("issuer", o.str("issuer", "https://issuer.example.test") ?? ""));
    const idEnv = envName("clientIdEnv", o.str("clientIdEnv", "OAUTH_CLIENT_ID") ?? "");
    const secEnv = envName("clientCredentialEnv", o.str("clientCredentialEnv", "OAUTH_CLIENT_SECRET") ?? "");
    const scopes = listOf((o.str("scopes", "openid profile email") ?? "").replace(/\s+/g, ",")).map((s) =>
      noPlaceholders("scopes", plain("scopes", s, 100)),
    );
    const code = [
      banner("#", "application.yml"),
      "spring:",
      "  security:",
      "    oauth2:",
      "      client:",
      "        registration:",
      `          ${id}:`,
      `            client-id: ${q.yaml("${" + idEnv + "}")}`,
      `            client-secret: ${q.yaml("${" + secEnv + "}")}`,
      "            authorization-grant-type: authorization_code",
      `            redirect-uri: "{baseUrl}/login/oauth2/code/{registrationId}"`,
      `            scope: [${scopes.map(q.yaml).join(", ")}]`,
      "        provider:",
      `          ${id}:`,
      `            issuer-uri: ${q.yaml(issuer)}`,
      "",
      banner("//", "SecurityConfig.java"),
      "import org.springframework.context.annotation.Bean;",
      "import org.springframework.context.annotation.Configuration;",
      "import org.springframework.security.config.Customizer;",
      "import org.springframework.security.config.annotation.web.builders.HttpSecurity;",
      "import org.springframework.security.web.SecurityFilterChain;",
      "",
      "@Configuration",
      "public class SecurityConfig {",
      "  @Bean",
      "  SecurityFilterChain filterChain(HttpSecurity http) throws Exception {",
      "    http.authorizeHttpRequests(a -> a.anyRequest().authenticated())",
      "        .oauth2Login(Customizer.withDefaults()); // authorization code flow, state and PKCE handled by Spring",
      "    return http.build();",
      "  }",
      "}",
    ].join("\n");
    return codeOut(code, "oauth2-client.txt", "text/plain", {
      language: "yaml+java",
      secretsInOutput: "none (environment variables only)",
    });
  }),
  samples: [
    { registrationId: "my-idp" },
    { registrationId: "corp-sso", scopes: "openid, profile", clientIdEnv: "SSO_ID", clientCredentialEnv: "SSO_CRED" },
  ],
  related: "spring-security-oauth2-resource-server-generator",
  limits: STRUCT,
});

const nimbus = (c: Cfg): string[] => {
  const alg = `JWSAlgorithm.${c.alg}`;
  const aud = uniq(c.audiences).map(q.java).join(", ");
  return [
    `  static final String ISSUER = ${q.java(c.issuer)};`,
    `  static final Set<String> AUDIENCES = Set.of(${aud});`,
    "",
    "  static JWTClaimsSet verify(String token) throws Exception {",
    "    ConfigurableJWTProcessor<SecurityContext> processor = new DefaultJWTProcessor<>();",
    c.hmac
      ? `    byte[] secret = System.getenv(${q.java(c.envVariable)}).getBytes(StandardCharsets.UTF_8); // fails fast if unset`
      : `    JWKSource<SecurityContext> source = JWKSourceBuilder.create(new URL(${q.java(c.jwksUri)})).build();`,
    c.hmac
      ? `    processor.setJWSKeySelector(new JWSVerificationKeySelector<>(${alg}, new ImmutableSecret<>(secret)));`
      : `    processor.setJWSKeySelector(new JWSVerificationKeySelector<>(${alg}, source));`,
    "    processor.setJWTClaimsSetVerifier(new DefaultJWTClaimsVerifier<>(",
    // Nimbus probes contains(null), which Set.of rejects.
    "        new HashSet<>(AUDIENCES),",
    "        new JWTClaimsSet.Builder().issuer(ISSUER).build(),",
    '        new HashSet<>(Arrays.asList("sub", "exp", "iat")),',
    "        null));",
    "    return processor.process(token, null);",
    "  }",
  ];
};
const javaCode = gen({
  nameKh: "កម្មវិធីបង្កើតកូដ Java JWT",
  overview: P(
    "Generates Java code with Nimbus JOSE + JWT that verifies tokens with a pinned algorithm, issuer, audience and required claims, and signs tokens.",
    "បង្កើតកូដ Java ជាមួយ Nimbus JOSE + JWT ដែលផ្ទៀងផ្ទាត់ token ដោយក្បួនដោះស្រាយដែលបានជួសជាប់ issuer audience និង claims ត្រូវការ ព្រមទាំងចុះហត្ថលេខា token។",
  ),
  purpose: P(
    "Avoids the usual Java mistakes: trusting the header algorithm and skipping audience checks.",
    "ជៀសវាងកំហុស Java ទូទៅ៖ ទុកចិត្តក្បួនដោះស្រាយក្នុង header និងរំលងការពិនិត្យ audience។",
  ),
  whenToUse: P("Use it in plain Java or any non-Spring service.", "ប្រើក្នុង Java ធម្មតា ឬសេវាណាមិនមែន Spring។"),
  useCase: P("Add token verification to a servlet filter.", "បន្ថែមការផ្ទៀងផ្ទាត់ token ទៅ servlet filter។"),
  lib: "Nimbus JOSE + JWT",
  algs: ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512"],
  filename: "JwtSupport.java",
  language: "java",
  extra: [modeOpt, lifeOpt],
  related: "kotlin-jwt-code-generator",
  build: (c, o) => {
    const mode = o.str("mode", "verify");
    const sign = [
      "",
      "  static String sign(String subject) throws Exception {",
      "    Instant now = Instant.now();",
      "    JWTClaimsSet claims = new JWTClaimsSet.Builder()",
      "        .issuer(ISSUER).audience(List.copyOf(AUDIENCES)).subject(subject)",
      `        .issueTime(Date.from(now)).expirationTime(Date.from(now.plusSeconds(${secs(o)})))`,
      "        .jwtID(UUID.randomUUID().toString()).build();",
      c.hmac
        ? `    JWSSigner signer = new MACSigner(System.getenv(${q.java(c.envVariable)}).getBytes(StandardCharsets.UTF_8));`
        : c.alg.startsWith("ES")
          ? `    JWSSigner signer = new ECDSASigner((ECPrivateKey) loadPrivateKey(System.getenv("JWT_PRIVATE_KEY"), "EC")); // PKCS#8 PEM in the environment`
          : `    JWSSigner signer = new RSASSASigner(loadPrivateKey(System.getenv("JWT_PRIVATE_KEY"), "RSA")); // PKCS#8 PEM in the environment`,
      `    SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.${c.alg}).type(JOSEObjectType.JWT).build(), claims);`,
      "    jwt.sign(signer);",
      "    return jwt.serialize();",
      "  }",
      ...(c.hmac
        ? []
        : [
            "",
            "  static PrivateKey loadPrivateKey(String pem, String algorithm) throws Exception {",
            '    String body = pem.replaceAll("-----[A-Z ]+-----", "").replaceAll("\\\\s", "");',
            "    return KeyFactory.getInstance(algorithm).generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(body)));",
            "  }",
          ]),
    ];
    return [
      "import com.nimbusds.jose.*;",
      "import com.nimbusds.jose.crypto.*;",
      "import com.nimbusds.jose.jwk.source.*;",
      "import com.nimbusds.jose.proc.*;",
      "import com.nimbusds.jwt.*;",
      "import com.nimbusds.jwt.proc.*;",
      "import java.net.URL;",
      "import java.nio.charset.StandardCharsets;",
      "import java.security.*;",
      "import java.security.interfaces.ECPrivateKey;",
      "import java.security.spec.PKCS8EncodedKeySpec;",
      "import java.time.Instant;",
      "import java.util.*;",
      "",
      "public final class JwtSupport {",
      "  private JwtSupport() {}",
      "",
      ...nimbus(c),
      ...(mode === "verify" ? [] : sign),
      "}",
    ].join("\n");
  },
  samples: [{ algorithm: "RS256" }, advanced("HS256", { mode: "both", lifetime: "10m" })],
});

// ------------------------------------------------------------------------------------------ JavaScript / TypeScript / Node / Next
const JOSE_ALGS = ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512", "EdDSA"];
const audJs = (c: Cfg) => (c.audiences.length === 1 ? q.js(c.audiences[0]) : `[${uniq(c.audiences).map(q.js).join(", ")}]`);

function joseVerify(c: Cfg, ts: boolean, exp = true): string[] {
  const t = (s: string) => (ts ? s : "");
  return [
    `import { jwtVerify${c.hmac ? "" : ", createRemoteJWKSet"}${ts ? ", type JWTPayload" : ""} } from "jose";`,
    "",
    ...(c.hmac
      ? [
          `const raw = process.env[${q.js(c.envVariable)}];`,
          'if (!raw || raw.length < 32) throw new Error("The JWT secret is missing or shorter than 32 characters");',
          "const key = new TextEncoder().encode(raw);",
        ]
      : [`const key = createRemoteJWKSet(new URL(${q.js(c.jwksUri)})); // caches and refreshes keys, selects by kid`]),
    "",
    `${exp ? "export " : ""}async function verifyToken(token${t(": string")})${t(": Promise<JWTPayload>")} {`,
    "  const { payload } = await jwtVerify(token, key, {",
    `    algorithms: [${q.js(c.alg)}], // explicit allow-list: the token header never chooses`,
    `    issuer: ${q.js(c.issuer)},`,
    `    audience: ${audJs(c)},`,
    `    clockTolerance: ${c.skew},`,
    '    requiredClaims: ["exp", "iat", "sub"],',
    "  });",
    "  return payload;",
    "}",
  ];
}
function joseSign(c: Cfg, ts: boolean, life: number): string[] {
  const t = (s: string) => (ts ? s : "");
  return [
    "",
    `export async function signToken(subject${t(": string")}, claims${t(": Record<string, unknown>")} = {})${t(": Promise<string>")} {`,
    ...(c.hmac
      ? ["  const key = new TextEncoder().encode(process.env[" + q.js(c.envVariable) + "] ?? '');"]
      : [`  const key = await importPKCS8(process.env.JWT_PRIVATE_KEY ?? "", ${q.js(c.alg)}); // PKCS#8 PEM from the environment`]),
    "  return await new SignJWT(claims)",
    `    .setProtectedHeader({ alg: ${q.js(c.alg)}, typ: "JWT" })`,
    `    .setIssuer(${q.js(c.issuer)})`,
    `    .setAudience(${audJs(c)})`,
    "    .setSubject(subject)",
    "    .setIssuedAt()",
    `    .setExpirationTime(${q.js(`${life}s`)})`,
    "    .setJti(crypto.randomUUID())",
    "    .sign(key);",
    "}",
  ];
}
function jsBuild(ts: boolean) {
  return (c: Cfg, o: Opts): string => {
    const mode = o.str("mode", "verify");
    const body = joseVerify(c, ts);
    if (mode !== "verify") {
      body[0] = body[0]
        .replace("import { ", "import { SignJWT, " + (c.hmac ? "" : "importPKCS8, "))
        .replace(", type JWTPayload", ts ? ", type JWTPayload" : "");
      body.push(...joseSign(c, ts, secs(o)));
    }
    return body.join("\n");
  };
}
const jsCode = gen({
  nameKh: "កម្មវិធីបង្កើតកូដ JavaScript JWT",
  overview: P(
    "Generates JavaScript (ES modules) with the jose library to verify tokens with a pinned algorithm, issuer, audience and clock tolerance, and to sign tokens.",
    "បង្កើត JavaScript (ES modules) ជាមួយ library jose ដើម្បីផ្ទៀងផ្ទាត់ token ដោយក្បួនដោះស្រាយដែលបានជួសជាប់ issuer audience និងការអនុគ្រោះនាឡិកា ព្រមទាំងចុះហត្ថលេខា token។",
  ),
  purpose: P(
    "Produces the verification code most applications forget to write correctly.",
    "បង្កើតកូដផ្ទៀងផ្ទាត់ដែលកម្មវិធីភាគច្រើនភ្លេចសរសេរឱ្យត្រឹមត្រូវ។",
  ),
  whenToUse: P("Use it in Node.js, Deno, Bun or any runtime with WebCrypto.", "ប្រើក្នុង Node.js, Deno, Bun ឬ runtime ណាមួយដែលមាន WebCrypto។"),
  useCase: P("Verify access tokens in a serverless function.", "ផ្ទៀងផ្ទាត់ access token ក្នុង serverless function។"),
  lib: "jose",
  algs: JOSE_ALGS,
  filename: "jwt.mjs",
  mime: "text/javascript",
  language: "javascript",
  extra: [modeOpt, lifeOpt],
  related: "typescript-jwt-code-generator",
  build: jsBuild(false),
  samples: [{ algorithm: "RS256" }, advanced("HS256", { mode: "both" })],
  verifyCommand: "node --check jwt.mjs",
  verifyLabel: P("Check the JavaScript syntax", "ពិនិត្យវាក្យសម្ពន្ធ JavaScript"),
});
const tsCode = gen({
  nameKh: "កម្មវិធីបង្កើតកូដ TypeScript JWT",
  overview: P(
    "The TypeScript version of the jose generator: typed verify and sign functions with the same secure defaults.",
    "កំណែ TypeScript នៃកម្មវិធីបង្កើត jose៖ មុខងារ verify និង sign មានប្រភេទ ជាមួយលំនាំដើមសុវត្ថិភាពដូចគ្នា។",
  ),
  purpose: P("Gives typed claims and an explicit algorithm allow-list.", "ផ្តល់ claims មានប្រភេទ និងបញ្ជីក្បួនដោះស្រាយដែលអនុញ្ញាតយ៉ាងច្បាស់លាស់។"),
  whenToUse: P("Use it in a TypeScript service or library.", "ប្រើក្នុងសេវា ឬ library TypeScript។"),
  useCase: P(
    "Add a typed verifyToken helper to a Fastify or NestJS backend.",
    "បន្ថែម verifyToken ជំនួយដែលមានប្រភេទទៅ Fastify ឬ NestJS backend។",
  ),
  lib: "jose",
  algs: JOSE_ALGS,
  filename: "jwt.ts",
  mime: "text/plain",
  language: "typescript",
  extra: [modeOpt, lifeOpt],
  related: "javascript-jwt-code-generator",
  build: jsBuild(true),
  samples: [{ algorithm: "ES256" }, advanced("HS384", { mode: "both", lifetime: "1h" })],
});
const nodeConfig = gen({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ JWT សម្រាប់ Node.js",
  overview: P(
    "Generates an Express middleware that requires a valid Bearer token and an .env.example with placeholders only.",
    "បង្កើត Express middleware ដែលតម្រូវ Bearer token ត្រឹមត្រូវ និង .env.example ដែលមានតែកន្លែងដាក់ប៉ុណ្ណោះ។",
  ),
  purpose: P(
    "Gives a drop-in auth middleware that answers 401 with a safe message and never leaks details.",
    "ផ្តល់ middleware ផ្ទៀងផ្ទាត់ដែលអាចដាក់បានភ្លាមៗ ដែលឆ្លើយ 401 ជាមួយសារសុវត្ថិភាព ហើយមិនលេចព័ត៌មានលម្អិតទេ។",
  ),
  whenToUse: P("Use it to protect Express routes.", "ប្រើដើម្បីការពារ route របស់ Express។"),
  useCase: P("Protect /api with the same verification as your gateway.", "ការពារ /api ដោយការផ្ទៀងផ្ទាត់ដូច gateway របស់អ្នក។"),
  lib: "jose",
  algs: JOSE_ALGS,
  filename: "auth.mjs",
  mime: "text/javascript",
  language: "javascript",
  related: "nextjs-jwt-configuration-generator",
  build: (c) =>
    [
      banner("//", "auth.mjs"),
      ...joseVerify(c, false),
      "",
      "export async function requireAuth(req, res, next) {",
      '  const m = /^Bearer ([A-Za-z0-9._-]+)$/.exec(req.get("authorization") ?? "");',
      '  if (!m) return res.status(401).json({ error: "unauthorized" });',
      "  try {",
      "    req.auth = await verifyToken(m[1]);",
      "    return next();",
      "  } catch {",
      '    return res.status(401).json({ error: "unauthorized" }); // never echo the reason to the caller',
      "  }",
      "}",
      "",
      banner("//", "server.mjs (usage)"),
      'import express from "express";',
      'import { requireAuth } from "./auth.mjs";',
      "const app = express();",
      'app.use("/api", requireAuth);',
      "",
      banner("#", ".env.example"),
      c.hmac
        ? `# ${c.envVariable}= (set at least 32 random bytes; never commit the real value)`
        : configComment("# No secret is needed: public keys are fetched from the JWKS URL above."),
    ].join("\n"),
  samples: [{ algorithm: "RS256" }, advanced("HS256")],
});
const nextConfig = gen({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ JWT សម្រាប់ Next.js",
  overview: P(
    "Generates a Next.js middleware.ts (Edge runtime compatible) that verifies Bearer tokens with jose for the paths you choose.",
    "បង្កើត Next.js middleware.ts (ត្រូវគ្នាជាមួយ Edge runtime) ដែលផ្ទៀងផ្ទាត់ Bearer token ដោយ jose សម្រាប់ផ្លូវដែលអ្នកជ្រើស។",
  ),
  purpose: P("Rejects unauthenticated requests before they reach route handlers.", "បដិសេធសំណើដែលមិនបានផ្ទៀងផ្ទាត់ មុនពួកវាទៅដល់ route handler។"),
  whenToUse: P("Use it to guard API routes in the App Router.", "ប្រើដើម្បីការពារ API route ក្នុង App Router។"),
  useCase: P("Protect /api/:path* while leaving public pages open.", "ការពារ /api/:path* ខណៈទុកទំព័រសាធារណៈបើកចំហ។"),
  lib: "jose (Edge runtime)",
  algs: JOSE_ALGS,
  filename: "middleware.ts",
  language: "typescript",
  extra: [text("location", "/api/:path*")],
  related: "nodejs-jwt-configuration-generator",
  build: (c, o) => {
    const m = (o.str("location", "/api/:path*") ?? "").trim();
    if (!/^\/[A-Za-z0-9/_:*.-]*$/.test(m)) failErr("badOption", { name: "location", reason: "use a path such as /api/:path*" });
    return [
      'import { NextRequest, NextResponse } from "next/server";',
      ...joseVerify(c, true, false),
      "",
      "export async function middleware(req: NextRequest) {",
      '  const m = /^Bearer ([A-Za-z0-9._-]+)$/.exec(req.headers.get("authorization") ?? "");',
      '  if (!m) return NextResponse.json({ error: "unauthorized" }, { status: 401 });',
      "  try {",
      "    await verifyToken(m[1]);",
      "    return NextResponse.next();",
      "  } catch {",
      '    return NextResponse.json({ error: "unauthorized" }, { status: 401 });',
      "  }",
      "}",
      "",
      `export const config = { matcher: [${q.js(m)}] };`,
    ]
      .join("\n")
      .replace("import { jwtVerify", "import { jwtVerify");
  },
  samples: [{ algorithm: "RS256" }, advanced("EdDSA", { location: "/dashboard/:path*" })],
});

// ------------------------------------------------------------------------------------------ Python
const PYJWT_ALGS = [
  "HS256",
  "HS384",
  "HS512",
  "RS256",
  "RS384",
  "RS512",
  "PS256",
  "PS384",
  "PS512",
  "ES256",
  "ES384",
  "ES512",
  "ES256K",
  "EdDSA",
];
const hmacBytes = (alg: string) => (alg === "HS512" ? 64 : alg === "HS384" ? 48 : 32);
const audPy = (c: Cfg) => `[${uniq(c.audiences).map(q.python).join(", ")}]`;
function pyVerifyBody(c: Cfg): string[] {
  return [
    "import os",
    "import jwt",
    ...(c.hmac ? [] : ["from jwt import PyJWKClient"]),
    "",
    `ISSUER = ${q.python(c.issuer)}`,
    `AUDIENCES = ${audPy(c)}`,
    `ALGORITHMS = [${q.python(c.alg)}]  # explicit allow-list: never take it from the token`,
    ...(c.hmac
      ? [
          `_SECRET = os.environ[${q.python(c.envVariable)}]  # raises KeyError when unset`,
          `if len(_SECRET.encode()) < ${hmacBytes(c.alg)}:`,
          `    raise RuntimeError("The JWT secret is shorter than ${hmacBytes(c.alg)} bytes")`,
        ]
      : [`_JWKS = PyJWKClient(${q.python(c.jwksUri)})  # caches keys; selects by kid`]),
    "",
    "def verify_token(token: str) -> dict:",
    c.hmac ? "    key = _SECRET" : "    key = _JWKS.get_signing_key_from_jwt(token).key",
    "    return jwt.decode(",
    "        token,",
    "        key,",
    "        algorithms=ALGORITHMS,",
    "        audience=AUDIENCES,",
    "        issuer=ISSUER,",
    `        leeway=${c.skew},`,
    '        options={"require": ["exp", "iat", "iss", "aud", "sub"]},',
    "    )",
  ];
}
const pythonCode = gen({
  nameKh: "កម្មវិធីបង្កើតកូដ Python JWT",
  overview: P(
    "Generates Python with PyJWT that verifies tokens with a pinned algorithm, issuer, audience, required claims and leeway, and signs tokens.",
    "បង្កើត Python ជាមួយ PyJWT ដែលផ្ទៀងផ្ទាត់ token ដោយក្បួនដោះស្រាយដែលបានជួសជាប់ issuer audience claims ត្រូវការ និងការអនុគ្រោះ ព្រមទាំងចុះហត្ថលេខា token។",
  ),
  purpose: P(
    "Makes the safe call the default: algorithms list, audience, issuer and required claims.",
    "ធ្វើឱ្យការហៅដែលមានសុវត្ថិភាពជាលំនាំដើម៖ បញ្ជីក្បួនដោះស្រាយ audience issuer និង claims ត្រូវការ។",
  ),
  whenToUse: P("Use it in scripts, workers and any Python service.", "ប្រើក្នុងស្គ្រីប worker និងសេវា Python ណាមួយ។"),
  useCase: P("Validate tokens in a Celery task or a Flask view.", "ផ្ទៀងផ្ទាត់ token ក្នុង Celery task ឬ Flask view។"),
  lib: "PyJWT",
  algs: PYJWT_ALGS,
  filename: "jwt_support.py",
  mime: "text/x-python",
  language: "python",
  extra: [modeOpt, lifeOpt],
  related: "fastapi-jwt-configuration-generator",
  build: (c, o) => {
    const lines = pyVerifyBody(c);
    if (o.str("mode", "verify") !== "verify") {
      lines.splice(2, 0, "import time", "import uuid");
      lines.push(
        "",
        "def sign_token(subject: str, extra: dict | None = None) -> str:",
        "    now = int(time.time())",
        '    claims = {"iss": ISSUER, "aud": AUDIENCES[0], "sub": subject, "iat": now,',
        `              "exp": now + ${secs(o)}, "jti": str(uuid.uuid4()), **(extra or {})}`,
        c.hmac ? "    key = _SECRET" : '    key = os.environ["JWT_PRIVATE_KEY"]  # PKCS#8 PEM from the environment',
        `    return jwt.encode(claims, key, algorithm=${q.python(c.alg)}, headers={"typ": "JWT"})`,
      );
    }
    return lines.join("\n");
  },
  samples: [{ algorithm: "RS256" }, advanced("HS256", { mode: "both" })],
  verifyCommand: "python3 -m py_compile jwt_support.py",
  verifyLabel: P("Check the Python syntax", "ពិនិត្យវាក្យសម្ពន្ធ Python"),
});
const djangoConfig = gen({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ JWT សម្រាប់ Django",
  overview: P(
    "Generates the SIMPLE_JWT and REST_FRAMEWORK settings for djangorestframework-simplejwt with a pinned algorithm, issuer, audience and leeway.",
    "បង្កើតការកំណត់ SIMPLE_JWT និង REST_FRAMEWORK សម្រាប់ djangorestframework-simplejwt ជាមួយក្បួនដោះស្រាយដែលបានជួសជាប់ issuer audience និងការអនុគ្រោះ។",
  ),
  purpose: P(
    "Replaces the defaults (which have no issuer or audience check) with a deliberate configuration.",
    "ជំនួសលំនាំដើម (ដែលគ្មានការពិនិត្យ issuer ឬ audience) ដោយការកំណត់ដែលបានគិតទុក។",
  ),
  whenToUse: P("Use it when adding JWT authentication to Django REST framework.", "ប្រើពេលបន្ថែមការផ្ទៀងផ្ទាត់ JWT ទៅ Django REST framework។"),
  useCase: P(
    "Verify tokens issued by a separate identity provider through its JWKS.",
    "ផ្ទៀងផ្ទាត់ token ដែលចេញដោយអ្នកផ្តល់អត្តសញ្ញាណដាច់ដោយឡែកតាមរយៈ JWKS របស់វា។",
  ),
  lib: "djangorestframework-simplejwt",
  algs: ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "ES256", "ES384", "ES512"],
  filename: "settings_jwt.py",
  mime: "text/x-python",
  language: "python",
  related: "python-jwt-code-generator",
  build: (c) =>
    [
      "import os",
      "from datetime import timedelta",
      "",
      "REST_FRAMEWORK = {",
      '    "DEFAULT_AUTHENTICATION_CLASSES": ("rest_framework_simplejwt.authentication.JWTAuthentication",),',
      '    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),',
      "}",
      "",
      "SIMPLE_JWT = {",
      `    "ALGORITHM": ${q.python(c.alg)},`,
      c.hmac
        ? `    "SIGNING_KEY": os.environ[${q.python(c.envVariable)}],  # at least 32 random bytes`
        : `    "JWK_URL": ${q.python(c.jwksUri)},  # verifies by kid, no private key needed here`,
      `    "ISSUER": ${q.python(c.issuer)},`,
      `    "AUDIENCE": ${q.python(c.audiences[0])},`,
      `    "LEEWAY": ${c.skew},`,
      '    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=10),',
      '    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),',
      '    "ROTATE_REFRESH_TOKENS": True,',
      '    "BLACKLIST_AFTER_ROTATION": True,',
      '    "AUTH_HEADER_TYPES": ("Bearer",),',
      "}",
      ...(c.audiences.length > 1
        ? ["# simplejwt checks one audience: " + c.audiences.length + " were given, only the first is enforced here."]
        : []),
    ].join("\n"),
  samples: [{ algorithm: "RS256" }, advanced("HS512")],
  verifyCommand: "python3 -m py_compile settings_jwt.py",
  verifyLabel: P("Check the Python syntax", "ពិនិត្យវាក្យសម្ពន្ធ Python"),
});
const fastapiConfig = gen({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ JWT សម្រាប់ FastAPI",
  overview: P(
    "Generates a FastAPI dependency using HTTPBearer and PyJWT that returns the verified claims or answers 401.",
    "បង្កើត FastAPI dependency ដោយប្រើ HTTPBearer និង PyJWT ដែលបញ្ជូន claims ដែលបានផ្ទៀងផ្ទាត់ ឬឆ្លើយ 401។",
  ),
  purpose: P(
    "Shows the idiomatic way to protect routes with Depends and keeps error text generic.",
    "បង្ហាញវិធីដែលសមរម្យក្នុងការការពារ route ដោយ Depends និងរក្សាសារកំហុសទូទៅ។",
  ),
  whenToUse: P("Use it when adding bearer authentication to a FastAPI app.", "ប្រើពេលបន្ថែមការផ្ទៀងផ្ទាត់ bearer ទៅកម្មវិធី FastAPI។"),
  useCase: P("Protect an /items router and read the sub claim in handlers.", "ការពារ router /items ហើយអាន claim sub ក្នុង handler។"),
  lib: "PyJWT",
  algs: PYJWT_ALGS,
  filename: "auth.py",
  mime: "text/x-python",
  language: "python",
  related: "python-jwt-code-generator",
  build: (c) =>
    [
      "from fastapi import Depends, HTTPException, status",
      "from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer",
      ...pyVerifyBody(c).filter((l) => l !== ""),
      "",
      "bearer = HTTPBearer(auto_error=True)",
      "",
      "def current_claims(credentials: HTTPAuthorizationCredentials = Depends(bearer)) -> dict:",
      "    try:",
      "        return verify_token(credentials.credentials)",
      "    except jwt.PyJWTError:",
      '        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token", headers={"WWW-Authenticate": "Bearer"})',
      "",
      "# usage: @app.get('/me') def me(claims: dict = Depends(current_claims)): ...",
    ].join("\n"),
  samples: [{ algorithm: "ES256" }, advanced("HS256")],
  verifyCommand: "python3 -m py_compile auth.py",
  verifyLabel: P("Check the Python syntax", "ពិនិត្យវាក្យសម្ពន្ធ Python"),
});

// ------------------------------------------------------------------------------------------ .NET
const DOTNET: Record<string, string> = {
  HS256: "HmacSha256",
  HS384: "HmacSha384",
  HS512: "HmacSha512",
  RS256: "RsaSha256",
  RS384: "RsaSha384",
  RS512: "RsaSha512",
  PS256: "RsaSsaPssSha256",
  PS384: "RsaSsaPssSha384",
  PS512: "RsaSsaPssSha512",
  ES256: "EcdsaSha256",
  ES384: "EcdsaSha384",
  ES512: "EcdsaSha512",
};
const dotnetAud = (c: Cfg) => `new[] { ${uniq(c.audiences).map(q.csharp).join(", ")} }`;
const aspnet = gen({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ JWT សម្រាប់ ASP.NET Core",
  overview: P(
    "Generates Program.cs for ASP.NET Core JWT bearer authentication with TokenValidationParameters: issuer, audiences, lifetime, clock skew, signing key and valid algorithms.",
    "បង្កើត Program.cs សម្រាប់ការផ្ទៀងផ្ទាត់ JWT bearer របស់ ASP.NET Core ជាមួយ TokenValidationParameters៖ issuer audiences អាយុកាល clock skew កូនសោចុះហត្ថលេខា និងក្បួនដោះស្រាយត្រឹមត្រូវ។",
  ),
  purpose: P(
    "Turns on every validation flag explicitly and pins ValidAlgorithms.",
    "បើកទង់ផ្ទៀងផ្ទាត់ទាំងអស់យ៉ាងច្បាស់លាស់ និងជួសជាប់ ValidAlgorithms។",
  ),
  whenToUse: P("Use it when adding AddJwtBearer to a minimal API or MVC app.", "ប្រើពេលបន្ថែម AddJwtBearer ទៅ minimal API ឬកម្មវិធី MVC។"),
  useCase: P(
    "Authorize an API with tokens from Entra ID, Keycloak or your own issuer.",
    "អនុញ្ញាត API ដោយ token ពី Entra ID, Keycloak ឬ issuer ផ្ទាល់ខ្លួន។",
  ),
  lib: "ASP.NET Core JwtBearer",
  algs: Object.keys(DOTNET),
  filename: "Program.cs",
  language: "csharp",
  related: "csharp-jwt-code-generator",
  build: (c) =>
    [
      "using System.Text;",
      "using Microsoft.AspNetCore.Authentication.JwtBearer;",
      "using Microsoft.IdentityModel.Tokens;",
      "",
      "var builder = WebApplication.CreateBuilder(args);",
      "",
      "builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>",
      "{",
      ...(c.hmac
        ? []
        : [
            `    options.Authority = ${q.csharp(c.issuer)}; // OIDC discovery finds the signing keys (${c.jwksUri.length > 0 ? "JWKS" : ""})`,
            "    options.RequireHttpsMetadata = true;",
          ]),
      "    options.MapInboundClaims = false;",
      "    options.TokenValidationParameters = new TokenValidationParameters",
      "    {",
      "        ValidateIssuer = true,",
      `        ValidIssuer = ${q.csharp(c.issuer)},`,
      "        ValidateAudience = true,",
      `        ValidAudiences = ${dotnetAud(c)},`,
      "        ValidateLifetime = true,",
      "        RequireExpirationTime = true,",
      `        ClockSkew = TimeSpan.FromSeconds(${c.skew}),`,
      "        ValidateIssuerSigningKey = true,",
      `        ValidAlgorithms = new[] { SecurityAlgorithms.${DOTNET[c.alg]} },`,
      ...(c.hmac
        ? [
            "        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(",
            `            Environment.GetEnvironmentVariable(${q.csharp(c.envVariable)}) ?? throw new InvalidOperationException("The JWT secret is not set"))),`,
          ]
        : []),
      "    };",
      "});",
      "builder.Services.AddAuthorization();",
      "",
      "var app = builder.Build();",
      "app.UseAuthentication();",
      "app.UseAuthorization();",
      'app.MapGet("/me", (HttpContext c) => c.User.Identity?.Name).RequireAuthorization();',
      "app.Run();",
    ].join("\n"),
  samples: [{ algorithm: "RS256" }, advanced("HS256")],
});
const csharpCode = gen({
  nameKh: "កម្មវិធីបង្កើតកូដ C# JWT",
  overview: P(
    "Generates C# with Microsoft.IdentityModel (JsonWebTokenHandler) to verify tokens with pinned algorithms and to sign tokens.",
    "បង្កើត C# ជាមួយ Microsoft.IdentityModel (JsonWebTokenHandler) ដើម្បីផ្ទៀងផ្ទាត់ token ដោយក្បួនដោះស្រាយជួសជាប់ និងចុះហត្ថលេខា token។",
  ),
  purpose: P(
    "Provides explicit, library-supported validation outside ASP.NET pipelines.",
    "ផ្តល់ការផ្ទៀងផ្ទាត់ច្បាស់លាស់ដែល library គាំទ្រ នៅក្រៅ pipeline របស់ ASP.NET។",
  ),
  whenToUse: P("Use it in console apps, workers and libraries.", "ប្រើក្នុងកម្មវិធី console worker និង library។"),
  useCase: P("Validate a token in a message consumer.", "ផ្ទៀងផ្ទាត់ token ក្នុងអ្នកប្រើប្រាស់សារ។"),
  lib: "Microsoft.IdentityModel",
  algs: Object.keys(DOTNET),
  filename: "JwtSupport.cs",
  language: "csharp",
  extra: [modeOpt, lifeOpt],
  related: "asp-net-core-jwt-configuration-generator",
  build: (c, o) => {
    const mode = o.str("mode", "verify");
    const rsa = c.alg.startsWith("ES") ? "ECDsa" : "RSA";
    const keyCode = c.hmac
      ? [
          `        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(Environment.GetEnvironmentVariable(${q.csharp(c.envVariable)})!));`,
        ]
      : [
          `        using var algo = ${rsa}.Create();`,
          '        algo.ImportFromPem(Environment.GetEnvironmentVariable("JWT_PRIVATE_KEY")!); // PKCS#8 PEM',
          `        var key = new ${rsa === "RSA" ? "RsaSecurityKey" : "ECDsaSecurityKey"}(algo);`,
        ];
    return [
      "using System.Text;",
      "using Microsoft.IdentityModel.JsonWebTokens;",
      "using Microsoft.IdentityModel.Protocols;",
      "using Microsoft.IdentityModel.Protocols.OpenIdConnect;",
      "using Microsoft.IdentityModel.Tokens;",
      "",
      "public static class JwtSupport",
      "{",
      `    private const string Issuer = ${q.csharp(c.issuer)};`,
      `    private static readonly string[] Audiences = ${dotnetAud(c)};`,
      "",
      "    public static async Task<IDictionary<string, object>> VerifyAsync(string token, CancellationToken ct = default)",
      "    {",
      c.hmac
        ? `        var keys = new SecurityKey[] { new SymmetricSecurityKey(Encoding.UTF8.GetBytes(Environment.GetEnvironmentVariable(${q.csharp(c.envVariable)})!)) };`
        : `        var manager = new ConfigurationManager<OpenIdConnectConfiguration>(Issuer.TrimEnd('/') + "/.well-known/openid-configuration", new OpenIdConnectConfigurationRetriever());\n        var keys = (await manager.GetConfigurationAsync(ct)).SigningKeys;`,
      "        var result = await new JsonWebTokenHandler().ValidateTokenAsync(token, new TokenValidationParameters",
      "        {",
      "            ValidateIssuer = true, ValidIssuer = Issuer,",
      "            ValidateAudience = true, ValidAudiences = Audiences,",
      `            ValidateLifetime = true, RequireExpirationTime = true, ClockSkew = TimeSpan.FromSeconds(${c.skew}),`,
      "            ValidateIssuerSigningKey = true, IssuerSigningKeys = keys,",
      `            ValidAlgorithms = new[] { SecurityAlgorithms.${DOTNET[c.alg]} },`,
      "        });",
      '        if (!result.IsValid) throw new SecurityTokenException("Invalid token", result.Exception);',
      "        return result.Claims;",
      "    }",
      ...(mode === "verify"
        ? []
        : [
            "",
            "    public static string Sign(string subject)",
            "    {",
            ...keyCode,
            "        var descriptor = new SecurityTokenDescriptor",
            "        {",
            '            Issuer = Issuer, Audience = Audiences[0], Subject = new System.Security.Claims.ClaimsIdentity(new[] { new System.Security.Claims.Claim("sub", subject) }),',
            `            IssuedAt = DateTime.UtcNow, Expires = DateTime.UtcNow.AddSeconds(${secs(o)}),`,
            `            SigningCredentials = new SigningCredentials(key, SecurityAlgorithms.${DOTNET[c.alg]}),`,
            "        };",
            "        return new JsonWebTokenHandler().CreateToken(descriptor);",
            "    }",
          ]),
      "}",
    ].join("\n");
  },
  samples: [{ algorithm: "RS256" }, advanced("HS256", { mode: "both" })],
});

// ------------------------------------------------------------------------------------------ PHP / Laravel
const phpCode = gen({
  nameKh: "កម្មវិធីបង្កើតកូដ PHP JWT",
  overview: P(
    "Generates PHP with firebase/php-jwt: JWT::decode with a Key bound to one algorithm, issuer and audience checks, leeway and signing.",
    "បង្កើត PHP ជាមួយ firebase/php-jwt៖ JWT::decode ជាមួយ Key ចងនឹងក្បួនដោះស្រាយមួយ ការពិនិត្យ issuer និង audience leeway និងការចុះហត្ថលេខា។",
  ),
  purpose: P(
    "php-jwt does not check iss or aud itself, so the generated code does it.",
    "php-jwt មិនពិនិត្យ iss ឬ aud ដោយខ្លួនឯងទេ ដូច្នេះកូដដែលបង្កើតធ្វើវា។",
  ),
  whenToUse: P("Use it in plain PHP, Slim or Symfony services.", "ប្រើក្នុង PHP ធម្មតា Slim ឬសេវា Symfony។"),
  useCase: P("Validate a bearer token in a middleware.", "ផ្ទៀងផ្ទាត់ bearer token ក្នុង middleware។"),
  lib: "firebase/php-jwt",
  algs: ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "ES256", "ES384", "EdDSA"],
  filename: "jwt_support.php",
  mime: "text/x-php",
  language: "php",
  extra: [modeOpt, lifeOpt],
  related: "laravel-jwt-configuration-generator",
  build: (c, o) => {
    const aud = `[${uniq(c.audiences).map(q.php).join(", ")}]`;
    const mode = o.str("mode", "verify");
    return [
      "<?php",
      "declare(strict_types=1);",
      "",
      "use Firebase\\JWT\\JWK;",
      "use Firebase\\JWT\\JWT;",
      "use Firebase\\JWT\\Key;",
      "",
      `const JWT_ISSUER = ${q.php(c.issuer)};`,
      `const JWT_AUDIENCES = ${aud};`,
      `const JWT_ALGORITHM = ${q.php(c.alg)};`,
      "",
      "function verifyToken(string $token): array",
      "{",
      `    JWT::$leeway = ${c.skew};`,
      ...(c.hmac
        ? [
            `    $secret = getenv(${q.php(c.envVariable)});`,
            "    if ($secret === false || strlen($secret) < 32) { throw new RuntimeException('The JWT secret is missing or too short'); }",
            "    $keys = new Key($secret, JWT_ALGORITHM);",
          ]
        : [
            `    $jwks = json_decode((string) file_get_contents(${q.php(c.jwksUri)}), true, 512, JSON_THROW_ON_ERROR); // cache this`,
            "    $keys = JWK::parseKeySet($jwks, JWT_ALGORITHM);",
          ]),
      "    $claims = (array) JWT::decode($token, $keys);",
      "    if (($claims['iss'] ?? null) !== JWT_ISSUER) { throw new UnexpectedValueException('Invalid issuer'); }",
      "    $aud = (array) ($claims['aud'] ?? []);",
      "    if (array_intersect($aud, JWT_AUDIENCES) === []) { throw new UnexpectedValueException('Invalid audience'); }",
      "    foreach (['exp', 'iat', 'sub'] as $c) { if (!isset($claims[$c])) { throw new UnexpectedValueException('Missing claim'); } }",
      "    return $claims;",
      "}",
      ...(mode === "verify"
        ? []
        : [
            "",
            "function signToken(string $subject): string",
            "{",
            "    $now = time();",
            `    $claims = ['iss' => JWT_ISSUER, 'aud' => JWT_AUDIENCES[0], 'sub' => $subject, 'iat' => $now, 'exp' => $now + ${secs(o)}, 'jti' => bin2hex(random_bytes(16))];`,
            c.hmac ? `    $key = getenv(${q.php(c.envVariable)});` : "    $key = getenv('JWT_PRIVATE_KEY'); // PEM from the environment",
            "    return JWT::encode($claims, $key, JWT_ALGORITHM);",
            "}",
          ]),
    ].join("\n");
  },
  samples: [{ algorithm: "RS256" }, advanced("HS256", { mode: "both" })],
  verifyCommand: "php -l jwt_support.php",
  verifyLabel: P("Check the PHP syntax", "ពិនិត្យវាក្យសម្ពន្ធ PHP"),
});
const laravelConfig = gen({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ JWT សម្រាប់ Laravel",
  overview: P(
    "Generates config/jwt.php and the auth guard for tymon/jwt-auth, reading keys and secrets from env().",
    "បង្កើត config/jwt.php និង auth guard សម្រាប់ tymon/jwt-auth ដោយអានកូនសោ និងសម្ងាត់ពី env()។",
  ),
  purpose: P(
    "Sets the algorithm, short ttl, leeway, required claims and blacklist deliberately.",
    "កំណត់ក្បួនដោះស្រាយ ttl ខ្លី leeway claims ត្រូវការ និង blacklist ដោយចេតនា។",
  ),
  whenToUse: P("Use it after composer require tymon/jwt-auth.", "ប្រើបន្ទាប់ពី composer require tymon/jwt-auth។"),
  useCase: P(
    "Configure an api guard that issues and verifies tokens for a mobile app.",
    "កំណត់ api guard ដែលចេញ និងផ្ទៀងផ្ទាត់ token សម្រាប់កម្មវិធីទូរស័ព្ទ។",
  ),
  lib: "tymon/jwt-auth",
  algs: ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "ES256", "ES384", "ES512"],
  filename: "config-jwt.php",
  mime: "text/x-php",
  language: "php",
  related: "php-jwt-code-generator",
  build: (c) =>
    [
      banner("//", "config/jwt.php (returns the array; only the changed keys are shown)"),
      "<?php",
      "return [",
      `    'secret' => env(${q.php(c.hmac ? c.envVariable : "JWT_SECRET")}),`,
      "    'keys' => [",
      "        'public' => env('JWT_PUBLIC_KEY'),",
      "        'private' => env('JWT_PRIVATE_KEY'),",
      "        'passphrase' => env('JWT_PASSPHRASE'),",
      "    ],",
      "    'ttl' => 10,          // access token minutes",
      "    'refresh_ttl' => 10080, // minutes a token can be refreshed",
      `    'algo' => ${q.php(c.alg)},`,
      `    'leeway' => ${c.skew},`,
      "    'required_claims' => ['iss', 'iat', 'exp', 'nbf', 'sub', 'jti'],",
      "    'blacklist_enabled' => true,",
      "    'blacklist_grace_period' => 0,",
      "    'lock_subject' => true,",
      "];",
      "",
      banner("//", "config/auth.php (guards)"),
      "'guards' => [",
      "    'api' => ['driver' => 'jwt', 'provider' => 'users'],",
      "],",
      "",
      `// Issuer and audience checks are not built into tymon/jwt-auth: add them in a middleware that compares the iss claim with ${q.php(c.issuer)} and the aud claim with ${q.php(c.audiences[0])}.`,
    ].join("\n"),
  samples: [{ algorithm: "HS256" }, advanced("RS256")],
  verifyCommand: "php -l config-jwt.php",
  verifyLabel: P("Check the PHP syntax", "ពិនិត្យវាក្យសម្ពន្ធ PHP"),
});

// ------------------------------------------------------------------------------------------ Go / Kotlin / Ruby / Rust
const goCode = gen({
  nameKh: "កម្មវិធីបង្កើតកូដ Go JWT",
  overview: P(
    "Generates Go with golang-jwt/jwt v5: Parse with WithValidMethods, issuer, expiration required, leeway and a manual audience check, plus signing.",
    "បង្កើត Go ជាមួយ golang-jwt/jwt v5៖ Parse ជាមួយ WithValidMethods issuer ត្រូវការផុតកំណត់ leeway និងការពិនិត្យ audience ដោយដៃ ព្រមទាំងចុះហត្ថលេខា។",
  ),
  purpose: P(
    "Pins the signing method so a key function can never be tricked into the wrong algorithm.",
    "ជួសជាប់វិធីចុះហត្ថលេខា ដូច្នេះ key function មិនអាចត្រូវបានបោកបញ្ឆោតទៅក្បួនដោះស្រាយខុសទេ។",
  ),
  whenToUse: P("Use it in Go HTTP services and gRPC interceptors.", "ប្រើក្នុងសេវា HTTP របស់ Go និង gRPC interceptor។"),
  useCase: P("Validate tokens in a net/http middleware.", "ផ្ទៀងផ្ទាត់ token ក្នុង net/http middleware។"),
  lib: "golang-jwt/jwt v5",
  algs: ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512", "EdDSA"],
  filename: "jwtsupport.go",
  mime: "text/x-go",
  language: "go",
  extra: [modeOpt, lifeOpt],
  related: "rust-jwt-code-generator",
  build: (c, o) => {
    const mode = o.str("mode", "verify");
    const parse =
      c.alg.startsWith("RS") || c.alg.startsWith("PS")
        ? "ParseRSAPublicKeyFromPEM"
        : c.alg.startsWith("ES")
          ? "ParseECPublicKeyFromPEM"
          : "ParseEdPublicKeyFromPEM";
    const parsePriv = parse.replace("Public", "Private");
    const auds = uniq(c.audiences).map(q.go).join(", ");
    return [
      "package jwtsupport",
      "",
      "import (",
      '\t"errors"',
      '\t"os"',
      '\t"slices"',
      '\t"time"',
      "",
      '\t"github.com/golang-jwt/jwt/v5"',
      ")",
      "",
      `const issuer = ${q.go(c.issuer)}`,
      "",
      `var audiences = []string{${auds}}`,
      "",
      "func keyFunc(_ *jwt.Token) (any, error) {",
      ...(c.hmac
        ? [
            `\tsecret := os.Getenv(${q.go(c.envVariable)})`,
            `\tif len(secret) < ${hmacBytes(c.alg)} {`,
            `\t\treturn nil, errors.New("the JWT secret is missing or shorter than ${hmacBytes(c.alg)} bytes")`,
            "\t}",
            "\treturn []byte(secret), nil",
          ]
        : [`\treturn jwt.${parse}([]byte(os.Getenv("JWT_PUBLIC_KEY"))) // PEM from the environment, or load by kid from a JWKS`]),
      "}",
      "",
      "func Verify(raw string) (jwt.MapClaims, error) {",
      "\tclaims := jwt.MapClaims{}",
      "\ttoken, err := jwt.ParseWithClaims(raw, claims, keyFunc,",
      `\t\tjwt.WithValidMethods([]string{${q.go(c.alg)}}),`,
      "\t\tjwt.WithIssuer(issuer),",
      "\t\tjwt.WithExpirationRequired(),",
      "\t\tjwt.WithIssuedAt(),",
      `\t\tjwt.WithLeeway(${c.skew}*time.Second),`,
      "\t)",
      "\tif err != nil || !token.Valid {",
      '\t\treturn nil, errors.New("invalid token")',
      "\t}",
      "\taud, err := claims.GetAudience()",
      "\tif err != nil || !slices.ContainsFunc(aud, func(a string) bool { return slices.Contains(audiences, a) }) {",
      '\t\treturn nil, errors.New("invalid audience")',
      "\t}",
      "\treturn claims, nil",
      "}",
      ...(mode === "verify"
        ? []
        : [
            "",
            "func Sign(subject string) (string, error) {",
            "\tnow := time.Now()",
            "\tclaims := jwt.MapClaims{",
            '\t\t"iss": issuer, "aud": audiences[0], "sub": subject,',
            `\t\t"iat": now.Unix(), "exp": now.Add(${secs(o)} * time.Second).Unix(),`,
            "\t}",
            `\ttok := jwt.NewWithClaims(jwt.GetSigningMethod(${q.go(c.alg)}), claims)`,
            ...(c.hmac
              ? [`\treturn tok.SignedString([]byte(os.Getenv(${q.go(c.envVariable)})))`]
              : [
                  `\tkey, err := jwt.${parsePriv}([]byte(os.Getenv("JWT_PRIVATE_KEY")))`,
                  "\tif err != nil {",
                  '\t\treturn "", err',
                  "\t}",
                  "\treturn tok.SignedString(key)",
                ]),
            "}",
          ]),
    ].join("\n");
  },
  samples: [{ algorithm: "RS256" }, advanced("HS256", { mode: "both" })],
  verifyCommand: "gofmt -e jwtsupport.go >/dev/null",
  verifyLabel: P("Check the Go syntax", "ពិនិត្យវាក្យសម្ពន្ធ Go"),
});
const kotlinCode = gen({
  nameKh: "កម្មវិធីបង្កើតកូដ Kotlin JWT",
  overview: P(
    "Generates Kotlin with auth0 java-jwt: a JWTVerifier bound to one algorithm, issuer, any-of audience and leeway, plus signing.",
    "បង្កើត Kotlin ជាមួយ auth0 java-jwt៖ JWTVerifier ចងនឹងក្បួនដោះស្រាយមួយ issuer audience ណាមួយ និង leeway ព្រមទាំងចុះហត្ថលេខា។",
  ),
  purpose: P("Builds the verifier once, with the algorithm fixed by configuration.", "បង្កើត verifier ម្តង ដោយក្បួនដោះស្រាយត្រូវបានកំណត់ដោយការកំណត់។"),
  whenToUse: P("Use it in Ktor, Spring (Kotlin) or Android services.", "ប្រើក្នុងសេវា Ktor, Spring (Kotlin) ឬ Android។"),
  useCase: P("Verify tokens in a Ktor authentication provider.", "ផ្ទៀងផ្ទាត់ token ក្នុង Ktor authentication provider។"),
  lib: "auth0 java-jwt",
  algs: ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "ES256", "ES384", "ES512"],
  filename: "JwtSupport.kt",
  language: "kotlin",
  extra: [modeOpt, lifeOpt],
  related: "java-jwt-code-generator",
  build: (c, o) => {
    const mode = o.str("mode", "verify");
    const bits = c.alg.slice(2);
    const family = c.alg.startsWith("HS") ? "HMAC" : c.alg.startsWith("RS") ? "RSA" : "ECDSA";
    const auds = uniq(c.audiences).map(q.kotlin).join(", ");
    const loader = (kind: string, spec: string) => [
      `    private fun load${kind}(pem: String, alg: String): java.security.${kind === "Public" ? "PublicKey" : "PrivateKey"} {`,
      '        val body = pem.replace(Regex("-----[A-Z ]+-----"), "").replace(Regex("\\\\s"), "")',
      `        return java.security.KeyFactory.getInstance(alg).generate${kind}(java.security.spec.${spec}(java.util.Base64.getDecoder().decode(body)))`,
      "    }",
    ];
    const rsaEc = family === "RSA" ? "RSAPublicKey" : "ECPublicKey";
    const verifierAlg = c.hmac
      ? `Algorithm.HMAC${bits}(System.getenv(${q.kotlin(c.envVariable)}))`
      : `Algorithm.${family === "RSA" ? "RSA" : "ECDSA"}${bits}(loadPublic(System.getenv("JWT_PUBLIC_KEY"), ${q.kotlin(family === "RSA" ? "RSA" : "EC")}) as java.security.interfaces.${rsaEc})`;
    const signAlg = c.hmac
      ? verifierAlg
      : `Algorithm.${family === "RSA" ? "RSA" : "ECDSA"}${bits}(null, loadPrivate(System.getenv("JWT_PRIVATE_KEY"), ${q.kotlin(family === "RSA" ? "RSA" : "EC")}) as java.security.interfaces.${family === "RSA" ? "RSAPrivateKey" : "ECPrivateKey"})`;
    return [
      "import com.auth0.jwt.JWT",
      "import com.auth0.jwt.algorithms.Algorithm",
      "import com.auth0.jwt.interfaces.DecodedJWT",
      "import java.time.Instant",
      "import java.util.UUID",
      "",
      "object JwtSupport {",
      `    private const val ISSUER = ${q.kotlin(c.issuer)}`,
      `    private val AUDIENCES = arrayOf(${auds})`,
      "",
      "    private val verifier by lazy {",
      `        JWT.require(${verifierAlg})`,
      "            .withIssuer(ISSUER)",
      "            .withAnyOfAudience(*AUDIENCES)",
      `            .acceptLeeway(${c.skew}L)`,
      '            .withClaimPresence("sub")',
      '            .withClaimPresence("iat")',
      "            .build()",
      "    }",
      "",
      "    fun verify(token: String): DecodedJWT = verifier.verify(token)",
      ...(mode === "verify"
        ? []
        : [
            "",
            "    fun sign(subject: String): String = JWT.create()",
            "        .withIssuer(ISSUER).withAudience(AUDIENCES[0]).withSubject(subject)",
            "        .withIssuedAt(Instant.now())",
            `        .withExpiresAt(Instant.now().plusSeconds(${secs(o)}L))`,
            "        .withJWTId(UUID.randomUUID().toString())",
            `        .sign(${signAlg})`,
          ]),
      ...(c.hmac
        ? []
        : ["", ...loader("Public", "X509EncodedKeySpec"), ...(mode === "verify" ? [] : ["", ...loader("Private", "PKCS8EncodedKeySpec")])]),
      "}",
    ].join("\n");
  },
  samples: [{ algorithm: "RS256" }, advanced("HS256", { mode: "both" })],
});
const rubyCode = gen({
  nameKh: "កម្មវិធីបង្កើតកូដ Ruby JWT",
  overview: P(
    "Generates Ruby with the jwt gem: JWT.decode with a pinned algorithm list, issuer, audience, leeway and required claims, plus encoding.",
    "បង្កើត Ruby ជាមួយ gem jwt៖ JWT.decode ជាមួយបញ្ជីក្បួនដោះស្រាយជួសជាប់ issuer audience leeway និង claims ត្រូវការ ព្រមទាំងការអ៊ិនកូដ។",
  ),
  purpose: P("Makes the verify flag and the algorithms option impossible to forget.", "ធ្វើឱ្យទង់ verify និងជម្រើស algorithms មិនអាចភ្លេចបាន។"),
  whenToUse: P("Use it in Rails, Sinatra and Rack services.", "ប្រើក្នុងសេវា Rails, Sinatra និង Rack។"),
  useCase: P("Authenticate API requests in a Rails before_action.", "ផ្ទៀងផ្ទាត់សំណើ API ក្នុង Rails before_action។"),
  lib: "ruby-jwt",
  algs: ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512", "ES256K"],
  filename: "jwt_support.rb",
  mime: "text/x-ruby",
  language: "ruby",
  extra: [modeOpt, lifeOpt],
  related: "go-jwt-code-generator",
  build: (c, o) => {
    const mode = o.str("mode", "verify");
    const keyClass = c.alg.startsWith("ES") ? "OpenSSL::PKey::EC" : "OpenSSL::PKey::RSA";
    const auds = `[${uniq(c.audiences).map(q.ruby).join(", ")}]`;
    return [
      "require 'jwt'",
      "require 'openssl'",
      "require 'securerandom'",
      "",
      "module JwtSupport",
      `  ISSUER = ${q.ruby(c.issuer)}.freeze`,
      `  AUDIENCES = ${auds}.freeze`,
      `  ALGORITHM = ${q.ruby(c.alg)}.freeze`,
      "",
      "  def self.verify(token)",
      c.hmac ? `    key = ENV.fetch(${q.ruby(c.envVariable)})` : `    key = ${keyClass}.new(ENV.fetch('JWT_PUBLIC_KEY'))`,
      c.hmac ? "    raise 'The JWT secret is shorter than 32 bytes' if key.bytesize < 32" : "",
      "    payload, = JWT.decode(token, key, true,",
      "                          algorithms: [ALGORITHM],",
      "                          iss: ISSUER, verify_iss: true,",
      "                          aud: AUDIENCES, verify_aud: true,",
      `                          leeway: ${c.skew},`,
      "                          verify_expiration: true,",
      "                          required_claims: %w[exp iat sub])",
      "    payload",
      "  end",
      ...(mode === "verify"
        ? []
        : [
            "",
            "  def self.sign(subject)",
            "    now = Time.now.to_i",
            "    payload = { iss: ISSUER, aud: AUDIENCES.first, sub: subject, iat: now,",
            `                exp: now + ${secs(o)}, jti: SecureRandom.uuid }`,
            c.hmac ? `    key = ENV.fetch(${q.ruby(c.envVariable)})` : `    key = ${keyClass}.new(ENV.fetch('JWT_PRIVATE_KEY'))`,
            "    JWT.encode(payload, key, ALGORITHM, { typ: 'JWT' })",
            "  end",
          ]),
      "end",
    ]
      .filter((l) => l !== "")
      .join("\n");
  },
  samples: [{ algorithm: "RS256" }, advanced("HS256", { mode: "both" })],
  verifyCommand: "ruby -c jwt_support.rb",
  verifyLabel: P("Check the Ruby syntax", "ពិនិត្យវាក្យសម្ពន្ធ Ruby"),
});
const RUST: Record<string, string> = {
  HS256: "HS256",
  HS384: "HS384",
  HS512: "HS512",
  RS256: "RS256",
  RS384: "RS384",
  RS512: "RS512",
  PS256: "PS256",
  PS384: "PS384",
  PS512: "PS512",
  ES256: "ES256",
  ES384: "ES384",
  EdDSA: "EdDSA",
};
const rustCode = gen({
  nameKh: "កម្មវិធីបង្កើតកូដ Rust JWT",
  overview: P(
    "Generates Rust with the jsonwebtoken crate: a Validation bound to one algorithm with issuer, audience, leeway and required claims, plus encoding.",
    "បង្កើត Rust ជាមួយ crate jsonwebtoken៖ Validation ចងនឹងក្បួនដោះស្រាយមួយ ជាមួយ issuer audience leeway និង claims ត្រូវការ ព្រមទាំងការអ៊ិនកូដ។",
  ),
  purpose: P(
    "Uses Validation::new(alg), so the algorithm comes from configuration, not from the token.",
    "ប្រើ Validation::new(alg) ដូច្នេះក្បួនដោះស្រាយមកពីការកំណត់ មិនមែនពី token ទេ។",
  ),
  whenToUse: P("Use it in axum, actix-web or warp services.", "ប្រើក្នុងសេវា axum, actix-web ឬ warp។"),
  useCase: P("Verify bearer tokens in an axum extractor.", "ផ្ទៀងផ្ទាត់ bearer token ក្នុង axum extractor។"),
  lib: "jsonwebtoken (Rust)",
  algs: Object.keys(RUST),
  filename: "jwt_support.rs",
  mime: "text/x-rust",
  language: "rust",
  extra: [modeOpt, lifeOpt],
  related: "go-jwt-code-generator",
  build: (c, o) => {
    const mode = o.str("mode", "verify");
    const decKey = c.hmac
      ? `DecodingKey::from_secret(secret.as_bytes())`
      : c.alg.startsWith("ES")
        ? "DecodingKey::from_ec_pem(pem.as_bytes())?"
        : c.alg === "EdDSA"
          ? "DecodingKey::from_ed_pem(pem.as_bytes())?"
          : "DecodingKey::from_rsa_pem(pem.as_bytes())?";
    const encKey = c.hmac
      ? "EncodingKey::from_secret(secret.as_bytes())"
      : c.alg.startsWith("ES")
        ? "EncodingKey::from_ec_pem(pem.as_bytes())?"
        : c.alg === "EdDSA"
          ? "EncodingKey::from_ed_pem(pem.as_bytes())?"
          : "EncodingKey::from_rsa_pem(pem.as_bytes())?";
    return [
      "use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};",
      "use serde::{Deserialize, Serialize};",
      "",
      "#[derive(Debug, Serialize, Deserialize)]",
      "pub struct Claims {",
      "    pub iss: String,",
      "    pub aud: Vec<String>,",
      "    pub sub: String,",
      "    pub iat: u64,",
      "    pub exp: u64,",
      "}",
      "",
      `const ISSUER: &str = ${q.rust(c.issuer)};`,
      `const AUDIENCES: [&str; ${uniq(c.audiences).length}] = [${uniq(c.audiences).map(q.rust).join(", ")}];`,
      "",
      "pub fn verify(token: &str) -> Result<Claims, Box<dyn std::error::Error>> {",
      c.hmac ? `    let secret = std::env::var(${q.rust(c.envVariable)})?;` : '    let pem = std::env::var("JWT_PUBLIC_KEY")?;',
      `    let mut validation = Validation::new(Algorithm::${RUST[c.alg]}); // the only accepted algorithm`,
      "    validation.set_issuer(&[ISSUER]);",
      "    validation.set_audience(&AUDIENCES);",
      `    validation.leeway = ${c.skew};`,
      '    validation.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);',
      `    let data = decode::<Claims>(token, &${decKey}, &validation)?;`,
      "    Ok(data.claims)",
      "}",
      ...(mode === "verify"
        ? []
        : [
            "",
            "pub fn sign(subject: &str) -> Result<String, Box<dyn std::error::Error>> {",
            c.hmac ? `    let secret = std::env::var(${q.rust(c.envVariable)})?;` : '    let pem = std::env::var("JWT_PRIVATE_KEY")?;',
            "    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)?.as_secs();",
            `    let claims = Claims { iss: ISSUER.into(), aud: vec![AUDIENCES[0].into()], sub: subject.into(), iat: now, exp: now + ${secs(o)} };`,
            `    Ok(encode(&Header::new(Algorithm::${RUST[c.alg]}), &claims, &${encKey})?)`,
            "}",
          ]),
    ].join("\n");
  },
  samples: [{ algorithm: "RS256" }, advanced("HS256", { mode: "both" })],
});

// ------------------------------------------------------------------------------------------ Keycloak / Nginx / gateway
const keycloak = tool({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ JWT សម្រាប់ Keycloak",
  family: "codegen",
  overview: P(
    "Generates a Keycloak client JSON (import ready) with the access token signature algorithm, lifespan, refresh settings and an audience mapper, and lists the issuer and JWKS URLs your APIs must use.",
    "បង្កើត client JSON របស់ Keycloak (អាចនាំចូលបាន) ជាមួយក្បួនដោះស្រាយហត្ថលេខា access token អាយុកាល ការកំណត់ refresh និង audience mapper ព្រមទាំងរាយ URL issuer និង JWKS ដែល API របស់អ្នកត្រូវប្រើ។",
  ),
  purpose: P(
    "Makes tokens carry the right aud and a short lifetime so resource servers can validate them strictly.",
    "ធ្វើឱ្យ token មាន aud ត្រឹមត្រូវ និងអាយុកាលខ្លី ដើម្បីឱ្យ resource server ផ្ទៀងផ្ទាត់យ៉ាងតឹងរ៉ឹង។",
  ),
  whenToUse: P("Use it when registering an API client in a Keycloak realm.", "ប្រើពេលចុះឈ្មោះ API client ក្នុង realm របស់ Keycloak។"),
  useCase: P(
    "Create a confidential client whose access tokens are ES256 signed and last 5 minutes.",
    "បង្កើត confidential client ដែល access token ចុះហត្ថលេខា ES256 និងមានអាយុ 5 នាទី។",
  ),
  options: [
    text("baseUrl", "https://keycloak.example.test"),
    text("realm", "demo"),
    text("clientId", "demo-api"),
    text("audience", "https://api.example.test"),
    select("algorithm", ["RS256", "PS256", "ES256", "ES384", "ES512", "EdDSA", "RS384", "RS512", "PS384", "PS512"], "RS256"),
    num("accessSeconds", 300, 60, 3600),
  ],
  run: form((o) => {
    const base = httpUrl("baseUrl", o.str("baseUrl", "https://keycloak.example.test") ?? "").replace(/\/+$/, "");
    const realm = (o.str("realm", "demo") ?? "").trim();
    if (!/^[A-Za-z0-9._-]{1,64}$/.test(realm))
      failErr("badOption", { name: "realm", reason: "use letters, digits, dot, dash and underscore" });
    const clientId = plain("clientId", o.str("clientId", "demo-api") ?? "", 100);
    const alg = o.str("algorithm", "RS256") ?? "RS256";
    if (!["RS256", "PS256", "ES256", "ES384", "ES512", "EdDSA", "RS384", "RS512", "PS384", "PS512"].includes(alg))
      failErr("badAlg", { alg: alg.slice(0, 40) });
    const aud = listOf(o.str("audience", "https://api.example.test")).map((a) => plain("audience", a, 200));
    const issuer = `${base}/realms/${realm}`;
    const client = {
      clientId,
      name: clientId,
      description: `Issuer ${issuer} | JWKS ${issuer}/protocol/openid-connect/certs | verify tokens with algorithm ${alg} and audience ${aud.join(", ")}`,
      protocol: "openid-connect",
      enabled: true,
      publicClient: false,
      clientAuthenticatorType: "client-secret",
      standardFlowEnabled: true,
      implicitFlowEnabled: false,
      directAccessGrantsEnabled: false,
      serviceAccountsEnabled: false,
      attributes: {
        "access.token.lifespan": String(o.int("accessSeconds", 300, 60, 3600)),
        "access.token.signed.response.alg": alg,
        "id.token.signed.response.alg": alg,
        "use.refresh.tokens": "true",
        "pkce.code.challenge.method": "S256",
      },
      protocolMappers: aud.map((a, i) => ({
        name: `audience-${i + 1}`,
        protocol: "openid-connect",
        protocolMapper: "oidc-audience-mapper",
        config: { "included.custom.audience": a, "access.token.claim": "true", "id.token.claim": "false" },
      })),
    };
    return codeOut(JSON.stringify(client, null, 2), "keycloak-client.json", "application/json", {
      language: "json",
      issuer,
      algorithm: alg,
      secretsInOutput: "none",
    });
  }),
  samples: [
    { baseUrl: "https://keycloak.example.test", realm: "demo", clientId: "demo-api" },
    { baseUrl: "https://sso.example.test/", realm: "corp", clientId: 'api"x', algorithm: "ES256", audience: "a, b", accessSeconds: 120 },
  ],
  related: "spring-security-oauth2-resource-server-generator",
  limits: lim(
    "Import the JSON in the admin console or with kcadm; client secrets are generated by Keycloak, never by this tool. The signing algorithm must also be enabled as a key provider in the realm.",
    "នាំចូល JSON ក្នុង admin console ឬ kcadm; client secret ត្រូវបានបង្កើតដោយ Keycloak មិនមែនដោយឧបករណ៍នេះទេ។ ក្បួនដោះស្រាយចុះហត្ថលេខាក៏ត្រូវបានបើកជា key provider ក្នុង realm។",
  ),
});

const NGX = /^[A-Za-z0-9._:/-]{1,200}$/;
const ngxVal = (name: string, v: string): string => {
  if (!NGX.test(v)) failErr("badOption", { name, reason: "may only contain letters, digits and . _ : / -" });
  return v;
};
const nginxConfig = tool({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ការផ្ទៀងផ្ទាត់ JWT សម្រាប់ Nginx",
  family: "codegen",
  overview: P(
    "Generates an nginx configuration that protects a location with JWT: auth_request to a validator service, njs (HS256/384/512), or NGINX Plus auth_jwt with a JWKS.",
    "បង្កើតការកំណត់ nginx ដែលការពារ location ដោយ JWT៖ auth_request ទៅសេវាផ្ទៀងផ្ទាត់ njs (HS256/384/512) ឬ NGINX Plus auth_jwt ជាមួយ JWKS។",
  ),
  purpose: P(
    "Open source nginx cannot verify a JWT by itself; this picks the right module for the job and says which one is required.",
    "nginx ប្រភពបើកចំហមិនអាចផ្ទៀងផ្ទាត់ JWT ដោយខ្លួនឯងទេ; ឧបករណ៍នេះជ្រើសម៉ូឌុលត្រឹមត្រូវ ហើយប្រាប់ថាមួយណាត្រូវការ។",
  ),
  whenToUse: P(
    "Use it to enforce authentication at the edge before requests reach your API.",
    "ប្រើដើម្បីបង្ខំការផ្ទៀងផ្ទាត់នៅគែម មុនសំណើទៅដល់ API របស់អ្នក។",
  ),
  useCase: P("Reject requests without a valid Bearer token for /api/.", "បដិសេធសំណើដែលគ្មាន Bearer token ត្រឹមត្រូវសម្រាប់ /api/។"),
  options: [
    select("method", ["auth_request", "njs-hmac", "nginx-plus"], "auth_request"),
    text("issuer", "https://issuer.example.test"),
    text("audience", "https://api.example.test"),
    select("algorithm", ["RS256", "RS384", "RS512", "ES256", "ES384", "ES512", "PS256", "HS256", "HS384", "HS512"], "RS256"),
    text("jwksUri", "https://issuer.example.test/.well-known/jwks.json"),
    text("envVariable", "JWT_SECRET"),
    text("location", "/api/"),
    text("upstream", "127.0.0.1:8080"),
    text("validatorUrl", "http://127.0.0.1:9000/validate"),
  ],
  run: form((o) => {
    const method = o.choice("method", ["auth_request", "njs-hmac", "nginx-plus"] as const, "auth_request");
    const issuer = ngxVal("issuer", httpUrl("issuer", o.str("issuer", "https://issuer.example.test") ?? ""));
    const aud = listOf(o.str("audience", "https://api.example.test")).map((a) => ngxVal("audience", a));
    const alg = o.str("algorithm", "RS256") ?? "RS256";
    const loc = ngxVal("location", o.str("location", "/api/") ?? "");
    if (!loc.startsWith("/")) failErr("badOption", { name: "location", reason: "must start with /" });
    const up = ngxVal("upstream", o.str("upstream", "127.0.0.1:8080") ?? "");
    const validator = ngxVal("validatorUrl", httpUrl("validatorUrl", o.str("validatorUrl", "http://127.0.0.1:9000/validate") ?? ""));
    const jwks = ngxVal("jwksUri", httpUrl("jwksUri", o.str("jwksUri", "https://issuer.example.test/.well-known/jwks.json") ?? ""));
    const env = envName("envVariable", o.str("envVariable", "JWT_SECRET") ?? "");
    if (method === "njs-hmac" && !alg.startsWith("HS"))
      failErr("badOption", { name: "algorithm", reason: "the njs method verifies HMAC tokens only (HS256, HS384, HS512)" });
    if (method !== "njs-hmac" && alg.startsWith("HS"))
      failErr("badOption", { name: "algorithm", reason: "HMAC secrets cannot be configured here: use the njs-hmac method" });
    let out: string;
    if (method === "auth_request") {
      out = [
        "# Requires ngx_http_auth_request_module (included in most nginx builds: check nginx -V).",
        "# The validator service must verify the signature, algorithm, iss, aud and exp and answer 2xx or 401.",
        `upstream api_backend { server ${up}; }`,
        "",
        "server {",
        "    # listen, server_name and TLS settings go here",
        `    location ${loc} {`,
        "        auth_request /_jwt_validate;",
        "        proxy_pass http://api_backend;",
        "    }",
        "    location = /_jwt_validate {",
        "        internal;",
        `        proxy_pass ${validator};`,
        "        proxy_pass_request_body off;",
        '        proxy_set_header Content-Length "";',
        "        proxy_set_header Authorization $http_authorization;",
        `        proxy_set_header X-Expected-Issuer ${q.nginx(issuer)};`,
        `        proxy_set_header X-Expected-Audience ${q.nginx(aud.join(","))};`,
        `        proxy_set_header X-Allowed-Algorithm ${q.nginx(alg)};`,
        "    }",
        "}",
      ].join("\n");
    } else if (method === "nginx-plus") {
      out = [
        "# Requires NGINX Plus (ngx_http_auth_jwt_module, a commercial module). Open source nginx does not have auth_jwt.",
        `map $jwt_claim_iss $jwt_iss_ok { default 0; ${q.nginx(issuer)} 1; }`,
        `map $jwt_claim_aud $jwt_aud_ok { default 0; ${aud.map((a) => `${q.nginx(a)} 1;`).join(" ")} }`,
        "",
        `upstream api_backend { server ${up}; }`,
        "",
        "server {",
        `    location ${loc} {`,
        '        auth_jwt "api";',
        "        auth_jwt_type signed;",
        "        auth_jwt_key_request /_jwks;",
        "        auth_jwt_leeway 30s;",
        "        auth_jwt_require $jwt_iss_ok $jwt_aud_ok;",
        "        proxy_pass http://api_backend;",
        "    }",
        "    location = /_jwks {",
        "        internal;",
        `        proxy_pass ${jwks};`,
        "        proxy_cache jwks_cache; # define proxy_cache_path jwks_cache in the http block",
        "    }",
        "}",
        `# Accepted algorithm by policy: ${alg} (auth_jwt accepts the algorithms of the keys in the JWKS: serve only ${alg} keys).`,
        "# $jwt_claim_aud matches only a string aud: tokens with an aud array need a different check.",
      ].join("\n");
    } else {
      const sha = `sha${alg.slice(2)}`;
      out = [
        banner("#", "nginx.conf (excerpt)"),
        "# Requires ngx_http_js_module (njs 0.7.0 or newer).",
        `env ${env};`,
        "load_module modules/ngx_http_js_module.so;",
        "",
        "http {",
        "    js_import jwt from /etc/nginx/jwt.mjs;",
        `    upstream api_backend { server ${up}; }`,
        "    server {",
        `        location ${loc} {`,
        "            auth_request /_jwt;",
        "            proxy_pass http://api_backend;",
        "        }",
        "        location = /_jwt {",
        "            internal;",
        "            js_content jwt.verify;",
        "        }",
        "    }",
        "}",
        "",
        banner("//", "/etc/nginx/jwt.mjs"),
        'import crypto from "crypto";',

        `const ISSUER = ${q.js(issuer)};`,
        `const AUDIENCES = ${JSON.stringify(aud)};`,
        `const ALG = ${q.js(alg)};`,
        "function equal(a, b) {",
        "  if (a.length !== b.length) return false;",
        "  let d = 0;",
        "  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);",
        "  return d === 0;",
        "}",
        "function verify(r) {",
        '  const m = /^Bearer ([A-Za-z0-9_-]+)\\.([A-Za-z0-9_-]+)\\.([A-Za-z0-9_-]+)$/.exec(r.headersIn.Authorization || "");',
        "  if (!m) return r.return(401);",
        "  try {",
        '    const header = JSON.parse(Buffer.from(m[1], "base64url").toString());',
        "    if (header.alg !== ALG) return r.return(401); // never the token's choice",
        `    const secret = process.env[${q.js(env)}];`,
        "    if (!secret || secret.length < 32) return r.return(500);",
        `    const sig = crypto.createHmac(${q.js(sha)}, secret).update(m[1] + "." + m[2]).digest("base64url");`,
        "    if (!equal(sig, m[3])) return r.return(401);",
        '    const c = JSON.parse(Buffer.from(m[2], "base64url").toString());',
        "    const now = Math.floor(Date.now() / 1000);",
        '    if (typeof c.exp !== "number" || now >= c.exp + 30) return r.return(401);',
        "    if (c.iss !== ISSUER) return r.return(401);",
        "    const aud = Array.isArray(c.aud) ? c.aud : [c.aud];",
        "    if (!aud.some((a) => AUDIENCES.includes(a))) return r.return(401);",
        "    return r.return(204);",
        "  } catch (e) {",
        "    return r.return(401);",
        "  }",
        "}",
        "export default { verify };",
      ].join("\n");
    }
    return codeOut(out, "nginx-jwt.conf", "text/plain", { language: "nginx", method, algorithm: alg });
  }),
  samples: [
    { method: "auth_request" },
    { method: "njs-hmac", algorithm: "HS256", audience: "https://api.example.test, https://b.example.test" },
  ],
  related: "api-gateway-jwt-configuration-generator",
  limits: lim(
    "The configuration was not run through nginx here: run nginx -t with the modules installed. Values are limited to a safe character set because nginx cannot escape $ and ; in all contexts.",
    "ការកំណត់មិនត្រូវបានដំណើរការតាម nginx នៅទីនេះទេ៖ សូមដំណើរការ nginx -t ដោយមានម៉ូឌុលដែលបានដំឡើង។ តម្លៃត្រូវបានកំណត់ចំពោះសំណុំតួអក្សរសុវត្ថិភាព ព្រោះ nginx មិនអាច escape $ និង ; បានគ្រប់បរិបទ។",
  ),
  verifyCommand: "nginx -t -c /path/to/nginx-jwt.conf",
  verifyLabel: P("Test the configuration with nginx", "សាកល្បងការកំណត់ដោយ nginx"),
});

const GATEWAYS = ["kong", "envoy", "aws-http-api"] as const;
const gatewayConfig = tool({
  nameKh: "កម្មវិធីបង្កើតការកំណត់ JWT សម្រាប់ API Gateway",
  family: "codegen",
  overview: P(
    "Generates JWT authentication configuration for Kong (jwt plugin), Envoy (jwt_authn filter) or AWS API Gateway HTTP API (JWT authorizer).",
    "បង្កើតការកំណត់ការផ្ទៀងផ្ទាត់ JWT សម្រាប់ Kong (jwt plugin), Envoy (jwt_authn filter) ឬ AWS API Gateway HTTP API (JWT authorizer)។",
  ),
  purpose: P(
    "States per gateway what it enforces itself (signature, expiry) and what it cannot (for example audience in Kong's open source plugin).",
    "ប្រាប់ក្នុងមួយ gateway ថាវាអនុវត្តអ្វីដោយខ្លួនឯង (ហត្ថលេខា ផុតកំណត់) និងអ្វីដែលវាមិនអាច (ឧទាហរណ៍ audience ក្នុង plugin ប្រភពបើកចំហរបស់ Kong)។",
  ),
  whenToUse: P("Use it when authentication moves from the services to the gateway.", "ប្រើពេលការផ្ទៀងផ្ទាត់ផ្លាស់ពីសេវាទៅ gateway។"),
  useCase: P(
    "Protect every route of a service in Envoy with a remote JWKS and an audience check.",
    "ការពារគ្រប់ route នៃសេវាក្នុង Envoy ដោយ JWKS ពីចម្ងាយ និងការពិនិត្យ audience។",
  ),
  options: [
    select("gateway", GATEWAYS, "envoy"),
    text("issuer", "https://issuer.example.test"),
    text("audience", "https://api.example.test"),
    select("algorithm", ["RS256", "RS384", "RS512", "ES256", "ES384", "HS256", "HS384", "HS512"], "RS256"),
    text("jwksUri", "https://issuer.example.test/.well-known/jwks.json"),
    text("location", "/api"),
  ],
  run: form((o) => {
    const gw = o.choice("gateway", GATEWAYS, "envoy");
    const issuer = httpUrl("issuer", o.str("issuer", "https://issuer.example.test") ?? "");
    const aud = listOf(o.str("audience", "https://api.example.test")).map((a) => plain("audience", a, 200));
    const alg = o.str("algorithm", "RS256") ?? "RS256";
    const jwks = httpUrl("jwksUri", o.str("jwksUri", "https://issuer.example.test/.well-known/jwks.json") ?? "");
    const loc = plain("location", o.str("location", "/api") ?? "", 100);
    if (!/^\/[A-Za-z0-9/_.-]*$/.test(loc)) failErr("badOption", { name: "location", reason: "use a path such as /api" });
    const ju = new URL(jwks);
    let out: string;
    if (gw === "envoy") {
      if (alg.startsWith("HS"))
        failErr("badOption", { name: "algorithm", reason: "this Envoy template uses a remote JWKS (asymmetric keys)" });
      out = [
        "# Envoy http_filters entry. Envoy accepts the algorithms of the JWKS keys: publish only keys for the algorithm you allow.",
        "http_filters:",
        "- name: envoy.filters.http.jwt_authn",
        "  typed_config:",
        '    "@type": type.googleapis.com/envoy.extensions.filters.http.jwt_authn.v3.JwtAuthentication',
        "    providers:",
        "      main:",
        `        issuer: ${q.yaml(issuer)}`,
        `        audiences: [${aud.map(q.yaml).join(", ")}]`,
        "        remote_jwks:",
        "          http_uri:",
        `            uri: ${q.yaml(jwks)}`,
        "            cluster: jwks_cluster",
        "            timeout: 5s",
        "          cache_duration: { seconds: 300 }",
        "        forward: false",
        "    rules:",
        `    - match: { prefix: ${q.yaml(loc)} }`,
        "      requires: { provider_name: main }",
        "- name: envoy.filters.http.router",
        '  typed_config: { "@type": type.googleapis.com/envoy.extensions.filters.http.router.v3.Router }',
        "",
        "# Add this cluster to static_resources.clusters:",
        "# - name: jwks_cluster",
        "#   type: LOGICAL_DNS",
        "#   connect_timeout: 5s",
        `#   load_assignment: { cluster_name: jwks_cluster, endpoints: [{ lb_endpoints: [{ endpoint: { address: { socket_address: { address: ${q.yaml(ju.hostname)}, port_value: ${ju.port || (ju.protocol === "https:" ? 443 : 80)} } } } }] }] }`,
        '#   transport_socket: { name: envoy.transport_sockets.tls, typed_config: { "@type": type.googleapis.com/envoy.extensions.transport_sockets.tls.v3.UpstreamTlsContext } }',
      ].join("\n");
    } else if (gw === "aws-http-api") {
      if (alg.startsWith("HS"))
        failErr("badOption", { name: "algorithm", reason: "AWS JWT authorizers use the issuer's public JWKS (asymmetric keys)" });
      out = [
        "# CloudFormation: AWS API Gateway HTTP API JWT authorizer. Keys come from <issuer>/.well-known/openid-configuration.",
        "Resources:",
        "  JwtAuthorizer:",
        "    Type: AWS::ApiGatewayV2::Authorizer",
        "    Properties:",
        "      ApiId: !Ref HttpApi",
        "      AuthorizerType: JWT",
        "      Name: jwt-authorizer",
        '      IdentitySource: ["$request.header.Authorization"]',
        "      JwtConfiguration:",
        `        Issuer: ${q.yaml(issuer)}`,
        `        Audience: [${aud.map(q.yaml).join(", ")}]`,
        "  ProtectedRoute:",
        "    Type: AWS::ApiGatewayV2::Route",
        "    Properties:",
        "      ApiId: !Ref HttpApi",
        `      RouteKey: ${q.yaml("ANY " + loc + "/{proxy+}")}`,
        "      AuthorizationType: JWT",
        "      AuthorizerId: !Ref JwtAuthorizer",
        "      Target: !Sub integrations/${Integration}",
        `# Algorithm policy: ${alg}. AWS validates the signature with the issuer's JWKS and checks iss, aud/client_id, exp and nbf.`,
      ].join("\n");
    } else {
      const hs = alg.startsWith("HS");
      out = [
        configComment("# Kong declarative configuration (jwt plugin). Kong open source verifies the signature, exp and nbf only;"),
        configComment(
          "# it does NOT check aud or iss by itself: add a pre-function or a plugin such as openid-connect (Enterprise) for that.",
        ),
        '_format_version: "3.0"',
        "services:",
        "- name: api",
        "  url: http://127.0.0.1:8080",
        "  routes:",
        "  - name: api-route",
        `    paths: [${q.yaml(loc)}]`,
        "  plugins:",
        "  - name: jwt",
        "    config:",
        "      key_claim_name: iss",
        "      claims_to_verify: [exp, nbf]",
        "      maximum_expiration: 3600",
        "consumers:",
        "- username: token-issuer",
        "  jwt_secrets:",
        `  - key: ${q.yaml(issuer)}  # must equal the token's iss claim`,
        `    algorithm: ${alg}`,
        hs
          ? '    secret: "{vault://env/jwt-secret}"  # read from the environment variable JWT_SECRET'
          : '    rsa_public_key: "{vault://env/jwt-public-key}"  # PEM public key from the environment variable JWT_PUBLIC_KEY',
        `# Expected audience (not enforced by this plugin): ${aud.join(", ").replace(/[\r\n]/g, " ")}`,
      ].join("\n");
    }
    return codeOut(out, `${gw}-jwt.yaml`, "text/yaml", { language: "yaml", gateway: gw, algorithm: alg });
  }),
  samples: [{ gateway: "envoy" }, { gateway: "kong", algorithm: "HS256", audience: 'a"b, c' }],
  related: "nginx-jwt-authentication-configuration-generator",
  limits: lim(
    "Parsed as YAML only; run it through your gateway's own validator (envoy --mode validate, kong config parse, cfn-lint).",
    "ត្រូវបានញែកជា YAML ប៉ុណ្ណោះ; សូមដំណើរការតាម validator របស់ gateway (envoy --mode validate, kong config parse, cfn-lint)។",
  ),
});

// ------------------------------------------------------------------------------------------ headers and requests
const tokenArg = (raw: string | null): string => {
  const t = (raw ?? "").trim().replace(/^bearer\s+/i, "");
  if (!t) failErr("empty");
  if (t.length > 16000) failErr("tooLarge", { limit: "16,000 characters" });
  if (!/^[A-Za-z0-9._~+/=-]+$/.test(t))
    failErr("badOption", { name: "token", reason: "contains characters that are not allowed in a Bearer token" });
  return t;
};
const authHeaderGen = tool({
  nameKh: "កម្មវិធីបង្កើត header Authorization JWT",
  family: "codegen",
  overview: P(
    "Builds a correct Authorization: Bearer header from a token and shows it as a raw header, fetch, axios or curl snippet.",
    "បង្កើត header Authorization: Bearer ត្រឹមត្រូវពី token ហើយបង្ហាញជា header ធម្មតា ឬកូដ fetch axios ឬ curl។",
  ),
  purpose: P(
    "Removes copy-paste mistakes: stray spaces, quotes and line breaks, and refuses characters that would break the header.",
    "លុបកំហុសចម្លងបិទភ្ជាប់៖ ចន្លោះ សញ្ញាសម្រង់ និងការបំបែកបន្ទាត់ ហើយបដិសេធតួអក្សរដែលនឹងបំបែក header។",
  ),
  whenToUse: P("Use it to call an API with a token you already have.", "ប្រើដើម្បីហៅ API ដោយ token ដែលអ្នកមានរួចហើយ។"),
  useCase: P("Turn a token from a login response into a ready fetch call.", "បម្លែង token ពីការឆ្លើយតបចូល ទៅជាការហៅ fetch ដែលរួចរាល់។"),
  options: [textarea("token", { required: true }), select("style", ["header", "fetch", "axios", "curl"], "header")],
  run: form((o) => {
    const t = tokenArg(o.str("token", null, true));
    const style = o.choice("style", ["header", "fetch", "axios", "curl"] as const, "header");
    const value = `Bearer ${t}`;
    const body =
      style === "header"
        ? `Authorization: ${value}`
        : style === "fetch"
          ? `fetch("https://api.example.test/me", { headers: { Authorization: ${q.js(value)} } });`
          : style === "axios"
            ? `axios.get("https://api.example.test/me", { headers: { Authorization: ${q.js(value)} } });`
            : `curl -H ${q.sh("Authorization: " + value)} https://api.example.test/me`;
    return codeOut(body, "authorization.txt", "text/plain", {
      style,
      tokenCharacters: t.length,
      warning: t.length > 8000 ? "Many servers reject headers larger than 8 KB." : "",
    });
  }),
  samples: [{ token: FX_TOKENS.HS256 }, { token: FX_TOKENS.RS256, style: "curl" }],
  related: "jwt-authorization-header-inspector",
  limits: lim(
    "The token is only checked for allowed characters and size, not for validity.",
    "token ត្រូវបានពិនិត្យតែតួអក្សរដែលអនុញ្ញាត និងទំហំប៉ុណ្ណោះ មិនមែនសុពលភាពទេ។",
  ),
});

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
function requestParts(o: Opts) {
  const url = httpUrl("url", o.str("url", "https://api.example.test/v1/me") ?? "");
  const method = o.choice("method", METHODS, "GET");
  const body = (o.str("body", "") ?? "").trim();
  if (body.length > 20000) failErr("tooLarge", { limit: "20,000 characters" });
  return { url, method, body };
}
const curlGen = tool({
  nameKh: "កម្មវិធីបង្កើតសំណើ cURL សម្រាប់ JWT",
  family: "codegen",
  overview: P(
    "Builds a curl command with a Bearer token. By default the token is read from $TOKEN so it never appears in shell history; every value is shell-quoted.",
    "បង្កើតពាក្យបញ្ជា curl ជាមួយ Bearer token។ តាមលំនាំដើម token ត្រូវបានអានពី $TOKEN ដូច្នេះវាមិនលេចក្នុងប្រវត្តិ shell ទេ; តម្លៃទាំងអស់ត្រូវបានដាក់សញ្ញាសម្រង់ shell។",
  ),
  purpose: P("Makes a safe, copy-paste request for testing an API from a terminal.", "បង្កើតសំណើសុវត្ថិភាពអាចចម្លងបិទភ្ជាប់សម្រាប់សាកល្បង API ពីស្ថានីយ។"),
  whenToUse: P("Use it when reproducing an API call in a bug report or a script.", "ប្រើពេលបង្កើតការហៅ API ឡើងវិញក្នុងរបាយការណ៍កំហុស ឬស្គ្រីប។"),
  useCase: P("POST a JSON body with a token from the environment.", "POST តួ JSON ជាមួយ token ពីបរិស្ថាន។"),
  options: [
    text("url", "https://api.example.test/v1/me"),
    select("method", METHODS, "GET"),
    textarea("body"),
    select("tokenSource", ["env", "inline"], "env"),
    textarea("token"),
  ],
  run: form((o) => {
    const { url, method, body } = requestParts(o);
    const inline = o.str("tokenSource", "env") === "inline";
    const hdr = inline ? q.sh("Authorization: Bearer " + tokenArg(o.str("token", null, true))) : '"Authorization: Bearer $TOKEN"';
    const lines = ["curl --fail-with-body --silent --show-error", `  -X ${method}`, `  -H ${hdr}`, "  -H 'Accept: application/json'"];
    if (body) lines.push("  -H 'Content-Type: application/json'", `  --data-raw ${q.sh(body)}`);
    lines.push(`  ${q.sh(url)}`);
    const pre = inline ? "" : "# export TOKEN=<your token>   (keeps it out of the command line)\n";
    return codeOut(pre + lines.join(" \\\n"), "request.sh", "text/x-shellscript", { method, tokenSource: inline ? "inline" : "env" });
  }),
  samples: [
    { url: "https://api.example.test/v1/me" },
    {
      url: "https://api.example.test/v1/items?q=a'b",
      method: "POST",
      body: '{"name":"it\'s $HOME `x`"}',
      tokenSource: "inline",
      token: FX_TOKENS.HS256,
    },
  ],
  related: "jwt-postman-request-generator",
  limits: lim(
    "The command was not executed here (nothing is sent anywhere). Spot-checked with sh -n in tests.",
    "ពាក្យបញ្ជាមិនត្រូវបានដំណើរការនៅទីនេះទេ (គ្មានអ្វីត្រូវបានផ្ញើទេ)។ ត្រូវបានត្រួតពិនិត្យដោយ sh -n ក្នុងការធ្វើតេស្ត។",
  ),
  verifyCommand: "sh -n request.sh",
  verifyLabel: P("Check the shell syntax", "ពិនិត្យវាក្យសម្ពន្ធ shell"),
});

const postmanGen = tool({
  nameKh: "កម្មវិធីបង្កើតសំណើ Postman សម្រាប់ JWT",
  family: "codegen",
  overview: P(
    "Builds a Postman collection (v2.1) with a Bearer-token request. The token is a collection variable you fill in Postman, not a value written into the file.",
    "បង្កើត Postman collection (v2.1) ជាមួយសំណើ Bearer-token។ token ជាអថេរ collection ដែលអ្នកបំពេញក្នុង Postman មិនមែនជាតម្លៃសរសេរក្នុងឯកសារទេ។",
  ),
  purpose: P(
    "Gives teammates an importable request with auth already wired.",
    "ផ្តល់សំណើដែលអាចនាំចូលដល់មិត្តរួមការងារ ជាមួយការផ្ទៀងផ្ទាត់ដែលតភ្ជាប់រួចហើយ។",
  ),
  whenToUse: P("Use it when documenting or sharing an API call.", "ប្រើពេលចងក្រងឯកសារ ឬចែករំលែកការហៅ API។"),
  useCase: P(
    "Share a ready request for GET /v1/me with the token as {{token}}.",
    "ចែករំលែកសំណើដែលរួចរាល់សម្រាប់ GET /v1/me ដោយ token ជា {{token}}។",
  ),
  options: [
    text("requestName", "Get current user"),
    text("url", "https://api.example.test/v1/me"),
    select("method", METHODS, "GET"),
    textarea("body"),
  ],
  run: form((o) => {
    const { url, method, body } = requestParts(o);
    const name = noPlaceholders("requestName", plain("requestName", o.str("requestName", "Get current user") ?? "", 100));
    noPlaceholders("url", url);
    noPlaceholders("body", body);
    const u = new URL(url);
    const collection = {
      info: { name: "JWT API requests", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
      variable: [{ key: "token", value: "", description: "Paste a JWT here in Postman. It is not stored in this file." }],
      item: [
        {
          name,
          request: {
            method,
            header: [
              { key: "Authorization", value: "Bearer {{token}}", type: "text" },
              { key: "Accept", value: "application/json", type: "text" },
              ...(body ? [{ key: "Content-Type", value: "application/json", type: "text" }] : []),
            ],
            ...(body ? { body: { mode: "raw", raw: body, options: { raw: { language: "json" } } } } : {}),
            url: {
              raw: url,
              protocol: u.protocol.replace(":", ""),
              host: u.hostname.split("."),
              ...(u.port ? { port: u.port } : {}),
              path: u.pathname.split("/").filter(Boolean),
              ...(u.search ? { query: [...u.searchParams].map(([key, value]) => ({ key, value })) } : {}),
            },
          },
        },
      ],
    };
    return codeOut(JSON.stringify(collection, null, 2), "jwt.postman_collection.json", "application/json", {
      method,
      secretsInOutput: "none",
    });
  }),
  samples: [
    { requestName: "Get current user" },
    {
      requestName: 'Create "item"',
      url: "https://api.example.test:8443/v1/items?x=1&y=2",
      method: "POST",
      body: '{"name":"demo","tags":["a","b"]}',
    },
  ],
  related: "jwt-curl-request-generator",
  limits: lim(
    "Importing needs Postman or a compatible client. Values containing {{ }} are refused because Postman would expand them.",
    "ការនាំចូលត្រូវការ Postman ឬ client ដែលត្រូវគ្នា។ តម្លៃដែលមាន {{ }} ត្រូវបានបដិសេធ ព្រោះ Postman នឹងពង្រីកវា។",
  ),
});

export const integrationTools: Record<string, JwtTool> = {
  "spring-boot-jwt-configuration-generator": springBoot,
  "spring-security-jwt-configuration-generator": springSecurity,
  "spring-security-oauth2-resource-server-generator": springResource,
  "spring-security-oauth2-client-generator": springClient,
  "java-jwt-code-generator": javaCode,
  "javascript-jwt-code-generator": jsCode,
  "typescript-jwt-code-generator": tsCode,
  "nodejs-jwt-configuration-generator": nodeConfig,
  "nextjs-jwt-configuration-generator": nextConfig,
  "python-jwt-code-generator": pythonCode,
  "django-jwt-configuration-generator": djangoConfig,
  "fastapi-jwt-configuration-generator": fastapiConfig,
  "asp-net-core-jwt-configuration-generator": aspnet,
  "csharp-jwt-code-generator": csharpCode,
  "php-jwt-code-generator": phpCode,
  "laravel-jwt-configuration-generator": laravelConfig,
  "go-jwt-code-generator": goCode,
  "kotlin-jwt-code-generator": kotlinCode,
  "ruby-jwt-code-generator": rubyCode,
  "rust-jwt-code-generator": rustCode,
  "keycloak-jwt-configuration-generator": keycloak,
  "nginx-jwt-authentication-configuration-generator": nginxConfig,
  "api-gateway-jwt-configuration-generator": gatewayConfig,
  "jwt-authorization-header-generator": authHeaderGen,
  "jwt-curl-request-generator": curlGen,
  "jwt-postman-request-generator": postmanGen,
};
void HS_NOTE;
void num;
