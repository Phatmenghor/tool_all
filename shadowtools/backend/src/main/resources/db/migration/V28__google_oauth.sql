-- Continue with Google: link a Google account to a user and let one account use Google AND email/password. V1-V27 are unchanged.
-- Plain ALTERs and a standard UNIQUE constraint (several NULL google_sub values are allowed): works on PostgreSQL and H2.
ALTER TABLE users ADD COLUMN google_sub VARCHAR(255);
ALTER TABLE users ADD COLUMN auth_provider VARCHAR(20) NOT NULL DEFAULT 'LOCAL';
ALTER TABLE users ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN has_password BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD CONSTRAINT uk_users_google_sub UNIQUE (google_sub);
