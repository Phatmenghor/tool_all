-- Images now live in Resource Storage (users keep only a relative /media/... path or an external URL).
-- Legacy values pointed at the removed database-backed endpoint and can no longer be served.
UPDATE users SET avatar_url = NULL WHERE avatar_url LIKE '%/api/v1/public/files/%';
UPDATE users SET cover_url = NULL WHERE cover_url LIKE '%/api/v1/public/files/%';
DROP TABLE stored_files;
