-- Visitor feedback about a tool (suggestions, bugs, praise), reviewed by staff in the admin console.
CREATE TABLE tool_feedback (
    id UUID NOT NULL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP,
    created_by VARCHAR(255),
    updated_by VARCHAR(255),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP,
    deleted_by VARCHAR(255),
    tool_slug VARCHAR(100) NOT NULL,
    tool_name VARCHAR(160) NOT NULL,
    type VARCHAR(20) NOT NULL,
    rating SMALLINT,
    message VARCHAR(2000) NOT NULL,
    contact_name VARCHAR(100),
    contact_email VARCHAR(255),
    user_id UUID,
    locale VARCHAR(10),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMP,
    admin_note VARCHAR(1000),
    resolved_at TIMESTAMP
);

CREATE INDEX idx_feedback_status ON tool_feedback (status);
CREATE INDEX idx_feedback_tool ON tool_feedback (tool_slug);
CREATE INDEX idx_feedback_created ON tool_feedback (created_at);
