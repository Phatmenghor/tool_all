-- No duplicate data:
--   * file_assets.decoded_bytes is dropped; every size (and its byte count) lives in variants JSON.
--   * file_asset_base64 (was file_asset_data) holds one row per image size (sm / md / o) instead of three base64 columns,
--     so a new size needs no schema change.
ALTER TABLE file_asset_data RENAME TO file_asset_base64_old;

CREATE TABLE file_asset_base64 (
    id          uuid PRIMARY KEY,
    asset_id    uuid        NOT NULL REFERENCES file_assets (id) ON DELETE CASCADE,
    size_code   varchar(8)  NOT NULL CHECK (size_code IN ('sm', 'md', 'o')),
    base64      text        NOT NULL,
    created_at  timestamptz NOT NULL,
    is_deleted  boolean     NOT NULL DEFAULT false,
    UNIQUE (asset_id, size_code)
);

-- Keep existing database-stored images: main image is "md" (or "sm" when it is the only size).
INSERT INTO file_asset_base64 (id, asset_id, size_code, base64, created_at, is_deleted)
SELECT gen_random_uuid(), old.asset_id,
       CASE WHEN (asset.variants::jsonb -> 'md') IS NOT NULL THEN 'md' ELSE 'sm' END,
       old.base64_data, old.created_at, old.is_deleted
FROM file_asset_base64_old AS old JOIN file_assets AS asset ON asset.id = old.asset_id
WHERE old.base64_data IS NOT NULL;

INSERT INTO file_asset_base64 (id, asset_id, size_code, base64, created_at, is_deleted)
SELECT gen_random_uuid(), asset_id, 'sm', small_base64_data, created_at, is_deleted
FROM file_asset_base64_old WHERE small_base64_data IS NOT NULL;

INSERT INTO file_asset_base64 (id, asset_id, size_code, base64, created_at, is_deleted)
SELECT gen_random_uuid(), asset_id, 'o', original_base64_data, created_at, is_deleted
FROM file_asset_base64_old WHERE original_base64_data IS NOT NULL;

DROP TABLE file_asset_base64_old;

ALTER TABLE file_assets DROP COLUMN decoded_bytes;
