ALTER TABLE movie_image_cleanup RENAME TO movie_media_assets;
ALTER INDEX movie_image_cleanup_pending_idx RENAME TO movie_media_assets_pending_idx;

-- Existing rows retain their owner and cleanup state. Upload details are populated on new writes.
ALTER TABLE movie_media_assets
    ADD COLUMN original_filename text,
    ADD COLUMN content_type text,
    ADD COLUMN source_bytes bigint,
    ADD COLUMN urls jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN uploaded_at timestamptz,
    ADD COLUMN deleted_at timestamptz;
