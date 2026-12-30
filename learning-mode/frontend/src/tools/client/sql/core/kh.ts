/* Khmer mode for the SQL tools: prose values of reports (messages, advice, notes, severities, compatibility notes) are Khmer.
   Applied once for every tool in index.ts; SQL, identifiers, JSON keys, algorithm and engine names stay as they are, and English output is returned untouched. */
import { FileOut, TextOut, type EngineResult } from "../../shared/report";

export const khActive = (): boolean => typeof document !== "undefined" && /^(km|kh)/i.test(document.documentElement.lang);

const EXACT: Record<string, string> = {
  // severities and analysis modes
  error: "កំហុស",
  warning: "ការព្រមាន",
  info: "ព័ត៌មាន",
  high: "ខ្ពស់",
  medium: "មធ្យម",
  "STATIC ANALYSIS": "ការវិភាគឋិតិវន្ត",
  "STATIC CONFIG ANALYSIS": "ការវិភាគឋិតិវន្តនៃការកំណត់",
  "STATIC LOG PATTERN ANALYSIS": "ការវិភាគឋិតិវន្តនៃគំរូកំណត់ហេតុ",
  "STATIC SECURITY ANALYSIS": "ការវិភាគសុវត្ថិភាពឋិតិវន្ត",
  "HEURISTIC TAINT/PATTERN ANALYSIS": "ការវិភាគតាមហ្វឺរីស្ទិកនៃទិន្នន័យមិនទុកចិត្ត និងគំរូ",
  // security areas, roles, contexts
  "Authentication & Transport": "ការផ្ទៀងផ្ទាត់ និងការបញ្ជូន",
  "Authorization & Least Privilege": "ការអនុញ្ញាត និងសិទ្ធិតិចបំផុត",
  "Operations & Backup Security": "សុវត្ថិភាពប្រតិបត្តិការ និងការបម្រុងទុក",
  "Query & Data Safety": "សុវត្ថិភាពសំណួរ និងទិន្នន័យ",
  "Resolves base tables and joins input row sets.": "កំណត់តារាងមូលដ្ឋាន និងភ្ជាប់សំណុំជួរដេកបញ្ចូល។",
  "Filters individual rows before grouping.": "ត្រងជួរដេកនីមួយៗមុនពេលដាក់ជាក្រុម។",
  "Buckets remaining rows into aggregate groups.": "ដាក់ជួរដេកដែលនៅសល់ទៅក្នុងក្រុមសរុប។",
  "Filters aggregated groups.": "ត្រងក្រុមដែលបានសរុប។",
  "Evaluates expressions and window functions.": "គណនាកន្សោម និងអនុគមន៍ window។",
  "Sorts final output rows.": "តម្រៀបជួរដេកលទ្ធផលចុងក្រោយ។",
  "Slices the requested page of rows.": "កាត់យកទំព័រជួរដេកដែលបានស្នើ។",
  "EXISTS subquery": "សំណួររង EXISTS",
  "Scalar / expression subquery": "សំណួររងដែលផ្តល់តម្លៃតែមួយ ឬប្រើក្នុងកន្សោម",
  "reads from": "អានពី",
  "RANGE (monthly or daily)": "RANGE (ប្រចាំខែ ឬប្រចាំថ្ងៃ)",
  // messages
  "Avoid SELECT *; specify explicit columns for schema stability and index-only scans.":
    "ជៀសវាង SELECT *; សូមបញ្ជាក់ជួរឈរឱ្យច្បាស់ដើម្បីឱ្យ schema ស្ថិរភាព និងអាចស្កេនតែ index បាន។",
  "SELECT * fetches unnecessary columns and prevents index-only scans.": "SELECT * ទាញយកជួរឈរដែលមិនចាំបាច់ ហើយទប់ស្កាត់ការស្កេនតែ index។",
  "DELETE statement has no WHERE clause and will affect every row.": "ពាក្យបញ្ជា DELETE គ្មាន WHERE ហើយនឹងប៉ះពាល់គ្រប់ជួរដេក។",
  "DELETE without WHERE affects all rows.": "DELETE ដោយគ្មាន WHERE ប៉ះពាល់គ្រប់ជួរដេក។",
  "Dynamic string interpolation or concatenation inside a SQL query string.": "ការបញ្ចូល ឬតភ្ជាប់ ខ្សែអក្សរថាមវន្តនៅក្នុងខ្សែអក្សរសំណួរ SQL។",
  "Function call wrapping a column in WHERE prevents standard B-tree index usage (non-sargable).":
    "ការហៅអនុគមន៍ព័ទ្ធជុំវិញជួរឈរក្នុង WHERE ទប់ស្កាត់ការប្រើ B-tree index ធម្មតា (non-sargable)។",
  "GRANT ALL violates least-privilege access control.": "GRANT ALL ល្មើសនឹងគោលការណ៍សិទ្ធិតិចបំផុត។",
  "Granting privileges to PUBLIC exposes objects to every role.": "ការផ្តល់សិទ្ធិដល់ PUBLIC បើកចំហវត្ថុដល់គ្រប់តួនាទី។",
  "ILIKE is PostgreSQL-specific and not supported in MySQL.": "ILIKE ជាលក្ខណៈពិសេសរបស់ PostgreSQL ហើយ MySQL មិនគាំទ្រទេ។",
  "LIMIT/FETCH without ORDER BY produces non-deterministic row ordering.": "LIMIT/FETCH ដោយគ្មាន ORDER BY ធ្វើឱ្យលំដាប់ជួរដេកមិនកំណត់។",
  "Large OFFSET scans and discards thousands of rows before returning results.": "OFFSET ធំស្កេន ហើយបោះបង់ជួរដេករាប់ពាន់មុនពេលត្រឡប់លទ្ធផល។",
  "Leading wildcard LIKE '%...' cannot use a standard B-tree index.":
    "LIKE '%...' ដែលចាប់ផ្តើមដោយ wildcard មិនអាចប្រើ B-tree index ធម្មតាបានទេ។",
  "NOT IN (SELECT ...) can return empty results on NULLs and optimize poorly.":
    "NOT IN (SELECT ...) អាចត្រឡប់លទ្ធផលទទេនៅពេលមាន NULL ហើយបង្កើនប្រសិទ្ធភាពមិនល្អ។",
  "ON CONFLICT upsert syntax is not supported in Oracle.": "វាក្យសម្ព័ន្ធ upsert ON CONFLICT មិនត្រូវបានគាំទ្រក្នុង Oracle ទេ។",
  "ORDER BY RANDOM()/RAND() forces a full table scan and sort on every execution.":
    "ORDER BY RANDOM()/RAND() បង្ខំឱ្យស្កេនតារាងទាំងមូល និងតម្រៀបគ្រប់ពេលដំណើរការ។",
  "Dynamic string interpolation or concatenation inside a SQL query string": "ការបញ្ចូល ឬតភ្ជាប់ខ្សែអក្សរថាមវន្តនៅក្នុងខ្សែអក្សរសំណួរ SQL",
  "SQL Server does not support ILIKE.": "SQL Server មិនគាំទ្រ ILIKE ទេ។",
  "SQL Server requires an ORDER BY clause before OFFSET ... FETCH.": "SQL Server ត្រូវការ ORDER BY មុន OFFSET ... FETCH។",
  "Oracle 23ai adds native BOOLEAN; 21c/19c use NUMBER(1).": "Oracle 23ai បន្ថែម BOOLEAN ដើម; 21c/19c ប្រើ NUMBER(1)។",
  // recommendations, suggestions, fixes, advice
  "Batch repeated single-key lookups with WHERE id IN (...) or eager JOIN fetching.":
    "ដាក់ជាក្រុមការស្វែងរកតាមគន្លឹះតែមួយដែលធ្វើម្តងហើយម្តងទៀតដោយ WHERE id IN (...) ឬ JOIN ទាញយកជាមុន។",
  "Bind to a private interface or enforce strict network firewall rules.": "ចងភ្ជាប់ទៅចំណុចប្រទាក់ឯកជន ឬអនុវត្តច្បាប់ firewall បណ្តាញយ៉ាងតឹងរ៉ឹង។",
  "Disable local_infile unless explicitly needed to reduce client file-read risk.":
    "បិទ local_infile លើកលែងតែចាំបាច់ ដើម្បីកាត់បន្ថយហានិភ័យនៃការអានឯកសារពី client។",
  "Enable ssl = on with valid certificates.": "បើក ssl = on ជាមួយវិញ្ញាបនបត្រត្រឹមត្រូវ។",
  "High max_connections increases memory overhead; use PgBouncer instead.": "max_connections ខ្ពស់បង្កើនការប្រើអង្គចងចាំ; ប្រើ PgBouncer ជំនួស។",
  "List only the required columns explicitly.": "រាយតែជួរឈរដែលត្រូវការប៉ុណ្ណោះ ឱ្យច្បាស់លាស់។",
  "Rewrite as NOT EXISTS or LEFT JOIN ... WHERE right.id IS NULL.": "សរសេរឡើងវិញជា NOT EXISTS ឬ LEFT JOIN ... WHERE right.id IS NULL។",
  "Rewrite as a range predicate or create a matching functional/expression index.":
    "សរសេរឡើងវិញជាលក្ខខណ្ឌជួរតម្លៃ ឬបង្កើត functional/expression index ដែលត្រូវគ្នា។",
  "Sample by primary key range or TABLESAMPLE.": "យកគំរូតាមជួរ primary key ឬ TABLESAMPLE។",
  "Switch to keyset/cursor pagination (WHERE id > :last_id ORDER BY id LIMIT n).":
    "ប្តូរទៅការបែងទំព័រ keyset/cursor (WHERE id > :last_id ORDER BY id LIMIT n)។",
  "Use full-text search, trigram/GIN index (PostgreSQL pg_trgm), or prefix LIKE 'term%'.":
    "ប្រើការស្វែងរកអត្ថបទពេញ, trigram/GIN index (PostgreSQL pg_trgm) ឬ LIKE 'term%' ដែលមានបុព្វបទ។",
  "Use driver bind parameters ($1, ?, :name, @p) instead of concatenating variables.":
    "ប្រើប៉ារ៉ាម៉ែត្រ bind របស់ driver ($1, ?, :name, @p) ជំនួសការតភ្ជាប់អថេរ។",
  "Add an explicit ORDER BY clause.": "បន្ថែម ORDER BY ឱ្យច្បាស់លាស់។",
  "Verify precision and target engine version compatibility.": "ផ្ទៀងផ្ទាត់ភាពជាក់លាក់ និងភាពឆបគ្នានឹងកំណែ engine គោលដៅ។",
  "Wrap both operands with LOWER(...) or confirm case-insensitive collation.":
    "ព័ទ្ធអូប៉េរ៉ង់ទាំងពីរដោយ LOWER(...) ឬបញ្ជាក់ថា collation មិនប្រកាន់អក្សរធំតូច។",
  "Use LOWER(col) LIKE LOWER(pattern) or a case-insensitive collation.":
    "ប្រើ LOWER(col) LIKE LOWER(pattern) ឬ collation ដែលមិនប្រកាន់អក្សរធំតូច។",
  "Use MERGE INTO.": "ប្រើ MERGE INTO។",
  "Use SELECT.": "ប្រើ SELECT។",
  "Use ON DUPLICATE KEY UPDATE.": "ប្រើ ON DUPLICATE KEY UPDATE។",
  "Use ON CONFLICT (...) DO UPDATE.": "ប្រើ ON CONFLICT (...) DO UPDATE។",
  "Direct equivalent available.": "មានសមមូលផ្ទាល់។",
  "Consider EXISTS or INNER JOIN if inner table is large or nullable.": "ពិចារណាប្រើ EXISTS ឬ INNER JOIN ប្រសិនបើតារាងខាងក្នុងធំ ឬអាចមាន NULL។",
  "Correlated scalar subqueries in SELECT execute per outer row unless decorrelated; consider LEFT JOIN or CTE.":
    "សំណួររងដែលផ្តល់តម្លៃតែមួយ ហើយពឹងលើជួរខាងក្រៅក្នុង SELECT ដំណើរការម្តងក្នុងមួយជួរខាងក្រៅ លុះត្រាតែផ្តាច់ការពឹងផ្អែក។ សូមពិចារណាប្រើ LEFT JOIN ឬ CTE។",
  "Verify filter pushdown and index usage via EXPLAIN.": "ផ្ទៀងផ្ទាត់ការរុញតម្រងចុះក្រោម និងការប្រើ index តាមរយៈ EXPLAIN។",
  "Allows grantee to re-delegate privileges.": "អនុញ្ញាតឱ្យអ្នកទទួលសិទ្ធិផ្ទេរសិទ្ធិបន្តទៅអ្នកដទៃ។",
  "Grant to PUBLIC applies to every database user.": "ការផ្តល់ទៅ PUBLIC អនុវត្តចំពោះអ្នកប្រើមូលដ្ឋានទិន្នន័យទាំងអស់។",
  "Over-broad ALL PRIVILEGES grant.": "ការផ្តល់ ALL PRIVILEGES ទូលំទូលាយពេក។",
  "Permanently removes schema object and data.": "លុបវត្ថុ schema និងទិន្នន័យជាអចិន្ត្រៃយ៍។",
  "Removes all rows from table immediately.": "លុបគ្រប់ជួរដេកពីតារាងភ្លាមៗ។",
  "Capture a real EXPLAIN (ANALYZE, BUFFERS) output and inspect it with the Execution Plan Analyzer.":
    "ចាប់យកលទ្ធផល EXPLAIN (ANALYZE, BUFFERS) ពិតប្រាកដ ហើយពិនិត្យវាដោយឧបករណ៍វិភាគផែនការដំណើរការ។",
  "Specify VARCHAR(255) or an appropriate bound.": "កំណត់ VARCHAR(255) ឬដែនកំណត់សមស្រប។",
  // notes, disclaimers, notices
  "Heuristic scan of pasted SQL/code snippets. Does not replace full SAST or code review.":
    "ការស្កេនតាមហ្វឺរីស្ទិកលើកូដ SQL ដែលបានបិទភ្ជាប់។ មិនជំនួស SAST ពេញលេញ ឬការត្រួតពិនិត្យកូដទេ។",
  "Static analysis inspects SQL text only; verify actual costs using EXPLAIN (ANALYZE) on your live engine.":
    "ការវិភាគឋិតិវន្តពិនិត្យតែអត្ថបទ SQL ប៉ុណ្ណោះ; សូមផ្ទៀងផ្ទាត់ថ្លៃដើមពិតដោយ EXPLAIN (ANALYZE) លើ engine ពិតរបស់អ្នក។",
  "Static index hints based on predicate/join/order columns (equality columns before range/sort). Validate selectivity and write overhead with EXPLAIN ANALYZE.":
    "ការណែនាំ index ឋិតិវន្តផ្អែកលើជួរឈរលក្ខខណ្ឌ/join/ការតម្រៀប (ជួរឈរស្មើមុនជួរតម្លៃ/តម្រៀប)។ សូមផ្ទៀងផ្ទាត់ selectivity និងថ្លៃសរសេរដោយ EXPLAIN ANALYZE។",
  "DDL alone reveals declared keys, types, and repeating-column patterns; full 2NF/3NF/BCNF proofs require business functional dependencies supplied via the Functional Dependencies field.":
    "DDL តែមួយបង្ហាញតែគន្លឹះ ប្រភេទ និងគំរូជួរឈរដដែលៗដែលបានប្រកាស; ការបង្ហាញ 2NF/3NF/BCNF ពេញលេញត្រូវការ functional dependency ផ្នែកអាជីវកម្មតាមរយៈប្រអប់ Functional Dependencies។",
  "Does not include TOAST/BLOB compression or MVCC dead tuples; measure real size with pg_total_relation_size() or INFORMATION_SCHEMA.TABLES.":
    "មិនរាប់បញ្ចូលការបង្ហាប់ TOAST/BLOB ឬ dead tuple របស់ MVCC; វាស់ទំហំពិតដោយ pg_total_relation_size() ឬ INFORMATION_SCHEMA.TABLES។",
  "For high connection fan-out across many microservices, place PgBouncer in transaction pooling mode in front of PostgreSQL.":
    "សម្រាប់ការតភ្ជាប់ច្រើនពី microservice ជាច្រើន សូមដាក់ PgBouncer ជាទម្រង់ transaction pooling នៅមុខ PostgreSQL។",
  "HEURISTIC: matching canonical type and nullability; confirm manually before using RENAME COLUMN.":
    "ហ្វឺរីស្ទិក: ផ្គូផ្គងតាមប្រភេទស្តង់ដារ និង nullability; សូមបញ្ជាក់ដោយដៃមុនប្រើ RENAME COLUMN។",
  "Keep transactions short, avoid DDL (AccessExclusiveLock) during peak traffic without lock_timeout, and index foreign keys to minimize parent-table lock contention.":
    "រក្សា transaction ឱ្យខ្លី ជៀសវាង DDL (AccessExclusiveLock) ពេលចរាចរណ៍ខ្ពស់ដោយគ្មាន lock_timeout និងដាក់ index លើ foreign key ដើម្បីកាត់បន្ថយការប្រជែង lock លើតារាងមេ។",
  "Passwords use <PASSWORD> placeholder. Connection strings are never stored in browser history or share links.":
    "ពាក្យសម្ងាត់ប្រើកន្លែងទុកចោល <PASSWORD>។ ខ្សែតភ្ជាប់មិនត្រូវបានរក្សាទុកក្នុងប្រវត្តិកម្មវិធីរុករក ឬតំណចែករំលែកទេ។",
  "Fresh in-memory PGlite WASM instance per run; no filesystem, no network, COPY/pg_read_file/dblink blocked.":
    "ឧទាហរណ៍ PGlite WASM ថ្មីក្នុងអង្គចងចាំគ្រប់ដំណើរការ; គ្មានប្រព័ន្ធឯកសារ គ្មានបណ្តាញ ហើយ COPY/pg_read_file/dblink ត្រូវបានទប់ស្កាត់។",
  "Fresh in-memory WASM database per run; no filesystem, no network, ATTACH/PRAGMA/load_extension blocked.":
    "មូលដ្ឋានទិន្នន័យ WASM ថ្មីក្នុងអង្គចងចាំគ្រប់ដំណើរការ; គ្មានប្រព័ន្ធឯកសារ គ្មានបណ្តាញ ហើយ ATTACH/PRAGMA/load_extension ត្រូវបានទប់ស្កាត់។",
  "COMPATIBILITY MODE: No real MySQL WebAssembly engine exists for browsers. Your SQL was validated with the MySQL grammar and executed on a compatible SQL subset via in-memory SQLite (sql.js). MySQL-specific features (SHOW, DESCRIBE, ENGINE=, AUTO_INCREMENT, ENUM, ON DUPLICATE KEY UPDATE, stored routines, InnoDB locking) are rejected rather than faked.":
    "ទម្រង់ភាពឆបគ្នា: មិនមាន engine MySQL WebAssembly ពិតប្រាកដសម្រាប់កម្មវិធីរុករកទេ។ SQL របស់អ្នកត្រូវបានផ្ទៀងផ្ទាត់ដោយវេយ្យាករណ៍ MySQL ហើយដំណើរការលើសំណុំរងនៃ SQL ដែលឆបគ្នាតាម SQLite ក្នុងអង្គចងចាំ (sql.js)។ លក្ខណៈពិសេសរបស់ MySQL (SHOW, DESCRIBE, ENGINE=, AUTO_INCREMENT, ENUM, ON DUPLICATE KEY UPDATE, stored routine, InnoDB locking) ត្រូវបានបដិសេធ មិនក្លែងធ្វើទេ។",
  // list items
  "Apply engine security patch releases on a regular schedule.": "អនុវត្តកំណែបំណះសុវត្ថិភាពរបស់ engine តាមកាលវិភាគទៀងទាត់។",
  "Disable anonymous accounts and weak legacy auth plugins.": "បិទគណនីអនាមិក និង plugin ផ្ទៀងផ្ទាត់ចាស់ៗដែលខ្សោយ។",
  "Enable DDL/DCL/failed-login auditing without logging plaintext query secrets.":
    "បើកការសវនកម្ម DDL/DCL/ការចូលបរាជ័យ ដោយមិនកត់ត្រាអាថ៌កំបាំងក្នុងសំណួរជាអត្ថបទធម្មតា។",
  "Enable Row-Level Security (RLS) or tenant-scoped views for multi-tenant tables.":
    "បើក Row-Level Security (RLS) ឬ view ដែលកំណត់ក្នុងម្ចាស់ជួលសម្រាប់តារាងពហុម្ចាស់ជួល។",
  "Encrypt backups at rest and verify restore drills quarterly.": "អ៊ិនគ្រីបការបម្រុងទុកពេលស្ថិតនៅស្ងៀម និងផ្ទៀងផ្ទាត់ការសាកល្បងស្តារវិញរៀងរាល់ត្រីមាស។",
  "Mask or anonymize PII before copying backups to staging or development environments.":
    "បិទបាំង ឬធ្វើអនាមិកទិន្នន័យផ្ទាល់ខ្លួន (PII) មុនចម្លងការបម្រុងទុកទៅបរិស្ថាន staging ឬអភិវឌ្ឍន៍។",
  "Restrict database port exposure to private subnets/VPCs with host-based firewall rules.":
    "កំណត់ការបើកចំហច្រកមូលដ្ឋានទិន្នន័យត្រឹម subnet/VPC ឯកជន ដោយច្បាប់ firewall លើម៉ាស៊ីន។",
  "Revoke default CREATE privileges on public schema and avoid GRANT ALL or TO PUBLIC.":
    "ដកសិទ្ធិ CREATE លំនាំដើមលើ schema public ហើយជៀសវាង GRANT ALL ឬ TO PUBLIC។",
  "Rotate credentials regularly and store secrets in a vault, never in source control.":
    "ផ្លាស់ប្តូរព័ត៌មានសម្គាល់ជាប្រចាំ ហើយរក្សាទុកអាថ៌កំបាំងក្នុង vault មិនមែនក្នុង source control ទេ។",
  "Separate migration/DDL owner role from runtime application role (no DDL or DROP rights for app role).":
    "បំបែកតួនាទីម្ចាស់ migration/DDL ពីតួនាទីកម្មវិធីពេលដំណើរការ (តួនាទីកម្មវិធីគ្មានសិទ្ធិ DDL ឬ DROP)។",
  "Use parameterized queries / prepared statements exclusively across all application layers.":
    "ប្រើសំណួរមានប៉ារ៉ាម៉ែត្រ / prepared statement តែមួយមុខគត់ក្នុងគ្រប់ស្រទាប់កម្មវិធី។",
  "Add targeted indexes so UPDATE/DELETE locks only the intended rows instead of wide index ranges.":
    "បន្ថែម index ជាក់លាក់ ដើម្បីឱ្យ UPDATE/DELETE ចាក់សោតែជួរដេកដែលចង់បាន ជំនួសជួរ index ទូលំទូលាយ។",
  "Enforce a consistent lock acquisition order across all transactions (e.g. always lock parent rows before children, ordered by primary key).":
    "អនុវត្តលំដាប់ចាក់សោស្មើគ្នាក្នុងគ្រប់ transaction (ឧ. ចាក់សោជួរដេកមេមុនជួរដេកកូនជានិច្ច តាមលំដាប់ primary key)។",
  "Keep transactions short and free of network/UI calls.": "រក្សា transaction ឱ្យខ្លី និងគ្មានការហៅបណ្តាញ/UI។",
  "ENGINE= storage engine clause": "ឃ្លា storage engine ENGINE=",
  "ENUM(...) column type": "ប្រភេទជួរឈរ ENUM(...)",
  "FULLTEXT index": "លិបិក្រម FULLTEXT",
  "MySQL optimizer hints": "ការណែនាំ optimizer របស់ MySQL",
  "UNSIGNED numeric modifier": "ឧបករណ៍កែប្រែលេខ UNSIGNED",
  "ON DUPLICATE KEY UPDATE": "ON DUPLICATE KEY UPDATE",
  // plan warnings
  "Full table scan (access_type=ALL) on orders.": "ស្កេនតារាងទាំងមូល (access_type=ALL) លើ orders។",
  "Full table scan on ORDERS.": "ស្កេនតារាងទាំងមូលលើ ORDERS។",
  "Full table scan step.": "ជំហានស្កេនតារាងទាំងមូល។",
  "In-memory/filesort operation.": "ប្រតិបត្តិការតម្រៀបក្នុងអង្គចងចាំ/filesort។",
  "MERGE JOIN CARTESIAN detected — verify join predicates.": "រកឃើញ MERGE JOIN CARTESIAN — សូមផ្ទៀងផ្ទាត់លក្ខខណ្ឌ join។",
  "Sequential scan on orders.": "ស្កេនតាមលំដាប់លើ orders។",
  "Using filesort detected.": "រកឃើញការប្រើ filesort។",
  // practice tasks
  "Average salary by department": "ប្រាក់ខែមធ្យមតាមនាយកដ្ឋាន",
  "Total paid spend per customer": "ចំណាយសរុបដែលបានបង់ក្នុងមួយអតិថិជន",
  "Return department name and average salary (as avg_salary) for each department, ordered by avg_salary DESC.":
    "ត្រឡប់ឈ្មោះនាយកដ្ឋាន និងប្រាក់ខែមធ្យម (ជា avg_salary) សម្រាប់នាយកដ្ឋាននីមួយៗ តម្រៀបតាម avg_salary DESC។",
  "Return each customer's full_name and total_spent for orders with status = 'paid', ordered by total_spent DESC.":
    "ត្រឡប់ full_name និង total_spent របស់អតិថិជននីមួយៗសម្រាប់ការបញ្ជាទិញដែល status = 'paid' តម្រៀបតាម total_spent DESC។",
  // feature names (dialect comparison)
  "Boolean Literals": "តម្លៃ Boolean ផ្ទាល់",
  "Identifier Quoting": "ការដាក់សញ្ញាកត់ឈ្មោះ",
  "Materialized Views": "ទិដ្ឋភាពដែលរក្សាទុកលទ្ធផល",
  "Auto-Increment / Identity": "ការបង្កើនដោយស្វ័យប្រវត្តិ / Identity",
  "IN subquery": "សំណួររង IN",
  "SQLite (sql.js WASM, in-memory)": "SQLite (sql.js WASM ក្នុងអង្គចងចាំ)",
  "PostgreSQL (PGlite WASM, in-memory)": "PostgreSQL (PGlite WASM ក្នុងអង្គចងចាំ)",
  "OFFSET/FETCH requires ORDER BY": "OFFSET/FETCH ត្រូវការ ORDER BY",
  "RETURNING Clause": "ឃ្លា RETURNING",
  "Row-Level Security": "សុវត្ថិភាពកម្រិតជួរដេក",
  "String Concatenation": "ការតភ្ជាប់ខ្សែអក្សរ",
  "Upsert Syntax": "វាក្យសម្ព័ន្ធ Upsert",
  "FULL OUTER JOIN": "FULL OUTER JOIN",
};

