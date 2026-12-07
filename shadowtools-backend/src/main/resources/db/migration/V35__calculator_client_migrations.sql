-- Batch 1 of the browser migration: all 28 Calculator Tools now run fully in the browser (CLIENT_SIDE).
-- The frontend engines (shadowtools-frontend/src/tools/client/calculator) are exact ports of the Python worker
-- (Decimal maths, same validation and messages, same JSON report), so no user number ever reaches the server.
-- The Python worker engines stay in place as a fallback / regression baseline.
-- CatalogSyncService also rewrites the strategy from catalog/calculator-tools.json at startup; this keeps existing databases consistent first.
UPDATE tool_definitions
SET strategy = 'CLIENT_SIDE',
    engine_code = slug
WHERE slug IN (
    'scientific-calculator', 'percentage-calculator', 'fraction-ratio-calculator', 'average-statistics-calculator',
    'prime-gcd-lcm-calculator', 'quadratic-equation-solver', 'loan-emi-calculator', 'mortgage-calculator',
    'compound-interest-calculator', 'simple-interest-calculator', 'roi-investment-calculator', 'profit-margin-markup-calculator',
    'discount-calculator', 'sales-tax-vat-calculator', 'tip-bill-split-calculator', 'salary-hourly-converter',
    'age-calculator', 'date-difference-calculator', 'time-duration-calculator', 'gpa-grade-calculator',
    'bmi-calculator', 'bmr-calorie-calculator', 'body-fat-calculator', 'unit-converter',
    'fuel-trip-cost-calculator', 'electricity-cost-calculator', 'geometry-area-volume-calculator', 'random-number-generator'
);
