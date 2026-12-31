-- Anonymous short links for the URL tools. Deliberately no IP address, user agent, referrer or
-- any other visitor data: only the link itself, a hashed manage token and click counters.
CREATE TABLE short_links (
    id UUID NOT NULL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP,
    created_by VARCHAR(255),
    updated_by VARCHAR(255),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP,
    deleted_by VARCHAR(255),
    code VARCHAR(32) NOT NULL,
    target_url VARCHAR(2048) NOT NULL,
    password_hash VARCHAR(100),
    expires_at TIMESTAMP,
    click_count BIGINT NOT NULL DEFAULT 0,
    manage_token_hash VARCHAR(64) NOT NULL,
    CONSTRAINT uk_short_links_code UNIQUE (code)
);

CREATE INDEX idx_short_links_expires ON short_links (expires_at);
CREATE INDEX idx_short_links_created ON short_links (created_at);

CREATE TABLE short_link_clicks_daily (
    code VARCHAR(32) NOT NULL,
    click_date DATE NOT NULL,
    click_count BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (code, click_date)
);
