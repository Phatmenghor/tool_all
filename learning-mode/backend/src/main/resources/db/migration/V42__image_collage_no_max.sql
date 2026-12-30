-- Remove upper limits on image-collage-maker numeric options (columns, cell_size, gap).
-- Uses REPLACE on compact JSON so Flyway behaves identically on PostgreSQL (runtime) and H2 (Maven tests).
UPDATE tool_definitions
SET definition_json = REPLACE(
    REPLACE(
        REPLACE(
            definition_json,
            '{"name":"columns","label":"Columns (0 = automatic)","type":"number","min":0,"max":10,"default":0}',
            '{"name":"columns","label":"Columns (0 = automatic)","type":"number","min":0,"default":0}'
        ),
        '{"name":"cell_size","label":"Cell size (px)","type":"number","min":50,"max":2000,"default":400}',
        '{"name":"cell_size","label":"Cell size (px)","type":"number","min":1,"default":400}'
    ),
    '{"name":"gap","label":"Space between photos (px)","type":"number","min":0,"max":200,"default":10}',
    '{"name":"gap","label":"Space between photos (px)","type":"number","min":0,"default":10}'
)
WHERE slug = 'image-collage-maker'
  AND definition_json IS NOT NULL;
