-- The platform is 100% free: remove subscriptions, plans, tiers and the premium flag. V1-V28 are unchanged.
-- Plain DDL that works on PostgreSQL and H2. The user index goes first (H2 refuses to drop an indexed column). billing_transactions was dropped in V12.
DROP TABLE IF EXISTS subscriptions;
DROP TABLE IF EXISTS subscription_plans;
DROP INDEX IF EXISTS idx_users_plan;
ALTER TABLE users DROP COLUMN IF EXISTS plan;
ALTER TABLE tool_definitions DROP COLUMN IF EXISTS tier;
ALTER TABLE tool_definitions DROP COLUMN IF EXISTS premium;
