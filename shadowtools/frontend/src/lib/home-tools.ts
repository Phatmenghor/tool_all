/* The 20 Household & Daily Life Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/household-daily-life-tools.json); this file only classifies slugs. */

export type HomeGroup = "money" | "home" | "life";

export const HOME_GROUPS: Record<HomeGroup, readonly string[]> = {
  money: [
    "household-50-30-20-budget-planner",
    "group-expense-debt-settler",
    "multi-appliance-electricity-bill-estimator",
    "water-usage-drip-leak-cost-calculator",
    "car-ev-vs-gas-cost-depreciation-calculator",
    "subscription-tracker-annual-cost-auditor",
    "itemized-receipt-tax-tip-splitter",
    "emergency-fund-runway-calculator",
    "gift-event-budget-planner",
  ],
  home: [
    "ac-btu-room-cooling-calculator",
    "home-solar-backup-sizing-calculator",
    "moving-box-truck-volume-estimator",
    "garden-soil-mulch-plant-spacing-calculator",
    "tire-size-speedometer-error-calculator",
  ],
  life: [
    "laundry-care-symbol-stain-guide",
    "pet-age-calorie-feeding-calculator",
    "travel-packing-checklist-budget-pdf",
    "roommate-chore-rotation-schedule-pdf",
    "home-maintenance-seasonal-checklist-pdf",
    "shoe-ring-clothing-gift-size-finder",
  ],
};

const GROUP_BY_SLUG = new Map<string, HomeGroup>(
  (Object.entries(HOME_GROUPS) as [HomeGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const HOME_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function homeGroupOf(slug: string): HomeGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "household-50-30-20-budget-planner" -> "household503020BudgetPlanner": the key stem used for per-tool extra guide copy (guide.home.x.<stem>). */
export function homeExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
