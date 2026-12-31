-- V15: Complete PDF Tools Platform Schema (PostgreSQL + H2 compatible)

-- 1. Clean up soft-deleted test junk categories/tools from earlier test runs
DELETE FROM tool_definitions WHERE is_deleted = TRUE AND category_id IN (
    SELECT id FROM tool_categories WHERE is_deleted = TRUE AND (code LIKE 'del_%' OR LOWER(name) LIKE 'zz test%')
);
DELETE FROM tool_categories WHERE is_deleted = TRUE AND (code LIKE 'del_%' OR LOWER(name) LIKE 'zz test%');

-- 2. Extend tool_categories with hierarchy (parent_id for 16 PDF groups under cat_pdf)
ALTER TABLE tool_categories ADD COLUMN parent_id UUID;
ALTER TABLE tool_categories ADD COLUMN level INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tool_categories ADD COLUMN image_url VARCHAR(500);
ALTER TABLE tool_categories ADD CONSTRAINT fk_tool_categories_parent FOREIGN KEY (parent_id) REFERENCES tool_categories (id);
CREATE INDEX idx_tool_categories_parent ON tool_categories (parent_id, sort_order);

-- 3. Extend tool_definitions with 2-axis lifecycle, group link, flags, media, engine_code, consolidation
ALTER TABLE tool_definitions ADD COLUMN group_id UUID;
ALTER TABLE tool_definitions ADD COLUMN enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE tool_definitions ADD COLUMN published BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tool_definitions ADD COLUMN archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tool_definitions ADD COLUMN new_flag BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tool_definitions ADD COLUMN popular_flag BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tool_definitions ADD COLUMN icon VARCHAR(60);
ALTER TABLE tool_definitions ADD COLUMN thumbnail_file_id UUID;
ALTER TABLE tool_definitions ADD COLUMN banner_file_id UUID;
ALTER TABLE tool_definitions ADD COLUMN engine_code VARCHAR(80);
ALTER TABLE tool_definitions ADD COLUMN merged_into_id UUID;

ALTER TABLE tool_definitions ADD CONSTRAINT fk_tool_group FOREIGN KEY (group_id) REFERENCES tool_categories (id);
ALTER TABLE tool_definitions ADD CONSTRAINT fk_tool_merged_into FOREIGN KEY (merged_into_id) REFERENCES tool_definitions (id);
CREATE INDEX idx_tool_group ON tool_definitions (group_id, sort_order);
CREATE INDEX idx_tool_visibility ON tool_definitions (enabled, published, archived);

-- Backfill existing rows cleanly
UPDATE tool_definitions SET enabled = active;
UPDATE tool_definitions SET published = TRUE WHERE active = TRUE AND status IN ('IMPLEMENTED', 'TESTED', 'READY');
UPDATE tool_definitions SET engine_code = slug WHERE status IN ('IMPLEMENTED', 'TESTED', 'READY', 'BLOCKED');

-- 4. Extend processing_jobs with progress and cancellation timestamp
ALTER TABLE processing_jobs ADD COLUMN progress INTEGER NOT NULL DEFAULT 0;
ALTER TABLE processing_jobs ADD COLUMN cancelled_at TIMESTAMP;

-- 5. Translations
CREATE TABLE category_translations (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    category_id UUID NOT NULL,
    locale VARCHAR(10) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(1000),
    seo_title VARCHAR(255),
    seo_description VARCHAR(400),
    intro_content VARCHAR(4000),
    needs_review BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uk_cat_trans_locale UNIQUE (category_id, locale),
    CONSTRAINT fk_cat_trans_cat FOREIGN KEY (category_id) REFERENCES tool_categories (id)
);

CREATE TABLE tool_translations (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    locale VARCHAR(10) NOT NULL,
    name VARCHAR(160) NOT NULL,
    short_description VARCHAR(500),
    description VARCHAR(2000),
    seo_title VARCHAR(255),
    seo_description VARCHAR(400),
    keywords VARCHAR(500),
    needs_review BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uk_tool_trans_locale UNIQUE (tool_id, locale),
    CONSTRAINT fk_tool_trans_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);

-- 6. Upload & Processing Config
CREATE TABLE tool_upload_config (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    accept_extensions VARCHAR(255) NOT NULL DEFAULT '.pdf',
    accept_mimes VARCHAR(500),
    max_file_mb INTEGER NOT NULL DEFAULT 50,
    min_files INTEGER NOT NULL DEFAULT 1,
    max_files INTEGER NOT NULL DEFAULT 1,
    max_pages INTEGER NOT NULL DEFAULT 300,
    allow_multiple BOOLEAN NOT NULL DEFAULT FALSE,
    dropzone_label VARCHAR(200),
    helper_text VARCHAR(400),
    CONSTRAINT uk_tool_upload_cfg UNIQUE (tool_id),
    CONSTRAINT fk_tool_upload_cfg_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);

