-- Every status change of a feedback message (and its creation), newest shown first in the admin review.
CREATE TABLE tool_feedback_history (
    id UUID NOT NULL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP,
    created_by VARCHAR(255),
    updated_by VARCHAR(255),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP,
    deleted_by VARCHAR(255),
    feedback_id UUID NOT NULL REFERENCES tool_feedback (id),
    from_status VARCHAR(20),
    to_status VARCHAR(20) NOT NULL,
    note VARCHAR(1000),
    actor VARCHAR(255) NOT NULL
);

CREATE INDEX idx_feedback_history_feedback ON tool_feedback_history (feedback_id, created_at);
