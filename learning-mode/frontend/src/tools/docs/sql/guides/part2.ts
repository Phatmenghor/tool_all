import type { SqlGuide } from "../guide";

export const guidesPart2: Record<string, SqlGuide> = {
  "create-database-generator": {
    nameKh: "ឧបករណ៍បង្កើត CREATE DATABASE",
    overview: [
      "Build dialect-accurate CREATE DATABASE DDL scripts configured with character encoding, collation rules, and idempotent existence guards.",
      "បង្កើតស្គ្រីប DDL សម្រាប់ CREATE DATABASE ត្រឹមត្រូវតាមម៉ាស៊ីន SQL ដោយភ្ជាប់ប្រព័ន្ធអក្សរ encoding, collation និងលក្ខខណ្ឌការពារការបង្កើតស្ទួន។",
    ],
    purpose: [
      "Eliminate manual encoding mismatches when provisioning fresh application catalogs across PostgreSQL, MySQL, MariaDB, SQL Server, Oracle, and SQLite.",
      "លុបបំបាត់កំហុសកំណត់អក្សរ និង collation នៅពេលរៀបចំមូលដ្ឋានទិន្នន័យថ្មីលើ PostgreSQL, MySQL, MariaDB, SQL Server, Oracle និង SQLite។",
    ],
    whenToUse: [
      "Reach for this generator while bootstrapping a new microservice environment, CI test catalog, or tenant database from scratch.",
      "ប្រើឧបករណ៍នេះពេលចាប់ផ្ដើមបរិស្ថាន microservice ថ្មី មូលដ្ឋានទិន្នន័យសាកល្បង CI ឬមូលដ្ឋានទិន្នន័យសម្រាប់អតិថិជនថ្មី។",
    ],
    step: [
      "Pick your engine under dialect, enter the catalog identifier in databaseName, set encoding and collation, and toggle ifNotExists before running.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, បញ្ចូលឈ្មោះមូលដ្ឋានទិន្នន័យក្នុង databaseName, កំណត់ encoding និង collation ព្រមទាំងជ្រើស ifNotExists រួចដំណើរការ។",
    ],
    useCase: [
      "Provision a UTF-8 utf8mb4 MySQL catalog with unicode collation so Khmer text, emoji, and multilingual customer profiles sort reliably.",
      "បង្កើតមូលដ្ឋានទិន្នន័យ MySQL ប្រើ utf8mb4 និង unicode collation ដើម្បីរក្សាទុកអក្សរខ្មែរ emoji និងព័ត៌មានអតិថិជនពហុភាសាដោយត្រឹមត្រូវ។",
    ],
    bestPractice: [
      "Standardize on UTF8 or utf8mb4 during initial creation because retrofitting database character sets after tables populate requires costly rebuilds.",
      "កំណត់ UTF8 ឬ utf8mb4 តាំងពីពេលបង្កើតដំបូង ព្រោះការប្ដូរប្រព័ន្ធអក្សរពេលមានទិន្នន័យរួច ត្រូវការពេលវេលា និងការសាងសង់ឡើងវិញខ្ពស់។",
    ],
    security: [
      "Run catalog creation through a dedicated provisioning role rather than embedding superuser credentials in routine application migration pipelines.",
      "ដំណើរការការបង្កើតមូលដ្ឋានទិន្នន័យតាមរយៈ role គ្រប់គ្រងដាច់ដោយឡែក ជំនួសការដាក់សិទ្ធិ superuser ក្នុងកម្មវិធីធម្មតា។",
    ],
    related: "create-schema-generator",
    errorProblem: [
      "The target database server rejects the CREATE DATABASE statement because the specified locale or collation is unavailable on the host OS.",
      "ម៉ាស៊ីនមេបដិសេធពាក្យបញ្ជា CREATE DATABASE ដោយសារ locale ឬ collation ដែលបានស្នើមិនមានដំឡើងលើប្រព័ន្ធប្រតិបត្តិការ។",
    ],
    errorCause: [
      "PostgreSQL LC_COLLATE depends on operating-system locales installed in the container image, whereas MySQL expects collation names matching the character set.",
      "LC_COLLATE របស់ PostgreSQL ពឹងផ្អែកលើ locale របស់ប្រព័ន្ធ ខណៈ MySQL តម្រូវឱ្យឈ្មោះ collation ត្រូវគ្នាជាមួយ character set។",
    ],
    errorFix: [
      "List installed collations from pg_collation or SHOW COLLATION, then update the collation field to an exact supported identifier.",
      "ពិនិត្យបញ្ជី collation ដែលមានតាម pg_collation ឬ SHOW COLLATION រួចកែប្រែតម្លៃក្នុងវាល collation ឱ្យត្រឹមត្រូវ។",
    ],
    verifyLabel: ["Verify database creation and encoding in PostgreSQL", "ផ្ទៀងផ្ទាត់ការបង្កើតមូលដ្ឋានទិន្នន័យ និង encoding ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f create-database.sql && psql -c '\\l'",
  },

  "drop-database-generator": {
    nameKh: "ឧបករណ៍បង្កើត DROP DATABASE",
    overview: [
      "Produce guarded DROP DATABASE teardown scripts paired with a pre-execution safety checklist tailored to your selected SQL engine.",
      "បង្កើតស្គ្រីប DROP DATABASE ដែលមានលក្ខខណ្ឌការពារ ព្រមទាំងបញ្ជីត្រួតពិនិត្យសុវត្ថិភាពមុនអនុវត្តសម្រាប់ម៉ាស៊ីន SQL ដែលអ្នកជ្រើស។",
    ],
    purpose: [
      "Standardize irreversible catalog decommissioning with dialect-specific IF EXISTS clauses and reminder comments for snapshot backups.",
      "រៀបចំស្ដង់ដារលុបមូលដ្ឋានទិន្នន័យចាស់ដោយមានឃ្លា IF EXISTS តាមម៉ាស៊ីន និងមតិយោបល់រំលឹកអំពីការបម្រុងទុកទិន្នន័យ។",
    ],
    whenToUse: [
      "Open this tool when retiring ephemeral staging catalogs, cleaning up QA sandboxes, or decommissioning an archived tenant database.",
      "ប្រើឧបករណ៍នេះពេលត្រូវលុបមូលដ្ឋានទិន្នន័យ staging បណ្ដោះអាសន្ន សម្អាតបរិស្ថានសាកល្បង QA ឬបិទមូលដ្ឋានទិន្នន័យអតិថិជនចាស់។",
    ],
    step: [
      "Choose the target server in dialect, type the exact catalog identifier inside databaseName, and keep ifExists enabled for safer repeated cleanup runs.",
      "ជ្រើសម៉ាស៊ីនគោលដៅក្នុង dialect, បញ្ចូលឈ្មោះមូលដ្ឋានទិន្នន័យក្នុង databaseName ហើយទុក ifExists បើកសម្រាប់ការដំណើរការសម្អាតដែលមានសុវត្ថិភាព។",
    ],
    useCase: [
      "Teardown a short-lived staging_db catalog after an integration release sign-off while documenting backup verification in the change ticket.",
      "លុបមូលដ្ឋានទិន្នន័យ staging_db បន្ទាប់ពីបញ្ចប់ការផ្ទៀងផ្ទាត់កំណែកម្មវិធី ដោយកត់ត្រាការបញ្ជាក់ឯកសារបម្រុងទុកក្នុងសំណើកែប្រែ។",
    ],
    bestPractice: [
      "Confirm active connections are drained and capture a verified logical dump before running any DROP DATABASE command against shared infrastructure.",
      "ផ្ដាច់ការតភ្ជាប់ដែលកំពុងសកម្ម និងផ្ទៀងផ្ទាត់ឯកសារបម្រុងទុកជាមុនជានិច្ច មុនពេលអនុវត្តពាក្យបញ្ជា DROP DATABASE លើម៉ាស៊ីនមេរួម។",
    ],
    security: [
      "Restrict DROP DATABASE execution behind dual-approval change windows and verify current_database() plus hostname so production is never targeted.",
      "កំណត់ការអនុម័តពីរជាន់សម្រាប់ DROP DATABASE ហើយពិនិត្យឈ្មោះម៉ាស៊ីនមេ និងមូលដ្ឋានទិន្នន័យបច្ចុប្បន្ន ដើម្បីការពារការលុបច្រឡំប្រព័ន្ធផលិតកម្ម។",
    ],
    related: "sql-destructive-statement-detector",
    errorProblem: [
      "Database deletion aborts with an active-session error stating that other users or background workers are currently connected to the catalog.",
      "ការលុបមូលដ្ឋានទិន្នន័យបរាជ័យ ដោយប្រព័ន្ធរាយការណ៍ថាមានអ្នកប្រើប្រាស់ ឬសេវាកម្មផ្សេងកំពុងតភ្ជាប់នៅឡើយ។",
    ],
    errorCause: [
      "PostgreSQL and SQL Server block dropping a catalog while open client sessions hold locks on its system metadata or connection pools stay idle.",
      "PostgreSQL និង SQL Server ហាមឃាត់ការលុបមូលដ្ឋានទិន្នន័យ ខណៈពេលនៅមានការតភ្ជាប់សកម្ម ឬ connection pool មិនទាន់បិទ។",
    ],
    errorFix: [
      "Pause application pools, switch your admin session to postgres or master, terminate remaining sessions, and re-run the generated teardown script.",
      "ផ្អាក connection pool របស់កម្មវិធី ប្ដូរទៅមូលដ្ឋានទិន្នន័យ postgres ឬ master បញ្ចប់ការតភ្ជាប់ដែលនៅសេសសល់ រួចដំណើរការស្គ្រីបម្ដងទៀត។",
    ],
    verifyLabel: ["Confirm the dropped catalog no longer exists in PostgreSQL", "បញ្ជាក់ថាមូលដ្ឋានទិន្នន័យដែលបានលុបលែងមានក្នុង PostgreSQL"],
    verifyCommand: "psql -d postgres -v ON_ERROR_STOP=1 -f drop-database.sql && psql -d postgres -c '\\l'",
  },

  "create-schema-generator": {
    nameKh: "ឧបករណ៍បង្កើត CREATE SCHEMA",
    overview: [
      "Generate dialect-aware CREATE SCHEMA statements with optional role ownership and engine-specific equivalents for Oracle users and SQLite attachments.",
      "បង្កើតពាក្យបញ្ជា CREATE SCHEMA ត្រឹមត្រូវតាម dialect ដោយអាចកំណត់ម្ចាស់ role និងទម្រង់សមមូលសម្រាប់ Oracle user ឬ SQLite ATTACH។",
    ],
    purpose: [
      "Partition tables, views, and routines into logical bounded namespaces so multi-module applications avoid object-name collisions.",
      "បែងចែកតារាង view និងអនុគមន៍ជាផ្នែក namespace ច្បាស់លាស់ ដើម្បីកុំឱ្យឈ្មោះវត្ថុក្នុងម៉ូឌុលផ្សេងៗជាន់គ្នា។",
    ],
    whenToUse: [
      "Use this tool when separating billing, reporting, or analytics objects inside a shared database or setting up schema-per-tenant isolation.",
      "ប្រើឧបករណ៍នេះពេលបំបែកផ្នែក billing, reporting ឬ analytics ក្នុងមូលដ្ឋានទិន្នន័យតែមួយ ឬរៀបចំ schema ដាច់ដោយឡែកតាមអតិថិជន។",
    ],
    step: [
      "Select the database engine in dialect, provide the namespace identifier in schemaName, optionally assign owner, and set ifNotExists as needed.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, បញ្ចូលឈ្មោះ namespace ក្នុង schemaName, កំណត់ owner បើចាំបាច់ ហើយជ្រើស ifNotExists មុនបង្កើត SQL។",
    ],
    useCase: [
      "Create an isolated billing schema owned by a dedicated billing_migrator role inside a PostgreSQL cluster hosting several internal services.",
      "បង្កើត schema ឈ្មោះ billing ក្រោមកម្មសិទ្ធិរបស់ role billing_migrator ក្នុង PostgreSQL ដែលផ្ទុកសេវាកម្មផ្ទៃក្នុងច្រើន។",
    ],
    bestPractice: [
      "Keep application tables out of the default public schema and configure explicit search_path or schema-qualified table names across queries.",
      "ជៀសវាងដាក់តារាងកម្មវិធីទាំងអស់ក្នុង schema public លំនាំដើម ហើយប្រើឈ្មោះតារាងភ្ជាប់ schema ឬកំណត់ search_path ឱ្យច្បាស់។",
    ],
    security: [
      "Grant USAGE and least-privilege table permissions per schema instead of letting every service role write into shared namespaces.",
      "ផ្ដល់សិទ្ធិ USAGE និងសិទ្ធិតារាងអប្បបរមាតាម schema នីមួយៗ ជំនួសការអនុញ្ញាតឱ្យគ្រប់ role សរសេរចូល namespace រួម។",
    ],
    related: "create-table-generator",
    errorProblem: [
      "Schema creation fails with a role-not-found or insufficient-privilege error when AUTHORIZATION is included in the statement.",
      "ការបង្កើត schema បរាជ័យដោយសាររកមិនឃើញ role ឬគ្មានសិទ្ធិគ្រប់គ្រាន់នៅពេលប្រើឃ្លា AUTHORIZATION។",
    ],
    errorCause: [
      "The role named in the owner option does not yet exist on the server, or the executing login lacks CREATE privilege on the database.",
      "role ដែលបញ្ចូលក្នុងជម្រើស owner មិនទាន់ត្រូវបានបង្កើតលើម៉ាស៊ីនមេ ឬគណនីដែលដំណើរការគ្មានសិទ្ធិ CREATE លើមូលដ្ឋានទិន្នន័យ។",
    ],
    errorFix: [
      "Create the target role first using CREATE ROLE or clear the owner field if the current DBA login should own the new schema.",
      "បង្កើត role គោលដៅជាមុនដោយ CREATE ROLE ឬទុកវាល owner ឱ្យទទេ ប្រសិនបើចង់ឱ្យគណនី DBA បច្ចុប្បន្នជាម្ចាស់។",
    ],
    verifyLabel: ["Apply and inspect schemas in PostgreSQL", "អនុវត្ត និងពិនិត្យបញ្ជី schema ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f create-schema.sql && psql -c '\\dn+'",
  },

  "drop-schema-generator": {
    nameKh: "ឧបករណ៍បង្កើត DROP SCHEMA",
    overview: [
      "Emit safeguarded DROP SCHEMA DDL with optional IF EXISTS and CASCADE modifiers plus a destructive-action preflight checklist.",
      "បង្កើតពាក្យបញ្ជា DROP SCHEMA ដែលមានជម្រើស IF EXISTS និង CASCADE រួមជាមួយបញ្ជីត្រួតពិនិត្យសុវត្ថិភាពមុនលុប។",
    ],
    purpose: [
      "Retire obsolete namespaces cleanly while making cascading object removal explicit and auditable during code review.",
      "លុប namespace ដែលលែងប្រើឱ្យបានស្អាត ដោយបង្ហាញច្បាស់អំពីផលប៉ះពាល់នៃការលុបវត្ថុពាក់ព័ន្ធក្នុងដំណាក់កាលត្រួតពិនិត្យកូដ។",
    ],
    whenToUse: [
      "Invoke this generator after migrating tables out of a legacy namespace or tearing down a retired feature module schema.",
      "ប្រើឧបករណ៍នេះបន្ទាប់ពីផ្ទេរតារាងចេញពី schema ចាស់អស់ ឬនៅពេលដកចេញនូវម៉ូឌុលកម្មវិធីដែលឈប់ប្រើប្រាស់។",
    ],
    step: [
      "Set the target engine in dialect, specify the namespace in schemaName, keep ifExists checked, and enable cascade only after verifying dependent objects.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, បញ្ចូលឈ្មោះក្នុង schemaName, រក្សា ifExists ហើយបើក cascade តែបន្ទាប់ពីពិនិត្យវត្ថុពាក់ព័ន្ធរួចរាល់។",
    ],
    useCase: [
      "Decommission a deprecated billing_old namespace in PostgreSQL once downstream BI views have been repointed to the new ledger schema.",
      "លុប namespace billing_old ដែលឈប់ប្រើក្នុង PostgreSQL បន្ទាប់ពីបានប្ដូរ view របាយការណ៍ BI ទាំងអស់ទៅ schema ledger ថ្មី។",
    ],
    bestPractice: [
      "Run DROP SCHEMA without CASCADE first on staging so the engine alerts you to forgotten tables, sequences, or cross-schema foreign keys.",
      "សាកល្បងដំណើរការ DROP SCHEMA ដោយគ្មាន CASCADE លើ staging ជាមុន ដើម្បីឱ្យម៉ាស៊ីនរាយការណ៍តារាង ឬ foreign key ដែលនៅសល់។",
    ],
    security: [
      "Never execute DROP SCHEMA CASCADE blindly because it silently destroys cross-schema views, functions, and foreign-key constraints tied to that namespace.",
      "កុំអនុវត្ត DROP SCHEMA CASCADE ដោយមិនបានពិនិត្យ ព្រោះវាអាចលុប view, អនុគមន៍ និង foreign key ឆ្លង schema ដោយស្ងាត់ៗ។",
    ],
    related: "sql-dependency-analyzer",
    errorProblem: [
      "The database refuses to drop the schema because tables, types, or functions still reside inside it.",
      "មូលដ្ឋានទិន្នន័យបដិសេធមិនឱ្យលុប schema ដោយសារនៅមានតារាង ប្រភេទទិន្នន័យ ឬអនុគមន៍ស្ថិតនៅខាងក្នុង។",
    ],
    errorCause: [
      "Without CASCADE, engines enforce RESTRICT semantics and block deletion whenever at least one child object remains bound to the schema.",
      "ដោយគ្មាន CASCADE ម៉ាស៊ីន SQL អនុវត្តច្បាប់ RESTRICT ហើយបញ្ឈប់ការលុបដរាបណានៅមានវត្ថុរងណាមួយក្នុង schema។",
    ],
    errorFix: [
      "Inspect remaining objects via information_schema.tables, archive or relocate anything needed, then either drop them individually or enable cascade.",
      "ពិនិត្យវត្ថុដែលនៅសល់តាម information_schema.tables បម្រុងទុក ឬផ្លាស់ទីអ្វីដែលចាំបាច់ រួចលុបម្ដងមួយៗ ឬបើកជម្រើស cascade។",
    ],
    verifyLabel: ["Verify schema removal in PostgreSQL", "ផ្ទៀងផ្ទាត់ការលុប schema ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f drop-schema.sql && psql -c '\\dn'",
  },

  "create-table-generator": {
    nameKh: "ឧបករណ៍បង្កើត CREATE TABLE",
    overview: [
      "Compile compact line-based column specifications into idiomatic CREATE TABLE DDL with dialect-mapped types, nullability, defaults, and primary keys.",
      "បម្លែងបញ្ជីការកំណត់ជួរឈរសង្ខេបតាមបន្ទាត់ ទៅជាពាក្យបញ្ជា CREATE TABLE ត្រឹមត្រូវតាម dialect រួមទាំងប្រភេទទិន្នន័យ តម្លៃលំនាំដើម និង primary key។",
    ],
    purpose: [
      "Author clean, reproducible table definitions across seven SQL dialects without memorizing auto-increment, timestamp, or identifier-quoting syntax differences.",
      "សរសេរនិយមន័យតារាងស្អាត និងដំណើរការបានលើ SQL ទាំងប្រាំពីរ dialect ដោយមិនបាច់ចាំវាក្យសម្ពន្ធ auto-increment ឬសញ្ញាសម្រង់ផ្សេងៗ។",
    ],
    whenToUse: [
      "Ideal when designing a new domain entity, prototyping schema changes during sprint planning, or porting a table spec to another engine.",
      "សមស្របពេលរចនាតារាងថ្មី សាកល្បងគំរូ schema ក្នុងកិច្ចប្រជុំផែនការ ឬបម្លែងរចនាសម្ព័ន្ធតារាងទៅម៉ាស៊ីនផ្សេង។",
    ],
    step: [
      "Pick a target engine in dialect, fill in tableName and optional schemaName, then list one column per line inside columns using name:type:flags syntax.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, បំពេញ tableName និង schemaName (បើមាន) រួចសរសេរជួរឈរមួយក្នុងមួយបន្ទាត់ក្នុង columns តាមទម្រង់ name:type:flags។",
    ],
    useCase: [
      "Draft an orders table with a bigserial primary key, non-null customer_id, status default, decimal(12,2) monetary total, and timestamptz audit column.",
      "បង្កើតតារាង orders ដែលមាន primary key ប្រភេទ bigserial, customer_id មិនទទេ, តម្លៃលំនាំដើម status, លុយ decimal(12,2) និងកាលបរិច្ឆេទ timestamptz។",
    ],
    bestPractice: [
      "Use exact DECIMAL/NUMERIC columns for currency, explicit NOT NULL constraints on required fields, and UTC timestamp columns for audit trails.",
      "ប្រើប្រភេទ DECIMAL/NUMERIC សម្រាប់ចំនួនទឹកប្រាក់ ដាក់ NOT NULL លើជួរឈរចាំបាច់ និងប្រើកាលបរិច្ឆេទ UTC សម្រាប់តាមដានកំណត់ត្រា។",
    ],
    security: [
      "Avoid storing plaintext secrets or unmasked national IDs in generic text columns; reserve encrypted bytea/varbinary columns where sensitive data is required.",
      "ជៀសវាងរក្សាទុកពាក្យសម្ងាត់ ឬលេខអត្តសញ្ញាណប័ណ្ណជាអត្ថបទធម្មតា សូមប្រើជួរឈរដែលបានអ៊ិនគ្រីបសម្រាប់ទិន្នន័យរសើប។",
    ],
    related: "sql-schema-validator",
    errorProblem: [
      "Executing the generated CREATE TABLE fails due to a duplicate table name or an unsupported type modifier on the target server.",
      "ការដំណើរការ CREATE TABLE បរាជ័យ ដោយសារឈ្មោះតារាងមានរួចហើយ ឬមានប្រភេទទិន្នន័យមិនត្រូវគ្នាលើម៉ាស៊ីនគោលដៅ។",
    ],
    errorCause: [
      "An existing relation already occupies that name in the schema, or a typo in the columns textarea passed an unknown custom type name.",
      "មានតារាងឈ្មោះដូចគ្នារួចហើយក្នុង schema ឬមានការវាយខុសឈ្មោះប្រភេទទិន្នន័យនៅក្នុងប្រអប់ columns។",
    ],
    errorFix: [
      "Check existing tables in the target schema, verify each line in columns follows name:type:flags, and re-run against a clean migration schema.",
      "ពិនិត្យតារាងដែលមានស្រាប់ ផ្ទៀងផ្ទាត់ទម្រង់ name:type:flags ក្នុងបន្ទាត់នីមួយៗនៃ columns រួចដំណើរការម្ដងទៀត។",
    ],
    verifyLabel: ["Execute CREATE TABLE and inspect columns in PostgreSQL", "ដំណើរការ CREATE TABLE និងពិនិត្យជួរឈរក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f orders.sql && psql -c '\\d+ orders'",
  },

  "alter-table-generator": {
    nameKh: "ឧបករណ៍បង្កើត ALTER TABLE",
    overview: [
      "Craft dialect-specific ALTER TABLE statements for adding, dropping, renaming, retyping, or enforcing NOT NULL on existing table columns.",
      "បង្កើតពាក្យបញ្ជា ALTER TABLE តាម dialect សម្រាប់បន្ថែម លុប ប្ដូរឈ្មោះ ប្ដូរប្រភេទទិន្នន័យ ឬកំណត់ NOT NULL លើជួរឈរតារាងដែលមានស្រាប់។",
    ],
    purpose: [
      "Bridge subtle syntax differences—such as MySQL MODIFY, SQL Server sp_rename, and PostgreSQL ALTER COLUMN TYPE—without manual lookup.",
      "ដោះស្រាយភាពខុសគ្នានៃវាក្យសម្ពន្ធដូចជា MODIFY របស់ MySQL, sp_rename របស់ SQL Server និង ALTER COLUMN TYPE របស់ PostgreSQL ដោយស្វ័យប្រវត្តិ។",
    ],
    whenToUse: [
      "Use this builder whenever evolving a live table structure to support new product fields, widen column precision, or retire obsolete attributes.",
      "ប្រើឧបករណ៍នេះរាល់ពេលកែសម្រួលរចនាសម្ព័ន្ធតារាងដែលកំពុងប្រើ ដើម្បីបន្ថែមវាលថ្មី ពង្រីកទំហំជួរឈរ ឬដកជួរឈរចាស់ចេញ។",
    ],
    step: [
      "Select dialect, enter tableName, pick an operation in action (ADD_COLUMN, DROP_COLUMN, RENAME_COLUMN, ALTER_TYPE, or SET_NOT_NULL), then fill columnName and typeOrNewName.",
      "ជ្រើស dialect, បញ្ចូល tableName, ជ្រើសប្រតិបត្តិការក្នុង action ហើយបំពេញ columnName និង typeOrNewName តាមសកម្មភាពដែលបានជ្រើស។",
    ],
    useCase: [
      "Widen an orders.notes column to varchar(500) across both PostgreSQL and MySQL deployments during a zero-downtime schema rollout.",
      "ពង្រីកជួរឈរ orders.notes ទៅ varchar(500) ទាំងលើប្រព័ន្ធ PostgreSQL និង MySQL ក្នុងដំណើរការអាប់ដេត schema។",
    ],
    bestPractice: [
      "Backfill NULL rows before applying SET_NOT_NULL and run lock-sensitive ALTER TABLE changes with a strict lock_timeout on high-traffic tables.",
      "បំពេញតម្លៃ NULL ជាមុនសិនមុនអនុវត្ត SET_NOT_NULL ហើយកំណត់ lock_timeout ពេលកែប្រែតារាងដែលមានចរាចរណ៍ខ្ពស់។",
    ],
    security: [
      "Treat DROP_COLUMN as irreversible data loss; ensure application releases stop reading the column and retain a backup before deploying.",
      "ចាត់ទុក DROP_COLUMN ជាការលុបទិន្នន័យអចិន្ត្រៃយ៍ សូមប្រាកដថាកូដកម្មវិធីឈប់អានជួរឈរនោះ ហើយមានការបម្រុងទុកជាមុន។",
    ],
    related: "database-migration-generator",
    errorProblem: [
      "ALTER TABLE fails mid-migration with a cast error or NOT NULL violation against existing rows.",
      "ពាក្យបញ្ជា ALTER TABLE បរាជ័យកណ្ដាលទី ដោយសារមិនអាចបម្លែងប្រភេទទិន្នន័យ ឬមានជួរដេកចាស់ផ្ទុកតម្លៃ NULL។",
    ],
    errorCause: [
      "Existing column values cannot implicitly cast to the requested type in typeOrNewName, or rows still contain NULL when enforcing NOT NULL.",
      "តម្លៃចាស់ក្នុងជួរឈរមិនអាចបម្លែងស្វ័យប្រវត្តិទៅប្រភេទថ្មីក្នុង typeOrNewName ឬនៅមានតម្លៃ NULL ពេលដាក់ NOT NULL។",
    ],
    errorFix: [
      "Clean or backfill invalid rows first, add an explicit USING expression on PostgreSQL type casts, and verify on a staging clone.",
      "សម្អាត ឬបំពេញទិន្នន័យមិនត្រឹមត្រូវជាមុន បន្ថែមឃ្លា USING សម្រាប់ការបម្លែងប្រភេទលើ PostgreSQL រួចសាកល្បងលើ staging។",
    ],
    verifyLabel: ["Run ALTER TABLE inside a rollback test transaction", "សាកល្បង ALTER TABLE ក្នុងប្រតិបត្តិការ rollback លើ PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -c 'BEGIN;' -f alter-table.sql -c 'ROLLBACK;'",
  },

  "drop-table-generator": {
    nameKh: "ឧបករណ៍បង្កើត DROP TABLE",
    overview: [
      "Generate guarded DROP TABLE statements with row-count inspection headers, IF EXISTS safety clauses, and dialect-correct CASCADE handling.",
      "បង្កើតពាក្យបញ្ជា DROP TABLE ដែលមានបន្ទាត់ពិនិត្យចំនួនជួរដេក ឃ្លា IF EXISTS និងការដោះស្រាយ CASCADE ត្រឹមត្រូវតាម dialect។",
    ],
    purpose: [
      "Prevent accidental relation deletion by pairing every generated DROP TABLE statement with a verification query and explicit cascade toggle.",
      "ការពារការលុបតារាងដោយច្រឡំ តាមរយៈការភ្ជាប់សំណួររាប់ជួរដេក និងជម្រើសបើកបិទ CASCADE យ៉ាងច្បាស់លាស់។",
    ],
    whenToUse: [
      "Use when retiring temporary ETL import tables, cleaning obsolete staging tables, or authoring a down-migration teardown step.",
      "ប្រើពេលលុបតារាងនាំចូល ETL បណ្ដោះអាសន្ន សម្អាតតារាង staging ចាស់ ឬសរសេរផ្នែក rollback សម្រាប់ migration។",
    ],
    step: [
      "Pick dialect, enter the target relation in tableName, keep ifExists active to avoid missing-table errors, and only enable cascade when dependents should drop too.",
      "ជ្រើស dialect, បញ្ចូលឈ្មោះតារាងក្នុង tableName, រក្សា ifExists បើក ហើយបើក cascade តែពេលអ្នកពិតជាចង់លុបវត្ថុពាក់ព័ន្ធដែរ។",
    ],
    useCase: [
      "Remove a completed temp_imports landing table after confirming its rows were merged into the production catalog.",
      "លុបតារាង temp_imports បន្ទាប់ពីបញ្ជាក់ថាជួរដេកទាំងអស់ត្រូវបានផ្ទេរចូលតារាងផលិតកម្មរួចរាល់។",
    ],
    bestPractice: [
      "Rename a deprecated table to a quarantine suffix for one release cycle before executing the final DROP TABLE in production.",
      "គួរប្ដូរឈ្មោះតារាងដែលលែងប្រើទុកមួយរយៈសិន មុននឹងអនុវត្តពាក្យបញ្ជា DROP TABLE ជាអចិន្ត្រៃយ៍លើប្រព័ន្ធផលិតកម្ម។",
    ],
    security: [
      "Audit foreign keys and views referencing the table before enabling cascade, because Oracle CASCADE CONSTRAINTS and PostgreSQL CASCADE alter dependents silently.",
      "ពិនិត្យ foreign key និង view ដែលយោងតារាងជាមុនសិនមុនបើក cascade ព្រោះវាអាចលុប constraint ឬ view ពាក់ព័ន្ធដោយស្វ័យប្រវត្តិ។",
    ],
    related: "sql-rollback-script-generator",
    errorProblem: [
      "DROP TABLE fails with a dependency error indicating that another table's foreign key or a view still references this relation.",
      "ការលុបតារាងបរាជ័យ ដោយប្រព័ន្ធជូនដំណឹងថាមាន foreign key របស់តារាងផ្សេង ឬ view កំពុងយោងមកតារាងនេះ។",
    ],
    errorCause: [
      "Referential integrity blocks dropping a parent table while child foreign keys or dependent views remain attached and cascade is disabled.",
      "ប្រព័ន្ធរក្សាភាពត្រឹមត្រូវនៃទិន្នន័យរារាំងការលុបតារាងមេ ខណៈជម្រើស cascade ត្រូវបានបិទ ហើយនៅមានវត្ថុពាក់ព័ន្ធ។",
    ],
    errorFix: [
      "List dependent constraints and views first, drop or update those dependents intentionally, or enable cascade only after team sign-off.",
      "រាយបញ្ជី constraint និង view ដែលពាក់ព័ន្ធជាមុន កែសម្រួល ឬលុបវាដោយចេតនា ឬបើក cascade ក្រោយមានការឯកភាពពីក្រុម។",
    ],
    verifyLabel: ["Test DROP TABLE cleanly inside a SQLite file", "សាកល្បង DROP TABLE ក្នុងមូលដ្ឋានទិន្នន័យ SQLite"],
    verifyCommand: "sqlite3 /tmp/verify.db 'CREATE TABLE temp_imports(id INT);' && sqlite3 /tmp/verify.db < drop-table.sql",
  },

  "truncate-table-generator": {
    nameKh: "ឧបករណ៍បង្កើត TRUNCATE TABLE",
    overview: [
      "Build high-speed TRUNCATE TABLE scripts with identity sequence resets, optional CASCADE propagation, and SQLite DELETE equivalents.",
      "បង្កើតស្គ្រីប TRUNCATE TABLE ល្បឿនលឿន ដែលអាចកំណត់លេខ identity ឡើងវិញ បន្ថែម CASCADE និងបម្លែងជា DELETE សម្រាប់ SQLite។",
    ],
    purpose: [
      "Empty staging or test tables rapidly without per-row DELETE overhead while preserving table structure, indexes, and grants.",
      "សម្អាតទិន្នន័យក្នុងតារាង staging ឬតារាងសាកល្បងយ៉ាងរហ័ស ដោយរក្សាទុករចនាសម្ព័ន្ធតារាង សន្ទស្សន៍ និងសិទ្ធិប្រើប្រាស់ដដែល។",
    ],
    whenToUse: [
      "Reach for TRUNCATE when resetting ETL staging tables between batch runs or wiping integration test fixtures before seeding.",
      "ប្រើ TRUNCATE នៅពេលសម្អាតតារាង staging ចន្លោះវដ្ដ ETL ឬលុបទិន្នន័យសាកល្បងចោលមុនបញ្ចូលទិន្នន័យថ្មី។",
    ],
    step: [
      "Select the engine under dialect, enter the relation in tableName, toggle restartIdentity to reset auto-increment counters, and check cascade if child tables must also clear.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, បំពេញ tableName, បើក restartIdentity ដើម្បីកំណត់លេខរាប់ឡើងវិញ និងជ្រើស cascade បើត្រូវសម្អាតតារាងកូនផង។",
    ],
    useCase: [
      "Wipe staging_events and reset its PostgreSQL identity sequence to 1 at the start of every nightly warehouse ingestion job.",
      "សម្អាតតារាង staging_events និងកំណត់លេខ identity ក្នុង PostgreSQL ត្រឡប់ទៅ 1 ឡើងវិញ រាល់ពេលចាប់ផ្ដើមការងារនាំចូលទិន្នន័យប្រចាំយប់។",
    ],
    bestPractice: [
      "Remember that TRUNCATE is non-transactional in MySQL and Oracle—it commits implicitly and cannot be rolled back once started.",
      "ត្រូវចងចាំថា TRUNCATE ក្នុង MySQL និង Oracle ធ្វើ commit ដោយស្វ័យប្រវត្តិ និងមិនអាច ROLLBACK វិញបានទេ។",
    ],
    security: [
      "Guard TRUNCATE scripts with strict environment checks and avoid granting TRUNCATE privileges to read-write web application roles.",
      "ការពារស្គ្រីប TRUNCATE ដោយការពិនិត្យបរិស្ថានតឹងរ៉ឹង និងកុំផ្ដល់សិទ្ធិ TRUNCATE ដល់ role របស់កម្មវិធីគេហទំព័រធម្មតា។",
    ],
    related: "bulk-delete-generator",
    errorProblem: [
      "TRUNCATE TABLE fails because a foreign key constraint from another table references the target relation.",
      "ពាក្យបញ្ជា TRUNCATE TABLE បរាជ័យ ដោយសារមាន foreign key ពីតារាងផ្សេងយោងមកតារាងគោលដៅ។",
    ],
    errorCause: [
      "Engines disallow truncating a parent table referenced by foreign keys unless all referencing tables are truncated together via CASCADE.",
      "ម៉ាស៊ីន SQL មិនអនុញ្ញាតឱ្យ truncate តារាងមេដែលមាន foreign key យោងទេ លុះត្រាតែសម្អាតតារាងកូនរួមគ្នាដោយ CASCADE។",
    ],
    errorFix: [
      "Confirm child tables may also be cleared before enabling cascade, or switch to a scoped DELETE statement if only specific rows should be removed.",
      "ពិនិត្យឱ្យច្បាស់ថាតារាងកូនអាចលុបបានមុនបើក cascade ឬប្រើ DELETE មាន WHERE បើចង់លុបតែជួរដេកខ្លះ។",
    ],
    verifyLabel: ["Verify TRUNCATE clears rows inside a PostgreSQL transaction", "ផ្ទៀងផ្ទាត់ TRUNCATE ក្នុងប្រតិបត្តិការ PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -c 'BEGIN;' -f truncate-table.sql -c 'SELECT COUNT(*) FROM staging_events; ROLLBACK;'",
  },

  "rename-table-generator": {
    nameKh: "ឧបករណ៍បង្កើត RENAME TABLE",
    overview: [
      "Emit engine-native table rename syntax across PostgreSQL, Oracle, SQLite, MySQL RENAME TABLE, and SQL Server sp_rename.",
      "បង្កើតពាក្យបញ្ជាប្ដូរឈ្មោះតារាងត្រឹមត្រូវតាមម៉ាស៊ីន រួមមាន ALTER TABLE RENAME TO, RENAME TABLE របស់ MySQL និង sp_rename របស់ SQL Server។",
    ],
    purpose: [
      "Avoid dialect syntax slip-ups when rotating shadow tables, archiving legacy relations, or aligning table names with updated domain terminology.",
      "ជៀសវាងកំហុសវាក្យសម្ពន្ធពេលប្ដូរឈ្មោះតារាង shadow ផ្ទេរតារាងចាស់ទៅបណ្ណសារ ឬកែឈ្មោះតារាងឱ្យត្រូវតាមស្ដង់ដារថ្មី។",
    ],
    whenToUse: [
      "Helpful during blue-green table swaps, schema cleanups, or retiring legacy_orders into an orders_archive table.",
      "មានប្រយោជន៍ពេលប្ដូរតារាងបែប blue-green សម្អាត schema ឬប្ដូរឈ្មោះ legacy_orders ទៅជា orders_archive។",
    ],
    step: [
      "Choose your target engine in dialect, enter the existing identifier in oldName, and provide the destination identifier in newName.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, បញ្ចូលឈ្មោះតារាងបច្ចុប្បន្នក្នុង oldName ហើយបញ្ចូលឈ្មោះតារាងថ្មីក្នុង newName។",
    ],
    useCase: [
      "Archive legacy_orders to orders_archive atomically in MySQL while immediately rotating a freshly rebuilt table into place.",
      "ប្ដូរឈ្មោះ legacy_orders ទៅ orders_archive ក្នុង MySQL ដើម្បីរក្សាទុកជាបណ្ណសារ ខណៈដាក់តារាងថ្មីចូលជំនួស។",
    ],
    bestPractice: [
      "Search application queries, ORM mappings, views, triggers, and stored procedures for hardcoded references to oldName before executing the rename.",
      "ស្វែងរកឈ្មោះ oldName ក្នុងកូដកម្មវិធី ORM, view, trigger និង stored procedure ទាំងអស់ជាមុន មុននឹងអនុវត្តការប្ដូរឈ្មោះ។",
    ],
    security: [
      "Review object-level grants and Row-Level Security policies after renaming, ensuring permissions and audit rules stay bound to the renamed relation.",
      "ពិនិត្យសិទ្ធិប្រើប្រាស់ និងគោលការណ៍ Row-Level Security ឡើងវិញក្រោយប្ដូរឈ្មោះ ដើម្បីធានាថាការការពារទិន្នន័យនៅតែដំណើរការ។",
    ],
    related: "sql-table-reference-extractor",
    errorProblem: [
      "Renaming fails because a relation with newName already exists or a schema-qualified target was passed to PostgreSQL RENAME TO.",
      "ការប្ដូរឈ្មោះបរាជ័យ ដោយសារមានតារាងឈ្មោះ newName រួចហើយ ឬបានដាក់ឈ្មោះ schema ក្នុង newName សម្រាប់ PostgreSQL។",
    ],
    errorCause: [
      "PostgreSQL ALTER TABLE ... RENAME TO accepts only an unqualified table name; moving schemas requires ALTER TABLE ... SET SCHEMA instead.",
      "ALTER TABLE ... RENAME TO របស់ PostgreSQL ទទួលតែឈ្មោះតារាងសុទ្ធប៉ុណ្ណោះ ការប្ដូរ schema ត្រូវប្រើ SET SCHEMA ដាច់ដោយឡែក។",
    ],
    errorFix: [
      "Ensure newName is unused and omit any schema prefix when targeting PostgreSQL, Oracle, or SQLite.",
      "ផ្ទៀងផ្ទាត់ថាឈ្មោះ newName មិនទាន់មានអ្នកប្រើ ហើយដកបុព្វបទ schema ចេញនៅពេលប្រើ PostgreSQL, Oracle ឬ SQLite។",
    ],
    verifyLabel: ["Check renamed table metadata in MySQL", "ពិនិត្យតារាងដែលបានប្ដូរឈ្មោះក្នុង MySQL"],
    verifyCommand: "mysql -u root app_db < rename-table.sql && mysql -u root app_db -e 'SHOW TABLES;'",
  },

  "create-view-generator": {
    nameKh: "ឧបករណ៍បង្កើត CREATE VIEW",
    overview: [
      "Produce portable CREATE VIEW definitions supporting CREATE OR REPLACE, SQL Server CREATE OR ALTER, and SQLite drop-and-recreate patterns.",
      "បង្កើតពាក្យបញ្ជា CREATE VIEW ដែលអាចប្រើបានច្រើនម៉ាស៊ីន រួមទាំង CREATE OR REPLACE, CREATE OR ALTER របស់ SQL Server និងទម្រង់ SQLite។",
    ],
    purpose: [
      "Encapsulate reusable SELECT projections and business filters behind a stable virtual table interface for analysts and services.",
      "វេចខ្ចប់សំណួរ SELECT និងលក្ខខណ្ឌអាជីវកម្មដែលប្រើញឹកញាប់ ជាតារាងនិម្មិតមួយមានស្ថិរភាពសម្រាប់អ្នកវិភាគ និងសេវាកម្ម។",
    ],
    whenToUse: [
      "Choose this tool when exposing curated read models, hiding soft-deleted rows, or masking internal columns behind a clean reporting view.",
      "ប្រើឧបករណ៍នេះពេលបង្ហាញទិន្នន័យអានដែលបានសម្រិតសម្រាំង លាក់ជួរដេកដែលបានលុបទន់ ឬបិទបាំងជួរឈរផ្ទៃក្នុង។",
    ],
    step: [
      "Select the engine under dialect, enter the view identifier in viewName, write the backing query inside selectQuery, and toggle orReplace for idempotent redeploys.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, បញ្ចូលឈ្មោះក្នុង viewName, សរសេរសំណួរ SELECT ក្នុង selectQuery ហើយកំណត់ orReplace សម្រាប់ការដាក់ឱ្យដំណើរការឡើងវិញ។",
    ],
    useCase: [
      "Publish an active_customers view filtering out deactivated accounts so downstream CRM dashboards query a single canonical definition.",
      "បង្កើត view ឈ្មោះ active_customers ដែលត្រងយកតែគណនីសកម្ម ដើម្បីឱ្យផ្ទាំងរបាយការណ៍ CRM ទាំងអស់ប្រើលក្ខខណ្ឌតែមួយ។",
    ],
    bestPractice: [
      "List explicit column names in selectQuery instead of SELECT * so adding columns to underlying base tables never breaks view column order.",
      "រាយឈ្មោះជួរឈរច្បាស់លាស់ក្នុង selectQuery ជំនួស SELECT * ដើម្បីកុំឱ្យការបន្ថែមជួរឈរលើតារាងដើមធ្វើឱ្យខូចលំដាប់ជួរឈរ view។",
    ],
    security: [
      "Use restricted views to expose only non-PII columns to reporting roles, and on PostgreSQL 15+ consider security_invoker = true so RLS policies apply.",
      "ប្រើ view ដើម្បីបង្ហាញតែជួរឈរមិនមែន PII ដល់អ្នកអានរបាយការណ៍ ហើយលើ PostgreSQL 15+ គួរពិចារណា security_invoker = true។",
    ],
    related: "select-query-generator",
    errorProblem: [
      "CREATE OR REPLACE VIEW fails because the new query changes column names, data types, or column count compared to the existing view.",
      "CREATE OR REPLACE VIEW បរាជ័យ ដោយសារសំណួរថ្មីបានផ្លាស់ប្ដូរឈ្មោះ ប្រភេទទិន្នន័យ ឬចំនួនជួរឈរខុសពី view ចាស់។",
    ],
    errorCause: [
      "PostgreSQL only allows CREATE OR REPLACE VIEW to append new columns at the end; renaming or removing existing output columns is disallowed in place.",
      "PostgreSQL អនុញ្ញាតឱ្យបន្ថែមជួរឈរថ្មីតែនៅខាងចុងប៉ុណ្ណោះ មិនអនុញ្ញាតឱ្យប្ដូរឈ្មោះ ឬដកជួរឈរចាស់ចេញដោយផ្ទាល់ទេ។",
    ],
    errorFix: [
      "Preserve existing column order and types when extending a view, or schedule an explicit DROP VIEW followed by CREATE VIEW inside a transaction.",
      "រក្សាលំដាប់ និងប្រភេទជួរឈរចាស់ពេលពង្រីក view ឬធ្វើ DROP VIEW រួច CREATE VIEW ឡើងវិញក្នុងប្រតិបត្តិការតែមួយ។",
    ],
    verifyLabel: ["Create and sample rows from the view in PostgreSQL", "បង្កើត និងសាកល្បងអានទិន្នន័យពី view ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f create-view.sql && psql -c 'SELECT * FROM active_customers LIMIT 5;'",
  },

  "materialized-view-generator": {
    nameKh: "ឧបករណ៍បង្កើត Materialized View",
    overview: [
      "Emit native CREATE MATERIALIZED VIEW DDL for PostgreSQL and Oracle, indexed SCHEMABINDING views for SQL Server, or summary-table fallbacks elsewhere.",
      "បង្កើត DDL សម្រាប់ Materialized View ផ្ទាល់លើ PostgreSQL និង Oracle, view SCHEMABINDING លើ SQL Server ឬតារាងសង្ខេបជំនួសសម្រាប់ម៉ាស៊ីនផ្សេង។",
    ],
    purpose: [
      "Precompute expensive aggregations and multi-table joins on disk so analytics dashboards respond in milliseconds instead of scanning raw event tables.",
      "គណនាទុកជាមុននូវសំណួរ aggregate និង JOIN ធំៗលើថាសរឹង ដើម្បីឱ្យផ្ទាំងវិភាគទិន្នន័យឆ្លើយតបបានលឿនក្នុងកម្រិតមិល្លីវិនាទី។",
    ],
    whenToUse: [
      "Use this tool when dashboards tolerate slight refresh staleness in exchange for drastically lower CPU and I/O load on transactional tables.",
      "ប្រើឧបករណ៍នេះពេលផ្ទាំងរបាយការណ៍អាចទទួលយកទិន្នន័យដែលធ្វើបច្ចុប្បន្នភាពតាមកាលកំណត់ ដើម្បីកាត់បន្ថយបន្ទុក CPU និង I/O លើតារាងប្រតិបត្តិការ។",
    ],
    step: [
      "Select your engine under dialect, supply a descriptive identifier in viewName, and enter the aggregation query inside selectQuery.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, បំពេញឈ្មោះសម្គាល់ក្នុង viewName ហើយសរសេរសំណួរបូកសរុបទិន្នន័យក្នុង selectQuery។",
    ],
    useCase: [
      "Materialize a daily_revenue_mv summary aggregating order totals by date so finance charts load instantly throughout business hours.",
      "បង្កើត daily_revenue_mv ដើម្បីសង្ខេបចំណូលប្រចាំថ្ងៃពីតារាង orders ឱ្យតារាងក្រាហ្វហិរញ្ញវត្ថុបើកបានភ្លាមៗក្នុងម៉ោងធ្វើការ។",
    ],
    bestPractice: [
      "Add a UNIQUE index on the materialized view key so PostgreSQL REFRESH MATERIALIZED VIEW CONCURRENTLY can refresh without blocking readers.",
      "បង្កើតសន្ទស្សន៍ UNIQUE លើសោរបស់ materialized view ដើម្បីឱ្យ PostgreSQL អាចប្រើ REFRESH CONCURRENTLY ដោយមិនរំខានអ្នកអាន។",
    ],
    security: [
      "Grant only SELECT on materialized views to BI users and restrict REFRESH ownership to scheduled maintenance jobs to prevent refresh-triggered DoS.",
      "ផ្ដល់តែសិទ្ធិ SELECT ដល់អ្នកប្រើ BI ហើយកំណត់សិទ្ធិ REFRESH ឱ្យតែការងារកំណត់ពេល ដើម្បីការពារការដំណើរការផ្ទុកលើសកម្រិត។",
    ],
    related: "create-view-generator",
    errorProblem: [
      "Running REFRESH MATERIALIZED VIEW CONCURRENTLY fails with an error requiring a unique index on the materialized view.",
      "ការដំណើរការ REFRESH MATERIALIZED VIEW CONCURRENTLY បរាជ័យ ដោយសារគ្មានសន្ទស្សន៍ UNIQUE លើ materialized view។",
    ],
    errorCause: [
      "PostgreSQL needs a unique index covering non-nullable columns without a WHERE predicate to compute row-level diffs during concurrent refresh.",
      "PostgreSQL ត្រូវការសន្ទស្សន៍ UNIQUE លើជួរឈរមិនមាន WHERE ដើម្បីប្រៀបធៀបភាពខុសគ្នានៃជួរដេកពេលធ្វើបច្ចុប្បន្នភាពព្រមគ្នា។",
    ],
    errorFix: [
      "Create a UNIQUE index on the grouping key (such as day) right after creating the materialized view, then schedule concurrent refreshes.",
      "បង្កើតសន្ទស្សន៍ UNIQUE លើជួរឈរក្រុម (ដូចជា day) ភ្លាមៗបន្ទាប់ពីបង្កើត materialized view រួចទើបដំណើរការ refresh ព្រមគ្នា។",
    ],
    verifyLabel: ["Create and verify materialized view population in PostgreSQL", "បង្កើត និងផ្ទៀងផ្ទាត់ទិន្នន័យ materialized view ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f materialized-view.sql && psql -c 'SELECT * FROM daily_revenue_mv LIMIT 5;'",
  },

  "create-index-generator": {
    nameKh: "ឧបករណ៍បង្កើត CREATE INDEX",
    overview: [
      "Build targeted CREATE INDEX DDL with composite column ordering, UNIQUE enforcement, PostgreSQL CONCURRENTLY builds, and partial WHERE filters.",
      "បង្កើតពាក្យបញ្ជា CREATE INDEX ដែលគាំទ្រជួរឈរផ្សំ លក្ខខណ្ឌ UNIQUE ការបង្កើតបែប CONCURRENTLY លើ PostgreSQL និងតម្រង partial WHERE។",
    ],
    purpose: [
      "Accelerate high-frequency lookups, joins, and sort clauses while avoiding production write locks and oversized index bloat.",
      "បង្កើនល្បឿនការស្វែងរក JOIN និងការតម្រៀបដែលប្រើញឹកញាប់ ដោយជៀសវាងការបិទការសរសេរលើតារាងផលិតកម្ម និងទំហំសន្ទស្សន៍ធំពេក។",
    ],
    whenToUse: [
      "Open this tool after EXPLAIN plans reveal sequential scans on large tables or when enforcing uniqueness across filtered subsets of rows.",
      "ប្រើឧបករណ៍នេះបន្ទាប់ពី EXPLAIN បង្ហាញការស្កេនតារាងទាំងមូល ឬពេលត្រូវការធានាភាពតែមួយគត់លើជួរដេកដែលបានត្រង។",
    ],
    step: [
      "Choose dialect, specify indexName, tableName, and ordered columns, then configure unique, concurrently, and optional whereFilter for partial indexing.",
      "ជ្រើស dialect, បញ្ចូល indexName, tableName និងបញ្ជី columns តាមលំដាប់ រួចកំណត់ unique, concurrently និង whereFilter បើចង់បាន partial index។",
    ],
    useCase: [
      "Create a composite index on orders (customer_id, status) with a partial filter for open orders so customer order-history pages run index-only scans.",
      "បង្កើតសន្ទស្សន៍ផ្សំលើ orders (customer_id, status) ជាមួយតម្រងសម្រាប់ការបញ្ជាទិញដែលកំពុងដំណើរការ ដើម្បីឱ្យទំព័រប្រវត្តិអតិថិជនផ្ទុកលឿន។",
    ],
    bestPractice: [
      "Order composite index columns with equality predicates first and range or sort columns last, and always enable CONCURRENTLY on busy PostgreSQL tables.",
      "ដាក់ជួរឈរលក្ខខណ្ឌស្មើ (=) នៅខាងដើម ហើយជួរឈរជួរ ឬតម្រៀបនៅខាងក្រោយ ព្រមទាំងបើក CONCURRENTLY លើតារាង PostgreSQL ដែលរវល់។",
    ],
    security: [
      "Remember that CREATE INDEX CONCURRENTLY cannot run inside an explicit transaction block, and avoid indexing sensitive plaintext tokens needlessly.",
      "ចងចាំថា CREATE INDEX CONCURRENTLY មិនអាចដំណើរការក្នុងប្លុក BEGIN/COMMIT ទេ ហើយកុំដាក់សន្ទស្សន៍លើ token សម្ងាត់ដោយមិនចាំបាច់។",
    ],
    related: "sql-index-recommendation-tool",
    errorProblem: [
      "PostgreSQL aborts index creation with an error stating CREATE INDEX CONCURRENTLY cannot run inside a transaction block.",
      "PostgreSQL បញ្ឈប់ការបង្កើតសន្ទស្សន៍ ដោយរាយការណ៍ថា CREATE INDEX CONCURRENTLY មិនអាចដំណើរការក្នុងប្លុក transaction បានទេ។",
    ],
    errorCause: [
      "Migration runners like Flyway or Liquibase wrap SQL files in a transaction by default, which conflicts with PostgreSQL's two-phase concurrent build.",
      "ឧបករណ៍ migration ដូចជា Flyway ឬ Liquibase ដាក់ឯកសារ SQL ក្នុង transaction ដោយស្វ័យប្រវត្តិ ដែលផ្ទុយនឹងការបង្កើតបែប concurrent។",
    ],
    errorFix: [
      "Run the script outside BEGIN/COMMIT (or mark the migration non-transactional in your runner) and verify the index is marked VALID afterward.",
      "ដំណើរការស្គ្រីបនៅក្រៅ BEGIN/COMMIT (ឬបិទ transaction សម្រាប់ឯកសារ migration នោះ) ហើយពិនិត្យថាសន្ទស្សន៍មានស្ថានភាព VALID។",
    ],
    verifyLabel: ["Apply index and check validity in PostgreSQL", "អនុវត្តសន្ទស្សន៍ និងពិនិត្យស្ថានភាពក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f create-index.sql && psql -c '\\di+ idx_orders_customer_status'",
  },

  "drop-index-generator": {
    nameKh: "ឧបករណ៍បង្កើត DROP INDEX",
    overview: [
      "Generate dialect-accurate DROP INDEX statements—including MySQL/SQL Server ON table syntax and PostgreSQL CONCURRENTLY—with a pre-drop checklist.",
      "បង្កើតពាក្យបញ្ជា DROP INDEX ត្រឹមត្រូវតាម dialect រួមទាំងឃ្លា ON table សម្រាប់ MySQL/SQL Server និង CONCURRENTLY សម្រាប់ PostgreSQL។",
    ],
    purpose: [
      "Reclaim disk storage and cut INSERT/UPDATE write amplification by safely removing redundant, unused, or invalid indexes.",
      "សង្គ្រោះទំហំថាសរឹង និងកាត់បន្ថយបន្ទុកសរសេរ INSERT/UPDATE តាមរយៈការដកចេញនូវសន្ទស្សន៍ស្ទួន ឬមិនប្រើប្រាស់។",
    ],
    whenToUse: [
      "Use after index-usage telemetry confirms zero scans over a full business cycle or when replacing a narrow index with a wider composite index.",
      "ប្រើបន្ទាប់ពីស្ថិតិបញ្ជាក់ថាសន្ទស្សន៍មិនត្រូវបានប្រើពេញមួយវដ្ដអាជីវកម្ម ឬពេលជំនួសសន្ទស្សន៍ចាស់ដោយសន្ទស្សន៍ផ្សំថ្មី។",
    ],
    step: [
      "Pick dialect, enter indexName and tableName, keep ifExists enabled for idempotency, and toggle concurrently on PostgreSQL to avoid blocking writes.",
      "ជ្រើស dialect, បញ្ចូល indexName និង tableName, បើក ifExists ហើយជ្រើស concurrently លើ PostgreSQL ដើម្បីកុំឱ្យរាំងស្ទះការសរសេរ។",
    ],
    useCase: [
      "Drop a superseded idx_orders_legacy index on a multi-gigabyte orders table during business hours without stalling checkout transactions.",
      "លុបសន្ទស្សន៍ចាស់ idx_orders_legacy លើតារាង orders ទំហំធំក្នុងម៉ោងធ្វើការ ដោយមិនធ្វើឱ្យប្រតិបត្តិការទូទាត់រាំងស្ទះ។",
    ],
    bestPractice: [
      "Capture the original index definition from pg_indexes or SHOW CREATE TABLE before dropping so you can recreate it rapidly if query latency regresses.",
      "រក្សាទុកនិយមន័យសន្ទស្សន៍ដើមពី pg_indexes ឬ SHOW CREATE TABLE មុនពេលលុប ដើម្បីអាចបង្កើតឡើងវិញបានលឿនបើសំណួរយឺត។",
    ],
    security: [
      "Never drop a UNIQUE index backing an authorization, email-uniqueness, or idempotency constraint without verifying another constraint enforces it.",
      "កុំលុបសន្ទស្សន៍ UNIQUE ដែលការពារភាពតែមួយគត់នៃអ៊ីមែល ឬសោ idempotency ដោយមិនបានពិនិត្យថាមាន constraint ផ្សេងជំនួស។",
    ],
    related: "sql-index-usage-analyzer",
    errorProblem: [
      "DROP INDEX fails because the index enforces a PRIMARY KEY or UNIQUE constraint owned by the table.",
      "ពាក្យបញ្ជា DROP INDEX បរាជ័យ ដោយសារសន្ទស្សន៍នោះត្រូវបានប្រើដោយ constraint PRIMARY KEY ឬ UNIQUE របស់តារាង។",
    ],
    errorCause: [
      "PostgreSQL, Oracle, and SQL Server prohibit dropping an index directly when it was created implicitly by an ALTER TABLE ADD CONSTRAINT statement.",
      "PostgreSQL, Oracle និង SQL Server មិនអនុញ្ញាតឱ្យលុបសន្ទស្សន៍ផ្ទាល់ទេ ប្រសិនបើវាត្រូវបានបង្កើតភ្ជាប់ជាមួយ constraint។",
    ],
    errorFix: [
      "Inspect the owning constraint name in catalog metadata and drop the constraint via ALTER TABLE ... DROP CONSTRAINT instead.",
      "ពិនិត្យឈ្មោះ constraint ដែលជាម្ចាស់សន្ទស្សន៍ ហើយប្រើ ALTER TABLE ... DROP CONSTRAINT ជំនួសវិញ។",
    ],
    verifyLabel: ["Execute DROP INDEX and inspect remaining table indexes", "អនុវត្ត DROP INDEX និងពិនិត្យសន្ទស្សន៍ដែលនៅសល់ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f drop-index.sql && psql -c '\\d orders'",
  },

  "primary-key-generator": {
    nameKh: "ឧបករណ៍បង្កើត Primary Key",
    overview: [
      "Generate named ALTER TABLE ADD CONSTRAINT PRIMARY KEY statements supporting single and composite keys plus SQLite CREATE TABLE guidance.",
      "បង្កើតពាក្យបញ្ជា ALTER TABLE ADD CONSTRAINT PRIMARY KEY មានឈ្មោះច្បាស់លាស់ សម្រាប់សោទោល ឬសោផ្សំ ព្រមទាំងការណែនាំសម្រាប់ SQLite។",
    ],
    purpose: [
      "Enforce entity uniqueness and unlock logical replication, fast key lookups, and reliable foreign-key targets on tables missing a primary key.",
      "ធានាភាពតែមួយគត់នៃជួរដេក និងគាំទ្រ logical replication ការស្វែងរកលឿន និងការភ្ជាប់ foreign key លើតារាងដែលខ្វះ primary key។",
    ],
    whenToUse: [
      "Use when retrofitting a primary key onto an imported staging table or declaring a composite key on a many-to-many junction table.",
      "ប្រើពេលបន្ថែម primary key លើតារាងដែលទើបនាំចូល ឬកំណត់សោផ្សំលើតារាងភ្ជាប់ many-to-many។",
    ],
    step: [
      "Select dialect, enter tableName, list one or more key columns inside columns, and provide an explicit naming convention in constraintName.",
      "ជ្រើស dialect, បំពេញ tableName, បញ្ចូលជួរឈរសោមួយ ឬច្រើនក្នុង columns ហើយកំណត់ឈ្មោះច្បាស់លាស់ក្នុង constraintName។",
    ],
    useCase: [
      "Attach a composite pk_order_items primary key across (order_id, line_no) so duplicate line numbers cannot be inserted for the same order.",
      "បន្ថែម primary key ផ្សំឈ្មោះ pk_order_items លើ (order_id, line_no) ដើម្បីការពារការបញ្ចូលលេខបន្ទាត់ស្ទួនក្នុងការបញ្ជាទិញតែមួយ។",
    ],
    bestPractice: [
      "Assign deterministic pk_<table> constraint names rather than relying on autogenerated engine names that complicate future migrations.",
      "ដាក់ឈ្មោះ constraint តាមទម្រង់ pk_<table> ឱ្យបានទៀងទាត់ ជំនួសការទុកឱ្យម៉ាស៊ីនបង្កើតឈ្មោះចៃដន្យដែលពិបាកកែប្រែថ្ងៃក្រោយ។",
    ],
    security: [
      "Avoid exposing sequential integer primary keys in public URLs without authorization checks; pair internal keys with opaque UUIDs where needed.",
      "កុំបង្ហាញលេខ primary key រត់តាមលំដាប់ក្នុង URL សាធារណៈដោយគ្មានការពិនិត្យសិទ្ធិ គួរប្រើ UUID សម្រាប់ការបង្ហាញខាងក្រៅ។",
    ],
    related: "sql-constraint-validator",
    errorProblem: [
      "Adding the primary key fails with a duplicate key or NULL value violation on the target table.",
      "ការបន្ថែម primary key បរាជ័យ ដោយសារមានតម្លៃស្ទួន ឬមានតម្លៃ NULL នៅក្នុងជួរឈរសោ។",
    ],
    errorCause: [
      "Existing rows either contain NULL in one of the key columns or repeat the same column combination across multiple records.",
      "ជួរដេកដែលមានស្រាប់ផ្ទុកតម្លៃ NULL ក្នុងជួរឈរសោណាមួយ ឬមានការផ្សំតម្លៃស្ទួនគ្នាលើកំណត់ត្រាច្រើន។",
    ],
    errorFix: [
      "Deduplicate colliding records and backfill NULLs first, then re-run the generated ALTER TABLE statement.",
      "លុបកំណត់ត្រាស្ទួន និងបំពេញតម្លៃ NULL ជាមុនសិន រួចដំណើរការពាក្យបញ្ជា ALTER TABLE ម្ដងទៀត។",
    ],
    verifyLabel: ["Add primary key and inspect constraints in PostgreSQL", "បន្ថែម primary key និងពិនិត្យ constraint ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f primary-key.sql && psql -c '\\d order_items'",
  },

  "foreign-key-generator": {
    nameKh: "ឧបករណ៍បង្កើត Foreign Key",
    overview: [
      "Generate named FOREIGN KEY constraints linking child and parent tables with explicit ON DELETE and ON UPDATE referential actions.",
      "បង្កើត FOREIGN KEY constraint មានឈ្មោះច្បាស់លាស់ ដើម្បីភ្ជាប់តារាងកូន និងតារាងមេ រួមទាំងសកម្មភាព ON DELETE និង ON UPDATE។",
    ],
    purpose: [
      "Guarantee database-enforced referential integrity so orphaned child records can never accumulate when parent rows change or are deleted.",
      "ធានាភាពត្រឹមត្រូវនៃទំនាក់ទំនងទិន្នន័យកម្រិតមូលដ្ឋានទិន្នន័យ ដើម្បីកុំឱ្យកើតមានជួរដេកកំព្រាពេលតារាងមេត្រូវបានលុប ឬកែប្រែ។",
    ],
    whenToUse: [
      "Use whenever wiring parent-child relationships such as orders to customers, invoices to subscriptions, or comments to posts.",
      "ប្រើរាល់ពេលភ្ជាប់ទំនាក់ទំនងតារាងមេ និងកូន ដូចជា orders ទៅ customers ឬវិក្កយបត្រទៅគណនីអតិថិជន។",
    ],
    step: [
      "Choose dialect, fill tableName and columnName for the child side, refTable and refColumn for the parent side, then set constraintName, onDelete, and onUpdate.",
      "ជ្រើស dialect, បំពេញ tableName និង columnName សម្រាប់តារាងកូន, refTable និង refColumn សម្រាប់តារាងមេ រួចកំណត់ constraintName, onDelete និង onUpdate។",
    ],
    useCase: [
      "Constrain orders.customer_id to customers.id using ON DELETE RESTRICT so financial order history cannot be accidentally wiped by deleting a customer.",
      "ភ្ជាប់ orders.customer_id ទៅ customers.id ដោយប្រើ ON DELETE RESTRICT ដើម្បីការពារកុំឱ្យប្រវត្តិការបញ្ជាទិញបាត់បង់ពេលលុបអតិថិជន។",
    ],
    bestPractice: [
      "Create a matching index on the child foreign-key column to speed up parent deletes and avoid full child-table locks during referential checks.",
      "បង្កើតសន្ទស្សន៍លើជួរឈរ foreign key របស់តារាងកូនផងដែរ ដើម្បីឱ្យការលុបតារាងមេលឿន និងជៀសវាងការ lock តារាងកូនទាំងមូល។",
    ],
    security: [
      "Prefer RESTRICT or NO ACTION over CASCADE on financial, audit, and compliance tables so a single parent delete cannot erase legal records.",
      "ជ្រើស RESTRICT ឬ NO ACTION ជំនួស CASCADE លើតារាងហិរញ្ញវត្ថុ និងសវនកម្ម ដើម្បីកុំឱ្យការលុបជួរដេកមួយបំផ្លាញកំណត់ត្រាផ្លូវច្បាប់។",
    ],
    related: "sql-database-relationship-viewer",
    errorProblem: [
      "Adding the foreign key fails because the referenced parent column lacks a UNIQUE constraint or orphan values exist in the child table.",
      "ការបន្ថែម foreign key បរាជ័យ ដោយសារជួរឈរតារាងមេគ្មានសោ UNIQUE ឬមានតម្លៃកំព្រាក្នុងតារាងកូន។",
    ],
    errorCause: [
      "SQL requires refColumn to be indexed by a PRIMARY KEY or UNIQUE constraint, and every non-null child columnName value must match an existing parent row.",
      "SQL តម្រូវឱ្យ refColumn ជា PRIMARY KEY ឬ UNIQUE ហើយគ្រប់តម្លៃក្នុង columnName ត្រូវតែមានគូពិតប្រាកដក្នុងតារាងមេ។",
    ],
    errorFix: [
      "Verify data types match exactly between child and parent columns, repair orphaned rows with a LEFT JOIN check, and re-run the DDL.",
      "ផ្ទៀងផ្ទាត់ប្រភេទទិន្នន័យឱ្យដូចគ្នាទាំងសងខាង រក និងជួសជុលជួរដេកកំព្រាដោយ LEFT JOIN រួចដំណើរការ DDL ម្ដងទៀត។",
    ],
    verifyLabel: ["Apply foreign key constraint and inspect table links", "អនុវត្ត foreign key និងពិនិត្យទំនាក់ទំនងតារាងក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f foreign-key.sql && psql -c '\\d orders'",
  },

  "unique-constraint-generator": {
    nameKh: "ឧបករណ៍បង្កើត Unique Constraint",
    overview: [
      "Emit named UNIQUE constraints for single or multi-column business keys, automatically using CREATE UNIQUE INDEX when targeting SQLite.",
      "បង្កើត UNIQUE constraint មានឈ្មោះច្បាស់លាស់សម្រាប់សោអាជីវកម្មទោល ឬច្រើនជួរឈរ ដោយប្រើ CREATE UNIQUE INDEX ស្វ័យប្រវត្តិសម្រាប់ SQLite។",
    ],
    purpose: [
      "Prevent race-condition duplicate inserts at the database layer rather than relying solely on application-side pre-checks.",
      "ទប់ស្កាត់ការបញ្ចូលទិន្នន័យស្ទួនដោយសារ race condition នៅថ្នាក់មូលដ្ឋានទិន្នន័យផ្ទាល់ ជំនួសការពឹងផ្អែកតែលើការពិនិត្យក្នុងកម្មវិធី។",
    ],
    whenToUse: [
      "Reach for this generator when enforcing per-tenant email uniqueness, SKU codes, invoice numbers, or idempotency keys.",
      "ប្រើឧបករណ៍នេះពេលត្រូវការធានាភាពតែមួយគត់នៃអ៊ីមែលតាម tenant, កូដ SKU, លេខវិក្កយបត្រ ឬសោ idempotency។",
    ],
    step: [
      "Pick your server in dialect, fill tableName, list one or more key columns inside columns, and customize the identifier in constraintName.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, បំពេញ tableName, បញ្ចូលជួរឈរសោមួយ ឬច្រើនក្នុង columns ហើយកំណត់ឈ្មោះក្នុង constraintName។",
    ],
    useCase: [
      "Add uq_users_tenant_email on users (tenant_id, email) so the same address can register in separate workspaces without duplicating within one tenant.",
      "បន្ថែម uq_users_tenant_email លើ users (tenant_id, email) ដើម្បីអនុញ្ញាតឱ្យប្រើអ៊ីមែលដដែលក្នុង workspace ផ្សេងគ្នា ប៉ុន្តែមិនឱ្យស្ទួនក្នុង workspace តែមួយ។",
    ],
    bestPractice: [
      "Normalize text case (for example lowercase emails) and understand how your engine treats multiple NULL values in UNIQUE constraints.",
      "កែសម្រួលទម្រង់អក្សរឱ្យឯកភាព (ដូចជាអ៊ីមែលអក្សរតូច) និងយល់ពីរបៀបដែលម៉ាស៊ីន SQL គ្រប់គ្រងតម្លៃ NULL ច្រើនក្នុង UNIQUE។",
    ],
    security: [
      "Pair unique constraints on authentication identifiers with generic signup error messages so attackers cannot enumerate registered emails.",
      "ប្រើ unique constraint លើអ៊ីមែលចុះឈ្មោះ រួមជាមួយសារកំហុសទូទៅ ដើម្បីការពារអ្នកវាយប្រហារមិនឱ្យស្វែងរកបញ្ជីគណនីដែលមានស្រាប់។",
    ],
    related: "create-index-generator",
    errorProblem: [
      "ALTER TABLE ADD CONSTRAINT UNIQUE fails because duplicate tuples already exist in the target table.",
      "ការបន្ថែម UNIQUE constraint បរាជ័យ ដោយសារមានតម្លៃស្ទួនរួចហើយនៅក្នុងតារាងគោលដៅ។",
    ],
    errorCause: [
      "Two or more historical rows share identical values across the columns specified in the constraint.",
      "មានជួរដេកចាស់ពីរ ឬច្រើនដែលផ្ទុកតម្លៃដូចគ្នាបេះបិទលើជួរឈរដែលបានកំណត់ក្នុង constraint។",
    ],
    errorFix: [
      "Query GROUP BY <columns> HAVING COUNT(*) > 1 to locate collisions, merge or remove duplicates, and re-apply the unique constraint.",
      "ប្រើ GROUP BY ជាមួយ HAVING COUNT(*) > 1 ដើម្បីរកជួរដេកស្ទួន រួចបញ្ចូលគ្នា ឬលុបចេញ មុនដំណើរការ constraint ម្ដងទៀត។",
    ],
    verifyLabel: ["Apply UNIQUE constraint and inspect table indexes", "អនុវត្ត UNIQUE constraint និងពិនិត្យសន្ទស្សន៍ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f unique-constraint.sql && psql -c '\\d users'",
  },

  "check-constraint-generator": {
    nameKh: "ឧបករណ៍បង្កើត CHECK Constraint",
    overview: [
      "Build named CHECK constraints validating numeric bounds, allowed IN lists, or BETWEEN ranges with safe dialect literal quoting.",
      "បង្កើត CHECK constraint មានឈ្មោះច្បាស់លាស់ សម្រាប់ផ្ទៀងផ្ទាត់ដែនកំណត់លេខ បញ្ជី IN ឬចន្លោះ BETWEEN ដោយដាក់សញ្ញាសម្រង់ត្រឹមត្រូវ។",
    ],
    purpose: [
      "Push domain invariants directly into the storage engine so ad-hoc scripts, batch imports, and microservices cannot persist invalid states.",
      "បញ្ចូលច្បាប់ផ្ទៀងផ្ទាត់អាជីវកម្មផ្ទាល់ក្នុងមូលដ្ឋានទិន្នន័យ ដើម្បីកុំឱ្យស្គ្រីប ឬសេវាណាមួយរក្សាទុកទិន្នន័យខុសលក្ខខណ្ឌបាន។",
    ],
    whenToUse: [
      "Use when enforcing non-negative prices, percentage ranges between 0 and 100, or closed status enumerations without creating lookup tables.",
      "ប្រើពេលកំណត់តម្លៃទំនិញមិនឱ្យអវិជ្ជមាន ភាគរយចន្លោះ 0 ដល់ 100 ឬតម្លៃស្ថានភាពកំណត់ជាក់លាក់ដោយមិនបាច់បង្កើតតារាងបន្ថែម។",
    ],
    step: [
      "Choose dialect, enter tableName and columnName, pick an expression in operator (>=, >, <=, <, IN, or BETWEEN), enter value, and set constraintName.",
      "ជ្រើស dialect, បំពេញ tableName និង columnName, ជ្រើសប្រមាណវិធីក្នុង operator, បញ្ចូលតម្លៃក្នុង value ហើយកំណត់ constraintName។",
    ],
    useCase: [
      "Attach chk_orders_total_amount enforcing total_amount >= 0 so buggy discount calculations can never commit negative order totals.",
      "ដាក់ chk_orders_total_amount តម្រូវឱ្យ total_amount >= 0 ដើម្បីកុំឱ្យកំហុសគណនាបញ្ចុះតម្លៃបង្កើតជាទឹកប្រាក់អវិជ្ជមាន។",
    ],
    bestPractice: [
      "On large PostgreSQL tables, consider adding CHECK constraints as NOT VALID first and running VALIDATE CONSTRAINT afterward to avoid long table locks.",
      "លើតារាង PostgreSQL ទំហំធំ គួរបន្ថែម CHECK ជា NOT VALID ជាមុន រួចដំណើរការ VALIDATE CONSTRAINT ដើម្បីកាត់បន្ថយការ lock តារាង។",
    ],
    security: [
      "Never rely on CHECK constraints on MySQL versions older than 8.0.16, which parsed CHECK syntax silently without enforcing it at write time.",
      "កុំពឹងផ្អែកលើ CHECK constraint លើ MySQL កំណែចាស់ជាង 8.0.16 ព្រោះវាមិនអនុវត្តការត្រួតពិនិត្យពេលបញ្ចូលទិន្នន័យពិតប្រាកដទេ។",
    ],
    related: "sql-data-type-validator",
    errorProblem: [
      "Adding the CHECK constraint fails because historical rows already violate the predicate expression.",
      "ការបន្ថែម CHECK constraint បរាជ័យ ដោយសារមានជួរដេកចាស់ដែលល្មើសនឹងលក្ខខណ្ឌកំណត់។",
    ],
    errorCause: [
      "Existing records hold out-of-range numbers or unapproved status strings that evaluate the CHECK condition to FALSE.",
      "កំណត់ត្រាចាស់មានលេខហួសដែនកំណត់ ឬអក្សរស្ថានភាពខុសបញ្ជី ដែលធ្វើឱ្យលក្ខខណ្ឌ CHECK ត្រឡប់លទ្ធផល FALSE។",
    ],
    errorFix: [
      "Query rows matching NOT (<expression>), remediate the bad values, and re-run the CHECK constraint DDL.",
      "ស្វែងរកជួរដេកដែលល្មើសដោយលក្ខខណ្ឌផ្ទុយ កែប្រែទិន្នន័យខុសជាមុន រួចដំណើរការ DDL ម្ដងទៀត។",
    ],
    verifyLabel: ["Apply CHECK constraint and test rejection of invalid data", "អនុវត្ត CHECK constraint និងសាកល្បងការបដិសេធទិន្នន័យខុស"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f check-constraint.sql && psql -c '\\d orders'",
  },

  "default-constraint-generator": {
    nameKh: "ឧបករណ៍បង្កើត Default Constraint",
    overview: [
      "Emit dialect-specific column DEFAULT statements handling quoted string literals, raw SQL expressions, SQL Server named constraints, and Oracle MODIFY.",
      "បង្កើតពាក្យបញ្ជាកំណត់តម្លៃលំនាំដើមតាម dialect ដែលគាំទ្រទាំងអក្សរ literal, កន្សោម SQL, constraint របស់ SQL Server និង MODIFY របស់ Oracle។",
    ],
    purpose: [
      "Ensure omitted columns receive consistent fallback values or timestamps without forcing every writer service to repeat boilerplate defaults.",
      "ធានាថាជួរឈរដែលមិនបានបញ្ចូលតម្លៃ ទទួលបានតម្លៃលំនាំដើម ឬពេលវេលាឯកភាពគ្នា ដោយមិនចាំបាច់សរសេរឡើងវិញគ្រប់សេវាកម្ម។",
    ],
    whenToUse: [
      "Use when adding a default status value, boolean flag, UUID generator, or CURRENT_TIMESTAMP to an existing table column.",
      "ប្រើពេលបន្ថែមតម្លៃលំនាំដើមសម្រាប់ស្ថានភាព តម្លៃ boolean, UUID ឬ CURRENT_TIMESTAMP លើជួរឈរតារាងដែលមានស្រាប់។",
    ],
    step: [
      "Pick your target server in dialect, fill tableName and columnName, enter the fallback in defaultValue, and toggle isExpression for SQL functions like CURRENT_TIMESTAMP.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, បំពេញ tableName និង columnName, បញ្ចូលតម្លៃក្នុង defaultValue ហើយបើក isExpression បើប្រើអនុគមន៍ SQL ដូចជា CURRENT_TIMESTAMP។",
    ],
    useCase: [
      "Set 'pending' as the default for orders.status so newly created order records start in a predictable workflow state.",
      "កំណត់តម្លៃលំនាំដើម 'pending' សម្រាប់ orders.status ដើម្បីឱ្យរាល់ការបញ្ជាទិញថ្មីចាប់ផ្ដើមក្នុងស្ថានភាពត្រឹមត្រូវជានិច្ច។",
    ],
    bestPractice: [
      "Verify whether existing NULL rows also need a one-time UPDATE backfill, because adding a DEFAULT only affects future INSERT statements.",
      "ពិនិត្យថាជួរដេកចាស់ដែលមាន NULL ត្រូវការ UPDATE បំពេញដែរឬទេ ព្រោះការបន្ថែម DEFAULT មានផលតែលើ INSERT ថ្មីៗប៉ុណ្ណោះ។",
    ],
    security: [
      "Validate any SQL function entered when isExpression is enabled so untrusted expressions or side-effecting functions are never attached to DDL.",
      "ផ្ទៀងផ្ទាត់អនុគមន៍ SQL ដែលបញ្ចូលពេលបើក isExpression ដើម្បីកុំឱ្យមានកន្សោមមិនសុវត្ថិភាពភ្ជាប់ចូលក្នុង DDL។",
    ],
    related: "alter-table-generator",
    errorProblem: [
      "The database rejects the DEFAULT statement with a data-type mismatch or syntax error around the default expression.",
      "មូលដ្ឋានទិន្នន័យបដិសេធពាក្យបញ្ជា DEFAULT ដោយសារប្រភេទទិន្នន័យមិនត្រូវគ្នា ឬកំហុសវាក្យសម្ពន្ធលើកន្សោមលំនាំដើម។",
    ],
    errorCause: [
      "Leaving isExpression unchecked quotes functions like CURRENT_TIMESTAMP as plain strings, whereas enabling it on text literals omits required quotes.",
      "ការទុក isExpression បិទនឹងដាក់សញ្ញាសម្រង់ជុំវិញ CURRENT_TIMESTAMP ជាអត្ថបទ ខណៈការបើកវាលើអក្សរធម្មតានឹងបាត់សញ្ញាសម្រង់។",
    ],
    errorFix: [
      "Enable isExpression strictly for SQL keywords, numbers, or functions, and keep it off for string literals like pending.",
      "បើក isExpression តែសម្រាប់ពាក្យគន្លឹះ លេខ ឬអនុគមន៍ SQL ហើយបិទវាសម្រាប់ខ្សែអក្សរធម្មតាដូចជា pending។",
    ],
    verifyLabel: ["Apply column default and inspect metadata in PostgreSQL", "អនុវត្តតម្លៃលំនាំដើម និងពិនិត្យជួរឈរក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f default-constraint.sql && psql -c '\\d orders'",
  },

  "sequence-generator": {
    nameKh: "ឧបករណ៍បង្កើត Sequence",
    overview: [
      "Generate standalone CREATE SEQUENCE DDL with configurable start value, increment step, memory cache size, and cycle behavior.",
      "បង្កើតពាក្យបញ្ជា CREATE SEQUENCE ឯករាជ្យ ដោយអាចកំណត់លេខចាប់ផ្ដើម ជំហានកើនឡើង ទំហំ cache និងរបៀបវិលជុំ cycle។",
    ],
    purpose: [
      "Provide monotonic human-readable document numbers—such as invoice codes or ticket IDs—shared cleanly across tables and services.",
      "ផ្ដល់លេខរៀងដែលងាយអានសម្រាប់ឯកសារដូចជាលេខវិក្កយបត្រ ឬលេខសំបុត្រ ដែលអាចប្រើរួមគ្នាឆ្លងតារាង និងសេវាកម្ម។",
    ],
    whenToUse: [
      "Choose this generator on PostgreSQL, MariaDB, Oracle, or SQL Server when you need explicit control over starting offsets or shared sequence counters.",
      "ប្រើឧបករណ៍នេះលើ PostgreSQL, MariaDB, Oracle ឬ SQL Server ពេលត្រូវការគ្រប់គ្រងលេខចាប់ផ្ដើម ឬប្រើលេខរៀងរួមគ្នាលើតារាងច្រើន។",
    ],
    step: [
      "Select a sequence-capable engine in dialect, enter sequenceName, configure startWith, incrementBy, and cache, and leave cycle disabled unless wraparound is desired.",
      "ជ្រើសម៉ាស៊ីនដែលគាំទ្រក្នុង dialect, បំពេញ sequenceName, កំណត់ startWith, incrementBy និង cache ហើយទុក cycle បិទបើមិនចង់ឱ្យលេខវិលជុំ។",
    ],
    useCase: [
      "Create invoice_number_seq starting at 1000 with a cache of 20 so concurrent checkout workers draw invoice numbers with minimal lock contention.",
      "បង្កើត invoice_number_seq ចាប់ផ្ដើមពី 1000 និង cache 20 ដើម្បីឱ្យប្រព័ន្ធទូទាត់ច្រើនអាចដកលេខវិក្កយបត្រព្រមគ្នាដោយរលូន។",
    ],
    bestPractice: [
      "Keep NO CYCLE on business identifiers and never assume sequence values are gapless, because rolled-back transactions and server restarts consume cached numbers.",
      "ប្រើ NO CYCLE សម្រាប់លេខសម្គាល់អាជីវកម្ម ហើយកុំរំពឹងថាលេខ sequence គ្មានចន្លោះ ព្រោះការ rollback និងការចាប់ផ្ដើមម៉ាស៊ីនឡើងវិញអាចរំលងលេខ cache។",
    ],
    security: [
      "Avoid exposing raw sequential counters for security-sensitive URLs or password-reset tokens where predictable numbering enables enumeration.",
      "កុំប្រើលេខរៀង sequence ផ្ទាល់សម្រាប់ URL រសើប ឬ token ប្ដូរពាក្យសម្ងាត់ ព្រោះលេខដែលងាយទាយអាចនាំឱ្យមានការលួចស្វែងរក។",
    ],
    related: "sql-sequence-data-generator",
    errorProblem: [
      "Executing the sequence script fails or emits an unsupported-feature note when targeting MySQL or SQLite.",
      "ការដំណើរការស្គ្រីប sequence បរាជ័យ ឬបង្ហាញសារមិនគាំទ្រនៅពេលជ្រើសរើស MySQL ឬ SQLite។",
    ],
    errorCause: [
      "MySQL and SQLite do not implement standalone CREATE SEQUENCE objects, relying instead on table-scoped AUTO_INCREMENT or AUTOINCREMENT columns.",
      "MySQL និង SQLite មិនមានពាក្យបញ្ជា CREATE SEQUENCE ដាច់ដោយឡែកទេ ដោយប្រើ AUTO_INCREMENT ឬ AUTOINCREMENT ក្នុងតារាងជំនួស។",
    ],
    errorFix: [
      "Switch to MariaDB, PostgreSQL, Oracle, or SQL Server for standalone sequences, or define an AUTO_INCREMENT primary key on MySQL/SQLite tables.",
      "ប្រើ MariaDB, PostgreSQL, Oracle ឬ SQL Server សម្រាប់ sequence ដាច់ដោយឡែក ឬប្រើ AUTO_INCREMENT ក្នុងតារាងសម្រាប់ MySQL/SQLite។",
    ],
    verifyLabel: ["Create sequence and fetch its first value in PostgreSQL", "បង្កើត sequence និងសាកល្បងដកតម្លៃដំបូងក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f sequence.sql && psql -c \"SELECT nextval('invoice_number_seq');\"",
  },

  "stored-procedure-generator": {
    nameKh: "ឧបករណ៍បង្កើត Stored Procedure",
    overview: [
      "Scaffold dialect-native stored procedure templates across PostgreSQL PL/pgSQL, MySQL/MariaDB DELIMITER blocks, SQL Server T-SQL, and Oracle PL/SQL.",
      "បង្កើតគំរូ Stored Procedure តាម dialect រួមមាន PL/pgSQL របស់ PostgreSQL, DELIMITER របស់ MySQL/MariaDB, T-SQL របស់ SQL Server និង PL/SQL របស់ Oracle។",
    ],
    purpose: [
      "Encapsulate multi-step maintenance operations or batched data transitions inside the database server with typed input parameters.",
      "វេចខ្ចប់ប្រតិបត្តិការថែទាំទិន្នន័យច្រើនជំហាននៅខាងក្នុងម៉ាស៊ីនមេមូលដ្ឋានទិន្នន័យ ជាមួយប៉ារ៉ាម៉ែត្របញ្ចូលមានប្រភេទច្បាស់លាស់។",
    ],
    whenToUse: [
      "Use when scheduling nightly archival routines, batch cleanup jobs, or database-local workflows that benefit from reduced network round-trips.",
      "ប្រើពេលរៀបចំការងារផ្ទេរទិន្នន័យប្រចាំយប់ ការសម្អាតទិន្នន័យជាក្រុម ឬលំហូរការងារដែលត្រូវការកាត់បន្ថយការបញ្ជូនទិន្នន័យតាមបណ្ដាញ។",
    ],
    step: [
      "Select your engine in dialect, name the routine in procedureName, define paramName and paramType, and set targetTable to generate the procedure skeleton.",
      "ជ្រើសម៉ាស៊ីនក្នុង dialect, ដាក់ឈ្មោះក្នុង procedureName, កំណត់ paramName និង paramType ហើយបញ្ចូល targetTable ដើម្បីបង្កើតគំរូ procedure។",
    ],
    useCase: [
      "Generate an archive_old_orders(cutoff_days) procedure that marks orders older than the supplied retention window as archived.",
      "បង្កើត procedure ឈ្មោះ archive_old_orders(cutoff_days) ដើម្បីប្ដូរស្ថានភាពការបញ្ជាទិញចាស់ជាងចំនួនថ្ងៃកំណត់ទៅជា archived។",
    ],
    bestPractice: [
      "Version-control every stored procedure in repeatable migration files and add batching or row limits before running bulk updates on huge tables.",
      "រក្សាទុកកូដ stored procedure ទាំងអស់ក្នុងប្រព័ន្ធ version control និងបន្ថែមការកំណត់ចំនួនជួរដេកពេលធ្វើបច្ចុប្បន្នភាពលើតារាងធំៗ។",
    ],
    security: [
      "Avoid dynamic string concatenation inside EXECUTE statements within procedures, and prefer SECURITY INVOKER unless elevated privilege is strictly audited.",
      "ជៀសវាងការភ្ជាប់ខ្សែអក្សរ SQL ក្នុង EXECUTE ខាងក្នុង procedure ហើយប្រើ SECURITY INVOKER លុះត្រាតែមានការត្រួតពិនិត្យសិទ្ធិច្បាស់លាស់។",
    ],
    related: "transaction-query-generator",
    errorProblem: [
      "MySQL client scripts fail with a syntax error near END when executing a stored procedure containing internal semicolons.",
      "កម្មវិធី MySQL រាយការណ៍កំហុសវាក្យសម្ពន្ធក្បែរ END នៅពេលដំណើរការ stored procedure ដែលមានសញ្ញា ; ខាងក្នុង។",
    ],
    errorCause: [
      "Standard SQL clients split statements on the first semicolon unless DELIMITER // is recognized by the CLI runner or an API executes the body directly.",
      "ឧបករណ៍ CLI ខ្លះបំបែកពាក្យបញ្ជាត្រង់សញ្ញា ; ដំបូង ប្រសិនបើមិនស្គាល់ DELIMITER // ឬការដំណើរការមិនប្រើ mysql CLI។",
    ],
    errorFix: [
      "Execute DELIMITER-wrapped scripts with the native mysql CLI, or strip DELIMITER directives when running through JDBC/Node drivers.",
      "ដំណើរការស្គ្រីបមាន DELIMITER តាមរយៈ mysql CLI ផ្ទាល់ ឬដកបន្ទាត់ DELIMITER ចេញពេលដំណើរការតាម JDBC ឬ driver កម្មវិធី។",
    ],
    verifyLabel: ["Deploy and inspect stored procedure in PostgreSQL", "ដាក់ឱ្យដំណើរការ និងពិនិត្យ stored procedure ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f stored-procedure.sql && psql -c '\\df+ archive_old_orders'",
  },

  "database-function-generator": {
    nameKh: "ឧបករណ៍បង្កើត Database Function",
    overview: [
      "Author deterministic scalar SQL functions with typed parameters and return values across PostgreSQL, MySQL, MariaDB, SQL Server, and Oracle.",
      "បង្កើតអនុគមន៍ scalar SQL ប្រភេទ deterministic ដែលមានប៉ារ៉ាម៉ែត្រ និងប្រភេទលទ្ធផលច្បាស់លាស់លើ PostgreSQL, MySQL, MariaDB, SQL Server និង Oracle។",
    ],
    purpose: [
      "Centralize pure calculations—like tax rounding or currency scaling—so SQL views, reports, and queries apply identical arithmetic rules.",
      "ប្រមូលផ្ដុំរូបមន្តគណនាសុទ្ធដូចជាការគណនាពន្ធ ឬការបង្គត់លេខ ដើម្បីឱ្យគ្រប់ view និងសំណួររបាយការណ៍ប្រើច្បាប់គណនាតែមួយ។",
    ],
    whenToUse: [
      "Use when multiple queries or reporting views repeat the same numeric expression and benefit from a named, inlineable IMMUTABLE/DETERMINISTIC function.",
      "ប្រើពេលសំណួរ ឬ view ច្រើនត្រូវប្រើកន្សោមគណនាដដែលៗ ហើយត្រូវការអនុគមន៍ IMMUTABLE/DETERMINISTIC ដែលមានឈ្មោះច្បាស់លាស់។",
    ],
    step: [
      "Choose dialect, enter functionName and paramName, define returnType (such as decimal(12,2)), and set the numeric multiplier in rate.",
      "ជ្រើស dialect, បំពេញ functionName និង paramName, កំណត់ returnType (ដូចជា decimal(12,2)) ហើយបញ្ចូលមេគុណក្នុង rate។",
    ],
    useCase: [
      "Define an immutable calc_tax(amount) function with a 0.10 VAT rate so invoice views and checkout reports compute identical rounded tax amounts.",
      "បង្កើតអនុគមន៍ calc_tax(amount) ជាមួយអត្រាពន្ធ 0.10 ដើម្បីឱ្យ view វិក្កយបត្រ និងរបាយការណ៍គណនាពន្ធបង្គត់បានដូចគ្នាបេះបិទ។",
    ],
    bestPractice: [
      "Mark pure functions IMMUTABLE (PostgreSQL) or DETERMINISTIC (MySQL/Oracle) so the optimizer can fold constants and support expression indexes.",
      "កំណត់ IMMUTABLE (PostgreSQL) ឬ DETERMINISTIC (MySQL/Oracle) លើអនុគមន៍សុទ្ធ ដើម្បីឱ្យ optimizer បង្កើនល្បឿន និងគាំទ្រ expression index។",
    ],
    security: [
      "Never place data-modifying statements or external network calls inside scalar functions invoked in SELECT clauses, and pin search_path on privileged functions.",
      "កុំដាក់ពាក្យបញ្ជាកែប្រែទិន្នន័យក្នុងអនុគមន៍ scalar ដែលហៅក្នុង SELECT ហើយកំណត់ search_path ឱ្យច្បាស់លើអនុគមន៍មានសិទ្ធិខ្ពស់។",
    ],
    related: "database-function-converter",
    errorProblem: [
      "MySQL rejects CREATE FUNCTION with binary-logging error 1418 when log_bin_trust_function_creators is disabled.",
      "MySQL បដិសេធ CREATE FUNCTION ដោយបង្ហាញកំហុសលេខ 1418 ពាក់ព័ន្ធនឹង binary logging ពេលបិទ log_bin_trust_function_creators។",
    ],
    errorCause: [
      "With binary logging enabled, MySQL requires functions to declare DETERMINISTIC, NO SQL, or READS SQL DATA (or SUPER/SYSTEM_USER privileges).",
      "ពេលបើក binary logging ប្រព័ន្ធ MySQL តម្រូវឱ្យអនុគមន៍ប្រកាស DETERMINISTIC, NO SQL ឬ READS SQL DATA ឱ្យបានត្រឹមត្រូវ។",
    ],
    errorFix: [
      "Keep the generated DETERMINISTIC characteristic, add NO SQL if no tables are read, or have a DBA grant the appropriate routine privilege.",
      "រក្សាពាក្យគន្លឹះ DETERMINISTIC បន្ថែម NO SQL បើមិនអានតារាង ឬស្នើ DBA ផ្ដល់សិទ្ធិបង្កើតអនុគមន៍។",
    ],
    verifyLabel: ["Install and evaluate the SQL function in PostgreSQL", "ដំឡើង និងសាកល្បងគណនាអនុគមន៍ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f function.sql && psql -c 'SELECT calc_tax(125.00);'",
  },

  "trigger-generator": {
    nameKh: "ឧបករណ៍បង្កើត Trigger",
    overview: [
      "Generate row-level database triggers—including PostgreSQL trigger functions, MySQL SET NEW blocks, SQLite AFTER triggers, Oracle :NEW, and SQL Server inserted joins.",
      "បង្កើត Trigger កម្រិតជួរដេកតាមម៉ាស៊ីន រួមទាំង trigger function របស់ PostgreSQL, SET NEW របស់ MySQL, AFTER trigger របស់ SQLite និង T-SQL inserted join។",
    ],
    purpose: [
      "Automate updated_at timestamp maintenance or row-level audit hooks consistently no matter which client or migration script modifies a table.",
      "ធ្វើស្វ័យប្រវត្តិកម្មការកែប្រែពេលវេលា updated_at ឬការកត់ត្រាសវនកម្ម មិនថាកម្មវិធី ឬស្គ្រីបណាជាអ្នកកែប្រែតារាងឡើយ។",
    ],
    whenToUse: [
      "Reach for triggers when every UPDATE, INSERT, or DELETE must stamp audit columns reliably even during manual support hotfixes.",
      "ប្រើ trigger នៅពេលរាល់ UPDATE, INSERT ឬ DELETE ត្រូវតែកត់ត្រាពេលវេលា ឬសវនកម្មជាប្រចាំ សូម្បីពេលកែទិន្នន័យដោយផ្ទាល់។",
    ],
    step: [
      "Select dialect, set triggerName and tableName, pick timing (BEFORE or AFTER) and event (UPDATE, INSERT, or DELETE), and enter the target timestampColumn.",
      "ជ្រើស dialect, កំណត់ triggerName និង tableName, ជ្រើស timing (BEFORE ឬ AFTER) និង event ព្រមទាំងបញ្ចូលឈ្មោះជួរឈរក្នុង timestampColumn។",
    ],
    useCase: [
      "Attach trg_orders_updated_at BEFORE UPDATE on orders so modified records automatically refresh updated_at without relying on ORM hooks.",
      "ភ្ជាប់ trg_orders_updated_at ប្រភេទ BEFORE UPDATE លើតារាង orders ដើម្បីអាប់ដេត updated_at ដោយស្វ័យប្រវត្តិដោយមិនពឹងតែលើ ORM។",
    ],
    bestPractice: [
      "Keep trigger bodies tiny, deterministic, and side-effect free; avoid firing recursive updates on the same table without a guard condition.",
      "រក្សាកូដក្នុង trigger ឱ្យខ្លី និងលឿន ព្រមទាំងជៀសវាងការបង្កើតរង្វិលជុំ recursive update លើតារាងដដែលដោយគ្មានលក្ខខណ្ឌបញ្ឈប់។",
    ],
    security: [
      "Review trigger ownership and privileges carefully because triggers run on every matching DML operation and can mask unexpected writes if undocumented.",
      "ពិនិត្យសិទ្ធិ និងម្ចាស់ trigger ឱ្យច្បាស់ ព្រោះ trigger ដំណើរការលើរាល់ប្រតិបត្តិការ DML ដែលត្រូវគ្នា ហើយត្រូវកត់ត្រាឯកសារជានិច្ច។",
    ],
    related: "sql-audit-configuration-generator",
    errorProblem: [
      "An AFTER UPDATE trigger on SQLite or SQL Server loops infinitely or raises a maximum recursion depth error.",
      "Trigger ប្រភេទ AFTER UPDATE លើ SQLite ឬ SQL Server រត់វិលជុំគ្មានទីបញ្ចប់ ឬបង្ហាញកំហុសលើសជម្រៅ recursion។",
    ],
    errorCause: [
      "Updating the same table inside an AFTER UPDATE trigger re-fires the trigger when recursive triggers are enabled in database settings.",
      "ការធ្វើ UPDATE លើតារាងដដែលនៅខាងក្នុង AFTER UPDATE trigger នឹងបញ្ឆេះ trigger ម្ដងទៀតពេលប្រព័ន្ធបើក recursive triggers។",
    ],
    errorFix: [
      "Add a WHEN / UPDATE(col) guard excluding timestampColumn changes, or use a BEFORE UPDATE trigger on PostgreSQL, MySQL, and Oracle.",
      "បន្ថែមលក្ខខណ្ឌ WHEN ដើម្បីរំលងពេលកែតែ timestampColumn ឬប្រើ BEFORE UPDATE លើ PostgreSQL, MySQL និង Oracle។",
    ],
    verifyLabel: ["Install trigger and verify firing in PostgreSQL", "ដំឡើង trigger និងផ្ទៀងផ្ទាត់ការដំណើរការក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f trigger.sql && psql -c '\\d orders'",
  },

  "temporary-table-generator": {
    nameKh: "ឧបករណ៍បង្កើត Temporary Table",
    overview: [
      "Generate session-scoped temporary table DDL handling PostgreSQL ON COMMIT modes, Oracle GLOBAL TEMPORARY TABLEs, and SQL Server #temp syntax.",
      "បង្កើត DDL សម្រាប់តារាងបណ្ដោះអាសន្នតាម session ដោយគាំទ្រ ON COMMIT របស់ PostgreSQL, GLOBAL TEMPORARY TABLE របស់ Oracle និង #temp របស់ SQL Server។",
    ],
    purpose: [
      "Stage intermediate ETL calculations or multi-query batch sets in isolated per-session storage without polluting permanent schemas.",
      "ផ្ទុកលទ្ធផលគណនាបណ្ដោះអាសន្នសម្រាប់ ETL ឬសំណួរច្រើនជំហានដាច់ដោយឡែកតាម session ដោយមិនធ្វើឱ្យ schema អចិន្ត្រៃយ៍រញ៉េរញ៉ៃ។",
    ],
    whenToUse: [
      "Prefer a temporary table over a CTE when intermediate rows must be indexed, analyzed, or reused across multiple statements in one transaction.",
      "ប្រើតារាងបណ្ដោះអាសន្នជំនួស CTE នៅពេលត្រូវការដាក់សន្ទស្សន៍ វិភាគស្ថិតិ ឬប្រើលទ្ធផលកណ្ដាលឡើងវិញលើពាក្យបញ្ជាច្រើន។",
    ],
    step: [
      "Pick dialect, enter tableName, define one column per line inside columns, and choose onCommit behavior (DROP, DELETE ROWS, or PRESERVE ROWS).",
      "ជ្រើស dialect, បំពេញ tableName, កំណត់ជួរឈរមួយក្នុងមួយបន្ទាត់ក្នុង columns ហើយជ្រើសឥរិយាបថពេល commit ក្នុង onCommit។",
    ],
    useCase: [
      "Create tmp_order_totals with ON COMMIT DROP inside a monthly billing reconciliation script so staged sums vanish automatically when the transaction finishes.",
      "បង្កើត tmp_order_totals ជាមួយ ON COMMIT DROP ក្នុងស្គ្រីបផ្ទៀងផ្ទាត់វិក្កយបត្រប្រចាំខែ ដើម្បីឱ្យតារាងលុបចោលដោយស្វ័យប្រវត្តិពេលចប់ transaction។",
    ],
    bestPractice: [
      "Choose ON COMMIT DROP or ON COMMIT DELETE ROWS when running behind transaction-mode connection poolers like PgBouncer so pooled sessions never leak stale temp tables.",
      "ប្រើ ON COMMIT DROP ឬ DELETE ROWS ពេលដំណើរការក្រោយ connection pool ដូច PgBouncer ដើម្បីកុំឱ្យសល់តារាងបណ្ដោះអាសន្នឆ្លង session។",
    ],
    security: [
      "Avoid writing sensitive customer data into shared global temp tables (##temp on SQL Server) that other database sessions could inspect.",
      "ជៀសវាងសរសេរទិន្នន័យរសើបរបស់អតិថិជនចូល global temp table (ដូចជា ##temp លើ SQL Server) ដែល session ផ្សេងអាចមើលឃើញ។",
    ],
    related: "cte-query-generator",
    errorProblem: [
      "PostgreSQL raises an error stating that the temporary table does not exist on the very next statement after creation.",
      "PostgreSQL រាយការណ៍ថារកមិនឃើញតារាងបណ្ដោះអាសន្នភ្លាមៗនៅពាក្យបញ្ជាបន្ទាប់ពីបង្កើត។",
    ],
    errorCause: [
      "When onCommit is set to DROP in autocommit mode, PostgreSQL commits immediately after CREATE TEMPORARY TABLE and drops the table at once.",
      "នៅពេលកំណត់ onCommit ជា DROP ក្នុងរបៀប autocommit ប្រព័ន្ធ PostgreSQL ធ្វើ commit ភ្លាមៗ ហើយលុបតារាងនោះចោលតែម្ដង។",
    ],
    errorFix: [
      "Wrap creation and downstream queries inside an explicit BEGIN ... COMMIT transaction block, or switch onCommit to PRESERVE ROWS for session-long usage.",
      "ដាក់ការបង្កើត និងសំណួរប្រើប្រាស់ក្នុងប្លុក BEGIN ... COMMIT តែមួយ ឬប្ដូរ onCommit ទៅ PRESERVE ROWS បើប្រើពេញ session។",
    ],
    verifyLabel: [
      "Test temporary table lifecycle inside a PostgreSQL transaction",
      "សាកល្បងវដ្ដជីវិតតារាងបណ្ដោះអាសន្នក្នុង transaction PostgreSQL",
    ],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -c 'BEGIN;' -f temp-table.sql -c 'SELECT * FROM tmp_order_totals; COMMIT;'",
  },

  "table-partition-generator": {
    nameKh: "ឧបករណ៍បង្កើត Table Partition",
    overview: [
      "Generate declarative RANGE, LIST, and HASH partitioned table DDL with starter child partitions tailored for PostgreSQL and MySQL/MariaDB.",
      "បង្កើត DDL សម្រាប់តារាងបែងចែក Partition ប្រភេទ RANGE, LIST និង HASH រួមទាំង partition កូនគំរូសម្រាប់ PostgreSQL និង MySQL/MariaDB។",
    ],
    purpose: [
      "Keep multi-hundred-million-row event and audit tables fast by enabling partition pruning and instant retention drops instead of slow DELETE sweeps.",
      "រក្សាល្បឿនតារាងព្រឹត្តិការណ៍ និងសវនកម្មដែលមានរាប់រយលានជួរដេក តាមរយៈ partition pruning និងការលុបទិន្នន័យចាស់ភ្លាមៗដោយ DROP PARTITION។",
    ],
    whenToUse: [
      "Use when time-series logs, telemetry events, or regional tenant datasets grow large enough that vacuum, backups, and index maintenance slow down.",
      "ប្រើពេលតារាង log តាមពេលវេលា ឬទិន្នន័យតាមតំបន់ធំឡើង រហូតធ្វើឱ្យ vacuum, backup និងសន្ទស្សន៍ចាប់ផ្ដើមយឺត។",
    ],
    step: [
      "Select dialect, specify tableName, pick a partitioning method in strategy (RANGE, LIST, or HASH), and enter the routing key inside partitionColumn.",
      "ជ្រើស dialect, បំពេញ tableName, ជ្រើសយុទ្ធសាស្ត្របែងចែកក្នុង strategy (RANGE, LIST ឬ HASH) ហើយបញ្ចូលជួរឈរសោក្នុង partitionColumn។",
    ],
    useCase: [
      "Partition an events table by RANGE on created_at into monthly child tables so 12-month retention retires expired partitions in milliseconds.",
      "បែងចែកតារាង events តាម RANGE លើ created_at ជាតារាងប្រចាំខែ ដើម្បីលុបទិន្នន័យហួសកាលកំណត់ 12 ខែបានក្នុងរយៈពេលមួយពព្រិចភ្នែក។",
    ],
    bestPractice: [
      "Include partitionColumn in the primary key and every unique constraint, and automate creating future partitions well ahead of month rollover.",
      "ដាក់ partitionColumn ចូលក្នុង primary key និង unique constraint ទាំងអស់ ហើយបង្កើត partition ខែបន្ទាប់ទុកជាមុនដោយស្វ័យប្រវត្តិ។",
    ],
    security: [
      "Ensure Row-Level Security policies and archive encryption settings apply uniformly across newly attached child partitions.",
      "ធានាថាគោលការណ៍ Row-Level Security និងការអ៊ិនគ្រីបត្រូវបានអនុវត្តស្មើគ្នាលើគ្រប់ partition កូនដែលបន្ថែមថ្មី។",
    ],
    related: "sql-partition-recommendation-tool",
    errorProblem: [
      "INSERT fails with a no-partition-found error when a row's partitionColumn value falls outside all defined partition bounds.",
      "ការបញ្ចូលទិន្នន័យ INSERT បរាជ័យ ដោយសារតម្លៃក្នុង partitionColumn ស្ថិតនៅក្រៅដែនកំណត់នៃ partition ដែលមានស្រាប់។",
    ],
    errorCause: [
      "No child partition covers the incoming date or region value, and no DEFAULT partition exists to catch unexpected keys.",
      "មិនទាន់មាន partition កូនគ្របដណ្ដប់កាលបរិច្ឆេទ ឬតំបន់ថ្មីនោះ ហើយក៏គ្មាន DEFAULT partition សម្រាប់ទទួលតម្លៃលើសដែនដែរ។",
    ],
    errorFix: [
      "Pre-create upcoming range partitions via a scheduled job (such as pg_partman) or attach a DEFAULT partition as a safety net.",
      "បង្កើត partition ជួរខាងមុខទុកជាមុនតាមការងារកំណត់ពេល (ដូចជា pg_partman) ឬបង្កើត DEFAULT partition ជាសំណាញ់សុវត្ថិភាព។",
    ],
    verifyLabel: ["Create partitioned table and inspect child partitions", "បង្កើតតារាង partition និងពិនិត្យតារាងកូនក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f partition.sql && psql -c '\\d+ events'",
  },

  "database-migration-generator": {
    nameKh: "ឧបករណ៍បង្កើត Database Migration",
    overview: [
      "Emit versioned Flyway-compatible migration SQL files containing transactional UP steps and commented DOWN rollback templates.",
      "បង្កើតឯកសារ SQL migration តាមលេខកំណែដែលឆបគ្នាជាមួយ Flyway ដោយមានផ្នែក UP ក្នុង transaction និងគំរូ rollback DOWN ដែលដាក់ជាមតិយោបល់។",
    ],
    purpose: [
      "Standardize schema evolution across developer laptops, CI pipelines, and production deployments with repeatable naming and rollback planning.",
      "រៀបចំស្ដង់ដារការវិវត្ត schema លើម៉ាស៊ីនអ្នកអភិវឌ្ឍន៍ បំពង់ CI និងប្រព័ន្ធផលិតកម្ម ដោយមានឈ្មោះឯកសារ និងផែនការ rollback ច្បាស់លាស់។",
    ],
    whenToUse: [
      "Use whenever introducing a new column or schema change that must travel through Git pull requests and automated migration runners.",
      "ប្រើរាល់ពេលបន្ថែមជួរឈរថ្មី ឬកែប្រែ schema ដែលត្រូវឆ្លងកាត់ Git pull request និងកម្មវិធីដំណើរការ migration ស្វ័យប្រវត្តិ។",
    ],
    step: [
      "Choose dialect, enter a version prefix in migrationVersion and snake_case label in description, then fill tableName, columnName, and columnType.",
      "ជ្រើស dialect, បញ្ចូលលេខកំណែក្នុង migrationVersion និងឈ្មោះខ្លីក្នុង description រួចបំពេញ tableName, columnName និង columnType។",
    ],
    useCase: [
      "Generate V20261223_01__add_customer_phone.sql adding a nullable varchar(32) phone column to customers with a reviewed rollback template.",
      "បង្កើតឯកសារ V20261223_01__add_customer_phone.sql ដើម្បីបន្ថែមជួរឈរ phone ប្រភេទ varchar(32) លើតារាង customers ភ្ជាប់គំរូ rollback។",
    ],
    bestPractice: [
      "Never edit a migration file after it has executed in staging or production; always author a new forward version to preserve checksum history.",
      "កុំកែសម្រួលឯកសារ migration ដែលបានដំណើរការរួចលើ staging ឬផលិតកម្ម ត្រូវបង្កើតឯកសារកំណែថ្មីជានិច្ចដើម្បីរក្សា checksum។",
    ],
    security: [
      "Keep rollback DROP statements commented until reviewed, and run migrations under a dedicated schema-owner role separate from the runtime app user.",
      "ទុកពាក្យបញ្ជា DROP ក្នុងផ្នែក rollback ជាមតិយោបល់សិនរហូតដល់មានការពិនិត្យ ហើយដំណើរការ migration ដោយ role ដាច់ដោយឡែកពីកម្មវិធី។",
    ],
    related: "sql-migration-validator",
    errorProblem: [
      "Flyway or your CI migration runner halts with a checksum mismatch or implicit-commit warning on MySQL.",
      "Flyway ឬកម្មវិធី migration បញ្ឈប់ដំណើរការ ដោយសារ checksum មិនត្រូវគ្នា ឬការព្រមានអំពី implicit commit លើ MySQL។",
    ],
    errorCause: [
      "Modifying an already-applied migration script invalidates its stored checksum, while MySQL DDL implicitly commits even inside BEGIN/COMMIT.",
      "ការកែឯកសារ migration ដែលបានរត់រួចធ្វើឱ្យខុស checksum ខណៈ DDL លើ MySQL ធ្វើ commit ដោយស្វ័យប្រវត្តិទោះស្ថិតក្នុង BEGIN/COMMIT ក៏ដោយ។",
    ],
    errorFix: [
      "Create a fresh timestamped migrationVersion file for corrective changes, and test every migration on a fresh database snapshot in CI.",
      "បង្កើតឯកសារ migrationVersion ថ្មីសម្រាប់ការកែតម្រូវ ហើយសាកល្បង migration ទាំងអស់លើទិន្នន័យគំរូថ្មីក្នុង CI។",
    ],
    verifyLabel: ["Dry-run the UP migration script on PostgreSQL", "សាកល្បងដំណើរការស្គ្រីប migration លើ PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f V20261223_01__add_customer_phone.sql && psql -c '\\d customers'",
  },

  "sql-to-json": {
    nameKh: "បម្លែង SQL ទៅជា JSON",
    overview: [
      "Extract structured JSON arrays or table-keyed object maps directly from SQL INSERT value tuples or CREATE TABLE column definitions.",
      "ស្រង់ទិន្នន័យ JSON ជាបញ្ជី array ឬ object តាមឈ្មោះតារាងដោយផ្ទាល់ពីពាក្យបញ្ជា SQL INSERT ឬនិយមន័យជួរឈរ CREATE TABLE។",
    ],
    purpose: [
      "Turn database seed dumps and DDL scripts into clean JSON payloads ready for REST API mocks, frontend fixtures, and automated test suites.",
      "ប្រែក្លាយឯកសារ SQL seed និង DDL ទៅជាទិន្នន័យ JSON ស្អាតសម្រាប់សាកល្បង REST API, ទិន្នន័យផ្នែកមុខ និងតេស្តស្វ័យប្រវត្តិ។",
    ],
    whenToUse: [
      "Use when converting SQL fixture dumps into JSON seed files for Node.js, Playwright mocks, or NoSQL document imports.",
      "ប្រើពេលត្រូវការបម្លែងទិន្នន័យ SQL ទៅជាឯកសារ JSON សម្រាប់ Node.js, ការសាកល្បង Playwright ឬនាំចូលមូលដ្ឋានទិន្នន័យ NoSQL។",
    ],
    step: [
      "Supply your SQL INSERT rows or DDL schema in source, confirm the engine grammar via dialect, and tune JSON spacing with indent.",
      "ផ្ដល់ជួរដេក SQL INSERT ឬ DDL schema ក្នុង source, បញ្ជាក់ម៉ាស៊ីន SQL ក្នុង dialect ហើយកែសម្រួលចន្លោះ JSON តាម indent។",
    ],
    useCase: [
      "Convert a PostgreSQL seed script containing sample customers and orders into a formatted JSON fixture consumed by Jest integration tests.",
      "បម្លែងស្គ្រីប seed PostgreSQL ដែលមានអតិថិជន និងការបញ្ជាទិញគំរូ ទៅជាឯកសារ JSON សម្រាប់តេស្ត Jest។",
    ],
    bestPractice: [
      "Include explicit column lists in your INSERT INTO statements so emitted JSON keys carry real column names rather than fallback col_1 labels.",
      "បញ្ជាក់ឈ្មោះជួរឈរឱ្យច្បាស់ក្នុង INSERT INTO ដើម្បីឱ្យសោ JSON ប្រើឈ្មោះជួរឈរពិត ជំនួសឈ្មោះជំនួស col_1។",
    ],
    security: [
      "Scrub real customer emails, phone numbers, and tokens from SQL dumps before exporting JSON into shared Git repositories or frontend mocks.",
      "លុប ឬបិទបាំងអ៊ីមែល លេខទូរស័ព្ទ និង token ពិតពីឯកសារ SQL មុននាំចេញ JSON ចូលក្នុង Git ឬទិន្នន័យសាកល្បងសាធារណៈ។",
    ],
    related: "json-to-sql",
    errorProblem: [
      "Conversion stops with a no-convertible-SQL error even though the editor contains SQL queries.",
      "ការបម្លែងបរាជ័យដោយបង្ហាញថាគ្មានទិន្នន័យ SQL អាចបម្លែងបាន ទោះបីជាក្នុងប្រអប់មានកូដ SQL ក៏ដោយ។",
    ],
    errorCause: [
      "The input contains only SELECT, UPDATE, or comments without any INSERT INTO ... VALUES tuples or CREATE TABLE column definitions.",
      "អត្ថបទបញ្ចូលមានតែ SELECT, UPDATE ឬមតិយោបល់ ដោយគ្មានពាក្យបញ្ជា INSERT INTO ... VALUES ឬ CREATE TABLE ឡើយ។",
    ],
    errorFix: [
      "Provide at least one INSERT INTO statement with VALUES rows or a CREATE TABLE DDL block in source, then run again.",
      "បញ្ចូលពាក្យបញ្ជា INSERT INTO មាន VALUES ឬ CREATE TABLE យ៉ាងតិចមួយក្នុង source រួចដំណើរការម្ដងទៀត។",
    ],
    verifyLabel: ["Validate exported JSON structure with jq", "ផ្ទៀងផ្ទាត់ទម្រង់ JSON ដែលបាននាំចេញដោយ jq"],
    verifyCommand: "jq 'length' sql-data.json",
  },

  "json-to-sql": {
    nameKh: "បម្លែង JSON ទៅជា SQL",
    overview: [
      "Transform JSON objects or record arrays into dialect-quoted CREATE TABLE, multi-row INSERT, or keyed UPDATE SQL scripts.",
      "បម្លែង JSON object ឬបញ្ជី array ទៅជាស្គ្រីប SQL ប្រភេទ CREATE TABLE, INSERT ច្រើនជួរ ឬ UPDATE មានលក្ខខណ្ឌ WHERE ត្រឹមត្រូវតាម dialect។",
    ],
    purpose: [
      "Accelerate ingesting REST API payloads, webhook snapshots, or configuration arrays into relational tables with safe literal escaping.",
      "ពន្លឿនការនាំចូលទិន្នន័យពី REST API, webhook ឬឯកសារ JSON ចូលតារាងទំនាក់ទំនងដោយការពារសញ្ញាសម្រង់យ៉ាងត្រឹមត្រូវ។",
    ],
    whenToUse: [
      "Open this converter when loading API export arrays into a SQL database, drafting a table schema from sample JSON, or building keyed batch updates.",
      "ប្រើឧបករណ៍នេះពេលត្រូវនាំចូលទិន្នន័យ JSON ពី API ចូលមូលដ្ឋានទិន្នន័យ បង្កើតតារាងពីគំរូ JSON ឬសរសេរ UPDATE ជាក្រុម។",
    ],
    step: [
      "Paste JSON into input, choose statement (create, insert, or update), pick dialect and table, and adjust primaryKey, varchar, multiRow, or keys as required.",
      "បិទភ្ជាប់ JSON ក្នុង input, ជ្រើស statement (create, insert ឬ update), កំណត់ dialect និង table រួចកែ primaryKey, varchar, multiRow ឬ keys តាមត្រូវការ។",
    ],
    useCase: [
      "Turn a JSON array of partner catalog products into PostgreSQL CREATE TABLE DDL and batched INSERT statements for staging import.",
      "បម្លែងបញ្ជី JSON នៃផលិតផលដៃគូ ទៅជា CREATE TABLE និងពាក្យបញ្ជា INSERT សម្រាប់នាំចូល PostgreSQL លើ staging។",
    ],
    bestPractice: [
      "Inspect inferred column types and string lengths on CREATE TABLE output—especially monetary decimals and timestamps—before applying to production.",
      "ពិនិត្យប្រភេទជួរឈរ និងប្រវែងអក្សរដែលសន្និដ្ឋានក្នុង CREATE TABLE ជាពិសេសលេខទសភាគ និងកាលបរិច្ឆេទ មុនអនុវត្តលើផលិតកម្ម។",
    ],
    security: [
      "Never generate UPDATE statements without explicit keys; always review emitted WHERE clauses and run scripts inside a transaction.",
      "កុំបង្កើតពាក្យបញ្ជា UPDATE ដោយគ្មានជួរឈរ keys ច្បាស់លាស់ ហើយពិនិត្យឃ្លា WHERE និងសាកល្បងក្នុង transaction ជានិច្ច។",
    ],
    related: "sql-to-json",
    errorProblem: [
      "Generating UPDATE SQL fails with a keys-required or missing-key error on one or more JSON records.",
      "ការបង្កើត SQL UPDATE បរាជ័យដោយប្រព័ន្ធទាមទារជួរឈរ keys ឬរកមិនឃើញតម្លៃសោលើជួរដេកណាមួយ។",
    ],
    errorCause: [
      "UPDATE mode refuses to emit condition-less statements when keys is blank, references an absent property, or encounters a null key value.",
      "របៀប UPDATE មិនបង្កើតពាក្យបញ្ជាគ្មាន WHERE ទេ ប្រសិនបើ keys ទទេ ខុសឈ្មោះវាល JSON ឬមានតម្លៃ null ក្នុងជួរដេក។",
    ],
    errorFix: [
      "Specify one or more non-null identifier fields (such as id) in keys and verify every JSON object includes that property.",
      "បញ្ចូលឈ្មោះវាលសម្គាល់ដែលមិនទទេ (ដូចជា id) ក្នុង keys ហើយផ្ទៀងផ្ទាត់ថាគ្រប់ JSON object មានវាលនោះ។",
    ],
    verifyLabel: ["Load generated SQL statements into a SQLite sandbox", "សាកល្បងដំណើរការ SQL ដែលបានបង្កើតក្នុង SQLite"],
    verifyCommand: "sqlite3 /tmp/json-import.db < create-table.sql && sqlite3 /tmp/json-import.db < insert.sql",
  },

  "sql-to-xml": {
    nameKh: "បម្លែង SQL ទៅជា XML",
    overview: [
      "Serialize SQL INSERT rows or DDL schema metadata into well-formed UTF-8 XML documents with escaped entities and nil attributes for NULLs.",
      "បម្លែងជួរដេក SQL INSERT ឬព័ត៌មានរចនាសម្ព័ន្ធ DDL ទៅជាឯកសារ XML ប្រភេទ UTF-8 ត្រឹមត្រូវ ដោយការពារតួអក្សរពិសេស និងសម្គាល់ nil សម្រាប់ NULL។",
    ],
    purpose: [
      "Export relational records for enterprise SOAP services, legacy ERP batch loaders, and XML-based regulatory reporting pipelines.",
      "នាំចេញទិន្នន័យតារាងសម្រាប់សេវា SOAP សហគ្រាស ប្រព័ន្ធ ERP ចាស់ និងបំពង់របាយការណ៍ផ្លូវច្បាប់ដែលតម្រូវឯកសារ XML។",
    ],
    whenToUse: [
      "Choose this converter when downstream accounting, banking, or government interfaces require structured XML envelopes from SQL dumps.",
      "ប្រើឧបករណ៍នេះនៅពេលប្រព័ន្ធគណនេយ្យ ធនាគារ ឬស្ថាប័នរដ្ឋតម្រូវឱ្យផ្ញើឯកសារ XML ពីទិន្នន័យ SQL។",
    ],
    step: [
      "Supply INSERT or CREATE TABLE statements in source, pick your source engine under dialect, and customize the outer XML tag inside rootElement.",
      "បញ្ចូលពាក្យបញ្ជា INSERT ឬ CREATE TABLE ក្នុង source, ជ្រើសម៉ាស៊ីនក្នុង dialect ហើយកំណត់ឈ្មោះស្លាកខាងក្រៅក្នុង rootElement។",
    ],
    useCase: [
      "Wrap exported invoice rows under a custom <export> root element so a partner B2B gateway validates and ingests the batch cleanly.",
      "វេចខ្ចប់ជួរដេកវិក្កយបត្រក្នុងស្លាក <export> ដើម្បីឱ្យប្រព័ន្ធ B2B របស់ដៃគូអាចផ្ទៀងផ្ទាត់ និងនាំចូលបានដោយរលូន។",
    ],
    bestPractice: [
      "Keep column names alphanumeric with underscores so XML element tags stay valid without falling back to sanitized underscores.",
      "ប្រើឈ្មោះជួរឈរជាអក្សរ និងលេខភ្ជាប់សញ្ញា _ ដើម្បីឱ្យឈ្មោះស្លាក XML ត្រឹមត្រូវតាមស្ដង់ដារដោយមិនបាច់បម្លែងតួអក្សរ។",
    ],
    security: [
      "Configure downstream XML parsers to disable external entities (XXE) and DTD expansion whenever consuming exported XML files.",
      "កំណត់កម្មវិធីអាន XML ខាងទទួលឱ្យបិទ external entities (XXE) និង DTD ជានិច្ច រាល់ពេលនាំចូលឯកសារ XML។",
    ],
    related: "xml-to-sql",
    errorProblem: [
      "An external XML validator rejects the exported file because an element tag begins with a digit or reserved xml prefix.",
      "កម្មវិធីផ្ទៀងផ្ទាត់ XML បដិសេធឯកសារ ដោយសារឈ្មោះស្លាកចាប់ផ្ដើមដោយលេខ ឬបុព្វបទ xml ដែលបម្រុងទុក។",
    ],
    errorCause: [
      "XML 1.0 element names cannot start with digits, so numeric-leading table or column names produce invalid element names.",
      "ស្ដង់ដារ XML 1.0 ហាមឃាត់ឈ្មោះស្លាកចាប់ផ្ដើមដោយលេខ ដូច្នេះឈ្មោះតារាង ឬជួរឈរផ្ដើមដោយលេខនឹងមិនត្រឹមត្រូវ។",
    ],
    errorFix: [
      "Use letter-prefixed identifiers for rootElement, tables, and columns, then verify well-formedness with xmllint.",
      "ប្រើឈ្មោះដែលចាប់ផ្ដើមដោយអក្សរសម្រាប់ rootElement តារាង និងជួរឈរ រួចផ្ទៀងផ្ទាត់ដោយ xmllint។",
    ],
    verifyLabel: ["Check XML well-formedness using xmllint", "ផ្ទៀងផ្ទាត់ទម្រង់ XML ដោយ xmllint"],
    verifyCommand: "xmllint --noout sql-data.xml",
  },

  "sql-to-yaml": {
    nameKh: "បម្លែង SQL ទៅជា YAML",
    overview: [
      "Convert SQL INSERT row sets or CREATE TABLE column metadata into clean, human-readable two-space indented YAML documents.",
      "បម្លែងទិន្នន័យ SQL INSERT ឬព័ត៌មានជួរឈរ CREATE TABLE ទៅជាឯកសារ YAML ស្អាត ងាយអាន និងចូលបន្ទាត់ 2 ចន្លោះ។",
    ],
    purpose: [
      "Produce concise, diff-friendly YAML fixtures for Ruby on Rails, Symfony, Kubernetes ConfigMaps, and CI pipeline test data.",
      "បង្កើតទិន្នន័យគំរូ YAML សង្ខេប និងងាយប្រៀបធៀប diff សម្រាប់ Ruby on Rails, Symfony, Kubernetes ConfigMap និងតេស្ត CI។",
    ],
    whenToUse: [
      "Reach for YAML output when migrating reference lookup tables into GitOps configuration repositories or readable test fixture suites.",
      "ប្រើលទ្ធផល YAML ពេលផ្ទេរតារាងកំណត់រចនាសម្ព័ន្ធចូលក្នុង GitOps ឬរៀបចំឯកសារទិន្នន័យសាកល្បងដែលងាយអាន។",
    ],
    step: [
      "Drop SQL seed rows or table definitions into source and pick the matching SQL flavor in dialect to generate table-keyed YAML.",
      "ដាក់ជួរដេក SQL seed ឬនិយមន័យតារាងក្នុង source ហើយជ្រើសប្រភេទ SQL ក្នុង dialect ដើម្បីបង្កើត YAML តាមឈ្មោះតារាង។",
    ],
    useCase: [
      "Export a shipping_zones lookup table from SQL inserts into a YAML file committed alongside Helm values for environment configuration.",
      "នាំចេញតារាង shipping_zones ពី SQL INSERT ទៅជាឯកសារ YAML សម្រាប់រក្សាទុកជាមួយ Helm values ក្នុងការកំណត់បរិស្ថាន។",
    ],
    bestPractice: [
      "Verify string values like 'yes', 'no', or leading-zero postal codes remain quoted when loading YAML under older YAML 1.1 parsers.",
      "ពិនិត្យតម្លៃអក្សរដូចជា 'yes', 'no' ឬលេខកូដមានលេខ 0 ខាងមុខឱ្យស្ថិតក្នុងសញ្ញាសម្រង់ពេលប្រើកម្មវិធីអាន YAML 1.1។",
    ],
    security: [
      "Always parse exported YAML files with safe loaders (such as yaml.safe_load) and exclude secrets or credentials from checked-in fixtures.",
      "ប្រើ safe loader (ដូចជា yaml.safe_load) ជានិច្ចពេលអាន YAML ហើយកុំដាក់ពាក្យសម្ងាត់ ឬកូនសោសម្ងាត់ក្នុងឯកសារទិន្នន័យគំរូ។",
    ],
    related: "yaml-to-sql",
    errorProblem: [
      "A downstream YAML parser misinterprets numeric-looking strings or fails on unquoted special characters after manual edits.",
      "កម្មវិធីអាន YAML ខាងទទួលបកស្រាយខ្សែអក្សរជាលេខខុស ឬរាយការណ៍កំហុសលើតួអក្សរពិសេសក្រោយការកែសម្រួលដោយដៃ។",
    ],
    errorCause: [
      "YAML 1.1 treats unquoted booleans or sexagesimal strings specially, and manual edits easily break two-space block indentation.",
      "YAML 1.1 បកស្រាយពាក្យខ្លះជា boolean ដោយស្វ័យប្រវត្តិ ហើយការកែដោយដៃងាយធ្វើឱ្យខុសកម្រិតចូលបន្ទាត់។",
    ],
    errorFix: [
      "Regenerate directly from SQL without manual spacing edits and validate the output using Python PyYAML safe_load.",
      "បង្កើតឡើងវិញផ្ទាល់ពី SQL ដោយមិនកែចន្លោះដោយដៃ រួចផ្ទៀងផ្ទាត់លទ្ធផលដោយ Python PyYAML safe_load។",
    ],
    verifyLabel: ["Parse and validate YAML output with Python", "ផ្ទៀងផ្ទាត់ទម្រង់ YAML ដោយ Python"],
    verifyCommand: "python3 -c \"import yaml; data = yaml.safe_load(open('sql-data.yaml')); print(list(data.keys()))\"",
  },

  "sql-to-csv": {
    nameKh: "បម្លែង SQL ទៅជា CSV",
    overview: [
      "Convert SQL INSERT tuples or DDL schema tables into RFC 4180 CSV files with built-in spreadsheet formula-injection neutralization.",
      "បម្លែងជួរដេក SQL INSERT ឬតារាងរចនាសម្ព័ន្ធ DDL ទៅជាឯកសារ CSV តាមស្ដង់ដារ RFC 4180 ដែលមានការការពារការចាក់រូបមន្តសៀវភៅបញ្ជី។",
    ],
    purpose: [
      "Deliver portable flat-file exports for finance analysts, BI ingestion tools, and spreadsheet reviews without connecting directly to production.",
      "បង្កើតឯកសារ CSV ងាយចែករំលែកសម្រាប់អ្នកវិភាគហិរញ្ញវត្ថុ ឧបករណ៍ BI និងការពិនិត្យក្នុងសៀវភៅបញ្ជីដោយមិនបាច់ភ្ជាប់ផ្ទាល់ប្រព័ន្ធផលិតកម្ម។",
    ],
    whenToUse: [
      "Use when extracting tabular rows from a SQL dump into CSV for quick spreadsheet inspection, pandas analysis, or bulk loader imports.",
      "ប្រើពេលស្រង់ជួរដេកពីឯកសារ SQL ជា CSV ដើម្បីពិនិត្យក្នុងសៀវភៅបញ្ជី វិភាគដោយ pandas ឬនាំចូលប្រព័ន្ធផ្សេង។",
    ],
    step: [
      "Paste SQL INSERT or CREATE TABLE statements in source, select dialect, and keep protectFormulas checked so cells starting with =, +, -, or @ are safely prefixed.",
      "បិទភ្ជាប់ SQL INSERT ឬ CREATE TABLE ក្នុង source, ជ្រើស dialect ហើយទុក protectFormulas បើកដើម្បីការពារក្រឡាចាប់ផ្ដើមដោយ =, +, -, @។",
    ],
    useCase: [
      "Export a ledger INSERT dump into UTF-8 CSV with formula protection enabled before emailing the reconciliation sheet to accounting.",
      "នាំចេញទិន្នន័យ INSERT នៃតារាង ledger ជា CSV ដោយបើកការការពាររូបមន្ត មុនផ្ញើទៅផ្នែកគណនេយ្យពិនិត្យផ្ទៀងផ្ទាត់។",
    ],
    bestPractice: [
      "Split multi-table SQL scripts by table before exporting, because CSV represents one tabular sheet per file (the converter exports the first dataset).",
      "បំបែកស្គ្រីប SQL ដែលមានច្រើនតារាងមុននាំចេញ ព្រោះឯកសារ CSV មួយផ្ទុកបានតែតារាងមួយប៉ុណ្ណោះ។",
    ],
    security: [
      "Leave protectFormulas enabled whenever CSV exports may be opened in Excel or LibreOffice to neutralize DDE and CSV formula-injection payloads.",
      "ទុក protectFormulas បើកជានិច្ចនៅពេលឯកសារ CSV អាចត្រូវបើកក្នុង Excel ឬ LibreOffice ដើម្បីទប់ស្កាត់ការវាយប្រហារតាមរូបមន្ត។",
    ],
    related: "sql-to-excel",
    errorProblem: [
      "Opening the exported CSV in Excel shows garbled Khmer text or strips leading zeros from phone numbers and IDs.",
      "ពេលបើក CSV ក្នុង Excel អក្សរខ្មែរបង្ហាញខូចទ្រង់ទ្រាយ ឬបាត់លេខ 0 ខាងមុខនៃលេខទូរស័ព្ទ និងលេខសម្គាល់។",
    ],
    errorCause: [
      "Desktop Excel defaults to legacy ANSI encoding on double-click and auto-coerces numeric strings unless imported through UTF-8 Data Import.",
      "Excel លើកុំព្យូទ័រអានដោយ encoding ចាស់ពេលចុចបើកផ្ទាល់ ហើយបម្លែងអក្សរលេខដោយស្វ័យប្រវត្តិ បើមិនប្រើ UTF-8 Import។",
    ],
    errorFix: [
      "Use Excel's Data -> From Text/CSV wizard with UTF-8 encoding selected, or use the SQL to Excel tool for native .xlsx workbooks.",
      "ប្រើមុខងារ Data -> From Text/CSV ដោយជ្រើស UTF-8 ក្នុង Excel ឬប្រើឧបករណ៍ SQL to Excel ដើម្បីបានឯកសារ .xlsx ផ្ទាល់។",
    ],
    verifyLabel: ["Inspect CSV row count and headers with Python", "ពិនិត្យចំនួនជួរដេក និងក្បាលជួរឈរ CSV ដោយ Python"],
    verifyCommand: "python3 -c \"import csv; r=list(csv.reader(open('customers.csv'))); print(len(r)-1, r[0])\"",
  },

  "csv-to-sql-inserts": {
    nameKh: "បម្លែង CSV ទៅជា SQL",
    overview: [
      "Parse uploaded CSV files with automatic delimiter and encoding detection into dialect-safe CREATE TABLE DDL and batched INSERT statements.",
      "ញែកឯកសារ CSV ដែលផ្ទុកឡើងដោយរកឃើញសញ្ញាខណ្ឌ និង encoding ស្វ័យប្រវត្តិ ដើម្បីបង្កើត CREATE TABLE និងពាក្យបញ្ជា INSERT ជាក្រុមតាម dialect។",
    ],
    purpose: [
      "Turn spreadsheets, partner CSV feeds, and analytics exports into runnable SQL seed scripts without writing fragile custom import scripts.",
      "ប្រែក្លាយឯកសារ CSV ពីសៀវភៅបញ្ជី ឬដៃគូ ទៅជាស្គ្រីប SQL ដែលដំណើរការបានភ្លាមៗ ដោយមិនបាច់សរសេរស្គ្រីបនាំចូលផ្ទាល់ខ្លួន។",
    ],
    whenToUse: [
      "Use when onboarding static lookup tables, importing product catalogs, or loading moderate CSV datasets into PostgreSQL, MySQL, SQLite, or SQL Server.",
      "ប្រើពេលនាំចូលតារាងយោង កាតាឡុកផលិតផល ឬឯកសារ CSV ចូលក្នុង PostgreSQL, MySQL, SQLite ឬ SQL Server។",
    ],
    step: [
      "Upload your CSV file, configure header, delimiter, and encoding, set tableName and dialect, then tune createTable, nullEmpty, and batchSize.",
      "ផ្ទុកឡើងឯកសារ CSV, កំណត់ header, delimiter និង encoding, បំពេញ tableName និង dialect រួចកែ createTable, nullEmpty និង batchSize។",
    ],
    useCase: [
      "Convert a semicolon-delimited European supplier CSV into batched PostgreSQL INSERT statements with empty cells mapped cleanly to NULL.",
      "បម្លែងឯកសារ CSV អ្នកផ្គត់ផ្គង់ដែលខណ្ឌដោយសញ្ញា ; ទៅជាពាក្យបញ្ជា INSERT ជាក្រុមសម្រាប់ PostgreSQL ដោយដាក់ NULL លើក្រឡាទទេ។",
    ],
    bestPractice: [
      "Review inferred column types on CREATE TABLE (especially ZIP codes or phone numbers that look numeric) and adjust batchSize between 100 and 500 rows.",
      "ពិនិត្យប្រភេទជួរឈរដែលសន្និដ្ឋាន (ជាពិសេសលេខទូរស័ព្ទ ឬលេខកូដតំបន់) និងកំណត់ batchSize ចន្លោះ 100 ដល់ 500 ជួរដេក។",
    ],
    security: [
      "Verify that uploaded CSV files come from trusted sources, inspect tableName for unintended schema targeting, and execute imports inside a staging transaction first.",
      "ផ្ទៀងផ្ទាត់ប្រភពឯកសារ CSV ពិនិត្យ tableName កុំឱ្យច្រឡំតារាងផលិតកម្ម ហើយសាកល្បងដំណើរការក្នុង transaction លើ staging ជាមុន។",
    ],
    related: "sql-to-csv",
    errorProblem: [
      "Generated INSERT statements place all columns into a single field or fail to parse non-UTF-8 accented characters.",
      "ពាក្យបញ្ជា INSERT ដាក់ទិន្នន័យទាំងអស់ចូលជួរឈរតែមួយ ឬបង្ហាញតួអក្សរពិសេសមិនត្រឹមត្រូវ។",
    ],
    errorCause: [
      "Auto-detection misguessed an uncommon delimiter on short files, or the source CSV was saved in Windows-1252 or UTF-16 instead of UTF-8.",
      "ការស្វែងរកស្វ័យប្រវត្តិអាចទាយខុសសញ្ញាខណ្ឌលើឯកសារខ្លី ឬឯកសារ CSV ត្រូវបានរក្សាទុកជា Windows-1252 ឬ UTF-16។",
    ],
    errorFix: [
      "Explicitly pick the exact separator in delimiter (comma, semicolon, tab, or pipe) and choose the matching file charset in encoding.",
      "ជ្រើសសញ្ញាខណ្ឌពិតប្រាកដក្នុង delimiter និងជ្រើសប្រព័ន្ធអក្សរត្រូវគ្នាក្នុង encoding រួចបម្លែងម្ដងទៀត។",
    ],
    verifyLabel: ["Execute generated CSV SQL inserts against SQLite", "ដំណើរការពាក្យបញ្ជា INSERT ពី CSV ក្នុង SQLite"],
    verifyCommand: "sqlite3 /tmp/csv-test.db < data.sql && sqlite3 /tmp/csv-test.db '.tables'",
  },

  "sql-to-excel": {
    nameKh: "បម្លែង SQL ទៅជា Excel",
    overview: [
      "Compile SQL INSERT datasets or CREATE TABLE definitions directly into multi-sheet .xlsx Excel workbooks with formula-injection protection.",
      "បង្កើតឯកសារ Excel .xlsx មានច្រើនសន្លឹកដោយផ្ទាល់ពីទិន្នន័យ SQL INSERT ឬនិយមន័យ CREATE TABLE ភ្ជាប់ការការពារការចាក់រូបមន្ត។",
    ],
    purpose: [
      "Produce ready-to-share business spreadsheets where each SQL table becomes its own worksheet tab while preserving full UTF-8 Khmer and Unicode text.",
      "បង្កើតសៀវភៅបញ្ជីងាយចែករំលែក ដែលតារាង SQL នីមួយៗក្លាយជាសន្លឹកដាច់ដោយឡែក និងរក្សាអក្សរខ្មែរ Unicode បានយ៉ាងល្អ។",
    ],
    whenToUse: [
      "Choose Excel export over CSV when sharing multi-table SQL snapshots with non-technical stakeholders or preserving Khmer script without encoding issues.",
      "ជ្រើសនាំចេញជា Excel ជំនួស CSV នៅពេលត្រូវចែករំលែកទិន្នន័យច្រើនតារាង ឬរក្សាអក្សរខ្មែរឱ្យបើកមើលបានភ្លាមៗដោយគ្មានបញ្ហា encoding។",
    ],
    step: [
      "Paste INSERT statements or CREATE TABLE DDL in source, pick the SQL engine under dialect, and leave protectFormulas enabled before downloading the .xlsx file.",
      "បិទភ្ជាប់ SQL INSERT ឬ CREATE TABLE ក្នុង source, ជ្រើសម៉ាស៊ីនក្នុង dialect ហើយទុក protectFormulas បើកមុនទាញយកឯកសារ .xlsx។",
    ],
    useCase: [
      "Package customers and orders INSERT fixtures into a single multi-sheet workbook for finance review without opening a database client.",
      "វេចខ្ចប់ទិន្នន័យ customers និង orders ចូលក្នុងឯកសារ Excel តែមួយមានច្រើនសន្លឹកសម្រាប់ក្រុមហិរញ្ញវត្ថុពិនិត្យ។",
    ],
    bestPractice: [
      "Keep table names concise (under 31 characters) because Excel truncates worksheet tab names at 31 characters and rejects special slash characters.",
      "ដាក់ឈ្មោះតារាងខ្លីជាង 31 តួអក្សរ ព្រោះ Excel កាត់ឈ្មោះសន្លឹកត្រឹម 31 តួអក្សរ និងមិនអនុញ្ញាតសញ្ញា / ឬ ? ឡើយ។",
    ],
    security: [
      "Keep protectFormulas active so text values beginning with =, +, -, or @ are prefixed safely and never execute as live spreadsheet formulas.",
      "រក្សា protectFormulas បើកជានិច្ចដើម្បីឱ្យតម្លៃអក្សរចាប់ផ្ដើមដោយ =, +, -, @ មិនដំណើរការជារូបមន្តគ្រោះថ្នាក់ក្នុង Excel។",
    ],
    related: "excel-to-sql",
    errorProblem: [
      "Two tables with long shared prefixes trigger a duplicate worksheet name error during workbook generation.",
      "តារាងពីរដែលមានបុព្វបទឈ្មោះវែងដូចគ្នា បង្កកំហុសឈ្មោះសន្លឹកស្ទួនពេលបង្កើតឯកសារ Excel។",
    ],
    errorCause: [
      "Excel caps sheet names at 31 characters, so two tables sharing the same first 31 characters collide after truncation.",
      "Excel កំណត់ឈ្មោះសន្លឹកត្រឹម 31 តួអក្សរ ដូច្នេះតារាងពីរដែលមាន 31 តួអក្សរដំបូងដូចគ្នានឹងជាន់ឈ្មោះគ្នា។",
    ],
    errorFix: [
      "Export colliding tables separately or shorten their table identifiers within the source SQL script before converting.",
      "នាំចេញតារាងដែលជាន់ឈ្មោះដាច់ដោយឡែកពីគ្នា ឬបង្រួមឈ្មោះតារាងក្នុងស្គ្រីប SQL មុនបម្លែង។",
    ],
    verifyLabel: ["Inspect generated .xlsx sheet names with Python openpyxl", "ពិនិត្យឈ្មោះសន្លឹកក្នុងឯកសារ .xlsx ដោយ Python openpyxl"],
    verifyCommand: "python3 -c \"import openpyxl; wb=openpyxl.load_workbook('customers.xlsx'); print(wb.sheetnames)\"",
  },

  "excel-to-sql": {
    nameKh: "បម្លែង Excel ទៅជា SQL",
    overview: [
      "Read an uploaded .xlsx Excel worksheet (up to 2 MB) locally in the browser and generate inferred CREATE TABLE DDL plus batched INSERT statements.",
      "អានសន្លឹកឯកសារ Excel .xlsx (អតិបរមា 2 MB) ផ្ទាល់ក្នុងកម្មវិធីរុករក ហើយបង្កើត CREATE TABLE និងពាក្យបញ្ជា INSERT ជាក្រុមតាម dialect។",
    ],
    purpose: [
      "Eliminate manual spreadsheet-to-CSV conversions when loading business analyst workbooks directly into PostgreSQL, MySQL, Oracle, SQL Server, or SQLite.",
      "លុបបំបាត់ជំហានបម្លែងទៅ CSV ដោយដៃ ពេលត្រូវនាំចូលសៀវភៅបញ្ជី Excel ផ្ទាល់ចូល PostgreSQL, MySQL, Oracle, SQL Server ឬ SQLite។",
    ],
    whenToUse: [
      "Use when operations or finance teams hand over an .xlsx price list, branch directory, or inventory table that needs to enter a SQL database.",
      "ប្រើពេលក្រុមប្រតិបត្តិការ ឬហិរញ្ញវត្ថុផ្ដល់ឯកសារ .xlsx បញ្ជីតម្លៃ ឬបញ្ជីសាខាដែលត្រូវបញ្ចូលក្នុងមូលដ្ឋានទិន្នន័យ SQL។",
    ],
    step: [
      "Upload your .xlsx file in workbook, pick the target engine in dialect, optionally override tableName, and configure includeCreateTable plus batchSize.",
      "ផ្ទុកឡើងឯកសារ .xlsx ក្នុង workbook, ជ្រើសម៉ាស៊ីនក្នុង dialect, កំណត់ tableName (បើចង់ប្ដូរ) ហើយជ្រើស includeCreateTable និង batchSize។",
    ],
    useCase: [
      "Turn an operations workbook of 2,500 store SKUs into PostgreSQL DDL and 100-row INSERT batches ready for staging ingestion.",
      "បម្លែងឯកសារ Excel ទំនិញ 2,500 មុខ ទៅជា DDL និង INSERT ម្ដង 100 ជួរដេកសម្រាប់នាំចូល PostgreSQL លើ staging។",
    ],
    bestPractice: [
      "Place clean, unique column headers in row 1 of the first worksheet and paste formula cells as static values before uploading.",
      "ដាក់ក្បាលជួរឈរស្អាត និងមិនស្ទួននៅជួរទី 1 នៃសន្លឹកដំបូង ហើយបម្លែងក្រឡារូបមន្តជាតម្លៃថេរមុនផ្ទុកឡើង។",
    ],
    security: [
      "The converter strictly rejects formula cells and enforces a 2 MB / 10,000-row cap client-side to prevent spreadsheet formula abuse and browser memory exhaustion.",
      "ឧបករណ៍បដិសេធក្រឡាមានរូបមន្ត និងកំណត់ទំហំត្រឹម 2 MB / 10,000 ជួរដេកនៅផ្នែកអតិថិជន ដើម្បីការពារការវាយប្រហារ និងបញ្ហាអង្គចងចាំ។",
    ],
    related: "sql-to-excel",
    errorProblem: [
      "Upload fails immediately with a FORMULA_REJECTED or FILE_TOO_LARGE error.",
      "ការផ្ទុកឡើងបរាជ័យភ្លាមៗដោយបង្ហាញកំហុស FORMULA_REJECTED ឬ FILE_TOO_LARGE។",
    ],
    errorCause: [
      "One or more cells contain live Excel formulas (such as =SUM(...)) or the workbook exceeds the 2 MB client-side safety limit.",
      "មានក្រឡាមួយ ឬច្រើនផ្ទុករូបមន្ត Excel សកម្ម (ដូចជា =SUM(...)) ឬឯកសារមានទំហំធំជាងដែនសុវត្ថិភាព 2 MB។",
    ],
    errorFix: [
      "In Excel, copy and Paste Special -> Values to remove formulas, trim unused sheets/formatting to stay under 2 MB, and re-upload.",
      "ក្នុង Excel សូមចម្លងរួច Paste Special -> Values ដើម្បីដករូបមន្តចេញ និងកាត់សន្លឹកមិនប្រើឱ្យតូចជាង 2 MB មុនផ្ទុកឡើងម្ដងទៀត។",
    ],
    verifyLabel: ["Load generated Excel SQL script into PostgreSQL", "សាកល្បងដំណើរការ SQL ពី Excel ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f imported_rows.sql",
  },

  "sql-to-markdown": {
    nameKh: "បម្លែង SQL ទៅជា Markdown",
    overview: [
      "Render SQL INSERT records or CREATE TABLE column definitions into GitHub-Flavored Markdown tables with pipe-escaped cell contents.",
      "បង្ហាញទិន្នន័យ SQL INSERT ឬនិយមន័យជួរឈរ CREATE TABLE ជាតារាង GitHub-Flavored Markdown ដែលការពារសញ្ញា | ក្នុងក្រឡាដោយស្វ័យប្រវត្តិ។",
    ],
    purpose: [
      "Drop clean schema summaries and sample data previews directly into GitHub READMEs, pull-request descriptions, and architecture decision records.",
      "ដាក់តារាងសង្ខេប schema និងទិន្នន័យគំរូយ៉ាងស្អាតចូលក្នុង README របស់ GitHub, ការពិពណ៌នា PR និងឯកសារស្ថាបត្យកម្ម។",
    ],
    whenToUse: [
      "Ideal when documenting a new table migration inside a pull request or publishing a quick reference table in a team wiki.",
      "សមស្របពេលសរសេរឯកសារបញ្ជាក់ការផ្លាស់ប្ដូរតារាងក្នុង pull request ឬចែករំលែកតារាងយោងលើ wiki ក្រុម។",
    ],
    step: [
      "Load tabular INSERT values or schema DDL inside source and set the parser flavor via dialect to render GFM Markdown tables.",
      "បញ្ចូលតម្លៃ INSERT ឬ DDL ក្នុង source ហើយកំណត់ម៉ាស៊ីនញែក SQL ក្នុង dialect ដើម្បីបង្ហាញជាតារាង GFM Markdown។",
    ],
    useCase: [
      "Convert a new billing schema DDL into Markdown column tables pasted straight into an engineering RFC document.",
      "បម្លែង DDL របស់ schema billing ថ្មីទៅជាតារាងជួរឈរ Markdown សម្រាប់ដាក់ផ្ទាល់ក្នុងឯកសារ RFC វិស្វកម្ម។",
    ],
    bestPractice: [
      "Limit Markdown table previews to concise sample subsets (under 50 rows) so GitHub pull-request pages remain readable and responsive.",
      "ដាក់ជួរដេកគំរូក្នុងតារាង Markdown ឱ្យសមល្មម (តិចជាង 50 ជួរ) ដើម្បីឱ្យទំព័រ pull request ងាយអាន និងផ្ទុកលឿន។",
    ],
    security: [
      "Redact personal identifiers, internal IPs, and production customer strings before pasting generated Markdown tables into public issues or wikis.",
      "លុបព័ត៌មានផ្ទាល់ខ្លួន អាសយដ្ឋាន IP ផ្ទៃក្នុង និងទិន្នន័យអតិថិជនពិត មុនបិទភ្ជាប់តារាង Markdown ចូលទំព័រសាធារណៈ។",
    ],
    related: "sql-schema-documentation-generator",
    errorProblem: [
      "Multi-line text values inside SQL strings break Markdown table row alignment when rendered in GitHub.",
      "តម្លៃអត្ថបទដែលមានការចុះបន្ទាត់ច្រើនក្នុងខ្សែអក្សរ SQL ធ្វើឱ្យតារាង Markdown បែកជួរពេលបង្ហាញលើ GitHub។",
    ],
    errorCause: [
      "GitHub-Flavored Markdown requires each table row to occupy a single line; embedded raw newlines terminate the table prematurely.",
      "តារាង GitHub-Flavored Markdown តម្រូវឱ្យជួរដេកនីមួយៗស្ថិតលើបន្ទាត់តែមួយ ការចុះបន្ទាត់ខាងក្នុងនឹងកាត់ផ្ដាច់តារាង។",
    ],
    errorFix: [
      "Replace embedded newline characters in long string literals with spaces or <br> tags before pasting into your Markdown document.",
      "ជំនួសការចុះបន្ទាត់ខាងក្នុងអត្ថបទវែងដោយចន្លោះ ឬស្លាក <br> មុនបិទភ្ជាប់ចូលឯកសារ Markdown។",
    ],
    verifyLabel: ["Preview rendered Markdown table columns in terminal", "ពិនិត្យតារាង Markdown ដែលបានបង្កើតក្នុង terminal"],
    verifyCommand: "head -n 20 sql-table.md",
  },

  "sql-to-html": {
    nameKh: "បម្លែង SQL ទៅជា HTML",
    overview: [
      "Generate semantic HTML5 <table> markup with <thead>, <tbody>, optional <caption> headings, and full HTML-entity escaping from SQL rows or DDL.",
      "បង្កើតកូដ HTML5 <table> ត្រឹមត្រូវតាមអត្ថន័យ មាន <thead>, <tbody>, ស្លាក <caption> ជាជម្រើស និងការការពារតួអក្សរ HTML ពី SQL ឬ DDL។",
    ],
    purpose: [
      "Embed clean, accessible data snapshots or schema dictionaries into static documentation portals, email reports, and internal status pages.",
      "បង្កប់តារាងទិន្នន័យ ឬវចនានុក្រម schema យ៉ាងស្អាតចូលក្នុងគេហទំព័រឯកសារ របាយការណ៍អ៊ីមែល និងទំព័រស្ថានភាពផ្ទៃក្នុង។",
    ],
    whenToUse: [
      "Use when building HTML documentation pages, printable compliance reports, or email-friendly tabular summaries from SQL scripts.",
      "ប្រើពេលបង្កើតទំព័រឯកសារ HTML, របាយការណ៍បោះពុម្ព ឬតារាងសង្ខេបសម្រាប់អ៊ីមែលពីស្គ្រីប SQL។",
    ],
    step: [
      "Enter INSERT statements or CREATE TABLE DDL in source, pick the SQL engine under dialect, and toggle includeCaption to show or omit the <caption> table title.",
      "បញ្ចូល SQL INSERT ឬ CREATE TABLE ក្នុង source, ជ្រើសម៉ាស៊ីនក្នុង dialect ហើយបើក ឬបិទ includeCaption សម្រាប់ចំណងជើង <caption>។",
    ],
    useCase: [
      "Transform a quarterly product catalog INSERT snapshot into an accessible HTML table embedded inside a static release report.",
      "បម្លែងទិន្នន័យ INSERT នៃកាតាឡុកផលិតផលប្រចាំត្រីមាស ទៅជាតារាង HTML ស្អាតសម្រាប់ដាក់ក្នុងរបាយការណ៍ចេញផ្សាយ។",
    ],
    bestPractice: [
      "Keep includeCaption enabled for screen-reader accessibility and style the table via external CSS classes rather than inline style attributes.",
      "ទុក includeCaption បើកដើម្បីភាពងាយស្រួលសម្រាប់ screen reader ហើយតុបតែងតារាងដោយ CSS ខាងក្រៅជំនួស inline style។",
    ],
    security: [
      'All cell values are HTML-escaped (&, <, >, ") to block stored XSS, and you should still keep a strict Content-Security-Policy on pages hosting exported HTML.',
      "គ្រប់តម្លៃក្រឡាត្រូវបានការពារតួអក្សរ HTML ដើម្បីទប់ស្កាត់ XSS ប៉ុន្តែគួររក្សា Content-Security-Policy តឹងរ៉ឹងលើទំព័រដែលបង្ហាញវា។",
    ],
    related: "sql-database-dictionary-generator",
    errorProblem: [
      "Unstyled exported HTML tables overflow narrow mobile layouts or lack visual cell borders when embedded directly.",
      "តារាង HTML ដែលនាំចេញលយចេញក្រៅអេក្រង់ទូរស័ព្ទ ឬគ្មានស៊ុមបែងចែកក្រឡាពេលដាក់ចូលគេហទំព័រផ្ទាល់។",
    ],
    errorCause: [
      "The generator intentionally outputs clean, framework-agnostic semantic HTML without bundling opinionated CSS stylesheets.",
      "ឧបករណ៍បង្កើតតែ HTML សុទ្ធដោយចេតនា ដើម្បីឱ្យឆបគ្នាគ្រប់ framework ដោយមិនបង្ខំដាក់ CSS ភ្ជាប់មកជាមួយទេ។",
    ],
    errorFix: [
      "Wrap the emitted <table> in a horizontally scrollable container (overflow-x: auto) and apply your site's table typography rules.",
      "ដាក់ <table> ក្នុងប្រអប់ដែលអាចរមូរផ្ដេកបាន (overflow-x: auto) រួចភ្ជាប់រចនាប័ទ្ម CSS តារាងរបស់គេហទំព័រអ្នក។",
    ],
    verifyLabel: ["Validate HTML table structure with xmllint", "ផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធតារាង HTML ដោយ xmllint"],
    verifyCommand: "xmllint --html --noout sql-table.html",
  },

  "sql-to-java-entity": {
    nameKh: "បម្លែង SQL ទៅជា Java Entity",
    overview: [
      "Generate compilable Java entity classes from CREATE TABLE DDL with BigDecimal, java.time, UUID imports, accessors, and optional Jakarta Persistence annotations.",
      "បង្កើតថ្នាក់ Java Entity ដែលចងក្រងបានពី CREATE TABLE DDL ដោយភ្ជាប់ BigDecimal, java.time, UUID, getter/setter និង annotation Jakarta Persistence។",
    ],
    purpose: [
      "Jump-start Spring Data JPA and Hibernate domain models with exact SQL nullability, primary key markers, and camelCase Java field mappings.",
      "ពន្លឿនការបង្កើតគំរូទិន្នន័យ Spring Data JPA និង Hibernate ដោយរក្សាភាព nullable, សោ @Id និងការបម្លែងឈ្មោះវាល camelCase ត្រឹមត្រូវ។",
    ],
    whenToUse: [
      "Use when scaffolding persistence entities for Spring Boot, Quarkus, or Micronaut services directly from database migration DDL.",
      "ប្រើពេលបង្កើត entity សម្រាប់សេវា Spring Boot, Quarkus ឬ Micronaut ដោយផ្ទាល់ពីស្គ្រីប DDL របស់មូលដ្ឋានទិន្នន័យ។",
    ],
    step: [
      "Paste CREATE TABLE statements into source, select dialect, enter the Java package in packageName, and enable includeJpaAnnotations for @Entity/@Table/@Id/@Column markup.",
      "បិទភ្ជាប់ CREATE TABLE ក្នុង source, ជ្រើស dialect, បំពេញ package ក្នុង packageName ហើយបើក includeJpaAnnotations សម្រាប់ @Entity/@Table/@Id/@Column។",
    ],
    useCase: [
      "Scaffold a Jakarta Persistence Order entity mapping decimal(12,2) to BigDecimal and timestamptz to OffsetDateTime for a Spring Boot checkout service.",
      "បង្កើតថ្នាក់ Order ជាមួយ Jakarta Persistence ដែលបម្លែង decimal(12,2) ជា BigDecimal និង timestamptz ជា OffsetDateTime សម្រាប់ Spring Boot។",
    ],
    bestPractice: [
      "Keep JPA entities isolated from REST controllers; map them to dedicated DTO records before serializing HTTP responses or accepting request bodies.",
      "ញែក JPA entity ឱ្យដាច់ពី REST controller ហើយបម្លែងទៅ DTO record មុនផ្ញើ ឬទទួលទិន្នន័យ HTTP។",
    ],
    security: [
      "Never bind untrusted HTTP JSON straight onto @Entity classes, as mass-assignment can overwrite sensitive columns like role or account balance.",
      "កុំ bind ទិន្នន័យ JSON ពី HTTP ផ្ទាល់ចូលថ្នាក់ @Entity ព្រោះការវាយប្រហារ mass-assignment អាចកែប្រែជួរឈររសើបដូចជា role ឬសមតុល្យទឹកប្រាក់។",
    ],
    related: "sql-to-java-dto",
    errorProblem: [
      "javac fails with package-does-not-exist errors on jakarta.persistence imports when compiling standalone without dependencies.",
      "javac បង្ហាញកំហុសរកមិនឃើញ package jakarta.persistence នៅពេលចងក្រងឯកសារដោយគ្មានបណ្ណាល័យភ្ជាប់។",
    ],
    errorCause: [
      "Jakarta Persistence annotations live in the jakarta.persistence-api JAR rather than the core JDK standard library.",
      "Annotation Jakarta Persistence ស្ថិតក្នុងបណ្ណាល័យ jakarta.persistence-api មិនមែនភ្ជាប់មកជាមួយ JDK ស្តង់ដារឡើយ។",
    ],
    errorFix: [
      "Add jakarta.persistence-api (or spring-boot-starter-data-jpa) to your Maven/Gradle build, or turn off includeJpaAnnotations for plain JDK POJOs.",
      "បន្ថែម jakarta.persistence-api ក្នុង Maven/Gradle ឬបិទ includeJpaAnnotations បើចង់បាន Java POJO សុទ្ធ។",
    ],
    verifyLabel: ["Compile plain Java entity class with javac", "ចងក្រងថ្នាក់ Java Entity ដោយ javac"],
    verifyCommand: "javac -d /tmp/java-out Customers.java",
  },

  "sql-to-java-dto": {
    nameKh: "បម្លែង SQL ទៅជា Java DTO",
    overview: [
      "Generate immutable Java 17+ record DTOs from CREATE TABLE DDL with exact nullable boxed vs primitive types and customizable naming suffixes.",
      "បង្កើត Java 17+ record DTO ដែលមិនអាចកែប្រែបានពី CREATE TABLE DDL ដោយបែងចែកប្រភេទ nullable boxed និង primitive ព្រមទាំងបច្ច័យឈ្មោះតាមចិត្ត។",
    ],
    purpose: [
      "Decouple API transport contracts and query projections from mutable persistence entities using concise, boilerplate-free Java records.",
      "ផ្ដាច់កិច្ចសន្យាទិន្នន័យ API ចេញពី entity ដោយប្រើ Java record សង្ខេប និងគ្មានកូដ getter/setter វែងឆ្ងាយ។",
    ],
    whenToUse: [
      "Reach for Java DTO records when exposing read-only API responses, Kafka event payloads, or Spring JDBC RowMapper targets.",
      "ប្រើ Java DTO record ពេលបង្កើតទិន្នន័យឆ្លើយតប API, សារព្រឹត្តិការណ៍ Kafka ឬលទ្ធផល Spring JDBC RowMapper។",
    ],
    step: [
      "Paste CREATE TABLE DDL into source, choose dialect, set your Java package in packageName, and customize the class suffix (such as Dto or Record) in suffix.",
      "បិទភ្ជាប់ CREATE TABLE DDL ក្នុង source, ជ្រើស dialect, កំណត់ package ក្នុង packageName ហើយបញ្ចូលបច្ច័យដូចជា Dto ឬ Record ក្នុង suffix។",
    ],
    useCase: [
      "Emit CustomersDto and OrdersDto Java records for a Spring Boot REST API returning customer billing summaries.",
      "បង្កើត Java record ឈ្មោះ CustomersDto និង OrdersDto សម្រាប់ REST API របស់ Spring Boot ដែលបង្ហាញព័ត៌មានវិក្កយបត្រអតិថិជន។",
    ],
    bestPractice: [
      "Prune internal columns like password hashes or soft-delete flags from generated DTO records before exposing them on public endpoints.",
      "ដកជួរឈរផ្ទៃក្នុងដូចជា password hash ចេញពី DTO record ដែលបានបង្កើត មុនប្រើលើ API សាធារណៈ។",
    ],
    security: [
      "Add Jakarta Bean Validation annotations (@NotNull, @Email, @PositiveOrZero) to inbound request DTO records so malformed inputs fail before reaching SQL.",
      "បន្ថែម Jakarta Bean Validation (@NotNull, @Email, @PositiveOrZero) លើ DTO សម្រាប់សំណើចូល ដើម្បីច្រោះទិន្នន័យខុសមុនដល់ SQL។",
    ],
    related: "sql-to-java-entity",
    errorProblem: [
      "Compilation fails on Java 11 or older toolchains with an unrecognized record keyword error.",
      "ការចងក្រងបរាជ័យលើ Java 11 ឬចាស់ជាងនេះ ដោយសារមិនស្គាល់ពាក្យគន្លឹះ record។",
    ],
    errorCause: [
      "Java record classes became a standard language feature in Java 16 (and LTS in Java 17).",
      "លក្ខណៈពិសេស Java record ត្រូវបានដាក់ឱ្យប្រើជាផ្លូវការចាប់ពី Java 16 (និង LTS លើ Java 17)។",
    ],
    errorFix: [
      "Compile with JDK 17 or newer, or switch to the SQL to Java Entity generator with JPA annotations disabled if targeting legacy JDK 11.",
      "ប្រើ JDK 17 ឬថ្មីជាងនេះសម្រាប់ចងក្រង ឬប្រើឧបករណ៍ SQL to Java Entity ដោយបិទ JPA បើគម្រោងនៅប្រើ JDK 11។",
    ],
    verifyLabel: ["Compile generated Java DTO record with javac", "ចងក្រង Java DTO record ដោយ javac"],
    verifyCommand: "javac --release 17 -d /tmp/java-dto CustomersDto.java",
  },

  "sql-to-typescript": {
    nameKh: "បម្លែង SQL ទៅជា TypeScript",
    overview: [
      "Derive strict TypeScript interface or type alias declarations from CREATE TABLE DDL, preserving nullability, arrays, enums, JSON objects, and optional camelCase keys.",
      "បង្កើត interface ឬ type alias របស់ TypeScript តឹងរ៉ឹងពី CREATE TABLE DDL ដោយរក្សាភាព null, array, enum, JSON object និងជម្រើសបម្លែង camelCase។",
    ],
    purpose: [
      "Keep Next.js, React, and Node.js repositories type-safe against database table rows without hand-maintaining duplicate type definitions.",
      "រក្សាសុវត្ថិភាពប្រភេទទិន្នន័យក្នុងគម្រោង Next.js, React និង Node.js ឱ្យស្របនឹងតារាងមូលដ្ឋានទិន្នន័យ ដោយមិនបាច់សរសេរដោយដៃឡើងវិញ។",
    ],
    whenToUse: [
      "Use when typing pg/mysql2 query results, tRPC endpoints, or frontend state objects mirroring relational tables.",
      "ប្រើពេលកំណត់ប្រភេទលទ្ធផលសំណួរ pg/mysql2, ចំណុច tRPC ឬ state ផ្នែកមុខដែលឆ្លុះបញ្ចាំងតារាងមូលដ្ឋានទិន្នន័យ។",
    ],
    step: [
      "Paste CREATE TABLE DDL into source, select dialect, choose interface or type in kind, and toggle readonly and camelCase to match your codebase conventions.",
      "បិទភ្ជាប់ CREATE TABLE DDL ក្នុង source, ជ្រើស dialect, ជ្រើស interface ឬ type ក្នុង kind ហើយកំណត់ readonly និង camelCase តាមស្ដង់ដារកូដ។",
    ],
    useCase: [
      "Emit readonly camelCase TypeScript types for an orders table so React dashboard components catch column renames at compile time.",
      "បង្កើតប្រភេទ TypeScript មាន readonly និង camelCase សម្រាប់តារាង orders ដើម្បីឱ្យ React ចាប់កំហុសការប្ដូរឈ្មោះជួរឈរពេលចងក្រង។",
    ],
    bestPractice: [
      "Remember that PostgreSQL BIGINT and DECIMAL drivers frequently return strings in JavaScript to avoid IEEE-754 precision loss; adjust types to match your driver.",
      "ចងចាំថា driver PostgreSQL តែងត្រឡប់ BIGINT និង DECIMAL ជា string ក្នុង JavaScript ដើម្បីកុំឱ្យបាត់ភាពជាក់លាក់ សូមកែប្រភេទឱ្យត្រូវនឹង driver អ្នក។",
    ],
    security: [
      "TypeScript types are erased at runtime; validate external API payloads with Zod or Valibot before trusting fields typed from database schemas.",
      "ប្រភេទ TypeScript ត្រូវបានលុបចោលពេលដំណើរការ សូមផ្ទៀងផ្ទាត់ទិន្នន័យខាងក្រៅដោយ Zod ឬ Valibot មុនទុកចិត្តប្រើប្រាស់។",
    ],
    related: "sql-to-prisma-schema",
    errorProblem: [
      "Type checking flags a mismatch between generated number fields and string timestamps or decimal values returned by node-postgres.",
      "ការពិនិត្យប្រភេទ TypeScript បង្ហាញកំហុសមិនត្រូវគ្នារវាង number និងតម្លៃ string ឬ Date ដែល node-postgres ត្រឡប់មក។",
    ],
    errorCause: [
      "Database client libraries parse DATE, TIMESTAMP, and NUMERIC columns differently depending on custom type parsers.",
      "បណ្ណាល័យភ្ជាប់មូលដ្ឋានទិន្នន័យបកប្រែជួរឈរ DATE, TIMESTAMP និង NUMERIC ខុសគ្នាតាមការកំណត់ parser របស់វា។",
    ],
    errorFix: [
      "Align custom driver parsers or refine the generated models.ts aliases for Date/string columns, then verify with tsc --noEmit.",
      "កែសម្រួល parser របស់ driver ឬកែប្រភេទ Date/string ក្នុង models.ts រួចផ្ទៀងផ្ទាត់ដោយ tsc --noEmit។",
    ],
    verifyLabel: ["Type-check generated TypeScript models with tsc", "ផ្ទៀងផ្ទាត់ប្រភេទ TypeScript ដោយ tsc"],
    verifyCommand: "npx tsc --noEmit --strict models.ts",
  },

  "sql-to-python-model": {
    nameKh: "បម្លែង SQL ទៅជា Python Model",
    overview: [
      "Transform CREATE TABLE DDL into typed Python @dataclass classes or TypedDict mappings with Decimal, datetime, UUID, and Optional annotations.",
      "បម្លែង CREATE TABLE DDL ទៅជាថ្នាក់ Python @dataclass ឬ TypedDict ដែលមានប្រភេទ Decimal, datetime, UUID និង Optional ច្បាស់លាស់។",
    ],
    purpose: [
      "Give FastAPI backends, ETL pipelines, and pytest fixtures crisp Python type hints directly aligned with SQL column nullability and precision.",
      "ផ្ដល់ type hint Python ច្បាស់លាស់សម្រាប់ FastAPI, បំពង់ ETL និង pytest ដែលត្រូវគ្នានឹងភាព nullable និងភាពជាក់លាក់នៃជួរឈរ SQL។",
    ],
    whenToUse: [
      "Reach for this generator when mapping psycopg, SQLAlchemy Core, or asyncpg rows into structured Python objects or dictionaries.",
      "ប្រើឧបករណ៍នេះពេលបម្លែងជួរដេកពី psycopg, SQLAlchemy Core ឬ asyncpg ទៅជា object ឬ dictionary Python មានប្រភេទ។",
    ],
    step: [
      "Place your CREATE TABLE schema inside source, confirm the engine syntax in dialect, and switch between dataclass or typeddict under style.",
      "ដាក់ CREATE TABLE schema ក្នុង source, បញ្ជាក់វាក្យសម្ពន្ធម៉ាស៊ីនក្នុង dialect ហើយជ្រើសរវាង dataclass ឬ typeddict ក្នុង style។",
    ],
    useCase: [
      "Generate Python @dataclass models with Decimal monetary fields for an Airflow billing ETL job reading PostgreSQL snapshots.",
      "បង្កើតគំរូ Python @dataclass ប្រើ Decimal សម្រាប់ទឹកប្រាក់ ក្នុងការងារ Airflow ETL ដែលអានទិន្នន័យពី PostgreSQL។",
    ],
    bestPractice: [
      "Note that dataclass mode automatically places required non-nullable fields ahead of Optional[...] = None fields so Python's dataclass decorator succeeds cleanly.",
      "កត់សម្គាល់ថារបៀប dataclass តម្រៀបវាលមិនអាចទទេនៅមុខ Optional[...] = None ដោយស្វ័យប្រវត្តិ ដើម្បីកុំឱ្យមានកំហុសពេលដំណើរការ។",
    ],
    security: [
      "Python dataclasses do not enforce runtime type validation by themselves; validate untrusted HTTP or CSV payloads with Pydantic before constructing database rows.",
      "Python dataclass មិនផ្ទៀងផ្ទាត់ប្រភេទពេលដំណើរការដោយស្វ័យប្រវត្តិទេ សូមប្រើ Pydantic ផ្ទៀងផ្ទាត់ទិន្នន័យខាងក្រៅមុនរក្សាទុកចូលមូលដ្ឋានទិន្នន័យ។",
    ],
    related: "sql-to-typescript",
    errorProblem: [
      "Importing the generated models.py on Python 3.8 fails with a TypeError on dict[str, Any] or list[...] generic subscript syntax.",
      "ការ import ឯកសារ models.py លើ Python 3.8 បរាជ័យដោយកំហុស TypeError លើទម្រង់ dict[str, Any] ឬ list[...]។",
    ],
    errorCause: [
      "Built-in collection generics (list[int], dict[str, Any]) require Python 3.9+ unless from __future__ import annotations is present.",
      "ការសរសេរប្រភេទ list[int] និង dict[str, Any] ផ្ទាល់តម្រូវឱ្យប្រើ Python 3.9+ លុះត្រាតែមាន from __future__ import annotations។",
    ],
    errorFix: [
      "Run under Python 3.9+ (recommended) or prepend from __future__ import annotations at line 1 of models.py.",
      "ដំណើរការលើ Python 3.9 ឡើងទៅ ឬបន្ថែម from __future__ import annotations នៅបន្ទាត់ដំបូងនៃ models.py។",
    ],
    verifyLabel: ["Byte-compile and syntax-check Python models", "ផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធ Python models ដោយ py_compile"],
    verifyCommand: "python3 -m py_compile models.py",
  },

  "sql-to-c-sharp-model": {
    nameKh: "បម្លែង SQL ទៅជា C# Model",
    overview: [
      "Emit modern file-scoped C# classes or records from CREATE TABLE DDL with nullable reference annotations, DateTimeOffset, Guid, and decimal mappings.",
      "បង្កើតថ្នាក់ ឬ record C# ទំនើបពី CREATE TABLE DDL ដោយគាំទ្រ nullable annotations, DateTimeOffset, Guid និង decimal ត្រឹមត្រូវ។",
    ],
    purpose: [
      "Accelerate .NET 8/9 Entity Framework Core and Dapper model creation directly from SQL Server, PostgreSQL, or MySQL schema scripts.",
      "ពន្លឿនការបង្កើតគំរូទិន្នន័យ .NET សម្រាប់ Entity Framework Core និង Dapper ផ្ទាល់ពីស្គ្រីប schema របស់ SQL Server, PostgreSQL ឬ MySQL។",
    ],
    whenToUse: [
      "Use when wiring ASP.NET Core APIs, background worker services, or Dapper repositories to existing relational tables.",
      "ប្រើពេលភ្ជាប់ ASP.NET Core API, background worker ឬ Dapper repository ទៅតារាងមូលដ្ឋានទិន្នន័យដែលមានស្រាប់។",
    ],
    step: [
      "Paste CREATE TABLE DDL into source, choose dialect, configure your C# namespace inside namespace, and toggle useRecord to emit public record instead of public class.",
      "បិទភ្ជាប់ CREATE TABLE DDL ក្នុង source, ជ្រើស dialect, កំណត់ namespace ហើយបើក useRecord ប្រសិនបើចង់បាន public record ជំនួស class។",
    ],
    useCase: [
      "Generate Acme.Shop C# entity classes with non-null string.Empty initializers so nullable-enabled ASP.NET Core projects compile with zero CS8618 warnings.",
      "បង្កើតថ្នាក់ C# ក្នុង Acme.Shop មាន string.Empty សម្រាប់ជួរឈរមិនទទេ ដើម្បីឱ្យគម្រោង ASP.NET Core ចងក្រងដោយគ្មានការព្រមាន CS8618។",
    ],
    bestPractice: [
      "Use C# records for immutable read projections and plain classes when Entity Framework Core change tracking mutates properties in place.",
      "ប្រើ C# record សម្រាប់ទិន្នន័យអានមិនកែប្រែ ហើយប្រើ class ធម្មតាសម្រាប់ Entity Framework Core ដែលតាមដានការកែប្រែវាល។",
    ],
    security: [
      "Annotate view models separately from database entities and apply [JsonIgnore] on internal columns so sensitive fields never leak in JSON responses.",
      "បំបែក view model ចេញពី entity មូលដ្ឋានទិន្នន័យ ហើយដាក់ [JsonIgnore] លើជួរឈរផ្ទៃក្នុងដើម្បីកុំឱ្យធ្លាយទិន្នន័យក្នុង JSON។",
    ],
    related: "sql-to-java-entity",
    errorProblem: [
      "Building on legacy .NET Framework 4.8 fails on file-scoped namespace declarations or record syntax.",
      "ការចងក្រងលើ .NET Framework 4.8 ចាស់បរាជ័យ ដោយសារមិនគាំទ្រ file-scoped namespace ឬ record។",
    ],
    errorCause: [
      "File-scoped namespaces require C# 10 (.NET 6+) and record types require C# 9+.",
      "File-scoped namespace តម្រូវឱ្យមាន C# 10 (.NET 6+) ហើយប្រភេទ record តម្រូវឱ្យមាន C# 9+។",
    ],
    errorFix: [
      "Target .NET 8+ (or set <LangVersion>latest</LangVersion> in your .csproj), or wrap the generated block in traditional namespace { ... } braces.",
      "ដំឡើងគម្រោងទៅ .NET 8+ (ឬកំណត់ LangVersion latest ក្នុង .csproj) ឬប្ដូរ namespace ជាទម្រង់មានសញ្ញា { ... }។",
    ],
    verifyLabel: ["Build the C# project containing generated models", "ចងក្រងគម្រោង C# ដែលមានថ្នាក់គំរូថ្មីដោយ dotnet build"],
    verifyCommand: "dotnet build --no-restore",
  },

  "sql-to-kotlin-model": {
    nameKh: "បម្លែង SQL ទៅជា Kotlin Model",
    overview: [
      "Generate idiomatic Kotlin data classes from CREATE TABLE DDL with val properties, nullable ? defaults, List<T> arrays, and camelCase naming.",
      "បង្កើត Kotlin data class តាមរចនាប័ទ្មស្ដង់ដារពី CREATE TABLE DDL ដែលមាន val, តម្លៃលំនាំដើម null សម្រាប់ ?, List<T> និងឈ្មោះ camelCase។",
    ],
    purpose: [
      "Produce concise, null-safe JVM and Android domain models ready for Ktor, Spring Boot Kotlin, Exposed, or kotlinx.serialization.",
      "បង្កើតគំរូទិន្នន័យ JVM និង Android សង្ខេប និងមានសុវត្ថិភាព null សម្រាប់ Ktor, Spring Boot Kotlin, Exposed ឬ kotlinx.serialization។",
    ],
    whenToUse: [
      "Ideal when scaffolding immutable Kotlin models for backend microservices or Room/SQLDelight client caches from SQL schemas.",
      "សមស្របពេលបង្កើតគំរូ Kotlin សម្រាប់សេវា backend ឬមូលដ្ឋានទិន្នន័យ Room/SQLDelight លើ Android ពី SQL schema។",
    ],
    step: [
      "Insert CREATE TABLE scripts into source, align the parser grammar with dialect, and type the target JVM package path inside packageName.",
      "បញ្ចូលស្គ្រីប CREATE TABLE ក្នុង source, កំណត់វាក្យសម្ពន្ធក្នុង dialect ហើយវាយឈ្មោះ package JVM គោលដៅក្នុង packageName។",
    ],
    useCase: [
      "Convert a PostgreSQL e-commerce schema into com.acme.model Kotlin data classes with nullable fields defaulted cleanly to null.",
      "បម្លែង schema ពាណិជ្ជកម្មអេឡិចត្រូនិក PostgreSQL ទៅជា Kotlin data class ក្នុង com.acme.model ដែលមានវាល nullable កំណត់លំនាំដើម null។",
    ],
    bestPractice: [
      "Swap Double for java.math.BigDecimal on monetary columns and override equals/hashCode if a generated data class contains ByteArray fields.",
      "ប្ដូរ Double ទៅ java.math.BigDecimal សម្រាប់ជួរឈរទឹកប្រាក់ ហើយសរសេរ equals/hashCode បើ data class មាន ByteArray។",
    ],
    security: [
      "Override toString() on Kotlin data classes that hold secrets or PII so structured log frameworks never print sensitive fields automatically.",
      "កែសម្រួល toString() លើ Kotlin data class ដែលផ្ទុកទិន្នន័យរសើប ដើម្បីកុំឱ្យប្រព័ន្ធ log បង្ហាញព័ត៌មានសម្ងាត់ដោយស្វ័យប្រវត្តិ។",
    ],
    related: "sql-to-java-dto",
    errorProblem: [
      "Kotlin compiler warns about ByteArray inside a data class or fails to deserialize snake_case JSON keys.",
      "កម្មវិធីចងក្រង Kotlin ព្រមានអំពី ByteArray ក្នុង data class ឬមិនអាចបកប្រែសោ JSON ប្រភេទ snake_case។",
    ],
    errorCause: [
      "Auto-generated data class equals() uses reference equality on arrays, and Kotlin camelCase properties differ from snake_case SQL/JSON names.",
      "equals() ស្វ័យប្រវត្តិរបស់ data class ប្រៀបធៀប array តាមអាសយដ្ឋានអង្គចងចាំ ហើយឈ្មោះ camelCase ខុសពី snake_case របស់ JSON។",
    ],
    errorFix: [
      'Add @SerialName("...") or @JsonProperty annotations for snake_case serialization and implement contentEquals for any ByteArray property.',
      "បន្ថែម @SerialName ឬ @JsonProperty សម្រាប់សោ snake_case និងប្រើ contentEquals សម្រាប់វាល ByteArray។",
    ],
    verifyLabel: ["Compile generated Kotlin data class with kotlinc", "ចងក្រង Kotlin data class ដោយ kotlinc"],
    verifyCommand: "kotlinc Customers.kt -d /tmp/kotlin-models.jar",
  },

  "sql-to-go-struct": {
    nameKh: "បម្លែង SQL ទៅជា Go Struct",
    overview: [
      "Generate Go structs from CREATE TABLE DDL with pointer types for nullable columns, time.Time imports, and paired db + json struct tags.",
      "បង្កើត Go struct ពី CREATE TABLE DDL ដោយប្រើ pointer សម្រាប់ជួរឈរ nullable, ភ្ជាប់ time.Time និង struct tag ទាំង db និង json។",
    ],
    purpose: [
      "Speed up wiring sqlx, pgx, GORM, and encoding/json handlers with exported Go fields mapped cleanly to SQL column names.",
      "ពន្លឿនការភ្ជាប់ sqlx, pgx, GORM និង encoding/json ជាមួយវាល Go ដែលមាន struct tag ត្រូវគ្នានឹងឈ្មោះជួរឈរ SQL។",
    ],
    whenToUse: [
      "Use whenever adding new tables to a Go microservice or synchronizing struct tags after database schema migrations.",
      "ប្រើរាល់ពេលបន្ថែមតារាងថ្មីក្នុងសេវា Go ឬធ្វើសមកាលកម្ម struct tag បន្ទាប់ពីកែប្រែ schema មូលដ្ឋានទិន្នន័យ។",
    ],
    step: [
      "Feed table DDL into source, confirm the SQL vendor under dialect, and specify your Go package declaration in packageName.",
      "ផ្ដល់ DDL តារាងក្នុង source, បញ្ជាក់ម៉ាស៊ីន SQL ក្នុង dialect ហើយបញ្ចូលឈ្មោះ package របស់ Go ក្នុង packageName។",
    ],
    useCase: [
      "Produce models.go containing Customer and Order structs tagged with both `db` and `json` metadata for a Go REST API backed by sqlx.",
      "បង្កើតឯកសារ models.go ដែលមាន struct Customer និង Order ភ្ជាប់ tag db និង json សម្រាប់ Go REST API ប្រើ sqlx។",
    ],
    bestPractice: [
      "Use shopspring/decimal or integer minor units instead of float64 for financial amounts, and format generated files with gofmt.",
      "ប្រើ shopspring/decimal ឬចំនួនគត់តូចបំផុតជំនួស float64 សម្រាប់ទឹកប្រាក់ ហើយរៀបចំទម្រង់កូដដោយ gofmt។",
    ],
    security: [
      'Change `json:"password_hash"` to `json:"-"` on secret or credential struct fields so encoding/json never serializes them in API responses.',
      'ប្ដូរ tag json ទៅ `json:"-"` លើវាលសម្ងាត់ដូចជា password_hash ដើម្បីកុំឱ្យ encoding/json ផ្ញើចេញក្នុងចម្លើយ API។',
    ],
    related: "sql-to-typescript",
    errorProblem: [
      "go build reports an undefined package error or sqlx fails to scan NULL database columns into non-pointer fields.",
      "go build រាយការណ៍កំហុសឈ្មោះ package ឬ sqlx មិនអាច scan តម្លៃ NULL ពីមូលដ្ឋានទិន្នន័យចូលវាលមិនមែន pointer។",
    ],
    errorCause: [
      "Columns missing explicit NULL/NOT NULL constraints in SQL DDL may differ from runtime schema nullability, or packageName mismatches the folder's package.",
      "ជួរឈរដែលខ្វះ NOT NULL ក្នុង DDL អាចខុសពីស្ថានភាពពិត ឬ packageName មិនត្រូវគ្នានឹងឈ្មោះ package របស់ថតឯកសារ។",
    ],
    errorFix: [
      "Align packageName with your target directory package and ensure nullable columns use pointer types or sql.NullString before running go vet.",
      "កែ packageName ឱ្យត្រូវនឹងថតឯកសារ ហើយប្រើ pointer ឬ sql.NullString សម្រាប់ជួរឈរ nullable មុនដំណើរការ go vet។",
    ],
    verifyLabel: ["Check formatting and compile generated Go structs", "ផ្ទៀងផ្ទាត់ទម្រង់ និងចងក្រង Go struct ដោយ go vet"],
    verifyCommand: "gofmt -l models.go && go vet ./...",
  },

  "sql-to-php-model": {
    nameKh: "បម្លែង SQL ទៅជា PHP Model",
    overview: [
      "Generate PHP 8+ strict_types model classes from CREATE TABLE DDL with typed public properties, nullable ?Type defaults, and PSR-4 namespaces.",
      "បង្កើតថ្នាក់គំរូ PHP 8+ មាន strict_types ពី CREATE TABLE DDL ដោយភ្ជាប់ប្រភេទទិន្នន័យច្បាស់លាស់ តម្លៃលំនាំដើម ?Type និង PSR-4 namespace។",
    ],
    purpose: [
      "Scaffold strongly typed DTOs and domain models for Laravel, Symfony, and Doctrine backends directly from SQL migration scripts.",
      "បង្កើត DTO និងថ្នាក់គំរូមានប្រភេទច្បាស់លាស់សម្រាប់ Laravel, Symfony និង Doctrine ដោយផ្ទាល់ពីស្គ្រីប SQL migration។",
    ],
    whenToUse: [
      "Use when hydrating PDO query rows into typed PHP 8 classes or drafting entity skeletons for a new Symfony or Laravel module.",
      "ប្រើពេលបម្លែងលទ្ធផល PDO ទៅជាថ្នាក់ PHP 8 មានប្រភេទ ឬបង្កើតគ្រោងថ្នាក់ថ្មីសម្រាប់ម៉ូឌុល Symfony ឬ Laravel។",
    ],
    step: [
      "Paste CREATE TABLE DDL into source, select the SQL engine in dialect, and enter the PSR-4 namespace (such as App\\Models) inside namespace.",
      "បិទភ្ជាប់ CREATE TABLE DDL ក្នុង source, ជ្រើសម៉ាស៊ីន SQL ក្នុង dialect ហើយបញ្ចូល PSR-4 namespace ដូចជា App\\Models ក្នុង namespace។",
    ],
    useCase: [
      "Generate App\\Models\\Customers and Orders PHP 8.3 strict-typed classes ready for Composer autoloading and PHPStan level-8 analysis.",
      "បង្កើតថ្នាក់ PHP 8.3 ក្នុង App\\Models សម្រាប់ Customers និង Orders ដែលត្រៀមរួចជាស្រេចសម្រាប់ Composer autoload និង PHPStan។",
    ],
    bestPractice: [
      "Place each generated class in its own PSR-4 file matching the class name and keep decimal amounts as strings for BCMath exact arithmetic.",
      "រក្សាទុកថ្នាក់នីមួយៗក្នុងឯកសារដាច់ដោយឡែកតាមឈ្មោះថ្នាក់ PSR-4 ហើយទុកចំនួនលុយ decimal ជា string សម្រាប់ BCMath។",
    ],
    security: [
      "Never assign $_POST or raw request arrays directly to public model properties; validate and whitelist fields through FormRequest or Symfony Validator first.",
      "កុំបញ្ចូលទិន្នន័យ $_POST ផ្ទាល់ចូលវាល public របស់ថ្នាក់ សូមផ្ទៀងផ្ទាត់ និងជ្រើសរើសវាលតាម FormRequest ឬ Symfony Validator ជាមុន។",
    ],
    related: "sql-to-java-entity",
    errorProblem: [
      "PHP throws a syntax error or Composer autoloader fails to locate the second class when multiple tables were generated in one file.",
      "PHP រាយការណ៍កំហុសវាក្យសម្ពន្ធ ឬ Composer autoload រកមិនឃើញថ្នាក់ទីពីរ នៅពេលតារាងច្រើនត្រូវបានបង្កើតក្នុងឯកសារតែមួយ។",
    ],
    errorCause: [
      "PSR-4 autoloading requires one class per file whose filename matches the PascalCase class name inside the mapped namespace directory.",
      "ស្ដង់ដារ PSR-4 តម្រូវឱ្យមានតែមួយថ្នាក់ក្នុងមួយឯកសារ ហើយឈ្មោះឯកសារត្រូវដូចឈ្មោះថ្នាក់ PascalCase។",
    ],
    errorFix: [
      "Split multi-table output into one .php file per class under the matching namespace folder, then lint every file with php -l.",
      "បំបែកលទ្ធផលជាមួយឯកសារ .php ក្នុងមួយថ្នាក់តាមថត namespace រួចពិនិត្យវាក្យសម្ពន្ធដោយ php -l។",
    ],
    verifyLabel: ["Syntax-check generated PHP model file with php -l", "ពិនិត្យវាក្យសម្ពន្ធឯកសារ PHP Model ដោយ php -l"],
    verifyCommand: "php -l Customers.php",
  },

  "sql-to-dbml": {
    nameKh: "បម្លែង SQL ទៅជា DBML",
    overview: [
      "Parse CREATE TABLE DDL and foreign keys into clean DBML (Database Markup Language) Table blocks and Ref relationship lines.",
      "ញែក CREATE TABLE DDL និង foreign key ទៅជាកូដ DBML ស្អាត រួមមានប្លុក Table និងបន្ទាត់ទំនាក់ទំនង Ref។",
    ],
    purpose: [
      "Visualize existing relational schemas instantly in dbdiagram.io, dbdocs.io, and architecture review decks without manual diagram drawing.",
      "បង្ហាញដ្យាក្រាមរចនាសម្ព័ន្ធមូលដ្ឋានទិន្នន័យភ្លាមៗក្នុង dbdiagram.io និង dbdocs.io ដោយមិនបាច់គូរដ្យាក្រាមដោយដៃ។",
    ],
    whenToUse: [
      "Use when onboarding engineers onto a legacy database, preparing ERD snapshots for design reviews, or migrating SQL docs to DBML.",
      "ប្រើពេលណែនាំវិស្វករថ្មីឱ្យស្គាល់មូលដ្ឋានទិន្នន័យចាស់ រៀបចំដ្យាក្រាម ERD ឬបម្លែងឯកសារ SQL ទៅ DBML។",
    ],
    step: [
      "Provide your relational DDL script in source and pick the database syntax in dialect to extract DBML Table and Ref blocks.",
      "ផ្ដល់ស្គ្រីប DDL ក្នុង source ហើយជ្រើសវាក្យសម្ពន្ធមូលដ្ឋានទិន្នន័យក្នុង dialect ដើម្បីស្រង់ប្លុក Table និង Ref របស់ DBML។",
    ],
    useCase: [
      "Convert a PostgreSQL e-commerce DDL script into DBML tables and `Ref: orders.customer_id > customers.id` links for instant ER diagram rendering.",
      "បម្លែង DDL ហាងអនឡាញ PostgreSQL ទៅជា DBML និងទំនាក់ទំនង Ref ដើម្បីបង្ហាញដ្យាក្រាម ER ភ្លាមៗ។",
    ],
    bestPractice: [
      "Include inline or table-level FOREIGN KEY clauses in your input DDL so all Ref relationship arrows populate automatically in the DBML output.",
      "បញ្ចូលឃ្លា FOREIGN KEY ក្នុង DDL បញ្ចូល ដើម្បីឱ្យគ្រប់បន្ទាត់ទំនាក់ទំនង Ref ត្រូវបានបង្កើតដោយស្វ័យប្រវត្តិក្នុង DBML។",
    ],
    security: [
      "Review generated DBML files before pasting them into hosted third-party diagramming sites if internal table or column names are confidential.",
      "ពិនិត្យឯកសារ DBML មុនបិទភ្ជាប់ចូលគេហទំព័រគូរដ្យាក្រាមខាងក្រៅ ប្រសិនបើឈ្មោះតារាង ឬជួរឈរជាព័ត៌មានសម្ងាត់របស់ស្ថាប័ន។",
    ],
    related: "dbml-to-sql",
    errorProblem: [
      "DBML generation raises NO_DDL_TABLES or omits expected relationship Ref lines.",
      "ការបង្កើត DBML បង្ហាញកំហុស NO_DDL_TABLES ឬបាត់បន្ទាត់ទំនាក់ទំនង Ref ដែលរំពឹងទុក។",
    ],
    errorCause: [
      "The source input lacked CREATE TABLE statements, or foreign keys were defined only via separate ALTER TABLE scripts omitted from the paste.",
      "អត្ថបទបញ្ចូលគ្មាន CREATE TABLE ឬ foreign key ត្រូវបានសរសេរក្នុងឯកសារ ALTER TABLE ផ្សេងដែលមិនបានបិទភ្ជាប់មកជាមួយ។",
    ],
    errorFix: [
      "Paste complete CREATE TABLE definitions (including REFERENCES or FOREIGN KEY clauses) into source and re-run.",
      "បិទភ្ជាប់ CREATE TABLE ពេញលេញ (រួមទាំង REFERENCES ឬ FOREIGN KEY) ក្នុង source រួចដំណើរការម្ដងទៀត។",
    ],
    verifyLabel: ["Compile generated DBML back to SQL via @dbml/cli", "ផ្ទៀងផ្ទាត់ឯកសារ DBML ដោយប្រើ @dbml/cli"],
    verifyCommand: "npx --yes @dbml/cli dbml2sql schema.dbml --postgres",
  },

  "dbml-to-sql": {
    nameKh: "បម្លែង DBML ទៅជា SQL",
    overview: [
      "Compile DBML Table blocks, column settings ([pk, increment, not null, unique, default]), and Ref lines into dialect-specific CREATE TABLE SQL.",
      "បម្លែងប្លុក Table របស់ DBML លក្ខណៈជួរឈរ ([pk, increment, not null, unique, default]) និង Ref ទៅជា CREATE TABLE SQL ត្រឹមត្រូវតាម dialect។",
    ],
    purpose: [
      "Turn collaborative dbdiagram.io schema designs straight into runnable PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, or SQLite DDL.",
      "ប្រែក្លាយការរចនា schema ពី dbdiagram.io ទៅជា DDL ដែលដំណើរការបានផ្ទាល់លើ PostgreSQL, MySQL, MariaDB, Oracle, SQL Server ឬ SQLite។",
    ],
    whenToUse: [
      "Use after finalizing a data model in DBML during design review to bootstrap your initial SQL migration script.",
      "ប្រើបន្ទាប់ពីបញ្ចប់ការរចនាម៉ូដែលទិន្នន័យជា DBML ដើម្បីបង្កើតស្គ្រីប SQL migration ដំបូងយ៉ាងរហ័ស។",
    ],
    step: [
      "Enter DBML Table blocks and Ref relationships inside source, then choose your destination engine in dialect to compile schema.sql.",
      "បញ្ចូលប្លុក Table និងទំនាក់ទំនង Ref របស់ DBML ក្នុង source រួចជ្រើសម៉ាស៊ីនគោលដៅក្នុង dialect ដើម្បីបម្លែងជា schema.sql។",
    ],
    useCase: [
      "Compile a multi-table DBML diagram for users and orders with `Ref: orders.user_id > users.id` into ready-to-run PostgreSQL DDL.",
      "បម្លែងដ្យាក្រាម DBML នៃតារាង users និង orders មាន Ref ទៅជា DDL PostgreSQL ដែលអាចដំណើរការបានភ្លាមៗ។",
    ],
    bestPractice: [
      "Order parent tables before child tables when executing generated SQL so foreign-key REFERENCES resolve on the first pass.",
      "ដាក់តារាងមេនៅមុខតារាងកូនពេលដំណើរការ SQL ដើម្បីឱ្យ REFERENCES របស់ foreign key ដំណើរការជោគជ័យតាំងពីលើកដំបូង។",
    ],
    security: [
      "Audit generated CREATE TABLE statements for missing indexes on foreign keys, explicit NOT NULL constraints, and safe default values before deploying.",
      "ពិនិត្យ CREATE TABLE ដែលបង្កើតចំពោះសន្ទស្សន៍លើ foreign key, លក្ខខណ្ឌ NOT NULL និងតម្លៃលំនាំដើមមុនដាក់ឱ្យប្រើប្រាស់។",
    ],
    related: "sql-er-diagram-generator",
    errorProblem: [
      "Conversion fails with INVALID_DBML or omits a foreign key declared with inline ref syntax.",
      "ការបម្លែងបរាជ័យដោយបង្ហាញ INVALID_DBML ឬបាត់ foreign key ដែលសរសេរជា ref ខាងក្នុងជួរឈរ។",
    ],
    errorCause: [
      "The input lacks standard `Table name { ... }` blocks, or relationships were written inline instead of top-level `Ref: child.col > parent.col` statements.",
      "អត្ថបទបញ្ចូលខ្វះប្លុក `Table name { ... }` ឬទំនាក់ទំនងត្រូវបានសរសេរខាងក្នុងជួរឈរជំនួសបន្ទាត់ `Ref: child.col > parent.col`។",
    ],
    errorFix: [
      "Ensure each table uses `Table <name> { ... }` braces and declare relationships as top-level `Ref:` lines before converting.",
      "ពិនិត្យថាតារាងនីមួយៗប្រើទម្រង់ `Table <name> { ... }` ហើយប្រកាសទំនាក់ទំនងជាបន្ទាត់ `Ref:` នៅខាងក្រៅមុនបម្លែង។",
    ],
    verifyLabel: [
      "Run generated SQL schema inside SQLite to verify DDL syntax",
      "សាកល្បងដំណើរការ schema.sql ក្នុង SQLite ដើម្បីផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធ",
    ],
    verifyCommand: "sqlite3 /tmp/dbml-verify.db < schema.sql && sqlite3 /tmp/dbml-verify.db '.schema'",
  },

  "sql-to-prisma-schema": {
    nameKh: "បម្លែង SQL ទៅជា Prisma Schema",
    overview: [
      "Convert CREATE TABLE DDL into a complete schema.prisma file with datasource provider, prisma-client-js generator, typed models, @id, @unique, and @@map directives.",
      "បម្លែង CREATE TABLE DDL ទៅជាឯកសារ schema.prisma ពេញលេញ ដែលមាន datasource, generator, model, @id, @unique និង @@map ត្រឹមត្រូវ។",
    ],
    purpose: [
      "Bootstrap Prisma ORM projects from existing SQL migration scripts without needing live database connectivity for introspection.",
      "ចាប់ផ្ដើមគម្រោង Prisma ORM ពីស្គ្រីប SQL migration ដែលមានស្រាប់ ដោយមិនចាំបាច់ភ្ជាប់ទៅម៉ាស៊ីនមេមូលដ្ឋានទិន្នន័យផ្ទាល់។",
    ],
    whenToUse: [
      "Use when adopting Prisma in a TypeScript/Next.js repository that already maintains SQL DDL files in version control.",
      "ប្រើពេលដាក់ Prisma ចូលគម្រោង TypeScript/Next.js ដែលមានឯកសារ SQL DDL រួចស្រេចក្នុងប្រព័ន្ធ version control។",
    ],
    step: [
      "Paste CREATE TABLE statements into source and pick your target database engine in dialect so the matching Prisma datasource provider and models are generated.",
      "បិទភ្ជាប់ CREATE TABLE ក្នុង source ហើយជ្រើសម៉ាស៊ីនមូលដ្ឋានទិន្នន័យក្នុង dialect ដើម្បីបង្កើត datasource provider និង model របស់ Prisma។",
    ],
    useCase: [
      'Convert PostgreSQL customers and orders DDL into Prisma models preserving composite @@id keys and @@map("table_name") mappings.',
      "បម្លែង DDL តារាង customers និង orders របស់ PostgreSQL ទៅជា Prisma model ដោយរក្សា @@id និង @@map ត្រឹមត្រូវ។",
    ],
    bestPractice: [
      'Keep `url = env("DATABASE_URL")`, add explicit `@relation` fields for foreign keys afterward, and run `npx prisma validate` before generating the client.',
      'រក្សា `url = env("DATABASE_URL")` បន្ថែម `@relation` សម្រាប់ foreign key ហើយដំណើរការ `npx prisma validate` មុនបង្កើត client។',
    ],
    security: [
      "Never hardcode database credentials inside the datasource url block; always source DATABASE_URL from secret managers or local .env files excluded from Git.",
      "កុំសរសេរពាក្យសម្ងាត់មូលដ្ឋានទិន្នន័យផ្ទាល់ក្នុង datasource url ត្រូវទាញ DATABASE_URL ពីប្រព័ន្ធគ្រប់គ្រង secret ឬ .env ដែលមិនដាក់ក្នុង Git។",
    ],
    related: "prisma-schema-to-sql",
    errorProblem: [
      "Running npx prisma validate reports a missing @id attribute on one of the generated models.",
      "ការដំណើរការ npx prisma validate រាយការណ៍ថាមាន model មួយខ្វះ @id ឬ @@id។",
    ],
    errorCause: [
      "Prisma requires every model to define at least one unique identifier (@id, @@id, or @unique), which is omitted when source DDL lacks a PRIMARY KEY.",
      "Prisma តម្រូវឱ្យគ្រប់ model មានសោសម្គាល់តែមួយគត់ (@id ឬ @unique) ដែលមិនអាចបង្កើតបានបើ DDL ដើមគ្មាន PRIMARY KEY។",
    ],
    errorFix: [
      "Declare a PRIMARY KEY in your CREATE TABLE DDL (or mark a unique column with @id / @unique in schema.prisma) and re-validate.",
      "បន្ថែម PRIMARY KEY ក្នុង CREATE TABLE DDL (ឬដាក់ @id / @unique ក្នុង schema.prisma) រួចផ្ទៀងផ្ទាត់ម្ដងទៀត។",
    ],
    verifyLabel: ["Validate generated schema.prisma with Prisma CLI", "ផ្ទៀងផ្ទាត់ schema.prisma ដោយ Prisma CLI"],
    verifyCommand: "npx prisma validate --schema=schema.prisma",
  },

  "prisma-schema-to-sql": {
    nameKh: "បម្លែង Prisma Schema ទៅជា SQL",
    overview: [
      "Translate Prisma schema model blocks—including scalar types, optional ? fields, @id, @unique, @default(autoincrement()), @default(now()), and @map/@@map—into SQL DDL.",
      "បកប្រែប្លុក model របស់ Prisma schema រួមមានប្រភេទទិន្នន័យ វាល ?, @id, @unique, @default(autoincrement()), @default(now()) និង @map/@@map ទៅជា SQL DDL។",
    ],
    purpose: [
      "Inspect exact CREATE TABLE DDL for any target SQL dialect directly from a schema.prisma file without installing Prisma Migrate or connecting to a shadow database.",
      "ពិនិត្យ CREATE TABLE DDL ជាក់លាក់សម្រាប់ dialect ណាមួយដោយផ្ទាល់ពី schema.prisma ដោយមិនបាច់ដំឡើង Prisma Migrate ឬ shadow database។",
    ],
    whenToUse: [
      "Helpful when DBAs review proposed Prisma model changes as standard SQL DDL or when porting a Prisma data model to raw SQL migrations.",
      "មានប្រយោជន៍ពេល DBA ពិនិត្យការផ្លាស់ប្ដូរ Prisma model ជា SQL DDL ឬពេលបម្លែងគំរូ Prisma ទៅជា SQL migration ផ្ទាល់។",
    ],
    step: [
      "Provide Prisma model blocks in source and choose the output SQL vendor in dialect to generate runnable prisma-schema.sql.",
      "ផ្ដល់ប្លុក model របស់ Prisma ក្នុង source ហើយជ្រើសម៉ាស៊ីន SQL គោលដៅក្នុង dialect ដើម្បីបង្កើតឯកសារ prisma-schema.sql។",
    ],
    useCase: [
      "Translate User and Invoice Prisma models with @@map table overrides into MySQL 8.4 CREATE TABLE statements for DBA sign-off.",
      "បម្លែង model User និង Invoice របស់ Prisma ដែលមាន @@map ទៅជា CREATE TABLE របស់ MySQL 8.4 សម្រាប់ឱ្យ DBA ត្រួតពិនិត្យ។",
    ],
    bestPractice: [
      "Refine generic varchar(255) and decimal precision in the emitted SQL to match your production storage sizing and add explicit foreign key constraints.",
      "កែសម្រួលប្រវែង varchar(255) និងភាពជាក់លាក់ decimal ឱ្យសមនឹងទំហំទិន្នន័យផលិតកម្ម ព្រមទាំងបន្ថែម foreign key ឱ្យច្បាស់លាស់។",
    ],
    security: [
      "Review generated columns for PII classification, encryption requirements, and CHECK constraints that Prisma scalar types alone cannot express.",
      "ពិនិត្យជួរឈរដែលបង្កើតចំពោះទិន្នន័យ PII ការអ៊ិនគ្រីប និង CHECK constraint ដែលប្រភេទទិន្នន័យ Prisma តែឯងមិនអាចបង្ហាញបាន។",
    ],
    related: "sql-to-prisma-schema",
    errorProblem: [
      "Conversion throws INVALID_PRISMA or skips custom enum and relation fields defined in the schema.",
      "ការបម្លែងបង្ហាញកំហុស INVALID_PRISMA ឬរំលងវាល enum ផ្ទាល់ខ្លួន និងវាល relation ក្នុង schema។",
    ],
    errorCause: [
      "The converter maps physical scalar Prisma types (Int, BigInt, Float, Decimal, Boolean, DateTime, Json, Bytes, String) and ignores virtual relation fields or missing model blocks.",
      "ឧបករណ៍បម្លែងតែប្រភេទ scalar រូបវន្តរបស់ Prisma ហើយរំលងវាល relation និម្មិត ឬបរាជ័យពេលគ្មានប្លុក model។",
    ],
    errorFix: [
      "Ensure valid `model Name { ... }` blocks are pasted in source, and add explicit foreign key or ENUM definitions to the resulting DDL if used.",
      "ផ្ទៀងផ្ទាត់ថាមានប្លុក `model Name { ... }` ត្រឹមត្រូវក្នុង source ហើយបន្ថែម foreign key ឬ ENUM ក្នុង DDL បើត្រូវការ។",
    ],
    verifyLabel: ["Execute generated Prisma SQL DDL in PostgreSQL", "ដំណើរការ SQL DDL ពី Prisma ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f prisma-schema.sql",
  },

  "sql-dialect-converter": {
    nameKh: "ឧបករណ៍បម្លែង SQL Dialect",
    overview: [
      "Translate SQL DDL and DML scripts between PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, SQLite, and Standard SQL with a detailed conversion report.",
      "បម្លែងស្គ្រីប SQL DDL និង DML ឆ្លងរវាង PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, SQLite និង Standard SQL ភ្ជាប់របាយការណ៍បម្លែងលម្អិត។",
    ],
    purpose: [
      "Rewrite identifier quoting, data types, auto-increment syntax, pagination clauses, and dialect functions automatically while surfacing manual review notes.",
      "សរសេរឡើងវិញដោយស្វ័យប្រវត្តិនូវសញ្ញាសម្រង់ ប្រភេទទិន្នន័យ auto-increment, ការបែងចែកទំព័រ និងអនុគមន៍ dialect ព្រមទាំងបង្ហាញចំណុចត្រូវពិនិត្យបន្ថែម។",
    ],
    whenToUse: [
      "Use during cross-engine database migrations, multi-database SaaS porting, or adapting vendor-specific queries for local SQLite or MySQL testing.",
      "ប្រើក្នុងគម្រោងផ្លាស់ប្ដូរម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ ការសម្របកម្មវិធីឱ្យគាំទ្រច្រើនម៉ាស៊ីន ឬកែសំណួរសម្រាប់សាកល្បងលើ SQLite ឬ MySQL។",
    ],
    step: [
      "Paste your SQL script into source, pick its origin engine in sourceDialect, choose the destination in targetDialect, and specify the version in targetVersion.",
      "បិទភ្ជាប់ស្គ្រីប SQL ក្នុង source, ជ្រើសម៉ាស៊ីនដើមក្នុង sourceDialect, ជ្រើសម៉ាស៊ីនគោលដៅក្នុង targetDialect ហើយបំពេញកំណែក្នុង targetVersion។",
    ],
    useCase: [
      "Convert PostgreSQL BIGSERIAL DDL and ILIKE/LIMIT-OFFSET queries into MySQL 8.4 or SQL Server 2022 syntax with an itemized conversion report.",
      "បម្លែង DDL BIGSERIAL និងសំណួរ ILIKE/LIMIT-OFFSET របស់ PostgreSQL ទៅជាវាក្យសម្ពន្ធ MySQL 8.4 ឬ SQL Server 2022 ភ្ជាប់របាយការណ៍លម្អិត។",
    ],
    bestPractice: [
      "Read every warning in the conversionReport—especially around timezone handling, case sensitivity, and UPSERT conflict targets—and run integration tests on the target engine.",
      "អានរាល់ការព្រមានក្នុង conversionReport ជាពិសេសរឿងតំបន់ពេលវេលា ភាពរសើបអក្សរធំតូច និង UPSERT រួចសាកល្បងលើម៉ាស៊ីនគោលដៅផ្ទាល់។",
    ],
    security: [
      "Re-verify string escaping, collation-based auth comparisons, and bind parameter placeholders ($1 vs ? vs @p1) after switching SQL dialects.",
      "ផ្ទៀងផ្ទាត់ឡើងវិញនូវការការពារខ្សែអក្សរ ការប្រៀបធៀប collation និងសញ្ញាប៉ារ៉ាម៉ែត្រ ($1, ?, @p1) បន្ទាប់ពីបម្លែង dialect SQL។",
    ],
    related: "sql-compatibility-checker",
    errorProblem: [
      "The converted SQL fails on the target server due to a proprietary procedural block, custom operator, or version-specific feature.",
      "SQL ដែលបានបម្លែងបរាជ័យលើម៉ាស៊ីនគោលដៅ ដោយសារមានប្លុក procedural ពិសេស សញ្ញាប្រមាណវិធីផ្ទាល់ខ្លួន ឬមុខងារតាមកំណែ។",
    ],
    errorCause: [
      "Engine-exclusive constructs like PostgreSQL PL/pgSQL dollar-quoting, Oracle CONNECT BY, or T-SQL CROSS APPLY do not have 1-to-1 mechanical translations.",
      "ទម្រង់ផ្ដាច់មុខរបស់ម៉ាស៊ីនដូចជា PL/pgSQL, Oracle CONNECT BY ឬ T-SQL CROSS APPLY មិនអាចបម្លែងស្វ័យប្រវត្តិ 1-ទល់-1 បានទាំងស្រុងឡើយ។",
    ],
    errorFix: [
      "Check the flagged items in conversionReport, rewrite engine-specific clauses using standard CTEs or target idioms, and validate against the exact targetVersion.",
      "ពិនិត្យចំណុចដែលសម្គាល់ក្នុង conversionReport កែសម្រួលឃ្លាពិសេសដោយប្រើ CTE ស្ដង់ដារ រួចផ្ទៀងផ្ទាត់លើ targetVersion ពិតប្រាកដ។",
    ],
    verifyLabel: ["Test converted SQL script on target PostgreSQL server", "សាកល្បងស្គ្រីប SQL ដែលបានបម្លែងលើម៉ាស៊ីនគោលដៅ"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -c 'BEGIN;' -f converted.sql -c 'ROLLBACK;'",
  },
};
