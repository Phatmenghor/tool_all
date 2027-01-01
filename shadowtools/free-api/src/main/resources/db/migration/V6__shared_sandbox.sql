-- The sandbox used by E-commerce and Movie calls that send no key. Its digest is not a hash, so no key opens it.
-- A fixed high id, so personal keys keep counting from 1.
insert into boxes (id, owner_id, digest, suffix, label, description, state, created_at, expires)
values (9000000000, 'shared-default', 'shared-default-no-key', 'shared', 'Shared default', 'Used when a call sends no API key', 'ACTIVE', 0, 4102444800000);
