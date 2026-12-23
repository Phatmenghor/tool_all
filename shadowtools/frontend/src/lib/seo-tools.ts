/* The 20 SEO & Website Management Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/seo-website-tools.json); this file only classifies slugs. */

export type SeoGroup = "generate" | "audit";

export const SEO_GROUPS: Record<SeoGroup, readonly string[]> = {
  generate: [
    "xml-sitemap-generator",
    "robots-txt-generator",
    "open-graph-twitter-card-generator",
    "json-ld-schema-generator",
    "canonical-hreflang-tag-generator",
    "redirect-rules-generator",
    "utm-campaign-url-builder",
    "security-txt-generator",
    "ads-txt-app-ads-generator",
    "manifest-webmanifest-generator",
    "rss-atom-feed-generator",
  ],
  audit: [
    "xml-sitemap-validator",
    "robots-txt-path-tester",
    "serp-snippet-pixel-previewer",
    "keyword-density-ngram-analyzer",
    "html-heading-structure-auditor",
    "html-link-extractor-auditor",
    "html-image-alt-auditor",
    "http-security-headers-checker",
    "cookie-set-cookie-parser",
  ],
};

const GROUP_BY_SLUG = new Map<string, SeoGroup>(
  (Object.entries(SEO_GROUPS) as [SeoGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const SEO_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function seoGroupOf(slug: string): SeoGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "xml-sitemap-generator" -> "xmlSitemapGenerator": the key stem used for per-tool extra guide copy (guide.seo.x.<stem>). */
export function seoExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
