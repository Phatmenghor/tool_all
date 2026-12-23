/* The 20 API & Integration Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/api-integration-tools.json); this file only classifies slugs. */

export type ApiGroup = "convert" | "build" | "analyze";

export const API_GROUPS: Record<ApiGroup, readonly string[]> = {
  convert: [
    "postman-collection-converter",
    "curl-to-multi-language-converter",
    "graphql-query-formatter-minifier",
    "graphql-sdl-to-typescript-converter",
    "json-to-openapi-schema-generator",
    "grpc-proto-to-json-template",
    "graphql-variables-extractor",
  ],
  build: [
    "webhook-hmac-signature-verifier",
    "rest-api-pagination-envelope-builder",
    "oauth2-pkce-auth-url-builder",
    "curl-command-builder",
    "api-rate-limit-backoff-calculator",
    "http-cache-control-header-builder",
    "api-latency-percentile-sla-calculator",
    "multipart-form-urlencoded-builder",
    "api-versioning-deprecation-header-builder",
  ],
  analyze: [
    "openapi-swagger-validator-lister",
    "json-rpc-request-response-validator",
    "sse-event-stream-parser",
    "http-raw-request-response-parser",
  ],
};

const GROUP_BY_SLUG = new Map<string, ApiGroup>(
  (Object.entries(API_GROUPS) as [ApiGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const API_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function apiGroupOf(slug: string): ApiGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "openapi-swagger-validator-lister" -> "openapiSwaggerValidatorLister": the key stem used for per-tool extra guide copy (guide.api.x.<stem>). */
export function apiExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
