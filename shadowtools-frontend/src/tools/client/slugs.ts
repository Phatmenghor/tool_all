/* Category-level CLIENT_SIDE migrations: which slugs of which category run fully in the browser.
 * Kept tiny and dependency-free: registry.ts imports it eagerly, and scripts/generate-client-manifest.mjs parses the
 * quoted slugs inside CLIENT_CATEGORY_SLUGS to build client-manifest.json (backend ClientManifestService). */

export const CLIENT_CATEGORY_SLUGS = {
  "calculator-tools": [
    "scientific-calculator",
    "percentage-calculator",
    "fraction-ratio-calculator",
    "average-statistics-calculator",
    "prime-gcd-lcm-calculator",
    "quadratic-equation-solver",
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
    "age-calculator",
    "date-difference-calculator",
    "time-duration-calculator",
    "gpa-grade-calculator",
    "bmi-calculator",
    "bmr-calorie-calculator",
    "body-fat-calculator",
    "unit-converter",
    "fuel-trip-cost-calculator",
    "electricity-cost-calculator",
    "geometry-area-volume-calculator",
    "random-number-generator",
  ],
} as const satisfies Record<string, readonly string[]>;

export type ClientCategory = keyof typeof CLIENT_CATEGORY_SLUGS;