// Messages that carry names, numbers or an English value that varies; $1.. are the captured pieces.
const DYNAMIC: [RegExp, (m: RegExpExecArray) => string][] = [
  [
    /^Column "(.+)" uses type "(.+)" which is not native to (.+)\.$/,
    (m) => `ជួរឈរ "${m[1]}" ប្រើប្រភេទ "${m[2]}" ដែលមិនមែនជាប្រភេទដើមរបស់ ${m[3]}។`,
  ],
  [/^Foreign key "(.+)" has no explicit leading index\.$/, (m) => `Foreign key "${m[1]}" មិនមាន index នាំមុខច្បាស់លាស់ទេ។`],
  [
    /^Foreign key on "(.+)" references "(.+)" which is not defined in this script\.$/,
    (m) => `Foreign key លើ "${m[1]}" យោងទៅ "${m[2]}" ដែលមិនត្រូវបានកំណត់ក្នុងស្គ្រីបនេះទេ។`,
  ],
  [/^Index "(.+)" should start with (.+)\.$/, (m) => `Index "${m[1]}" គួរចាប់ផ្តើមដោយ ${m[2]}។`],
  [/^Keyword "(.+)" is not uppercase\.$/, (m) => `ពាក្យគន្លឹះ "${m[1]}" មិនមែនជាអក្សរធំទេ។`],
  [
    /^MySQL\/MariaDB requires an explicit length on VARCHAR for "(.+)"\.$/,
    (m) => `MySQL/MariaDB ត្រូវការប្រវែងច្បាស់លាស់លើ VARCHAR សម្រាប់ "${m[1]}"។`,
  ],
  [/^Table "(.+)" has no PRIMARY KEY defined\.$/, (m) => `តារាង "${m[1]}" មិនបានកំណត់ PRIMARY KEY ទេ។`],
  [
    /^(column|table|index|constraint) "(.+)" does not match snake_case\.$/i,
    (m) => `${/^column$/i.test(m[1]) ? "ជួរឈរ" : /^table$/i.test(m[1]) ? "តារាង" : m[1]} "${m[2]}" មិនស្របតាម snake_case ទេ។`,
  ],
  [/^Redundant prefix of "(.+)" \((.+)\)\.$/, (m) => `បុព្វបទដដែលនៃ "${m[1]}" (${m[2]})។`],
  [
    /^Canonical type "(.+)" can be mapped via Database Data Type Converter\.$/,
    (m) => `ប្រភេទស្តង់ដារ "${m[1]}" អាចបម្លែងតាមឧបករណ៍បម្លែងប្រភេទទិន្នន័យមូលដ្ឋានទិន្នន័យ។`,
  ],
  [/^Specify VARCHAR\((.+)\) or an appropriate bound\.$/, (m) => `កំណត់ VARCHAR(${m[1]}) ឬដែនកំណត់សមស្រប។`],
  [/^Data type (.+) -> (.+)$/, (m) => `ប្រភេទទិន្នន័យ ${m[1]} -> ${m[2]}`],
  [/^Oracle (.+) supports native BOOLEAN columns\.$/, (m) => `Oracle ${m[1]} គាំទ្រជួរឈរ BOOLEAN ដើម។`],
  [
    /^Oracle (\S+) adds native BOOLEAN; (\S+) use NUMBER\((\d+)\)\.$/,
    (m) => `Oracle ${m[1]} បន្ថែម BOOLEAN ដើម; ${m[2]} ប្រើ NUMBER(${m[3]})។`,
  ],
  [/^Use (scram-sha-\d+|utf8mb4|\S+) for full ACID durability on crash\.$/, (m) => `ប្រើ ${m[1]} ដើម្បីឱ្យមានភាពធន់ ACID ពេញលេញពេលដាច់ភ្លើង។`],
  [/^Switch to scram-sha-(\d+)\.$/, (m) => `ប្តូរទៅ scram-sha-${m[1]}។`],
  [/^Use (\S+) for full Unicode \(Khmer\/emoji\) support\.$/, (m) => `ប្រើ ${m[1]} ដើម្បីគាំទ្រ Unicode ពេញលេញ (ខ្មែរ/emoji)។`],
  [
    /^Use scram-sha-(\d+) in pg_hba\.conf; disable trust and md(\d+)\.$/,
    (m) => `ប្រើ scram-sha-${m[1]} ក្នុង pg_hba.conf; បិទ trust និង md${m[2]}។`,
  ],
  [
    /^Require TLS (.+) with verify-full \/ certificate pinning for client and replication connections\.$/,
    (m) => `តម្រូវ TLS ${m[1]} ជាមួយ verify-full / ការភ្ជាប់វិញ្ញាបនបត្រ សម្រាប់ការតភ្ជាប់ client និង replication។`,
  ],
  [
    /^Implement bounded retry with jitter on SQLSTATE (\S+) \(PostgreSQL\) \/ error (\S+) \(MySQL\) \/ (\S+) \(SQL Server\)\.$/,
    (m) => `អនុវត្តការព្យាយាមម្តងទៀតមានកម្រិតជាមួយ jitter លើ SQLSTATE ${m[1]} (PostgreSQL) / error ${m[2]} (MySQL) / ${m[3]} (SQL Server)។`,
  ],
  [
    /^Threshold rule: partitioning is typically justified above ~(.+) GB \/ (.+) rows or when bulk DROP PARTITION replaces slow DELETE retention jobs\.$/,
    (m) =>
      `ច្បាប់កម្រិត: ការបែងចែក (partition) ជាធម្មតាសមហេតុផលពេលលើស ~${m[1]} GB / ${m[2]} ជួរដេក ឬនៅពេល DROP PARTITION ជាក្រុមជំនួសការលុបទុកចាស់ DELETE ដែលយឺត។`,
  ],
  [
    /^Sequential scan on (.+) \((.+) rows\) — verify index selectivity\.$/,
    (m) => `ស្កេនតាមលំដាប់លើ ${m[1]} (${m[2]} ជួរដេក) — ផ្ទៀងផ្ទាត់ selectivity នៃ index។`,
  ],
  [/^Table Scan scanning ~(.+) rows\.$/, (m) => `Table Scan ស្កេនប្រហែល ${m[1]} ជួរដេក។`],
  [
    /^Join with "(.+)" \(line (\d+)\) is CROSS or missing ON\/USING — check for unintended Cartesian product\.$/,
    (m) => `Join ជាមួយ "${m[1]}" (បន្ទាត់ ${m[2]}) ជា CROSS ឬខ្វះ ON/USING — ពិនិត្យមើលផលគុណ Cartesian ដែលមិនបានចង់បាន។`,
  ],
  [/^(\d)NF repeating-group indicator: numbered columns \((.+)\)\.$/, (m) => `សញ្ញាក្រុមដដែលៗ ${m[1]}NF: ជួរឈរមានលេខ (${m[2]})។`],
  [
    /^(\d)NF violation: partial dependency (.+) -> (.+) on composite PK \((.+)\)\.$/,
    (m) => `ការបំពាន ${m[1]}NF: ការពឹងផ្អែកផ្នែក ${m[2]} -> ${m[3]} លើ PK សមាស (${m[4]})។`,
  ],
  [/^(\d)NF\/Key gap: no declared PRIMARY KEY\.$/, (m) => `${m[1]}NF/គម្លាតគន្លឹះ: មិនបានប្រកាស PRIMARY KEY ទេ។`],
  [
    /^statement \d+/,
    (m) =>
      m.input
        .replace(/\bstatement (\d+)/, "ពាក្យបញ្ជាទី $1")
        .replace(/\(line (\d+)\)/g, "(បន្ទាត់ $1)")
        .replace(/, column /, ", ជួរឈរ "),
  ],
];

