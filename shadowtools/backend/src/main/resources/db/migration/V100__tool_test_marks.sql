-- The owner's private "previewed and tested" mark: a row means SUCCESS, no row means PENDING.
-- Portable SQL (H2 + PostgreSQL).
CREATE TABLE tool_test_marks (
    tool_id    UUID PRIMARY KEY REFERENCES tool_definitions (id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL
);
