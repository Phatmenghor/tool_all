/* The 18 Email & Communication Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/email-communication-tools.json); this file only classifies slugs. */

export type EmailGroup = "dns" | "compose" | "analyze";

export const EMAIL_GROUPS: Record<EmailGroup, readonly string[]> = {
  dns: ["spf-dns-record-builder-checker", "dmarc-dns-record-builder-parser", "dkim-dns-record-formatter"],
  compose: [
    "mailto-link-builder",
    "html-email-signature-generator",
    "transactional-email-inline-html-starter",
    "ics-calendar-invite-generator-parser",
    "vcard-vcf-contact-generator-parser",
    "slack-discord-embed-block-builder",
    "plain-text-to-html-email-converter",
    "professional-email-template-generator",
  ],
  analyze: [
    "eml-raw-email-header-inspector",
    "email-subject-preheader-spam-checker",
    "batch-email-syntax-role-validator",
    "email-campaign-deliverability-calculator",
    "newsletter-reading-time-link-auditor",
    "eml-attachment-text-extractor",
    "email-list-domain-grouper-cleaner",
  ],
};

const GROUP_BY_SLUG = new Map<string, EmailGroup>(
  (Object.entries(EMAIL_GROUPS) as [EmailGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const EMAIL_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function emailGroupOf(slug: string): EmailGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "eml-raw-email-header-inspector" -> "emlRawEmailHeaderInspector": the key stem used for per-tool extra guide copy (guide.email.x.<stem>). */
export function emailExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
