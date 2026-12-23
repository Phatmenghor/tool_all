/* The 20 Cooking & Recipe Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/cooking-recipe-tools.json); this file only classifies slugs. */

export type CookGroup = "recipe" | "baking" | "kitchen";

export const COOK_GROUPS: Record<CookGroup, readonly string[]> = {
  recipe: [
    "recipe-serving-scaler",
    "ingredient-substitution-finder",
    "recipe-cost-per-serving-calculator",
    "food-nutrition-macro-per-serving-calculator",
    "pasta-rice-dry-to-cooked-calculator",
    "cocktail-batch-party-scaler",
    "meal-prep-grocery-list-aggregator",
  ],
  baking: [
    "bakers-percentage-dough-calculator",
    "baking-pan-size-converter",
    "sourdough-hydration-levain-calculator",
    "pizza-dough-ball-calculator",
    "oven-convection-air-fryer-converter",
    "yeast-fresh-active-instant-converter",
    "butter-oil-cup-stick-gram-converter",
    "sugar-sweetener-conversion-calculator",
  ],
  kitchen: [
    "coffee-brew-ratio-calculator",
    "meat-roast-cooking-time-calculator",
    "brine-cure-salt-ratio-calculator",
    "pressure-cooker-slow-cooker-converter",
    "freezing-thawing-time-calculator",
  ],
};

const GROUP_BY_SLUG = new Map<string, CookGroup>(
  (Object.entries(COOK_GROUPS) as [CookGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const COOK_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function cookGroupOf(slug: string): CookGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "recipe-serving-scaler" -> "recipeServingScaler": the key stem used for per-tool extra guide copy (guide.cook.x.<stem>). */
export function cookExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
