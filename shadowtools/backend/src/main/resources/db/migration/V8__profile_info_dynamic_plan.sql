-- Richer profile information.
ALTER TABLE users ADD COLUMN phone_number VARCHAR(30);
ALTER TABLE users ADD COLUMN location VARCHAR(120);
ALTER TABLE users ADD COLUMN website VARCHAR(255);
ALTER TABLE users ADD COLUMN job_title VARCHAR(120);
ALTER TABLE users ADD COLUMN birth_date DATE;

-- users.plan is now a plain plan code validated against subscription_plans (no hard-coded enum); the daily file counter is gone.
ALTER TABLE users ALTER COLUMN plan DROP DEFAULT;
ALTER TABLE users ALTER COLUMN plan TYPE VARCHAR(20);
ALTER TABLE subscription_plans DROP COLUMN jobs_per_day;
