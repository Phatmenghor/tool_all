-- Phase 0: client-side runtime support, preset tools, strategy normalization, and free-tier cleanup.
-- Works on both PostgreSQL and H2 (MODE=PostgreSQL).

ALTER TABLE tool_definitions
    ADD COLUMN IF NOT EXISTS preset_of_id UUID REFERENCES tool_definitions(id);

ALTER TABLE tool_definitions
    ADD COLUMN IF NOT EXISTS preset_options_json TEXT;

CREATE INDEX IF NOT EXISTS idx_tool_definitions_preset_of ON tool_definitions(preset_of_id);

UPDATE tool_definitions
SET strategy = 'SERVER_PYTHON'
WHERE strategy = 'PYTHON_WORKER';

UPDATE tool_definitions
SET premium = FALSE, tier = 'FREE'
WHERE premium = TRUE OR tier <> 'FREE';
