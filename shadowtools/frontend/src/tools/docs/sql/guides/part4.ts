/* Authored per-tool bilingual SQL guides (Group 9 Performance & Optimization + Group 10 Security & Access Control). */
import type { SqlGuide } from "../guide";

export const guidesPart4: Record<string, SqlGuide> = {
  "sql-query-optimization-analyzer": {
    nameKh: "កម្មវិធីវិភាគការបង្កើនប្រសិទ្ធភាពសំណួរ SQL",
    overview: [
      "Performs static analysis on pasted SQL text to uncover slow query constructs such as SELECT *, non-sargable WHERE expressions, leading-wildcard LIKE filters, and deep OFFSET clauses without connecting to a live database.",
      "ដំណើរការការវិភាគឋិតិវន្ត (static analysis) លើអត្ថបទ SQL ដែលបិទភ្ជាប់ ដើម្បីរកឃើញចំណុចយឺតដូចជា SELECT * អនុគមន៍ក្នុង WHERE លំនាំ LIKE '%...' និង OFFSET ជ្រៅ ដោយមិនភ្ជាប់មូលដ្ឋានទិន្នន័យផ្ទាល់។",
    ],
    purpose: [
      "Surface common tuning bottlenecks during pull-request reviews before deploying statements that trigger full table scans or expensive disk sorts in production.",
      "បង្ហាញឧបសគ្គប្រសិទ្ធភាពទូទៅអំឡុងពេលពិនិត្យកូដ មុនដាក់ឱ្យដំណើរការពាក្យបញ្ជាដែលបង្កការស្កេនតារាងទាំងមូល ឬតម្រៀបលើថាសរឹង។",
    ],
    whenToUse: [
      "Review freshly written reporting queries, ORM-generated SQL, or migration backfills prior to benchmarking them on staging with EXPLAIN ANALYZE.",
      "ប្រើសម្រាប់ពិនិត្យសំណួររបាយការណ៍ថ្មី SQL ពី ORM ឬស្គ្រីបទិន្នន័យ មុនយកទៅវាស់ល្បឿនលើប្រព័ន្ធសាកល្បងដោយ EXPLAIN ANALYZE។",
    ],
    step: [
      "Paste your SQL statement into source, choose the matching database syntax in dialect, and review every static finding plus its rewrite guidance.",
      "បិទភ្ជាប់ពាក្យបញ្ជា SQL ក្នុងប្រអប់ source ជ្រើសរើសភាសាមូលដ្ឋានទិន្នន័យក្នុង dialect រួចពិនិត្យលទ្ធផលវិភាគឋិតិវន្ត និងការណែនាំកែលម្អនីមួយៗ។",
    ],
    useCase: [
      "Catching WHERE LOWER(email) = 'user@example.com' inside an API endpoint and rewriting it to a functional expression index or citext lookup.",
      "ចាប់បានលក្ខខណ្ឌ WHERE LOWER(email) = 'user@example.com' ក្នុង API រួចកែទៅប្រើ expression index ឬប្រភេទទិន្នន័យ citext។",
    ],
    bestPractice: [
      "Treat static heuristics as an early checklist, then confirm row counts, buffer hits, and actual timings with live planner output on production-sized data.",
      "ចាត់ទុកការវិភាគឋិតិវន្តជាបញ្ជីត្រួតពិនិត្យដំបូង រួចផ្ទៀងផ្ទាត់ចំនួនជួរដេក និងរយៈពេលពិតដោយ EXPLAIN ANALYZE លើទិន្នន័យទំហំប្រហាក់ប្រហែលផលិតកម្ម។",
    ],
    security: [
      "Runs strictly client-side in your browser so proprietary business queries and schema logic never leave your workstation.",
      "ដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករកផ្ទាល់ ដូច្នេះសំណួរអាជីវកម្ម និងរចនាសម្ព័ន្ធតារាងរបស់អ្នកមិនត្រូវបានផ្ញើចេញទៅម៉ាស៊ីនមេខាងក្រៅឡើយ។",
    ],
    related: "sql-execution-plan-analyzer",
    errorProblem: [
      "The analyzer reports syntax invalidity or misses dialect-specific constructs in your script.",
      "កម្មវិធីរាយការណ៍ថាសំណួរមិនត្រឹមត្រូវតាមវាក្យសម្ពន្ធ ឬមិនស្គាល់ទម្រង់ពិសេសរបស់មូលដ្ឋានទិន្នន័យ។",
    ],
    errorCause: [
      "The dialect option does not match the pasted SQL syntax, or placeholder bindings like :id break strict statement parsing.",
      "ជម្រើស dialect មិនត្រូវនឹងវាក្យសម្ពន្ធ SQL ដែលបិទភ្ជាប់ ឬមានសញ្ញា placeholder មិនត្រឹមត្រូវតាមម៉ាស៊ីនគោលដៅ។",
    ],
    errorFix: [
      "Switch dialect to the exact engine running the query and replace incomplete template snippets with valid SQL literals before re-running.",
      "ប្ដូរ dialect ទៅម៉ាស៊ីនពិតដែលដំណើរការសំណួរ ហើយជំនួសផ្នែកកូដមិនពេញលេញដោយតម្លៃ SQL ត្រឹមត្រូវមុនវិភាគម្ដងទៀត។",
    ],
    verifyLabel: ["Confirm live cost and timing on PostgreSQL", "ផ្ទៀងផ្ទាត់តម្លៃចំណាយ និងពេលវេលាពិតលើ PostgreSQL"],
    verifyCommand: 'psql "$DATABASE_URL" -c "EXPLAIN (ANALYZE, BUFFERS) SELECT id, status FROM orders WHERE customer_id = 42;"',
  },

  "sql-index-recommendation-tool": {
    nameKh: "ឧបករណ៍ណែនាំសន្ទស្សន៍ SQL",
    overview: [
      "Applies static token inspection to WHERE filters, JOIN ON keys, and ORDER BY columns in pasted SQL to draft candidate composite CREATE INDEX DDL.",
      "អនុវត្តការវិភាគឋិតិវន្តលើជួរឈរក្នុង WHERE, JOIN ON និង ORDER BY នៃ SQL ដែលបិទភ្ជាប់ ដើម្បីស្នើពាក្យបញ្ជា CREATE INDEX ផ្សំដំបូង។",
    ],
    purpose: [
      "Accelerate initial B-tree key ordering by placing equality predicates ahead of range or sort columns without manually tracing long queries.",
      "ជួយរៀបចំលំដាប់ជួរឈរ B-tree ដំបូងដោយដាក់ជួរឈរលក្ខខណ្ឌស្មើមុនជួរឈរជួរ និងការតម្រៀប ដោយមិនបាច់តាមដានសំណួរវែងដោយដៃ។",
    ],
    whenToUse: [
      "Use when tuning slow search endpoints or building a first-draft indexing strategy for a new schema module before checking column cardinality.",
      "ប្រើពេលកែលម្អ API ស្វែងរកយឺត ឬរៀបចំផែនការសន្ទស្សន៍ដំបូងសម្រាប់តារាងថ្មី មុនពិនិត្យភាពចម្រុះតម្លៃជួរឈរ។",
    ],
    step: [
      "Enter a SELECT, UPDATE, or DELETE statement into source, select your target engine in dialect, and inspect the extracted whereColumns, joinColumns, orderColumns, and suggestedIndexSql.",
      "បញ្ចូលពាក្យបញ្ជា SELECT, UPDATE ឬ DELETE ក្នុង source ជ្រើសរើសម៉ាស៊ីនក្នុង dialect រួចពិនិត្យបញ្ជីជួរឈរ WHERE/JOIN/ORDER និង DDL សន្ទស្សន៍ដែលបានស្នើ។",
    ],
    useCase: [
      "Generating a composite index on orders (tenant_id, status, created_at) from a multi-tenant dashboard query sorted by newest invoices.",
      "បង្កើតសន្ទស្សន៍ផ្សំលើ orders (tenant_id, status, created_at) ពីសំណួរផ្ទាំងគ្រប់គ្រងពហុអតិថិជនដែលតម្រៀបតាមវិក្កយបត្រថ្មីបំផុត។",
    ],
    bestPractice: [
      "Because static inspection cannot see histogram selectivity or write amplification, test every proposed index with EXPLAIN ANALYZE and verify no existing left-prefix index already covers it.",
      "ដោយសារការវិភាគឋិតិវន្តមិនឃើញស្ថិតិទិន្នន័យពិត សូមសាកល្បងសន្ទស្សន៍ដែលស្នើដោយ EXPLAIN ANALYZE និងពិនិត្យកុំឱ្យស្ទួនជាមួយសន្ទស្សន៍មានស្រាប់។",
    ],
    security: [
      "All lexical extraction happens inside local browser memory; table names, filter predicates, and query text are never transmitted externally.",
      "ការស្រង់ឈ្មោះតារាង និងជួរឈរដំណើរការតែក្នុងអង្គចងចាំកម្មវិធីរុករកប៉ុណ្ណោះ ដោយគ្មានការផ្ញើព័ត៌មានរចនាសម្ព័ន្ធចេញក្រៅឡើយ។",
    ],
    related: "sql-index-usage-analyzer",
    errorProblem: [
      "The tool outputs a comment stating no equality, range, or sort columns were detected.",
      "ឧបករណ៍បង្ហាញមតិយោបល់ថាមិនរកឃើញជួរឈរសម្រាប់លក្ខខណ្ឌប្រៀបធៀប ឬតម្រៀបឡើយ។",
    ],
    errorCause: [
      "The query lacks explicit WHERE, ON, or ORDER BY column comparisons, or predicates wrap columns inside functions.",
      "សំណួរគ្មានលក្ខខណ្ឌ WHERE, ON ឬ ORDER BY ច្បាស់លាស់ ឬជួរឈរត្រូវបានរុំដោយអនុគមន៍។",
    ],
    errorFix: [
      "Include the full query with concrete column comparisons (such as status = 'paid') and pick the matching dialect before re-analyzing.",
      "បញ្ចូលសំណួរពេញលេញដែលមានការប្រៀបធៀបជួរឈរច្បាស់លាស់ (ដូចជា status = 'paid') និងជ្រើសរើស dialect ត្រឹមត្រូវមុនដំណើរការម្ដងទៀត។",
    ],
    verifyLabel: ["Create index concurrently and inspect planner usage", "បង្កើតសន្ទស្សន៍ដោយមិនបិទការសរសេរ និងពិនិត្យផែនការ"],
    verifyCommand: 'psql "$DATABASE_URL" -c "CREATE INDEX CONCURRENTLY idx_orders_status_created ON orders (status, created_at);"',
  },

  "sql-execution-plan-analyzer": {
    nameKh: "កម្មវិធីវិភាគផែនការដំណើរការ SQL",
    overview: [
      "Parses real pasted execution plans from PostgreSQL, MySQL, Oracle DBMS_XPLAN, and SQL Server Showplan to pinpoint expensive scans, disk spills, and bad row estimates.",
      "ញែកផែនការដំណើរការពិតដែលបានបិទភ្ជាប់ពី PostgreSQL, MySQL, Oracle DBMS_XPLAN និង SQL Server Showplan ដើម្បីចង្អុលបង្ហាញការស្កេនធ្ងន់ និងការប៉ាន់ស្មានជួរដេកខុស។",
    ],
    purpose: [
      "Provide one unified diagnostic workspace for teams operating heterogeneous databases who need immediate highlights from raw engine plan dumps.",
      "ផ្ដល់កន្លែងវិភាគតែមួយសម្រាប់ក្រុមដែលប្រើមូលដ្ឋានទិន្នន័យច្រើនប្រភេទ ដើម្បីទាញយកចំណុចព្រមានសំខាន់ៗពីផែនការដើមភ្លាមៗ។",
    ],
    whenToUse: [
      "Paste real plan output captured during incident triage, regression testing, or cross-engine migration tuning.",
      "ប្រើនៅពេលបិទភ្ជាប់ផែនការពិតដែលស្រង់បានអំឡុងពេលដោះស្រាយបញ្ហាយឺត ការសាកល្បងកំណែថ្មី ឬការផ្ទេរម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ។",
    ],
    step: [
      "Paste the complete plan output into source, leave engine on auto or explicitly select postgresql, mysql, oracle, or sqlserver, and inspect parsed operators and warnings.",
      "បិទភ្ជាប់ផែនការពេញលេញក្នុង source ទុកជម្រើស engine ជា auto ឬជ្រើស postgresql, mysql, oracle ឬ sqlserver រួចពិនិត្យបញ្ជីប្រតិបត្តិការ និងការព្រមាន។",
    ],
    useCase: [
      "Comparing why a migrated billing query performs an index range scan on PostgreSQL while falling back to a full scan on MySQL.",
      "ប្រៀបធៀបមូលហេតុដែលសំណួរវិក្កយបត្រប្រើ index scan លើ PostgreSQL ប៉ុន្តែធ្លាក់ទៅ full scan លើ MySQL។",
    ],
    bestPractice: [
      "Capture plans with actual runtime counters (such as EXPLAIN ANALYZE or actual Showplan XML) rather than estimates alone whenever safe on staging.",
      "ស្រង់ផែនការដែលមានតួលេខដំណើរការពិត (ដូចជា EXPLAIN ANALYZE ឬ actual Showplan XML) ជំនួសការប៉ាន់ស្មានតែម្យ៉ាងនៅលើបរិស្ថានសាកល្បង។",
    ],
    security: [
      "Plan text and XML are parsed locally in browser memory with zero remote uploads, protecting internal table names and filter predicates.",
      "អត្ថបទ និង XML នៃផែនការត្រូវបានញែកក្នុងអង្គចងចាំកម្មវិធីរុករកផ្ទាល់ ដោយមិនផ្ទុកឡើងទៅម៉ាស៊ីនមេណាមួយឡើយ។",
    ],
    related: "postgresql-explain-analyzer",
    errorProblem: [
      "Auto-detection throws an unrecognized plan error when parsing the pasted text.",
      "ការកំណត់ម៉ាស៊ីនស្វ័យប្រវត្តិរាយការណ៍កំហុសថាមិនស្គាល់ទម្រង់ផែនការដែលបានបិទភ្ជាប់។",
    ],
    errorCause: [
      "The pasted excerpt is raw SQL rather than real EXPLAIN output, or headers and XML tags were truncated during copy-paste.",
      "អត្ថបទដែលបិទភ្ជាប់ជាកូដ SQL ធម្មតា មិនមែនលទ្ធផល EXPLAIN ពិត ឬត្រូវបានកាត់ក្បាល និងស្លាក XML ដាច់។",
    ],
    errorFix: [
      "Run EXPLAIN or Showplan on your engine, paste the complete output without trimming headers, and manually pick the target engine option if needed.",
      "ដំណើរការ EXPLAIN ឬ Showplan លើម៉ាស៊ីនរបស់អ្នក បិទភ្ជាប់លទ្ធផលពេញលេញ រួចជ្រើសជម្រើស engine ដោយផ្ទាល់បើចាំបាច់។",
    ],
    verifyLabel: ["Capture JSON execution plan in PostgreSQL", "ស្រង់ផែនការដំណើរការជា JSON ក្នុង PostgreSQL"],
    verifyCommand: 'psql "$DATABASE_URL" -Atc "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM invoices WHERE paid = false;"',
  },

  "postgresql-explain-analyzer": {
    nameKh: "កម្មវិធីវិភាគ PostgreSQL EXPLAIN",
    overview: [
      "Parses real pasted PostgreSQL EXPLAIN JSON or TEXT plans to flag large Seq Scan nodes, 10x+ planner row estimate mismatches, disk-spilling sorts, and temp block writes.",
      "ញែកផែនការ PostgreSQL EXPLAIN ពិតជាទម្រង់ JSON ឬ TEXT ដើម្បីរាយការណ៍ Seq Scan ធំ ភាពខុសគ្នាជួរដេកប៉ាន់ស្មានលើស 10 ដង ការតម្រៀបលើថាស និងការសរសេរ temp block។",
    ],
    purpose: [
      "Help PostgreSQL engineers rapidly identify stale statistics requiring ANALYZE, undersized work_mem settings, and missing selective indexes inside nested plan trees.",
      "ជួយវិស្វករ PostgreSQL រកឃើញស្ថិតិចាស់ដែលត្រូវការ ANALYZE ការកំណត់ work_mem តូចពេក និងសន្ទស្សន៍ដែលខ្វះក្នុងមែកធាងផែនការ។",
    ],
    whenToUse: [
      "Use after running EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) or standard EXPLAIN TEXT in psql, pgAdmin, or CI benchmark jobs.",
      "ប្រើបន្ទាប់ពីដំណើរការ EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ឬ EXPLAIN TEXT ក្នុង psql ឬការវាស់ល្បឿនស្វ័យប្រវត្តិ។",
    ],
    step: [
      "Paste the complete PostgreSQL EXPLAIN output (JSON array/object or indented TEXT lines) into source and review planningTimeMs, executionTimeMs, per-node timings, and warning alerts.",
      "បិទភ្ជាប់លទ្ធផល PostgreSQL EXPLAIN ពេញលេញ (JSON ឬ TEXT) ក្នុងប្រអប់ source រួចពិនិត្យពេលរៀបចំផែនការ ពេលដំណើរការ តម្លៃតាម node និងការព្រមាន។",
    ],
    useCase: [
      "Spotting a Sort node spilling 48 MB to disk and a 25x row misestimate on an events table after bulk ingestion.",
      "រកឃើញ Sort node ដែលហូរ 48 MB ទៅថាសរឹង និងការប៉ាន់ស្មានជួរដេកខុស 25 ដងលើតារាង events បន្ទាប់ពីបញ្ចូលទិន្នន័យច្រើន។",
    ],
    bestPractice: [
      "Always include BUFFERS and FORMAT JSON when gathering plans from PostgreSQL so I/O spills and exact nested loops are preserved accurately.",
      "តែងបន្ថែម BUFFERS និង FORMAT JSON ពេលស្រង់ផែនការពី PostgreSQL ដើម្បីរក្សាទិន្នន័យការអានថាស និងរង្វិលជុំបានច្បាស់លាស់។",
    ],
    security: [
      "Executes completely offline inside the browser; literal filter values embedded inside PostgreSQL Filter lines are never sent over the network.",
      "ដំណើរការក្រៅបណ្ដាញទាំងស្រុងក្នុងកម្មវិធីរុករក ដូច្នេះតម្លៃតម្រងក្នុងបន្ទាត់ Filter របស់ PostgreSQL មិនត្រូវបានបញ្ជូនចេញឡើយ។",
    ],
    related: "database-analyze-command-generator",
    errorProblem: [
      "The parser rejects the input as an invalid PostgreSQL EXPLAIN plan.",
      "កម្មវិធីញែកបដិសេធទិន្នន័យដោយចាត់ទុកថាមិនមែនជាផែនការ PostgreSQL EXPLAIN ត្រឹមត្រូវ។",
    ],
    errorCause: [
      "JSON output had psql table borders or row-count footers attached, or TEXT lines lacked standard (cost=.. rows=.. width=..) annotations.",
      "លទ្ធផល JSON មានបន្ទាត់ស៊ុមតារាង psql ឬបន្ទាត់ TEXT ខ្វះទម្រង់ (cost=.. rows=.. width=..)។",
    ],
    errorFix: [
      'Re-run psql with -Atc "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ..." so clean JSON without table borders is copied into source.',
      'ដំណើរការ psql ជាមួយ -Atc "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ..." ដើម្បីបាន JSON ស្អាតគ្មានស៊ុម រួចបិទភ្ជាប់ក្នុង source។',
    ],
    verifyLabel: ["Refresh table planner statistics and re-explain", "ធ្វើបច្ចុប្បន្នភាពស្ថិតិតារាង និងពិនិត្យផែនការឡើងវិញ"],
    verifyCommand: 'psql "$DATABASE_URL" -c "ANALYZE VERBOSE events;"',
  },

  "mysql-explain-analyzer": {
    nameKh: "កម្មវិធីវិភាគ MySQL EXPLAIN",
    overview: [
      "Parses real pasted MySQL EXPLAIN FORMAT=JSON and EXPLAIN FORMAT=TREE (or EXPLAIN ANALYZE) outputs to expose access_type=ALL table scans, filesorts, and temporary tables.",
      "ញែកផែនការ MySQL ពិតជាទម្រង់ EXPLAIN FORMAT=JSON និង EXPLAIN FORMAT=TREE (ឬ EXPLAIN ANALYZE) ដើម្បីបង្ហាញការស្កេន access_type=ALL, filesort និងតារាងបណ្តោះអាសន្ន។",
    ],
    purpose: [
      "Translate verbose MySQL query_block JSON structures and tree plans into a concise list of accessed tables, chosen indexes, examined rows, and performance red flags.",
      "បម្លែងរចនាសម្ព័ន្ធ JSON query_block ដ៏វែងរបស់ MySQL ទៅជាបញ្ជីសង្ខេបនៃតារាង សន្ទស្សន៍ដែលជ្រើស ចំនួនជួរដេកស្កេន និងចំណុចព្រមាន។",
    ],
    whenToUse: [
      "Use whenever investigating high CPU or Handler_read_rnd_next spikes in MySQL 8 or MariaDB after capturing EXPLAIN FORMAT=JSON or TREE output.",
      "ប្រើពេលស៊ើបអង្កេត CPU ខ្ពស់ ឬការស្កេនជួរដេកច្រើនលើ MySQL 8 ឬ MariaDB បន្ទាប់ពីស្រង់លទ្ធផល EXPLAIN FORMAT=JSON ឬ TREE។",
    ],
    step: [
      "Paste your real MySQL JSON or TREE plan directly into source and inspect each step's accessType, selected key, rowsExamined, filtered percentage, and warnings.",
      "បិទភ្ជាប់ផែនការ MySQL JSON ឬ TREE ពិតក្នុងប្រអប់ source រួចពិនិត្យ accessType, key ដែលបានប្រើ, rowsExamined, filtered និងការព្រមាន។",
    ],
    useCase: [
      "Detecting a missing composite index when a GROUP BY report shows access_type=ALL alongside using_filesort and using_temporary_table.",
      "រកឃើញការខ្វះសន្ទស្សន៍ផ្សំពេលរបាយការណ៍ GROUP BY បង្ហាញ access_type=ALL ជាមួយ using_filesort និង using_temporary_table។",
    ],
    bestPractice: [
      "Prefer EXPLAIN FORMAT=JSON or EXPLAIN ANALYZE over legacy tabular EXPLAIN so hidden ordering buffers, cost breakdowns, and filter selectivity remain visible.",
      "គួរប្រើ EXPLAIN FORMAT=JSON ឬ EXPLAIN ANALYZE ជំនួសតារាង EXPLAIN ចាស់ ដើម្បីមើលឃើញលម្អិតពី cost, filesort និងភាគរយតម្រង។",
    ],
    security: [
      "Parsing occurs exclusively inside your local browser session; MySQL query predicates and schema identifiers are never stored or logged remotely.",
      "ការញែកផែនការដំណើរការតែក្នុងកម្មវិធីរុករកផ្ទាល់ ដោយមិនរក្សាទុក ឬកត់ត្រាឈ្មោះតារាង និងតម្លៃសំណួរនៅខាងក្រៅឡើយ។",
    ],
    related: "sql-index-recommendation-tool",
    errorProblem: ["The analyzer reports an invalid MySQL EXPLAIN format error.", "កម្មវិធីរាយការណ៍ថាទម្រង់ MySQL EXPLAIN មិនត្រឹមត្រូវ។"],
    errorCause: [
      "Pasted text used the legacy ASCII pipe-table EXPLAIN output or included mysql CLI vertical headers like 'EXPLAIN: ' before the JSON brace.",
      "អត្ថបទដែលបិទភ្ជាប់ជាតារាងសញ្ញា | ចាស់ ឬមានបន្ទាត់ក្បាល 'EXPLAIN: ' ពី mysql CLI នៅមុខសញ្ញា { នៃ JSON។",
    ],
    errorFix: [
      'Export clean JSON with mysql -N -B -e "EXPLAIN FORMAT=JSON ..." or paste EXPLAIN FORMAT=TREE lines starting with -> into source.',
      'ទាញយក JSON ស្អាតតាម mysql -N -B -e "EXPLAIN FORMAT=JSON ..." ឬបិទភ្ជាប់បន្ទាត់ EXPLAIN FORMAT=TREE ដែលចាប់ផ្ដើមដោយ ->។',
    ],
    verifyLabel: ["Run MySQL EXPLAIN FORMAT=JSON from CLI", "ដំណើរការ MySQL EXPLAIN FORMAT=JSON ពីបន្ទាត់ពាក្យបញ្ជា"],
    verifyCommand:
      'mysql -u root -p -N -B -e "EXPLAIN FORMAT=JSON SELECT * FROM orders WHERE customer_id = 10 ORDER BY created_at DESC;" app_db',
  },

  "oracle-execution-plan-analyzer": {
    nameKh: "កម្មវិធីវិភាគផែនការដំណើរការ Oracle",
    overview: [
      "Parses real pasted Oracle DBMS_XPLAN tabular outputs to extract step IDs, operations, object names, cardinalities, and costs while flagging TABLE ACCESS FULL and MERGE JOIN CARTESIAN steps.",
      "ញែកលទ្ធផលតារាង Oracle DBMS_XPLAN ពិតដែលបានបិទភ្ជាប់ ដើម្បីស្រង់លេខជំហាន ប្រតិបត្តិការ ឈ្មោះវត្ថុ ចំនួនជួរដេក និងតម្លៃចំណាយ ព្រមទាំងព្រមាន TABLE ACCESS FULL និង MERGE JOIN CARTESIAN។",
    ],
    purpose: [
      "Give Oracle DBAs and application developers an instant breakdown of costly operations hidden deep inside multi-join DBMS_XPLAN.DISPLAY or DISPLAY_CURSOR tables.",
      "ជួយ DBA និងអ្នកអភិវឌ្ឍន៍ Oracle មើលឃើញភ្លាមៗនូវប្រតិបត្តិការចំណាយខ្ពស់ដែលលាក់ក្នុងតារាង DBMS_XPLAN.DISPLAY ឬ DISPLAY_CURSOR ដ៏វែង។",
    ],
    whenToUse: [
      "Use after executing EXPLAIN PLAN FOR or querying DBMS_XPLAN.DISPLAY_CURSOR on an Oracle 19c/21c/23ai database when diagnosing batch slowdowns.",
      "ប្រើបន្ទាប់ពីដំណើរការ EXPLAIN PLAN FOR ឬ DBMS_XPLAN.DISPLAY_CURSOR លើ Oracle 19c/21c/23ai ដើម្បីវិភាគដំណើរការបាច់ដែលយឺត។",
    ],
    step: [
      "Copy the full pipe-delimited DBMS_XPLAN table (including Id, Operation, Name, Rows, Bytes, Cost columns) into source and review parsed operations plus flagged warnings.",
      "ចម្លងតារាង DBMS_XPLAN ពេញលេញដែលខណ្ឌដោយសញ្ញា | (មានជួរឈរ Id, Operation, Name, Rows, Bytes, Cost) ចូលក្នុង source រួចពិនិត្យលទ្ធផល និងការព្រមាន។",
    ],
    useCase: [
      "Isolating an accidental MERGE JOIN CARTESIAN triggered by a missing join condition across a four-table ERP financial view.",
      "រកឃើញ MERGE JOIN CARTESIAN ដោយចៃដន្យដែលបង្កឡើងពីការភ្លេចលក្ខខណ្ឌ JOIN ក្នុង view ហិរញ្ញវត្ថុ ERP បួនតារាង។",
    ],
    bestPractice: [
      "Generate plans with DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST') so predicate info and runtime buffer reads accompany the parsed plan table.",
      "គួរបង្កើតផែនការដោយ DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST') ដើម្បីផ្ទៀងផ្ទាត់ស្ថិតិប្រតិបត្តិការពិតជាមួយតារាងផែនការ។",
    ],
    security: [
      "Operates locally in your browser with no external telemetry, keeping enterprise Oracle object names and financial schema details confidential.",
      "ដំណើរការផ្ទាល់ក្នុងកម្មវិធីរុករកដោយគ្មានការផ្ញើទិន្នន័យចេញក្រៅ ជួយរក្សាការសម្ងាត់ឈ្មោះតារាង និងរចនាសម្ព័ន្ធសហគ្រាស Oracle។",
    ],
    related: "sql-join-analyzer",
    errorProblem: [
      "No Oracle plan operations are extracted and an invalid DBMS_XPLAN error appears.",
      "មិនអាចស្រង់ប្រតិបត្តិការ Oracle បាន ហើយលេចឡើងកំហុស DBMS_XPLAN មិនត្រឹមត្រូវ។",
    ],
    errorCause: [
      "Line wrapping in SQL*Plus broke table rows across multiple lines, or pipe delimiters were stripped when copying from a spreadsheet or chat app.",
      "ការកាត់បន្ទាត់ក្នុង SQL*Plus បំបែកជួរតារាងជាច្រើនបន្ទាត់ ឬសញ្ញា | ត្រូវបានបាត់បង់ពេលចម្លង។",
    ],
    errorFix: [
      "Run SET LINESIZE 200 PAGESIZE 100 in sqlplus before selecting from DBMS_XPLAN.DISPLAY so each plan row stays intact on a single line.",
      "កំណត់ SET LINESIZE 200 PAGESIZE 100 ក្នុង sqlplus មុនទាញ DBMS_XPLAN.DISPLAY ដើម្បីឱ្យជួរនីមួយៗស្ថិតលើបន្ទាត់តែមួយ។",
    ],
    verifyLabel: ["Display Oracle execution plan via SQL*Plus", "បង្ហាញផែនការដំណើរការ Oracle តាម SQL*Plus"],
    verifyCommand:
      "sqlplus -s app_user@//localhost:1521/FREEPDB1 <<< \"SET LINESIZE 200\nEXPLAIN PLAN FOR SELECT * FROM invoices WHERE status = 'OPEN';\nSELECT * FROM TABLE(DBMS_XPLAN.DISPLAY);\"",
  },

  "sql-server-execution-plan-analyzer": {
    nameKh: "កម្មវិធីវិភាគផែនការដំណើរការ SQL Server",
    overview: [
      "Parses real pasted SQL Server Showplan XML (<RelOp> nodes) or SHOWPLAN_TEXT operator trees to highlight large Table/Clustered Index Scans and costly Key Lookup operations.",
      "ញែកផែនការ SQL Server ពិតជាទម្រង់ Showplan XML (<RelOp>) ឬ SHOWPLAN_TEXT ដើម្បីបង្ហាញ Table/Clustered Index Scan ធំ និង Key Lookup ដែលចំណាយខ្ពស់។",
    ],
    purpose: [
      "Let engineers inspect SQL Server .sqlplan XML files or text plans right in the browser without needing SSMS installed on macOS or Linux workstations.",
      "អនុញ្ញាតឱ្យវិស្វករពិនិត្យឯកសារ .sqlplan XML ឬផែនការអត្ថបទ SQL Server ផ្ទាល់ក្នុងកម្មវិធីរុករកដោយមិនចាំបាច់ដំឡើង SSMS។",
    ],
    whenToUse: [
      "Use when triaging slow T-SQL stored procedures, high logical reads, or bookmark lookups captured from Query Store or SET SHOWPLAN_XML ON.",
      "ប្រើពេលវិភាគ stored procedure T-SQL យឺត ការអានទំព័រច្រើន ឬ Key Lookup ដែលស្រង់ពី Query Store ឬ SET SHOWPLAN_XML ON។",
    ],
    step: [
      "Paste the Showplan XML document or |-- indented SHOWPLAN_TEXT lines into source, then inspect operatorCount, physicalOp, estimateRows, estimateSubtreeCost, and covering-index warnings.",
      "បិទភ្ជាប់ Showplan XML ឬបន្ទាត់ SHOWPLAN_TEXT ដែលមាន |-- ចូលក្នុង source រួចពិនិត្យ physicalOp, estimateRows, subtree cost និងការព្រមាន covering index។",
    ],
    useCase: [
      "Discovering a Key Lookup executing on 50,000 rows and eliminating it by adding non-key columns via CREATE INDEX ... INCLUDE (...).",
      "រកឃើញ Key Lookup ដែលដំណើរការលើ 50,000 ជួរដេក រួចលុបបំបាត់វាដោយបន្ថែមជួរឈរ INCLUDE ក្នុងសន្ទស្សន៍។",
    ],
    bestPractice: [
      "Capture actual execution plans via SET STATISTICS XML ON in staging so parameter sniffing and skewed estimates are checked alongside Showplan subtree costs.",
      "ស្រង់ផែនការពិតដោយ SET STATISTICS XML ON លើបរិស្ថានសាកល្បង ដើម្បីផ្ទៀងផ្ទាត់បញ្ហា parameter sniffing និងតម្លៃប៉ាន់ស្មាន។",
    ],
    security: [
      "All Showplan XML parsing happens locally in browser memory, preventing exposure of T-SQL parameters, column names, or server metadata.",
      "ការញែក Showplan XML ដំណើរការក្នុងអង្គចងចាំកម្មវិធីរុករកទាំងស្រុង ការពារកុំឱ្យលេចធ្លាយប៉ារ៉ាម៉ែត្រ T-SQL ឬទិន្នន័យម៉ាស៊ីនមេ។",
    ],
    related: "sql-execution-plan-analyzer",
    errorProblem: ["The tool fails with an invalid SQL Server Showplan error.", "ឧបករណ៍បង្ហាញកំហុសថា Showplan របស់ SQL Server មិនត្រឹមត្រូវ។"],
    errorCause: [
      "The pasted XML lacks <RelOp> operator tags, or text output did not include the standard |-- operator tree markers.",
      "ឯកសារ XML ខ្វះស្លាក <RelOp> ឬអត្ថបទផែនការគ្មានសញ្ញា |-- បង្ហាញមែកធាងប្រតិបត្តិការ។",
    ],
    errorFix: [
      "Save the plan as .sqlplan XML from SSMS/Query Store or capture it using SET SHOWPLAN_TEXT ON in sqlcmd before pasting into source.",
      "រក្សាទុកផែនការជា .sqlplan XML ពី SSMS/Query Store ឬស្រង់ដោយ SET SHOWPLAN_TEXT ON តាម sqlcmd មុនបិទភ្ជាប់ក្នុង source។",
    ],
    verifyLabel: ["Capture SQL Server text execution plan with sqlcmd", "ស្រង់ផែនការអត្ថបទ SQL Server តាម sqlcmd"],
    verifyCommand:
      'sqlcmd -S localhost -U sa -d AppDb -Q "SET SHOWPLAN_TEXT ON; GO SELECT Id, Total FROM dbo.Orders WHERE CustomerId = 42; GO"',
  },

  "sql-slow-query-analyzer": {
    nameKh: "កម្មវិធីវិភាគសំណួរ SQL យឺត",
    overview: [
      "Combines static SQL anti-pattern detection with an optional observed runtime from your slow query log to prioritize remediation before running live EXPLAIN diagnostics.",
      "រួមបញ្ចូលការវិភាគឋិតិវន្តរកលំនាំយឺតជាមួយរយៈពេលដំណើរការពិតពីកំណត់ហេតុ slow query ដើម្បីរៀបអាទិភាពកែលម្អមុនដំណើរការ EXPLAIN ផ្ទាល់។",
    ],
    purpose: [
      "Bridge the gap between raw slow-query log alerts (pg_stat_statements, MySQL slow_query_log) and concrete SQL rewrite candidates across multi-statement batches.",
      "ភ្ជាប់ការជូនដំណឹងពីកំណត់ហេតុសំណួរយឺត (pg_stat_statements, slow_query_log) ទៅកាន់ជំហានកែសំណួរជាក់ស្ដែងសម្រាប់ពាក្យបញ្ជាច្រើន។",
    ],
    whenToUse: [
      "Use right after paging on latency alerts when you have a slow query snippet and its measured millisecond duration from APM or database logs.",
      "ប្រើភ្លាមៗក្រោយទទួលការជូនដំណឹងភាពយឺត ពេលអ្នកមានអត្ថបទសំណួរ និងរយៈពេលដំណើរការគិតជាមិល្លីវិនាទីពី APM ឬកំណត់ហេតុ។",
    ],
    step: [
      "Paste the slow SQL script into source, set dialect to your database engine, optionally enter the logged runtime in observedDurationMs, and review the static findings plus follow-up plan instructions.",
      "បិទភ្ជាប់សំណួរយឺតក្នុង source ជ្រើស dialect របស់ម៉ាស៊ីនអ្នក បញ្ចូលរយៈពេលពិតក្នុង observedDurationMs (ជាជម្រើស) រួចពិនិត្យលទ្ធផលវិភាគឋិតិវន្ត។",
    ],
    useCase: [
      "Triaging a 3,850 ms checkout query from pg_stat_statements and immediately spotting an unindexed ORDER BY RANDOM() and deep OFFSET.",
      "វិភាគសំណួរទូទាត់ដែលចំណាយ 3,850 ms ពី pg_stat_statements ហើយរកឃើញ ORDER BY RANDOM() និង OFFSET ជ្រៅភ្លាមៗ។",
    ],
    bestPractice: [
      "Remember that static checks cannot detect lock waits, I/O saturation, or table bloat; always follow up by pasting a real EXPLAIN (ANALYZE, BUFFERS) output into the plan analyzer.",
      "ការវិភាគឋិតិវន្តមិនអាចឃើញការរង់ចាំសោ ឬភាពពេញថាសឡើយ ដូច្នេះតែងបន្តផ្ទៀងផ្ទាត់ដោយ EXPLAIN (ANALYZE, BUFFERS) ពិតជានិច្ច។",
    ],
    security: [
      "Slow-query snippets and durations stay inside your local browser session and are never uploaded to external logging or telemetry backends.",
      "អត្ថបទសំណួរយឺត និងរយៈពេលដំណើរការស្ថិតនៅតែក្នុងកម្មវិធីរុករកផ្ទាល់ ដោយមិនផ្ទុកឡើងទៅប្រព័ន្ធកំណត់ហេតុខាងក្រៅឡើយ។",
    ],
    related: "sql-query-optimization-analyzer",
    errorProblem: [
      "Zero static findings are reported even though observedDurationMs is several seconds.",
      "គ្មានលំនាំខុសឋិតិវន្តត្រូវបានរាយការណ៍ ទោះបី observedDurationMs យូរច្រើនវិនាទីក៏ដោយ។",
    ],
    errorCause: [
      "Latency originates from runtime conditions—missing indexes, lock contention, cold cache, or huge row volume—rather than lexical SQL anti-patterns.",
      "ភាពយឺតបណ្ដាលមកពីស្ថានភាពដំណើរការពិត ដូចជាខ្វះសន្ទស្សន៍ ការជាប់សោ ឬបរិមាណជួរដេកធំ មិនមែនលំនាំអក្សរ SQL ទេ។",
    ],
    errorFix: [
      "Run EXPLAIN (ANALYZE, BUFFERS) on the target database and inspect the live plan with the Execution Plan Analyzer or Lock Analyzer.",
      "ដំណើរការ EXPLAIN (ANALYZE, BUFFERS) លើមូលដ្ឋានទិន្នន័យគោលដៅ រួចពិនិត្យផែនការពិតក្នុងកម្មវិធីវិភាគផែនការ ឬកម្មវិធីវិភាគសោ។",
    ],
    verifyLabel: ["Query top slow statements in PostgreSQL", "ពិនិត្យសំណួរយឺតបំផុតក្នុង PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SELECT round(mean_exec_time::numeric, 2) AS avg_ms, calls, left(query, 80) FROM pg_stat_statements ORDER BY mean_exec_time DESC LIMIT 10;"',
  },

  "sql-join-analyzer": {
    nameKh: "កម្មវិធីវិភាគ SQL JOIN",
    overview: [
      "Statically parses every JOIN clause in a pasted SQL statement to list join types, target tables, line numbers, and missing ON/USING predicates that risk Cartesian row explosions.",
      "វិភាគឋិតិវន្តរាល់ផ្នែក JOIN ក្នុង SQL ដែលបិទភ្ជាប់ ដើម្បីរាយប្រភេទ JOIN តារាងគោលដៅ លេខបន្ទាត់ និងការខ្វះលក្ខខណ្ឌ ON/USING ដែលបង្កផលគុណ Cartesian។",
    ],
    purpose: [
      "Prevent accidental cross joins, ambiguous natural joins, and unguarded multi-table links from inflating memory usage and returning duplicate rows.",
      "ការពារកុំឱ្យ CROSS JOIN ដោយចៃដន្យ NATURAL JOIN មិនច្បាស់លាស់ និងការភ្ជាប់តារាងខ្វះលក្ខខណ្ឌ ធ្វើឱ្យផ្ទុះជួរដេកស្ទួន និងអស់អង្គចងចាំ។",
    ],
    whenToUse: [
      "Use when auditing complex analytics queries, reporting views, or multi-table migrations containing three or more joined relations.",
      "ប្រើពេលត្រួតពិនិត្យសំណួរវិភាគស្មុគស្មាញ view របាយការណ៍ ឬការភ្ជាប់តារាងចាប់ពីបីឡើងទៅ។",
    ],
    step: [
      "Paste the multi-table query into source, select the appropriate dialect, and examine the joins inventory plus warnings for CROSS joins or missing ON/USING clauses.",
      "បិទភ្ជាប់សំណួរភ្ជាប់តារាងក្នុង source ជ្រើស dialect ត្រឹមត្រូវ រួចពិនិត្យតារាង JOIN និងការព្រមានសម្រាប់ CROSS JOIN ឬការខ្វះ ON/USING។",
    ],
    useCase: [
      "Auditing a 7-table warehouse view where a forgotten ON predicate on a dim_region join multiplied revenue totals by 40x.",
      "ត្រួតពិនិត្យ view ឃ្លាំងទិន្នន័យ 7 តារាង ដែលការភ្លេចលក្ខខណ្ឌ ON លើ dim_region បានគុណតួលេខចំណូលឡើង 40 ដង។",
    ],
    bestPractice: [
      "Use explicit ANSI JOIN ... ON syntax, verify foreign key columns on both sides are indexed, and confirm the optimizer chooses hash or merge joins over nested loops on large tables.",
      "ប្រើវាក្យសម្ពន្ធ ANSI JOIN ... ON ច្បាស់លាស់ ធានាថាជួរឈរភ្ជាប់មានសន្ទស្សន៍ និងផ្ទៀងផ្ទាត់ប្រភេទ join ក្នុង EXPLAIN។",
    ],
    security: [
      "Static tokenization runs entirely inside your browser; table relationships and proprietary schema designs stay private.",
      "ការញែកសញ្ញាឋិតិវន្តដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករក រក្សាការសម្ងាត់ទំនាក់ទំនងតារាង និងរចនាសម្ព័ន្ធទិន្នន័យរបស់អ្នក។",
    ],
    related: "sql-join-visualizer",
    errorProblem: [
      "Comma-separated joins in the FROM clause are not flagged in the joins list.",
      "ការភ្ជាប់តារាងដោយសញ្ញាក្បៀសក្នុង FROM មិនបង្ហាញក្នុងបញ្ជី joins ទេ។",
    ],
    errorCause: [
      "The static scanner inspects explicit JOIN keywords rather than legacy ANSI-89 comma joins inside FROM table_a, table_b.",
      "កម្មវិធីវិភាគឋិតិវន្តស្វែងរកពាក្យគន្លឹះ JOIN ច្បាស់លាស់ មិនមែនការភ្ជាប់ដោយក្បៀសបែប ANSI-89 ចាស់ទេ។",
    ],
    errorFix: [
      "Rewrite legacy FROM a, b WHERE a.id = b.a_id queries into explicit INNER JOIN ... ON predicates and re-run the analyzer.",
      "កែសំណួរ FROM a, b ចាស់ទៅជា INNER JOIN ... ON ច្បាស់លាស់ រួចដំណើរការវិភាគម្ដងទៀត។",
    ],
    verifyLabel: ["Verify join strategy and row amplification with EXPLAIN", "ផ្ទៀងផ្ទាត់យុទ្ធសាស្ត្រ JOIN និងចំនួនជួរដេកដោយ EXPLAIN"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "EXPLAIN (ANALYZE) SELECT o.id, c.email FROM orders o INNER JOIN customers c ON c.id = o.customer_id;"',
  },

  "sql-subquery-analyzer": {
    nameKh: "កម្មវិធីវិភាគ SQL Subquery",
    overview: [
      "Statically locates every nested (SELECT ...) block in your SQL, classifies it as an IN subquery, EXISTS check, derived table, or scalar expression, and suggests decorrelation strategies.",
      "វិភាគឋិតិវន្តរករាល់ប្លុក (SELECT ...) ជាន់ក្នុង SQL ដោយបែងចែកជា IN, EXISTS, derived table ឬ scalar subquery ព្រមទាំងណែនាំវិធីបម្លែងឱ្យលឿនជាងមុន។",
    ],
    purpose: [
      "Spot correlated scalar subqueries in SELECT lists and large nullable IN subqueries that degrade into repeated per-row lookups when planners cannot flatten them.",
      "រកឃើញ scalar subquery ក្នុងបញ្ជី SELECT និង IN subquery ធំដែលអាចដំណើរការម្ដងក្នុងមួយជួរដេក នៅពេល planner មិនអាចបំបែកវាបាន។",
    ],
    whenToUse: [
      "Use when refactoring legacy reporting SQL filled with nested SELECT expressions or deciding whether to convert subqueries into CTEs, EXISTS, or LEFT JOINs.",
      "ប្រើពេលកែលម្អសំណួររបាយការណ៍ចាស់ដែលមាន SELECT ជាន់ច្រើនកម្រិត ឬសម្រេចចិត្តប្ដូរទៅ CTE, EXISTS ឬ LEFT JOIN។",
    ],
    step: [
      "Paste the nested query into source, choose your SQL dialect, and inspect each item's line number, classified context, and rewrite advice.",
      "បិទភ្ជាប់សំណួរដែលមាន subquery ក្នុង source ជ្រើស dialect ត្រឹមត្រូវ រួចពិនិត្យលេខបន្ទាត់ ប្រភេទ context និងការណែនាំកែលម្អ។",
    ],
    useCase: [
      "Replacing three correlated scalar subqueries inside a SELECT clause with a single grouped CTE joined once per customer.",
      "ជំនួស scalar subquery បីក្នុងផ្នែក SELECT ដោយ CTE ដាក់ក្រុមតែមួយដែលភ្ជាប់ម្ដងសម្រាប់អតិថិជនម្នាក់ៗ។",
    ],
    bestPractice: [
      "After converting a correlated subquery into a CTE or JOIN, always check EXPLAIN ANALYZE because modern optimizers already decorrelate simple EXISTS patterns automatically.",
      "ក្រោយបម្លែង subquery ទៅ CTE ឬ JOIN សូមផ្ទៀងផ្ទាត់ជាមួយ EXPLAIN ANALYZE ព្រោះ optimizer ទំនើបអាចកែលម្អ EXISTS ខ្លះដោយស្វ័យប្រវត្តិ។",
    ],
    security: [
      "Lexical inspection executes locally inside your browser without transmitting SQL text or embedded filter literals to any server.",
      "ការវិភាគវាក្យសម្ពន្ធដំណើរការផ្ទាល់ក្នុងកម្មវិធីរុករក ដោយមិនបញ្ជូនអត្ថបទ SQL ឬតម្លៃតម្រងទៅម៉ាស៊ីនមេណាមួយឡើយ។",
    ],
    related: "cte-query-generator",
    errorProblem: [
      "A subquery nested inside a WITH CTE definition is categorized as a scalar/expression subquery.",
      "Subquery ក្នុងការកំណត់ WITH CTE ត្រូវបានចាត់ថ្នាក់ជា scalar ឬ expression subquery។",
    ],
    errorCause: [
      "The static token classifier checks the keyword immediately preceding (SELECT ...), which for CTEs is AS rather than FROM or EXISTS.",
      "កម្មវិធីចាត់ថ្នាក់ឋិតិវន្តពិនិត្យពាក្យគន្លឹះភ្លាមៗនៅមុខ (SELECT ...) ដែលសម្រាប់ CTE គឺពាក្យ AS មិនមែន FROM ឬ EXISTS ទេ។",
    ],
    errorFix: [
      "Review the reported line number to distinguish top-level WITH cte AS (SELECT ...) definitions from true SELECT-list scalar subqueries.",
      "ពិនិត្យលេខបន្ទាត់ដែលបានរាយការណ៍ ដើម្បីបែងចែករវាងនិយមន័យ WITH cte AS (SELECT ...) និង scalar subquery ពិតប្រាកដក្នុងបញ្ជី SELECT។",
    ],
    verifyLabel: ["Compare subquery vs EXISTS plan in PostgreSQL", "ប្រៀបធៀបផែនការ subquery និង EXISTS លើ PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "EXPLAIN (ANALYZE) SELECT c.id FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);"',
  },

  "sql-query-anti-pattern-detector": {
    nameKh: "កម្មវិធីរកលំនាំខុសក្នុងសំណួរ SQL",
    overview: [
      "Runs a static pass/fail rule audit over pasted SQL to flag anti-patterns including SELECT *, leading-wildcard LIKE, non-sargable WHERE functions, deep OFFSET, ORDER BY RANDOM(), and NOT IN subqueries.",
      "ដំណើរការការត្រួតពិនិត្យច្បាប់ឋិតិវន្ត (pass/fail) លើ SQL ដើម្បីរកលំនាំខុសដូចជា SELECT *, LIKE '%...', អនុគមន៍ក្នុង WHERE, OFFSET ជ្រៅ, ORDER BY RANDOM() និង NOT IN subquery។",
    ],
    purpose: [
      "Provide a quick deterministic quality gate for developers and code reviewers to catch maintainability and performance traps before merging SQL changes.",
      "ផ្ដល់របាំងត្រួតពិនិត្យគុណភាពរហ័សសម្រាប់អ្នកអភិវឌ្ឍន៍ និងអ្នកពិនិត្យកូដ ដើម្បីចាប់អន្ទាក់ប្រសិទ្ធភាពមុនបញ្ចូលកូដ SQL។",
    ],
    whenToUse: [
      "Use during code review, SQL onboarding workshops, or pre-merge checks on hand-written DAO queries and reporting scripts.",
      "ប្រើអំឡុងពេលពិនិត្យកូដ ការបណ្តុះបណ្តាល SQL ឬការត្រួតពិនិត្យមុន merge សម្រាប់សំណួរ DAO និងរបាយការណ៍។",
    ],
    step: [
      "Paste one or more SQL statements into source, pick the matching database engine in dialect, and verify whether passed is true or address each error/warning code listed in findings.",
      "បិទភ្ជាប់ពាក្យបញ្ជា SQL ក្នុង source ជ្រើស dialect ម៉ាស៊ីនគោលដៅ រួចពិនិត្យស្ថានភាព passed និងដោះស្រាយកូដព្រមាននីមួយៗក្នុង findings។",
    ],
    useCase: [
      "Catching NOT IN (SELECT user_id FROM banned_users) that silently returns zero rows whenever banned_users.user_id contains a NULL value.",
      "ចាប់បាន NOT IN (SELECT user_id FROM banned_users) ដែលអាចត្រឡប់លទ្ធផលទទេស្ងាត់ៗពេលជួរឈរ user_id មានតម្លៃ NULL។",
    ],
    bestPractice: [
      "Eliminate error-level anti-patterns like ORDER BY RAND() immediately and evaluate info-level items like OR predicates against live planner behavior.",
      "លុបបំបាត់លំនាំកម្រិត error ដូចជា ORDER BY RAND() ជាបន្ទាន់ ហើយផ្ទៀងផ្ទាត់លំនាំកម្រិត info ដូចជា OR ជាមួយផែនការពិត។",
    ],
    security: [
      "Heuristic rule matching runs locally in your browser without sending SQL code, table names, or business logic to remote endpoints.",
      "ការផ្ទៀងផ្ទាត់ច្បាប់ឋិតិវន្តដំណើរការផ្ទាល់ក្នុងកម្មវិធីរុករក ដោយមិនបញ្ជូនកូដ SQL ឬឈ្មោះតារាងទៅខាងក្រៅឡើយ។",
    ],
    related: "sql-linter",
    errorProblem: [
      "An OR predicate inside a harmless status check triggers an info finding.",
      "លក្ខខណ្ឌ OR ក្នុងការពិនិត្យស្ថានភាពធម្មតាបង្ហាញការជូនដំណឹងកម្រិត info។",
    ],
    errorCause: [
      "Static regex checks cannot tell whether an OR spans two separate columns or targets a single indexed column that can be written with IN (...).",
      "ការពិនិត្យឋិតិវន្តមិនអាចដឹងថា OR ស្ថិតលើជួរឈរពីរផ្សេងគ្នា ឬលើជួរឈរតែមួយដែលគួរប្រើ IN (...) ឡើយ។",
    ],
    errorFix: [
      "Collapse same-column OR checks into status IN ('open', 'pending') or confirm via EXPLAIN that the planner uses a BitmapOr index scan.",
      "បង្រួម OR លើជួរឈរដូចគ្នាទៅជា status IN ('open', 'pending') ឬផ្ទៀងផ្ទាត់ក្នុង EXPLAIN ថាប្រើ BitmapOr index scan។",
    ],
    verifyLabel: ["Test NOT EXISTS rewrite in MySQL CLI", "សាកល្បងការសរសេរឡើងវិញ NOT EXISTS លើ MySQL CLI"],
    verifyCommand:
      'mysql -u root -p -e "EXPLAIN SELECT u.id FROM users u WHERE NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = u.id);" app_db',
  },

  "sql-n-plus-1-query-pattern-analyzer": {
    nameKh: "កម្មវិធីវិភាគលំនាំសំណួរ SQL N+1",
    overview: [
      "Performs static log pattern analysis by normalizing literal strings and numbers in pasted SQL logs into fingerprints and flagging repeated query shapes exceeding your threshold.",
      "អនុវត្តការវិភាគលំនាំកំណត់ហេតុឋិតិវន្ត ដោយបម្លែងតម្លៃអក្សរ និងលេខក្នុងកំណត់ហេតុ SQL ទៅជា fingerprint រួចសម្គាល់សំណួរដែលដំណើរការដដែលៗលើសកម្រិតកំណត់។",
    ],
    purpose: [
      "Detect ORM lazy-loading loops (Hibernate, Prisma, ActiveRecord, SQLAlchemy) that fire hundreds of identical single-row SELECT statements for one HTTP request.",
      "រកឃើញរង្វិលជុំ lazy-loading របស់ ORM (Hibernate, Prisma, ActiveRecord, SQLAlchemy) ដែលបាញ់ SELECT មួយជួរដេកដដែលៗរាប់រយដងក្នុងសំណើ HTTP តែមួយ។",
    ],
    whenToUse: [
      "Use when profiling API endpoints that execute surprisingly fast individual SQL statements yet still suffer high total response latency.",
      "ប្រើពេលវិភាគ API ដែលសំណួរ SQL នីមួយៗលឿន ប៉ុន្តែរយៈពេលឆ្លើយតបសរុបយឺតខ្លាំងដោយសារចំនួនសំណួរច្រើនពេក។",
    ],
    step: [
      "Paste raw SQL query log lines from a single request trace into source, adjust repeatThreshold (default 3) to control sensitivity, and inspect nPlusOneSuspects sorted by execution frequency.",
      "បិទភ្ជាប់បន្ទាត់កំណត់ហេតុ SQL ពីសំណើតែមួយក្នុង source កែសម្រួល repeatThreshold (លំនាំដើម 3) រួចពិនិត្យបញ្ជី nPlusOneSuspects តាមចំនួនដងខ្ពស់បំផុត។",
    ],
    useCase: [
      "Capturing Hibernate show_sql output for GET /api/orders and identifying 120 identical SELECT * FROM order_items WHERE order_id = ? calls.",
      "វិភាគកំណត់ហេតុ Hibernate show_sql សម្រាប់ GET /api/orders ហើយរកឃើញការហៅ SELECT * FROM order_items WHERE order_id = ? ដដែលៗ 120 ដង។",
    ],
    bestPractice: [
      "Eliminate flagged loops with eager JOIN FETCH, DataLoader batching, or WHERE parent_id IN (...), and add automated query-count assertions in integration tests.",
      "ដោះស្រាយរង្វិលជុំដែលរកឃើញដោយប្រើ JOIN FETCH, DataLoader ឬ WHERE parent_id IN (...) ព្រមទាំងដាក់ការត្រួតពិនិត្យចំនួនសំណួរក្នុងតេស្ត។",
    ],
    security: [
      "Log lines are fingerprinted purely inside local browser memory, ensuring user IDs, emails, and request traces never leave your machine.",
      "ការបង្កើត fingerprint ពីកំណត់ហេតុដំណើរការតែក្នុងអង្គចងចាំកម្មវិធីរុករក ធានាថាអត្តសញ្ញាណអ្នកប្រើ និងទិន្នន័យសំណើមិនចេញក្រៅឧបករណ៍ឡើយ។",
    ],
    related: "sql-slow-query-analyzer",
    errorProblem: [
      "The report shows zero totalQueriesParsed even though log lines were pasted.",
      "របាយការណ៍បង្ហាញ totalQueriesParsed ស្មើសូន្យ ទោះបីបានបិទភ្ជាប់បន្ទាត់កំណត់ហេតុហើយក៏ដោយ។",
    ],
    errorCause: [
      "Pasted log lines only contain stack traces, timestamps, or parameter bindings without SELECT, INSERT, UPDATE, or DELETE keywords on the same line.",
      "បន្ទាត់កំណត់ហេតុមានតែពេលវេលា ឬតម្លៃប៉ារ៉ាម៉ែត្រ ដោយគ្មានពាក្យគន្លឹះ SELECT, INSERT, UPDATE ឬ DELETE លើបន្ទាត់នោះ។",
    ],
    errorFix: [
      "Enable single-line SQL logging in your framework or filter the log file for lines containing SQL statements before pasting into source.",
      "បើកការកត់ត្រា SQL ក្នុងមួយបន្ទាត់ ឬត្រងយកតែបន្ទាត់ដែលមានពាក្យបញ្ជា SQL មុនបិទភ្ជាប់ក្នុង source។",
    ],
    verifyLabel: ["Check repeated high-call queries in PostgreSQL", "ពិនិត្យសំណួរដែលត្រូវបានហៅច្រើនដងក្នុង PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SELECT calls, round(total_exec_time::numeric, 1) AS total_ms, left(query, 90) FROM pg_stat_statements ORDER BY calls DESC LIMIT 10;"',
  },

  "sql-pagination-optimization-generator": {
    nameKh: "កម្មវិធីបង្កើតការបង្កើនប្រសិទ្ធភាព Pagination SQL",
    overview: [
      "Generates dialect-specific keyset (seek) pagination SQL alongside a matching descending composite index to replace slow O(offset) scans on deep result pages.",
      "បង្កើតពាក្យបញ្ជា SQL keyset (seek) pagination តាមភាសាមូលដ្ឋានទិន្នន័យ រួមជាមួយសន្ទស្សន៍ផ្សំ DESC ដើម្បីជំនួសការស្កេន OFFSET ដ៏យឺតលើទំព័រជ្រៅ។",
    ],
    purpose: [
      "Keep feed, audit log, and infinite-scroll queries running in constant index-seek time even when users or background jobs paginate past millions of rows.",
      "រក្សាសំណួរទំព័រព័ត៌មាន កំណត់ហេតុ និងការរមូរគ្មានទីបញ្ចប់ឱ្យលឿនថេរតាម index seek ទោះឆ្លងកាត់រាប់លានជួរដេកក៏ដោយ។",
    ],
    whenToUse: [
      "Use when replacing LIMIT ... OFFSET 50000 endpoints, exporting large datasets in batches, or designing cursor-based REST and GraphQL APIs.",
      "ប្រើពេលជំនួស API ដែលប្រើ LIMIT ... OFFSET 50000 ការទាញទិន្នន័យធំជាក្រុម ឬរចនា cursor API។",
    ],
    step: [
      "Choose your SQL dialect, enter tableName, primary sortColumn, unique tieBreakerColumn, and pageSize, then copy the generated composite CREATE INDEX and seek-predicate SELECT query.",
      "ជ្រើស dialect បញ្ចូល tableName, ជួរឈរតម្រៀប sortColumn, ជួរឈរសោតែមួយគត់ tieBreakerColumn និង pageSize រួចចម្លងសន្ទស្សន៍ និងសំណួរ seek pagination។",
    ],
    useCase: [
      "Converting a sluggish activity-log endpoint on an events table to paginate deterministically by (created_at DESC, id DESC) with 25 rows per page.",
      "បម្លែង API កំណត់ហេតុសកម្មភាពលើតារាង events ឱ្យបែងចែកទំព័រតាម (created_at DESC, id DESC) ច្បាស់លាស់ 25 ជួរដេកក្នុងមួយទំព័រ។",
    ],
    bestPractice: [
      "Always pair a non-unique timestamp sortColumn with a unique NOT NULL tieBreakerColumn (such as primary key id) and bind :last_sort_val and :last_id as parameters.",
      "តែងភ្ជាប់ជួរឈរពេលវេលាជាមួយជួរឈរសោតែមួយគត់ NOT NULL (ដូចជា id) ហើយបញ្ជូន :last_sort_val និង :last_id ជាប៉ារ៉ាម៉ែត្រ bind។",
    ],
    security: [
      "DDL and query generation run locally in the browser; table identifiers are quoted safely per dialect and runtime cursor values should always be bound via prepared statements.",
      "ការបង្កើត DDL និងសំណួរដំណើរការផ្ទាល់ក្នុងកម្មវិធីរុករក ដោយដាក់សញ្ញាសម្រង់សុវត្ថិភាពលើឈ្មោះតារាង និងណែនាំឱ្យប្រើ prepared statements សម្រាប់តម្លៃ cursor។",
    ],
    related: "pagination-query-generator",
    errorProblem: ["Rows appear duplicated or skipped between consecutive cursor pages.", "ជួរដេកលេចឡើងស្ទួន ឬរំលងរវាងទំព័រ cursor ជាប់គ្នា។"],
    errorCause: [
      "The tieBreakerColumn is not unique or allows NULLs, or the API omitted the secondary equality branch when passing cursor values.",
      "ជួរឈរ tieBreakerColumn មិនមានតម្លៃតែមួយគត់ ឬមាន NULL ឬ API មិនបានបញ្ជូនតម្លៃចុងក្រោយនៃជួរឈរទាំងពីរ។",
    ],
    errorFix: [
      "Set tieBreakerColumn to a NOT NULL unique primary key, encode both last sort and tie-breaker values in an opaque cursor token, and match the index sort order.",
      "កំណត់ tieBreakerColumn ជា primary key NOT NULL តែមួយគត់ ហើយបញ្ជូនតម្លៃចុងក្រោយទាំងពីរជាមួយលំដាប់សន្ទស្សន៍ដូចគ្នា។",
    ],
    verifyLabel: ["Confirm index-only seek without offset discard", "ផ្ទៀងផ្ទាត់ index seek ដោយមិនរំលងជួរដេក OFFSET"],
    verifyCommand:
      "psql \"$DATABASE_URL\" -c \"EXPLAIN (ANALYZE) SELECT id, created_at FROM events WHERE (created_at < '2026-12-01') OR (created_at = '2026-12-01' AND id < 9000) ORDER BY created_at DESC, id DESC LIMIT 25;\"",
  },

  "sql-index-usage-analyzer": {
    nameKh: "កម្មវិធីវិភាគការប្រើប្រាស់សន្ទស្សន៍ SQL",
    overview: [
      "Performs static schema DDL analysis on pasted CREATE TABLE and CREATE INDEX definitions to uncover redundant left-prefix indexes and secondary indexes duplicating the PRIMARY KEY.",
      "អនុវត្តការវិភាគឋិតិវន្តលើស្គ្រីប DDL (CREATE TABLE និង CREATE INDEX) ដើម្បីរកសន្ទស្សន៍បុព្វបទស្ទួន និងសន្ទស្សន៍បន្ទាប់បន្សំដែលស្ទួនជាមួយ PRIMARY KEY។",
    ],
    purpose: [
      "Eliminate wasted disk storage, slower INSERT/UPDATE writes, and unnecessary vacuum or buffer-pool churn caused by overlapping B-tree indexes.",
      "កាត់បន្ថយការខ្ជះខ្ជាយទំហំថាស ភាពយឺតពេល INSERT/UPDATE និងបន្ទុក buffer pool ដែលបង្កឡើងដោយសន្ទស្សន៍ B-tree ត្រួតស៊ីគ្នា។",
    ],
    whenToUse: [
      "Use during schema cleanup sprints, after dumping DDL with pg_dump --schema-only or mysqldump --no-data, and before adding new composite indexes.",
      "ប្រើអំឡុងពេលសម្អាត schema បន្ទាប់ពីទាញ DDL ដោយ pg_dump --schema-only ឬ mysqldump --no-data និងមុនបន្ថែមសន្ទស្សន៍ផ្សំថ្មី។",
    ],
    step: [
      "Paste your schema DDL containing table and index definitions into source, choose the matching dialect, and inspect tablesAnalyzed, indexesAnalyzed, and every item in redundantFindings.",
      "បិទភ្ជាប់ DDL ដែលមានតារាង និងសន្ទស្សន៍ក្នុង source ជ្រើស dialect ត្រឹមត្រូវ រួចពិនិត្យចំនួនតារាង សន្ទស្សន៍ និងបញ្ជី redundantFindings។",
    ],
    useCase: [
      "Finding that non-unique idx_orders_customer (customer_id) is fully covered by composite idx_orders_customer_created (customer_id, created_at).",
      "រកឃើញថា idx_orders_customer (customer_id) ដែលមិនមែន UNIQUE ត្រូវបានគ្របដណ្ដប់ទាំងស្រុងដោយ idx_orders_customer_created (customer_id, created_at)។",
    ],
    bestPractice: [
      "Pair static DDL redundancy checks with live scan counters (pg_stat_user_indexes or sys.dm_db_index_usage_stats) over a full billing cycle before dropping any index in production.",
      "ផ្សំការវិភាគ DDL ឋិតិវន្តជាមួយស្ថិតិប្រើប្រាស់ពិត (pg_stat_user_indexes ឬ sys.dm_db_index_usage_stats) ពេញមួយវដ្ដអាជីវកម្ម មុនលុបសន្ទស្សន៍លើផលិតកម្ម។",
    ],
    security: [
      "DDL parsing runs purely inside your browser so internal table structures and indexing architecture remain strictly private.",
      "ការញែក DDL ដំណើរការតែក្នុងកម្មវិធីរុករកផ្ទាល់ ធ្វើឱ្យរចនាសម្ព័ន្ធតារាង និងសន្ទស្សន៍ផ្ទៃក្នុងរបស់អ្នកមានសុវត្ថិភាព។",
    ],
    related: "drop-index-generator",
    errorProblem: ["Known duplicate indexes are missing from redundantFindings.", "សន្ទស្សន៍ស្ទួនដែលអ្នកដឹងមិនលេចឡើងក្នុងបញ្ជី redundantFindings ទេ។"],
    errorCause: [
      "Indexes were declared as UNIQUE (which enforce constraints and are intentionally preserved) or CREATE TABLE and CREATE INDEX used mismatched table qualification.",
      "សន្ទស្សន៍ត្រូវបានប្រកាសជា UNIQUE (ដែលការពារច្បាប់ទិន្នន័យ) ឬឈ្មោះតារាងក្នុង CREATE TABLE និង CREATE INDEX សរសេរមិនដូចគ្នា។",
    ],
    errorFix: [
      "Paste both the CREATE TABLE and CREATE INDEX statements using consistent table names and verify whether redundant candidates are non-unique.",
      "បិទភ្ជាប់ទាំង CREATE TABLE និង CREATE INDEX ដោយប្រើឈ្មោះតារាងដូចគ្នា រួចពិនិត្យថាសន្ទស្សន៍ស្ទួននោះមិនមែន UNIQUE។",
    ],
    verifyLabel: ["Inspect live zero-scan indexes in PostgreSQL", "ពិនិត្យសន្ទស្សន៍ដែលមិនត្រូវបានប្រើផ្ទាល់ក្នុង PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SELECT relname, indexrelname, idx_scan, pg_size_pretty(pg_relation_size(indexrelid)) FROM pg_stat_user_indexes ORDER BY idx_scan ASC, pg_relation_size(indexrelid) DESC LIMIT 20;"',
  },

  "sql-table-size-calculator": {
    nameKh: "កម្មវិធីគណនាទំហំតារាង SQL",
    overview: [
      "Estimates table heap and B-tree index footprint using a documented byte-alignment and fill-factor formula tailored by engine tuple header overhead.",
      "គណនាប៉ាន់ស្មានទំហំតារាង heap និងសន្ទស្សន៍ B-tree ដោយប្រើរូបមន្តដែលមានឯកសារច្បាស់លាស់សម្រាប់ tuple header, 8-byte alignment និង fill factor តាមម៉ាស៊ីន។",
    ],
    purpose: [
      "Size disk volumes, RAM working sets, and table partitioning thresholds early during schema design before loading millions of production rows.",
      "ជួយប៉ាន់ស្មានទំហំថាស តម្រូវការ RAM និងកម្រិតបែងចែក partition តាំងពីដំណាក់កាលរចនា schema មុនបញ្ចូលទិន្នន័យរាប់លានជួរដេក។",
    ],
    whenToUse: [
      "Use during architecture reviews, capacity planning for new microservices, or evaluating the storage cost of adding extra secondary indexes.",
      "ប្រើអំឡុងពេលរចនាស្ថាបត្យកម្ម ផែនការសមត្ថភាពសេវាកម្មថ្មី ឬវាយតម្លៃទំហំថាសពេលបន្ថែមសន្ទស្សន៍ថ្មី។",
    ],
    step: [
      "Select dialect, enter estimated rowCount, avgRowPayloadBytes, indexCount, and fillFactorPercent (50–100), then read the documented formula plus estimatedHeapMB, estimatedIndexesMB, and estimatedTotalGB.",
      "ជ្រើស dialect បញ្ចូល rowCount, avgRowPayloadBytes, indexCount និង fillFactorPercent (50–100) រួចពិនិត្យរូបមន្ត ទំហំ heap សន្ទស្សន៍ និងទំហំសរុបជា MB/GB។",
    ],
    useCase: [
      "Projecting disk requirements for a 50-million-row ledger table with 240-byte rows, 4 B-tree indexes, and a 90% PostgreSQL fill factor.",
      "ប៉ាន់ស្មានទំហំថាសសម្រាប់តារាងគណនេយ្យ 50 លានជួរដេក ដែលមានទំហំ 240 បៃក្នុងមួយជួរ សន្ទស្សន៍ 4 និង fill factor 90%។",
    ],
    bestPractice: [
      "Note that the documented formula excludes TOAST/BLOB compression and MVCC dead-tuple bloat; validate final sizing by loading a 1% sample and querying engine relation-size functions.",
      "រូបមន្តនេះមិនរួមបញ្ចូលការបង្ហាប់ TOAST/BLOB និង MVCC bloat ឡើយ ដូច្នេះគួរសាកបញ្ចូលទិន្នន័យគំរូ 1% រួចវាស់ទំហំពិតលើមូលដ្ឋានទិន្នន័យ។",
    ],
    security: [
      "Numeric capacity modeling runs locally in your browser without storing or uploading business growth projections.",
      "ការគណនាសមត្ថភាពជាលេខដំណើរការផ្ទាល់ក្នុងកម្មវិធីរុករក ដោយមិនរក្សាទុក ឬផ្ញើទិន្នន័យផែនការអាជីវកម្មចេញក្រៅឡើយ។",
    ],
    related: "database-table-size-query-generator",
    errorProblem: [
      "Calculated table size differs substantially from actual pg_total_relation_size() on disk.",
      "ទំហំតារាងដែលគណនាបានខុសគ្នាខ្លាំងពី pg_total_relation_size() ពិតលើថាស។",
    ],
    errorCause: [
      "Wide JSONB/TEXT columns trigger engine compression (TOAST), or heavy UPDATE churn created MVCC bloat beyond the nominal fillFactorPercent.",
      "ជួរឈរ JSONB/TEXT ធំត្រូវបានបង្ហាប់ដោយ TOAST ឬការ UPDATE ញឹកញាប់បង្ក MVCC bloat លើសពី fillFactorPercent។",
    ],
    errorFix: [
      "Measure average row width with pg_column_size() on real sample rows and add a 20–40% headroom buffer for MVCC churn and index bloat.",
      "វាស់ទំហំជួរដេកមធ្យមដោយ pg_column_size() លើទិន្នន័យគំរូពិត ហើយបន្ថែមទំហំបម្រុង 20–40% សម្រាប់ MVCC និង index bloat។",
    ],
    verifyLabel: ["Measure actual heap and index size in PostgreSQL", "វាស់ទំហំ heap និងសន្ទស្សន៍ពិតក្នុង PostgreSQL"],
    verifyCommand:
      "psql \"$DATABASE_URL\" -c \"SELECT pg_size_pretty(pg_table_size('orders')) AS heap, pg_size_pretty(pg_indexes_size('orders')) AS indexes, pg_size_pretty(pg_total_relation_size('orders')) AS total;\"",
  },

  "sql-storage-estimator": {
    nameKh: "កម្មវិធីប៉ាន់ស្មានទំហំផ្ទុក SQL",
    overview: [
      "Forecasts multi-month database storage demand using a documented compound-growth formula multiplied by a WAL, index, temp-space, and backup provisioning factor.",
      "ព្យាករណ៍តម្រូវការទំហំផ្ទុកមូលដ្ឋានទិន្នន័យរយៈពេលច្រើនខែ ដោយប្រើរូបមន្តកំណើនផ្សំ (compound growth) គុណនឹងមេគុណបម្រុង WAL សន្ទស្សន៍ និងការបម្រុងទុក។",
    ],
    purpose: [
      "Prevent surprise disk-full outages on cloud RDS/Cloud SQL volumes or on-premise SAN arrays by budgeting compound data growth alongside operational overhead.",
      "ការពារការដាច់សេវាដោយសារពេញថាសលើ RDS/Cloud SQL ឬម៉ាស៊ីនមេផ្ទាល់ខ្លួន ដោយគណនាកំណើនផ្សំរួមជាមួយទំហំប្រតិបត្តិការ។",
    ],
    whenToUse: [
      "Use during quarterly infrastructure budgeting, storage autoscaling configuration, or planning backup retention windows for fast-growing workloads.",
      "ប្រើអំឡុងពេលរៀបចំថវិកាហេដ្ឋារចនាសម្ព័ន្ធប្រចាំត្រីមាស កំណត់ autoscaling ថាស ឬរៀបចំផែនការរក្សាទុក backup។",
    ],
    step: [
      "Enter currentSizeGb, expected monthlyGrowthPercent, forecast horizonMonths (1–120), and walAndBackupFactor (1–10), then review projectedDataGb and recommendedProvisionedGb.",
      "បញ្ចូល currentSizeGb, អត្រាកំណើន monthlyGrowthPercent, រយៈពេល horizonMonths (1–120) និងមេគុណ walAndBackupFactor (1–10) រួចពិនិត្យលទ្ធផលទំហំព្យាករណ៍។",
    ],
    useCase: [
      "Forecasting a 120 GB SaaS database growing 12% monthly over 18 months with a 1.6x multiplier for WAL archives and temporary sort space.",
      "ព្យាករណ៍មូលដ្ឋានទិន្នន័យ SaaS ទំហំ 120 GB ដែលកើន 12% ក្នុងមួយខែរយៈពេល 18 ខែ ជាមួយមេគុណ 1.6 សម្រាប់ WAL និងទំហំបណ្តោះអាសន្ន។",
    ],
    bestPractice: [
      "Set alerts at 75% volume utilization and revisit monthlyGrowthPercent quarterly, because linear assumptions underestimate exponential user adoption.",
      "កំណត់ការជូនដំណឹងនៅពេលប្រើថាសដល់ 75% ហើយពិនិត្យអត្រាកំណើនប្រចាំត្រីមាស ព្រោះការប៉ាន់ស្មានបន្ទាត់ត្រង់តែងទាបជាងកំណើនពិត។",
    ],
    security: [
      "All compound projections calculate locally in your browser so capacity figures and growth metrics remain confidential.",
      "ការគណនាព្យាករណ៍ទាំងអស់ដំណើរការផ្ទាល់ក្នុងកម្មវិធីរុករក រក្សាការសម្ងាត់តួលេខសមត្ថភាព និងអត្រាកំណើនរបស់អង្គភាព។",
    ],
    related: "database-storage-usage-query-generator",
    errorProblem: [
      "Provisioned disk recommendations appear excessively high over long horizons.",
      "ទំហំថាសដែលណែនាំមើលទៅខ្ពស់ខ្លាំងសម្រាប់រយៈពេលព្យាករណ៍វែង។",
    ],
    errorCause: [
      "Compound monthly growth amplifies exponentially over 36–120 months even when real workloads grow linearly or purge old partitions.",
      "រូបមន្តកំណើនផ្សំកើនឡើងយ៉ាងលឿនលើរយៈពេល 36–120 ខែ ទោះបីប្រព័ន្ធពិតកើនថេរ ឬមានការលុប partition ចាស់ក៏ដោយ។",
    ],
    errorFix: [
      "Model shorter 12–24 month capacity horizons and lower monthlyGrowthPercent if automated partition retention caps total table size.",
      "ប្រើរយៈពេលព្យាករណ៍ខ្លីជាង (12–24 ខែ) និងបន្ថយ monthlyGrowthPercent ប្រសិនបើអ្នកមានគោលនយោបាយលុបទិន្នន័យចាស់ស្វ័យប្រវត្តិ។",
    ],
    verifyLabel: ["Check current database sizes across PostgreSQL", "ពិនិត្យទំហំមូលដ្ឋានទិន្នន័យបច្ចុប្បន្នក្នុង PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SELECT datname, pg_size_pretty(pg_database_size(datname)) AS size FROM pg_database ORDER BY pg_database_size(datname) DESC;"',
  },

  "sql-partition-recommendation-tool": {
    nameKh: "ឧបករណ៍ណែនាំការបែងចែក Partition SQL",
    overview: [
      "Evaluates table row volume, gigabyte footprint, retention lifecycle, and dominant query access pattern using a documented heuristic threshold to recommend RANGE, LIST, or HASH partitioning.",
      "វាយតម្លៃចំនួនជួរដេក ទំហំ GB រយៈពេលរក្សាទុក និងលំនាំការអានទិន្នន័យតាមច្បាប់កម្រិត heuristic ដើម្បីណែនាំ RANGE, LIST ឬ HASH partition។",
    ],
    purpose: [
      "Help engineers decide objectively whether partitioning pays off (instant DROP PARTITION retention, smaller hot indexes) or adds unnecessary planner overhead compared to plain indexing.",
      "ជួយវិស្វករសម្រេចចិត្តដោយមានមូលដ្ឋានថា តើគួរប្រើ partitioning (ដើម្បី DROP PARTITION រហ័ស) ឬប្រើសន្ទស្សន៍ធម្មតាប្រសើរជាង។",
    ],
    whenToUse: [
      "Use when designing high-volume telemetry, ledger, or multi-tenant tables approaching 50 GB / 100M rows or struggling with slow DELETE archival jobs.",
      "ប្រើពេលរចនាតារាងទិន្នន័យធំដូចជា log ប្រតិបត្តិការ ឬតារាងពហុអតិថិជនដែលជិតដល់ 50 GB / 100 លានជួរដេក ឬ DELETE ចាស់យឺត។",
    ],
    step: [
      "Select dialect, input rowCount, tableSizeGb, accessPattern (time_series, tenant_id, or even_distribution), and retentionDays, then inspect recommended, strategy, and rationale.",
      "ជ្រើស dialect បញ្ចូល rowCount, tableSizeGb, លំនាំ accessPattern (time_series, tenant_id ឬ even_distribution) និង retentionDays រួចពិនិត្យយុទ្ធសាស្ត្រដែលណែនាំ។",
    ],
    useCase: [
      "Choosing monthly RANGE partitioning on created_at for a 180 GB clickstream table with 365-day retention so expired months drop instantaneously.",
      "ជ្រើស RANGE partition ប្រចាំខែលើ created_at សម្រាប់តារាង clickstream 180 GB ដែលរក្សាទុក 365 ថ្ងៃ ដើម្បីលុបខែចាស់ភ្លាមៗ។",
    ],
    bestPractice: [
      "Ensure every frequent query includes the partition key in WHERE to guarantee partition pruning, and avoid creating thousands of tiny partitions that slow planning.",
      "ធានាថាសំណួរសំខាន់ៗមានជួរឈរសោ partition ក្នុង WHERE ដើម្បីបើក partition pruning និងជៀសវាងការបង្កើត partition តូចៗរាប់ពាន់។",
    ],
    security: [
      "Sizing metrics and workload characteristics are evaluated locally inside the browser without leaving your device.",
      "ទិន្នន័យទំហំ និងលក្ខណៈប្រព័ន្ធត្រូវបានវាយតម្លៃក្នុងកម្មវិធីរុករកផ្ទាល់ ដោយមិនបញ្ជូនចេញពីឧបករណ៍របស់អ្នកឡើយ។",
    ],
    related: "table-partition-generator",
    errorProblem: [
      "The advisor recommends partitioning even for a modest 5 GB table.",
      "ឧបករណ៍ណែនាំឱ្យប្រើ partition ទោះបីតារាងមានទំហំត្រឹម 5 GB ក៏ដោយ។",
    ],
    errorCause: [
      "A non-zero retentionDays value triggers the bulk DROP PARTITION retention rule even below the 50 GB / 100M-row size threshold.",
      "តម្លៃ retentionDays ធំជាងសូន្យបើកច្បាប់ណែនាំ DROP PARTITION សម្រាប់ការលុបទិន្នន័យផុតកំណត់ ទោះទំហំតូចជាង 50 GB ក៏ដោយ។",
    ],
    errorFix: [
      "Set retentionDays to 0 if data is retained indefinitely or batched DELETEs already finish quickly without vacuum bloat.",
      "កំណត់ retentionDays ជា 0 ប្រសិនបើអ្នករក្សាទិន្នន័យអចិន្ត្រៃយ៍ ឬការ DELETE ជាក្រុមតូចៗដំណើរការលឿនស្រាប់។",
    ],
    verifyLabel: ["Verify partition pruning in PostgreSQL EXPLAIN", "ផ្ទៀងផ្ទាត់ partition pruning ក្នុង PostgreSQL EXPLAIN"],
    verifyCommand:
      "psql \"$DATABASE_URL\" -c \"EXPLAIN SELECT count(*) FROM events WHERE created_at >= '2026-12-01' AND created_at < '2027-01-01';\"",
  },

  "sql-connection-pool-calculator": {
    nameKh: "កម្មវិធីគណនា Connection Pool SQL",
    overview: [
      "Computes target active pool size per application instance and database max_connections using the documented HikariCP/PostgreSQL CPU-core formula: (dbCpuCores * 2) + effectiveDiskSpindles.",
      "គណនាទំហំ connection pool សកម្មក្នុងមួយ instance កម្មវិធី និង max_connections មូលដ្ឋានទិន្នន័យ ដោយប្រើរូបមន្ត HikariCP/PostgreSQL៖ (dbCpuCores * 2) + effectiveDiskSpindles។",
    ],
    purpose: [
      "Prevent connection storms, excessive context switching, and out-of-memory crashes caused by over-sized application pools across horizontally scaled pods.",
      "ការពារការផ្ទុះចំនួនការតភ្ជាប់ ការប្ដូរ context ច្រើនពេក និងការអស់ RAM ដែលបង្កដោយ pool ធំពេកលើ pod កម្មវិធីច្រើន។",
    ],
    whenToUse: [
      "Use when sizing HikariCP, node-pg, SQLAlchemy, or Kubernetes replica pools prior to load testing or configuring PgBouncer.",
      "ប្រើពេលកំណត់ទំហំ HikariCP, node-pg, SQLAlchemy ឬចំនួន pod Kubernetes មុនសាកល្បងបន្ទុក ឬដំឡើង PgBouncer។",
    ],
    step: [
      "Set dbCpuCores, effectiveDiskSpindles (0–1 for NVMe/SSD), appInstances, and reservedAdminConnections, then apply perAppInstancePoolSize and suggestedDbMaxConnections to your pool and DB configs.",
      "បញ្ចូល dbCpuCores, effectiveDiskSpindles (0–1 សម្រាប់ SSD/NVMe), appInstances និង reservedAdminConnections រួចយកតម្លៃ pool និង max_connections ទៅកំណត់។",
    ],
    useCase: [
      "Right-sizing 8 Kubernetes replicas connecting to an 8-vCPU NVMe PostgreSQL server from 50 connections each down to 2–4 active connections per pod.",
      "កែទំហំ pod Kubernetes ចំនួន 8 ដែលភ្ជាប់ PostgreSQL 8-vCPU NVMe ពី 50 ការតភ្ជាប់ក្នុងមួយ pod មកត្រឹម 2–4 ការតភ្ជាប់សកម្ម។",
    ],
    bestPractice: [
      "When appInstances outnumber recommendedTotalActiveConnections, place PgBouncer or RDS Proxy in transaction pooling mode in front of PostgreSQL rather than raising max_connections blindly.",
      "ពេលចំនួន appInstances ច្រើនជាងការតភ្ជាប់សកម្មណែនាំ សូមដាក់ PgBouncer ឬ RDS Proxy ជា transaction pooling ជំនួសការបង្កើន max_connections ដោយគ្មានការគណនា។",
    ],
    security: [
      "Infrastructure topology numbers are computed strictly locally in your browser without recording cluster specs.",
      "តួលេខរចនាសម្ព័ន្ធម៉ាស៊ីនមេត្រូវបានគណនាផ្ទាល់ក្នុងកម្មវិធីរុករក ដោយមិនរក្សាទុកព័ត៌មានប្រព័ន្ធរបស់អ្នកឡើយ។",
    ],
    related: "pgbouncer-configuration-generator",
    errorProblem: [
      "Suggested suggestedDbMaxConnections exceeds the small pool floor when deploying dozens of microservices.",
      "suggestedDbMaxConnections ឡើងខ្ពស់នៅពេលដាក់ដំណើរការ microservice រាប់សិប pod។",
    ],
    errorCause: [
      "The formula enforces at least 2 connections per replica, so multiplying 60 instances by 2 already exceeds 120 connections.",
      "រូបមន្តរក្សាយ៉ាងតិច 2 ការតភ្ជាប់ក្នុងមួយ instance ដូច្នេះ 60 instance គុណ 2 ឡើងលើស 120 ការតភ្ជាប់រួចទៅហើយ។",
    ],
    errorFix: [
      "Introduce a shared transaction pooler (PgBouncer) so microservices multiplex onto a tight server-side pool matching (dbCpuCores * 2) + effectiveDiskSpindles.",
      "ប្រើ PgBouncer ជា transaction pooler រួម ដើម្បីបង្រួមការតភ្ជាប់ពី microservice ចូលទៅ server pool តូចសមស្របនឹងចំនួន CPU core។",
    ],
    verifyLabel: ["Inspect active vs idle connections in PostgreSQL", "ពិនិត្យការតភ្ជាប់សកម្ម និងទំនេរក្នុង PostgreSQL"],
    verifyCommand: 'psql "$DATABASE_URL" -c "SELECT state, count(*) FROM pg_stat_activity GROUP BY state ORDER BY count DESC;"',
  },

  "sql-lock-analyzer": {
    nameKh: "កម្មវិធីវិភាគសោ SQL (Lock Analyzer)",
    overview: [
      "Parses pasted lock snapshots from pg_locks, MySQL performance_schema.data_locks, or SQL Server sys.dm_tran_locks to count lock modes and highlight blocked or waiting entries.",
      "ញែកទិន្នន័យសោដែលបានបិទភ្ជាប់ពី pg_locks, MySQL data_locks ឬ SQL Server sys.dm_tran_locks ដើម្បីរាប់ប្រភេទសោ និងបង្ហាញការតភ្ជាប់ដែលកំពុងរង់ចាំ ឬត្រូវបានរាំងស្ទះ។",
    ],
    purpose: [
      "Accelerate live contention triage by separating granted locks from waiting AccessExclusiveLock, ExclusiveLock, or LCK_M_X blockers inside noisy tabular snapshots.",
      "ជួយពន្លឿនការដោះស្រាយបញ្ហាជាប់សោ ដោយបែងចែកសោដែលបានអនុញ្ញាតពីសោដែលកំពុងរង់ចាំដូចជា AccessExclusiveLock, ExclusiveLock ឬ LCK_M_X។",
    ],
    whenToUse: [
      "Use during production stalls caused by schema migrations, long-running transactions, or hot-row updates queuing behind an exclusive lock.",
      "ប្រើពេលប្រព័ន្ធផលិតកម្មគាំង ឬរង់ចាំយូរដោយសារ migration កែតារាង transaction យូរ ឬការកែជួរដេកដដែលៗជាប់សោ។",
    ],
    step: [
      "Export a lock snapshot from your database and paste the rows into source, then inspect lockEntriesFound, blockingOrWaitingCount, and each flagged line's lockMode and granted status.",
      "ទាញទិន្នន័យសោពីមូលដ្ឋានទិន្នន័យបិទភ្ជាប់ក្នុង source រួចពិនិត្យចំនួនសោ សោដែលកំពុងរង់ចាំ ប្រភេទ lockMode និងស្ថានភាព granted តាមបន្ទាត់។",
    ],
    useCase: [
      "Spotting an ungranted AccessExclusiveLock from ALTER TABLE waiting behind a 15-minute reporting transaction while blocking every incoming SELECT.",
      "រកឃើញ AccessExclusiveLock ពី ALTER TABLE ដែលកំពុងរង់ចាំ transaction របាយការណ៍ 15 នាទី ហើយរាំងស្ទះរាល់ SELECT ថ្មីទាំងអស់។",
    ],
    bestPractice: [
      "Always set a short lock_timeout before running DDL migrations in production, index foreign key columns, and keep application transactions free of external HTTP calls.",
      "តែងកំណត់ lock_timeout ខ្លីមុនដំណើរការ DDL migration លើផលិតកម្ម ដាក់សន្ទស្សន៍លើ foreign key និងកុំហៅ HTTP ខាងក្រៅក្នុង transaction។",
    ],
    security: [
      "Lock snapshots are parsed purely in browser memory without uploading PIDs, query fragments, or relation metadata to remote servers.",
      "ទិន្នន័យសោត្រូវបានញែកក្នុងអង្គចងចាំកម្មវិធីរុករកផ្ទាល់ ដោយមិនផ្ទុក PID ឬឈ្មោះតារាងឡើងទៅម៉ាស៊ីនមេខាងក្រៅឡើយ។",
    ],
    related: "database-lock-monitoring-query-generator",
    errorProblem: [
      "The analyzer returns zero lockEntriesFound for a pasted monitoring output.",
      "កម្មវិធីបង្ហាញ lockEntriesFound ស្មើសូន្យសម្រាប់ទិន្នន័យត្រួតពិនិត្យដែលបានបិទភ្ជាប់។",
    ],
    errorCause: [
      "The pasted output omitted standard lock mode names (such as AccessExclusiveLock, ShareLock, IX, LCK_M_X) and granted/WAITING status columns.",
      "ទិន្នន័យដែលបិទភ្ជាប់ខ្វះឈ្មោះរបៀបសោ (ដូចជា AccessExclusiveLock, ShareLock, IX, LCK_M_X) និងជួរឈរស្ថានភាព granted ឬ WAITING។",
    ],
    errorFix: [
      "Include both the lock mode column and granted/wait status column when querying pg_locks, data_locks, or sys.dm_tran_locks before pasting into source.",
      "រួមបញ្ចូលទាំងជួរឈរ mode និងស្ថានភាព granted/wait ពេលទាញទិន្នន័យពី pg_locks, data_locks ឬ sys.dm_tran_locks មុនបិទភ្ជាប់ក្នុង source។",
    ],
    verifyLabel: ["Capture blocked and waiting locks in PostgreSQL", "ទាញបញ្ជីសោដែលកំពុងរង់ចាំក្នុង PostgreSQL"],
    verifyCommand: 'psql "$DATABASE_URL" -c "SELECT pid, locktype, mode, granted FROM pg_locks WHERE NOT granted ORDER BY pid;"',
  },

  "sql-deadlock-analyzer": {
    nameKh: "កម្មវិធីវិភាគ Deadlock SQL",
    overview: [
      "Parses real pasted deadlock logs and XML traces from PostgreSQL, MySQL InnoDB, SQL Server, and Oracle ORA-00060 to extract competing transactions, lock modes, and SQL statements.",
      "ញែកកំណត់ហេតុ និង XML deadlock ពិតដែលបានបិទភ្ជាប់ពី PostgreSQL, MySQL InnoDB, SQL Server និង Oracle ORA-00060 ដើម្បីស្រង់ប្រតិបត្តិការប្រកួតគ្នា របៀបសោ និងពាក្យបញ្ជា SQL។",
    ],
    purpose: [
      "Turn dense multi-screen deadlock error dumps into an actionable summary of involved sessions, conflicting lock types, and deterministic lock-ordering fixes.",
      "បម្លែងកំណត់ហេតុ deadlock ដ៏ស្មុគស្មាញទៅជាសេចក្ដីសង្ខេបច្បាស់លាស់នៃ session ពាក់ព័ន្ធ ប្រភេទសោប៉ះទង្គិច និងវិធីកែលម្អលំដាប់ចាក់សោ។",
    ],
    whenToUse: [
      "Use after collecting SHOW ENGINE INNODB STATUS, PostgreSQL ERROR 40P01 logs, SQL Server deadlock graph XML, or Oracle ORA-00060 trace files.",
      "ប្រើក្រោយប្រមូលលទ្ធផល SHOW ENGINE INNODB STATUS, កំណត់ហេតុ PostgreSQL 40P01, SQL Server XML ឬឯកសារ trace Oracle ORA-00060។",
    ],
    step: [
      "Paste the raw deadlock trace into source and inspect detectedEngine, participantCount, participants, lockModesObserved, statementsInvolved, and the mitigationChecklist.",
      "បិទភ្ជាប់កំណត់ហេតុ deadlock ដើមក្នុង source រួចពិនិត្យ detectedEngine, អ្នកចូលរួម, lockModesObserved, ពាក្យបញ្ជាពាក់ព័ន្ធ និងបញ្ជីដោះស្រាយ។",
    ],
    useCase: [
      "Diagnosing a recurring InnoDB 1213 deadlock where two workers update wallet_accounts rows in opposite primary-key order during balance transfers.",
      "វិភាគបញ្ហា InnoDB 1213 deadlock ដែលកើតឡើងដដែលៗ ពេល worker ពីរកែជួរដេក wallet_accounts តាមលំដាប់ primary key បញ្ច្រាសគ្នា។",
    ],
    bestPractice: [
      "Enforce a canonical lock acquisition order (e.g., sort account IDs ascending before SELECT ... FOR UPDATE) and implement bounded exponential retry on SQLSTATE 40P01 / error 1213 / 1205.",
      "កំណត់លំដាប់ចាក់សោតែមួយ (ឧ. តម្រៀប ID ពីតូចទៅធំមុន SELECT ... FOR UPDATE) ហើយបន្ថែមការសាកល្បងម្ដងទៀតដែលមានដែនកំណត់លើកូដ 40P01 / 1213 / 1205។",
    ],
    security: [
      "Deadlock traces often embed row values or business IDs; parsing happens strictly offline in browser memory with zero logging or external transfer.",
      "កំណត់ហេតុ deadlock ជារឿយៗមានតម្លៃជួរដេក ឬ ID អាជីវកម្ម ហើយការញែកដំណើរការក្រៅបណ្ដាញទាំងស្រុងក្នុងកម្មវិធីរុករកដោយគ្មានការកត់ត្រាឡើយ។",
    ],
    related: "sql-lock-analyzer",
    errorProblem: [
      "The parser identifies the trace as Generic SQL Deadlock Trace with zero participants.",
      "កម្មវិធីសម្គាល់ថាជា Generic SQL Deadlock Trace ហើយរកមិនឃើញអ្នកចូលរួមទេ។",
    ],
    errorCause: [
      "Only the single-line client exception message was pasted instead of the database server's full deadlock detail block.",
      "អ្នកបានបិទភ្ជាប់តែសារកំហុសមួយបន្ទាត់ពីកម្មវិធី ជំនួសឱ្យប្លុកព័ត៌មានលម្អិត deadlock ពីម៉ាស៊ីនមេមូលដ្ឋានទិន្នន័យ។",
    ],
    errorFix: [
      "Retrieve the full server deadlock log (PostgreSQL DETAIL lines, InnoDB LATEST DETECTED DEADLOCK section, or SQL Server <deadlock-list> XML) and paste it into source.",
      "ទាញកំណត់ហេតុ deadlock ពេញលេញពីម៉ាស៊ីនមេ (បន្ទាត់ DETAIL PostgreSQL, ផ្នែក LATEST DETECTED DEADLOCK របស់ InnoDB ឬ XML SQL Server) មុនបិទភ្ជាប់ក្នុង source។",
    ],
    verifyLabel: ["Inspect latest InnoDB deadlock trace in MySQL", "ពិនិត្យកំណត់ហេតុ InnoDB deadlock ចុងក្រោយក្នុង MySQL"],
    verifyCommand: 'mysql -u root -p -e "SHOW ENGINE INNODB STATUS\\G" | grep -A 40 "LATEST DETECTED DEADLOCK"',
  },

  "sql-injection-risk-analyzer": {
    nameKh: "កម្មវិធីវិភាគហានិភ័យ SQL Injection",
    overview: [
      "Performs browser-local heuristic taint and pattern analysis on pasted SQL or source snippets to flag string interpolation, tautology payloads, stacked destructive queries, catalog UNIONs, and dynamic EXEC.",
      "អនុវត្តការវិភាគ heuristic ផ្ទាល់ក្នុងកម្មវិធីរុករកលើ SQL ឬកូដដែលបិទភ្ជាប់ ដើម្បីរកការភ្ជាប់ខ្សែអក្សរ លំនាំ ' OR '1'='1 ពាក្យបញ្ជាជាន់គ្នា UNION ទាញ metadata និង dynamic EXEC។",
    ],
    purpose: [
      "Catch obvious injection sinks during security reviews, incident log triage, and developer training while reminding teams that heuristic scans complement—not replace—full SAST.",
      "ជួយចាប់ចំណុចខ្សោយ SQL injection ច្បាស់ៗអំឡុងពេលពិនិត្យសុវត្ថិភាព និងបណ្តុះបណ្តាលអ្នកអភិវឌ្ឍន៍ ដោយបំពេញបន្ថែមលើ SAST ពេញលេញ។",
    ],
    whenToUse: [
      "Use when inspecting suspicious WAF/API logs, auditing dynamic stored procedures, or screening legacy repository query builders for string concatenation.",
      "ប្រើពេលពិនិត្យកំណត់ហេតុ WAF/API សង្ស័យ ត្រួតពិនិត្យ stored procedure ឌីណាមិក ឬស្វែងរកការភ្ជាប់អក្សរក្នុងកូដចាស់។",
    ],
    step: [
      "Paste the SQL snippet, stored procedure body, or query-building code line into source, then review riskLevel, findingCount, and each flagged vulnerability's remediation advice.",
      "បិទភ្ជាប់អត្ថបទ SQL តួ stored procedure ឬបន្ទាត់កូដបង្កើតសំណួរក្នុង source រួចពិនិត្យកម្រិតហានិភ័យ riskLevel និងវិធីកែលម្អនីមួយៗ។",
    ],
    useCase: [
      "Flagging `SELECT * FROM users WHERE email = '${req.body.email}'` in a Node.js handler and converting it to `$1` parameter binding.",
      "ចាប់បាន `SELECT * FROM users WHERE email = '${req.body.email}'` ក្នុង Node.js រួចណែនាំឱ្យប្ដូរទៅប្រើប៉ារ៉ាម៉ែត្រ `$1`។",
    ],
    bestPractice: [
      "Never rely on regex blacklists to sanitize SQL input; enforce parameterized queries everywhere, allowlist dynamic identifiers, and run full AST-based SAST in CI.",
      "កុំពឹងផ្អែកលើ regex ដើម្បីត្រង SQL ត្រូវប្រើ parameterized queries គ្រប់ទីកន្លែង កំណត់ allowlist សម្រាប់ឈ្មោះជួរឈរ និងដំណើរការ SAST ក្នុង CI។",
    ],
    security: [
      "Runs 100% locally in your browser with zero server logging or persistence so suspicious payloads, proprietary code, and incident excerpts stay strictly confidential.",
      "ដំណើរការ 100% ក្នុងកម្មវិធីរុករកផ្ទាល់ ដោយគ្មានការកត់ត្រា ឬរក្សាទុកលើម៉ាស៊ីនមេ ជួយរក្សាការសម្ងាត់កូដ និងទិន្នន័យស៊ើបអង្កេត។",
    ],
    related: "sql-parameterized-query-generator",
    errorProblem: [
      "The analyzer returns low risk on a multi-line Java or Python function that concatenates SQL in an earlier variable.",
      "កម្មវិធីបង្ហាញហានិភ័យទាបលើអនុគមន៍ Java ឬ Python ច្រើនបន្ទាត់ដែលភ្ជាប់ SQL ក្នុងអថេរមុននោះ។",
    ],
    errorCause: [
      "Heuristic regex matching operates on pasted snippet patterns and does not perform cross-function data-flow taint tracking across an entire codebase.",
      "ការស្កេន heuristic ពិនិត្យតែលំនាំក្នុងអត្ថបទដែលបិទភ្ជាប់ ដោយមិនអាចតាមដានលំហូរទិន្នន័យឆ្លងអនុគមន៍ពេញគម្រោងបានទេ។",
    ],
    errorFix: [
      "Paste the complete query assembly expression together and pair this quick check with full static analyzers such as Semgrep or CodeQL in CI.",
      "បិទភ្ជាប់កន្សោមផ្គុំ SQL ពេញលេញជាមួយគ្នា ហើយប្រើរួមជាមួយឧបករណ៍ SAST ដូចជា Semgrep ឬ CodeQL ក្នុង CI។",
    ],
    verifyLabel: ["Verify parameterized prepared execution in psql", "ផ្ទៀងផ្ទាត់ការដំណើរការ prepared statement ក្នុង psql"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "PREPARE find_user(text) AS SELECT id, email FROM users WHERE email = \\$1; EXECUTE find_user(\'alice@example.com\');"',
  },

  "sql-parameterized-query-generator": {
    nameKh: "កម្មវិធីបង្កើត Parameterized Query SQL",
    overview: [
      "Tokenizes pasted SQL locally in the browser to extract inline string and numeric literals into driver-specific bind placeholders and generates ready-to-use client code for six major database drivers.",
      "ញែក SQL ក្នុងកម្មវិធីរុករកផ្ទាល់ ដើម្បីទាញតម្លៃអក្សរ និងលេខចេញជាប៉ារ៉ាម៉ែត្រ bind តាម driver រួចបង្កើតគំរូកូដសុវត្ថិភាពសម្រាប់ driver សំខាន់ៗប្រាំមួយ។",
    ],
    purpose: [
      "Eliminate manual placeholder renumbering and SQL-injection risk when moving ad-hoc tested SQL statements into Node.js, Java, Python, PHP, C#, or Go services.",
      "លុបបំបាត់ការរាប់លេខ placeholder ដោយដៃ និងហានិភ័យ SQL injection ពេលបម្លែង SQL សាកល្បងចូលក្នុងកូដ Node.js, Java, Python, PHP, C# ឬ Go។",
    ],
    whenToUse: [
      "Use right after prototyping a query in a SQL console when you need safe prepared-statement code for your application repository.",
      "ប្រើភ្លាមៗក្រោយសាកល្បងសំណួរក្នុង console SQL ពេលត្រូវការកូដ prepared statement សុវត្ថិភាពសម្រាប់កម្មវិធី។",
    ],
    step: [
      "Paste your SQL with concrete test literals into source, choose dialect and target driver (node-pg, jdbc, python-psycopg, php-pdo, csharp-npgsql, or go-sql), then copy parameterizedSql, extractedValues, and driverSnippet.",
      "បិទភ្ជាប់ SQL មានតម្លៃសាកល្បងក្នុង source ជ្រើស dialect និង driver (node-pg, jdbc, python-psycopg, php-pdo, csharp-npgsql ឬ go-sql) រួចចម្លង SQL និងគំរូកូដ។",
    ],
    useCase: [
      "Turning a debugged PostgreSQL invoice filter into an async NpgsqlCommand with typed @p1 and @p2 parameters for a .NET backend.",
      "បម្លែងសំណួរត្រងវិក្កយបត្រ PostgreSQL ទៅជា NpgsqlCommand ដែលមានប៉ារ៉ាម៉ែត្រ @p1 និង @p2 សម្រាប់ប្រព័ន្ធ .NET។",
    ],
    bestPractice: [
      "Keep dynamic table names, column names, and sort directions outside bind parameters by validating them against a strict server-side allowlist.",
      "ឈ្មោះតារាង ជួរឈរ និងទិសដៅតម្រៀបមិនអាច bind ជាប៉ារ៉ាម៉ែត្របានទេ ត្រូវផ្ទៀងផ្ទាត់តាម allowlist តឹងរ៉ឹងលើម៉ាស៊ីនមេ។",
    ],
    security: [
      "Query literals and extracted parameter arrays are processed solely inside local browser memory and are never logged, stored, or sent to any external service.",
      "តម្លៃក្នុងសំណួរ និងប៉ារ៉ាម៉ែត្រដែលស្រង់ចេញត្រូវបានដំណើរការតែក្នុងកម្មវិធីរុករកផ្ទាល់ ដោយមិនកត់ត្រា ឬផ្ញើទៅសេវាកម្មខាងក្រៅឡើយ។",
    ],
    related: "sql-injection-risk-analyzer",
    errorProblem: [
      "A literal inside a SQL expression like LIMIT 25 or CASE WHEN was left unparameterized.",
      "តម្លៃលេខក្នុង LIMIT 25 ឬ CASE WHEN មិនត្រូវបានបម្លែងជា placeholder ទេ។",
    ],
    errorCause: [
      "The tokenizer intentionally parameterizes literals following value operators (=, <, >, LIKE, IN, VALUES, comma) to avoid breaking SQL syntax keywords like LIMIT or offsets on drivers that disallow them.",
      "កម្មវិធីបម្លែងតែតម្លៃក្រោយសញ្ញាប្រៀបធៀប (=, <, >, LIKE, IN, VALUES, ក្បៀស) ដើម្បីការពារកុំឱ្យខូចវាក្យសម្ពន្ធលើ driver ខ្លះ។",
    ],
    errorFix: [
      "Manually bind LIMIT/OFFSET integers via typed driver parameters where your engine supports them, and verify extractedValues order matches your placeholders.",
      "បន្ថែមប៉ារ៉ាម៉ែត្រសម្រាប់ LIMIT/OFFSET ដោយដៃតាមការគាំទ្ររបស់ driver រួចផ្ទៀងផ្ទាត់លំដាប់ extractedValues ឱ្យត្រូវគ្នា។",
    ],
    verifyLabel: ["Validate prepared statement syntax in PostgreSQL", "ផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធ prepared statement ក្នុង PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "PREPARE q_orders(text, int) AS SELECT id FROM orders WHERE status = \\$1 AND total_cents > \\$2; DEALLOCATE q_orders;"',
  },

  "sql-sensitive-data-detector": {
    nameKh: "កម្មវិធីស្វែងរកទិន្នន័យរសើបក្នុង SQL",
    overview: [
      "Scans pasted SQL dumps, migration files, and logs locally in the browser using regex heuristics plus Luhn checksum validation to detect emails, payment cards, phones, SSNs, API tokens, and password literals.",
      "ស្កេនឯកសារ SQL dump ស្គ្រីប migration និងកំណត់ហេតុផ្ទាល់ក្នុងកម្មវិធីរុករកដោយប្រើ regex និងការផ្ទៀងផ្ទាត់ Luhn ដើម្បីរកអ៊ីមែល កាតធនាគារ លេខទូរស័ព្ទ SSN, API token និងពាក្យសម្ងាត់។",
    ],
    purpose: [
      "Prevent accidental exposure of customer PII or hardcoded database credentials inside Git commits, bug tickets, staging fixtures, or shared support attachments.",
      "ការពារការលេចធ្លាយទិន្នន័យផ្ទាល់ខ្លួនអតិថិជន (PII) ឬពាក្យសម្ងាត់ក្នុង Git commit សំបុត្រជំនួយ ឬឯកសារសាកល្បង។",
    ],
    whenToUse: [
      "Use before committing seed scripts, attaching SQL snippets to issue trackers, or sharing diagnostic dumps with external vendors.",
      "ប្រើមុន commit ស្គ្រីប seed មុនភ្ជាប់អត្ថបទ SQL ក្នុងសំបុត្របញ្ហា ឬមុនចែករំលែកឯកសារ dump ទៅអ្នកផ្ដល់សេវាខាងក្រៅ។",
    ],
    step: [
      "Paste the SQL text or dump excerpt into source and review containsSensitiveData, findingCount, and each redacted preview with its character offset and kind.",
      "បិទភ្ជាប់អត្ថបទ SQL ឬផ្នែកនៃ dump ក្នុងប្រអប់ source រួចពិនិត្យ containsSensitiveData, ចំនួនរកឃើញ និងប្រភេទទិន្នន័យរសើបដែលបានបិទបាំងផ្នែកកណ្ដាល។",
    ],
    useCase: [
      "Checking an exported customer seed.sql file before opening a pull request and uncovering three live email addresses plus a Stripe sk_live_ key.",
      "ត្រួតពិនិត្យឯកសារ seed.sql មុនបើក pull request ហើយរកឃើញអ៊ីមែលពិតបី និងសោ Stripe sk_live_ ដែលភ្លេចលុប។",
    ],
    bestPractice: [
      "Remember that pattern scanning is heuristic and region-specific formats (such as local national IDs) may require extra review; always generate synthetic data for dev environments.",
      "ការស្កេនតាមលំនាំគឺជា heuristic ដូច្នេះទម្រង់អត្តសញ្ញាណប័ណ្ណក្នុងស្រុកខ្លះត្រូវពិនិត្យបន្ថែម ហើយគួរប្រើទិន្នន័យសិប្បនិម្មិតសម្រាប់បរិស្ថានអភិវឌ្ឍន៍។",
    ],
    security: [
      "Operates strictly client-side (localOnly: true) with masked previews and zero network requests, logging, or browser storage of detected secrets or PII.",
      "ដំណើរការតែលើឧបករណ៍អ្នកប្រើ (localOnly: true) ដោយបង្ហាញត្រឹមគំរូបិទបាំង និងគ្មានការផ្ញើ កត់ត្រា ឬរក្សាទុកទិន្នន័យរសើបឡើយ។",
    ],
    related: "sql-sensitive-data-masking",
    errorProblem: [
      "A 16-digit numeric invoice ID is not reported as a credit card, or a non-US phone format is missed.",
      "លេខវិក្កយបត្រ 16 ខ្ទង់មិនត្រូវបានរាយការណ៍ជាកាតធនាគារ ឬទម្រង់ទូរស័ព្ទខ្លះមិនត្រូវបានរកឃើញ។",
    ],
    errorCause: [
      "Card candidates must pass the Luhn checksum algorithm to avoid false positives, while heuristic phone patterns target standard hyphenated/international groupings.",
      "លេខកាតត្រូវឆ្លងកាត់ការផ្ទៀងផ្ទាត់ Luhn ដើម្បីកាត់បន្ថយការរាយការណ៍ខុស រីឯទម្រង់លេខទូរស័ព្ទផ្ដោតលើលំនាំស្តង់ដារ។",
    ],
    errorFix: [
      "Supplement browser screening with column-level schema reviews and automated CI secret scanners such as gitleaks before publishing SQL files.",
      "ផ្សំការស្កេននេះជាមួយការត្រួតពិនិត្យជួរឈរ PII និងឧបករណ៍ស្កេនសម្ងាត់ CI ដូចជា gitleaks មុនផ្សព្វផ្សាយឯកសារ SQL។",
    ],
    verifyLabel: ["Audit exported dump rows for leaked secret tokens via pg_dump", "ពិនិត្យជួរដេក dump ដែលទាញដោយ pg_dump រកសោសម្ងាត់លេចធ្លាយ"],
    verifyCommand:
      'pg_dump --inserts --table=customers "$DATABASE_URL" | grep -En "(sk_live_|AKIA[0-9A-Z]{16}|PASSWORD\\s*\'[^\']+\')" || echo "No token literals found"',
  },

  "sql-sensitive-data-masking": {
    nameKh: "កម្មវិធីបិទបាំងទិន្នន័យរសើបក្នុង SQL",
    overview: [
      "Replaces detected emails, Luhn-valid payment cards, phone numbers, SSNs, secret API tokens, and PASSWORD/IDENTIFIED BY string literals in pasted SQL with a configurable mask token locally in the browser.",
      "ជំនួសអ៊ីមែល កាតធនាគារដែលត្រឹមត្រូវតាម Luhn លេខទូរស័ព្ទ SSN, API token និងពាក្យសម្ងាត់ PASSWORD/IDENTIFIED BY ក្នុង SQL ដោយអត្ថបទបិទបាំងផ្ទាល់ក្នុងកម្មវិធីរុករក។",
    ],
    purpose: [
      "Sanitize SQL scripts, INSERT dumps, and error reproductions safely before pasting them into tickets, documentation, or non-production environments.",
      "សម្អាតស្គ្រីប SQL ឯកសារ INSERT dump និងគំរូកំហុសឱ្យមានសុវត្ថិភាព មុនបិទភ្ជាប់ក្នុងសំបុត្រជំនួយ ឯកសារ ឬបរិស្ថានសាកល្បង។",
    ],
    whenToUse: [
      "Use immediately after detecting PII in a query log or SQL dump when you need a redacted copy ready to share with teammates or support engineers.",
      "ប្រើភ្លាមៗក្រោយរកឃើញ PII ក្នុងកំណត់ហេតុ ឬ SQL dump នៅពេលអ្នកត្រូវការច្បាប់ចម្លងដែលបានបិទបាំងដើម្បីចែករំលែក។",
    ],
    step: [
      "Paste the raw SQL into source, optionally customize maskToken (default [REDACTED]), run the tool, and inspect both the sanitized masked.sql output and the replacements count.",
      "បិទភ្ជាប់ SQL ដើមក្នុង source កែសម្រួល maskToken តាមចង់បាន (លំនាំដើម [REDACTED]) រួចពិនិត្យលទ្ធផល masked.sql និងចំនួនកន្លែងដែលបានបិទបាំង។",
    ],
    useCase: [
      "Redacting customer emails, card numbers, and a DBA password literal from an incident reproduction script before attaching it to Jira.",
      "បិទបាំងអ៊ីមែលអតិថិជន លេខកាត និងពាក្យសម្ងាត់ DBA ចេញពីស្គ្រីបសាកល្បងកំហុស មុនភ្ជាប់ទៅកាន់ Jira។",
    ],
    bestPractice: [
      "Visually inspect the masked output for domain-specific confidential fields (like full names or street addresses) that regex patterns cannot recognize automatically.",
      "ពិនិត្យលទ្ធផលដោយភ្នែកផ្ទាល់សម្រាប់ទិន្នន័យសម្ងាត់ផ្សេងទៀត (ដូចជាឈ្មោះពេញ ឬអាសយដ្ឋាន) ដែលលំនាំ regex មិនអាចសម្គាល់ដោយស្វ័យប្រវត្តិ។",
    ],
    security: [
      "Redaction executes strictly offline in browser memory (localOnly: true); neither the original sensitive values nor the masked output are logged or transmitted.",
      "ការបិទបាំងដំណើរការក្រៅបណ្ដាញទាំងស្រុងក្នុងកម្មវិធីរុករក (localOnly: true) ដោយមិនកត់ត្រា ឬបញ្ជូនទិន្នន័យដើម និងលទ្ធផលទៅខាងក្រៅឡើយ។",
    ],
    related: "sql-sensitive-data-detector",
    errorProblem: [
      "Masked INSERT statements fail to execute when reloaded into a staging database.",
      "ពាក្យបញ្ជា INSERT ដែលបានបិទបាំងមិនអាចដំណើរការបានពេលបញ្ចូលក្នុងមូលដ្ឋានទិន្នន័យសាកល្បង។",
    ],
    errorCause: [
      "The default [REDACTED] token violates UNIQUE email constraints or exceeds column length limits such as VARCHAR(10).",
      "អត្ថបទ [REDACTED] លំនាំដើមអាចបំពាន UNIQUE constraint លើអ៊ីមែល ឬវែងជាងដែនកំណត់ជួរឈរដូចជា VARCHAR(10)។",
    ],
    errorFix: [
      "Use a shorter maskToken for debugging excerpts or use database-side SQL masking queries (such as SQL Data Masking Generator) when reloading valid staging tables.",
      "ប្រើ maskToken ខ្លីជាងសម្រាប់អត្ថបទពិនិត្យកំហុស ឬប្រើសំណួរ SQL masking លើមូលដ្ឋានទិន្នន័យពេលបង្កើតទិន្នន័យសាកល្បងពេញលេញ។",
    ],
    verifyLabel: ["Confirm no unmasked emails remain in staging via psql", "ផ្ទៀងផ្ទាត់ថាគ្មានអ៊ីមែលមិនទាន់បិទបាំងសេសសល់លើ staging តាម psql"],
    verifyCommand: 'psql "$STAGING_DATABASE_URL" -c "SELECT id, email FROM customers WHERE email NOT LIKE \'%REDACTED%\' LIMIT 5;"',
  },

  "sql-query-security-analyzer": {
    nameKh: "កម្មវិធីវិភាគសុវត្ថិភាពសំណួរ SQL",
    overview: [
      "Performs browser-local static security analysis across multi-statement SQL scripts to detect GRANT ALL, TO PUBLIC, SUPERUSER/WITH GRANT OPTION escalations, unbounded writes without WHERE, and OS/filesystem primitives.",
      "អនុវត្តការវិភាគសុវត្ថិភាពឋិតិវន្តផ្ទាល់ក្នុងកម្មវិធីរុករកលើស្គ្រីប SQL ដើម្បីរក GRANT ALL, TO PUBLIC, SUPERUSER/WITH GRANT OPTION, ការលុប/កែគ្មាន WHERE និងពាក្យបញ្ជាប្រព័ន្ធឯកសារ។",
    ],
    purpose: [
      "Act as a pre-execution safety checkpoint for DBA scripts and CI migration reviews so privilege escalations and dangerous OS commands like COPY PROGRAM or xp_cmdshell are blocked early.",
      "ដើរតួជាចំណុចត្រួតពិនិត្យសុវត្ថិភាពមុនដំណើរការស្គ្រីប DBA និង migration ដើម្បីទប់ស្កាត់ការលើកសិទ្ធិ និងពាក្យបញ្ជាគ្រោះថ្នាក់ដូចជា COPY PROGRAM ឬ xp_cmdshell។",
    ],
    whenToUse: [
      "Use before executing third-party installation scripts, vendor patches, or pull-request SQL migrations against staging or production databases.",
      "ប្រើមុនដំណើរការស្គ្រីបដំឡើងពីភាគីទីបី ស្គ្រីបកែបញ្ហា ឬ migration លើមូលដ្ឋានទិន្នន័យសាកល្បង និងផលិតកម្ម។",
    ],
    step: [
      "Paste the complete SQL script into source, select the target engine in dialect, and verify passed is true or resolve every high-severity code in findings by statementIndex.",
      "បិទភ្ជាប់ស្គ្រីប SQL ពេញលេញក្នុង source ជ្រើស dialect ម៉ាស៊ីនគោលដៅ រួចពិនិត្យស្ថានភាព passed និងដោះស្រាយកូដហានិភ័យខ្ពស់តាម statementIndex។",
    ],
    useCase: [
      "Auditing a vendor onboarding script and blocking GRANT ALL ON SCHEMA public TO PUBLIC alongside a COPY ... TO PROGRAM shell call.",
      "ត្រួតពិនិត្យស្គ្រីបដំឡើងពីដៃគូ ហើយរកឃើញ និងទប់ស្កាត់ GRANT ALL ON SCHEMA public TO PUBLIC រួមទាំង COPY ... TO PROGRAM។",
    ],
    bestPractice: [
      "Execute routine migrations with a non-superuser role that lacks filesystem/OS privileges so even unreviewed scripts cannot invoke server-side command execution.",
      "ដំណើរការ migration ដោយប្រើ role មិនមែន superuser ដែលគ្មានសិទ្ធិចូលប្រព័ន្ធឯកសារ ដើម្បីកាត់បន្ថយហានិភ័យបំផុត។",
    ],
    security: [
      "All static statement splitting and policy checks happen locally inside your browser; scripts and credentials are never logged or transmitted.",
      "ការបំបែកពាក្យបញ្ជា និងពិនិត្យគោលនយោបាយសុវត្ថិភាពដំណើរការផ្ទាល់ក្នុងកម្មវិធីរុករក ដោយគ្មានការកត់ត្រា ឬផ្ញើចេញក្រៅឡើយ។",
    ],
    related: "sql-database-permission-analyzer",
    errorProblem: [
      "A legitimate admin backup script triggers an OS_OR_FS_ACCESS high-severity finding.",
      "ស្គ្រីបគ្រប់គ្រងត្រឹមត្រូវបង្ហាញការព្រមានកម្រិតខ្ពស់ OS_OR_FS_ACCESS។",
    ],
    errorCause: [
      "Static analysis flags server-side file primitives (COPY PROGRAM, LOAD_FILE, INTO OUTFILE, pg_read_file) regardless of caller intent because they expand attack surface.",
      "ការវិភាគឋិតិវន្តព្រមានរាល់ពាក្យបញ្ជាចូលប្រព័ន្ធឯកសារ (COPY PROGRAM, LOAD_FILE, INTO OUTFILE, pg_read_file) ដោយសារវាមានហានិភ័យខ្ពស់។",
    ],
    errorFix: [
      "Replace server-side COPY/OUTFILE with client-side psql \\copy or pg_dump / mysqldump utilities running under an unprivileged operator account.",
      "ជំនួស COPY/OUTFILE លើម៉ាស៊ីនមេដោយពាក្យបញ្ជាខាង client ដូចជា psql \\copy ឬ pg_dump / mysqldump ជំនួសវិញ។",
    ],
    verifyLabel: [
      "Check which PostgreSQL roles hold superuser or program privileges",
      "ពិនិត្យ role PostgreSQL ដែលមានសិទ្ធិ superuser ឬដំណើរការកម្មវិធី",
    ],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SELECT rolname, rolsuper, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolsuper OR rolbypassrls;"',
  },

  "sql-destructive-statement-detector": {
    nameKh: "កម្មវិធីរកពាក្យបញ្ជា SQL បំផ្លាញទិន្នន័យ",
    overview: [
      "Statically parses multi-statement SQL scripts locally in the browser to flag DROP, TRUNCATE, ALTER ... DROP, and DELETE/UPDATE statements missing a WHERE filter with exact line numbers.",
      "វិភាគឋិតិវន្តលើស្គ្រីប SQL ច្រើនពាក្យបញ្ជាផ្ទាល់ក្នុងកម្មវិធីរុករក ដើម្បីរក DROP, TRUNCATE, ALTER ... DROP និង DELETE/UPDATE ដែលគ្មាន WHERE ព្រមទាំងលេខបន្ទាត់ច្បាស់លាស់។",
    ],
    purpose: [
      "Stop accidental data loss during hotfixes, release migrations, and ad-hoc DBA maintenance before irreversible statements touch production tables.",
      "ទប់ស្កាត់ការបាត់បង់ទិន្នន័យដោយចៃដន្យអំឡុងពេលជួសជុលបន្ទាន់ migration ឬការថែទាំ DBA មុនពាក្យបញ្ជាមិនអាចត្រឡប់វិញដំណើរការលើផលិតកម្ម។",
    ],
    whenToUse: [
      "Use as a mandatory pre-flight review step before running Flyway/Liquibase migrations, backfill scripts, or cleanup SQL in production.",
      "ប្រើជាជំហានត្រួតពិនិត្យចាំបាច់មុនដំណើរការ Flyway/Liquibase migration ស្គ្រីបសម្អាត ឬកែទិន្នន័យលើផលិតកម្ម។",
    ],
    step: [
      "Paste the entire migration or maintenance script into source, choose the matching dialect, and inspect hasDestructiveStatements, destructiveCount, and every flagged statement's line and reason.",
      "បិទភ្ជាប់ស្គ្រីប migration ឬថែទាំពេញលេញក្នុង source ជ្រើស dialect ត្រឹមត្រូវ រួចពិនិត្យ hasDestructiveStatements និងលេខបន្ទាត់នៃពាក្យបញ្ជាគ្រោះថ្នាក់នីមួយៗ។",
    ],
    useCase: [
      "Catching an unguarded UPDATE invoices SET status = 'archived'; (missing WHERE) buried on line 84 of a deployment script.",
      "ចាប់បានពាក្យបញ្ជា UPDATE invoices SET status = 'archived'; ដែលភ្លេចលក្ខខណ្ឌ WHERE នៅបន្ទាត់ទី 84 នៃស្គ្រីបដាក់ឱ្យដំណើរការ។",
    ],
    bestPractice: [
      "Wrap risky DML changes inside explicit BEGIN ... ROLLBACK dry runs, verify affected row counts with SELECT count(*) first, and take a verified backup before any DROP or TRUNCATE.",
      "សាកល្បង DML ក្នុង BEGIN ... ROLLBACK ពិនិត្យចំនួនជួរដេកដោយ SELECT count(*) ជាមុន និងបម្រុងទុកទិន្នន័យមុនដំណើរការ DROP ឬ TRUNCATE។",
    ],
    security: [
      "Statement scanning runs completely locally inside your browser without recording or transmitting production scripts or table names.",
      "ការស្កេនពាក្យបញ្ជាដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករកផ្ទាល់ ដោយមិនកត់ត្រា ឬបញ្ជូនស្គ្រីបផលិតកម្មទៅខាងក្រៅឡើយ។",
    ],
    related: "sql-migration-validator",
    errorProblem: [
      "A DELETE statement with a tautology like WHERE 1 = 1 is not flagged as missing WHERE.",
      "ពាក្យបញ្ជា DELETE ដែលមាន WHERE 1 = 1 មិនត្រូវបានរាយការណ៍ថាខ្វះ WHERE ទេ។",
    ],
    errorCause: [
      "The static token check verifies the structural presence of a WHERE keyword rather than evaluating predicate truthiness.",
      "ការពិនិត្យឋិតិវន្តផ្ទៀងផ្ទាត់តែវត្តមានពាក្យគន្លឹះ WHERE ដោយមិនវាយតម្លៃលទ្ធផលតក្កវិទ្យានៃលក្ខខណ្ឌឡើយ។",
    ],
    errorFix: [
      "Review every flagged and unflagged DELETE/UPDATE predicate during peer review and run an isolated transaction dry run to confirm exact row counts.",
      "ពិនិត្យលក្ខខណ្ឌ WHERE នៃរាល់ DELETE/UPDATE ជាមួយក្រុមការងារ ហើយសាកល្បងក្នុង transaction ដើម្បីផ្ទៀងផ្ទាត់ចំនួនជួរដេកពិត។",
    ],
    verifyLabel: [
      "Dry-run a migration inside a rolled-back PostgreSQL transaction",
      "សាកល្បង migration ក្នុង transaction ដែល ROLLBACK លើ PostgreSQL",
    ],
    verifyCommand: 'psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "BEGIN; \\i migration.sql; ROLLBACK;"',
  },

  "sql-create-user-generator": {
    nameKh: "កម្មវិធីបង្កើត SQL CREATE USER",
    overview: [
      "Generates hardened, dialect-specific CREATE ROLE / CREATE USER / CREATE LOGIN statements with client-side password strength checks and least-privilege defaults directly in the browser.",
      "បង្កើតពាក្យបញ្ជា CREATE ROLE / CREATE USER / CREATE LOGIN ដែលមានសុវត្ថិភាពតាម dialect ភ្ជាប់ការពិនិត្យភាពរឹងមាំពាក្យសម្ងាត់ផ្ទាល់ក្នុងកម្មវិធីរុករក។",
    ],
    purpose: [
      "Standardize onboarding of service accounts with NOSUPERUSER, REQUIRE SSL, or CHECK_POLICY = ON flags while keeping real secrets safely inside your vault workflow.",
      "ធ្វើឱ្យការបង្កើតគណនីសេវាកម្មមានស្តង់ដារដោយភ្ជាប់ NOSUPERUSER, REQUIRE SSL ឬ CHECK_POLICY = ON និងរក្សាពាក្យសម្ងាត់សម្ងាត់ក្នុង vault។",
    ],
    whenToUse: [
      "Use when provisioning a dedicated runtime account for a new microservice, ETL pipeline, or read-only reporting user across PostgreSQL, MySQL, MariaDB, SQL Server, or Oracle.",
      "ប្រើពេលបង្កើតគណនីដាច់ដោយឡែកសម្រាប់ microservice ថ្មី ប្រព័ន្ធ ETL ឬអ្នកប្រើរបាយការណ៍លើ PostgreSQL, MySQL, MariaDB, SQL Server ឬ Oracle។",
    ],
    step: [
      "Select dialect, specify username, keep the vault placeholder or test a secret in password, set client host (for MySQL/MariaDB), and copy the generated create-user.sql script.",
      "ជ្រើស dialect បញ្ចូល username ទុក placeholder ឬពិនិត្យពាក្យសម្ងាត់ក្នុង password កំណត់ host (សម្រាប់ MySQL/MariaDB) រួចចម្លងស្គ្រីប create-user.sql។",
    ],
    useCase: [
      "Creating an isolated MySQL user 'billing_svc'@'10.0.%' with REQUIRE SSL instead of granting wildcard '%' host access.",
      "បង្កើតអ្នកប្រើ MySQL 'billing_svc'@'10.0.%' ដែលតម្រូវ REQUIRE SSL ជំនួសឱ្យការបើក host '%' ទូលាយ។",
    ],
    bestPractice: [
      "Leave the password field as <STRONG_PASSWORD_FROM_VAULT> when generating scripts for version control, and inject the real secret only at execution time via your secrets manager.",
      "ទុកប្រអប់ password ជា <STRONG_PASSWORD_FROM_VAULT> ពេលបង្កើតស្គ្រីបសម្រាប់ Git ហើយបញ្ចូលពាក្យសម្ងាត់ពិតពី secrets manager តែពេលដំណើរការប៉ុណ្ណោះ។",
    ],
    security: [
      "Password evaluation and DDL formatting run strictly inside local browser memory; credentials are never logged, persisted, or transmitted to any server.",
      "ការពិនិត្យពាក្យសម្ងាត់ និងការបង្កើត DDL ដំណើរការតែក្នុងអង្គចងចាំកម្មវិធីរុករកប៉ុណ្ណោះ ដោយមិនកត់ត្រា រក្សាទុក ឬផ្ញើពាក្យសម្ងាត់ឡើយ។",
    ],
    related: "sql-grant-generator",
    errorProblem: [
      "Generated CREATE USER output shows a comment instead of SQL when SQLite is selected.",
      "លទ្ធផល CREATE USER បង្ហាញតែមតិយោបល់ជំនួសពាក្យបញ្ជា SQL ពេលជ្រើស SQLite។",
    ],
    errorCause: [
      "SQLite is an embedded single-file engine that delegates access control to OS file permissions rather than database user accounts.",
      "SQLite ជាមូលដ្ឋានទិន្នន័យឯកសារក្នុងម៉ាស៊ីនដែលប្រើសិទ្ធិប្រព័ន្ធប្រតិបត្តិការជំនួសគណនីអ្នកប្រើមូលដ្ឋានទិន្នន័យ។",
    ],
    errorFix: [
      "Choose a client-server engine in dialect (PostgreSQL, MySQL, MariaDB, SQL Server, or Oracle), or protect SQLite files with chmod 600 OS permissions.",
      "ជ្រើសម៉ាស៊ីន client-server ក្នុង dialect (PostgreSQL, MySQL, MariaDB, SQL Server ឬ Oracle) ឬការពារឯកសារ SQLite ដោយសិទ្ធិ chmod 600។",
    ],
    verifyLabel: ["Verify new login role attributes in PostgreSQL", "ផ្ទៀងផ្ទាត់លក្ខណៈ role អ្នកប្រើថ្មីក្នុង PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolinherit FROM pg_roles WHERE rolname = \'app_service\';"',
  },

  "sql-alter-user-generator": {
    nameKh: "កម្មវិធីបង្កើត SQL ALTER USER",
    overview: [
      "Builds dialect-accurate ALTER ROLE, ALTER USER, and ALTER LOGIN statements locally in the browser for scheduled password rotation, immediate account locking, and safe unlocking.",
      "បង្កើតពាក្យបញ្ជា ALTER ROLE, ALTER USER និង ALTER LOGIN ត្រឹមត្រូវតាម dialect ផ្ទាល់ក្នុងកម្មវិធីរុករក សម្រាប់ការប្ដូរពាក្យសម្ងាត់ ការចាក់សោគណនីបន្ទាន់ និងការដោះសោ។",
    ],
    purpose: [
      "Eliminate syntax guesswork across engines during urgent incident containment (locking a compromised account) or routine 90-day credential rotation runbooks.",
      "លុបបំបាត់ភាពច្រឡំវាក្យសម្ពន្ធរវាងម៉ាស៊ីនអំឡុងពេលទប់ស្កាត់ឧប្បត្តិហេតុបន្ទាន់ (ចាក់សោគណនី) ឬការប្ដូរពាក្យសម្ងាត់ប្រចាំ 90 ថ្ងៃ។",
    ],
    whenToUse: [
      "Use during credential rotation windows, employee offboarding freezes, or emergency response when revoking login access without dropping owned objects.",
      "ប្រើអំឡុងពេលប្ដូរពាក្យសម្ងាត់ ការផ្អាកគណនីបុគ្គលិកចាកចេញ ឬការបិទសិទ្ធិចូលបន្ទាន់ដោយមិនលុបវត្ថុដែលគណនីនោះជាម្ចាស់។",
    ],
    step: [
      "Pick dialect, enter username, choose action (ROTATE_PASSWORD, LOCK_ACCOUNT, or UNLOCK_ACCOUNT), supply a vault placeholder in newPassword when rotating, and copy alter-user.sql.",
      "ជ្រើស dialect បញ្ចូល username ជ្រើសសកម្មភាព action (ROTATE_PASSWORD, LOCK_ACCOUNT ឬ UNLOCK_ACCOUNT) ដាក់ placeholder ក្នុង newPassword ពេលប្ដូរ រួចចម្លង alter-user.sql។",
    ],
    useCase: [
      "Locking a suspected compromised reporting account via ALTER ROLE bi_reader NOLOGIN; while preserving audit history and owned views.",
      "ចាក់សោគណនីរបាយការណ៍ដែលសង្ស័យថាបែកធ្លាយដោយ ALTER ROLE bi_reader NOLOGIN; ដោយនៅរក្សាកំណត់ហេតុ audit និង view។",
    ],
    bestPractice: [
      "After locking a compromised account, also terminate its active database sessions (pg_terminate_backend or KILL) because NOLOGIN/LOCK only blocks new connections.",
      "ក្រោយចាក់សោគណនីដែលមានហានិភ័យ ត្រូវបិទ session ដែលកំពុងភ្ជាប់ស្រាប់ (pg_terminate_backend ឬ KILL) ព្រោះ NOLOGIN/LOCK រាំងស្ទះតែការភ្ជាប់ថ្មីប៉ុណ្ណោះ។",
    ],
    security: [
      "All credential rotation statements are composed locally inside your browser; entered passwords are never logged, stored, or transmitted.",
      "ពាក្យបញ្ជាប្ដូរពាក្យសម្ងាត់ត្រូវបានបង្កើតផ្ទាល់ក្នុងកម្មវិធីរុករក ដោយមិនកត់ត្រា រក្សាទុក ឬផ្ញើពាក្យសម្ងាត់ដែលបញ្ចូលឡើយ។",
    ],
    related: "sql-password-policy-generator",
    errorProblem: [
      "MySQL reports Operation ALTER USER failed when running the generated statement.",
      "MySQL រាយការណ៍កំហុស Operation ALTER USER failed ពេលដំណើរការពាក្យបញ្ជា។",
    ],
    errorCause: [
      "The generated MySQL template targets username@'%', whereas your actual account may be scoped to a specific CIDR or host such as '10.0.%' or 'localhost'.",
      "គំរូ MySQL ប្រើ username@'%' ប៉ុន្តែគណនីពិតរបស់អ្នកអាចត្រូវបានកំណត់ជាមួយ host ជាក់លាក់ដូចជា '10.0.%' ឬ 'localhost'។",
    ],
    errorFix: [
      "Query mysql.user to confirm the exact user@host pair and substitute that host string before executing ALTER USER.",
      "ពិនិត្យតារាង mysql.user ដើម្បីរកគូ user@host ពិតប្រាកដ រួចជំនួស host នោះមុនដំណើរការ ALTER USER។",
    ],
    verifyLabel: ["Confirm MySQL user host and account lock status", "ផ្ទៀងផ្ទាត់ host និងស្ថានភាពចាក់សោគណនីលើ MySQL"],
    verifyCommand: "mysql -u root -p -e \"SELECT user, host, account_locked FROM mysql.user WHERE user = 'app_service';\"",
  },

  "sql-drop-user-generator": {
    nameKh: "កម្មវិធីបង្កើត SQL DROP USER",
    overview: [
      "Generates guarded DROP ROLE / DROP USER / DROP LOGIN statements locally in the browser with an explicit destructive-action review header and PostgreSQL ownership-reassignment reminder.",
      "បង្កើតពាក្យបញ្ជា DROP ROLE / DROP USER / DROP LOGIN ដែលមានការប្រុងប្រយ័ត្នផ្ទាល់ក្នុងកម្មវិធីរុករក ភ្ជាប់ក្បាលព្រមានសកម្មភាពលុប និងការរំលឹក REASSIGN OWNED សម្រាប់ PostgreSQL។",
    ],
    purpose: [
      "Decommission departed employee accounts and retired microservice logins cleanly without overlooking owned tables, schemas, or Oracle CASCADE side effects.",
      "លុបគណនីបុគ្គលិកចាកចេញ និងគណនីសេវាកម្មចាស់ដោយស្អាត ដោយមិនភ្លេចពិនិត្យតារាងដែលគណនីនោះជាម្ចាស់ ឬផលប៉ះពាល់ Oracle CASCADE។",
    ],
    whenToUse: [
      "Use during formal user deprovisioning after rotating services off a legacy login and verifying that no active jobs depend on it.",
      "ប្រើអំឡុងពេលដកគណនីផ្លូវការ បន្ទាប់ពីប្ដូរសេវាកម្មចេញពីគណនីចាស់ និងផ្ទៀងផ្ទាត់ថាគ្មានការងារណាពឹងផ្អែកលើវាទៀត។",
    ],
    step: [
      "Select the target dialect, enter the departing account name in username, review the generated destructive warning banner and ownership comment, and execute drop-user.sql only after peer verification.",
      "ជ្រើស dialect បញ្ចូលឈ្មោះគណនីក្នុង username អានសារព្រមាន និងការរំលឹកផ្ទេរកម្មសិទ្ធិ រួចដំណើរការ drop-user.sql ក្រោយផ្ទៀងផ្ទាត់ជាមួយក្រុម។",
    ],
    useCase: [
      "Decommissioning a retired contractor login on PostgreSQL by running REASSIGN OWNED BY contractor_joe TO app_owner; followed by DROP OWNED and DROP ROLE IF EXISTS.",
      "ដកគណនីអ្នកម៉ៅការចាស់លើ PostgreSQL ដោយប្រើ REASSIGN OWNED BY contractor_joe TO app_owner; រួចតាមដោយ DROP OWNED និង DROP ROLE IF EXISTS។",
    ],
    bestPractice: [
      "Lock the account for a 7-to-30-day scream test before issuing DROP USER, especially on Oracle where DROP USER ... CASCADE deletes the entire user schema.",
      "ចាក់សោគណនីសាកល្បងរយៈពេល 7–30 ថ្ងៃមុនលុបដោយ DROP USER ជាពិសេសលើ Oracle ដែល DROP USER ... CASCADE លុប schema ទាំងមូល។",
    ],
    security: [
      "Account identifiers are formatted strictly inside your browser with zero external logging, preventing disclosure of internal user inventories.",
      "ឈ្មោះគណនីត្រូវបានរៀបចំផ្ទាល់ក្នុងកម្មវិធីរុករកដោយគ្មានការកត់ត្រាខាងក្រៅ ការពារកុំឱ្យលេចធ្លាយបញ្ជីអ្នកប្រើផ្ទៃក្នុង។",
    ],
    related: "sql-alter-user-generator",
    errorProblem: [
      "PostgreSQL refuses DROP ROLE with 'role cannot be dropped because some objects depend on it'.",
      "PostgreSQL បដិសេធ DROP ROLE ដោយសារមានវត្ថុ ឬសិទ្ធិនៅពឹងផ្អែកលើ role នោះ។",
    ],
    errorCause: [
      "The departing role still owns tables, functions, or holds residual object privileges inside one or more databases.",
      "Role ដែលត្រូវលុបនៅតែជាម្ចាស់តារាង អនុគមន៍ ឬមានសិទ្ធិលើវត្ថុណាមួយក្នុងមូលដ្ឋានទិន្នន័យ។",
    ],
    errorFix: [
      "Connect to each database where the role holds objects, run REASSIGN OWNED BY user TO owner; and DROP OWNED BY user;, then re-run DROP ROLE.",
      "ភ្ជាប់ទៅមូលដ្ឋានទិន្នន័យនីមួយៗ ដំណើរការ REASSIGN OWNED BY user TO owner; និង DROP OWNED BY user; រួចសឹម DROP ROLE។",
    ],
    verifyLabel: ["List objects owned by a role before dropping in PostgreSQL", "ពិនិត្យវត្ថុដែល role ជាម្ចាស់មុនលុបក្នុង PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SELECT n.nspname, c.relname, c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_roles r ON r.oid = c.relowner WHERE r.rolname = \'departed_user\';"',
  },

  "sql-create-role-generator": {
    nameKh: "កម្មវិធីបង្កើត SQL CREATE ROLE",
    overview: [
      "Produces least-privilege CREATE ROLE DDL locally in the browser across PostgreSQL, MySQL, MariaDB, SQL Server, and Oracle to organize permissions by functional role rather than individual users.",
      "បង្កើតពាក្យបញ្ជា CREATE ROLE តាមគោលការណ៍សិទ្ធិអប្បបរមាផ្ទាល់ក្នុងកម្មវិធីរុករកសម្រាប់ PostgreSQL, MySQL, MariaDB, SQL Server និង Oracle ដើម្បីគ្រប់គ្រងសិទ្ធិតាមតួនាទី។",
    ],
    purpose: [
      "Establish clean Role-Based Access Control (RBAC) groups with NOLOGIN and NOSUPERUSER safeguards so privileges are granted once to roles and inherited cleanly by member accounts.",
      "បង្កើតក្រុមតួនាទី RBAC ស្អាតដោយមាន NOLOGIN និង NOSUPERUSER ដើម្បីផ្ដល់សិទ្ធិតែម្ដងលើតួនាទី និងចែកចាយទៅអ្នកប្រើជាសមាជិក។",
    ],
    whenToUse: [
      "Use when setting up standard database permission tiers such as app_rw, app_ro, migrator, and analyst during environment bootstrapping.",
      "ប្រើពេលរៀបចំថ្នាក់សិទ្ធិមូលដ្ឋានទិន្នន័យស្តង់ដារដូចជា app_rw, app_ro, migrator និង analyst ពេលចាប់ផ្ដើមបរិស្ថានថ្មី។",
    ],
    step: [
      "Choose your SQL dialect, enter the functional group identifier in roleName, and copy the generated create-role.sql statement.",
      "ជ្រើស dialect បញ្ចូលឈ្មោះក្រុមតួនាទីក្នុង roleName រួចចម្លងពាក្យបញ្ជា create-role.sql ដែលបានបង្កើត។",
    ],
    useCase: [
      "Creating a non-login PostgreSQL role app_analyst with NOSUPERUSER NOCREATEDB NOCREATEROLE before assigning SELECT grants on curated analytics views.",
      "បង្កើត role PostgreSQL app_analyst ដែលមិនអាច login ដោយមាន NOSUPERUSER NOCREATEDB NOCREATEROLE មុនផ្ដល់សិទ្ធិ SELECT លើ view វិភាគ។",
    ],
    bestPractice: [
      "Keep role names descriptive of job function (e.g., billing_readonly) and never attach login passwords directly to shared RBAC roles.",
      "ដាក់ឈ្មោះ role តាមមុខងារច្បាស់លាស់ (ដូចជា billing_readonly) ហើយកុំភ្ជាប់ពាក្យសម្ងាត់ login ផ្ទាល់លើ role រួម។",
    ],
    security: [
      "Role DDL generation occurs completely offline in browser memory with no logging or transmission of internal RBAC naming conventions.",
      "ការបង្កើត DDL តួនាទីដំណើរការក្រៅបណ្ដាញទាំងស្រុងក្នុងកម្មវិធីរុករក ដោយគ្មានការកត់ត្រា ឬផ្ញើព័ត៌មានរចនាសម្ព័ន្ធ RBAC ចេញក្រៅឡើយ។",
    ],
    related: "sql-read-only-access-generator",
    errorProblem: [
      "MySQL users granted a newly created role still receive access-denied errors upon connecting.",
      "អ្នកប្រើ MySQL ដែលទទួលបាន role ថ្មីនៅតែជួបកំហុសគ្មានសិទ្ធិពេលភ្ជាប់។",
    ],
    errorCause: [
      "MySQL 8 roles are inactive by default until explicitly activated with SET DEFAULT ROLE ALL TO user or SET ROLE.",
      "ក្នុង MySQL 8 role មិនសកម្មដោយស្វ័យប្រវត្តិទេ រហូតដល់បើកដោយ SET DEFAULT ROLE ALL TO user ឬ SET ROLE។",
    ],
    errorFix: [
      "Follow CREATE ROLE and GRANT role TO user with SET DEFAULT ROLE ALL TO 'alice'@'10.0.%'; so role privileges activate automatically at login.",
      "បន្ថែម SET DEFAULT ROLE ALL TO 'alice'@'10.0.%'; បន្ទាប់ពី GRANT role ដើម្បីឱ្យសិទ្ធិដំណើរការស្វ័យប្រវត្តិពេលចូលប្រើ។",
    ],
    verifyLabel: [
      "Confirm role exists without login privileges in PostgreSQL",
      "ផ្ទៀងផ្ទាត់ថា role ត្រូវបានបង្កើតដោយគ្មានសិទ្ធិ login ក្នុង PostgreSQL",
    ],
    verifyCommand: 'psql "$DATABASE_URL" -c "SELECT rolname, rolcanlogin, rolsuper FROM pg_roles WHERE rolname = \'app_analyst\';"',
  },

  "sql-drop-role-generator": {
    nameKh: "កម្មវិធីបង្កើត SQL DROP ROLE",
    overview: [
      "Emits dialect-aware DROP ROLE statements prefixed with a destructive-change warning banner locally in the browser so DBAs safely retire obsolete RBAC groups.",
      "បង្កើតពាក្យបញ្ជា DROP ROLE តាម dialect ភ្ជាប់ផ្ទាំងព្រមានសកម្មភាពលុបផ្ទាល់ក្នុងកម្មវិធីរុករក ដើម្បីជួយ DBA លុបក្រុមតួនាទី RBAC ចាស់ដោយសុវត្ថិភាព។",
    ],
    purpose: [
      "Remove unused legacy roles that clutter permission audits while preventing accidental breakage of dependent views, policies, or role memberships.",
      "សម្អាត role ចាស់ដែលមិនប្រើចេញពីសវនកម្មសិទ្ធិ ដោយការពារកុំឱ្យប៉ះពាល់ដល់ view គោលនយោបាយ RLS ឬសមាជិកភាព role។",
    ],
    whenToUse: [
      "Use after migrating users off a deprecated role during RBAC consolidation or post-audit privilege cleanup.",
      "ប្រើក្រោយផ្ទេរអ្នកប្រើចេញពី role ចាស់អំឡុងពេលបង្រួម RBAC ឬការសម្អាតសិទ្ធិក្រោយសវនកម្ម។",
    ],
    step: [
      "Select the database dialect, enter the retired role identifier in roleName, review the destructive header in drop-role.sql, and verify no active members remain before execution.",
      "ជ្រើស dialect បញ្ចូលឈ្មោះតួនាទីចាស់ក្នុង roleName ពិនិត្យក្បាលព្រមានក្នុង drop-role.sql និងផ្ទៀងផ្ទាត់ថាគ្មានសមាជិកនៅសល់មុនដំណើរការ។",
    ],
    useCase: [
      "Retiring a deprecated legacy_role on PostgreSQL after migrating analysts to readonly_analytics and revoking all remaining table grants.",
      "លុប legacy_role ចាស់លើ PostgreSQL ក្រោយផ្ទេរអ្នកវិភាគទៅ readonly_analytics និងដកសិទ្ធិតារាងទាំងអស់រួច។",
    ],
    bestPractice: [
      "Audit role memberships (pg_auth_members or sys.database_role_members) and RLS policy references before dropping any role in production.",
      "ត្រួតពិនិត្យសមាជិកភាព role (pg_auth_members ឬ sys.database_role_members) និងគោលនយោបាយ RLS មុនលុប role ណាមួយលើផលិតកម្ម។",
    ],
    security: [
      "Generated DCL stays strictly client-side in browser memory without logging internal role inventories to external servers.",
      "ពាក្យបញ្ជា DCL ដែលបង្កើតស្ថិតតែក្នុងអង្គចងចាំកម្មវិធីរុករក ដោយមិនកត់ត្រាបញ្ជីតួនាទីផ្ទៃក្នុងទៅខាងក្រៅឡើយ។",
    ],
    related: "sql-revoke-generator",
    errorProblem: [
      "SQL Server fails DROP ROLE because the role still contains member principals.",
      "SQL Server បដិសេធ DROP ROLE ដោយសារ role នៅតែមានសមាជិកភ្ជាប់នៅឡើយ។",
    ],
    errorCause: [
      "SQL Server requires every member to be removed with ALTER ROLE ... DROP MEMBER before the role itself can be dropped.",
      "SQL Server តម្រូវឱ្យដកសមាជិកទាំងអស់ចេញដោយ ALTER ROLE ... DROP MEMBER មុនអាចលុប role បាន។",
    ],
    errorFix: [
      "Query sys.database_role_members, remove each member via ALTER ROLE legacy_role DROP MEMBER [user], and then run DROP ROLE.",
      "ពិនិត្យ sys.database_role_members ដកសមាជិកនីមួយៗដោយ ALTER ROLE legacy_role DROP MEMBER [user] រួចសឹម DROP ROLE។",
    ],
    verifyLabel: ["Check remaining members of a role in PostgreSQL", "ពិនិត្យសមាជិកដែលនៅសល់ក្នុង role លើ PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SELECT r.rolname AS role, m.rolname AS member FROM pg_auth_members am JOIN pg_roles r ON r.oid = am.roleid JOIN pg_roles m ON m.oid = am.member WHERE r.rolname = \'legacy_role\';"',
  },

  "sql-grant-generator": {
    nameKh: "កម្មវិធីបង្កើត SQL GRANT",
    overview: [
      "Validates requested SQL privileges against a safe allowlist locally in the browser, quotes objects per dialect, emits scoped GRANT statements, and prepends a warning header whenever ALL is chosen.",
      "ផ្ទៀងផ្ទាត់សិទ្ធិ SQL តាមបញ្ជីអនុញ្ញាតផ្ទាល់ក្នុងកម្មវិធីរុករក ដាក់សញ្ញាសម្រង់សុវត្ថិភាពតាម dialect បង្កើត GRANT ចំគោលដៅ និងដាក់ក្បាលព្រមានពេលជ្រើស ALL។",
    ],
    purpose: [
      "Enforce fine-grained, least-privilege object permissions (SELECT, INSERT, UPDATE, DELETE, REFERENCES, EXECUTE, USAGE) without sloppy wildcard grants.",
      "អនុវត្តសិទ្ធិលើវត្ថុតាមគោលការណ៍អប្បបរមា (SELECT, INSERT, UPDATE, DELETE, REFERENCES, EXECUTE, USAGE) ជំនួសការផ្ដល់សិទ្ធិទូលាយហួសហេតុ។",
    ],
    whenToUse: [
      "Use when onboarding a microservice to a specific table or view, authoring access-request tickets, or building repeatable Terraform/migration DCL scripts.",
      "ប្រើពេលផ្ដល់សិទ្ធិឱ្យ microservice លើតារាង ឬ view ជាក់លាក់ រៀបចំសំណើសិទ្ធិ ឬសរសេរស្គ្រីប DCL ក្នុង migration។",
    ],
    step: [
      "Select dialect, enter the receiving user or role in principal, specify the schema/table in targetObject, list comma-separated actions in privileges, and copy grant.sql.",
      "ជ្រើស dialect បញ្ចូលអ្នកប្រើ ឬ role ក្នុង principal បញ្ចូលតារាង/វត្ថុក្នុង targetObject រាយសិទ្ធិក្នុង privileges រួចចម្លង grant.sql។",
    ],
    useCase: [
      "Granting SELECT, INSERT, UPDATE (intentionally excluding DELETE) on orders to app_service so runtime bugs cannot hard-delete order history.",
      "ផ្ដល់សិទ្ធិ SELECT, INSERT, UPDATE (មិនផ្ដល់ DELETE) លើតារាង orders ដល់ app_service ដើម្បីការពារការលុបប្រវត្តិបញ្ជាទិញ។",
    ],
    bestPractice: [
      "Grant privileges to functional roles rather than named individuals, avoid GRANT ALL and WITH GRANT OPTION, and pair table grants with schema USAGE on PostgreSQL.",
      "ផ្ដល់សិទ្ធិទៅ role មុខងារជំនួសបុគ្គល ជៀសវាង GRANT ALL និង WITH GRANT OPTION ហើយកុំភ្លេច GRANT USAGE ON SCHEMA លើ PostgreSQL។",
    ],
    security: [
      "DCL construction runs entirely inside your local browser with strict privilege allowlisting and zero external logging of principals or object names.",
      "ការបង្កើត DCL ដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករកដោយមានបញ្ជីត្រួតពិនិត្យសិទ្ធិ និងគ្មានការកត់ត្រាឈ្មោះអ្នកប្រើ ឬតារាងឡើយ។",
    ],
    related: "sql-revoke-generator",
    errorProblem: [
      "The generator throws an INVALID_PRIVILEGE error instead of producing SQL.",
      "កម្មវិធីបង្ហាញកំហុស INVALID_PRIVILEGE ជំនួសឱ្យការបង្កើត SQL។",
    ],
    errorCause: [
      "The privileges field contained typos or unsupported keywords outside SELECT, INSERT, UPDATE, DELETE, REFERENCES, EXECUTE, USAGE, and ALL.",
      "ប្រអប់ privileges មានការសរសេរខុស ឬពាក្យក្រៅពី SELECT, INSERT, UPDATE, DELETE, REFERENCES, EXECUTE, USAGE និង ALL។",
    ],
    errorFix: [
      "Enter a comma-separated list using standard SQL privilege verbs such as SELECT, INSERT, UPDATE and re-run the generator.",
      "បញ្ចូលបញ្ជីសិទ្ធិ SQL ស្តង់ដារខណ្ឌដោយក្បៀសដូចជា SELECT, INSERT, UPDATE រួចបង្កើតម្ដងទៀត។",
    ],
    verifyLabel: ["Inspect effective table privileges in PostgreSQL", "ពិនិត្យសិទ្ធិលើតារាងដែលមានប្រសិទ្ធភាពក្នុង PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = \'orders\' ORDER BY grantee;"',
  },

  "sql-revoke-generator": {
    nameKh: "កម្មវិធីបង្កើត SQL REVOKE",
    overview: [
      "Builds clean, dialect-quoted REVOKE statements locally in the browser to strip excess write, delete, or administrative rights from over-privileged roles and users.",
      "បង្កើតពាក្យបញ្ជា REVOKE តាម dialect ផ្ទាល់ក្នុងកម្មវិធីរុករក ដើម្បីដកសិទ្ធិសរសេរ លុប ឬសិទ្ធិលើសពីតម្រូវការចេញពីអ្នកប្រើ និងតួនាទី។",
    ],
    purpose: [
      "Remediate privilege-creep findings from quarterly access reviews quickly and consistently across PostgreSQL, MySQL, MariaDB, SQL Server, and Oracle.",
      "ដោះស្រាយបញ្ហាសិទ្ធិលើសតម្រូវការពីការត្រួតពិនិត្យប្រចាំត្រីមាសឱ្យបានរហ័ស និងត្រឹមត្រូវលើម៉ាស៊ីនមូលដ្ឋានទិន្នន័យគ្រប់ប្រភេទ។",
    ],
    whenToUse: [
      "Use after a permission audit flags unnecessary DELETE/UPDATE privileges on reporting users or when narrowing legacy service accounts to least privilege.",
      "ប្រើក្រោយសវនកម្មរកឃើញសិទ្ធិ DELETE/UPDATE លើសលើគណនីរបាយការណ៍ ឬពេលបង្រួមសិទ្ធិគណនីសេវាកម្មចាស់។",
    ],
    step: [
      "Choose dialect, specify the affected account in principal, set targetObject, list the permissions to remove in privileges, and copy revoke.sql.",
      "ជ្រើស dialect បញ្ចូលគណនីក្នុង principal កំណត់ targetObject រាយសិទ្ធិដែលត្រូវដកក្នុង privileges រួចចម្លង revoke.sql។",
    ],
    useCase: [
      "Revoking DELETE and UPDATE on orders from an analytics service role while keeping SELECT intact for nightly dashboards.",
      "ដកសិទ្ធិ DELETE និង UPDATE លើតារាង orders ពី role វិភាគ ដោយរក្សាទុកតែ SELECT សម្រាប់ផ្ទាំងរបាយការណ៍។",
    ],
    bestPractice: [
      "Remember that revoking a direct grant does not remove privileges inherited from PUBLIC or parent roles; verify effective access with a test session afterward.",
      "ការដកសិទ្ធិផ្ទាល់មិនដកសិទ្ធិដែលទទួលមរតកពី PUBLIC ឬ role មេឡើយ ដូច្នេះត្រូវសាកល្បងចូលប្រើដើម្បីផ្ទៀងផ្ទាត់ក្រោយ REVOKE។",
    ],
    security: [
      "Runs completely locally in your browser so internal access-remediation scripts and principal names are never logged or sent externally.",
      "ដំណើរការផ្ទាល់ក្នុងកម្មវិធីរុករកទាំងស្រុង ដូច្នេះស្គ្រីបដកសិទ្ធិ និងឈ្មោះគណនីផ្ទៃក្នុងមិនត្រូវបានកត់ត្រា ឬផ្ញើចេញឡើយ។",
    ],
    related: "sql-database-permission-analyzer",
    errorProblem: [
      "A user can still modify rows after running the generated REVOKE statement.",
      "អ្នកប្រើនៅតែអាចកែប្រែជួរដេកបាន បន្ទាប់ពីដំណើរការពាក្យបញ្ជា REVOKE។",
    ],
    errorCause: [
      "The account is either the table owner, a superuser, or inherits the privilege through another group role or PUBLIC grant.",
      "គណនីនោះជាម្ចាស់តារាង ជា superuser ឬទទួលសិទ្ធិបន្តពី role ក្រុមផ្សេង ឬពី PUBLIC។",
    ],
    errorFix: [
      "Check table ownership and role memberships, revoke any matching grant from parent roles or PUBLIC, and retest under SET ROLE.",
      "ពិនិត្យម្ចាស់តារាង និងសមាជិកភាព role ដកសិទ្ធិដូចគ្នាពី role មេ ឬ PUBLIC រួចសាកល្បងឡើងវិញក្រោម SET ROLE។",
    ],
    verifyLabel: [
      "Verify revoked privilege using PostgreSQL has_table_privilege",
      "ផ្ទៀងផ្ទាត់សិទ្ធិដែលបានដកដោយ has_table_privilege ក្នុង PostgreSQL",
    ],
    verifyCommand:
      "psql \"$DATABASE_URL\" -c \"SELECT has_table_privilege('app_service', 'orders', 'DELETE') AS can_delete, has_table_privilege('app_service', 'orders', 'SELECT') AS can_select;\"",
  },

  "sql-read-only-access-generator": {
    nameKh: "កម្មវិធីបង្កើតសិទ្ធិអានតែប៉ុណ្ណោះ SQL",
    overview: [
      "Generates complete schema-level read-only role scripts locally in the browser, including PostgreSQL USAGE, SELECT ON ALL TABLES, and ALTER DEFAULT PRIVILEGES for future tables.",
      "បង្កើតស្គ្រីប role អានតែប៉ុណ្ណោះកម្រិត schema ពេញលេញផ្ទាល់ក្នុងកម្មវិធីរុករក រួមទាំង USAGE, SELECT ON ALL TABLES និង ALTER DEFAULT PRIVILEGES សម្រាប់តារាងថ្មីនាពេលអនាគតលើ PostgreSQL។",
    ],
    purpose: [
      "Provision safe analytics, BI dashboard, and support-investigation roles in one step without risking accidental writes or broken permissions after future migrations.",
      "ផ្ដល់តួនាទីអានសុវត្ថិភាពសម្រាប់ BI របាយការណ៍ និងការត្រួតពិនិត្យបញ្ហាក្នុងមួយជំហាន ដោយមិនភ័យការសរសេរដោយចៃដន្យ ឬបាត់សិទ្ធិក្រោយបន្ថែមតារាងថ្មី។",
    ],
    whenToUse: [
      "Use whenever connecting Metabase, Superset, Looker, DataDog, or engineering support accounts to a production or read-replica schema.",
      "ប្រើពេលភ្ជាប់ Metabase, Superset, Looker ឬគណនីវិស្វករជំនួយទៅកាន់ schema ផលិតកម្ម ឬ read-replica។",
    ],
    step: [
      "Select dialect, set roleName (such as readonly_analytics) and target schemaName (such as public), then copy and execute readonly-access.sql as the schema owner.",
      "ជ្រើស dialect បញ្ចូល roleName (ដូចជា readonly_analytics) និង schemaName (ដូចជា public) រួចចម្លង និងដំណើរការ readonly-access.sql ដោយគណនីម្ចាស់ schema។",
    ],
    useCase: [
      "Creating readonly_analytics on PostgreSQL schema reporting so newly migrated monthly tables automatically grant SELECT to BI analysts.",
      "បង្កើត readonly_analytics លើ schema reporting ក្នុង PostgreSQL ដើម្បីឱ្យតារាងថ្មីដែលបង្កើតដោយ migration ផ្ដល់ SELECT ដោយស្វ័យប្រវត្តិ។",
    ],
    bestPractice: [
      "Run ALTER DEFAULT PRIVILEGES FOR ROLE <migrator_role> explicitly in PostgreSQL because default privileges apply only to objects created by the executing role.",
      "លើ PostgreSQL គួរប្រើ ALTER DEFAULT PRIVILEGES FOR ROLE <migrator_role> ច្បាស់លាស់ ព្រោះវាអនុវត្តតែលើតារាងដែលបង្កើតដោយ role នោះប៉ុណ្ណោះ។",
    ],
    security: [
      "Role provisioning SQL is built purely client-side inside your browser without recording schema names or role layouts remotely.",
      "ស្គ្រីបបង្កើតតួនាទីអានដំណើរការតែក្នុងកម្មវិធីរុករកផ្ទាល់ ដោយមិនកត់ត្រាឈ្មោះ schema ឬរចនាសម្ព័ន្ធតួនាទីនៅខាងក្រៅឡើយ។",
    ],
    related: "sql-create-role-generator",
    errorProblem: [
      "The read-only role gets permission denied on tables added by later CI migrations.",
      "Role អានតែប៉ុណ្ណោះជួបកំហុសគ្មានសិទ្ធិលើតារាងថ្មីដែលបន្ថែមដោយ CI migration ក្រោយមក។",
    ],
    errorCause: [
      "ALTER DEFAULT PRIVILEGES was executed as postgres instead of specifying FOR ROLE <ci_migrator_role>, so it did not cover tables created by the migration role.",
      "ALTER DEFAULT PRIVILEGES ត្រូវបានដំណើរការក្រោម postgres ជំនួសឱ្យការបញ្ជាក់ FOR ROLE <ci_migrator_role> ដែលបង្កើតតារាងថ្មី។",
    ],
    errorFix: [
      "Run ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT SELECT ON TABLES TO readonly_analytics; and re-grant existing tables.",
      "ដំណើរការ ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT SELECT ON TABLES TO readonly_analytics; និងផ្ដល់សិទ្ធិលើតារាងមានស្រាប់ម្ដងទៀត។",
    ],
    verifyLabel: ["Confirm read-only role cannot insert while reading succeeds", "ផ្ទៀងផ្ទាត់ថា role អានអាច SELECT បានតែមិនអាច INSERT ទេ"],
    verifyCommand: 'psql "$DATABASE_URL" -c "SET ROLE readonly_analytics; SELECT count(*) FROM public.orders; RESET ROLE;"',
  },

  "sql-row-level-security-generator": {
    nameKh: "កម្មវិធីបង្កើត Row-Level Security (RLS) SQL",
    overview: [
      "Generates database-enforced multi-tenant Row-Level Security policies locally in the browser for PostgreSQL (ENABLE/FORCE RLS + current_setting) and SQL Server (inline predicate function + CREATE SECURITY POLICY).",
      "បង្កើតគោលនយោបាយ Row-Level Security (RLS) ពហុអតិថិជនផ្ទាល់ក្នុងកម្មវិធីរុករក សម្រាប់ PostgreSQL (ENABLE/FORCE RLS + current_setting) និង SQL Server (predicate function + CREATE SECURITY POLICY)។",
    ],
    purpose: [
      "Provide defense-in-depth tenant isolation at the database engine layer so a forgotten WHERE tenant_id = ? in application code can never leak cross-tenant records.",
      "បង្កើតស្រទាប់ការពារការដាច់ដោយឡែកទិន្នន័យអតិថិជននៅកម្រិតមូលដ្ឋានទិន្នន័យ ដើម្បីកុំឱ្យការភ្លេច WHERE tenant_id ក្នុងកូដបង្កការលេចធ្លាយឆ្លងអតិថិជន។",
    ],
    whenToUse: [
      "Use when hardening shared-table SaaS schemas for SOC 2 / ISO 27001 compliance or introducing tenant-scoped database session context.",
      "ប្រើពេលពង្រឹងសុវត្ថិភាពតារាង SaaS រួមគ្នាសម្រាប់ស្តង់ដារ SOC 2 / ISO 27001 ឬដាក់ប្រើ session context តាម tenant។",
    ],
    step: [
      "Select dialect (postgresql or sqlserver for native RLS), enter tableName, tenantColumn, and application roleName, then copy row-level-security.sql and bind tenant context per transaction.",
      "ជ្រើស dialect (postgresql ឬ sqlserver សម្រាប់ RLS ដើម) បញ្ចូល tableName, tenantColumn និង roleName រួចចម្លង row-level-security.sql និងកំណត់ tenant context ក្នុង transaction។",
    ],
    useCase: [
      "Locking down a shared orders table so app_service queries only see and insert rows matching SET LOCAL app.current_tenant_id = '<uuid>'.",
      "ការពារតារាង orders រួមគ្នា ដើម្បីឱ្យ app_service អាចមើល និងបញ្ចូលតែជួរដេកដែលត្រូវនឹង SET LOCAL app.current_tenant_id = '<uuid>'។",
    ],
    bestPractice: [
      "Always index tenantColumn, use transaction-scoped SET LOCAL when running behind connection poolers like PgBouncer, and confirm the app role lacks BYPASSRLS.",
      "តែងដាក់សន្ទស្សន៍លើ tenantColumn ប្រើ SET LOCAL ក្នុង transaction ពេលប្រើ PgBouncer និងធានាថា app role គ្មានសិទ្ធិ BYPASSRLS។",
    ],
    security: [
      "Policy DDL is crafted completely locally in your browser without sending schema layouts, tenant column names, or role configurations externally.",
      "គោលនយោបាយ RLS ត្រូវបានបង្កើតផ្ទាល់ក្នុងកម្មវិធីរុករកទាំងស្រុង ដោយមិនបញ្ជូនឈ្មោះតារាង ឬការកំណត់សុវត្ថិភាពទៅខាងក្រៅឡើយ។",
    ],
    related: "sql-database-security-checklist",
    errorProblem: [
      "Queries return zero rows after enabling Row-Level Security even for valid tenants.",
      "សំណួរត្រឡប់សូន្យជួរដេកបន្ទាប់ពីបើក Row-Level Security ទោះបីអតិថិជនត្រឹមត្រូវក៏ដោយ។",
    ],
    errorCause: [
      "The application session forgot to execute SET LOCAL app.current_tenant_id (or sp_set_session_context on SQL Server) before querying, causing the policy predicate to evaluate to NULL.",
      "Session កម្មវិធីភ្លេចកំណត់ SET LOCAL app.current_tenant_id (ឬ sp_set_session_context លើ SQL Server) មុនដំណើរការសំណួរ ធ្វើឱ្យលក្ខខណ្ឌក្លាយជា NULL។",
    ],
    errorFix: [
      "Set the tenant UUID at the start of every pooled transaction via SET LOCAL app.current_tenant_id = '...' and verify the cast type matches tenantColumn.",
      "កំណត់ tenant UUID នៅដើម transaction នីមួយៗដោយ SET LOCAL app.current_tenant_id = '...' ហើយផ្ទៀងផ្ទាត់ប្រភេទទិន្នន័យឱ្យត្រូវនឹង tenantColumn។",
    ],
    verifyLabel: ["Verify PostgreSQL RLS policies and enforcement flags", "ផ្ទៀងផ្ទាត់គោលនយោបាយ RLS និងស្ថានភាពអនុវត្តលើ PostgreSQL"],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SELECT tablename, policyname, roles, cmd, qual FROM pg_policies WHERE tablename = \'orders\';"',
  },

  "sql-audit-configuration-generator": {
    nameKh: "កម្មវិធីបង្កើតការកំណត់ Audit SQL",
    overview: [
      "Generates engine-specific database audit logging setups locally in the browser for PostgreSQL pgaudit, MySQL audit_log, MariaDB server_audit, SQL Server Server Audit, and Oracle Unified Auditing.",
      "បង្កើតការកំណត់កំណត់ហេតុ audit តាមម៉ាស៊ីនផ្ទាល់ក្នុងកម្មវិធីរុករក សម្រាប់ PostgreSQL pgaudit, MySQL audit_log, MariaDB server_audit, SQL Server Server Audit និង Oracle Unified Auditing។",
    ],
    purpose: [
      "Capture tamper-evident trails of schema modifications, role grants, failed logins, and sensitive data writes required by SOC 2, PCI-DSS, and HIPAA without logging plaintext secrets.",
      "កត់ត្រាភស្តុតាងនៃការកែ schema ការផ្ដល់សិទ្ធិ ការចូលបរាជ័យ និងការសរសេរទិន្នន័យសម្រាប់ SOC 2, PCI-DSS និង HIPAA ដោយមិនកត់ត្រាពាក្យសម្ងាត់ជាអក្សរធម្មតា។",
    ],
    whenToUse: [
      "Use when enabling baseline security logging on new production clusters or preparing evidence controls ahead of an external compliance audit.",
      "ប្រើពេលបើកកំណត់ហេតុសុវត្ថិភាពមូលដ្ឋានលើ cluster ផលិតកម្មថ្មី ឬរៀបចំប្រព័ន្ធត្រួតពិនិត្យមុនសវនកម្មអនុលោមភាព។",
    ],
    step: [
      "Select your target dialect, choose auditScope (ddl_and_roles, all_writes, or read_write_ddl), and review audit-config.sql including restart or plugin installation notes.",
      "ជ្រើស dialect គោលដៅ ជ្រើសវិសាលភាព auditScope (ddl_and_roles, all_writes ឬ read_write_ddl) រួចពិនិត្យ audit-config.sql និងកំណត់ចំណាំដំឡើង។",
    ],
    useCase: [
      "Enabling PostgreSQL pgaudit for ddl and role events with pgaudit.log_parameter = 'off' plus connection/disconnection logging.",
      "បើក PostgreSQL pgaudit សម្រាប់ព្រឹត្តិការណ៍ ddl និង role ដោយបិទ pgaudit.log_parameter = 'off' និងកត់ត្រាការភ្ជាប់/ផ្ដាច់។",
    ],
    bestPractice: [
      "Start with ddl_and_roles in high-throughput OLTP clusters to avoid log-disk saturation, ship audit logs off-host to immutable SIEM storage, and keep parameter logging off to avoid PII leakage.",
      "ចាប់ផ្ដើមដោយ ddl_and_roles លើប្រព័ន្ធ OLTP ធំដើម្បីកុំឱ្យពេញថាស ផ្ញើកំណត់ហេតុទៅ SIEM ដាច់ដោយឡែក និងបិទការកត់ត្រាប៉ារ៉ាម៉ែត្រដើម្បីការពារ PII។",
    ],
    security: [
      "Audit configuration scripts are generated offline in browser memory without sending infrastructure paths or compliance settings to remote servers.",
      "ស្គ្រីបកំណត់ audit ត្រូវបានបង្កើតក្រៅបណ្ដាញក្នុងកម្មវិធីរុករក ដោយមិនបញ្ជូនផ្លូវឯកសារ ឬការកំណត់អនុលោមភាពទៅខាងក្រៅឡើយ។",
    ],
    related: "sql-database-security-checklist",
    errorProblem: [
      "PostgreSQL ignores pgaudit.log settings after running ALTER SYSTEM SET shared_preload_libraries = 'pgaudit'.",
      "PostgreSQL មិនអនុវត្ត pgaudit.log បន្ទាប់ពីដំណើរការ ALTER SYSTEM SET shared_preload_libraries = 'pgaudit'។",
    ],
    errorCause: [
      "Changes to shared_preload_libraries require a full PostgreSQL server restart and the pgaudit OS package must be installed first.",
      "ការកែ shared_preload_libraries តម្រូវឱ្យចាប់ផ្ដើម PostgreSQL ឡើងវិញទាំងស្រុង និងត្រូវដំឡើងកញ្ចប់ pgaudit ជាមុន។",
    ],
    errorFix: [
      "Install the matching postgresql-XX-pgaudit package, restart PostgreSQL during a maintenance window, and execute CREATE EXTENSION IF NOT EXISTS pgaudit;.",
      "ដំឡើងកញ្ចប់ postgresql-XX-pgaudit តាមកំណែ ចាប់ផ្ដើមម៉ាស៊ីនមេឡើងវិញ រួចដំណើរការ CREATE EXTENSION IF NOT EXISTS pgaudit;។",
    ],
    verifyLabel: ["Check active pgaudit parameters in PostgreSQL", "ពិនិត្យការកំណត់ pgaudit ដែលកំពុងសកម្មក្នុង PostgreSQL"],
    verifyCommand: 'psql "$DATABASE_URL" -c "SHOW shared_preload_libraries; SHOW pgaudit.log; SHOW pgaudit.log_parameter;"',
  },

  "sql-password-policy-generator": {
    nameKh: "កម្មវិធីបង្កើតគោលនយោបាយពាក្យសម្ងាត់ SQL",
    overview: [
      "Creates dialect-specific password complexity, hashing, and rotation configuration scripts locally in the browser for MySQL validate_password, Oracle profiles, PostgreSQL scram-sha-256, and SQL Server login policies.",
      "បង្កើតស្គ្រីបកំណត់ភាពស្មុគស្មាញ អ៊ិនគ្រីប និងការផុតកំណត់ពាក្យសម្ងាត់តាម dialect ផ្ទាល់ក្នុងកម្មវិធីរុករក សម្រាប់ MySQL validate_password, Oracle profile, PostgreSQL scram-sha-256 និង SQL Server។",
    ],
    purpose: [
      "Enforce consistent minimum length, character diversity, brute-force lockout, and expiration rules at the database engine layer rather than relying on manual DBA discipline.",
      "អនុវត្តប្រវែងអប្បបរមា ភាពចម្រុះតួអក្សរ ការចាក់សោពេលសាកខុស និងរយៈពេលផុតកំណត់នៅកម្រិតមូលដ្ឋានទិន្នន័យ ជំនួសការផ្ទៀងផ្ទាត់ដោយដៃ។",
    ],
    whenToUse: [
      "Use when hardening newly provisioned database instances, migrating away from legacy md5/mysql_native_password hashing, or documenting policy-as-code controls.",
      "ប្រើពេលពង្រឹងសុវត្ថិភាពមូលដ្ឋានទិន្នន័យថ្មី ប្ដូរចេញពី md5/mysql_native_password ចាស់ ឬកំណត់គោលនយោបាយជាកូដ។",
    ],
    step: [
      "Select dialect, set minLength (8–64, recommended 14+) and expireDays (0–3650, or 0 for IAM/no-expiry service accounts), then review and apply password-policy.sql.",
      "ជ្រើស dialect កំណត់ប្រវែងអប្បបរមា minLength (8–64 ណែនាំ 14+) និង expireDays (0–3650 ឬ 0 សម្រាប់គ្មានផុតកំណត់) រួចពិនិត្យ password-policy.sql។",
    ],
    useCase: [
      "Enabling MySQL 8 component_validate_password at STRONG policy with 16-character minimum length and 90-day default_password_lifetime.",
      "បើក MySQL 8 component_validate_password កម្រិត STRONG ដោយកំណត់ប្រវែងអប្បបរមា 16 តួ និងផុតកំណត់រៀងរាល់ 90 ថ្ងៃ។",
    ],
    bestPractice: [
      "Prefer short-lived IAM/OIDC tokens or automated Vault dynamic credentials for microservices, and exempt automated service logins from abrupt manual expiration cutoffs that cause outages.",
      "គួរប្រើ IAM/OIDC token រយៈពេលខ្លី ឬ Vault ស្វ័យប្រវត្តិសម្រាប់សេវាកម្ម និងជៀសវាងការផុតកំណត់ពាក្យសម្ងាត់ភ្លាមៗដែលបង្កការដាច់សេវា។",
    ],
    security: [
      "Policy generation runs locally in your browser without collecting passwords, hostnames, or enterprise security standards.",
      "ការបង្កើតគោលនយោបាយដំណើរការផ្ទាល់ក្នុងកម្មវិធីរុករក ដោយមិនប្រមូលពាក្យសម្ងាត់ ឬស្តង់ដារសុវត្ថិភាពរបស់អ្នកឡើយ។",
    ],
    related: "sql-create-user-generator",
    errorProblem: [
      "Existing PostgreSQL users still authenticate with legacy MD5 hashes after changing password_encryption.",
      "អ្នកប្រើ PostgreSQL ចាស់នៅតែប្រើ MD5 hash បន្ទាប់ពីប្ដូរ password_encryption។",
    ],
    errorCause: [
      "Setting password_encryption = 'scram-sha-256' only hashes future password updates; previously stored md5 verifiers remain unchanged until rotated.",
      "ការកំណត់ password_encryption = 'scram-sha-256' អនុវត្តតែលើការប្ដូរពាក្យសម្ងាត់ថ្មីប៉ុណ្ណោះ តម្លៃ md5 ចាស់មិនប្ដូរដោយស្វ័យប្រវត្តិទេ។",
    ],
    errorFix: [
      "Rotate every existing user's password via ALTER ROLE ... WITH PASSWORD so SCRAM verifiers are generated, then switch pg_hba.conf entries to scram-sha-256.",
      "ប្ដូរពាក្យសម្ងាត់អ្នកប្រើចាស់ទាំងអស់ដោយ ALTER ROLE ... WITH PASSWORD ដើម្បីបង្កើត SCRAM verifier រួចប្ដូរ pg_hba.conf ទៅ scram-sha-256។",
    ],
    verifyLabel: ["Verify MySQL validate_password policy variables", "ផ្ទៀងផ្ទាត់ការកំណត់ validate_password លើ MySQL"],
    verifyCommand: "mysql -u root -p -e \"SHOW VARIABLES LIKE 'validate_password%'; SHOW VARIABLES LIKE 'default_password_lifetime';\"",
  },

  "sql-database-permission-analyzer": {
    nameKh: "កម្មវិធីវិភាគសិទ្ធិមូលដ្ឋានទិន្នន័យ SQL",
    overview: [
      "Performs browser-local static analysis over pasted GRANT statements (such as SHOW GRANTS or pg_dump ACL exports) to flag ALL PRIVILEGES, TO PUBLIC, WITH GRANT OPTION, and wildcard *.* scopes.",
      "អនុវត្តការវិភាគឋិតិវន្តផ្ទាល់ក្នុងកម្មវិធីរុករកលើពាក្យបញ្ជា GRANT (ដូចជា SHOW GRANTS ឬ ACL ពី pg_dump) ដើម្បីរក ALL PRIVILEGES, TO PUBLIC, WITH GRANT OPTION និងវិសាលភាព *.*។",
    ],
    purpose: [
      "Automate first-pass least-privilege reviews when auditing production user grants, migration PRs, or inherited legacy database permissions.",
      "ជួយត្រួតពិនិត្យគោលការណ៍សិទ្ធិអប្បបរមាដំបូងដោយស្វ័យប្រវត្តិពេលសវនកម្មសិទ្ធិផលិតកម្ម ឬសិទ្ធិមូលដ្ឋានទិន្នន័យចាស់។",
    ],
    whenToUse: [
      "Use during quarterly user access recertification, before SOC 2 audits, or after exporting grants from MySQL SHOW GRANTS or PostgreSQL schema dumps.",
      "ប្រើអំឡុងពេលត្រួតពិនិត្យសិទ្ធិប្រចាំត្រីមាស មុនសវនកម្ម SOC 2 ឬក្រោយទាញបញ្ជី GRANT ពី MySQL ឬ PostgreSQL។",
    ],
    step: [
      "Paste one GRANT statement per line into source and inspect grantStatementsAnalyzed, riskCount, passed, and each flagged line's severity and reason.",
      "បិទភ្ជាប់ពាក្យបញ្ជា GRANT មួយក្នុងមួយបន្ទាត់ចូល source រួចពិនិត្យចំនួន GRANT ដែលបានវិភាគ riskCount និងមូលហេតុហានិភ័យនីមួយៗ។",
    ],
    useCase: [
      "Auditing 45 exported MySQL SHOW GRANTS lines and flagging two service accounts still holding GRANT ALL PRIVILEGES ON *.* WITH GRANT OPTION.",
      "សវនកម្ម 45 បន្ទាត់នៃ MySQL SHOW GRANTS ហើយរកឃើញគណនីសេវាកម្មពីរដែលនៅកាន់ GRANT ALL PRIVILEGES ON *.* WITH GRANT OPTION។",
    ],
    bestPractice: [
      "Complement static GRANT text audits by checking superuser flags, role inheritance trees, and default schema privileges directly inside engine system catalogs.",
      "ផ្សំការវិភាគ GRANT ឋិតិវន្តជាមួយការពិនិត្យ superuser ការទទួលមរតក role និង default privileges ផ្ទាល់ក្នុង catalog របស់មូលដ្ឋានទិន្នន័យ។",
    ],
    security: [
      "Exported permission dumps stay strictly inside browser memory without external logging or upload, protecting your security posture findings.",
      "បញ្ជីសិទ្ធិដែលបិទភ្ជាប់ស្ថិតតែក្នុងអង្គចងចាំកម្មវិធីរុករក ដោយគ្មានការកត់ត្រា ឬផ្ទុកឡើងទៅខាងក្រៅឡើយ។",
    ],
    related: "sql-revoke-generator",
    errorProblem: [
      "Multi-line formatted GRANT statements are only partially evaluated or report zero grantStatementsAnalyzed.",
      "ពាក្យបញ្ជា GRANT ដែលសរសេរច្រើនបន្ទាត់ត្រូវបានពិនិត្យមិនគ្រប់ ឬរាយការណ៍ grantStatementsAnalyzed ស្មើសូន្យ។",
    ],
    errorCause: [
      "The analyzer scans line by line for lines containing GRANT, so a TO PUBLIC or WITH GRANT OPTION wrapped onto a following line is skipped.",
      "កម្មវិធីពិនិត្យម្ដងមួយបន្ទាត់ដែលមានពាក្យ GRANT ដូច្នេះ TO PUBLIC ឬ WITH GRANT OPTION នៅបន្ទាត់ក្រោមអាចត្រូវបានរំលង។",
    ],
    errorFix: [
      "Format each GRANT statement onto a single line (the default output of MySQL SHOW GRANTS and pg_dump ACL lines) before pasting into source.",
      "ដាក់ពាក្យបញ្ជា GRANT នីមួយៗលើបន្ទាត់តែមួយ (ដូចទម្រង់ដើមរបស់ MySQL SHOW GRANTS និង pg_dump) មុនបិទភ្ជាប់ក្នុង source។",
    ],
    verifyLabel: ["Export grants for a MySQL user to audit", "ទាញបញ្ជី GRANT របស់អ្នកប្រើ MySQL ដើម្បីត្រួតពិនិត្យ"],
    verifyCommand: "mysql -u root -p -N -B -e \"SHOW GRANTS FOR 'app_service'@'10.0.%';\"",
  },

  "sql-database-security-checklist": {
    nameKh: "បញ្ជីត្រួតពិនិត្យសុវត្ថិភាពមូលដ្ឋានទិន្នន័យ SQL",
    overview: [
      "Generates a dialect-tailored security hardening checklist locally in the browser spanning Authentication & Transport, Authorization & Least Privilege, Query & Data Safety, and Operations & Backup Security.",
      "បង្កើតបញ្ជីត្រួតពិនិត្យពង្រឹងសុវត្ថិភាពតាម dialect ផ្ទាល់ក្នុងកម្មវិធីរុករក គ្របដណ្ដប់ការផ្ទៀងផ្ទាត់អត្តសញ្ញាណ និង TLS សិទ្ធិអប្បបរមា សុវត្ថិភាពសំណួរ/ទិន្នន័យ និងប្រតិបត្តិការ backup។",
    ],
    purpose: [
      "Give platform engineers and DBAs a structured pre-launch verification baseline covering TLS verify-full, SCRAM hashing, role separation, RLS, parameterized queries, and encrypted restore drills.",
      "ផ្ដល់ស្តង់ដារត្រួតពិនិត្យមុនដាក់ឱ្យប្រើប្រាស់សម្រាប់វិស្វករ និង DBA រួមមាន TLS verify-full, SCRAM, ការបំបែក role, RLS, parameterized queries និងការសាកល្បង restore។",
    ],
    whenToUse: [
      "Use before launching a new production database cluster, onboarding a cloud managed instance, or conducting an annual security posture review.",
      "ប្រើមុនបើកដំណើរការ cluster មូលដ្ឋានទិន្នន័យផលិតកម្មថ្មី ការរៀបចំ cloud database ឬការត្រួតពិនិត្យសុវត្ថិភាពប្រចាំឆ្នាំ។",
    ],
    step: [
      "Select your engine in dialect, generate the categorized control list, and verify each item against your live cluster configuration and CI/CD pipeline.",
      "ជ្រើសម៉ាស៊ីនមូលដ្ឋានទិន្នន័យក្នុង dialect បង្កើតបញ្ជីត្រួតពិនិត្យតាមផ្នែក រួចផ្ទៀងផ្ទាត់ចំណុចនីមួយៗជាមួយការកំណត់ cluster ពិត និង CI/CD។",
    ],
    useCase: [
      "Running a pre-production go-live signoff for a PostgreSQL 16 cluster to verify scram-sha-256 in pg_hba.conf, TLS verify-full, non-DDL app roles, and quarterly backup restore drills.",
      "អនុវត្តការត្រួតពិនិត្យមុនដាក់ប្រើ PostgreSQL 16 ដើម្បីផ្ទៀងផ្ទាត់ scram-sha-256 ក្នុង pg_hba.conf, TLS verify-full, role កម្មវិធីគ្មានសិទ្ធិ DDL និងការសាកល្បង restore។",
    ],
    bestPractice: [
      "Turn checklist items into automated compliance checks (Terraform policy, pg_hba validation, CI secret scanning) so hardening does not drift over time.",
      "បម្លែងចំណុចក្នុងបញ្ជីទៅជាការត្រួតពិនិត្យស្វ័យប្រវត្តិ (Terraform policy, ផ្ទៀងផ្ទាត់ pg_hba, ស្កេនសម្ងាត់ក្នុង CI) ដើម្បីកុំឱ្យសុវត្ថិភាពធ្លាក់ចុះតាមពេលវេលា។",
    ],
    security: [
      "Checklist generation runs offline inside your browser without storing or transmitting audit answers, engine versions, or infrastructure notes.",
      "ការបង្កើតបញ្ជីត្រួតពិនិត្យដំណើរការក្រៅបណ្ដាញក្នុងកម្មវិធីរុករក ដោយមិនរក្សាទុក ឬបញ្ជូនព័ត៌មានសវនកម្ម និងកំណែម៉ាស៊ីនឡើយ។",
    ],
    related: "sql-security-best-practices",
    errorProblem: [
      "Checklist items do not verify live server settings automatically.",
      "ចំណុចក្នុងបញ្ជីមិនផ្ទៀងផ្ទាត់ការកំណត់ម៉ាស៊ីនមេផ្ទាល់ដោយស្វ័យប្រវត្តិទេ។",
    ],
    errorCause: [
      "This browser-local advisor produces a structured reference baseline without opening network connections to your private database hosts.",
      "ឧបករណ៍នេះដំណើរការក្នុងកម្មវិធីរុករកដើម្បីផ្ដល់បញ្ជីស្តង់ដារ ដោយមិនភ្ជាប់បណ្ដាញទៅម៉ាស៊ីនមេមូលដ្ឋានទិន្នន័យឯកជនរបស់អ្នកឡើយ។",
    ],
    errorFix: [
      "Run the corresponding CLI audit commands (such as inspecting pg_hba_file_rules, TLS status, and role attributes) from an authorized bastion host to collect objective evidence.",
      "ដំណើរការពាក្យបញ្ជា CLI ត្រួតពិនិត្យ (ដូចជា pg_hba_file_rules, ស្ថានភាព TLS និងលក្ខណៈ role) ពី bastion host ដែលមានសិទ្ធិដើម្បីប្រមូលភស្តុតាង។",
    ],
    verifyLabel: [
      "Audit PostgreSQL TLS and authentication settings via psql",
      "ត្រួតពិនិត្យការកំណត់ TLS និងការផ្ទៀងផ្ទាត់អត្តសញ្ញាណ PostgreSQL តាម psql",
    ],
    verifyCommand:
      'psql "$DATABASE_URL" -c "SHOW ssl; SHOW password_encryption; SELECT type, database, user_name, auth_method FROM pg_hba_file_rules;"',
  },
};
