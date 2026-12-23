/* The 20 SEO & Website Management Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/seo-website-tools.json); this file only classifies slugs. */

export type SeoGroup = "generate" | "audit";

const SEO_GROUPS: Record<SeoGroup, readonly string[]> = {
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

export function seoGroupOf(slug: string): SeoGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}