// Compatibility notes of the reference tools: SVO sentences, so phrase-by-phrase replacement stays correct Khmer.
const COMPAT: [RegExp, string][] = [
  [/All client-server SQL engines/g, "គ្រប់ engine SQL ប្រភេទ client-server"],
  [/All multi-user SQL engines/g, "គ្រប់ engine SQL ពហុអ្នកប្រើ"],
  [/All modern SQL engines/g, "គ្រប់ engine SQL ទំនើប"],
  [/All SQL drivers and engines/g, "គ្រប់ driver និង engine របស់ SQL"],
  [/All SQL engines/g, "គ្រប់ engine SQL"],
  [/All SQL dialects/g, "គ្រប់ SQL dialect"],
  [/All dialects/g, "គ្រប់ dialect"],
  [/Relational design standard/g, "ស្តង់ដារនៃការរចនាទំនាក់ទំនង"],
  [/\(ISO standard\)/g, "(ស្តង់ដារ ISO)"],
  [/Default in /g, "លំនាំដើមក្នុង "],
  [/prevents phantom reads in PostgreSQL too/g, "ទប់ស្កាត់ phantom read ក្នុង PostgreSQL ផងដែរ"],
  [/needs FROM DUAL for scalar SELECT/g, "ត្រូវការ FROM DUAL សម្រាប់ SELECT scalar"],
  [/multi-row uses INSERT ALL or/g, "ច្រើនជួរដេកប្រើ INSERT ALL ឬ"],
  [/enforces CHECK; (\S+) parsed and ignored it/g, "អនុវត្ត CHECK; $1 អានហើយមិនអើពើវា"],
  [/adds UNIQUE NULLS NOT DISTINCT/g, "បន្ថែម UNIQUE NULLS NOT DISTINCT"],
  [/built-in math functions/g, "អនុគមន៍គណិតវិទ្យាដែលមានស្រាប់"],
  [/requires a trigger function/g, "ត្រូវការ trigger function"],
  [/inline trigger body/g, "trigger body ក្នុងបន្ទាត់"],
  [/support transactional DDL/g, "គាំទ្រ DDL ក្នុង transaction"],
  [/auto-commit DDL/g, "DDL commit ស្វ័យប្រវត្តិ"],
  [/Always pin search_path on SECURITY DEFINER/g, "ត្រូវកំណត់ search_path ជានិច្ចលើ SECURITY DEFINER"],
  [/emulate with UNION/g, "ក្លែងធៀបដោយ UNION"],
  [/omit the RECURSIVE keyword/g, "មិនប្រើពាក្យគន្លឹះ RECURSIVE"],
  [/append trailing columns/g, "បន្ថែមជួរឈរនៅចុងបញ្ចប់"],
  [/Unicode uses/g, "Unicode ប្រើ"],
  [/in all dialects/g, "ក្នុងគ្រប់ dialect"],
  [/(\S+) treats it as/g, "$1 ចាត់ទុកវាជា"],
  [/\(not ([^)]+)\)/g, "(មិនមែន $1)"],
  [/(\S+ \S+) only\b/g, "$1 តែប៉ុណ្ណោះ"],
  [/\(not MySQL\)/g, "(មិនមែន MySQL)"],
  [/\bis (\S+)-only\b/g, "ជាលក្ខណៈរបស់ $1 តែប៉ុណ្ណោះ"],
  [/inserted\/deleted tables/g, "តារាង inserted/deleted"],
  [/\(MySQL uses ([^)]+)\)/g, "(MySQL ប្រើ $1)"],
  [/; (\S+) ignores/g, "; $1 មិនអើពើ"],
  [/\binstead of\b/g, "ជំនួស"],
  [/\bparsed and ignored it\b/g, "អានហើយមិនអើពើវា"],
  [/\bcommit\b/g, "commit"],
  [/\buses\b/g, "ប្រើ"],
  [/\brequires\b/g, "ត្រូវការ"],
  [/\bsupport\b/g, "គាំទ្រ"],
  [/\band\b/g, "និង"],
  [/\bor\b/g, "ឬ"],
  [/\bin\b/g, "ក្នុង"],
];

