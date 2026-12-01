-- Idempotent seed for subscription_plans and site_settings
INSERT INTO subscription_plans (id, version, created_at, is_deleted, code, name, price_cents, currency, max_file_mb, max_pages, jobs_per_day, ads_enabled, premium_tools, batch_enabled, description, sort_order)
VALUES ('00000000-0000-0000-0000-000000000001', 0, CURRENT_TIMESTAMP, FALSE, 'FREE', 'Free', 0, 'USD', 15, 50, 10, TRUE, FALSE, FALSE, 'Everyday PDF tasks with fair daily limits.', 1),
       ('00000000-0000-0000-0000-000000000002', 0, CURRENT_TIMESTAMP, FALSE, 'PRO', 'Pro', 900, 'USD', 100, 500, 500, FALSE, TRUE, TRUE, 'Larger files, higher limits, no ads, premium tools.', 2),
       ('00000000-0000-0000-0000-000000000003', 0, CURRENT_TIMESTAMP, FALSE, 'BUSINESS', 'Business', 2900, 'USD', 250, 2000, 5000, FALSE, TRUE, TRUE, 'Highest limits and priority processing for teams.', 3)
ON CONFLICT (code) DO NOTHING;

INSERT INTO site_settings (id, version, created_at, is_deleted, setting_key, setting_value, description)
VALUES ('00000000-0000-0000-0000-0000000000a1', 0, CURRENT_TIMESTAMP, FALSE, 'ads.enabled', 'false', 'Show ad slots to visitors on plans with ads'),
       ('00000000-0000-0000-0000-0000000000a2', 0, CURRENT_TIMESTAMP, FALSE, 'ads.slot.header', '', 'Ad network snippet id for the header slot'),
       ('00000000-0000-0000-0000-0000000000a3', 0, CURRENT_TIMESTAMP, FALSE, 'ads.slot.sidebar', '', 'Ad network snippet id for the tool sidebar slot'),
       ('00000000-0000-0000-0000-0000000000a4', 0, CURRENT_TIMESTAMP, FALSE, 'site.announcement', '', 'Optional banner message shown on every page')
ON CONFLICT (setting_key) DO NOTHING;
