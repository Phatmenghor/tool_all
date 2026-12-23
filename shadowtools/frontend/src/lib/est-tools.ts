/* The 20 Real Estate Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/real-estate-tools.json); this file only classifies slugs. */

export type EstGroup = "invest" | "loans" | "property";

const EST_GROUPS: Record<EstGroup, readonly string[]> = {
  invest: [
    "rental-yield-cap-rate-calculator",
    "property-cash-flow-roi-calculator",
    "rent-vs-buy-comparison-calculator",
    "house-flip-arv-mao-calculator",
    "commercial-nnn-lease-escalator-calculator",
    "brrrr-strategy-calculator",
    "airbnb-short-term-rental-calculator",
  ],
  loans: [
    "mortgage-refinance-break-even-calculator",
    "extra-mortgage-payment-payoff-calculator",
    "home-affordability-dti-calculator",
    "closing-cost-transfer-tax-estimator",
    "home-equity-heloc-calculator",
  ],
  property: [
    "land-floor-price-per-area-calculator",
    "security-deposit-prorated-rent-calculator",
    "room-square-footage-paint-flooring-estimator",
    "property-management-fee-calculator",
    "hoa-condo-special-assessment-splitter",
    "earnest-money-escrow-timeline-helper",
    "concrete-tile-drywall-material-estimator",
    "lease-renewal-rent-increase-calculator",
  ],
};

const GROUP_BY_SLUG = new Map<string, EstGroup>(
  (Object.entries(EST_GROUPS) as [EstGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export function estGroupOf(slug: string): EstGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}