function compat(s: string): string {
  let out = s;
  for (const [re, to] of COMPAT) out = out.replace(re, to);
  return out === s ? s : out.replace(/\.$/, "។");
}

const PROSE_KEYS = new Set([
  "message",
  "recommendation",
  "why",
  "suggestedFix",
  "suggestion",
  "advice",
  "reason",
  "note",
  "disclaimer",
  "guidance",
  "fix",
  "role",
  "area",
  "analysisMode",
  "sandboxPolicy",
  "securityNotice",
  "compatibilityBanner",
  "cannotInferNote",
  "nextStep",
  "issue",
  "engine",
  "location",
  "feature",
  "strategy",
  "context",
  "severity",
  "prompt",
  "title",
  "detail",
  "rationale",
]);
const LIST_KEYS = new Set(["warnings", "items", "mitigationChecklist", "unsupportedBehaviors", "findings", "rationale", "notes", "steps"]);

/** Khmer for one prose string, or the same string when no translation applies. */
export function khSqlText(s: string): string {
  const hit = EXACT[s];
  if (hit !== undefined) return hit;
  for (const [re, f] of DYNAMIC) {
    const m = re.exec(s);
    if (m) return f(m);
  }
  return s;
}

function walk(v: unknown, key: string, list: boolean, enLocale: boolean): unknown {
  if (typeof v === "string") {
    if (key === "compatibility") return enLocale ? v : compat(v);
    return PROSE_KEYS.has(key) || (list && LIST_KEYS.has(key)) ? khSqlText(v) : v;
  }
  if (Array.isArray(v)) return v.map((x) => walk(x, key, LIST_KEYS.has(key) || list, enLocale));
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    const en = enLocale || o.locale === "en";
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(o)) out[k] = walk(x, k, false, en);
    return out;
  }
  return v;
}

