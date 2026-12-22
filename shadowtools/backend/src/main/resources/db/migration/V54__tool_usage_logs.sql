-- One row per intentional tool opening (guests and signed-in users). No inputs, files or results are stored.
CREATE TABLE tool_usage_logs (
    id UUID NOT NULL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP,
    created_by VARCHAR(255),
    updated_by VARCHAR(255),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP,
    deleted_by VARCHAR(255),
    tool_id UUID NOT NULL REFERENCES tool_definitions (id),
    tool_slug VARCHAR(100) NOT NULL,
    user_id UUID REFERENCES users (id) ON DELETE SET NULL,
    guest_key VARCHAR(64),
    source VARCHAR(20) NOT NULL DEFAULT 'DIRECT',
    open_id VARCHAR(64) NOT NULL,
    occurred_at TIMESTAMP NOT NULL,
    is_test BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uk_usage_open_id UNIQUE (open_id)
);

CREATE INDEX idx_usage_tool_time ON tool_usage_logs (tool_id, occurred_at);
CREATE INDEX idx_usage_user_time ON tool_usage_logs (user_id, occurred_at);
CREATE INDEX idx_usage_time ON tool_usage_logs (occurred_at);
