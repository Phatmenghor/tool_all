# Category migration (catalog -> category, flat -> category / subcategory / group)

Migrations: `V56__category_hierarchy.sql` (schema, taxonomy, all 292 existing tools placed) and `V57__nginx_tools.sql` (Nginx groups and 115 tools). Both are portable SQL (PostgreSQL and the H2 test database) and idempotent in their inserts. Historic migrations were not edited.
Backup taken before V56 on the dev DB: `backups/pre_V56_categories_20261223_1707.sql` (git-ignored).

## Rules after the migration

- Three levels in `tool_categories` (`level` 0 category, 1 subcategory, 2 group; `parent_id`). Slugs are unique across the tree.
- Every category has subcategories. Every tool has a NOT NULL `subcategory_id` (and `category_id` = the subcategory's parent, `group_id` optional). Extra placements are `tool_category_links` (a tool is shown, never duplicated).
- Tool ids, codes, slugs, favorites and usage logs are unchanged. `tool_usage_logs.source` value `CATALOG` became `CATEGORY`.
- The 16 former categories kept their row id and code and became subcategories (or the new `developer-tools` top node); their old slugs are in `category_slug_redirects` (`POST /api/v1/public/categories/redirects`) so the website can 308 `/tools/<old>` -> `/categories/<new path>`.
- Admin: a tool cannot be created without a subcategory; a node with children, tools or links cannot be deleted (409 `CATEGORY_NOT_EMPTY`, move the tools first); a group can only sit under a subcategory.

## Old category -> new placement

| old slug | new path | tools |
|---|---|---|
| json-tools | developer-tools/json-tools (groups json-view-edit, json-transform, json-query-analyze, json-code-models, json-schema) | 103 |
| (json-tools, converters) | developer-tools/data-formats | 31 |
| (json-tools, encoders) | developer-tools/encoding | 8 |
| (json-tools, SQL) | developer-tools/sql-tools | 7 |
| (security crypto tools) | developer-tools/security-tools | 6 |
| (API/HTTP tools) | developer-tools/api-tools | 8 |
| developer-tools (leftovers) | developer-tools/other-dev-tools | 3 |
| (new, V57) | developer-tools/nginx-tools (7 groups) | 115 |
| pdf-tools | documents/pdf-tools | 22 |
| document-office-tools | documents/office-tools | 8 |
| text-tools | documents/text-tools | 12 |
| image-tools | images-design/image-tools | 16 |
| color-tools | images-design/color-tools | 5 |
| qr-barcode-tools | images-design/qr-barcode-tools | 6 |
| audio-tools | audio-video/audio-tools | 8 |
| video-tools | audio-video/video-tools | 10 |
| calculator-tools | calculators-converters/calculators | 10 |
| unit-conversion-tools | calculators-converters/unit-converters | 8 |
| date-time-tools | calculators-converters/date-time-tools | 6 (unix-timestamp-converter moved here) |
| file-archive-tools | files-data/archive-tools | 3 |
| data-csv-tools | files-data/csv-excel-tools | 7 |
| security-privacy-tools | files-data/security-privacy | 5 |

Totals: 292 existing tools (sum of the first 18 subcategory rows above) + 115 Nginx = 407. 6 top categories, 22 subcategories, 5 JSON groups + 7 Nginx groups.
Developer Tools holds 172 + the reused ones linked in; Documents 44; Images & Design 27; Audio & Video 18; Calculators & Converters 24; Files & Data 24 (public counts including linked tools).

## Links (a tool listed in a second node, 21 from V56 + 5 from V57)

- json-tools: json-to-yaml, yaml-to-json, json-to-sql, json-to-curl (primary: data-formats / sql-tools / api-tools)
- pdf-tools: json-to-pdf; text-tools: regex-tester; other-dev-tools: unix-timestamp-converter, text-diff-checker
- csv-excel-tools: csv-to-sql-inserts, json-to-excel, excel-to-json, json-to-csv, csv-to-json
- security-privacy: hash-generator, password-generator, ssh key generator, totp
- security-tools: aes, vault, entropy, file-hash tools
- V57 (Nginx): regex-tester -> testing-and-diagnostics; cron-expression-parser -> deployment-and-integration; text-diff-checker -> configuration; hash-generator and jwt-decoder -> security

## Old API/field renames

`/catalogs` -> `/categories`; `catalogSlug`/`catalogName`/`catalogIcon` -> `categorySlug`/`categoryName`/`categoryIcon` (+ `subcategory*`, `group*`); tool create body `catalogId` -> `subcategoryId`; usage source `CATALOG` -> `CATEGORY`. Resource files: `resources/catalog/*` -> `resources/category/*`, `seed-history/catalog` -> `seed-history/category`. Full contract: `docs/api/categories.md`.

## Validation done

On a pg_dump clone of the dev DB and on H2 (every test run): 0 tools without subcategory, 0 subcategory/category or group/subcategory parent mismatches, 0 categories without subcategories, subcategory counts as listed (tests `CategoryHierarchyApiTest`, `CategoryApiTest`).
