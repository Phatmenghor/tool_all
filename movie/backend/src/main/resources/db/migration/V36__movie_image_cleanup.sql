CREATE TABLE movie_image_cleanup (
    asset_id uuid PRIMARY KEY,
    managed boolean NOT NULL DEFAULT FALSE,
    pending boolean NOT NULL DEFAULT FALSE,
    deleted boolean NOT NULL DEFAULT FALSE,
    attempted_at timestamptz
);
CREATE INDEX movie_image_cleanup_pending_idx ON movie_image_cleanup (attempted_at, asset_id) WHERE pending;
CREATE INDEX movies_live_latest_idx ON movies (created_at DESC, public_id DESC) WHERE NOT is_deleted;
CREATE INDEX movies_live_rating_idx ON movies (rating DESC, public_id DESC) WHERE NOT is_deleted;

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX movies_live_title_trgm_idx ON movies USING gin (lower(title) gin_trgm_ops) WHERE NOT is_deleted;
