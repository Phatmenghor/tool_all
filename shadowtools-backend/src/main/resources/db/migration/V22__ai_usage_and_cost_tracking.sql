-- Durable PostgreSQL tables for AI usage, daily cost accounting, tool execution stats, and sanitized error logs.
-- Never stores PDF document content, prompts, or API credentials.

CREATE TABLE IF NOT EXISTS ai_daily_usage (
    usage_date         DATE PRIMARY KEY,
    request_count      INTEGER        NOT NULL DEFAULT 0,
    prompt_tokens      BIGINT         NOT NULL DEFAULT 0,
    completion_tokens  BIGINT         NOT NULL DEFAULT 0,
    total_tokens       BIGINT         NOT NULL DEFAULT 0,
    total_cost_usd     NUMERIC(14, 6) NOT NULL DEFAULT 0,
    updated_at         TIMESTAMP      NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_execution_logs (
    id                 UUID           PRIMARY KEY,
    usage_date         DATE           NOT NULL,
    tool_slug          VARCHAR(120)   NOT NULL,
    provider           VARCHAR(40)    NOT NULL,
    model              VARCHAR(120)   NOT NULL,
    status             VARCHAR(32)    NOT NULL,
    prompt_tokens      INTEGER        NOT NULL DEFAULT 0,
    completion_tokens  INTEGER        NOT NULL DEFAULT 0,
    total_tokens       INTEGER        NOT NULL DEFAULT 0,
    cost_usd           NUMERIC(14, 6) NOT NULL DEFAULT 0,
    latency_ms         INTEGER        NOT NULL DEFAULT 0,
    error_code         VARCHAR(64),
    created_at         TIMESTAMP      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_exec_logs_date_tool ON ai_execution_logs(usage_date, tool_slug);
