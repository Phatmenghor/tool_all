/* The 14 Legal & Compliance Templates, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/legal-compliance-tools.json); this file only classifies slugs. */

export type LegalGroup = "draft" | "calc" | "pdf";

const LEGAL_GROUPS: Record<LegalGroup, readonly string[]> = {
  draft: [
    "privacy-policy-generator",
    "terms-of-service-generator",
    "cookie-policy-consent-config-generator",
    "dmca-takedown-notice-generator",
    "open-source-license-file-generator",
    "gdpr-dsr-response-template-generator",
    "subprocessor-list-page-generator",
    "wcag-accessibility-statement-generator",
    "affiliate-disclosure-disclaimer-generator",
    "data-retention-schedule-builder",
    "website-imprint-legal-notice-generator",
  ],
  calc: ["sla-uptime-downtime-calculator"],
  pdf: ["nda-agreement-pdf-generator", "freelance-service-contract-pdf"],
};

const GROUP_BY_SLUG = new Map<string, LegalGroup>(
  (Object.entries(LEGAL_GROUPS) as [LegalGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export function legalGroupOf(slug: string): LegalGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}
