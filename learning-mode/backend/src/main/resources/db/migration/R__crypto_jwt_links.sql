INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT 'db20b66f-1ae7-874f-8122-d1461730c34f', 0, CURRENT_TIMESTAMP, t.id, g.id, 150
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwt-secret-generator' AND g.slug = 'crypto-key-secret-and-random-generators'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT 'a3535ca8-ea13-88ae-84c4-babb4401704b', 0, CURRENT_TIMESTAMP, t.id, g.id, 198
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwk-generator' AND g.slug = 'crypto-certificates-and-key-management'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT 'aa782a61-7b81-8042-8551-30351f3d522c', 0, CURRENT_TIMESTAMP, t.id, g.id, 199
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwk-viewer' AND g.slug = 'crypto-certificates-and-key-management'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT '6d8addcc-9917-8b6d-8f86-1574459fd9f5', 0, CURRENT_TIMESTAMP, t.id, g.id, 200
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwk-to-pem-converter' AND g.slug = 'crypto-certificates-and-key-management'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT 'd28eed08-1feb-80f4-87dc-4c8db6a31787', 0, CURRENT_TIMESTAMP, t.id, g.id, 201
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'pem-to-jwk-converter' AND g.slug = 'crypto-certificates-and-key-management'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT '53ad90cb-18af-8244-8fdd-de8b2f349949', 0, CURRENT_TIMESTAMP, t.id, g.id, 202
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwks-generator' AND g.slug = 'crypto-certificates-and-key-management'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT '4778e862-922e-8d60-8cf6-82a45a866024', 0, CURRENT_TIMESTAMP, t.id, g.id, 203
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwks-validator' AND g.slug = 'crypto-certificates-and-key-management'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT '37c76d26-0e0b-8ab4-85e9-92bda6cb20d7', 0, CURRENT_TIMESTAMP, t.id, g.id, 206
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwt-signature-validator' AND g.slug = 'crypto-jwt-and-token-security'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT '9befc810-2eef-88d5-82c2-7de0f2aa2632', 0, CURRENT_TIMESTAMP, t.id, g.id, 207
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwt-claims-validator' AND g.slug = 'crypto-jwt-and-token-security'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT 'a556d3c9-ee74-82ff-8f0e-1a42e28087c1', 0, CURRENT_TIMESTAMP, t.id, g.id, 208
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwt-expiration-validator' AND g.slug = 'crypto-jwt-and-token-security'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT 'd1e23ac9-2a14-8f95-8240-65eb2447c35a', 0, CURRENT_TIMESTAMP, t.id, g.id, 209
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwt-security-analyzer' AND g.slug = 'crypto-jwt-and-token-security'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT '83bac686-0705-8be8-8429-d1511613498a', 0, CURRENT_TIMESTAMP, t.id, g.id, 210
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwt-algorithm-validator' AND g.slug = 'crypto-jwt-and-token-security'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT 'dd6b3bb2-c8e9-82aa-84af-9250a4de8bf8', 0, CURRENT_TIMESTAMP, t.id, g.id, 211
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jws-generator' AND g.slug = 'crypto-jwt-and-token-security'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT 'c116dd45-8464-8cd3-8b18-a047c844e54c', 0, CURRENT_TIMESTAMP, t.id, g.id, 212
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jws-validator' AND g.slug = 'crypto-jwt-and-token-security'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT '45237050-385b-8daf-8139-356415b593fa', 0, CURRENT_TIMESTAMP, t.id, g.id, 213
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwe-encryption-decryption' AND g.slug = 'crypto-jwt-and-token-security'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);

INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT '87e2e512-8767-80c4-85dc-6e2c7c7b5544', 0, CURRENT_TIMESTAMP, t.id, g.id, 295
FROM tool_definitions t, tool_categories g
WHERE t.slug = 'jwt-security-best-practices' AND g.slug = 'crypto-learning-and-references'
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);
