-- Dynamic roles: roles and their permissions live in the database (no hard-coded enum).
ALTER TABLE users ALTER COLUMN role TYPE VARCHAR(50);

CREATE TABLE roles (
    id UUID NOT NULL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP,
    created_by VARCHAR(255),
    updated_by VARCHAR(255),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP,
    deleted_by VARCHAR(255),
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(500),
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uk_roles_code UNIQUE (code)
);

CREATE TABLE role_permissions (
    role_id UUID NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
    permission VARCHAR(60) NOT NULL,
    PRIMARY KEY (role_id, permission)
);

-- Default roles (system roles cannot be deleted; USER is the role given on self-registration).
INSERT INTO roles (id, created_at, code, name, description, is_system, is_default) VALUES
 (gen_random_uuid(), now(), 'ADMIN',  'Admin',  'Full access to all dashboard modules, users, roles, and settings.', TRUE, FALSE),
 (gen_random_uuid(), now(), 'EDITOR', 'Editor', 'Can manage tool catalog, categories, processing jobs, and blog content.', TRUE, FALSE),
 (gen_random_uuid(), now(), 'USER',   'User',   'Standard account with access to public tools, history, and saved favorites.', TRUE, TRUE);

INSERT INTO role_permissions (role_id, permission)
SELECT r.id, p.permission FROM roles r CROSS JOIN (VALUES
 ('ADMIN_ACCESS'),('CONTENT_MANAGE'),('USERS_MANAGE'),('ROLES_MANAGE'),('PLANS_MANAGE'),('SETTINGS_MANAGE'),('AUDIT_VIEW')) AS p(permission)
WHERE r.code = 'ADMIN';

INSERT INTO role_permissions (role_id, permission)
SELECT r.id, p.permission FROM roles r CROSS JOIN (VALUES ('ADMIN_ACCESS'),('CONTENT_MANAGE')) AS p(permission)
WHERE r.code = 'EDITOR';
