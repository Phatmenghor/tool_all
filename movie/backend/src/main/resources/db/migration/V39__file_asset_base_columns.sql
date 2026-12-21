ALTER TABLE movie_media_assets RENAME COLUMN deleted TO is_deleted;

ALTER TABLE movie_media_assets
    ADD COLUMN version bigint NOT NULL DEFAULT 0,
    ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN updated_at timestamptz,
    ADD COLUMN created_by varchar(255),
    ADD COLUMN updated_by varchar(255),
    ADD COLUMN deleted_by varchar(255);

UPDATE movie_media_assets SET created_at = uploaded_at WHERE uploaded_at IS NOT NULL;
