-- V16: Safe FK-ordered cleanup of soft-deleted Zz Test Cat / del_ test rows (PostgreSQL + H2 compatible)

DELETE FROM favorite_tools WHERE tool_id IN (
    SELECT id FROM tool_definitions WHERE is_deleted = TRUE AND (code LIKE 'del_%' OR category_id IN (
        SELECT id FROM tool_categories WHERE is_deleted = TRUE AND (code LIKE 'del_%' OR LOWER(name) LIKE 'zz test%')
    ))
);

DELETE FROM tool_definitions WHERE is_deleted = TRUE AND (code LIKE 'del_%' OR category_id IN (
    SELECT id FROM tool_categories WHERE is_deleted = TRUE AND (code LIKE 'del_%' OR LOWER(name) LIKE 'zz test%')
));

DELETE FROM tool_categories WHERE is_deleted = TRUE AND (code LIKE 'del_%' OR LOWER(name) LIKE 'zz test%');
