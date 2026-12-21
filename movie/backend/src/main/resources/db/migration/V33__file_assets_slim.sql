-- file_assets keeps only what is used: id, project, path, filename, variants (JSON text),
-- created_at, is_deleted. The audit columns were never read or written by the storage service,
-- and the project/created_at list index served an endpoint that no longer exists.
DROP INDEX IF EXISTS media_assets_project_created_idx;

ALTER TABLE file_assets
    DROP COLUMN IF EXISTS version,
    DROP COLUMN IF EXISTS updated_at,
    DROP COLUMN IF EXISTS created_by,
    DROP COLUMN IF EXISTS updated_by,
    DROP COLUMN IF EXISTS deleted_at,
    DROP COLUMN IF EXISTS deleted_by;
