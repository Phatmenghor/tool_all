-- file_assets.variants becomes plain text holding JSON, with short size keys:
--   {"sm": {...}, "md": {...}, "o": {...}}   (small, medium, original)
UPDATE file_assets
SET variants = (
    SELECT COALESCE(jsonb_object_agg(
               CASE key WHEN 'small' THEN 'sm' WHEN 'medium' THEN 'md' WHEN 'original' THEN 'o' ELSE key END,
               value), '{}'::jsonb)
    FROM jsonb_each(variants));

ALTER TABLE file_assets ALTER COLUMN variants DROP DEFAULT;
ALTER TABLE file_assets ALTER COLUMN variants TYPE text USING variants::text;
ALTER TABLE file_assets ALTER COLUMN variants SET DEFAULT '{}';
