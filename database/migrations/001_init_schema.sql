-- ShadowTools schema (portable SQL: PostgreSQL for dev/prod, H2 in PostgreSQL mode for tests).
-- Every table carries the E_MENU BaseUUIDEntity columns.

CREATE TABLE users (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    email VARCHAR(255) NOT NULL, display_name VARCHAR(120) NOT NULL, password VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL, plan VARCHAR(20) NOT NULL DEFAULT 'FREE', status VARCHAR(20) NOT NULL,
    avatar_url VARCHAR(1000), last_login_at TIMESTAMP,
    CONSTRAINT uk_users_email UNIQUE (email)
);
CREATE INDEX idx_users_role ON users (role);
CREATE INDEX idx_users_plan ON users (plan);

CREATE TABLE tool_categories (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    code VARCHAR(40) NOT NULL, name VARCHAR(120) NOT NULL, slug VARCHAR(80) NOT NULL, icon VARCHAR(40), description VARCHAR(1000),
    sort_order INTEGER NOT NULL, status VARCHAR(20) NOT NULL, seo_title VARCHAR(255), seo_description VARCHAR(400), intro_content VARCHAR(4000),
    planned_tools INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT uk_tool_categories_code UNIQUE (code), CONSTRAINT uk_tool_categories_slug UNIQUE (slug)
);

CREATE TABLE tool_definitions (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    code VARCHAR(40) NOT NULL, category_id UUID NOT NULL, name VARCHAR(160) NOT NULL, slug VARCHAR(100) NOT NULL,
    short_description VARCHAR(500), strategy VARCHAR(30) NOT NULL, engine VARCHAR(200), tier VARCHAR(20) NOT NULL,
    premium BOOLEAN NOT NULL DEFAULT FALSE, status VARCHAR(20) NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE, featured BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL, version_label VARCHAR(20) NOT NULL DEFAULT '1.0.0', limitations VARCHAR(1000),
    seo_title VARCHAR(255), seo_description VARCHAR(400), keywords VARCHAR(500),
    definition_json TEXT, related_slugs VARCHAR(400), use_count BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_tool_code UNIQUE (code), CONSTRAINT uk_tool_cat_slug UNIQUE (category_id, slug),
    CONSTRAINT fk_tool_category FOREIGN KEY (category_id) REFERENCES tool_categories (id)
);
CREATE INDEX idx_tool_status ON tool_definitions (status, active);

CREATE TABLE processing_jobs (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_slug VARCHAR(100) NOT NULL, user_id UUID, subject_key VARCHAR(80) NOT NULL, status VARCHAR(20) NOT NULL,
    input_files INTEGER NOT NULL DEFAULT 0, input_bytes BIGINT NOT NULL DEFAULT 0, output_bytes BIGINT,
    result_filename VARCHAR(200), result_mime VARCHAR(100), storage_name VARCHAR(80), token_hash VARCHAR(64),
    error_code VARCHAR(60), error_message VARCHAR(500), meta_json VARCHAR(2000), duration_ms BIGINT,
    completed_at TIMESTAMP, expires_at TIMESTAMP
);
CREATE INDEX idx_jobs_status_expiry ON processing_jobs (status, expires_at);
CREATE INDEX idx_jobs_user ON processing_jobs (user_id, created_at);
CREATE INDEX idx_jobs_tool ON processing_jobs (tool_slug, created_at);

CREATE TABLE usage_records (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    subject_key VARCHAR(80) NOT NULL, usage_day DATE NOT NULL, jobs_count INTEGER NOT NULL DEFAULT 0, bytes_in BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_usage_subject_day UNIQUE (subject_key, usage_day)
);

CREATE TABLE subscription_plans (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    code VARCHAR(20) NOT NULL, name VARCHAR(80) NOT NULL, price_cents INTEGER NOT NULL, currency VARCHAR(3) NOT NULL,
    max_file_mb INTEGER NOT NULL, max_pages INTEGER NOT NULL, jobs_per_day INTEGER NOT NULL, ads_enabled BOOLEAN NOT NULL,
    premium_tools BOOLEAN NOT NULL, batch_enabled BOOLEAN NOT NULL, description VARCHAR(500), sort_order INTEGER NOT NULL,
    CONSTRAINT uk_plan_code UNIQUE (code)
);

CREATE TABLE subscriptions (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    user_id UUID NOT NULL, plan_code VARCHAR(20) NOT NULL, status VARCHAR(20) NOT NULL, provider VARCHAR(30) NOT NULL,
    provider_ref VARCHAR(120), period_start TIMESTAMP, period_end TIMESTAMP, cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_subscriptions_user ON subscriptions (user_id, status);

CREATE TABLE billing_transactions (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    user_id UUID NOT NULL, subscription_id UUID, amount_cents INTEGER NOT NULL, currency VARCHAR(3) NOT NULL, status VARCHAR(20) NOT NULL,
    provider VARCHAR(30) NOT NULL, provider_ref VARCHAR(120), description VARCHAR(255)
);
CREATE INDEX idx_billing_user ON billing_transactions (user_id, created_at);

CREATE TABLE favorite_tools (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    user_id UUID NOT NULL, tool_id UUID NOT NULL,
    CONSTRAINT uk_fav_user_tool UNIQUE (user_id, tool_id), CONSTRAINT fk_fav_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);

CREATE TABLE blog_posts (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    slug VARCHAR(160) NOT NULL, title VARCHAR(255) NOT NULL, summary VARCHAR(500), body TEXT NOT NULL, status VARCHAR(20) NOT NULL,
    published_at TIMESTAMP, seo_title VARCHAR(255), seo_description VARCHAR(400), related_tool_slugs VARCHAR(400),
    CONSTRAINT uk_blog_slug UNIQUE (slug)
);

CREATE TABLE site_settings (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    setting_key VARCHAR(100) NOT NULL, setting_value VARCHAR(2000), description VARCHAR(255),
    CONSTRAINT uk_setting_key UNIQUE (setting_key)
);

CREATE TABLE audit_logs (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    actor_email VARCHAR(255) NOT NULL, action VARCHAR(40) NOT NULL, entity_type VARCHAR(60) NOT NULL, entity_id VARCHAR(64), details VARCHAR(2000)
);
CREATE INDEX idx_audit_actor ON audit_logs (actor_email);
CREATE INDEX idx_audit_created ON audit_logs (created_at);
