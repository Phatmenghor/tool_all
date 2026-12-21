-- Images are stored in the database as base64 text in three responsive sizes.
CREATE TABLE stored_files (
    id UUID NOT NULL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP,
    created_by VARCHAR(255),
    updated_by VARCHAR(255),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP,
    deleted_by VARCHAR(255),
    filename VARCHAR(255) NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    width INT NOT NULL,
    height INT NOT NULL,
    thumb_base64 TEXT NOT NULL,
    medium_base64 TEXT NOT NULL,
    large_base64 TEXT NOT NULL
);

ALTER TABLE users ADD COLUMN cover_url VARCHAR(1000);
