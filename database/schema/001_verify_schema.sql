-- ShadowTools pgAdmin Verification Queries

-- 1. List all public tables
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

-- 2. Verify foreign keys
SELECT tc.table_name, kcu.column_name, ccu.table_name AS references_table, ccu.column_name AS references_column
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
ORDER BY tc.table_name, kcu.column_name;

-- 3. Verify indexes
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- 4. Verify seeded catalog counts
SELECT status, COUNT(*) AS categories, SUM(planned_tools) AS planned_tools
FROM tool_categories
WHERE is_deleted = false
GROUP BY status;

SELECT COUNT(*) AS total_tools
FROM tool_definitions
WHERE is_deleted = false;
