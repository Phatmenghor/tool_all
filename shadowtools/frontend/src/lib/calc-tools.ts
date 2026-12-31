/* The 28 Calculator Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/calculator-tools.json); this file only classifies slugs. */

export type CalcGroup = "math" | "money" | "date" | "health";

export const CALC_GROUPS: Record<CalcGroup, readonly string[]> = {
  /* Maths: scientific, percentage, fractions and ratios, statistics, primes, quadratic equations */
  math: [
    "scientific-calculator",
    "percentage-calculator",
    "fraction-ratio-calculator",
    "average-statistics-calculator",
    "prime-gcd-lcm-calculator",
    "quadratic-equation-solver",
  ],
  /* Money: loans, mortgage, interest, return, margin, discount, tax, tips, pay */
  money: [
    "loan-emi-calculator",
    "mortgage-calculator",
    "compound-interest-calculator",
    "simple-interest-calculator",
    "roi-investment-calculator",
    "profit-margin-markup-calculator",
    "discount-calculator",
    "sales-tax-vat-calculator",
    "tip-bill-split-calculator",
    "salary-hourly-converter",
  ],
  /* Dates, time and school */
  date: ["age-calculator", "date-difference-calculator", "time-duration-calculator", "gpa-grade-calculator"],
  /* Health, everyday, units and shapes */
  health: [
    "bmi-calculator",
    "bmr-calorie-calculator",
    "body-fat-calculator",
    "unit-converter",
    "fuel-trip-cost-calculator",
    "electricity-cost-calculator",
    "geometry-area-volume-calculator",
    "random-number-generator",
  ],
};

const GROUP_BY_SLUG = new Map<string, CalcGroup>(
  (Object.entries(CALC_GROUPS) as [CalcGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const CALC_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function calcGroupOf(slug: string): CalcGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "loan-emi-calculator" -> "loanEmiCalculator": the key stem used for per-tool extra guide copy (guide.calc.x.<stem>). */
export function calcExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
