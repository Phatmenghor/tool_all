/* Authored bilingual (EN + natural KH) guides for Group 13: SQL Learning & References (28 tools). */
import type { SqlGuide } from "../guide";

export const guidesPart6: Record<string, SqlGuide> = {
  "sql-syntax-reference": {
    nameKh: "ឯកសារយោងវាក្យសម្ពន្ធ SQL",
    overview: [
      "Covers foundational SQL clause grammar for SELECT projections, named WITH common table expressions, INSERT row lists, UPDATE assignments, and DELETE statements.",
      "គ្របដណ្ដប់វាក្យសម្ពន្ធគ្រឹះនៃពាក្យបញ្ជា SQL រួមមាន SELECT, WITH (CTE), INSERT, UPDATE និង DELETE សម្រាប់ការអាន និងកែប្រែទិន្នន័យ។",
    ],
    purpose: [
      "Clarifies exact clause ordering and dialect caveats—such as Oracle pre-23ai FROM DUAL requirements and multi-row INSERT ALL syntax—without leaving the editor.",
      "បញ្ជាក់លំដាប់ឃ្លាត្រឹមត្រូវ និងភាពខុសគ្នាតាម dialect ដូចជាតម្រូវការ FROM DUAL ក្នុង Oracle មុន 23ai និង INSERT ALL ដោយមិនបាច់ចេញពីកម្មវិធី។",
    ],
    whenToUse: [
      "Consult when drafting unfamiliar DML statements, reviewing PRs written for another dialect, or onboarding engineers to standard SQL clause structure.",
      "ប្រើពេលសរសេរពាក្យបញ្ជា DML ថ្មីៗ ត្រួតពិនិត្យកូដឆ្លង dialect ឬណែនាំវិស្វករថ្មីអំពីរចនាសម្ព័ន្ធឃ្លា SQL ស្តង់ដារ។",
    ],
    step: [
      "Type a clause keyword like WITH or DELETE into the search field, then switch locale between auto, en, and kh to compare syntax examples and engine notes.",
      "វាយពាក្យគន្លឹះដូចជា WITH ឬ DELETE ក្នុងប្រអប់ search រួចជ្រើសរើស locale រវាង auto, en ឬ kh ដើម្បីប្រៀបធៀបគំរូ និងកំណត់សម្គាល់ម៉ាស៊ីន។",
    ],
    useCase: [
      "A backend engineer porting a batch INSERT ... VALUES script from PostgreSQL to Oracle 19c checks clause compatibility before running the migration.",
      "វិស្វករផ្នែកខាងក្រោយដែលបម្លែងស្គ្រីប INSERT ... VALUES ពី PostgreSQL ទៅ Oracle 19c ពិនិត្យភាពឆបគ្នាមុនដំណើរការ migration។",
    ],
    bestPractice: [
      "Always pair UPDATE and DELETE statements with explicit WHERE predicates and name target columns explicitly on INSERT to avoid silent schema-drift bugs.",
      "ភ្ជាប់លក្ខខណ្ឌ WHERE ជានិច្ចលើ UPDATE និង DELETE ហើយបញ្ជាក់ឈ្មោះជួរឈរឱ្យច្បាស់ក្នុង INSERT ដើម្បីការពារកំហុសពេលតារាងផ្លាស់ប្ដូរ។",
    ],
    security: [
      "Never concatenate user input into DML clauses or table identifiers; bind values via driver parameters and preview affected rows before executing destructive writes.",
      "កុំភ្ជាប់ទិន្នន័យអ្នកប្រើផ្ទាល់ចូលក្នុងឃ្លា DML ឬឈ្មោះតារាង ត្រូវប្រើ bind parameters និងពិនិត្យជួរដេកប៉ះពាល់មុនលុប ឬកែប្រែ។",
    ],
    related: "sql-syntax-validator",
    errorProblem: [
      "A scalar SELECT 1 statement fails on Oracle 19c with ORA-00923: FROM keyword not found where expected.",
      "ពាក្យបញ្ជា SELECT 1 ធម្មតាបរាជ័យលើ Oracle 19c ដោយបង្ហាញកំហុស ORA-00923: FROM keyword not found where expected។",
    ],
    errorCause: [
      "Oracle releases prior to 23ai strictly require a FROM clause on every SELECT query, unlike PostgreSQL, MySQL, and SQLite.",
      "កំណែ Oracle មុន 23ai តម្រូវឱ្យមានឃ្លា FROM ជានិច្ចក្នុងរាល់ SELECT ខុសពី PostgreSQL, MySQL និង SQLite។",
    ],
    errorFix: [
      "Append FROM DUAL for Oracle 19c and earlier health checks, or upgrade to Oracle 23ai where table-less SELECT is supported natively.",
      "បន្ថែម FROM DUAL សម្រាប់ Oracle 19c ឬចាស់ជាងនេះ ឬដំឡើងទៅ Oracle 23ai ដែលគាំទ្រ SELECT ដោយគ្មាន FROM។",
    ],
    verifyLabel: ["Verify CTE and SELECT projection grammar in PostgreSQL", "ផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធ CTE និង SELECT ក្នុង PostgreSQL"],
    verifyCommand:
      'psql -d app_db -c "WITH active_users AS (SELECT id, email FROM users WHERE active = TRUE) SELECT * FROM active_users LIMIT 5;"',
  },

  "sql-data-types-reference": {
    nameKh: "ឯកសារយោងប្រភេទទិន្នន័យ SQL",
    overview: [
      "Details binary integer widths (INTEGER/BIGINT), exact fixed-point NUMERIC/DECIMAL for money, variable-length text, TIMESTAMPTZ instants, and structured JSON/JSONB columns.",
      "ពន្យល់ប្រភេទទិន្នន័យសំខាន់ៗរួមមានលេខគត់ INTEGER/BIGINT លេខទសភាគជាក់លាក់ NUMERIC/DECIMAL អក្សរ VARCHAR/TEXT ពេលវេលា TIMESTAMPTZ និង JSON/JSONB។",
    ],
    purpose: [
      "Maps column types accurately across PostgreSQL, MySQL, Oracle, SQL Server, and SQLite so schemas preserve numeric precision, Unicode fidelity, and timezone accuracy.",
      "ជួយផ្គូផ្គងប្រភេទជួរឈរឱ្យត្រឹមត្រូវរវាង PostgreSQL, MySQL, Oracle, SQL Server និង SQLite ដើម្បីរក្សាភាពជាក់លាក់លេខ តួអក្សរ Unicode និងតំបន់ម៉ោង។",
    ],
    whenToUse: [
      "Open while modeling financial ledgers, designing multi-timezone event logs, or translating column definitions during a cross-engine database migration.",
      "បើកប្រើពេលរចនាតារាងគណនេយ្យ កំណត់ហេតុព្រឹត្តិការណ៍ឆ្លងតំបន់ម៉ោង ឬបម្លែងប្រភេទជួរឈរពេលផ្លាស់ប្ដូរម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ។",
    ],
    step: [
      "Filter by a type family such as NUMERIC, TIMESTAMPTZ, or JSONB using search, and pick en, kh, or auto from locale to read cross-engine equivalents.",
      "ត្រងតាមឈ្មោះប្រភេទដូចជា NUMERIC, TIMESTAMPTZ ឬ JSONB តាមរយៈ search ហើយជ្រើស en, kh ឬ auto ក្នុង locale ដើម្បីមើលប្រភេទសមមូលតាមម៉ាស៊ីន។",
    ],
    useCase: [
      "A payments architect replaces floating-point DOUBLE columns with NUMERIC(12, 2) and converts naive DATETIME fields to TIMESTAMPTZ to stop rounding and DST bugs.",
      "ស្ថាបត្យករប្រព័ន្ធទូទាត់ប្ដូរ DOUBLE ទៅ NUMERIC(12, 2) និងប្ដូរ DATETIME ទៅ TIMESTAMPTZ ដើម្បីបញ្ឈប់កំហុសបង្គត់ប្រាក់ និងម៉ោងតំបន់។",
    ],
    bestPractice: [
      "Store monetary balances in exact DECIMAL/NUMERIC types, use BIGINT for high-volume surrogate IDs to avoid 32-bit overflow, and store UTC instants in timezone-aware columns.",
      "រក្សាទឹកប្រាក់ជា DECIMAL/NUMERIC ប្រើ BIGINT សម្រាប់លេខសម្គាល់ដែលកើនលឿនដើម្បីជៀសវាងការពេញ 32-bit និងរក្សាពេលវេលាជា UTC ក្នុងជួរឈរមានតំបន់ម៉ោង។",
    ],
    security: [
      "Enforce bounded length limits or payload size checks on VARCHAR, TEXT, and JSONB columns to prevent oversized input payloads from exhausting memory or WAL disk space.",
      "កំណត់ដែនប្រវែង ឬទំហំអតិបរមាលើជួរឈរ VARCHAR, TEXT និង JSONB ដើម្បីការពារទិន្នន័យធំហួសហេតុដែលអាចធ្វើឱ្យអស់អង្គចងចាំ ឬទំហំ WAL។",
    ],
    related: "sql-data-type-validator",
    errorProblem: [
      "Summed invoice totals drift by one cent or silently truncate Khmer characters when stored in legacy SQL Server VARCHAR columns.",
      "ផលបូកវិក្កយបត្រលម្អៀងមួយសេន ឬអក្សរខ្មែរខូចក្លាយជាសញ្ញាសួរពេលរក្សាទុកក្នុង VARCHAR ធម្មតារបស់ SQL Server។",
    ],
    errorCause: [
      "Binary floating-point types (FLOAT/DOUBLE) cannot represent base-10 decimals exactly, and non-UTF8 SQL Server VARCHAR lacks full Unicode encoding.",
      "ប្រភេទ FLOAT/DOUBLE មិនអាចតំណាងលេខទសភាគគោលដប់បានជាក់លាក់ ហើយ VARCHAR ចាស់ក្នុង SQL Server មិនគាំទ្រ Unicode ពេញលេញដូច NVARCHAR ទេ។",
    ],
    errorFix: [
      "Switch currency columns to NUMERIC(12, 2) / DECIMAL(12, 2) and declare Unicode strings as NVARCHAR in SQL Server or utf8mb4 in MySQL.",
      "ប្ដូរជួរឈរប្រាក់ទៅ NUMERIC(12, 2) / DECIMAL(12, 2) ហើយប្រើ NVARCHAR ក្នុង SQL Server ឬ utf8mb4 ក្នុង MySQL សម្រាប់អក្សរខ្មែរ។",
    ],
    verifyLabel: [
      "Inspect resolved PostgreSQL types for numeric, timestamp, and JSONB literals",
      "ពិនិត្យប្រភេទទិន្នន័យពិតក្នុង PostgreSQL សម្រាប់ numeric, timestamp និង JSONB",
    ],
    verifyCommand:
      'psql -d app_db -c "SELECT pg_typeof(125.50::NUMERIC(12,2)), pg_typeof(NOW()), pg_typeof(\'{\\"tier\\":\\"pro\\"}\'::JSONB);"',
  },

  "sql-operators-reference": {
    nameKh: "ឯកសារយោងសញ្ញាប្រមាណវិធី SQL",
    overview: [
      "Explains three-valued SQL logic operators including NULL-safe IS DISTINCT FROM, IN/NOT IN list tests, inclusive BETWEEN ranges, LIKE/ILIKE wildcards, and EXISTS predicates.",
      "ពន្យល់សញ្ញាប្រមាណវិធីតក្កវិទ្យា SQL ដូចជា IS DISTINCT FROM សម្រាប់ NULL ការប្រៀបធៀប IN/NOT IN ចន្លោះ BETWEEN លំនាំ LIKE/ILIKE និង EXISTS។",
    ],
    purpose: [
      "Eliminates subtle three-valued truth bugs where NULL comparisons evaluate to UNKNOWN and cause NOT IN filters or inequality predicates to drop expected rows.",
      "លុបបំបាត់កំហុសតក្កវិទ្យាបីតម្លៃដែលការប្រៀបធៀប NULL បង្កើតលទ្ធផល UNKNOWN ហើយធ្វើឱ្យ NOT IN ឬ <> បាត់ជួរដេកដែលរំពឹងទុក។",
    ],
    whenToUse: [
      "Check before writing nullable equality joins, half-open date filters, case-insensitive pattern searches, or anti-join predicates against nullable columns.",
      "ពិនិត្យមុនសរសេរលក្ខខណ្ឌប្រៀបធៀបជួរឈរដែលអាចមាន NULL តម្រងចន្លោះកាលបរិច្ឆេទ ការស្វែងរកមិនប្រកាន់អក្សរធំតូច ឬ anti-join។",
    ],
    step: [
      "Look up operators like DISTINCT, ILIKE, or EXISTS via the search box, and toggle locale among auto, en, and kh to inspect dialect-specific NULL-safe syntax.",
      "ស្វែងរកសញ្ញាដូចជា DISTINCT, ILIKE ឬ EXISTS ក្នុងប្រអប់ search រួចប្ដូរ locale រវាង auto, en និង kh ដើម្បីមើលវាក្យសម្ពន្ធសុវត្ថិភាព NULL តាម dialect។",
    ],
    useCase: [
      "A data engineer debugging an empty result from WHERE customer_id NOT IN (SELECT customer_id FROM refunds) rewrites the filter with NOT EXISTS to handle NULLs safely.",
      "វិស្វករទិន្នន័យដែលជួបលទ្ធផលទទេពី WHERE customer_id NOT IN (...) ប្ដូរទៅប្រើ NOT EXISTS ដើម្បីដោះស្រាយតម្លៃ NULL ដោយសុវត្ថិភាព។",
    ],
    bestPractice: [
      "Prefer half-open ranges (>= start AND < next_day) over BETWEEN on timestamp columns, and use IS DISTINCT FROM or NOT EXISTS whenever operands may contain NULL.",
      "ប្រើចន្លោះពាក់កណ្ដាលបើក (>= start AND < next_day) ជំនួស BETWEEN លើជួរឈរពេលវេលា ហើយប្រើ IS DISTINCT FROM ឬ NOT EXISTS ពេលមាន NULL។",
    ],
    security: [
      "Escape literal % and _ wildcard characters in user-supplied LIKE/ILIKE inputs so attackers cannot trigger expensive full-table wildcard scans that degrade database latency.",
      "គេចតួអក្សរពិសេស % និង _ ក្នុងតម្លៃ LIKE/ILIKE ដែលមកពីអ្នកប្រើ ដើម្បីការពារការស្កេនតារាងទាំងមូលដែលធ្វើឱ្យមូលដ្ឋានទិន្នន័យយឺត។",
    ],
    related: "exists-query-generator",
    errorProblem: [
      "A NOT IN subquery unexpectedly returns zero rows even though thousands of parent records have no matching child entry.",
      "Subquery ដែលប្រើ NOT IN ត្រឡប់សូន្យជួរដេកទាំងដែលមានជួរដេកមេរាប់ពាន់មិនត្រូវគ្នានឹងតារាងកូន។",
    ],
    errorCause: [
      "When the subquery produces even one NULL value, SQL evaluates x NOT IN (a, NULL) as UNKNOWN rather than TRUE, filtering out every row.",
      "ពេល subquery មានតម្លៃ NULL តែមួយ SQL វាយតម្លៃ x NOT IN (a, NULL) ជា UNKNOWN មិនមែន TRUE ទេ ដែលធ្វើឱ្យច្រោះចោលជួរដេកទាំងអស់។",
    ],
    errorFix: [
      "Replace NOT IN with NOT EXISTS correlated on the join key, or add WHERE col IS NOT NULL inside the subquery.",
      "ជំនួស NOT IN ដោយ NOT EXISTS ដែលភ្ជាប់តាមសោ ឬបន្ថែម WHERE col IS NOT NULL នៅក្នុង subquery។",
    ],
    verifyLabel: [
      "Test NULL-safe IS DISTINCT FROM and case-insensitive ILIKE in PostgreSQL",
      "សាកល្បង IS DISTINCT FROM និង ILIKE ក្នុង PostgreSQL",
    ],
    verifyCommand:
      "psql -d app_db -c \"SELECT NULL IS DISTINCT FROM 1 AS distinct_check, 'ops@example.com' ILIKE '%@EXAMPLE.COM' AS ilike_check;\"",
  },

  "sql-functions-reference": {
    nameKh: "ឯកសារយោងអនុគមន៍ SQL",
    overview: [
      "Documents portable scalar SQL expressions—COALESCE fallback chains, NULLIF zero-division guards, explicit CAST conversions, and top-down CASE WHEN branches.",
      "រៀបរាប់អនុគមន៍ស្កាឡែរស្តង់ដារ SQL រួមមាន COALESCE សម្រាប់តម្លៃជំនួស NULLIF ការពារការចែកនឹងសូន្យ CAST បម្លែងប្រភេទ និង CASE WHEN។",
    ],
    purpose: [
      "Replaces proprietary vendor idioms like NVL, IFNULL, or ISNULL with ISO-standard scalar functions that behave identically across major relational engines.",
      "ជំនួសអនុគមន៍ផ្ដាច់មុខដូចជា NVL, IFNULL ឬ ISNULL ដោយអនុគមន៍ស្តង់ដារ ISO ដែលដំណើរការដូចគ្នាលើម៉ាស៊ីនមូលដ្ឋានទិន្នន័យធំៗ។",
    ],
    whenToUse: [
      "Reach for this guide when guarding ratio calculations against zero denominators, normalizing nullable display fields, or writing multi-tier CASE classification logic.",
      "ប្រើមគ្គុទ្ទេសក៍នេះពេលការពារការចែកនឹងសូន្យ បំពេញតម្លៃលំនាំដើមសម្រាប់វាល NULL ឬសរសេរលក្ខខណ្ឌបែងចែកកម្រិតដោយ CASE WHEN។",
    ],
    step: [
      "Enter NULLIF, COALESCE, or CASE in the search input and configure locale to auto, en, or kh to review ISO-standard signatures and runnable SQL examples.",
      "បញ្ចូល NULLIF, COALESCE ឬ CASE ក្នុងប្រអប់ search រួចកំណត់ locale ជា auto, en ឬ kh ដើម្បីពិនិត្យទម្រង់ស្តង់ដារ ISO និងគំរូ SQL។",
    ],
    useCase: [
      "An analytics query calculating conversion rate uses total_revenue / NULLIF(order_count, 0) wrapped in COALESCE(..., 0) so empty cohorts never crash the dashboard.",
      "សំណួរវិភាគអត្រាបំប្លែងប្រើ total_revenue / NULLIF(order_count, 0) រួមជាមួយ COALESCE(..., 0) ដើម្បីកុំឱ្យក្រុមគ្មានទិន្នន័យបង្កកំហុស។",
    ],
    bestPractice: [
      "Ensure every argument passed to COALESCE and every THEN/ELSE branch in CASE shares a compatible data type so implicit casts never surprise the planner.",
      "ធានាថារាល់ប៉ារ៉ាម៉ែត្រក្នុង COALESCE និងផ្នែក THEN/ELSE នៃ CASE មានប្រភេទទិន្នន័យស៊ីគ្នា ដើម្បីជៀសវាងការបម្លែងស្វ័យប្រវត្តិខុស។",
    ],
    security: [
      "Avoid leaking raw CAST parsing error messages back to API clients, as database error text can reveal internal column names, data formats, or dialect versions.",
      "កុំបង្ហាញសារកំហុសបម្លែងប្រភេទ CAST ផ្ទាល់ទៅកាន់អ្នកប្រើ API ព្រោះវាអាចបង្ហាញឈ្មោះជួរឈរ ទម្រង់ទិន្នន័យ ឬកំណែមូលដ្ឋានទិន្នន័យ។",
    ],
    related: "case-when-generator",
    errorProblem: [
      "A nightly revenue report aborts midway with division by zero when a newly created store has zero completed orders.",
      "របាយការណ៍ប្រាក់ចំណូលប្រចាំយប់គាំងពាក់កណ្ដាលទីដោយកំហុសចែកនឹងសូន្យ ពេលហាងថ្មីមិនទាន់មានការបញ្ជាទិញ។",
    ],
    errorCause: [
      "Dividing directly by quantity or order_count raises a runtime arithmetic exception whenever any row evaluates the denominator to 0.",
      "ការចែកផ្ទាល់នឹង quantity ឬ order_count បង្កើតកំហុសគណិតវិទ្យាភ្លាមៗពេលជួរដេកណាមួយមានភាគបែងស្មើ 0។",
    ],
    errorFix: [
      "Wrap the denominator in NULLIF(quantity, 0) and optionally surround the quotient with COALESCE(..., 0) for clean zero-safe reporting.",
      "រុំភាគបែងដោយ NULLIF(quantity, 0) ហើយប្រើ COALESCE(..., 0) ពីក្រៅដើម្បីទទួលបានតម្លៃសុវត្ថិភាពដោយគ្មានកំហុស។",
    ],
    verifyLabel: [
      "Evaluate COALESCE, NULLIF divide-by-zero protection, and CAST in SQLite",
      "សាកល្បង COALESCE, NULLIF ការពារការចែកនឹងសូន្យ និង CAST ក្នុង SQLite",
    ],
    verifyCommand: "sqlite3 :memory: \"SELECT COALESCE(NULL, 'fallback'), 100.0 / NULLIF(0, 0), CAST('42.75' AS REAL);\"",
  },

  "sql-aggregate-functions-reference": {
    nameKh: "ឯកសារយោងអនុគមន៍សរុប SQL",
    overview: [
      "Details grouping aggregates including COUNT(*) versus COUNT(col), SUM and AVG NULL-skipping behavior, MIN/MAX extrema, and string concatenation via STRING_AGG, GROUP_CONCAT, or LISTAGG.",
      "ពន្យល់អនុគមន៍សរុបតាមក្រុមដូចជា COUNT(*) ធៀបនឹង COUNT(col) ការរំលង NULL របស់ SUM/AVG តម្លៃ MIN/MAX និងការភ្ជាប់អត្ថបទ STRING_AGG/GROUP_CONCAT/LISTAGG។",
    ],
    purpose: [
      "Prevents skewed KPI averages and cross-dialect string-aggregation failures by highlighting exact NULL semantics and ordered-group syntax differences.",
      "ការពារកំហុសគណនាមធ្យមភាគ KPI និងកំហុសភ្ជាប់អត្ថបទឆ្លង dialect ដោយបង្ហាញឥរិយាបថ NULL និងវាក្យសម្ពន្ធតម្រៀបក្នុងក្រុម។",
    ],
    whenToUse: [
      "Reference when building executive KPI summaries, deduplicating counts with COUNT(DISTINCT ...), or rolling child tags into comma-separated strings.",
      "ពិនិត្យពេលបង្កើតរបាយការណ៍ KPI រាប់តម្លៃមិនស្ទួនដោយ COUNT(DISTINCT ...) ឬផ្គុំស្លាកកូនជាខ្សែអក្សរខណ្ឌដោយក្បៀស។",
    ],
    step: [
      "Search for COUNT, AVG, or LISTAGG in the search box and adjust locale to auto, en, or kh to compare PostgreSQL, MySQL, Oracle, and SQL Server syntax.",
      "វាយ COUNT, AVG ឬ LISTAGG ក្នុងប្រអប់ search រួចកំណត់ locale ជា auto, en ឬ kh ដើម្បីប្រៀបធៀបវាក្យសម្ពន្ធ PostgreSQL, MySQL, Oracle និង SQL Server។",
    ],
    useCase: [
      "A reporting developer replaces MySQL GROUP_CONCAT(name ORDER BY name SEPARATOR ', ') with PostgreSQL STRING_AGG(name, ', ' ORDER BY name) during a cloud database move.",
      "អ្នកអភិវឌ្ឍន៍របាយការណ៍ប្ដូរ GROUP_CONCAT របស់ MySQL ទៅ STRING_AGG(name, ', ' ORDER BY name) របស់ PostgreSQL ពេលផ្លាស់ប្ដូរទៅពពក។",
    ],
    bestPractice: [
      "Always specify an explicit ORDER BY inside STRING_AGG/LISTAGG for deterministic output, and remember AVG(col) ignores NULL rows rather than treating them as zero.",
      "ដាក់ ORDER BY ក្នុង STRING_AGG/LISTAGG ជានិច្ចដើម្បីបានលទ្ធផលមានលំដាប់ថេរ ហើយចងចាំថា AVG(col) រំលង NULL មិនរាប់ជាសូន្យឡើយ។",
    ],
    security: [
      "Apply strict WHERE tenant filters before grouping and watch MySQL group_concat_max_len or Oracle LISTAGG overflow limits so unindexed rollups cannot truncate or exhaust memory.",
      "អនុវត្តតម្រង tenant ក្នុង WHERE មុន GROUP BY និងពិនិត្យដែន group_concat_max_len ឬ LISTAGG ដើម្បីការពារការកាត់ទិន្នន័យ ឬអស់អង្គចងចាំ។",
    ],
    related: "aggregate-query-generator",
    errorProblem: [
      "Oracle LISTAGG raises ORA-01489: result of string concatenation is too long, or MySQL GROUP_CONCAT silently clips values at 1024 bytes.",
      "LISTAGG ក្នុង Oracle បង្ហាញកំហុស ORA-01489 ឬ GROUP_CONCAT ក្នុង MySQL កាត់អត្ថបទចោលដោយស្ងាត់ៗត្រឹម 1024 bytes។",
    ],
    errorCause: [
      "Grouped text aggregation exceeds Oracle's 4000-byte VARCHAR2 limit or MySQL's default group_concat_max_len of 1024 characters.",
      "អត្ថបទដែលភ្ជាប់ក្នុងក្រុមលើសដែន 4000 bytes របស់ VARCHAR2 ក្នុង Oracle ឬលើសលំនាំដើម 1024 តួអក្សររបស់ MySQL។",
    ],
    errorFix: [
      "Use ON OVERFLOW TRUNCATE in Oracle 12.2+, raise group_concat_max_len for the session in MySQL, or return JSON/array aggregates instead of giant delimited strings.",
      "ប្រើ ON OVERFLOW TRUNCATE ក្នុង Oracle 12.2+ បង្កើន group_concat_max_len ក្នុង MySQL ឬប្រើ JSON/array aggregate ជំនួសខ្សែអក្សរវែង។",
    ],
    verifyLabel: [
      "Run grouped COUNT, SUM, and ordered STRING_AGG against PostgreSQL",
      "ដំណើរការ COUNT, SUM និង STRING_AGG ដែលមានលំដាប់ក្នុង PostgreSQL",
    ],
    verifyCommand:
      "psql -d app_db -c \"SELECT status, COUNT(*), SUM(total_amount), STRING_AGG(code, ', ' ORDER BY code) FROM orders GROUP BY status;\"",
  },

  "sql-string-functions-reference": {
    nameKh: "ឯកសារយោងអនុគមន៍ខ្សែអក្សរ SQL",
    overview: [
      "Catalogs text-processing primitives including TRIM/LTRIM/RTRIM cleanup, collation-aware LOWER/UPPER folding, 1-based SUBSTRING/SUBSTR slicing, and CONCAT versus || joining.",
      "ប្រមូលផ្ដុំអនុគមន៍កែច្នៃអត្ថបទរួមមាន TRIM/LTRIM/RTRIM ការបម្លែងអក្សរតូចធំ LOWER/UPPER ការកាត់អក្សរ 1-based SUBSTRING/SUBSTR និងការភ្ជាប់ CONCAT ឬ ||។",
    ],
    purpose: [
      "Highlights subtle dialect traps such as NULL propagation in standard || concatenation versus NULL-ignoring CONCAT(), plus differing SUBSTRING parameter signatures.",
      "បង្ហាញអន្ទាក់តាម dialect ដូចជា || ដែលត្រឡប់ NULL ពេលមាន NULL ធៀបនឹង CONCAT() ដែលរំលង NULL និងទម្រង់ប៉ារ៉ាម៉ែត្រខុសគ្នារបស់ SUBSTRING។",
    ],
    whenToUse: [
      "Check before normalizing email identifiers, extracting SKU prefixes, assembling display names with nullable middle names, or creating functional lowercase indexes.",
      "ពិនិត្យមុនសម្អាតអ៊ីមែល ស្រង់បុព្វបទលេខកូដ SKU ភ្ជាប់ឈ្មោះពេញដែលមានឈ្មោះកណ្ដាល NULL ឬបង្កើតសន្ទស្សន៍ LOWER(email)។",
    ],
    step: [
      "Provide a keyword like SUBSTR, CONCAT, or TRIM in search and toggle locale between auto, en, and kh to verify argument order across all six engines.",
      "បញ្ចូលពាក្យដូចជា SUBSTR, CONCAT ឬ TRIM ក្នុង search ហើយប្ដូរ locale រវាង auto, en និង kh ដើម្បីផ្ទៀងផ្ទាត់លំដាប់ប៉ារ៉ាម៉ែត្រលើម៉ាស៊ីនទាំងប្រាំមួយ។",
    ],
    useCase: [
      "An auth service normalizes incoming signup addresses with LOWER(TRIM(email)) and adds a matching unique functional index so duplicate accounts with trailing spaces are rejected.",
      "សេវាផ្ទៀងផ្ទាត់អត្តសញ្ញាណសម្អាតអ៊ីមែលដោយ LOWER(TRIM(email)) និងបង្កើតសន្ទស្សន៍ unique ដូចគ្នាដើម្បីទប់ស្កាត់គណនីស្ទួន។",
    ],
    bestPractice: [
      "Remember SQL string positions are 1-based (not 0-based), and prefer CONCAT() when joining optional name parts so a single NULL does not erase the entire string.",
      "ចងចាំថាទីតាំងតួអក្សរក្នុង SQL ចាប់ផ្ដើមពី 1 មិនមែន 0 ទេ ហើយប្រើ CONCAT() ពេលភ្ជាប់ផ្នែកឈ្មោះដែលអាច NULL ដើម្បីកុំឱ្យលទ្ធផលក្លាយជា NULL ទាំងអស់។",
    ],
    security: [
      "Normalize Unicode identifiers consistently before uniqueness checks, and never sanitize SQL injection with string REPLACE—always rely on parameterized queries.",
      "ធ្វើប្រក្រតីកម្មអក្សរ Unicode ឱ្យស៊ីសង្វាក់គ្នាមុនពិនិត្យភាពតែមួយគត់ ហើយកុំព្យាយាមការពារ SQL injection ដោយ REPLACE ត្រូវប្រើ parameterized queries ជានិច្ច។",
    ],
    related: "database-function-converter",
    errorProblem: [
      "Full name queries return NULL whenever middle_name is NULL, or SUBSTRING(sku, 0, 3) returns only two characters instead of three.",
      "សំណួរភ្ជាប់ឈ្មោះពេញត្រឡប់ NULL ពេល middle_name ជា NULL ឬ SUBSTRING(sku, 0, 3) ត្រឡប់តែពីរតួអក្សរជំនួសបីតួ។",
    ],
    errorCause: [
      "Standard SQL || (and SQL Server +) yields NULL if any operand is NULL, while 0-based indexing starts one position before the first character in SQL strings.",
      "សញ្ញា || ស្តង់ដារ (និង + ក្នុង SQL Server) ត្រឡប់ NULL ពេលមានតម្លៃ NULL ណាមួយ ហើយលិបិក្រមចាប់ផ្ដើមពី 0 ខុសពីស្តង់ដារ 1-based របស់ SQL។",
    ],
    errorFix: [
      "Use CONCAT_WS(' ', first_name, middle_name, last_name) for NULL-safe joining and start SUBSTRING/SUBSTR slices at position 1.",
      "ប្រើ CONCAT_WS(' ', first_name, middle_name, last_name) ដើម្បីភ្ជាប់សុវត្ថិភាពជាមួយ NULL និងចាប់ផ្ដើម SUBSTRING/SUBSTR ពីទីតាំង 1។",
    ],
    verifyLabel: ["Verify LOWER, TRIM, SUBSTRING, and CONCAT behavior in MySQL", "ផ្ទៀងផ្ទាត់ LOWER, TRIM, SUBSTRING និង CONCAT ក្នុង MySQL"],
    verifyCommand:
      "mysql -u root -e \"SELECT LOWER(TRIM('  Sokha@Example.COM  ')), SUBSTRING('SKU-9021', 1, 3), CONCAT('Phnom', ' ', 'Penh');\"",
  },

  "sql-date-and-time-functions-reference": {
    nameKh: "ឯកសារយោងអនុគមន៍កាលបរិច្ឆេទ និងពេលវេលា SQL",
    overview: [
      "Covers temporal SQL functions: CURRENT_TIMESTAMP/NOW() transaction clocks, EXTRACT calendar parts, DATE_TRUNC bucket boundaries, and calendar-safe INTERVAL arithmetic.",
      "គ្របដណ្ដប់អនុគមន៍ពេលវេលា SQL រួមមាន CURRENT_TIMESTAMP/NOW() ការស្រង់ផ្នែកកាលបរិច្ឆេទ EXTRACT ការកាត់ត្រឹមខែ/ថ្ងៃ DATE_TRUNC និងការគណនា INTERVAL។",
    ],
    purpose: [
      "Bridges the widest syntax divergence in SQL—mapping PostgreSQL DATE_TRUNC and INTERVAL expressions cleanly to MySQL DATE_ADD, Oracle TRUNC, SQL Server DATEADD, and SQLite strftime.",
      "ភ្ជាប់គម្លាតវាក្យសម្ពន្ធធំបំផុតក្នុង SQL ដោយផ្គូផ្គង DATE_TRUNC និង INTERVAL របស់ PostgreSQL ទៅ DATE_ADD, TRUNC, DATEADD និង strftime។",
    ],
    whenToUse: [
      "Use while grouping time-series metrics by day or month, computing subscription renewal deadlines, or migrating scheduled billing queries across database vendors.",
      "ប្រើពេលដាក់ក្រុមទិន្នន័យតាមថ្ងៃ ឬខែ គណនាថ្ងៃផុតកំណត់ការជាវ ឬបម្លែងសំណួរចេញវិក្កយបត្រឆ្លងម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ។",
    ],
    step: [
      "Type DATE_TRUNC, EXTRACT, or Interval into search and choose auto, en, or kh via locale to compare each vendor's calendar bucketing and addition syntax.",
      "វាយ DATE_TRUNC, EXTRACT ឬ Interval ក្នុង search រួចជ្រើស auto, en ឬ kh តាមរយៈ locale ដើម្បីប្រៀបធៀបវាក្យសម្ពន្ធគណនាពេលវេលាតាមម៉ាស៊ីន។",
    ],
    useCase: [
      "A SaaS metrics dashboard aggregates monthly recurring revenue using DATE_TRUNC('month', created_at AT TIME ZONE 'Asia/Phnom_Penh') for consistent local reporting cutoffs.",
      "ផ្ទាំងវិភាគ SaaS សរុបចំណូលប្រចាំខែដោយប្រើ DATE_TRUNC('month', created_at AT TIME ZONE 'Asia/Phnom_Penh') ដើម្បីបានកាលបរិច្ឆេទបិទបញ្ជីត្រឹមត្រូវ។",
    ],
    bestPractice: [
      "Avoid wrapping indexed timestamp columns inside EXTRACT() or DATE_TRUNC() in WHERE clauses; instead compute boundary timestamps and compare directly so B-tree indexes remain sargable.",
      "កុំរុំជួរឈរកាលបរិច្ឆេទដែលមានសន្ទស្សន៍ក្នុង EXTRACT() ឬ DATE_TRUNC() នៅក្នុង WHERE ត្រូវប្រៀបធៀបជាមួយចន្លោះកាលបរិច្ឆេទផ្ទាល់ដើម្បីប្រើសន្ទស្សន៍ B-tree។",
    ],
    security: [
      "Validate user-selected timezone names against the engine's tzdata catalog and enforce bounded date windows on reporting endpoints to stop multi-year full-table scan abuse.",
      "ផ្ទៀងផ្ទាត់ឈ្មោះតំបន់ម៉ោងពីអ្នកប្រើធៀបនឹងបញ្ជី tzdata និងកំណត់ចន្លោះកាលបរិច្ឆេទអតិបរមាលើរបាយការណ៍ ដើម្បីការពារការស្កេនទិន្នន័យច្រើនឆ្នាំ។",
    ],
    related: "sql-date-and-time-generator",
    errorProblem: [
      "A query filtering WHERE EXTRACT(YEAR FROM created_at) = 2026 performs a slow sequential scan despite an index on created_at.",
      "សំណួរដែលប្រើ WHERE EXTRACT(YEAR FROM created_at) = 2026 ស្កេនតារាងទាំងមូលយឺត ទោះបីមានសន្ទស្សន៍លើ created_at ក៏ដោយ។",
    ],
    errorCause: [
      "Applying a temporal function to the indexed column prevents the query planner from seeking the plain B-tree index range.",
      "ការដាក់អនុគមន៍ពេលវេលាលើជួរឈរដែលមានសន្ទស្សន៍ធ្វើឱ្យ planner មិនអាចប្រើសន្ទស្សន៍ B-tree ធម្មតាបានទេ។",
    ],
    errorFix: [
      "Rewrite the predicate as created_at >= '2026-01-01' AND created_at < '2027-01-01' so the engine executes a fast index range scan.",
      "សរសេរលក្ខខណ្ឌឡើងវិញជា created_at >= '2026-01-01' AND created_at < '2027-01-01' ដើម្បីឱ្យម៉ាស៊ីនប្រើ index range scan បានលឿន។",
    ],
    verifyLabel: [
      "Test DATE_TRUNC month bucketing and 7-day INTERVAL addition in PostgreSQL",
      "សាកល្បង DATE_TRUNC តាមខែ និងការបូក INTERVAL 7 ថ្ងៃក្នុង PostgreSQL",
    ],
    verifyCommand:
      "psql -d app_db -c \"SELECT DATE_TRUNC('month', CURRENT_TIMESTAMP) AS month_start, CURRENT_TIMESTAMP + INTERVAL '7 days' AS next_week;\"",
  },

  "sql-mathematical-functions-reference": {
    nameKh: "ឯកសារយោងអនុគមន៍គណិតវិទ្យា SQL",
    overview: [
      "Covers numeric SQL routines: ROUND/CEIL/FLOOR precision control, ABS magnitude and MOD modulo bucketing, and POWER/SQRT algebraic calculations.",
      "គ្របដណ្ដប់អនុគមន៍គណិតវិទ្យា SQL ដូចជា ROUND/CEIL/FLOOR សម្រាប់បង្គត់លេខ ABS និង MOD សម្រាប់តម្លៃដាច់ខាត និងសំណល់ ព្រមទាំង POWER/SQRT។",
    ],
    purpose: [
      "Highlights cross-engine numeric quirks—such as SQL Server using CEILING and % instead of CEIL/MOD, banker's versus half-away-from-zero rounding, and SQLite 3.35+ built-in math flags.",
      "បង្ហាញភាពខុសគ្នាខាងគណិតវិទ្យាតាមម៉ាស៊ីន ដូចជា SQL Server ប្រើ CEILING និង % ជំនួស CEIL/MOD របៀបបង្គត់លេខ និងអនុគមន៍គណិតវិទ្យាក្នុង SQLite 3.35+។",
    ],
    whenToUse: [
      "Consult when calculating invoice tax rounding, sharding rows into deterministic buckets with MOD, computing pagination page counts with CEIL, or calculating distance formulas.",
      "ពិនិត្យពេលគណនាការបង្គត់ពន្ធវិក្កយបត្រ បែងចែកក្រុមដោយ MOD គណនាចំនួនទំព័រដោយ CEIL ឬគណនារូបមន្តចម្ងាយ។",
    ],
    step: [
      "Query a math operator like ROUND, MOD, or SQRT in the search box, and switch locale between auto, en, and kh to check dialect spelling and behavior.",
      "ស្វែងរកអនុគមន៍ដូចជា ROUND, MOD ឬ SQRT ក្នុងប្រអប់ search រួចប្ដូរ locale រវាង auto, en និង kh ដើម្បីពិនិត្យឈ្មោះ និងឥរិយាបថតាម dialect។",
    ],
    useCase: [
      "A batch worker partitions 10 million user IDs into 8 parallel shards using MOD(id, 8) while computing total page counts with CEIL(row_count / 50.0).",
      "ប្រព័ន្ធដំណើរការជាក្រុមបែងចែកលេខសម្គាល់អ្នកប្រើ 10 លានជា 8 ផ្នែកស្របគ្នាដោយ MOD(id, 8) និងគណនាចំនួនទំព័រដោយ CEIL(row_count / 50.0)។",
    ],
    bestPractice: [
      "Cast integer operands to NUMERIC before division so engines like PostgreSQL and SQL Server do not silently truncate 5 / 2 to 2 before ROUND or CEIL runs.",
      "បម្លែងលេខគត់ទៅជា NUMERIC មុនធ្វើប្រមាណវិធីចែក ដើម្បីកុំឱ្យ PostgreSQL ឬ SQL Server កាត់ 5 / 2 សល់ត្រឹម 2 មុនដល់ ROUND ឬ CEIL។",
    ],
    security: [
      "Guard inputs to POWER, SQRT, and MOD against negative radicands, zero divisors, or huge exponents that trigger overflow errors and disrupt transactional batch jobs.",
      "ពិនិត្យតម្លៃបញ្ចូលក្នុង POWER, SQRT និង MOD កុំឱ្យមានលេខអវិជ្ជមានក្រោមឫស ការចែកនឹងសូន្យ ឬស្វ័យគុណធំពេកដែលបង្កកំហុស overflow។",
    ],
    related: "sql-query-playground",
    errorProblem: [
      "CEIL(total_items / page_size) undercounts pages by one, or SQLite rejects SQRT() in an older embedded runtime.",
      "រូបមន្ត CEIL(total_items / page_size) គណនាចំនួនទំព័រខ្វះមួយ ឬ SQLite កំណែចាស់មិនស្គាល់អនុគមន៍ SQRT()។",
    ],
    errorCause: [
      "Integer-by-integer division truncates the fractional remainder prior to CEIL, and SQLite only bundled math functions by default starting in release 3.35 with -DSQLITE_ENABLE_MATH_FUNCTIONS.",
      "ការចែកលេខគត់នឹងលេខគត់កាត់ផ្នែកទសភាគចោលមុន CEIL ហើយ SQLite ចាប់ផ្ដើមដាក់បញ្ចូលអនុគមន៍គណិតវិទ្យាពីកំណែ 3.35 ឡើងទៅ។",
    ],
    errorFix: [
      "Multiply or cast one operand to decimal (CEIL(total_items * 1.0 / page_size)), and verify your SQLite build is 3.35+ with math functions compiled in.",
      "គុណ ឬបម្លែងតួណាមួយជាទសភាគ (CEIL(total_items * 1.0 / page_size)) ហើយផ្ទៀងផ្ទាត់ថា SQLite ជាកំណែ 3.35+ ដែលបើក math functions។",
    ],
    verifyLabel: [
      "Execute built-in ROUND, CEIL, FLOOR, ABS, POWER, and SQRT in SQLite",
      "ដំណើរការ ROUND, CEIL, FLOOR, ABS, POWER និង SQRT ក្នុង SQLite",
    ],
    verifyCommand: 'sqlite3 :memory: "SELECT ROUND(19.876, 2), CEIL(4.2), FLOOR(4.8), ABS(-15), POWER(2, 10), SQRT(144);"',
  },

  "sql-window-functions-reference": {
    nameKh: "ឯកសារយោងអនុគមន៍ Window ក្នុង SQL",
    overview: [
      "Documents analytic window functions—ROW_NUMBER partitioning, RANK versus DENSE_RANK tie handling, LAG/LEAD offset lookups, and ROWS BETWEEN rolling window frames.",
      "ពន្យល់អនុគមន៍វិភាគ window រួមមាន ROW_NUMBER តាម partition ភាពខុសគ្នារវាង RANK និង DENSE_RANK ការអានជួរដេកមុន/ក្រោយ LAG/LEAD និងស៊ុម ROWS BETWEEN។",
    ],
    purpose: [
      "Shows how to compute running totals, top-N-per-group rankings, and period-over-period deltas in a single table pass without slow self-joins or correlated subqueries.",
      "បង្ហាញវិធីគណនាផលបូកបន្ត លំដាប់កំពូលតាមក្រុម និងភាពខុសគ្នាតាមរយៈពេលក្នុងការស្កេនតែម្ដង ដោយមិនបាច់ប្រើ self-join យឺត។",
    ],
    whenToUse: [
      "Consult when deduplicating latest events per customer, computing 7-day moving averages, ranking leaderboards with ties, or comparing consecutive invoice balances.",
      "ពិនិត្យពេលជ្រើសយកព្រឹត្តិការណ៍ចុងក្រោយតាមអតិថិជន គណនាមធ្យមភាគរំកិល 7 ថ្ងៃ តម្រៀបចំណាត់ថ្នាក់ដែលមានពិន្ទុស្មើគ្នា ឬប្រៀបធៀបវិក្កយបត្រជាប់គ្នា។",
    ],
    step: [
      "Filter by ROW_NUMBER, LAG, or ROWS BETWEEN inside search and switch locale among auto, en, and kh to review frame syntax and minimum engine versions.",
      "ត្រងដោយ ROW_NUMBER, LAG ឬ ROWS BETWEEN ក្នុង search រួចប្ដូរ locale រវាង auto, en និង kh ដើម្បីមើលវាក្យសម្ពន្ធស៊ុម និងកំណែម៉ាស៊ីនអប្បបរមា។",
    ],
    useCase: [
      "A fintech analytics team computes each merchant's 7-day rolling settlement sum using SUM(amount) OVER (PARTITION BY merchant_id ORDER BY settled_at ROWS BETWEEN 6 PRECEDING AND CURRENT ROW).",
      "ក្រុមវិភាគហិរញ្ញវត្ថុគណនាផលបូករំកិល 7 ថ្ងៃតាមពាណិជ្ជករដោយប្រើ SUM(amount) OVER (PARTITION BY merchant_id ORDER BY settled_at ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)។",
    ],
    bestPractice: [
      "Specify ROWS BETWEEN explicitly instead of relying on the default RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW when duplicate ORDER BY timestamps should not merge into one frame.",
      "បញ្ជាក់ ROWS BETWEEN ឱ្យច្បាស់ជំនួសលំនាំដើម RANGE ពេលមានពេលវេលា ORDER BY ស្ទួនគ្នា ដើម្បីកុំឱ្យជួរដេកស្មើគ្នាបូកបញ្ចូលគ្នាដោយអចេតនា។",
    ],
    security: [
      "Always include tenant_id in PARTITION BY or enforce Row-Level Security beforehand so LAG(), LEAD(), or rolling aggregates can never bleed neighboring tenant figures across rows.",
      "ដាក់ tenant_id ក្នុង PARTITION BY ឬបើក Row-Level Security ជាមុនជានិច្ច ដើម្បីកុំឱ្យ LAG(), LEAD() ឬផលបូករំកិលលេចធ្លាយទិន្នន័យឆ្លង tenant។",
    ],
    related: "sql-window-function-visualizer",
    errorProblem: [
      "Using WHERE ROW_NUMBER() OVER (...) = 1 fails with a syntax error saying window functions are not allowed in WHERE.",
      "ការប្រើ WHERE ROW_NUMBER() OVER (...) = 1 បរាជ័យដោយកំហុសថាអនុគមន៍ window មិនត្រូវបានអនុញ្ញាតក្នុងឃ្លា WHERE ទេ។",
    ],
    errorCause: [
      "Logical SQL execution evaluates WHERE before SELECT window functions run, so window results do not exist yet during WHERE filtering.",
      "តាមលំដាប់ដំណើរការ SQL ឃ្លា WHERE ដំណើរការមុនអនុគមន៍ window ក្នុង SELECT ដូច្នេះលទ្ធផល window មិនទាន់មាននៅឡើយទេ។",
    ],
    errorFix: [
      "Compute the window expression inside a CTE or derived table and filter rn = 1 in the outer query, or use QUALIFY on engines that support it.",
      "គណនាអនុគមន៍ window ក្នុង CTE ឬ subquery រួចត្រង rn = 1 នៅសំណួរខាងក្រៅ។",
    ],
    verifyLabel: [
      "Run partitioned ROW_NUMBER and 7-row rolling SUM frame in PostgreSQL",
      "ដំណើរការ ROW_NUMBER តាម partition និងផលបូករំកិល 7 ជួរដេកក្នុង PostgreSQL",
    ],
    verifyCommand:
      'psql -d app_db -c "SELECT id, total_amount, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC) AS rn, SUM(total_amount) OVER (ORDER BY created_at ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS rolling_7 FROM orders LIMIT 10;"',
  },

  "sql-join-reference": {
    nameKh: "ឯកសារយោងការភ្ជាប់តារាង JOIN ក្នុង SQL",
    overview: [
      "Contrasts INNER JOIN intersections, LEFT OUTER JOIN row preservation, FULL OUTER JOIN reconciliation, and correlated LATERAL / CROSS APPLY row-producing joins.",
      "ប្រៀបធៀបប្រភេទ JOIN រួមមាន INNER JOIN, LEFT OUTER JOIN ការផ្ទៀងផ្ទាត់ FULL OUTER JOIN និងការភ្ជាប់អាស្រ័យជួរដេក LATERAL / CROSS APPLY។",
    ],
    purpose: [
      "Prevents row fan-out multiplication and lost unmatched rows by clarifying ON versus WHERE filter placement and engine-specific LATERAL/FULL OUTER alternatives.",
      "ការពារការគុណចំនួនជួរដេកខុស និងការបាត់ជួរដេកគ្មានគូ ដោយបញ្ជាក់ភាពខុសគ្នារវាងលក្ខខណ្ឌក្នុង ON និង WHERE ព្រមទាំងជម្រើស LATERAL/FULL OUTER។",
    ],
    whenToUse: [
      "Check when combining orders with optional payments, reconciling two billing feeds via FULL OUTER JOIN, or fetching each customer's newest record via LATERAL.",
      "ពិនិត្យពេលភ្ជាប់តារាងបញ្ជាទិញជាមួយការទូទាត់ ផ្ទៀងផ្ទាត់ទិន្នន័យពីរប្រភពដោយ FULL OUTER JOIN ឬទាញយកជួរដេកថ្មីបំផុតតាមអតិថិជនដោយ LATERAL។",
    ],
    step: [
      "Search for LEFT, FULL OUTER, or LATERAL in the search bar and adjust locale to auto, en, or kh to view MySQL FULL JOIN workarounds and SQL Server APPLY equivalents.",
      "វាយ LEFT, FULL OUTER ឬ LATERAL ក្នុងប្រអប់ search ហើយកំណត់ locale ជា auto, en ឬ kh ដើម្បីមើលវិធីជំនួស FULL JOIN ក្នុង MySQL និង CROSS APPLY ក្នុង SQL Server។",
    ],
    useCase: [
      "An order-history API switches from a correlated subquery per row to LEFT JOIN LATERAL (...) ON TRUE so each customer's latest shipment is fetched via an index lookup.",
      "API ប្រវត្តិបញ្ជាទិញប្ដូរពី correlated subquery ទៅ LEFT JOIN LATERAL (...) ON TRUE ដើម្បីទាញយកការដឹកជញ្ជូនចុងក្រោយតាមសន្ទស្សន៍បានលឿន។",
    ],
    bestPractice: [
      "Keep filtering predicates on the right-hand table of a LEFT JOIN inside the ON clause (not WHERE) whenever you still need unmatched left-side rows preserved with NULLs.",
      "ដាក់លក្ខខណ្ឌត្រងលើតារាងខាងស្ដាំនៃ LEFT JOIN នៅក្នុងឃ្លា ON ជំនួស WHERE ពេលចង់រក្សាជួរដេកខាងឆ្វេងដែលគ្មានគូជាមួយ NULL។",
    ],
    security: [
      "Always join multi-tenant tables on both the entity key and tenant_id, and guard dynamic report builders against accidental CROSS JOIN Cartesian explosions that exhaust temp disk.",
      "ភ្ជាប់តារាង multi-tenant ដោយប្រើទាំងសោធាតុ និង tenant_id ហើយការពារ CROSS JOIN ដោយអចេតនាដែលអាចបង្កើតទិន្នន័យរាប់ពាន់លានជួរដេក។",
    ],
    related: "sql-join-visualizer",
    errorProblem: [
      "A LEFT JOIN behaves like an INNER JOIN and silently omits customers who have zero paid orders.",
      "LEFT JOIN ដំណើរការដូច INNER JOIN ហើយលុបចោលអតិថិជនដែលគ្មានការបញ្ជាទិញបង់ប្រាក់ដោយស្ងាត់ៗ។",
    ],
    errorCause: [
      "Placing WHERE o.status = 'paid' after a LEFT JOIN discards every unmatched row where o.status is NULL.",
      "ការដាក់ WHERE o.status = 'paid' ក្រោយ LEFT JOIN ច្រោះចោលជួរដេកគ្មានគូទាំងអស់ដែល o.status មានតម្លៃ NULL។",
    ],
    errorFix: [
      "Move AND o.status = 'paid' into the LEFT JOIN ... ON clause so unmatched customers remain in the result with NULL order columns.",
      "ផ្លាស់ទី AND o.status = 'paid' ចូលក្នុងឃ្លា LEFT JOIN ... ON ដើម្បីរក្សាអតិថិជនគ្មានការបញ្ជាទិញជាមួយតម្លៃ NULL។",
    ],
    verifyLabel: [
      "Test LEFT JOIN LATERAL top-1 lookup per customer in PostgreSQL",
      "សាកល្បង LEFT JOIN LATERAL ទាញយកការបញ្ជាទិញចុងក្រោយក្នុង PostgreSQL",
    ],
    verifyCommand:
      'psql -d app_db -c "SELECT c.id, latest.id AS last_order_id FROM customers c LEFT JOIN LATERAL (SELECT o.id FROM orders o WHERE o.customer_id = c.id ORDER BY o.created_at DESC LIMIT 1) latest ON TRUE LIMIT 10;"',
  },

  "sql-constraints-reference": {
    nameKh: "ឯកសារយោងលក្ខខណ្ឌកំណត់ SQL",
    overview: [
      "Covers declarative integrity rules enforced by the database engine: PRIMARY KEY uniqueness, FOREIGN KEY referential actions, UNIQUE constraints, and row-level CHECK invariants.",
      "គ្របដណ្ដប់ច្បាប់ធានាភាពត្រឹមត្រូវទិន្នន័យលើម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ រួមមាន PRIMARY KEY, FOREIGN KEY, UNIQUE និង CHECK។",
    ],
    purpose: [
      "Documents version-sensitive enforcement gotchas—including SQLite disabling foreign keys by default, MySQL 5.7 silently ignoring CHECK, and PostgreSQL 15 UNIQUE NULLS NOT DISTINCT.",
      "បង្ហាញចំណុចប្រុងប្រយ័ត្នតាមកំណែ ដូចជា SQLite បិទ foreign keys តាមលំនាំដើម MySQL 5.7 មិនអនុវត្ត CHECK និង PostgreSQL 15 UNIQUE NULLS NOT DISTINCT។",
    ],
    whenToUse: [
      "Open before authoring CREATE TABLE or ALTER TABLE migrations to choose ON DELETE actions, enforce non-negative balances, and prevent duplicate natural keys.",
      "បើកមុនសរសេរ migration CREATE TABLE ឬ ALTER TABLE ដើម្បីជ្រើសសកម្មភាព ON DELETE ការពារតម្លៃអវិជ្ជមាន និងទប់ស្កាត់សោស្ទួន។",
    ],
    step: [
      "Enter FOREIGN KEY, CHECK, or UNIQUE in search and toggle locale between auto, en, and kh to review enforcement nuances across SQLite, MySQL, and PostgreSQL.",
      "បញ្ចូល FOREIGN KEY, CHECK ឬ UNIQUE ក្នុង search រួចប្ដូរ locale រវាង auto, en និង kh ដើម្បីពិនិត្យច្បាប់អនុវត្តក្នុង SQLite, MySQL និង PostgreSQL។",
    ],
    useCase: [
      "A ledger schema adds CONSTRAINT chk_positive_total CHECK (total_amount >= 0) and FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT so buggy workers cannot insert negative charges or orphan invoices.",
      "Schema គណនេយ្យបន្ថែម CHECK (total_amount >= 0) និង FOREIGN KEY ON DELETE RESTRICT ដើម្បីការពារការបញ្ចូលទឹកប្រាក់អវិជ្ជមាន ឬវិក្កយបត្រគ្មានម្ចាស់។",
    ],
    bestPractice: [
      "Assign explicit semantic constraint names (pk_, fk_, uq_, chk_) so production error logs and future ALTER TABLE DROP CONSTRAINT migrations stay predictable across environments.",
      "ដាក់ឈ្មោះលក្ខខណ្ឌឱ្យច្បាស់ (pk_, fk_, uq_, chk_) ដើម្បីឱ្យកំណត់ហេតុកំហុស និងការលុប ឬកែប្រែក្នុង migration នាពេលអនាគតមានភាពច្បាស់លាស់។",
    ],
    security: [
      "Never rely solely on frontend or ORM validation for invariants like unique emails or non-negative account balances—enforce constraints in the database so concurrent race requests cannot bypass business rules.",
      "កុំពឹងផ្អែកតែលើការផ្ទៀងផ្ទាត់នៅ frontend ឬ ORM សម្រាប់អ៊ីមែលមិនស្ទួន ឬសមតុល្យមិនអវិជ្ជមាន ត្រូវដាក់ constraint ក្នុងមូលដ្ឋានទិន្នន័យដើម្បីការពារ race condition។",
    ],
    related: "sql-constraint-validator",
    errorProblem: [
      "SQLite accepts child rows referencing nonexistent parent IDs even though a FOREIGN KEY clause exists in the CREATE TABLE definition.",
      "SQLite អនុញ្ញាតឱ្យបញ្ចូលជួរដេកកូនដែលយោងទៅ ID មេមិនមានពិត ទោះបីបានកំណត់ FOREIGN KEY ក្នុង CREATE TABLE ក៏ដោយ។",
    ],
    errorCause: [
      "For legacy backwards compatibility, SQLite leaves foreign-key constraint enforcement turned off on every new database connection unless explicitly enabled.",
      "ដើម្បីភាពឆបគ្នាជាមួយកំណែចាស់ SQLite បិទការអនុវត្ត foreign key តាមលំនាំដើមរាល់ការតភ្ជាប់ថ្មី លុះត្រាតែបើកដោយផ្ទាល់។",
    ],
    errorFix: [
      "Execute PRAGMA foreign_keys = ON; immediately when opening every SQLite connection in your application pool.",
      "ដំណើរការ PRAGMA foreign_keys = ON; ភ្លាមៗរាល់ពេលបើកការតភ្ជាប់ SQLite ក្នុង connection pool របស់កម្មវិធី។",
    ],
    verifyLabel: ["Verify FOREIGN KEY and CHECK constraint enforcement in SQLite", "ផ្ទៀងផ្ទាត់ការអនុវត្ត FOREIGN KEY និង CHECK ក្នុង SQLite"],
    verifyCommand:
      'sqlite3 :memory: "PRAGMA foreign_keys = ON; CREATE TABLE c (id INTEGER PRIMARY KEY); CREATE TABLE o (id INTEGER PRIMARY KEY, cid INTEGER NOT NULL REFERENCES c(id), amt NUMERIC CHECK (amt >= 0));"',
  },

  "sql-index-reference": {
    nameKh: "ឯកសារយោងសន្ទស្សន៍ SQL",
    overview: [
      "Explains B-Tree balanced indexes, composite leftmost-prefix ordering rules, partial/filtered WHERE indexes, and PostgreSQL specialized GIN, Hash, and BRIN structures.",
      "ពន្យល់សន្ទស្សន៍ B-Tree ច្បាប់លំដាប់ខាងឆ្វេងនៃ composite index សន្ទស្សន៍ partial/filtered តាម WHERE និងសន្ទស្សន៍ពិសេស GIN, Hash និង BRIN ក្នុង PostgreSQL។",
    ],
    purpose: [
      "Guides column ordering inside multi-column indexes (equality columns before range/sort columns) and matches access patterns like JSONB containment or time-series appends to the right index type.",
      "ណែនាំការតម្រៀបជួរឈរក្នុង composite index (ជួរឈរស្មើមុនជួរឈរចន្លោះ ឬតម្រៀប) និងការជ្រើសសន្ទស្សន៍ត្រូវនឹង JSONB ឬតារាងតាមលំដាប់ពេល។",
    ],
    whenToUse: [
      "Consult before adding production indexes, pruning redundant single-column indexes covered by a composite prefix, or speeding up sparse pending-job queues with partial indexes.",
      "ពិនិត្យមុនបន្ថែមសន្ទស្សន៍ក្នុងផលិតកម្ម លុបសន្ទស្សន៍ជាន់គ្នា ឬបង្កើនល្បឿនតារាងជួរការងាររង់ចាំដោយប្រើ partial index។",
    ],
    step: [
      "Type B-Tree, Partial, or GIN into the search field and set locale to auto, en, or kh to review index capabilities and dialect availability.",
      "វាយ B-Tree, Partial ឬ GIN ក្នុងប្រអប់ search ហើយកំណត់ locale ជា auto, en ឬ kh ដើម្បីមើលសមត្ថភាពសន្ទស្សន៍ និងម៉ាស៊ីនដែលគាំទ្រ។",
    ],
    useCase: [
      "An operations team replaces a full index on orders(created_at) with a partial index WHERE status = 'pending', shrinking index size by 95% while keeping worker polling sub-millisecond.",
      "ក្រុមប្រតិបត្តិការជំនួសសន្ទស្សន៍ពេញលើ orders(created_at) ដោយ partial index WHERE status = 'pending' កាត់បន្ថយទំហំសន្ទស្សន៍ 95% ហើយនៅតែអានលឿនក្រោមមិល្លីវិនាទី។",
    ],
    bestPractice: [
      "Create production indexes online with CREATE INDEX CONCURRENTLY in PostgreSQL or ALGORITHM=INPLACE, LOCK=NONE in MySQL so live writes are not blocked.",
      "បង្កើតសន្ទស្សន៍ក្នុងផលិតកម្មដោយប្រើ CREATE INDEX CONCURRENTLY ក្នុង PostgreSQL ឬ ALGORITHM=INPLACE, LOCK=NONE ក្នុង MySQL ដើម្បីកុំឱ្យរាំងស្ទះការសរសេរ។",
    ],
    security: [
      "Audit expression indexes and partial index predicates carefully—untrusted functions in expression indexes can escalate privileges during maintenance, and unindexed foreign keys invite lock-amplification DoS.",
      "ពិនិត្យ expression index និងលក្ខខណ្ឌ partial index ដោយប្រយ័ត្នប្រយែង ហើយបង្កើតសន្ទស្សន៍លើជួរឈរ foreign key ដើម្បីការពារការចាក់សោតារាងយូរ។",
    ],
    related: "sql-index-recommendation-tool",
    errorProblem: [
      "Queries filtering solely on created_at ignore an existing composite index defined on (status, created_at).",
      "សំណួរដែលត្រងតែលើ created_at មិនប្រើសន្ទស្សន៍ composite ដែលបានបង្កើតលើ (status, created_at) ទេ។",
    ],
    errorCause: [
      "B-tree composite indexes are sorted first by the leading column (status), so lookups omitting status cannot seek directly into the tree unless an engine performs a slower skip scan.",
      "សន្ទស្សន៍ composite B-tree តម្រៀបតាមជួរឈរទីមួយ (status) ជាមុន ដូច្នេះការស្វែងរកដោយគ្មាន status មិនអាចចូលត្រង់ក្នុងដើម B-tree បានទេ។",
    ],
    errorFix: [
      "Include status in the WHERE predicate if business logic allows, or create a separate index leading with (created_at) for status-independent range queries.",
      "បន្ថែម status ក្នុង WHERE ប្រសិនបើត្រូវនឹងតម្រូវការ ឬបង្កើតសន្ទស្សន៍ផ្សេងដែលចាប់ផ្ដើមដោយ (created_at) សម្រាប់ការស្វែងរកតាមកាលបរិច្ឆេទ។",
    ],
    verifyLabel: ["List public schema index definitions in PostgreSQL", "បង្ហាញនិយមន័យសន្ទស្សន៍ទាំងអស់ក្នុង public schema នៃ PostgreSQL"],
    verifyCommand:
      "psql -d app_db -c \"SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname;\"",
  },

  "sql-transaction-reference": {
    nameKh: "ឯកសារយោងប្រតិបត្តិការ SQL",
    overview: [
      "Covers ACID unit-of-work control via BEGIN/COMMIT/ROLLBACK, nested recovery checkpoints with SAVEPOINT, and engine differences in transactional DDL rollback.",
      "គ្របដណ្ដប់ការគ្រប់គ្រងប្រតិបត្តិការ ACID តាមរយៈ BEGIN/COMMIT/ROLLBACK ចំណុចសម្គាល់ SAVEPOINT និងភាពខុសគ្នានៃ transactional DDL តាមម៉ាស៊ីន។",
    ],
    purpose: [
      "Prevents partial-migration wreckage by clarifying which engines roll back ALTER/CREATE statements cleanly (PostgreSQL, SQL Server, SQLite) versus auto-committing DDL (MySQL, Oracle).",
      "ការពារការខូចខាត migration ពាក់កណ្ដាលទី ដោយបញ្ជាក់ម៉ាស៊ីនណាអាច rollback DDL បាន (PostgreSQL, SQL Server, SQLite) និងម៉ាស៊ីនណា auto-commit (MySQL, Oracle)។",
    ],
    whenToUse: [
      "Reference when coordinating multi-table money transfers, implementing partial retries via SAVEPOINT, or planning rollback-safe production schema deployments.",
      "ពិនិត្យពេលផ្ទេរប្រាក់ឆ្លងច្រើនតារាង ប្រើ SAVEPOINT ដើម្បីត្រឡប់ផ្នែកខ្លះ ឬរៀបចំផែនការដំឡើង schema ដែលអាច rollback បាន។",
    ],
    step: [
      "Search for SAVEPOINT or Transactional DDL inside the search input and pick auto, en, or kh under locale to inspect dialect syntax like START TRANSACTION and SAVE TRANSACTION.",
      "ស្វែងរក SAVEPOINT ឬ Transactional DDL ក្នុងប្រអប់ search រួចជ្រើស auto, en ឬ kh ក្នុង locale ដើម្បីមើលវាក្យសម្ពន្ធដូចជា START TRANSACTION និង SAVE TRANSACTION។",
    ],
    useCase: [
      "A migration runner targeting MySQL splits multi-step ALTER TABLE changes into idempotent files because an exception after the first ALTER cannot roll back already auto-committed DDL.",
      "កម្មវិធីដំណើរការ migration សម្រាប់ MySQL បំបែក ALTER TABLE ជាឯកសារដាច់ដោយឡែក ព្រោះកំហុសក្រោយ ALTER ទីមួយមិនអាច rollback DDL ដែលបាន auto-commit រួចទេ។",
    ],
    bestPractice: [
      "Keep transactions short and free of external HTTP calls or user prompts, and release unused SAVEPOINTs in loops to avoid subtransaction overflow in PostgreSQL.",
      "រក្សាប្រតិបត្តិការឱ្យខ្លី ដោយមិនហៅ HTTP ខាងក្រៅនៅខាងក្នុង ហើយជៀសវាងការបង្កើត SAVEPOINT ច្រើនពេកក្នុងរង្វិលជុំ។",
    ],
    security: [
      "Configure idle_in_transaction_session_timeout so stalled or abandoned client sessions cannot hold open snapshots and locks indefinitely to starve legitimate traffic.",
      "កំណត់ idle_in_transaction_session_timeout ដើម្បីកុំឱ្យការតភ្ជាប់ដែលគាំងកាន់ទុក snapshot និងសោជារៀងរហូត ដែលអាចរាំងស្ទះអ្នកប្រើផ្សេង។",
    ],
    related: "sql-transaction-simulator",
    errorProblem: [
      "Issuing ROLLBACK after a failed second statement in a MySQL migration leaves the first ALTER TABLE change permanently applied.",
      "ការហៅ ROLLBACK ក្រោយពាក្យបញ្ជាទីពីរបរាជ័យក្នុង migration របស់ MySQL នៅតែរក្សាទុកការផ្លាស់ប្ដូរ ALTER TABLE ទីមួយជាអចិន្ត្រៃយ៍។",
    ],
    errorCause: [
      "MySQL and Oracle execute an implicit COMMIT before and after DDL statements such as CREATE TABLE and ALTER TABLE.",
      "MySQL និង Oracle ធ្វើ COMMIT ដោយស្វ័យប្រវត្តិមុន និងក្រោយពាក្យបញ្ជា DDL ដូចជា CREATE TABLE និង ALTER TABLE។",
    ],
    errorFix: [
      "Place each MySQL/Oracle DDL change in its own atomic migration script paired with an explicit down-migration or forward-fix plan.",
      "ដាក់ការផ្លាស់ប្ដូរ DDL នីមួយៗក្នុងឯកសារ migration ដាច់ដោយឡែក ភ្ជាប់ជាមួយផែនការត្រឡប់ក្រោយ ឬកែតម្រូវទៅមុខឱ្យច្បាស់។",
    ],
    verifyLabel: [
      "Verify transactional SAVEPOINT and ROLLBACK control in PostgreSQL",
      "ផ្ទៀងផ្ទាត់ SAVEPOINT និង ROLLBACK ក្នុងប្រតិបត្តិការ PostgreSQL",
    ],
    verifyCommand:
      "psql -d app_db -c \"BEGIN; SAVEPOINT before_test; SELECT current_setting('transaction_isolation'); ROLLBACK TO SAVEPOINT before_test; ROLLBACK;\"",
  },

  "sql-isolation-levels-reference": {
    nameKh: "ឯកសារយោងកម្រិតដាច់ដោយឡែកប្រតិបត្តិការ SQL",
    overview: [
      "Contrasts ANSI SQL isolation tiers—READ UNCOMMITTED, READ COMMITTED, REPEATABLE READ, and SERIALIZABLE—against real MVCC behavior in PostgreSQL, InnoDB, Oracle, and SQL Server.",
      "ប្រៀបធៀបកម្រិតដាច់ដោយឡែក ANSI SQL ទាំងបួន (READ UNCOMMITTED, READ COMMITTED, REPEATABLE READ, SERIALIZABLE) ធៀបនឹងឥរិយាបថ MVCC ពិតក្នុង PostgreSQL, InnoDB, Oracle និង SQL Server។",
    ],
    purpose: [
      "Demystifies concurrency anomalies (dirty reads, non-repeatable reads, phantom reads, and write skew) so engineers pick the lowest-overhead isolation level that still guarantees correctness.",
      "ពន្យល់បញ្ហាប្រតិបត្តិការព្រមគ្នា (dirty read, non-repeatable read, phantom read និង write skew) ដើម្បីឱ្យវិស្វករជ្រើសកម្រិតសមស្របទាំងល្បឿន និងភាពត្រឹមត្រូវ។",
    ],
    whenToUse: [
      "Check when debugging double-spend race conditions, migrating between InnoDB's default REPEATABLE READ and PostgreSQL's default READ COMMITTED, or adding SERIALIZABLE retry loops.",
      "ពិនិត្យពេលដោះស្រាយបញ្ហាដកប្រាក់ស្ទួន ផ្លាស់ប្ដូររវាង REPEATABLE READ របស់ InnoDB និង READ COMMITTED របស់ PostgreSQL ឬសរសេរ retry សម្រាប់ SERIALIZABLE។",
    ],
    step: [
      "Enter SERIALIZABLE, REPEATABLE READ, or READ COMMITTED in search and set locale to auto, en, or kh to review each engine's default tier and anomaly guarantees.",
      "វាយ SERIALIZABLE, REPEATABLE READ ឬ READ COMMITTED ក្នុង search ហើយជ្រើស locale ជា auto, en ឬ kh ដើម្បីមើលកម្រិតលំនាំដើម និងការការពារតាមម៉ាស៊ីន។",
    ],
    useCase: [
      "A wallet service running on PostgreSQL upgrades invariant-critical transfers to SERIALIZABLE with bounded exponential-backoff retries on SQLSTATE 40001 to stop write-skew overdrafts.",
      "សេវាកាបូបលុយលើ PostgreSQL ដំឡើងប្រតិបត្តិការផ្ទេរប្រាក់ទៅ SERIALIZABLE ភ្ជាប់ជាមួយការព្យាយាមម្ដងទៀតពេលជួប SQLSTATE 40001 ដើម្បីទប់ស្កាត់ write skew។",
    ],
    bestPractice: [
      "Always pair REPEATABLE READ or SERIALIZABLE transactions with idempotent application retry handlers for serialization failure codes (PostgreSQL 40001, MySQL 1213/1205).",
      "ភ្ជាប់ប្រតិបត្តិការ REPEATABLE READ ឬ SERIALIZABLE ជាមួយកូដព្យាយាមម្ដងទៀត (retry) សម្រាប់កំហុសជម្លោះ (PostgreSQL 40001, MySQL 1213) ជានិច្ច។",
    ],
    security: [
      "Prevent business-logic TOCTOU and double-spend exploits under READ COMMITTED by enforcing atomic conditional UPDATEs, row locks, or SERIALIZABLE isolation on financial and coupon balances.",
      "ការពារការបន្លំប្រើគូប៉ុង ឬដកប្រាក់ស្ទួនក្រោម READ COMMITTED ដោយប្រើ UPDATE មានលក្ខខណ្ឌអាតូមិក ការចាក់សោជួរដេក ឬកម្រិត SERIALIZABLE។",
    ],
    related: "transaction-query-generator",
    errorProblem: [
      "Concurrent PostgreSQL transactions under SERIALIZABLE sporadically abort with ERROR: could not serialize access due to read/write dependencies among transactions (SQLSTATE 40001).",
      "ប្រតិបត្តិការព្រមគ្នាក្រោម SERIALIZABLE ក្នុង PostgreSQL បរាជ័យម្ដងម្កាលដោយកំហុស SQLSTATE 40001 (serialization failure)។",
    ],
    errorCause: [
      "Serializable Snapshot Isolation (SSI) detected a dangerous rw-antidependency cycle that would produce non-serializable write skew if both transactions committed.",
      "យន្តការ Serializable Snapshot Isolation (SSI) រកឃើញវដ្ដភាពអាស្រ័យដែលអាចបង្ក write skew ប្រសិនបើប្រតិបត្តិការទាំងពីរ commit ព្រមគ្នា។",
    ],
    errorFix: [
      "Catch SQLSTATE 40001 in the application layer, roll back cleanly, and retry the entire transaction from BEGIN with short jittered backoff.",
      "ចាប់កំហុស SQLSTATE 40001 ក្នុងកម្មវិធី ធ្វើ rollback ស្អាត ហើយព្យាយាមដំណើរការប្រតិបត្តិការទាំងមូលឡើងវិញពី BEGIN ដោយរង់ចាំបន្តិច។",
    ],
    verifyLabel: [
      "Check MySQL InnoDB active transaction isolation level and auto-increment lock mode",
      "ពិនិត្យកម្រិត isolation និងរបៀបចាក់សោ auto-increment របស់ MySQL InnoDB",
    ],
    verifyCommand: 'mysql -u root -e "SELECT @@transaction_isolation, @@innodb_autoinc_lock_mode;"',
  },

  "sql-locking-reference": {
    nameKh: "ឯកសារយោងការចាក់សោក្នុង SQL",
    overview: [
      "Covers pessimistic concurrency controls: SELECT ... FOR UPDATE row locks, non-blocking SKIP LOCKED and NOWAIT queue patterns, and bounded lock_timeout guardrails.",
      "គ្របដណ្ដប់ការគ្រប់គ្រងសោទិន្នន័យ រួមមានការចាក់សោជួរដេក SELECT ... FOR UPDATE លំនាំ SKIP LOCKED និង NOWAIT សម្រាប់ job queue និងដែនរង់ចាំ lock_timeout។",
    ],
    purpose: [
      "Equips engineers to build contention-free background job queues and safe zero-downtime DDL scripts without triggering lock queues or circular deadlocks.",
      "ជួយវិស្វករសាងសង់ job queue ដោយគ្មានការរង់ចាំសោ និងដំណើរការ DDL ដោយសុវត្ថិភាពមិនបង្កជួររង់ចាំសោ ឬ deadlock។",
    ],
    whenToUse: [
      "Consult when implementing Postgres/MySQL worker queues, locking inventory rows during checkout, or setting lock_timeout before running ALTER TABLE in production.",
      "ពិនិត្យពេលបង្កើត worker queue លើ Postgres/MySQL ចាក់សោជួរដេកស្តុកទំនិញពេលបង់ប្រាក់ ឬកំណត់ lock_timeout មុនដំណើរការ ALTER TABLE ក្នុងផលិតកម្ម។",
    ],
    step: [
      "Look up FOR UPDATE, SKIP LOCKED, or lock_timeout in search and switch locale among auto, en, and kh to compare PostgreSQL, MySQL, Oracle, and SQL Server locking clauses.",
      "ស្វែងរក FOR UPDATE, SKIP LOCKED ឬ lock_timeout ក្នុង search រួចប្ដូរ locale រវាង auto, en និង kh ដើម្បីប្រៀបធៀបឃ្លាចាក់សោតាមម៉ាស៊ីនទាំងបួន។",
    ],
    useCase: [
      "Twenty concurrent email workers claim pending jobs with SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED without blocking each other.",
      "Worker ផ្ញើអ៊ីមែលម្ភៃដំណើរការព្រមគ្នាចាប់យកការងារដោយ FOR UPDATE SKIP LOCKED ដោយមិនរាំងស្ទះ ឬទទួលការងារដដែលគ្នាឡើយ។",
    ],
    bestPractice: [
      "Always acquire locks on multiple rows in a deterministic key order (e.g., ORDER BY id ASC) and set a short lock_timeout on DDL migrations so waiting ALTER statements never block incoming reads.",
      "ចាក់សោជួរដេកច្រើនតាមលំដាប់សោថេរជានិច្ច (ORDER BY id ASC) ដើម្បីជៀសវាង deadlock និងកំណត់ lock_timeout ខ្លីលើ migration DDL។",
    ],
    security: [
      "Bound lock_timeout and statement_timeout on every application and migration role so an adversarial or buggy query cannot trigger lock-queue amplification outages across the database.",
      "កំណត់ lock_timeout និង statement_timeout លើគ្រប់ role ដើម្បីការពារសំណួរមានបញ្ហាពីការបង្កើតជួររង់ចាំសោដែលធ្វើឱ្យប្រព័ន្ធគាំងទាំងមូល។",
    ],
    related: "sql-lock-analyzer",
    errorProblem: [
      "A brief ALTER TABLE ADD COLUMN hangs behind a long analytics query, causing all subsequent SELECT traffic on that table to pile up until connection pools saturate.",
      "ALTER TABLE ADD COLUMN ខ្លីមួយជាប់រង់ចាំក្រោយសំណួរវិភាគយូរ ធ្វើឱ្យរាល់ SELECT ថ្មីលើតារាងនោះរង់ចាំជាជួររហូតពេញ connection pool។",
    ],
    errorCause: [
      "ACCESS EXCLUSIVE lock requests queue ahead of new reader locks, so an unbounded DDL wait stalls every newly arriving query on the table.",
      "សំណើសោ ACCESS EXCLUSIVE ឈរមុខសោអានថ្មីៗ ដូច្នេះការរង់ចាំ DDL គ្មានដែនកំណត់ធ្វើឱ្យគាំងសំណួរទាំងអស់ដែលចូលមកក្រោយ។",
    ],
    errorFix: [
      "Prefix the migration with SET lock_timeout = '2s'; and retry in a loop until the table lock is acquired cleanly without queuing readers.",
      "ដាក់ SET lock_timeout = '2s'; មុន migration ហើយព្យាយាមម្ដងទៀតជាជុំរហូតចាប់សោបានភ្លាមៗដោយមិនរាំងស្ទះការអាន។",
    ],
    verifyLabel: [
      "Test lock_timeout and FOR UPDATE SKIP LOCKED queue claim in PostgreSQL",
      "សាកល្បង lock_timeout និង FOR UPDATE SKIP LOCKED ក្នុង PostgreSQL",
    ],
    verifyCommand:
      "psql -d app_db -c \"BEGIN; SET LOCAL lock_timeout = '3s'; SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED; ROLLBACK;\"",
  },

  "sql-normalization-reference": {
    nameKh: "ឯកសារយោងការធ្វើប្រក្រតីកម្មមូលដ្ឋានទិន្នន័យ SQL",
    overview: [
      "Walks through relational normal forms from 1NF atomic columns and 2NF partial-dependency removal to 3NF transitive-dependency elimination and Boyce-Codd Normal Form (BCNF).",
      "ណែនាំកម្រិតប្រក្រតីកម្មមូលដ្ឋានទិន្នន័យពី 1NF (តម្លៃទោល) និង 2NF (លុបភាពអាស្រ័យដោយផ្នែក) ដល់ 3NF (លុបភាពអាស្រ័យឆ្លង) និង BCNF។",
    ],
    purpose: [
      "Prevents insert, update, and delete anomalies by showing exactly when repeating attributes or non-key functional dependencies belong in separate referenced tables.",
      "ការពារភាពមិនប្រក្រតីពេលបញ្ចូល កែប្រែ និងលុបទិន្នន័យ ដោយបង្ហាញច្បាស់ពេលណាគួរបំបែកជួរឈរស្ទួន ឬភាពអាស្រ័យមុខងារទៅតារាងផ្សេង។",
    ],
    whenToUse: [
      "Consult during greenfield ERD reviews, refactoring CSV-like wide tables with phone1/phone2 columns, or deciding whether a deliberate denormalized summary column is justified.",
      "ពិនិត្យពេលត្រួតពិនិត្យ ERD ថ្មី កែលម្អតារាងធំដែលមាន phone1/phone2 ឬសម្រេចចិត្តថាតើគួររក្សាជួរឈរ denormalized ឬអត់។",
    ],
    step: [
      "Type 1NF, 2NF, 3NF, or BCNF into search and pick auto, en, or kh via locale to compare each normal form's rule alongside a concrete decomposition example.",
      "វាយ 1NF, 2NF, 3NF ឬ BCNF ក្នុង search រួចជ្រើស auto, en ឬ kh តាមរយៈ locale ដើម្បីប្រៀបធៀបច្បាប់នីមួយៗ និងគំរូការបំបែកតារាង។",
    ],
    useCase: [
      "An e-commerce team moves mutable product_name and category_title out of order_items(order_id, product_id) into products while keeping historical unit_price snapshot columns intentionally.",
      "ក្រុមពាណិជ្ជកម្មអេឡិចត្រូនិកផ្លាស់ទី product_name និង category_title ចេញពី order_items ទៅតារាង products ដោយរក្សាតែ unit_price ប្រវត្តិសាស្ត្រ។",
    ],
    bestPractice: [
      "Normalize transactional OLTP schemas to 3NF/BCNF by default, and only denormalize specific read-heavy projections after measuring real query latency with EXPLAIN.",
      "រចនា schema OLTP តាម 3NF/BCNF ជាលំនាំដើម ហើយធ្វើ denormalization តែលើផ្នែកអានធ្ងន់បន្ទាប់ពីវាស់ល្បឿនពិតដោយ EXPLAIN។",
    ],
    security: [
      "Normalizing sensitive PII (tax IDs, addresses, contact numbers) into dedicated referenced tables simplifies column encryption, masking, audit logging, and GDPR deletion workflows.",
      "ការបំបែកទិន្នន័យផ្ទាល់ខ្លួន PII ទៅតារាងដាច់ដោយឡែកជួយឱ្យការអ៊ិនគ្រីប ការបិទបាំងទិន្នន័យ ការធ្វើសវនកម្ម និងការលុបតាមសំណើឯកជនភាពកាន់តែងាយស្រួល។",
    ],
    related: "database-normalization-analyzer",
    errorProblem: [
      "Renaming a department headquarters updates only half the employee rows, leaving contradictory locations in the same table.",
      "ការប្ដូរទីតាំងនាយកដ្ឋានកែប្រែបានតែពាក់កណ្ដាលនៃជួរដេកបុគ្គលិក ធ្វើឱ្យមានទីតាំងផ្ទុយគ្នាក្នុងតារាងតែមួយ។",
    ],
    errorCause: [
      "Storing department_location directly inside employees introduces a transitive 3NF violation (employee_id -> department_id -> department_location).",
      "ការរក្សា department_location ផ្ទាល់ក្នុងតារាង employees បង្កើតភាពអាស្រ័យឆ្លងដែលល្មើស 3NF។",
    ],
    errorFix: [
      "Move department_location into a dedicated departments(id, name, location) table and reference it from employees via a foreign key on department_id.",
      "ផ្លាស់ទី department_location ទៅតារាង departments(id, name, location) ហើយភ្ជាប់ពី employees តាមរយៈ foreign key department_id។",
    ],
    verifyLabel: [
      "Inspect foreign-key relationships across normalized tables in PostgreSQL",
      "ពិនិត្យទំនាក់ទំនង foreign key រវាងតារាងប្រក្រតីកម្មក្នុង PostgreSQL",
    ],
    verifyCommand:
      "psql -d app_db -c \"SELECT tc.table_name, kcu.column_name, ccu.table_name AS ref_table FROM information_schema.table_constraints tc JOIN information_schema.key_column_usage kcu USING (constraint_name) JOIN information_schema.constraint_column_usage ccu USING (constraint_name) WHERE tc.constraint_type = 'FOREIGN KEY';\"",
  },

  "sql-stored-procedure-reference": {
    nameKh: "ឯកសារយោងនីតិវិធីផ្ទុកទុក SQL",
    overview: [
      "Explains server-side CREATE PROCEDURE definitions, CALL/EXEC invocation with IN/OUT/INOUT parameters, and the security boundary between SECURITY DEFINER and SECURITY INVOKER.",
      "ពន្យល់ការបង្កើត CREATE PROCEDURE ការហៅប្រើ CALL/EXEC ជាមួយប៉ារ៉ាម៉ែត្រ IN/OUT/INOUT និងភាពខុសគ្នារវាង SECURITY DEFINER និង SECURITY INVOKER។",
    ],
    purpose: [
      "Clarifies procedural invocation syntax across PostgreSQL 11+, MySQL, MariaDB, Oracle, and SQL Server while flagging privilege-escalation pitfalls in definer-rights routines.",
      "បញ្ជាក់វាក្យសម្ពន្ធហៅប្រើនីតិវិធីលើ PostgreSQL 11+, MySQL, MariaDB, Oracle និង SQL Server និងព្រមានអំពីហានិភ័យសិទ្ធិក្នុង SECURITY DEFINER។",
    ],
    whenToUse: [
      "Consult when encapsulating multi-step archival jobs, batch ledger reconciliations, or controlled privilege-boundary APIs inside database routines.",
      "ពិនិត្យពេលវេចខ្ចប់ការងាររក្សាទុកទិន្នន័យចាស់ ការផ្ទៀងផ្ទាត់គណនេយ្យច្រើនជំហាន ឬនីតិវិធីគ្រប់គ្រងសិទ្ធិនៅលើម៉ាស៊ីនមេ។",
    ],
    step: [
      "Search for CALL or SECURITY DEFINER in the search input and toggle locale between auto, en, and kh to verify parameter modes and privilege syntax.",
      "ស្វែងរក CALL ឬ SECURITY DEFINER ក្នុងប្រអប់ search រួចប្ដូរ locale រវាង auto, en និង kh ដើម្បីផ្ទៀងផ្ទាត់ប៉ារ៉ាម៉ែត្រ និងវាក្យសម្ពន្ធសិទ្ធិ។",
    ],
    useCase: [
      "A DBA exposes an archive_old_orders(retention_days INT) procedure callable via CALL so scheduled maintenance workers can prune cold partitions without holding broad DELETE privileges.",
      "DBA បង្កើតនីតិវិធី archive_old_orders(retention_days INT) ហៅតាម CALL ដើម្បីឱ្យកម្មវិធីថែទាំអាចរក្សាទុកទិន្នន័យចាស់ដោយមិនបាច់ផ្ដល់សិទ្ធិ DELETE ទូលាយ។",
    ],
    bestPractice: [
      "Default to SECURITY INVOKER unless elevated rights are strictly required, keep business logic versioned in migration files, and validate all IN parameters at procedure entry.",
      "ប្រើ SECURITY INVOKER ជាលំនាំដើមលុះត្រាតែចាំបាច់ គ្រប់គ្រងកូដនីតិវិធីក្នុងឯកសារ migration និងផ្ទៀងផ្ទាត់រាល់ប៉ារ៉ាម៉ែត្រ IN នៅដើមនីតិវិធី។",
    ],
    security: [
      "Always pin SET search_path = pg_catalog, public (or explicit schema qualification) on PostgreSQL SECURITY DEFINER routines and revoke PUBLIC execute rights to prevent search_path hijacking.",
      "កំណត់ SET search_path ឱ្យជាក់លាក់លើនីតិវិធី SECURITY DEFINER ក្នុង PostgreSQL និងដកសិទ្ធិ EXECUTE ពី PUBLIC ដើម្បីការពារការលួចបន្លំ search_path។",
    ],
    related: "stored-procedure-generator",
    errorProblem: [
      "A PostgreSQL SECURITY DEFINER procedure fails a security audit or unexpectedly executes a trojanized function placed in an untrusted schema.",
      "នីតិវិធី SECURITY DEFINER ក្នុង PostgreSQL ធ្លាក់ការធ្វើសវនកម្មសុវត្ថិភាព ឬហៅអនុគមន៍ក្លែងក្លាយក្នុង schema ផ្សេងដោយអចេតនា។",
    ],
    errorCause: [
      "Without a fixed search_path attribute on the routine, unqualified object references inherit the caller's session search_path while running with the creator's privileges.",
      "ពេលគ្មានការកំណត់ search_path ជាក់លាក់ ឈ្មោះវត្ថុដែលគ្មាន schema នាំមុខប្រើតាម search_path របស់អ្នកហៅ ប៉ុន្តែដំណើរការដោយសិទ្ធិអ្នកបង្កើត។",
    ],
    errorFix: [
      "Add SET search_path = pg_catalog, app_schema to the CREATE PROCEDURE definition and schema-qualify all referenced tables and helper functions.",
      "បន្ថែម SET search_path = pg_catalog, app_schema ក្នុងនិយមន័យ CREATE PROCEDURE និងសរសេរឈ្មោះ schema នាំមុខគ្រប់តារាង និងអនុគមន៍។",
    ],
    verifyLabel: [
      "Audit PostgreSQL stored procedures for SECURITY DEFINER and pinned search_path",
      "ពិនិត្យនីតិវិធីផ្ទុកទុកក្នុង PostgreSQL សម្រាប់ SECURITY DEFINER និង search_path",
    ],
    verifyCommand:
      "psql -d app_db -c \"SELECT proname, prosecdef, proconfig FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prokind = 'p';\"",
  },

  "sql-trigger-reference": {
    nameKh: "ឯកសារយោង Trigger ក្នុង SQL",
    overview: [
      "Covers BEFORE and AFTER row-level DML triggers, NEW versus OLD transition row references, and dialect structural differences between PostgreSQL trigger functions and inline bodies.",
      "គ្របដណ្ដប់ trigger BEFORE និង AFTER លើជួរដេក ការអានតម្លៃ NEW និង OLD និងភាពខុសគ្នារវាង trigger function របស់ PostgreSQL និង trigger ផ្ទាល់ក្នុងម៉ាស៊ីនផ្សេង។",
    ],
    purpose: [
      "Clarifies transition-row naming (NEW/OLD in PostgreSQL/MySQL/SQLite, :NEW/:OLD in Oracle, inserted/deleted tables in SQL Server) so audit and timestamp triggers port cleanly.",
      "បញ្ជាក់ឈ្មោះតម្លៃជួរដេកផ្លាស់ប្ដូរ (NEW/OLD, :NEW/:OLD, inserted/deleted) ដើម្បីឱ្យ trigger សវនកម្ម និង updated_at បម្លែងបានស្អាតឆ្លងម៉ាស៊ីន។",
    ],
    whenToUse: [
      "Consult when writing immutable audit-log triggers, maintaining updated_at timestamps automatically, or comparing SQL Server set-based inserted/deleted triggers with row-level hooks.",
      "ពិនិត្យពេលសរសេរ trigger កត់ត្រាសវនកម្ម ធ្វើបច្ចុប្បន្នភាព updated_at ស្វ័យប្រវត្តិ ឬប្រៀបធៀប trigger set-based របស់ SQL Server ជាមួយ FOR EACH ROW។",
    ],
    step: [
      "Filter for BEFORE or NEW in the search box and select auto, en, or kh under locale to inspect trigger wiring and row-reference syntax per database engine.",
      "ត្រងពាក្យ BEFORE ឬ NEW ក្នុងប្រអប់ search រួចជ្រើស auto, en ឬ kh ក្នុង locale ដើម្បីមើលរចនាសម្ពន្ធ trigger និងការយោងជួរដេកតាមម៉ាស៊ីន។",
    ],
    useCase: [
      "A compliance pipeline attaches an AFTER UPDATE trigger on orders with a WHEN (OLD.status IS DISTINCT FROM NEW.status) guard to record every state change in order_audit_log.",
      "ប្រព័ន្ធអនុលោមភាពភ្ជាប់ AFTER UPDATE trigger លើតារាង orders ជាមួយ WHEN (OLD.status IS DISTINCT FROM NEW.status) ដើម្បីកត់ត្រាការប្ដូរស្ថានភាពក្នុង order_audit_log។",
    ],
    bestPractice: [
      "Keep triggers minimal, deterministic, and strictly local to database state—never invoke external network calls from triggers, and guard UPDATE triggers with WHEN clauses to skip no-op writes.",
      "រក្សា trigger ឱ្យខ្លី លឿន និងមិនហៅបណ្ដាញខាងក្រៅ ហើយប្រើលក្ខខណ្ឌ WHEN លើ UPDATE trigger ដើម្បីរំលងការសរសេរដែលមិនប្ដូរតម្លៃ។",
    ],
    security: [
      "Audit every database trigger for hidden privilege side effects, infinite recursive firing loops, and silent modification of audit trails by users with ALTER TABLE ownership.",
      "ត្រួតពិនិត្យ trigger ទាំងអស់ដើម្បីការពារផលប៉ះពាល់សិទ្ធិលាក់កំបាំង រង្វិលជុំ trigger កើតឡើងវិញគ្មានទីបញ្ចប់ និងការកែប្រែកំណត់ហេតុសវនកម្មដោយគ្មានការអនុញ្ញាត។",
    ],
    related: "trigger-generator",
    errorProblem: [
      "A SQL Server trigger breaks during multi-row bulk updates because it assumes only one row exists in the inserted pseudo-table.",
      "Trigger ក្នុង SQL Server មានកំហុសពេលធ្វើ bulk UPDATE ច្រើនជួរដេក ព្រោះវាសន្មតថាមានតែមួយជួរដេកក្នុងតារាង inserted។",
    ],
    errorCause: [
      "SQL Server triggers fire once per statement (not per row), so scalar variable assignments like SELECT @id = id FROM inserted drop all remaining updated rows.",
      "Trigger ក្នុង SQL Server ដំណើរការម្ដងក្នុងមួយពាក្យបញ្ជា មិនមែនម្ដងក្នុងមួយជួរដេកទេ ដូច្នេះការចាប់តម្លៃតែមួយជួរធ្វើឱ្យបាត់ជួរដេកផ្សេងទៀត។",
    ],
    errorFix: [
      "Rewrite SQL Server triggers using set-based INSERT INTO audit_log SELECT ... FROM inserted i JOIN deleted d ON i.id = d.id statements.",
      "សរសេរ trigger SQL Server ឡើងវិញជាលក្ខណៈ set-based ដោយភ្ជាប់តារាង inserted និង deleted សម្រាប់គ្រប់ជួរដេកព្រមគ្នា។",
    ],
    verifyLabel: [
      "Inspect registered public schema triggers and timings in PostgreSQL",
      "ពិនិត្យបញ្ជី trigger និងពេលវេលាដំណើរការក្នុង public schema នៃ PostgreSQL",
    ],
    verifyCommand:
      "psql -d app_db -c \"SELECT event_object_table, trigger_name, action_timing, event_manipulation FROM information_schema.triggers WHERE trigger_schema = 'public';\"",
  },

  "sql-cte-reference": {
    nameKh: "ឯកសារយោងកន្សោមតារាងរួម CTE ក្នុង SQL",
    overview: [
      "Explains non-recursive WITH query staging, WITH RECURSIVE anchor-and-recursive graph traversal, and PostgreSQL 12+ MATERIALIZED versus NOT MATERIALIZED planner hints.",
      "ពន្យល់ CTE ធម្មតាសម្រាប់បំបែកដំណាក់កាលសំណួរ WITH RECURSIVE សម្រាប់រុករកមែកធាង ឬក្រាហ្វ និងពាក្យបញ្ជា MATERIALIZED / NOT MATERIALIZED ក្នុង PostgreSQL 12+។",
    ],
    purpose: [
      "Clarifies recursive syntax differences—such as SQL Server and Oracle omitting the RECURSIVE keyword—and teaches how materialization fences affect predicate pushdown and performance.",
      "បញ្ជាក់ភាពខុសគ្នានៃ recursive CTE (SQL Server និង Oracle មិនដាក់ពាក្យ RECURSIVE) និងផលប៉ះពាល់នៃ MATERIALIZED លើការរុញលក្ខខណ្ឌចូលក្នុង។",
    ],
    whenToUse: [
      "Reference when flattening category hierarchies, traversing org charts or bills of materials, refactoring nested subqueries into readable stages, or tuning PostgreSQL CTE inlining.",
      "ពិនិត្យពេលរុករកមែកធាងប្រភេទទំនិញ រចនាសម្ព័ន្ធស្ថាប័ន កែលម្អ subquery ជាន់គ្នាឱ្យងាយអាន ឬលៃតម្រូវការ inline CTE ក្នុង PostgreSQL។",
    ],
    step: [
      "Search for RECURSIVE or MATERIALIZED in the search box and adjust locale to auto, en, or kh to review anchor-union patterns and dialect nuances.",
      "វាយ RECURSIVE ឬ MATERIALIZED ក្នុងប្រអប់ search រួចកំណត់ locale ជា auto, en ឬ kh ដើម្បីពិនិត្យលំនាំ anchor/UNION ALL និងភាពខុសគ្នាតាម dialect។",
    ],
    useCase: [
      "A catalog API walks nested product categories with WITH RECURSIVE tree AS (...) tracking depth and visited paths so breadcrumbs render in a single database round-trip.",
      "API កាតាឡុករុករកប្រភេទទំនិញជាជាន់ដោយ WITH RECURSIVE ដោយតាមដានជម្រៅ និងផ្លូវដើរ ដើម្បីទាញយក breadcrumb ក្នុងការហៅមូលដ្ឋានទិន្នន័យតែម្ដង។",
    ],
    bestPractice: [
      "Always prefer UNION ALL over UNION in recursive CTEs unless deduplication is required, and add a depth counter or cycle-detection array/CYCLE clause to stop infinite loops.",
      "ប្រើ UNION ALL ជំនួស UNION ក្នុង recursive CTE ដើម្បីល្បឿន ហើយដាក់លក្ខខណ្ឌកំណត់ជម្រៅ ឬការពារវដ្ដ (cycle) ជានិច្ចដើម្បីជៀសវាងរង្វិលជុំគ្មានទីបញ្ចប់។",
    ],
    security: [
      "Bound recursion depth explicitly (e.g., WHERE depth < 20) and enforce statement_timeout so cyclic parent_id data submitted by users cannot trigger infinite CPU/temp-space exhaustion.",
      "កំណត់ជម្រៅអតិបរមា (ដូចជា WHERE depth < 20) និង statement_timeout ដើម្បីការពារទិន្នន័យ parent_id មានវដ្ដពីការប្រើ CPU និងថាសគ្មានដែនកំណត់។",
    ],
    related: "recursive-cte-generator",
    errorProblem: [
      "A recursive hierarchy query runs forever or crashes with temporary disk full when two categories accidentally reference each other as parents.",
      "សំណួរ recursive រុករកមែកធាងដំណើរការគ្មានទីបញ្ចប់ ឬគាំងដោយពេញថាសបណ្ដោះអាសន្ន ពេលប្រភេទពីរចង្អុលគ្នាទៅវិញទៅមកជាមេ។",
    ],
    errorCause: [
      "Self-referencing foreign keys allow cycles (A -> B -> A) unless guarded, causing UNION ALL recursion to expand infinitely.",
      "Foreign key យោងខ្លួនឯងអនុញ្ញាតឱ្យមានវដ្ដ (A -> B -> A) ដែលធ្វើឱ្យ UNION ALL កើតឡើងវិញគ្មានដែនកំណត់។",
    ],
    errorFix: [
      "Track a depth integer cap and visited ID array (NOT (c.id = ANY(t.path)))—or use PostgreSQL 14+ CYCLE id SET is_cycle USING path—to halt cycles immediately.",
      "បន្ថែមដែនជម្រៅ និងបញ្ជី ID ដែលបានឆ្លងកាត់ ឬប្រើឃ្លា CYCLE ក្នុង PostgreSQL 14+ ដើម្បីបញ្ឈប់វដ្ដភ្លាមៗ។",
    ],
    verifyLabel: ["Execute a bounded WITH RECURSIVE sequence generator in SQLite", "ដំណើរការ WITH RECURSIVE ដែលមានដែនកំណត់ក្នុង SQLite"],
    verifyCommand: 'sqlite3 :memory: "WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 5) SELECT n FROM seq;"',
  },

  "sql-query-optimization-reference": {
    nameKh: "ឯកសារយោងការបង្កើនប្រសិទ្ធភាពសំណួរ SQL",
    overview: [
      "Summarizes core SQL performance techniques: sargable bare-column predicates, covering INCLUDE indexes for index-only scans, keyset cursor pagination, and EXPLAIN (ANALYZE, BUFFERS).",
      "សង្ខេបបច្ចេកទេសបង្កើនល្បឿនសំណួរ SQL រួមមានលក្ខខណ្ឌ sargable សន្ទស្សន៍ covering INCLUDE ការបែងចែកទំព័រ keyset cursor និង EXPLAIN (ANALYZE, BUFFERS)។",
    ],
    purpose: [
      "Replaces guesswork tuning with measurable plan-driven fixes that eliminate sequential table scans, heap fetches, and linear OFFSET pagination slowdowns.",
      "ជំនួសការទស្សន៍ទាយដោយវិធីកែលម្អផ្អែកលើផែនការដំណើរការពិត ដើម្បីលុបការស្កេនតារាងពេញ ការអាន heap លើស និងភាពយឺតនៃ OFFSET ធំៗ។",
    ],
    whenToUse: [
      "Open when diagnosing slow API list endpoints, inspecting buffer hit/read counts in PostgreSQL or MySQL EXPLAIN ANALYZE output, or designing high-throughput feed pagination.",
      "បើកពេលវិភាគ API បង្ហាញបញ្ជីដែលយឺត ពិនិត្យចំនួន buffer hits/reads ក្នុង EXPLAIN ANALYZE ឬរចនាការបែងចែកទំព័រសម្រាប់ទិន្នន័យច្រើន។",
    ],
    step: [
      "Enter Sargable, Covering, Keyset, or BUFFERS in search and switch locale among auto, en, and kh to inspect concrete index and rewrite patterns.",
      "វាយ Sargable, Covering, Keyset ឬ BUFFERS ក្នុង search រួចប្ដូរ locale រវាង auto, en និង kh ដើម្បីមើលគំរូសន្ទស្សន៍ និងការសរសេរសំណួរឡើងវិញ។",
    ],
    useCase: [
      "An activity feed eliminates 800ms page-500 timeouts by replacing ORDER BY id LIMIT 25 OFFSET 12500 with keyset pagination WHERE id > :last_id ORDER BY id LIMIT 25.",
      "ប្រព័ន្ធបង្ហាញសកម្មភាពលុបបំបាត់ការយឺត 800ms នៅទំព័រ 500 ដោយប្ដូរពី OFFSET 12500 ទៅប្រើ keyset pagination WHERE id > :last_id ORDER BY id LIMIT 25។",
    ],
    bestPractice: [
      "Inspect actual rows versus estimated rows and shared buffer reads via EXPLAIN (ANALYZE, BUFFERS) before adding indexes—stale table statistics often cause bad plans without needing new indexes.",
      "ប្រៀបធៀបជួរដេកពិតនឹងជួរដេកប៉ាន់ស្មាន និង shared buffer reads ក្នុង EXPLAIN (ANALYZE, BUFFERS) មុនបន្ថែមសន្ទស្សន៍ ព្រោះស្ថិតិចាស់ក៏អាចបង្កផែនការយឺតដែរ។",
    ],
    security: [
      "Never execute EXPLAIN ANALYZE on mutating INSERT/UPDATE/DELETE statements outside a rolled-back transaction, and never expose raw execution plans to untrusted users as they leak row-count cardinalities.",
      "កុំដំណើរការ EXPLAIN ANALYZE លើ INSERT/UPDATE/DELETE ក្រៅ transaction ដែល rollback ហើយកុំបង្ហាញផែនការដំណើរការឆៅដល់អ្នកប្រើខាងក្រៅព្រោះវាលេចធ្លាយចំនួនជួរដេក។",
    ],
    related: "sql-query-optimization-analyzer",
    errorProblem: [
      "Deep pagination requests like OFFSET 100000 LIMIT 25 grow linearly slower and spike CPU even with an index on the sort column.",
      "ការបែងចែកទំព័រជ្រៅដូចជា OFFSET 100000 LIMIT 25 កាន់តែយឺតតាមលេខទំព័រ និងប្រើ CPU ខ្ពស់ទោះបីមានសន្ទស្សន៍លើជួរឈរតម្រៀបក៏ដោយ។",
    ],
    errorCause: [
      "The database engine must still scan, count, and discard the first 100,000 index or heap entries before emitting the requested 25 rows.",
      "ម៉ាស៊ីនមូលដ្ឋានទិន្នន័យនៅតែត្រូវស្កេន រាប់ និងបោះចោលជួរដេក 100,000 ដំបូងមុននឹងត្រឡប់ 25 ជួរដេកដែលចង់បាន។",
    ],
    errorFix: [
      "Adopt keyset cursor pagination using the previous page's trailing sort key—WHERE (created_at, id) < (:last_ts, :last_id) ORDER BY created_at DESC, id DESC LIMIT 25—for constant seek latency.",
      "ប្រើ keyset cursor pagination ដោយផ្អែកលើតម្លៃជួរដេកចុងក្រោយនៃទំព័រមុន ដើម្បីរក្សាល្បឿនស្វែងរកឱ្យថេរគ្រប់ទំព័រ។",
    ],
    verifyLabel: [
      "Inspect keyset pagination cost and buffer usage with PostgreSQL EXPLAIN",
      "ពិនិត្យតម្លៃ និងការប្រើប្រាស់ buffer នៃ keyset pagination ដោយ EXPLAIN ក្នុង PostgreSQL",
    ],
    verifyCommand: 'psql -d app_db -c "EXPLAIN (ANALYZE, BUFFERS) SELECT id, created_at FROM events WHERE id > 5000 ORDER BY id LIMIT 25;"',
  },

  "postgresql-reference": {
    nameKh: "ឯកសារយោង PostgreSQL",
    overview: [
      "Covers flagship PostgreSQL 14–17 features: binary JSONB with @> containment and GIN indexes, ON CONFLICT upserts, SQL-standard MERGE with PG 17 RETURNING, and GENERATED ALWAYS AS IDENTITY.",
      "គ្របដណ្ដប់លក្ខណៈពិសេសសំខាន់ៗរបស់ PostgreSQL 14–17 រួមមាន JSONB និងសន្ទស្សន៍ GIN ការ upsert ដោយ ON CONFLICT ពាក្យបញ្ជា MERGE និង GENERATED ALWAYS AS IDENTITY។",
    ],
    purpose: [
      "Helps teams write modern idiomatic PostgreSQL SQL instead of legacy SERIAL sequences or clunky upsert triggers while tracking version gates between PG 14, 15, 16, and 17.",
      "ជួយក្រុមអភិវឌ្ឍន៍សរសេរ PostgreSQL បែបទំនើបជំនួស SERIAL ចាស់ ឬ trigger upsert ស្មុគស្មាញ ព្រមទាំងដឹងច្បាស់អំពីលក្ខណៈពិសេសតាមកំណែ 14 ដល់ 17។",
    ],
    whenToUse: [
      "Consult when indexing semi-structured JSONB telemetry, implementing idempotent webhook upserts, adopting MERGE on PG 15+, or upgrading legacy SERIAL primary keys.",
      "ពិនិត្យពេលបង្កើតសន្ទស្សន៍លើ JSONB សរសេរ webhook upsert ប្រើ MERGE លើ PG 15+ ឬប្ដូរសោចម្បងពី SERIAL ទៅ IDENTITY។",
    ],
    step: [
      "Filter by JSONB, ON CONFLICT, MERGE, or IDENTITY inside search and toggle locale between auto, en, and kh to verify PostgreSQL version support and idioms.",
      "ត្រងពាក្យ JSONB, ON CONFLICT, MERGE ឬ IDENTITY ក្នុង search រួចប្ដូរ locale រវាង auto, en និង kh ដើម្បីផ្ទៀងផ្ទាត់កំណែ PostgreSQL ដែលគាំទ្រ។",
    ],
    useCase: [
      "An event-ingestion service stores webhook payloads in JSONB indexed with jsonb_path_ops GIN and deduplicates retries atomically via INSERT ... ON CONFLICT (event_id) DO NOTHING.",
      "សេវាទទួល webhook រក្សា payload ក្នុង JSONB ភ្ជាប់សន្ទស្សន៍ GIN jsonb_path_ops និងការពារការបញ្ចូលស្ទួនដោយ ON CONFLICT (event_id) DO NOTHING។",
    ],
    bestPractice: [
      "Prefer BIGINT GENERATED ALWAYS AS IDENTITY over BIGSERIAL for standard permissions and clean pg_dump restores, and choose jsonb_path_ops when queries primarily use @> containment.",
      "ប្រើ BIGINT GENERATED ALWAYS AS IDENTITY ជំនួស BIGSERIAL ដើម្បីងាយគ្រប់គ្រងសិទ្ធិ និងប្រើ jsonb_path_ops ពេលសំណួរភាគច្រើនប្រើ @>។",
    ],
    security: [
      "Enforce scram-sha-256 authentication with hostssl rules in pg_hba.conf, revoke CREATE on the public schema for non-owners (default in PG 15+), and isolate tenants with RLS policies.",
      "បង្ខំ scram-sha-256 និង hostssl ក្នុង pg_hba.conf ដកសិទ្ធិ CREATE លើ public schema សម្រាប់អ្នកមិនមែនម្ចាស់ និងប្រើ RLS សម្រាប់បំបែក tenant។",
    ],
    related: "postgresql-playground",
    errorProblem: [
      "A MERGE ... RETURNING statement works on PostgreSQL 17 locally but fails with a syntax error on a PostgreSQL 15 staging server.",
      "ពាក្យបញ្ជា MERGE ... RETURNING ដំណើរការលើ PostgreSQL 17 ក្នុងម៉ាស៊ីនផ្ទាល់ ប៉ុន្តែបង្ហាញកំហុសវាក្យសម្ពន្ធលើ PostgreSQL 15 ក្នុង staging។",
    ],
    errorCause: [
      "PostgreSQL 15 introduced MERGE, but RETURNING support on MERGE was only added in PostgreSQL 17.",
      "PostgreSQL 15 បានបន្ថែមពាក្យបញ្ជា MERGE ប៉ុន្តែការគាំទ្រឃ្លា RETURNING លើ MERGE ទើបតែមានក្នុង PostgreSQL 17។",
    ],
    errorFix: [
      "Use INSERT ... ON CONFLICT (...) DO UPDATE ... RETURNING * on PostgreSQL 14–16, or align staging and production to PostgreSQL 17 before adopting MERGE ... RETURNING.",
      "ប្រើ INSERT ... ON CONFLICT (...) DO UPDATE ... RETURNING * លើ PostgreSQL 14–16 ឬដំឡើងម៉ាស៊ីនទៅ PostgreSQL 17 ឱ្យដូចគ្នា។",
    ],
    verifyLabel: ["Check PostgreSQL server version and numeric version ID", "ពិនិត្យកំណែម៉ាស៊ីនមេ PostgreSQL និងលេខកំណែ"],
    verifyCommand: "psql -d app_db -c \"SELECT version(), current_setting('server_version_num');\"",
  },

  "mysql-reference": {
    nameKh: "ឯកសារយោង MySQL",
    overview: [
      "Highlights MySQL 5.7, 8.0, and 8.4 essentials: InnoDB transactional storage with utf8mb4 Unicode, modern ON DUPLICATE KEY UPDATE row aliases, and MySQL 8.0+ CTEs and window functions.",
      "រំលេចចំណុចស្នូលរបស់ MySQL 5.7, 8.0 និង 8.4 រួមមាន InnoDB និង utf8mb4 ការ upsert ដោយ row alias និងការគាំទ្រ CTE និង window functions ក្នុង MySQL 8.0+។",
    ],
    purpose: [
      "Steers developers away from deprecated MySQL 5.7 patterns—like 3-byte utf8mb3 truncation and legacy VALUES() inside ON DUPLICATE KEY UPDATE—toward clean MySQL 8.0/8.4 LTS SQL.",
      "ដឹកនាំអ្នកអភិវឌ្ឍន៍ឱ្យចាកចេញពីទម្លាប់ចាស់ក្នុង MySQL 5.7 ដូចជា utf8mb3 និង VALUES() ក្នុង ON DUPLICATE KEY UPDATE មកប្រើវាក្យសម្ពន្ធស្អាតក្នុង MySQL 8.0/8.4 LTS។",
    ],
    whenToUse: [
      "Consult when upgrading clusters from MySQL 5.7 to 8.0/8.4 LTS, fixing emoji or Khmer text encoding bugs, or writing deprecation-free upsert queries.",
      "ពិនិត្យពេលដំឡើងកំណែពី MySQL 5.7 ទៅ 8.0/8.4 LTS កែកំហុសតួអក្សរ emoji ឬខ្មែរ ឬសរសេរ upsert គ្មានការព្រមាន deprecation។",
    ],
    step: [
      "Type InnoDB, utf8mb4, or DUPLICATE into search and choose auto, en, or kh via locale to compare MySQL 5.7, 8.0, and 8.4 syntax support.",
      "វាយ InnoDB, utf8mb4 ឬ DUPLICATE ក្នុង search រួចជ្រើស auto, en ឬ kh តាមរយៈ locale ដើម្បីប្រៀបធៀបភាពឆបគ្នារវាង MySQL 5.7, 8.0 និង 8.4។",
    ],
    useCase: [
      "A Laravel backend upgrading to MySQL 8.4 LTS rewrites ON DUPLICATE KEY UPDATE price = VALUES(price) to AS new_row ON DUPLICATE KEY UPDATE price = new_row.price to eliminate deprecation warnings.",
      "កម្មវិធី Laravel ដែលដំឡើងទៅ MySQL 8.4 LTS ប្ដូរ VALUES(price) ទៅជា AS new_row ON DUPLICATE KEY UPDATE price = new_row.price ដើម្បីលុបការព្រមាន deprecation។",
    ],
    bestPractice: [
      "Declare ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci on all new tables and keep STRICT_TRANS_TABLES enabled in sql_mode so invalid dates or overflows fail loudly.",
      "កំណត់ ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 លើតារាងថ្មីទាំងអស់ និងបើក STRICT_TRANS_TABLES ក្នុង sql_mode ដើម្បីកុំឱ្យទិន្នន័យខុសត្រូវបានកាត់ចោលស្ងាត់ៗ។",
    ],
    security: [
      "Require caching_sha2_password over TLS with require_secure_transport=ON, disable local_infile unless explicitly needed, and remove anonymous accounts before exposing MySQL on private subnets.",
      "ប្រើ caching_sha2_password លើ TLS ជាមួយ require_secure_transport=ON បិទ local_infile ហើយលុបគណនីអនាមិកចេញមុនដាក់ប្រើក្នុងផលិតកម្ម។",
    ],
    related: "mysql-playground",
    errorProblem: [
      "MySQL 8.0.20+ emits warning 1287 stating that VALUES function in ON DUPLICATE KEY UPDATE is deprecated, or rejects 4-byte emoji characters with Incorrect string value.",
      "MySQL 8.0.20+ បង្ហាញការព្រមាន 1287 ថា VALUES() ក្នុង ON DUPLICATE KEY UPDATE ជិតឈប់ប្រើ ឬបដិសេធតួអក្សរ emoji 4-byte ដោយកំហុស Incorrect string value។",
    ],
    errorCause: [
      "Legacy VALUES(col) syntax was deprecated in 8.0.20 in favor of row aliases, and MySQL's historical utf8 alias maps to 3-byte utf8mb3 rather than full 4-byte UTF-8.",
      "វាក្យសម្ពន្ធ VALUES(col) ត្រូវបានប្រកាសឈប់ប្រើចាប់ពី 8.0.20 ហើយឈ្មោះ utf8 ចាស់របស់ MySQL ជា utf8mb3 3-byte មិនមែន UTF-8 ពេញ 4-byte ទេ។",
    ],
    errorFix: [
      "Use INSERT INTO t (...) VALUES (...) AS incoming ON DUPLICATE KEY UPDATE col = incoming.col and migrate table/connection charsets to utf8mb4.",
      "ប្រើ row alias (AS incoming) ក្នុង ON DUPLICATE KEY UPDATE ហើយបម្លែង charset តារាង និងការតភ្ជាប់ទៅជា utf8mb4។",
    ],
    verifyLabel: [
      "Check MySQL server version, default storage engine, charset, and sql_mode",
      "ពិនិត្យកំណែ MySQL ម៉ាស៊ីនផ្ទុកលំនាំដើម charset និង sql_mode",
    ],
    verifyCommand: 'mysql -u root -e "SELECT VERSION(), @@default_storage_engine, @@character_set_server, @@sql_mode;"',
  },

  "oracle-database-reference": {
    nameKh: "ឯកសារយោងមូលដ្ឋានទិន្នន័យ Oracle",
    overview: [
      "Covers Oracle 12c, 19c, and 23ai dialect essentials: VARCHAR2/NUMBER/SYSTIMESTAMP types, GENERATED AS IDENTITY, FETCH FIRST n ROWS ONLY pagination, and Oracle 23ai native BOOLEAN and IF NOT EXISTS.",
      "គ្របដណ្ដប់លក្ខណៈស្នូលរបស់ Oracle 12c, 19c និង 23ai រួមមាន VARCHAR2/NUMBER/SYSTIMESTAMP ជួរឈរ IDENTITY ការកំណត់ជួរដេក FETCH FIRST និងលក្ខណៈថ្មី BOOLEAN និង IF NOT EXISTS ក្នុង Oracle 23ai។",
    ],
    purpose: [
      "Distinguishes long-term Oracle 19c conventions from modern Oracle 23ai shortcuts so enterprise teams avoid deploying 23ai-only DDL onto 19c production databases.",
      "បែងចែកភាពខុសគ្នារវាង Oracle 19c និងលក្ខណៈទំនើបរបស់ Oracle 23ai ដើម្បីការពារការដាក់ DDL ផ្ដាច់មុខ 23ai ទៅលើមូលដ្ឋានទិន្នន័យ 19c ក្នុងផលិតកម្ម។",
    ],
    whenToUse: [
      "Consult when replacing legacy ROWNUM subqueries with FETCH FIRST, evaluating Oracle 23ai upgrades, or mapping Oracle schemas to and from PostgreSQL.",
      "ពិនិត្យពេលជំនួស subquery ROWNUM ចាស់ដោយ FETCH FIRST វាយតម្លៃការដំឡើងទៅ Oracle 23ai ឬផ្គូផ្គង schema រវាង Oracle និង PostgreSQL។",
    ],
    step: [
      "Enter VARCHAR2, FETCH FIRST, or 23ai into search and switch locale among auto, en, and kh to compare Oracle 12c, 19c, and 23ai compatibility.",
      "បញ្ចូល VARCHAR2, FETCH FIRST ឬ 23ai ក្នុង search រួចប្ដូរ locale រវាង auto, en និង kh ដើម្បីប្រៀបធៀបភាពឆបគ្នារវាង Oracle 12c, 19c និង 23ai។",
    ],
    useCase: [
      "A banking team running Oracle 19c modernizes paged reports from nested WHERE ROWNUM <= 20 wrappers to ORDER BY id FETCH FIRST 20 ROWS ONLY while flagging BOOLEAN columns for their upcoming 23ai upgrade.",
      "ក្រុមធនាគារលើ Oracle 19c កែលម្អសំណួរពី ROWNUM ទៅ ORDER BY id FETCH FIRST 20 ROWS ONLY និងកត់សម្គាល់ជួរឈរ BOOLEAN សម្រាប់ការដំឡើងទៅ 23ai។",
    ],
    bestPractice: [
      "Remember Oracle treats empty strings ('') as NULL in VARCHAR2 columns, and prefer GENERATED BY DEFAULT ON NULL AS IDENTITY over manual sequence-plus-trigger pairs.",
      "ចងចាំថា Oracle ចាត់ទុកខ្សែអក្សរទទេ ('') ជា NULL ក្នុង VARCHAR2 ហើយប្រើ GENERATED BY DEFAULT ON NULL AS IDENTITY ជំនួស sequence បូក trigger ដោយដៃ។",
    ],
    security: [
      "Isolate applications inside dedicated Pluggable Databases (PDBs), authenticate with TLS wallets, grant only object-level privileges instead of DBA/RESOURCE roles, and enable Unified Auditing.",
      "បំបែកកម្មវិធីក្នុង Pluggable Database (PDB) ផ្ទាល់ខ្លួន ប្រើ TLS wallet ផ្ដល់សិទ្ធិតែតាមតារាងជំនួស DBA/RESOURCE និងបើក Unified Auditing។",
    ],
    related: "oracle-to-postgresql",
    errorProblem: [
      "CREATE TABLE IF NOT EXISTS or native BOOLEAN column definitions fail with ORA-00922 or ORA-00902 when deployed to an Oracle 19c instance.",
      "CREATE TABLE IF NOT EXISTS ឬជួរឈរ BOOLEAN បង្ហាញកំហុស ORA-00922 ឬ ORA-00902 ពេលដំណើរការលើ Oracle 19c។",
    ],
    errorCause: [
      "Native BOOLEAN table columns, DDL IF [NOT] EXISTS guards, and table-less SELECT statements were introduced in Oracle Database 23ai and do not exist in 19c.",
      "ប្រភេទ BOOLEAN ផ្ទាល់ IF [NOT] EXISTS ក្នុង DDL និង SELECT គ្មាន FROM DUAL ទើបតែត្រូវបានបន្ថែមក្នុង Oracle 23ai មិនមានក្នុង 19c ទេ។",
    ],
    errorFix: [
      "On Oracle 19c, represent booleans as NUMBER(1) CHECK (active IN (0, 1)) and guard idempotent DDL in PL/SQL exception blocks checking ORA-00955.",
      "លើ Oracle 19c ប្រើ NUMBER(1) CHECK (active IN (0, 1)) សម្រាប់ boolean និងប្រើប្លុក PL/SQL ចាប់កំហុស ORA-00955 សម្រាប់ DDL ដដែលៗ។",
    ],
    verifyLabel: ["Verify Oracle Database release banner via sqlplus", "ផ្ទៀងផ្ទាត់កំណែមូលដ្ឋានទិន្នន័យ Oracle តាមរយៈ sqlplus"],
    verifyCommand: 'sqlplus -s app_user@//localhost:1521/FREEPDB1 <<< "SELECT banner_full FROM v\\$version FETCH FIRST 1 ROWS ONLY;"',
  },

  "sql-server-reference": {
    nameKh: "ឯកសារយោង SQL Server",
    overview: [
      "Details T-SQL syntax for SQL Server 2016–2022: bracketed [identifiers], Unicode NVARCHAR with N'...' literals, TOP and OFFSET/FETCH pagination, OUTPUT INSERTED.*, CROSS APPLY, and STRING_AGG.",
      "ពន្យល់វាក្យសម្ពន្ធ T-SQL សម្រាប់ SQL Server 2016–2022 រួមមាន [identifiers] អក្សរ Unicode NVARCHAR/N'...' ការបែងចែកទំព័រ OFFSET/FETCH, OUTPUT INSERTED.*, CROSS APPLY និង STRING_AGG។",
    ],
    purpose: [
      "Prevents T-SQL pitfalls like missing N'...' prefixes corrupting Khmer Unicode literals, forgetting ORDER BY before OFFSET/FETCH, or calling STRING_AGG on SQL Server 2016.",
      "ការពារកំហុស T-SQL ដូចជាភ្លេច N'...' ធ្វើឱ្យខូចអក្សរខ្មែរ ភ្លេច ORDER BY មុន OFFSET/FETCH ឬហៅ STRING_AGG លើ SQL Server 2016។",
    ],
    whenToUse: [
      "Consult when authoring T-SQL stored queries, returning inserted identity keys with OUTPUT INSERTED.id, or translating PostgreSQL LATERAL joins to CROSS/OUTER APPLY.",
      "ពិនិត្យពេលសរសេរ T-SQL ទាញយក ID ថ្មីដោយ OUTPUT INSERTED.id ឬបម្លែង LATERAL JOIN របស់ PostgreSQL ទៅជា CROSS/OUTER APPLY។",
    ],
    step: [
      "Query NVARCHAR, OUTPUT, or CROSS APPLY in the search field and set locale to auto, en, or kh to review T-SQL examples and release minimums.",
      "ស្វែងរក NVARCHAR, OUTPUT ឬ CROSS APPLY ក្នុងប្រអប់ search រួចកំណត់ locale ជា auto, en ឬ kh ដើម្បីពិនិត្យគំរូ T-SQL និងកំណែអប្បបរមា។",
    ],
    useCase: [
      "A .NET ERP service stores Khmer customer addresses in NVARCHAR(250) with N'ភ្នំពេញ' parameters and uses OUTPUT INSERTED.id to retrieve generated invoice keys in one round-trip.",
      "ប្រព័ន្ធ ERP លើ .NET រក្សាអាសយដ្ឋានខ្មែរក្នុង NVARCHAR(250) ជាមួយ N'...' និងប្រើ OUTPUT INSERTED.id ដើម្បីទទួលលេខវិក្កយបត្រថ្មីភ្លាមៗ។",
    ],
    bestPractice: [
      "Always pair OFFSET ... FETCH NEXT with a deterministic ORDER BY clause, prefix Unicode string literals with N'...', and use DATETIMEOFFSET instead of legacy DATETIME.",
      "ភ្ជាប់ OFFSET ... FETCH NEXT ជាមួយ ORDER BY មានលំដាប់ថេរជានិច្ច ដាក់ N'...' មុខអក្សរ Unicode និងប្រើ DATETIMEOFFSET ជំនួស DATETIME ចាស់។",
    ],
    security: [
      "Execute dynamic T-SQL strictly through sp_executesql with typed parameters (never concatenated EXEC(@sql)), disable xp_cmdshell, and enforce encrypted TDS connections with Transparent Data Encryption.",
      "ដំណើរការ T-SQL ថាមវន្តតាម sp_executesql ដែលមានប៉ារ៉ាម៉ែត្រច្បាស់ (កុំភ្ជាប់អត្ថបទក្នុង EXEC) បិទ xp_cmdshell និងបើកការតភ្ជាប់ TDS អ៊ិនគ្រីប។",
    ],
    related: "sql-server-to-postgresql",
    errorProblem: [
      "Khmer text inserted into an NVARCHAR column turns into question marks (????) in SQL Server.",
      "អក្សរខ្មែរដែលបញ្ចូលទៅជួរឈរ NVARCHAR ក្លាយជាសញ្ញាសួរ (????) ក្នុង SQL Server។",
    ],
    errorCause: [
      "Omitting the N prefix on a T-SQL string literal ('ភ្នំពេញ') causes SQL Server to parse it using the database's single-byte non-Unicode code page before assignment.",
      "ការភ្លេចដាក់អក្សរ N មុខខ្សែអក្សរ T-SQL ធ្វើឱ្យ SQL Server បម្លែងវាតាម code page ធម្មតាមិនមែន Unicode មុននឹងរក្សាទុក។",
    ],
    errorFix: [
      "Prefix every Unicode literal with N'...' in ad-hoc scripts and bind SqlDbType.NVarChar parameters in application drivers.",
      "ដាក់ N'...' មុខរាល់ខ្សែអក្សរ Unicode ក្នុងស្គ្រីប និងប្រើប្រភេទប៉ារ៉ាម៉ែត្រ SqlDbType.NVarChar ក្នុងកម្មវិធី។",
    ],
    verifyLabel: [
      "Check SQL Server edition version and server collation with sqlcmd",
      "ពិនិត្យកំណែ SQL Server និង server collation តាមរយៈ sqlcmd",
    ],
    verifyCommand:
      "sqlcmd -S localhost -U sa -C -Q \"SELECT @@VERSION AS server_version, SERVERPROPERTY('Collation') AS server_collation;\"",
  },

  "sqlite-reference": {
    nameKh: "ឯកសារយោង SQLite",
    overview: [
      "Covers embedded SQLite 3.x essentials: dynamic type affinity versus STRICT tables (3.37+), WAL concurrency mode with PRAGMA foreign_keys, and native ON CONFLICT / RETURNING clauses (3.35+).",
      "គ្របដណ្ដប់ចំណុចស្នូលរបស់ SQLite 3.x រួមមាន type affinity ធៀបនឹងតារាង STRICT (3.37+) របៀប WAL និង PRAGMA foreign_keys ព្រមទាំង ON CONFLICT / RETURNING (3.35+)។",
    ],
    purpose: [
      "Helps developers harden embedded and single-node SQLite deployments against SQLITE_BUSY lock errors, dynamic-typing surprises, and unforced foreign keys.",
      "ជួយអ្នកអភិវឌ្ឍន៍ពង្រឹង SQLite ក្នុងកម្មវិធី embedded និងម៉ាស៊ីនមេទោល ដើម្បីជៀសវាងកំហុស SQLITE_BUSY ភាពបត់បែនប្រភេទខុស និង foreign key ដែលមិនបានបើក។",
    ],
    whenToUse: [
      "Consult when configuring SQLite for desktop apps, edge web services, mobile local caches, or fast in-memory CI integration tests.",
      "ពិនិត្យពេលកំណត់រចនាសម្ព័ន្ធ SQLite សម្រាប់កម្មវិធី desktop សេវា edge ទូរស័ព្ទ ឬការធ្វើតេស្ត CI ក្នុងអង្គចងចាំ។",
    ],
    step: [
      "Search for STRICT, WAL, or RETURNING in the search box and adjust locale to auto, en, or kh to review PRAGMA flags and minimum SQLite 3.x versions.",
      "វាយ STRICT, WAL ឬ RETURNING ក្នុងប្រអប់ search រួចកំណត់ locale ជា auto, en ឬ kh ដើម្បីពិនិត្យ PRAGMA និងកំណែ SQLite 3.x អប្បបរមា។",
    ],
    useCase: [
      "A single-node web app enables PRAGMA journal_mode = WAL, PRAGMA synchronous = NORMAL, PRAGMA busy_timeout = 5000, and STRICT tables so concurrent readers never stall during background writes.",
      "កម្មវិធីវេបម៉ាស៊ីនទោលបើក WAL, synchronous = NORMAL, busy_timeout = 5000 និងតារាង STRICT ដើម្បីឱ្យការអានព្រមគ្នាមិនជាប់គាំងពេលមានការសរសេរ។",
    ],
    bestPractice: [
      "Declare STRICT on new SQLite 3.37+ tables whenever strong column typing matters, set PRAGMA busy_timeout = 5000, and run PRAGMA foreign_keys = ON on every connection open.",
      "ប្រើ STRICT លើតារាងថ្មីក្នុង SQLite 3.37+ ពេលត្រូវការប្រភេទជួរឈរតឹងរ៉ឹង កំណត់ busy_timeout = 5000 និងបើក foreign_keys = ON រាល់ការតភ្ជាប់។",
    ],
    security: [
      "Restrict OS filesystem permissions on .db, -wal, and -shm files, disable loadable extensions (sqlite3_enable_load_extension off), and use SQLCipher when storing sensitive data on end-user devices.",
      "រឹតបន្តឹងសិទ្ធិឯកសារប្រព័ន្ធលើ .db, -wal និង -shm បិទ loadable extensions និងប្រើ SQLCipher ពេលរក្សាទិន្នន័យរសើបលើឧបករណ៍អ្នកប្រើ។",
    ],
    related: "sqlite-playground",
    errorProblem: [
      "Web requests intermittently fail with SQLITE_BUSY: database is locked when a write overlaps with concurrent readers.",
      "សំណើវេបបរាជ័យម្ដងម្កាលដោយកំហុស SQLITE_BUSY: database is locked ពេលការសរសេរជាន់គ្នានឹងការអានព្រមគ្នា។",
    ],
    errorCause: [
      "Default rollback-journal mode blocks readers during commits, and a zero busy_timeout causes SQLite to fail immediately instead of waiting milliseconds for a writer to finish.",
      "របៀប rollback-journal លំនាំដើមរាំងស្ទះការអានពេល commit ហើយ busy_timeout ស្មើសូន្យធ្វើឱ្យ SQLite បង្ហាញកំហុសភ្លាមៗដោយមិនរង់ចាំ។",
    ],
    errorFix: [
      "Switch the database file to PRAGMA journal_mode = WAL; once, set PRAGMA busy_timeout = 5000; per connection, and begin write transactions with BEGIN IMMEDIATE.",
      "ប្ដូរទៅ PRAGMA journal_mode = WAL; កំណត់ PRAGMA busy_timeout = 5000; រាល់ការតភ្ជាប់ និងចាប់ផ្ដើមប្រតិបត្តិការសរសេរដោយ BEGIN IMMEDIATE។",
    ],
    verifyLabel: [
      "Inspect SQLite runtime version, journal mode, and foreign-key pragma",
      "ពិនិត្យកំណែ SQLite របៀប journal និងការកំណត់ foreign_keys",
    ],
    verifyCommand: 'sqlite3 app.db "SELECT sqlite_version(); PRAGMA journal_mode; PRAGMA foreign_keys;"',
  },

  "mariadb-reference": {
    nameKh: "ឯកសារយោង MariaDB",
    overview: [
      "Highlights MariaDB 10.5–11.4 capabilities beyond MySQL: native INSERT/DELETE ... RETURNING clauses, compact 16-byte UUID column types (10.7+), and standard CREATE SEQUENCE generators.",
      "រំលេចសមត្ថភាពរបស់ MariaDB 10.5–11.4 ដែលលើស MySQL រួមមាន INSERT/DELETE ... RETURNING ប្រភេទទិន្នន័យ UUID 16-byte (10.7+) និង CREATE SEQUENCE។",
    ],
    purpose: [
      "Clarifies where MariaDB diverges from MySQL 8.0/8.4—such as JSON being a LONGTEXT alias, native RETURNING support, and sequence objects—so cross-engine scripts do not break silently.",
      "បញ្ជាក់ចំណុចដែល MariaDB ខុសពី MySQL 8.0/8.4 ដូចជា JSON ជា LONGTEXT ការគាំទ្រ RETURNING និង SEQUENCE ដើម្បីកុំឱ្យស្គ្រីបឆ្លងម៉ាស៊ីនបរាជ័យ។",
    ],
    whenToUse: [
      "Consult when leveraging MariaDB-native UUID/RETURNING features, evaluating MariaDB 11.4 LTS, or auditing MySQL compatibility assumptions during cloud migrations.",
      "ពិនិត្យពេលប្រើ UUID ឬ RETURNING របស់ MariaDB វាយតម្លៃ MariaDB 11.4 LTS ឬផ្ទៀងផ្ទាត់ភាពឆបគ្នាជាមួយ MySQL ពេលផ្លាស់ប្ដូរប្រព័ន្ធ។",
    ],
    step: [
      "Enter RETURNING, UUID, or Sequences into search and toggle locale between auto, en, and kh to check exact MariaDB 10.5–11.4 release availability.",
      "វាយ RETURNING, UUID ឬ Sequences ក្នុង search រួចប្ដូរ locale រវាង auto, en និង kh ដើម្បីពិនិត្យកំណែ MariaDB 10.5–11.4 ដែលគាំទ្រ។",
    ],
    useCase: [
      "An inventory microservice on MariaDB 10.11 stores primary keys in the native 16-byte UUID type and returns generated IDs directly via INSERT INTO docs ... RETURNING id.",
      "សេវាគ្រប់គ្រងស្តុកលើ MariaDB 10.11 រក្សាសោចម្បងជាប្រភេទ UUID 16-byte ផ្ទាល់ និងទទួល ID ថ្មីភ្លាមតាម INSERT INTO docs ... RETURNING id។",
    ],
    bestPractice: [
      "Test MariaDB and MySQL separately in CI because diverging features—like MariaDB UUID/RETURNING versus MySQL 8.0 binary JSON and row aliases—are no longer drop-in interchangeable.",
      "ធ្វើតេស្ត MariaDB និង MySQL ដាច់ដោយឡែកក្នុង CI ព្រោះលក្ខណៈពិសេសដូចជា UUID/RETURNING របស់ MariaDB និង binary JSON របស់ MySQL លែងដូចគ្នាទាំងស្រុងទៀតហើយ។",
    ],
    security: [
      "Enable unix_socket for local root maintenance, require TLS with ed25519 or strong password plugins for remote clients, and enforce strict SQL modes with least-privilege database grants.",
      "ប្រើ unix_socket សម្រាប់ root ក្នុងម៉ាស៊ីន បង្ខំ TLS ជាមួយ ed25519 សម្រាប់ការតភ្ជាប់ពីចម្ងាយ និងកំណត់សិទ្ធិអប្បបរមាឱ្យគណនីកម្មវិធី។",
    ],
    related: "database-dialect-comparison",
    errorProblem: [
      "A migration script written for MySQL 8.0.20+ using INSERT ... VALUES (...) AS new_row ON DUPLICATE KEY UPDATE fails with a syntax error on MariaDB 10.11.",
      "ស្គ្រីប migration សម្រាប់ MySQL 8.0.20+ ដែលប្រើ AS new_row ក្នុង ON DUPLICATE KEY UPDATE បង្ហាញកំហុសវាក្យសម្ពន្ធលើ MariaDB 10.11។",
    ],
    errorCause: [
      "MariaDB did not adopt MySQL 8.0's row-alias syntax for ON DUPLICATE KEY UPDATE and continues to use VALUES(col) or VALUE(col) instead.",
      "MariaDB មិនបានប្រើវាក្យសម្ពន្ធ row alias របស់ MySQL 8.0 ទេ ដោយនៅតែប្រើ VALUES(col) ឬ VALUE(col) ក្នុង ON DUPLICATE KEY UPDATE។",
    ],
    errorFix: [
      "Use VALUE(price) on MariaDB 10.3+ (or VALUES(price)) and keep MariaDB migrations tagged distinctly from MySQL 8.4 scripts.",
      "ប្រើ VALUE(price) ឬ VALUES(price) លើ MariaDB ហើយបំបែកស្គ្រីប migration របស់ MariaDB ឱ្យដាច់ពី MySQL 8.4។",
    ],
    verifyLabel: [
      "Inspect MariaDB server version, buffer pool size, and database charset",
      "ពិនិត្យកំណែ MariaDB ទំហំ buffer pool និង charset មូលដ្ឋានទិន្នន័យ",
    ],
    verifyCommand: 'mariadb -u root -e "SELECT VERSION(), @@innodb_buffer_pool_size, @@character_set_database;"',
  },

  "sql-security-best-practices": {
    nameKh: "ការអនុវត្តល្អបំផុតសម្រាប់សុវត្ថិភាព SQL",
    overview: [
      "Consolidates defense-in-depth SQL hardening: strict bind parameterization, separated migration versus runtime least-privilege roles, verify-full TLS with SCRAM auth, and destructive-write guardrails.",
      "ប្រមូលផ្ដុំគោលការណ៍ការពារសុវត្ថិភាព SQL ច្រើនស្រទាប់ រួមមាន bind parameters ការបំបែកសិទ្ធិ migration និងកម្មវិធី TLS verify-full ជាមួយ SCRAM និងវិធានការការពារការលុបទិន្នន័យ។",
    ],
    purpose: [
      "Translates OWASP database security standards into concrete SQL and configuration patterns that neutralize injection attacks, credential sniffing, lateral privilege abuse, and accidental production wipes.",
      "បម្លែងស្តង់ដារសុវត្ថិភាពមូលដ្ឋានទិន្នន័យ OWASP ទៅជាគំរូ SQL និងការកំណត់ជាក់ស្ដែង ដើម្បីទប់ស្កាត់ SQL injection ការលួចពាក្យសម្ងាត់ និងការលុបទិន្នន័យខុស។",
    ],
    whenToUse: [
      "Review during security architecture sign-offs, pre-launch production hardening checklists, SOC 2 / ISO 27001 audits, or incident-response remediation.",
      "ត្រួតពិនិត្យពេលវាយតម្លៃស្ថាបត្យកម្មសុវត្ថិភាព មុនដាក់ប្រព័ន្ធដំណើរការ ពេលធ្វើសវនកម្ម SOC 2 / ISO 27001 ឬក្រោយឧប្បត្តិហេតុសុវត្ថិភាព។",
    ],
    step: [
      "Filter by Parameterized, Least-Privilege, TLS, or Guardrails in search and choose auto, en, or kh via locale to inspect concrete code and pg_hba/grant patterns.",
      "ត្រងពាក្យ Parameterized, Least-Privilege, TLS ឬ Guardrails ក្នុង search រួចជ្រើស auto, en ឬ kh តាមរយៈ locale ដើម្បីមើលគំរូកូដ និងសិទ្ធិជាក់ស្ដែង។",
    ],
    useCase: [
      "Before launching a fintech API, the platform engineer replaces the shared postgres superuser connection with a CRUD-only app_service role, forces sslmode=verify-full, and audits every query for $1 placeholders.",
      "មុនដាក់ដំណើរការ API ហិរញ្ញវត្ថុ វិស្វករជំនួសគណនី superuser ដោយ role app_service ដែលមានតែសិទ្ធិ CRUD បង្ខំ sslmode=verify-full និងផ្ទៀងផ្ទាត់រាល់សំណួរប្រើ $1។",
    ],
    bestPractice: [
      "Allowlist dynamic ORDER BY columns or table names via static code maps because bind parameters only cover literal values—never interpolate untrusted identifiers into SQL strings.",
      "ប្រើបញ្ជី allowlist ថេរសម្រាប់ឈ្មោះជួរឈរ ORDER BY ឬតារាងថាមវន្ត ព្រោះ bind parameters ការពារតែតម្លៃ literal មិនមែនឈ្មោះសម្គាល់ទេ។",
    ],
    security: [
      "Rotate database credentials automatically via a secrets manager, enable pgaudit or server audit logs on DDL and privilege changes, and wrap manual production DML in transactions with a SELECT preview first.",
      "ផ្លាស់ប្ដូរពាក្យសម្ងាត់មូលដ្ឋានទិន្នន័យស្វ័យប្រវត្តិតាម secrets manager បើក audit logs លើ DDL និងសិទ្ធិ ហើយតែងតែពិនិត្យដោយ SELECT មុនលុប ឬកែប្រែក្នុងផលិតកម្ម។",
    ],
    related: "sql-database-security-checklist",
    errorProblem: [
      "A penetration test achieves full data exfiltration through a dynamic sort parameter (?sort=created_at) even though all WHERE values use bind placeholders.",
      "ការធ្វើតេស្តជ្រៀតចូលអាចលួចទិន្នន័យទាំងអស់តាមប៉ារ៉ាម៉ែត្រតម្រៀប (?sort=created_at) ទោះបីរាល់តម្លៃ WHERE ប្រើ bind parameters ក៏ដោយ។",
    ],
    errorCause: [
      "SQL drivers cannot parameterize identifiers or sort directions, so interpolating req.query.sort directly into ORDER BY opened a boolean/time-based SQL injection vector.",
      "Driver SQL មិនអាចប្រើ bind parameter សម្រាប់ឈ្មោះជួរឈរ ឬទិសដៅតម្រៀបបានទេ ដូច្នេះការដាក់ req.query.sort ផ្ទាល់ក្នុង ORDER BY បើកចន្លោះ SQL injection។",
    ],
    errorFix: [
      "Map user sort keys through a strict server-side dictionary (e.g., { newest: 'created_at DESC', price: 'total_amount ASC' }) and reject any unrecognized key with HTTP 400.",
      "ផ្គូផ្គងពាក្យតម្រៀបតាមតារាង allowlist ថេរនៅម៉ាស៊ីនមេ (ដូចជា newest -> created_at DESC) ហើយបដិសេធតម្លៃក្រៅបញ្ជីដោយ HTTP 400។",
    ],
    verifyLabel: [
      "Audit login roles for superuser or RLS-bypass privileges in PostgreSQL",
      "ត្រួតពិនិត្យគណនីចូលប្រើដែលមានសិទ្ធិ superuser ឬរំលង RLS ក្នុង PostgreSQL",
    ],
    verifyCommand: 'psql -d app_db -c "SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolcanlogin = TRUE ORDER BY rolname;"',
  },

  "database-administration-reference": {
    nameKh: "ឯកសារយោងការគ្រប់គ្រងមូលដ្ឋានទិន្នន័យ DBA",
    overview: [
      "Covers day-two DBA operations: logical pg_dump/mysqldump exports versus physical PITR base backups, autovacuum and ANALYZE planner statistics, and PgBouncer/HikariCP connection pooling.",
      "គ្របដណ្ដប់ប្រតិបត្តិការថែទាំ DBA ប្រចាំថ្ងៃ រួមមានការបម្រុងទុកឡូជីខល pg_dump ធៀបនឹង physical PITR ការថែទាំ autovacuum/ANALYZE និង connection pooling ដូចជា PgBouncer/HikariCP។",
    ],
    purpose: [
      "Provides reliable operational baselines for Recovery Point Objective (RPO) planning, MVCC dead-tuple bloat control, and backend connection capping before incidents hit.",
      "ផ្ដល់គោលការណ៍ប្រតិបត្តិការដែលអាចទុកចិត្តបានសម្រាប់ផែនការសង្គ្រោះ RPO ការគ្រប់គ្រង bloat របស់ MVCC និងការកំណត់ចំនួនការតភ្ជាប់មុនពេលមានបញ្ហា។",
    ],
    whenToUse: [
      "Consult when designing disaster-recovery runbooks, tuning autovacuum scale factors on high-churn tables, or sizing PgBouncer transaction pools for serverless workloads.",
      "ពិនិត្យពេលរៀបចំឯកសារសង្គ្រោះគ្រោះមហន្តរាយ លៃតម្រូវ autovacuum លើតារាងដែលកែប្រែញឹកញាប់ ឬគណនាទំហំ pool របស់ PgBouncer សម្រាប់ serverless។",
    ],
    step: [
      "Search for Backups, Autovacuum, or Connection Pooling inside search and pick auto, en, or kh via locale to review concrete CLI commands and sizing rules.",
      "ស្វែងរក Backups, Autovacuum ឬ Connection Pooling ក្នុង search រួចជ្រើស auto, en ឬ kh តាមរយៈ locale ដើម្បីពិនិត្យពាក្យបញ្ជា CLI និងរូបមន្តគណនាទំហំ។",
    ],
    useCase: [
      "An SRE team pairs nightly pg_basebackup plus continuous WAL archiving for 1-minute PITR, places PgBouncer in transaction pool mode in front of 200 microservices, and lowers autovacuum_vacuum_scale_factor on hot ledger tables.",
      "ក្រុម SRE ផ្គូផ្គង pg_basebackup ប្រចាំយប់ជាមួយ WAL archiving សម្រាប់ PITR 1 នាទី ដាក់ PgBouncer មុខ 200 microservices និងកែសម្រួល autovacuum លើតារាងសកម្ម។",
    ],
    bestPractice: [
      "Automate periodic restore drills into an isolated staging cluster—an untested backup is not a backup—and size pool_size close to (2 * CPU cores + disk spindles) rather than thousands of idle backends.",
      "ធ្វើតេស្តសង្គ្រោះទិន្នន័យពី backup ជាប្រចាំក្នុង staging ដាច់ដោយឡែក ហើយកំណត់ pool_size ក្បែរ (2 * cores + spindles) ជំនួសការបើកការតភ្ជាប់រាប់ពាន់។",
    ],
    security: [
      "Encrypt logical dumps and physical WAL archives at rest with KMS-managed keys, store off-site copies in immutable object-lock buckets, and restrict restore credentials from application runtimes.",
      "អ៊ិនគ្រីបឯកសារ dump និង WAL archives ដោយសោ KMS រក្សាច្បាប់ចម្លងក្រៅទីតាំងក្នុង bucket ដែលមិនអាចលុបបាន និងបំបែកសិទ្ធិសង្គ្រោះពីកម្មវិធីធម្មតា។",
    ],
    related: "database-backup-command-generator",
    errorProblem: [
      "PostgreSQL latency degrades steadily over weeks and disk usage doubles even though live row counts stay flat.",
      "ល្បឿន PostgreSQL ធ្លាក់ចុះជាបន្តបន្ទាប់ក្នុងរយៈពេលប៉ុន្មានសប្ដាហ៍ ហើយទំហំថាសកើនទ្វេដង ទោះបីចំនួនជួរដេកពិតនៅដដែលក៏ដោយ។",
    ],
    errorCause: [
      "Default 20% autovacuum_vacuum_scale_factor delays cleanup on huge frequently updated tables, or long idle transactions pin xmin horizons and prevent dead-tuple reclamation.",
      "លំនាំដើម autovacuum_vacuum_scale_factor 20% ពន្យារពេលសម្អាតលើតារាងធំដែលកែប្រែញឹក ឬប្រតិបត្តិការគាំងយូររារាំងការសម្អាត dead tuples។",
    ],
    errorFix: [
      "Lower table-level autovacuum_vacuum_scale_factor (e.g., 0.02), terminate stalled idle-in-transaction sessions, and run VACUUM (VERBOSE, ANALYZE) or pg_repack to reclaim bloat online.",
      "បន្ថយ autovacuum_vacuum_scale_factor តាមតារាង (ដូចជា 0.02) បញ្ចប់ session គាំងយូរ ហើយដំណើរការ VACUUM (VERBOSE, ANALYZE) ឬ pg_repack ដើម្បីទាមទារទំហំវិញ។",
    ],
    verifyLabel: [
      "Check live/dead tuples and last autovacuum/autoanalyze timestamps in PostgreSQL",
      "ពិនិត្យចំនួនជួរដេករស់/ងាប់ និងពេល autovacuum/autoanalyze ចុងក្រោយក្នុង PostgreSQL",
    ],
    verifyCommand:
      'psql -d app_db -c "SELECT relname, n_live_tup, n_dead_tup, last_autovacuum, last_autoanalyze FROM pg_stat_user_tables ORDER BY n_dead_tup DESC LIMIT 10;"',
  },
};
