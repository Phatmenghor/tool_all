-- Fine-grained permissions are gone: a role just says whether it can use the admin console.
ALTER TABLE roles ADD COLUMN admin_access BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE roles SET admin_access = TRUE WHERE id IN (SELECT role_id FROM role_permissions WHERE permission = 'ADMIN_ACCESS');
DROP TABLE role_permissions;
