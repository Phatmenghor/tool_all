import type { SqlGuide } from "../guide";

export const guidesPart5: Record<string, SqlGuide> = {
  "database-backup-command-generator": {
    nameKh: "ឧបករណ៍បង្កើតពាក្យបញ្ជាបម្រុងទុកមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Assemble shell-quoted backup commands for PostgreSQL custom dumps, MySQL single-transaction exports, SQLite hot backups, SQL Server CHECKSUM backups, and Oracle Data Pump.",
      "បង្កើតពាក្យបញ្ជាបម្រុងទុកដែលការពារតួអក្សរ shell សម្រាប់ PostgreSQL custom dump, MySQL single-transaction, SQLite hot backup, SQL Server CHECKSUM និង Oracle Data Pump។",
    ],
    purpose: [
      "Standardize repeatable logical and physical backup invocations across heterogeneous database fleets without hand-typing fragile CLI flags.",
      "ធ្វើឱ្យការហៅពាក្យបញ្ជាបម្រុងទុកមានស្តង់ដារដូចគ្នានៅលើប្រព័ន្ធមូលដ្ឋានទិន្នន័យចម្រុះ ដោយមិនចាំបាច់វាយទង់ CLI ដោយដៃដែលងាយខុស។",
    ],
    whenToUse: [
      "Reach for this generator while authoring nightly cron jobs, pre-migration safety runbooks, or disaster-recovery handover scripts.",
      "ប្រើឧបករណ៍នេះនៅពេលសរសេរការងារ cron ប្រចាំយប់ ឯកសារការពារមុនធ្វើ migration ឬស្គ្រីបស្ដារប្រព័ន្ធពេលមានគ្រោះអាសន្ន។",
    ],
    step: [
      "Select dialect, fill host, port, username, database, and outputFile, then copy the generated backup.sh command into your operator terminal.",
      "ជ្រើស dialect បំពេញ host, port, username, database និង outputFile រួចចម្លងពាក្យបញ្ជា backup.sh ទៅប្រើក្នុងស្ថានីយប្រតិបត្តិការរបស់អ្នក។",
    ],
    useCase: [
      "Snapshot an application PostgreSQL schema into a compressed custom-format archive right before running a multi-table DDL release.",
      "ថតចម្លងទិន្នន័យ PostgreSQL ជាឯកសារបង្ហាប់ custom-format ភ្លាមៗមុនពេលដំណើរការការកែប្រែរចនាសម្ព័ន្ធតារាងច្រើន។",
    ],
    bestPractice: [
      "Automate checksum verification and periodic test restores into staging so corrupt or truncated archives surface long before an outage.",
      "ផ្ទៀងផ្ទាត់ checksum និងសាកល្បងស្ដារទិន្នន័យទៅបរិស្ថាន staging ជាប្រចាំ ដើម្បីរកឃើញឯកសារខូចមុនពេលមានឧប្បត្តិហេតុពិត។",
    ],
    security: [
      "Supply credentials via ~/.pgpass, PGPASSWORD in a secret manager, or MySQL option files rather than placing inline passwords in shell history.",
      "ផ្ដល់ពាក្យសម្ងាត់តាម ~/.pgpass ឬប្រព័ន្ធគ្រប់គ្រងអាថ៌កំបាំងជំនួសឱ្យការវាយពាក្យសម្ងាត់ផ្ទាល់ក្នុងពាក្យបញ្ជាដែលជាប់ក្នុងប្រវត្តិ shell។",
    ],
    related: "database-restore-command-generator",
    errorProblem: [
      "Backup aborts with permission denied or authentication failure",
      "ការបម្រុងទុកត្រូវបានបញ្ឈប់ដោយសារគ្មានសិទ្ធិ ឬការផ្ទៀងផ្ទាត់អត្តសញ្ញាណបរាជ័យ",
    ],
    errorCause: [
      "The specified backup role lacks SELECT/LOCK privileges on target schemas or cannot open outputFile in the working directory.",
      "គណនីបម្រុងទុកខ្វះសិទ្ធិ SELECT ឬ LOCK លើ schema គោលដៅ ឬមិនអាចបង្កើតឯកសារ outputFile ក្នុងថតបច្ចុប្បន្នបាន។",
    ],
    errorFix: [
      "Grant read-only dump privileges to the backup role and verify write permissions plus free disk space on the destination volume.",
      "ផ្ដល់សិទ្ធិអានសម្រាប់ dump ដល់គណនីបម្រុងទុក ហើយពិនិត្យសិទ្ធិសរសេរ និងទំហំថាសទំនេរលើទីតាំងរក្សាទុក។",
    ],
    verifyLabel: ["Inspect a PostgreSQL custom-format dump archive contents", "ពិនិត្យមាតិកាក្នុងឯកសារបម្រុងទុក PostgreSQL custom-format"],
    verifyCommand: "pg_restore --list app_db_backup.dump | head -n 20",
  },

  "database-restore-command-generator": {
    nameKh: "ឧបករណ៍បង្កើតពាក្យបញ្ជាស្ដារមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Build engine-specific restore invocations for pg_restore, mysql/mariadb client piping, SQLite .restore, SQL Server WITH RECOVERY, and Oracle impdp.",
      "បង្កើតពាក្យបញ្ជាស្ដារទិន្នន័យតាមម៉ាស៊ីននីមួយៗសម្រាប់ pg_restore, mysql/mariadb, SQLite .restore, SQL Server WITH RECOVERY និង Oracle impdp។",
    ],
    purpose: [
      "Eliminate guesswork during incident recovery by emitting shell-escaped restore commands with explicit warnings when clean-overwrite mode is enabled.",
      "កាត់បន្ថយការស្មានខុសពេលស្ដារប្រព័ន្ធបន្ទាន់ ដោយបង្កើតពាក្យបញ្ជាការពារ shell និងបង្ហាញការព្រមានច្បាស់ពេលបើករបៀបលុបសរសេរជាន់លើ។",
    ],
    whenToUse: [
      "Open this tool during disaster-recovery drills, staging refreshes from anonymized dumps, or point-in-time database rebuilds.",
      "បើកឧបករណ៍នេះពេលហ្វឹកហាត់ស្ដារប្រព័ន្ធ ធ្វើបច្ចុប្បន្នភាព staging ពីឯកសារបម្រុងទុក ឬសាងសង់មូលដ្ឋានទិន្នន័យឡើងវិញ។",
    ],
    step: [
      "Choose dialect, specify host, port, username, database, and backupFile, toggle cleanBeforeRestore only if overwriting objects, then copy restore.sh.",
      "ជ្រើស dialect កំណត់ host, port, username, database និង backupFile បើក cleanBeforeRestore តែពេលត្រូវសរសេរជាន់លើ object រួចចម្លង restore.sh។",
    ],
    useCase: [
      "Hydrate a freshly provisioned staging database from last night's pg_dump archive using single-transaction atomicity and --no-owner.",
      "បញ្ចូលទិន្នន័យពីឯកសារ pg_dump យប់មិញទៅមូលដ្ឋានទិន្នន័យ staging ថ្មី ដោយប្រើ --single-transaction និង --no-owner។",
    ],
    bestPractice: [
      "Restore into a separate target database first, validate row counts and application smoke checks, and swap traffic only after sign-off.",
      "ស្ដារទិន្នន័យទៅមូលដ្ឋានទិន្នន័យគោលដៅផ្សេងជាមុន ផ្ទៀងផ្ទាត់ចំនួនជួរដេក និងការដំណើរការកម្មវិធី រួចទើបប្ដូរចរាចរណ៍។",
    ],
    security: [
      "Enabling cleanBeforeRestore drops existing tables before loading; verify host and database names twice to prevent wiping production.",
      "ការបើក cleanBeforeRestore នឹងលុបតារាងចាស់មុនផ្ទុកទិន្នន័យ; ត្រូវពិនិត្យឈ្មោះ host និង database ពីរដងដើម្បីកុំឱ្យលុប production។",
    ],
    related: "database-backup-command-generator",
    errorProblem: [
      "Restore halts midway on existing relation or ownership mismatch",
      "ការស្ដារទិន្នន័យឈប់កណ្ដាលទីដោយសារតារាងមានរួចហើយ ឬកម្មសិទ្ធិមិនត្រូវគ្នា",
    ],
    errorCause: [
      "Target database already contains conflicting schemas or the dump references source roles absent on the destination server.",
      "មូលដ្ឋានទិន្នន័យគោលដៅមានរចនាសម្ព័ន្ធជាន់គ្នារួចហើយ ឬឯកសារបម្រុងទុកយោងដល់ role ដែលគ្មានលើម៉ាស៊ីនមេថ្មី។",
    ],
    errorFix: [
      "Create an empty target database or enable cleanBeforeRestore with --no-owner, then re-run under a role owning the target schema.",
      "បង្កើតមូលដ្ឋានទិន្នន័យគោលដៅទទេ ឬបើក cleanBeforeRestore ជាមួយ --no-owner រួចដំណើរការម្ដងទៀតដោយគណនីម្ចាស់ schema។",
    ],
    verifyLabel: ["Confirm restored tables and row counts in PostgreSQL", "ផ្ទៀងផ្ទាត់តារាង និងចំនួនជួរដេកដែលបានស្ដារក្នុង PostgreSQL"],
    verifyCommand: 'psql -d app_db_restore -c "\\dt" -c "SELECT COUNT(*) FROM pg_tables WHERE schemaname = \'public\';"',
  },

  "database-export-command-generator": {
    nameKh: "ឧបករណ៍បង្កើតពាក្យបញ្ជានាំចេញទិន្នន័យតារាង",
    overview: [
      "Emit ready-to-run table export CLI one-liners using psql \\copy CSV, mysql --batch, sqlite3 -csv, and SQL Server bcp out.",
      "បង្កើតពាក្យបញ្ជា CLI នាំចេញទិន្នន័យតារាងភ្លាមៗដោយប្រើ psql \\copy CSV, mysql --batch, sqlite3 -csv និង SQL Server bcp out។",
    ],
    purpose: [
      "Extract tabular slices into portable CSV or delimited files from client hosts without requiring server-side filesystem write privileges.",
      "ទាញយកទិន្នន័យតារាងជាឯកសារ CSV ពីម៉ាស៊ីន client ដោយមិនត្រូវការសិទ្ធិសរសេរលើប្រព័ន្ធឯកសាររបស់ម៉ាស៊ីនមេមូលដ្ឋានទិន្នន័យ។",
    ],
    whenToUse: [
      "Use this generator when handing off ad-hoc analyst extracts, migrating single tables between clusters, or archiving audit logs.",
      "ប្រើឧបករណ៍នេះពេលផ្ដល់ទិន្នន័យវិភាគបន្ទាន់ ផ្ទេរតារាងតែមួយរវាង cluster ឬរក្សាទុកកំណត់ត្រាសវនកម្ម។",
    ],
    step: [
      "Pick dialect, enter database, tableName, and outputFile, then execute the resulting export.sh command from a host with read access.",
      "ជ្រើស dialect បញ្ចូល database, tableName និង outputFile រួចដំណើរការពាក្យបញ្ជា export.sh ពីម៉ាស៊ីនដែលមានសិទ្ធិអាន។",
    ],
    useCase: [
      "Stream the orders table out of a read replica into orders.csv with headers intact for downstream finance reconciliation.",
      "នាំចេញតារាង orders ពីម៉ាស៊ីន read replica ទៅជាឯកសារ orders.csv ដោយរក្សាក្បាលជួរឈរសម្រាប់ផ្ទៀងផ្ទាត់គណនេយ្យ។",
    ],
    bestPractice: [
      "Target a read replica for multi-gigabyte exports and compress the output stream via gzip so local disks do not fill unexpectedly.",
      "ដំណើរការការនាំចេញទំហំធំលើ read replica ហើយបង្ហាប់ទិន្នន័យជាមួយ gzip ដើម្បីកុំឱ្យពេញថាសក្នុងម៉ាស៊ីន។",
    ],
    security: [
      "Mask PII columns in a dedicated view before exporting and encrypt exported CSV files at rest with tight 0600 file permissions.",
      "បិទបាំងជួរឈរ PII តាមរយៈ view មុននាំចេញ ហើយអ៊ិនគ្រីបឯកសារ CSV ដោយកំណត់សិទ្ធិឯកសារ 0600 ឱ្យតឹងរ៉ឹង។",
    ],
    related: "database-import-command-generator",
    errorProblem: [
      "Exported CSV contains garbled UTF-8 Khmer text or shifted columns",
      "ឯកសារ CSV ដែលនាំចេញបង្ហាញអក្សរខ្មែរ UTF-8 ខូចទ្រង់ទ្រាយ ឬជួរឈររំកិលខុស",
    ],
    errorCause: [
      "Client session encoding defaulted to Latin1 or unquoted embedded newlines and tabs broke downstream spreadsheet parsers.",
      "ការកំណត់តួអក្សររបស់ client ប្រើ Latin1 ឬមានតួអក្សរចុះបន្ទាត់ក្នុងតម្លៃដែលធ្វើឱ្យកម្មវិធីតារាងអានខុសជួរ។",
    ],
    errorFix: [
      "Force UTF-8 client encoding (PGCLIENTENCODING=UTF8 or --default-character-set=utf8mb4) and keep CSV quoting enabled.",
      "បង្ខំប្រើ UTF-8 (PGCLIENTENCODING=UTF8 ឬ --default-character-set=utf8mb4) ហើយរក្សាការដាក់សញ្ញាសម្រង់ CSV។",
    ],
    verifyLabel: ["Check line count and header row of the exported CSV", "ពិនិត្យចំនួនបន្ទាត់ និងក្បាលជួរឈរនៃឯកសារ CSV ដែលបាននាំចេញ"],
    verifyCommand: "head -n 5 orders.csv && wc -l orders.csv",
  },

  "database-import-command-generator": {
    nameKh: "ឧបករណ៍បង្កើតពាក្យបញ្ជានាំចូលទិន្នន័យ CSV",
    overview: [
      "Generate bulk CSV loader commands using PostgreSQL \\copy FROM, MySQL LOAD DATA LOCAL INFILE, SQLite .import --skip 1, and SQL Server bcp in.",
      "បង្កើតពាក្យបញ្ជានាំចូល CSV ទ្រង់ទ្រាយធំដោយប្រើ PostgreSQL \\copy FROM, MySQL LOAD DATA LOCAL INFILE, SQLite .import --skip 1 និង bcp in។",
    ],
    purpose: [
      "Load thousands of flat-file records rapidly using native streaming bulk APIs instead of slow row-by-row INSERT loops.",
      "ផ្ទុកទិន្នន័យរាប់ពាន់ជួរដេកបានលឿនដោយប្រើឧបករណ៍នាំចូលដើមរបស់មូលដ្ឋានទិន្នន័យ ជំនួសការដំណើរការ INSERT ម្ដងមួយជួរ។",
    ],
    whenToUse: [
      "Select this generator when ingesting vendor catalogs, bootstrapping reference lookup tables, or reloading cleaned datasets.",
      "ជ្រើសឧបករណ៍នេះពេលនាំចូលបញ្ជីទំនិញពីដៃគូ បញ្ចូលតារាងយោងដំបូង ឬផ្ទុកសំណុំទិន្នន័យដែលបានសម្អាតឡើងវិញ។",
    ],
    step: [
      "Choose dialect, fill database, tableName, and inputFile, then review the header-skipping flags in import.sh before executing.",
      "ជ្រើស dialect បំពេញ database, tableName និង inputFile រួចពិនិត្យទង់រំលងក្បាលជួរឈរក្នុង import.sh មុនដំណើរការ។",
    ],
    useCase: [
      "Ingest a 200,000-row partner shipment feed from orders.csv into a staging table before running deduplication and MERGE.",
      "នាំចូលឯកសារដឹកជញ្ជូន 200,000 ជួរដេកពី orders.csv ទៅក្នុងតារាង staging មុនពេលចម្រោះទិន្នន័យស្ទួន និង MERGE។",
    ],
    bestPractice: [
      "Stage raw imports into an unindexed landing table first so malformed rows can be quarantined without aborting production writes.",
      "នាំចូលទិន្នន័យឆៅទៅតារាង staging គ្មាន index ជាមុន ដើម្បីអាចញែកជួរដេកខុសទម្រង់ដោយមិនប៉ះពាល់ការសរសេរ production។",
    ],
    security: [
      "Keep local_infile disabled globally in MySQL servers and restrict --local-infile=1 to audited operator sessions reading trusted files.",
      "បិទ local_infile ជាទូទៅលើម៉ាស៊ីនមេ MySQL ហើយអនុញ្ញាត --local-infile=1 តែសម្រាប់សម័យការងារដែលបានត្រួតពិនិត្យប៉ុណ្ណោះ។",
    ],
    related: "database-export-command-generator",
    errorProblem: [
      "Bulk loader rejects input file with column count or type cast error",
      "ឧបករណ៍នាំចូលបដិសេធឯកសារដោយសារចំនួនជួរឈរ ឬប្រភេទទិន្នន័យមិនត្រូវគ្នា",
    ],
    errorCause: [
      "CSV header order diverges from the target table schema, or blank strings appear where numeric or timestamp columns expect NULL.",
      "លំដាប់ក្បាលជួរឈរ CSV ខុសពីរចនាសម្ព័ន្ធតារាងគោលដៅ ឬមានតម្លៃទទេនៅត្រង់ជួរឈរលេខ ឬកាលបរិច្ឆេទដែលត្រូវការ NULL។",
    ],
    errorFix: [
      "List target columns explicitly in the import clause and normalize empty cells to NULL markers matching your engine syntax.",
      "បញ្ជាក់ឈ្មោះជួរឈរគោលដៅឱ្យច្បាស់ក្នុងពាក្យបញ្ជានាំចូល ហើយបម្លែងប្រអប់ទទេទៅជា NULL តាមវាក្យសម្ពន្ធម៉ាស៊ីន។",
    ],
    verifyLabel: ["Verify imported row totals in SQLite after running .import", "ផ្ទៀងផ្ទាត់ចំនួនជួរដេកដែលបាននាំចូលក្នុង SQLite បន្ទាប់ពី .import"],
    verifyCommand: 'sqlite3 app_db "SELECT COUNT(*) AS imported_rows FROM orders;"',
  },

  "database-connection-string-generator": {
    nameKh: "ឧបករណ៍បង្កើតខ្សែអក្សរភ្ជាប់មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Construct properly URL-encoded URI, JDBC, and ADO.NET connection strings with explicit TLS mode flags and safe password placeholders.",
      "បង្កើតខ្សែអក្សរភ្ជាប់ URI, JDBC និង ADO.NET ដែលបាន encode URL ត្រឹមត្រូវ ភ្ជាប់ជាមួយទង់ TLS និងកន្លែងដាក់ពាក្យសម្ងាត់សុវត្ថិភាព។",
    ],
    purpose: [
      "Avoid subtle driver parsing bugs caused by unencoded special characters, mismatched default ports, or dialect-specific TLS parameter names.",
      "ជៀសវាងកំហុស driver អានខ្សែអក្សរភ្ជាប់ខុស ដោយសារតួអក្សរពិសេសមិនបាន encode, port លំនាំដើមខុស ឬឈ្មោះប៉ារ៉ាម៉ែត្រ TLS ខុសគ្នា។",
    ],
    whenToUse: [
      "Use this builder whenever wiring a new microservice, Spring Boot datasource, BI connector, or CI test container.",
      "ប្រើឧបករណ៍នេះរាល់ពេលភ្ជាប់ microservice ថ្មី, Spring Boot datasource, ឧបករណ៍ BI ឬកុងតឺន័រតេស្តក្នុង CI។",
    ],
    step: [
      "Set dialect, host, port, database, username, and sslMode (preferring verify-full), then copy the matching uri, jdbc, or adoNet string.",
      "កំណត់ dialect, host, port, database, username និង sslMode (ណែនាំ verify-full) រួចចម្លងខ្សែអក្សរ uri, jdbc ឬ adoNet ដែលត្រូវការ។",
    ],
    useCase: [
      "Produce paired libpq URI and JDBC URLs for a hybrid Go and Java backend connecting to the same PostgreSQL cluster.",
      "បង្កើត URI សម្រាប់ Go និង JDBC URL សម្រាប់ Java ដែលភ្ជាប់ទៅកាន់ cluster PostgreSQL តែមួយ។",
    ],
    bestPractice: [
      "Pair connection strings with explicit connect_timeout and application_name query parameters so stalled handshakes surface quickly in logs.",
      "បន្ថែមប៉ារ៉ាម៉ែត្រ connect_timeout និង application_name ដើម្បីងាយតាមដានការភ្ជាប់យឺត ឬជាប់គាំងក្នុងកំណត់ត្រា។",
    ],
    security: [
      "Keep the <PASSWORD> placeholder in templates and inject real secrets at runtime from Kubernetes Secrets or Vault; never commit credentials.",
      "រក្សា <PASSWORD> ក្នុងគំរូ ហើយបញ្ចូលពាក្យសម្ងាត់ពិតពេលដំណើរការពី Kubernetes Secrets ឬ Vault; កុំ commit ពាក្យសម្ងាត់ក្នុងកូដ។",
    ],
    related: "database-ssl-connection-generator",
    errorProblem: [
      "Application driver throws malformed URL or TLS handshake rejection",
      "Driver កម្មវិធីបង្ហាញកំហុសទម្រង់ URL មិនត្រឹមត្រូវ ឬការចាប់ដៃ TLS ត្រូវបានបដិសេធ",
    ],
    errorCause: [
      "An unescaped @, #, or / inside the injected password split the authority segment, or sslMode=verify-full could not verify the server SAN.",
      "តួអក្សរ @, # ឬ / ក្នុងពាក្យសម្ងាត់មិនបាន percent-encode ធ្វើឱ្យបំបែក URL ខុស ឬ sslMode=verify-full ផ្ទៀងផ្ទាត់ឈ្មោះម៉ាស៊ីនមិនត្រូវ។",
    ],
    errorFix: [
      "Percent-encode password secrets before interpolation and verify the server certificate CN/SAN matches the exact host value.",
      "ធ្វើ percent-encode លើពាក្យសម្ងាត់មុនដាក់ចូល URL ហើយពិនិត្យវិញ្ញាបនបត្រម៉ាស៊ីនមេឱ្យត្រូវនឹង host ជាក់ស្ដែង។",
    ],
    verifyLabel: ["Test a PostgreSQL connection string with psql", "សាកល្បងខ្សែអក្សរភ្ជាប់ PostgreSQL ជាមួយ psql"],
    verifyCommand: 'psql "postgresql://app_user@db.example.internal:5432/app_db?sslmode=verify-full" -c "SELECT 1;"',
  },

  "database-ssl-connection-generator": {
    nameKh: "ឧបករណ៍បង្កើតការភ្ជាប់មូលដ្ឋានទិន្នន័យ SSL/TLS",
    overview: [
      "Produce strict TLS-verified client commands and driver strings pinning custom CA certificate bundles for PostgreSQL, MySQL, SQL Server, and Oracle TCPS.",
      "បង្កើតពាក្យបញ្ជា និងខ្សែអក្សរភ្ជាប់ TLS តឹងរ៉ឹងដោយភ្ជាប់វិញ្ញាបនបត្រ CA ផ្ទាល់ខ្លួនសម្រាប់ PostgreSQL, MySQL, SQL Server និង Oracle TCPS។",
    ],
    purpose: [
      "Enforce full certificate-chain and hostname verification on database links so man-in-the-middle interception cannot silently downgrade connections.",
      "អនុវត្តការផ្ទៀងផ្ទាត់ខ្សែសង្វាក់វិញ្ញាបនបត្រ និងឈ្មោះម៉ាស៊ីនពេញលេញ ដើម្បីការពារការលួចស្ដាប់ ឬបន្ទាបកម្រិតសុវត្ថិភាពតំណភ្ជាប់។",
    ],
    whenToUse: [
      "Run this generator when onboarding cloud-managed RDS/Cloud SQL instances, private PKI clusters, or compliance-audited encrypted links.",
      "ប្រើឧបករណ៍នេះពេលភ្ជាប់ទៅ RDS ឬ Cloud SQL, cluster ប្រើ PKI ឯកជន ឬប្រព័ន្ធដែលតម្រូវឱ្យអ៊ិនគ្រីបចរាចរណ៍ទិន្នន័យ។",
    ],
    step: [
      "Select dialect, populate host, port, database, username, and caCertPath pointing to your PEM bundle, then copy ssl-connection.txt.",
      "ជ្រើស dialect បំពេញ host, port, database, username និង caCertPath ចង្អុលទៅឯកសារ PEM រួចចម្លង ssl-connection.txt។",
    ],
    useCase: [
      "Connect an operations bastion host to an AWS RDS MySQL instance using --ssl-mode=VERIFY_IDENTITY and the regional CA bundle.",
      "ភ្ជាប់ម៉ាស៊ីន bastion ទៅកាន់ AWS RDS MySQL ដោយប្រើ --ssl-mode=VERIFY_IDENTITY និងឯកសារវិញ្ញាបនបត្រ CA ប្រចាំតំបន់។",
    ],
    bestPractice: [
      "Pin verify-full or VERIFY_IDENTITY instead of plain require, and monitor CA bundle expiration dates in your deployment pipeline.",
      "ប្រើ verify-full ឬ VERIFY_IDENTITY ជំនួស require ធម្មតា ហើយតាមដានថ្ងៃផុតកំណត់វិញ្ញាបនបត្រ CA ក្នុងប្រព័ន្ធដាក់ពង្រាយ។",
    ],
    security: [
      "Protect mounted CA files as read-only root-owned assets and rotate server certificates before expiry without falling back to TrustServerCertificate=True.",
      "ការពារឯកសារ CA ឱ្យអានបានតែប៉ុណ្ណោះ ហើយប្ដូរវិញ្ញាបនបត្រមុនផុតកំណត់ដោយមិនត្រឡប់ទៅប្រើ TrustServerCertificate=True ឡើយ។",
    ],
    related: "postgresql-hba-configuration-generator",
    errorProblem: ["TLS handshake fails with unknown CA or hostname mismatch", "ការភ្ជាប់ TLS បរាជ័យដោយសារមិនស្គាល់ CA ឬឈ្មោះម៉ាស៊ីនមិនត្រូវគ្នា"],
    errorCause: [
      "The file at caCertPath is missing intermediate certificates, or the client connected via raw IP address absent from the certificate SAN list.",
      "ឯកសារនៅ caCertPath ខ្វះវិញ្ញាបនបត្រកណ្ដាល ឬ client ភ្ជាប់តាមអាសយដ្ឋាន IP ដែលមិនមានក្នុងបញ្ជី SAN នៃវិញ្ញាបនបត្រ។",
    ],
    errorFix: [
      "Install the complete CA chain PEM at caCertPath and connect through the exact DNS hostname registered on the server certificate.",
      "ដំឡើងឯកសារ PEM ខ្សែសង្វាក់ CA ពេញលេញនៅ caCertPath ហើយភ្ជាប់តាមឈ្មោះ DNS ដែលបានចុះឈ្មោះក្នុងវិញ្ញាបនបត្រម៉ាស៊ីនមេ។",
    ],
    verifyLabel: ["Confirm active TLS cipher and protocol in MySQL", "ផ្ទៀងផ្ទាត់ TLS cipher និងប្រូតូកូលដែលកំពុងប្រើក្នុង MySQL"],
    verifyCommand:
      "mysql -h db.example.internal -u app_user -p --ssl-mode=VERIFY_IDENTITY --ssl-ca=/etc/ssl/certs/db-ca.pem -e \"SHOW SESSION STATUS LIKE 'Ssl_cipher';\"",
  },

  "database-health-check-query-generator": {
    nameKh: "ឧបករណ៍បង្កើតសំណួរត្រួតពិនិត្យសុខភាពមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Produce lightweight dialect-specific SQL probes returning engine version, active database name, replica read-only status, and uptime.",
      "បង្កើតសំណួរ SQL ស្រាលតាមប្រភេទម៉ាស៊ីន ដែលត្រឡប់កំណែម៉ាស៊ីន ឈ្មោះមូលដ្ឋានទិន្នន័យ ស្ថានភាព replica និងរយៈពេលដំណើរការ។",
    ],
    purpose: [
      "Give Kubernetes readiness checks, load balancers, and SRE dashboards a fast, zero-table-lock SQL probe tailored to each engine.",
      "ផ្ដល់សំណួរត្រួតពិនិត្យរហ័សគ្មានការចាក់សោតារាង សម្រាប់ Kubernetes readiness, load balancer និងផ្ទាំងតាមដាន SRE។",
    ],
    whenToUse: [
      "Use this tool when configuring service health endpoints, verifying failover promotion from replica to primary, or scripting smoke tests.",
      "ប្រើឧបករណ៍នេះពេលកំណត់ health endpoint ផ្ទៀងផ្ទាត់ការប្ដូរ replica ទៅជា primary ឬសរសេរតេស្តត្រួតពិនិត្យដំបូង។",
    ],
    step: [
      "Choose your target dialect and copy the generated health-check.sql probe into your monitoring agent or readiness handler.",
      "ជ្រើស dialect គោលដៅ រួចចម្លងសំណួរ health-check.sql ទៅដាក់ក្នុងឧបករណ៍តាមដាន ឬ readiness handler របស់កម្មវិធី។",
    ],
    useCase: [
      "Detect split-brain routing immediately by asserting pg_is_in_recovery() = false on write-pool connections after an automated failover.",
      "រកឃើញការបញ្ជូនចរាចរណ៍ខុសភ្លាមៗ ដោយពិនិត្យ pg_is_in_recovery() = false លើការភ្ជាប់សរសេរ បន្ទាប់ពី failover ស្វ័យប្រវត្តិ។",
    ],
    bestPractice: [
      "Keep health checks sub-millisecond with short statement timeouts so a degraded database triggers graceful failover instead of thread exhaustion.",
      "រក្សាសំណួរត្រួតពិនិត្យឱ្យរត់ក្រោមមួយមិល្លីវិនាទីជាមួយ timeout ខ្លី ដើម្បីកុំឱ្យ thread កម្មវិធីពេញពេលមូលដ្ឋានទិន្នន័យយឺត។",
    ],
    security: [
      "Run probes under a dedicated minimal-privilege health user and never expose raw version() banners publicly on unauthenticated HTTP endpoints.",
      "ដំណើរការសំណួរត្រួតពិនិត្យក្រោមគណនីមានសិទ្ធិតិចបំផុត ហើយកុំបង្ហាញ version() ជាសាធារណៈលើ HTTP endpoint គ្មានការផ្ទៀងផ្ទាត់។",
    ],
    related: "database-session-monitoring-query-generator",
    errorProblem: [
      "Readiness probe passes while write queries fail with read-only errors",
      "ការត្រួតពិនិត្យសុខភាពឆ្លងកាត់ ប៉ុន្តែសំណួរសរសេរទិន្នន័យបរាជ័យដោយសារស្ថានភាព read-only",
    ],
    errorCause: [
      "The probe only checked SELECT 1 without evaluating pg_is_in_recovery() or @@read_only, allowing traffic to hit a demoted replica.",
      "ការត្រួតពិនិត្យពិនិត្យតែ SELECT 1 ដោយមិនពិនិត្យ pg_is_in_recovery() ឬ @@read_only ធ្វើឱ្យចរាចរណ៍បញ្ជូនទៅ replica។",
    ],
    errorFix: [
      "Assert is_replica = false (or is_read_only = 0) inside the application write-pool readiness validator before marking the pod healthy.",
      "ផ្ទៀងផ្ទាត់ is_replica = false ឬ is_read_only = 0 ក្នុង readiness validator សម្រាប់ write pool មុនប្រកាសថា pod មានសុខភាពល្អ។",
    ],
    verifyLabel: ["Execute the PostgreSQL health probe via psql", "ដំណើរការសំណួរត្រួតពិនិត្យសុខភាព PostgreSQL តាម psql"],
    verifyCommand: 'psql -d app_db -c "SELECT 1 AS ok, current_database() AS db, pg_is_in_recovery() AS is_replica;"',
  },

  "database-session-monitoring-query-generator": {
    nameKh: "ឧបករណ៍បង្កើតសំណួរតាមដានសម័យដំណើរការមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Generate live session inspection SQL targeting pg_stat_activity, information_schema.processlist, v$session, and sys.dm_exec_requests filtered by runtime duration.",
      "បង្កើតសំណួរ SQL ពិនិត្យសម័យកំពុងដំណើរការលើ pg_stat_activity, information_schema.processlist, v$session និង sys.dm_exec_requests តាមរយៈពេលរត់។",
    ],
    purpose: [
      "Surface runaway queries, wait events, and stalled transactions exceeding a configurable elapsed-time threshold during live latency spikes.",
      "រកឃើញសំណួររត់យូរខុសប្រក្រតី, wait event និង transaction ដែលជាប់គាំងលើសរយៈពេលកំណត់ ពេលប្រព័ន្ធយឺតភ្លាមៗ។",
    ],
    whenToUse: [
      "Consult this generator during CPU saturation incidents, API timeout investigations, or deployment rollback triage.",
      "ប្រើឧបករណ៍នេះពេល CPU ឡើងខ្ពស់ ការស៊ើបអង្កេត API timeout ឬការវិភាគបញ្ហាភ្លាមៗក្រោយការដាក់ពង្រាយកូដ។",
    ],
    step: [
      "Choose dialect and set minRunningSeconds to filter out fast noise queries, then run session-monitoring.sql on the affected instance.",
      "ជ្រើស dialect និងកំណត់ minRunningSeconds ដើម្បីចម្រោះសំណួរលឿនៗចេញ រួចដំណើរការ session-monitoring.sql លើម៉ាស៊ីនដែលមានបញ្ហា។",
    ],
    useCase: [
      "Identify a 45-second unindexed reporting query holding CPU cores on PostgreSQL so you can safely cancel its PID with pg_cancel_backend.",
      "រកឃើញសំណួររបាយការណ៍គ្មាន index ដែលរត់ 45 វិនាទីលើ PostgreSQL ដើម្បីបញ្ឈប់ PID នោះដោយសុវត្ថិភាពជាមួយ pg_cancel_backend។",
    ],
    bestPractice: [
      "Inspect wait_event_type and state together—'idle in transaction' sessions hold MVCC snapshots even while consuming zero CPU.",
      "ពិនិត្យ wait_event_type និង state រួមគ្នា ព្រោះសម័យ 'idle in transaction' រក្សាទុក MVCC snapshot ទោះបីមិនប្រើ CPU ក៏ដោយ។",
    ],
    security: [
      "Grant pg_monitor or VIEW SERVER STATE strictly to operations roles because query text snippets can expose bound business identifiers.",
      "ផ្ដល់សិទ្ធិ pg_monitor ឬ VIEW SERVER STATE តែចំពោះក្រុមប្រតិបត្តិការប៉ុណ្ណោះ ព្រោះអត្ថបទសំណួរអាចបង្ហាញទិន្នន័យអាជីវកម្ម។",
    ],
    related: "database-lock-monitoring-query-generator",
    errorProblem: [
      "Query column appears blank or shows insufficient privilege for other users",
      "ជួរឈរ query បង្ហាញទទេ ឬបង្ហាញថាគ្មានសិទ្ធិមើលសម័យរបស់អ្នកប្រើផ្សេង",
    ],
    errorCause: [
      "Non-privileged database roles can only view their own session text and cannot inspect queries owned by application service accounts.",
      "គណនីដែលគ្មានសិទ្ធិពិសេសអាចមើលតែសំណួររបស់ខ្លួនឯង និងមិនអាចមើលសំណួរដែលដំណើរការដោយគណនីសេវាកម្មផ្សេងទេ។",
    ],
    errorFix: [
      "Assign the built-in pg_read_all_stats role in PostgreSQL or PROCESS privilege in MySQL to your read-only monitoring account.",
      "ផ្ដល់ role pg_read_all_stats ក្នុង PostgreSQL ឬសិទ្ធិ PROCESS ក្នុង MySQL ដល់គណនីតាមដានប្រព័ន្ធ។",
    ],
    verifyLabel: ["List active PostgreSQL queries running over five seconds", "បង្ហាញសំណួរ PostgreSQL ដែលកំពុងរត់លើស 5 វិនាទី"],
    verifyCommand:
      "psql -d app_db -c \"SELECT pid, state, now() - query_start AS duration FROM pg_stat_activity WHERE state <> 'idle' ORDER BY duration DESC;\"",
  },

  "database-connection-monitoring-query-generator": {
    nameKh: "ឧបករណ៍បង្កើតសំណួរតាមដានចំនួនការភ្ជាប់មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Build grouped connection-count queries by database, user, client host, and state alongside configured max_connections ceilings.",
      "បង្កើតសំណួររាប់ចំនួនការភ្ជាប់ដាក់ជាក្រុមតាមមូលដ្ឋានទិន្នន័យ អ្នកប្រើ ម៉ាស៊ីនភ្ញៀវ និងស្ថានភាព ធៀបនឹងដែនកំណត់ max_connections។",
    ],
    purpose: [
      "Spot leaking application pools, zombie idle sessions, and noisy microservices approaching server connection saturation before logins fail.",
      "រកឃើញការលេចធ្លាយ connection pool, សម័យ idle ច្រើនហួស និងសេវាកម្មដែលប្រើការភ្ជាប់ជិតពេញដែនកំណត់មុនពេលភ្ជាប់លែងបាន។",
    ],
    whenToUse: [
      "Reach for this query when services report 'too many clients already', after autoscaling pods, or during connection-pool right-sizing.",
      "ប្រើសំណួរនេះពេលសេវាកម្មបង្ហាញកំហុស 'too many clients already' ក្រោយ autoscale pod ឬពេលកែតម្រូវទំហំ pool។",
    ],
    step: [
      "Select your engine in dialect and run connection-monitoring.sql to see active and idle totals ranked per role or client host.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect រួចដំណើរការ connection-monitoring.sql ដើម្បីមើលចំនួនការភ្ជាប់ active និង idle តាមគណនី ឬម៉ាស៊ីនភ្ញៀវ។",
    ],
    useCase: [
      "Uncover a batch worker container opening 180 idle PostgreSQL connections because it instantiated a new client per request instead of reusing a pool.",
      "រកឃើញកុងតឺន័រ batch worker ដែលបើកការភ្ជាប់ PostgreSQL ទំនេរ 180 ដោយសារបង្កើត client ថ្មីរាល់សំណើជំនួសឱ្យការប្រើ pool។",
    ],
    bestPractice: [
      "Alert at 75% of max_connections and place PgBouncer in front of serverless or horizontally scaled workloads to cap backend processes.",
      "កំណត់ការជូនដំណឹងនៅ 75% នៃ max_connections ហើយដាក់ PgBouncer ពីមុខសេវាកម្មដែលពង្រីកច្រើនដើម្បីកម្រិតចំនួនដំណើរការ។",
    ],
    security: [
      "Audit unfamiliar client_host IPs or unexpected service usernames returned by the breakdown to detect unauthorized credential reuse.",
      "ត្រួតពិនិត្យអាសយដ្ឋាន client_host ឬឈ្មោះអ្នកប្រើមិនស្គាល់ក្នុងលទ្ធផល ដើម្បីរកឃើញការលួចប្រើព័ត៌មានសម្ងាត់ដោយគ្មានការអនុញ្ញាត។",
    ],
    related: "pgbouncer-configuration-generator",
    errorProblem: ["Monitoring query cannot connect because all slots are exhausted", "សំណួរតាមដានមិនអាចភ្ជាប់បានដោយសារចំនួនការភ្ជាប់ពេញអស់"],
    errorCause: [
      "Application pools consumed every available slot and no reserved superuser or admin connections remain open for diagnostics.",
      "Connection pool របស់កម្មវិធីប្រើអស់ចំនួនការភ្ជាប់ ហើយមិនមានការភ្ជាប់បម្រុងទុកសម្រាប់អ្នកគ្រប់គ្រងប្រព័ន្ធ។",
    ],
    errorFix: [
      "Connect using the reserved superuser_reserved_connections slot (or MySQL admin_port) and set per-role CONNECTION LIMIT quotas.",
      "ភ្ជាប់តាមច្រកបម្រុង superuser_reserved_connections ឬ admin_port របស់ MySQL ហើយកំណត់ CONNECTION LIMIT តាមគណនីនីមួយៗ។",
    ],
    verifyLabel: ["Summarize MySQL connections by user and client host", "សង្ខេបចំនួនការភ្ជាប់ MySQL តាមអ្នកប្រើ និងម៉ាស៊ីនភ្ញៀវ"],
    verifyCommand:
      "mysql -e \"SELECT user, SUBSTRING_INDEX(host, ':', 1) AS client_host, COUNT(*) AS connections FROM information_schema.processlist GROUP BY user, client_host;\"",
  },

  "database-lock-monitoring-query-generator": {
    nameKh: "ឧបករណ៍បង្កើតសំណួរតាមដានការចាក់សោមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Generate blocking-chain SQL diagnostics using pg_blocking_pids(), MySQL performance_schema.data_lock_waits, Oracle v$session, and SQL Server dm_exec_requests.",
      "បង្កើតសំណួរវិភាគខ្សែសង្វាក់ការចាក់សោដោយប្រើ pg_blocking_pids(), MySQL data_lock_waits, Oracle v$session និង SQL Server dm_exec_requests។",
    ],
    purpose: [
      "Trace exactly which blocker transaction is stalling waiting writers or schema migrations so operators resolve contention surgically.",
      "តាមដានឱ្យច្បាស់ថា transaction ណាកំពុងរាំងស្ទះសំណួរផ្សេង ឬ migration ដើម្បីឱ្យអ្នកគ្រប់គ្រងដោះស្រាយបានចំគោលដៅ។",
    ],
    whenToUse: [
      "Run this query whenever ALTER TABLE hangs indefinitely, checkout updates time out on row locks, or deadlock counts climb.",
      "ដំណើរការសំណួរនេះពេល ALTER TABLE ជាប់គាំងយូរ ការកែប្រែទិន្នន័យបរាជ័យដោយសារ row lock ឬចំនួន deadlock កើនឡើង។",
    ],
    step: [
      "Pick your database engine in dialect and execute lock-monitoring.sql to pair every blocked PID or thread with its root blocker.",
      "ជ្រើសម៉ាស៊ីនមូលដ្ឋានទិន្នន័យក្នុង dialect រួចដំណើរការ lock-monitoring.sql ដើម្បីផ្គូផ្គង PID ដែលជាប់គាំងជាមួយអ្នករាំងស្ទះដើម។",
    ],
    useCase: [
      "Discover that an abandoned psql session holding an AccessShareLock is blocking a queued ALTER TABLE and stalling all subsequent reads behind it.",
      "រកឃើញថាសម័យ psql ដែលភ្លេចបិទកំពុងកាន់ AccessShareLock ហើយរាំងស្ទះ ALTER TABLE និងសំណួរអានទាំងអស់នៅពីក្រោយ។",
    ],
    bestPractice: [
      "Always set a low lock_timeout (for example 2s) before running DDL migrations so a blocked ALTER fails fast instead of creating a lock queue.",
      "កំណត់ lock_timeout ខ្លី (ដូចជា 2 វិនាទី) មុនដំណើរការ DDL migration ដើម្បីកុំឱ្យ ALTER ដែលជាប់គាំងបង្កើតជួររង់ចាំ។",
    ],
    security: [
      "Avoid terminating unknown blocking PIDs blindly; inspect the owning user and transaction query first so financial batches do not trigger surprise rollbacks.",
      "កុំបិទ PID ដែលរាំងស្ទះដោយមិនពិនិត្យជាមុន; ត្រូវមើលម្ចាស់គណនី និងសំណួរដើម្បីជៀសវាងការ rollback ការងារហិរញ្ញវត្ថុដោយចៃដន្យ។",
    ],
    related: "sql-lock-analyzer",
    errorProblem: [
      "MySQL performance_schema.data_lock_waits returns empty rows under contention",
      "MySQL performance_schema.data_lock_waits មិនបង្ហាញទិន្នន័យទោះបីមានការចាក់សោ",
    ],
    errorCause: [
      "The performance_schema engine is disabled in my.cnf or the monitoring user lacks SELECT privileges on performance_schema tables.",
      "ម៉ាស៊ីន performance_schema ត្រូវបានបិទក្នុង my.cnf ឬគណនីតាមដានខ្វះសិទ្ធិ SELECT លើតារាង performance_schema។",
    ],
    errorFix: [
      "Enable performance_schema=ON in my.cnf, grant SELECT on performance_schema.*, or fall back to SHOW ENGINE INNODB STATUS during emergencies.",
      "បើក performance_schema=ON ក្នុង my.cnf ផ្ដល់សិទ្ធិ SELECT លើ performance_schema.* ឬប្រើ SHOW ENGINE INNODB STATUS ពេលបន្ទាន់។",
    ],
    verifyLabel: ["Inspect blocking PID pairs directly in PostgreSQL", "ពិនិត្យគូ PID ដែលរាំងស្ទះគ្នាផ្ទាល់ក្នុង PostgreSQL"],
    verifyCommand:
      'psql -d app_db -c "SELECT pid, pg_blocking_pids(pid) AS blockers, wait_event FROM pg_stat_activity WHERE cardinality(pg_blocking_pids(pid)) > 0;"',
  },

  "database-replication-monitoring-query-generator": {
    nameKh: "ឧបករណ៍បង្កើតសំណួរតាមដានការចម្លងទិន្នន័យ Replication",
    overview: [
      "Generate replication lag and synchronization diagnostics for pg_stat_replication, MySQL SHOW REPLICA STATUS, MariaDB slaves, Oracle Data Guard, and SQL Server Always On.",
      "បង្កើតសំណួរពិនិត្យភាពយឺតយ៉ាវ និងស្ថានភាព replication សម្រាប់ pg_stat_replication, MySQL SHOW REPLICA STATUS, MariaDB, Oracle Data Guard និង Always On។",
    ],
    purpose: [
      "Measure WAL byte lag, apply delay, and replica synchronization state accurately before routing read traffic or initiating a switchover.",
      "វាស់ភាពយឺតយ៉ាវ WAL, រយៈពេលអនុវត្តទិន្នន័យ និងស្ថានភាពធ្វើសមកាលកម្ម replica ឱ្យច្បាស់មុនបញ្ជូនចរាចរណ៍អាន ឬធ្វើ switchover។",
    ],
    whenToUse: [
      "Run this tool during bulk backfill jobs, high-availability failover readiness checks, or stale-read bug investigations.",
      "ប្រើឧបករណ៍នេះពេលធ្វើ backfill ទិន្នន័យធំ ពិនិត្យភាពរួចរាល់សម្រាប់ failover ឬស៊ើបអង្កេតបញ្ហាអានទិន្នន័យយឺតពី replica។",
    ],
    step: [
      "Select the active database engine in dialect and execute replication-monitoring.sql on the primary (PostgreSQL/SQL Server) or replica (MySQL/MariaDB).",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect រួចដំណើរការ replication-monitoring.sql លើ primary (PostgreSQL/SQL Server) ឬ replica (MySQL/MariaDB)។",
    ],
    useCase: [
      "Track replay_lag_bytes across read replicas during a 10-million-row migration batch so you can throttle writes before lag exceeds five seconds.",
      "តាមដាន replay_lag_bytes លើ read replica ពេលធ្វើ migration 10 លានជួរដេក ដើម្បីបន្ថយល្បឿនសរសេរមុនពេលយឺតលើស 5 វិនាទី។",
    ],
    bestPractice: [
      "Monitor both byte lag and time lag plus inactive replication slots—an orphaned slot retains WAL segments until the primary disk fills.",
      "តាមដានទាំង byte lag, time lag និង replication slot ដែលមិនសកម្ម ព្រោះ slot ដែលបោះបង់ចោលនឹងរក្សាឯកសារ WAL រហូតពេញថាស primary។",
    ],
    security: [
      "Use a dedicated REPLICATION CLIENT / pg_monitor read-only account for scraping lag metrics rather than superuser credentials.",
      "ប្រើគណនីអានតែមួយមុខដូចជា REPLICATION CLIENT ឬ pg_monitor សម្រាប់ប្រមូលទិន្នន័យ lag ជំនួសគណនី superuser។",
    ],
    related: "postgresql-replication-configuration-generator",
    errorProblem: [
      "pg_stat_replication returns zero rows even though a standby exists",
      "pg_stat_replication មិនត្រឡប់ជួរដេកណាមួយទេ ទោះបីមានម៉ាស៊ីន standby",
    ],
    errorCause: [
      "The query was executed on the standby instead of the primary, or the standby disconnected after WAL segments were recycled.",
      "សំណួរត្រូវបានដំណើរការលើ standby ជំនួស primary ឬ standby បានដាច់ការភ្ជាប់ក្រោយឯកសារ WAL ត្រូវបានលុប។",
    ],
    errorFix: [
      "Run pg_stat_replication on the primary host, check standby logs for WAL gaps, and verify physical slot status in pg_replication_slots.",
      "ដំណើរការ pg_stat_replication លើ primary ពិនិត្យកំណត់ត្រា standby រកការបាត់ WAL និងពិនិត្យស្ថានភាពក្នុង pg_replication_slots។",
    ],
    verifyLabel: ["Check PostgreSQL streaming replication replay lag", "ពិនិត្យភាពយឺតយ៉ាវ streaming replication ក្នុង PostgreSQL"],
    verifyCommand: 'psql -d postgres -c "SELECT application_name, state, sync_state, replay_lag FROM pg_stat_replication;"',
  },

  "database-table-size-query-generator": {
    nameKh: "ឧបករណ៍បង្កើតសំណួរពិនិត្យទំហំតារាងមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Generate top-N largest table queries separating heap data size, index footprint, and combined total bytes across six database engines.",
      "បង្កើតសំណួររកតារាងធំបំផុតចំនួន N ដោយបំបែកទំហំទិន្នន័យតារាង ទំហំ index និងទំហំសរុបលើម៉ាស៊ីនមូលដ្ឋានទិន្នន័យប្រាំមួយប្រភេទ។",
    ],
    purpose: [
      "Pinpoint fast-growing audit tables, unpruned event logs, or bloated relations driving disk-space alarms and backup duration increases.",
      "កំណត់តារាងកំណត់ត្រាដែលរីកធំលឿន ឬតារាងដែលមាន bloat ខ្ពស់ ដែលបង្កការជូនដំណឹងពេញថាស និងធ្វើឱ្យការបម្រុងទុកយូរ។",
    ],
    whenToUse: [
      "Use this tool during monthly capacity reviews, sudden storage spike investigations, or before designing time-based table partitioning.",
      "ប្រើឧបករណ៍នេះពេលត្រួតពិនិត្យសមត្ថភាពផ្ទុកប្រចាំខែ ស៊ើបអង្កេតការឡើងទំហំថាសភ្លាមៗ ឬមុនរចនាការបែងចែក partition តារាង។",
    ],
    step: [
      "Choose dialect, set topN (1–200) to bound how many heavy tables appear, and execute table-sizes.sql on your database.",
      "ជ្រើស dialect កំណត់ topN (1–200) ដើម្បីកំណត់ចំនួនតារាងធំបំផុតដែលត្រូវបង្ហាញ រួចដំណើរការ table-sizes.sql។",
    ],
    useCase: [
      "Discover that webhook_deliveries accounts for 68% of cluster storage and schedule a 30-day retention partition policy.",
      "រកឃើញថាតារាង webhook_deliveries ប្រើទំហំផ្ទុក 68% នៃ cluster ទាំងមូល ហើយរៀបចំគោលការណ៍លុប partition លើស 30 ថ្ងៃ។",
    ],
    bestPractice: [
      "Compare pg_relation_size against pg_total_relation_size so TOAST payloads and oversized indexes do not hide inside a small heap count.",
      "ប្រៀបធៀប pg_relation_size និង pg_total_relation_size ដើម្បីមើលឃើញទំហំ TOAST និង index ធំៗដែលលាក់ខ្លួន។",
    ],
    security: [
      "Run catalog size inspections against a replica on busy MySQL instances because scanning information_schema.tables can touch InnoDB metadata locks.",
      "ដំណើរការសំណួរពិនិត្យទំហំលើ replica សម្រាប់ MySQL ដែលមានបន្ទុកខ្ពស់ ដើម្បីកុំឱ្យប៉ះពាល់ metadata នៃ InnoDB។",
    ],
    related: "database-index-size-query-generator",
    errorProblem: ["SQLite dbstat query fails with no such table: dbstat", "សំណួរ SQLite dbstat បរាជ័យដោយបង្ហាញថាគ្មានតារាង dbstat"],
    errorCause: [
      "The installed sqlite3 binary was compiled without the SQLITE_ENABLE_DBSTAT_VTAB virtual table extension.",
      "កម្មវិធី sqlite3 ដែលបានដំឡើងមិនបានបើកមុខងារតារាងនិម្មិត SQLITE_ENABLE_DBSTAT_VTAB ទេ។",
    ],
    errorFix: [
      "Use the official sqlite3 CLI build (which ships with dbstat enabled) or inspect file totals via PRAGMA page_count and PRAGMA page_size.",
      "ប្រើកម្មវិធី sqlite3 ផ្លូវការដែលមាន dbstat ស្រាប់ ឬពិនិត្យទំហំសរុបតាម PRAGMA page_count និង PRAGMA page_size។",
    ],
    verifyLabel: ["List the top ten largest PostgreSQL tables", "បង្ហាញតារាង PostgreSQL ធំបំផុតចំនួន 10"],
    verifyCommand:
      'psql -d app_db -c "SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) AS total FROM pg_catalog.pg_statio_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 10;"',
  },

  "database-index-size-query-generator": {
    nameKh: "ឧបករណ៍បង្កើតសំណួរពិនិត្យទំហំ Index មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Generate dialect-aware SQL queries ranking the top 25 largest indexes alongside scan counters where the engine exposes usage stats.",
      "បង្កើតសំណួរ SQL តាមម៉ាស៊ីនដើម្បីតម្រៀប index ធំបំផុតចំនួន 25 រួមជាមួយចំនួនដងប្រើប្រាស់ index នៅពេលម៉ាស៊ីនគាំទ្រ។",
    ],
    purpose: [
      "Uncover bloated, redundant, or never-scanned secondary indexes that waste RAM buffer pool space and slow down every INSERT and UPDATE.",
      "រកឃើញ index ដែលមាន bloat, ស្ទួនគ្នា ឬមិនដែលត្រូវបានស្កេន ដែលខ្ជះខ្ជាយអង្គចងចាំ buffer pool និងធ្វើឱ្យការសរសេរយឺត។",
    ],
    whenToUse: [
      "Run this query before a memory upgrade, during write-throughput tuning, or after retiring legacy application search filters.",
      "ប្រើសំណួរនេះមុនដំឡើងអង្គចងចាំ ពេលបង្កើនល្បឿនសរសេរទិន្នន័យ ឬក្រោយលុបមុខងារស្វែងរកចាស់ៗរបស់កម្មវិធី។",
    ],
    step: [
      "Select your engine in dialect and run index-sizes.sql to inspect the heaviest indexes and spot zero-scan candidates.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect រួចដំណើរការ index-sizes.sql ដើម្បីពិនិត្យ index ធំបំផុត និងស្វែងរក index ដែលគ្មានការប្រើប្រាស់។",
    ],
    useCase: [
      "Find a 14 GB composite B-tree index on PostgreSQL with idx_scan = 0 over a full billing quarter so it can be dropped safely.",
      "រកឃើញ B-tree index ទំហំ 14 GB លើ PostgreSQL ដែលមាន idx_scan = 0 ពេញមួយត្រីមាស ដើម្បីលុបចោលដោយសុវត្ថិភាព។",
    ],
    bestPractice: [
      "Check both primary and read replicas before dropping any zero-scan index—analytics replicas often rely on indexes untouched on the primary.",
      "ពិនិត្យទាំង primary និង read replica មុនលុប index ដែលមាន idx_scan = 0 ព្រោះ replica អាចកំពុងប្រើវាសម្រាប់របាយការណ៍។",
    ],
    security: [
      "Never drop unique or primary-key indexes solely because idx_scan looks low; they enforce relational integrity and constraint checks.",
      "កុំលុប unique ឬ primary-key index គ្រាន់តែឃើញ idx_scan ទាប ព្រោះវាការពារភាពត្រឹមត្រូវនៃទិន្នន័យ និង constraint។",
    ],
    related: "database-reindex-command-generator",
    errorProblem: [
      "MySQL mysql.innodb_index_stats reports stale or missing index sizes",
      "តារាង mysql.innodb_index_stats របស់ MySQL បង្ហាញទំហំ index ចាស់ ឬខ្វះទិន្នន័យ",
    ],
    errorCause: [
      "Persistent InnoDB statistics have not been refreshed since a bulk load, or the table uses a non-InnoDB storage engine.",
      "ស្ថិតិ InnoDB មិនទាន់បានធ្វើបច្ចុប្បន្នភាពក្រោយការផ្ទុកទិន្នន័យធំ ឬតារាងប្រើ storage engine ក្រៅពី InnoDB។",
    ],
    errorFix: [
      "Run ANALYZE TABLE on the target table to update persistent InnoDB stats, then re-query mysql.innodb_index_stats.",
      "ដំណើរការ ANALYZE TABLE លើតារាងគោលដៅដើម្បីធ្វើបច្ចុប្បន្នភាពស្ថិតិ InnoDB រួចសាកល្បងសំណួរម្ដងទៀត។",
    ],
    verifyLabel: ["Inspect PostgreSQL index sizes and scan counts", "ពិនិត្យទំហំ index និងចំនួនស្កេនក្នុង PostgreSQL"],
    verifyCommand:
      'psql -d app_db -c "SELECT indexrelname, pg_size_pretty(pg_relation_size(indexrelid)) AS size, idx_scan FROM pg_stat_user_indexes ORDER BY pg_relation_size(indexrelid) DESC LIMIT 10;"',
  },

  "database-storage-usage-query-generator": {
    nameKh: "ឧបករណ៍បង្កើតសំណួរពិនិត្យការប្រើប្រាស់ទំហំផ្ទុកមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Generate database-level and tablespace-level storage summaries covering pg_database_size, MySQL schemas, Oracle datafiles, SQL Server files, and SQLite pragmas.",
      "បង្កើតសំណួរសង្ខេបទំហំផ្ទុកកម្រិតមូលដ្ឋានទិន្នន័យ និង tablespace សម្រាប់ pg_database_size, MySQL, Oracle, SQL Server និង SQLite។",
    ],
    purpose: [
      "Give platform engineers an instant macro view of disk consumption across every tenant database or datafile before volumes hit capacity.",
      "ផ្ដល់ទិដ្ឋភាពទូទៅភ្លាមៗអំពីការប្រើប្រាស់ថាសនៃមូលដ្ឋានទិន្នន័យ ឬ datafile ទាំងអស់ មុនពេលទំហំផ្ទុកពេញ។",
    ],
    whenToUse: [
      "Execute this probe during multi-tenant billing audits, cloud volume resize planning, or disk-alert response workflows.",
      "ប្រើសំណួរនេះពេលធ្វើសវនកម្មទំហំផ្ទុកតាមអតិថិជន ផែនការពង្រីកថាស cloud ឬដោះស្រាយការជូនដំណឹងថាសជិតពេញ។",
    ],
    step: [
      "Pick your target engine in dialect and run storage-usage.sql to compare allocated and consumed storage per database or tablespace.",
      "ជ្រើសម៉ាស៊ីនគោលដៅក្នុង dialect រួចដំណើរការ storage-usage.sql ដើម្បីប្រៀបធៀបទំហំផ្ទុកតាមមូលដ្ឋានទិន្នន័យ ឬ tablespace។",
    ],
    useCase: [
      "Identify which tenant schema on a shared multi-database cluster doubled in size overnight after an import loop ran repeatedly.",
      "រកឃើញថា schema អតិថិជនណាមួយលើ cluster រួមបានកើនទំហំទ្វេដងពេញមួយយប់ ដោយសារការនាំចូលទិន្នន័យដដែលៗ។",
    ],
    bestPractice: [
      "Correlate SQL storage totals with OS-level df metrics because WAL archives, binlogs, and temp spill files sit outside table totals.",
      "ផ្ទៀងផ្ទាត់ទំហំពី SQL ជាមួយ df របស់ប្រព័ន្ធប្រតិបត្តិការ ព្រោះឯកសារ WAL, binlog និង temp files មិនរាប់បញ្ចូលក្នុងទំហំតារាងទេ។",
    ],
    security: [
      "Restrict DBA_DATA_FILES and pg_database visibility to infrastructure monitoring roles so multi-tenant schema names stay isolated.",
      "កំណត់សិទ្ធិមើល DBA_DATA_FILES និង pg_database តែសម្រាប់គណនីតាមដានហេដ្ឋារចនាសម្ព័ន្ធ ដើម្បីការពារឈ្មោះអតិថិជន។",
    ],
    related: "database-table-size-query-generator",
    errorProblem: [
      "SQL reports modest database size while host filesystem shows 95% full",
      "សំណួរ SQL បង្ហាញទំហំតូច ប៉ុន្តែថាសរបស់ម៉ាស៊ីនមេបង្ហាញថាពេញ 95%",
    ],
    errorCause: [
      "Unarchived PostgreSQL pg_wal segments, MySQL binary logs, or unrotated slow-query logs occupy disk outside relation files.",
      "ឯកសារ pg_wal របស់ PostgreSQL, MySQL binary logs ឬ slow-query logs ដែលមិនបានបង្វិល កំពុងប្រើទំហំថាសក្រៅតារាង។",
    ],
    errorFix: [
      "Inspect pg_wal, binlog retention settings, and logrotate rules on the host, and purge stale logs using engine-safe commands.",
      "ពិនិត្យ pg_wal, ការកំណត់រក្សាទុក binlog និង logrotate លើម៉ាស៊ីនមេ រួចសម្អាតកំណត់ត្រាចាស់ដោយពាក្យបញ្ជាសុវត្ថិភាពរបស់ម៉ាស៊ីន។",
    ],
    verifyLabel: ["Measure SQLite database byte size from pragma metadata", "គណនាទំហំជាបៃរបស់ឯកសារ SQLite ពី pragma"],
    verifyCommand:
      'sqlite3 app_db "SELECT (SELECT page_count FROM pragma_page_count) * (SELECT page_size FROM pragma_page_size) AS db_bytes;"',
  },

  "database-maintenance-query-generator": {
    nameKh: "ឧបករណ៍បង្កើតសំណួរថែទាំមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Produce complete per-table routine maintenance bundles combining statistics refresh, dead-tuple checks, integrity verification, and engine-specific housekeeping.",
      "បង្កើតឈុតសំណួរថែទាំតារាងប្រចាំ ដែលរួមបញ្ចូលការធ្វើបច្ចុប្បន្នភាពស្ថិតិ ពិនិត្យ dead tuple ពិនិត្យភាពត្រឹមត្រូវ និងការសម្អាតតាមម៉ាស៊ីន។",
    ],
    purpose: [
      "Keep query optimizers accurate and detect corruption or autovacuum lag early using safe, non-destructive maintenance sequences.",
      "រក្សា query optimizer ឱ្យមានភាពត្រឹមត្រូវ និងរកឃើញការខូចទិន្នន័យ ឬភាពយឺតរបស់ autovacuum ទាន់ពេលដោយសុវត្ថិភាព។",
    ],
    whenToUse: [
      "Reach for this bundle after mass deletes, post-restore warmups, or during scheduled weekly maintenance windows.",
      "ប្រើឈុតសំណួរនេះក្រោយការលុបទិន្នន័យទ្រង់ទ្រាយធំ ក្រោយស្ដារទិន្នន័យ ឬក្នុងពេលថែទាំប្រចាំសប្ដាហ៍។",
    ],
    step: [
      "Select dialect, enter tableName, and run maintenance.sql while watching verbose output for dead tuples or integrity warnings.",
      "ជ្រើស dialect បញ្ចូល tableName រួចដំណើរការ maintenance.sql ដោយតាមដានលទ្ធផលអំពី dead tuple ឬការព្រមានភាពត្រឹមត្រូវ។",
    ],
    useCase: [
      "After archiving two million historical orders, run VACUUM (VERBOSE, ANALYZE) and check n_dead_tup on PostgreSQL to restore index-only scan efficiency.",
      "ក្រោយរក្សាទុកការបញ្ជាទិញចាស់ពីរលានជួរដេក ដំណើរការ VACUUM (VERBOSE, ANALYZE) និងពិនិត្យ n_dead_tup ដើម្បីស្ដារល្បឿនស្កេន។",
    ],
    bestPractice: [
      "Schedule heavy integrity checks and MySQL OPTIMIZE TABLE during low-traffic windows because table rebuilds increase I/O pressure.",
      "កំណត់ពេលពិនិត្យភាពត្រឹមត្រូវធ្ងន់ៗ និង MySQL OPTIMIZE TABLE នៅម៉ោងមានចរាចរណ៍តិច ដើម្បីកុំឱ្យឡើងបន្ទុក I/O។",
    ],
    security: [
      "Never run uncommented OPTIMIZE TABLE or DBCC repair flags on live production primaries without a fresh verified snapshot.",
      "កុំដំណើរការ OPTIMIZE TABLE ឬ DBCC repair លើ primary production ដោយគ្មានការបម្រុងទុកថ្មីដែលបានផ្ទៀងផ្ទាត់។",
    ],
    related: "database-vacuum-command-generator",
    errorProblem: [
      "Maintenance command blocks or takes hours on a high-churn table",
      "ពាក្យបញ្ជាថែទាំជាប់គាំង ឬចំណាយពេលច្រើនម៉ោងលើតារាងដែលមានការកែប្រែញឹកញាប់",
    ],
    errorCause: [
      "Long-running open transactions pin old row versions or concurrent DML competes for exclusive table metadata locks.",
      "Transaction ដែលបើកចោលយូរចងជួរដេកចាស់ទុក ឬការកែប្រែទិន្នន័យដំណាលគ្នាប្រជែងយក metadata lock។",
    ],
    errorFix: [
      "Terminate stale idle-in-transaction sessions first and tune vacuum_cost_limit or run maintenance per partition in smaller batches.",
      "បិទសម័យ idle-in-transaction ដែលចាស់ជាមុន ហើយកែតម្រូវ vacuum_cost_limit ឬថែទាំតាម partition ម្ដងមួយផ្នែកតូច។",
    ],
    verifyLabel: ["Check PostgreSQL dead-tuple counts and autovacuum timestamps", "ពិនិត្យចំនួន dead tuple និងពេលវេលា autovacuum ក្នុង PostgreSQL"],
    verifyCommand:
      "psql -d app_db -c \"SELECT relname, n_live_tup, n_dead_tup, last_autovacuum FROM pg_stat_user_tables WHERE relname = 'orders';\"",
  },

  "database-vacuum-command-generator": {
    nameKh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា VACUUM មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Craft PostgreSQL VACUUM statements with VERBOSE, optional ANALYZE, and guarded VACUUM FULL warnings, plus SQLite compaction and dialect notes for other engines.",
      "បង្កើតពាក្យបញ្ជា PostgreSQL VACUUM ជាមួយ VERBOSE, ANALYZE និងការព្រមាន VACUUM FULL រួមទាំង SQLite compaction និងកំណត់សម្គាល់សម្រាប់ម៉ាស៊ីនផ្សេង។",
    ],
    purpose: [
      "Reclaim MVCC dead tuples and refresh visibility maps cleanly while highlighting when full table rewrites acquire blocking AccessExclusive locks.",
      "សម្អាត dead tuple របស់ MVCC និងធ្វើបច្ចុប្បន្នភាព visibility map ដោយបង្ហាញការព្រមានច្បាស់ពេល VACUUM FULL ចាក់សោតារាង។",
    ],
    whenToUse: [
      "Use this tool after large UPDATE/DELETE backfills, before transaction-ID wraparound thresholds, or to shrink a fragmented SQLite file.",
      "ប្រើឧបករណ៍នេះក្រោយការកែប្រែ ឬលុបទិន្នន័យធំ មុនដល់កម្រិត wraparound នៃ transaction ID ឬដើម្បីបង្រួមឯកសារ SQLite។",
    ],
    step: [
      "Choose dialect, specify tableName, keep analyze checked for fresh statistics, leave fullLocking off unless offline compaction is planned, and copy vacuum.sql.",
      "ជ្រើស dialect បញ្ជាក់ tableName រក្សា analyze បើកសម្រាប់ស្ថិតិថ្មី ទុក fullLocking បិទលើកលែងតែមានពេលបិទសេវា រួចចម្លង vacuum.sql។",
    ],
    useCase: [
      "Run non-blocking VACUUM (ANALYZE, VERBOSE) on orders right after purging six months of expired cart records to prevent planner regressions.",
      "ដំណើរការ VACUUM (ANALYZE, VERBOSE) ដោយមិនរាំងស្ទះលើ orders ក្រោយលុបទិន្នន័យរទេះទំនិញផុតកំណត់ 6 ខែ ដើម្បីរក្សាល្បឿន planner។",
    ],
    bestPractice: [
      "Prefer standard VACUUM or pg_repack over VACUUM FULL in production so reads and writes continue uninterrupted without double disk overhead.",
      "ជ្រើសប្រើ VACUUM ធម្មតា ឬ pg_repack ជំនួស VACUUM FULL ក្នុង production ដើម្បីកុំឱ្យរំខានការអាន-សរសេរ និងមិនត្រូវការថាសទ្វេដង។",
    ],
    security: [
      "Turning on fullLocking emits an ACCESS EXCLUSIVE lock warning; ensure at least 2x table size free disk exists before executing offline.",
      "ការបើក fullLocking នឹងចាក់សោ ACCESS EXCLUSIVE; ត្រូវធានាថាមានទំហំថាសទំនេរយ៉ាងតិច 2 ដងនៃទំហំតារាងមុនដំណើរការ។",
    ],
    related: "database-analyze-command-generator",
    errorProblem: ["VACUUM runs cleanly yet removes zero dead tuples", "ពាក្យបញ្ជា VACUUM រត់ចប់ធម្មតា ប៉ុន្តែមិនអាចសម្អាត dead tuple បានសូម្បីមួយ"],
    errorCause: [
      "An active long-running query, idle-in-transaction session, prepared transaction, or stale replication slot holds back the global xmin horizon.",
      "សំណួររត់យូរ, សម័យ idle-in-transaction, prepared transaction ឬ replication slot ចាស់ កំពុងទាញ xmin horizon ទុក។",
    ],
    errorFix: [
      "Identify and close the oldest transaction in pg_stat_activity or drop abandoned slots in pg_replication_slots, then re-run VACUUM.",
      "រក និងបិទ transaction ចាស់បំផុតក្នុង pg_stat_activity ឬលុប slot បោះបង់ចោលក្នុង pg_replication_slots រួចដំណើរការ VACUUM ម្ដងទៀត។",
    ],
    verifyLabel: ["Run non-blocking verbose VACUUM ANALYZE in PostgreSQL", "ដំណើរការ VACUUM ANALYZE បែប verbose ដោយមិនចាក់សោក្នុង PostgreSQL"],
    verifyCommand: 'psql -d app_db -c "VACUUM (VERBOSE, ANALYZE) orders;"',
  },

  "database-analyze-command-generator": {
    nameKh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា ANALYZE ស្ថិតិតារាង",
    overview: [
      "Generate optimizer statistics collection commands for PostgreSQL ANALYZE VERBOSE, MySQL/MariaDB ANALYZE TABLE, SQL Server UPDATE STATISTICS, Oracle DBMS_STATS, and SQLite.",
      "បង្កើតពាក្យបញ្ជាប្រមូលស្ថិតិ optimizer សម្រាប់ PostgreSQL ANALYZE VERBOSE, MySQL ANALYZE TABLE, SQL Server UPDATE STATISTICS, Oracle DBMS_STATS និង SQLite។",
    ],
    purpose: [
      "Refresh column histograms, distinct-value estimates, and correlation stats immediately so the query planner stops picking slow sequential scans.",
      "ធ្វើបច្ចុប្បន្នភាព histogram ជួរឈរ និងស្ថិតិតម្លៃខុសគ្នាភ្លាមៗ ដើម្បីឱ្យ query planner ឈប់ជ្រើសការស្កេនតារាងទាំងមូលដែលយឺត។",
    ],
    whenToUse: [
      "Execute this command right after bulk CSV imports, major data distribution shifts, pg_restore loads, or unexpected execution plan flips.",
      "ដំណើរការពាក្យបញ្ជានេះភ្លាមៗក្រោយនាំចូល CSV ធំ ការផ្លាស់ប្ដូរទិន្នន័យខ្លាំង ក្រោយ pg_restore ឬពេលផែនការសំណួរប្រែជាយឺត។",
    ],
    step: [
      "Pick dialect, enter tableName, and run the generated analyze.sql script to update planner statistics without rewriting table data.",
      "ជ្រើស dialect បញ្ចូល tableName រួចដំណើរការស្គ្រីប analyze.sql ដើម្បីធ្វើបច្ចុប្បន្នភាពស្ថិតិ planner ដោយមិនសរសេរតារាងឡើងវិញ។",
    ],
    useCase: [
      "Restore sub-10ms index lookups on a freshly restored staging table where stale row estimates caused PostgreSQL to pick a nested-loop full scan.",
      "ស្ដារល្បឿនស្វែងរកក្រោម 10ms លើតារាង staging ដែលទើបស្ដាររួច ក្រោយស្ថិតិទទេធ្វើឱ្យ PostgreSQL ជ្រើសផែនការស្កេនយឺត។",
    ],
    bestPractice: [
      "Pair ANALYZE with EXPLAIN (ANALYZE, BUFFERS) before and after so you can verify estimated row counts now match actual rows.",
      "ប្រើ ANALYZE គួបផ្សំនឹង EXPLAIN (ANALYZE, BUFFERS) មុន និងក្រោយ ដើម្បីបញ្ជាក់ថាចំនួនជួរដេកប៉ាន់ស្មានត្រូវនឹងការពិត។",
    ],
    security: [
      "Run statistics refreshes under the table owner or maintenance role rather than granting broad DDL privileges to application services.",
      "ដំណើរការការធ្វើបច្ចុប្បន្នភាពស្ថិតិក្រោមគណនីម្ចាស់តារាង ឬគណនីថែទាំ ជំនួសការផ្ដល់សិទ្ធិ DDL ដល់សេវាកម្មកម្មវិធី។",
    ],
    related: "postgresql-explain-analyzer",
    errorProblem: [
      "Planner still misestimates filtered rows after running ANALYZE",
      "Query planner នៅតែប៉ាន់ស្មានចំនួនជួរដេកខុស ទោះបីដំណើរការ ANALYZE រួចហើយ",
    ],
    errorCause: [
      "Default sampling target is too small for skewed columns, or predicates combine strongly correlated columns without extended statistics.",
      "ទំហំគំរូលំនាំដើមតូចពេកសម្រាប់ជួរឈរដែលមានទិន្នន័យលម្អៀង ឬលក្ខខណ្ឌផ្សំជួរឈរដែលពាក់ព័ន្ធគ្នាដោយគ្មាន extended statistics។",
    ],
    errorFix: [
      "Increase default_statistics_target (or per-column SET STATISTICS) and create multi-column CREATE STATISTICS objects before re-running ANALYZE.",
      "បង្កើន default_statistics_target ឬ SET STATISTICS តាមជួរឈរ និងបង្កើត CREATE STATISTICS សម្រាប់ជួរឈរច្រើនមុនរត់ ANALYZE ម្ដងទៀត។",
    ],
    verifyLabel: ["Verify last analyze timestamp in PostgreSQL stats", "ផ្ទៀងផ្ទាត់ពេលវេលា ANALYZE ចុងក្រោយក្នុងស្ថិតិ PostgreSQL"],
    verifyCommand:
      "psql -d app_db -c \"SELECT relname, last_analyze, last_autoanalyze FROM pg_stat_user_tables WHERE relname = 'orders';\"",
  },

  "database-reindex-command-generator": {
    nameKh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា REINDEX សាងសង់ Index ឡើងវិញ",
    overview: [
      "Generate online and offline index rebuild commands for PostgreSQL REINDEX CONCURRENTLY, SQL Server ONLINE rebuilds, Oracle ONLINE, SQLite REINDEX, and InnoDB inplace alters.",
      "បង្កើតពាក្យបញ្ជាសាងសង់ index ឡើងវិញទាំង online និង offline សម្រាប់ PostgreSQL REINDEX CONCURRENTLY, SQL Server, Oracle, SQLite និង InnoDB។",
    ],
    purpose: [
      "Eliminate severe B-tree page bloat, repair collation-upgrade index corruption, and restore compact index trees with minimal write disruption.",
      "លុបបំបាត់ B-tree bloat ធ្ងន់ធ្ងរ ជួសជុល index ក្រោយការដំឡើង collation ថ្មី និងបង្រួមរចនាសម្ព័ន្ធ index ដោយរំខានតិចបំផុត។",
    ],
    whenToUse: [
      "Use this generator after OS glibc collation upgrades, sustained high-churn updates inflating index size, or invalid index recovery.",
      "ប្រើឧបករណ៍នេះក្រោយការដំឡើងកំណែ glibc collation ការកែប្រែទិន្នន័យញឹកញាប់ដែលធ្វើឱ្យ index ធំហួស ឬពេលជួសជុល index ខូច។",
    ],
    step: [
      "Choose dialect, type targetName, keep concurrently enabled to avoid blocking live traffic where supported, and copy reindex.sql.",
      "ជ្រើស dialect បញ្ចូល targetName រក្សា concurrently បើកដើម្បីកុំឱ្យរាំងស្ទះចរាចរណ៍ផ្ទាល់ រួចចម្លង reindex.sql។",
    ],
    useCase: [
      "Rebuild bloated indexes on the orders table in PostgreSQL 16 using REINDEX TABLE CONCURRENTLY while checkout traffic stays online.",
      "សាងសង់ index ដែលមាន bloat លើតារាង orders ក្នុង PostgreSQL 16 ដោយប្រើ REINDEX TABLE CONCURRENTLY ខណៈសេវាកម្មនៅដំណើរការ។",
    ],
    bestPractice: [
      "Verify sufficient free disk space before concurrent rebuilds because the engine maintains both old and new index structures until swap-over.",
      "ពិនិត្យទំហំថាសទំនេរឱ្យគ្រប់គ្រាន់មុនសាងសង់ឡើងវិញ ព្រោះម៉ាស៊ីនរក្សាទាំង index ចាស់ និងថ្មីរហូតដល់ការប្ដូរចប់សព្វគ្រប់។",
    ],
    security: [
      "Remember that REINDEX CONCURRENTLY cannot execute inside a transaction block and leaves an INVALID shadow index if cancelled mid-run.",
      "ចងចាំថា REINDEX CONCURRENTLY មិនអាចរត់ក្នុងប្លុក transaction បានទេ ហើយអាចបន្សល់ index INVALID ប្រសិនបើត្រូវបញ្ឈប់កណ្ដាលទី។",
    ],
    related: "database-index-size-query-generator",
    errorProblem: [
      "Interrupted concurrent reindex leaves duplicate _ccnew INVALID indexes",
      "ការបញ្ឈប់ REINDEX CONCURRENTLY កណ្ដាលទីបន្សល់ទុក index _ccnew ដែលមានស្ថានភាព INVALID",
    ],
    errorCause: [
      "A lock timeout, unique violation, or operator cancellation stopped PostgreSQL before it swapped and dropped the temporary index copy.",
      "ការផុតកំណត់ lock timeout ការបំពាន unique ឬការបញ្ឈប់ដោយអ្នកប្រើ បានបង្អាក់ PostgreSQL មុនពេលប្ដូរ index ថ្មី។",
    ],
    errorFix: [
      "Query pg_index WHERE NOT indisvalid to locate leftover _ccnew indexes, drop them with DROP INDEX CONCURRENTLY, and retry.",
      "ពិនិត្យ pg_index WHERE NOT indisvalid ដើម្បីរក index _ccnew ដែលសល់ លុបវាដោយ DROP INDEX CONCURRENTLY រួចសាកល្បងម្ដងទៀត។",
    ],
    verifyLabel: ["Verify no invalid PostgreSQL indexes remain after reindexing", "ផ្ទៀងផ្ទាត់ថាគ្មាន index INVALID សេសសល់ក្រោយ REINDEX"],
    verifyCommand: 'psql -d app_db -c "SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;"',
  },

  "database-connection-pool-configuration-generator": {
    nameKh: "ឧបករណ៍បង្កើតការកំណត់ Connection Pool កម្មវិធី",
    overview: [
      "Produce production-ready client connection pool snippets for Java HikariCP YAML, Node.js node-pg JSON, and Python SQLAlchemy create_engine.",
      "បង្កើតការកំណត់ connection pool សម្រាប់ផលិតកម្មក្នុងទម្រង់ Java HikariCP YAML, Node.js node-pg JSON និង Python SQLAlchemy create_engine។",
    ],
    purpose: [
      "Enforce bounded pool sizes, fast acquisition timeouts, connection recycling, and leak detection across polyglot backend services.",
      "កំណត់ដែនកំណត់ទំហំ pool, រយៈពេលរង់ចាំខ្លី, ការបង្វិលការភ្ជាប់ និងការរកឃើញការលេចធ្លាយការភ្ជាប់លើសេវាកម្ម backend ច្រើនភាសា។",
    ],
    whenToUse: [
      "Open this generator while bootstrapping a new API service, fixing pool exhaustion under traffic bursts, or aligning timeout budgets.",
      "បើកឧបករណ៍នេះពេលបង្កើតសេវាកម្ម API ថ្មី ដោះស្រាយបញ្ហា pool ពេញពេលមានចរាចរណ៍ខ្ពស់ ឬតម្រឹម timeout របស់ប្រព័ន្ធ។",
    ],
    step: [
      "Choose poolLibrary (hikaricp, node-pg, or sqlalchemy), tune maxPoolSize, minIdle, connectionTimeoutMs, and maxLifetimeMs, then paste the output.",
      "ជ្រើស poolLibrary (hikaricp, node-pg ឬ sqlalchemy) កែតម្រូវ maxPoolSize, minIdle, connectionTimeoutMs និង maxLifetimeMs រួចចម្លងលទ្ធផល។",
    ],
    useCase: [
      "Configure eight Spring Boot replicas with maximum-pool-size: 16 and leak-detection-threshold: 15000 so total connections stay under 150.",
      "កំណត់ Spring Boot ចំនួន 8 replica ជាមួយ maximum-pool-size: 16 និង leak-detection-threshold: 15000 ដើម្បីរក្សាការភ្ជាប់សរុបក្រោម 150។",
    ],
    bestPractice: [
      "Set maxLifetimeMs slightly shorter than the database or NAT gateway idle timeout so stale TCP sockets recycle before queries fail.",
      "កំណត់ maxLifetimeMs ឱ្យខ្លីជាង idle timeout របស់មូលដ្ឋានទិន្នន័យ ឬ NAT gateway ដើម្បីបង្វិល socket មុនពេលសំណួរបរាជ័យ។",
    ],
    security: [
      "Keep database URLs and credentials in environment variables like os.environ['DATABASE_URL'] and never hardcode secrets inside pool config files.",
      "រក្សា URL និងពាក្យសម្ងាត់ក្នុង environment variables ដូចជា os.environ['DATABASE_URL'] ហើយកុំសរសេរផ្ទាល់ក្នុងឯកសារកំណត់ pool។",
    ],
    related: "sql-connection-pool-calculator",
    errorProblem: [
      "Requests fail with HikariPool connection is not available after 5000ms",
      "សំណើបរាជ័យដោយកំហុស HikariPool មិនមានការភ្ជាប់ទំនេរក្រោយ 5000ms",
    ],
    errorCause: [
      "Slow queries or external HTTP calls executed inside open database transactions hold connections longer than connectionTimeoutMs.",
      "សំណួរយឺត ឬការហៅ HTTP ខាងក្រៅនៅខាងក្នុង transaction កំពុងកាន់ការភ្ជាប់យូរជាង connectionTimeoutMs។",
    ],
    errorFix: [
      "Move network calls outside DB transactions, inspect leak-detection stack traces, and optimize slow queries instead of inflating maxPoolSize blindly.",
      "ប្ដូរការហៅបណ្ដាញចេញពី DB transaction ពិនិត្យ stack trace នៃ leak detection និងបង្កើនល្បឿនសំណួរជំនួសការបង្កើន maxPoolSize ទទេ។",
    ],
    verifyLabel: ["Validate generated HikariCP YAML indentation locally", "ផ្ទៀងផ្ទាត់ទម្រង់ YAML របស់ HikariCP ដែលបានបង្កើត"],
    verifyCommand: "python3 -c \"import yaml, sys; yaml.safe_load(open('pool-hikaricp.txt')); print('YAML valid')\"",
  },

  "pgbouncer-configuration-generator": {
    nameKh: "ឧបករណ៍បង្កើតការកំណត់ PgBouncer",
    overview: [
      "Generate a hardened pgbouncer.ini file configuring database routing, SCRAM-SHA-256 authentication, TLS verification, and transaction-level pooling limits.",
      "បង្កើតឯកសារ pgbouncer.ini ដែលមានសុវត្ថិភាពខ្ពស់ រួមមានការបញ្ជូនមូលដ្ឋានទិន្នន័យ ការផ្ទៀងផ្ទាត់ SCRAM-SHA-256, TLS និងដែនកំណត់ transaction pooling។",
    ],
    purpose: [
      "Multiplex hundreds of bursty client connections onto a lean set of PostgreSQL backend processes without exhausting server RAM.",
      "បង្រួមការភ្ជាប់អតិថិជនរាប់រយទៅជាការភ្ជាប់ PostgreSQL backend ចំនួនតិច ដើម្បីការពារការអស់អង្គចងចាំម៉ាស៊ីនមេ។",
    ],
    whenToUse: [
      "Deploy this config when scaling microservices, Lambda/serverless functions, or multi-pod Kubernetes workloads against PostgreSQL.",
      "ប្រើការកំណត់នេះពេលពង្រីក microservices, មុខងារ serverless ឬ Kubernetes pod ច្រើនដែលភ្ជាប់ទៅ PostgreSQL។",
    ],
    step: [
      "Fill databaseName, dbHost, dbPort, poolMode (transaction recommended), maxClientConn, and defaultPoolSize, then save the output as pgbouncer.ini.",
      "បំពេញ databaseName, dbHost, dbPort, poolMode (ណែនាំ transaction), maxClientConn និង defaultPoolSize រួចរក្សាទុកជា pgbouncer.ini។",
    ],
    useCase: [
      "Front a 4-vCPU PostgreSQL primary with PgBouncer allowing 500 app client sockets multiplexed over 25 reusable server connections.",
      "ដាក់ PgBouncer ពីមុខ PostgreSQL 4-vCPU ដើម្បីទទួល 500 ការភ្ជាប់កម្មវិធីលើការភ្ជាប់ម៉ាស៊ីនមេចំនួន 25។",
    ],
    bestPractice: [
      "Audit prepared statements, session-level SET commands, and LISTEN/NOTIFY usage before switching applications from session to transaction pool_mode.",
      "ត្រួតពិនិត្យ prepared statement, ពាក្យបញ្ជា SET និង LISTEN/NOTIFY មុនប្ដូរកម្មវិធីពី session ទៅ transaction pool_mode។",
    ],
    security: [
      "Use scram-sha-256 with auth_query or locked-down userlist.txt (chmod 0600) and keep both client_tls_sslmode and server_tls_sslmode enforced.",
      "ប្រើ scram-sha-256 ជាមួយ userlist.txt (chmod 0600) ហើយរក្សាការបើកទាំង client_tls_sslmode និង server_tls_sslmode។",
    ],
    related: "database-connection-monitoring-query-generator",
    errorProblem: [
      "Prepared statement already exists errors appear after enabling PgBouncer",
      "កំហុស prepared statement already exists កើតឡើងក្រោយបើកប្រើ PgBouncer",
    ],
    errorCause: [
      "Client drivers cached named server-side prepared statements across pooled backend connections in transaction mode without PgBouncer protocol support.",
      "Driver កម្មវិធីបានរក្សាឈ្មោះ prepared statement ឆ្លងកាត់ការភ្ជាប់ backend ក្នុង transaction mode។",
    ],
    errorFix: [
      "Upgrade to PgBouncer 1.21+ with max_prepared_statements configured, or disable driver-side named prepared statements for transaction pooling.",
      "ដំឡើងទៅ PgBouncer 1.21+ ហើយកំណត់ max_prepared_statements ឬបិទ named prepared statements ក្នុង driver កម្មវិធី។",
    ],
    verifyLabel: ["Inspect live PgBouncer pools via the admin console", "ពិនិត្យស្ថានភាព pool ផ្ទាល់តាម PgBouncer admin console"],
    verifyCommand: 'psql -h 127.0.0.1 -p 6432 -U pgbouncer_admin pgbouncer -c "SHOW POOLS;"',
  },

  "postgresql-replication-configuration-generator": {
    nameKh: "ឧបករណ៍បង្កើតការកំណត់ PostgreSQL Replication",
    overview: [
      "Assemble a synchronized PostgreSQL streaming replication package covering postgresql.conf WAL settings, pg_hba.conf hostssl rules, slot SQL, and pg_basebackup bootstrap.",
      "បង្កើតឈុតការកំណត់ PostgreSQL streaming replication ពេញលេញ រួមមាន postgresql.conf, pg_hba.conf hostssl, SQL បង្កើត slot និង pg_basebackup។",
    ],
    purpose: [
      "Stand up reliable physical read replicas and warm standbys without omitting critical pieces like replication slots, WAL retention, or TLS auth rules.",
      "រៀបចំ read replica និង warm standby ឱ្យរឹងមាំ ដោយមិនភ្លេចផ្នែកសំខាន់ដូចជា replication slot, WAL retention ឬច្បាប់ TLS។",
    ],
    whenToUse: [
      "Use this blueprint when adding a disaster-recovery standby, offloading heavy analytics queries to a replica, or preparing zero-downtime upgrades.",
      "ប្រើគំរូនេះពេលបន្ថែមម៉ាស៊ីន standby សម្រាប់ស្ដារគ្រោះអាសន្ន បំបែកសំណួរវិភាគទៅ replica ឬត្រៀមដំឡើងកំណែគ្មានការរំខាន។",
    ],
    step: [
      "Enter replicationUser, slotName, and standbySubnet, toggle synchronousCommit if zero-RPO durability is required, and apply each section of pg-replication.conf.",
      "បញ្ចូល replicationUser, slotName និង standbySubnet បើក synchronousCommit ប្រសិនបើត្រូវការ zero-RPO រួចអនុវត្តផ្នែកនីមួយៗនៃ pg-replication.conf។",
    ],
    useCase: [
      "Provision a cross-AZ PostgreSQL standby on subnet 10.0.2.0/24 using physical slot replica_slot_1 and encrypted pg_basebackup streaming.",
      "បង្កើតម៉ាស៊ីន standby ឆ្លង AZ លើបណ្ដាញ 10.0.2.0/24 ដោយប្រើ physical slot replica_slot_1 និង pg_basebackup ដែលអ៊ិនគ្រីប។",
    ],
    bestPractice: [
      "Set max_slot_wal_keep_size alongside replication slots so a permanently dead standby cannot fill the primary disk with retained WAL.",
      "កំណត់ max_slot_wal_keep_size ភ្ជាប់ជាមួយ replication slot ដើម្បីកុំឱ្យ standby ដែលដាច់រយៈពេលយូរធ្វើឱ្យពេញថាស primary។",
    ],
    security: [
      "Confine the replication role to REPLICATION LOGIN only (never SUPERUSER), restrict access to standbySubnet CIDR, and mandate hostssl with scram-sha-256.",
      "ផ្ដល់សិទ្ធិតែ REPLICATION LOGIN ប៉ុណ្ណោះ (មិនមែន SUPERUSER) កម្រិតតែ standbySubnet CIDR និងបង្ខំប្រើ hostssl ជាមួយ scram-sha-256។",
    ],
    related: "database-replication-monitoring-query-generator",
    errorProblem: [
      "pg_basebackup fails with no pg_hba.conf entry for replication connection",
      "ពាក្យបញ្ជា pg_basebackup បរាជ័យដោយសារគ្មានច្បាប់ pg_hba.conf សម្រាប់ការភ្ជាប់ replication",
    ],
    errorCause: [
      "The hostssl replication rule was omitted, placed below a catch-all reject line, or PostgreSQL was not reloaded after editing pg_hba.conf.",
      "ច្បាប់ hostssl replication មិនបានបន្ថែម ត្រូវបានដាក់ក្រោមបន្ទាត់ reject ឬមិនទាន់ reload PostgreSQL ក្រោយកែ pg_hba.conf។",
    ],
    errorFix: [
      "Insert the hostssl replication entry above reject rules, run SELECT pg_reload_conf();, and confirm TLS is enabled on the primary.",
      "ដាក់បន្ទាត់ hostssl replication ពីលើច្បាប់ reject ដំណើរការ SELECT pg_reload_conf(); ហើយពិនិត្យថា TLS ត្រូវបានបើកលើ primary។",
    ],
    verifyLabel: ["Check physical replication slots and active WAL senders", "ពិនិត្យ physical replication slot និង WAL sender ដែលសកម្ម"],
    verifyCommand: 'psql -d postgres -c "SELECT slot_name, active, restart_lsn FROM pg_replication_slots;"',
  },

  "postgresql-hba-configuration-generator": {
    nameKh: "ឧបករណ៍បង្កើតការកំណត់ PostgreSQL pg_hba.conf",
    overview: [
      "Generate least-privilege PostgreSQL pg_hba.conf access rules pairing peer local admin access, CIDR-scoped hostssl entries, and explicit hostnossl rejections.",
      "បង្កើតច្បាប់សិទ្ធិភ្ជាប់ PostgreSQL pg_hba.conf កម្រិតតិចបំផុត ដោយផ្សំការភ្ជាប់ peer ក្នុងម៉ាស៊ីន, hostssl តាម CIDR និងការបដិសេធ hostnossl។",
    ],
    purpose: [
      "Prevent overly permissive trust or 0.0.0.0/0 md5 entries by generating clean, top-down evaluated authentication rules for each service role.",
      "ការពារកុំឱ្យមានច្បាប់ trust ឬ 0.0.0.0/0 md5 ដែលធូររលុង ដោយបង្កើតច្បាប់ផ្ទៀងផ្ទាត់ស្អាតតាមលំដាប់ពីលើចុះក្រោម។",
    ],
    whenToUse: [
      "Use this tool when onboarding a new application subnet, enforcing mutual TLS cert authentication, or hardening legacy pg_hba.conf files.",
      "ប្រើឧបករណ៍នេះពេលបន្ថែម subnet កម្មវិធីថ្មី បង្ខំការផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រ mTLS ឬពង្រឹងសុវត្ថិភាព pg_hba.conf ចាស់។",
    ],
    step: [
      "Specify database, username, and clientCidr, keep requireSsl checked, pick authMethod (scram-sha-256, cert, or reject), and review pg_hba.conf.",
      "កំណត់ database, username និង clientCidr រក្សា requireSsl បើក ជ្រើស authMethod (scram-sha-256, cert ឬ reject) រួចពិនិត្យ pg_hba.conf។",
    ],
    useCase: [
      "Allow app_service to connect to app_db exclusively from VPC CIDR 10.0.0.0/16 over TLS while explicitly rejecting every unencrypted TCP client.",
      "អនុញ្ញាត app_service ភ្ជាប់ app_db តែពី VPC CIDR 10.0.0.0/16 តាម TLS ខណៈបដិសេធរាល់ការភ្ជាប់ TCP ដែលមិនអ៊ិនគ្រីប។",
    ],
    bestPractice: [
      "Order the most specific host/user rules first because PostgreSQL stops evaluating pg_hba.conf on the very first matching line.",
      "ដាក់ច្បាប់ជាក់លាក់បំផុតនៅខាងលើគេ ព្រោះ PostgreSQL ឈប់អាន pg_hba.conf ភ្លាមៗនៅពេលរកឃើញបន្ទាត់ដំបូងដែលត្រូវគ្នា។",
    ],
    security: [
      "Never use trust or password (cleartext) methods over network interfaces, and reload pg_hba.conf while keeping an active admin session open to test.",
      "កុំប្រើ trust ឬ password លើបណ្ដាញ ហើយត្រូវរក្សាសម័យ admin បើកទុកពេល reload pg_hba.conf ដើម្បីអាចកែវិញបើខុស។",
    ],
    related: "postgresql-configuration-analyzer",
    errorProblem: [
      "Reloading pg_hba.conf fails silently and old rules remain active",
      "ការ reload ឯកសារ pg_hba.conf បរាជ័យស្ងាត់ៗ ហើយច្បាប់ចាស់នៅតែមានប្រសិទ្ធភាព",
    ],
    errorCause: [
      "A syntax typo, invalid CIDR mask, or unsupported authentication method caused PostgreSQL to reject the updated file during reload.",
      "មានកំហុសវាក្យសម្ពន្ធ CIDR mask មិនត្រឹមត្រូវ ឬឈ្មោះវិធីផ្ទៀងផ្ទាត់ខុស ធ្វើឱ្យ PostgreSQL បដិសេធឯកសារថ្មីពេល reload។",
    ],
    errorFix: [
      "Query pg_hba_file_rules after pg_reload_conf() and inspect the error column to locate the exact line number that failed parsing.",
      "សួរតារាង pg_hba_file_rules ក្រោយ pg_reload_conf() ហើយពិនិត្យជួរឈរ error ដើម្បីរកលេខបន្ទាត់ដែលខុសច្បាស់លាស់។",
    ],
    verifyLabel: ["Validate parsed pg_hba.conf rules and check for syntax errors", "ផ្ទៀងផ្ទាត់ច្បាប់ pg_hba.conf និងពិនិត្យកំហុសវាក្យសម្ពន្ធ"],
    verifyCommand: 'psql -d postgres -c "SELECT line_number, type, database, user_name, auth_method, error FROM pg_hba_file_rules;"',
  },

  "postgresql-configuration-analyzer": {
    nameKh: "ឧបករណ៍វិភាគការកំណត់ PostgreSQL",
    overview: [
      "Statically parse postgresql.conf snippets to flag critical durability, encryption, autovacuum, and connection-ceiling hazards offline.",
      "វិភាគឯកសារ postgresql.conf ដោយស្ងៀមស្ងាត់ដើម្បីរកហានិភ័យធ្ងន់ធ្ងរផ្នែក durability, ការអ៊ិនគ្រីប, autovacuum និងដែនកំណត់ការភ្ជាប់។",
    ],
    purpose: [
      "Catch dangerous settings like fsync = off, ssl = off, password_encryption = md5, autovacuum = off, or excessive max_connections before deployment.",
      "ចាប់ការកំណត់គ្រោះថ្នាក់ដូចជា fsync = off, ssl = off, password_encryption = md5, autovacuum = off ឬ max_connections ខ្ពស់ពេកមុនដាក់ប្រើ។",
    ],
    whenToUse: [
      "Run this analyzer during pull-request reviews of Terraform/Ansible templates, post-incident audits, or inherited cluster takeovers.",
      "ប្រើឧបករណ៍វិភាគនេះពេលពិនិត្យ PR នៃគំរូ Terraform/Ansible, សវនកម្មក្រោយឧប្បត្តិហេតុ ឬពេលទទួលគ្រប់គ្រង cluster ចាស់។",
    ],
    step: [
      "Paste your postgresql.conf text into source and run the analyzer to review every severity-ranked finding and recommended parameter fix.",
      "បិទភ្ជាប់មាតិកា postgresql.conf ចូលក្នុង source រួចដំណើរការដើម្បីពិនិត្យការរកឃើញតាមកម្រិតធ្ងន់ធ្ងរ និងអនុសាសន៍កែប្រែ។",
    ],
    useCase: [
      "Audit a legacy staging postgresql.conf before copying it to production and catch md5 password hashing plus max_connections = 1000.",
      "ពិនិត្យ postgresql.conf របស់ staging ចាស់មុនចម្លងទៅ production ហើយរកឃើញការប្រើ md5 និង max_connections = 1000។",
    ],
    bestPractice: [
      "Keep all custom overrides in a version-controlled conf.d/ drop-in file and validate live effective values via pg_settings after every restart.",
      "រក្សាការកំណត់ផ្ទាល់ខ្លួនក្នុងថត conf.d/ ក្រោមប្រព័ន្ធគ្រប់គ្រងកំណែ ហើយផ្ទៀងផ្ទាត់តម្លៃជាក់ស្ដែងតាម pg_settings ក្រោយចាប់ផ្ដើមឡើងវិញ។",
    ],
    security: [
      "All config parsing runs locally in your browser; still redact private hostnames or certificate paths before sharing exported finding reports.",
      "ការវិភាគទាំងអស់ដំណើរការក្នុងកម្មវិធីរុករករបស់អ្នក; ទោះយ៉ាងណា គួរលាក់ឈ្មោះម៉ាស៊ីនឯកជនមុនចែករំលែករបាយការណ៍លទ្ធផល។",
    ],
    related: "mysql-configuration-analyzer",
    errorProblem: ["Analyzer reports zero parameters parsed from a valid config", "ឧបករណ៍វិភាគរាយការណ៍ថាអានបាន 0 ប៉ារ៉ាម៉ែត្រ ទោះបីឯកសារកំណត់ត្រឹមត្រូវ"],
    errorCause: [
      "Every pasted line begins with a # comment marker (default commented template) so no active key = value assignments are present.",
      "បន្ទាត់ទាំងអស់ដែលបានបិទភ្ជាប់ចាប់ផ្ដើមដោយសញ្ញា # ជាមតិយោបល់ ដូច្នេះគ្មានការកំណត់ key = value សកម្មទេ។",
    ],
    errorFix: [
      "Uncomment the active parameters you want audited or export active overrides with SHOW ALL / pg_file_settings before pasting into source.",
      "ដកសញ្ញា # ចេញពីប៉ារ៉ាម៉ែត្រសកម្មដែលចង់ពិនិត្យ ឬទាញការកំណត់សកម្មពី pg_file_settings មុនបិទភ្ជាប់ចូល source។",
    ],
    verifyLabel: ["Check live PostgreSQL durability and security parameters", "ពិនិត្យប៉ារ៉ាម៉ែត្រ durability និងសុវត្ថិភាពផ្ទាល់ក្នុង PostgreSQL"],
    verifyCommand:
      "psql -d postgres -c \"SELECT name, setting, pending_restart FROM pg_settings WHERE name IN ('ssl','fsync','autovacuum','password_encryption','max_connections');\"",
  },

  "mysql-configuration-analyzer": {
    nameKh: "ឧបករណ៍វិភាគការកំណត់ MySQL",
    overview: [
      "Inspect my.cnf / mysqld.cnf option files offline to detect exposed bind_address, enabled local_infile, relaxed InnoDB redo flushing, and non-utf8mb4 charsets.",
      "ត្រួតពិនិត្យឯកសារ my.cnf / mysqld.cnf គ្មានអ៊ីនធឺណិតដើម្បីរក bind_address បើកចំហ, local_infile, ការ flush InnoDB មិនពេញលេញ និង charset មិនមែន utf8mb4។",
    ],
    purpose: [
      "Verify MySQL and MariaDB server hardening and full Unicode (Khmer and emoji) readiness before rolling out configuration changes.",
      "ផ្ទៀងផ្ទាត់សុវត្ថិភាពម៉ាស៊ីនមេ MySQL/MariaDB និងភាពគាំទ្រ Unicode ពេញលេញ (អក្សរខ្មែរ និង emoji) មុនដាក់ប្រើការកំណត់។",
    ],
    whenToUse: [
      "Use this static checker before migrating legacy MySQL 5.7/utf8mb3 configs, hardening cloud VMs, or reviewing DBA pull requests.",
      "ប្រើឧបករណ៍ពិនិត្យនេះមុនផ្ទេរការកំណត់ MySQL 5.7/utf8mb3 ចាស់ ពង្រឹងសុវត្ថិភាព VM ឬពិនិត្យ pull request របស់ DBA។",
    ],
    step: [
      "Paste your my.cnf [mysqld] directives into source and execute the analyzer to inspect parsed parameters and actionable warnings.",
      "បិទភ្ជាប់ការកំណត់ [mysqld] ពី my.cnf ចូលក្នុង source រួចដំណើរការដើម្បីពិនិត្យប៉ារ៉ាម៉ែត្រ និងការព្រមាននីមួយៗ។",
    ],
    useCase: [
      "Catch character_set_server = utf8mb3 and innodb_flush_log_at_trx_commit = 0 in a vendor appliance config before storing Khmer customer records.",
      "រកឃើញ character_set_server = utf8mb3 និង innodb_flush_log_at_trx_commit = 0 មុនរក្សាទុកទិន្នន័យអតិថិជនជាភាសាខ្មែរ។",
    ],
    bestPractice: [
      "Set character_set_server = utf8mb4 and collation_server = utf8mb4_0900_ai_ci together with innodb_flush_log_at_trx_commit = 1 for ACID safety.",
      "កំណត់ character_set_server = utf8mb4 និង collation_server = utf8mb4_0900_ai_ci រួមជាមួយ innodb_flush_log_at_trx_commit = 1 សម្រាប់សុវត្ថិភាព ACID។",
    ],
    security: [
      "Bind MySQL to a private VPC IP rather than 0.0.0.0 and keep local_infile = 0 unless an audited ETL host explicitly requires client file loads.",
      "ភ្ជាប់ MySQL ទៅអាសយដ្ឋាន VPC ឯកជនជំនួស 0.0.0.0 ហើយរក្សា local_infile = 0 លើកលែងតែម៉ាស៊ីន ETL ដែលបានអនុញ្ញាត។",
    ],
    related: "postgresql-configuration-analyzer",
    errorProblem: [
      "MySQL ignores hyphenated or underscored directive changes on restart",
      "MySQL មិនអនុវត្តការកែប្រែប៉ារ៉ាម៉ែត្រដែលប្រើសញ្ញាដក ឬសញ្ញាគូសក្រោមពេលចាប់ផ្ដើមឡើងវិញ",
    ],
    errorCause: [
      "The directive was placed under the [client] or [mysql] section instead of [mysqld], or a later included .cnf file overrode it.",
      "ការកំណត់ត្រូវបានដាក់ក្រោមផ្នែក [client] ឬ [mysql] ជំនួស [mysqld] ឬមានឯកសារ .cnf ផ្សេងទៀតសរសេរជាន់លើ។",
    ],
    errorFix: [
      "Place server directives under [mysqld] and inspect effective precedence using mysqld --verbose --help before restarting the service.",
      "ដាក់ការកំណត់ម៉ាស៊ីនមេក្រោម [mysqld] ហើយពិនិត្យលំដាប់អាទិភាពឯកសារដោយ mysqld --verbose --help មុនចាប់ផ្ដើមសេវាកម្មឡើងវិញ។",
    ],
    verifyLabel: [
      "Verify active MySQL charset, local_infile, and flush settings",
      "ផ្ទៀងផ្ទាត់ charset, local_infile និងការ flush ផ្ទាល់ក្នុង MySQL",
    ],
    verifyCommand:
      "mysql -e \"SHOW VARIABLES WHERE Variable_name IN ('bind_address','local_infile','innodb_flush_log_at_trx_commit','character_set_server');\"",
  },

  "database-docker-compose-generator": {
    nameKh: "ឧបករណ៍បង្កើតឯកសារ Docker Compose មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Generate hardened compose.yaml definitions for PostgreSQL 17, MySQL 8.4, or MariaDB 11.4 featuring localhost-only port bindings, named volumes, .env secrets, and healthchecks.",
      "បង្កើតឯកសារ compose.yaml សម្រាប់ PostgreSQL 17, MySQL 8.4 ឬ MariaDB 11.4 ដែលភ្ជាប់តែ localhost មាន named volume, អាថ៌កំបាំង .env និង healthcheck។",
    ],
    purpose: [
      "Boot reproducible local development and CI database containers quickly without exposing database ports to LAN networks or hardcoding passwords.",
      "ចាប់ផ្ដើមកុងតឺន័រមូលដ្ឋានទិន្នន័យសម្រាប់អភិវឌ្ឍ និង CI បានលឿន ដោយមិនបើកច្រកទៅបណ្ដាញ LAN ឬសរសេរពាក្យសម្ងាត់ផ្ទាល់។",
    ],
    whenToUse: [
      "Use this builder when scaffolding a new repository, onboarding teammates to a uniform engine version, or isolating integration tests.",
      "ប្រើឧបករណ៍នេះពេលបង្កើតគម្រោងថ្មី ផ្ដល់កំណែម៉ាស៊ីនដូចគ្នាដល់ក្រុមការងារ ឬបំបែកបរិស្ថានតេស្តសមាហរណកម្ម។",
    ],
    step: [
      "Select engine (postgresql, mysql, or mariadb), set serviceName, databaseName, and hostPort, then save compose.yaml alongside a gitignored .env file.",
      "ជ្រើស engine (postgresql, mysql ឬ mariadb) កំណត់ serviceName, databaseName និង hostPort រួចរក្សាទុក compose.yaml ជាមួយឯកសារ .env ដែលដាក់ក្នុង .gitignore។",
    ],
    useCase: [
      "Spin up a local PostgreSQL 17 Alpine container on 127.0.0.1:5432 with pg_isready healthchecks so backend tests wait until the database accepts queries.",
      "ដំណើរការកុងតឺន័រ PostgreSQL 17 Alpine លើ 127.0.0.1:5432 ជាមួយ pg_isready healthcheck ដើម្បីឱ្យតេស្ត backend រង់ចាំរហូតមូលដ្ឋានទិន្នន័យរួចរាល់។",
    ],
    bestPractice: [
      "Pin explicit minor image tags and pair the database with depends_on: condition: service_healthy in application services to prevent startup races.",
      "កំណត់ image tag ជាក់លាក់ ហើយប្រើ depends_on ជាមួយ condition: service_healthy ក្នុងសេវាកម្មកម្មវិធីដើម្បីការពារការភ្ជាប់មុនពេលរួចរាល់។",
    ],
    security: [
      "Keep ports bound to 127.0.0.1 rather than 0.0.0.0, require DB_PASSWORD via ${DB_PASSWORD:?...}, and add .env to .gitignore immediately.",
      "ភ្ជាប់ port តែលើ 127.0.0.1 ជំនួស 0.0.0.0 បង្ខំឱ្យកំណត់ DB_PASSWORD តាម ${DB_PASSWORD:?...} ហើយដាក់ .env ក្នុង .gitignore ភ្លាម។",
    ],
    related: "database-connection-string-generator",
    errorProblem: [
      "Container starts but fails immediately with missing DB_PASSWORD variable",
      "កុងតឺន័រមិនអាចចាប់ផ្ដើមដោយសារខ្វះអថេរ DB_PASSWORD",
    ],
    errorCause: [
      "The required ${DB_PASSWORD:?...} guard intentionally aborts compose startup when no .env file or exported shell secret supplies a password.",
      "ការការពារ ${DB_PASSWORD:?...} បញ្ឈប់ការចាប់ផ្ដើមដោយចេតនា ពេលគ្មានឯកសារ .env ឬអថេរ shell ផ្ដល់ពាក្យសម្ងាត់។",
    ],
    errorFix: [
      "Create a local .env file defining DB_PASSWORD (and DB_ROOT_PASSWORD for MySQL/MariaDB), verify .env is gitignored, then re-run docker compose up -d.",
      "បង្កើតឯកសារ .env ក្នុងម៉ាស៊ីនដោយកំណត់ DB_PASSWORD (និង DB_ROOT_PASSWORD សម្រាប់ MySQL/MariaDB) រួចដំណើរការ docker compose up -d។",
    ],
    verifyLabel: ["Validate compose.yaml syntax and resolved interpolation", "ផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធ និងការជំនួសអថេរក្នុង compose.yaml"],
    verifyCommand: "docker compose -f compose.yaml config",
  },

  "sql-query-playground": {
    nameKh: "សួនសាកល្បងសំណួរ SQL",
    overview: [
      "Run multi-statement SQL interactively inside a fresh in-memory sql.js WASM sandbox preloaded with sample shop or HR datasets and capped row output.",
      "ដំណើរការសំណួរ SQL ច្រើនពាក្យបញ្ជាដោយផ្ទាល់ក្នុង sandbox អង្គចងចាំ sql.js WASM ថ្មីស្រឡាង ដែលមានទិន្នន័យគំរូ shop ឬ HR ស្រាប់។",
    ],
    purpose: [
      "Prototype SELECT filters, aggregations, joins, and quick DDL experiments instantly in the browser without provisioning a local server.",
      "សាកល្បង SELECT, ការគណនាសរុប, JOIN និងការបង្កើតតារាងភ្លាមៗក្នុងកម្មវិធីរុករក ដោយមិនចាំបាច់ដំឡើងម៉ាស៊ីនមេមូលដ្ឋានទិន្នន័យ។",
    ],
    whenToUse: [
      "Jump into this general playground while drafting reporting logic, reproducing edge-case NULL behavior, or teaching core SQL fundamentals.",
      "ចូលប្រើសួនសាកល្បងទូទៅនេះពេលព្រាងសំណួររបាយការណ៍ សាកល្បងករណី NULL ឬបង្រៀនមូលដ្ឋានគ្រឹះ SQL។",
    ],
    step: [
      "Write SQL statements in source, choose sampleDatabase (shop, hr, or empty) and maxRows (up to 500), then run to inspect the returned grid.",
      "សរសេរពាក្យបញ្ជា SQL ក្នុង source ជ្រើស sampleDatabase (shop, hr ឬ empty) និង maxRows (ដល់ 500) រួចដំណើរការដើម្បីមើលតារាងលទ្ធផល។",
    ],
    useCase: [
      "Test a CTE combining customers and orders on the preloaded shop dataset to verify revenue totals by customer tier before porting to production.",
      "សាកល្បង CTE ភ្ជាប់តារាង customers និង orders លើទិន្នន័យគំរូ shop ដើម្បីផ្ទៀងផ្ទាត់ចំណូលសរុបតាមកម្រិតអតិថិជន។",
    ],
    bestPractice: [
      "Include an explicit ORDER BY and LIMIT when testing ad-hoc queries so row ordering stays deterministic across repeated runs.",
      "បន្ថែម ORDER BY និង LIMIT ឱ្យច្បាស់ពេលសាកល្បងសំណួរ ដើម្បីឱ្យលំដាប់ជួរដេកមានភាពថេរគ្រប់ពេលដំណើរការ។",
    ],
    security: [
      "Every run spins up a fresh in-memory WASM sandbox with zero filesystem or network access and blocks ATTACH, PRAGMA, and load_extension escape constructs.",
      "ការដំណើរការនីមួយៗប្រើ WASM sandbox ថ្មីក្នុងអង្គចងចាំដោយគ្មានសិទ្ធិឯកសារ ឬបណ្ដាញ និងរាំងខ្ទប់ពាក្យបញ្ជា ATTACH, PRAGMA និង load_extension។",
    ],
    related: "postgresql-playground",
    errorProblem: [
      "Query returns SQLITE_EXEC_ERROR for missing table on empty mode",
      "សំណួរបង្ហាញកំហុស SQLITE_EXEC_ERROR ថាគ្មានតារាងពេលជ្រើសរបៀប empty",
    ],
    errorCause: [
      "Selecting sampleDatabase = empty starts a blank schema with no preloaded shop or HR tables, or a typo misspelled a table name.",
      "ការជ្រើស sampleDatabase = empty ចាប់ផ្ដើមមូលដ្ឋានទិន្នន័យទទេគ្មានតារាងគំរូ shop ឬ HR ឬឈ្មោះតារាងត្រូវបានវាយខុស។",
    ],
    errorFix: [
      "Switch sampleDatabase to shop or hr, or prepend your own CREATE TABLE and INSERT statements at the top of source.",
      "ប្ដូរ sampleDatabase ទៅ shop ឬ hr ឬបន្ថែមពាក្យបញ្ជា CREATE TABLE និង INSERT ផ្ទាល់ខ្លួននៅខាងដើម source។",
    ],
    verifyLabel: ["Verify the same SQLite query locally in an in-memory CLI session", "ផ្ទៀងផ្ទាត់សំណួរ SQLite ដូចគ្នាក្នុង CLI អង្គចងចាំក្នុងម៉ាស៊ីន"],
    verifyCommand: 'sqlite3 :memory: "CREATE TABLE t(id INT); INSERT INTO t VALUES (1),(2); SELECT COUNT(*) FROM t;"',
  },

  "postgresql-playground": {
    nameKh: "សួនសាកល្បង PostgreSQL",
    overview: [
      "Execute real PostgreSQL SQL inside an embedded PGlite WebAssembly instance supporting PostgreSQL types, CTEs, window functions, and JSONB operators.",
      "ដំណើរការ PostgreSQL ពិតប្រាកដក្នុង PGlite WebAssembly ដែលគាំទ្រប្រភេទទិន្នន័យ PostgreSQL, CTE, window function និងប្រមាណវិធី JSONB។",
    ],
    purpose: [
      "Test genuine PostgreSQL semantics—including NUMERIC arithmetic, DATE literals, RETURNING clauses, and array functions—directly offline in the browser.",
      "សាកល្បងលក្ខណៈ PostgreSQL ពិតៗ រួមមាន NUMERIC, DATE, RETURNING និងអនុគមន៍ array ដោយគ្មានអ៊ីនធឺណិតក្នុងកម្មវិធីរុករក។",
    ],
    whenToUse: [
      "Open this playground when validating Postgres-only SQL features like DISTINCT ON, FILTER (WHERE ...), LATERAL joins, or ON CONFLICT upserts.",
      "បើកសួនសាកល្បងនេះពេលផ្ទៀងផ្ទាត់មុខងារពិសេសរបស់ PostgreSQL ដូចជា DISTINCT ON, FILTER, LATERAL join ឬ ON CONFLICT upsert។",
    ],
    step: [
      "Enter PostgreSQL statements in source, select sampleDatabase (shop, hr, or empty) and maxRows, then execute to view real PGlite output.",
      "បញ្ចូលពាក្យបញ្ជា PostgreSQL ក្នុង source ជ្រើស sampleDatabase (shop, hr ឬ empty) និង maxRows រួចដំណើរការដើម្បីមើលលទ្ធផល PGlite។",
    ],
    useCase: [
      "Verify a DISTINCT ON (customer_id) query fetching each shopper's latest paid order on the preloaded PostgreSQL shop schema.",
      "ផ្ទៀងផ្ទាត់សំណួរ DISTINCT ON (customer_id) ដើម្បីទាញយកការបញ្ជាទិញចុងក្រោយរបស់អតិថិជនម្នាក់ៗលើទិន្នន័យគំរូ shop។",
    ],
    bestPractice: [
      "Keep scripts focused on standard SQL and schema DDL because each execution discards its ephemeral in-memory cluster as soon as results return.",
      "ផ្ដោតលើសំណួរ SQL និង DDL ដោយសារម៉ាស៊ីនអង្គចងចាំបណ្ដោះអាសន្នត្រូវបានបិទចោលភ្លាមៗបន្ទាប់ពីបង្ហាញលទ្ធផល។",
    ],
    security: [
      "Executes inside a fresh disposable PGlite WASM sandbox with no local disk or outbound network access; COPY, pg_read_file, and dblink escapes are blocked.",
      "ដំណើរការក្នុង PGlite WASM sandbox ថ្មីដែលគ្មានសិទ្ធិថាស ឬបណ្ដាញ និងរាំងខ្ទប់ពាក្យបញ្ជាគ្រោះថ្នាក់ដូចជា COPY, pg_read_file និង dblink។",
    ],
    related: "sqlite-playground",
    errorProblem: [
      "PostgreSQL rejects query with blocked sandbox construct or type cast error",
      "PostgreSQL បដិសេធសំណួរដោយសារពាក្យបញ្ជាត្រូវបានរាំងខ្ទប់ ឬការបម្លែងប្រភេទទិន្នន័យខុស",
    ],
    errorCause: [
      "The script attempted a restricted host-escape function like COPY/pg_read_file or compared incompatible types without explicit casting.",
      "ស្គ្រីបបានព្យាយាមប្រើមុខងារហាមឃាត់ដូចជា COPY/pg_read_file ឬប្រៀបធៀបប្រភេទទិន្នន័យខុសគ្នាដោយគ្មានការបម្លែង។",
    ],
    errorFix: [
      "Remove filesystem or extension escape calls and apply explicit PostgreSQL casts such as ::numeric or ::date where strict typing applies.",
      "លុបការហៅឯកសារ ឬ extension ដែលហាមឃាត់ ហើយប្រើការបម្លែងប្រភេទដូចជា ::numeric ឬ ::date ឱ្យត្រឹមត្រូវ។",
    ],
    verifyLabel: ["Run the same PostgreSQL query against a local psql instance", "ដំណើរការសំណួរ PostgreSQL ដូចគ្នាលើម៉ាស៊ីន psql ក្នុងមូលដ្ឋាន"],
    verifyCommand: "psql -d app_db -c \"SELECT current_setting('server_version') AS pg_version;\"",
  },

  "mysql-playground": {
    nameKh: "សួនសាកល្បង MySQL (របៀបឆបគ្នា)",
    overview: [
      "Validate SQL against the real MySQL grammar via node-sql-parser and execute the SQLite-compatible SQL subset in an isolated sql.js WASM sandbox—never faking MySQL.",
      "ផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធ MySQL ពិតប្រាកដតាម node-sql-parser ហើយដំណើរការផ្នែក SQL ដែលឆបគ្នាជាមួយ SQLite ក្នុង sql.js WASM sandbox ដោយមិនក្លែងបន្លំជា MySQL ឡើយ។",
    ],
    purpose: [
      "Offer instant browser-side MySQL syntax checking and safe subset query execution while transparently rejecting unsupported MySQL-only clauses instead of returning misleading output.",
      "ផ្ដល់ការពិនិត្យវាក្យសម្ពន្ធ MySQL និងដំណើរការសំណួរឆបគ្នាភ្លាមៗក្នុងកម្មវិធីរុករក ដោយបដិសេធច្បាស់ៗនូវឃ្លាពិសេសរបស់ MySQL ជំនួសឱ្យការបង្ហាញលទ្ធផលបន្លំ។",
    ],
    whenToUse: [
      "Use this tool to validate backtick-quoted MySQL SELECT, JOIN, GROUP BY, and CTE queries quickly before testing engine-specific clauses on a real MySQL 8 server.",
      "ប្រើឧបករណ៍នេះដើម្បីផ្ទៀងផ្ទាត់សំណួរ MySQL ប្រើ backtick សម្រាប់ SELECT, JOIN, GROUP BY និង CTE មុនសាកល្បងលើម៉ាស៊ីនមេ MySQL 8 ពិត។",
    ],
    step: [
      "Paste MySQL statements into source, pick sampleDatabase (shop, hr, or empty) and maxRows, and run to check MySQL syntax plus execute compatible queries.",
      "បិទភ្ជាប់ពាក្យបញ្ជា MySQL ក្នុង source ជ្រើស sampleDatabase (shop, hr ឬ empty) និង maxRows រួចដំណើរការដើម្បីពិនិត្យវាក្យសម្ពន្ធ និងរត់សំណួរឆបគ្នា។",
    ],
    useCase: [
      "Catch a broken GROUP BY alias or backtick typo in a MySQL report query immediately and inspect the resulting rows on the shop sample schema.",
      "រកឃើញកំហុស GROUP BY ឬ backtick ក្នុងសំណួររបាយការណ៍ MySQL ភ្លាមៗ ហើយពិនិត្យជួរដេកលទ្ធផលលើទិន្នន័យគំរូ shop។",
    ],
    bestPractice: [
      "Use a real local Docker MySQL 8.4 container whenever testing SHOW, DESCRIBE, AUTO_INCREMENT, ENUM, ON DUPLICATE KEY UPDATE, stored routines, or InnoDB locking.",
      "ប្រើកុងតឺន័រ Docker MySQL 8.4 ពិតប្រាកដ នៅពេលសាកល្បង SHOW, DESCRIBE, AUTO_INCREMENT, ENUM, ON DUPLICATE KEY UPDATE ឬ InnoDB locking។",
    ],
    security: [
      "Runs inside a fresh in-memory sql.js WASM sandbox with no disk or network reachability, blocking host-escape statements and clearly flagging compatibility mode.",
      "ដំណើរការក្នុង sql.js WASM sandbox ថ្មីក្នុងអង្គចងចាំដោយគ្មានថាស ឬបណ្ដាញ រាំងខ្ទប់ពាក្យបញ្ជាគ្រោះថ្នាក់ និងបង្ហាញផ្ទាំងរបៀបឆបគ្នាយ៉ាងច្បាស់។",
    ],
    related: "database-docker-compose-generator",
    errorProblem: [
      "Runner throws UNSUPPORTED_MYSQL_SUBSET on MySQL-specific DDL or commands",
      "ឧបករណ៍បង្ហាញកំហុស UNSUPPORTED_MYSQL_SUBSET លើពាក្យបញ្ជា ឬ DDL ពិសេសរបស់ MySQL",
    ],
    errorCause: [
      "The script uses MySQL-only constructs (SHOW, DESCRIBE, ENGINE=, AUTO_INCREMENT, UNSIGNED, ENUM, FULLTEXT, or ON DUPLICATE KEY UPDATE) that cannot run faithfully in sql.js WASM.",
      "ស្គ្រីបប្រើឃ្លាពិសេសរបស់ MySQL (SHOW, DESCRIBE, ENGINE=, AUTO_INCREMENT, UNSIGNED, ENUM, FULLTEXT ឬ ON DUPLICATE KEY UPDATE) ដែលមិនអាចរត់ពិតលើ sql.js WASM។",
    ],
    errorFix: [
      "Keep browser tests to standard SELECT/DML subset queries, or spin up a real MySQL container via the Docker Compose generator for engine-specific verification.",
      "ប្រើសម្រាប់សំណួរ SELECT/DML ស្តង់ដារ ឬបង្កើតកុងតឺន័រ MySQL ពិតតាមឧបករណ៍ Docker Compose ដើម្បីផ្ទៀងផ្ទាត់មុខងារពិសេសរបស់ MySQL។",
    ],
    verifyLabel: ["Verify full MySQL-specific syntax on a real MySQL server", "ផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធពិសេសរបស់ MySQL លើម៉ាស៊ីនមេ MySQL ពិត"],
    verifyCommand: 'mysql -h 127.0.0.1 -u app_user -p app_db -e "SELECT VERSION(); SHOW TABLES;"',
  },

  "sqlite-playground": {
    nameKh: "សួនសាកល្បង SQLite",
    overview: [
      "Run native SQLite 3 queries, CTEs, window functions, and schema scripts directly in an isolated in-memory sql.js WebAssembly runtime.",
      "ដំណើរការសំណួរ SQLite 3 ដើម, CTE, window function និងស្គ្រីប schema ផ្ទាល់ក្នុងអង្គចងចាំនៃ sql.js WebAssembly។",
    ],
    purpose: [
      "Verify exact SQLite type affinity, COALESCE handling, UPSERT conflict clauses, and recursive queries with zero local binary installation.",
      "ផ្ទៀងផ្ទាត់ SQLite type affinity, COALESCE, UPSERT និង recursive query យ៉ាងជាក់លាក់ ដោយមិនចាំបាច់ដំឡើងកម្មវិធីក្នុងម៉ាស៊ីន។",
    ],
    whenToUse: [
      "Choose this dedicated playground when building mobile Room/CoreData queries, Electron desktop stores, or lightweight embedded SQLite schemas.",
      "ជ្រើសសួនសាកល្បងនេះពេលសរសេរសំណួរសម្រាប់កម្មវិធីទូរសព្ទ Room/CoreData, Electron ឬមូលដ្ឋានទិន្នន័យ SQLite បង្កប់។",
    ],
    step: [
      "Write SQLite SQL in source, select sampleDatabase (shop, hr, or empty) and maxRows, then run to view columns, rows, and truncation status.",
      "សរសេរ SQLite SQL ក្នុង source ជ្រើស sampleDatabase (shop, hr ឬ empty) និង maxRows រួចដំណើរការដើម្បីពិនិត្យជួរឈរ និងលទ្ធផល។",
    ],
    useCase: [
      "Test an Android Room migration query using json_extract and window functions against custom CREATE TABLE statements in empty mode.",
      "សាកល្បងសំណួរ Android Room ដែលប្រើ json_extract និង window function ជាមួយ CREATE TABLE ផ្ទាល់ខ្លួនក្នុងរបៀប empty។",
    ],
    bestPractice: [
      "Test STRICT tables and explicit CHECK constraints when modeling SQLite schemas so dynamic type affinity never masks malformed strings in numeric columns.",
      "សាកល្បងតារាង STRICT និង CHECK constraint ពេលរចនា SQLite ដើម្បីការពារការបញ្ចូលអក្សរខុសចូលក្នុងជួរឈរលេខ។",
    ],
    security: [
      "Each execution creates a brand-new in-memory WASM database with zero filesystem or network access and denies ATTACH, PRAGMA, and load_extension calls.",
      "ការដំណើរការនីមួយៗបង្កើតមូលដ្ឋានទិន្នន័យ WASM ថ្មីក្នុងអង្គចងចាំគ្មានសិទ្ធិថាស ឬបណ្ដាញ ហើយបដិសេធ ATTACH, PRAGMA និង load_extension។",
    ],
    related: "sql-query-playground",
    errorProblem: ["PRAGMA or ATTACH statement is blocked before execution", "ពាក្យបញ្ជា PRAGMA ឬ ATTACH ត្រូវបានរាំងខ្ទប់មុនពេលដំណើរការ"],
    errorCause: [
      "The AST sandbox guard blocks PRAGMA, ATTACH DATABASE, and load_extension statements to keep the browser WASM runtime strictly isolated.",
      "ប្រព័ន្ធការពារ AST sandbox រាំងខ្ទប់ PRAGMA, ATTACH DATABASE និង load_extension ដើម្បីរក្សាការបំបែកសុវត្ថិភាពក្នុងកម្មវិធីរុករក។",
    ],
    errorFix: [
      "Remove PRAGMA or ATTACH directives when running in the browser playground, or test database-file pragmas with the local sqlite3 CLI.",
      "លុបពាក្យបញ្ជា PRAGMA ឬ ATTACH ចេញពេលរត់ក្នុងកម្មវិធីរុករក ឬសាកល្បង pragma ឯកសារដោយប្រើ sqlite3 CLI ក្នុងម៉ាស៊ីន។",
    ],
    verifyLabel: ["Execute a local SQLite script with strict mode enabled", "ដំណើរការស្គ្រីប SQLite ក្នុងម៉ាស៊ីនដោយប្រើ CLI"],
    verifyCommand: 'sqlite3 :memory: "SELECT sqlite_version() AS version;"',
  },

  "sql-query-result-viewer": {
    nameKh: "ឧបករណ៍មើលលទ្ធផលសំណួរ SQL",
    overview: [
      "Parse pasted JSON row arrays, CSV/TSV exports, or psql and MySQL ASCII pipe tables into a clean structured column and row dataset.",
      "បំប្លែងលទ្ធផលសំណួរជា JSON array, CSV/TSV ឬតារាង pipe ពី psql និង MySQL ទៅជាទិន្នន័យជួរឈរ និងជួរដេកស្អាតងាយអាន។",
    ],
    purpose: [
      "Turn messy terminal output copied from SSH sessions, CI logs, or support tickets into inspectable structured rows without opening a spreadsheet.",
      "ប្រែក្លាយលទ្ធផលស្ថានីយដែលរញ៉េរញ៉ៃពី SSH, កំណត់ត្រា CI ឬសំបុត្រជំនួយ ទៅជាតារាងមានរចនាសម្ព័ន្ធដោយមិនបាច់បើកកម្មវិធីតារាង។",
    ],
    whenToUse: [
      "Use this viewer whenever inspecting wide psql pipe dumps, auditing JSON query snapshots, or checking row counts from copied CLI logs.",
      "ប្រើឧបករណ៍នេះពេលពិនិត្យតារាង psql វែងៗ ត្រួតពិនិត្យ JSON លទ្ធផលសំណួរ ឬរាប់ជួរដេកពីកំណត់ត្រា CLI។",
    ],
    step: [
      "Paste a JSON row array, CSV, TSV, or ASCII pipe table into Query results and run. Review the rows in the result table or open the report for the row count.",
      "បិទភ្ជាប់បញ្ជីជួរដេក JSON, CSV, TSV ឬតារាង pipe ក្នុងវាលលទ្ធផលសំណួរ រួចដំណើរការ។ មើលជួរដេកក្នុងតារាងលទ្ធផល ឬបើករបាយការណ៍ដើម្បីមើលចំនួនជួរដេក។",
    ],
    useCase: [
      "Convert a 30-column psql diagnostic output pasted from an incident Slack thread into clean JSON records for quick field inspection.",
      "បម្លែងលទ្ធផល psql 30 ជួរឈរពីការជជែកដោះស្រាយបញ្ហាទៅជាទម្រង់រចនាសម្ព័ន្ធងាយពិនិត្យវាលនីមួយៗ។",
    ],
    bestPractice: [
      "Include the header line when copying psql or CSV output so column names map accurately to every cell in the parsed objects.",
      "ចម្លងរួមទាំងបន្ទាត់ក្បាលជួរឈរពី psql ឬ CSV ដើម្បីឱ្យឈ្មោះជួរឈរផ្គូផ្គងត្រឹមត្រូវនឹងតម្លៃនីមួយៗ។",
    ],
    security: [
      "Parsing happens completely offline in browser memory; still sanitize customer emails, phone numbers, and tokens before pasting production query dumps.",
      "ការបំប្លែងដំណើរការគ្មានអ៊ីនធឺណិតទាំងស្រុងក្នុងកម្មវិធីរុករក; ទោះយ៉ាងណា គួរលាក់អ៊ីមែល លេខទូរសព្ទ ឬ token មុនបិទភ្ជាប់។",
    ],
    related: "sql-query-result-comparison",
    errorProblem: [
      "Parser fails with INVALID_RESULT_SET on copied terminal output",
      "ឧបករណ៍បង្ហាញកំហុស INVALID_RESULT_SET លើលទ្ធផលដែលចម្លងពីស្ថានីយ",
    ],
    errorCause: [
      "The pasted JSON is malformed, starts with an object, or includes array entries that are not row objects.",
      "JSON ដែលបានបិទភ្ជាប់មានទម្រង់ខុស ចាប់ផ្ដើមដោយ object ឬមានធាតុក្នុងបញ្ជីដែលមិនមែនជា object ជួរដេក។",
    ],
    errorFix: [
      "Trim leading shell prompts or status lines so the first line is the table header, or wrap JSON records in a top-level [...] array.",
      "កាត់បន្ទាត់ prompt ខាងដើមចេញដើម្បីឱ្យបន្ទាត់ទីមួយជាក្បាលតារាង ឬរុំ JSON ក្នុង array [...] ឱ្យត្រឹមត្រូវ។",
    ],
    verifyLabel: ["Export a clean CSV query result from psql for inspection", "នាំចេញលទ្ធផលសំណួរជា CSV ស្អាតពី psql ដើម្បីពិនិត្យ"],
    verifyCommand: 'psql -d app_db --csv -c "SELECT id, status, total_amount FROM orders LIMIT 10;"',
  },

  "sql-query-result-comparison": {
    nameKh: "ឧបករណ៍ប្រៀបធៀបលទ្ធផលសំណួរ SQL",
    overview: [
      "Diff two query result sets (JSON, CSV, TSV, or pipe tables) to verify column alignment, row counts, and exact rows present only in the first or second output.",
      "ប្រៀបធៀបលទ្ធផលសំណួរពីរឈុត (JSON, CSV, TSV ឬតារាង pipe) ដើម្បីពិនិត្យឈ្មោះជួរឈរ ចំនួនជួរដេក និងជួរដេកដែលខុសគ្នា។",
    ],
    purpose: [
      "Prove that a refactored, optimized, or dialect-migrated SQL query produces identical output to the original baseline before shipping.",
      "បញ្ជាក់ថាសំណួរ SQL ដែលបានកែសម្រួល បង្កើនល្បឿន ឬបម្លែង dialect ផ្ដល់លទ្ធផលដូចគ្នាទាំងស្រុងនឹងសំណួរដើមមុនដាក់ប្រើ។",
    ],
    whenToUse: [
      "Use this comparator during query optimization rewrites, PostgreSQL/MySQL migration testing, or regression triage between staging and production.",
      "ប្រើឧបករណ៍ប្រៀបធៀបនេះពេលកែសំណួរឱ្យលឿន តេស្តការផ្ទេរមូលដ្ឋានទិន្នន័យ ឬស្វែងរកភាពខុសគ្នារវាង staging និង production។",
    ],
    step: [
      "Paste the baseline result set into source and the candidate result set into other, toggle ignoreRowOrder as needed, then run to inspect diffs.",
      "បិទភ្ជាប់លទ្ធផលដើមក្នុង source និងលទ្ធផលថ្មីក្នុង other កំណត់ ignoreRowOrder តាមតម្រូវការ រួចដំណើរការដើម្បីមើលភាពខុសគ្នា។",
    ],
    useCase: [
      "Confirm that replacing a correlated subquery with a LEFT JOIN returns identical paid-customer totals by checking equal = true and empty diff lists.",
      "ផ្ទៀងផ្ទាត់ថាការប្ដូរ correlated subquery ទៅជា LEFT JOIN ផ្ដល់លទ្ធផលដូចគ្នា ដោយពិនិត្យ equal = true និងគ្មានជួរខុសគ្នា។",
    ],
    bestPractice: [
      "Disable ignoreRowOrder whenever comparing paginated or ranked queries where deterministic ORDER BY tie-breakers are part of the contract.",
      "បិទ ignoreRowOrder ពេលប្រៀបធៀបសំណួរដែលមាន pagination ឬចំណាត់ថ្នាក់ ដែលលំដាប់ ORDER BY ជាផ្នែកសំខាន់នៃលទ្ធផល។",
    ],
    security: [
      "Use synthetic or masked staging outputs rather than pasting raw production financial exports into shared troubleshooting sessions.",
      "ប្រើលទ្ធផលពី staging ឬទិន្នន័យសាកល្បងជំនួសការបិទភ្ជាប់ទិន្នន័យហិរញ្ញវត្ថុ production ពិតក្នុងការពិនិត្យរួមគ្នា។",
    ],
    related: "sql-query-result-viewer",
    errorProblem: [
      "Comparison flags unequal rows even though values look visually identical",
      "ការប្រៀបធៀបបង្ហាញថាជួរដេកមិនដូចគ្នា ទោះបីមើលដោយភ្នែកឃើញដូចគ្នា",
    ],
    errorCause: [
      "One export formatted decimals as 10.00 while the other emitted 10, or column aliases differed in letter case between source and other.",
      "លទ្ធផលមួយបង្ហាញលេខទសភាគជា 10.00 ខណៈមួយទៀតជា 10 ឬឈ្មោះជួរឈរខុសអក្សរធំ-តូចរវាង source និង other។",
    ],
    errorFix: [
      "Standardize numeric formatting and column aliases (e.g., ROUND(..., 2) AS total) in both queries, and inspect columnsMatch in the report.",
      "ធ្វើឱ្យទម្រង់លេខ និងឈ្មោះជួរឈរដូចគ្នាក្នុងសំណួរទាំងពីរ ហើយពិនិត្យវាល columnsMatch ក្នុងរបាយការណ៍។",
    ],
    verifyLabel: ["Diff two sorted CSV query extracts directly on the command line", "ប្រៀបធៀបឯកសារ CSV លទ្ធផលសំណួរពីរផ្ទាល់តាម command line"],
    verifyCommand: "diff -u <(sort baseline.csv) <(sort candidate.csv)",
  },

  "sql-test-case-generator": {
    nameKh: "ឧបករណ៍បង្កើតករណីតេស្ត SQL",
    overview: [
      "Parse CREATE TABLE DDL scripts and emit transaction-wrapped SQL test skeletons covering valid row checks, NOT NULL assertions, and primary key uniqueness.",
      "អានស្គ្រីប CREATE TABLE DDL ហើយបង្កើតគ្រោងតេស្ត SQL ក្នុងប្លុក transaction សម្រាប់ពិនិត្យជួរដេកត្រឹមត្រូវ, NOT NULL និងភាពតែមួយគត់នៃ primary key។",
    ],
    purpose: [
      "Accelerate schema verification by turning raw DDL definitions into repeatable rollback-safe SQL test suites for CI pipelines.",
      "ពន្លឿនការផ្ទៀងផ្ទាត់ schema ដោយបម្លែង DDL ទៅជាឈុតតេស្ត SQL ដែលមាន ROLLBACK សុវត្ថិភាពសម្រាប់ប្រព័ន្ធ CI។",
    ],
    whenToUse: [
      "Run this generator right after authoring new migration DDL, adding strict table constraints, or setting up pgTAP/SQL unit tests.",
      "ប្រើឧបករណ៍នេះភ្លាមៗក្រោយសរសេរ DDL migration ថ្មី បន្ថែម constraint តឹងរ៉ឹង ឬរៀបចំតេស្ត pgTAP/SQL។",
    ],
    step: [
      "Paste one or more CREATE TABLE statements into source, pick your target dialect, and generate sql-tests.sql wrapped in BEGIN ... ROLLBACK.",
      "បិទភ្ជាប់ពាក្យបញ្ជា CREATE TABLE ក្នុង source ជ្រើស dialect គោលដៅ រួចបង្កើត sql-tests.sql ដែលរុំដោយ BEGIN ... ROLLBACK។",
    ],
    useCase: [
      "Scaffold constraint test cases for a new invoices and invoice_lines schema so CI verifies NOT NULL and primary-key rules on every migration PR.",
      "បង្កើតគ្រោងតេស្ត constraint សម្រាប់តារាង invoices និង invoice_lines ដើម្បីឱ្យ CI ផ្ទៀងផ្ទាត់ NOT NULL និង primary key គ្រប់ PR។",
    ],
    bestPractice: [
      "Keep every generated schema test inside an explicit BEGIN ... ROLLBACK block and expand negative assertions to verify CHECK and FOREIGN KEY rejections.",
      "រក្សាតេស្ត schema ទាំងអស់ក្នុង BEGIN ... ROLLBACK ហើយបន្ថែមតេស្តអវិជ្ជមានដើម្បីផ្ទៀងផ្ទាត់ការបដិសេធនៃ CHECK និង FOREIGN KEY។",
    ],
    security: [
      "Execute generated test scripts solely against ephemeral CI or local databases—never run exploratory constraint tests against live production.",
      "ដំណើរការស្គ្រីបតេស្តតែលើមូលដ្ឋានទិន្នន័យ CI ឬក្នុងម៉ាស៊ីនប៉ុណ្ណោះ កុំដំណើរការតេស្តសាកល្បងលើ production ផ្ទាល់។",
    ],
    related: "sql-database-seed-generator",
    errorProblem: ["Generator throws NO_DDL_TABLES when given a SQL file", "ឧបករណ៍បង្ហាញកំហុស NO_DDL_TABLES ពេលបញ្ចូលឯកសារ SQL"],
    errorCause: [
      "The pasted source contains only SELECT, INSERT, or ALTER statements without any parseable CREATE TABLE definitions.",
      "អត្ថបទ source មានតែ SELECT, INSERT ឬ ALTER ដោយគ្មានពាក្យបញ្ជា CREATE TABLE ដែលអាចអានបានទេ។",
    ],
    errorFix: [
      "Paste the complete CREATE TABLE DDL for the tables you want tested and ensure dialect matches the schema quoting syntax.",
      "បិទភ្ជាប់ CREATE TABLE DDL ពេញលេញសម្រាប់តារាងដែលចង់តេស្ត ហើយជ្រើស dialect ឱ្យត្រូវនឹងវាក្យសម្ពន្ធ schema។",
    ],
    verifyLabel: ["Run the rollback-safe SQL test script against PostgreSQL", "ដំណើរការស្គ្រីបតេស្ត SQL ដែលមាន ROLLBACK លើ PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -d app_test -f sql-tests.sql",
  },

  "sql-database-seed-generator": {
    nameKh: "ឧបករណ៍បង្កើតស្គ្រីបទិន្នន័យដំបូង Seed SQL",
    overview: [
      "Parse CREATE TABLE DDL and produce transaction-wrapped seed INSERT statements with type-appropriate sample literals and ON CONFLICT DO NOTHING idempotency where supported.",
      "អាន CREATE TABLE DDL ហើយបង្កើតពាក្យបញ្ជា INSERT ទិន្នន័យដំបូងក្នុង transaction ជាមួយតម្លៃសមស្របតាមប្រភេទ និង ON CONFLICT DO NOTHING។",
    ],
    purpose: [
      "Bootstrap empty development, preview, and CI databases with deterministic baseline rows in seconds without writing repetitive fixture SQL by hand.",
      "បញ្ចូលទិន្នន័យគំរូដំបូងទៅមូលដ្ឋានទិន្នន័យអភិវឌ្ឍ និង CI បានក្នុងប៉ុន្មានវិនាទី ដោយមិនចាំបាច់សរសេរ INSERT ដដែលៗដោយដៃ។",
    ],
    whenToUse: [
      "Use this tool when initializing a fresh local Docker database, creating review-app fixtures, or validating foreign-key insertion order.",
      "ប្រើឧបករណ៍នេះពេលចាប់ផ្ដើមមូលដ្ឋានទិន្នន័យ Docker ថ្មី បង្កើតទិន្នន័យគំរូសម្រាប់ preview app ឬផ្ទៀងផ្ទាត់លំដាប់ foreign key។",
    ],
    step: [
      "Paste your CREATE TABLE schema into source, select the target dialect, and export seed.sql ready to run inside a single BEGIN ... COMMIT transaction.",
      "បិទភ្ជាប់ schema CREATE TABLE ក្នុង source ជ្រើស dialect គោលដៅ រួចទាញយក seed.sql ដែលរួចរាល់ក្នុង BEGIN ... COMMIT។",
    ],
    useCase: [
      "Generate an idempotent PostgreSQL seed.sql for lookup tables (roles, currencies, countries) that developers can re-run safely after every git pull.",
      "បង្កើត seed.sql ដែលអាចរត់ឡើងវិញបានដោយសុវត្ថិភាពសម្រាប់តារាងយោងដូចជា roles, currencies និង countries ក្រោយ git pull។",
    ],
    bestPractice: [
      "Order parent tables before child tables in your DDL input so foreign-key references resolve cleanly, and replace placeholder emails/names with realistic fixtures.",
      "រៀបតារាងមេនៅមុខតារាងកូនក្នុង DDL ដើម្បីឱ្យ foreign key ត្រឹមត្រូវ ហើយកែតម្លៃគំរូឱ្យសមនឹងករណីតេស្តជាក់ស្ដែង។",
    ],
    security: [
      "Never place real customer data or default production admin passwords inside version-controlled seed scripts; generate local dev logins separately.",
      "កុំដាក់ទិន្នន័យអតិថិជនពិត ឬពាក្យសម្ងាត់ admin ផលិតកម្មក្នុងស្គ្រីប seed ដែលរក្សាក្នុង git ឡើយ។",
    ],
    related: "sql-test-case-generator",
    errorProblem: [
      "Seed script fails with foreign key constraint violation on execution",
      "ស្គ្រីប seed បរាជ័យដោយកំហុសបំពាន foreign key constraint ពេលដំណើរការ",
    ],
    errorCause: [
      "Child tables appeared before parent tables in the input DDL, or auto-generated numeric placeholders did not match parent primary keys.",
      "តារាងកូននៅមុខតារាងមេក្នុង DDL ដើម ឬលេខគំរូដែលបង្កើតស្វ័យប្រវត្តិមិនត្រូវគ្នានឹង primary key របស់តារាងមេ។",
    ],
    errorFix: [
      "Reorder INSERT statements in dependency order (parents first) and align foreign-key column literals to the inserted parent IDs.",
      "តម្រៀប INSERT តាមលំដាប់តារាងមេមុនតារាងកូន ហើយកែតម្លៃជួរឈរ foreign key ឱ្យត្រូវនឹង ID តារាងមេដែលបានបញ្ចូល។",
    ],
    verifyLabel: ["Apply seed.sql idempotently twice against a test SQLite file", "សាកល្បងដំណើរការ seed.sql ពីរដងលើឯកសារ SQLite តេស្ត"],
    verifyCommand: "sqlite3 test_seed.db < seed.sql && sqlite3 test_seed.db < seed.sql",
  },

  "sql-migration-validator": {
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ស្គ្រីប Migration SQL",
    overview: [
      "Dry-run DDL and DML migration scripts inside a fresh in-memory SQLite (sql.js) or PostgreSQL (PGlite) WASM instance while flagging destructive DROP/TRUNCATE and unsafe NOT NULL alters.",
      "សាកល្បងដំណើរការស្គ្រីប migration DDL/DML ក្នុងអង្គចងចាំ SQLite (sql.js) ឬ PostgreSQL (PGlite) WASM ថ្មី ព្រមទាំងព្រមាន DROP/TRUNCATE និង NOT NULL ដែលគ្រោះថ្នាក់។",
    ],
    purpose: [
      "Catch broken DDL ordering, missing columns, and non-empty table migration hazards before merging a schema change into production CI.",
      "រកឃើញកំហុសលំដាប់ DDL ការខ្វះជួរឈរ និងហានិភ័យ migration លើតារាងមានទិន្នន័យ មុនពេល merge កូដទៅ CI ផលិតកម្ម។",
    ],
    whenToUse: [
      "Run every Flyway, Liquibase, Prisma, or raw SQL migration file through this validator before opening a pull request.",
      "ផ្ទៀងផ្ទាត់រាល់ឯកសារ migration របស់ Flyway, Liquibase, Prisma ឬ SQL ធម្មតាមុនបើក pull request។",
    ],
    step: [
      "Paste the complete migration sequence into source, pick engine (sqlite or postgresql), and execute to verify valid execution and inspect safety warnings.",
      "បិទភ្ជាប់ស្គ្រីប migration ពេញលេញក្នុង source ជ្រើស engine (sqlite ឬ postgresql) រួចដំណើរការដើម្បីពិនិត្យភាពត្រឹមត្រូវ និងការព្រមានសុវត្ថិភាព។",
    ],
    useCase: [
      "Detect an ALTER TABLE orders ADD COLUMN tax_rate NUMERIC NOT NULL without a DEFAULT clause before it fails on a populated production table.",
      "រកឃើញ ALTER TABLE orders ADD COLUMN tax_rate NUMERIC NOT NULL គ្មាន DEFAULT មុនពេលវាបរាជ័យលើតារាង production។",
    ],
    bestPractice: [
      "Follow expand-and-contract migrations: add nullable columns or defaults first, backfill in batches, then apply NOT NULL constraints in a later release.",
      "អនុវត្តវិធី expand-and-contract៖ បន្ថែមជួរឈរ nullable ឬ DEFAULT ជាមុន បំពេញទិន្នន័យជាដំណាក់កាល រួចទើបដាក់ NOT NULL នៅកំណែក្រោយ។",
    ],
    security: [
      "Dry-runs execute inside a disposable in-memory WASM sandbox with no disk or network access, blocking filesystem escape calls like COPY or ATTACH.",
      "ការសាកល្បងដំណើរការក្នុង WASM sandbox អង្គចងចាំបណ្ដោះអាសន្នគ្មានថាស ឬបណ្ដាញ ដោយរាំងខ្ទប់ពាក្យបញ្ជាដូចជា COPY ឬ ATTACH។",
    ],
    related: "sql-rollback-script-generator",
    errorProblem: [
      "Migration fails validation because referenced prerequisite table does not exist",
      "ការផ្ទៀងផ្ទាត់ migration បរាជ័យដោយសារតារាងមុនដែលត្រូវយោងមិនទាន់មាន",
    ],
    errorCause: [
      "The validator runs against an empty fresh in-memory database, so incremental ALTER migrations fail unless baseline CREATE TABLE DDL precedes them.",
      "ឧបករណ៍រត់លើមូលដ្ឋានទិន្នន័យទទេថ្មី ដូច្នេះ ALTER migration បន្ថែមនឹងបរាជ័យបើគ្មាន CREATE TABLE មូលដ្ឋាននៅខាងដើម។",
    ],
    errorFix: [
      "Prepend the current baseline table DDL above your incremental migration script in source so the in-memory engine can apply the full chain.",
      "បន្ថែម CREATE TABLE DDL មូលដ្ឋាននៅខាងលើស្គ្រីប migration ថ្មីក្នុង source ដើម្បីឱ្យម៉ាស៊ីនអាចដំណើរការខ្សែសង្វាក់ពេញលេញ។",
    ],
    verifyLabel: [
      "Test a PostgreSQL migration transaction with dry-run rollback",
      "សាកល្បង migration PostgreSQL ក្នុង transaction ហើយ rollback វិញ",
    ],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -d app_staging -c "BEGIN; \\i V42__add_tax.sql; ROLLBACK;"',
  },

  "sql-rollback-script-generator": {
    nameKh: "ឧបករណ៍បង្កើតស្គ្រីប Rollback SQL",
    overview: [
      "Analyze forward migration DDL (CREATE TABLE, CREATE INDEX, CREATE VIEW, and ALTER TABLE ADD COLUMN) and generate reverse-ordered down-migration SQL drafts.",
      "វិភាគស្គ្រីប migration ទៅមុខ (CREATE TABLE, INDEX, VIEW និង ALTER TABLE ADD COLUMN) ហើយបង្កើតព្រាងស្គ្រីប rollback តាមលំដាប់បញ្ច្រាស។",
    ],
    purpose: [
      "Save incident-response time by drafting dialect-correct DROP INDEX, DROP VIEW, DROP COLUMN, and DROP TABLE statements in safe reverse dependency order.",
      "សន្សំពេលវេលាពេលដោះស្រាយបញ្ហាបន្ទាន់ ដោយព្រាង DROP INDEX, DROP VIEW, DROP COLUMN និង DROP TABLE តាមលំដាប់បញ្ច្រាសត្រឹមត្រូវ។",
    ],
    whenToUse: [
      "Generate a companion down-migration draft alongside every forward schema PR or change-advisory-board deployment ticket.",
      "បង្កើតស្គ្រីប rollback អមជាមួយរាល់ schema PR ឬឯកសារស្នើសុំដាក់ពង្រាយការផ្លាស់ប្ដូរប្រព័ន្ធ។",
    ],
    step: [
      "Paste the forward migration DDL into source, choose the target dialect, and review every statement in the generated rollback.sql draft.",
      "បិទភ្ជាប់ DDL migration ទៅមុខក្នុង source ជ្រើស dialect គោលដៅ រួចពិនិត្យពាក្យបញ្ជានីមួយៗក្នុងព្រាង rollback.sql។",
    ],
    useCase: [
      "Produce reverse rollback SQL for a release creating two lookup tables, one materialized view, and three composite indexes on PostgreSQL.",
      "បង្កើតស្គ្រីប rollback បញ្ច្រាសសម្រាប់ការដាក់ពង្រាយដែលបង្កើតតារាងយោងពីរ, materialized view មួយ និង composite index បីលើ PostgreSQL។",
    ],
    bestPractice: [
      "Test the full up -> down -> up migration cycle on staging before release, and remember that DROP TABLE or DROP COLUMN permanently discards newly written rows.",
      "សាកល្បងវដ្ដ up -> down -> up ពេញលេញលើ staging មុនដាក់ប្រើ ហើយចងចាំថា DROP TABLE/COLUMN នឹងលុបទិន្នន័យថ្មីជារៀងរហូត។",
    ],
    security: [
      "Treat generated rollback.sql as a reviewable draft only; always take a verified snapshot before running destructive DROP statements in production.",
      "ចាត់ទុក rollback.sql ជាព្រាងដែលត្រូវពិនិត្យប៉ុណ្ណោះ; ត្រូវមានការបម្រុងទុកដែលបានផ្ទៀងផ្ទាត់មុនដំណើរការ DROP ក្នុង production។",
    ],
    related: "sql-migration-validator",
    errorProblem: [
      "Generated rollback script omits custom DML updates or renamed columns",
      "ស្គ្រីប rollback ដែលបង្កើតមិនរួមបញ្ចូលការកែទិន្នន័យ DML ឬការប្ដូរឈ្មោះជួរឈរ",
    ],
    errorCause: [
      "Automated DDL reversal handles additive CREATE and ALTER ADD statements deterministically but cannot infer inverse business logic for arbitrary UPDATE/DELETE DML.",
      "ការបញ្ច្រាស DDL ស្វ័យប្រវត្តិគ្របដណ្ដប់លើ CREATE និង ALTER ADD ប៉ុន្តែមិនអាចទាយតក្កវិជ្ជាបញ្ច្រាសសម្រាប់ UPDATE/DELETE ទូទៅបានទេ។",
    ],
    errorFix: [
      "Manually author compensating data-restore steps or backup-table swaps for destructive DML and column renames before approving rollback.sql.",
      "សរសេរជំហានស្ដារទិន្នន័យបន្ថែមដោយដៃសម្រាប់ DML ឬការប្ដូរឈ្មោះជួរឈរ មុនអនុម័តប្រើ rollback.sql។",
    ],
    verifyLabel: ["Validate forward and rollback scripts sequentially in SQLite", "ផ្ទៀងផ្ទាត់ស្គ្រីបទៅមុខ និង rollback ជាប់គ្នាក្នុង SQLite"],
    verifyCommand: 'sqlite3 :memory: ".read forward.sql" ".read rollback.sql" ".tables"',
  },

  "sql-transaction-simulator": {
    nameKh: "ឧបករណ៍ក្លែងធ្វើ Transaction SQL",
    overview: [
      "Simulate multi-statement SQL transactions on the preloaded in-memory shop database and compare table snapshots before, inside, and after COMMIT or ROLLBACK.",
      "ក្លែងធ្វើ transaction SQL ច្រើនពាក្យបញ្ជាលើទិន្នន័យគំរូ shop ក្នុងអង្គចងចាំ ហើយប្រៀបធៀបស្ថានភាពតារាងមុន ក្នុងពេល និងក្រោយ COMMIT ឬ ROLLBACK។",
    ],
    purpose: [
      "Visualize ACID atomicity clearly by proving how uncommitted mutations stay visible inside a transaction yet vanish completely on ROLLBACK.",
      "បង្ហាញភាពជាអាតូមិកនៃ ACID យ៉ាងច្បាស់ ដោយបង្ហាញថាការកែប្រែមុន COMMIT ត្រូវបានលុបចោលទាំងស្រុងពេល ROLLBACK។",
    ],
    whenToUse: [
      "Use this simulator when teaching transaction semantics, verifying safe UPDATE/DELETE scripts, or demonstrating rollback recovery to junior engineers.",
      "ប្រើឧបករណ៍ក្លែងធ្វើនេះពេលបង្រៀន transaction, សាកល្បង UPDATE/DELETE ដោយសុវត្ថិភាព ឬបង្ហាញការស្ដារវិញដោយ ROLLBACK។",
    ],
    step: [
      "Enter INSERT, UPDATE, or DELETE statements targeting customers in source, pick finalAction (ROLLBACK or COMMIT), and run to compare all three snapshots.",
      "បញ្ចូល INSERT, UPDATE ឬ DELETE លើតារាង customers ក្នុង source ជ្រើស finalAction (ROLLBACK ឬ COMMIT) រួចដំណើរការដើម្បីប្រៀបធៀបស្ថានភាពទាំងបី។",
    ],
    useCase: [
      "Demonstrate updating customer tiers to platinum inside a transaction, inspecting insideTransaction changes, and verifying ROLLBACK restores original rows.",
      "បង្ហាញការកែ tier អតិថិជនទៅ platinum ក្នុង transaction ពិនិត្យលទ្ធផល insideTransaction និងផ្ទៀងផ្ទាត់ថា ROLLBACK ស្ដារជួរដេកដើមវិញ។",
    ],
    bestPractice: [
      "Keep real production transactions as short as possible and pair every manual data-fix script with a dry-run ROLLBACK pass before committing.",
      "រក្សា transaction ក្នុង production ឱ្យខ្លីបំផុត ហើយសាកល្បងរាល់ស្គ្រីបកែទិន្នន័យដោយ ROLLBACK មុនសម្រេចចិត្ត COMMIT។",
    ],
    security: [
      "Runs inside a fresh ephemeral sql.js WASM memory sandbox with no filesystem or network connectivity and blocks ATTACH/PRAGMA escape statements.",
      "ដំណើរការក្នុង sql.js WASM sandbox ថ្មីក្នុងអង្គចងចាំដោយគ្មានថាស ឬបណ្ដាញ និងរាំងខ្ទប់ពាក្យបញ្ជា ATTACH និង PRAGMA។",
    ],
    related: "sql-transaction-reference",
    errorProblem: [
      "Transaction simulation aborts with TX_SIM_ERROR on constraint violation",
      "ការក្លែងធ្វើ transaction បញ្ឈប់ដោយកំហុស TX_SIM_ERROR ពេលបំពាន constraint",
    ],
    errorCause: [
      "A statement inside source violated a PRIMARY KEY, NOT NULL, or syntax rule, causing SQLite to abort the simulated transaction.",
      "ពាក្យបញ្ជាណាមួយក្នុង source បានបំពាន PRIMARY KEY, NOT NULL ឬវាក្យសម្ពន្ធ ធ្វើឱ្យ SQLite បញ្ឈប់ transaction។",
    ],
    errorFix: [
      "Check column names against customers (id, full_name, city, tier) and fix any conflicting primary keys or missing non-null columns.",
      "ពិនិត្យឈ្មោះជួរឈរលើតារាង customers (id, full_name, city, tier) ហើយកែសោស្ទួន ឬជួរឈរ NOT NULL ដែលខ្វះ។",
    ],
    verifyLabel: ["Practice explicit BEGIN and ROLLBACK behavior in psql", "អនុវត្តការប្រើ BEGIN និង ROLLBACK ផ្ទាល់ក្នុង psql"],
    verifyCommand: "psql -d app_db -c \"BEGIN; UPDATE customers SET tier = 'gold' WHERE id = 2; ROLLBACK;\"",
  },

  "sql-join-visualizer": {
    nameKh: "ឧបករណ៍បង្ហាញរូបភាព SQL JOIN",
    overview: [
      "Execute live INNER, LEFT, RIGHT, FULL OUTER, and CROSS joins between the sample customers and orders tables while counting matched versus unmatched NULL-padded rows.",
      "ដំណើរការ INNER, LEFT, RIGHT, FULL OUTER និង CROSS JOIN ផ្ទាល់រវាងតារាង customers និង orders ដោយរាប់ជួរដេកដែលផ្គូផ្គង និងជួរដែលមាន NULL។",
    ],
    purpose: [
      "Make relational join cardinality and outer-join NULL preservation concrete using real query output rather than abstract Venn diagrams alone.",
      "ធ្វើឱ្យការយល់ដឹងអំពីចំនួនជួរដេក JOIN និងការរក្សា NULL ក្នុង outer join កាន់តែច្បាស់ដោយប្រើលទ្ធផលសំណួរពិត។",
    ],
    whenToUse: [
      "Open this visualizer when verifying why an outer join drops rows, onboarding SQL beginners, or checking Cartesian growth under CROSS JOIN.",
      "បើកឧបករណ៍នេះពេលពិនិត្យមូលហេតុដែល outer join បាត់ជួរដេក បង្រៀនអ្នកចាប់ផ្ដើម SQL ឬមើលការកើនជួរដេកក្នុង CROSS JOIN។",
    ],
    step: [
      "Select joinType (INNER, LEFT, RIGHT, FULL OUTER, or CROSS) and run to inspect executedSql, matchedRows, unmatchedRows, and every joined record.",
      "ជ្រើស joinType (INNER, LEFT, RIGHT, FULL OUTER ឬ CROSS) រួចដំណើរការដើម្បីពិនិត្យ executedSql, matchedRows, unmatchedRows និងជួរដេកលទ្ធផល។",
    ],
    useCase: [
      "Contrast INNER JOIN (4 matched rows) against LEFT JOIN (5 rows including customer Piseth Heng with NULL order columns) on the shop schema.",
      "ប្រៀបធៀប INNER JOIN (4 ជួរដេកត្រូវគ្នា) ជាមួយ LEFT JOIN (5 ជួរដេករួមទាំងអតិថិជន Piseth Heng ដែលគ្មានការបញ្ជាទិញ)។",
    ],
    bestPractice: [
      "Place optional right-table predicates in the ON clause of a LEFT JOIN rather than WHERE, otherwise NULL-padded unmatched rows are filtered out.",
      "ដាក់លក្ខខណ្ឌតារាងខាងស្ដាំក្នុងឃ្លា ON នៃ LEFT JOIN ជំនួស WHERE ដើម្បីកុំឱ្យលុបជួរដេកដែលគ្មានការផ្គូផ្គងចោល។",
    ],
    security: [
      "Executes fixed read-only join demonstrations inside an isolated in-memory sql.js WASM database with zero filesystem or network exposure.",
      "ដំណើរការសំណួរ JOIN អានតែមួយមុខក្នុង sql.js WASM អង្គចងចាំដែលបំបែកដាច់ដោយឡែក គ្មានការចូលប្រើថាស ឬបណ្ដាញ។",
    ],
    related: "sql-join-reference",
    errorProblem: [
      "Production LEFT JOIN unexpectedly drops customers without orders",
      "LEFT JOIN ក្នុងកម្មវិធីបាត់អតិថិជនដែលគ្មានការបញ្ជាទិញដោយមិននឹកស្មាន",
    ],
    errorCause: [
      "Adding WHERE o.status = 'paid' after a LEFT JOIN eliminates rows where o.status is NULL, silently converting the query into an INNER JOIN.",
      "ការបន្ថែម WHERE o.status = 'paid' ក្រោយ LEFT JOIN លុបជួរដេកដែល o.status ជា NULL ធ្វើឱ្យវាក្លាយជា INNER JOIN ដោយស្ងាត់ៗ។",
    ],
    errorFix: [
      "Move the status filter into the JOIN condition (LEFT JOIN orders o ON c.id = o.customer_id AND o.status = 'paid') to retain unmatched customers.",
      "ប្ដូរលក្ខខណ្ឌ status ចូលក្នុងឃ្លា ON (LEFT JOIN orders o ON c.id = o.customer_id AND o.status = 'paid') ដើម្បីរក្សាអតិថិជនទាំងអស់។",
    ],
    verifyLabel: ["Compare INNER and LEFT JOIN counts directly in sqlite3", "ប្រៀបធៀបចំនួនជួរដេក INNER និង LEFT JOIN ផ្ទាល់ក្នុង sqlite3"],
    verifyCommand: 'sqlite3 app_db "SELECT COUNT(*) FROM customers c LEFT JOIN orders o ON c.id = o.customer_id;"',
  },

  "sql-window-function-visualizer": {
    nameKh: "ឧបករណ៍បង្ហាញរូបភាព SQL Window Function",
    overview: [
      "Run live ROW_NUMBER, RANK, DENSE_RANK, running SUM, and partitioned AVG window queries over the in-memory orders dataset to compare partition calculations side by side.",
      "ដំណើរការ ROW_NUMBER, RANK, DENSE_RANK, SUM និង AVG window function ផ្ទាល់លើតារាង orders ក្នុងអង្គចងចាំដើម្បីប្រៀបធៀបការគណនាតាម partition។",
    ],
    purpose: [
      "Clarify how OVER (PARTITION BY ... ORDER BY ...) computes per-row rankings and running totals without collapsing detail rows like GROUP BY.",
      "ពន្យល់ឱ្យច្បាស់ពីរបៀប OVER (PARTITION BY ... ORDER BY ...) គណនាចំណាត់ថ្នាក់ និងផលបូកបន្ត ដោយមិនបង្រួមជួរដេកដូច GROUP BY។",
    ],
    whenToUse: [
      "Consult this visualizer when choosing between RANK and DENSE_RANK for ties, building top-N-per-group queries, or debugging running totals.",
      "ប្រើឧបករណ៍នេះពេលជ្រើសរវាង RANK និង DENSE_RANK សម្រាប់តម្លៃស្មើគ្នា សរសេរសំណួរ top-N តាមក្រុម ឬពិនិត្យផលបូកបន្ត។",
    ],
    step: [
      "Choose windowFunction (ROW_NUMBER, RANK, DENSE_RANK, SUM, or AVG) and execute to inspect executedSql and each row's computed window_value.",
      "ជ្រើស windowFunction (ROW_NUMBER, RANK, DENSE_RANK, SUM ឬ AVG) រួចដំណើរការដើម្បីមើល executedSql និងតម្លៃ window_value តាមជួរដេក។",
    ],
    useCase: [
      "See how SUM(total_amount) OVER (PARTITION BY customer_id ORDER BY total_amount DESC) accumulates spend per customer while preserving individual order IDs.",
      "មើលរបៀប SUM(total_amount) OVER (PARTITION BY customer_id ORDER BY total_amount DESC) បូកបន្តការចំណាយតាមអតិថិជនដោយរក្សា ID ការបញ្ជាទិញ។",
    ],
    bestPractice: [
      "Specify explicit frame clauses (ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) when running aggregates with ORDER BY so ties do not behave unexpectedly under default RANGE framing.",
      "បញ្ជាក់ frame clause (ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) ពេលប្រើ aggregate ជាមួយ ORDER BY ដើម្បីគ្រប់គ្រងករណីតម្លៃស្មើគ្នា។",
    ],
    security: [
      "Runs deterministic read-only queries on bundled sample rows inside a fresh in-memory sql.js WASM sandbox with no disk or network access.",
      "ដំណើរការសំណួរអានតែមួយមុខលើទិន្នន័យគំរូក្នុង sql.js WASM sandbox ថ្មីក្នុងអង្គចងចាំ ដោយគ្មានសិទ្ធិថាស ឬបណ្ដាញ។",
    ],
    related: "sql-window-functions-reference",
    errorProblem: [
      "Query fails when trying to filter window_value inside the WHERE clause",
      "សំណួរបរាជ័យពេលព្យាយាមត្រងតម្លៃ window_value នៅក្នុងឃ្លា WHERE",
    ],
    errorCause: [
      "SQL evaluates WHERE before window functions are computed, so window expressions cannot appear directly inside WHERE predicates.",
      "SQL ដំណើរការ WHERE មុនពេលគណនា window function ដូច្នេះមិនអាចដាក់អនុគមន៍ window ផ្ទាល់ក្នុង WHERE បានទេ។",
    ],
    errorFix: [
      "Wrap the window query in a CTE or subquery and filter the computed alias in the outer WHERE clause (or use QUALIFY on engines that support it).",
      "រុំសំណួរ window ក្នុង CTE ឬ subquery ហើយត្រងឈ្មោះជួរឈរនោះក្នុង WHERE ខាងក្រៅ (ឬប្រើ QUALIFY លើម៉ាស៊ីនដែលគាំទ្រ)។",
    ],
    verifyLabel: ["Run a partitioned ROW_NUMBER query in PostgreSQL", "ដំណើរការសំណួរ ROW_NUMBER តាម partition ក្នុង PostgreSQL"],
    verifyCommand:
      'psql -d app_db -c "SELECT id, customer_id, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY total_amount DESC) AS rn FROM orders;"',
  },

  "sql-query-execution-visualizer": {
    nameKh: "ឧបករណ៍បង្ហាញលំដាប់ដំណើរការសំណួរ SQL",
    overview: [
      "Break any SQL query down into its true logical clause evaluation order (FROM/JOIN -> WHERE -> GROUP BY -> HAVING -> SELECT/WINDOW -> DISTINCT -> ORDER BY -> LIMIT) while returning live sql.js WASM results.",
      "បំបែកសំណួរ SQL តាមលំដាប់ដំណើរការតក្កវិជ្ជាពិតប្រាកដ (FROM/JOIN -> WHERE -> GROUP BY -> HAVING -> SELECT/WINDOW -> DISTINCT -> ORDER BY -> LIMIT) រួមទាំងបង្ហាញលទ្ធផលផ្ទាល់ពី sql.js WASM។",
    ],
    purpose: [
      "Eliminate the most common SQL mental-model errors—such as referencing SELECT aliases in WHERE or confusing WHERE with HAVING—by mapping clauses step by step.",
      "លុបបំបាត់កំហុសការយល់ច្រឡំញឹកញាប់ក្នុង SQL ដូចជាការហៅ alias របស់ SELECT ក្នុង WHERE ឬច្រឡំ WHERE និង HAVING។",
    ],
    whenToUse: [
      "Use this visualizer when debugging unexpected filter behavior, reviewing complex aggregate queries, or mentoring developers new to declarative SQL.",
      "ប្រើឧបករណ៍នេះពេលរកកំហុសតម្រងទិន្នន័យ ពិនិត្យសំណួរ aggregate ស្មុគស្មាញ ឬណែនាំអ្នកអភិវឌ្ឍថ្មីអំពីលំដាប់ SQL។",
    ],
    step: [
      "Paste a query into source, choose sampleDatabase (shop or hr), and run to inspect logicalExecutionOrder alongside actual returned rows.",
      "បិទភ្ជាប់សំណួរក្នុង source ជ្រើស sampleDatabase (shop ឬ hr) រួចដំណើរការដើម្បីមើល logicalExecutionOrder និងជួរដេកលទ្ធផលពិត។",
    ],
    useCase: [
      "Trace a customer spending report with JOIN, WHERE status = 'paid', GROUP BY, HAVING, ORDER BY, and LIMIT to see which phase filters rows versus groups.",
      "តាមដានសំណួររបាយការណ៍ចំណាយអតិថិជនដែលមាន JOIN, WHERE, GROUP BY, HAVING, ORDER BY និង LIMIT ដើម្បីឃើញដំណាក់កាលត្រងនីមួយៗ។",
    ],
    bestPractice: [
      "Remember logical order defines query semantics while the physical query optimizer may reorder joins or push predicates down—verify physical plans with EXPLAIN.",
      "ចងចាំថាលំដាប់តក្កវិជ្ជាកំណត់អត្ថន័យលទ្ធផល ខណៈ optimizer អាចរៀបលំដាប់ដំណើរការជាក់ស្ដែងផ្សេង; ពិនិត្យផែនការពិតដោយ EXPLAIN។",
    ],
    security: [
      "Executes inside a fresh in-memory sql.js WASM sandbox with no disk or network access, blocking ATTACH, PRAGMA, and extension-loading escapes.",
      "ដំណើរការក្នុង sql.js WASM sandbox ថ្មីក្នុងអង្គចងចាំដោយគ្មានថាស ឬបណ្ដាញ និងរាំងខ្ទប់ ATTACH, PRAGMA និងការផ្ទុក extension។",
    ],
    related: "sql-execution-plan-analyzer",
    errorProblem: [
      "Database rejects column alias defined in SELECT when used inside WHERE",
      "មូលដ្ឋានទិន្នន័យបដិសេធ alias ដែលកំណត់ក្នុង SELECT ពេលប្រើក្នុង WHERE",
    ],
    errorCause: [
      "Phase 2 (WHERE) evaluates before Phase 5 (SELECT), so aliases created during projection do not exist yet when row filtering runs.",
      "ដំណាក់កាលទី 2 (WHERE) រត់មុនដំណាក់កាលទី 5 (SELECT) ដូច្នេះ alias ដែលបង្កើតក្នុង SELECT មិនទាន់មាននៅពេលត្រងជួរដេកទេ។",
    ],
    errorFix: [
      "Repeat the underlying expression inside WHERE or compute the expression first in a CTE before filtering by the alias in the outer query.",
      "សរសេរកន្សោមដើមក្នុង WHERE ឬគណនាកន្សោមនោះក្នុង CTE ជាមុន រួចត្រងតាម alias ក្នុងសំណួរខាងក្រៅ។",
    ],
    verifyLabel: [
      "Inspect SQLite physical bytecode plan with EXPLAIN QUERY PLAN",
      "ពិនិត្យផែនការដំណើរការជាក់ស្ដែងរបស់ SQLite ដោយ EXPLAIN QUERY PLAN",
    ],
    verifyCommand:
      'sqlite3 app_db "EXPLAIN QUERY PLAN SELECT c.full_name, SUM(o.total_amount) FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.full_name;"',
  },

  "sql-practice-exercises": {
    nameKh: "លំហាត់អនុវត្ត SQL",
    overview: [
      "Solve graded hands-on SQL challenges (paid customer spend, zero-order anti-joins, and department salary averages) checked live against reference queries in sql.js WASM.",
      "ដោះស្រាយលំហាត់អនុវត្ត SQL មានការវាយតម្លៃផ្ទាល់ (ចំណាយអតិថិជន, អតិថិជនគ្មានការបញ្ជាទិញ និងប្រាក់ខែមធ្យមតាមផ្នែក) ដោយផ្ទៀងផ្ទាត់ក្នុង sql.js WASM។",
    ],
    purpose: [
      "Sharpen practical SQL fluency through immediate pass/fail feedback comparing your actual result rows against the expected solution set.",
      "បង្កើនជំនាញសរសេរ SQL ជាក់ស្ដែងតាមរយៈការផ្ដល់លទ្ធផលជាប់ ឬធ្លាក់ភ្លាមៗ ដោយប្រៀបធៀបជួរដេករបស់អ្នកនឹងចម្លើយត្រឹមត្រូវ។",
    ],
    whenToUse: [
      "Use these exercises during interview preparation, engineering bootcamp drills, or quick warmups on joins, grouping, and anti-join filters.",
      "ប្រើលំហាត់ទាំងនេះពេលត្រៀមសម្ភាសន៍ ការហ្វឹកហាត់ក្រុមវិស្វករ ឬអនុវត្ត JOIN, GROUP BY និង anti-join។",
    ],
    step: [
      "Pick a challenge in exerciseId (shop-top-customers, shop-no-orders, or hr-dept-avg), write your query in source, and run to check passed status.",
      "ជ្រើសលំហាត់ក្នុង exerciseId (shop-top-customers, shop-no-orders ឬ hr-dept-avg) សរសេរសំណួរក្នុង source រួចដំណើរការដើម្បីពិនិត្យលទ្ធផលជាប់។",
    ],
    useCase: [
      "Practice writing a LEFT JOIN ... WHERE o.id IS NULL anti-join on shop-no-orders and confirm actualRows matches expectedRows exactly.",
      "អនុវត្តសរសេរ LEFT JOIN ... WHERE o.id IS NULL លើលំហាត់ shop-no-orders ហើយផ្ទៀងផ្ទាត់ថា actualRows ដូចគ្នាទាំងស្រុងនឹង expectedRows។",
    ],
    bestPractice: [
      "Match the exact column aliases and ORDER BY direction specified in each prompt because grading compares canonical row objects in sequence.",
      "ដាក់ឈ្មោះ alias ជួរឈរ និងទិសដៅ ORDER BY ឱ្យត្រូវតាមការណែនាំលំហាត់ ព្រោះការដាក់ពិន្ទុប្រៀបធៀបជួរដេកតាមលំដាប់។",
    ],
    security: [
      "Grades your solution inside a clean, isolated in-memory sql.js WASM sandbox per attempt with no filesystem/network reach and blocked escape syntax.",
      "ដាក់ពិន្ទុចម្លើយរបស់អ្នកក្នុង sql.js WASM sandbox ថ្មីក្នុងអង្គចងចាំរាល់ពេលសាកល្បង ដោយគ្មានថាស ឬបណ្ដាញ និងរាំងខ្ទប់ពាក្យបញ្ជាហាមឃាត់។",
    ],
    related: "sql-query-playground",
    errorProblem: [
      "Exercise marks passed = false even though values appear mathematically right",
      "លំហាត់បង្ហាញ passed = false ទោះបីតម្លៃគណនាហាក់ដូចជាត្រឹមត្រូវ",
    ],
    errorCause: [
      "A column alias differed from the prompt (for example sum instead of total_spent), or the query omitted the required ORDER BY clause.",
      "ឈ្មោះ alias ជួរឈរខុសពីលំហាត់ (ដូចជា sum ជំនួស total_spent) ឬសំណួរបានភ្លេចឃ្លា ORDER BY ដែលបានកំណត់។",
    ],
    errorFix: [
      "Compare actualRows against expectedRows in the output panel, rename your projected columns to match exactly, and add the requested sort order.",
      "ប្រៀបធៀប actualRows និង expectedRows ក្នុងផ្ទាំងលទ្ធផល កែឈ្មោះជួរឈរឱ្យដូចគ្នាទាំងស្រុង ហើយបន្ថែម ORDER BY តាមការណែនាំ។",
    ],
    verifyLabel: ["Run the shop-no-orders anti-join locally in SQLite", "ដំណើរការសំណួរ anti-join នៃលំហាត់ shop-no-orders ក្នុង SQLite"],
    verifyCommand:
      'sqlite3 shop.db "SELECT c.full_name FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.id IS NULL ORDER BY c.full_name ASC;"',
  },
};
