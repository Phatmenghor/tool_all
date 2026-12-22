-- Apply to the existing PostgreSQL catalog before enabling the comment endpoints.
BEGIN;

CREATE TABLE movie_comments (
    id uuid PRIMARY KEY,
    movie_id uuid NOT NULL REFERENCES movies(id),
    user_id uuid NOT NULL REFERENCES users(public_id),
    content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 2000),
    version bigint NOT NULL DEFAULT 0,
    created_at timestamp NOT NULL,
    updated_at timestamp,
    created_by text,
    updated_by text,
    is_deleted boolean NOT NULL DEFAULT false,
    deleted_at timestamp,
    deleted_by text
);

CREATE INDEX movie_comments_movie_created_idx
    ON movie_comments (movie_id, created_at DESC, id DESC) WHERE NOT is_deleted;
CREATE INDEX movie_comments_user_created_idx
    ON movie_comments (user_id, created_at DESC, id DESC) WHERE NOT is_deleted;
CREATE INDEX movie_comments_created_idx
    ON movie_comments (created_at DESC, id DESC) WHERE NOT is_deleted;

COMMIT;