CREATE TABLE tool_processing_config (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    engine_code VARCHAR(80) NOT NULL,
    method VARCHAR(40) NOT NULL DEFAULT 'POST',
    input_formats VARCHAR(200) NOT NULL DEFAULT 'pdf',
    output_format VARCHAR(80) NOT NULL DEFAULT 'pdf',
    output_mime VARCHAR(120) DEFAULT 'application/pdf',
    output_extension VARCHAR(20) DEFAULT '.pdf',
    output_naming VARCHAR(120) DEFAULT '{name}_result{ext}',
    timeout_seconds INTEGER NOT NULL DEFAULT 60,
    max_retries INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT uk_tool_proc_cfg UNIQUE (tool_id),
    CONSTRAINT fk_tool_proc_cfg_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);

CREATE TABLE tool_formats (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    direction VARCHAR(10) NOT NULL,
    extension VARCHAR(20) NOT NULL,
    mime_type VARCHAR(120) NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT uk_tool_format UNIQUE (tool_id, direction, extension),
    CONSTRAINT fk_tool_format_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);

-- 7. Dynamic Tool Options & Choices
CREATE TABLE tool_options (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    option_key VARCHAR(80) NOT NULL,
    field_type VARCHAR(30) NOT NULL,
    required BOOLEAN NOT NULL DEFAULT FALSE,
    default_value VARCHAR(500),
    min_value DOUBLE PRECISION,
    max_value DOUBLE PRECISION,
    visible_when VARCHAR(300),
    sort_order INTEGER NOT NULL DEFAULT 0,
    label_en VARCHAR(160) NOT NULL,
    label_kh VARCHAR(160),
    help_en VARCHAR(400),
    help_kh VARCHAR(400),
    CONSTRAINT uk_tool_option_key UNIQUE (tool_id, option_key),
    CONSTRAINT fk_tool_option_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);

CREATE TABLE tool_option_choices (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    option_id UUID NOT NULL,
    choice_value VARCHAR(120) NOT NULL,
    label_en VARCHAR(160) NOT NULL,
    label_kh VARCHAR(160),
    sort_order INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT uk_tool_opt_choice UNIQUE (option_id, choice_value),
    CONSTRAINT fk_tool_opt_choice_opt FOREIGN KEY (option_id) REFERENCES tool_options (id)
);

-- 8. Content Sections, Steps, Limitations, FAQs, Related Tools, Daily Stats
CREATE TABLE tool_content_sections (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    section_key VARCHAR(80) NOT NULL,
    section_type VARCHAR(40) NOT NULL DEFAULT 'HTML',
    title_en VARCHAR(200),
    title_kh VARCHAR(200),
    subtitle_en VARCHAR(400),
    subtitle_kh VARCHAR(400),
    body_html_en TEXT,
    body_html_kh TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    visible BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uk_tool_section_key UNIQUE (tool_id, section_key),
    CONSTRAINT fk_tool_section_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);

CREATE TABLE tool_steps (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    step_number INTEGER NOT NULL,
    title_en VARCHAR(200) NOT NULL,
    title_kh VARCHAR(200),
    description_en VARCHAR(1000) NOT NULL,
    description_kh VARCHAR(1000),
    icon VARCHAR(60),
    image_file_id UUID,
    sort_order INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT fk_tool_step_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);
CREATE INDEX idx_tool_steps_tool ON tool_steps (tool_id, sort_order);

CREATE TABLE tool_limitations (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    text_en VARCHAR(1000) NOT NULL,
    text_kh VARCHAR(1000),
    sort_order INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_tool_limitation_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);

CREATE TABLE tool_faqs (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    question_en VARCHAR(300) NOT NULL,
    question_kh VARCHAR(300),
    answer_html_en TEXT NOT NULL,
    answer_html_kh TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_tool_faq_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);
CREATE INDEX idx_tool_faqs_tool ON tool_faqs (tool_id, sort_order);

CREATE TABLE tool_related (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    related_tool_id UUID NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT uk_tool_related UNIQUE (tool_id, related_tool_id),
    CONSTRAINT fk_tool_rel_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id),
    CONSTRAINT fk_tool_rel_target FOREIGN KEY (related_tool_id) REFERENCES tool_definitions (id)
);

CREATE TABLE tool_stats_daily (
    id UUID NOT NULL PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP,
    created_by VARCHAR(255), updated_by VARCHAR(255), is_deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_at TIMESTAMP, deleted_by VARCHAR(255),
    tool_id UUID NOT NULL,
    stat_day DATE NOT NULL,
    runs BIGINT NOT NULL DEFAULT 0,
    failures BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_tool_stats_day UNIQUE (tool_id, stat_day),
    CONSTRAINT fk_tool_stats_tool FOREIGN KEY (tool_id) REFERENCES tool_definitions (id)
);
