/* Registers workspace screens for all 253 JWT Tools with bilingual field enrichment, safe empty-select handling and accurate output highlighting. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { JwtInput } from "./input";
import { JwtFormLayout, JwtResultPane } from "./panels";
import textOutput from "./text-output.json";

const TEXT_OUTPUT = new Set<string>(textOutput);

const YAML_OUTPUT = new Set<string>(["spring-boot-jwt-configuration-generator", "api-gateway-jwt-configuration-generator"]);

const TYPESCRIPT_OUTPUT = new Set<string>(["typescript-jwt-code-generator", "nextjs-jwt-configuration-generator"]);

const CODE_OUTPUT = new Set<string>([
  "spring-security-jwt-configuration-generator",
  "spring-security-oauth2-resource-server-generator",
  "spring-security-oauth2-client-generator",
  "java-jwt-code-generator",
  "javascript-jwt-code-generator",
  "nodejs-jwt-configuration-generator",
  "python-jwt-code-generator",
  "django-jwt-configuration-generator",
  "fastapi-jwt-configuration-generator",
  "asp-net-core-jwt-configuration-generator",
  "csharp-jwt-code-generator",
  "php-jwt-code-generator",
  "laravel-jwt-configuration-generator",
  "go-jwt-code-generator",
  "kotlin-jwt-code-generator",
  "ruby-jwt-code-generator",
  "rust-jwt-code-generator",
  "nginx-jwt-authentication-configuration-generator",
  "jwt-curl-request-generator",
]);

/** Primary form fields for large (10+ field) JWT forms; secondary tuning knobs sit in the shared Options popover. */
const LARGE_FORM_FIELDS: Record<string, string[]> = {
  "jwt-validator": ["token", "key", "allowedAlgorithms", "issuer", "audience", "subject"],
  "jwt-claims-validator": ["token", "issuer", "audience", "subject", "key"],
  "jwt-encoder": ["algorithm", "secret", "key", "payload", "header", "expiresIn", "allowUnsigned"],
  "jwt-encoder-decoder": ["mode", "token", "algorithm", "secret", "key", "payload", "header", "expiresIn", "allowUnsigned"],
  "jwt-generator": ["algorithm", "secret", "key", "issuer", "subject", "audience", "scope", "expiresIn", "payload"],
  "jwt-access-token-generator": ["algorithm", "key", "issuer", "subject", "audience", "scope", "expiresIn"],
  "jwt-refresh-token-generator": ["refreshKind", "algorithm", "key", "issuer", "subject", "audience", "refreshExpiresIn"],
  "jwt-id-token-generator": ["algorithm", "key", "issuer", "subject", "audience", "nonce", "expiresIn"],
  "jwt-token-pair-generator": [
    "algorithm",
    "key",
    "issuer",
    "subject",
    "audience",
    "scope",
    "accessExpiresIn",
    "refreshExpiresIn",
    "refreshKind",
  ],
  "oauth-authorization-url-generator": ["authEndpoint", "clientId", "redirectUri", "scope", "responseType", "codeMethod", "codeVerifier"],
  "oauth-authorization-request-builder": ["authEndpoint", "clientId", "redirectUri", "scope", "responseType", "codeMethod", "codeVerifier"],
  "jwe-encryption-decryption": ["mode", "input", "algorithm", "encryption", "key", "password"],
  "jwe-generator": ["input", "algorithm", "encryption", "key", "password"],
};

const ALG_GENERATOR_VALIDATOR_RE = /^jwt-[a-z0-9]+-generator-validator$/;
const ALG_GENERATOR_VALIDATOR_FIELDS = ["mode", "token", "payload", "header", "secret", "key", "expiresIn"];

function outputLanguageFor(slug: string): CodeLanguage {
  if (YAML_OUTPUT.has(slug)) return "yaml";
  if (TYPESCRIPT_OUTPUT.has(slug)) return "typescript";
  if (CODE_OUTPUT.has(slug)) return "code";
  if (TEXT_OUTPUT.has(slug)) return "text";
  return "json";
}

function formFieldsFor(slug: string): string[] | "all" {
  if (slug in LARGE_FORM_FIELDS) return LARGE_FORM_FIELDS[slug];
  if (ALG_GENERATOR_VALIDATOR_RE.test(slug)) return ALG_GENERATOR_VALIDATOR_FIELDS;
  return "all";
}

for (const slug of CLIENT_CATEGORY_SLUGS["jwt-tools"]) {
  registerToolScreen(slug, {
    layout: "form-result",
    Layout: JwtFormLayout,
    panels: { input: JwtInput, output: JwtResultPane },
    formFields: formFieldsFor(slug),
    inputLanguage: "text",
    outputLanguage: outputLanguageFor(slug),
    live: false,
    regenerate: false,
    textOnly: true,
  });
}
