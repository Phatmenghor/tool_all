# Database Engineering Review — ShadowTools Backend

**Scope reviewed:** All 79 Flyway migrations (`V1`–`V78` + `R__crypto_jwt_links.sql`), all 16 JPA entities + `BaseUUIDEntity`, all 18 repositories (`JpaRepository` + `JdbcTemplate`), JPA specifications/mappers/services consuming them, `application*.yaml`, and `category/client-manifest.json`. Read-only audit; no files were modified and no `.env` files were read.

---

## Findings (21)

### 1. Duplicate Tool Names & True Duplicate Tool in Same Group
- **Severity:** Critical (`SSH Key Pair Generator`) / High (`Basic Authentication Generator`, `HTTP Redirect Checker`)
- **Location:**
  - [V51__catalog_data.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V51__catalog_data.sql#L317) (`sec_004`, `ssh-keypair-generator`) vs [V63__crypto_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V63__crypto_tools.sql#L2747) & [V63__crypto_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V63__crypto_tools.sql#L4638) (`crypto_161`, `ssh-key-pair-generator`)
  - [V57__nginx_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V57__nginx_tools.sql#L154) (`ngx_043`, `nginx-basic-authentication-generator`) vs [V69__api_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V69__api_tools.sql#L1703) (`api_090`, `basic-authentication-generator`)
  - [V57__nginx_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V57__nginx_tools.sql#L271) (`ngx_082`, `nginx-http-redirect-checker`) vs [V69__api_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V69__api_tools.sql#L1063) (`api_050`, `http-redirect-checker`)
- **Failure Scenario:**
  - **`SSH Key Pair Generator` (true duplicate):** `V51` seeds `ssh-keypair-generator` (`sec_004`), `V56` places it in `developer-tools/security-tools` and links it to `security-privacy`, then `V63:2747` seeds a *second* `READY` tool `ssh-key-pair-generator` (`crypto_161`) with the exact same name in `crypto-key-secret-and-random-generators`, and `V63:4638` moves `ssh-keypair-generator` into that **same group**. Users see two identical "SSH Key Pair Generator" cards side-by-side, splitting usage logs, favorites, SEO equity, and feedback.
  - **`Basic Authentication Generator` & `HTTP Redirect Checker` (name collision across families):** Both pairs are functionally distinct (Nginx config/diagnostics vs HTTP Basic header / URL redirect analyzer), and `V58` marks the Nginx ones `READY`, so both pairs appear with identical names (and identical EN `tool_translations.name`) in search results, admin pickers, and reports because `V57` omitted `"Nginx"` from the display names.
  - No other duplicate English `tool_definitions.name` values were found across the 6,019 parsed tool inserts.
- **Fix:**
  - For `SSH Key Pair Generator`: consolidate onto one canonical slug in a new migration (re-point `tool_usage_logs`, `favorite_tools`, `tool_category_links`, and soft-delete or merge via `merged_into_id`, plus add a frontend redirect from the retired slug).
  - For the Nginx pair: add a migration updating `tool_definitions.name` and EN/KH `tool_translations.name` on `nginx-basic-authentication-generator` → `"Nginx Basic Authentication Generator"` and `nginx-http-redirect-checker` → `"Nginx HTTP Redirect Checker"`.
  - Consider adding a partial unique index `CREATE UNIQUE INDEX uk_tool_name_active ON tool_definitions (LOWER(name)) WHERE is_deleted = FALSE;` (or per-subcategory uniqueness) after deduplicating.

### 2. Uncached Full-Catalog Load (`6,019+` Entities + Multi-MB `definition_json`) on Every Category/Search Request
- **Severity:** Critical
- **Location:** [CategoryTree.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/component/CategoryTree.java#L40-L67), [ToolDefinitionRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/repository/ToolDefinitionRepository.java#L60-L63), [CategoryServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/CategoryServiceImpl.java#L116-L185), [CategoryServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/CategoryServiceImpl.java#L320), [CategoryServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/CategoryServiceImpl.java#L451-L462)
- **Failure Scenario:** Every uncached request to `getTree()`, `listCategories()`, `getNode()`, `searchTools()`, `getTool()` (cache miss), `searchNodeTools()`, `getAdminTree()`, and `getSitemapEntries()` calls `categoryTree.load()`, which invokes `toolRepository.findAllActive()` — fetching **all 6,019+ `ToolDefinition` rows in full**, including their multi-KB `definition_json` `TEXT` columns (tens of MB per call) with a 4-way `@EntityGraph` join (`category`, `subcategory`, `group`, `presetOf`). `getSitemapEntries()` calls `findAllActive()` **twice** in the same request (lines 451 and 462). Under moderate traffic this saturates DB I/O, network bandwidth, and JVM heap (OOM).
- **Fix:** Replace `findAllActive()` inside `CategoryTree.load()` with a lightweight DTO/interface projection selecting only `(id, category.id, subcategory.id, group.id, status, active, enabled, published, archived, strategy, engineCode, presetOf.id, presetOf.strategy, presetOf.engineCode)` — omitting `definition_json` and all text columns — and cache the built `CategoryTree.Snapshot` (evicted on category/tool mutations). Reuse a lightweight projection for `getSitemapEntries()` too.

### 3. PostgreSQL Transaction Abort (`25P02`) on Concurrent First Daily Short-Link Click
- **Severity:** Critical
- **Location:** [ShortLinkClickRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/shortlink/repository/ShortLinkClickRepository.java#L20-L30), called by [ShortLinkService.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/shortlink/service/ShortLinkService.java#L206-L229)
- **Failure Scenario:** `ShortLinkService.resolve()` is `@Transactional`. When two visitors click the same short link simultaneously on a new UTC day, both run `UPDATE` (0 rows) and both attempt `INSERT INTO short_link_clicks_daily`. The losing thread hits PK violation `23505`. In PostgreSQL, **any failed statement marks the entire transaction aborted (`25P02`)**; catching `DuplicateKeyException` in Java and running the fallback `UPDATE` without a savepoint immediately throws `PSQLException: current transaction is aborted`, returning HTTP 500 instead of redirecting. (H2 tests hide this because H2 does not abort transactions on `23505`.)
- **Fix:** Use PostgreSQL atomic upsert (`INSERT INTO short_link_clicks_daily (code, click_date, click_count) VALUES (?, ?, 1) ON CONFLICT (code, click_date) DO UPDATE SET click_count = short_link_clicks_daily.click_count + 1`, or `MERGE` if H2 compatibility is required), or isolate the increment in `REQUIRES_NEW` / a JDBC savepoint.

### 4. Implicit INNER JOIN on `group.sortOrder` Silently Drops Ungrouped Tools (`group_id IS NULL`)
- **Severity:** High
- **Location:** [CategoryServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/CategoryServiceImpl.java#L266), [CategoryServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/CategoryServiceImpl.java#L692), [ToolDefinition.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/models/ToolDefinition.java#L46-L48)
- **Failure Scenario:** `nodePageable()` and `searchNodeTools()` pass `Sort.by("subcategory.sortOrder", "group.sortOrder", "sortOrder", "name")` to `toolRepository.findAll(spec, pageable)`. In Spring Data JPA / Hibernate, resolving a sort property across a nullable `@ManyToOne` association (`group`) generates an **`INNER JOIN tool_categories g ON t.group_id = g.id`**. Every tool with `group_id IS NULL` (PDF, Office, Text, Image, Audio, Video, Calculators, Unit Converters, Date & Time, Archives, CSV/Excel, Security & Privacy, QR & Barcode, Free APIs) is silently excluded from default-sorted node pages and admin node tool listings.
- **Fix:** Add an explicit `LEFT JOIN` to `group` in the `Specification` (or a custom repository query with `LEFT JOIN t.group g ORDER BY ... COALESCE(g.sortOrder, 0)`) so ungrouped rows are preserved.

### 5. `tool_definitions.status` Column Too Short (`VARCHAR(20)`) for `ToolStatus.CONFIGURATION_INCOMPLETE` (24 chars)
- **Severity:** High
- **Location:** [V1__init_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V1__init_schema.sql#L29) vs [ToolDefinition.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/models/ToolDefinition.java#L70) and [ToolStatus.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/enums/ToolStatus.java#L7)
- **Failure Scenario:** `V1` creates `tool_definitions.status VARCHAR(20) NOT NULL` and no migration ever widens it, while `ToolDefinition.java` declares `length = 30`. Setting any tool to `ToolStatus.CONFIGURATION_INCOMPLETE` (24 chars) throws PostgreSQL `22001: value too long for type character varying(20)`.
- **Fix:** Add a Flyway migration: `ALTER TABLE tool_definitions ALTER COLUMN status TYPE VARCHAR(30);`.

### 6. Case-Sensitive `uk_users_email` / `uk_roles_code` vs `LOWER(...)` Queries (Seq Scan + Duplicate Email 500)
- **Severity:** High
- **Location:** [V1__init_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V1__init_schema.sql#L10), [V4__dynamic_roles.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V4__dynamic_roles.sql#L18), [UserRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/auth/repository/UserRepository.java#L21-L23), [AuthServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/auth/service/impl/AuthServiceImpl.java#L157-L173), [UserServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/auth/service/impl/UserServiceImpl.java#L62-L70)
- **Failure Scenario:** Every login, registration, and OAuth lookup queries `LOWER(email) = LOWER(?)`, which cannot use the case-sensitive B-tree index `uk_users_email (email)` in PostgreSQL, causing a full sequential scan of `users`. Additionally, neither `AuthServiceImpl.register()` nor `UserServiceImpl.createUser()` lowercases `email` before insert; two concurrent requests with `User@x.com` and `user@x.com` bypass `uk_users_email`, inserting duplicate rows that permanently break login with `IncorrectResultSizeDataAccessException`.
- **Fix:** Normalize `email` to lowercase in `@PrePersist`/`@PreUpdate` (and in a data-cleanup migration), and add a functional unique index `CREATE UNIQUE INDEX uk_users_email_lower ON users (LOWER(email));` (and `LOWER(code)` on `roles`).

### 7. Soft-Deleted Rows Break Unique Constraints on `roles`, `tool_category_links`, and `tool_content_sections`
- **Severity:** High
- **Location:**
  - [Role.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/auth/models/Role.java#L21) & [RoleServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/auth/service/impl/RoleServiceImpl.java#L89-L91)
  - [V56__category_hierarchy.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V56__category_hierarchy.sql#L26) & [CategoryEditor.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/component/CategoryEditor.java#L310-L326)
  - [V15__pdf_platform_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V15__pdf_platform_schema.sql#L169) & [ToolContentServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/ToolContentServiceImpl.java#L105-L128)
- **Failure Scenario:**
  - **`roles`:** `RoleServiceImpl.delete()` calls `role.setCode(role.getCode() + "_DELETED_" + System.currentTimeMillis())` to free the code, but `Role.code` is annotated `updatable = false`, so Hibernate **never updates `code` in SQL** (leaving the code permanently blocked; even without `updatable = false`, appending 22 chars overflows `VARCHAR(50)` for any code > 28 chars).
  - **`tool_category_links`:** `unlink()` soft-deletes rows, but `link()` only checks `findByToolIdAndCategoryIdAndIsDeletedFalse()`. Re-linking a previously unlinked `(tool_id, category_id)` fails with a `uk_tool_category_link` constraint violation.
  - **`tool_content_sections`:** `deleteSection()` soft-deletes, but `saveSection()` checks `findByToolIdAndSectionKeyAndIsDeletedFalse()`. Re-creating a deleted section key via `saveSection()` crashes on `uk_tool_section_key` (unlike `syncSections()`, which already works around this).
- **Fix:** Replace full-table unique constraints on soft-deletable tables with PostgreSQL partial unique indexes (`WHERE is_deleted = FALSE`), or restore existing soft-deleted rows in `link()` and `saveSection()` and fix `Role.code` release logic (hash/truncate to `<= 50` chars and drop `updatable = false` if keeping rename-on-delete).

### 8. Khmer Locale Loads All `6,019+` `tool_translations` Rows With No Index on `locale`
- **Severity:** High
- **Location:** [CategoryServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/CategoryServiceImpl.java#L782-L792), [ToolTranslationRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/repository/ToolTranslationRepository.java#L14), [CategoryTranslationRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/repository/CategoryTranslationRepository.java#L14), [V15__pdf_platform_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V15__pdf_platform_schema.sql#L55-L71)
- **Failure Scenario:** `uk_tool_trans_locale (tool_id, locale)` and `uk_cat_trans_locale (category_id, locale)` have `tool_id`/`category_id` as the leading column, so `findByLocale("kh")` performs a full sequential scan of 12,050+ `tool_translations` rows and hydrates **all 6,019+ Khmer entities into JVM heap** on every single Khmer request to `getNode()`, `searchTools()`, `getTool()` (miss), `getPopular()` (miss), and `getRecent()` (miss) — even when rendering a single tool or 8 popular tools.
- **Fix:** Add `findByToolIdInAndLocale(Collection<UUID> toolIds, String locale)` and `findByCategoryIdInAndLocale(Collection<UUID> categoryIds, String locale)` so each query fetches translations only for the page's tool/category IDs (using the existing `(tool_id, locale)` index), and add an index on `(locale)` if bulk locale loads remain needed.

### 9. Missing `@EntityGraph` on `ToolDefinitionRepository.findAll(Specification, Pageable)` & Incomplete Graph on `FavoriteToolRepository`
- **Severity:** High
- **Location:** [ToolDefinitionRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/repository/ToolDefinitionRepository.java#L21-L22), [CategoryServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/CategoryServiceImpl.java#L198-L227), [CategoryServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/CategoryServiceImpl.java#L325), [FavoriteToolRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/repository/FavoriteToolRepository.java#L14-L15), [FavoriteServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/FavoriteServiceImpl.java#L32-L36)
- **Failure Scenario:** `CategoryMapper.toSummary()` accesses LAZY `category`, `subcategory`, `group`, and `presetOf` (via `ToolUsability`). Unlike `ToolUsageLogRepository`, `ToolDefinitionRepository` does not override `findAll(Specification, Pageable)` with `@EntityGraph`, triggering extra batched lazy-load queries (`default_batch_fetch_size: 25`) across all three `findAll` calls inside `getNode()` as well as `searchTools()` and `searchNodeTools()`. Similarly, `FavoriteToolRepository.findByUserIdOrderByCreatedAtDesc` only fetches `{"tool", "tool.category"}`, leaving `tool.subcategory`, `tool.group`, and `tool.presetOf` to lazy-load (and returns favorites pointing to soft-deleted/disabled tools).
- **Fix:** Override `findAll(Specification<ToolDefinition>, Pageable)` on `ToolDefinitionRepository` with `@EntityGraph(attributePaths = {"category", "subcategory", "group", "presetOf"})`; expand `FavoriteToolRepository`'s `@EntityGraph` to include `tool.subcategory`, `tool.group`, `tool.presetOf` and filter `f.isDeleted = false AND f.tool.isDeleted = false`.

### 10. Unsafe Destructive Migrations (`V20`, `V25`, `V26`, `V45`) Violate FK Order on `tool_option_choices` & Child Tables
- **Severity:** High
- **Location:** [V20__pdf_platform_only_and_15_categories.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V20__pdf_platform_only_and_15_categories.sql#L34-L38), [V25__disable_ai_pdf_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V25__disable_ai_pdf_tools.sql#L3), [V26__keep_only_working_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V26__keep_only_working_tools.sql#L5), [V45__curate_flagship_catalog.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V45__curate_flagship_catalog.sql#L1044), [V15__pdf_platform_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V15__pdf_platform_schema.sql#L152)
- **Failure Scenario:** `tool_option_choices.option_id` references `tool_options(id)` without `ON DELETE CASCADE`. `V25`, `V26`, and `V45` execute `DELETE FROM tool_options` **without deleting `tool_option_choices` first** (unlike `V27:79`, which did). Likewise `V20:34` deletes from `tool_definitions` without clearing `merged_into_id`/`preset_of_id` or deleting from 9 V15 child tables. On any database that had populated `tool_options`/`tool_option_choices` prior to those versions, Flyway migration crashes with FK violation `23503`. (These older migrations are already applied in existing DBs, so do not edit them in place if checksums are active; guard future cleanup migrations and drop dead V15 tables cleanly.)
- **Fix:** Do not mutate already-applied versioned migrations on live environments; instead, add a forward migration that drops the dead V15 tables in leaf-to-root order, and enforce a migration review rule requiring explicit child-table cleanup or `ON DELETE CASCADE`.

### 11. Unbounded Hibernate Persistence Context & O(N²) Offset Pagination in `ToolUsageLogServiceImpl`
- **Severity:** High
- **Location:** [ToolUsageLogServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/usage/service/impl/ToolUsageLogServiceImpl.java#L155-L177), [ToolUsageLogServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/usage/service/impl/ToolUsageLogServiceImpl.java#L180-L217)
- **Failure Scenario:**
  - `deleteAll()` loops `findAll(spec, PageRequest.of(0, 500))` (with `@EntityGraph({"tool", "tool.category", "user"})`) inside a single `@Transactional` method and never calls `EntityManager.clear()`, accumulating every deleted `ToolUsageLog` + joined entities in Hibernate's first-level cache and holding row locks until the entire table finishes (OOM + lock contention).
  - `exportCsv()` loops up to 50,000 rows (`pageNo = 0..49`, chunk 1,000) inside one `@Transactional(readOnly = true)` transaction without `EntityManager.clear()`, and uses `OFFSET` pagination (`OFFSET 49000 LIMIT 1000`), causing quadratic DB scan cost and high heap pressure.
- **Fix:** For `deleteAll()`, run a bulk `CriteriaUpdate` / native `UPDATE tool_usage_logs SET is_deleted = TRUE, ...` (returning affected `tool_id`s) or chunk in `REQUIRES_NEW` transactions with `em.clear()`. For `exportCsv()`, use keyset pagination on `(occurred_at, id)` (or Hibernate `StatelessSession` / `JdbcTemplate` streaming) and clear the persistence context after each chunk.

### 12. Classic N+1 Queries in `RoleServiceImpl`, `ToolContentServiceImpl.syncSections()`, and `CategoryEditor.move()`
- **Severity:** Medium
- **Location:** [RoleServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/auth/service/impl/RoleServiceImpl.java#L36-L50), [RoleServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/auth/service/impl/RoleServiceImpl.java#L103-L105), [ToolContentServiceImpl.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/service/impl/ToolContentServiceImpl.java#L168-L193), [CategoryEditor.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/component/CategoryEditor.java#L203-L214)
- **Failure Scenario:**
  - `RoleServiceImpl.getAll()` and `search()` call `roleRepository.countUsers(r.getCode())` once per role inside the stream (`1 + N` queries).
  - `ToolContentServiceImpl.syncSections()` issues one `SELECT` + `save` per desired section inside a `for` loop, then re-queries all sections afterwards.
  - `CategoryEditor.move()` loads `toolRepository.findPlacedIn(subtree)` with no `@EntityGraph` and walks lazy `parent` chains per tool, saving one-by-one.
- **Fix:** Replace per-role counts with a single `SELECT u.role, COUNT(u) FROM User u WHERE u.isDeleted = false GROUP BY u.role` query; preload all sections for `toolId` into a `Map<String, ToolContentSection>` in `syncSections()`; batch-save in `CategoryEditor.move()` using `CategoryTree.Snapshot` instead of lazy `cur.getParent()` traversal.

### 13. Missing Indexes for Hot Queries (and Entity-Declared `idx_users_status` Never Created)
- **Severity:** Medium
- **Location:**
  - [User.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/auth/models/User.java#L27) vs [V1__init_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V1__init_schema.sql#L12-L13) (`idx_users_status` missing)
  - [UserRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/auth/repository/UserRepository.java#L31-L43) (`users.created_at` unindexed)
  - [ToolFeedbackRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/feedback/repository/ToolFeedbackRepository.java#L23) (`tool_feedback(is_deleted, is_read)` unindexed)
  - [ToolUsageLogRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/usage/repository/ToolUsageLogRepository.java#L35-L137) (`is_deleted, is_test` unindexed; `resyncUseCount` scans `tool_usage_logs`)
  - [ToolDefinitionRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/repository/ToolDefinitionRepository.java#L65-L81) & [ToolSpecification.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/specification/ToolSpecification.java#L106) (`use_count DESC`, `created_at DESC`, and `LIKE '%term%'` over 6,019+ rows)
  - [V1__init_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V1__init_schema.sql#L83-L88) (`favorite_tools.tool_id` unindexed as leading column)
- **Failure Scenario:** Admin dashboard (`dailySignups`, `unreadCount`), usage stats (`countTestRecords`, `resyncUseCount`), popular/recent queries, and public `%term%` tool searches perform full table scans and in-memory sorts that degrade linearly as rows grow.
- **Fix:** Add a Flyway migration creating targeted indexes:
  - `idx_users_status ON users (status) WHERE is_deleted = FALSE` and `idx_users_created_at ON users (created_at) WHERE is_deleted = FALSE`
  - `idx_feedback_unread ON tool_feedback (is_read) WHERE is_deleted = FALSE AND is_read = FALSE`
  - `idx_usage_active_time ON tool_usage_logs (occurred_at, tool_id) WHERE is_deleted = FALSE AND is_test = FALSE` and `idx_usage_tool_active ON tool_usage_logs (tool_id) WHERE is_deleted = FALSE AND is_test = FALSE` and `idx_usage_test ON tool_usage_logs (is_test) WHERE is_deleted = FALSE AND is_test = TRUE`
  - `idx_tool_public_popular ON tool_definitions (use_count DESC, sort_order ASC) WHERE is_deleted = FALSE AND active = TRUE AND enabled = TRUE AND published = TRUE AND archived = FALSE` (and matching `created_at DESC`)
  - `pg_trgm` GIN index on `tool_definitions` text search columns (PostgreSQL) for `LOWER(...) LIKE '%term%'`
  - `idx_fav_tool_id ON favorite_tools (tool_id)`

### 14. Missing Foreign Keys & Domain `CHECK` Constraints
- **Severity:** Medium
- **Location:** [V1__init_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V1__init_schema.sql#L8), [V1__init_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V1__init_schema.sql#L86), [V15__pdf_platform_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V15__pdf_platform_schema.sql#L10-L13), [V37__tool_feedback.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V37__tool_feedback.sql#L15-L19), [V54__tool_usage_logs.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V54__tool_usage_logs.sql#L14-L15), [V73__short_links.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V73__short_links.sql#L17-L30)
- **Failure Scenario:**
  - `favorite_tools.user_id` and `tool_feedback.user_id` have no FK to `users(id)`, allowing orphaned references if users are hard-deleted.
  - `users.role` has no FK to `roles(code)`, allowing invalid/deleted role codes via direct writes or races.
  - `short_link_clicks_daily.code` has no FK (`ON DELETE CASCADE`) to `short_links(code)`, allowing orphaned click rows if a link is deleted outside `ShortLinkCleanup`.
  - No DB `CHECK` constraints enforce `tool_feedback.rating BETWEEN 1 AND 5`, `tool_categories.level BETWEEN 0 AND 2` and `parent_id <> id`, `short_links.click_count >= 0`, or `tool_usage_logs` having at least one of `user_id` / `guest_key` (and not both).
- **Fix:** Add a Flyway migration adding the missing FKs (`ON DELETE CASCADE` for `favorite_tools.user_id` and `short_link_clicks_daily.code`, `ON DELETE SET NULL` for `tool_feedback.user_id`) and `CHECK` constraints after verifying no existing rows violate them.

### 15. Nine Dead Tables & Five Unmapped Columns Left Over from `V15` / `V47`
- **Severity:** Medium
- **Location:** [V15__pdf_platform_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V15__pdf_platform_schema.sql#L12-L25), [V15__pdf_platform_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V15__pdf_platform_schema.sql#L76-L235), [V47__images_moved_to_resource_storage.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V47__images_moved_to_resource_storage.sql#L5)
- **Failure Scenario:** Nine tables created in `V15` (`tool_upload_config`, `tool_processing_config`, `tool_formats`, `tool_options`, `tool_option_choices`, `tool_steps`, `tool_limitations`, `tool_related`, `tool_stats_daily`) have zero JPA entities, repositories, or service references, yet still carry non-cascading FKs to `tool_definitions(id)` — silently blocking any future hard-delete of a `tool_definitions` row and bloating every H2 test boot. Five columns (`tool_categories.image_url`, `tool_definitions.thumbnail_file_id`, `tool_definitions.banner_file_id`, `tool_content_sections.subtitle_en`, `tool_content_sections.subtitle_kh`) are likewise unmapped dead schema (the file IDs point to `stored_files`, dropped in `V47`).
- **Fix:** Add a cleanup migration dropping the 9 dead tables (children first, e.g. `tool_option_choices` before `tool_options`) and the 5 unused columns.

### 16. `ShortLinkCleanup.purge()` Violates Deleted-Code Reservation & Mixes UTC vs Local Timezones
- **Severity:** Medium
- **Location:** [ShortLinkCleanup.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/shortlink/service/ShortLinkCleanup.java#L32-L43), [ShortLinkRepository.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/shortlink/repository/ShortLinkRepository.java#L14-L32), [ShortLinkService.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/shortlink/service/ShortLinkService.java#L163)
- **Failure Scenario:**
  - `ShortLinkRepository.existsByCode()` documents *"Includes soft-deleted rows: a deleted code stays reserved so nobody can take it over."* However, `ShortLinkRepository.findCodesExpiredBefore()` ignores `is_deleted` and `ShortLinkCleanup.purge()` hard-deletes expired rows after 30 days — freeing soft-deleted codes for takeover (link hijacking).
  - `ShortLinkService.checkCreateBudget()` uses server-local `LocalDate.now().atStartOfDay()` against `created_at` (server-local JPA auditing timestamp) while `expiresAt` and `short_link_clicks_daily` use UTC (`ZoneOffset.UTC`), causing daily-cap boundary drift across non-UTC deployments.
- **Fix:** Either restrict `findCodesExpiredBefore` to `isDeleted = false` (or keep a lightweight tombstone/reserved-code table) if permanent code reservation is required; standardize all persisted timestamps (`BaseUUIDEntity`, `ShortLink`, `ToolUsageLog`) to UTC (`Instant` / `TIMESTAMPTZ`).

### 17. Broken `related_slugs` (11 Dangling References) & Stale "Runs on Our Server" Copy on 4 Client-Side Tools
- **Severity:** Medium
- **Location:** [V51__catalog_data.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V51__catalog_data.sql#L287-L308), [V51__catalog_data.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V51__catalog_data.sql#L315-L318)
- **Failure Scenario:**
  - 8 PDF tools (`pdf-to-word`, `delete-pdf-pages`, `extract-pdf-pages`, `rearrange-pdf-pages`, `rotate-pdf`, `protect-pdf`, `unlock-pdf`, `sign-pdf`) contain 11 dangling `related_slugs` (`pdf-comparison`, `html-to-pdf`, `text-to-pdf`, `pdf-metadata-viewer`, `edit-pdf`) that no longer exist in `tool_definitions`, resulting in missing/shrunk related-tool sections.
  - 4 `CLIENT_SIDE` tools (`aes-gcm-text-encryptor`, `encrypted-file-vault`, `ssh-keypair-generator`, `totp-2fa-authenticator-helper`) have `limitations` text claiming *"Everything runs on our server with the open-source cryptography library"*, contradicting both `strategy = 'CLIENT_SIDE'` and the project's privacy guarantee.
- **Fix:** Add a migration removing/replacing the 11 dead slugs in `related_slugs` and correcting `limitations` (and `tool_translations.limitations` if set) on those 4 tools to accurately describe browser-side execution.

### 18. Self-Redirect in `category_slug_redirects` & Incomplete Soft-Delete in `V67__remove_other_dev_tools.sql`
- **Severity:** Medium
- **Location:** [V56__category_hierarchy.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V56__category_hierarchy.sql#L307), [V67__remove_other_dev_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V67__remove_other_dev_tools.sql#L26-L33)
- **Failure Scenario:**
  - `V56:307` inserts `old_slug = 'developer-tools', new_path = 'developer-tools'`. Any router that applies `category_slug_redirects` unconditionally enters an infinite redirect loop on `developer-tools`.
  - `V67:26-33` soft-deletes `other-dev-tools` without releasing `slug`/`code` (inconsistent with `CategoryEditor.deleteCategory()`) and inserts the `'other-dev-tools' -> 'developer-tools'` redirect even when `NOT EXISTS` prevented `other-dev-tools` from being deleted (e.g., if a custom tool remained in it).
- **Fix:** Delete the self-redirect row `old_slug = 'developer-tools'` in a new migration, and add a `CHECK (old_slug <> new_path)` constraint on `category_slug_redirects`.

### 19. Fragile Migration Constructs (`ON COMMIT DROP`, Unguarded `R__` Links, Unprefixed Group Slugs in `V57`)
- **Severity:** Medium
- **Location:** [V27__curate_pdf_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V27__curate_pdf_tools.sql#L5), [V27__curate_pdf_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V27__curate_pdf_tools.sql#L70), [R__crypto_jwt_links.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/R__crypto_jwt_links.sql#L1-L95), [V57__nginx_tools.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V57__nginx_tools.sql#L154-L380)
- **Failure Scenario:**
  - `V27` uses `CREATE TEMPORARY TABLE ... ON COMMIT DROP`, which fails if ever run outside a transaction block.
  - `R__crypto_jwt_links.sql` omits `AND t.group_id <> g.id AND t.subcategory_id <> g.id` (present in `V56`); if a tool is moved into one of those groups and `R__` re-executes, it creates a redundant self-link.
  - `V57` joins `tool_categories d, s, g` without checking `s.parent_id = d.id` or `g.parent_id = s.id`, and claims generic unprefixed slugs (`security`, `performance`, `logging`, `testing-and-diagnostics`) under a globally unique `uk_tool_categories_slug`, forcing every subsequent family (`V63`, `V68`, `V74`, etc.) to prefix slugs to avoid collisions.
- **Fix:** Add `AND t.group_id IS DISTINCT FROM g.id AND t.subcategory_id <> g.id` to `R__crypto_jwt_links.sql` (portable: `(t.group_id IS NULL OR t.group_id <> g.id)`), require parent-ID join guards in future seed migrations, and avoid `ON COMMIT DROP` in future migrations.

### 20. Redundant Unique Constraint `uk_tool_cat_slug` & Drifting `tool_categories.planned_tools` Column
- **Severity:** Low
- **Location:** [V1__init_schema.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V1__init_schema.sql#L33), [V14__unique_tool_slug.sql](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V14__unique_tool_slug.sql#L1), [ToolDefinition.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/models/ToolDefinition.java#L24-L28), [CategoryMapper.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/features/masterdata/mapper/CategoryMapper.java#L122)
- **Failure Scenario:** Since `uk_tool_slug UNIQUE (slug)` guarantees global slug uniqueness, `uk_tool_cat_slug UNIQUE (category_id, slug)` is strictly redundant — duplicating B-tree storage and write overhead across 6,019+ rows (while a non-unique `(category_id, sort_order)` index would actually help listing queries). Separately, `tool_categories.planned_tools` is ignored at runtime (`CategoryMapper` populates `plannedTools` from `CategoryTree` live counts) yet selectively updated by some migrations (`V56`, `V57`, `V62`, `V68`, `V69`) and left stale by others.
- **Fix:** Drop `uk_tool_cat_slug` (replace with a non-unique index on `(category_id, sort_order)` if needed) and drop or stop maintaining `tool_categories.planned_tools`.

### 21. Stale Constraint Mapping & Wrong HTTP Status in `DatabaseConstraintErrors`
- **Severity:** Low
- **Location:** [DatabaseConstraintErrors.java](file:///Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/java/com/shadowtools/exception/DatabaseConstraintErrors.java#L28-L59)
- **Failure Scenario:** `DatabaseConstraintErrors` checks legacy constraint names that do not exist in this schema (`subdomains_subdomain`, `users_user_identifier`, `users_phone_number`), misses actual unique constraints (`uk_tool_slug`, `uk_tool_categories_slug`, `uk_short_links_code`, `uk_users_google_sub`, `uk_roles_code`, `uk_tool_category_link`), and returns `400 BAD_REQUEST` rather than `409 CONFLICT` when concurrent unique violations escape service-level `existsBy*` checks.
- **Fix:** Update the matcher to the real constraint names defined in `V1`–`V78` and return `HttpStatus.CONFLICT` (`409`) for unique-constraint violations.

---

## Verified Clean Checks
- **UUID collisions:** 0 duplicate UUIDs across all parsed `INSERT` statements (`6,019` tools, `284` categories, `12,050` tool translations, `598` category translations, `156` links).
- **Column length overflows:** 0 overlong string literals across all parsed `tool_definitions`, `tool_categories`, `tool_translations`, and `category_translations` inserts.
- **`definition_json` syntax:** 0 invalid JSON payloads across all tool `INSERT` and `UPDATE` statements (`V51`–`V77`).
- **Manifest & translation parity:** All seeded `CLIENT_SIDE` tools match `category/client-manifest.json` (0 missing, 0 extra), every seeded tool has both `en` and `kh` translations, and all `V71`/`V77` `UPDATE` target slugs exist.

---

## What I Did Not Review
- **Live PostgreSQL database state & query plans (`EXPLAIN ANALYZE`):** Read-only audit without connecting to Postgres or running tests/Flyway; did not inspect actual table bloat, autovacuum stats, or whether `V74`–`V78` are applied in any live instance.
- **Backend test suite (`learning-mode/backend/src/test`):** Did not review H2 test migrations/fixtures or test assertions.
- **Non-DB modules & other subprojects:** Did not review `free-api/`, `movie/`, `resource-storage/`, `learning-mode/frontend/`, scanner/mail/Redis internals, or security/controller authorization layers (beyond `AuthSessionRepository` and `V78__auth_sessions.sql`).
- **Khmer linguistic quality & semantic equivalence of `definition_json` option schemas** against frontend TypeScript implementations.
- **Minor older data-only migrations (`V16`, `V19`, `V21`, `V23`, `V24`, `V33`–`V36`, `V40`–`V44`, `V46`)** line-by-line beyond automated DDL/INSERT/JSON scanning, as their tool records were superseded by `V45`/`V51`/`V56`.


## Lead verification of this report
- Finding 4 (ungrouped tools dropped by group sort): NOT reproduced, audio-tools node returns all 8 ungrouped tools.
- Finding 5 (status column 20 chars, enum value 24): confirmed in the live schema.
- Other findings: not yet verified.
- Finding 3 (short link daily counter race): NOT reproduced by reading: `links.addClick` updates the link row first in
  the same transaction, which serialises concurrent resolves of one code before the daily insert.
- Finding 6 (email case duplicates): the premise is wrong, UserMapper lowercases emails on register and create. The
  missing lower(email) index remains a minor performance note.
- Finding 5: fixed with V79 (column widened to 30).
- Finding 2 (catalogue load on every request): confirmed under load and fixed (BUG-06).
