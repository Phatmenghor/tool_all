-- V34: one status column (ACTIVE / INACTIVE / LOCKED) instead of enabled flags, and the shared
-- base-entity columns on refresh_tokens and video_providers. Existing keys and ids are kept.

ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE video_providers ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';

UPDATE users SET status = 'INACTIVE' WHERE enabled = false;
UPDATE video_providers SET status = 'INACTIVE' WHERE enabled = false;

-- Catalog tables already had status text: map anything unknown to INACTIVE.
UPDATE categories SET status = 'INACTIVE' WHERE status NOT IN ('ACTIVE', 'INACTIVE', 'LOCKED');
UPDATE movie_types SET status = 'INACTIVE' WHERE status NOT IN ('ACTIVE', 'INACTIVE', 'LOCKED');
UPDATE movie_groups SET status = 'INACTIVE' WHERE status NOT IN ('ACTIVE', 'INACTIVE', 'LOCKED');

ALTER TABLE users ADD CONSTRAINT users_status_check CHECK (status IN ('ACTIVE', 'INACTIVE', 'LOCKED'));
ALTER TABLE video_providers ADD CONSTRAINT video_providers_status_check CHECK (status IN ('ACTIVE', 'INACTIVE', 'LOCKED'));
ALTER TABLE categories ADD CONSTRAINT categories_status_check CHECK (status IN ('ACTIVE', 'INACTIVE', 'LOCKED'));
ALTER TABLE movie_types ADD CONSTRAINT movie_types_status_check CHECK (status IN ('ACTIVE', 'INACTIVE', 'LOCKED'));
ALTER TABLE movie_groups ADD CONSTRAINT movie_groups_status_check CHECK (status IN ('ACTIVE', 'INACTIVE', 'LOCKED'));

-- video_providers: base columns; the numeric id stays the primary key, public_id is the entity id.
ALTER TABLE video_providers ADD COLUMN IF NOT EXISTS public_id UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE video_providers ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE video_providers ADD COLUMN IF NOT EXISTS created_by VARCHAR(120);
ALTER TABLE video_providers ADD COLUMN IF NOT EXISTS updated_by VARCHAR(120);
ALTER TABLE video_providers ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE video_providers ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE video_providers ADD COLUMN IF NOT EXISTS deleted_by VARCHAR(120);
ALTER TABLE video_providers ADD CONSTRAINT video_providers_public_id_key UNIQUE (public_id);

-- refresh_tokens: base columns; token_hash stays the primary key, public_id is the entity id.
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS public_id UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS created_by VARCHAR(120);
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS updated_by VARCHAR(120);
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS deleted_by VARCHAR(120);
ALTER TABLE refresh_tokens ADD CONSTRAINT refresh_tokens_public_id_key UNIQUE (public_id);

-- The old flags are replaced by status.
ALTER TABLE users DROP COLUMN enabled;
ALTER TABLE video_providers DROP COLUMN enabled;
