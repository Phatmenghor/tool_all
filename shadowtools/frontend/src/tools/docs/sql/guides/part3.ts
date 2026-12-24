/* Authored bilingual (EN + natural KH) SQL guides — Part 3: Groups 6, 7, and 8 (47 tools). */
import type { SqlGuide } from "../guide";

export const guidesPart3: Record<string, SqlGuide> = {
  // ── Group 6: Database Dialect Tools (17) ──────────────────────────────────
  "postgresql-to-mysql": {
    nameKh: "កម្មវិធីបម្លែង PostgreSQL ទៅ MySQL",
    overview: [
      "Translates PostgreSQL DDL and queries into MySQL-ready SQL while surfacing incompatible constructs like JSONB, native arrays, and RETURNING clauses.",
      "បម្លែង DDL និងសំណួរ PostgreSQL ទៅជា SQL សម្រាប់ MySQL ដោយរាយការណ៍លក្ខណៈមិនឆបគ្នាដូចជា JSONB, array និង RETURNING។",
    ],
    purpose: [
      "Automate rewriting PostgreSQL double-quoted identifiers, SERIAL keys, :: casts, and ILIKE filters into backtick-quoted MySQL syntax.",
      "ជួយបម្លែងសញ្ញាដកស្រង់ពីរ សោ SERIAL ការបម្លែងប្រភេទ :: និង ILIKE របស់ PostgreSQL ទៅជាវាក្យសម្ពន្ធ MySQL ដោយស្វ័យប្រវត្តិ។",
    ],
    whenToUse: [
      "Use when moving a PostgreSQL microservice schema onto managed MySQL 8.4 hosting or sharing cross-engine analytics reports.",
      "ប្រើពេលផ្ទេរ schema ពី PostgreSQL ទៅម៉ាស៊ីនមេ MySQL 8.4 ឬចែករំលែកសំណួរវិភាគឆ្លងម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ។",
    ],
    step: [
      "Paste PostgreSQL statements into source, set targetVersion (e.g. 8.4), and optionally toggle includeReportComment to embed manual review notes.",
      "បិទភ្ជាប់ពាក្យបញ្ជា PostgreSQL ក្នុង source កំណត់ targetVersion (ឧ. 8.4) និងអាចបើក includeReportComment ដើម្បីភ្ជាប់របាយការណ៍ត្រួតពិនិត្យ។",
    ],
    useCase: [
      "Converting a SaaS billing table using BIGSERIAL, TIMESTAMPTZ, and JSONB into InnoDB AUTO_INCREMENT, DATETIME, and JSON columns.",
      "បម្លែងតារាងវិក្កយបត្រដែលប្រើ BIGSERIAL, TIMESTAMPTZ និង JSONB ទៅជា AUTO_INCREMENT, DATETIME និង JSON លើ MySQL។",
    ],
    bestPractice: [
      "Verify utf8mb4_0900_ai_ci collation rules wherever ILIKE became LIKE, and rewrite ON CONFLICT upserts into ON DUPLICATE KEY UPDATE.",
      "ផ្ទៀងផ្ទាត់ collation utf8mb4_0900_ai_ci កន្លែងដែល ILIKE ប្ដូរជា LIKE ហើយកែ ON CONFLICT ទៅជា ON DUPLICATE KEY UPDATE។",
    ],
    security: [
      "PostgreSQL Row-Level Security policies have no MySQL equivalent, so enforce tenant isolation in application views or middleware before cutover.",
      "MySQL មិនគាំទ្រ Row-Level Security ដូច PostgreSQL ទេ ដូច្នេះត្រូវអនុវត្តការញែកទិន្នន័យអតិថិជនតាម view ឬស្រទាប់កម្មវិធីមុនផ្លាស់ប្ដូរ។",
    ],
    related: "mysql-to-postgresql",
    errorProblem: [
      "MySQL rejects PostgreSQL TEXT[] array columns or RETURNING clauses in converted scripts.",
      "MySQL បដិសេធជួរឈរ array ប្រភេទ TEXT[] ឬផ្នែក RETURNING ក្នុងស្គ្រីបដែលបានបម្លែង។",
    ],
    errorCause: [
      "MySQL lacks native array column types and does not support RETURNING on INSERT or UPDATE statements.",
      "MySQL គ្មានប្រភេទជួរឈរ array ផ្ទាល់ខ្លួន និងមិនគាំទ្រ RETURNING លើពាក្យបញ្ជា INSERT ឬ UPDATE ឡើយ។",
    ],
    errorFix: [
      "Normalize array columns into child join tables or JSON arrays, and fetch new IDs via LAST_INSERT_ID().",
      "បំបែកជួរឈរ array ទៅជាតារាងកូន ឬ JSON array ហើយប្រើ LAST_INSERT_ID() ដើម្បីទាញយក ID ថ្មី។",
    ],
    verifyLabel: ["Validate converted DDL against a local MySQL 8.4 instance", "ផ្ទៀងផ្ទាត់ DDL ដែលបានបម្លែងលើ MySQL 8.4"],
    verifyCommand: "mysql -u root -p --database=staging_check < postgresql-to-mysql.sql",
  },

  "mysql-to-postgresql": {
    nameKh: "កម្មវិធីបម្លែង MySQL ទៅ PostgreSQL",
    overview: [
      "Converts MySQL schemas and queries into PostgreSQL SQL, replacing backticks, AUTO_INCREMENT keys, IFNULL calls, and GROUP_CONCAT aggregates.",
      "បម្លែង schema និងសំណួរ MySQL ទៅជា PostgreSQL ដោយប្ដូរសញ្ញា backtick សោ AUTO_INCREMENT អនុគមន៍ IFNULL និង GROUP_CONCAT។",
    ],
    purpose: [
      "Accelerate migrating legacy MySQL applications onto PostgreSQL by translating data types, identity columns, and string aggregations cleanly.",
      "ពន្លឿនការផ្ទេរកម្មវិធី MySQL ចាស់ៗមក PostgreSQL ដោយបម្លែងប្រភេទទិន្នន័យ ជួរឈរ identity និងអនុគមន៍បូកសរុបអក្សរយ៉ាងត្រឹមត្រូវ។",
    ],
    whenToUse: [
      "Use when upgrading from MySQL to PostgreSQL for strict transactional DDL, native JSONB indexing, or full-text search capabilities.",
      "ប្រើពេលផ្លាស់ប្ដូរពី MySQL ទៅ PostgreSQL ដើម្បីទទួលបាន DDL ក្នុង transaction សន្ទស្សន៍ JSONB និងការស្វែងរកអត្ថបទពេញលេញ។",
    ],
    step: [
      "Enter MySQL DDL or DML in source, pick a PostgreSQL targetVersion such as 17, and enable includeReportComment when exporting reviewable SQL.",
      "បញ្ចូល DDL ឬ DML របស់ MySQL ក្នុង source កំណត់ targetVersion ដូចជា 17 និងបើក includeReportComment ពេលចង់បានមតិយោបល់របាយការណ៍។",
    ],
    useCase: [
      "Replatforming an e-commerce catalog from MySQL TINYINT(1) flags and UUID() defaults to PostgreSQL BOOLEAN and gen_random_uuid().",
      "ផ្ទេរតារាងទំនិញពាណិជ្ជកម្មពី TINYINT(1) និង UUID() របស់ MySQL ទៅជា BOOLEAN និង gen_random_uuid() លើ PostgreSQL។",
    ],
    bestPractice: [
      "Inspect converted STRING_AGG expressions to add explicit delimiters, and promote UNSIGNED integer columns to wider signed types so values never overflow.",
      "ពិនិត្យកន្សោម STRING_AGG ដើម្បីបន្ថែមសញ្ញាខណ្ឌ និងបង្កើនទំហំជួរឈរលេខគត់ UNSIGNED ទៅប្រភេទធំជាង ដើម្បីកុំឱ្យលើសដែនកំណត់។",
    ],
    security: [
      "MySQL silently truncates overlong strings in non-strict modes; enable PostgreSQL strict typing tests to prevent corrupted auth tokens during backfill.",
      "MySQL អាចកាត់អក្សរលើសប្រវែងដោយស្ងាត់ៗ ដូច្នេះត្រូវសាកល្បងប្រវែងទិន្នន័យលើ PostgreSQL ដើម្បីការពារការខូចទ្រង់ទ្រាយព័ត៌មានសុវត្ថិភាព។",
    ],
    related: "postgresql-to-mysql",
    errorProblem: [
      "PostgreSQL fails with a syntax error on MySQL ON DUPLICATE KEY UPDATE clauses.",
      "PostgreSQL បង្ហាញកំហុសវាក្យសម្ពន្ធលើផ្នែក ON DUPLICATE KEY UPDATE របស់ MySQL។",
    ],
    errorCause: [
      "PostgreSQL implements upserts via ON CONFLICT targeting an explicit unique constraint rather than MySQL implicit key matching.",
      "PostgreSQL ប្រើ ON CONFLICT ដោយបញ្ជាក់ជួរឈរសោតែមួយគត់ មិនមែន ON DUPLICATE KEY UPDATE ដូច MySQL ទេ។",
    ],
    errorFix: [
      "Rewrite the upsert with ON CONFLICT (unique_col) DO UPDATE SET col = EXCLUDED.col and verify the matching unique index exists.",
      "សរសេរឡើងវិញជា ON CONFLICT (unique_col) DO UPDATE SET col = EXCLUDED.col ហើយផ្ទៀងផ្ទាត់ថាមានសន្ទស្សន៍ unique ត្រឹមត្រូវ។",
    ],
    verifyLabel: ["Dry-run converted schema inside a rolled-back psql transaction", "សាកល្បង schema ក្នុង transaction លើ psql"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -d staging_pg -f mysql-to-postgresql.sql",
  },

  "oracle-to-postgresql": {
    nameKh: "កម្មវិធីបម្លែង Oracle ទៅ PostgreSQL",
    overview: [
      "Migrates Oracle SQL dialects to PostgreSQL by mapping VARCHAR2, NUMBER, SYSDATE, and NVL while stripping FROM DUAL and flagging CONNECT BY hierarchies.",
      "បម្លែង Oracle SQL ទៅជា PostgreSQL ដោយផ្គូផ្គង VARCHAR2, NUMBER, SYSDATE, NVL ដក FROM DUAL និងសម្គាល់ CONNECT BY។",
    ],
    purpose: [
      "Reduce commercial database exit effort by automating repetitive Oracle-to-PostgreSQL type, function, and quoting conversions with a clear manual checklist.",
      "កាត់បន្ថយពេលវេលាផ្ទេរចេញពី Oracle មក PostgreSQL ដោយបម្លែងប្រភេទទិន្នន័យ អនុគមន៍ និងសញ្ញាដកស្រង់ភ្ជាប់បញ្ជីត្រួតពិនិត្យច្បាស់លាស់។",
    ],
    whenToUse: [
      "Use during enterprise ERP or banking modernization when moving Oracle tables, reporting queries, and sequences onto open-source PostgreSQL.",
      "ប្រើក្នុងគម្រោងទំនើបកម្មប្រព័ន្ធ ERP ឬធនាគារពេលផ្ទេរតារាង សំណួររបាយការណ៍ និង sequence ពី Oracle មក PostgreSQL។",
    ],
    step: [
      "Supply Oracle SQL in source, set targetVersion for your PostgreSQL cluster, and switch on includeReportComment to capture CONNECT BY rewrite hints.",
      "បញ្ចូល Oracle SQL ក្នុង source កំណត់ targetVersion របស់ PostgreSQL ហើយបើក includeReportComment ដើម្បីទទួលការណែនាំកែ CONNECT BY។",
    ],
    useCase: [
      "Translating Oracle ledger DDL containing NUMBER(18,4), VARCHAR2(120), and NVL(balance, 0) FROM DUAL into idiomatic PostgreSQL NUMERIC and COALESCE.",
      "បម្លែងតារាងគណនេយ្យ Oracle ដែលប្រើ NUMBER(18,4), VARCHAR2(120) និង NVL(balance, 0) FROM DUAL ទៅជា NUMERIC និង COALESCE លើ PostgreSQL។",
    ],
    bestPractice: [
      "Audit empty string comparisons carefully because Oracle treats '' as NULL whereas PostgreSQL distinguishes empty strings from NULL.",
      "ត្រួតពិនិត្យការប្រៀបធៀបខ្សែអក្សរទទេ '' ដោយប្រុងប្រយ័ត្ន ព្រោះ Oracle ចាត់ទុក '' ជា NULL ប៉ុន្តែ PostgreSQL បែងចែកវាដាច់ពីគ្នា។",
    ],
    security: [
      "Oracle Virtual Private Database policies do not convert automatically; recreate equivalent PostgreSQL Row-Level Security policies before loading regulated data.",
      "គោលនយោបាយ VPD របស់ Oracle មិនបម្លែងដោយស្វ័យប្រវត្តិទេ ដូច្នេះត្រូវបង្កើត Row-Level Security លើ PostgreSQL មុនផ្ទុកទិន្នន័យរសើប។",
    ],
    related: "postgresql-to-oracle",
    errorProblem: [
      "PostgreSQL raises an error on Oracle START WITH ... CONNECT BY PRIOR hierarchical queries.",
      "PostgreSQL រាយការណ៍កំហុសលើសំណួរមែកធាង START WITH ... CONNECT BY PRIOR របស់ Oracle។",
    ],
    errorCause: [
      "CONNECT BY is proprietary Oracle recursion syntax that PostgreSQL does not implement.",
      "CONNECT BY គឺជាវាក្យសម្ពន្ធមែកធាងផ្ដាច់មុខរបស់ Oracle ដែល PostgreSQL មិនគាំទ្រឡើយ។",
    ],
    errorFix: [
      "Replace the hierarchy query with a standard WITH RECURSIVE CTE anchored on the root predicate and joined on parent keys.",
      "ជំនួសដោយ WITH RECURSIVE CTE ស្ដង់ដារដោយចាប់ផ្ដើមពីជួរដេកឫស និងភ្ជាប់តាមសោមេ-កូន។",
    ],
    verifyLabel: ["Verify translated Oracle DDL syntax in PostgreSQL", "ផ្ទៀងផ្ទាត់ DDL ដែលបម្លែងពី Oracle លើ PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -h localhost -U postgres -d migration_qa -f oracle-to-postgresql.sql",
  },

  "postgresql-to-oracle": {
    nameKh: "កម្មវិធីបម្លែង PostgreSQL ទៅ Oracle",
    overview: [
      "Adapts PostgreSQL scripts for Oracle Database by translating TEXT to CLOB, NOW() to SYSTIMESTAMP, LIMIT to OFFSET/FETCH, and booleans based on Oracle version.",
      "បម្លែងស្គ្រីប PostgreSQL ទៅ Oracle Database ដោយប្ដូរ TEXT ជា CLOB, NOW() ជា SYSTIMESTAMP, LIMIT ជា OFFSET/FETCH និង boolean តាមកំណែ Oracle។",
    ],
    purpose: [
      "Prepare PostgreSQL schemas and analytics queries for Oracle 19c or 23ai deployments while highlighting unsupported arrays and upsert syntax.",
      "រៀបចំ schema និងសំណួរវិភាគ PostgreSQL សម្រាប់ដាក់លើ Oracle 19c ឬ 23ai ព្រមទាំងបង្ហាញចំណុចដែលត្រូវកែដូចជា array និង upsert។",
    ],
    whenToUse: [
      "Use when integrating an open-source PostgreSQL product into an enterprise client environment standardized on Oracle Autonomous Database.",
      "ប្រើពេលដាក់បញ្ចូលផលិតផល PostgreSQL ទៅក្នុងប្រព័ន្ធសហគ្រាសដែលតម្រូវឱ្យប្រើ Oracle Autonomous Database។",
    ],
    step: [
      "Paste PostgreSQL code in source, enter targetVersion (23ai for native BOOLEAN or 19c for NUMBER(1)), and toggle includeReportComment if needed.",
      "បិទភ្ជាប់កូដ PostgreSQL ក្នុង source កំណត់ targetVersion (23ai សម្រាប់ BOOLEAN ឬ 19c សម្រាប់ NUMBER(1)) និងបើក includeReportComment តាមតម្រូវការ។",
    ],
    useCase: [
      "Porting a paginated PostgreSQL reporting query using LIMIT 50 OFFSET 100 and gen_random_uuid() into Oracle FETCH NEXT and SYS_GUID().",
      "បម្លែងសំណួររបាយការណ៍ PostgreSQL ដែលប្រើ LIMIT 50 OFFSET 100 និង gen_random_uuid() ទៅជា FETCH NEXT និង SYS_GUID() លើ Oracle។",
    ],
    bestPractice: [
      "Keep Oracle identifier lengths within 128 bytes (30 bytes on legacy 12.1), and double-check uppercase unquoted column folding in client ORMs.",
      "រក្សាប្រវែងឈ្មោះសម្គាល់ក្រោម 128 បៃ និងពិនិត្យការប្ដូរឈ្មោះជួរឈរជាអក្សរធំរបស់ Oracle ដើម្បីឱ្យត្រូវជាមួយ ORM។",
    ],
    security: [
      "Avoid embedding literal passwords or schema owner grants in translated DDL; apply Oracle least-privilege roles and tablespace quotas separately.",
      "ជៀសវាងដាក់ពាក្យសម្ងាត់ផ្ទាល់ក្នុង DDL ដែលបានបម្លែង ហើយកំណត់តួនាទីសិទ្ធិតិចបំផុត និងកូតា tablespace លើ Oracle ដាច់ដោយឡែក។",
    ],
    related: "oracle-to-postgresql",
    errorProblem: [
      "Oracle 19c rejects BOOLEAN column types or TRUE/FALSE literals in converted tables.",
      "Oracle 19c បដិសេធប្រភេទជួរឈរ BOOLEAN ឬតម្លៃ TRUE/FALSE ក្នុងតារាងដែលបានបម្លែង។",
    ],
    errorCause: [
      "Native SQL BOOLEAN columns were introduced in Oracle 23ai; earlier releases expect numeric 1/0 flags.",
      "ប្រភេទ BOOLEAN ផ្ទាល់ទើបមានក្នុង Oracle 23ai ចំណែកកំណែមុនៗតម្រូវឱ្យប្រើលេខ 1 និង 0 ជំនួស។",
    ],
    errorFix: [
      "Set targetVersion to 19c so booleans map to NUMBER(1) with 1/0 literals, and add a CHECK (col IN (0, 1)) constraint.",
      "កំណត់ targetVersion ជា 19c ដើម្បីបម្លែងជា NUMBER(1) ជាមួយតម្លៃ 1/0 ហើយបន្ថែម CHECK (col IN (0, 1))។",
    ],
    verifyLabel: ["Execute converted script on an Oracle test PDB via SQL*Plus", "សាកល្បងស្គ្រីបលើ Oracle PDB តាមរយៈ SQL*Plus"],
    verifyCommand: "sqlplus -S app_stage@//localhost:1521/FREEPDB1 @postgresql-to-oracle.sql",
  },

  "sql-server-to-postgresql": {
    nameKh: "កម្មវិធីបម្លែង SQL Server ទៅ PostgreSQL",
    overview: [
      "Rewrites T-SQL scripts for PostgreSQL by converting [bracket] identifiers, SELECT TOP N, IDENTITY columns, GETDATE(), ISNULL(), and LEN() calls.",
      "បម្លែងស្គ្រីប T-SQL ទៅជា PostgreSQL ដោយប្ដូរ [សញ្ញាដង្កៀប] SELECT TOP N ជួរឈរ IDENTITY អនុគមន៍ GETDATE(), ISNULL() និង LEN()។",
    ],
    purpose: [
      "Streamline .NET and SQL Server migrations to PostgreSQL by eliminating repetitive T-SQL dialect rewrites and flagging CROSS APPLY or MERGE adjustments.",
      "សម្រួលការផ្ទេរកម្មវិធី .NET និង SQL Server មក PostgreSQL ដោយកាត់បន្ថយការកែ T-SQL ដដែលៗ និងសម្គាល់ចំណុច CROSS APPLY ឬ MERGE។",
    ],
    whenToUse: [
      "Use when re-architecting Windows SQL Server workloads onto Linux-hosted PostgreSQL containers or managed cloud clusters.",
      "ប្រើពេលផ្លាស់ប្ដូរប្រព័ន្ធ SQL Server លើ Windows ទៅកាន់ PostgreSQL លើ Linux ឬសេវា Cloud។",
    ],
    step: [
      "Paste T-SQL DDL or queries into source, select the PostgreSQL targetVersion, and check includeReportComment to inspect flagged incompatibilities inline.",
      "បិទភ្ជាប់ T-SQL ក្នុង source កំណត់ targetVersion របស់ PostgreSQL ហើយធីក includeReportComment ដើម្បីមើលចំណុចត្រូវពិនិត្យក្នុង SQL។",
    ],
    useCase: [
      "Converting a SQL Server inventory query with SELECT TOP 25, NVARCHAR(200), UNIQUEIDENTIFIER, and ISNULL(stock, 0) into PostgreSQL LIMIT, VARCHAR, UUID, and COALESCE.",
      "បម្លែងសំណួរស្ដុក SQL Server ដែលប្រើ SELECT TOP 25, NVARCHAR(200), UNIQUEIDENTIFIER និង ISNULL(stock, 0) ទៅជា LIMIT, VARCHAR, UUID និង COALESCE។",
    ],
    bestPractice: [
      "Verify case sensitivity on string predicates because SQL Server defaults to case-insensitive collations while PostgreSQL text equality is case-sensitive.",
      "ពិនិត្យការប្រៀបធៀបអក្សរធំ-តូច ព្រោះ SQL Server មិនប្រកាន់អក្សរធំ-តូចតាមលំនាំដើម ចំណែក PostgreSQL ប្រកាន់អក្សរធំ-តូច។",
    ],
    security: [
      "Review default dbo schema ownership references and ensure migrated PostgreSQL schemas revoke public CREATE privileges under PostgreSQL 15+.",
      "ពិនិត្យឈ្មោះ schema dbo និងធានាថា schema ថ្មីលើ PostgreSQL ដកសិទ្ធិ CREATE ពីក្រុម public តាមស្ដង់ដារ PostgreSQL 15+។",
    ],
    related: "postgresql-to-sql-server",
    errorProblem: [
      "PostgreSQL throws an error when encountering T-SQL GO batch separators or NVARCHAR(MAX) declarations.",
      "PostgreSQL បង្ហាញកំហុសពេលជួបពាក្យបំបែកបាច់ GO ឬប្រភេទ NVARCHAR(MAX) របស់ T-SQL។",
    ],
    errorCause: [
      "GO is a SQL Server client batch directive rather than SQL syntax, and PostgreSQL uses unbounded TEXT instead of NVARCHAR(MAX).",
      "GO គឺជាពាក្យបញ្ជាបំបែកបាច់របស់កម្មវិធី SQL Server មិនមែន SQL ទេ ហើយ PostgreSQL ប្រើ TEXT ជំនួស NVARCHAR(MAX)។",
    ],
    errorFix: [
      "Remove standalone GO lines before running in psql, and let the converter map NVARCHAR(MAX) to TEXT.",
      "ដកបន្ទាត់ GO ចេញមុនដំណើរការក្នុង psql ហើយទុកឱ្យឧបករណ៍បម្លែង NVARCHAR(MAX) ទៅជា TEXT។",
    ],
    verifyLabel: ["Test converted T-SQL schema on PostgreSQL via psql", "សាកល្បង schema ដែលបម្លែងពី T-SQL លើ psql"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -d pg_target -f sqlserver-to-postgresql.sql",
  },

  "postgresql-to-sql-server": {
    nameKh: "កម្មវិធីបម្លែង PostgreSQL ទៅ SQL Server",
    overview: [
      "Translates PostgreSQL syntax into T-SQL, mapping TIMESTAMPTZ to DATETIMEOFFSET, JSONB/TEXT to NVARCHAR(MAX), NOW() to SYSUTCDATETIME(), and LIMIT to OFFSET/FETCH.",
      "បម្លែងវាក្យសម្ពន្ធ PostgreSQL ទៅ T-SQL ដោយផ្គូផ្គង TIMESTAMPTZ ជា DATETIMEOFFSET, JSONB/TEXT ជា NVARCHAR(MAX), NOW() ជា SYSUTCDATETIME() និង LIMIT ជា OFFSET/FETCH។",
    ],
    purpose: [
      "Bridge PostgreSQL development schemas into Microsoft SQL Server or Azure SQL estates while flagging RETURNING, LATERAL, and ORDER BY rules.",
      "ជួយផ្ទេរ schema ពី PostgreSQL ទៅ Microsoft SQL Server ឬ Azure SQL ដោយសម្គាល់ចំណុច RETURNING, LATERAL និងលក្ខខណ្ឌ ORDER BY។",
    ],
    whenToUse: [
      "Use when deploying an open-source application onto a corporate Microsoft SQL Server 2022 or Azure SQL Database platform.",
      "ប្រើពេលដាក់ឱ្យដំណើរការកម្មវិធីលើម៉ាស៊ីនមេ Microsoft SQL Server 2022 ឬ Azure SQL Database របស់ស្ថាប័ន។",
    ],
    step: [
      "Insert PostgreSQL DDL or queries into source, specify targetVersion (e.g. 2022), and activate includeReportComment to review T-SQL migration warnings.",
      "បញ្ចូល PostgreSQL DDL ឬសំណួរក្នុង source កំណត់ targetVersion (ឧ. 2022) និងបើក includeReportComment ដើម្បីមើលការព្រមាន T-SQL។",
    ],
    useCase: [
      "Adapting a PostgreSQL event log table with BOOLEAN, UUID, and LIMIT 100 into SQL Server BIT, UNIQUEIDENTIFIER, and OFFSET 0 ROWS FETCH NEXT 100 ROWS ONLY.",
      "បម្លែងតារាងកំណត់ហេតុ PostgreSQL ដែលប្រើ BOOLEAN, UUID និង LIMIT 100 ទៅជា BIT, UNIQUEIDENTIFIER និង OFFSET FETCH លើ SQL Server។",
    ],
    bestPractice: [
      "Always pair OFFSET ... FETCH NEXT with a deterministic ORDER BY clause, and rewrite JOIN LATERAL blocks using CROSS APPLY or OUTER APPLY.",
      "ត្រូវភ្ជាប់ ORDER BY ច្បាស់លាស់ជានិច្ចមុន OFFSET ... FETCH NEXT ហើយប្ដូរ JOIN LATERAL ទៅជា CROSS APPLY ឬ OUTER APPLY។",
    ],
    security: [
      "Map PostgreSQL parameterized queries to sp_executesql or SqlParameter bindings in T-SQL to avoid dynamic SQL injection vulnerabilities.",
      "ប្រើ sp_executesql ឬ SqlParameter លើ T-SQL សម្រាប់សំណួរដែលបានបម្លែង ដើម្បីការពារហានិភ័យ SQL injection។",
    ],
    related: "sql-server-to-postgresql",
    errorProblem: [
      "SQL Server raises an error near OFFSET when a converted PostgreSQL LIMIT query lacks ORDER BY.",
      "SQL Server បង្ហាញកំហុសត្រង់ OFFSET ពេលសំណួរ LIMIT ដែលបម្លែងពី PostgreSQL គ្មាន ORDER BY។",
    ],
    errorCause: [
      "T-SQL syntax strictly requires an ORDER BY clause immediately preceding OFFSET ... FETCH NEXT.",
      "វាក្យសម្ពន្ធ T-SQL តម្រូវដាច់ខាតឱ្យមាន ORDER BY នៅមុន OFFSET ... FETCH NEXT។",
    ],
    errorFix: [
      "Add an explicit ORDER BY primary_key (or ORDER BY (SELECT NULL) when order is irrelevant) before the OFFSET clause.",
      "បន្ថែម ORDER BY primary_key ឬ ORDER BY (SELECT NULL) នៅពីមុខផ្នែក OFFSET។",
    ],
    verifyLabel: ["Validate converted T-SQL against SQL Server with sqlcmd", "ផ្ទៀងផ្ទាត់ T-SQL លើ SQL Server តាមរយៈ sqlcmd"],
    verifyCommand: "sqlcmd -S localhost -U sa -d StagingDb -b -i postgresql-to-sqlserver.sql",
  },

  "oracle-to-mysql": {
    nameKh: "កម្មវិធីបម្លែង Oracle ទៅ MySQL",
    overview: [
      "Converts Oracle tables and SELECT queries into MySQL syntax, mapping VARCHAR2, NUMBER, CLOB, SYSDATE, and NVL while removing FROM DUAL.",
      "បម្លែងតារាង និងសំណួរ SELECT របស់ Oracle ទៅ MySQL ដោយផ្គូផ្គង VARCHAR2, NUMBER, CLOB, SYSDATE, NVL និងដក FROM DUAL។",
    ],
    purpose: [
      "Lower licensing overhead when migrating departmental Oracle schemas onto MySQL 8.4 by automating type, quote, and function rewrites.",
      "កាត់បន្ថយការងារផ្ទេរ schema ពី Oracle ទៅ MySQL 8.4 ដោយបម្លែងប្រភេទទិន្នន័យ សញ្ញាដកស្រង់ និងអនុគមន៍ដោយស្វ័យប្រវត្តិ។",
    ],
    whenToUse: [
      "Use when porting legacy Oracle back-office applications or BI views onto cloud-managed MySQL or Aurora MySQL.",
      "ប្រើពេលផ្ទេរកម្មវិធីការិយាល័យចាស់ៗ ឬទិដ្ឋភាព BI ពី Oracle ទៅកាន់ MySQL ឬ Aurora MySQL លើ Cloud។",
    ],
    step: [
      "Paste Oracle SQL into source, choose targetVersion (default 8.4), and enable includeReportComment to highlight FULL OUTER JOIN or CONNECT BY rewrites.",
      "បិទភ្ជាប់ Oracle SQL ក្នុង source កំណត់ targetVersion (លំនាំដើម 8.4) និងបើក includeReportComment ដើម្បីឃើញចំណុច FULL OUTER JOIN ឬ CONNECT BY។",
    ],
    useCase: [
      "Translating Oracle HR tables with NUMBER(10), VARCHAR2(80), and SYSDATE defaults into MySQL BIGINT, VARCHAR(80), and CURRENT_TIMESTAMP.",
      "បម្លែងតារាងធនធានមនុស្ស Oracle ដែលប្រើ NUMBER(10), VARCHAR2(80) និង SYSDATE ទៅជា BIGINT, VARCHAR(80) និង CURRENT_TIMESTAMP លើ MySQL។",
    ],
    bestPractice: [
      "Set InnoDB with utf8mb4 charset and sql_mode=STRICT_TRANS_TABLES so MySQL preserves Unicode bytes and rejects invalid dates like Oracle.",
      "ប្រើម៉ាស៊ីន InnoDB ជាមួយ utf8mb4 និង sql_mode=STRICT_TRANS_TABLES ដើម្បីរក្សាអក្សរ Unicode និងទប់ស្កាត់កាលបរិច្ឆេទមិនត្រឹមត្រូវ។",
    ],
    security: [
      "Replace Oracle schema-level synonym shortcuts with explicit MySQL database-qualified names and tightly scoped user grants per schema.",
      "ជំនួស synonym របស់ Oracle ដោយឈ្មោះតារាងពេញលេញលើ MySQL និងផ្ដល់សិទ្ធិអ្នកប្រើប្រាស់កំណត់ត្រឹម schema ចាំបាច់ប៉ុណ្ណោះ។",
    ],
    related: "mysql-to-oracle",
    errorProblem: [
      "MySQL rejects Oracle FULL OUTER JOIN queries migrated directly from reporting packages.",
      "MySQL បដិសេធសំណួរ FULL OUTER JOIN របស់ Oracle ដែលផ្ទេរមកដោយផ្ទាល់។",
    ],
    errorCause: ["MySQL does not implement the FULL OUTER JOIN keyword natively.", "MySQL មិនគាំទ្រពាក្យគន្លឹះ FULL OUTER JOIN ដោយផ្ទាល់ឡើយ។"],
    errorFix: [
      "Emulate FULL OUTER JOIN in MySQL by combining a LEFT JOIN with a UNION ALL of a RIGHT JOIN filtered where the left key IS NULL.",
      "សរសេរឡើងវិញដោយប្រើ LEFT JOIN រួមជាមួយ UNION ALL នៃ RIGHT JOIN ដែលត្រងសោខាងឆ្វេង IS NULL។",
    ],
    verifyLabel: ["Run converted Oracle-to-MySQL DDL against a MySQL sandbox", "សាកល្បង DDL លើម៉ាស៊ីនសាកល្បង MySQL"],
    verifyCommand: "mysql --strict -u migrator -p target_db < oracle-to-mysql.sql",
  },

  "mysql-to-oracle": {
    nameKh: "កម្មវិធីបម្លែង MySQL ទៅ Oracle",
    overview: [
      "Rewrites MySQL DDL and queries into Oracle SQL, translating backticks, AUTO_INCREMENT, LIMIT pagination, IFNULL, and inline ENUM columns.",
      "បម្លែង DDL និងសំណួរ MySQL ទៅ Oracle SQL ដោយប្ដូរ backtick, AUTO_INCREMENT, LIMIT, IFNULL និងជួរឈរ ENUM។",
    ],
    purpose: [
      "Convert web-scale MySQL schemas into compliant Oracle 19c or 23ai DDL with clear warnings for MySQL-only upserts and inline ENUMs.",
      "បម្លែង schema របស់ MySQL ទៅជា DDL ដែលឆបគ្នាជាមួយ Oracle 19c ឬ 23ai ព្រមទាំងផ្ដល់ការព្រមានសម្រាប់ upsert និង ENUM។",
    ],
    whenToUse: [
      "Use when consolidating acquired MySQL services into a central Oracle Database platform for regulated financial or telecom compliance.",
      "ប្រើពេលរួមបញ្ចូលសេវាកម្ម MySQL មកក្នុងប្រព័ន្ធ Oracle Database កណ្ដាលសម្រាប់វិស័យហិរញ្ញវត្ថុ ឬទូរគមនាគមន៍។",
    ],
    step: [
      "Load MySQL statements into source, enter Oracle targetVersion (e.g. 23ai or 19c), and tick includeReportComment to attach ENUM and MERGE guidance.",
      "បញ្ចូលពាក្យបញ្ជា MySQL ក្នុង source កំណត់ targetVersion របស់ Oracle (23ai ឬ 19c) និងធីក includeReportComment ដើម្បីទទួលការណែនាំ ENUM និង MERGE។",
    ],
    useCase: [
      "Migrating a MySQL orders table using AUTO_INCREMENT, ENUM('open','paid'), and LIMIT 20 into Oracle IDENTITY, VARCHAR2 with CHECK, and FETCH NEXT.",
      "ផ្ទេរតារាងបញ្ជាទិញ MySQL ដែលប្រើ AUTO_INCREMENT, ENUM('open','paid') និង LIMIT 20 ទៅជា IDENTITY, VARCHAR2 មាន CHECK និង FETCH NEXT លើ Oracle។",
    ],
    bestPractice: [
      "Verify NLS_LENGTH_SEMANTICS=CHAR on Oracle so VARCHAR2(255) holds 255 Khmer or UTF-8 characters rather than truncating at 255 bytes.",
      "ពិនិត្យ NLS_LENGTH_SEMANTICS=CHAR លើ Oracle ដើម្បីឱ្យ VARCHAR2(255) ផ្ទុកបាន 255 តួអក្សរខ្មែរ/UTF-8 មិនមែនត្រឹម 255 បៃ។",
    ],
    security: [
      "Sanitize quoted identifier casing carefully because double-quoted lowercase Oracle identifiers become case-sensitive and complicate auditing rules.",
      "ប្រយ័ត្នការដាក់សញ្ញាដកស្រង់ពីរលើឈ្មោះអក្សរតូចក្នុង Oracle ព្រោះវាធ្វើឱ្យឈ្មោះប្រកាន់អក្សរធំ-តូច និងស្មុគស្មាញដល់ការត្រួតពិនិត្យសុវត្ថិភាព។",
    ],
    related: "oracle-to-mysql",
    errorProblem: [
      "Oracle rejects MySQL ENUM(...) column definitions inside CREATE TABLE statements.",
      "Oracle បដិសេធការប្រកាសជួរឈរ ENUM(...) របស់ MySQL ក្នុងពាក្យបញ្ជា CREATE TABLE។",
    ],
    errorCause: [
      "Oracle SQL does not provide an inline ENUM column type like MySQL.",
      "Oracle SQL មិនមានប្រភេទជួរឈរ ENUM ផ្ទាល់ក្នុងតារាងដូច MySQL ឡើយ។",
    ],
    errorFix: [
      "Define the column as VARCHAR2(32) paired with a named CHECK (status IN ('open', 'paid')) constraint or a lookup table.",
      "កំណត់ជួរឈរជា VARCHAR2(32) ភ្ជាប់ជាមួយ CHECK (status IN ('open', 'paid')) ឬបង្កើតតារាងយោងដាច់ដោយឡែក។",
    ],
    verifyLabel: ["Compile converted MySQL schema in Oracle SQL*Plus", "ផ្ទៀងផ្ទាត់ schema ដែលបម្លែងពី MySQL ក្នុង SQL*Plus"],
    verifyCommand: "sqlplus -S migrator@//localhost:1521/ORCLPDB1 @mysql-to-oracle.sql",
  },

  "sql-server-to-mysql": {
    nameKh: "កម្មវិធីបម្លែង SQL Server ទៅ MySQL",
    overview: [
      "Translates T-SQL into MySQL syntax, converting [bracket] identifiers to backticks, SELECT TOP to LIMIT, IDENTITY to AUTO_INCREMENT, and GETDATE() to CURRENT_TIMESTAMP.",
      "បម្លែង T-SQL ទៅ MySQL ដោយប្ដូរ [សញ្ញាដង្កៀប] ជា backtick, SELECT TOP ជា LIMIT, IDENTITY ជា AUTO_INCREMENT និង GETDATE() ជា CURRENT_TIMESTAMP។",
    ],
    purpose: [
      "Simplify moving SQL Server schemas and reporting queries onto MySQL or MariaDB by translating functions, types, and pagination automatically.",
      "សម្រួលការផ្ទេរ schema និងសំណួររបាយការណ៍ពី SQL Server ទៅ MySQL ឬ MariaDB ដោយបម្លែងអនុគមន៍ ប្រភេទទិន្នន័យ និងការបែងចែកទំព័រ។",
    ],
    whenToUse: [
      "Use when migrating a Windows IIS/SQL Server web application to a LAMP or cloud MySQL stack to reduce infrastructure costs.",
      "ប្រើពេលផ្ទេរកម្មវិធីវេបពី Windows SQL Server ទៅប្រព័ន្ធ Linux/MySQL ដើម្បីកាត់បន្ថយថ្លៃដើមម៉ាស៊ីនមេ។",
    ],
    step: [
      "Enter T-SQL source code in source, set MySQL targetVersion (such as 8.4), and enable includeReportComment to list STRING_AGG or MERGE follow-ups.",
      "បញ្ចូលកូដ T-SQL ក្នុង source កំណត់ targetVersion របស់ MySQL (ដូចជា 8.4) និងបើក includeReportComment ដើម្បីមើលបញ្ជីកែ STRING_AGG ឬ MERGE។",
    ],
    useCase: [
      "Porting a CRM contacts table with BIT, DATETIME2, NVARCHAR(MAX), and LEN(phone) into MySQL TINYINT(1), DATETIME, LONGTEXT, and LENGTH(phone).",
      "បម្លែងតារាងទំនាក់ទំនង CRM ដែលប្រើ BIT, DATETIME2, NVARCHAR(MAX) និង LEN(phone) ទៅជា TINYINT(1), DATETIME, LONGTEXT និង LENGTH(phone)។",
    ],
    bestPractice: [
      "Adjust GROUP_CONCAT SEPARATOR syntax where STRING_AGG was translated, and verify group_concat_max_len if aggregating large text lists.",
      "កែទម្រង់ SEPARATOR ក្នុង GROUP_CONCAT កន្លែងដែលបម្លែងពី STRING_AGG ហើយពិនិត្យតម្លៃ group_concat_max_len សម្រាប់អត្ថបទវែង។",
    ],
    security: [
      "SQL Server uses schema namespaces inside one database whereas MySQL equates schemas with databases; verify user grants map to the exact database boundary.",
      "SQL Server មាន schema ច្រើនក្នុងមូលដ្ឋានទិន្នន័យតែមួយ ចំណែក MySQL ចាត់ទុក schema ជា database ដូច្នេះត្រូវពិនិត្យសិទ្ធិអ្នកប្រើឱ្យត្រូវព្រំដែន។",
    ],
    related: "mysql-to-sql-server",
    errorProblem: [
      "MySQL rejects SQL Server OUTPUT INSERTED.* clauses or multi-part dbo.table prefixes when no dbo database exists.",
      "MySQL បដិសេធ OUTPUT INSERTED.* ឬបុព្វបទ dbo.table ពេលគ្មានមូលដ្ឋានទិន្នន័យឈ្មោះ dbo។",
    ],
    errorCause: [
      "MySQL treats the prefix before a dot as a database name and does not implement T-SQL OUTPUT clauses on DML statements.",
      "MySQL ចាត់ទុកផ្នែកមុនសញ្ញាចុចជាឈ្មោះ database ហើយមិនគាំទ្រពាក្យបញ្ជា OUTPUT របស់ T-SQL ទេ។",
    ],
    errorFix: [
      "Strip dbo. prefixes or map them to your MySQL database name, and replace OUTPUT INSERTED.id with SELECT LAST_INSERT_ID().",
      "ដកបុព្វបទ dbo. ចេញ ឬប្ដូរជាឈ្មោះ database របស់ MySQL ហើយជំនួស OUTPUT INSERTED.id ដោយ SELECT LAST_INSERT_ID()។",
    ],
    verifyLabel: ["Verify translated T-SQL script in MySQL CLI", "ផ្ទៀងផ្ទាត់ស្គ្រីប T-SQL ដែលបានបម្លែងក្នុង MySQL CLI"],
    verifyCommand: "mysql -u root -p --database=crm_stage < sqlserver-to-mysql.sql",
  },

  "mysql-to-sql-server": {
    nameKh: "កម្មវិធីបម្លែង MySQL ទៅ SQL Server",
    overview: [
      "Converts MySQL scripts into T-SQL, translating backticks to [brackets], AUTO_INCREMENT to IDENTITY, LIMIT to OFFSET/FETCH, and GROUP_CONCAT to STRING_AGG.",
      "បម្លែងស្គ្រីប MySQL ទៅ T-SQL ដោយប្ដូរ backtick ជា [ដង្កៀប] AUTO_INCREMENT ជា IDENTITY, LIMIT ជា OFFSET/FETCH និង GROUP_CONCAT ជា STRING_AGG។",
    ],
    purpose: [
      "Prepare MySQL schemas and reporting queries for SQL Server or Azure SQL with explicit alerts for missing ORDER BY, ENUMs, and upsert differences.",
      "រៀបចំ schema និងសំណួរ MySQL សម្រាប់ SQL Server ឬ Azure SQL ដោយជូនដំណឹងពីកង្វះ ORDER BY, ENUM និងភាពខុសគ្នានៃ upsert។",
    ],
    whenToUse: [
      "Use when integrating MySQL operational databases into a Microsoft SQL Server data warehouse or Azure SQL enterprise stack.",
      "ប្រើពេលបញ្ចូលមូលដ្ឋានទិន្នន័យ MySQL ទៅក្នុងឃ្លាំងទិន្នន័យ Microsoft SQL Server ឬប្រព័ន្ធ Azure SQL របស់ក្រុមហ៊ុន។",
    ],
    step: [
      "Paste MySQL SQL in source, configure targetVersion (e.g. 2022), and enable includeReportComment so manual T-SQL adjustments appear as SQL comments.",
      "បិទភ្ជាប់ MySQL SQL ក្នុង source កំណត់ targetVersion (ឧ. 2022) និងបើក includeReportComment ដើម្បីឃើញចំណុចកែ T-SQL ជាមតិយោបល់។",
    ],
    useCase: [
      "Translating a MySQL analytics query with backticks, TRUE flags, NOW(), and LIMIT 50 OFFSET 10 into T-SQL [brackets], 1, SYSUTCDATETIME(), and OFFSET/FETCH.",
      "បម្លែងសំណួរវិភាគ MySQL ដែលប្រើ backtick, TRUE, NOW() និង LIMIT 50 OFFSET 10 ទៅជា [ដង្កៀប], 1, SYSUTCDATETIME() និង OFFSET/FETCH។",
    ],
    bestPractice: [
      "Confirm every converted OFFSET/FETCH query includes an ORDER BY clause and upgrade VARCHAR columns storing Khmer text to NVARCHAR for full Unicode fidelity.",
      "ធានាថាសំណួរ OFFSET/FETCH នីមួយៗមាន ORDER BY ហើយប្រើ NVARCHAR សម្រាប់ជួរឈររក្សាទុកអក្សរខ្មែរលើ SQL Server។",
    ],
    security: [
      "Enforce encrypted TLS connections and contained database users on SQL Server instead of porting broad MySQL root-style privileges.",
      "ប្រើការតភ្ជាប់អ៊ិនគ្រីប TLS និងអ្នកប្រើកម្រិតមូលដ្ឋានទិន្នន័យលើ SQL Server ជំនួសការផ្ដល់សិទ្ធិទូលំទូលាយដូច root។",
    ],
    related: "sql-server-to-mysql",
    errorProblem: [
      "SQL Server fails to parse MySQL ON DUPLICATE KEY UPDATE or inline ENGINE=InnoDB table options.",
      "SQL Server មិនអាចដំណើរការ ON DUPLICATE KEY UPDATE ឬជម្រើសតារាង ENGINE=InnoDB របស់ MySQL បានទេ។",
    ],
    errorCause: [
      "T-SQL uses MERGE INTO for upsert behavior and stores table placement in filegroups rather than MySQL storage engine clauses.",
      "T-SQL ប្រើ MERGE INTO សម្រាប់ upsert និងមិនស្គាល់ពាក្យបញ្ជា ENGINE=InnoDB របស់ MySQL ឡើយ។",
    ],
    errorFix: [
      "Rewrite MySQL upserts using MERGE INTO ... WITH (HOLDLOCK) and let the DDL converter strip MySQL storage engine suffixes.",
      "សរសេរ upsert ឡើងវិញដោយប្រើ MERGE INTO ... WITH (HOLDLOCK) ហើយដកផ្នែក ENGINE=InnoDB ចេញពី CREATE TABLE។",
    ],
    verifyLabel: ["Run converted MySQL-to-SQL-Server script via sqlcmd", "សាកល្បងស្គ្រីបដែលបម្លែងលើ sqlcmd"],
    verifyCommand: "sqlcmd -S localhost -U sa -d WarehouseStage -b -i mysql-to-sqlserver.sql",
  },

  "sqlite-to-postgresql": {
    nameKh: "កម្មវិធីបម្លែង SQLite ទៅ PostgreSQL",
    overview: [
      "Upgrades embedded SQLite DDL and queries into strict PostgreSQL SQL, turning AUTOINCREMENT into IDENTITY, loose affinities into typed columns, and GROUP_CONCAT into STRING_AGG.",
      "បម្លែង DDL និងសំណួរ SQLite ទៅជា PostgreSQL ដោយប្ដូរ AUTOINCREMENT ជា IDENTITY កំណត់ប្រភេទជួរឈរតឹងរ៉ឹង និងប្ដូរ GROUP_CONCAT ជា STRING_AGG។",
    ],
    purpose: [
      "Help teams graduate prototypes and desktop/mobile SQLite databases to multi-user PostgreSQL servers with full type safety and MVCC concurrency.",
      "ជួយក្រុមអភិវឌ្ឍន៍ដំឡើងមូលដ្ឋានទិន្នន័យគំរូ SQLite ទៅជាម៉ាស៊ីនមេ PostgreSQL ដែលគាំទ្រអ្នកប្រើច្រើន និងប្រភេទទិន្នន័យតឹងរ៉ឹង។",
    ],
    whenToUse: [
      "Use when an application outgrows single-file SQLite write locks and needs concurrent server writes, extensions, or replication on PostgreSQL.",
      "ប្រើពេលកម្មវិធីលើសដែនកំណត់ការសរសេររបស់ SQLite ហើយត្រូវការការសរសេរព្រមគ្នា និង replication លើ PostgreSQL។",
    ],
    step: [
      "Paste exported SQLite DDL or queries into source, select PostgreSQL targetVersion (default 17), and toggle includeReportComment to inspect type refinements.",
      "បិទភ្ជាប់ DDL ឬសំណួរ SQLite ក្នុង source កំណត់ targetVersion របស់ PostgreSQL (លំនាំដើម 17) និងបើក includeReportComment ដើម្បីមើលការកែប្រភេទទិន្នន័យ។",
    ],
    useCase: [
      "Promoting a local prototype SQLite schema with INTEGER PRIMARY KEY AUTOINCREMENT and TEXT timestamps into PostgreSQL BIGINT IDENTITY and TIMESTAMPTZ.",
      "ដំឡើង schema គំរូ SQLite ដែលប្រើ INTEGER PRIMARY KEY AUTOINCREMENT និងពេលវេលាជា TEXT ទៅជា BIGINT IDENTITY និង TIMESTAMPTZ លើ PostgreSQL។",
    ],
    bestPractice: [
      "Clean dirty rows stored under SQLite dynamic typing before importing, since PostgreSQL rejects text values inside INTEGER or TIMESTAMP columns.",
      "សម្អាតទិន្នន័យខុសប្រភេទពី SQLite មុននាំចូល ព្រោះ PostgreSQL នឹងបដិសេធអក្សរដែលដាក់ក្នុងជួរឈរ INTEGER ឬ TIMESTAMP។",
    ],
    security: [
      "SQLite relies on OS file permissions whereas PostgreSQL requires role authentication and TLS; provision dedicated least-privilege roles before migration.",
      "SQLite ពឹងលើសិទ្ធិឯកសារប្រព័ន្ធប្រតិបត្តិការ ចំណែក PostgreSQL ត្រូវការ role និង TLS ដូច្នេះត្រូវកំណត់សិទ្ធិអ្នកប្រើឱ្យត្រឹមត្រូវមុនផ្ទេរ។",
    ],
    related: "postgresql-to-sqlite",
    errorProblem: [
      "PostgreSQL rejects SQLite INTEGER boolean comparisons (WHERE active = 1) after converting columns to BOOLEAN.",
      "PostgreSQL បដិសេធលក្ខខណ្ឌប្រៀបធៀបលេខ (WHERE active = 1) ក្រោយបម្លែងជួរឈរទៅជា BOOLEAN។",
    ],
    errorCause: [
      "SQLite stores booleans as 0/1 integers, while PostgreSQL forbids comparing a BOOLEAN column directly with an integer literal.",
      "SQLite រក្សាទុក boolean ជាលេខ 0/1 ប៉ុន្តែ PostgreSQL មិនអនុញ្ញាតឱ្យប្រៀបធៀប BOOLEAN ជាមួយលេខគត់ដោយផ្ទាល់ឡើយ។",
    ],
    errorFix: [
      "Update boolean predicates to WHERE active IS TRUE or WHERE active = TRUE after migrating the column type.",
      "កែលក្ខខណ្ឌទៅជា WHERE active IS TRUE ឬ WHERE active = TRUE បន្ទាប់ពីបម្លែងប្រភេទជួរឈរជា BOOLEAN។",
    ],
    verifyLabel: ["Load upgraded SQLite schema into PostgreSQL via psql", "សាកល្បង schema ដែលដំឡើងពី SQLite លើ psql"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -d app_prod_stage -f sqlite-to-postgresql.sql",
  },

  "postgresql-to-sqlite": {
    nameKh: "កម្មវិធីបម្លែង PostgreSQL ទៅ SQLite",
    overview: [
      "Downgrades PostgreSQL schemas and queries into lightweight SQLite SQL by mapping SERIAL, JSONB, UUID, :: casts, booleans, and STRING_AGG while flagging LATERAL or array features.",
      "បម្លែង schema និងសំណួរ PostgreSQL ទៅ SQLite ដោយប្ដូរ SERIAL, JSONB, UUID, ការបម្លែង ::, boolean និង STRING_AGG ព្រមទាំងសម្គាល់ LATERAL ឬ array។",
    ],
    purpose: [
      "Create fast, self-contained SQLite schemas from PostgreSQL production DDL for offline mobile caches, edge runtimes, and in-memory unit tests.",
      "បង្កើត schema SQLite ទម្ងន់ស្រាលពី PostgreSQL DDL សម្រាប់កម្មវិធីទូរស័ព្ទក្រៅបណ្ដាញ និងការធ្វើតេស្តក្នុងអង្គចងចាំ។",
    ],
    whenToUse: [
      "Use when building fast CI unit test suites in SQLite or bundling read-only reference snapshots from a PostgreSQL backend into a mobile app.",
      "ប្រើពេលបង្កើតតេស្តស្វ័យប្រវត្តិលឿនក្នុង SQLite ឬខ្ចប់ទិន្នន័យយោងពី PostgreSQL សម្រាប់កម្មវិធីទូរស័ព្ទ។",
    ],
    step: [
      "Paste PostgreSQL DDL or queries into source, set SQLite targetVersion (default 3.46), and check includeReportComment to catch unsupported PostgreSQL extensions.",
      "បិទភ្ជាប់ PostgreSQL DDL ឬសំណួរក្នុង source កំណត់ targetVersion របស់ SQLite (លំនាំដើម 3.46) និងធីក includeReportComment ដើម្បីដឹងលក្ខណៈមិនគាំទ្រ។",
    ],
    useCase: [
      "Generating an embedded SQLite cache schema from PostgreSQL tables that use TIMESTAMPTZ, UUID, and BOOLEAN so local integration tests run without Docker.",
      "បង្កើត schema SQLite ពីតារាង PostgreSQL ដែលមាន TIMESTAMPTZ, UUID និង BOOLEAN ដើម្បីរត់តេស្តក្នុងម៉ាស៊ីនដោយមិនចាំបាច់មាន Docker។",
    ],
    bestPractice: [
      "Run PRAGMA foreign_keys = ON; on every SQLite connection because SQLite leaves foreign key enforcement disabled by default.",
      "ដំណើរការ PRAGMA foreign_keys = ON; លើរាល់ការតភ្ជាប់ SQLite ព្រោះ SQLite បិទការផ្ទៀងផ្ទាត់ foreign key តាមលំនាំដើម។",
    ],
    security: [
      "Never bundle production PII tables into client-shipped SQLite files; scrub sensitive columns and consider SQLCipher encryption for local device storage.",
      "កុំខ្ចប់ទិន្នន័យផ្ទាល់ខ្លួនពី production ចូលឯកសារ SQLite លើឧបករណ៍អ្នកប្រើ ហើយពិចារណាអ៊ិនគ្រីបដោយ SQLCipher ពេលចាំបាច់។",
    ],
    related: "sqlite-to-postgresql",
    errorProblem: [
      "SQLite fails when executing PostgreSQL JOIN LATERAL queries or schema-qualified public.table DDL.",
      "SQLite ជួបកំហុសពេលដំណើរការ JOIN LATERAL ឬតារាងដែលមានឈ្មោះ schema ដូចជា public.table។",
    ],
    errorCause: [
      "SQLite does not support LATERAL subqueries and uses ATTACHed database aliases rather than PostgreSQL namespaces.",
      "SQLite មិនគាំទ្រ LATERAL subquery ទេ ហើយប្រើឈ្មោះ database ដែលបាន ATTACH ជំនួស namespace របស់ PostgreSQL។",
    ],
    errorFix: [
      "Rewrite LATERAL joins as correlated subqueries or CTEs and drop the public. schema qualifier from CREATE TABLE statements.",
      "សរសេរ LATERAL join ជា correlated subquery ឬ CTE ហើយលុបបុព្វបទ public. ចេញពី CREATE TABLE។",
    ],
    verifyLabel: ["Verify converted schema inside an in-memory SQLite CLI session", "ផ្ទៀងផ្ទាត់ schema ក្នុងកម្មវិធីបញ្ជា sqlite3"],
    verifyCommand: "sqlite3 :memory: 'PRAGMA foreign_keys=ON;' '.read postgresql-to-sqlite.sql'",
  },

  "sqlite-to-mysql": {
    nameKh: "កម្មវិធីបម្លែង SQLite ទៅ MySQL",
    overview: [
      "Transforms SQLite DDL and queries into MySQL syntax, converting AUTOINCREMENT to AUTO_INCREMENT, double quotes to backticks, and flagging ON CONFLICT and RETURNING gaps.",
      "បម្លែង DDL និងសំណួរ SQLite ទៅ MySQL ដោយប្ដូរ AUTOINCREMENT ជា AUTO_INCREMENT សញ្ញាដកស្រង់ពីរជា backtick និងសម្គាល់ ON CONFLICT ឬ RETURNING។",
    ],
    purpose: [
      "Promote single-file SQLite schemas into production MySQL databases with explicit column widths, InnoDB keys, and compatible upsert/aggregation patterns.",
      "ដំឡើង schema SQLite ឯកសារតែមួយទៅជាមូលដ្ឋានទិន្នន័យ MySQL សម្រាប់ផលិតកម្មជាមួយប្រវែងជួរឈរច្បាស់លាស់ និងវាក្យសម្ពន្ធឆបគ្នា។",
    ],
    whenToUse: [
      "Use when moving a small PHP, Python, or Node.js app from local SQLite storage onto shared or managed MySQL 8.4 servers.",
      "ប្រើពេលផ្ទេរកម្មវិធី PHP, Python ឬ Node.js ពី SQLite ក្នុងម៉ាស៊ីនទៅកាន់ម៉ាស៊ីនមេ MySQL 8.4។",
    ],
    step: [
      "Paste SQLite statements into source, choose MySQL targetVersion (default 8.4), and turn on includeReportComment to view ON CONFLICT rewrite suggestions.",
      "បិទភ្ជាប់ពាក្យបញ្ជា SQLite ក្នុង source កំណត់ targetVersion របស់ MySQL (លំនាំដើម 8.4) និងបើក includeReportComment ដើម្បីមើលការណែនាំកែ ON CONFLICT។",
    ],
    useCase: [
      "Converting a SQLite CMS database with untyped TEXT primary keys and ON CONFLICT(slug) DO UPDATE into MySQL VARCHAR(255) indexed keys and ON DUPLICATE KEY UPDATE.",
      "បម្លែងមូលដ្ឋានទិន្នន័យ CMS ពីជួរឈរ TEXT និង ON CONFLICT(slug) របស់ SQLite ទៅជា VARCHAR(255) និង ON DUPLICATE KEY UPDATE លើ MySQL។",
    ],
    bestPractice: [
      "Specify bounded VARCHAR lengths for indexed string columns because MySQL forbids indexing unbounded TEXT columns without prefix lengths.",
      "កំណត់ប្រវែង VARCHAR ច្បាស់លាស់សម្រាប់ជួរឈរអក្សរដែលមានសន្ទស្សន៍ ព្រោះ MySQL មិនអនុញ្ញាតឱ្យបង្កើតសន្ទស្សន៍លើ TEXT ដោយគ្មានប្រវែងបុព្វបទទេ។",
    ],
    security: [
      "Configure MySQL TLS transport and dedicated per-app credentials when graduating from local SQLite files to networked TCP database access.",
      "កំណត់ការតភ្ជាប់ TLS និងគណនីកម្មវិធីដាច់ដោយឡែកលើ MySQL ពេលផ្លាស់ប្ដូរពីឯកសារ SQLite មកការតភ្ជាប់តាមបណ្ដាញ TCP។",
    ],
    related: "mysql-to-sqlite",
    errorProblem: [
      "MySQL fails with error 1170 when a converted SQLite TEXT column is declared PRIMARY KEY or UNIQUE.",
      "MySQL បង្ហាញកំហុស 1170 ពេលជួរឈរ TEXT ដែលបម្លែងពី SQLite ត្រូវបានកំណត់ជា PRIMARY KEY ឬ UNIQUE។",
    ],
    errorCause: [
      "InnoDB requires a fixed maximum key length, which unbounded TEXT columns do not declare.",
      "InnoDB តម្រូវឱ្យសោមានប្រវែងអតិបរមាច្បាស់លាស់ ដែលជួរឈរ TEXT គ្មានដែនកំណត់មិនអាចផ្ដល់ឱ្យបានទេ។",
    ],
    errorFix: [
      "Change indexed TEXT columns to VARCHAR(191) or VARCHAR(255) before executing the CREATE TABLE statement in MySQL.",
      "ប្ដូរជួរឈរ TEXT ដែលជាសោទៅជា VARCHAR(191) ឬ VARCHAR(255) មុនដំណើរការ CREATE TABLE លើ MySQL។",
    ],
    verifyLabel: ["Test converted SQLite-to-MySQL DDL with mysql client", "សាកល្បង DDL ដែលបម្លែងពី SQLite ក្នុង mysql client"],
    verifyCommand: "mysql -u root -p --database=sqlite_import_test < sqlite-to-mysql.sql",
  },

  "mysql-to-sqlite": {
    nameKh: "កម្មវិធីបម្លែង MySQL ទៅ SQLite",
    overview: [
      "Converts MySQL schema dumps into portable single-file SQLite syntax by stripping InnoDB attributes, rewriting AUTO_INCREMENT primary keys, and flagging ENUM constraints.",
      "បម្លែងឯកសារ schema MySQL ទៅជា SQLite ឯកសារតែមួយដោយដកលក្ខណៈ InnoDB កែសោ AUTO_INCREMENT និងសម្គាល់ ENUM។",
    ],
    purpose: [
      "Generate portable single-file SQLite schemas from MySQL dumps so developers can run offline demos, CLI utilities, or fast local tests.",
      "បង្កើត schema SQLite ឯកសារតែមួយពី MySQL ដើម្បីឱ្យអ្នកអភិវឌ្ឍន៍រត់កម្មវិធីក្រៅបណ្ដាញ ឬធ្វើតេស្តលឿនក្នុងម៉ាស៊ីនផ្ទាល់ខ្លួន។",
    ],
    whenToUse: [
      "Use when exporting a subset of a MySQL web database into a portable SQLite file for desktop apps, browser WASM demos, or CI fixtures.",
      "ប្រើពេលនាំចេញផ្នែកខ្លះនៃមូលដ្ឋានទិន្នន័យ MySQL ទៅជាឯកសារ SQLite សម្រាប់កម្មវិធីកុំព្យូទ័រ ឬតេស្ត CI។",
    ],
    step: [
      "Paste MySQL DDL or DML in source, confirm SQLite targetVersion (default 3.46), and check includeReportComment to review ENUM and upsert conversions.",
      "បិទភ្ជាប់ MySQL DDL ឬ DML ក្នុង source ពិនិត្យ targetVersion របស់ SQLite (លំនាំដើម 3.46) និងធីក includeReportComment ដើម្បីមើលការកែ ENUM និង upsert។",
    ],
    useCase: [
      "Stripping MySQL ENGINE=InnoDB and CHARSET=utf8mb4 clauses while converting IFNULL, NOW(), and ENUM status fields into clean SQLite CHECK-constrained tables.",
      "ដក ENGINE=InnoDB និង CHARSET=utf8mb4 ចេញ ព្រមទាំងបម្លែង IFNULL, NOW() និង ENUM ទៅជាតារាង SQLite ដែលមាន CHECK constraint។",
    ],
    bestPractice: [
      "Enable WAL journal mode (PRAGMA journal_mode = WAL;) on the resulting SQLite database if local tools read and write concurrently.",
      "បើករបៀប WAL (PRAGMA journal_mode = WAL;) លើមូលដ្ឋានទិន្នន័យ SQLite ប្រសិនបើមានការអាន និងសរសេរព្រមគ្នា។",
    ],
    security: [
      "Strip MySQL user-grant statements and redact customer contact columns before distributing converted SQLite snapshots to developer laptops.",
      "លុបពាក្យបញ្ជាសិទ្ធិអ្នកប្រើ MySQL និងបិទបាំងទិន្នន័យអតិថិជនមុនចែកចាយឯកសារ SQLite ទៅម៉ាស៊ីនអ្នកអភិវឌ្ឍន៍។",
    ],
    related: "sqlite-to-mysql",
    errorProblem: [
      "SQLite rejects MySQL UNSIGNED attributes or ON UPDATE CURRENT_TIMESTAMP column clauses.",
      "SQLite បដិសេធពាក្យគន្លឹះ UNSIGNED ឬ ON UPDATE CURRENT_TIMESTAMP របស់ MySQL។",
    ],
    errorCause: [
      "SQLite stores all integers as signed 64-bit values and implements auto-updating timestamps through AFTER UPDATE triggers instead of column modifiers.",
      "SQLite រក្សាទុកលេខគត់ជា 64-bit មានសញ្ញា ហើយប្រើ trigger AFTER UPDATE ជំនួស ON UPDATE CURRENT_TIMESTAMP។",
    ],
    errorFix: [
      "Add CHECK (col >= 0) for non-negative integers and create an AFTER UPDATE trigger to refresh updated_at automatically.",
      "បន្ថែម CHECK (col >= 0) សម្រាប់លេខមិនអវិជ្ជមាន និងបង្កើត trigger AFTER UPDATE ដើម្បីធ្វើបច្ចុប្បន្នភាព updated_at។",
    ],
    verifyLabel: ["Verify converted MySQL schema in sqlite3", "ផ្ទៀងផ្ទាត់ schema ដែលបម្លែងពី MySQL ក្នុង sqlite3"],
    verifyCommand: "sqlite3 /tmp/converted.db '.read mysql-to-sqlite.sql' '.schema'",
  },

  "database-data-type-converter": {
    nameKh: "កម្មវិធីបម្លែងប្រភេទទិន្នន័យមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Maps any single SQL column type into its canonical equivalent across PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, SQLite, and Standard SQL.",
      "បម្លែងប្រភេទទិន្នន័យជួរឈរ SQL ណាមួយទៅជាប្រភេទសមមូលលើ PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, SQLite និង Standard SQL។",
    ],
    purpose: [
      "Eliminate guesswork when choosing equivalent precision, character semantics, UUID storage, or JSON column types across heterogeneous database engines.",
      "លុបបំបាត់ការស្មានខុសពេលជ្រើសរើសប្រភេទលេខទសភាគ អក្សរ UUID ឬ JSON ដែលសមមូលគ្នារវាងម៉ាស៊ីនមូលដ្ឋានទិន្នន័យផ្សេងៗ។",
    ],
    whenToUse: [
      "Use during schema design reviews, ORM entity mapping, or ETL pipeline specification when one data model must target multiple SQL vendors.",
      "ប្រើពេលពិនិត្យការរចនា schema ផ្គូផ្គង ORM ឬកំណត់បំពង់ ETL ដែលត្រូវដំណើរការលើម៉ាស៊ីន SQL ច្រើនប្រភេទ។",
    ],
    step: [
      "Enter a column type in dataType (for example TIMESTAMPTZ or VARCHAR(255)), choose targetDialect, and refine targetVersion to see version-aware mappings across all engines.",
      "បញ្ចូលប្រភេទជួរឈរក្នុង dataType (ឧ. TIMESTAMPTZ ឬ VARCHAR(255)) ជ្រើស targetDialect និងកំណត់ targetVersion ដើម្បីមើលការផ្គូផ្គងគ្រប់ម៉ាស៊ីន។",
    ],
    useCase: [
      "Checking how PostgreSQL UUID and NUMERIC(14,2) translate to Oracle RAW(16)/NUMBER(14,2), SQL Server UNIQUEIDENTIFIER/DECIMAL(14,2), and MySQL CHAR(36)/DECIMAL(14,2).",
      "ពិនិត្យការបម្លែង UUID និង NUMERIC(14,2) របស់ PostgreSQL ទៅជា RAW(16)/NUMBER លើ Oracle, UNIQUEIDENTIFIER លើ SQL Server និង CHAR(36) លើ MySQL។",
    ],
    bestPractice: [
      "Prefer exact DECIMAL/NUMERIC types for monetary amounts instead of binary FLOAT/DOUBLE across every dialect to avoid rounding drift.",
      "ជ្រើសប្រភេទ DECIMAL/NUMERIC សម្រាប់ទិន្នន័យហិរញ្ញវត្ថុជំនួស FLOAT/DOUBLE លើគ្រប់ dialect ដើម្បីជៀសវាងកំហុសបង្គត់លេខ។",
    ],
    security: [
      "Size string columns deliberately and avoid arbitrary unbounded types on indexed authentication identifiers to prevent index bloat and DoS payloads.",
      "កំណត់ទំហំជួរឈរអក្សរឱ្យសមស្រប និងជៀសវាងប្រភេទគ្មានដែនកំណត់លើជួរឈរសម្គាល់ការចូលប្រើ ដើម្បីការពារការបំពេញទិន្នន័យលើសលប់។",
    ],
    related: "sql-data-type-validator",
    errorProblem: [
      "Target database rejects or silently alters precision when an unmapped vendor alias is copied verbatim.",
      "មូលដ្ឋានទិន្នន័យគោលដៅបដិសេធ ឬផ្លាស់ប្ដូរភាពជាក់លាក់ពេលចម្លងឈ្មោះប្រភេទទិន្នន័យផ្ដាច់មុខដោយផ្ទាល់។",
    ],
    errorCause: [
      "Vendor-specific names like MONEY, TINYINT(1), or VARCHAR2 carry incompatible byte scales or do not exist outside their native engine.",
      "ឈ្មោះផ្ដាច់មុខដូចជា MONEY, TINYINT(1) ឬ VARCHAR2 មានទំហំខុសគ្នា ឬគ្មានក្នុងម៉ាស៊ីនមូលដ្ឋានទិន្នន័យផ្សេង។",
    ],
    errorFix: [
      "Inspect the returned note field and confirm precision, byte vs character length, and targetVersion before finalizing your DDL.",
      "ពិនិត្យកំណត់សម្គាល់ note ក្នុងលទ្ធផល និងផ្ទៀងផ្ទាត់ប្រវែងតួអក្សរ និង targetVersion មុនបញ្ចប់ DDL។",
    ],
    verifyLabel: ["Inspect a mapped column type using psql \\d on a test table", "ពិនិត្យប្រភេទជួរឈរដែលបានបម្លែងដោយ psql"],
    verifyCommand: "psql -d postgres -c \"SELECT pg_typeof(CAST('123.45' AS NUMERIC(12,2)));\"",
  },

  "database-function-converter": {
    nameKh: "កម្មវិធីបម្លែងអនុគមន៍ SQL",
    overview: [
      "Translates built-in SQL scalar and aggregate functions between dialects using a curated cross-engine matrix covering dates, strings, nulls, JSON, and UUIDs.",
      "បម្លែងអនុគមន៍ SQL សំខាន់ៗរវាង dialect ផ្សេងៗដោយផ្អែកលើតារាងផ្គូផ្គងសម្រាប់កាលបរិច្ឆេទ អក្សរ តម្លៃ NULL, JSON និង UUID។",
    ],
    purpose: [
      "Look up exact cross-dialect replacements for vendor functions like NVL, GETDATE, GROUP_CONCAT, SUBSTR, or GEN_RANDOM_UUID alongside the ANSI standard form.",
      "ស្វែងរកអនុគមន៍ជំនួសត្រឹមត្រូវរវាង dialect ដូចជា NVL, GETDATE, GROUP_CONCAT, SUBSTR ឬ GEN_RANDOM_UUID រួមជាមួយទម្រង់ ANSI ស្ដង់ដារ។",
    ],
    whenToUse: [
      "Use when rewriting stored views, BI calculated fields, or ORM raw queries so they execute identically across two different database engines.",
      "ប្រើពេលសរសេរឡើងវិញនូវ view, វាលគណនាក្នុង BI ឬ raw SQL ក្នុង ORM ដើម្បីឱ្យដំណើរការដូចគ្នាលើម៉ាស៊ីនពីរផ្សេងគ្នា។",
    ],
    step: [
      "Type a function name or concept in functionQuery (e.g. COALESCE, date_add, or uuid), then select sourceDialect and targetDialect to compare equivalents.",
      "វាយឈ្មោះអនុគមន៍ ឬគោលគំនិតក្នុង functionQuery (ឧ. COALESCE, date_add ឬ uuid) រួចជ្រើស sourceDialect និង targetDialect ដើម្បីប្រៀបធៀប។",
    ],
    useCase: [
      "Replacing Oracle NVL, SYSDATE, and LISTAGG expressions in a financial report with PostgreSQL COALESCE, CURRENT_TIMESTAMP, and STRING_AGG.",
      "ជំនួសអនុគមន៍ NVL, SYSDATE និង LISTAGG របស់ Oracle ក្នុងរបាយការណ៍ហិរញ្ញវត្ថុដោយ COALESCE, CURRENT_TIMESTAMP និង STRING_AGG លើ PostgreSQL។",
    ],
    bestPractice: [
      "Favor ANSI-standard functions such as COALESCE, CURRENT_TIMESTAMP, and EXTRACT whenever available so queries remain portable without dialect forks.",
      "ផ្ដល់អាទិភាពដល់អនុគមន៍ស្ដង់ដារ ANSI ដូចជា COALESCE, CURRENT_TIMESTAMP និង EXTRACT ដើម្បីឱ្យសំណួរងាយស្រួលផ្ទេររវាងម៉ាស៊ីន។",
    ],
    security: [
      "Avoid wrapping indexed columns in unnecessary runtime functions inside WHERE clauses, which disables index seeks and can enable algorithmic query slowdowns.",
      "ជៀសវាងរុំជួរឈរដែលមានសន្ទស្សន៍ដោយអនុគមន៍ក្នុង WHERE ព្រោះវាធ្វើឱ្យមិនអាចប្រើសន្ទស្សន៍ និងបង្កការយឺតយ៉ាវធ្ងន់ធ្ងរ។",
    ],
    related: "sql-functions-reference",
    errorProblem: [
      "Converted function compiles on the target engine but returns unexpected NULLs or swapped argument positions.",
      "អនុគមន៍ដែលបានបម្លែងដំណើរការបាន ប៉ុន្តែត្រឡប់តម្លៃ NULL ខុសរំពឹងទុក ឬលំដាប់ប៉ារ៉ាម៉ែត្របញ្ច្រាសគ្នា។",
    ],
    errorCause: [
      "Functions like DATEADD vs DATE_ADD or CHARINDEX vs POSITION/INSTR accept arguments in different orders and handle NULL operands differently.",
      "អនុគមន៍ដូចជា DATEADD ទល់នឹង DATE_ADD ឬ CHARINDEX ទល់នឹង POSITION មានលំដាប់ប៉ារ៉ាម៉ែត្រ និងការដោះស្រាយ NULL ខុសគ្នា។",
    ],
    errorFix: [
      "Check parameter order and NULL propagation behavior with a quick SELECT smoke test against the target engine before deploying.",
      "សាកល្បងលំដាប់ប៉ារ៉ាម៉ែត្រ និងឥរិយាបថ NULL ដោយសំណួរ SELECT ខ្លីលើម៉ាស៊ីនគោលដៅមុនដាក់ប្រើប្រាស់។",
    ],
    verifyLabel: ["Verify translated scalar function output directly in sqlite3", "ផ្ទៀងផ្ទាត់លទ្ធផលអនុគមន៍ផ្ទាល់ក្នុង sqlite3"],
    verifyCommand: "sqlite3 :memory: \"SELECT COALESCE(NULL, 'fallback'), LENGTH('Khmer');\"",
  },

  "database-dialect-comparison": {
    nameKh: "ឧបករណ៍ប្រៀបធៀបភាសា SQL Dialect",
    overview: [
      "Generates a side-by-side capability matrix comparing quoting rules, identity syntax, pagination, upserts, booleans, RLS, data types, and functions for any two SQL dialects.",
      "បង្កើតតារាងប្រៀបធៀបសមត្ថភាពទល់មុខគ្នាសម្រាប់ dialect ពីរ រួមមានសញ្ញាដកស្រង់ identity ការបែងចែកទំព័រ upsert, RLS ប្រភេទទិន្នន័យ និងអនុគមន៍។",
    ],
    purpose: [
      "Give architects and engineering leads an instant, accurate reference matrix when evaluating database engine selection or multi-dialect migration scope.",
      "ផ្ដល់តារាងយោងរហ័ស និងច្បាស់លាស់សម្រាប់ស្ថាបត្យករប្រព័ន្ធពេលជ្រើសរើសម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ ឬវាយតម្លៃទំហំការងារផ្ទេរ។",
    ],
    whenToUse: [
      "Use during architecture decision records (ADRs), RFP technical reviews, or onboarding engineers transitioning between two SQL platforms.",
      "ប្រើពេលសរសេរឯកសារសម្រេចចិត្តស្ថាបត្យកម្ម (ADR) ឬបណ្ដុះបណ្ដាលវិស្វករដែលផ្លាស់ប្ដូររវាងម៉ាស៊ីន SQL ពីរផ្សេងគ្នា។",
    ],
    step: [
      "Choose leftDialect (e.g. postgresql) and rightDialect (e.g. mysql or oracle) to inspect feature parity, type mappings, and function differences side by side.",
      "ជ្រើស leftDialect (ឧ. postgresql) និង rightDialect (ឧ. mysql ឬ oracle) ដើម្បីប្រៀបធៀបលក្ខណៈពិសេស ប្រភេទទិន្នន័យ និងអនុគមន៍ទល់មុខគ្នា។",
    ],
    useCase: [
      "Comparing PostgreSQL versus MariaDB support for RETURNING clauses, materialized views, FULL OUTER JOIN, and Row-Level Security before selecting a stack.",
      "ប្រៀបធៀបការគាំទ្រ RETURNING, materialized view, FULL OUTER JOIN និង Row-Level Security រវាង PostgreSQL និង MariaDB មុនសម្រេចចិត្តជ្រើសរើស។",
    ],
    bestPractice: [
      "Cross-check feature parity against your exact engine minor version, since recent releases such as Oracle 23ai or SQLite 3.35+ closed several historical gaps.",
      "ផ្ទៀងផ្ទាត់សមត្ថភាពជាមួយកំណែម៉ាស៊ីនពិតប្រាកដ ព្រោះកំណែថ្មីៗដូចជា Oracle 23ai ឬ SQLite 3.35+ បានបន្ថែមលក្ខណៈថ្មីជាច្រើន។",
    ],
    security: [
      "Factor native Row-Level Security, audit logging, and password hashing defaults into your engine comparison before committing to a database vendor.",
      "ពិចារណាលើសមត្ថភាព Row-Level Security ការកត់ត្រា audit និងប្រព័ន្ធអ៊ិនគ្រីបពាក្យសម្ងាត់ក្នុងការប្រៀបធៀបមុនជ្រើសរើសម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ។",
    ],
    related: "sql-compatibility-checker",
    errorProblem: [
      "Teams assume two SQL dialects share identical upsert or materialized view support and hit late-stage integration blockers.",
      "ក្រុមការងារសន្មតថា dialect ពីរគាំទ្រ upsert ឬ materialized view ដូចគ្នា ហើយជួបឧបសគ្គធំពេលដាក់បញ្ចូលប្រព័ន្ធ។",
    ],
    errorCause: [
      "Core SQL extensions like RETURNING, RLS, and FULL OUTER JOIN vary substantially across vendors despite similar SELECT syntax.",
      "លក្ខណៈបន្ថែមដូចជា RETURNING, RLS និង FULL OUTER JOIN ខុសគ្នាខ្លាំងរវាងម៉ាស៊ីននីមួយៗ ទោះបី SELECT មើលទៅស្រដៀងគ្នាក៏ដោយ។",
    ],
    errorFix: [
      "Run this comparison matrix during design kickoff and document explicit workarounds for every false feature flag.",
      "ដំណើរការតារាងប្រៀបធៀបនេះតាំងពីដំណាក់កាលរចនា និងកត់ត្រាដំណោះស្រាយជំនួសសម្រាប់គ្រប់លក្ខណៈដែលមិនគាំទ្រ។",
    ],
    verifyLabel: ["Confirm live server version capabilities via mysql CLI", "ពិនិត្យកំណែម៉ាស៊ីនមេជាក់ស្ដែងតាមរយៈ mysql CLI"],
    verifyCommand: 'mysql -u root -p -e "SELECT VERSION(), @@sql_mode;"',
  },

  // ── Group 7: Data Generation & Processing (15) ────────────────────────────
  "sql-sample-data-generator": {
    nameKh: "កម្មវិធីបង្កើតទិន្នន័យគំរូ SQL",
    overview: [
      "Parses CREATE TABLE DDL and produces small, human-readable INSERT statements ordered from parent to child tables with valid foreign key references.",
      "ញែក CREATE TABLE DDL និងបង្កើតពាក្យបញ្ជា INSERT គំរូខ្នាតតូចដែលតម្រៀបពីតារាងមេទៅតារាងកូន ដោយរក្សាភាពត្រឹមត្រូវនៃ foreign key។",
    ],
    purpose: [
      "Populate fresh tutorial, demo, or documentation schemas quickly using deterministic seeded values and optional English or Khmer person and city names.",
      "បំពេញទិន្នន័យគំរូរហ័សសម្រាប់មេរៀន ការបង្ហាញប្រព័ន្ធ ឬឯកសារបច្ចេកទេស ដោយប្រើលេខ seed ដដែលៗ និងឈ្មោះមនុស្ស ឬខេត្តក្រុងអង់គ្លេស-ខ្មែរ។",
    ],
    whenToUse: [
      "Use when preparing a crisp 5-row demo database for stakeholder walkthroughs, README examples, or interactive SQL training workshops.",
      "ប្រើពេលរៀបចំមូលដ្ឋានទិន្នន័យគំរូ 5 ជួរដេកសម្រាប់បង្ហាញអតិថិជន ឯកសារ README ឬសិក្ខាសាលាបង្រៀន SQL។",
    ],
    step: [
      "Paste your schema DDL into source, choose dialect, adjust rows (default 5) and seed (default 42), and pick locale (en or kh) for localized names and cities.",
      "បិទភ្ជាប់ schema DDL ក្នុង source ជ្រើស dialect កំណត់ rows (លំនាំដើម 5) និង seed (លំនាំដើម 42) រួចជ្រើស locale (en ឬ kh) សម្រាប់ឈ្មោះ និងទីក្រុង។",
    ],
    useCase: [
      "Generating linked customers and orders sample rows featuring Phnom Penh, Siem Reap, and Battambang addresses for a Cambodian e-commerce demo.",
      "បង្កើតជួរដេកគំរូតារាង customers និង orders ភ្ជាប់គ្នាដោយមានឈ្មោះខ្មែរ និងខេត្តក្រុងភ្នំពេញ សៀមរាប និងបាត់ដំបងសម្រាប់បង្ហាញប្រព័ន្ធ។",
    ],
    bestPractice: [
      "Commit the chosen seed number in your project README so every teammate regenerates identical sample datasets across machines.",
      "រក្សាទុកលេខ seed ក្នុងឯកសារ README របស់គម្រោង ដើម្បីឱ្យសមាជិកក្រុមទាំងអស់បង្កើតទិន្នន័យគំរូដូចគ្នាបេះបិទ។",
    ],
    security: [
      "Synthetic sample data eliminates the temptation to copy real customer backups into developer laptops or public screenshots.",
      "ការប្រើទិន្នន័យគំរូសិប្បនិម្មិតជួយជៀសវាងការចម្លងទិន្នន័យអតិថិជនពិតមកម៉ាស៊ីនអ្នកអភិវឌ្ឍន៍ ឬរូបភាពបង្ហាញសាធារណៈ។",
    ],
    related: "sql-mock-data-generator",
    errorProblem: [
      "Tool reports NO_DDL_TABLES when given raw SELECT statements or incomplete table snippets.",
      "ឧបករណ៍រាយការណ៍ NO_DDL_TABLES ពេលបញ្ចូលសំណួរ SELECT ឬកំណាត់តារាងមិនពេញលេញ។",
    ],
    errorCause: [
      "Sample generation inspects CREATE TABLE column definitions, data types, and REFERENCES clauses to infer values.",
      "ការបង្កើតទិន្នន័យគំរូត្រូវការ CREATE TABLE ដើម្បីអានឈ្មោះជួរឈរ ប្រភេទទិន្នន័យ និង foreign key REFERENCES។",
    ],
    errorFix: [
      "Provide complete CREATE TABLE (...); blocks including column types and primary/foreign key constraints in source.",
      "បញ្ចូលពាក្យបញ្ជា CREATE TABLE (...); ពេញលេញរួមទាំងប្រភេទជួរឈរ និងសោ primary/foreign key ក្នុងប្រអប់ source។",
    ],
    verifyLabel: ["Load generated sample rows into an in-memory SQLite database", "សាកល្បងបញ្ចូលទិន្នន័យគំរូក្នុង SQLite"],
    verifyCommand: "sqlite3 :memory: 'PRAGMA foreign_keys=ON;' '.read schema.sql' '.read sample-data.sql'",
  },

  "sql-mock-data-generator": {
    nameKh: "កម្មវិធីបង្កើតទិន្នន័យក្លែងក្លាយ SQL",
    overview: [
      "Synthesizes realistic multi-table mock INSERT batches (10 rows per table by default) honoring enums, nullable distributions, UUIDs, phone numbers, and foreign keys.",
      "បង្កើតទិន្នន័យក្លែងក្លាយច្រើនតារាងជាបាច់ INSERT (លំនាំដើម 10 ជួរដេកក្នុងមួយតារាង) ដោយគោរព ENUM ភាពអាច NULL, UUID, លេខទូរស័ព្ទ និង foreign key។",
    ],
    purpose: [
      "Feed local staging APIs, pagination screens, and BI dashboards with lifelike mock records without waiting for anonymized production dumps.",
      "ផ្គត់ផ្គង់ទិន្នន័យក្លែងក្លាយដូចពិតដល់ API សាកល្បង អេក្រង់បែងចែកទំព័រ និងផ្ទាំង BI ដោយមិនចាំបាច់រង់ចាំទិន្នន័យពី production។",
    ],
    whenToUse: [
      "Use when front-end and backend teams need populated multi-table staging environments to verify filtering, sorting, and search UIs.",
      "ប្រើពេលក្រុម frontend និង backend ត្រូវការទិន្នន័យច្រើនតារាងក្នុង staging ដើម្បីសាកល្បងការត្រង តម្រៀប និងស្វែងរក។",
    ],
    step: [
      "Drop your DDL into source, set dialect, tune rows (up to 500 per table) and seed (default 1337), and switch locale between en and kh.",
      "បញ្ចូល DDL ក្នុង source ជ្រើស dialect កំណត់ rows (អតិបរមា 500 ក្នុងមួយតារាង) និង seed (លំនាំដើម 1337) ហើយជ្រើស locale រវាង en ឬ kh។",
    ],
    useCase: [
      "Seeding 100 mock invoices, payments, and customer profiles with +855 phone patterns and KHR/USD currencies to test dashboard charts.",
      "បង្កើតវិក្កយបត្រ ការទូទាត់ និងប្រវត្តិរូបអតិថិជនក្លែងក្លាយ 100 ជួរដេកដែលមានលេខ +855 និងរូបិយប័ណ្ណ KHR/USD សម្រាប់សាកល្បងក្រាហ្វ។",
    ],
    bestPractice: [
      "Generate mock emails strictly under @example.com so background notification workers never accidentally send emails to real people.",
      "ប្រើអ៊ីមែលក្លែងក្លាយក្រោម @example.com ជានិច្ច ដើម្បីកុំឱ្យប្រព័ន្ធផ្ញើសារដោយស្វ័យប្រវត្តិផ្ញើទៅមនុស្សពិតប្រាកដ។",
    ],
    security: [
      "Disable outbound webhook and email dispatchers in mock staging environments even when records use synthetic @example.com addresses.",
      "បិទសេវាផ្ញើ webhook និងអ៊ីមែលចេញក្រៅក្នុងបរិស្ថាន staging ទោះបីទិន្នន័យប្រើអាសយដ្ឋានក្លែងក្លាយ @example.com ក៏ដោយ។",
    ],
    related: "sql-database-seed-generator",
    errorProblem: [
      "Foreign key constraint violation occurs when inserting mock rows into a database with pre-existing parent IDs.",
      "កើតមានកំហុស foreign key constraint ពេលបញ្ចូលទិន្នន័យក្លែងក្លាយចូលមូលដ្ឋានទិន្នន័យដែលមានទិន្នន័យមុនស្រាប់។",
    ],
    errorCause: [
      "Primary keys start at 1 per table and collide with previously seeded rows or external parent tables absent from the pasted DDL.",
      "សោចម្បងចាប់ផ្ដើមពី 1 ដែលអាចជាន់គ្នានឹងទិន្នន័យចាស់ ឬតារាងមេដែលមិនបានបញ្ចូលក្នុង DDL។",
    ],
    errorFix: [
      "Include all referenced parent CREATE TABLE definitions together in source and run mock inserts against a freshly reset staging schema.",
      "បញ្ចូល CREATE TABLE របស់តារាងមេទាំងអស់រួមគ្នាក្នុង source ហើយដំណើរការលើ staging schema ដែលបានសម្អាតថ្មី។",
    ],
    verifyLabel: ["Import mock seed batch into PostgreSQL staging database", "នាំចូលទិន្នន័យក្លែងក្លាយទៅ PostgreSQL staging"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -d staging_mock -f mock-data.sql",
  },

  "sql-test-data-generator": {
    nameKh: "កម្មវិធីបង្កើតទិន្នន័យសាកល្បងករណីគែម SQL",
    overview: [
      "Produces automated QA fixture INSERTs from table DDL and appends a boundary edge-case row containing NULLs, zero amounts, false booleans, apostrophes, and Khmer Unicode text.",
      "បង្កើតទិន្នន័យតេស្ត QA ពី DDL ដោយបន្ថែមជួរដេកករណីគែមដែលមាន NULL, លេខ 0, តម្លៃ false, សញ្ញាបន្តក់ និងអក្សរខ្មែរ Unicode។",
    ],
    purpose: [
      "Catch escaping bugs, null-handling crashes, UTF-8 encoding truncations, and zero-division defects early in integration test pipelines.",
      "រកឱ្យឃើញកំហុសការពារសញ្ញាដកស្រង់ កំហុស NULL ការខូចអក្សរ UTF-8 និងការចែកនឹងសូន្យតាំងពីដំណាក់កាលតេស្ត។",
    ],
    whenToUse: [
      "Use when authoring CI integration tests, API serialization suites, or regression checks for internationalized Khmer and apostrophe inputs.",
      "ប្រើពេលសរសេរតេស្ត CI សាកល្បងការបម្លែង JSON ឬផ្ទៀងផ្ទាត់ការគាំទ្រអក្សរខ្មែរ និងឈ្មោះដែលមានសញ្ញាបន្តក់ដូចជា O'Connor។",
    ],
    step: [
      "Paste table DDL into source, pick dialect, set seed (default 77), and keep includeEdgeCases enabled to emit the boundary stress-test tuple.",
      "បិទភ្ជាប់ DDL ក្នុង source ជ្រើស dialect កំណត់ seed (លំនាំដើម 77) និងបើក includeEdgeCases ដើម្បីបង្កើតជួរដេកសាកល្បងករណីគែម។",
    ],
    useCase: [
      "Verifying that a billing export handles NULL optional notes, 0.00 totals, and customer names like O'Connor ខ្មែរ without breaking SQL or CSV escaping.",
      "ផ្ទៀងផ្ទាត់ថារបាយការណ៍វិក្កយបត្រអាចដំណើរការជាមួយកំណត់ចំណាំ NULL ទឹកប្រាក់ 0 និងឈ្មោះ O'Connor ខ្មែរ ដោយមិនបែកវាក្យសម្ពន្ធ។",
    ],
    bestPractice: [
      "Keep edge-case fixture rows permanently inside CI migration tests so future schema refactors never silently regress Unicode or NULL support.",
      "រក្សាទុកជួរដេកករណីគែមក្នុងតេស្ត CI ជានិច្ច ដើម្បីធានាថាការកែ schema ពេលក្រោយមិនបង្កកំហុស Unicode ឬ NULL ឡើងវិញ។",
    ],
    security: [
      "Testing with single-quote strings like O'Connor proves your database layer uses true bind parameters rather than fragile string concatenation.",
      "ការសាកល្បងខ្សែអក្សរមានសញ្ញាបន្តក់ដូច O'Connor បញ្ជាក់ថាកម្មវិធីប្រើ parameterized query ត្រឹមត្រូវ មិនមែនភ្ជាប់អក្សរដែលងាយរង SQL injection ទេ។",
    ],
    related: "sql-test-case-generator",
    errorProblem: [
      "Database rejects the edge-case row on a CHECK (amount > 0) or short VARCHAR(10) column.",
      "មូលដ្ឋានទិន្នន័យបដិសេធជួរដេកករណីគែមលើលក្ខខណ្ឌ CHECK (amount > 0) ឬជួរឈរ VARCHAR(10) ខ្លី។",
    ],
    errorCause: [
      "The boundary tuple deliberately injects 0 for numeric columns and a multi-byte Unicode string that exceeds narrow column limits.",
      "ជួរដេកករណីគែមដាក់លេខ 0 និងខ្សែអក្សរ Unicode ចម្រុះដោយចេតនា ដើម្បីសាកល្បងដែនកំណត់ជួរឈរ។",
    ],
    errorFix: [
      "Adjust the boundary value to satisfy intentional business CHECK rules, or widen narrow VARCHAR columns if they must store international names.",
      "កែតម្លៃករណីគែមឱ្យត្រូវនឹង CHECK ឬពង្រីកប្រវែង VARCHAR ប្រសិនបើត្រូវរក្សាទុកឈ្មោះជាភាសាអន្តរជាតិ។",
    ],
    verifyLabel: ["Execute edge-case test inserts in MySQL with utf8mb4 client charset", "ដំណើរការតេស្តករណីគែមក្នុង MySQL ដោយប្រើ utf8mb4"],
    verifyCommand: "mysql --default-character-set=utf8mb4 -u root -p qa_db < test-data.sql",
  },

  "sql-random-data-generator": {
    nameKh: "កម្មវិធីបង្កើតទិន្នន័យលេខចៃដន្យ SQL",
    overview: [
      "Generates deterministic INSERT batches of bounded random integers, decimal scores, and batch tags for quick numeric benchmarking and distribution testing.",
      "បង្កើតពាក្យបញ្ជា INSERT នៃលេខគត់ចៃដន្យក្នុងចន្លោះកំណត់ ពិន្ទុទសភាគ និងស្លាក batch សម្រាប់ការធ្វើតេស្តស្ថិតិ និងប្រសិទ្ធភាព។",
    ],
    purpose: [
      "Create repeatable synthetic metrics tables without writing manual value lists whenever you need numeric ranges for GROUP BY, percentiles, or index tests.",
      "បង្កើតតារាងទិន្នន័យលេខដដែលៗដោយមិនចាំបាច់វាយដៃ សម្រាប់សាកល្បង GROUP BY ភាគរយ ឬសន្ទស្សន៍លេខ។",
    ],
    whenToUse: [
      "Use when benchmarking aggregate queries, testing chart bucketing logic, or prototyping anomaly detection thresholds on synthetic telemetry.",
      "ប្រើពេលវាស់ល្បឿនសំណួរ aggregate សាកល្បងការបែងចែកក្រុមក្រាហ្វ ឬពិសោធន៍ការចាប់សញ្ញាតម្លៃខុសប្រក្រតី។",
    ],
    step: [
      "Select dialect, set tableName (default metrics), choose rows and seed (default 2026), and define minValue and maxValue bounds for sample_value.",
      "ជ្រើស dialect កំណត់ tableName (លំនាំដើម metrics) ជ្រើស rows និង seed (លំនាំដើម 2026) ហើយកំណត់ចន្លោះ minValue និង maxValue។",
    ],
    useCase: [
      "Generating 250 telemetry rows with sensor readings bounded between -40 and 120 to validate MIN, MAX, AVG, and HAVING alert queries.",
      "បង្កើតទិន្នន័យសិនស័រ 250 ជួរដេកក្នុងចន្លោះ -40 ដល់ 120 ដើម្បីផ្ទៀងផ្ទាត់សំណួរ MIN, MAX, AVG និង HAVING។",
    ],
    bestPractice: [
      "Store the seed value alongside benchmark scripts so query latency comparisons run over the exact same value distribution every time.",
      "កត់ត្រា seed ជាមួយស្គ្រីបវាស់ល្បឿន ដើម្បីឱ្យការប្រៀបធៀបល្បឿនសំណួរដំណើរការលើការបែងចែកទិន្នន័យដូចគ្នាជានិច្ច។",
    ],
    security: [
      "The embedded Mulberry32 PRNG is strictly for reproducible test fixtures and must never be used to generate passwords, API tokens, or cryptographic nonces.",
      "ក្បួន Mulberry32 ប្រើសម្រាប់តែទិន្នន័យតេស្តដដែលៗប៉ុណ្ណោះ ហាមប្រើសម្រាប់បង្កើតពាក្យសម្ងាត់ ឬសោសុវត្ថិភាពគ្រីបតូ។",
    ],
    related: "sql-sequence-data-generator",
    errorProblem: [
      "INSERT fails with an unknown column error on sample_value, score, or tag.",
      "ពាក្យបញ្ជា INSERT បរាជ័យដោយសាររកមិនឃើញជួរឈរ sample_value, score ឬ tag។",
    ],
    errorCause: [
      "The generator emits a fixed four-column metrics layout (id, sample_value, score, tag) that must match the destination table schema.",
      "ឧបករណ៍បង្កើតទម្រង់ 4 ជួរឈរថេរ (id, sample_value, score, tag) ដែលត្រូវតែដូចគ្នានឹងរចនាសម្ពន្ធតារាងគោលដៅ។",
    ],
    errorFix: [
      "Create the staging metrics table with columns (id INT, sample_value INT, score NUMERIC(6,2), tag VARCHAR(32)) before executing the script.",
      "បង្កើតតារាង metrics ដែលមានជួរឈរ (id, sample_value, score, tag) ជាមុនសិនមុនដំណើរការស្គ្រីប។",
    ],
    verifyLabel: ["Verify generated random bounds and distribution in psql", "ផ្ទៀងផ្ទាត់ចន្លោះលេខចៃដន្យក្នុង psql"],
    verifyCommand: 'psql -d bench_db -f random-data.sql -c "SELECT COUNT(*), MIN(sample_value), MAX(sample_value) FROM metrics;"',
  },

  "sql-uuid-generator": {
    nameKh: "កម្មវិធីបង្កើតទិន្នន័យ UUID សម្រាប់ SQL",
    overview: [
      "Builds multi-row SQL INSERT statements populated with reproducible RFC-4122 version 4 UUID strings properly quoted for your target database dialect.",
      "បង្កើតពាក្យបញ្ជា SQL INSERT ដែលមានលេខសម្គាល់ UUID v4 តាមស្ដង់ដារ RFC-4122 ដាក់សញ្ញាដកស្រង់ត្រឹមត្រូវតាម dialect គោលដៅ។",
    ],
    purpose: [
      "Pre-seed distributed primary keys, idempotency tokens, or reference entity tables with stable UUIDs across local, CI, and staging databases.",
      "បំពេញសោចម្បង UUID ឬតារាងយោងជាមួយលេខសម្គាល់ស្ថិរភាពដូចគ្នានៅគ្រប់បរិស្ថាន local, CI និង staging។",
    ],
    whenToUse: [
      "Use when initializing lookup tables with UUID primary keys or testing microservice foreign-key joins without relying on server-side extensions.",
      "ប្រើពេលបង្កើតទិន្នន័យដំបូងសម្រាប់តារាងប្រើ UUID ជា primary key ដោយមិនចាំបាច់ពឹងលើ extension របស់ម៉ាស៊ីនមេ។",
    ],
    step: [
      "Choose dialect, specify tableName (default entities) and columnName (default id), then adjust count (1 to 500) and seed (default 101).",
      "ជ្រើស dialect កំណត់ tableName (លំនាំដើម entities) និង columnName (លំនាំដើម id) រួចកែ count (1 ដល់ 500) និង seed (លំនាំដើម 101)។",
    ],
    useCase: [
      "Seeding 25 deterministic tenant UUIDs into a PostgreSQL tenants table so integration tests can assert fixed resource URLs.",
      "បង្កើត UUID អតិថិជន 25 ជួរដេកថេរសម្រាប់តារាង tenants លើ PostgreSQL ដើម្បីឱ្យតេស្ត integration អាចផ្ទៀងផ្ទាត់ URL ថេរបាន។",
    ],
    bestPractice: [
      "Use native UUID columns in PostgreSQL, UNIQUEIDENTIFIER in SQL Server, or BINARY(16) via UUID_TO_BIN(..., 1) in MySQL to minimize index fragmentation.",
      "ប្រើប្រភេទ UUID ផ្ទាល់លើ PostgreSQL, UNIQUEIDENTIFIER លើ SQL Server ឬ BINARY(16) លើ MySQL ដើម្បីសន្សំទំហំសន្ទស្សន៍។",
    ],
    security: [
      "Seeded UUIDs are predictable by design; always use database CSPRNG functions like gen_random_uuid() or application crypto.randomUUID() for real production secrets.",
      "UUID ដែលប្រើ seed អាចទស្សន៍ទាយបាន ដូច្នេះក្នុង production ត្រូវប្រើ gen_random_uuid() ឬ crypto.randomUUID() ជានិច្ចសម្រាប់តម្លៃសម្ងាត់។",
    ],
    related: "sql-sample-data-generator",
    errorProblem: [
      "MySQL or Oracle rejects 36-character dashed UUID strings when the column is defined as BINARY(16) or RAW(16).",
      "MySQL ឬ Oracle បដិសេធខ្សែអក្សរ UUID 36 តួអក្សរពេលជួរឈរត្រូវបានកំណត់ជា BINARY(16) ឬ RAW(16)។",
    ],
    errorCause: [
      "The generator outputs canonical hyphenated text literals which require explicit binary conversion for 16-byte binary columns.",
      "ឧបករណ៍បង្កើត UUID ជាអក្សរមានសញ្ញាត្រេ ដែលត្រូវការអនុគមន៍បម្លែងជា binary សម្រាប់ជួរឈរ 16 បៃ។",
    ],
    errorFix: [
      "Wrap each literal with UUID_TO_BIN('...', 1) on MySQL 8+ or HEXTORAW(REPLACE('...', '-', '')) on Oracle, or use CHAR(36)/UUID.",
      "រុំតម្លៃនីមួយៗដោយ UUID_TO_BIN('...', 1) លើ MySQL 8+ ឬ HEXTORAW(REPLACE('...', '-', '')) លើ Oracle។",
    ],
    verifyLabel: ["Verify UUID formatting and uniqueness inside PostgreSQL", "ផ្ទៀងផ្ទាត់ទម្រង់ និងភាពតែមួយគត់នៃ UUID ក្នុង PostgreSQL"],
    verifyCommand: 'psql -d dev_db -f uuids.sql -c "SELECT COUNT(DISTINCT id) FROM entities;"',
  },

  "sql-date-and-time-generator": {
    nameKh: "កម្មវិធីបង្កើតស៊េរីកាលបរិច្ឆេទ និងពេលវេលា SQL",
    overview: [
      "Emits dialect-native calendar and timestamp series queries using PostgreSQL generate_series or recursive CTEs for MySQL, SQL Server, SQLite, and Oracle.",
      "បង្កើតសំណួរស៊េរីកាលបរិច្ឆេទ និងពេលវេលាតាម dialect ដោយប្រើ generate_series លើ PostgreSQL ឬ recursive CTE លើ MySQL, SQL Server, SQLite និង Oracle។",
    ],
    purpose: [
      "Construct gap-free date, hour, or month spines so time-series reports show zero-activity intervals instead of silently skipping empty days.",
      "បង្កើតជួរកាលបរិច្ឆេទតាមថ្ងៃ ម៉ោង ឬខែដោយគ្មានចន្លោះ ដើម្បីឱ្យរបាយការណ៍បង្ហាញតម្លៃ 0 នៅថ្ងៃគ្មានប្រតិបត្តិការ។",
    ],
    whenToUse: [
      "Use when building revenue trend charts, SLA uptime buckets, or dimension calendar tables (`dim_date`) across multi-year horizons.",
      "ប្រើពេលបង្កើតក្រាហ្វចំណូលប្រចាំថ្ងៃ របាយការណ៍ SLA តាមម៉ោង ឬតារាងប្រតិទិន (`dim_date`)។",
    ],
    step: [
      "Pick dialect, enter ISO dates for startDate (default 2026-01-01) and endDate (default 2026-01-31), and choose step granularity (day, hour, or month).",
      "ជ្រើស dialect បញ្ចូលកាលបរិច្ឆេទ ISO ក្នុង startDate (លំនាំដើម 2026-01-01) និង endDate (2026-01-31) ហើយជ្រើស step (day, hour ឬ month)។",
    ],
    useCase: [
      "LEFT JOINing an hourly spine from generate_series against API request logs so zero-traffic overnight hours render cleanly on monitoring graphs.",
      "ប្រើ LEFT JOIN រវាងស៊េរីតាមម៉ោងពី generate_series ជាមួយកំណត់ហេតុ API ដើម្បីបង្ហាញម៉ោងគ្មានចរាចរណ៍ជាលេខ 0 លើក្រាហ្វ។",
    ],
    bestPractice: [
      "Store and generate series in UTC, converting to local time zones like Asia/Phnom_Penh only at presentation time to avoid daylight-saving anomalies.",
      "បង្កើត និងរក្សាទុកស៊េរីពេលវេលាជា UTC ហើយបម្លែងទៅម៉ោងក្នុងតំបន់ដូចជា Asia/Phnom_Penh តែពេលបង្ហាញលទ្ធផលប៉ុណ្ណោះ។",
    ],
    security: [
      "Bound user-supplied date ranges strictly before running recursive CTEs (especially with OPTION (MAXRECURSION 0) on SQL Server) to prevent CPU exhaustion.",
      "កំណត់ដែនចន្លោះកាលបរិច្ឆេទពីអ្នកប្រើប្រាស់មុនដំណើរការ recursive CTE ដើម្បីការពារការប្រើ CPU លើសកម្រិត។",
    ],
    related: "recursive-cte-generator",
    errorProblem: [
      "MySQL aborts with error 3636 (Recursive query aborted after 1001 iterations) on multi-year daily or hourly series.",
      "MySQL ផ្អាកដោយកំហុស 3636 (លើស 1001 ជុំ) ពេលបង្កើតស៊េរីប្រចាំថ្ងៃ ឬប្រចាំម៉ោងរយៈពេលច្រើនឆ្នាំ។",
    ],
    errorCause: [
      "MySQL enforces cte_max_recursion_depth = 1000 by default to guard against runaway recursive CTE loops.",
      "MySQL កំណត់ cte_max_recursion_depth = 1000 តាមលំនាំដើម ដើម្បីការពារការវិលជុំមិនចេះចប់។",
    ],
    errorFix: [
      "Raise SET SESSION cte_max_recursion_depth = 50000; for trusted batch jobs or materialize a reusable dim_date calendar table once.",
      "ដំឡើង SET SESSION cte_max_recursion_depth = 50000; សម្រាប់ការងារបាច់ ឬបង្កើតតារាងប្រតិទិន dim_date ទុកប្រើរួម។",
    ],
    verifyLabel: ["Run generated PostgreSQL date spine via psql", "សាកល្បងស៊េរីកាលបរិច្ឆេទ PostgreSQL តាម psql"],
    verifyCommand: "psql -d analytics_db -f date-series.sql",
  },

  "sql-sequence-data-generator": {
    nameKh: "កម្មវិធីបង្កើតទិន្នន័យលេខលំដាប់ SQL",
    overview: [
      "Generates arithmetic progression INSERT statements for tally/numbers tables, invoice stubs, or synthetic key ranges using configurable start, step, and count.",
      "បង្កើតពាក្យបញ្ជា INSERT នៃលេខលំដាប់នព្វន្តសម្រាប់តារាងលេខ លេខវិក្កយបត្រ ឬជួរសោដោយកំណត់ start, step និង count។",
    ],
    purpose: [
      "Populate auxiliary numbers tables or deterministic sequential test records across any SQL engine without vendor-specific generator functions.",
      "បំពេញតារាងលេខជំនួយ ឬជួរដេកលំដាប់ដដែលៗលើគ្រប់ម៉ាស៊ីន SQL ដោយមិនពឹងលើអនុគមន៍ពិសេសរបស់ម៉ាស៊ីនណាមួយ។",
    ],
    whenToUse: [
      "Use when building a SQL tally table for gap detection, generating invoice batch numbers, or seeding ordered test priorities.",
      "ប្រើពេលបង្កើតតារាងលេខសម្រាប់រកលេខបាត់ ការបង្កើតលេខវិក្កយបត្រ ឬកំណត់លំដាប់អាទិភាពសាកល្បង។",
    ],
    step: [
      "Select dialect, fill in tableName (default numbers) and columnName (default seq_no), then configure start, step increment, and total count (1 to 1000).",
      "ជ្រើស dialect បំពេញ tableName (លំនាំដើម numbers) និង columnName (លំនាំដើម seq_no) រួចកំណត់ start, step និង count (1 ដល់ 1000)។",
    ],
    useCase: [
      "Populating a 100-row numbers tally table starting at 1000 stepping by 10 to detect missing receipt numbers via LEFT JOIN.",
      "បំពេញតារាងលេខ 100 ជួរដេកចាប់ពី 1000 កើនម្ដង 10 ដើម្បីស្វែងរកលេខបង្កាន់ដៃដែលបាត់ដោយ LEFT JOIN។",
    ],
    bestPractice: [
      "Add a PRIMARY KEY constraint on the generated sequence column so range joins against tally tables perform fast clustered or index-only scans.",
      "ដាក់ PRIMARY KEY លើជួរឈរលេខលំដាប់ ដើម្បីឱ្យការភ្ជាប់ JOIN ប្រើសន្ទស្សន៍បានលឿន។",
    ],
    security: [
      "Do not expose raw sequential integer counters in public URLs when record counts or invoice volumes are commercially confidential.",
      "កុំបង្ហាញលេខលំដាប់គត់ដោយផ្ទាល់ក្នុង URL សាធារណៈ ប្រសិនបើចំនួនប្រតិបត្តិការ ឬវិក្កយបត្រជាព័ត៌មានសម្ងាត់អាជីវកម្ម។",
    ],
    related: "sequence-generator",
    errorProblem: [
      "Database raises a duplicate key error when re-running sequence inserts into a populated tally table.",
      "មូលដ្ឋានទិន្នន័យរាយការណ៍កំហុស duplicate key ពេលដំណើរការបញ្ចូលលេខលំដាប់ចូលតារាងដែលមានទិន្នន័យរួចហើយ។",
    ],
    errorCause: [
      "Standard INSERT statements abort if any generated seq_no already exists in a PRIMARY KEY or UNIQUE index.",
      "ពាក្យបញ្ជា INSERT ធម្មតានឹងផ្អាកប្រសិនបើតម្លៃ seq_no ណាមួយមានស្រាប់ក្នុង PRIMARY KEY ឬ UNIQUE។",
    ],
    errorFix: [
      "Adjust start past MAX(seq_no) + step or append ON CONFLICT DO NOTHING / INSERT IGNORE when extending an existing tally table.",
      "កំណត់ start ឱ្យធំជាង MAX(seq_no) + step ឬបន្ថែម ON CONFLICT DO NOTHING / INSERT IGNORE ពេលបន្ថែមជួរថ្មី។",
    ],
    verifyLabel: ["Check sequence continuity and row count in sqlite3", "ពិនិត្យភាពជាប់លាប់នៃលេខលំដាប់ក្នុង sqlite3"],
    verifyCommand:
      "sqlite3 :memory: 'CREATE TABLE numbers(seq_no INT PRIMARY KEY);' '.read sequence-data.sql' 'SELECT COUNT(*), MIN(seq_no), MAX(seq_no) FROM numbers;'",
  },

  "sql-insert-data-generator": {
    nameKh: "កម្មវិធីបង្កើតពាក្យបញ្ជា SQL INSERT ពី DDL",
    overview: [
      "Compiles multi-table CREATE TABLE schemas directly into dialect-quoted multi-value INSERT INTO scripts with topological parent-child ordering.",
      "បម្លែង CREATE TABLE schema ច្រើនតារាងដោយផ្ទាល់ទៅជាស្គ្រីប INSERT INTO ដែលដាក់សញ្ញាដកស្រង់តាម dialect និងតម្រៀបតារាងមេមុនតារាងកូន។",
    ],
    purpose: [
      "Accelerate writing bootstrap INSERT scripts for migration sandboxes and CI fixture loaders straight from existing DDL files.",
      "ពន្លឿនការសរសេរស្គ្រីប INSERT សម្រាប់ដំឡើងបរិស្ថានសាកល្បង migration និងតេស្ត CI ដោយផ្ទាល់ពីឯកសារ DDL។",
    ],
    whenToUse: [
      "Use right after designing or modifying relational DDL when you need runnable multi-row INSERT statements matching every column type and constraint.",
      "ប្រើភ្លាមៗបន្ទាប់ពីរចនា ឬកែប្រែ DDL ពេលអ្នកត្រូវការពាក្យបញ្ជា INSERT ដែលត្រូវតាមប្រភេទជួរឈរ និង foreign key។",
    ],
    step: [
      "Supply your CREATE TABLE schema in source, target a SQL dialect, configure rows per table (default 5) with a reproducible seed (default 55), and pick en or kh under locale.",
      "បញ្ចូល CREATE TABLE schema ក្នុង source កំណត់ dialect គោលដៅ ជ្រើសចំនួន rows ក្នុងមួយតារាង (លំនាំដើម 5) និង seed (លំនាំដើម 55) ព្រមទាំង locale ជា en ឬ kh។",
    ],
    useCase: [
      "Generating a reproducible 20-row INSERT bootstrap script for a three-table warehouse schema (warehouses, products, stock_moves) in MySQL.",
      "បង្កើតស្គ្រីប INSERT 20 ជួរដេកសម្រាប់តារាងបីជាប់គ្នា (warehouses, products, stock_moves) លើ MySQL។",
    ],
    bestPractice: [
      "Wrap generated multi-table INSERT batches inside BEGIN; ... COMMIT; so a mid-script failure never leaves partial fixture rows behind.",
      "រុំពាក្យបញ្ជា INSERT ច្រើនតារាងក្នុង BEGIN; ... COMMIT; ដើម្បីកុំឱ្យសល់ទិន្នន័យពាក់កណ្ដាលពេលមានកំហុសកណ្ដាលផ្លូវ។",
    ],
    security: [
      "Verify generated INSERT scripts never run against live production connections by gating seed loaders with an explicit environment check.",
      "ពិនិត្យលក្ខខណ្ឌបរិស្ថានឱ្យតឹងរ៉ឹងដើម្បីធានាថាស្គ្រីប INSERT សាកល្បងមិនអាចដំណើរការច្រឡំលើមូលដ្ឋានទិន្នន័យ production បានទេ។",
    ],
    related: "bulk-insert-generator",
    errorProblem: [
      "PostgreSQL identity column rejects explicit primary key values emitted in the generated INSERT statement.",
      "ជួរឈរ identity របស់ PostgreSQL បដិសេធតម្លៃ primary key ដែលដាក់ផ្ទាល់ក្នុងពាក្យបញ្ជា INSERT។",
    ],
    errorCause: [
      "Columns defined as GENERATED ALWAYS AS IDENTITY forbid explicit key insertion unless OVERRIDING SYSTEM VALUE is specified.",
      "ជួរឈរ GENERATED ALWAYS AS IDENTITY មិនអនុញ្ញាតឱ្យបញ្ចូលតម្លៃផ្ទាល់ទេ លុះត្រាតែបន្ថែម OVERRIDING SYSTEM VALUE។",
    ],
    errorFix: [
      "Add OVERRIDING SYSTEM VALUE before VALUES (and resync setval afterward), or omit identity columns from the INSERT list.",
      "បន្ថែម OVERRIDING SYSTEM VALUE ពីមុខ VALUES ហើយកំណត់ sequence ឡើងវិញ ឬដកជួរឈរ identity ចេញពីបញ្ជី INSERT។",
    ],
    verifyLabel: ["Run generated INSERT script against SQL Server via sqlcmd", "សាកល្បងស្គ្រីប INSERT លើ SQL Server តាម sqlcmd"],
    verifyCommand: "sqlcmd -S localhost -U sa -d SeedTestDb -b -i insert-data.sql",
  },

  "sql-duplicate-data-finder": {
    nameKh: "កម្មវិធីស្វែងរកទិន្នន័យស្ទួនក្នុង SQL",
    overview: [
      "Builds a read-only GROUP BY and HAVING COUNT(*) > 1 audit query to uncover duplicate single or composite business keys sorted by highest frequency.",
      "បង្កើតសំណួរអាន GROUP BY និង HAVING COUNT(*) > 1 ដើម្បីស្វែងរកតម្លៃស្ទួនលើជួរឈរតែមួយ ឬសោរួម ដោយតម្រៀបតាមចំនួនស្ទួនច្រើនជាងគេ។",
    ],
    purpose: [
      "Quantify duplicate rows cleanly before adding a UNIQUE constraint, merging CRM contacts, or running a deduplication delete script.",
      "វាស់ស្ទង់ចំនួនទិន្នន័យស្ទួនឱ្យច្បាស់មុនបន្ថែម UNIQUE constraint រួមបញ្ចូលទំនាក់ទំនង CRM ឬលុបជួរដេកស្ទួន។",
    ],
    whenToUse: [
      "Use whenever a migration to add a UNIQUE index fails or during periodic data-quality audits on email, national ID, or SKU columns.",
      "ប្រើពេលបន្ថែម UNIQUE index បរាជ័យ ឬពេលត្រួតពិនិត្យគុណភាពទិន្នន័យលើជួរឈរអ៊ីមែល អត្តសញ្ញាណប័ណ្ណ ឬលេខកូដ SKU។",
    ],
    step: [
      "Choose dialect, enter the target tableName (default users), and provide comma-separated keyColumns (e.g. email or tenant_id, sku) defining duplicate identity.",
      "ជ្រើស dialect បញ្ចូល tableName (លំនាំដើម users) និងបញ្ជាក់ keyColumns ខណ្ឌដោយក្បៀស (ឧ. email ឬ tenant_id, sku)។",
    ],
    useCase: [
      "Auditing a 2-million-row users table for duplicate (tenant_id, email) combinations prior to creating a composite UNIQUE index.",
      "ត្រួតពិនិត្យតារាង users 2 លានជួរដេកដើម្បីរកគូ (tenant_id, email) ស្ទួនមុនបង្កើត composite UNIQUE index។",
    ],
    bestPractice: [
      "Normalize casing and whitespace (e.g. LOWER(TRIM(email))) when checking free-text duplicates so Alice@mail.com and alice@mail.com are caught together.",
      "សម្អាតអក្សរធំ-តូច និងចន្លោះទទេដូចជា LOWER(TRIM(email)) ដើម្បីចាប់ទិន្នន័យស្ទួនដែលខុសតែអក្សរធំ-តូច។",
    ],
    security: [
      "Execute duplicate scans on a read replica when auditing large production tables to avoid I/O contention, and avoid sharing raw duplicate email lists outside authorized teams.",
      "ដំណើរការស្កេនលើ read replica សម្រាប់តារាងធំ ហើយជៀសវាងចែករំលែកបញ្ជីអ៊ីមែលស្ទួនពិតទៅក្រៅក្រុមដែលមានសិទ្ធិ។",
    ],
    related: "sql-duplicate-data-remover",
    errorProblem: [
      "Duplicate finder misses records that differ only by trailing spaces or letter case on PostgreSQL.",
      "សំណួររកទិន្នន័យស្ទួនរំលងជួរដេកដែលខុសគ្នាតែចន្លោះខាងចុង ឬអក្សរធំ-តូចលើ PostgreSQL។",
    ],
    errorCause: [
      "PostgreSQL default collations compare strings byte-exact and case-sensitively, so 'Sokha@x.com' and 'sokha@x.com' form distinct GROUP BY buckets.",
      "PostgreSQL ប្រៀបធៀបអក្សរប្រកាន់អក្សរធំ-តូច ដូច្នេះ 'Sokha@x.com' និង 'sokha@x.com' ត្រូវបានដាក់ជាក្រុមផ្សេងគ្នា។",
    ],
    errorFix: [
      "Run the Data Cleanup Generator first or group on LOWER(TRIM(email)) to surface case-variant duplicates.",
      "ប្រើឧបករណ៍សម្អាតទិន្នន័យជាមុន ឬដាក់ក្រុមតាម LOWER(TRIM(email)) ដើម្បីរកទិន្នន័យស្ទួនខុសអក្សរធំ-តូច។",
    ],
    verifyLabel: ["Run duplicate audit query against PostgreSQL read replica", "ដំណើរការសំណួររកទិន្នន័យស្ទួនលើ PostgreSQL"],
    verifyCommand: "psql -h replica.internal -d prod_ro -f find-duplicates.sql",
  },

  "sql-duplicate-data-remover": {
    nameKh: "កម្មវិធីបង្កើតស្គ្រីបលុបទិន្នន័យស្ទួន SQL",
    overview: [
      "Generates a guarded CTE deduplication script using ROW_NUMBER() OVER (PARTITION BY ... ORDER BY id) with an inline preview SELECT and backup checklist.",
      "បង្កើតស្គ្រីបលុបទិន្នន័យស្ទួនដោយប្រើ CTE និង ROW_NUMBER() OVER (PARTITION BY ... ORDER BY id) ភ្ជាប់សំណួរមើលជាមុន និងបញ្ជីត្រួតពិនិត្យសុវត្ថិភាព។",
    ],
    purpose: [
      "Safely delete redundant rows while deterministically retaining either the oldest or newest record per duplicate business key.",
      "លុបជួរដេកស្ទួនដោយសុវត្ថិភាព និងច្បាស់លាស់ ដោយរក្សាទុកជួរដេកចាស់ជាងគេ ឬថ្មីជាងគេតាមសោដែលបានកំណត់។",
    ],
    whenToUse: [
      "Use after auditing duplicates when cleaning up double-imported CSV batches, retry-storm webhook events, or legacy tables before enforcing UNIQUE keys.",
      "ប្រើក្រោយរកឃើញទិន្នន័យស្ទួន ពេលសម្អាតការនាំចូល CSV ពីរដង ឬមុនដាក់ UNIQUE key លើតារាង។",
    ],
    step: [
      "Choose dialect, set tableName, keyColumns (duplicate identity), unique idColumn (default id), and pick keep (oldest or newest) to control row retention.",
      "ជ្រើស dialect កំណត់ tableName, keyColumns, ជួរឈរសម្គាល់ idColumn (លំនាំដើម id) និងជ្រើស keep (oldest ឬ newest) ដើម្បីកំណត់ជួរដែលត្រូវរក្សា។",
    ],
    useCase: [
      "Keeping the newest profile row per email address in a customers table while previewing and removing older duplicate rows inside a transaction.",
      "រក្សាទុកប្រវត្តិរូបថ្មីជាងគេសម្រាប់អ៊ីមែលនីមួយៗក្នុងតារាង customers ហើយពិនិត្យមើលមុនលុបជួរចាស់ៗក្នុង transaction។",
    ],
    bestPractice: [
      "Run the commented preview SELECT first, check for child foreign-key rows pointing to deleted IDs, and add a UNIQUE index immediately after cleanup.",
      "ដំណើរការសំណួរ preview SELECT ជាមុន ពិនិត្យ foreign key តារាងកូនដែលយោង ID ត្រូវលុប រួចបង្កើត UNIQUE index ភ្លាមក្រោយសម្អាត។",
    ],
    security: [
      "This script permanently deletes rows; take a verified snapshot, run inside BEGIN ... ROLLBACK first to verify affected row counts, and archive deleted rows if required by audit policy.",
      "ស្គ្រីបនេះលុបទិន្នន័យអចិន្ត្រៃយ៍ ដូច្នេះត្រូវធ្វើ backup សាកល្បងក្នុង BEGIN ... ROLLBACK ជាមុន និងរក្សាទុកជួរដេកដែលលុបបើគោលនយោបាយ audit តម្រូវ។",
    ],
    related: "sql-duplicate-data-finder",
    errorProblem: [
      "MySQL rejects DELETE FROM users WHERE id IN (SELECT id FROM ranked ...) or foreign key RESTRICT blocks deletion.",
      "MySQL បដិសេធ DELETE ជាមួយ CTE ឬ foreign key RESTRICT រារាំងការលុបជួរដេក។",
    ],
    errorCause: [
      "Child tables still reference duplicate parent IDs, or older MySQL versions restrict targeting the same table inside a subquery without a derived wrapper.",
      "តារាងកូននៅតែយោងទៅលើ ID ស្ទួនដែលត្រូវលុប ឬកំណែ MySQL ចាស់រឹតត្បិតការលុបតារាងដដែលក្នុង subquery។",
    ],
    errorFix: [
      "Reparent child foreign keys to the surviving ID first, and on MySQL rewrite DELETE using multi-table DELETE t FROM table t JOIN ranked r ON t.id = r.id WHERE r.rn > 1.",
      "ប្ដូរ foreign key តារាងកូនទៅកាន់ ID ដែលរក្សាទុកជាមុន ហើយលើ MySQL ប្រើ multi-table DELETE JOIN។",
    ],
    verifyLabel: ["Preview candidate duplicate rows in PostgreSQL before deleting", "ពិនិត្យមើលជួរដេកស្ទួនក្នុង PostgreSQL មុនលុប"],
    verifyCommand: 'psql -d staging_db -c "BEGIN; \\i remove-duplicates.sql ROLLBACK;"',
  },

  "sql-null-data-analyzer": {
    nameKh: "កម្មវិធីវិភាគទិន្នន័យ NULL ក្នុង SQL",
    overview: [
      "Generates a UNION ALL completeness profiling query that reports total_rows, null_rows, and null_pct for every specified column with division-by-zero protection.",
      "បង្កើតសំណួរ UNION ALL វាស់ភាពពេញលេញនៃទិន្នន័យដោយបង្ហាញ total_rows, null_rows និង null_pct សម្រាប់គ្រប់ជួរឈរដោយការពារការចែកនឹងសូន្យ។",
    ],
    purpose: [
      "Measure column sparsity across wide tables quickly before tightening columns to NOT NULL or diagnosing missing ETL feeds.",
      "វាស់អត្រាទិន្នន័យទទេ (NULL) លើជួរឈរជាច្រើនឱ្យបានលឿនមុនកំណត់ NOT NULL ឬពិនិត្យកំហុសបំពង់ ETL។",
    ],
    whenToUse: [
      "Use during schema hardening, data warehouse quality checks, or ML feature audits when identifying incomplete customer attributes.",
      "ប្រើពេលពង្រឹង schema ត្រួតពិនិត្យគុណភាពឃ្លាំងទិន្នន័យ ឬវាយតម្លៃភាពពេញលេញនៃព័ត៌មានអតិថិជន។",
    ],
    step: [
      "Pick dialect, enter tableName (default customers), and list comma-separated columns (e.g. email, phone, address) to profile in one unified result set.",
      "ជ្រើស dialect បញ្ចូល tableName (លំនាំដើម customers) និងរាយឈ្មោះ columns ខណ្ឌដោយក្បៀស (ឧ. email, phone, address)។",
    ],
    useCase: [
      "Checking null percentages across email, phone, tax_id, and billing_address before enforcing NOT NULL on billing_address in a migration.",
      "ពិនិត្យភាគរយ NULL លើ email, phone, tax_id និង billing_address មុនបន្ថែមលក្ខខណ្ឌ NOT NULL លើ billing_address។",
    ],
    bestPractice: [
      "For huge tables with many columns, rewrite the per-column UNION ALL into a single-pass SELECT COUNT(*), SUM(CASE WHEN ...) query to scan the table only once.",
      "សម្រាប់តារាងធំខ្លាំង គួររួមបញ្ចូលការរាប់ជួរឈរច្រើនក្នុង SELECT តែមួយដង ដើម្បីជៀសវាងការស្កេនតារាងច្រើនជុំ។",
    ],
    security: [
      "Because this query only aggregates row counts and percentages, it avoids exposing raw PII values while still revealing data completeness issues.",
      "សំណួរនេះបង្ហាញតែចំនួនជួរដេក និងភាគរយប៉ុណ្ណោះ មិនបង្ហាញទិន្នន័យផ្ទាល់ខ្លួនពិតទេ ប៉ុន្តែគួរដំណើរការលើ read replica ដើម្បីកុំឱ្យប៉ះពាល់ល្បឿន។",
    ],
    related: "sql-data-cleanup-generator",
    errorProblem: [
      "Blank string columns report 0% NULL even though users left fields visually empty.",
      "ជួរឈរដែលមានខ្សែអក្សរទទេរាយការណ៍ថា 0% NULL ទោះបីអ្នកប្រើទុកវាលនោះទទេក៏ដោយ។",
    ],
    errorCause: [
      "Empty strings ('') and whitespace-only values are distinct from SQL NULL in PostgreSQL, MySQL, SQL Server, and SQLite.",
      "ខ្សែអក្សរទទេ ('') និងចន្លោះទទេខុសពី SQL NULL លើ PostgreSQL, MySQL, SQL Server និង SQLite។",
    ],
    errorFix: [
      "Count NULLIF(TRIM(col), '') IS NULL to include blank strings, or clean blanks to NULL first with the Data Cleanup Generator.",
      "រាប់តាមលក្ខខណ្ឌ NULLIF(TRIM(col), '') IS NULL ឬសម្អាតខ្សែអក្សរទទេទៅជា NULL ជាមុន។",
    ],
    verifyLabel: ["Run NULL completeness report against MySQL staging", "ដំណើរការរបាយការណ៍វិភាគ NULL លើ MySQL"],
    verifyCommand: "mysql -u analyst -p --table analytics_stage < null-analysis.sql",
  },

  "sql-data-masking-generator": {
    nameKh: "កម្មវិធីបង្កើតស្គ្រីបបិទបាំងទិន្នន័យ SQL",
    overview: [
      "Generates transactional in-place UPDATE scripts that mask email local parts while keeping domains and redact phone prefixes while preserving the last four digits.",
      "បង្កើតស្គ្រីប UPDATE ក្នុង transaction ដើម្បីបិទបាំងផ្នែកខាងមុខអ៊ីមែលដោយរក្សា domain និងបិទបាំងលេខទូរស័ព្ទដោយរក្សា 4 ខ្ទង់ចុងក្រោយ។",
    ],
    purpose: [
      "Sanitize non-production staging clones quickly so QA engineers see realistic domain and phone shapes without exposing real customer contacts.",
      "សម្អាតទិន្នន័យក្នុងម៉ាស៊ីន staging ដើម្បីឱ្យក្រុម QA ឃើញទម្រង់ domain និងលេខទូរស័ព្ទប្រហាក់ប្រហែលពិត ដោយមិនលេចធ្លាយព័ត៌មានអតិថិជន។",
    ],
    whenToUse: [
      "Use immediately after restoring a production backup into a staging or UAT environment that QA and support teams need to inspect.",
      "ប្រើភ្លាមៗបន្ទាប់ពី restore ទិន្នន័យ production ទៅក្នុងម៉ាស៊ីន staging ឬ UAT សម្រាប់ក្រុម QA និងគាំទ្រ។",
    ],
    step: [
      "Select dialect, set tableName (default customers), and name your emailColumn and phoneColumn to emit dialect-appropriate SPLIT_PART/SUBSTRING_INDEX and RIGHT/substr updates.",
      "ជ្រើស dialect កំណត់ tableName (លំនាំដើម customers) និងបញ្ជាក់ emailColumn ព្រមទាំង phoneColumn ដើម្បីបង្កើតស្គ្រីបបិទបាំងតាម dialect។",
    ],
    useCase: [
      "Masking sokha@company.com to ***@company.com and +855-12-345678 to ***-***-5678 on a cloned PostgreSQL UAT database.",
      "បិទបាំង sokha@company.com ទៅជា ***@company.com និង +855-12-345678 ទៅជា ***-***-5678 លើមូលដ្ឋានទិន្នន័យ UAT PostgreSQL។",
    ],
    bestPractice: [
      "If the email column has a UNIQUE constraint, append a deterministic row ID or hash to the masked prefix so duplicate domains do not trigger uniqueness errors.",
      "បើជួរឈរអ៊ីមែលមាន UNIQUE constraint ត្រូវបន្ថែម ID ជួរដេកក្នុងអ៊ីមែលដែលបានបិទបាំង ដើម្បីជៀសវាងកំហុសតម្លៃស្ទួនលើ domain ដូចគ្នា។",
    ],
    security: [
      "Run this destructive UPDATE strictly on non-production clones; keeping real domains or last-4 digits is pseudonymization/masking, not full legal anonymization.",
      "ដំណើរការ UPDATE នេះតែលើម៉ាស៊ីន staging មិនមែន production ឡើយ ហើយចងចាំថាការរក្សា domain ឬ 4 ខ្ទង់ចុងក្រោយគ្រាន់តែជាការបិទបាំង មិនមែនអនាមិកភាពពេញលេញទេ។",
    ],
    related: "sql-data-anonymization-generator",
    errorProblem: [
      "UPDATE fails with a unique key violation when multiple customers share the same email domain (e.g. @gmail.com).",
      "ពាក្យបញ្ជា UPDATE បរាជ័យដោយកំហុស unique key ពេលអតិថិជនច្រើននាក់ប្រើ domain អ៊ីមែលដូចគ្នា (ឧ. @gmail.com)។",
    ],
    errorCause: [
      "Replacing every local part with identical '***@' collapses multiple users at @gmail.com into the exact same masked string.",
      "ការជំនួសផ្នែកមុខទាំងអស់ដោយ '***@' ដូចគ្នាធ្វើឱ្យអ៊ីមែល @gmail.com ច្រើនក្លាយជាតម្លៃស្ទួន។",
    ],
    errorFix: [
      "Concatenate the primary key into the local part (e.g. CONCAT('masked_', id, '@', SPLIT_PART(email, '@', 2))) or use the Data Anonymization Generator.",
      "ភ្ជាប់ primary key ក្នុងផ្នែកខាងមុខអ៊ីមែល (ឧ. CONCAT('masked_', id, '@', ...)) ឬប្រើឧបករណ៍ធ្វើអនាមិកទិន្នន័យ។",
    ],
    verifyLabel: ["Verify masked columns on a staging PostgreSQL clone", "ផ្ទៀងផ្ទាត់ជួរឈរដែលបានបិទបាំងលើ PostgreSQL staging"],
    verifyCommand: 'psql -h staging-db -d app_uat -f mask-data.sql -c "SELECT email, phone FROM customers LIMIT 5;"',
  },

  "sql-data-anonymization-generator": {
    nameKh: "កម្មវិធីបង្កើតស្គ្រីបធ្វើអនាមិកទិន្នន័យ SQL",
    overview: [
      "Emits irreversible transactional UPDATE scripts that overwrite listed PII columns with deterministic row-keyed tokens (anon_<id>@example.invalid and REDACTED_<id>).",
      "បង្កើតស្គ្រីប UPDATE អចិន្ត្រៃយ៍ក្នុង transaction ដើម្បីជំនួសជួរឈរ PII ដោយតម្លៃអនាមិកភ្ជាប់ ID (anon_<id>@example.invalid និង REDACTED_<id>)។",
    ],
    purpose: [
      "Permanently scrub direct identifiers from analytics clones and GDPR/privacy-compliant test datasets while preserving row uniqueness and join keys.",
      "លុបបំបាត់ព័ត៌មានសម្គាល់អត្តសញ្ញាណជាអចិន្ត្រៃយ៍ពីច្បាប់ចម្លងវិភាគ និងតេស្ត ដោយនៅតែរក្សាភាពតែមួយគត់នៃជួរដេក និងសោភ្ជាប់ JOIN។",
    ],
    whenToUse: [
      "Use when fulfilling right-to-erasure workflows, preparing vendor troubleshooting snapshots, or provisioning data science sandboxes.",
      "ប្រើពេលអនុវត្តសំណើលុបទិន្នន័យផ្ទាល់ខ្លួន រៀបចំទិន្នន័យសម្រាប់វិភាគ ឬផ្ដល់ច្បាប់ចម្លងសាកល្បងឱ្យក្រុមខាងក្រៅ។",
    ],
    step: [
      "Pick dialect, set tableName (default users), specify the unique idColumn (default id), and list all comma-separated piiColumns (e.g. full_name, email, national_id).",
      "ជ្រើស dialect កំណត់ tableName (លំនាំដើម users) បញ្ជាក់ idColumn (លំនាំដើម id) និងរាយ piiColumns ខណ្ឌដោយក្បៀស (ឧ. full_name, email, national_id)។",
    ],
    useCase: [
      "Scrubbing full_name, email, national_id, and passport_no on a cloned analytics warehouse before granting read access to external BI contractors.",
      "ធ្វើអនាមិក full_name, email, national_id និង passport_no លើឃ្លាំងទិន្នន័យវិភាគមុនផ្ដល់សិទ្ធិអានឱ្យអ្នកជំនាញ BI ខាងក្រៅ។",
    ],
    bestPractice: [
      "Vacuum or rebuild tables and truncate audit/history/JSONB log tables after anonymization so deleted PII cannot be recovered from dead tuples or backup logs.",
      "ដំណើរការ VACUUM និងសម្អាតតារាងកំណត់ហេតុ/ប្រវត្តិក្រោយធ្វើអនាមិក ដើម្បីកុំឱ្យសល់ព័ត៌មាន PII ចាស់ក្នុងទិន្នន័យដែលនៅសេសសល់។",
    ],
    security: [
      "Never run anonymization scripts directly against production unless scoped by a verified WHERE user_id = ... erasure predicate; confirm connection hostnames twice.",
      "ហាមដំណើរការស្គ្រីបនេះលើ production ដោយគ្មានលក្ខខណ្ឌ WHERE user_id = ... ច្បាស់លាស់ ហើយត្រូវផ្ទៀងផ្ទាត់ឈ្មោះម៉ាស៊ីនមេឱ្យបានពីរដង។",
    ],
    related: "sql-sensitive-data-detector",
    errorProblem: [
      "SQL Server fails with a syntax error on the || string concatenation operator in anonymized expressions.",
      "SQL Server បង្ហាញកំហុសវាក្យសម្ពន្ធលើសញ្ញាភ្ជាប់អក្សរ || ក្នុងកន្សោមធ្វើអនាមិក។",
    ],
    errorCause: [
      "T-SQL concatenates strings with CONCAT(...) or + rather than ANSI || pipe syntax.",
      "T-SQL ប្រើ CONCAT(...) ឬ + សម្រាប់ភ្ជាប់អក្សរ មិនមែនសញ្ញា || ដូច PostgreSQL ឬ Oracle ឡើយ។",
    ],
    errorFix: [
      "Replace 'REDACTED_' || CAST(id AS VARCHAR(32)) with CONCAT('REDACTED_', id) when running on SQL Server.",
      "ជំនួស 'REDACTED_' || CAST(id AS VARCHAR(32)) ដោយ CONCAT('REDACTED_', id) ពេលដំណើរការលើ SQL Server។",
    ],
    verifyLabel: ["Confirm zero raw PII remains on the sanitized analytics clone", "បញ្ជាក់ថាគ្មានទិន្នន័យ PII ពិតនៅសេសសល់លើច្បាប់ចម្លងវិភាគ"],
    verifyCommand: 'psql -h analytics-clone -d bi_safe -f anonymize-data.sql -c "SELECT full_name, email FROM users LIMIT 5;"',
  },

  "sql-data-cleanup-generator": {
    nameKh: "កម្មវិធីបង្កើតស្គ្រីបសម្អាតទិន្នន័យ SQL",
    overview: [
      "Builds a transactional UPDATE cleanup script applying TRIM(), optional LOWER() on email columns, and optional NULLIF(..., '') conversion across messy text columns.",
      "បង្កើតស្គ្រីប UPDATE សម្អាតទិន្នន័យក្នុង transaction ដោយប្រើ TRIM() បម្លែងអ៊ីមែលជាអក្សរតូច LOWER() និងបម្លែងខ្សែអក្សរទទេជា NULL ដោយ NULLIF(..., '')។",
    ],
    purpose: [
      "Standardize dirty legacy string fields before deduplicating records, building case-sensitive joins, or enabling stricter application validations.",
      "ធ្វើឱ្យជួរឈរអត្ថបទដែលរញ៉េរញ៉ៃមានស្ដង់ដារដូចគ្នាមុនលុបទិន្នន័យស្ទួន ភ្ជាប់ JOIN ឬបើកការផ្ទៀងផ្ទាត់តឹងរ៉ឹង។",
    ],
    whenToUse: [
      "Use after bulk CSV imports or form migrations that introduced leading/trailing spaces, mixed-case email addresses, and empty string placeholders.",
      "ប្រើក្រោយនាំចូលឯកសារ CSV ឬទម្រង់បញ្ចូលទិន្នន័យដែលមានចន្លោះលើស អ៊ីមែលអក្សរធំ-តូចលាយគ្នា និងខ្សែអក្សរទទេ ''។",
    ],
    step: [
      "Select dialect, enter tableName (default customers), list textColumns (e.g. full_name, email), and toggle emptyToNull and lowercaseEmail.",
      "ជ្រើស dialect បញ្ចូល tableName (លំនាំដើម customers) រាយ textColumns (ឧ. full_name, email) ហើយបើក ឬបិទ emptyToNull និង lowercaseEmail។",
    ],
    useCase: [
      "Cleaning whitespace and normalizing emails to lowercase on a legacy customers table before adding a unique index on email.",
      "កាត់ចន្លោះទទេ និងបម្លែងអ៊ីមែលជាអក្សរតូចលើតារាង customers ចាស់មុនបង្កើតសន្ទស្សន៍ unique លើជួរឈរ email។",
    ],
    bestPractice: [
      "Add a WHERE clause targeting only dirty rows (e.g. WHERE email <> LOWER(TRIM(email))) and batch updates on large tables to avoid table-wide write amplification and lock contention.",
      "បន្ថែមលក្ខខណ្ឌ WHERE ត្រង់តែជួរដេកដែលត្រូវការសម្អាត និងធ្វើជាបាច់លើតារាងធំ ដើម្បីកាត់បន្ថយការចាក់សោ និងទំហំ WAL។",
    ],
    security: [
      "Preview affected columns first and check for unique-index collisions when lowercasing emails, because two accounts differing only by case could conflict during commit.",
      "ពិនិត្យជួរឈរជាមុន និងរកអ៊ីមែលស្ទួនខុសអក្សរធំ-តូច ព្រោះការបម្លែងជាអក្សរតូចអាចបង្កកំហុស unique constraint ពេល commit។",
    ],
    related: "sql-null-data-analyzer",
    errorProblem: [
      "Cleanup UPDATE fails with a NOT NULL violation when emptyToNull converts '' to NULL on a required column.",
      "ពាក្យបញ្ជា UPDATE បរាជ័យដោយកំហុស NOT NULL ពេល emptyToNull បម្លែង '' ទៅជា NULL លើជួរឈរតម្រូវ។",
    ],
    errorCause: [
      "NULLIF(TRIM(col), '') yields NULL for whitespace-only strings, which violates columns declared NOT NULL.",
      "NULLIF(TRIM(col), '') បង្កើត NULL សម្រាប់អក្សរទទេ ដែលល្មើសលក្ខខណ្ឌ NOT NULL របស់ជួរឈរ។",
    ],
    errorFix: [
      "Disable emptyToNull for NOT NULL columns or run two separate cleanup statements for nullable versus required columns.",
      "បិទ emptyToNull សម្រាប់ជួរឈរ NOT NULL ឬបំបែកការសម្អាតរវាងជួរឈរអាច NULL និងជួរឈរតម្រូវ។",
    ],
    verifyLabel: ["Test cleanup script inside a rolled-back transaction in psql", "សាកល្បងស្គ្រីបសម្អាតក្នុង transaction លើ psql"],
    verifyCommand: 'psql -d staging_db -c "SELECT COUNT(*) FROM customers WHERE email <> LOWER(TRIM(email));"',
  },

  "sql-data-migration-script-generator": {
    nameKh: "កម្មវិធីបង្កើតស្គ្រីបផ្ទេរទិន្នន័យ SQL",
    overview: [
      "Generates an idempotent, batched INSERT INTO ... SELECT ... WHERE NOT EXISTS migration script mapping source columns to renamed target columns cleanly.",
      "បង្កើតស្គ្រីបផ្ទេរទិន្នន័យជាបាច់ប្រភេទ idempotent ដោយប្រើ INSERT INTO ... SELECT ... WHERE NOT EXISTS និងផ្គូផ្គងជួរឈរពីតារាងចាស់ទៅតារាងថ្មី។",
    ],
    purpose: [
      "Backfill redesigned v2 tables incrementally in controlled batch sizes so retries never duplicate rows and production locks stay brief.",
      "ផ្ទេរទិន្នន័យទៅតារាងកំណែថ្មីជាបាច់តូចៗដែលអាចដំណើរការម្ដងទៀតបានដោយមិនស្ទួន និងមិនចាក់សោតារាងយូរ។",
    ],
    whenToUse: [
      "Use during expand-and-contract zero-downtime migrations when copying records from legacy_customers into a normalized customers schema.",
      "ប្រើក្នុងដំណើរការផ្ទេរទិន្នន័យដោយគ្មានការរអាក់រអួល (zero-downtime) ពេលចម្លងពីតារាងចាស់ទៅតារាងថ្មី។",
    ],
    step: [
      "Choose dialect, specify sourceTable and targetTable, write source -> target lines in columnMapping (first line acts as the idempotency key), and set batchSize (10 to 100000).",
      "ជ្រើស dialect កំណត់ sourceTable និង targetTable សរសេរការផ្គូផ្គង source -> target ក្នុង columnMapping (បន្ទាត់ដំបូងជាសោពិនិត្យស្ទួន) ហើយកំណត់ batchSize។",
    ],
    useCase: [
      "Migrating 500,000 rows from legacy_customers(id, full_name, email_addr) into customers(id, name, email) in repeatable 2,000-row chunks.",
      "ផ្ទេរទិន្នន័យ 500,000 ជួរដេកពី legacy_customers(id, full_name, email_addr) ទៅ customers(id, name, email) ម្ដង 2,000 ជួរដេក។",
    ],
    bestPractice: [
      "Ensure both source and target join keys are indexed so the WHERE NOT EXISTS anti-join stays fast as target row counts grow, and pause briefly between chunks to let replication catch up.",
      "ធានាថាជួរឈរសោលើតារាងប្រភព និងគោលដៅមានសន្ទស្សន៍ ដើម្បីឱ្យ WHERE NOT EXISTS រត់លឿន និងផ្អាកបន្តិចរវាងបាច់ដើម្បីកុំឱ្យយឺត replication។",
    ],
    security: [
      "Verify target row counts and checksums after the final batch before dropping source tables, and retain least-privilege write grants scoped strictly to the target table.",
      "ផ្ទៀងផ្ទាត់ចំនួនជួរដេក និង checksum ក្រោយបាច់ចុងក្រោយមុនលុបតារាងចាស់ ហើយកំណត់សិទ្ធិសរសេរត្រឹមតារាងគោលដៅប៉ុណ្ណោះ។",
    ],
    related: "sql-migration-diff-generator",
    errorProblem: [
      "Tool raises INVALID_MAPPING or batched migration slows dramatically on millions of rows.",
      "ឧបករណ៍បង្ហាញ INVALID_MAPPING ឬការផ្ទេរទិន្នន័យយឺតខ្លាំងលើតារាងរាប់លានជួរដេក។",
    ],
    errorCause: [
      "Each mapping line must follow source_col -> target_col syntax, and missing indexes on the target key turn NOT EXISTS into repeated table scans.",
      "បន្ទាត់នីមួយៗត្រូវប្រើទម្រង់ source_col -> target_col ហើយកង្វះសន្ទស្សន៍លើសោគោលដៅធ្វើឱ្យ NOT EXISTS ស្កេនតារាងទាំងមូល។",
    ],
    errorFix: [
      "Format every columnMapping line with an arrow (->), put the indexed primary key on line 1, and add a primary/unique index on the target key column.",
      "សរសេរ columnMapping ដោយប្រើសញ្ញា -> ដាក់ជួរឈរ primary key នៅបន្ទាត់ដំបូង និងបង្កើតសន្ទស្សន៍លើសោតារាងគោលដៅ។",
    ],
    verifyLabel: ["Run one migration batch and verify row progress in psql", "ដំណើរការមួយបាច់ និងពិនិត្យវឌ្ឍនភាពក្នុង psql"],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -d prod_stage -f data-migration.sql -c "SELECT COUNT(*) FROM customers;"',
  },

  // ── Group 8: Comparison & Database Design (15) ────────────────────────────
  "sql-diff-checker": {
    nameKh: "ឧបករណ៍ប្រៀបធៀបភាពខុសគ្នា SQL Diff",
    overview: [
      "Produces a unified line-by-line diff between two SQL scripts with addition/deletion counts and optional horizontal whitespace normalization.",
      "បង្កើតរបាយការណ៍ប្រៀបធៀប SQL ម្ដងមួយបន្ទាត់រវាងស្គ្រីបពីរ ដោយរាប់ចំនួនបន្ទាត់បន្ថែម លុប និងមានជម្រើសមិនគិតចន្លោះដេក។",
    ],
    purpose: [
      "Spot exact textual edits between two versions of a stored view, query refactor, or migration file without leaving the browser.",
      "រកឱ្យឃើញការកែប្រែអត្ថបទជាក់លាក់រវាងស្គ្រីប SQL កំណែចាស់ និងកំណែថ្មីបានភ្លាមៗក្នុងកម្មវិធីរុករក។",
    ],
    whenToUse: [
      "Use during pull-request reviews, hotfix audits, or comparing hand-edited reporting queries before committing changes to Git.",
      "ប្រើពេលពិនិត្យ Pull Request ផ្ទៀងផ្ទាត់ការកែបន្ទាន់ ឬប្រៀបធៀបសំណួររបាយការណ៍មុនបញ្ជូនកូដចូល Git។",
    ],
    step: [
      "Paste the baseline SQL in source, place the revised SQL in other, and toggle ignoreWhitespace when indentation changes should not clutter the diff.",
      "បិទភ្ជាប់ SQL ដើមក្នុង source ដាក់ SQL កែប្រែថ្មីក្នុង other ហើយបើក ignoreWhitespace ពេលមិនចង់ឱ្យការប្ដូរចន្លោះរំខានលទ្ធផល។",
    ],
    useCase: [
      "Comparing two iterations of a complex quarterly revenue CTE to verify only the date filter predicate changed before deployment.",
      "ប្រៀបធៀបសំណួរ CTE ចំណូលប្រចាំត្រីមាសពីរកំណែ ដើម្បីបញ្ជាក់ថាមានតែលក្ខខណ្ឌកាលបរិច្ឆេទប៉ុណ្ណោះដែលបានផ្លាស់ប្ដូរ។",
    ],
    bestPractice: [
      "Format both queries with the same SQL Formatter style before diffing when line breaks moved significantly across edits.",
      "រៀបចំទម្រង់សំណួរទាំងពីរឱ្យដូចគ្នាជាមុនសិន មុនប្រៀបធៀបប្រសិនបើមានការផ្លាស់ប្ដូរការចុះបន្ទាត់ច្រើន។",
    ],
    security: [
      "Strip literal API keys, customer emails, or temporary passwords from ad-hoc SQL snippets before pasting them into shared review tickets.",
      "ដកសោ API អ៊ីមែលអតិថិជន ឬពាក្យសម្ងាត់ចេញពីស្គ្រីប SQL មុនចែករំលែកលទ្ធផល diff ក្នុងប្រព័ន្ធតាមដានការងារ។",
    ],
    related: "sql-semantic-comparison",
    errorProblem: [
      "Diff flags every single line as modified even though the two SQL statements are logically identical.",
      "លទ្ធផល diff សម្គាល់ថាគ្រប់បន្ទាត់ខុសគ្នា ទោះបីពាក្យបញ្ជា SQL ទាំងពីរមានន័យដូចគ្នាក៏ដោយ។",
    ],
    errorCause: [
      "One script was minified onto a single line or uses different keyword casing and comment blocks.",
      "ស្គ្រីបមួយត្រូវបានបង្រួមនៅលើបន្ទាត់តែមួយ ឬប្រើអក្សរធំ-តូច និងមតិយោបល់ខុសគ្នា។",
    ],
    errorFix: [
      "Switch to SQL Semantic Comparison to compare AST structure independent of whitespace, line breaks, and comments.",
      "ប្ដូរទៅប្រើ SQL Semantic Comparison ដើម្បីប្រៀបធៀបរចនាសម្ពន្ធ AST ដោយមិនគិតចន្លោះ ការចុះបន្ទាត់ និងមតិយោបល់។",
    ],
    verifyLabel: ["Confirm both SQL files parse cleanly in psql", "ផ្ទៀងផ្ទាត់ថាឯកសារ SQL ទាំងពីរត្រឹមត្រូវក្នុង psql"],
    verifyCommand: 'psql -d dev_db -v ON_ERROR_STOP=1 -c "EXPLAIN SELECT 1;"',
  },

  "sql-semantic-comparison": {
    nameKh: "ឧបករណ៍ប្រៀបធៀបអត្ថន័យ SQL",
    overview: [
      "Evaluates structural SQL equivalence by parsing both queries into ASTs (with normalized token fallback) while ignoring formatting, comments, and keyword casing.",
      "ពិនិត្យភាពសមមូលផ្នែករចនាសម្ពន្ធ SQL ដោយញែកសំណួរទាំងពីរជា AST (ឬ token ស្តង់ដារ) ដោយមិនគិតទម្រង់ មតិយោបល់ និងអក្សរធំ-តូចនៃពាក្យគន្លឹះ។",
    ],
    purpose: [
      "Prove that a reformatting pass, comment cleanup, or lint fix did not accidentally alter query semantics or predicate logic.",
      "បញ្ជាក់ថាការរៀបចំទម្រង់ ការលុបមតិយោបល់ ឬការកែ lint មិនបានផ្លាស់ប្ដូរអត្ថន័យ ឬលក្ខខណ្ឌរបស់សំណួរ SQL ឡើយ។",
    ],
    whenToUse: [
      "Use after running automated SQL formatters, minifiers, or comment removers on mission-critical billing and reporting queries.",
      "ប្រើបន្ទាប់ពីដំណើរការ SQL formatter, minifier ឬលុបមតិយោបល់លើសំណួរហិរញ្ញវត្ថុ និងរបាយការណ៍សំខាន់ៗ។",
    ],
    step: [
      "Paste the original statement into source, paste the rewritten statement into other, and select the matching dialect so the AST parser uses accurate grammar.",
      "បិទភ្ជាប់ពាក្យបញ្ជាដើមក្នុង source ដាក់ពាក្យបញ្ជាថ្មីក្នុង other ហើយជ្រើស dialect ឱ្យត្រូវដើម្បីឱ្យ parser ញែក AST បានត្រឹមត្រូវ។",
    ],
    useCase: [
      "Confirming that a pretty-printed 40-line SELECT query with added inline comments remains AST-identical to the legacy one-line production query.",
      "បញ្ជាក់ថាសំណួរ SELECT 40 បន្ទាត់ដែលទើបរៀបចំទម្រង់ថ្មី និងដាក់មតិយោបល់ នៅតែមាន AST ដូចគ្នានឹងសំណួរមួយបន្ទាត់ចាស់។",
    ],
    bestPractice: [
      "Remember that AST comparison detects structural identity, not algebraic equivalence (such as A AND B vs B AND A), so test refactored joins against real rows too.",
      "ចងចាំថាការប្រៀបធៀប AST ពិនិត្យភាពដូចគ្នានៃរចនាសម្ពន្ធ មិនមែនការប្ដូរទីតាំងលក្ខខណ្ឌដូច A AND B ទល់នឹង B AND A ទេ ដូច្នេះត្រូវសាកល្បងលទ្ធផលពិតផង។",
    ],
    security: [
      "Semantic diffing helps security reviewers spot stealthy WHERE-clause removals or OR 1=1 injections hidden inside noisy formatting-only pull requests.",
      "ការប្រៀបធៀបអត្ថន័យជួយអ្នកត្រួតពិនិត្យសុវត្ថិភាពរកឃើញការលុបលក្ខខណ្ឌ WHERE ឬការលួចបន្ថែម OR 1=1 ដែលលាក់ខ្លួនក្នុងការកែទម្រង់កូដ។",
    ],
    related: "sql-query-result-comparison",
    errorProblem: [
      "Comparison falls back to normalized_tokens instead of full ast mode on vendor-specific extensions.",
      "ការប្រៀបធៀបធ្លាក់ទៅប្រើ normalized_tokens ជំនួស ast លើវាក្យសម្ពន្ធពិសេសរបស់ម៉ាស៊ីនខ្លះ។",
    ],
    errorCause: [
      "Certain proprietary clauses or mismatched dialect selections fail strict AST parsing, triggering the token-stream fallback.",
      "ពាក្យបញ្ជាផ្ដាច់មុខខ្លះ ឬការជ្រើស dialect ខុសធ្វើឱ្យ AST parser ញែកមិនចេញ ហើយប្រើ token ជំនួស។",
    ],
    errorFix: [
      "Verify the dialect dropdown matches your engine (e.g. postgresql vs sqlserver) and remove client commands like \\g or GO.",
      "ផ្ទៀងផ្ទាត់ថាបានជ្រើស dialect ត្រឹមត្រូវតាមម៉ាស៊ីន ហើយដកពាក្យបញ្ជា client ដូច \\g ឬ GO ចេញ។",
    ],
    verifyLabel: ["Cross-check query plan equivalence on PostgreSQL", "ផ្ទៀងផ្ទាត់ផែនការដំណើរការសំណួរលើ PostgreSQL"],
    verifyCommand: 'psql -d staging_db -c "EXPLAIN (COSTS OFF) SELECT id, email FROM customers WHERE id = 1;"',
  },

  "sql-schema-comparison": {
    nameKh: "ឧបករណ៍ប្រៀបធៀប Schema SQL ទាំងមូល",
    overview: [
      "Compares two complete DDL schemas structurally, reporting added or removed tables, column modifications, index deltas, constraint changes, and heuristic rename hints.",
      "ប្រៀបធៀប DDL schema ពេញលេញពីរតាមរចនាសម្ពន្ធ ដោយរាយការណ៍តារាងបន្ថែម លុប ការកែជួរឈរ សន្ទស្សន៍ constraint និងការទស្សន៍ទាយឈ្មោះជួរឈរដែលប្ដូរ។",
    ],
    purpose: [
      "Detect schema drift between production, staging, and Git migration baselines before releases fail mid-deployment.",
      "ស្វែងរកភាពខុសគ្នារវាង schema របស់ production, staging និងកូដក្នុង Git មុនការដាក់ឱ្យដំណើរការជួបបញ្ហា។",
    ],
    whenToUse: [
      "Use prior to release cutovers, after emergency production hotfixes, or when reconciling schema dumps exported from two regional clusters.",
      "ប្រើមុនការបញ្ចេញកំណែថ្មី ក្រោយការកែបន្ទាន់លើ production ឬពេលផ្ទៀងផ្ទាត់ schema ពីម៉ាស៊ីនមេពីរតំបន់ផ្សេងគ្នា។",
    ],
    step: [
      "Paste the baseline DDL into source, paste the target environment DDL into other, and choose the matching dialect to produce a full drift report.",
      "បិទភ្ជាប់ DDL ដើមក្នុង source ដាក់ DDL គោលដៅក្នុង other និងជ្រើស dialect ឱ្យត្រូវ ដើម្បីទទួលបានរបាយការណ៍ភាពខុសគ្នាពេញលេញ។",
    ],
    useCase: [
      "Comparing pg_dump --schema-only output from staging against production to catch an untracked phone column and a widened NUMERIC(14,2) field.",
      "ប្រៀបធៀបលទ្ធផល pg_dump --schema-only រវាង staging និង production ដើម្បីរកជួរឈរ phone ថ្មី និងការពង្រីក NUMERIC(14,2)។",
    ],
    bestPractice: [
      "Inspect every possibleRenames entry manually, because schema diffing cannot distinguish a column rename from a drop-plus-add of the same type without migration history.",
      "ពិនិត្យរាល់ចំណុច possibleRenames ដោយផ្ទាល់ ព្រោះការប្រៀបធៀប DDL តែឯងមិនអាចបញ្ជាក់ 100% ថាជាការប្ដូរឈ្មោះ ឬលុបហើយបង្កើតថ្មីទេ។",
    ],
    security: [
      "Use schema-only exports (--schema-only / --no-data) when comparing environments so customer data rows never leave production.",
      "ប្រើតែការនាំចេញ schema សុទ្ធ (--schema-only / --no-data) ពេលប្រៀបធៀបបរិស្ថាន ដើម្បីកុំឱ្យទិន្នន័យអតិថិជនចេញពី production។",
    ],
    related: "sql-migration-diff-generator",
    errorProblem: [
      "Identical live databases show spurious differences when one dump includes dialect storage comments or different statement ordering.",
      "មូលដ្ឋានទិន្នន័យដូចគ្នាបង្ហាញភាពខុសគ្នាពេលឯកសារ dump មានជម្រើសតារាង ឬប្រភេទទិន្នន័យសរសេរផ្សេងគ្នា (ឧ. INT ទល់នឹង INTEGER)។",
    ],
    errorCause: [
      "Raw type aliases like INT vs INTEGER or VARCHAR vs CHARACTER VARYING differ textually even when equivalent.",
      "ឈ្មោះប្រភេទដូចជា INT ទល់នឹង INTEGER ឬ VARCHAR ទល់នឹង CHARACTER VARYING សរសេរអក្សរខុសគ្នាទោះមានន័យដូចគ្នា។",
    ],
    errorFix: [
      "Export both environments using the exact same CLI dump flags and version (e.g. pg_dump --schema-only --no-owner --no-privileges).",
      "នាំចេញ schema ពីបរិស្ថានទាំងពីរដោយប្រើជម្រើស CLI ដូចគ្នា (ឧ. pg_dump --schema-only --no-owner --no-privileges)។",
    ],
    verifyLabel: ["Inspect live public tables and columns in PostgreSQL via psql", "ពិនិត្យតារាង និងជួរឈរជាក់ស្ដែងក្នុង PostgreSQL តាម psql"],
    verifyCommand:
      "psql -d staging_db -c \"SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position;\"",
  },

  "sql-table-comparison": {
    nameKh: "ឧបករណ៍ប្រៀបធៀបតារាង SQL",
    overview: [
      "Inventories tables across two DDL scripts, listing sourceTables, targetTables, addedTables, removedTables, and concise per-table column delta summaries.",
      "រាយបញ្ជី និងប្រៀបធៀបតារាងរវាងស្គ្រីប DDL ពីរ ដោយបង្ហាញ sourceTables, targetTables, addedTables, removedTables និងសង្ខេបការកែជួរឈរក្នុងតារាងនីមួយៗ។",
    ],
    purpose: [
      "Get a fast high-level architectural overview of which tables appeared, disappeared, or changed shape between two software releases.",
      "ទទួលបានទិដ្ឋភាពទូទៅរហ័សអំពីតារាងណាខ្លះដែលត្រូវបានបន្ថែម លុប ឬកែប្រែរចនាសម្ពន្ធរវាងកំណែកម្មវិធីពីរ។",
    ],
    whenToUse: [
      "Use during release readiness meetings or microservice decomposition when checking table ownership and inventory parity.",
      "ប្រើក្នុងកិច្ចប្រជុំមុនចេញកំណែថ្មី ឬពេលបំបែក microservice ដើម្បីផ្ទៀងផ្ទាត់បញ្ជីតារាងដែលមាន។",
    ],
    step: [
      "Paste the older schema DDL in source, paste the newer schema DDL in other, and select dialect to inspect table additions, removals, and modified column counts.",
      "បិទភ្ជាប់ DDL ចាស់ក្នុង source ដាក់ DDL ថ្មីក្នុង other និងជ្រើស dialect ដើម្បីមើលតារាងបន្ថែម លុប និងចំនួនជួរឈរដែលផ្លាស់ប្ដូរ។",
    ],
    useCase: [
      "Verifying that a v2 commerce release added the invoices table while modifying customers (+1 column) and orders (1 type change) without dropping legacy tables.",
      "ផ្ទៀងផ្ទាត់ថាកំណែ v2 បានបន្ថែមតារាង invoices និងកែ customers (+1 ជួរឈរ) និង orders ដោយមិនបានលុបតារាងចាស់ណាមួយ។",
    ],
    bestPractice: [
      "Treat any unexpected entry in removedTables as a release blocker until confirmed by an approved deprecation ticket and backup plan.",
      "ចាត់ទុកគ្រប់តារាងក្នុង removedTables ដែលមិនបានគ្រោងទុកជាបញ្ហារារាំងការដាក់ដំណើរការ រហូតមានការអនុម័ត និងផែនការ backup ច្បាស់លាស់។",
    ],
    security: [
      "Audit newly addedTables for sensitive PII domains early so encryption, masking, and role-based access rules ship alongside the table.",
      "ត្រួតពិនិត្យតារាងថ្មីក្នុង addedTables តាំងពីដំបូង ដើម្បីកំណត់សិទ្ធិចូលប្រើ និងវិធានការការពារទិន្នន័យរសើបទាន់ពេល។",
    ],
    related: "sql-schema-comparison",
    errorProblem: [
      "Table appears simultaneously in removedTables and addedTables after adding a schema qualifier.",
      "តារាងតែមួយបង្ហាញទាំងក្នុង removedTables និង addedTables ក្រោយបន្ថែមឈ្មោះ schema ពីមុខ។",
    ],
    errorCause: [
      "Comparing unqualified orders against public.orders treats them as distinct table identifier strings.",
      "ការប្រៀបធៀបឈ្មោះ orders ទល់នឹង public.orders ចាត់ទុកថាជាឈ្មោះតារាងពីរផ្សេងគ្នា។",
    ],
    errorFix: [
      "Normalize schema prefixes consistently in both source and other before running the comparison.",
      "ប្រើ ឬដកបុព្វបទ schema ឱ្យដូចគ្នាទាំងក្នុង source និង other មុនដំណើរការប្រៀបធៀប។",
    ],
    verifyLabel: ["List current live tables in MySQL to cross-check inventory", "បង្ហាញបញ្ជីតារាងជាក់ស្ដែងក្នុង MySQL ដើម្បីផ្ទៀងផ្ទាត់"],
    verifyCommand: 'mysql -u root -p -e "SHOW FULL TABLES FROM app_db;"',
  },

  "sql-column-comparison": {
    nameKh: "ឧបករណ៍ប្រៀបធៀបជួរឈរ SQL",
    overview: [
      "Drills into modified tables to expose added columns, removed columns, data-type or nullability transitions, default changes, and heuristic column rename candidates.",
      "ពិនិត្យស៊ីជម្រៅលើតារាងដែលផ្លាស់ប្ដូរ ដើម្បីបង្ហាញជួរឈរបន្ថែម ជួរឈរលុប ការប្ដូរប្រភេទទិន្នន័យ/NULL, default និងការទស្សន៍ទាយការប្ដូរឈ្មោះជួរឈរ។",
    ],
    purpose: [
      "Catch subtle breaking column edits—like narrowing a VARCHAR, switching NULL to NOT NULL, or dropping a column—before ORM entities fail at runtime.",
      "ចាប់ឱ្យទាន់ការកែប្រែជួរឈរដែលអាចបង្កកំហុស ដូចជាបង្រួមប្រវែង VARCHAR ប្ដូរ NULL ទៅ NOT NULL ឬលុបជួរឈរ មុនពេល ORM គាំង។",
    ],
    whenToUse: [
      "Use when reviewing Flyway/Liquibase DDL pull requests or auditing downstream ETL column compatibility before schema upgrades.",
      "ប្រើពេលពិនិត្យ Pull Request របស់ Flyway/Liquibase ឬផ្ទៀងផ្ទាត់ភាពឆបគ្នានៃជួរឈរសម្រាប់បំពង់ ETL មុនដំឡើងកំណែ schema។",
    ],
    step: [
      "Enter the baseline CREATE TABLE DDL in source, enter the updated DDL in other, and choose dialect to view granular columnChanges per table.",
      "បញ្ចូល CREATE TABLE DDL ដើមក្នុង source ដាក់ DDL ថ្មីក្នុង other ហើយជ្រើស dialect ដើម្បីមើល columnChanges លម្អិតតាមតារាង។",
    ],
    useCase: [
      "Spotting that orders.total_amount widened from NUMERIC(12,2) to NUMERIC(14,2) while customers gained a nullable phone VARCHAR(32) column.",
      "រកឃើញថា orders.total_amount ពង្រីកពី NUMERIC(12,2) ទៅ NUMERIC(14,2) ហើយ customers បន្ថែមជួរឈរ phone VARCHAR(32) ដែលអាច NULL។",
    ],
    bestPractice: [
      "Roll out NOT NULL tightening in two phases: backfill NULLs and add a NOT VALID check constraint first, then validate without long table locks.",
      "អនុវត្តការប្ដូរជា NOT NULL ជាពីរដំណាក់កាល៖ បំពេញតម្លៃ NULL ជាមុន រួចផ្ទៀងផ្ទាត់ដើម្បីជៀសវាងការចាក់សោតារាងយូរ។",
    ],
    security: [
      "Verify that removed or renamed columns do not silently drop audit timestamps (created_at, updated_by) required for compliance traceability.",
      "ផ្ទៀងផ្ទាត់ថាការលុប ឬប្ដូរឈ្មោះជួរឈរមិនបានដកជួរឈរតាមដាន audit (created_at, updated_by) ចេញដោយចៃដន្យឡើយ។",
    ],
    related: "sql-table-comparison",
    errorProblem: [
      "Column appears as both removed and added instead of renamed in the diff output.",
      "ជួរឈរដែលបានប្ដូរឈ្មោះបង្ហាញថាជាការលុប និងបន្ថែមថ្មី ជំនួសឱ្យការប្ដូរឈ្មោះ។",
    ],
    errorCause: [
      "Static DDL comparison matches columns by identifier name; heuristic rename detection only flags pairs sharing canonical type and nullability.",
      "ការប្រៀបធៀប DDL ផ្គូផ្គងតាមឈ្មោះជួរឈរ ហើយការទស្សន៍ទាយឈ្មោះថ្មីដំណើរការតែពេលប្រភេទទិន្នន័យ និងភាពអាច NULL ដូចគ្នាប៉ុណ្ណោះ។",
    ],
    errorFix: [
      "Review the possibleRenames array and emit an explicit ALTER TABLE ... RENAME COLUMN migration instead of DROP + ADD.",
      "ពិនិត្យបញ្ជី possibleRenames ហើយសរសេរ ALTER TABLE ... RENAME COLUMN ដោយផ្ទាល់ជំនួស DROP + ADD។",
    ],
    verifyLabel: ["Inspect exact live column types and nullability in PostgreSQL", "ពិនិត្យប្រភេទជួរឈរ និងភាពអាច NULL ជាក់ស្ដែងក្នុង PostgreSQL"],
    verifyCommand: 'psql -d staging_db -c "\\d+ orders"',
  },

  "sql-index-comparison": {
    nameKh: "ឧបករណ៍ប្រៀបធៀបសន្ទស្សន៍ SQL Index",
    overview: [
      "Compares secondary CREATE INDEX statements between two schemas, displaying sourceIndexCount, targetIndexCount, addedIndexes, and removedIndexes.",
      "ប្រៀបធៀបពាក្យបញ្ជា CREATE INDEX រវាង schema ពីរ ដោយបង្ហាញ sourceIndexCount, targetIndexCount, addedIndexes និង removedIndexes។",
    ],
    purpose: [
      "Prevent production performance regressions caused by missing staging indexes, renamed composite keys, or accidentally dropped lookup indexes.",
      "ការពារការធ្លាក់ចុះល្បឿនលើ production ដែលបង្កដោយការភ្លេចបង្កើតសន្ទស្សន៍ ឬការលុបសន្ទស្សន៍ស្វែងរកដោយអចេតនា។",
    ],
    whenToUse: [
      "Use when investigating why a query is fast in staging yet slow in production, or auditing index parity across multi-tenant shards.",
      "ប្រើពេលស៊ើបអង្កេតមូលហេតុដែលសំណួរលឿនក្នុង staging ប៉ុន្តែយឺតលើ production ឬពិនិត្យភាពដូចគ្នានៃសន្ទស្សន៍រវាង shard។",
    ],
    step: [
      "Paste schema DDL including CREATE INDEX statements into source and other, then choose dialect to audit missing or extra indexes.",
      "បិទភ្ជាប់ DDL រួមទាំង CREATE INDEX ក្នុង source និង other រួចជ្រើស dialect ដើម្បីត្រួតពិនិត្យសន្ទស្សន៍ដែលបាត់ ឬលើស។",
    ],
    useCase: [
      "Discovering that idx_orders_status exists on staging after a hotfix but was never added to the production migration branch.",
      "រកឃើញថា idx_orders_status មានលើ staging ក្រោយការកែបន្ទាន់ ប៉ុន្តែមិនទាន់បានបញ្ចូលក្នុង migration របស់ production ទេ។",
    ],
    bestPractice: [
      "Create missing production indexes with CREATE INDEX CONCURRENTLY (PostgreSQL) or ALGORITHM=INPLACE, LOCK=NONE (MySQL) to avoid blocking live writes.",
      "បង្កើតសន្ទស្សន៍ដែលខ្វះលើ production ដោយប្រើ CONCURRENTLY (PostgreSQL) ឬ ONLINE/INPLACE (MySQL/SQL Server) ដើម្បីកុំឱ្យរាំងស្ទះការសរសេរ។",
    ],
    security: [
      "Audit UNIQUE index removals carefully because dropping a unique index on email or API token hashes can silently permit duplicate accounts.",
      "ត្រួតពិនិត្យការលុប UNIQUE index ដោយប្រុងប្រយ័ត្ន ព្រោះវាអាចអនុញ្ញាតឱ្យបង្កើតគណនី ឬ token ស្ទួនដោយស្ងាត់ៗ។",
    ],
    related: "sql-index-recommendation-tool",
    errorProblem: [
      "Inline PRIMARY KEY or UNIQUE constraints do not appear in the secondary CREATE INDEX count.",
      "សន្ទស្សន៍ស្វ័យប្រវត្តិពី PRIMARY KEY ឬ UNIQUE ក្នុងតារាងមិនបង្ហាញក្នុងចំនួន CREATE INDEX ទេ។",
    ],
    errorCause: [
      "This tool diffs explicit CREATE INDEX definitions while table-level PK and UNIQUE constraints are compared by the Constraint Comparison tool.",
      "ឧបករណ៍នេះប្រៀបធៀបពាក្យបញ្ជា CREATE INDEX ដាច់ដោយឡែក ចំណែក PK និង UNIQUE ក្នុងតារាងត្រូវប្រៀបធៀបដោយឧបករណ៍ Constraint Comparison។",
    ],
    errorFix: [
      "Pair Index Comparison with SQL Constraint Comparison to audit both explicit secondary indexes and constraint-backed unique indexes.",
      "ប្រើ Index Comparison រួមជាមួយ SQL Constraint Comparison ដើម្បីពិនិត្យទាំងសន្ទស្សន៍រង និងសន្ទស្សន៍ពី constraint។",
    ],
    verifyLabel: ["List active indexes on a table in SQLite", "បង្ហាញសន្ទស្សន៍ដែលមានលើតារាងក្នុង SQLite"],
    verifyCommand: "sqlite3 app.db \"PRAGMA index_list('orders');\"",
  },

  "sql-constraint-comparison": {
    nameKh: "ឧបករណ៍ប្រៀបធៀប Constraint ក្នុង SQL",
    overview: [
      "Extracts and compares PRIMARY KEY, FOREIGN KEY target mappings, UNIQUE, and CHECK constraint signatures table by table across two DDL versions.",
      "ស្រង់ និងប្រៀបធៀប PRIMARY KEY, FOREIGN KEY, UNIQUE និង CHECK constraint តាមតារាងនីមួយៗរវាង DDL ពីរកំណែ។",
    ],
    purpose: [
      "Ensure data-integrity rules—referential links, positivity checks, and uniqueness guarantees—never regress silently during schema changes.",
      "ធានាថាច្បាប់រក្សាភាពត្រឹមត្រូវនៃទិន្នន័យ (FK, UNIQUE, CHECK, PK) មិនត្រូវបានលុបបាត់ដោយស្ងាត់ៗក្នុងពេលកែ schema។",
    ],
    whenToUse: [
      "Use when auditing financial ledger schemas, verifying ORM-generated migrations, or checking if foreign keys were stripped during a data restore.",
      "ប្រើពេលត្រួតពិនិត្យ schema ហិរញ្ញវត្ថុ ពិនិត្យ migration ពី ORM ឬផ្ទៀងផ្ទាត់ថា foreign key មិនបានបាត់ក្រោយ restore។",
    ],
    step: [
      "Put the baseline DDL in source, put the candidate DDL in other, and select dialect to inspect per-table added and removed constraints.",
      "ដាក់ DDL ដើមក្នុង source ដាក់ DDL ថ្មីក្នុង other ហើយជ្រើស dialect ដើម្បីពិនិត្យ constraint ដែលបានបន្ថែម ឬលុបតាមតារាងនីមួយៗ។",
    ],
    useCase: [
      "Catching that a refactored orders table accidentally dropped CHECK (total_amount >= 0) and FK(customer_id->customers.id) during a table rebuild.",
      "ចាប់បានថាការកសាងតារាង orders ឡើងវិញបានធ្វើឱ្យបាត់ CHECK (total_amount >= 0) និង FK(customer_id->customers.id) ដោយអចេតនា។",
    ],
    bestPractice: [
      "Always give constraints explicit, deterministic names (pk_, fk_, uq_, chk_) so ALTER TABLE DROP CONSTRAINT migrations behave identically across environments.",
      "ដាក់ឈ្មោះ constraint ឱ្យច្បាស់លាស់ (pk_, fk_, uq_, chk_) ដើម្បីឱ្យពាក្យបញ្ជា ALTER TABLE DROP CONSTRAINT ដំណើរការដូចគ្នាគ្រប់បរិស្ថាន។",
    ],
    security: [
      "Integrity constraints are a core defense-in-depth layer against logic tampering (such as negative transfer balances) even if application validation is bypassed.",
      "Constraint គឺជាស្រទាប់ការពារសំខាន់ទប់ស្កាត់ទិន្នន័យខុសប្រក្រតីដូចជាទឹកប្រាក់អវិជ្ជមាន ទោះបីការផ្ទៀងផ្ទាត់លើកម្មវិធីត្រូវបានរំលងក៏ដោយ។",
    ],
    related: "sql-constraint-validator",
    errorProblem: [
      "A CHECK constraint appears both removed and added after trivial formatting changes inside its expression.",
      "CHECK constraint បង្ហាញទាំងលុប និងបន្ថែមថ្មី ក្រោយមានការកែចន្លោះ ឬវង់ក្រចកតិចតួចក្នុងកន្សោម។",
    ],
    errorCause: [
      "Constraint signatures compare the normalized expression string, so extra parentheses or spacing alter the signature text.",
      "ហត្ថលេខា constraint ប្រៀបធៀបអត្ថបទកន្សោម ដូច្នេះវង់ក្រចក ឬចន្លោះបន្ថែមធ្វើឱ្យវាខុសគ្នា។",
    ],
    errorFix: [
      "Keep CHECK expressions concise and consistently formatted across migration files to eliminate noisy diffs.",
      "សរសេរកន្សោម CHECK ឱ្យខ្លី និងមានទម្រង់ដូចគ្នាក្នុងឯកសារ migration ដើម្បីកុំឱ្យមាន diff រំខាន។",
    ],
    verifyLabel: [
      "Query live table constraints from PostgreSQL information_schema",
      "ពិនិត្យ constraint ជាក់ស្ដែងពី information_schema លើ PostgreSQL",
    ],
    verifyCommand:
      "psql -d staging_db -c \"SELECT conname, contype, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'orders'::regclass;\"",
  },

  "sql-migration-diff-generator": {
    nameKh: "កម្មវិធីបង្កើតស្គ្រីប Migration ពីភាពខុសគ្នា SQL",
    overview: [
      "Synthesizes forward DDL migration statements (CREATE TABLE, ALTER TABLE ADD/MODIFY/ALTER COLUMN) from two schemas while commenting out DROP statements by default.",
      "បង្កើតពាក្យបញ្ជា migration ទៅមុខ (CREATE TABLE, ALTER TABLE ADD/MODIFY/ALTER COLUMN) ពី schema ពីរ ដោយដាក់មតិយោបល់ការពារលើពាក្យបញ្ជា DROP តាមលំនាំដើម។",
    ],
    purpose: [
      "Turn a desired target schema snapshot into a reviewable, dialect-aware Flyway, Liquibase, or Prisma SQL migration draft in seconds.",
      "បម្លែងរូបភាព schema គោលដៅទៅជាស្គ្រីប migration សម្រាប់ Flyway, Liquibase ឬ Prisma ដោយសុវត្ថិភាពក្នុងរយៈពេលប៉ុន្មានវិនាទី។",
    ],
    whenToUse: [
      "Use when evolving an existing schema iteratively and wanting an automatic starting migration draft with safety guards on destructive drops.",
      "ប្រើពេលកែប្រែ schema បន្តបន្ទាប់ ហើយចង់បានស្គ្រីប migration ដំបូងដោយស្វ័យប្រវត្តិដែលមានការការពារលើការលុបតារាង ឬជួរឈរ។",
    ],
    step: [
      "Paste the current production DDL in source, paste the desired target DDL in other, choose dialect, and leave includeDestructiveDrops off until you verify drops.",
      "បិទភ្ជាប់ DDL បច្ចុប្បន្នក្នុង source ដាក់ DDL គោលដៅក្នុង other ជ្រើស dialect និងបិទ includeDestructiveDrops សិនរហូតផ្ទៀងផ្ទាត់ការលុបរួច។",
    ],
    useCase: [
      "Generating PostgreSQL ALTER TABLE customers ADD COLUMN phone VARCHAR(32), ALTER COLUMN total_amount TYPE NUMERIC(14,2), and CREATE TABLE invoices from v1 to v2 DDL.",
      "បង្កើត ALTER TABLE customers ADD COLUMN phone, ALTER COLUMN total_amount TYPE NUMERIC(14,2) និង CREATE TABLE invoices ពី v1 ទៅ v2 លើ PostgreSQL។",
    ],
    bestPractice: [
      "Always pair generated forward migrations with a rollback plan, and split destructive DROP COLUMN / DROP TABLE statements into a follow-up deploy after code stops reading them.",
      "ភ្ជាប់ផែនការ rollback ជានិច្ច ហើយបំបែក DROP COLUMN / DROP TABLE ទៅការដាក់ដំណើរការបន្ទាប់ ក្រោយកូដឈប់អានជួរឈរនោះ។",
    ],
    security: [
      "Keep includeDestructiveDrops disabled during initial review and require peer DBA sign-off before uncommenting any DROP TABLE or DROP COLUMN statement.",
      "ទុក includeDestructiveDrops បិទក្នុងពេលពិនិត្យដំបូង និងតម្រូវឱ្យមានការអនុម័តពីក្រុម DBA មុនបើកដំណើរការ DROP TABLE ឬ DROP COLUMN។",
    ],
    related: "sql-rollback-script-generator",
    errorProblem: [
      "Generated ALTER TABLE ADD COLUMN ... NOT NULL fails on a populated table lacking a DEFAULT value.",
      "ពាក្យបញ្ជា ALTER TABLE ADD COLUMN ... NOT NULL បរាជ័យលើតារាងដែលមានទិន្នន័យស្រាប់ដោយគ្មាន DEFAULT។",
    ],
    errorCause: [
      "Database engines cannot populate existing rows for a new NOT NULL column unless a DEFAULT expression is supplied.",
      "ម៉ាស៊ីនមូលដ្ឋានទិន្នន័យមិនដឹងត្រូវដាក់តម្លៃអ្វីសម្រាប់ជួរដេកចាស់ពេលបន្ថែមជួរឈរ NOT NULL ដោយគ្មាន DEFAULT ឡើយ។",
    ],
    errorFix: [
      "Add a DEFAULT clause to the ADD COLUMN statement, or add the column nullable, backfill existing rows, and then apply SET NOT NULL.",
      "បន្ថែម DEFAULT ក្នុង ADD COLUMN ឬបង្កើតជួរឈរអាច NULL សិន រួចបំពេញទិន្នន័យទើបដាក់ SET NOT NULL តាមក្រោយ។",
    ],
    verifyLabel: ["Test generated forward migration against a staging clone in psql", "សាកល្បង migration លើ staging clone តាម psql"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -d staging_clone -f migration-diff.sql",
  },

  "sql-schema-merge": {
    nameKh: "ឧបករណ៍រួមបញ្ចូល Schema SQL",
    overview: [
      "Combines two CREATE TABLE schema scripts into one unified DDL file, preserving all tables and merging non-duplicate columns and foreign keys per shared table.",
      "រួមបញ្ចូលស្គ្រីប CREATE TABLE schema ពីរទៅជាឯកសារ DDL តែមួយ ដោយរក្សាតារាងទាំងអស់ និងបញ្ចូលជួរឈរ ឬ foreign key ថ្មីៗដោយមិនស្ទួន។",
    ],
    purpose: [
      "Reconcile parallel feature-branch schemas or combine modular domain DDL files into a single clean bootstrap schema.",
      "ផ្សំ schema ពីមែកធាងអភិវឌ្ឍន៍ពីរផ្សេងគ្នា ឬរួមបញ្ចូលឯកសារ DDL តាមម៉ូឌុលទៅជា schema ដំឡើងដំបូងតែមួយ។",
    ],
    whenToUse: [
      "Use when two engineering squads added separate columns or tables to the same service schema and need a consolidated baseline DDL.",
      "ប្រើពេលក្រុមវិស្វករពីរបានបន្ថែមជួរឈរ ឬតារាងផ្សេងគ្នាលើ schema តែមួយ ហើយត្រូវការបញ្ចូលគ្នាជា DDL រួម។",
    ],
    step: [
      "Paste the primary schema DDL in source, paste the secondary branch DDL in other, and select dialect to emit the merged CREATE TABLE output.",
      "បិទភ្ជាប់ schema ចម្បងក្នុង source ដាក់ schema មែកទីពីរក្នុង other ហើយជ្រើស dialect ដើម្បីបង្កើត CREATE TABLE ដែលបានរួមបញ្ចូល។",
    ],
    useCase: [
      "Merging a billing squad's invoices table and phone column addition into the core customer-orders schema without losing existing constraints.",
      "រួមបញ្ចូលតារាង invoices និងជួរឈរ phone ពីក្រុមវិក្កយបត្រចូលទៅក្នុង schema customers-orders ដោយមិនបាត់ constraint ដើម។",
    ],
    bestPractice: [
      "Run SQL Schema Validator and ER Diagram Generator on the merged output to confirm foreign key references resolve cleanly across merged modules.",
      "ដំណើរការ SQL Schema Validator និង ER Diagram Generator លើលទ្ធផលរួមបញ្ចូល ដើម្បីផ្ទៀងផ្ទាត់ថា foreign key ទាំងអស់ភ្ជាប់គ្នាត្រឹមត្រូវ។",
    ],
    security: [
      "Review merged tables carefully when combining schemas from different teams so privileged internal columns are not inadvertently exposed in shared views.",
      "ពិនិត្យតារាងដែលបានរួមបញ្ចូលដោយប្រុងប្រយ័ត្ន ដើម្បីកុំឱ្យជួរឈរផ្ទៃក្នុងសម្ងាត់ធ្លាយទៅក្នុង view ប្រើរួម។",
    ],
    related: "sql-schema-validator",
    errorProblem: [
      "Conflicting column types on the same table keep the left (source) definition silently.",
      "ជួរឈរឈ្មោះដូចគ្នាដែលមានប្រភេទទិន្នន័យខុសគ្នារក្សាទុកតែការកំណត់ពីខាង source ប៉ុណ្ណោះ។",
    ],
    errorCause: [
      "Schema merge deduplicates matching column names by retaining the first definition from source and appending only new column names from other.",
      "ការរួមបញ្ចូល schema រក្សាទុកជួរឈរដំបូងពី source ហើយបន្ថែមតែឈ្មោះជួរឈរថ្មីពី other។",
    ],
    errorFix: [
      "Run SQL Column Comparison beforehand to resolve any same-name type conflicts deliberately before merging.",
      "ប្រើ SQL Column Comparison ជាមុន ដើម្បីដោះស្រាយជួរឈរឈ្មោះដូចគ្នាដែលមានប្រភេទខុសគ្នាមុនពេលរួមបញ្ចូល។",
    ],
    verifyLabel: ["Validate merged schema DDL in an empty MySQL database", "ផ្ទៀងផ្ទាត់ schema ដែលបានរួមបញ្ចូលក្នុង MySQL"],
    verifyCommand: "mysql -u root -p --database=merged_check < merged-schema.sql",
  },

  "sql-er-diagram-generator": {
    nameKh: "កម្មវិធីបង្កើតដ្យាក្រាម ER ពី SQL",
    overview: [
      "Parses CREATE TABLE DDL and renders both a crisp vector SVG entity-relationship diagram (with PK/FK badges and connector lines) and copyable Mermaid erDiagram code.",
      "ញែក CREATE TABLE DDL ដើម្បីគូរដ្យាក្រាម ER ជា SVG (មានស្លាក PK/FK និងខ្សែភ្ជាប់) ព្រមទាំងបង្កើតកូដ Mermaid erDiagram ដែលអាចចម្លងប្រើបាន។",
    ],
    purpose: [
      "Visualize relational table structures and foreign-key cardinality instantly for architecture docs, GitHub READMEs, and onboarding walkthroughs.",
      "មើលរចនាសម្ពន្ធតារាង និងទំនាក់ទំនង foreign key ជាដ្យាក្រាមភ្លាមៗសម្រាប់ឯកសារស្ថាបត្យកម្ម GitHub README និងការបណ្ដុះបណ្ដាលក្រុមថ្មី។",
    ],
    whenToUse: [
      "Use when presenting a new database design to engineers or embedding always-up-to-date Mermaid ER diagrams inside Markdown documentation.",
      "ប្រើពេលបង្ហាញការរចនាមូលដ្ឋានទិន្នន័យថ្មីដល់ក្រុមវិស្វករ ឬបញ្ចូលដ្យាក្រាម Mermaid ER ក្នុងឯកសារ Markdown។",
    ],
    step: [
      "Paste multi-table CREATE TABLE DDL containing PRIMARY KEY and REFERENCES definitions into source and select dialect to generate SVG and Mermaid diagrams.",
      "បិទភ្ជាប់ CREATE TABLE DDL ច្រើនតារាងដែលមាន PRIMARY KEY និង REFERENCES ក្នុង source ហើយជ្រើស dialect ដើម្បីបង្កើត SVG និង Mermaid។",
    ],
    useCase: [
      "Turning a 12-table e-commerce PostgreSQL DDL into an embeddable Mermaid erDiagram block for the engineering wiki.",
      "បម្លែង PostgreSQL DDL 12 តារាងរបស់ប្រព័ន្ធលក់ទំនិញទៅជាកូដ Mermaid erDiagram សម្រាប់ដាក់ក្នុង wiki វិស្វកម្ម។",
    ],
    bestPractice: [
      "Commit the generated Mermaid block right beside your migration folder so diagram diffs stay readable in Git pull requests.",
      "រក្សាទុកកូដ Mermaid ក្បែរថត migration របស់អ្នក ដើម្បីឱ្យការប្រែប្រួលដ្យាក្រាមអាចពិនិត្យមើលបានងាយក្នុង Git Pull Request។",
    ],
    security: [
      "Review table and column names before publishing ER diagrams externally so proprietary business metrics or internal security flags are not disclosed.",
      "ពិនិត្យឈ្មោះតារាង និងជួរឈរមុនផ្សព្វផ្សាយដ្យាក្រាម ER ជាសាធារណៈ ដើម្បីការពារព័ត៌មានរចនាសម្ពន្ធផ្ទៃក្នុងសំខាន់ៗ។",
    ],
    related: "sql-database-relationship-viewer",
    errorProblem: [
      "Entity cards render correctly but no relationship lines appear between tables.",
      "កាតតារាងបង្ហាញត្រឹមត្រូវ ប៉ុន្តែគ្មានខ្សែភ្ជាប់ទំនាក់ទំនងរវាងតារាងទេ។",
    ],
    errorCause: [
      "The pasted DDL omits explicit REFERENCES or FOREIGN KEY (...) REFERENCES clauses, or references a table not included in source.",
      "DDL ដែលបញ្ចូលគ្មានពាក្យបញ្ជា REFERENCES / FOREIGN KEY ឬយោងទៅតារាងដែលមិនបានបញ្ចូលក្នុង source។",
    ],
    errorFix: [
      "Declare explicit REFERENCES parent(id) or table-level FOREIGN KEY constraints and include both parent and child CREATE TABLE blocks.",
      "ប្រកាស REFERENCES parent(id) ឬ FOREIGN KEY ឱ្យច្បាស់ ហើយបញ្ចូល CREATE TABLE ទាំងតារាងមេ និងតារាងកូន។",
    ],
    verifyLabel: ["Verify schema DDL parses cleanly in SQLite before diagramming", "ផ្ទៀងផ្ទាត់ DDL ក្នុង SQLite មុនគូរដ្យាក្រាម"],
    verifyCommand: "sqlite3 :memory: 'PRAGMA foreign_keys=ON;' '.read schema.sql' '.tables'",
  },

  "sql-database-relationship-viewer": {
    nameKh: "ឧបករណ៍ពិនិត្យទំនាក់ទំនងតារាង SQL",
    overview: [
      "Maps every foreign-key edge across a schema with parent/child columns, ON DELETE and ON UPDATE referential actions, plus a list of isolated tables.",
      "បង្ហាញគ្រប់ទំនាក់ទំនង foreign key ក្នុង schema រួមមានតារាងមេ-កូន សកម្មភាព ON DELETE / ON UPDATE និងបញ្ជីតារាងដែលដាច់ដោយឡែក (isolatedTables)។",
    ],
    purpose: [
      "Audit referential integrity chains, cascade deletion blast radius, and orphaned lookup tables without reading hundreds of DDL lines manually.",
      "ត្រួតពិនិត្យខ្សែសង្វាក់ foreign key ផលប៉ះពាល់នៃ ON DELETE CASCADE និងតារាងដែលគ្មានទំនាក់ទំនងដោយមិនចាំបាច់អាន DDL ម្ដងមួយបន្ទាត់។",
    ],
    whenToUse: [
      "Use before deleting records from a core parent table, planning archive partitioning, or diagnosing missing foreign keys in legacy schemas.",
      "ប្រើមុនលុបទិន្នន័យពីតារាងមេសំខាន់ រៀបចំផែនការប័ណ្ណសារ ឬរកតារាងដែលភ្លេចដាក់ foreign key។",
    ],
    step: [
      "Paste your schema DDL into source and pick dialect to inspect the structured relationships array and any isolatedTables lacking foreign keys.",
      "បិទភ្ជាប់ schema DDL ក្នុង source និងជ្រើស dialect ដើម្បីពិនិត្យបញ្ជី relationships និង isolatedTables ដែលគ្មាន foreign key។",
    ],
    useCase: [
      "Tracing which child tables cascade-delete when a customer row is removed and identifying an unlinked legacy_logs table in isolatedTables.",
      "តាមដានថាតារាងកូនណាខ្លះនឹងត្រូវលុបដោយស្វ័យប្រវត្តិពេលលុបជួរដេក customer និងរកឃើញតារាង legacy_logs ដែលគ្មានការតភ្ជាប់។",
    ],
    bestPractice: [
      "Prefer ON DELETE RESTRICT or NO ACTION on financial ledger foreign keys rather than CASCADE so accidental parent deletes cannot wipe invoice history.",
      "ប្រើ ON DELETE RESTRICT ឬ NO ACTION លើតារាងហិរញ្ញវត្ថុជំនួស CASCADE ដើម្បីការពារការលុបប្រវត្តិវិក្កយបត្រដោយអចេតនា។",
    ],
    security: [
      "Verify that every child table holding tenant-scoped records links cleanly to an authenticated parent or carries an explicit tenant_id policy.",
      "ផ្ទៀងផ្ទាត់ថាតារាងកូនទាំងអស់ដែលផ្ទុកទិន្នន័យអតិថិជនមានទំនាក់ទំនងត្រឹមត្រូវទៅតារាងមេ ឬមានលក្ខខណ្ឌ tenant_id ច្បាស់លាស់។",
    ],
    related: "sql-er-diagram-generator",
    errorProblem: [
      "Expected parent-child relationships show up as isolatedTables even though columns end with _id.",
      "តារាងដែលមានជួរឈរចុង _id នៅតែបង្ហាញក្នុង isolatedTables ថាគ្មានទំនាក់ទំនង។",
    ],
    errorCause: [
      "The viewer inspects real declared FOREIGN KEY / REFERENCES constraints rather than guessing implicit links from naming patterns.",
      "ឧបករណ៍អានតែ FOREIGN KEY / REFERENCES ដែលបានប្រកាសពិតប្រាកដ មិនស្មានតាមឈ្មោះជួរឈរ _id ឡើយ។",
    ],
    errorFix: [
      "Add formal FOREIGN KEY constraints (via Foreign Key Generator) or include separate ALTER TABLE ... ADD CONSTRAINT statements if defined externally.",
      "បន្ថែម FOREIGN KEY constraint ឱ្យត្រឹមត្រូវ ដើម្បីឱ្យមូលដ្ឋានទិន្នន័យ និងឧបករណ៍ការពារភាពត្រឹមត្រូវនៃទំនាក់ទំនងបានពេញលេញ។",
    ],
    verifyLabel: ["List declared foreign keys in PostgreSQL catalog", "បង្ហាញ foreign key ជាក់ស្ដែងពី PostgreSQL catalog"],
    verifyCommand:
      "psql -d app_db -c \"SELECT conrelid::regclass AS child, confrelid::regclass AS parent, confdeltype FROM pg_constraint WHERE contype = 'f';\"",
  },

  "sql-database-dictionary-generator": {
    nameKh: "កម្មវិធីបង្កើតវចនានុក្រមទិន្នន័យ SQL",
    overview: [
      "Generates a clean column-level database data dictionary in either Markdown or standalone HTML listing every table, column name, raw type, nullability, PK/FK key, and default.",
      "បង្កើតវចនានុក្រមទិន្នន័យ (Data Dictionary) ជា Markdown ឬ HTML ដែលរាយគ្រប់តារាង ជួរឈរ ប្រភេទទិន្នន័យ ភាពអាច NULL សោ PK/FK និងតម្លៃ default។",
    ],
    purpose: [
      "Produce auditable schema reference tables for business analysts, compliance auditors, and BI teams without maintaining hand-typed spreadsheets.",
      "បង្កើតតារាងយោង schema សម្រាប់អ្នកវិភាគអាជីវកម្ម សវនករ និងក្រុម BI ដោយមិនចាំបាច់វាយតារាង Excel ដោយដៃ។",
    ],
    whenToUse: [
      "Use during regulatory audits, client handovers, or data-governance cataloging when stakeholders need an HTML or Markdown column inventory.",
      "ប្រើពេលសវនកម្ម ការប្រគល់គម្រោងជូនអតិថិជន ឬចងក្រងឯកសារអភិបាលកិច្ចទិន្នន័យជា Markdown ឬ HTML។",
    ],
    step: [
      "Paste CREATE TABLE DDL into source, choose dialect, and pick format (markdown for Git/wikis or html for browser viewing and PDF printing).",
      "បិទភ្ជាប់ CREATE TABLE DDL ក្នុង source ជ្រើស dialect ហើយជ្រើស format (markdown សម្រាប់ Git/wiki ឬ html សម្រាប់បើកមើល និងបោះពុម្ព PDF)។",
    ],
    useCase: [
      "Exporting a standalone HTML data-dictionary.html report of a core banking schema so compliance officers can review column defaults offline.",
      "នាំចេញឯកសារ data-dictionary.html នៃ schema ធនាគារដើម្បីឱ្យមន្ត្រីត្រួតពិនិត្យអានលក្ខណៈជួរឈរក្រៅបណ្ដាញបានងាយស្រួល។",
    ],
    bestPractice: [
      "Regenerate the Markdown dictionary automatically in CI whenever schema migrations change so documentation never drifts behind production.",
      "បង្កើតវចនានុក្រម Markdown ឡើងវិញដោយស្វ័យប្រវត្តិក្នុង CI រាល់ពេលមាន migration ថ្មី ដើម្បីឱ្យឯកសារទាន់សម័យជានិច្ច។",
    ],
    security: [
      "HTML output escapes all table and column names safely to prevent script injection, yet still review exported files before sharing outside your organization.",
      "លទ្ធផល HTML បានការពារ escape ឈ្មោះតារាង និងជួរឈរប្រឆាំង XSS រួចហើយ ប៉ុន្តែត្រូវពិនិត្យមុនចែករំលែកឯកសារទៅខាងក្រៅស្ថាប័ន។",
    ],
    related: "sql-schema-documentation-generator",
    errorProblem: [
      "Data dictionary omits views or standalone ALTER TABLE defaults not written inside CREATE TABLE.",
      "វចនានុក្រមទិន្នន័យមិនបង្ហាញ view ឬ default ដែលបានបន្ថែមតាម ALTER TABLE ខាងក្រៅ CREATE TABLE ទេ។",
    ],
    errorCause: [
      "The dictionary generator catalogs columns declared inside CREATE TABLE blocks parsed from source.",
      "ឧបករណ៍ស្រង់ទិន្នន័យជួរឈរពីប្លុក CREATE TABLE ដែលបានញែកចេញពី source។",
    ],
    errorFix: [
      "Export a fresh consolidated CREATE TABLE dump (e.g. mysqldump --no-data or pg_dump --schema-only) so all altered columns and defaults appear inline.",
      "ប្រើ dump schema ចុងក្រោយ (ឧ. mysqldump --no-data ឬ pg_dump --schema-only) ដើម្បីឱ្យគ្រប់ជួរឈរ និង default ស្ថិតក្នុង CREATE TABLE។",
    ],
    verifyLabel: ["Inspect live MySQL table columns via mysql CLI to verify dictionary entries", "ពិនិត្យជួរឈរជាក់ស្ដែងក្នុង MySQL តាម mysql CLI"],
    verifyCommand:
      "mysql -u root -p -e \"SELECT table_name, column_name, column_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = 'app_db';\"",
  },

  "sql-schema-documentation-generator": {
    nameKh: "កម្មវិធីបង្កើតឯកសារ Schema SQL",
    overview: [
      "Compiles a complete Markdown schema handbook featuring a custom document title, dialect/object counts, an embedded Mermaid ER diagram, and constraint tables.",
      "បង្កើតឯកសារ Markdown ពេញលេញសម្រាប់ schema ដែលមានចំណងជើងផ្ទាល់ខ្លួន ចំនួនតារាង/view/index ដ្យាក្រាម Mermaid ER និងតារាង constraint។",
    ],
    purpose: [
      "Publish developer-ready architecture documentation directly from DDL files combining visual relationships and column constraint metadata in one file.",
      "បង្កើតឯកសារស្ថាបត្យកម្មពេញលេញសម្រាប់វិស្វករផ្ទាល់ពី DDL ដោយរួមបញ្ចូលទាំងដ្យាក្រាមទំនាក់ទំនង និងតារាង constraint ក្នុងឯកសារតែមួយ។",
    ],
    whenToUse: [
      "Use when initializing a repository's docs/database.md guide, onboarding new backend engineers, or documenting an API service before launch.",
      "ប្រើពេលបង្កើតឯកសារ docs/database.md ក្នុងគម្រោង បណ្ដុះបណ្ដាលវិស្វករថ្មី ឬចងក្រងឯកសារមុនដាក់ឱ្យប្រើប្រាស់សេវាកម្ម។",
    ],
    step: [
      "Paste full DDL (tables, views, indexes) into source, choose dialect, and customize the heading in title (default Database Schema Documentation).",
      "បិទភ្ជាប់ DDL ពេញលេញ (តារាង view សន្ទស្សន៍) ក្នុង source ជ្រើស dialect និងកំណត់ចំណងជើងក្នុង title (លំនាំដើម Database Schema Documentation)។",
    ],
    useCase: [
      "Generating docs/commerce-schema.md titled 'ShadowShop Core Schema' with an embedded Mermaid diagram and IDENTITY/UNIQUE/FOREIGN KEY column flags.",
      "បង្កើតឯកសារ docs/commerce-schema.md ក្រោមចំណងជើងផ្ទាល់ខ្លួនដែលមានដ្យាក្រាម Mermaid និងស្លាក IDENTITY, UNIQUE, FOREIGN KEY ពេញលេញ។",
    ],
    bestPractice: [
      "Render the generated Markdown in GitHub, GitLab, or Docusaurus where fenced mermaid blocks display interactive vector ER diagrams automatically.",
      "បើកមើលឯកសារ Markdown លើ GitHub, GitLab ឬ Docusaurus ដើម្បីឱ្យប្លុក mermaid បង្ហាញដ្យាក្រាម ER ដោយស្វ័យប្រវត្តិ។",
    ],
    security: [
      "Exclude internal secrets tables or staging credentials comments from DDL snapshots before publishing schema docs to partner portals.",
      "ដកតារាងសម្ងាត់ផ្ទៃក្នុង ឬមតិយោបល់ព័ត៌មានសម្ងាត់ចេញពី DDL មុនផ្សព្វផ្សាយឯកសារ schema ទៅកាន់ដៃគូខាងក្រៅ។",
    ],
    related: "sql-database-dictionary-generator",
    errorProblem: [
      "Mermaid ER diagram fails to render in Markdown viewers when table names contain hyphens or spaces.",
      "ដ្យាក្រាម Mermaid ER មិនបង្ហាញក្នុងកម្មវិធីអាន Markdown ពេលឈ្មោះតារាងមានសញ្ញាត្រេ ឬចន្លោះ។",
    ],
    errorCause: [
      "Mermaid erDiagram entity identifiers expect alphanumeric and underscore tokens unless quoted.",
      "ឈ្មោះតារាងក្នុង Mermaid erDiagram តម្រូវឱ្យប្រើអក្សរ លេខ និងសញ្ញា _ ជាស្តង់ដារ។",
    ],
    errorFix: [
      "Use clean snake_case table identifiers (verified with Database Naming Convention Checker) so Mermaid renders every entity cleanly.",
      "ប្រើឈ្មោះតារាងទម្រង់ snake_case ស្អាត (ពិនិត្យដោយ Database Naming Convention Checker) ដើម្បីឱ្យ Mermaid គូរបានត្រឹមត្រូវ។",
    ],
    verifyLabel: ["Verify schema objects count against Oracle user_tables via sqlplus", "ផ្ទៀងផ្ទាត់ចំនួនតារាងក្នុង Oracle តាម sqlplus"],
    verifyCommand: 'sqlplus -S app_ro@//localhost:1521/FREEPDB1 <<< "SELECT COUNT(*) FROM user_tables;"',
  },

  "database-normalization-analyzer": {
    nameKh: "កម្មវិធីវិភាគកម្រិត Normalization មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Audits DDL for 1NF anomalies (array columns, numbered repeating groups like phone1/phone2, missing primary keys) and evaluates supplied functional dependencies for 2NF and 3NF violations.",
      "ត្រួតពិនិត្យ DDL រកកំហុស 1NF (ជួរឈរ array, ជួរឈរលេខស្ទួនដូច phone1/phone2, គ្មាន primary key) និងវិភាគភាពអាស្រ័យមុខងារសម្រាប់ 2NF និង 3NF។",
    ],
    purpose: [
      "Prevent update, insertion, and deletion anomalies by catching non-atomic columns, partial composite-key dependencies, and transitive dependencies early.",
      "ទប់ស្កាត់បញ្ហាទិន្នន័យមិនស៊ីសង្វាក់គ្នាពេលកែ បន្ថែម ឬលុប ដោយរកឃើញជួរឈរមិនមែនអាតូមិក និងភាពអាស្រ័យខុសក្បួន 2NF/3NF តាំងពីដំណាក់កាលរចនា។",
    ],
    whenToUse: [
      "Use during university database labs, OLTP schema architecture reviews, or refactoring wide denormalized spreadsheet-style tables.",
      "ប្រើក្នុងមេរៀនរចនាមូលដ្ឋានទិន្នន័យ ការពិនិត្យស្ថាបត្យកម្ម OLTP ឬការរៀបចំតារាងធំដែលផ្ទេរពី Excel ឡើងវិញ។",
    ],
    step: [
      "Paste CREATE TABLE DDL into source, choose dialect, and enter business rules in functionalDependencies (one 'A -> B, C' rule per line) to prove 2NF/3NF compliance.",
      "បិទភ្ជាប់ CREATE TABLE DDL ក្នុង source ជ្រើស dialect និងបញ្ចូលក្បួនអាជីវកម្មក្នុង functionalDependencies (មួយបន្ទាត់ 'A -> B, C') ដើម្បីផ្ទៀងផ្ទាត់ 2NF/3NF។",
    ],
    useCase: [
      "Supplying 'order_id, product_id -> qty' and 'product_id -> product_name, category' on an order_items table to detect a 2NF partial dependency violation.",
      "បញ្ចូល 'order_id, product_id -> qty' និង 'product_id -> product_name, category' លើតារាង order_items ដើម្បីចាប់កំហុស 2NF partial dependency។",
    ],
    bestPractice: [
      "Normalize transactional OLTP schemas to 3NF/BCNF first, and only introduce deliberate denormalization (such as summary counters or read materialized views) with documented benchmarks.",
      "រៀបចំ schema OLTP ឱ្យដល់ 3NF/BCNF ជាមុនសិន ហើយប្រើ denormalization តែពេលមានតួលេខវាស់ល្បឿនបញ្ជាក់ច្បាស់លាស់ប៉ុណ្ណោះ។",
    ],
    security: [
      "Normalizing sensitive customer identity fields into a dedicated narrow table makes column-level encryption, strict GRANT scoping, and audit logging far simpler.",
      "ការបំបែកព័ត៌មានអត្តសញ្ញាណរសើបទៅជាតារាងដាច់ដោយឡែកតាម 3NF ជួយឱ្យការកំណត់សិទ្ធិ GRANT ការអ៊ិនគ្រីប និងការកត់ត្រា audit កាន់តែងាយស្រួល។",
    ],
    related: "sql-normalization-reference",
    errorProblem: [
      "Analyzer reports 3NF even though a table obviously stores redundant department_name alongside department_id.",
      "ឧបករណ៍បង្ហាញថា 3NF ទោះបីតារាងរក្សាទុក department_name ស្ទួនជាមួយ department_id ក៏ដោយ។",
    ],
    errorCause: [
      "DDL syntax alone cannot prove business functional dependencies like department_id -> department_name unless you declare them explicitly.",
      "វាក្យសម្ពន្ធ DDL តែឯងមិនអាចដឹងក្បួនអាជីវកម្ម department_id -> department_name ទេ លុះត្រាតែអ្នកបញ្ជាក់បន្ថែម។",
    ],
    errorFix: [
      "Enter department_id -> department_name in the functionalDependencies field so the analyzer flags the 3NF transitive dependency.",
      "បញ្ចូល department_id -> department_name ក្នុងប្រអប់ functionalDependencies ដើម្បីឱ្យឧបករណ៍សម្គាល់កំហុស 3NF transitive dependency។",
    ],
    verifyLabel: ["Test normalized parent-child DDL constraints in PostgreSQL", "សាកល្បង DDL ដែលបានធ្វើ normalization ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -d design_lab -f normalized-schema.sql",
  },

  "database-naming-convention-checker": {
    nameKh: "កម្មវិធីពិនិត្យក្បួនដាក់ឈ្មោះមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Lints table, column, foreign key, and index identifiers against configurable caseStyle rules, maximum identifier length limits, and fk_/idx_/uq_ prefix standards.",
      "ត្រួតពិនិត្យឈ្មោះតារាង ជួរឈរ foreign key និងសន្ទស្សន៍តាមច្បាប់ caseStyle ប្រវែងអតិបរមា និងបុព្វបទ fk_, idx_, uq_។",
    ],
    purpose: [
      "Enforce consistent, predictable database naming standards across multi-engineer teams and catch engine length truncation limits before deployment.",
      "ធានាការដាក់ឈ្មោះមូលដ្ឋានទិន្នន័យឱ្យមានឯកភាពគ្នាក្នុងក្រុមវិស្វករ និងការពារការកាត់ឈ្មោះលើសប្រវែងកំណត់របស់ម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ។",
    ],
    whenToUse: [
      "Use as a pre-merge quality gate on DDL pull requests or when auditing legacy schemas prior to establishing an engineering style guide.",
      "ប្រើជាច្រកត្រួតពិនិត្យគុណភាពមុនបញ្ចូល Pull Request ឬពេលពិនិត្យ schema ចាស់ៗដើម្បីរៀបចំស្ដង់ដារដាក់ឈ្មោះ។",
    ],
    step: [
      "Paste DDL into source, choose dialect, set caseStyle (snake_case, camelCase, or PascalCase), adjust maxIdentifierLength (16 to 128, default 63 for PostgreSQL), and toggle requireFkPrefix.",
      "បិទភ្ជាប់ DDL ក្នុង source ជ្រើស dialect កំណត់ caseStyle (snake_case, camelCase ឬ PascalCase) កែ maxIdentifierLength (16 ដល់ 128) និងបើកឬបិទ requireFkPrefix។",
    ],
    useCase: [
      "Enforcing snake_case tables, 63-byte PostgreSQL identifier caps, fk_ foreign keys, and idx_/uq_ indexes across 30 new microservice tables.",
      "អនុវត្តស្ដង់ដារ snake_case ប្រវែងអតិបរមា 63 តួអក្សរលើ PostgreSQL បុព្វបទ fk_ និង idx_/uq_ លើតារាង microservice ថ្មីចំនួន 30។",
    ],
    bestPractice: [
      "Standardize on lowercase snake_case without quotes so identifiers stay portable across PostgreSQL lowercase folding, Oracle uppercase folding, and Linux case-sensitive MySQL filesystems.",
      "ប្រើ snake_case អក្សរតូចដោយមិនចាំបាច់ដាក់សញ្ញាដកស្រង់ ដើម្បីឱ្យឈ្មោះឆបគ្នាទាំងលើ PostgreSQL, Oracle និង MySQL លើ Linux។",
    ],
    security: [
      "Rejecting unusual mixed-case, whitespace, or punctuation characters in identifiers reduces quoting bugs and lowers the risk of dynamic DDL injection.",
      "ការហាមឈ្មោះដែលមានចន្លោះ ឬតួអក្សរពិសេសជួយកាត់បន្ថយកំហុសសញ្ញាដកស្រង់ និងហានិភ័យ dynamic DDL injection។",
    ],
    related: "sql-linter",
    errorProblem: [
      "PostgreSQL silently truncates a 72-character index name, causing two indexes to collide during migration.",
      "PostgreSQL កាត់ឈ្មោះសន្ទស្សន៍ 72 តួអក្សរដោយស្ងាត់ៗ ធ្វើឱ្យឈ្មោះសន្ទស្សន៍ពីរជាន់គ្នាពេលដំណើរការ migration។",
    ],
    errorCause: [
      "PostgreSQL caps NAMEDATALEN at 63 bytes (MySQL caps at 64 chars), truncating longer identifiers without raising a syntax error.",
      "PostgreSQL កំណត់ប្រវែងឈ្មោះអតិបរមា 63 បៃ (MySQL 64 តួអក្សរ) ដោយកាត់ផ្នែកលើសចោលដោយស្វ័យប្រវត្តិ។",
    ],
    errorFix: [
      "Keep maxIdentifierLength at 63 (or 30 for legacy Oracle) and shorten reported violation names before committing the migration.",
      "កំណត់ maxIdentifierLength ត្រឹម 63 (ឬ 30 សម្រាប់ Oracle ចាស់) ហើយបង្រួមឈ្មោះដែលរាយការណ៍ល្មើសមុនបញ្ជូន migration។",
    ],
    verifyLabel: ["Check PostgreSQL NAMEDATALEN limit and existing long object names", "ពិនិត្យដែនកំណត់ប្រវែងឈ្មោះក្នុង PostgreSQL"],
    verifyCommand: 'psql -d app_db -c "SELECT relname, length(relname) FROM pg_class WHERE length(relname) > 55;"',
  },
};
