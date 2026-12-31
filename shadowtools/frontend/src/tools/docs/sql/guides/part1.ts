/* Authored bilingual SQL guides (EN + natural KH): Part 1 (Formatting, Validation & Analysis, Query Generators — 49 tools). */
import type { SqlGuide } from "../guide";

export const guidesPart1: Record<string, SqlGuide> = {
  // ── Group 1: Formatting & Editing (12) ──────────────────────────────────────────────────────────
  "sql-formatter": {
    nameKh: "កម្មវិធីរៀបចំទម្រង់ SQL",
    overview: [
      "Pretty-print tangled multi-dialect SQL queries with consistent indentation, keyword casing, clause breaks, and optional comment stripping.",
      "រៀបចំសំណួរ SQL ស្មុគស្មាញច្រើន dialect ឱ្យមានរបៀបរៀបរយ ជាមួយការចូលបន្ទាត់ស្មើគ្នា ទម្រង់អក្សរពាក្យគន្លឹះ និងការកាត់បន្ទាត់តាមឃ្លា។",
    ],
    purpose: [
      "Transform dense one-line statements captured from ORM logs or BI dashboards into readable, diff-friendly SQL blocks.",
      "បម្លែងពាក្យបញ្ជា SQL មួយបន្ទាត់ដែលដកស្រង់ពីកំណត់ហេតុ ORM ឬផ្ទាំង BI ទៅជាប្លុក SQL ដែលងាយអាន និងងាយពិនិត្យ diff។",
    ],
    whenToUse: [
      "Format SQL scripts prior to code review, documentation commits, or debugging long joins emitted by query frameworks.",
      "ប្រើមុនការពិនិត្យកូដ ការរក្សាទុកឯកសារ ឬពេលវិភាគសំណួរ JOIN វែងៗដែលបង្កើតដោយ ORM។",
    ],
    step: [
      "Paste raw SQL into input, pick dialect (or auto), configure indent, keywordCase, indentStyle, logicalOperatorNewline, denseOperators, commaFirst, expressionWidth, newlineBeforeSemicolon, and stripComments, then run.",
      "បិទភ្ជាប់ SQL ក្នុង input ជ្រើស dialect (ឬ auto) កំណត់ indent, keywordCase, indentStyle, logicalOperatorNewline, denseOperators, commaFirst, expressionWidth, newlineBeforeSemicolon និង stripComments រួចដំណើរការ។",
    ],
    useCase: [
      "Standardize a 400-character Hibernate query from production slow-query logs into aligned tabular SQL for peer review.",
      "រៀបចំសំណួរ Hibernate ប្រវែង 400 តួអក្សរពីកំណត់ហេតុ slow-query ឱ្យមានជួរតម្រង់ស្អាតសម្រាប់ក្រុមវិស្វករពិនិត្យ។",
    ],
    bestPractice: [
      "Agree on one team-wide indentStyle and commaFirst convention so Git diffs capture logic edits instead of whitespace churn.",
      "កំណត់គោលការណ៍ indentStyle និង commaFirst រួមក្នុងក្រុម ដើម្បីឱ្យ Git diff បង្ហាញតែការកែលក្ខខណ្ឌ មិនមែនការប្តូរចន្លោះ។",
    ],
    security: [
      "Formatting happens locally in browser memory, yet redact customer emails, tokens, and literal passwords before sharing output.",
      "ការរៀបចំទម្រង់ដំណើរការក្នុងកម្មវិធីរុករកផ្ទាល់ ប៉ុន្តែគួរលុបអ៊ីមែលអតិថិជន token ឬពាក្យសម្ងាត់ជាអក្សរត្រង់មុនចែករំលែក។",
    ],
    related: "sql-indentation-fixer",
    errorProblem: [
      "Formatter rejects dialect-specific syntax or an unclosed string literal.",
      "កម្មវិធីរៀបចំទម្រង់បដិសេធវាក្យសម្ពន្ធជាក់លាក់តាម dialect ឬខ្សែអក្សរមិនបានបិទសញ្ញាសម្រង់។",
    ],
    errorCause: [
      "Leaving dialect on auto failed to match vendor extensions like T-SQL brackets or PL/SQL blocks, or a quote remained open.",
      "ការទុក dialect លើ auto មិនស៊ីនឹងវាក្យសម្ពន្ធពិសេសដូចជា T-SQL ឬ PL/SQL ឬមានសញ្ញាសម្រង់បើកចោល។",
    ],
    errorFix: [
      "Explicitly choose the exact engine under dialect and balance every single quote, parenthesis, and block comment.",
      "ជ្រើសម៉ាស៊ីនទិន្នន័យឱ្យចំក្នុង dialect ហើយផ្ទៀងផ្ទាត់សញ្ញាសម្រង់ វង់ក្រចក និងមតិយោបល់ប្លុកឱ្យបិទគ្រប់គូ។",
    ],
    verifyLabel: [
      "Parse formatted SQL against PostgreSQL without executing changes",
      "ផ្ទៀងផ្ទាត់ SQL ដែលបានរៀបចំទម្រង់លើ PostgreSQL ដោយមិនផ្លាស់ប្តូរទិន្នន័យ",
    ],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "EXPLAIN (COSTS OFF) SELECT 1;" -f formatted.sql',
  },

  "sql-minifier": {
    nameKh: "កម្មវិធីបង្រួម SQL",
    overview: [
      "Compact valid multi-line SQL scripts into tight single-line payloads by removing redundant whitespace and optional comments safely.",
      "បង្រួមស្គ្រីប SQL ច្រើនបន្ទាត់ឱ្យទៅជាអត្ថបទខ្លីមួយបន្ទាត់ ដោយដកចន្លោះមិនចាំបាច់ និងមតិយោបល់ជាជម្រើសដោយមិនប៉ះពាល់អត្ថន័យ។",
    ],
    purpose: [
      "Shrink SQL byte length for CLI flags, environment variables, HTTP query payloads, or compact telemetry logs.",
      "កាត់បន្ថយទំហំបៃនៃ SQL សម្រាប់ដាក់ក្នុងទង់ CLI អថេរបរិស្ថាន សំណើ HTTP ឬប្រព័ន្ធកំណត់ហេតុដែលមានដែនកំណត់ទំហំ។",
    ],
    whenToUse: [
      "Compact a validated query when embedding SQL inside shell scripts, Docker entrypoints, or size-capped configuration stores.",
      "ប្រើពេលត្រូវបញ្ចូលសំណួរ SQL ក្នុងស្គ្រីប shell ឯកសារ Docker ឬកន្លែងផ្ទុកការកំណត់ដែលកំណត់ចំនួនតួអក្សរ។",
    ],
    step: [
      "Load your script into source, choose the matching dialect, enable keepComments only if annotations must survive, then minify.",
      "បញ្ចូលស្គ្រីបក្នុង source ជ្រើស dialect ឱ្យត្រូវ បើក keepComments តែក្នុងករណីត្រូវរក្សាមតិយោបល់ រួចចុចបង្រួម។",
    ],
    useCase: [
      "Collapse a 35-line reporting SELECT into a single compact string for an automated cron psql -c invocation.",
      "បង្រួមសំណួរ SELECT របាយការណ៍ 35 បន្ទាត់ឱ្យនៅសល់មួយជួរខ្លី សម្រាប់ដំណើរការស្វ័យប្រវត្តិតាម cron psql -c។",
    ],
    bestPractice: [
      "Archive the readable source file in version control and treat minified output strictly as a build or transport artifact.",
      "រក្សាទុកឯកសារ SQL ដើមដែលងាយអានក្នុងប្រព័ន្ធគ្រប់គ្រងកំណែ ហើយប្រើលទ្ធផលបង្រួមសម្រាប់ការដឹកជញ្ជូន ឬបញ្ជូនប៉ុណ្ណោះ។",
    ],
    security: [
      "Never inline untrusted user values into minified SQL strings; keep bind placeholders intact and avoid exposing credentials in process lists.",
      "កុំភ្ជាប់តម្លៃអ្នកប្រើដោយផ្ទាល់ក្នុង SQL បង្រួម ត្រូវរក្សាប៉ារ៉ាម៉ែត្រ bind និងចៀសវាងដាក់ព័ត៌មានសម្ងាត់ក្នុងបញ្ជីដំណើរការ CLI។",
    ],
    related: "sql-formatter",
    errorProblem: ["Minifier halts with SYNTAX_ERROR before stripping tokens.", "កម្មវិធីបង្រួមបញ្ឈប់ដោយសារ SYNTAX_ERROR មុនពេលដកចន្លោះចេញ។"],
    errorCause: [
      "The lexer parses your script first to guarantee token spacing remains valid, so malformed SQL cannot be compressed blindly.",
      "ប្រព័ន្ធត្រូវញែកវាក្យសម្ពន្ធជាមុនដើម្បីធានាចន្លោះរវាង token ត្រឹមត្រូវ ដូច្នេះ SQL ដែលខូចមិនអាចបង្រួមបានឡើយ។",
    ],
    errorFix: [
      "Fix the flagged line and column in source or switch dialect to match vendor syntax, then run minification again.",
      "កែបន្ទាត់ និងជួរឈរដែលមានកំហុសក្នុង source ឬប្តូរ dialect ឱ្យត្រូវនឹងម៉ាស៊ីនទិន្នន័យ រួចបង្រួមម្ដងទៀត។",
    ],
    verifyLabel: ["Verify minified SQL runs cleanly in SQLite memory mode", "ផ្ទៀងផ្ទាត់ SQL បង្រួមឱ្យដំណើរការត្រឹមត្រូវក្នុង SQLite របៀបអង្គចងចាំ"],
    verifyCommand: "sqlite3 :memory: < minified.sql",
  },

  "sql-editor": {
    nameKh: "កម្មវិធីកែសម្រួល SQL",
    overview: [
      "Draft, refine, and immediately parse-check multi-statement SQL scripts with optional auto-formatting on every run.",
      "សរសេរ កែសម្រួល និងផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធស្គ្រីប SQL ច្រើនពាក្យបញ្ជាភ្លាមៗ ព្រមទាំងអាចរៀបចំទម្រង់ស្វ័យប្រវត្តិរាល់ពេលដំណើរការ។",
    ],
    purpose: [
      "Offer a clean offline workbench for iterating on DDL and DML drafts before pasting them into a live database console.",
      "ផ្ដល់កន្លែងធ្វើការក្រៅបណ្ដាញសម្រាប់កែសម្រួល DDL និង DML ឱ្យត្រឹមត្រូវមុនយកទៅដំណើរការលើមូលដ្ឋានទិន្នន័យផ្ទាល់។",
    ],
    whenToUse: [
      "Open this editor whenever prototyping migrations, patching ad-hoc maintenance queries, or verifying multi-statement batches safely.",
      "បើកប្រើពេលរៀបចំ migration កែពាក្យបញ្ជាថែទាំបន្ទាន់ ឬផ្ទៀងផ្ទាត់បាច់ពាក្យបញ្ជា SQL ច្រើនដោយសុវត្ថិភាព។",
    ],
    step: [
      "Type or paste statements into source, pick your target dialect, set indent width, toggle formatOnRun as desired, and execute.",
      "វាយ ឬបិទភ្ជាប់ពាក្យបញ្ជាក្នុង source ជ្រើស dialect គោលដៅ កំណត់ទំហំ indent បើក ឬបិទ formatOnRun រួចដំណើរការ។",
    ],
    useCase: [
      "Iterate on a three-step analytics migration script offline while confirming parser validity after each manual edit.",
      "កែសម្រួលស្គ្រីប migration វិភាគបីជំហានក្រៅបណ្ដាញ ដោយផ្ទៀងផ្ទាត់ភាពត្រឹមត្រូវនៃវាក្យសម្ពន្ធក្រោយការកែនីមួយៗ។",
    ],
    bestPractice: [
      "Keep formatOnRun enabled during team collaboration and disable it only when preserving exact hand-aligned comment columns.",
      "បើក formatOnRun ពេលធ្វើការជាក្រុម ហើយបិទវាតែពេលត្រូវរក្សាទីតាំងមតិយោបល់ដែលតម្រង់ដោយដៃយ៉ាងជាក់លាក់។",
    ],
    security: [
      "No remote database connection exists here, so never assume edits ran on production; scrub PII literals before exporting edited.sql.",
      "កម្មវិធីនេះមិនភ្ជាប់ទៅម៉ាស៊ីនមេទេ ដូច្នេះសូមសម្អាតទិន្នន័យផ្ទាល់ខ្លួនមុននាំចេញ edited.sql ទៅផ្ទុក ឬចែករំលែក។",
    ],
    related: "sql-syntax-validator",
    errorProblem: [
      "Editor refuses to output edited.sql due to a parser diagnostic.",
      "កម្មវិធីកែសម្រួលមិនបង្ហាញ edited.sql ដោយសារមានកំហុសវាក្យសម្ពន្ធ។",
    ],
    errorCause: [
      "A trailing comma in a column list, missing semicolon between statements, or unsupported dialect keyword broke AST parsing.",
      "មានក្បៀសលើសចុងបញ្ជីជួរឈរ ខ្វះសញ្ញាក្បៀសចុចរវាងពាក្យបញ្ជា ឬពាក្យគន្លឹះមិនត្រូវនឹង dialect ដែលបានជ្រើស។",
    ],
    errorFix: [
      "Read the reported line and column number, fix the broken clause in source, and rerun to confirm valid status.",
      "អានលេខបន្ទាត់ និងជួរឈរដែលរាយការណ៍ កែឃ្លាដែលខូចក្នុង source រួចដំណើរការម្ដងទៀតដើម្បីបញ្ជាក់ភាពត្រឹមត្រូវ។",
    ],
    verifyLabel: [
      "Dry-run the edited script in a PostgreSQL transaction and roll back",
      "សាកល្បងស្គ្រីបដែលបានកែក្នុង transaction របស់ PostgreSQL រួច ROLLBACK",
    ],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN; \\i edited.sql" -c "ROLLBACK;"',
  },

  "sql-viewer": {
    nameKh: "កម្មវិធីមើលរចនាសម្ពន្ធ SQL",
    overview: [
      "Inspect SQL files in read-only mode with line counts, token totals, statement boundaries, parser engine metadata, and diagnostics.",
      "ពិនិត្យឯកសារ SQL ក្នុងរបៀបអានតែប៉ុណ្ណោះ ដោយបង្ហាញចំនួនបន្ទាត់ token ព្រំដែនពាក្យបញ្ជានីមួយៗ និងកំណត់ត្រាកំហុស។",
    ],
    purpose: [
      "Give reviewers an immediate structural outline of unfamiliar SQL dumps or migration bundles without mutating a single character.",
      "ជួយអ្នកត្រួតពិនិត្យឃើញគ្រោងរចនាសម្ពន្ធនៃឯកសារ SQL dump ឬ migration ភ្លាមៗដោយមិនកែប្រែតួអក្សរណាមួយឡើយ។",
    ],
    whenToUse: [
      "Use the viewer when auditing third-party vendor scripts, release SQL bundles, or large files before approving deployment.",
      "ប្រើពេលសវនកម្មស្គ្រីបពីភាគីទីបី កញ្ចប់ SQL សម្រាប់ដាក់ពង្រាយ ឬឯកសារធំៗមុនអនុម័តឱ្យដំណើរការ។",
    ],
    step: [
      "Paste the script into source, select the appropriate dialect, and run to inspect statement previews, line spans, and parser flags.",
      "បិទភ្ជាប់ស្គ្រីបក្នុង source ជ្រើស dialect ដែលសមស្រប រួចដំណើរការដើម្បីមើលបញ្ជីពាក្យបញ្ជា ជួរបន្ទាត់ និងការវិនិច្ឆ័យ។",
    ],
    useCase: [
      "Audit a 15-statement release script from a partner vendor to verify which lines start DDL versus DML commands.",
      "ត្រួតពិនិត្យស្គ្រីបដាក់ពង្រាយ 15 ពាក្យបញ្ជាពីដៃគូ ដើម្បីដឹងថាបន្ទាត់ណាជា DDL និងបន្ទាត់ណាជា DML។",
    ],
    bestPractice: [
      "Review the statements outline and line spans first to spot unexpected DROP, GRANT, or TRUNCATE commands buried mid-file.",
      "ពិនិត្យបញ្ជីប្រភេទពាក្យបញ្ជា និងជួរបន្ទាត់ជាមុន ដើម្បីរកឃើញពាក្យបញ្ជា DROP, GRANT ឬ TRUNCATE ដែលលាក់កណ្ដាលឯកសារ។",
    ],
    security: [
      "Inspection executes strictly client-side with zero execution risk, making it safe for triaging untrusted SQL attachments.",
      "ការពិនិត្យដំណើរការតែលើម៉ាស៊ីនអ្នកប្រើប៉ុណ្ណោះដោយគ្មានការប្រតិបត្តិពាក្យបញ្ជា ដូច្នេះមានសុវត្ថិភាពសម្រាប់ត្រួតពិនិត្យឯកសារ SQL មិនស្គាល់ប្រភព។",
    ],
    related: "sql-statement-analyzer",
    errorProblem: [
      "Viewer reports valid as false with diagnostics on specific statements.",
      "កម្មវិធីមើលបង្ហាញ valid ជា false ជាមួយកំណត់ត្រាកំហុសលើពាក្យបញ្ជាខ្លះ។",
    ],
    errorCause: [
      "The file uses engine-specific clauses such as Oracle CONNECT BY or SQL Server GO batches under the wrong dialect selection.",
      "ឯកសារប្រើឃ្លាជាក់លាក់របស់ម៉ាស៊ីនទិន្នន័យដូចជា Oracle ឬ SQL Server ក្រោមការជ្រើស dialect មិនត្រឹមត្រូវ។",
    ],
    errorFix: [
      "Switch dialect to match the origin database and inspect each statement's startLine and endLine to isolate malformed SQL.",
      "ប្តូរ dialect ឱ្យត្រូវនឹងមូលដ្ឋានទិន្នន័យដើម ហើយពិនិត្យ startLine និង endLine ដើម្បីកំណត់ទីតាំងកំហុស។",
    ],
    verifyLabel: ["List non-empty lines and statement counts in a SQL file locally", "រាប់បន្ទាត់ និងពិនិត្យពាក្យបញ្ជាក្នុងឯកសារ SQL លើម៉ាស៊ីនផ្ទាល់"],
    verifyCommand: "wc -l script.sql && grep -inE '^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)' script.sql",
  },

  "sql-syntax-highlighter": {
    nameKh: "កម្មវិធីបន្លិចវាក្យសម្ពន្ធ SQL",
    overview: [
      "Tokenize SQL source into classified keywords, identifiers, literals, operators, and comments with exact line and column coordinates.",
      "បំបែកអត្ថបទ SQL ជា token តាមប្រភេទដូចជាពាក្យគន្លឹះ ឈ្មោះសម្គាល់ តម្លៃអក្សរ សញ្ញាប្រមាណវិធី និងមតិយោបល់ ព្រមទាំងលេខបន្ទាត់ និងជួរឈរ។",
    ],
    purpose: [
      "Expose lexical token streams and category counts so developers can debug quoting, reserved-word collisions, or build styled docs.",
      "បង្ហាញលំហូរ token និងចំនួនតាមប្រភេទ ដើម្បីជួយវិស្វករដោះស្រាយបញ្ហាសញ្ញាសម្រង់ ការប៉ះទង្គិចពាក្យគន្លឹះ ឬបង្កើតឯកសារបន្លិចពណ៌។",
    ],
    whenToUse: [
      "Run lexical inspection when tracking down subtle identifier quoting bugs, invisible Unicode whitespace, or dialect keyword conflicts.",
      "ប្រើពេលស្វែងរកកំហុសសញ្ញាសម្រង់ឈ្មោះជួរឈរ ចន្លោះអក្សរលាក់ ឬការប្រើពាក្យគន្លឹះបម្រុងជាឈ្មោះតារាង។",
    ],
    step: [
      "Supply your query in source, select the engine dialect, toggle includeWhitespace if spacing tokens matter, and inspect the token list.",
      "បញ្ចូលសំណួរក្នុង source ជ្រើស dialect របស់ម៉ាស៊ីន បើក includeWhitespace បើត្រូវមើលចន្លោះ រួចពិនិត្យបញ្ជី token។",
    ],
    useCase: [
      "Confirm whether a column named order or user is lexed as a reserved keyword or a quoted identifier in PostgreSQL.",
      "ផ្ទៀងផ្ទាត់ថាជួរឈរឈ្មោះ order ឬ user ត្រូវបានញែកជាពាក្យគន្លឹះបម្រុង ឬជាឈ្មោះសម្គាល់ក្នុងសញ្ញាសម្រង់លើ PostgreSQL។",
    ],
    bestPractice: [
      "Enable includeWhitespace when diagnosing broken heredocs, Windows CRLF drift, or accidental tabs inside pasted SQL.",
      "បើក includeWhitespace ពេលស្វែងរកបញ្ហា CRLF ឬតួអក្សរ tab ដែលច្រឡំបញ្ចូលក្នុង SQL ដែលបានចម្លង។",
    ],
    security: [
      "Token output echoes literal strings verbatim, so mask API secrets or personal records before embedding highlighted snippets in wikis.",
      "លទ្ធផល token បង្ហាញខ្សែអក្សរតម្លៃដើមទាំងស្រុង ដូច្នេះត្រូវលាក់កូនសោ API ឬទិន្នន័យផ្ទាល់ខ្លួនមុនដាក់ក្នុងឯកសារសាធារណៈ។",
    ],
    related: "sql-viewer",
    errorProblem: ["Identifiers or strings tokenize under unexpected kinds.", "ឈ្មោះសម្គាល់ ឬខ្សែអក្សរត្រូវបានបំបែកជាប្រភេទ token ខុសពីការរំពឹងទុក។"],
    errorCause: [
      "Backtick identifiers from MySQL or bracketed names from SQL Server require the corresponding dialect lexer rules.",
      "សញ្ញា backtick របស់ MySQL ឬវង់ក្រចកជ្រុងរបស់ SQL Server ត្រូវការច្បាប់ lexer របស់ dialect នោះផ្ទាល់។",
    ],
    errorFix: [
      "Pick the exact database engine in dialect so quoted identifiers, dollar-quoted strings, and comments classify accurately.",
      "ជ្រើស dialect ម៉ាស៊ីនទិន្នន័យឱ្យត្រឹមត្រូវ ដើម្បីឱ្យឈ្មោះសម្គាល់ ខ្សែអក្សរ dollar-quote និងមតិយោបល់ចែកប្រភេទត្រូវ។",
    ],
    verifyLabel: ["Verify dialect quoting rules directly in MySQL client", "ផ្ទៀងផ្ទាត់ច្បាប់ដាក់សញ្ញាសម្រង់ឈ្មោះសម្គាល់ផ្ទាល់ក្នុង MySQL"],
    verifyCommand: 'mysql --batch -e "EXPLAIN SELECT `order` FROM (SELECT 1 AS `order`) t;"',
  },

  "sql-comment-remover": {
    nameKh: "កម្មវិធីលុបមតិយោបល់ SQL",
    overview: [
      "Strip single-line (-- or #) and block (/* ... */) comments from SQL scripts while leaving string literals and optional optimizer hints untouched.",
      "លុបមតិយោបល់មួយបន្ទាត់ (-- ឬ #) និងប្លុក (/* ... */) ចេញពីស្គ្រីប SQL ដោយរក្សាខ្សែអក្សរតម្លៃ និង optimizer hints ជាជម្រើស។",
    ],
    purpose: [
      "Clean annotated SQL before feeding statements into strict JDBC drivers, legacy ETL parsers, or customer-facing deliverables.",
      "សម្អាតមតិយោបល់ចេញពី SQL មុនបញ្ជូនទៅកម្មវិធីបញ្ជា JDBC តឹងរ៉ឹង ប្រព័ន្ធ ETL ចាស់ ឬឯកសារប្រគល់ជូនអតិថិជន។",
    ],
    whenToUse: [
      "Run comment removal whenever internal ticket IDs, developer notes, or incompatible comment styles must be stripped cleanly.",
      "ប្រើពេលត្រូវដកលេខសំបុត្រផ្ទៃក្នុង កំណត់ចំណាំអ្នកអភិវឌ្ឍន៍ ឬទម្រង់មតិយោបល់ដែលមិនគាំទ្រចេញពីស្គ្រីប។",
    ],
    step: [
      "Paste SQL into source, choose your dialect, toggle keepHints on to protect /*+ ... */ directives, and generate no-comments.sql.",
      "បិទភ្ជាប់ SQL ក្នុង source ជ្រើស dialect បើក keepHints ដើម្បីការពារ /*+ ... */ រួចបង្កើតឯកសារ no-comments.sql។",
    ],
    useCase: [
      "Remove internal Jira references from a vendor migration script while preserving Oracle /*+ PARALLEL(4) */ execution hints.",
      "លុបលេខយោង Jira ផ្ទៃក្នុងចេញពីស្គ្រីប migration ដោយរក្សាទុក optimizer hint /*+ PARALLEL(4) */ របស់ Oracle។",
    ],
    bestPractice: [
      "Always enable keepHints for Oracle and MySQL performance-tuned queries so stripping annotations never degrades query plans.",
      "បើក keepHints ជានិច្ចសម្រាប់សំណួរ Oracle និង MySQL ដែលបានកែលម្អល្បឿន ដើម្បីកុំឱ្យបាត់បង់ផែនការដំណើរការ។",
    ],
    security: [
      "Removing developer comments prevents leaking internal server hostnames, legacy schema passwords, or incident details to external partners.",
      "ការលុបមតិយោបល់ជួយការពារកុំឱ្យធ្លាយឈ្មោះម៉ាស៊ីនមេផ្ទៃក្នុង ព័ត៌មានសម្ងាត់ចាស់ ឬព័ត៌មានបញ្ហាប្រព័ន្ធទៅដៃគូខាងក្រៅ។",
    ],
    related: "sql-comment-generator",
    errorProblem: [
      "Optimizer hints or comment-like text inside strings behaves unexpectedly.",
      "Optimizer hints ត្រូវបានលុប ឬអត្ថបទស្រដៀងមតិយោបល់ក្នុងខ្សែអក្សរមានបញ្ហា។",
    ],
    errorCause: [
      "Leaving keepHints unchecked strips /*+ directives along with regular block comments, or an unclosed block comment swallows trailing SQL.",
      "ការមិនបើក keepHints នឹងលុប /*+ ជាមួយមតិយោបល់ធម្មតា ឬមតិយោបល់ប្លុកមិនបានបិទលេបយក SQL ខាងក្រោម។",
    ],
    errorFix: [
      "Turn on keepHints to retain optimizer directives and ensure every /* opener has a matching */ terminator in source.",
      "បើក keepHints ដើម្បីរក្សា optimizer directives ហើយពិនិត្យឱ្យគ្រប់ /* មានសញ្ញាបិទ */ ត្រឹមត្រូវក្នុង source។",
    ],
    verifyLabel: ["Confirm no remaining comment markers appear in cleaned SQL", "ផ្ទៀងផ្ទាត់ថាមិនមានសញ្ញាមតិយោបល់សេសសល់ក្នុង SQL ដែលបានសម្អាត"],
    verifyCommand: "grep -nE '(--|/\\*)' no-comments.sql || echo 'Clean: no SQL comments found'",
  },

  "sql-comment-generator": {
    nameKh: "កម្មវិធីបង្កើតមតិយោបល់ SQL",
    overview: [
      "Automatically prepend structured statement headers, inline banners, or single-line annotations across every statement in a SQL script.",
      "បន្ថែមមតិយោបល់ក្បាល ប្លុក ឬមួយបន្ទាត់ដែលមានរចនាសម្ពន្ធស្មើគ្នាដោយស្វ័យប្រវត្តិពីលើពាក្យបញ្ជានីមួយៗក្នុងស្គ្រីប SQL។",
    ],
    purpose: [
      "Document authorship, dialect context, statement type, line range, and business intent consistently across migration repositories.",
      "កត់ត្រាអ្នកនិពន្ធ dialect ប្រភេទពាក្យបញ្ជា ជួរបន្ទាត់ និងគោលបំណងធុរកិច្ចឱ្យមានស្តង់ដារដូចគ្នាក្នុងឃ្លាំង migration។",
    ],
    whenToUse: [
      "Annotate release scripts, DBA runbooks, or shared analytics queries before archiving them in version control.",
      "ប្រើសម្រាប់ដាក់កំណត់ចំណាំលើស្គ្រីបដាក់ពង្រាយ សៀវភៅណែនាំ DBA ឬសំណួរវិភាគរួមមុនរក្សាទុកក្នុង Git។",
    ],
    step: [
      "Insert your SQL into source, choose dialect, select style (header, line, or block), fill author and purpose, then run.",
      "បញ្ចូល SQL ក្នុង source ជ្រើស dialect កំណត់ style (header, line ឬ block) បំពេញ author និង purpose រួចដំណើរការ។",
    ],
    useCase: [
      "Stamp a five-statement quarterly reconciliation script with structured header blocks listing the finance squad and audit ticket.",
      "បន្ថែមប្លុកមតិយោបល់ក្បាលលើស្គ្រីបផ្ទៀងផ្ទាត់គណនីប្រចាំត្រីមាស ដោយបញ្ជាក់ក្រុមហិរញ្ញវត្ថុ និងលេខសំបុត្រសវនកម្ម។",
    ],
    bestPractice: [
      "Explain why a query or schema change exists inside purpose rather than merely restating SQL keywords already visible below.",
      "សរសេរមូលហេតុធុរកិច្ចនៃការផ្លាស់ប្ដូរក្នុង purpose ជំនួសឱ្យការនិយាយឡើងវិញនូវពាក្យបញ្ជា SQL ដែលមើលឃើញស្រាប់។",
    ],
    security: [
      "Keep author and purpose free of personal phone numbers, database credentials, or internal IP addresses because headers are often committed publicly.",
      "កុំដាក់លេខទូរស័ព្ទ ពាក្យសម្ងាត់មូលដ្ឋានទិន្នន័យ ឬអាសយដ្ឋាន IP ផ្ទៃក្នុងក្នុង author និង purpose ព្រោះមតិយោបល់ត្រូវបានរក្សាទុកក្នុងកូដ។",
    ],
    related: "sql-comment-remover",
    errorProblem: ["Generator fails with EMPTY_SQL when annotating input.", "កម្មវិធីបង្កើតមតិយោបល់បង្ហាញកំហុស EMPTY_SQL ពេលដំណើរការ។"],
    errorCause: [
      "The source box contains only whitespace, comments, or stray semicolons with no executable SQL statement to annotate.",
      "ប្រអប់ source មានតែចន្លោះទទេ មតិយោបល់ ឬសញ្ញា ; ដោយគ្មានពាក្យបញ្ជា SQL ពិតប្រាកដ។",
    ],
    errorFix: [
      "Paste at least one concrete SQL statement into source and rerun with your preferred style, author, and purpose values.",
      "បញ្ចូលពាក្យបញ្ជា SQL យ៉ាងតិចមួយក្នុង source ហើយដំណើរការម្ដងទៀតជាមួយ style, author និង purpose ដែលចង់បាន។",
    ],
    verifyLabel: ["Verify commented SQL still parses cleanly in PostgreSQL", "ផ្ទៀងផ្ទាត់ថា SQL ដែលបានបន្ថែមមតិយោបល់នៅតែត្រឹមត្រូវលើ PostgreSQL"],
    verifyCommand:
      'psql -v ON_ERROR_STOP=1 -f commented.sql --dry-run 2>/dev/null || psql -v ON_ERROR_STOP=1 -c "BEGIN; \\i commented.sql" -c "ROLLBACK;"',
  },

  "sql-indentation-fixer": {
    nameKh: "កម្មវិធីកែការចូលបន្ទាត់ SQL",
    overview: [
      "Repair ragged spacing and misaligned nested subqueries while strictly preserving your original SQL keyword capitalization.",
      "ជួសជុលការចូលបន្ទាត់មិនស្មើគ្នា និង subquery ត្រួតជាន់គ្នាឱ្យត្រង់ជួរ ដោយរក្សាទម្រង់អក្សរធំតូចនៃពាក្យគន្លឹះដើមទាំងស្រុង។",
    ],
    purpose: [
      "Normalize spaces or tabs across deeply nested CTEs, CASE expressions, and JOIN trees without triggering unrelated casing diffs.",
      "រៀបចំចន្លោះ ឬ tab ឱ្យស្មើគ្នាលើ CTE, CASE និង JOIN ជ្រៅៗ ដោយមិនធ្វើឱ្យប៉ះពាល់ដល់ទម្រង់អក្សរពាក្យគន្លឹះដើម។",
    ],
    whenToUse: [
      "Choose this fixer when a repository mandates lowercase or mixed-case SQL keywords and only indentation needs cleanup.",
      "ប្រើនៅពេលឃ្លាំងកូដកំណត់ឱ្យប្រើពាក្យគន្លឹះអក្សរតូច ឬចម្រុះ ហើយអ្នកត្រូវការកែតែការចូលបន្ទាត់ប៉ុណ្ណោះ។",
    ],
    step: [
      "Paste messy SQL into source, choose the matching dialect, set indent between 1 and 8 spaces or enable useTabs, then run.",
      "បិទភ្ជាប់ SQL ក្នុង source ជ្រើស dialect ឱ្យត្រូវ កំណត់ indent ពី 1 ដល់ 8 ចន្លោះ ឬបើក useTabs រួចដំណើរការ។",
    ],
    useCase: [
      "Fix mixed 2-space, 4-space, and tab indentation inside a legacy 200-line reporting view without altering its lowercase keywords.",
      "កែការចូលបន្ទាត់លាយឡំរវាង 2 ចន្លោះ 4 ចន្លោះ និង tab ក្នុង view របាយការណ៍ 200 បន្ទាត់ ដោយរក្សាពាក្យគន្លឹះអក្សរតូចដើម។",
    ],
    bestPractice: [
      "Match indent and useTabs to your project's .editorconfig file so every developer's IDE agrees with the repaired output.",
      "កំណត់ indent និង useTabs ឱ្យដូចឯកសារ .editorconfig របស់គម្រោង ដើម្បីឱ្យ IDE របស់សមាជិកគ្រប់រូបបង្ហាញដូចគ្នា។",
    ],
    security: [
      "Indentation repair validates syntax locally without executing queries; always verify diff boundaries before pushing to shared migration folders.",
      "ការកែការចូលបន្ទាត់ផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធក្នុងកម្មវិធីរុករកដោយមិនប្រតិបត្តិសំណួរទេ ប៉ុន្តែត្រូវពិនិត្យ diff មុនបញ្ជូនទៅឃ្លាំង migration។",
    ],
    related: "sql-keyword-case-converter",
    errorProblem: ["Indentation fixer stops with SYNTAX_ERROR on broken SQL.", "កម្មវិធីកែការចូលបន្ទាត់បញ្ឈប់ដោយសារ SYNTAX_ERROR លើ SQL ខូច។"],
    errorCause: [
      "Unbalanced parentheses in a subquery or an unrecognized vendor clause prevented the parser from mapping indentation levels.",
      "វង់ក្រចកមិនស្មើគូក្នុង subquery ឬឃ្លាជាក់លាក់តាម dialect មិនត្រឹមត្រូវ រារាំងការគណនាកម្រិតចូលបន្ទាត់។",
    ],
    errorFix: [
      "Select the exact dialect for your script, balance missing parentheses or quotes at the reported line, and rerun.",
      "ជ្រើស dialect ឱ្យត្រូវនឹងស្គ្រីប បំពេញវង់ក្រចក ឬសញ្ញាសម្រង់ដែលខ្វះនៅបន្ទាត់រាយការណ៍ រួចដំណើរការម្ដងទៀត។",
    ],
    verifyLabel: [
      "Check indentation uses consistent spaces or tabs in indented.sql",
      "ពិនិត្យការចូលបន្ទាត់ឱ្យប្រាកដថាប្រើចន្លោះ ឬ tab ស្មើគ្នាក្នុង indented.sql",
    ],
    verifyCommand: "awk '/^\\t/{tabs++} /^  /{spaces++} END{printf \"tabs=%d spaces=%d\\n\", tabs+0, spaces+0}' indented.sql",
  },

  "sql-keyword-case-converter": {
    nameKh: "កម្មវិធីបម្លែងទម្រង់អក្សរពាក្យគន្លឹះ SQL",
    overview: [
      "Convert SQL reserved keywords to UPPERCASE, lowercase, or Capitalized style using a dialect-aware tokenizer that never corrupts strings or identifiers.",
      "បម្លែងពាក្យគន្លឹះ SQL ជាអក្សរធំ អក្សរតូច ឬធំដើមពាក្យ ដោយប្រើ tokenizer យល់ dialect ដែលមិនប៉ះពាល់ខ្សែអក្សរ ឬឈ្មោះតារាងឡើយ។",
    ],
    purpose: [
      "Enforce team SQL style guides cleanly across legacy scripts without fragile search-and-replace regexes that mangle data values.",
      "អនុវត្តស្តង់ដារសរសេរ SQL ក្នុងក្រុមលើស្គ្រីបចាស់ៗ ដោយមិនប្រើ regex ជំនួសអក្សរដែលងាយធ្វើឱ្យខូចតម្លៃទិន្នន័យ។",
    ],
    whenToUse: [
      "Use before submitting SQL style-cleanup commits or preparing code samples for technical guides and query linters.",
      "ប្រើមុន commit កែស្តង់ដារ SQL ឬពេលរៀបចំឧទាហរណ៍កូដសម្រាប់ឯកសារបច្ចេកទេស និងកម្មវិធី linter។",
    ],
    step: [
      "Paste SQL into source, choose the target dialect, pick keywordCase (upper, lower, or capitalize), and run conversion.",
      "បិទភ្ជាប់ SQL ក្នុង source ជ្រើស dialect គោលដៅ កំណត់ keywordCase (upper, lower ឬ capitalize) រួចដំណើរការបម្លែង។",
    ],
    useCase: [
      "Convert a lowercase ad-hoc analytics script into uppercase keywords to satisfy a strict CI SQL Linter rule.",
      "បម្លែងស្គ្រីបវិភាគដែលសរសេរពាក្យគន្លឹះជាអក្សរតូចទាំងអស់ ទៅជាអក្សរធំដើម្បីឆ្លងកាត់ច្បាប់ SQL Linter ក្នុង CI។",
    ],
    bestPractice: [
      "Choose upper for conventional SQL readability so keywords visually separate from snake_case table and column identifiers.",
      "ជ្រើស upper ដើម្បីឱ្យពាក្យគន្លឹះ SQL លេចធ្លោដាច់ពីឈ្មោះតារាង និងជួរឈរ snake_case ធ្វើឱ្យងាយអាន។",
    ],
    security: [
      "Because tokenization skips string literals and quoted identifiers, case conversion preserves passwords, hashes, and case-sensitive predicates.",
      "ដោយសារ tokenizer រំលងខ្សែអក្សរតម្លៃ និងឈ្មោះក្នុងសញ្ញាសម្រង់ ការបម្លែងមិនប៉ះពាល់ដល់តម្លៃដែលប្រកាន់អក្សរធំតូចទេ។",
    ],
    related: "sql-linter",
    errorProblem: ["A dialect-specific keyword stayed unchanged after conversion.", "ពាក្យគន្លឹះជាក់លាក់ខ្លះមិនបានប្តូរទម្រង់អក្សរក្រោយបម្លែង។"],
    errorCause: [
      "Quoted identifiers or vendor-specific non-reserved tokens are intentionally preserved as identifiers rather than rewritten as keywords.",
      "ឈ្មោះសម្គាល់ក្នុងសញ្ញាសម្រង់ ឬពាក្យមិនមែនពាក្យគន្លឹះបម្រុងរបស់ dialect ត្រូវបានរក្សាទុកដើម្បីការពារការខូចឈ្មោះ។",
    ],
    errorFix: [
      "Verify dialect matches your engine and check whether the word is quoted or an unreserved function name.",
      "ផ្ទៀងផ្ទាត់ថា dialect ត្រូវនឹងម៉ាស៊ីនទិន្នន័យ ហើយពិនិត្យមើលថាតើពាក្យនោះជាឈ្មោះក្នុងសញ្ញាសម្រង់ ឬជាឈ្មោះអនុគមន៍។",
    ],
    verifyLabel: ["Confirm case-converted SQL executes identically in SQLite", "ផ្ទៀងផ្ទាត់ថា SQL ដែលបម្លែងទម្រង់អក្សររួចដំណើរការដូចដើមក្នុង SQLite"],
    verifyCommand: 'sqlite3 :memory: "$(cat cased.sql)"',
  },

  "sql-query-splitter": {
    nameKh: "កម្មវិធីបំបែកពាក្យបញ្ជា SQL",
    overview: [
      "Split multi-statement SQL scripts into indexed individual statements while respecting quoted strings, comments, and PostgreSQL dollar-quoted blocks.",
      "បំបែកស្គ្រីប SQL ច្រើនពាក្យបញ្ជាទៅជាបញ្ជីពាក្យបញ្ជាដាច់ដោយឡែក ដោយគោរពខ្សែអក្សរក្នុងសញ្ញាសម្រង់ មតិយោបល់ និងប្លុក dollar-quote។",
    ],
    purpose: [
      "Break bundled deployment or dump files into discrete executable units for drivers that allow only one SQL statement per call.",
      "បំបែកឯកសារដាក់ពង្រាយ ឬ dump ជាពាក្យបញ្ជាមួយៗ សម្រាប់កម្មវិធីបញ្ជាទិន្នន័យដែលអនុញ្ញាតឱ្យដំណើរការតែមួយពាក្យបញ្ជាក្នុងមួយលើក។",
    ],
    whenToUse: [
      "Use when preparing SQL files for single-statement JDBC/ODBC runners, automated migration executors, or per-statement audit logging.",
      "ប្រើពេលរៀបចំឯកសារ SQL សម្រាប់កម្មវិធី JDBC/ODBC ដែលដំណើរការម្ដងមួយពាក្យបញ្ជា ឬការកត់ត្រាសវនកម្មតាមពាក្យបញ្ជា។",
    ],
    step: [
      "Paste the combined SQL script into source, set dialect for proper block delimiters, toggle includeEmpty if blank slots are needed, and run.",
      "បិទភ្ជាប់ស្គ្រីប SQL រួមក្នុង source កំណត់ dialect ឱ្យត្រូវនឹងសញ្ញាខណ្ឌប្លុក បើក includeEmpty បើត្រូវការផ្នែកទទេ រួចដំណើរការ។",
    ],
    useCase: [
      "Divide a PostgreSQL migration containing CREATE FUNCTION $$ ... $$ and three ALTER TABLE calls without splitting inside the function body.",
      "បំបែកស្គ្រីប PostgreSQL ដែលមាន CREATE FUNCTION $$ ... $$ និង ALTER TABLE បី ដោយមិនកាត់ផ្ដាច់ខាងក្នុងតួអនុគមន៍។",
    ],
    bestPractice: [
      "Keep includeEmpty disabled for clean execution arrays and verify line numbers when mapping driver failures back to the original file.",
      "បិទ includeEmpty ដើម្បីបានបញ្ជីពាក្យបញ្ជាស្អាត ហើយប្រើលេខបន្ទាត់ដើម្បីតាមដានកំហុសត្រឡប់ទៅឯកសារដើម។",
    ],
    security: [
      "Splitting scripts reveals hidden second statements appended after semicolons, helping reviewers detect piggybacked DDL or SQL injection payloads.",
      "ការបំបែកស្គ្រីបជួយបង្ហាញពាក្យបញ្ជាទីពីរដែលលាក់ក្រោយសញ្ញា ; ងាយរកឃើញ DDL បង្កប់ ឬការវាយប្រហារ SQL injection។",
    ],
    related: "sql-statement-extractor",
    errorProblem: [
      "Stored procedure or trigger body splits prematurely on internal semicolons.",
      "តួ stored procedure ឬ trigger ត្រូវបានកាត់ផ្ដាច់មុនកំណត់ត្រង់សញ្ញា ; ខាងក្នុង។",
    ],
    errorCause: [
      "Dialect-specific body quoting like PostgreSQL $$ tags or MySQL BEGIN...END blocks was parsed under an incompatible dialect.",
      "ការកំណត់តួអនុគមន៍តាម dialect ដូចជា $$ របស់ PostgreSQL ឬ BEGIN...END របស់ MySQL ត្រូវបានញែកក្រោម dialect ខុស។",
    ],
    errorFix: [
      "Select the matching engine in dialect and wrap procedural bodies using native delimiters before splitting again.",
      "ជ្រើស dialect ឱ្យត្រូវនឹងម៉ាស៊ីនទិន្នន័យ ហើយប្រើសញ្ញាខណ្ឌតួអនុគមន៍តាមស្តង់ដារម៉ាស៊ីននោះមុនបំបែកម្ដងទៀត។",
    ],
    verifyLabel: [
      "Execute split statements sequentially with stop-on-error in psql",
      "ដំណើរការពាក្យបញ្ជាដែលបានបំបែកតាមលំដាប់ដោយបញ្ឈប់ពេលមានកំហុសក្នុង psql",
    ],
    verifyCommand: "psql -v ON_ERROR_STOP=1 --single-transaction -f migration.sql",
  },

  "sql-statement-extractor": {
    nameKh: "កម្មវិធីស្រង់ពាក្យបញ្ជា SQL",
    overview: [
      "Filter a mixed SQL script and extract only statements matching a chosen command type such as SELECT, INSERT, CREATE, ALTER, DROP, or GRANT.",
      "ត្រងស្គ្រីប SQL ចម្រុះ ដើម្បីស្រង់យកតែពាក្យបញ្ជាតាមប្រភេទដែលជ្រើស ដូចជា SELECT, INSERT, CREATE, ALTER, DROP ឬ GRANT។",
    ],
    purpose: [
      "Isolate schema DDL, seed inserts, or privilege grants from monolithic database dumps without manual copy-pasting.",
      "ញែក DDL រចនាសម្ពន្ធ ទិន្នន័យ INSERT ឬការផ្ដល់សិទ្ធិ GRANT ចេញពីឯកសារ dump ធំៗដោយមិនបាច់ចម្លងដោយដៃ។",
    ],
    whenToUse: [
      "Reach for extraction when separating schema creation from seed data, auditing DROP statements, or collecting GRANT rules for security review.",
      "ប្រើពេលបំបែកការបង្កើតតារាងចេញពីទិន្នន័យគំរូ ពិនិត្យពាក្យបញ្ជា DROP ឬប្រមូល GRANT សម្រាប់សវនកម្មសុវត្ថិភាព។",
    ],
    step: [
      "Paste the mixed SQL script into source, choose the proper dialect, select the target statementType filter, and extract.",
      "បិទភ្ជាប់ស្គ្រីប SQL ចម្រុះក្នុង source ជ្រើស dialect ឱ្យត្រូវ កំណត់ statementType ដែលចង់ស្រង់ រួចដំណើរការ។",
    ],
    useCase: [
      "Pull every GRANT and REVOKE statement out of a 500-line deployment bundle for a security compliance sign-off.",
      "ស្រង់ពាក្យបញ្ជា GRANT និង REVOKE ទាំងអស់ចេញពីស្គ្រីបដាក់ពង្រាយ 500 បន្ទាត់ សម្រាប់ការអនុម័តផ្នែកសុវត្ថិភាព។",
    ],
    bestPractice: [
      "Extract DROP, ALTER, and GRANT statements separately during release audits so high-risk changes receive dedicated DBA approval.",
      "ស្រង់ពាក្យបញ្ជា DROP, ALTER និង GRANT ដាច់ដោយឡែកពេលត្រួតពិនិត្យកំណែថ្មី ដើម្បីឱ្យ DBA អនុម័តការផ្លាស់ប្តូរហានិភ័យខ្ពស់។",
    ],
    security: [
      "Extracting DML INSERT rows from production dumps can concentrate sensitive customer records; sanitize extracted files before sharing.",
      "ការស្រង់ INSERT ចេញពី dump ផលិតកម្មអាចប្រមូលទិន្នន័យអតិថិជនរសើប ដូច្នេះត្រូវលាក់ព័ត៌មានសម្ងាត់មុនចែករំលែក។",
    ],
    related: "sql-query-splitter",
    errorProblem: [
      "Output shows a comment stating no statements of the selected type were found.",
      "លទ្ធផលបង្ហាញមតិយោបល់ថាមិនមានពាក្យបញ្ជាប្រភេទដែលបានជ្រើស។",
    ],
    errorCause: [
      "Queries beginning with WITH (CTEs) classify under WITH rather than SELECT, or the script uses a different command prefix.",
      "សំណួរដែលចាប់ផ្ដើមដោយ WITH (CTE) ត្រូវបានចាត់ថ្នាក់ក្រោម WITH មិនមែន SELECT ឬស្គ្រីបគ្មានពាក្យបញ្ជាប្រភេទនោះ។",
    ],
    errorFix: [
      "Set statementType to WITH for CTE queries or ALL to inspect every statement classification before filtering narrowly.",
      "ប្តូរ statementType ទៅ WITH សម្រាប់សំណួរ CTE ឬ ALL ដើម្បីមើលប្រភេទពាក្យបញ្ជាទាំងអស់មុនត្រងលម្អិត។",
    ],
    verifyLabel: ["Count extracted DDL statements and verify syntax in PostgreSQL", "រាប់ចំនួនពាក្យបញ្ជាដែលបានស្រង់ និងពិនិត្យក្នុង PostgreSQL"],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN; \\i select-statements.sql" -c "ROLLBACK;"',
  },

  "sql-query-builder": {
    nameKh: "កម្មវិធីសាងសង់សំណួរ SQL",
    overview: [
      "Assemble dialect-accurate SELECT queries visually from table, column, filter, sorting, and pagination inputs with automatic identifier quoting.",
      "បង្កើតសំណួរ SELECT ត្រឹមត្រូវតាម dialect ពីទម្រង់បញ្ចូលតារាង ជួរឈរ លក្ខខណ្ឌតម្រង ការតម្រៀប និងការបែងចែកទំព័រ ដោយដាក់សញ្ញាសម្រង់ស្វ័យប្រវត្តិ។",
    ],
    purpose: [
      "Eliminate boilerplate typos and dialect pagination mismatches when drafting filtered, ordered read queries across seven SQL engines.",
      "កាត់បន្ថយកំហុសវាយអក្សរ និងភាពខុសគ្នានៃ pagination តាម dialect ពេលបង្កើតសំណួរអានទិន្នន័យលើម៉ាស៊ីន SQL ទាំងប្រាំពីរ។",
    ],
    whenToUse: [
      "Use this builder to scaffold safe read queries quickly for analysts, QA checks, or cross-engine pagination syntax reference.",
      "ប្រើសម្រាប់បង្កើតសំណួរអានទិន្នន័យរហ័សសម្រាប់អ្នកវិភាគ ការពិនិត្យ QA ឬពិនិត្យវាក្យសម្ពន្ធ pagination តាមម៉ាស៊ីនទិន្នន័យ។",
    ],
    step: [
      "Select dialect, enter table and columns, toggle distinct, configure whereColumn, whereOperator, whereValue, orderBy, orderDirection, limit, and offset, then build.",
      "ជ្រើស dialect បញ្ចូល table និង columns បើក ឬបិទ distinct កំណត់ whereColumn, whereOperator, whereValue, orderBy, orderDirection, limit និង offset រួចបង្កើត។",
    ],
    useCase: [
      "Build a SQL Server OFFSET/FETCH query listing the 25 highest-value paid orders without memorizing T-SQL pagination keywords.",
      "បង្កើតសំណួរ OFFSET/FETCH សម្រាប់ SQL Server ដើម្បីទាញយកការបញ្ជាទិញបានបង់ប្រាក់ 25 ជួរខ្ពស់បំផុតដោយមិនបាច់ទន្ទេញវាក្យសម្ពន្ធ។",
    ],
    bestPractice: [
      "Always populate orderBy with a deterministic indexed column whenever using limit and offset so pages never skip or repeat rows.",
      "កំណត់ orderBy លើជួរឈរដែលមាន index ច្បាស់លាស់រាល់ពេលប្រើ limit និង offset ដើម្បីកុំឱ្យទិន្នន័យលោតរំលង ឬជាន់គ្នារវាងទំព័រ។",
    ],
    security: [
      "The builder quotes identifiers and literals safely for static SQL, yet replace whereValue with bound parameters in application code.",
      "កម្មវិធីដាក់សញ្ញាសម្រង់ឈ្មោះសម្គាល់ និងតម្លៃដោយសុវត្ថិភាព ប៉ុន្តែក្នុងកូដកម្មវិធីត្រូវជំនួស whereValue ដោយប៉ារ៉ាម៉ែត្រ bind។",
    ],
    related: "select-query-generator",
    errorProblem: [
      "Generated SQL Server query injects ORDER BY (SELECT NULL) unexpectedly.",
      "សំណួរ SQL Server ដែលបង្កើតឡើងបន្ថែម ORDER BY (SELECT NULL) ដោយស្វ័យប្រវត្តិ។",
    ],
    errorCause: [
      "T-SQL forbids OFFSET ... FETCH NEXT pagination unless an ORDER BY clause is present, so blank orderBy triggers a syntactic fallback.",
      "T-SQL មិនអនុញ្ញាតឱ្យប្រើ OFFSET ... FETCH NEXT ដោយគ្មាន ORDER BY ទេ ដូច្នេះការទុក orderBy ទទេនាំឱ្យប្រព័ន្ធបន្ថែមលំនាំដើម។",
    ],
    errorFix: [
      "Specify an explicit primary key or timestamp column in orderBy alongside orderDirection to guarantee stable row ordering.",
      "បញ្ជាក់ឈ្មោះ primary key ឬជួរឈរពេលវេលាក្នុង orderBy រួមជាមួយ orderDirection ដើម្បីធានាលំដាប់ជួរដេកស្ថិរភាព។",
    ],
    verifyLabel: ["Inspect the execution plan of the built query in PostgreSQL", "ពិនិត្យផែនការដំណើរការនៃសំណួរដែលបានសាងសង់ក្នុង PostgreSQL"],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "EXPLAIN $(cat built-query.sql)"',
  },

  // ── Group 2: Validation & Analysis (12) ─────────────────────────────────────────────────────────
  "sql-syntax-validator": {
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធ SQL",
    overview: [
      "Parse SQL statements against dialect-specific grammars and report exact line, column, parser engine, and diagnostic errors per statement.",
      "ញែកពាក្យបញ្ជា SQL តាមវេយ្យាករណ៍នៃ dialect នីមួយៗ ហើយរាយការណ៍លេខបន្ទាត់ ជួរឈរ ម៉ាស៊ីនញែក និងកំហុសលម្អិតតាមពាក្យបញ្ជា។",
    ],
    purpose: [
      "Catch missing commas, unclosed quotes, broken clauses, and invalid keywords before deploying migrations or running batch jobs.",
      "ចាប់កំហុសខ្វះក្បៀស សញ្ញាសម្រង់មិនបានបិទ ឃ្លាខូច និងពាក្យគន្លឹះមិនត្រឹមត្រូវ មុនពេលដាក់ពង្រាយ migration ឬដំណើរការបាច់។",
    ],
    whenToUse: [
      "Validate newly authored migrations, AI-generated queries, or hand-edited SQL patches before opening a staging pull request.",
      "ផ្ទៀងផ្ទាត់ migration ដែលទើបសរសេរ សំណួរដែលបង្កើតដោយ AI ឬកំណែ SQL ដោយដៃមុនបើក pull request។",
    ],
    step: [
      "Paste your SQL script into source, choose the target dialect, enter the engine version number, and run validation.",
      "បិទភ្ជាប់ស្គ្រីប SQL ក្នុង source ជ្រើស dialect គោលដៅ បំពេញលេខ version របស់ម៉ាស៊ីនទិន្នន័យ រួចដំណើរការផ្ទៀងផ្ទាត់។",
    ],
    useCase: [
      "Verify a multi-statement PostgreSQL 17 DDL migration offline to confirm every CREATE TABLE and CREATE INDEX parses cleanly.",
      "ផ្ទៀងផ្ទាត់ស្គ្រីប DDL PostgreSQL 17 ច្រើនពាក្យបញ្ជាក្រៅបណ្ដាញ ដើម្បីធានាថាគ្រប់ CREATE TABLE និង CREATE INDEX ត្រឹមត្រូវ។",
    ],
    bestPractice: [
      "Pair static syntax validation with a transactional dry run on a staging database because syntax parsers do not verify live table names.",
      "ផ្សំការផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធជាមួយការសាកល្បងក្នុង transaction លើមូលដ្ឋានទិន្នន័យ staging ព្រោះកម្មវិធីញែកមិនស្គាល់ឈ្មោះតារាងជាក់ស្ដែងទេ។",
    ],
    security: [
      "Validation runs entirely in local memory without transmitting proprietary schema blueprints or query literals over any network.",
      "ការផ្ទៀងផ្ទាត់ដំណើរការទាំងស្រុងក្នុងអង្គចងចាំម៉ាស៊ីនអ្នកប្រើ ដោយមិនបញ្ជូនរចនាសម្ពន្ធ schema ឬទិន្នន័យទៅបណ្ដាញខាងក្រៅឡើយ។",
    ],
    related: "sql-linter",
    errorProblem: [
      "Validator flags a syntax error on vendor-specific syntax that works on your server.",
      "កម្មវិធីផ្ទៀងផ្ទាត់រាយការណ៍កំហុសលើវាក្យសម្ពន្ធពិសេសដែលដំណើរការធម្មតាលើម៉ាស៊ីនមេ។",
    ],
    errorCause: [
      "The selected dialect or version does not match the database engine that supports that extension clause.",
      "ការជ្រើស dialect ឬ version មិនស៊ីគ្នានឹងម៉ាស៊ីនមូលដ្ឋានទិន្នន័យដែលគាំទ្រឃ្លាបន្ថែមនោះទេ។",
    ],
    errorFix: [
      "Set dialect to the exact engine (such as postgresql, mysql, oracle, or sqlserver) and update version before rechecking.",
      "កំណត់ dialect ឱ្យចំម៉ាស៊ីនទិន្នន័យ (ដូចជា postgresql, mysql, oracle ឬ sqlserver) ហើយកែ version មុនផ្ទៀងផ្ទាត់ម្ដងទៀត។",
    ],
    verifyLabel: [
      "Compile-check SQL syntax in PostgreSQL without committing changes",
      "ពិនិត្យវាក្យសម្ពន្ធ SQL លើ PostgreSQL ដោយមិនរក្សាទុកការផ្លាស់ប្ដូរ",
    ],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN;" -f script.sql -c "ROLLBACK;"',
  },

  "sql-query-analyzer": {
    nameKh: "កម្មវិធីវិភាគសំណួរ SQL",
    overview: [
      "Perform static AST analysis on SQL queries to list referenced tables, columns, joins, subqueries, CTEs, window functions, and clause flags.",
      "ធ្វើការវិភាគ AST ឋិតិវន្តលើសំណួរ SQL ដើម្បីរាយតារាង ជួរឈរ ចំនួន JOIN, subquery, CTE, window function និងលក្ខណៈឃ្លាសំខាន់ៗ។",
    ],
    purpose: [
      "Surface structural traits like SELECT *, DISTINCT, GROUP BY, ORDER BY, and nested subqueries rapidly without querying a live engine.",
      "បង្ហាញលក្ខណៈរចនាសម្ពន្ធដូចជា SELECT *, DISTINCT, GROUP BY, ORDER BY និង subquery ត្រួតជាន់គ្នាយ៉ាងរហ័សដោយមិនចាំបាច់ភ្ជាប់ម៉ាស៊ីនមេ។",
    ],
    whenToUse: [
      "Inspect unfamiliar BI or ORM queries before estimating performance impact, planning indexes, or documenting data lineage.",
      "ពិនិត្យសំណួរ BI ឬ ORM ដែលមិនធ្លាប់ស្គាល់ មុនប៉ាន់ស្មានផលប៉ះពាល់ល្បឿន រៀបចំ index ឬកត់ត្រាប្រភពទិន្នន័យ។",
    ],
    step: [
      "Paste the query into source, select the appropriate dialect, and run static analysis to inspect tables, columns, and metrics.",
      "បិទភ្ជាប់សំណួរក្នុង source ជ្រើស dialect ដែលសមស្រប រួចដំណើរការវិភាគដើម្បីមើលតារាង ជួរឈរ និងសូចនាកររចនាសម្ពន្ធ។",
    ],
    useCase: [
      "Profile a complex financial reporting query to count its four joins, two CTEs, and check whether SELECT * slipped into a branch.",
      "វិភាគសំណួររបាយការណ៍ហិរញ្ញវត្ថុស្មុគស្មាញ ដើម្បីរាប់ចំនួន JOIN, CTE និងពិនិត្យមើលថាមាន SELECT * លាក់ក្នុងផ្នែកណាមួយឬអត់។",
    ],
    bestPractice: [
      "Treat metrics as STATIC ANALYSIS signals and follow up with EXPLAIN ANALYZE on realistic row volumes before rewriting indexes.",
      "ប្រើលទ្ធផលជាសញ្ញា STATIC ANALYSIS ហើយបន្តពិនិត្យដោយ EXPLAIN ANALYZE លើទិន្នន័យជាក់ស្ដែងមុនកែ index។",
    ],
    security: [
      "Static inspection never contacts external databases, allowing safe triage of confidential business queries inside air-gapped browsers.",
      "ការវិភាគឋិតិវន្តមិនភ្ជាប់ទៅមូលដ្ឋានទិន្នន័យខាងក្រៅទេ ធ្វើឱ្យមានសុវត្ថិភាពសម្រាប់ពិនិត្យសំណួរធុរកិច្ចសម្ងាត់ក្នុងបរិស្ថានបិទជិត។",
    ],
    related: "sql-query-complexity-analyzer",
    errorProblem: [
      "Referenced tables or columns appear incomplete in the analysis summary.",
      "បញ្ជីតារាង ឬជួរឈរដែលបានរាយក្នុងលទ្ធផលវិភាគមិនគ្រប់គ្រាន់។",
    ],
    errorCause: [
      "Syntax errors earlier in the query or unaliased SELECT * expressions prevent full AST traversal of projected columns.",
      "កំហុសវាក្យសម្ពន្ធខាងដើមសំណួរ ឬការប្រើ SELECT * រារាំងកម្មវិធីញែកមិនឱ្យស្រង់ឈ្មោះជួរឈរជាក់លាក់ទាំងអស់។",
    ],
    errorFix: [
      "Resolve any reported diagnostics in source, select the true dialect, and expand wildcards if exact column inventory is needed.",
      "ជួសជុលកំហុសដែលបានរាយការណ៍ក្នុង source ជ្រើស dialect ឱ្យត្រឹមត្រូវ ហើយបញ្ជាក់ឈ្មោះជួរឈរជំនួស * បើត្រូវការបញ្ជីពេញលេញ។",
    ],
    verifyLabel: [
      "Compare static query findings with live PostgreSQL EXPLAIN plan",
      "ប្រៀបធៀបលទ្ធផលវិភាគឋិតិវន្តជាមួយផែនការ EXPLAIN លើ PostgreSQL",
    ],
    verifyCommand: 'psql -c "EXPLAIN (ANALYZE, BUFFERS) $(cat query.sql)"',
  },

  "sql-linter": {
    nameKh: "កម្មវិធីត្រួតពិនិត្យច្បាប់ SQL Linter",
    overview: [
      "Audit SQL scripts for hazardous patterns including unbounded UPDATE/DELETE, SELECT *, LIMIT without ORDER BY, nullable NOT IN traps, and keyword casing.",
      "ត្រួតពិនិត្យស្គ្រីប SQL រកគំរូគ្រោះថ្នាក់ដូចជា UPDATE/DELETE គ្មាន WHERE, SELECT *, LIMIT គ្មាន ORDER BY, NOT IN ជាមួយ NULL និងទម្រង់ពាក្យគន្លឹះ។",
    ],
    purpose: [
      "Prevent production outages and subtle query bugs by enforcing defensive SQL best practices before code ever reaches a database.",
      "ការពារឧប្បត្តិហេតុផលិតកម្ម និងកំហុសសំណួរលាក់មុខ ដោយអនុវត្តច្បាប់សរសេរ SQL សុវត្ថិភាពមុនកូដចូលដល់មូលដ្ឋានទិន្នន័យ។",
    ],
    whenToUse: [
      "Run the linter on every migration script, backfill DML, or repository query review to catch destructive mistakes early.",
      "ដំណើរការ linter លើគ្រប់ស្គ្រីប migration ការបំពេញទិន្នន័យ DML ឬការពិនិត្យកូដដើម្បីចាប់កំហុសបំផ្លាញទិន្នន័យជាមុន។",
    ],
    step: [
      "Paste SQL into source, choose dialect, configure enforceUppercaseKeywords and forbidSelectStar toggles, then run lint checks.",
      "បិទភ្ជាប់ SQL ក្នុង source ជ្រើស dialect កំណត់ប៊ូតុង enforceUppercaseKeywords និង forbidSelectStar រួចដំណើរការពិនិត្យ។",
    ],
    useCase: [
      "Catch a missing WHERE clause on a hotfix UPDATE statement and replace a risky NOT IN subquery with NOT EXISTS during review.",
      "ចាប់ឃើញ UPDATE ជួសជុលបន្ទាន់ដែលភ្លេចឃ្លា WHERE ហើយប្តូរ NOT IN ដែលប្រថុយនឹង NULL ទៅជា NOT EXISTS ពេលត្រួតពិនិត្យ។",
    ],
    bestPractice: [
      "Treat LINT_UNBOUNDED_DML errors as hard release blockers and keep forbidSelectStar enabled for production API queries.",
      "ចាត់ទុកកំហុស LINT_UNBOUNDED_DML ជាការហាមឃាត់ដាច់ខាតមុនដាក់ពង្រាយ និងបើក forbidSelectStar សម្រាប់សំណួរ API ផលិតកម្ម។",
    ],
    security: [
      "Enforcing explicit column projections prevents accidentally leaking newly added sensitive columns such as password_hash via SELECT *.",
      "ការបញ្ជាក់ឈ្មោះជួរឈរច្បាស់លាស់ជួយការពារកុំឱ្យធ្លាយជួរឈរសម្ងាត់ថ្មីៗដូចជា password_hash ដោយចៃដន្យតាម SELECT *។",
    ],
    related: "sql-keyword-case-converter",
    errorProblem: [
      "Linter reports LINT_UNBOUNDED_DML or LINT_NOT_IN_NULL warnings.",
      "កម្មវិធី linter រាយការណ៍កំហុស LINT_UNBOUNDED_DML ឬការព្រមាន LINT_NOT_IN_NULL។",
    ],
    errorCause: [
      "An UPDATE or DELETE omits a WHERE predicate (affecting every row), or NOT IN evaluates against a nullable subquery returning zero rows.",
      "ពាក្យបញ្ជា UPDATE ឬ DELETE គ្មានលក្ខខណ្ឌ WHERE (ប៉ះពាល់គ្រប់ជួរដេក) ឬ NOT IN ប្រៀបធៀបនឹង subquery ដែលអាចមាន NULL។",
    ],
    errorFix: [
      "Add an explicit primary-key WHERE condition to DML statements and rewrite NOT IN subqueries using correlated NOT EXISTS.",
      "បន្ថែមលក្ខខណ្ឌ WHERE លើសោចម្បងក្នុង DML ហើយសរសេរឡើងវិញ NOT IN ទៅជា NOT EXISTS ជំនួសវិញ។",
    ],
    verifyLabel: [
      "Test guarded DML row counts inside a rolled-back MySQL transaction",
      "សាកល្បងចំនួនជួរដេកដែលប៉ះពាល់ដោយ DML ក្នុង transaction របស់ MySQL រួច ROLLBACK",
    ],
    verifyCommand: 'mysql -e "START TRANSACTION; SOURCE patch.sql; SELECT ROW_COUNT(); ROLLBACK;"',
  },

  "sql-statement-analyzer": {
    nameKh: "កម្មវិធីវិភាគប្រភេទពាក្យបញ្ជា SQL",
    overview: [
      "Classify every statement in a SQL batch into DQL, DML, DDL, DCL, TCL, or ADMIN categories while flagging destructive operations automatically.",
      "ចាត់ថ្នាក់ពាក្យបញ្ជានីមួយៗក្នុងស្គ្រីប SQL ជា DQL, DML, DDL, DCL, TCL ឬ ADMIN ព្រមទាំងដាក់ទង់ព្រមានប្រតិបត្តិការបំផ្លាញទិន្នន័យដោយស្វ័យប្រវត្តិ។",
    ],
    purpose: [
      "Deliver an automated risk breakdown for multi-statement deployment scripts so reviewers spot destructive commands immediately.",
      "ផ្ដល់របាយការណ៍បែងចែកហានិភ័យស្វ័យប្រវត្តិសម្រាប់ស្គ្រីបដាក់ពង្រាយច្រើនពាក្យបញ្ជា ដើម្បីឱ្យអ្នកពិនិត្យឃើញពាក្យបញ្ជាគ្រោះថ្នាក់ភ្លាមៗ។",
    ],
    whenToUse: [
      "Use before executing DBA runbooks, third-party migration packs, or CI deployment pipelines requiring change-category sign-off.",
      "ប្រើមុនដំណើរការ runbook របស់ DBA កញ្ចប់ migration ពីភាគីទីបី ឬបំពង់ CI ដែលត្រូវការការអនុម័តតាមប្រភេទការផ្លាស់ប្ដូរ។",
    ],
    step: [
      "Paste the complete SQL batch into source, pick the matching dialect, and inspect byKind counts, categories, and destructive flags.",
      "បិទភ្ជាប់ស្គ្រីប SQL ទាំងមូលក្នុង source ជ្រើស dialect ឱ្យត្រូវ រួចពិនិត្យចំនួន byKind ប្រភេទ និងទង់ destructive។",
    ],
    useCase: [
      "Scan a 40-statement release package to confirm it contains only DDL and TCL statements with zero destructive TRUNCATE or DROP calls.",
      "ស្កេនកញ្ចប់ដាក់ពង្រាយ 40 ពាក្យបញ្ជា ដើម្បីបញ្ជាក់ថាមានតែ DDL និង TCL ដោយគ្មានពាក្យបញ្ជា TRUNCATE ឬ DROP។",
    ],
    bestPractice: [
      "Separate DDL, DML backfills, and DCL permission scripts into distinct files because MySQL and Oracle implicitly commit on DDL.",
      "បំបែក DDL ការបំពេញទិន្នន័យ DML និងការផ្ដល់សិទ្ធិ DCL ជាឯកសារដាច់ដោយឡែក ព្រោះ MySQL និង Oracle ធ្វើ commit ស្វ័យប្រវត្តិលើ DDL។",
    ],
    security: [
      "Review any DCL (GRANT/REVOKE) or destructive flags under least-privilege policies and verify backups before running flagged statements.",
      "ត្រួតពិនិត្យពាក្យបញ្ជា DCL (GRANT/REVOKE) ឬទង់ destructive តាមគោលការណ៍សិទ្ធិអប្បបរមា និងបញ្ជាក់ការបម្រុងទុកមុនដំណើរការ។",
    ],
    related: "sql-statement-extractor",
    errorProblem: [
      "A statement is flagged destructive=true when you expected a safe update.",
      "ពាក្យបញ្ជាមួយត្រូវបានដាក់ទង់ destructive=true ខណៈអ្នករំពឹងថាជាការកែប្រែមានសុវត្ថិភាព។",
    ],
    errorCause: [
      "DROP, TRUNCATE, or any UPDATE/DELETE statement lacking a WHERE clause automatically sets destructive to true.",
      "ពាក្យបញ្ជា DROP, TRUNCATE ឬ UPDATE/DELETE ដែលគ្មានឃ្លា WHERE ត្រូវបានចាត់ទុកថា destructive ដោយស្វ័យប្រវត្តិ។",
    ],
    errorFix: [
      "Inspect the statement at the reported startLine and add an explicit WHERE filter or isolate intentional drops behind backup approvals.",
      "ពិនិត្យពាក្យបញ្ជានៅបន្ទាត់ startLine ដែលរាយការណ៍ ហើយបន្ថែម WHERE ឬញែកការលុបដោយចេតនាឱ្យមានការអនុម័តបម្រុងទុក។",
    ],
    verifyLabel: ["Audit statement types in a SQLite script before execution", "ពិនិត្យប្រភេទពាក្យបញ្ជាក្នុងស្គ្រីប SQLite មុនដំណើរការជាក់ស្ដែង"],
    verifyCommand: 'sqlite3 -bail :memory: ".read release.sql"',
  },

  "sql-table-reference-extractor": {
    nameKh: "កម្មវិធីស្រង់ឈ្មោះតារាងពី SQL",
    overview: [
      "Extract every unique schema-qualified and unqualified table referenced across FROM, JOIN, INSERT, UPDATE, DELETE, and subqueries.",
      "ស្រង់ឈ្មោះតារាងទាំងអស់ដែលបានយោងក្នុង FROM, JOIN, INSERT, UPDATE, DELETE និង subquery ទាំងមាន និងគ្មានឈ្មោះ schema។",
    ],
    purpose: [
      "Build rapid impact inventories and data-lineage lists showing which tables a complex query or stored script touches.",
      "បង្កើតបញ្ជីផលប៉ះពាល់ និងខ្សែសង្វាក់ទិន្នន័យយ៉ាងរហ័ស ដើម្បីដឹងថាសំណួរ ឬស្គ្រីបស្មុគស្មាញប៉ះពាល់តារាងណាខ្លះ។",
    ],
    whenToUse: [
      "Run before renaming or deprecating a table, auditing read/write permissions, or documenting ETL upstream dependencies.",
      "ប្រើមុនពេលប្ដូរឈ្មោះ ឬលុបតារាងចាស់ សវនកម្មសិទ្ធិអាន/សរសេរ ឬកត់ត្រាការពឹងផ្អែកប្រភពទិន្នន័យ ETL។",
    ],
    step: [
      "Paste SQL queries or views into source, select the right dialect, and run to obtain uniqueTables and full reference locations.",
      "បិទភ្ជាប់សំណួរ SQL ឬ view ក្នុង source ជ្រើស dialect ឱ្យត្រូវ រួចដំណើរការដើម្បីទទួលបញ្ជី uniqueTables និងទីតាំងយោង។",
    ],
    useCase: [
      "List every source table read by a nested 120-line analytics view so a database administrator can grant minimal SELECT privileges.",
      "រាយតារាងប្រភពទាំងអស់ដែលអានដោយ view វិភាគ 120 បន្ទាត់ ដើម្បីឱ្យ DBA ផ្ដល់សិទ្ធិ SELECT តែលើតារាងចាំបាច់ប៉ុណ្ណោះ។",
    ],
    bestPractice: [
      "Schema-qualify table names (such as billing.invoices) in multi-schema databases so extracted inventories remain unambiguous.",
      "សរសេរឈ្មោះ schema ភ្ជាប់ជាមួយតារាង (ដូចជា billing.invoices) ក្នុងមូលដ្ឋានទិន្នន័យច្រើន schema ដើម្បីកុំឱ្យច្រឡំឈ្មោះ។",
    ],
    security: [
      "Comparing extracted table lists against role grants exposes overly broad table access or accidental references to PII tables.",
      "ការប្រៀបធៀបបញ្ជីតារាងដែលស្រង់បានជាមួយសិទ្ធិ role ជួយរកឃើញការផ្ដល់សិទ្ធិលើស ឬការយោងច្រឡំទៅតារាងទិន្នន័យផ្ទាល់ខ្លួន។",
    ],
    related: "sql-column-reference-extractor",
    errorProblem: ["A CTE alias or derived table appears or goes missing unexpectedly.", "ឈ្មោះ CTE ឬ derived table បង្ហាញ ឬបាត់ខុសពីការរំពឹងទុក។"],
    errorCause: [
      "CTE names behave like virtual tables inside WITH queries, and dynamic SQL strings inside EXEC cannot be resolved statically.",
      "ឈ្មោះ CTE មានលក្ខណៈដូចតារាងនិម្មិតក្នុងសំណួរ WITH ហើយ SQL ជាខ្សែអក្សរក្នុង EXEC មិនអាចញែកឋិតិវន្តបានទេ។",
    ],
    errorFix: [
      "Cross-check CTE names defined after WITH against uniqueTables and expand any dynamic query text before extracting.",
      "ផ្ទៀងផ្ទាត់ឈ្មោះ CTE ក្រោយ WITH ធៀបនឹង uniqueTables ហើយពន្លាតអត្ថបទសំណួរ dynamic មុនស្រង់ឈ្មោះតារាង។",
    ],
    verifyLabel: ["Confirm extracted tables exist in the PostgreSQL catalog", "ផ្ទៀងផ្ទាត់ថាតារាងដែលស្រង់បានមានពិតក្នុងកាតាឡុក PostgreSQL"],
    verifyCommand:
      "psql -c \"SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema');\"",
  },

  "sql-column-reference-extractor": {
    nameKh: "កម្មវិធីស្រង់ឈ្មោះជួរឈរពី SQL",
    overview: [
      "Extract all unique column references across SELECT lists, JOIN predicates, WHERE filters, GROUP BY, and ORDER BY clauses.",
      "ស្រង់ឈ្មោះជួរឈរទាំងអស់ដែលបានប្រើក្នុង SELECT, JOIN, WHERE, GROUP BY និង ORDER BY ទាំងមាន និងគ្មានឈ្មោះតារាងភ្ជាប់។",
    ],
    purpose: [
      "Identify which columns a query depends on before dropping, renaming, masking, or indexing attributes on production tables.",
      "កំណត់ជួរឈរដែលសំណួរពឹងផ្អែក មុនពេលលុប ប្ដូរឈ្មោះ បិទបាំងទិន្នន័យ ឬបង្កើត index លើតារាងផលិតកម្ម។",
    ],
    whenToUse: [
      "Use during schema refactoring, PII column audits, or covering-index design when you need exact column coverage.",
      "ប្រើពេលកែរចនាសម្ពន្ធ schema សវនកម្មជួរឈរ PII ឬរចនា covering index ដែលត្រូវការបញ្ជីជួរឈរជាក់លាក់។",
    ],
    step: [
      "Paste your SQL statement into source, pick the target dialect, and execute to list uniqueColumns and table-qualified references.",
      "បិទភ្ជាប់ពាក្យបញ្ជា SQL ក្នុង source ជ្រើស dialect គោលដៅ រួចដំណើរការដើម្បីមើល uniqueColumns និងការយោងតាមតារាង។",
    ],
    useCase: [
      "Audit ten reporting queries to confirm none reference deprecated credit_card_last4 or unmasked national_id columns.",
      "សវនកម្មសំណួររបាយការណ៍ដប់ ដើម្បីបញ្ជាក់ថាគ្មានសំណួរណាយោងទៅជួរឈរចាស់ credit_card_last4 ឬ national_id ឡើយ។",
    ],
    bestPractice: [
      "Qualify column names with table aliases in multi-table joins so extracted column lists map cleanly back to each owning table.",
      "ដាក់ឈ្មោះជំនួសតារាងពីមុខជួរឈរក្នុងសំណួរ JOIN ច្រើនតារាង ដើម្បីឱ្យបញ្ជីជួរឈរដែលស្រង់បានដឹងច្បាស់ថានៅតារាងណា។",
    ],
    security: [
      "Column-level inventory checks help enforce GDPR and PCI minimization by confirming queries touch only approved non-sensitive fields.",
      "ការត្រួតពិនិត្យបញ្ជីជួរឈរជួយអនុវត្តគោលការណ៍ GDPR និង PCI ដោយធានាថាសំណួរអានតែជួរឈរដែលបានអនុញ្ញាតប៉ុណ្ណោះ។",
    ],
    related: "sql-table-reference-extractor",
    errorProblem: ["Columns projected through SELECT * do not appear individually.", "ជួរឈរដែលទាញតាម SELECT * មិនបង្ហាញឈ្មោះមួយៗក្នុងលទ្ធផលទេ។"],
    errorCause: [
      "Without live database catalog metadata, static AST parsing cannot expand wildcard * tokens into underlying table columns.",
      "ដោយគ្មានទិន្នន័យកាតាឡុកមូលដ្ឋានទិន្នន័យផ្ទាល់ ការញែក AST ឋិតិវន្តមិនអាចពន្លាតសញ្ញា * ទៅជាឈ្មោះជួរឈរបានទេ។",
    ],
    errorFix: [
      "Replace SELECT * with explicit column names in source and rerun extraction to obtain a complete column inventory.",
      "ជំនួស SELECT * ដោយឈ្មោះជួរឈរជាក់លាក់ក្នុង source រួចដំណើរការស្រង់ម្ដងទៀតដើម្បីបានបញ្ជីពេញលេញ។",
    ],
    verifyLabel: ["Verify column names against MySQL information_schema metadata", "ផ្ទៀងផ្ទាត់ឈ្មោះជួរឈរធៀបនឹង information_schema ក្នុង MySQL"],
    verifyCommand: 'mysql -e "SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = DATABASE();"',
  },

  "sql-dependency-analyzer": {
    nameKh: "កម្មវិធីវិភាគការពឹងផ្អែកវត្ថុ SQL",
    overview: [
      "Build a directed dependency graph across tables, foreign keys, views, materialized views, and triggers, computing topological creation order and cycles.",
      "សាងសង់ក្រាហ្វការពឹងផ្អែករវាងតារាង foreign key, view, materialized view និង trigger ព្រមទាំងគណនាលំដាប់បង្កើត និងរកវដ្ដជាន់គ្នា។",
    ],
    purpose: [
      "Determine the exact safe sequence for creating or tearing down interdependent database objects without hitting missing-reference errors.",
      "កំណត់លំដាប់ត្រឹមត្រូវសម្រាប់បង្កើត ឬលុបវត្ថុមូលដ្ឋានទិន្នន័យដែលពឹងផ្អែកគ្នា ដោយមិនជួបកំហុសរកមិនឃើញតារាងយោង។",
    ],
    whenToUse: [
      "Analyze full schema DDL before splitting migrations, seeding test environments, or planning reverse-order teardown scripts.",
      "វិភាគ DDL ទាំងមូលមុនបំបែក migration បញ្ចូលទិន្នន័យសាកល្បង ឬរៀបចំស្គ្រីបលុបតារាងតាមលំដាប់បញ្ច្រាស។",
    ],
    step: [
      "Paste your schema DDL into source, choose the matching dialect, and inspect creationOrder, dependency edges, hasCycles, and cyclicNodes.",
      "បិទភ្ជាប់ DDL រចនាសម្ពន្ធក្នុង source ជ្រើស dialect ឱ្យត្រូវ រួចពិនិត្យ creationOrder ទំនាក់ទំនងពឹងផ្អែក hasCycles និង cyclicNodes។",
    ],
    useCase: [
      "Order twelve e-commerce tables, two reporting views, and an audit trigger so fresh CI databases initialize without foreign-key failures.",
      "តម្រៀបលំដាប់តារាងពាណិជ្ជកម្មអេឡិចត្រូនិក 12 តារាង view របាយការណ៍ 2 និង trigger 1 ដើម្បីឱ្យ CI បង្កើតមូលដ្ឋានទិន្នន័យដោយគ្មានកំហុស foreign key។",
    ],
    bestPractice: [
      "Break circular foreign keys by creating base tables first and attaching deferred ALTER TABLE ADD CONSTRAINT statements afterward.",
      "ដោះស្រាយវដ្ដ foreign key ជាន់គ្នាដោយបង្កើតតារាងមូលដ្ឋានជាមុន រួចសឹមបន្ថែម ALTER TABLE ADD CONSTRAINT នៅខាងក្រោយ។",
    ],
    security: [
      "Dependency mapping also highlights views and triggers downstream of sensitive tables so privilege revocations and masking cover every path.",
      "ក្រាហ្វការពឹងផ្អែកជួយបង្ហាញ view និង trigger ដែលអានពីតារាងសម្ងាត់ ដើម្បីធានាថាការរឹតត្បិតសិទ្ធិគ្របដណ្ដប់គ្រប់ផ្លូវ។",
    ],
    related: "sql-schema-validator",
    errorProblem: [
      "Analyzer reports hasCycles=true and lists tables in cyclicNodes.",
      "កម្មវិធីវិភាគរាយការណ៍ hasCycles=true និងបង្ហាញតារាងក្នុង cyclicNodes។",
    ],
    errorCause: [
      "Two or more tables mutually reference each other via inline FOREIGN KEY constraints, making a single-pass CREATE TABLE order impossible.",
      "តារាងពីរ ឬច្រើនយោង FOREIGN KEY ទៅវិញទៅមក ធ្វើឱ្យមិនអាចបង្កើតក្នុងជំហាន CREATE TABLE តែមួយបានទេ។",
    ],
    errorFix: [
      "Move one circular foreign key into a separate ALTER TABLE statement after both tables exist, or reconsider whether a junction table fits better.",
      "ផ្ទេរ foreign key មួយចេញទៅ ALTER TABLE ក្រោយបង្កើតតារាងទាំងពីររួច ឬពិចារណាប្រើតារាងកណ្ដាលជំនួស។",
    ],
    verifyLabel: ["Inspect foreign-key dependencies directly in PostgreSQL", "ពិនិត្យការពឹងផ្អែក foreign key ផ្ទាល់ក្នុង PostgreSQL"],
    verifyCommand:
      "psql -c \"SELECT conrelid::regclass AS child_table, confrelid::regclass AS parent_table FROM pg_constraint WHERE contype = 'f';\"",
  },

  "sql-data-type-validator": {
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ប្រភេទទិន្នន័យ SQL",
    overview: [
      "Check every column type in CREATE TABLE DDL against the native type catalog of PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, SQLite, or Standard SQL.",
      "ផ្ទៀងផ្ទាត់ប្រភេទទិន្នន័យគ្រប់ជួរឈរក្នុង CREATE TABLE DDL ធៀបនឹងបញ្ជីប្រភេទទិន្នន័យដើមរបស់ PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, SQLite ឬ Standard SQL។",
    ],
    purpose: [
      "Catch non-native column types, missing MySQL VARCHAR lengths, and Oracle VARCHAR deprecation warnings before running cross-engine migrations.",
      "ចាប់ប្រភេទទិន្នន័យមិនស្គាល់ ការភ្លេចប្រវែង VARCHAR ក្នុង MySQL និងការព្រមាន VARCHAR លើ Oracle មុនដំណើរការ migration ឆ្លងម៉ាស៊ីន។",
    ],
    whenToUse: [
      "Validate schema DDL whenever porting tables between engines or reviewing generated ORM migrations for dialect portability.",
      "ផ្ទៀងផ្ទាត់ DDL រាល់ពេលផ្ទេរតារាងឆ្លងម៉ាស៊ីនទិន្នន័យ ឬពិនិត្យ migration ដែលបង្កើតដោយ ORM។",
    ],
    step: [
      "Paste CREATE TABLE DDL into source, select the destination dialect, and review columnsChecked alongside UNSUPPORTED_TYPE or length findings.",
      "បិទភ្ជាប់ CREATE TABLE DDL ក្នុង source ជ្រើស dialect គោលដៅ រួចពិនិត្យ columnsChecked និងកំហុស UNSUPPORTED_TYPE ឬប្រវែង។",
    ],
    useCase: [
      "Scan a PostgreSQL schema containing TIMESTAMPTZ, JSONB, and SERIAL columns before migrating it to MySQL 8.4.",
      "ស្កេន schema PostgreSQL ដែលមាន TIMESTAMPTZ, JSONB និង SERIAL មុនពេលបម្លែងទៅ MySQL 8.4។",
    ],
    bestPractice: [
      "Prefer explicit precision on DECIMAL(p,s) for financial amounts and bounded VARCHAR(n) in MySQL/MariaDB instead of unbounded strings.",
      "ប្រើ DECIMAL(p,s) ជាក់លាក់សម្រាប់ចំនួនទឹកប្រាក់ និងកំណត់ប្រវែង VARCHAR(n) ក្នុង MySQL/MariaDB ជំនួសខ្សែអក្សរគ្មានដែន។",
    ],
    security: [
      "Tight, accurate data types limit oversized payload truncation bugs and prevent invalid string inputs from polluting numeric or UUID columns.",
      "ការកំណត់ប្រភេទទិន្នន័យត្រឹមត្រូវជួយការពារកំហុសកាត់ទិន្នន័យ និងទប់ស្កាត់តម្លៃមិនសមស្របចូលក្នុងជួរឈរលេខ ឬ UUID។",
    ],
    related: "sql-dialect-converter",
    errorProblem: [
      "Validator flags UNSUPPORTED_TYPE or MISSING_VARCHAR_LENGTH errors.",
      "កម្មវិធីផ្ទៀងផ្ទាត់រាយការណ៍កំហុស UNSUPPORTED_TYPE ឬ MISSING_VARCHAR_LENGTH។",
    ],
    errorCause: [
      "A column uses an engine-specific type (like JSONB in MySQL or UNIQUEIDENTIFIER in PostgreSQL) or omits VARCHAR(n) length where required.",
      "ជួរឈរប្រើប្រភេទទិន្នន័យជាក់លាក់របស់ម៉ាស៊ីនផ្សេង (ដូចជា JSONB ក្នុង MySQL) ឬភ្លេចកំណត់ប្រវែង VARCHAR(n)។",
    ],
    errorFix: [
      "Map each flagged type to its target-engine equivalent (such as JSON, UUID, or VARCHAR(255)) and revalidate.",
      "បម្លែងប្រភេទទិន្នន័យដែលមានកំហុសទៅជាប្រភេទសមមូលរបស់ម៉ាស៊ីនគោលដៅ (ដូចជា JSON, UUID ឬ VARCHAR(255)) រួចពិនិត្យម្ដងទៀត។",
    ],
    verifyLabel: ["Test DDL type acceptance in an isolated SQLite database", "សាកល្បងភាពត្រឹមត្រូវនៃប្រភេទទិន្នន័យ DDL ក្នុង SQLite ដាច់ដោយឡែក"],
    verifyCommand: 'sqlite3 :memory: "PRAGMA strict=ON;" < schema.sql',
  },

  "sql-constraint-validator": {
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Constraint SQL",
    overview: [
      "Verify PRIMARY KEY, FOREIGN KEY, UNIQUE, and CHECK constraints in DDL to detect missing keys, dangling column references, and external targets.",
      "ផ្ទៀងផ្ទាត់ PRIMARY KEY, FOREIGN KEY, UNIQUE និង CHECK ក្នុង DDL ដើម្បីរកតារាងគ្មានសោ ឈ្មោះជួរឈរខុស និងការយោងតារាងខាងក្រៅ។",
    ],
    purpose: [
      "Protect relational integrity by catching broken foreign-key targets and misspelled key columns before tables reach production.",
      "ការពារភាពត្រឹមត្រូវនៃទំនាក់ទំនងទិន្នន័យ ដោយចាប់កំហុសឈ្មោះជួរឈរ foreign key ឬ primary key ខុសមុនដាក់ប្រើប្រាស់។",
    ],
    whenToUse: [
      "Run after hand-editing schema scripts, renaming key columns, or merging multi-team DDL files into a single release.",
      "ប្រើក្រោយកែ DDL ដោយដៃ ប្ដូរឈ្មោះជួរឈរសោ ឬបញ្ចូលឯកសារ DDL ពីច្រើនក្រុមជាកំណែតែមួយ។",
    ],
    step: [
      "Paste your CREATE TABLE statements into source, choose dialect, and examine totalConstraints plus UNKNOWN_PK_COLUMN or UNKNOWN_REF_COLUMN findings.",
      "បិទភ្ជាប់ពាក្យបញ្ជា CREATE TABLE ក្នុង source ជ្រើស dialect រួចពិនិត្យ totalConstraints និងកំហុស UNKNOWN_PK_COLUMN ឬ UNKNOWN_REF_COLUMN។",
    ],
    useCase: [
      "Detect a typo where invoices.order_id references orders(order_id) even though the parent primary key is actually named id.",
      "រកឃើញកំហុសវាយឈ្មោះដែល invoices.order_id យោងទៅ orders(order_id) ខណៈសោចម្បងតារាងមេមានឈ្មោះថា id។",
    ],
    bestPractice: [
      "Define explicit PRIMARY KEY constraints on every operational table so replication, ORMs, and row updates remain deterministic.",
      "កំណត់ PRIMARY KEY លើគ្រប់តារាងប្រតិបត្តិការ ដើម្បីឱ្យការចម្លងទិន្នន័យ replication, ORM និងការកែជួរដេកមានស្ថិរភាព។",
    ],
    security: [
      "Strong database-level UNIQUE and CHECK constraints enforce business invariants even if an application endpoint is bypassed.",
      "ការដាក់ UNIQUE និង CHECK នៅកម្រិតមូលដ្ឋានទិន្នន័យធានាភាពត្រឹមត្រូវនៃច្បាប់ធុរកិច្ច ទោះបីមានការរំលងការពិនិត្យក្នុងកម្មវិធីក៏ដោយ។",
    ],
    related: "sql-dependency-analyzer",
    errorProblem: [
      "Validator raises UNKNOWN_FK_COLUMN, UNKNOWN_REF_COLUMN, or EXTERNAL_FK_TARGET.",
      "កម្មវិធីផ្ទៀងផ្ទាត់រាយការណ៍កំហុស UNKNOWN_FK_COLUMN, UNKNOWN_REF_COLUMN ឬ EXTERNAL_FK_TARGET។",
    ],
    errorCause: [
      "A constraint cites a column name that does not exist on the child or parent table, or the parent table DDL was omitted from source.",
      "Constraint យោងឈ្មោះជួរឈរដែលគ្មានក្នុងតារាងកូន ឬតារាងមេ ឬតារាងមេមិនត្រូវបានដាក់បញ្ចូលក្នុង source។",
    ],
    errorFix: [
      "Align child and parent column names exactly and include referenced parent CREATE TABLE blocks when validating full integrity.",
      "កែឈ្មោះជួរឈរតារាងកូន និងមេឱ្យត្រូវគ្នា ហើយបញ្ចូល CREATE TABLE របស់តារាងមេក្នុង source ពេលផ្ទៀងផ្ទាត់ពេញលេញ។",
    ],
    verifyLabel: ["Verify foreign-key integrity on an existing SQLite database", "ផ្ទៀងផ្ទាត់ភាពត្រឹមត្រូវនៃ foreign key លើមូលដ្ឋានទិន្នន័យ SQLite"],
    verifyCommand: 'sqlite3 app.db "PRAGMA foreign_keys = ON; PRAGMA foreign_key_check;"',
  },

  "sql-schema-validator": {
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Schema SQL",
    overview: [
      "Run holistic DDL schema checks combining AST parsing, duplicate table/column detection, primary-key checks, and unindexed foreign-key advisories.",
      "ផ្ទៀងផ្ទាត់ DDL schema ទាំងមូល ដោយរួមបញ្ចូលការញែក AST ការរកតារាង ឬជួរឈរស្ទួន ការពិនិត្យ primary key និងការណែនាំ index លើ foreign key។",
    ],
    purpose: [
      "Give schema authors a single pre-flight scorecard covering structural errors, object inventories, and indexing blind spots.",
      "ផ្ដល់របាយការណ៍ត្រួតពិនិត្យមុនដាក់ពង្រាយតែមួយកន្លែង ដែលគ្របដណ្ដប់កំហុសរចនាសម្ពន្ធ បញ្ជីវត្ថុ និងចំណុចខ្វះ index។",
    ],
    whenToUse: [
      "Check complete database blueprints before committing baseline schemas, major version upgrades, or database-design reviews.",
      "ពិនិត្យរចនាសម្ពន្ធមូលដ្ឋានទិន្នន័យទាំងមូលមុនរក្សាទុក baseline schema ការដំឡើងកំណែធំ ឬការពិនិត្យរចនាប្រព័ន្ធ។",
    ],
    step: [
      "Paste full schema DDL (tables, views, indexes, sequences) into source, pick dialect, and inspect counts plus DUPLICATE_TABLE or UNINDEXED_FK alerts.",
      "បិទភ្ជាប់ DDL ពេញលេញ (តារាង view index sequence) ក្នុង source ជ្រើស dialect រួចពិនិត្យចំនួនវត្ថុ និងការព្រមាន DUPLICATE_TABLE ឬ UNINDEXED_FK។",
    ],
    useCase: [
      "Audit a fresh microservice schema and discover that orders(customer_id) lacks a leading index needed for fast parent deletes and joins.",
      "ត្រួតពិនិត្យ schema សេវាថ្មី ហើយរកឃើញថា orders(customer_id) ខ្វះ index នាំមុខដែលចាំបាច់សម្រាប់ល្បឿន JOIN និងការលុបតារាងមេ។",
    ],
    bestPractice: [
      "Index every foreign-key column unless write throughput strictly dominates, because PostgreSQL and Oracle do not auto-index foreign keys.",
      "បង្កើត index លើគ្រប់ជួរឈរ foreign key ព្រោះ PostgreSQL និង Oracle មិនបង្កើត index ដោយស្វ័យប្រវត្តិលើ foreign key ឡើយ។",
    ],
    security: [
      "Validating schema definitions statically catches accidental duplicate definitions and ensures integrity constraints exist before storing live user data.",
      "ការផ្ទៀងផ្ទាត់ schema ឋិតិវន្តជួយចាប់ការប្រកាសស្ទួនដោយចៃដន្យ និងធានាថាមាន constraint ការពារមុនផ្ទុកទិន្នន័យអ្នកប្រើជាក់ស្ដែង។",
    ],
    related: "sql-constraint-validator",
    errorProblem: [
      "Schema validator reports DUPLICATE_TABLE, DUPLICATE_COLUMN, or UNINDEXED_FK.",
      "កម្មវិធីផ្ទៀងផ្ទាត់ schema រាយការណ៍ DUPLICATE_TABLE, DUPLICATE_COLUMN ឬ UNINDEXED_FK។",
    ],
    errorCause: [
      "Two CREATE TABLE blocks share the same schema/table name, a column was pasted twice, or a foreign key has no matching CREATE INDEX.",
      "មាន CREATE TABLE ពីរប្រើឈ្មោះដូចគ្នា ជួរឈរមួយត្រូវបានចម្លងពីរដង ឬ foreign key គ្មាន CREATE INDEX ភ្ជាប់មកជាមួយ។",
    ],
    errorFix: [
      "Deduplicate repeated object or column declarations and add a CREATE INDEX whose leading column matches each foreign key.",
      "លុបការប្រកាសតារាង ឬជួរឈរស្ទួនចេញ ហើយបន្ថែម CREATE INDEX ដែលមានជួរឈរដំបូងត្រូវនឹងជួរឈរ foreign key នីមួយៗ។",
    ],
    verifyLabel: [
      "Load schema DDL into a disposable PostgreSQL schema and verify",
      "ផ្ទុក schema DDL ចូលក្នុង schema សាកល្បង PostgreSQL ដើម្បីផ្ទៀងផ្ទាត់",
    ],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN; CREATE SCHEMA test_val; SET search_path TO test_val; \\i schema.sql" -c "ROLLBACK;"',
  },

  "sql-query-complexity-analyzer": {
    nameKh: "កម្មវិធីវិភាគភាពស្មុគស្មាញសំណួរ SQL",
    overview: [
      "Score SQL query complexity statically from joins, nested subqueries, CTEs, window functions, set operations, predicates, and parenthesis depth.",
      "គណនាពិន្ទុភាពស្មុគស្មាញសំណួរ SQL ឋិតិវន្ត ដោយផ្អែកលើចំនួន JOIN, subquery, CTE, window function, set operation, លក្ខខណ្ឌ និងជម្រៅវង់ក្រចក។",
    ],
    purpose: [
      "Quantify maintainability and planner pressure objectively using a transparent formula and low/moderate/high/very_high complexity bands.",
      "វាស់វែងភាពងាយថែទាំ និងបន្ទុកលើ query planner ដោយប្រើរូបមន្តច្បាស់លាស់ និងកម្រិត low, moderate, high ឬ very_high។",
    ],
    whenToUse: [
      "Evaluate reporting queries during architecture reviews, set complexity budgets for BI dashboards, or prioritize refactoring candidates.",
      "វាយតម្លៃសំណួររបាយការណ៍ពេលត្រួតពិនិត្យស្ថាបត្យកម្ម កំណត់ដែនភាពស្មុគស្មាញសម្រាប់ BI ឬជ្រើសសំណួរដែលត្រូវកែសម្រួលមុន។",
    ],
    step: [
      "Paste the SQL statement into source, choose the target dialect, and inspect complexityScore, complexityBand, and the metric breakdown.",
      "បិទភ្ជាប់ពាក្យបញ្ជា SQL ក្នុង source ជ្រើស dialect គោលដៅ រួចពិនិត្យ complexityScore, complexityBand និងតារាងបំបែកសូចនាករ។",
    ],
    useCase: [
      "Flag an ad-hoc dashboard query scoring 26 (very_high) due to four correlated subqueries so engineers refactor it into a materialized view.",
      "កំណត់សំណួរ dashboard ដែលមានពិន្ទុ 26 (very_high) ដោយសារ correlated subquery បួន ដើម្បីឱ្យវិស្វករបម្លែងជា materialized view។",
    ],
    bestPractice: [
      "Use the breakdown counts to replace correlated subqueries with joins or staged CTEs, then confirm real runtime gains with EXPLAIN ANALYZE.",
      "ប្រើតួលេខបំបែកដើម្បីប្តូរ correlated subquery ទៅជា JOIN ឬ CTE តាមជំហាន រួចផ្ទៀងផ្ទាត់ល្បឿនពិតដោយ EXPLAIN ANALYZE។",
    ],
    security: [
      "Bounding query complexity protects databases against accidental resource exhaustion and denial-of-service from unbounded user-built filters.",
      "ការកម្រិតភាពស្មុគស្មាញសំណួរជួយការពារមូលដ្ឋានទិន្នន័យពីការប្រើធនធានហួសកម្រិត និងការគាំងប្រព័ន្ធដោយសំណួរស្មុគស្មាញជ្រុល។",
    ],
    related: "sql-query-analyzer",
    errorProblem: [
      "Complexity score reads high even though the query executes quickly on small tables.",
      "ពិន្ទុភាពស្មុគស្មាញបង្ហាញកម្រិតខ្ពស់ ទោះបីសំណួរដំណើរការលឿនលើតារាងទំហំតូចក៏ដោយ។",
    ],
    errorCause: [
      "Static scoring measures syntactic structure and nesting depth rather than live table cardinality or index selectivity.",
      "ការដាក់ពិន្ទុឋិតិវន្តវាស់វែងរចនាសម្ពន្ធវាក្យសម្ពន្ធ និងជម្រៅត្រួតជាន់គ្នា មិនមែនទំហំជួរដេកជាក់ស្ដែង ឬ index ទេ។",
    ],
    errorFix: [
      "Pair high complexity scores with live EXPLAIN BUFFERS profiling and refactor nested subqueries mainly when maintenance or latency suffers.",
      "ផ្សំពិន្ទុភាពស្មុគស្មាញខ្ពស់ជាមួយ EXPLAIN BUFFERS ជាក់ស្ដែង ហើយកែសម្រួល subquery ពេលប៉ះពាល់ដល់ការថែទាំ ឬល្បឿន។",
    ],
    verifyLabel: ["Measure actual execution cost and timing in PostgreSQL", "វាស់ថ្លៃដំណើរការ និងពេលវេលាជាក់ស្ដែងក្នុង PostgreSQL"],
    verifyCommand: 'psql -c "EXPLAIN (ANALYZE, COSTS, TIMING) $(cat complex.sql)"',
  },

  "sql-compatibility-checker": {
    nameKh: "កម្មវិធីពិនិត្យភាពឆបគ្នា SQL",
    overview: [
      "Scan SQL scripts for dialect and version incompatibilities such as ILIKE, :: casts, RETURNING, FULL OUTER JOIN, ON CONFLICT, LIMIT, TOP, JSONB, and MySQL 5.7 CTE/window limits.",
      "ស្កេនស្គ្រីប SQL រកភាពមិនឆបគ្នាតាម dialect និង version ដូចជា ILIKE, ::, RETURNING, FULL OUTER JOIN, ON CONFLICT, LIMIT, TOP, JSONB និងដែនកំណត់ MySQL 5.7។",
    ],
    purpose: [
      "Surface engine-specific SQL incompatibilities and concrete rewrite suggestions before attempting a cross-database migration or downgrade.",
      "បង្ហាញចំណុចមិនឆបគ្នារវាងម៉ាស៊ីនទិន្នន័យ និងដំណោះស្រាយសរសេរជំនួសជាក់លាក់ មុនពេលផ្ទេរមូលដ្ឋានទិន្នន័យ ឬបន្ទាបកំណែ។",
    ],
    whenToUse: [
      "Run compatibility checks when porting queries from PostgreSQL to MySQL, moving to Oracle/SQL Server, or supporting legacy MySQL 5.7 hosts.",
      "ប្រើពេលផ្ទេរសំណួរពី PostgreSQL ទៅ MySQL ផ្លាស់ទៅ Oracle ឬ SQL Server ឬគាំទ្រម៉ាស៊ីន MySQL 5.7 ចាស់។",
    ],
    step: [
      "Paste SQL into source, choose targetDialect and enter targetVersion (for example 8.4 or 5.7), then inspect compatible status and rewrite suggestions.",
      "បិទភ្ជាប់ SQL ក្នុង source ជ្រើស targetDialect និងបំពេញ targetVersion (ដូចជា 8.4 ឬ 5.7) រួចពិនិត្យលទ្ធផល និងការណែនាំកែសម្រួល។",
    ],
    useCase: [
      "Test a PostgreSQL upsert using ON CONFLICT, ILIKE, and RETURNING against targetDialect mysql version 8.4 before rewriting repository SQL.",
      "សាកល្បងសំណួរ PostgreSQL ដែលមាន ON CONFLICT, ILIKE និង RETURNING ធៀបនឹង MySQL 8.4 មុនកែសំណួរក្នុងឃ្លាំងកូដ។",
    ],
    bestPractice: [
      "Adopt ANSI SQL patterns like CAST(expr AS type) and FETCH FIRST n ROWS ONLY when maintaining libraries targeting multiple database vendors.",
      "ប្រើទម្រង់ ANSI SQL ដូចជា CAST(expr AS type) និង FETCH FIRST n ROWS ONLY ពេលអភិវឌ្ឍប្រព័ន្ធដែលត្រូវគាំទ្រម៉ាស៊ីនទិន្នន័យច្រើន។",
    ],
    security: [
      "Watch collation differences during cross-engine rewrites (for instance ILIKE to LOWER() LIKE), ensuring authorization lookups never weaken case rules.",
      "ប្រុងប្រយ័ត្នភាពខុសគ្នានៃ collation ពេលប្តូរ ILIKE ទៅ LOWER() LIKE ដើម្បីកុំឱ្យលក្ខខណ្ឌផ្ទៀងផ្ទាត់សិទ្ធិធូររលុង។",
    ],
    related: "sql-dialect-converter",
    errorProblem: [
      "Checker marks compatible=false with COMPAT_MYSQL57_CTE or COMPAT_RETURNING errors.",
      "កម្មវិធីពិនិត្យបង្ហាញ compatible=false ជាមួយកំហុស COMPAT_MYSQL57_CTE ឬ COMPAT_RETURNING។",
    ],
    errorCause: [
      "The script uses features absent from the selected targetDialect or targetVersion, such as CTEs in MySQL 5.7 or RETURNING in MySQL 8.",
      "ស្គ្រីបប្រើមុខងារដែលគ្មានក្នុង targetDialect ឬ targetVersion ដែលជ្រើស ដូចជា CTE ក្នុង MySQL 5.7 ឬ RETURNING ក្នុង MySQL 8។",
    ],
    errorFix: [
      "Follow each issue's suggestion (for example rewriting to derived tables, OUTPUT INSERTED.*, or upgrading targetVersion to 8.4).",
      "អនុវត្តតាមការណែនាំក្នុងបញ្ហានីមួយៗ (ដូចជាប្តូរជា derived table, OUTPUT INSERTED.* ឬដំឡើង targetVersion ទៅ 8.4)។",
    ],
    verifyLabel: ["Check target MySQL server version and test rewritten query syntax", "ពិនិត្យកំណែម៉ាស៊ីន MySQL គោលដៅ និងសាកល្បងសំណួរដែលបានកែសម្រួល"],
    verifyCommand: 'mysql -e "SELECT VERSION(); EXPLAIN $(cat rewritten.sql)"',
  },

  // ── Group 3: Query Generators (25) ──────────────────────────────────────────────────────────────
  "select-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ SELECT",
    overview: [
      "Generate dialect-adapted SELECT statements with explicit column lists, optional DISTINCT, typed boolean/numeric WHERE literals, sorting, and row limits.",
      "បង្កើតសំណួរ SELECT ត្រឹមត្រូវតាម dialect ដោយមានបញ្ជីជួរឈរច្បាស់លាស់ ជម្រើស DISTINCT លក្ខខណ្ឌ WHERE ការតម្រៀប និងដែនកំណត់ជួរដេក។",
    ],
    purpose: [
      "Produce clean read queries across PostgreSQL, MySQL, Oracle, SQL Server, and SQLite with proper identifier quoting and native boolean syntax.",
      "បង្កើតសំណួរអានទិន្នន័យស្អាតលើ PostgreSQL, MySQL, Oracle, SQL Server និង SQLite ដោយដាក់សញ្ញាសម្រង់ឈ្មោះ និងតម្លៃ boolean ត្រឹមត្រូវតាមម៉ាស៊ីន។",
    ],
    whenToUse: [
      "Scaffold bounded lookup queries rapidly for admin panels, support checks, or cross-dialect documentation examples.",
      "ប្រើសម្រាប់បង្កើតសំណួរទាញទិន្នន័យមានដែនកំណត់រហ័សសម្រាប់ផ្ទាំងគ្រប់គ្រង ការត្រួតពិនិត្យជំនួយ ឬឧទាហរណ៍ឯកសារច្រើន dialect។",
    ],
    step: [
      "Pick dialect, fill table and columns, toggle distinct, set whereColumn and whereValue, choose orderBy, orderDirection, and limit, then generate.",
      "ជ្រើស dialect បំពេញ table និង columns បើក ឬបិទ distinct កំណត់ whereColumn និង whereValue ជ្រើស orderBy, orderDirection និង limit រួចបង្កើត។",
    ],
    useCase: [
      "Generate an Oracle FETCH FIRST 50 ROWS ONLY query retrieving active user profiles ordered by newest registration date.",
      "បង្កើតសំណួរ Oracle FETCH FIRST 50 ROWS ONLY ដើម្បីទាញយកគណនីអ្នកប្រើសកម្ម តម្រៀបតាមថ្ងៃចុះឈ្មោះថ្មីបំផុត។",
    ],
    bestPractice: [
      "List only the columns your screen or API consumes in columns rather than *, keeping network transfer small and index-only scans possible.",
      "រាយតែឈ្មោះជួរឈរដែលអេក្រង់ ឬ API ត្រូវការក្នុង columns ជំនួស * ដើម្បីកាត់បន្ថយទំហំទិន្នន័យ និងជួយប្រើ index-only scan។",
    ],
    security: [
      "Treat generated literals as static examples; convert whereValue into prepared-statement parameters before embedding into backend services.",
      "ប្រើតម្លៃ whereValue ជាគំរូឋិតិវន្តប៉ុណ្ណោះ ហើយបម្លែងជាប៉ារ៉ាម៉ែត្រ prepared statement មុនដាក់ប្រើក្នុងសេវា backend។",
    ],
    related: "pagination-query-generator",
    errorProblem: ["Boolean filter emits 1 or TRUE depending on the engine.", "លក្ខខណ្ឌតម្រង boolean បង្ហាញ 1 ឬ TRUE ខុសគ្នាតាមម៉ាស៊ីនទិន្នន័យ។"],
    errorCause: [
      "Oracle, SQL Server, and SQLite represent boolean flags numerically (1/0) whereas PostgreSQL and Standard SQL use TRUE/FALSE.",
      "Oracle, SQL Server និង SQLite តំណាងតម្លៃ boolean ដោយលេខ (1/0) ចំណែក PostgreSQL និង Standard SQL ប្រើ TRUE/FALSE។",
    ],
    errorFix: [
      "Verify dialect matches your target RDBMS and align whereValue with your actual column type (boolean vs integer flag).",
      "ផ្ទៀងផ្ទាត់ថា dialect ត្រូវនឹងម៉ាស៊ីន RDBMS គោលដៅ ហើយកែ whereValue ឱ្យស៊ីនឹងប្រភេទជួរឈរជាក់ស្ដែង។",
    ],
    verifyLabel: ["Check generated SELECT execution plan in PostgreSQL", "ពិនិត្យផែនការដំណើរការសំណួរ SELECT ក្នុង PostgreSQL"],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "EXPLAIN (COSTS OFF) $(cat select.sql)"',
  },

  "insert-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ INSERT",
    overview: [
      "Build single-row INSERT INTO statements with dialect-safe identifier quoting, automatic NULL/numeric detection, and optional RETURNING or OUTPUT INSERTED.* clauses.",
      "បង្កើតពាក្យបញ្ជា INSERT INTO មួយជួរដេក ដោយដាក់សញ្ញាសម្រង់សុវត្ថិភាព បែងចែក NULL និងលេខស្វ័យប្រវត្តិ ព្រមទាំងជម្រើស RETURNING ឬ OUTPUT INSERTED.*។",
    ],
    purpose: [
      "Accelerate writing accurate seed records and test inserts across engines without manually escaping apostrophes or guessing returning syntax.",
      "ជួយសរសេរពាក្យបញ្ជាបញ្ចូលទិន្នន័យគំរូ ឬទិន្នន័យសាកល្បងបានលឿន ដោយមិនបាច់ការពារសញ្ញា ' ដោយដៃ ឬច្រឡំវាក្យសម្ពន្ធ returning។",
    ],
    whenToUse: [
      "Generate clean single-row inserts for QA fixtures, manual support backfills, or verifying engine-specific RETURNING behavior.",
      "ប្រើសម្រាប់បង្កើតពាក្យបញ្ជាបញ្ចូលទិន្នន័យសាកល្បង QA ការបំពេញទិន្នន័យជំនួយ ឬពិនិត្យទម្រង់ RETURNING តាម dialect។",
    ],
    step: [
      "Select dialect, specify table, comma-separated columns and matching values, toggle returning if supported, and generate insert.sql.",
      "ជ្រើស dialect បញ្ជាក់ table ជួរឈរ columns និងតម្លៃ values ឱ្យត្រូវគ្នា បើក returning បើចាំបាច់ រួចបង្កើត insert.sql។",
    ],
    useCase: [
      "Create a PostgreSQL INSERT ... RETURNING * statement to seed a new admin account and capture its generated sequence ID immediately.",
      "បង្កើតពាក្យបញ្ជា INSERT ... RETURNING * លើ PostgreSQL ដើម្បីបញ្ចូលគណនីអ្នកគ្រប់គ្រងថ្មី និងទទួលលេខ ID ភ្លាមៗ។",
    ],
    bestPractice: [
      "Always name target columns explicitly in INSERT statements so future ALTER TABLE ADD COLUMN migrations never break positional mapping.",
      "បញ្ជាក់ឈ្មោះជួរឈរគោលដៅជានិច្ចក្នុង INSERT ដើម្បីកុំឱ្យការបន្ថែមជួរឈរថ្មីនៅពេលក្រោយធ្វើឱ្យខុសលំដាប់តម្លៃ។",
    ],
    security: [
      "Single quotes in values are escaped for static scripts, yet production code must bind user input through parameterized queries to stop SQL injection.",
      "សញ្ញា ' ក្នុង values ត្រូវបានការពារសម្រាប់ស្គ្រីបឋិតិវន្ត ប៉ុន្តែកូដកម្មវិធីត្រូវប្រើ parameterized query ដើម្បីការពារ SQL injection។",
    ],
    related: "bulk-insert-generator",
    errorProblem: [
      "RETURNING clause does not appear even though returning is checked.",
      "ឃ្លា RETURNING មិនបង្ហាញក្នុងលទ្ធផល ទោះបីបានបើក returning ក៏ដោយ។",
    ],
    errorCause: [
      "MySQL does not support INSERT ... RETURNING syntax natively (unlike PostgreSQL, MariaDB, SQLite, or SQL Server's OUTPUT INSERTED.*).",
      "MySQL មិនគាំទ្រវាក្យសម្ពន្ធ INSERT ... RETURNING ដូច PostgreSQL, MariaDB, SQLite ឬ OUTPUT INSERTED.* របស់ SQL Server ទេ។",
    ],
    errorFix: [
      "For MySQL, follow the INSERT with SELECT LAST_INSERT_ID(); or switch dialect to an engine that supports returning clauses.",
      "សម្រាប់ MySQL សូមប្រើ SELECT LAST_INSERT_ID(); ក្រោយ INSERT ឬជ្រើស dialect ម៉ាស៊ីនដែលគាំទ្រ RETURNING។",
    ],
    verifyLabel: ["Test the INSERT inside a rolled-back PostgreSQL transaction", "សាកល្បង INSERT ក្នុង transaction PostgreSQL រួច ROLLBACK"],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN; \\i insert.sql" -c "ROLLBACK;"',
  },

  "update-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ UPDATE",
    overview: [
      "Create targeted UPDATE ... SET ... WHERE statements with dialect quoting, optional RETURNING *, and automatic destructive warnings when WHERE is omitted.",
      "បង្កើតពាក្យបញ្ជា UPDATE ... SET ... WHERE ដោយមានសញ្ញាសម្រង់តាម dialect ជម្រើស RETURNING * និងការព្រមានស្វ័យប្រវត្តិពេលគ្មាន WHERE។",
    ],
    purpose: [
      "Help engineers craft precise row modifications while surfacing a mandatory safety checklist whenever an unbounded table-wide update is drafted.",
      "ជួយវិស្វករសរសេរការកែប្រែជួរដេកយ៉ាងច្បាស់លាស់ និងបង្ហាញបញ្ជីសុវត្ថិភាពភ្លាមៗបើសិនពាក្យបញ្ជា UPDATE គ្មានលក្ខខណ្ឌ WHERE។",
    ],
    whenToUse: [
      "Use when preparing operational data fixes, status transitions, or verified patching scripts with clear row-level predicates.",
      "ប្រើពេលរៀបចំការកែទិន្នន័យប្រតិបត្តិការ ការប្ដូរស្ថានភាព ឬស្គ្រីបជួសជុលទិន្នន័យដែលមានលក្ខខណ្ឌកំណត់ជួរដេកច្បាស់។",
    ],
    step: [
      "Choose dialect, enter table, setColumn, setValue, and a scoping whereColumn and whereValue, optionally enable returning, then generate.",
      "ជ្រើស dialect បញ្ចូល table, setColumn, setValue និងលក្ខខណ្ឌកំណត់ whereColumn និង whereValue បើក returning បើត្រូវការ រួចបង្កើត។",
    ],
    useCase: [
      "Draft a PostgreSQL UPDATE setting users.status = 'verified' for id = 42 with RETURNING * to confirm the mutated row.",
      "សរសេរ UPDATE លើ PostgreSQL កំណត់ users.status = 'verified' សម្រាប់ id = 42 រួមជាមួយ RETURNING * ដើម្បីផ្ទៀងផ្ទាត់ជួរដែលបានកែ។",
    ],
    bestPractice: [
      "Preview matching rows with an identical SELECT ... WHERE query and wrap production updates in an explicit BEGIN/COMMIT transaction.",
      "ដំណើរការ SELECT ... WHERE ដូចគ្នាជាមុនដើម្បីមើលចំនួនជួរដេក ហើយរុំ UPDATE ផលិតកម្មក្នុង BEGIN/COMMIT transaction ជានិច្ច។",
    ],
    security: [
      "Leaving whereColumn blank triggers a destructive warning header; never run table-wide updates without a fresh verified backup and peer review.",
      "ការទុក whereColumn ទទេនឹងបង្ហាញការព្រមានបំផ្លាញទិន្នន័យ ដូច្នេះកុំដំណើរការ UPDATE ពេញតារាងដោយគ្មានការបម្រុងទុក និងការពិនិត្យពីក្រុមឡើយ។",
    ],
    related: "bulk-update-generator",
    errorProblem: [
      "Output prepends a DESTRUCTIVE OPERATION warning comment block.",
      "លទ្ធផលបន្ថែមប្លុកមតិយោបល់ព្រមាន DESTRUCTIVE OPERATION ខាងលើពាក្យបញ្ជា។",
    ],
    errorCause: [
      "The whereColumn field was left empty, producing an unbounded UPDATE that would overwrite every row in the target table.",
      "ប្រអប់ whereColumn ត្រូវបានទុកទទេ ធ្វើឱ្យ UPDATE គ្មាន WHERE ហើយនឹងកែប្រែគ្រប់ជួរដេកទាំងអស់ក្នុងតារាង។",
    ],
    errorFix: [
      "Fill in a selective primary-key or unique column in whereColumn along with whereValue, then regenerate the guarded UPDATE.",
      "បំពេញជួរឈរ primary key ឬ unique ក្នុង whereColumn រួមជាមួយ whereValue រួចបង្កើត UPDATE ដែលមានសុវត្ថិភាពម្ដងទៀត។",
    ],
    verifyLabel: [
      "Verify affected row count inside a dry-run transaction in PostgreSQL",
      "ផ្ទៀងផ្ទាត់ចំនួនជួរដេកដែលប៉ះពាល់ក្នុង transaction សាកល្បង PostgreSQL",
    ],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN; \\i update.sql" -c "ROLLBACK;"',
  },

  "delete-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ DELETE",
    overview: [
      "Generate scoped DELETE FROM statements always paired with a verify-first safety header and a matching SELECT preview query.",
      "បង្កើតពាក្យបញ្ជា DELETE FROM ដែលមានលក្ខខណ្ឌកំណត់ ភ្ជាប់មកជាមួយបញ្ជីត្រួតពិនិត្យសុវត្ថិភាព និងសំណួរ SELECT សម្រាប់មើលជាមុនជានិច្ច។",
    ],
    purpose: [
      "Reduce accidental data loss by forcing explicit preview queries, transaction guidance, and dialect-safe WHERE formatting on every delete.",
      "កាត់បន្ថយហានិភ័យលុបទិន្នន័យខុស ដោយផ្ដល់សំណួរមើលជាមុន ការណែនាំ transaction និងទម្រង់ WHERE ត្រឹមត្រូវតាម dialect រាល់ពេលលុប។",
    ],
    whenToUse: [
      "Use when purging expired sessions, removing test artifacts, or authoring controlled retention cleanup scripts for DBA review.",
      "ប្រើពេលសម្អាត session ផុតកំណត់ លុបទិន្នន័យសាកល្បង ឬសរសេរស្គ្រីបលុបទិន្នន័យតាមគោលការណ៍រក្សាទុកសម្រាប់ DBA ពិនិត្យ។",
    ],
    step: [
      "Select dialect, enter table, supply whereColumn and whereValue to scope targeted rows, and review the emitted preview checklist.",
      "ជ្រើស dialect បញ្ចូល table បំពេញ whereColumn និង whereValue ដើម្បីកំណត់ជួរដេកគោលដៅ រួចពិនិត្យបញ្ជីផ្ទៀងផ្ទាត់ជាមុន។",
    ],
    useCase: [
      "Build a guarded DELETE FROM sessions WHERE expired = TRUE script with an inline SELECT preview for staging verification.",
      "បង្កើតស្គ្រីប DELETE FROM sessions WHERE expired = TRUE ដែលមានសំណួរ SELECT មើលជាមុនសម្រាប់ផ្ទៀងផ្ទាត់លើ staging។",
    ],
    bestPractice: [
      "Execute the preview SELECT first, check cascading foreign keys on child tables, and prefer soft-delete flags for auditable records.",
      "ដំណើរការ SELECT មើលជាមុន ពិនិត្យ ON DELETE CASCADE លើតារាងកូន ហើយពិចារណាប្រើ soft-delete សម្រាប់ទិន្នន័យត្រូវសវនកម្ម។",
    ],
    security: [
      "DELETE operations permanently remove rows once committed; require a verified snapshot and least-privilege credentials before running.",
      "ពាក្យបញ្ជា DELETE លុបទិន្នន័យជាអចិន្ត្រៃយ៍ក្រោយ COMMIT ដូច្នេះត្រូវមាន snapshot បម្រុងទុក និងសិទ្ធិប្រើប្រាស់សមស្របមុនដំណើរការ។",
    ],
    related: "bulk-delete-generator",
    errorProblem: [
      "Database rejects the DELETE with a foreign key constraint violation.",
      "មូលដ្ឋានទិន្នន័យបដិសេធពាក្យបញ្ជា DELETE ដោយសារកំហុស foreign key constraint។",
    ],
    errorCause: [
      "Child tables still hold rows referencing the records you attempted to delete, and the constraint uses RESTRICT or NO ACTION.",
      "តារាងកូននៅមានជួរដេកយោងមកជួរដេកដែលអ្នកចង់លុប ហើយ constraint ត្រូវបានកំណត់ជា RESTRICT ឬ NO ACTION។",
    ],
    errorFix: [
      "Delete or archive dependent child rows first within the same transaction, or update child references before removing parent rows.",
      "លុប ឬផ្ទេរជួរដេកតារាងកូនជាមុនក្នុង transaction តែមួយ ឬកែការយោងរបស់តារាងកូនមុនលុបជួរដេកតារាងមេ។",
    ],
    verifyLabel: ["Count rows matching the DELETE predicate before removing anything", "រាប់ចំនួនជួរដេកដែលត្រូវនឹងលក្ខខណ្ឌ DELETE មុនលុបទិន្នន័យ"],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN; \\i delete.sql" -c "ROLLBACK;"',
  },

  "upsert-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ UPSERT",
    overview: [
      "Emit native dialect upsert statements: ON CONFLICT DO UPDATE for PostgreSQL/SQLite, ON DUPLICATE KEY UPDATE for MySQL/MariaDB, and MERGE for Oracle/SQL Server.",
      "បង្កើតពាក្យបញ្ជា UPSERT ដើមតាម dialect៖ ON CONFLICT DO UPDATE សម្រាប់ PostgreSQL/SQLite, ON DUPLICATE KEY UPDATE សម្រាប់ MySQL/MariaDB និង MERGE សម្រាប់ Oracle/SQL Server។",
    ],
    purpose: [
      "Make idempotent insert-or-update writes effortless without having to translate vendor upsert syntax manually across database engines.",
      "ជួយសរសេរប្រតិបត្តិការបញ្ចូល ឬកែប្រែស្វ័យប្រវត្តិ (idempotent) ដោយងាយស្រួល មិនបាច់បកប្រែវាក្យសម្ពន្ធ upsert តាមម៉ាស៊ីនដោយដៃ។",
    ],
    whenToUse: [
      "Use when syncing product catalogs, webhook events, or configuration key-value rows where duplicate keys should update cleanly.",
      "ប្រើពេលធ្វើសមកាលកម្មកាតាឡុកទំនិញ ព្រឹត្តិការណ៍ webhook ឬទិន្នន័យ key-value ដែលត្រូវកែប្រែជួរដេកពេលសោជាន់គ្នា។",
    ],
    step: [
      "Choose dialect, specify table, conflictColumns (unique or PK), full columns list, and corresponding values, then generate upsert.sql.",
      "ជ្រើស dialect បញ្ជាក់ table, conflictColumns (សោ unique ឬ PK) បញ្ជី columns និង values ឱ្យត្រូវគ្នា រួចបង្កើត upsert.sql។",
    ],
    useCase: [
      "Generate a MySQL 8.4 INSERT ... VALUES (...) AS new_row ON DUPLICATE KEY UPDATE statement keyed on products.sku.",
      "បង្កើតពាក្យបញ្ជា MySQL 8.4 INSERT ... VALUES (...) AS new_row ON DUPLICATE KEY UPDATE ដោយផ្អែកលើសោ products.sku។",
    ],
    bestPractice: [
      "Ensure every column listed in conflictColumns is backed by an active PRIMARY KEY or UNIQUE index on the target table.",
      "ផ្ទៀងផ្ទាត់ថាជួរឈរក្នុង conflictColumns មាន PRIMARY KEY ឬ UNIQUE index ពិតប្រាកដលើតារាងគោលដៅ។",
    ],
    security: [
      "Avoid allowing untrusted callers to overwrite immutable ownership or audit columns inside the DO UPDATE SET branch.",
      "កុំអនុញ្ញាតឱ្យផ្នែក DO UPDATE SET កែជួរឈរកម្មសិទ្ធិ ឬជួរឈរសវនកម្មសំខាន់ៗដោយទិន្នន័យមិនទុកចិត្តពីអ្នកប្រើ។",
    ],
    related: "merge-query-generator",
    errorProblem: [
      "PostgreSQL raises 'there is no unique or exclusion constraint matching the ON CONFLICT specification'.",
      "PostgreSQL បង្ហាញកំហុសថាមិនមាន unique ឬ exclusion constraint ត្រូវនឹង ON CONFLICT។",
    ],
    errorCause: [
      "The column(s) supplied in conflictColumns lack a UNIQUE constraint or PRIMARY KEY index on the destination table.",
      "ជួរឈរដែលបានបំពេញក្នុង conflictColumns មិនទាន់មាន UNIQUE constraint ឬ PRIMARY KEY index លើតារាងគោលដៅទេ។",
    ],
    errorFix: [
      "Create a UNIQUE index over the exact conflictColumns or update conflictColumns to match an existing unique key.",
      "បង្កើត UNIQUE index លើជួរឈរ conflictColumns នោះ ឬកែ conflictColumns ឱ្យត្រូវនឹងសោ unique ដែលមានស្រាប់។",
    ],
    verifyLabel: ["Run the upsert twice in SQLite to verify idempotency", "ដំណើរការ upsert ពីរដងក្នុង SQLite ដើម្បីផ្ទៀងផ្ទាត់ភាព idempotent"],
    verifyCommand:
      'sqlite3 :memory: "CREATE TABLE products(sku TEXT PRIMARY KEY, name TEXT, price REAL); $(cat upsert.sql) $(cat upsert.sql) SELECT * FROM products;"',
  },

  "merge-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ MERGE",
    overview: [
      "Generate SQL MERGE INTO synchronization scripts from a staging source table into a target table, with automatic upsert emulation for MySQL, MariaDB, and SQLite.",
      "បង្កើតស្គ្រីប SQL MERGE INTO សម្រាប់ធ្វើសមកាលកម្មពីតារាងប្រភពទៅតារាងគោលដៅ ព្រមទាំងបម្លែងជា INSERT ... SELECT upsert ស្វ័យប្រវត្តិសម្រាប់ MySQL, MariaDB និង SQLite។",
    ],
    purpose: [
      "Synchronize batch staging loads cleanly by inserting new records, updating existing matches, and optionally pruning obsolete target rows.",
      "ធ្វើសមកាលកម្មទិន្នន័យជាបាច់ពីតារាង staging ដោយបញ្ចូលជួរថ្មី កែជួរដែលមានស្រាប់ និងអាចលុបជួរហួសសម័យជាជម្រើស។",
    ],
    whenToUse: [
      "Use for nightly ETL warehouse refreshes, inventory staging reconciliations, or dimensional table updates across SQL engines.",
      "ប្រើសម្រាប់ធ្វើបច្ចុប្បន្នភាពឃ្លាំងទិន្នន័យ ETL ប្រចាំយប់ ការផ្ទៀងផ្ទាត់ស្តុកទំនិញ ឬការកែតារាងវិមាត្រឆ្លងម៉ាស៊ីន។",
    ],
    step: [
      "Pick dialect, enter targetTable, sourceTable, joinKey, comma-separated updateColumns, toggle deleteUnmatched cautiously, and generate merge.sql.",
      "ជ្រើស dialect បញ្ចូល targetTable, sourceTable, joinKey, ជួរឈរ updateColumns បើក deleteUnmatched ដោយប្រុងប្រយ័ត្ន រួចបង្កើត merge.sql។",
    ],
    useCase: [
      "Sync inventory_staging into inventory on sku in PostgreSQL 17, updating quantity and updated_at while inserting brand-new SKUs.",
      "ធ្វើសមកាលកម្ម inventory_staging ទៅ inventory តាម sku លើ PostgreSQL 17 ដោយកែ quantity និង updated_at ព្រមទាំងបញ្ចូល SKU ថ្មី។",
    ],
    bestPractice: [
      "Deduplicate sourceTable on joinKey beforehand so MERGE never fails with cardinality errors from multiple source matches per target row.",
      "លុបជួរស្ទួនលើ joinKey ក្នុង sourceTable ជាមុន ដើម្បីកុំឱ្យ MERGE បរាជ័យដោយសារជួរដេកប្រភពច្រើនផ្គូផ្គងជួរគោលដៅតែមួយ។",
    ],
    security: [
      "Enabling deleteUnmatched appends a destructive delete branch; confirm staging completeness first so an empty staging table never wipes production.",
      "ការបើក deleteUnmatched បន្ថែមផ្នែកលុបទិន្នន័យ ដូច្នេះត្រូវផ្ទៀងផ្ទាត់ថា sourceTable មានទិន្នន័យពេញលេញ មុនដំណើរការដើម្បីកុំឱ្យលុបតារាងផលិតកម្ម។",
    ],
    related: "upsert-query-generator",
    errorProblem: [
      "MERGE fails at runtime with 'MERGE command cannot affect row a second time'.",
      "ពាក្យបញ្ជា MERGE បរាជ័យដោយកំហុសថាមិនអាចកែប្រែជួរដេកតែមួយពីរដង។",
    ],
    errorCause: [
      "The sourceTable contains duplicate joinKey values, causing two source rows to match the same target row in a single MERGE pass.",
      "តារាង sourceTable មានតម្លៃ joinKey ស្ទួនគ្នា ធ្វើឱ្យជួរប្រភពពីរផ្គូផ្គងជួរគោលដៅតែមួយក្នុងពេលតែមួយ។",
    ],
    errorFix: [
      "Aggregate or deduplicate sourceTable by joinKey (for example with DISTINCT ON or ROW_NUMBER()) before running MERGE.",
      "សង្ខេប ឬលុបជួរស្ទួនតាម joinKey ក្នុង sourceTable (ដូចជាប្រើ DISTINCT ON ឬ ROW_NUMBER()) មុនដំណើរការ MERGE។",
    ],
    verifyLabel: [
      "Dry-run MERGE synchronization inside a rolled-back PostgreSQL transaction",
      "សាកល្បង MERGE ក្នុង transaction PostgreSQL រួច ROLLBACK",
    ],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN; \\i merge.sql" -c "ROLLBACK;"',
  },

  "join-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ JOIN",
    overview: [
      "Construct INNER, LEFT, RIGHT, FULL OUTER, and CROSS JOIN queries with aliased tables and automatic UNION ALL emulation where FULL OUTER JOIN is unsupported.",
      "បង្កើតសំណួរ INNER, LEFT, RIGHT, FULL OUTER និង CROSS JOIN ជាមួយឈ្មោះជំនួសតារាង និងការបម្លែង UNION ALL ស្វ័យប្រវត្តិសម្រាប់ម៉ាស៊ីនដែលមិនគាំទ្រ FULL OUTER JOIN។",
    ],
    purpose: [
      "Combine normalized relational tables accurately without mixing up join keys, alias qualifiers, or MySQL FULL OUTER JOIN workarounds.",
      "ភ្ជាប់តារាងទំនាក់ទំនងឱ្យត្រឹមត្រូវ ដោយមិនច្រឡំសោភ្ជាប់ ឈ្មោះជំនួសតារាង ឬដំណោះស្រាយជំនួស FULL OUTER JOIN លើ MySQL។",
    ],
    whenToUse: [
      "Generate relational join skeletons whenever correlating orders with customers, finding unmatched records via LEFT JOIN, or reconciling two sets.",
      "ប្រើពេលភ្ជាប់តារាងបញ្ជាទិញជាមួយអតិថិជន ស្វែងរកជួរដេកគ្មានគូដោយ LEFT JOIN ឬផ្ទៀងផ្ទាត់សំណុំទិន្នន័យពីរ។",
    ],
    step: [
      "Pick dialect, enter leftTable and rightTable, choose joinType, specify leftKey and rightKey, list aliased columns (l.*, r.*), and generate.",
      "ជ្រើស dialect បញ្ចូល leftTable និង rightTable កំណត់ joinType បំពេញ leftKey និង rightKey រាយ columns (l.*, r.*) រួចបង្កើត។",
    ],
    useCase: [
      "Emulate a FULL OUTER JOIN between orders and customers on MySQL 8.4 automatically using LEFT JOIN UNION ALL RIGHT JOIN.",
      "បង្កើតសំណួរ FULL OUTER JOIN រវាង orders និង customers លើ MySQL 8.4 ដោយស្វ័យប្រវត្តិតាម LEFT JOIN UNION ALL RIGHT JOIN។",
    ],
    bestPractice: [
      "Place indexes on both leftKey and rightKey and filter each table before joining to avoid expensive nested-loop scans.",
      "ដាក់ index លើទាំង leftKey និង rightKey ហើយត្រងទិន្នន័យមុនភ្ជាប់ដើម្បីចៀសវាងការស្កេនតារាងយឺត។",
    ],
    security: [
      "Project only authorized columns from l and r rather than l.*, r.* so joined customer tables never expose private fields accidentally.",
      "ជ្រើសតែជួរឈរដែលអនុញ្ញាតពី l និង r ជំនួស l.*, r.* ដើម្បីកុំឱ្យតារាងដែលភ្ជាប់បង្ហាញព័ត៌មានឯកជនដោយចៃដន្យ។",
    ],
    related: "exists-query-generator",
    errorProblem: [
      "Result row count multiplies unexpectedly after adding a JOIN.",
      "ចំនួនជួរដេកលទ្ធផលកើនឡើងគុណច្រើនដងខុសពីការរំពឹងទុកក្រោយបន្ថែម JOIN។",
    ],
    errorCause: [
      "The rightKey is not unique (creating a one-to-many fan-out) or CROSS JOIN was chosen without an ON predicate.",
      "ជួរឈរ rightKey មិនមែនជាតម្លៃតែមួយគត់ (បង្កើត fan-out មួយទៅច្រើន) ឬបានជ្រើស CROSS JOIN ដោយគ្មានលក្ខខណ្ឌ ON។",
    ],
    errorFix: [
      "Verify join cardinality, switch to INNER/LEFT JOIN with a unique key, or pre-aggregate the child table before joining.",
      "ពិនិត្យទំនាក់ទំនងសោ ជ្រើស INNER/LEFT JOIN ជាមួយសោត្រឹមត្រូវ ឬសង្ខេបតារាងកូនជាមុនសិនមុនធ្វើ JOIN។",
    ],
    verifyLabel: [
      "Inspect JOIN strategy (Hash/Merge/Nested Loop) in PostgreSQL",
      "ពិនិត្យវិធីសាស្ត្រ JOIN (Hash/Merge/Nested Loop) ក្នុង PostgreSQL",
    ],
    verifyCommand: 'psql -c "EXPLAIN (ANALYZE, BUFFERS) $(cat join.sql)"',
  },

  "union-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ UNION",
    overview: [
      "Compose UNION ALL, UNION, INTERSECT, and EXCEPT (automatically mapped to MINUS on Oracle) set queries across two tables with shared column alignment.",
      "បង្កើតសំណួរប្រមាណវិធីសំណុំ UNION ALL, UNION, INTERSECT និង EXCEPT (បម្លែងជា MINUS ស្វ័យប្រវត្តិលើ Oracle) រវាងតារាងពីរដែលមានជួរឈរដូចគ្នា។",
    ],
    purpose: [
      "Combine partitioned historical tables, compute dataset overlaps, or find missing rows cleanly across differing database set operators.",
      "បញ្ចូលតារាងប្រវត្តិតាមឆ្នាំ ស្វែងរកទិន្នន័យត្រួតគ្នា ឬរកជួរដេកខុសគ្នាដោយប្រើសញ្ញាប្រមាណវិធីសំណុំត្រឹមត្រូវតាមម៉ាស៊ីន។",
    ],
    whenToUse: [
      "Use when stitching yearly archive tables (such as orders_2025 and orders_2026), diffing snapshots via EXCEPT, or deduplicating merged lists.",
      "ប្រើពេលតភ្ជាប់តារាងប័ណ្ណសារប្រចាំឆ្នាំ (ដូចជា orders_2025 និង orders_2026) ប្រៀបធៀបភាពខុសគ្នាដោយ EXCEPT ឬបង្រួបបង្រួមបញ្ជី។",
    ],
    step: [
      "Choose dialect, fill firstTable and secondTable, specify aligned columns, pick operator (UNION ALL, UNION, INTERSECT, EXCEPT), set orderBy, and generate.",
      "ជ្រើស dialect បំពេញ firstTable និង secondTable កំណត់ columns ឱ្យត្រូវលំដាប់ ជ្រើស operator និង orderBy រួចបង្កើត។",
    ],
    useCase: [
      "Stack orders_2025 and orders_2026 using UNION ALL ordered by id without triggering an unnecessary duplicate-elimination sort.",
      "ផ្គុំ orders_2025 និង orders_2026 ដោយប្រើ UNION ALL តម្រៀបតាម id ដោយមិនបង្កបន្ទុកតម្រៀបលុបជួរស្ទួនដែលមិនចាំបាច់។",
    ],
    bestPractice: [
      "Prefer UNION ALL over UNION whenever partitions are already disjoint so the engine skips expensive full-result deduplication.",
      "ជ្រើស UNION ALL ជំនួស UNION នៅពេលតារាងទាំងពីរមិនមានជួរដេកស្ទួនគ្នា ដើម្បីឱ្យម៉ាស៊ីនរំលងការតម្រៀបលុបជួរស្ទួន។",
    ],
    security: [
      "Apply identical tenant or authorization predicates to every SELECT branch inside a set operation so the second branch never leaks restricted rows.",
      "ដាក់លក្ខខណ្ឌតម្រងសិទ្ធិ ឬ tenant ដូចគ្នាលើគ្រប់ផ្នែក SELECT ក្នុង UNION ដើម្បីកុំឱ្យផ្នែកទីពីរបញ្ចេញទិន្នន័យហាមឃាត់។",
    ],
    related: "select-query-generator",
    errorProblem: [
      "Database reports unequal column counts or incompatible types across branches.",
      "មូលដ្ឋានទិន្នន័យរាយការណ៍ថាចំនួនជួរឈរមិនស្មើគ្នា ឬប្រភេទទិន្នន័យមិនឆបគ្នារវាងផ្នែកទាំងពីរ។",
    ],
    errorCause: [
      "Every SELECT inside a UNION/INTERSECT/EXCEPT must project the same number of columns with compatible data types in matching positions.",
      "គ្រប់ SELECT ក្នុង UNION/INTERSECT/EXCEPT ត្រូវមានចំនួនជួរឈរស្មើគ្នា និងប្រភេទទិន្នន័យឆបគ្នាតាមលំដាប់ទីតាំង។",
    ],
    errorFix: [
      "List matching columns explicitly and cast differing types (such as CAST(total_amount AS NUMERIC)) so both branches align cleanly.",
      "បញ្ជាក់ឈ្មោះជួរឈរឱ្យត្រូវគ្នា ហើយប្រើ CAST លើជួរឈរដែលមានប្រភេទខុសគ្នាដើម្បីឱ្យផ្នែកទាំងពីរស៊ីគ្នា។",
    ],
    verifyLabel: ["Verify UNION ALL query plan and output alignment in MySQL", "ផ្ទៀងផ្ទាត់ផែនការ UNION ALL និងលំដាប់ជួរឈរក្នុង MySQL"],
    verifyCommand: 'mysql -e "EXPLAIN $(cat union.sql)"',
  },

  "group-by-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ GROUP BY",
    overview: [
      "Generate grouped metric queries supporting standard GROUP BY, dialect-accurate ROLLUP subtotals, and CUBE cross-tabulations ordered by aggregate value.",
      "បង្កើតសំណួរសង្ខេបតាមក្រុមដែលគាំទ្រ GROUP BY ធម្មតា ROLLUP សម្រាប់ផលបូករងតាម dialect និង CUBE តម្រៀបតាមតម្លៃសង្ខេប។",
    ],
    purpose: [
      "Build revenue, volume, and summary reports across dimensions while respecting MySQL WITH ROLLUP versus ANSI GROUP BY ROLLUP (...) syntax.",
      "បង្កើតរបាយការណ៍ចំណូល បរិមាណ និងសង្ខេបតាមវិមាត្រ ដោយគោរពភាពខុសគ្នារវាង WITH ROLLUP របស់ MySQL និង GROUP BY ROLLUP (...) របស់ ANSI។",
    ],
    whenToUse: [
      "Use when summarizing transactional facts by status, currency, region, or date buckets with optional grand-total rollup rows.",
      "ប្រើពេលសង្ខេបប្រតិបត្តិការតាមស្ថានភាព រូបិយប័ណ្ណ តំបន់ ឬកាលបរិច្ឆេទ ដោយមានជួរដេកសរុបរងជាជម្រើស។",
    ],
    step: [
      "Select dialect, set table, enter groupColumns, pick metricColumn and aggregate (SUM/COUNT/AVG/MIN/MAX), choose groupingMode (STANDARD/ROLLUP/CUBE), and generate.",
      "ជ្រើស dialect កំណត់ table បញ្ចូល groupColumns ជ្រើស metricColumn និង aggregate ជ្រើស groupingMode (STANDARD/ROLLUP/CUBE) រួចបង្កើត។",
    ],
    useCase: [
      "Summarize orders by status and currency using GROUP BY ROLLUP in PostgreSQL to emit per-status subtotals and a grand total.",
      "សង្ខេបតារាង orders តាម status និង currency ដោយប្រើ GROUP BY ROLLUP លើ PostgreSQL ដើម្បីទទួលបានផលបូករង និងផលបូកសរុប។",
    ],
    bestPractice: [
      "Include every non-aggregated SELECT column inside groupColumns so queries stay compatible with PostgreSQL and MySQL ONLY_FULL_GROUP_BY.",
      "ដាក់គ្រប់ជួរឈរមិនមែន aggregate ក្នុង groupColumns ដើម្បីឱ្យសំណួរឆបគ្នាជាមួយ PostgreSQL និងរបៀប ONLY_FULL_GROUP_BY របស់ MySQL។",
    ],
    security: [
      "Aggregate outputs can still leak individual records when small group buckets contain only one row; apply minimum-count thresholds for public stats.",
      "លទ្ធផលសង្ខេបនៅតែអាចបង្ហាញព័ត៌មានបុគ្គលប្រសិនបើក្រុមតូចមានតែមួយជួរ ដូច្នេះគួរដាក់កម្រិតចំនួនជួរអប្បបរមាសម្រាប់ស្ថិតិសាធារណៈ។",
    ],
    related: "having-query-generator",
    errorProblem: [
      "CUBE mode emits a note comment and falls back to standard GROUP BY.",
      "របៀប CUBE បង្ហាញមតិយោបល់កំណត់ចំណាំ ហើយត្រឡប់ទៅប្រើ GROUP BY ធម្មតា។",
    ],
    errorCause: [
      "MySQL and SQLite do not implement GROUP BY CUBE natively, unlike PostgreSQL, Oracle, and SQL Server.",
      "MySQL និង SQLite មិនគាំទ្រ GROUP BY CUBE ដោយផ្ទាល់ដូច PostgreSQL, Oracle និង SQL Server ទេ។",
    ],
    errorFix: [
      "Use ROLLUP in MySQL/MariaDB, emulate CUBE with UNION ALL groupings, or run CUBE queries on PostgreSQL, Oracle, or SQL Server.",
      "ប្រើ ROLLUP ក្នុង MySQL/MariaDB សរសេរ UNION ALL ជំនួស CUBE ឬដំណើរការ CUBE លើ PostgreSQL, Oracle ឬ SQL Server។",
    ],
    verifyLabel: ["Verify grouped aggregation and rollup rows in PostgreSQL", "ផ្ទៀងផ្ទាត់សំណួរ GROUP BY និងជួរដេក ROLLUP ក្នុង PostgreSQL"],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f group-by.sql",
  },

  "having-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ HAVING",
    overview: [
      "Generate GROUP BY ... HAVING threshold queries to filter aggregated groups by SUM, COUNT, AVG, MAX, or MIN metrics cleanly.",
      "បង្កើតសំណួរ GROUP BY ... HAVING តាមកម្រិតតម្លៃ ដើម្បីត្រងក្រុមទិន្នន័យដែលបានគណនាដោយ SUM, COUNT, AVG, MAX ឬ MIN។",
    ],
    purpose: [
      "Distinguish post-aggregation group filtering (HAVING) from row-level filtering (WHERE) with portable expressions that avoid alias bugs.",
      "បែងចែកការត្រងក្រុមក្រោយសង្ខេប (HAVING) ពីការត្រងជួរដេក (WHERE) ដោយប្រើកន្សោមស្តង់ដារដែលមិនមានបញ្ហាឈ្មោះ alias តាម dialect។",
    ],
    whenToUse: [
      "Use when isolating high-value customers, spotting duplicate keys with COUNT(*) > 1, or flagging anomalous group averages.",
      "ប្រើពេលស្វែងរកអតិថិជនចំណាយខ្ពស់ រកទិន្នន័យស្ទួនដោយ COUNT(*) > 1 ឬកំណត់ក្រុមដែលមានមធ្យមភាគខុសប្រក្រតី។",
    ],
    step: [
      "Select dialect, set table and groupColumn, pick aggregate and metricColumn (or * with COUNT), configure operator and threshold, then generate.",
      "ជ្រើស dialect កំណត់ table និង groupColumn ជ្រើស aggregate និង metricColumn កំណត់ operator និង threshold រួចបង្កើត។",
    ],
    useCase: [
      "Find all customers whose cumulative order revenue meets or exceeds 1000 by grouping on customer_id with HAVING SUM(total_amount) >= 1000.",
      "ស្វែងរកអតិថិជនទាំងអស់ដែលមានចំណូលបញ្ជាទិញសរុបចាប់ពី 1000 ឡើងទៅ ដោយដាក់ក្រុម customer_id និង HAVING SUM(total_amount) >= 1000។",
    ],
    bestPractice: [
      "Push non-aggregated filters (such as date ranges or status) into WHERE before GROUP BY so HAVING evaluates far fewer rows.",
      "ដាក់លក្ខខណ្ឌត្រងធម្មតា (ដូចជាចន្លោះកាលបរិច្ឆេទ ឬស្ថានភាព) ក្នុង WHERE មុន GROUP BY ដើម្បីឱ្យ HAVING គណនាលើជួរដេកតិចជាងមុន។",
    ],
    security: [
      "Parameterize threshold values in backend analytics endpoints so callers cannot inject arbitrary expressions into the HAVING clause.",
      "បម្លែងតម្លៃ threshold ជាប៉ារ៉ាម៉ែត្រ bind ក្នុង API វិភាគ ដើម្បីការពារអ្នកប្រើមិនឱ្យបញ្ចូលកន្សោមអាក្រក់ក្នុងឃ្លា HAVING។",
    ],
    related: "group-by-query-generator",
    errorProblem: [
      "Manually substituting a SELECT alias inside HAVING fails on PostgreSQL or SQL Server.",
      "ការយកឈ្មោះ alias ពី SELECT មកដាក់ក្នុង HAVING ដោយផ្ទាល់បរាជ័យលើ PostgreSQL ឬ SQL Server។",
    ],
    errorCause: [
      "Standard SQL evaluates HAVING before SELECT output aliases exist, so referencing metric_value in HAVING triggers an unknown-column error.",
      "ANSI SQL វាយតម្លៃ HAVING មុនពេលបង្កើត alias ក្នុង SELECT ដូច្នេះការហៅ metric_value ក្នុង HAVING នាំឱ្យមានកំហុសរកមិនឃើញជួរឈរ។",
    ],
    errorFix: [
      "Keep the full aggregate expression (such as SUM(total_amount)) inside HAVING just as this generator emits.",
      "រក្សាកន្សោម aggregate ពេញលេញ (ដូចជា SUM(total_amount)) ក្នុង HAVING តាមទម្រង់ដែលកម្មវិធីនេះបង្កើត។",
    ],
    verifyLabel: ["Run HAVING threshold query and inspect execution timing in SQLite", "ដំណើរការសំណួរ HAVING និងពិនិត្យពេលវេលាដំណើរការក្នុង SQLite"],
    verifyCommand: 'sqlite3 -cmd ".timer on" app.db < having.sql',
  },

  "subquery-generator": {
    nameKh: "កម្មវិធីបង្កើត Subquery SQL",
    overview: [
      "Build four core subquery patterns — IN (NULL-safe), SCALAR column counts, DERIVED_TABLE joins, and CORRELATED EXISTS — with clean dialect quoting.",
      "បង្កើតទម្រង់ subquery សំខាន់ៗទាំងបួនគឺ IN (ការពារ NULL), SCALAR, DERIVED_TABLE និង CORRELATED EXISTS ជាមួយសញ្ញាសម្រង់តាម dialect។",
    ],
    purpose: [
      "Compare and generate nested query idioms rapidly so developers pick the safest and fastest subquery structure for their relational workload.",
      "ប្រៀបធៀប និងបង្កើតទម្រង់ subquery យ៉ាងរហ័ស ដើម្បីឱ្យវិស្វករជ្រើសរចនាសម្ពន្ធដែលមានសុវត្ថិភាព និងលឿនបំផុតសម្រាប់ការងារ។",
    ],
    whenToUse: [
      "Use when expressing parent-child filtering, per-row aggregate counts, or pre-aggregated derived tables without writing nested parentheses by hand.",
      "ប្រើពេលត្រងទិន្នន័យមេ-កូន រាប់ចំនួនជួរដេកពាក់ព័ន្ធក្នុងមួយជួរ ឬបង្កើត derived table សង្ខេបដោយមិនបាច់សរសេរវង់ក្រចកស្មុគស្មាញដោយដៃ។",
    ],
    step: [
      "Choose dialect, fill outerTable, innerTable, outerKey, and innerKey, select subqueryType (IN, SCALAR, DERIVED_TABLE, or CORRELATED), and generate.",
      "ជ្រើស dialect បំពេញ outerTable, innerTable, outerKey និង innerKey ជ្រើស subqueryType (IN, SCALAR, DERIVED_TABLE ឬ CORRELATED) រួចបង្កើត។",
    ],
    useCase: [
      "Switch a slow scalar per-row count on customers and orders into a single-pass DERIVED_TABLE grouped join for faster dashboard rendering.",
      "បម្លែង scalar subquery រាប់ជួរដេកលើ customers និង orders ដែលយឺត ទៅជា DERIVED_TABLE JOIN តែមួយជុំដើម្បីឱ្យ dashboard លឿនជាងមុន។",
    ],
    bestPractice: [
      "Prefer DERIVED_TABLE or CORRELATED EXISTS over scalar subqueries in SELECT lists on large tables to prevent per-row repeated lookups.",
      "ជ្រើស DERIVED_TABLE ឬ CORRELATED EXISTS ជំនួស scalar subquery លើតារាងធំ ដើម្បីចៀសវាងការស្វែងរកដដែលៗតាមជួរដេកនីមួយៗ។",
    ],
    security: [
      "Remember that IN subqueries explicitly filter IS NOT NULL here; if you negate IN to NOT IN, NULL values would silently return zero rows.",
      "ចំណាំថា IN subquery នៅទីនេះបានត្រង IS NOT NULL រួចហើយ ប៉ុន្តែបើប្ដូរជា NOT IN តម្លៃ NULL អាចធ្វើឱ្យលទ្ធផលត្រឡប់សូន្យជួរដេក។",
    ],
    related: "cte-query-generator",
    errorProblem: [
      "Scalar subquery fails with 'more than one row returned by a subquery used as an expression'.",
      "Scalar subquery បរាជ័យដោយកំហុសថាសំណួរខាងក្នុងត្រឡប់លើសពីមួយជួរដេក។",
    ],
    errorCause: [
      "A scalar subquery inside SELECT must return at most one row and one column per outer row; omitting an aggregate like COUNT(*) breaks that rule.",
      "Scalar subquery ក្នុង SELECT ត្រូវតែត្រឡប់អតិបរមាមួយជួរដេក និងមួយជួរឈរ បើគ្មាន aggregate ដូចជា COUNT(*) វានឹងខូចច្បាប់។",
    ],
    errorFix: [
      "Keep an aggregate function (COUNT/MAX/SUM) inside SCALAR subqueries or switch subqueryType to DERIVED_TABLE or CORRELATED.",
      "រក្សាអនុគមន៍ aggregate (COUNT/MAX/SUM) ក្នុង SCALAR subquery ឬប្តូរ subqueryType ទៅ DERIVED_TABLE ឬ CORRELATED។",
    ],
    verifyLabel: [
      "Compare subquery execution plans with EXPLAIN in PostgreSQL",
      "ប្រៀបធៀបផែនការដំណើរការ subquery ដោយ EXPLAIN ក្នុង PostgreSQL",
    ],
    verifyCommand: 'psql -c "EXPLAIN (ANALYZE, BUFFERS) $(cat subquery.sql)"',
  },

  "cte-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ CTE",
    overview: [
      "Build readable WITH Common Table Expression (CTE) queries that isolate filtered intermediate subsets before final projection.",
      "បង្កើតសំណួរ WITH Common Table Expression (CTE) ដែលងាយអាន ដោយញែកផ្នែកទិន្នន័យត្រងបណ្ដោះអាសន្នមុនទាញយកលទ្ធផលចុងក្រោយ។",
    ],
    purpose: [
      "Replace tangled nested subqueries with named modular query steps that are easy to inspect, chain, and maintain across teams.",
      "ជំនួស subquery ត្រួតជាន់គ្នាស្មុគស្មាញដោយជំហានសំណួរមានឈ្មោះច្បាស់លាស់ ដែលងាយត្រួតពិនិត្យ តភ្ជាប់ និងថែទាំជាក្រុម។",
    ],
    whenToUse: [
      "Use when staging filtered datasets for analytics pipelines, breaking multi-step transformations into named blocks, or reusing one filter set.",
      "ប្រើពេលរៀបចំសំណុំទិន្នន័យត្រងសម្រាប់វិភាគ បំបែកការបម្លែងច្រើនជំហានជាប្លុកមានឈ្មោះ ឬប្រើសំណុំទិន្នន័យត្រងដដែលឡើងវិញ។",
    ],
    step: [
      "Pick dialect, enter cteName, source table, projected columns, plus filterColumn and filterValue, then generate cte.sql.",
      "ជ្រើស dialect បញ្ចូល cteName តារាង table បញ្ជី columns រួមជាមួយ filterColumn និង filterValue រួចបង្កើត cte.sql។",
    ],
    useCase: [
      "Stage paid orders into a WITH recent_orders CTE before joining downstream revenue aggregates or window rankings.",
      "បង្កើត WITH recent_orders CTE សម្រាប់ការបញ្ជាទិញដែលបានបង់ប្រាក់ មុនពេលភ្ជាប់ជាមួយការគណនាចំណូល ឬចំណាត់ថ្នាក់ window។",
    ],
    bestPractice: [
      "On PostgreSQL 12+, add MATERIALIZED or NOT MATERIALIZED hints only when EXPLAIN confirms the optimizer chose the wrong inlining strategy.",
      "លើ PostgreSQL 12+ សូមបន្ថែម MATERIALIZED ឬ NOT MATERIALIZED តែពេល EXPLAIN បង្ហាញថា optimizer ជ្រើសផែនការមិនសមស្រប។",
    ],
    security: [
      "Remember CTEs require MySQL 8.0+ or MariaDB 10.2+; bind filterValue as a prepared parameter instead of concatenating user text.",
      "ចំណាំថា CTE ត្រូវការ MySQL 8.0+ ឬ MariaDB 10.2+ ហើយត្រូវប្រើប៉ារ៉ាម៉ែត្រ bind សម្រាប់ filterValue ជំនួសការភ្ជាប់អក្សរអ្នកប្រើ។",
    ],
    related: "recursive-cte-generator",
    errorProblem: [
      "Legacy MySQL 5.7 server rejects the WITH keyword with a syntax error.",
      "ម៉ាស៊ីនមេ MySQL 5.7 ចាស់បដិសេធពាក្យគន្លឹះ WITH ដោយកំហុសវាក្យសម្ពន្ធ។",
    ],
    errorCause: [
      "Common Table Expressions were introduced in MySQL 8.0 and are unavailable in older MySQL 5.7 installations.",
      "Common Table Expressions ត្រូវបានបន្ថែមចាប់ពី MySQL 8.0 ហើយមិនមានលើម៉ាស៊ីន MySQL 5.7 ចាស់ឡើយ។",
    ],
    errorFix: [
      "Upgrade MySQL to 8.0/8.4 or rewrite the CTE as a FROM (...) derived table using the Subquery Generator.",
      "ដំឡើង MySQL ទៅ 8.0/8.4 ឬសរសេរឡើងវិញ CTE ជា derived table ក្នុង FROM (...) ដោយប្រើ Subquery Generator។",
    ],
    verifyLabel: ["Verify CTE inlining and row estimates in PostgreSQL", "ផ្ទៀងផ្ទាត់ការដំណើរការ CTE និងការប៉ាន់ស្មានជួរដេកក្នុង PostgreSQL"],
    verifyCommand: 'psql -c "EXPLAIN (COSTS OFF) $(cat cte.sql)"',
  },

  "recursive-cte-generator": {
    nameKh: "កម្មវិធីបង្កើត Recursive CTE",
    overview: [
      "Generate hierarchical tree-traversal recursive CTEs (WITH RECURSIVE on PostgreSQL/MySQL/SQLite and WITH on SQL Server/Oracle) with a built-in maxDepth cycle guard.",
      "បង្កើត Recursive CTE សម្រាប់ដើរតាមរចនាសម្ពន្ធមែកធាង (WITH RECURSIVE លើ PostgreSQL/MySQL/SQLite និង WITH លើ SQL Server/Oracle) ដោយមានដែនកំណត់ maxDepth ការពារវដ្ដគ្មានទីបញ្ចប់។",
    ],
    purpose: [
      "Traverse self-referencing trees such as category taxonomies, org charts, or bill-of-materials hierarchies safely across database dialects.",
      "ដើររកទិន្នន័យរចនាសម្ពន្ធមែកធាងដូចជាប្រភេទទំនិញ តារាងអង្គភាព ឬបញ្ជីវត្ថុធាតុដើមដោយសុវត្ថិភាពឆ្លងម៉ាស៊ីនទិន្នន័យ។",
    ],
    whenToUse: [
      "Use whenever querying arbitrary-depth parent_id hierarchies without hardcoded self-joins or recursive application loops.",
      "ប្រើពេលទាញទិន្នន័យតាម parent_id ដែលមានជម្រៅច្រើនកម្រិត ដោយមិនបាច់សរសេរ self-join ថេរ ឬ loop ក្នុងកម្មវិធី។",
    ],
    step: [
      "Pick dialect, specify table, idColumn, parentColumn, nameColumn, and a safe maxDepth limit (1–100), then generate recursive-cte.sql.",
      "ជ្រើស dialect បញ្ជាក់ table, idColumn, parentColumn, nameColumn និងដែនកំណត់ maxDepth (1–100) រួចបង្កើត recursive-cte.sql។",
    ],
    useCase: [
      "Expand a product categories tree starting from root nodes (parent_id IS NULL) down to depth 10 ordered level by level.",
      "ពន្លាតមែកធាងប្រភេទទំនិញ categories ចាប់ពីឫស (parent_id IS NULL) ចុះដល់ជម្រៅ 10 តម្រៀបតាមកម្រិត។",
    ],
    bestPractice: [
      "Index parentColumn so every recursive step resolves child rows via index seeks, and keep maxDepth tight to bound worst-case fan-out.",
      "បង្កើត index លើ parentColumn ដើម្បីឱ្យជំហាន recursive ស្វែងរកជួរកូនបានលឿន និងកំណត់ maxDepth ឱ្យសមស្រប។",
    ],
    security: [
      "Corrupted cyclic parent_id data can trigger infinite recursion and exhaust database memory; never remove the depth guard or engine recursion caps.",
      "ទិន្នន័យ parent_id ដែលវិលជុំជាវដ្ដអាចធ្វើឱ្យ recursive ដំណើរការគ្មានទីបញ្ចប់ និងអស់អង្គចងចាំ ដូច្នេះកុំដកលក្ខខណ្ឌ maxDepth ចេញ។",
    ],
    related: "cte-query-generator",
    errorProblem: ["Query stops early or fails with maximum recursion limit exceeded.", "សំណួរឈប់មុនកំណត់ ឬបរាជ័យដោយលើសដែនកំណត់ recursion អតិបរមា។"],
    errorCause: [
      "Either legitimate hierarchy depth exceeds maxDepth (or SQL Server's default MAXRECURSION 100), or a node points back to one of its descendants.",
      "ជម្រៅមែកធាងពិតប្រាកដលើសពី maxDepth (ឬ MAXRECURSION 100 របស់ SQL Server) ឬមានទិន្នន័យវដ្ដយោងត្រឡប់ក្រោយ។",
    ],
    errorFix: [
      "Audit for cyclic parent_id links first, then raise maxDepth (and add OPTION (MAXRECURSION n) on SQL Server) only as high as needed.",
      "ពិនិត្យរកតំណ parent_id វិលជុំជាមុន រួចសឹមបង្កើន maxDepth (និងបន្ថែម OPTION (MAXRECURSION n) លើ SQL Server) តាមការចាំបាច់។",
    ],
    verifyLabel: [
      "Execute recursive hierarchy traversal against an in-memory SQLite tree",
      "សាកល្បងដើរតាមមែកធាង recursive លើទិន្នន័យគំរូក្នុង SQLite",
    ],
    verifyCommand:
      "sqlite3 :memory: \"CREATE TABLE categories(id INT, parent_id INT, name TEXT); INSERT INTO categories VALUES(1,NULL,'Root'),(2,1,'Child'); $(cat recursive-cte.sql)\"",
  },

  "window-function-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ Window Function",
    overview: [
      "Generate analytical OVER (PARTITION BY ... ORDER BY ...) window queries supporting ROW_NUMBER, RANK, DENSE_RANK, SUM, AVG, LAG, LEAD, and NTILE.",
      "បង្កើតសំណួរវិភាគ OVER (PARTITION BY ... ORDER BY ...) ដែលគាំទ្រ ROW_NUMBER, RANK, DENSE_RANK, SUM, AVG, LAG, LEAD និង NTILE។",
    ],
    purpose: [
      "Compute running totals, top-N per group rankings, period-over-period comparisons, and quartiles without collapsing detail rows via GROUP BY.",
      "គណនាផលបូកបន្តបន្ទាប់ ចំណាត់ថ្នាក់ top-N តាមក្រុម ការប្រៀបធៀបជួរមុន-ក្រោយ និងការចែកក្រុម NTILE ដោយរក្សាជួរដេកលម្អិតទាំងអស់។",
    ],
    whenToUse: [
      "Use for leaderboard rankings, deduplicating latest events per user, running revenue curves, or LAG/LEAD delta analytics.",
      "ប្រើសម្រាប់តារាងចំណាត់ថ្នាក់ ការជ្រើសព្រឹត្តិការណ៍ថ្មីបំផុតក្នុងមួយអ្នកប្រើ ខ្សែកោងចំណូលបន្តបន្ទាប់ ឬការគណនាគម្លាតដោយ LAG/LEAD។",
    ],
    step: [
      "Pick dialect, enter table, select windowFunction, specify targetColumn, optional partitionBy, orderBy, and orderDirection, then generate window.sql.",
      "ជ្រើស dialect បញ្ចូល table ជ្រើស windowFunction កំណត់ targetColumn, partitionBy (ជាជម្រើស), orderBy និង orderDirection រួចបង្កើត window.sql។",
    ],
    useCase: [
      "Rank each customer's orders chronologically using ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC) to find latest purchases.",
      "រៀបលំដាប់ការបញ្ជាទិញរបស់អតិថិជនម្នាក់ៗដោយ ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC) ដើម្បីរកការទិញចុងក្រោយ។",
    ],
    bestPractice: [
      "Add a composite index matching (partitionBy, orderBy) so the database can stream partitions without spilling large sorts to disk.",
      "បង្កើត index ផ្គុំតាម (partitionBy, orderBy) ដើម្បីឱ្យមូលដ្ឋានទិន្នន័យគណនាតាមក្រុមបានលឿនដោយមិនចាំបាច់តម្រៀបលើថាសរឹង។",
    ],
    security: [
      "Filter tenant or visibility predicates inside WHERE before computing window aggregates so restricted rows never influence LAG, SUM, or RANK values.",
      "ដាក់លក្ខខណ្ឌតម្រង tenant ឬសិទ្ធិក្នុង WHERE មុនគណនា window ដើម្បីកុំឱ្យជួរដេកហាមឃាត់ប៉ះពាល់តម្លៃ LAG, SUM ឬ RANK។",
    ],
    related: "aggregate-query-generator",
    errorProblem: [
      "Attempt to filter window_val directly in WHERE triggers a SQL error.",
      "ការយកលទ្ធផល window_val ទៅត្រងផ្ទាល់ក្នុង WHERE បង្កកំហុស SQL។",
    ],
    errorCause: [
      "Window functions execute after WHERE and GROUP BY, so engines disallow referencing window expressions directly in WHERE (except dialects with QUALIFY).",
      "Window function ដំណើរការក្រោយ WHERE និង GROUP BY ដូច្នេះម៉ាស៊ីនមិនអនុញ្ញាតឱ្យត្រងលទ្ធផល window ផ្ទាល់ក្នុង WHERE ទេ។",
    ],
    errorFix: [
      "Wrap the generated window query inside a CTE or subquery and filter on the window alias (for example WHERE row_number_val = 1) in the outer SELECT.",
      "រុំសំណួរ window ក្នុង CTE ឬ subquery រួចត្រងលើឈ្មោះ alias (ដូចជា WHERE row_number_val = 1) ក្នុង SELECT ខាងក្រៅ។",
    ],
    verifyLabel: ["Inspect window sort and memory usage in PostgreSQL", "ពិនិត្យការតម្រៀប window និងការប្រើប្រាស់អង្គចងចាំក្នុង PostgreSQL"],
    verifyCommand: 'psql -c "EXPLAIN (ANALYZE, BUFFERS) $(cat window.sql)"',
  },

  "pagination-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ Pagination",
    overview: [
      "Generate both traditional OFFSET/LIMIT (or OFFSET/FETCH) pagination and high-speed keyset/cursor pagination tailored to each SQL dialect.",
      "បង្កើតទាំងសំណួរ OFFSET/LIMIT (ឬ OFFSET/FETCH) ធម្មតា និង keyset/cursor pagination ល្បឿនលឿន ដែលសមស្របតាម dialect SQL នីមួយៗ។",
    ],
    purpose: [
      "Eliminate deep-offset performance cliffs and dialect pagination mistakes across PostgreSQL, MySQL, Oracle, SQL Server, and SQLite.",
      "លុបបំបាត់បញ្ហាយឺតពេលប្រើ offset ជ្រៅ និងកំហុសវាក្យសម្ពន្ធ pagination លើ PostgreSQL, MySQL, Oracle, SQL Server និង SQLite។",
    ],
    whenToUse: [
      "Choose offset mode for small numbered tables and keyset mode for infinite feeds, REST cursors, or multi-million-row exports.",
      "ជ្រើស offset សម្រាប់តារាងលេខទំព័រតូច និងជ្រើស keyset សម្រាប់បញ្ជីអូសឥតឈប់ REST cursor ឬការនាំចេញទិន្នន័យរាប់លានជួរ។",
    ],
    step: [
      "Pick dialect, enter table, columns, and indexed orderBy, choose mode (offset or keyset), then set page and pageSize or lastCursor to generate.",
      "ជ្រើស dialect បញ្ចូល table, columns និង orderBy ដែលមាន index ជ្រើស mode (offset ឬ keyset) កំណត់ page/pageSize ឬ lastCursor រួចបង្កើត។",
    ],
    useCase: [
      "Switch a sluggish OFFSET 200000 orders API endpoint to keyset pagination (WHERE id > 100 ORDER BY id ASC LIMIT 20) for constant index-seek latency.",
      "ប្តូរ API ទាញការបញ្ជាទិញដែលយឺតដោយ OFFSET 200000 ទៅជា keyset (WHERE id > 100 ORDER BY id ASC LIMIT 20) ដើម្បីរក្សាល្បឿនថេរ។",
    ],
    bestPractice: [
      "Ensure orderBy is unique (or add id as a tie-breaker) when using keyset pagination so duplicate timestamps never drop rows across page boundaries.",
      "ធានាថា orderBy មានតម្លៃតែមួយគត់ (ឬបន្ថែម id ជាជួរឈរជំនួយ) ក្នុង keyset pagination ដើម្បីកុំឱ្យជួរដេកបាត់ពេលត្រួតពេលវេលា។",
    ],
    security: [
      "Enforce a strict upper bound on pageSize in backend APIs and validate lastCursor types to prevent memory spikes or injection attacks.",
      "កំណត់ដែនអតិបរមាលើ pageSize ក្នុង API backend និងផ្ទៀងផ្ទាត់ប្រភេទតម្លៃ lastCursor ដើម្បីការពារការអស់អង្គចងចាំ ឬការវាយប្រហារ។",
    ],
    related: "select-query-generator",
    errorProblem: ["Deep offset pages slow down linearly as page number grows.", "ទំព័រដែលមានលេខ page ធំដំណើរការយឺតទៅៗតាមទំហំ offset។"],
    errorCause: [
      "In offset mode, the database must scan and discard (page - 1) * pageSize rows before returning the requested slice.",
      "ក្នុងរបៀប offset មូលដ្ឋានទិន្នន័យត្រូវស្កេន និងបោះចោលជួរដេកចំនួន (page - 1) * pageSize មុនបង្ហាញលទ្ធផល។",
    ],
    errorFix: [
      "Switch mode to keyset, index orderBy, and pass the last seen key value into lastCursor for O(log N) seeks.",
      "ប្តូរ mode ទៅ keyset បង្កើត index លើ orderBy ហើយបញ្ជូនតម្លៃសោចុងក្រោយទៅ lastCursor ដើម្បីស្វែងរកក្នុងល្បឿន O(log N)។",
    ],
    verifyLabel: [
      "Compare index seek cost for keyset pagination in PostgreSQL",
      "ពិនិត្យការស្វែងរកតាម index សម្រាប់ keyset pagination ក្នុង PostgreSQL",
    ],
    verifyCommand: 'psql -c "EXPLAIN (ANALYZE, BUFFERS) $(cat pagination-keyset.sql)"',
  },

  "aggregate-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ Aggregate",
    overview: [
      "Emit a five-metric statistical summary query computing COUNT(*), SUM, AVG, MIN, and MAX over a chosen numeric column with optional GROUP BY breakdown.",
      "បង្កើតសំណួរស្ថិតិប្រាំសូចនាករគឺ COUNT(*), SUM, AVG, MIN និង MAX លើជួរឈរលេខដែលបានជ្រើស ជាមួយជម្រើសបំបែកតាម GROUP BY។",
    ],
    purpose: [
      "Produce an instant data-profiling snapshot showing volume, totals, averages, and extremes without typing five aggregate expressions manually.",
      "ផ្ដល់រូបភាពស្ថិតិទិន្នន័យភ្លាមៗបង្ហាញចំនួនសរុប ផលបូក មធ្យមភាគ តម្លៃតូចបំផុត និងធំបំផុត ដោយមិនបាច់សរសេរកន្សោមទាំងប្រាំដោយដៃ។",
    ],
    whenToUse: [
      "Run quick data-quality checks, executive KPI rollups, or currency/region distribution summaries on transactional fact tables.",
      "ប្រើសម្រាប់ពិនិត្យគុណភាពទិន្នន័យរហ័ស របាយការណ៍ KPI ឬសង្ខេបការបែងចែកតាមរូបិយប័ណ្ណ និងតំបន់លើតារាងប្រតិបត្តិការ។",
    ],
    step: [
      "Choose dialect, specify table and numeric metricColumn, optionally set groupBy for per-bucket stats, and generate aggregate.sql.",
      "ជ្រើស dialect បញ្ជាក់ table និងជួរឈរលេខ metricColumn បំពេញ groupBy បើចង់បំបែកតាមក្រុម រួចបង្កើត aggregate.sql។",
    ],
    useCase: [
      "Profile orders.total_amount grouped by currency to spot outlier max values, average basket size, and row counts per currency.",
      "វិភាគ orders.total_amount ដាក់ក្រុមតាម currency ដើម្បីមើលតម្លៃអតិបរមាខុសប្រក្រតី តម្លៃមធ្យម និងចំនួនការបញ្ជាទិញតាមរូបិយប័ណ្ណ។",
    ],
    bestPractice: [
      "Remember SUM, AVG, MIN, and MAX ignore NULLs while COUNT(*) counts every row; compare COUNT(metricColumn) if NULL rates matter.",
      "ចំណាំថា SUM, AVG, MIN និង MAX រំលងតម្លៃ NULL ខណៈ COUNT(*) រាប់គ្រប់ជួរដេក ដូច្នេះគួរពិនិត្យ COUNT(metricColumn) បើមាន NULL។",
    ],
    security: [
      "Run broad table aggregations on read replicas or bounded time partitions so heavy analytical scans do not starve transactional traffic.",
      "ដំណើរការសំណួរសង្ខេបលើតារាងធំៗនៅលើ read replica ឬត្រងតាមពេលវេលា ដើម្បីកុំឱ្យប៉ះពាល់ដល់ប្រតិបត្តិការផ្ទាល់របស់អ្នកប្រើ។",
    ],
    related: "group-by-query-generator",
    errorProblem: [
      "SUM or AVG returns an arithmetic overflow or type mismatch error.",
      "SUM ឬ AVG បង្កកំហុសលើសដែនលេខ (overflow) ឬប្រភេទទិន្នន័យមិនត្រឹមត្រូវ។",
    ],
    errorCause: [
      "The selected metricColumn is stored as text/varchar rather than a numeric type, or summing 32-bit INT rows overflows on SQL Server.",
      "ជួរឈរ metricColumn ជាប្រភេទអក្សរ text/varchar មិនមែនលេខ ឬផលបូកលើ INT 32-bit លើសដែនកំណត់ក្នុង SQL Server។",
    ],
    errorFix: [
      "Cast metricColumn to BIGINT or DECIMAL(18,2) inside SUM/AVG and validate column types with SQL Data Type Validator.",
      "ប្រើ CAST លើ metricColumn ទៅ BIGINT ឬ DECIMAL(18,2) ក្នុង SUM/AVG ហើយផ្ទៀងផ្ទាត់ប្រភេទជួរឈរដោយ SQL Data Type Validator។",
    ],
    verifyLabel: ["Run aggregate summary query directly in MySQL", "ដំណើរការសំណួរសង្ខេប aggregate ផ្ទាល់ក្នុង MySQL"],
    verifyCommand: "mysql --table < aggregate.sql",
  },

  "case-when-generator": {
    nameKh: "កម្មវិធីបង្កើតកន្សោម CASE WHEN",
    overview: [
      "Convert human-readable condition => label rules into formatted SQL CASE WHEN ... THEN ... ELSE ... END expressions with safe literal quoting.",
      "បម្លែងច្បាប់លក្ខខណ្ឌ => ស្លាកដែលងាយអាន ទៅជាកន្សោម SQL CASE WHEN ... THEN ... ELSE ... END មានរបៀបរៀបរយ និងការពារសញ្ញាសម្រង់។",
    ],
    purpose: [
      "Bucket numeric ranges, map status codes, and compute conditional labels across all SQL dialects without missing END or ELSE keywords.",
      "ចែកក្រុមចន្លោះលេខ បម្លែងកូដស្ថានភាព និងបង្កើតស្លាកតាមលក្ខខណ្ឌលើគ្រប់ dialect SQL ដោយមិនភ្លេច END ឬ ELSE។",
    ],
    whenToUse: [
      "Use when building customer tiers, SLA buckets, risk bands, or readable status translations directly inside SELECT queries.",
      "ប្រើពេលបង្កើតកម្រិតអតិថិជន ក្រុម SLA កម្រិតហានិភ័យ ឬការបកប្រែលេខកូដស្ថានភាពផ្ទាល់ក្នុងសំណួរ SELECT។",
    ],
    step: [
      "Select dialect, set table, target column, and output alias, write one condition => result per line in rules, set elseValue, and generate.",
      "ជ្រើស dialect កំណត់ table, column និង alias សរសេរមួយបន្ទាត់ក្នុងមួយលក្ខខណ្ឌ condition => result ក្នុង rules កំណត់ elseValue រួចបង្កើត។",
    ],
    useCase: [
      "Classify orders.total_amount into enterprise (>= 1000), standard (>= 100), small (< 100), and unknown tiers as order_tier.",
      "ចាត់ថ្នាក់ orders.total_amount ជាកម្រិត enterprise (>= 1000), standard (>= 100), small (< 100) និង unknown ក្រោមឈ្មោះ order_tier។",
    ],
    bestPractice: [
      "Order overlapping range rules from most specific to broadest (for example >= 1000 before >= 100) because SQL stops at the first matching WHEN.",
      "តម្រៀបច្បាប់ចន្លោះលេខពីតឹងរ៉ឹងទៅទូលាយ (ដូចជា >= 1000 មុន >= 100) ព្រោះ SQL ឈប់ត្រង់ WHEN ដំបូងដែលពិត។",
    ],
    security: [
      "Keep all THEN and ELSE branch outputs compatible in data type and never build WHEN rules dynamically from unsanitized user expressions.",
      "ធានាថាគ្រប់ THEN និង ELSE មានប្រភេទទិន្នន័យឆបគ្នា ហើយកុំបង្កើតច្បាប់ WHEN ដោយផ្ទាល់ពីកន្សោមអ្នកប្រើមិនទាន់ត្រួតពិនិត្យ។",
    ],
    related: "pivot-query-generator",
    errorProblem: [
      "Rows fall into the wrong bucket or NULL values hit the ELSE branch unexpectedly.",
      "ជួរដេកធ្លាក់ចូលក្រុមខុស ឬតម្លៃ NULL ធ្លាក់ទៅផ្នែក ELSE ខុសពីការរំពឹងទុក។",
    ],
    errorCause: [
      "A broader threshold appeared above a narrower one (short-circuiting evaluation), or comparisons against NULL evaluate to UNKNOWN.",
      "លក្ខខណ្ឌទូលាយត្រូវបានដាក់ពីលើលក្ខខណ្ឌតូច ឬការប្រៀបធៀបលេខជាមួយ NULL ផ្ដល់លទ្ធផល UNKNOWN។",
    ],
    errorFix: [
      "Sort numeric rules descending (largest >= threshold first) and handle missing values explicitly via elseValue or an IS NULL branch.",
      "តម្រៀបលក្ខខណ្ឌលេខពីធំទៅតូច (ដាក់ >= ធំបំផុតមុន) ហើយគ្រប់គ្រងតម្លៃទទេដោយ elseValue ឬលក្ខខណ្ឌ IS NULL។",
    ],
    verifyLabel: ["Verify CASE WHEN tier labels against sample rows in SQLite", "ផ្ទៀងផ្ទាត់ស្លាក CASE WHEN លើជួរដេកគំរូក្នុង SQLite"],
    verifyCommand:
      'sqlite3 :memory: "CREATE TABLE orders(total_amount REAL); INSERT INTO orders VALUES(1500),(250),(40),(NULL); $(cat case-when.sql)"',
  },

  "dynamic-search-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរស្វែងរក Dynamic",
    overview: [
      "Generate parameterized optional-filter search queries using ($1, ?, :name, or @name) placeholders and ILIKE/LIKE matching with NULL-skip predicates.",
      "បង្កើតសំណួរស្វែងរកដែលមានតម្រងជាជម្រើសប្រើប៉ារ៉ាម៉ែត្រ ($1, ?, :name ឬ @name) និង ILIKE/LIKE ដោយរំលងតម្រងពេលបញ្ជូន NULL។",
    ],
    purpose: [
      "Provide an injection-safe SQL pattern for multi-field search screens where users may fill any subset of filters without string-concatenated SQL.",
      "ផ្ដល់គំរូ SQL សុវត្ថិភាពសម្រាប់ផ្ទាំងស្វែងរកច្រើនវាល ដែលអ្នកប្រើអាចបំពេញតម្រងណាមួយក៏បានដោយមិនភ្ជាប់ខ្សែអក្សរ SQL ផ្ទាល់។",
    ],
    whenToUse: [
      "Use when wiring REST/GraphQL catalog filters, admin search bars, or driver-specific prepared statements (pg, JDBC, PDO, ADO.NET).",
      "ប្រើពេលភ្ជាប់តម្រងស្វែងរក REST/GraphQL ប្រអប់ស្វែងរកអ្នកគ្រប់គ្រង ឬ prepared statement តាមកម្មវិធីបញ្ជា (pg, JDBC, PDO, ADO.NET)។",
    ],
    step: [
      "Select dialect, specify table, projected columns, filterable searchColumns, and driver paramStyle (dollar, question, named_colon, or at_sign), then generate.",
      "ជ្រើស dialect បញ្ជាក់ table, columns, ជួរឈរស្វែងរក searchColumns និង paramStyle (dollar, question, named_colon ឬ at_sign) រួចបង្កើត។",
    ],
    useCase: [
      "Generate a PostgreSQL $1/$2 ILIKE search query on products.name and products.category ready for node-postgres parameterized execution.",
      "បង្កើតសំណួរស្វែងរក PostgreSQL $1/$2 ILIKE លើ products.name និង products.category រួចរាល់សម្រាប់ប្រើក្នុង node-postgres។",
    ],
    bestPractice: [
      "On multi-million-row tables, add pg_trgm GIN indexes for leading-wildcard %term% patterns or build dynamic WHERE clauses via an allowlist query builder.",
      "លើតារាងរាប់លានជួរ គួរដាក់ pg_trgm GIN index សម្រាប់ %term% ឬបន្ថែមឃ្លា WHERE តាម allowlist ដើម្បីឱ្យ optimizer ប្រើ index ល្អបំផុត។",
    ],
    security: [
      "Always bind search values through the emitted placeholders and escape literal % and _ wildcard characters in user input before wrapping with %...%.",
      "បញ្ជូនតម្លៃស្វែងរកតាមប៉ារ៉ាម៉ែត្រ bind ជានិច្ច ហើយការពារតួអក្សរ % និង _ ក្នុងអត្ថបទអ្នកប្រើមុនរុំដោយ %...%។",
    ],
    related: "pagination-query-generator",
    errorProblem: [
      "Driver rejects placeholder syntax or query plan ignores B-tree indexes.",
      "កម្មវិធីបញ្ជាបដិសេធទម្រង់ប៉ារ៉ាម៉ែត្រ ឬផែនការដំណើរការមិនប្រើ B-tree index។",
    ],
    errorCause: [
      "Placeholder style does not match the client driver (for example ? in node-postgres instead of $1), or leading % wildcards prevent B-tree range seeks.",
      "ទម្រង់ paramStyle មិនត្រូវនឹងកម្មវិធីបញ្ជា (ដូចជាប្រើ ? ក្នុង node-postgres ជំនួស $1) ឬសញ្ញា % ខាងដើមធ្វើឱ្យមិនអាចប្រើ B-tree index។",
    ],
    errorFix: [
      "Pick dollar for PostgreSQL, question for MySQL/JDBC, named_colon for Oracle/PDO, or at_sign for SQL Server, and consider trigram/full-text indexes.",
      "ជ្រើស dollar សម្រាប់ PostgreSQL, question សម្រាប់ MySQL/JDBC, named_colon សម្រាប់ Oracle/PDO ឬ at_sign សម្រាប់ SQL Server និងប្រើ trigram/full-text index។",
    ],
    verifyLabel: [
      "Test parameterized search with PREPARE and EXECUTE in PostgreSQL",
      "សាកល្បងសំណួរស្វែងរកមានប៉ារ៉ាម៉ែត្រដោយ PREPARE និង EXECUTE ក្នុង PostgreSQL",
    ],
    verifyCommand:
      "psql -c \"PREPARE dyn_search(text, text) AS SELECT id, name FROM products WHERE (\\$1 IS NULL OR name ILIKE \\$1) AND (\\$2 IS NULL OR category ILIKE \\$2); EXECUTE dyn_search('%key%', NULL);\"",
  },

  "bulk-insert-generator": {
    nameKh: "កម្មវិធីបង្កើត Bulk INSERT",
    overview: [
      "Convert JSON arrays of row objects into batched multi-row INSERT statements (or Oracle INSERT ALL ... SELECT 1 FROM DUAL) sized by batchSize.",
      "បម្លែងបញ្ជី JSON នៃជួរដេកទៅជាពាក្យបញ្ជា INSERT ច្រើនជួរជាបាច់ (ឬ Oracle INSERT ALL ... SELECT 1 FROM DUAL) កំណត់ទំហំដោយ batchSize។",
    ],
    purpose: [
      "Load dozens or thousands of structured seed or fixture records far faster than row-by-row inserts while keeping statements below packet limits.",
      "ផ្ទុកទិន្នន័យគំរូ ឬទិន្នន័យសាកល្បងរាប់រយរាប់ពាន់ជួរបានលឿនជាងការបញ្ចូលម្ដងមួយជួរ ព្រមទាំងរក្សាទំហំក្រោមដែន packet របស់ម៉ាស៊ីន។",
    ],
    whenToUse: [
      "Use when seeding staging databases from JSON exports, loading lookup tables, or generating batched migration data scripts.",
      "ប្រើពេលបញ្ចូលទិន្នន័យគំរូពី JSON ទៅ staging ផ្ទុកតារាងយោង ឬបង្កើតស្គ្រីបបញ្ចូលទិន្នន័យជាបាច់សម្រាប់ migration។",
    ],
    step: [
      "Select dialect, specify table, paste a JSON array of objects into rowsJson, adjust batchSize (1–1000), and generate bulk-insert.sql.",
      "ជ្រើស dialect បញ្ជាក់ table បិទភ្ជាប់បញ្ជី JSON ក្នុង rowsJson កំណត់ batchSize (1–1000) រួចបង្កើត bulk-insert.sql។",
    ],
    useCase: [
      "Turn a 250-item JSON user fixture into three 100-row PostgreSQL INSERT batches with uniform NULL padding for sparse optional fields.",
      "បម្លែង JSON អ្នកប្រើ 250 ជួរដេកជាបាច់ INSERT 100 ជួរចំនួនបីលើ PostgreSQL ដោយបំពេញ NULL ស្វ័យប្រវត្តិសម្រាប់វាលដែលខ្វះ។",
    ],
    bestPractice: [
      "Keep batchSize between 100 and 500 rows and wrap batches in a single transaction to minimize WAL/redo flushes without hitting max_allowed_packet.",
      "កំណត់ batchSize ចន្លោះ 100 ដល់ 500 ជួរដេក ហើយដាក់ក្នុង transaction តែមួយដើម្បីកាត់បន្ថយការសរសេរ WAL/redo និងមិនលើស max_allowed_packet។",
    ],
    security: [
      "Scrub real customer PII out of JSON exports before turning them into committed seed SQL files, and verify column keys match trusted schema names.",
      "លុបព័ត៌មានផ្ទាល់ខ្លួនអតិថិជនចេញពី JSON មុនបម្លែងជាឯកសារ SQL គំរូ ហើយផ្ទៀងផ្ទាត់ថាឈ្មោះសោ JSON ត្រូវនឹងជួរឈរតារាងពិត។",
    ],
    related: "json-to-sql",
    errorProblem: ["Generator throws INVALID_JSON_ROWS when reading rowsJson.", "កម្មវិធីបង្ហាញកំហុស INVALID_JSON_ROWS ពេលអាន rowsJson។"],
    errorCause: [
      "The rowsJson input is malformed JSON, an empty array [], or contains primitive elements instead of JSON objects.",
      "ទិន្នន័យ rowsJson មិនមែនជា JSON ត្រឹមត្រូវ ជាបញ្ជីទទេ [] ឬមានធាតុមិនមែន object។",
    ],
    errorFix: [
      'Supply a valid non-empty JSON array of objects with double-quoted keys (such as [{"email":"a@example.com","name":"Dara"}]) and rerun.',
      "បញ្ចូលបញ្ជី JSON នៃ object ដែលត្រឹមត្រូវ និងប្រើសញ្ញាសម្រង់ពីរជាន់លើឈ្មោះសោ រួចដំណើរការម្ដងទៀត។",
    ],
    verifyLabel: [
      "Execute batched inserts transactionally in SQLite and verify row count",
      "ដំណើរការ INSERT ជាបាច់ក្នុង transaction SQLite និងរាប់ចំនួនជួរដេក",
    ],
    verifyCommand:
      'sqlite3 :memory: "CREATE TABLE users(email TEXT, name TEXT); BEGIN; $(cat bulk-insert.sql) COMMIT; SELECT COUNT(*) FROM users;"',
  },

  "bulk-update-generator": {
    nameKh: "កម្មវិធីបង្កើត Bulk UPDATE",
    overview: [
      "Generate a single set-based UPDATE ... SET col = CASE key WHEN ... END WHERE key IN (...) statement from a JSON array of keyed row updates.",
      "បង្កើតពាក្យបញ្ជា UPDATE តែមួយដោយប្រើ CASE key WHEN ... END និង WHERE key IN (...) ពីបញ្ជី JSON នៃជួរដេកដែលត្រូវកែប្រែ។",
    ],
    purpose: [
      "Update many distinct rows with different column values in one network round-trip instead of firing hundreds of individual UPDATE queries.",
      "កែប្រែជួរដេកជាច្រើនដែលមានតម្លៃខុសៗគ្នាក្នុងសំណើតែមួយ ជំនួសឱ្យការផ្ញើពាក្យបញ្ជា UPDATE ដាច់ដោយឡែករាប់រយដង។",
    ],
    whenToUse: [
      "Use for batch price adjustments, bulk status corrections, or catalog attribute refreshes keyed by primary ID or SKU.",
      "ប្រើសម្រាប់កែតម្លៃទំនិញជាបាច់ កែស្ថានភាពច្រើនជួរ ឬធ្វើបច្ចុប្បន្នភាពលក្ខណៈកាតាឡុកតាម ID ឬ SKU។",
    ],
    step: [
      "Select dialect, enter table and matching keyColumn, paste keyed objects into rowsJson (with at least one non-key column), and generate bulk-update.sql.",
      "ជ្រើស dialect បញ្ចូល table និង keyColumn បិទភ្ជាប់ object មានសោក្នុង rowsJson (ដោយមានយ៉ាងតិចមួយជួរឈរត្រូវកែ) រួចបង្កើត bulk-update.sql។",
    ],
    useCase: [
      "Apply 50 product price updates from a spreadsheet JSON payload in a single transactional SQL UPDATE keyed on products.id.",
      "អនុវត្តការកែតម្លៃទំនិញ 50 មុខពី JSON ក្នុងពាក្យបញ្ជា UPDATE តែមួយលើតារាង products តាមជួរឈរ id។",
    ],
    bestPractice: [
      "Chunk very large updates (thousands of rows) into batches or stage into a temporary table and JOIN/MERGE to keep SQL statement size manageable.",
      "បំបែកការកែប្រែរាប់ពាន់ជួរដេកជាបាច់តូចៗ ឬផ្ទុកក្នុង temporary table រួចប្រើ JOIN/MERGE ដើម្បីកុំឱ្យពាក្យបញ្ជា SQL ធំជ្រុល។",
    ],
    security: [
      "Verify every object in rowsJson contains the exact keyColumn and always test inside a rolled-back transaction before committing bulk price or balance edits.",
      "ផ្ទៀងផ្ទាត់ថាគ្រប់ធាតុក្នុង rowsJson មាន keyColumn ត្រឹមត្រូវ ហើយសាកល្បងក្នុង transaction មុន COMMIT ការកែតម្លៃ ឬសមតុល្យជាបាច់។",
    ],
    related: "update-query-generator",
    errorProblem: [
      "Generator throws NO_UPDATE_COLUMNS or updates rows to NULL unexpectedly.",
      "កម្មវិធីបង្ហាញកំហុស NO_UPDATE_COLUMNS ឬកែតម្លៃជួរដេកខ្លះទៅជា NULL ខុសពីបំណង។",
    ],
    errorCause: [
      "Either every object in rowsJson contained only keyColumn (nothing to update), or some objects omitted an updated column key.",
      "ធាតុក្នុង rowsJson មានតែ keyColumn គ្មានជួរឈរត្រូវកែ ឬធាតុខ្លះភ្លេចបញ្ចូលជួរឈរដែលមានក្នុងធាតុផ្សេង។",
    ],
    errorFix: [
      "Include at least one non-key column in rowsJson and ensure every row object supplies consistent keys for every column being updated.",
      "បញ្ចូលយ៉ាងតិចមួយជួរឈរក្រៅពីសោក្នុង rowsJson ហើយធានាថាគ្រប់ជួរដេកមានសោជួរឈរដូចគ្នាសម្រាប់តម្លៃដែលត្រូវកែ។",
    ],
    verifyLabel: ["Dry-run bulk UPDATE and inspect changed rows in PostgreSQL", "សាកល្បង Bulk UPDATE និងពិនិត្យជួរដេកដែលបានកែក្នុង PostgreSQL"],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN; \\i bulk-update.sql" -c "ROLLBACK;"',
  },

  "bulk-delete-generator": {
    nameKh: "កម្មវិធីបង្កើត Bulk DELETE",
    overview: [
      "Split large lists of target IDs into safe batchSize chunks of DELETE FROM ... WHERE key IN (...) statements preceded by a verify-first warning and preview COUNT query.",
      "បំបែកបញ្ជី ID គោលដៅច្រើនជាបាច់ DELETE FROM ... WHERE key IN (...) តាម batchSize ដោយភ្ជាប់ការព្រមាន និងសំណួរ COUNT មើលជាមុន។",
    ],
    purpose: [
      "Remove large sets of obsolete records without hitting SQL IN-list limits (such as Oracle's 1,000-item cap) or holding long table locks.",
      "លុបជួរដេកហួសសម័យជាច្រើនដោយមិនបុកដែនកំណត់ IN-list (ដូចជាដែន 1,000 ធាតុរបស់ Oracle) និងកាត់បន្ថយការចាក់សោតារាងយូរ។",
    ],
    whenToUse: [
      "Use for GDPR user erasure batches, purging stale audit logs by ID list, or cleaning up duplicate rows in controlled chunks.",
      "ប្រើសម្រាប់លុបទិន្នន័យតាមសំណើ GDPR សម្អាតកំណត់ហេតុ audit_logs ចាស់តាមបញ្ជី ID ឬលុបជួរស្ទួនជាបាច់គ្រប់គ្រងបាន។",
    ],
    step: [
      "Choose dialect, specify table and indexed keyColumn, paste comma- or line-separated IDs into keys, tune batchSize (1–1000), and generate.",
      "ជ្រើស dialect បញ្ជាក់ table និង keyColumn ដែលមាន index បិទភ្ជាប់បញ្ជី ID ក្នុង keys កំណត់ batchSize (1–1000) រួចបង្កើត។",
    ],
    useCase: [
      "Break 2,400 stale audit_logs IDs into 24 separate 100-key DELETE statements so replication lag stays flat during maintenance.",
      "បំបែក ID របស់ audit_logs ចំនួន 2,400 ទៅជា 24 បាច់ DELETE ម្ដង 100 សោ ដើម្បីកុំឱ្យ replication lag កើនឡើងពេលថែទាំ។",
    ],
    bestPractice: [
      "Pause briefly between batches on busy replicas, confirm keyColumn is indexed, and archive rows to cold storage before hard-deleting.",
      "ផ្អាកបន្តិចរវាងបាច់នីមួយៗលើប្រព័ន្ធមមាញឹក ផ្ទៀងផ្ទាត់ index លើ keyColumn ហើយបម្រុងទុកទិន្នន័យមុនលុបអចិន្ត្រៃយ៍។",
    ],
    security: [
      "Every generated bulk-delete script is destructive; validate the preview SELECT COUNT(*) against your expected ID count before executing any batch.",
      "ស្គ្រីប Bulk DELETE លុបទិន្នន័យដោយផ្ទាល់ ដូច្នេះត្រូវផ្ទៀងផ្ទាត់លទ្ធផល SELECT COUNT(*) ធៀបនឹងចំនួន ID រំពឹងទុកមុនដំណើរការ។",
    ],
    related: "delete-query-generator",
    errorProblem: [
      "Long bulk delete triggers lock wait timeouts or replication lag spikes.",
      "ការលុបជាបាច់ធំបង្កបញ្ហា lock wait timeout ឬ replication lag ឡើងខ្ពស់។",
    ],
    errorCause: [
      "Running all batches inside a single massive transaction or setting batchSize too high holds row locks and bloats undo/WAL logs.",
      "ការដំណើរការគ្រប់បាច់ក្នុង transaction ធំតែមួយ ឬកំណត់ batchSize ខ្ពស់ពេកធ្វើឱ្យជាប់ lock យូរ និងពេញ undo/WAL log។",
    ],
    errorFix: [
      "Lower batchSize (for example 100–250) and commit each chunk independently after verifying the preview SELECT COUNT(*) query.",
      "បន្ថយ batchSize (ដូចជា 100–250) ហើយធ្វើ COMMIT តាមបាច់នីមួយៗក្រោយផ្ទៀងផ្ទាត់សំណួរ SELECT COUNT(*) មើលជាមុន។",
    ],
    verifyLabel: ["Preview and dry-run bulk delete batches in PostgreSQL", "មើលជាមុន និងសាកល្បងបាច់ Bulk DELETE ក្នុង PostgreSQL"],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN; \\i bulk-delete.sql" -c "ROLLBACK;"',
  },

  "transaction-query-generator": {
    nameKh: "កម្មវិធីបង្កើតប្លុក Transaction SQL",
    overview: [
      "Wrap multi-statement SQL workflows in dialect-accurate transaction boundaries, isolation levels, and optional SAVEPOINT partial-rollback anchors.",
      "រុំពាក្យបញ្ជា SQL ច្រើនជំហានក្នុងប្លុក transaction ត្រឹមត្រូវតាម dialect ជាមួយកម្រិត isolationLevel និង SAVEPOINT សម្រាប់ការត្រឡប់ក្រោយផ្នែកខ្លះ។",
    ],
    purpose: [
      "Guarantee atomic all-or-nothing execution across ledger transfers, multi-table writes, and staged migrations using native engine TCL commands.",
      "ធានាការដំណើរការទាំងមូល ឬបោះបង់ទាំងស្រុង (atomic) សម្រាប់ការផ្ទេរប្រាក់ ការសរសេរច្រើនតារាង និង migration តាមពាក្យបញ្ជា TCL ដើមរបស់ម៉ាស៊ីន។",
    ],
    whenToUse: [
      "Use whenever grouping debit/credit updates, coordinated parent-child writes, or partial-recovery savepoints across PostgreSQL, MySQL, SQL Server, Oracle, or SQLite.",
      "ប្រើពេលផ្ដុំការកាត់ និងបូកសមតុល្យ ការសរសេរតារាងមេ-កូនព្រមគ្នា ឬការដាក់ savepoint លើ PostgreSQL, MySQL, SQL Server, Oracle ឬ SQLite។",
    ],
    step: [
      "Choose dialect, pick isolationLevel, enter an optional savepoint name, paste DML into statements, and generate transaction.sql.",
      "ជ្រើស dialect កំណត់ isolationLevel បញ្ចូលឈ្មោះ savepoint (ជាជម្រើស) បិទភ្ជាប់ពាក្យបញ្ជា DML ក្នុង statements រួចបង្កើត transaction.sql។",
    ],
    useCase: [
      "Wrap a two-account balance transfer in SERIALIZABLE isolation with savepoint sp_step1 so a mid-transfer failure rolls back cleanly.",
      "រុំការផ្ទេរសមតុល្យរវាងគណនីពីរក្នុងកម្រិត SERIALIZABLE ជាមួយ savepoint sp_step1 ដើម្បីត្រឡប់ក្រោយស្អាតពេលមានកំហុសពាក់កណ្ដាលទី។",
    ],
    bestPractice: [
      "Keep transactions short with zero external HTTP calls inside them, and order locked rows consistently (such as by ascending id) to prevent deadlocks.",
      "រក្សា transaction ឱ្យខ្លីដោយគ្មានការហៅ HTTP ខាងក្រៅ ហើយកែជួរដេកតាមលំដាប់ ID កើនជានិច្ចដើម្បីការពារ deadlock។",
    ],
    security: [
      "Select REPEATABLE READ or SERIALIZABLE for financial balance mutations to prevent lost updates, race conditions, and double-spend exploits.",
      "ជ្រើស REPEATABLE READ ឬ SERIALIZABLE សម្រាប់ការកែសមតុល្យហិរញ្ញវត្ថុ ដើម្បីការពារបញ្ហា lost update និងការចំណាយស្ទួន (double-spend)។",
    ],
    related: "sql-statement-analyzer",
    errorProblem: [
      "Concurrent transactions abort with a serialization failure or deadlock detected error.",
      "ប្រតិបត្តិការដំណាលគ្នាបរាជ័យដោយកំហុស serialization failure ឬ deadlock។",
    ],
    errorCause: [
      "Higher isolation levels (REPEATABLE READ / SERIALIZABLE) abort conflicting concurrent writes, or two sessions lock the same rows in opposite order.",
      "កម្រិត isolation ខ្ពស់បញ្ឈប់ការសរសេរជាន់គ្នា ឬសម័យប្រជុំពីរចាក់សោជួរដេកដូចគ្នាតាមលំដាប់បញ្ច្រាសគ្នា។",
    ],
    errorFix: [
      "Implement bounded exponential-backoff retry loops for serialization errors (SQLSTATE 40001/40P01) and lock target rows in consistent key order.",
      "បង្កើតការសាកល្បងឡើងវិញមានដែនកំណត់សម្រាប់ SQLSTATE 40001/40P01 ហើយចាក់សោជួរដេកតាមលំដាប់សោដូចគ្នាជានិច្ច។",
    ],
    verifyLabel: [
      "Test transaction syntax and isolation setting in PostgreSQL",
      "សាកល្បងវាក្យសម្ពន្ធ transaction និងកម្រិត isolation ក្នុង PostgreSQL",
    ],
    verifyCommand: "psql -v ON_ERROR_STOP=1 -f transaction.sql",
  },

  "exists-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ EXISTS / NOT EXISTS",
    overview: [
      "Generate correlated semi-join (EXISTS) and NULL-safe anti-join (NOT EXISTS) queries linking parent and child tables cleanly.",
      "បង្កើតសំណួរ correlated semi-join (EXISTS) និង anti-join ដែលការពារ NULL (NOT EXISTS) ដើម្បីផ្គូផ្គងតារាងមេ និងតារាងកូន។",
    ],
    purpose: [
      "Check related-row presence or absence without row duplication from one-to-many joins and without the NULL-returning-zero-rows bug of NOT IN.",
      "ពិនិត្យវត្តមាន ឬអវត្តមានជួរដេកពាក់ព័ន្ធដោយមិនបង្កជួរស្ទួនដូច JOIN និងជៀសវាងកំហុស NULL របស់ NOT IN។",
    ],
    whenToUse: [
      "Use to find customers who have placed at least one order (EXISTS) or orphaned accounts with zero orders (NOT EXISTS).",
      "ប្រើដើម្បីរកអតិថិជនដែលធ្លាប់បញ្ជាទិញយ៉ាងតិចម្ដង (EXISTS) ឬគណនីដែលមិនទាន់មានការបញ្ជាទិញ (NOT EXISTS)។",
    ],
    step: [
      "Pick dialect, enter parentTable, childTable, parentKey, and childKey, toggle notExists for anti-join logic, and generate exists.sql.",
      "ជ្រើស dialect បញ្ចូល parentTable, childTable, parentKey និង childKey បើក notExists សម្រាប់ anti-join រួចបង្កើត exists.sql។",
    ],
    useCase: [
      "Identify inactive customers with no rows in orders using NOT EXISTS even when orders.customer_id permits NULL values.",
      "រកអតិថិជនមិនសកម្មដែលគ្មានទិន្នន័យក្នុង orders ដោយប្រើ NOT EXISTS ទោះបី orders.customer_id អាចមានតម្លៃ NULL ក៏ដោយ។",
    ],
    bestPractice: [
      "Create an index on childTable(childKey) so the optimizer executes fast hash semi-joins or short-circuiting index probes on the first match.",
      "បង្កើត index លើ childTable(childKey) ដើម្បីឱ្យ optimizer ប្រើ hash semi-join ឬឈប់ស្វែងរកភ្លាមៗនៅពេលរកឃើញជួរដេកត្រូវគ្នាដំបូង។",
    ],
    security: [
      "Replace p.* with explicit column names in production endpoints so parent table schema changes never expose sensitive attributes.",
      "ជំនួស p.* ដោយឈ្មោះជួរឈរជាក់លាក់ក្នុង API ផលិតកម្ម ដើម្បីកុំឱ្យការបន្ថែមជួរឈរសម្ងាត់ក្នុងតារាងមេធ្លាយចេញក្រៅ។",
    ],
    related: "subquery-generator",
    errorProblem: ["Correlated EXISTS runs slowly on large child tables.", "សំណួរ correlated EXISTS ដំណើរការយឺតលើតារាងកូនដែលមានទិន្នន័យច្រើន។"],
    errorCause: [
      "Missing an index on childKey forces a full scan of childTable or an expensive hash build across every row.",
      "ការខ្វះ index លើ childKey បង្ខំឱ្យម៉ាស៊ីនស្កេនតារាង childTable ទាំងមូល ឬបង្កើត hash ធំលើគ្រប់ជួរដេក។",
    ],
    errorFix: [
      "Add an index on childTable(childKey) and verify that EXPLAIN shows a Hash Semi/Anti Join or Index Only Scan.",
      "បង្កើត index លើ childTable(childKey) ហើយផ្ទៀងផ្ទាត់ក្នុង EXPLAIN ថាវាប្រើ Hash Semi/Anti Join ឬ Index Only Scan។",
    ],
    verifyLabel: ["Confirm semi-join or anti-join execution plan in PostgreSQL", "ផ្ទៀងផ្ទាត់ផែនការ semi-join ឬ anti-join ក្នុង PostgreSQL"],
    verifyCommand: 'psql -c "EXPLAIN (ANALYZE, BUFFERS) $(cat exists.sql)"',
  },

  "pivot-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ Pivot",
    overview: [
      "Transform tall key-value rows into wide cross-tab columns using native PIVOT on SQL Server/Oracle, SUM(...) FILTER on PostgreSQL/SQLite, and SUM(CASE WHEN) on MySQL/MariaDB.",
      "បម្លែងជួរដេកវែងទៅជាជួរឈរឆ្លាស់តារាង ដោយប្រើ PIVOT ដើមលើ SQL Server/Oracle, SUM(...) FILTER លើ PostgreSQL/SQLite និង SUM(CASE WHEN) លើ MySQL/MariaDB។",
    ],
    purpose: [
      "Build quarterly, monthly, or category matrix reports cleanly across every RDBMS without remembering vendor pivot idioms.",
      "បង្កើតរបាយការណ៍តារាងឆ្លាស់ប្រចាំត្រីមាស ប្រចាំខែ ឬតាមប្រភេទលើគ្រប់ RDBMS ដោយមិនបាច់ចាំទម្រង់ pivot ខុសៗគ្នាតាមម៉ាស៊ីន។",
    ],
    whenToUse: [
      "Use when turning normalized metrics (region, quarter, revenue) into spreadsheet-ready wide tables (region, Q1, Q2, Q3, Q4).",
      "ប្រើពេលបម្លែងតារាងស្ថិតិវែង (region, quarter, revenue) ទៅជាតារាងទូលាយសម្រាប់របាយការណ៍ (region, Q1, Q2, Q3, Q4)។",
    ],
    step: [
      "Select dialect, fill table, rowColumn, pivotColumn, valueColumn, and comma-separated pivotValues (such as Q1, Q2, Q3, Q4), then generate pivot.sql.",
      "ជ្រើស dialect បំពេញ table, rowColumn, pivotColumn, valueColumn និងបញ្ជី pivotValues (ដូចជា Q1, Q2, Q3, Q4) រួចបង្កើត pivot.sql។",
    ],
    useCase: [
      "Pivot sales revenue by region across Q1 through Q4 using PostgreSQL SUM(revenue) FILTER (WHERE quarter = 'Q1') clauses.",
      "បម្លែងចំណូល sales តាម region សម្រាប់ Q1 ដល់ Q4 ដោយប្រើ SUM(revenue) FILTER (WHERE quarter = 'Q1') ក្នុង PostgreSQL។",
    ],
    bestPractice: [
      "Wrap PostgreSQL/SQLite FILTER sums in COALESCE(..., 0) when dashboards expect zeros instead of NULL for empty quarter buckets.",
      "រុំ SUM(...) FILTER របស់ PostgreSQL/SQLite ក្នុង COALESCE(..., 0) ប្រសិនបើ dashboard ត្រូវការលេខ 0 ជំនួស NULL។",
    ],
    security: [
      "Validate pivotValues against a fixed server-side allowlist whenever generating dynamic pivot columns because SQL identifiers cannot be bound as parameters.",
      "ផ្ទៀងផ្ទាត់ pivotValues ជាមួយ allowlist ថេរលើម៉ាស៊ីនមេពេលបង្កើតជួរឈរ pivot ព្រោះឈ្មោះជួរឈរមិនអាចប្រើប៉ារ៉ាម៉ែត្រ bind បានទេ។",
    ],
    related: "unpivot-query-generator",
    errorProblem: ["Expected category column is missing from the pivoted cross-tab output.", "ជួរឈរប្រភេទខ្លះបាត់មិនបង្ហាញក្នុងតារាងលទ្ធផល pivot។"],
    errorCause: [
      "Static SQL requires every output column to be known at compile time, so values omitted from pivotValues (or differing in case/whitespace) do not produce columns.",
      "SQL ឋិតិវន្តតម្រូវឱ្យដឹងឈ្មោះជួរឈរទាំងអស់មុនដំណើរការ ដូច្នេះតម្លៃដែលមិនបានដាក់ក្នុង pivotValues ឬខុសអក្សរធំតូចនឹងមិនបង្ហាញឡើយ។",
    ],
    errorFix: [
      "Query SELECT DISTINCT pivotColumn first, add all desired values verbatim into pivotValues, and regenerate.",
      "ដំណើរការ SELECT DISTINCT pivotColumn ជាមុន បញ្ចូលតម្លៃទាំងអស់ឱ្យត្រូវអក្សរក្នុង pivotValues រួចបង្កើតម្ដងទៀត។",
    ],
    verifyLabel: ["Verify pivoted quarterly revenue matrix in SQLite", "ផ្ទៀងផ្ទាត់តារាងចំណូលឆ្លាស់ត្រីមាសក្នុង SQLite"],
    verifyCommand:
      "sqlite3 :memory: \"CREATE TABLE sales(region TEXT, quarter TEXT, revenue REAL); INSERT INTO sales VALUES('APAC','Q1',120),('APAC','Q2',180); $(cat pivot.sql)\"",
  },

  "unpivot-query-generator": {
    nameKh: "កម្មវិធីបង្កើតសំណួរ Unpivot",
    overview: [
      "Normalize wide multi-column tables into long key-value rows using UNPIVOT on SQL Server/Oracle, CROSS JOIN LATERAL (VALUES ...) on PostgreSQL, and UNION ALL on MySQL/MariaDB/SQLite.",
      "បម្លែងតារាងជួរឈរទូលាយទៅជាជួរដេក key-value វែង ដោយប្រើ UNPIVOT លើ SQL Server/Oracle, CROSS JOIN LATERAL (VALUES ...) លើ PostgreSQL និង UNION ALL លើ MySQL/MariaDB/SQLite។",
    ],
    purpose: [
      "Reshape spreadsheet-style wide tables (q1, q2, q3, q4) into normalized relational rows ready for indexing, grouping, and BI charting.",
      "រៀបចំតារាងទូលាយបែបសៀវភៅបញ្ជី (q1, q2, q3, q4) ទៅជាជួរដេកទំនាក់ទំនងស្តង់ដារ ងាយស្រួលដាក់ index ដាក់ក្រុម និងគូរក្រាហ្វ BI។",
    ],
    whenToUse: [
      "Use when ingesting wide CSV/Excel imports into normalized warehouse fact tables or converting legacy period columns into time-series rows.",
      "ប្រើពេលនាំចូលឯកសារ CSV/Excel ជួរឈរទូលាយទៅក្នុងតារាងឃ្លាំងទិន្នន័យស្តង់ដារ ឬបម្លែងជួរឈរតាមរយៈពេលទៅជាជួរដេក time-series។",
    ],
    step: [
      "Choose dialect, specify table, idColumn, comma-separated wide columns (q1, q2, q3, q4), plus keyAlias and valueAlias, then generate unpivot.sql.",
      "ជ្រើស dialect បញ្ជាក់ table, idColumn, បញ្ជីជួរឈរ columns (q1, q2, q3, q4) រួមជាមួយ keyAlias និង valueAlias រួចបង្កើត unpivot.sql។",
    ],
    useCase: [
      "Unpivot quarterly_sales columns q1 through q4 in PostgreSQL using a single table scan via CROSS JOIN LATERAL (VALUES ...).",
      "បម្លែងជួរឈរ q1 ដល់ q4 នៃ quarterly_sales ក្នុង PostgreSQL ដោយស្កេនតារាងតែម្ដងតាម CROSS JOIN LATERAL (VALUES ...)។",
    ],
    bestPractice: [
      "Add WHERE valueAlias IS NOT NULL when sparse wide tables contain many empty cells so downstream fact tables stay compact.",
      "បន្ថែម WHERE valueAlias IS NOT NULL ពេលតារាងទូលាយមានប្រអប់ទទេច្រើន ដើម្បីឱ្យតារាងទិន្នន័យលទ្ធផលមិនផ្ទុកជួរ NULL ឥតប្រយោជន៍។",
    ],
    security: [
      "Ensure all unpivoted columns share a compatible numeric or text type and exclude sensitive columns from the columns list before publishing views.",
      "ធានាថាគ្រប់ជួរឈរដែលត្រូវ unpivot មានប្រភេទទិន្នន័យឆបគ្នា ហើយកុំដាក់ជួរឈរសម្ងាត់ក្នុងបញ្ជី columns មុនបង្កើត view សាធារណៈ។",
    ],
    related: "pivot-query-generator",
    errorProblem: [
      "PostgreSQL LATERAL VALUES or UNION ALL fails with a data type mismatch error.",
      "PostgreSQL LATERAL VALUES ឬ UNION ALL បរាជ័យដោយកំហុសប្រភេទទិន្នន័យមិនឆបគ្នា។",
    ],
    errorCause: [
      "One of the columns listed in columns has a different data type (for example VARCHAR mixed with NUMERIC) than the other unpivoted columns.",
      "ជួរឈរណាមួយក្នុង columns មានប្រភេទទិន្នន័យខុសពីជួរឈរផ្សេងទៀត (ដូចជា VARCHAR លាយជាមួយ NUMERIC)។",
    ],
    errorFix: [
      "Cast every unpivoted column to a common type (such as CAST(q1 AS NUMERIC)) or remove mismatched non-metric columns from columns.",
      "ប្រើ CAST បម្លែងគ្រប់ជួរឈរទៅប្រភេទដូចគ្នា (ដូចជា CAST(q1 AS NUMERIC)) ឬដកជួរឈរខុសប្រភេទចេញពី columns។",
    ],
    verifyLabel: ["Verify single-scan LATERAL unpivot output in PostgreSQL", "ផ្ទៀងផ្ទាត់លទ្ធផល LATERAL unpivot ស្កេនតែម្ដងក្នុង PostgreSQL"],
    verifyCommand: 'psql -c "EXPLAIN (COSTS OFF) $(cat unpivot.sql)"',
  },
};
