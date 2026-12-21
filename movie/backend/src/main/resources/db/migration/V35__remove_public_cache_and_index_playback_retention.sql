-- CASCADE drops the triggers that call this function.
DROP FUNCTION invalidate_public_cache() CASCADE;
DROP TABLE public_cache_revision;

CREATE INDEX video_playback_events_created_at_idx ON video_playback_events (created_at);
ALTER TABLE video_providers DROP COLUMN auto_upload_available;
