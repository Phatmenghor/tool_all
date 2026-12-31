CREATE INDEX IF NOT EXISTS idx_users_status ON users (status);
CREATE INDEX IF NOT EXISTS idx_users_signup ON users (is_deleted, created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_unread ON tool_feedback (is_deleted, is_read);
CREATE INDEX IF NOT EXISTS idx_fav_tool_id ON favorite_tools (tool_id);
CREATE INDEX IF NOT EXISTS idx_usage_export ON tool_usage_logs (is_deleted, occurred_at, id);

ALTER TABLE tool_definitions DROP CONSTRAINT uk_tool_cat_slug;

-- A deleted role may still hold its original code from before the ORM could update it.
-- The FK carries the rename to historical user assignments.
UPDATE roles r
SET code = '~deleted-' || CAST(r.id AS VARCHAR(36))
WHERE r.is_deleted = TRUE AND r.code NOT LIKE '~deleted-%'
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.role = r.code AND u.is_deleted = FALSE)
  AND NOT EXISTS (SELECT 1 FROM roles other WHERE LOWER(other.code) = '~deleted-' || CAST(r.id AS VARCHAR(36)));

-- V67 can leave the source active if the installation has custom tools in it.
UPDATE category_slug_redirects
SET is_deleted = TRUE, deleted_at = CURRENT_TIMESTAMP
WHERE id = 'fabc1e90-9b9c-8548-8c33-07855122a847'
  AND old_slug = 'other-dev-tools' AND new_path = 'developer-tools' AND is_deleted = FALSE
  AND EXISTS (SELECT 1 FROM tool_categories WHERE slug = 'other-dev-tools' AND is_deleted = FALSE);

-- Preserve the retired row and its references. Preflight both globally unique keys.
UPDATE tool_categories c
SET slug = 'del-' || CAST(c.id AS VARCHAR(36)),
    code = 'del_' || REPLACE(CAST(c.id AS VARCHAR(36)), '-', '')
WHERE c.slug = 'other-dev-tools' AND c.is_deleted = TRUE
  AND NOT EXISTS (
      SELECT 1 FROM tool_categories other
      WHERE other.slug = 'del-' || CAST(c.id AS VARCHAR(36))
         OR other.code = 'del_' || REPLACE(CAST(c.id AS VARCHAR(36)), '-', '')
  );
