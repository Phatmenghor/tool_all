-- Phase 0 pilot client-side tools: enable json-formatter, case-converter, percentage-calculator
-- Works on both PostgreSQL and H2 (MODE=PostgreSQL).
UPDATE tool_definitions
SET status = 'READY',
    published = TRUE,
    enabled = TRUE,
    archived = FALSE,
    engine_code = slug
WHERE slug IN ('json-formatter', 'case-converter', 'percentage-calculator');
