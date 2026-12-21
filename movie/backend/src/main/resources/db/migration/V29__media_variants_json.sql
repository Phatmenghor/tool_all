-- Sizes (small / medium / original) move into one JSON column on media_assets:
--   {"medium": {"bytes": 1234, "contentType": "image/jpeg", "fileKey": "movie/2026-12/<id>.jpg"}, ...}
-- fileKey is only present for file storage. Width and height are no longer stored.
-- media_asset_data keeps only the base64 text columns.
ALTER TABLE media_assets ADD COLUMN variants jsonb NOT NULL DEFAULT '{}'::jsonb;

UPDATE media_assets AS asset
SET variants = jsonb_strip_nulls(jsonb_build_object(
        'medium', CASE WHEN asset.medium_bytes IS NOT NULL THEN jsonb_build_object(
                'bytes', asset.medium_bytes,
                'contentType', asset.content_type,
                'fileKey', asset.file_key) END,
        'small', CASE WHEN asset.small_bytes IS NOT NULL THEN jsonb_build_object(
                'bytes', asset.small_bytes,
                'contentType', CASE WHEN asset.medium_bytes IS NULL THEN asset.content_type
                                    ELSE 'image/jpeg' END,
                'fileKey', CASE WHEN asset.medium_bytes IS NULL THEN asset.file_key
                                ELSE payload.small_file_key END) END,
        'original', CASE WHEN asset.original_bytes IS NOT NULL THEN jsonb_build_object(
                'bytes', asset.original_bytes,
                'contentType', payload.original_content_type,
                'fileKey', payload.original_file_key) END))
FROM media_assets AS source
LEFT JOIN media_asset_data AS payload ON payload.asset_id = source.id
WHERE asset.id = source.id;

ALTER TABLE media_assets
    DROP COLUMN content_type,
    DROP COLUMN file_key,
    DROP COLUMN small_bytes,
    DROP COLUMN small_width,
    DROP COLUMN small_height,
    DROP COLUMN medium_bytes,
    DROP COLUMN medium_width,
    DROP COLUMN medium_height,
    DROP COLUMN original_bytes,
    DROP COLUMN original_width,
    DROP COLUMN original_height;

ALTER TABLE media_asset_data
    DROP COLUMN small_file_key,
    DROP COLUMN original_file_key,
    DROP COLUMN original_content_type;
