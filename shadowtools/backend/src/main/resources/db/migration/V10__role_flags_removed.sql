-- Roles are plain labels: customers use the USER role, every other role is a staff role.
ALTER TABLE roles DROP COLUMN is_default;
ALTER TABLE roles DROP COLUMN admin_access;
