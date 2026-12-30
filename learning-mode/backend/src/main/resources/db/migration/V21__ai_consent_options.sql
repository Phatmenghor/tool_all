-- Ensure all AI_PROVIDER tools require explicit consent and expose allow_external consent option in definition_json.
-- Keeps all 25 AI tools ENGINE_UNAVAILABLE.
UPDATE tool_definitions
SET definition_json = regexp_replace(
    definition_json,
    '\{"name":"consent","label":"I confirm I consent to AI document processing","type":"boolean","default":false\}',
    '{"name":"consent","label":"I confirm I consent to AI document processing","type":"boolean","default":false,"required":true},{"name":"allow_external","label":"Allow external AI processing if a cloud provider is configured","type":"boolean","default":false,"required":false}',
    'g'
)
WHERE strategy = 'AI_PROVIDER'
  AND definition_json NOT LIKE '%"allow_external"%';
