/* The 20 Health & Fitness Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/health-fitness-tools.json); this file only classifies slugs. */

export type HlthGroup = "fitness" | "nutrition" | "body";

export const HLTH_GROUPS: Record<HlthGroup, readonly string[]> = {
  fitness: [
    "running-pace-split-race-predictor",
    "heart-rate-training-zones-calculator",
    "one-rep-max-strength-calculator",
    "vo2-max-fitness-estimator",
    "calories-burned-activity-calculator",
    "cycling-power-watts-ftp-zones-calculator",
    "swim-pace-css-split-calculator",
    "target-steps-distance-calories-converter",
  ],
  nutrition: [
    "macro-nutrient-split-calculator",
    "daily-water-hydration-calculator",
    "tdee-daily-calorie-goal-calculator",
    "protein-intake-goal-calculator",
  ],
  body: [
    "ideal-body-weight-lean-mass-calculator",
    "waist-to-hip-height-ratio-calculator",
    "pregnancy-due-date-trimester-calculator",
    "sleep-debt-caffeine-half-life-calculator",
    "blood-pressure-map-pp-classifier",
    "blood-alcohol-bac-estimator",
    "body-surface-area-bsa-calculator",
    "sleep-efficiency-schedule-analyzer",
  ],
};

const GROUP_BY_SLUG = new Map<string, HlthGroup>(
  (Object.entries(HLTH_GROUPS) as [HlthGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const HLTH_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function hlthGroupOf(slug: string): HlthGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "macro-nutrient-split-calculator" -> "macroNutrientSplitCalculator": the key stem used for per-tool extra guide copy (guide.hlth.x.<stem>). */
export function hlthExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
