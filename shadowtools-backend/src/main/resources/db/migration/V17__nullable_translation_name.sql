-- V17: Allow NULL name on untranslated (needs_review=true) locale rows (PostgreSQL + H2 compatible)
ALTER TABLE category_translations ALTER COLUMN name DROP NOT NULL;
ALTER TABLE tool_translations ALTER COLUMN name DROP NOT NULL;
