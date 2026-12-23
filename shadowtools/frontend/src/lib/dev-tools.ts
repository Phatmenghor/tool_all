/* The 68 Developer Tools, grouped the way developers think about them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/developer-tools.json); this file only classifies slugs. */

export type DevGroup = "data" | "encoding" | "security" | "text" | "web" | "net";

export const DEV_GROUPS: Record<DevGroup, readonly string[]> = {
  data: [
    "json-formatter",
    "json-minifier",
    "json-schema-validator",
    "json-to-yaml",
    "yaml-to-json",
    "json-to-csv",
    "csv-to-json",
    "json-to-xml",
    "xml-to-json",
    "json-to-toml",
    "toml-to-json",
    "json-to-typescript",
    "xml-formatter",
    "yaml-formatter",
    "sql-formatter",
    "env-to-json",
  ],
  encoding: [
    "base64-encoder",
    "base64-decoder",
    "url-encoder",
    "url-decoder",
    "html-entity-encoder",
    "html-entity-decoder",
    "jwt-decoder",
    "jwt-generator",
    "unicode-escape-converter",
    "hex-text-converter",
    "binary-text-converter",
    "json-escape-unescape",
  ],
  security: [
    "hash-generator",
    "hmac-generator",
    "uuid-generator",
    "ulid-generator",
    "password-generator",
    "password-strength-analyzer",
    "basic-auth-header-generator",
    "rsa-keypair-generator",
    "x509-certificate-decoder",
    "chmod-calculator",
  ],
  text: [
    "regex-tester",
    "text-diff-checker",
    "json-diff-checker",
    "case-converter",
    "slug-generator",
    "lorem-ipsum-generator",
    "line-sorter-deduplicator",
    "word-char-byte-counter",
    "curl-to-fetch-converter",
    "cron-expression-parser",
    "semver-comparator",
    "ascii-table-generator",
  ],
  web: [
    "markdown-to-html",
    "html-to-markdown",
    "html-minifier",
    "css-minifier",
    "js-minifier",
    "color-converter",
    "wcag-contrast-checker",
    "meta-tag-generator",
    "svg-optimizer",
    "qr-code-generator",
  ],
  net: [
    "unix-timestamp-converter",
    "url-parser",
    "query-string-to-json",
    "subnet-cidr-calculator",
    "number-base-converter",
    "http-status-code-lookup",
    "mime-type-lookup",
    "user-agent-parser",
  ],
};

const GROUP_BY_SLUG = new Map<string, DevGroup>(
  (Object.entries(DEV_GROUPS) as [DevGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const DEV_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function devGroupOf(slug: string): DevGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "jwt-decoder" -> "jwtDecoder": the key stem used for per-tool extra guide copy (guide.dev.x.<stem>). */
export function devExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
