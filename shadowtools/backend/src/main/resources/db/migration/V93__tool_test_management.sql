-- Manual and automated test state per tool, permanent history and optional attachments.
-- Additive only: nothing existing is changed. A tool without a review is NOT_TESTED.
CREATE TABLE tool_test_states (
    tool_id                uuid         NOT NULL PRIMARY KEY REFERENCES tool_definitions (id) ON DELETE CASCADE,
    version                bigint       NOT NULL DEFAULT 0,
    automated_status       varchar(20)  NOT NULL DEFAULT 'NOT_TESTED',
    manual_status          varchar(20)  NOT NULL DEFAULT 'NOT_TESTED',
    overall_status         varchar(20)  NOT NULL DEFAULT 'PENDING',
    retest_required        boolean      NOT NULL DEFAULT FALSE,
    retest_reason          varchar(1600),
    retest_admin_reason    varchar(500),
    retest_manual_reason   varchar(500),
    retest_auto_reason     varchar(500),
    draft                  boolean      NOT NULL DEFAULT FALSE,
    checklist_json         text,
    issue_type             varchar(30),
    severity               varchar(10),
    priority               varchar(10),
    expected_result        text,
    actual_result          text,
    remarks                text,
    suggestions            text,
    tested_by              varchar(255),
    manual_tested_at       timestamp with time zone,
    last_tested_at         timestamp with time zone,
    updated_at             timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    tool_version           varchar(20),
    git_commit             varchar(64),
    automated_source       varchar(200),
    automated_note         varchar(2000),
    automated_tested_at    timestamp with time zone,
    automated_git_commit   varchar(64),
    automated_fingerprints varchar(1000),
    manual_fingerprints    varchar(1000)
);

CREATE INDEX idx_tool_test_overall ON tool_test_states (overall_status);
CREATE INDEX idx_tool_test_manual ON tool_test_states (manual_status);
CREATE INDEX idx_tool_test_automated ON tool_test_states (automated_status);
CREATE INDEX idx_tool_test_retest ON tool_test_states (retest_required);
CREATE INDEX idx_tool_test_last_tested ON tool_test_states (last_tested_at);
CREATE INDEX idx_tool_test_tested_by ON tool_test_states (tested_by);
CREATE INDEX idx_tool_test_updated ON tool_test_states (updated_at);

-- Append-only. No foreign key on purpose: history outlives the tool.
CREATE TABLE tool_test_history (
    id              uuid         NOT NULL PRIMARY KEY,
    tool_id         uuid         NOT NULL,
    slug            varchar(160) NOT NULL,
    occurred_at     timestamp with time zone NOT NULL,
    recorded_at     timestamp with time zone NOT NULL,
    source          varchar(20)  NOT NULL,
    previous_status varchar(20),
    new_status      varchar(20),
    checklist_json  text,
    remarks         text,
    expected_result text,
    actual_result   text,
    issue_type      varchar(30),
    severity        varchar(10),
    tested_by       varchar(255),
    tool_version    varchar(20),
    git_commit      varchar(64),
    retest_reason   varchar(1600)
);

CREATE INDEX idx_tool_test_history_tool ON tool_test_history (tool_id, occurred_at);

CREATE TABLE tool_test_attachments (
    tool_id      uuid        NOT NULL PRIMARY KEY REFERENCES tool_definitions (id) ON DELETE CASCADE,
    content_type varchar(40) NOT NULL,
    content      bytea       NOT NULL,
    uploaded_at  timestamp with time zone NOT NULL,
    uploaded_by  varchar(255)
);

INSERT INTO tool_test_states (tool_id) SELECT id FROM tool_definitions;