/** The result in Khmer when the page shows Khmer; text and file outputs, and English pages, are returned as they are. */
export function localizeSql(r: EngineResult): EngineResult {
  if (!khActive() || r === null || typeof r !== "object" || r instanceof TextOut || r instanceof FileOut) return r;
  return walk(r, "", false, false) as EngineResult;
}

/** Khmer header lines for destructive statements (shown only on a Khmer page). */
export const DESTRUCTIVE_KH = {
  warn: (action: string, target: string) => `-- ការព្រមាន: ប្រតិបត្តិការគ្រោះថ្នាក់ (${action} លើ ${target})។`,
  title: "-- បញ្ជីត្រួតពិនិត្យមុនដំណើរការ (មិនដំណើរការស្វ័យប្រវត្តិទេ)៖",
  backup: "--   1. បម្រុងទុក/snapshot ដែលបានផ្ទៀងផ្ទាត់ មុនដំណើរការក្នុងផលិតកម្ម។",
  tx: "--   2. ដំណើរការក្នុង transaction ច្បាស់លាស់ (BEGIN; ... ROLLBACK; / COMMIT;) នៅកន្លែងដែលគាំទ្រ។",
  preview: (sql: string) => `--   3. មើលជួរដេកដែលរងផលប៉ះពាល់ជាមុន៖ ${sql}`,
  confirm: "--   3. បញ្ជាក់មូលដ្ឋានទិន្នន័យ schema និងវត្ថុពាក់ព័ន្ធគោលដៅ មុនដំណើរការ។",
};
