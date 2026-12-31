-- Every tool now runs in the browser (or through free-api), so the worker job pipeline is gone.
-- A copy of the old table was saved to backups/ before this migration was written.
DROP TABLE IF EXISTS processing_jobs;

-- Any leftover worker strategy falls back to the browser engine.
UPDATE tool_definitions SET strategy = 'CLIENT_SIDE'
 WHERE strategy IS NULL OR strategy NOT IN ('CLIENT_SIDE', 'SERVER_API');
