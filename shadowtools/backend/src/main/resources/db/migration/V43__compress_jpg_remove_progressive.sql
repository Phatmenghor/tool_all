-- Remove dead progressive option from compress-jpg (not supported by browser canvas/jpeg-js encoders).
UPDATE tool_definitions
SET definition_json = REPLACE(
  definition_json,
  ',{"name":"progressive","label":"Progressive JPG (loads gradually)","type":"boolean","default":true}',
  ''
)
WHERE slug = 'compress-jpg';
