ALTER TABLE users ADD COLUMN avatar_url text, ADD COLUMN cover_url text;

UPDATE users
SET avatar_url = NULLIF(profile->>'avatarUrl', ''),
    cover_url = NULLIF(profile->>'coverUrl', ''),
    profile = profile - 'avatarUrl' - 'coverUrl'
WHERE profile ? 'avatarUrl' OR profile ? 'coverUrl';

-- Older assets keep a null uploader. A new upload records the account that may attach it.
ALTER TABLE movie_image_cleanup ADD COLUMN uploader_id bigint;
