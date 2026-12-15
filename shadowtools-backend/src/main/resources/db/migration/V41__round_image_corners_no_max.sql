-- Remove the 50-unit upper limit on round-image-corners radius and label it in pixels (matches the engine).
-- Uses REPLACE on compact JSON so Flyway behaves identically on PostgreSQL (runtime) and H2 (Maven tests), matching V32/V40.
UPDATE tool_definitions
SET definition_json = REPLACE(
    definition_json,
    '"label":"Corner radius (% of the shorter side)","type":"number","min":0,"max":50,"default":20',
    '"label":"Corner radius (px)","type":"number","min":0,"default":20'
)
WHERE slug = 'round-image-corners'
  AND definition_json IS NOT NULL
  AND definition_json LIKE '%"label":"Corner radius (% of the shorter side)","type":"number","min":0,"max":50,"default":20%';
