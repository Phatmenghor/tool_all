/* The 20 Business & E-Commerce Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/business-ecommerce-tools.json); this file only classifies slugs. */

export type BizGroup = "documents" | "inventory" | "pricing";

export const BIZ_GROUPS: Record<BizGroup, readonly string[]> = {
  documents: [
    "quotation-estimate-pdf-generator",
    "purchase-order-pdf-generator",
    "packing-slip-pdf-generator",
    "warranty-return-policy-generator",
    "proforma-invoice-pdf-generator",
    "delivery-note-challan-pdf-generator",
  ],
  inventory: [
    "sku-batch-code-generator",
    "inventory-reorder-eoq-calculator",
    "abc-inventory-classifier",
    "shipping-dimensional-weight-calculator",
    "safety-stock-service-level-calculator",
  ],
  pricing: [
    "marketplace-fee-profit-calculator",
    "unit-price-comparator",
    "tiered-bulk-discount-table-generator",
    "customer-ltv-cac-payback-calculator",
    "subscription-mrr-arr-churn-calculator",
    "shopping-budget-split-planner",
    "dropshipping-landed-cost-calculator",
    "bundle-pricing-margin-calculator",
    "customer-churn-cohort-retention-calculator",
  ],
};

const GROUP_BY_SLUG = new Map<string, BizGroup>(
  (Object.entries(BIZ_GROUPS) as [BizGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const BIZ_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function bizGroupOf(slug: string): BizGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "quotation-estimate-pdf-generator" -> "quotationEstimatePdfGenerator": the key stem used for per-tool extra guide copy (guide.biz.x.<stem>). */
export function bizExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
