/* Learning & References: twenty short bilingual references. Each tool prints its reference as Markdown, JSON or plain text, in English or Khmer. */
import { startRun, sel, text, type DgOption } from "../core/spec";
import type { Body } from "./build";

type Entry = [en: string, enText: string, kh: string, khText: string];
interface Ref {
  en: string;
  kh: string;
  related: string[];
  entries: Entry[];
  refs: string[];
}

const R: Record<string, Ref> = {
  "synthetic-data-reference": {
    en: "Synthetic data",
    kh: "ទិន្នន័យសំយោគ",
    related: ["synthetic-data-privacy-reference", "test-data-generation-reference", "mock-data-reference"],
    refs: ["faker", "nist"],
    entries: [
      [
        "What it is",
        "Synthetic data is invented data that looks like real data but describes no real person, account or event.",
        "អ្វីជាទិន្នន័យសំយោគ",
        "ទិន្នន័យសំយោគជាទិន្នន័យប្រឌិតដែលមើលទៅដូចទិន្នន័យពិត ប៉ុន្តែមិនពណ៌នាអំពីមនុស្ស គណនី ឬព្រឹត្តិការណ៍ពិតណាមួយទេ។",
      ],
      [
        "Why use it",
        "It can support tests, demos and training. Assess disclosure risk before sharing data derived from real records.",
        "ហេតុអ្វីត្រូវប្រើ",
        "វាអាចប្រើសម្រាប់ការសាកល្បង ការបង្ហាញ និងការបណ្ដុះបណ្ដាល។ វាយតម្លៃហានិភ័យនៃការលេចធ្លាយ មុនចែករំលែកទិន្នន័យដែលបានមកពីកំណត់ត្រាពិត។",
      ],
      [
        "Kinds",
        "Fully synthetic (invented), partially synthetic (some columns replaced) and rule-based or model-based generators.",
        "ប្រភេទ",
        "សំយោគទាំងស្រុង (ប្រឌិត) សំយោគមួយផ្នែក (ជំនួសខ្លះ) និងឧបករណ៍បង្កើតតាមច្បាប់ ឬម៉ូដែល។",
      ],
      [
        "Quality checks",
        "Check formats, ranges, relationships between tables and the distribution of values, not only that rows exist.",
        "ការត្រួតពិនិត្យគុណភាព",
        "ត្រួតពិនិត្យទម្រង់ ចន្លោះ ទំនាក់ទំនងរវាងតារាង និងការចែកចាយតម្លៃ មិនមែនគ្រាន់តែថាមានជួរទេ។",
      ],
    ],
  },
  "random-data-generation-reference": {
    en: "Random data generation",
    kh: "ការបង្កើតទិន្នន័យចៃដន្យ",
    related: ["seed-based-random-generation-reference", "statistical-distribution-reference", "random-data-generator"],
    refs: ["random"],
    entries: [
      [
        "Pseudo-random",
        "Computers produce pseudo-random numbers from a formula and a starting seed; the same seed gives the same sequence.",
        "ចៃដន្យក្លែង",
        "កុំព្យូទ័របង្កើតលេខចៃដន្យក្លែងពីរូបមន្ត និងគ្រាប់ពូជចាប់ផ្តើម។ គ្រាប់ពូជដូចគ្នាផ្តល់លំដាប់ដូចគ្នា។",
      ],
      [
        "Not for secrets",
        "Test generators are not secure random sources. Use a cryptographic generator for passwords, keys and tokens.",
        "មិនមែនសម្រាប់អាថ៌កំបាំង",
        "ឧបករណ៍បង្កើតសម្រាប់តេស្តមិនមែនជាប្រភពចៃដន្យសុវត្ថិភាពទេ។ ប្រើឧបករណ៍គ្រីបតូសម្រាប់ពាក្យសម្ងាត់ កូនសោ និងថូខឹន។",
      ],
      [
        "Uniform vs shaped",
        "Uniform values are equally likely. Real data is usually skewed, so use weights or distributions when it matters.",
        "ស្មើ ឬមានទម្រង់",
        "តម្លៃស្មើមានឱកាសដូចគ្នា។ ទិន្នន័យពិតតែងតែលំអៀង ដូច្នេះប្រើទម្ងន់ ឬការចែកចាយពេលចាំបាច់។",
      ],
      [
        "Uniqueness",
        "Random values can collide. Ask for unique values or check afterwards when a column must be unique.",
        "ភាពមិនស្ទួន",
        "តម្លៃចៃដន្យអាចជាន់គ្នា។ ស្នើតម្លៃមិនស្ទួន ឬពិនិត្យក្រោយ នៅពេលជួរឈរត្រូវតែមិនស្ទួន។",
      ],
    ],
  },
  "seed-based-random-generation-reference": {
    en: "Seed-based random generation",
    kh: "ការបង្កើតចៃដន្យតាមគ្រាប់ពូជ",
    related: ["random-data-generation-reference", "reproducible-dataset-generator", "regression-test-data-generator"],
    refs: ["random"],
    entries: [
      [
        "What a seed does",
        "The seed fixes the starting state, so a run can be repeated exactly by anyone with the same options.",
        "តួនាទីគ្រាប់ពូជ",
        "គ្រាប់ពូជកំណត់ស្ថានភាពចាប់ផ្តើម ដូច្នេះអាចធ្វើម្តងទៀតបានដូចគ្នា ដោយអ្នកដែលមានជម្រើសដូចគ្នា។",
      ],
      [
        "Pin the seed",
        "Store the seed with the test or the bug report. Change it on purpose to explore new cases.",
        "ចាក់សោគ្រាប់ពូជ",
        "រក្សាទុកគ្រាប់ពូជជាមួយតេស្ត ឬរបាយការណ៍កំហុស។ ប្តូរវាដោយចេតនាដើម្បីស្វែងរកករណីថ្មី។",
      ],
      [
        "Independent streams",
        "Each row here has its own stream, so asking for more rows leaves the earlier ones unchanged, and a field added at the end leaves the other columns as they were.",
        "ស្ទ្រីមឯករាជ្យ",
        "ជួរនីមួយៗមានស្ទ្រីមផ្ទាល់ខ្លួន ដូច្នេះការស្នើជួរបន្ថែមមិនប្តូរជួរមុនៗទេ ហើយវាលដែលបន្ថែមនៅខាងចុងមិនប្តូរជួរឈរផ្សេងទេ។",
      ],
      [
        "Limits",
        "Output can differ if the tool version or the options change, even with the same seed.",
        "ដែនកំណត់",
        "លទ្ធផលអាចខុស ប្រសិនបើកំណែឧបករណ៍ ឬជម្រើសប្រែប្រួល ទោះគ្រាប់ពូជដូចគ្នា។",
      ],
    ],
  },
  "faker-library-reference": {
    en: "Faker libraries",
    kh: "បណ្ណាល័យ Faker",
    related: ["datafaker-library-reference", "javascript-faker-code-generator", "python-faker-code-generator"],
    refs: ["faker"],
    entries: [
      [
        "Purpose",
        "Faker libraries create realistic names, addresses, text and numbers for tests and demos.",
        "គោលបំណង",
        "បណ្ណាល័យ Faker បង្កើតឈ្មោះ អាសយដ្ឋាន អត្ថបទ និងលេខជាក់ស្តែងសម្រាប់តេស្ត និងការបង្ហាញ។",
      ],
      [
        "Ports",
        "Ports exist for JavaScript, Python, PHP, Ruby, Go and more, with similar method names.",
        "កំណែ",
        "មានកំណែសម្រាប់ JavaScript, Python, PHP, Ruby, Go និងច្រើនទៀត ដោយមានឈ្មោះមេតូដស្រដៀងគ្នា។",
      ],
      [
        "Seeding",
        "Call the seed method once at the start (faker.seed in JS, Faker.seed in Python) to get repeatable output.",
        "ការដាក់គ្រាប់ពូជ",
        "ហៅមេតូដ seed មួយដងនៅដើម (faker.seed ក្នុង JS, Faker.seed ក្នុង Python) ដើម្បីបានលទ្ធផលដដែលៗ។",
      ],
      [
        "Locales",
        "Pick a locale for names and addresses. Khmer coverage is limited, so check the output.",
        "ទីតាំង",
        "ជ្រើសរើសទីតាំងសម្រាប់ឈ្មោះ និងអាសយដ្ឋាន។ ការគាំទ្រខ្មែរមានកំណត់ ដូច្នេះពិនិត្យលទ្ធផល។",
      ],
    ],
  },
  "datafaker-library-reference": {
    en: "Datafaker library",
    kh: "បណ្ណាល័យ Datafaker",
    related: ["faker-library-reference", "datafaker-code-generator", "java-faker-code-generator"],
    refs: ["datafaker"],
    entries: [
      [
        "What it is",
        "Datafaker is the maintained successor of JavaFaker for the JVM, with many providers.",
        "អ្វីជា Datafaker",
        "Datafaker គឺជាកំណែបន្តដែលនៅបន្តថែទាំនៃ JavaFaker សម្រាប់ JVM ជាមួយអ្នកផ្តល់ច្រើន។",
      ],
      [
        "Usage",
        "Create new Faker(new Random(seed)) and call providers such as faker.name().fullName().",
        "ការប្រើប្រាស់",
        "បង្កើត new Faker(new Random(seed)) ហើយហៅអ្នកផ្តល់ដូចជា faker.name().fullName()។",
      ],
      [
        "Schemas",
        "Datafaker can generate whole CSV or JSON documents from a schema, which suits large fixtures.",
        "ស្គីម៉ា",
        "Datafaker អាចបង្កើតឯកសារ CSV ឬ JSON ទាំងមូលពីស្គីម៉ា ដែលសមសម្រាប់ទិន្នន័យតេស្តធំៗ។",
      ],
      [
        "Migrating",
        "Most JavaFaker calls keep their names, so migration is often a package rename.",
        "ការផ្លាស់ប្តូរ",
        "ការហៅ JavaFaker ភាគច្រើនរក្សាឈ្មោះដដែល ដូច្នេះការផ្លាស់ប្តូរជាញឹកញាប់គ្រាន់តែប្តូរឈ្មោះកញ្ចប់។",
      ],
    ],
  },
  "test-data-generation-reference": {
    en: "Test data generation",
    kh: "ការបង្កើតទិន្នន័យតេស្ត",
    related: ["mock-data-reference", "boundary-value-testing-reference", "data-generation-best-practices"],
    refs: ["faker"],
    entries: [
      [
        "Good test data",
        "It is valid when it should be, invalid on purpose when testing errors, and small enough to read.",
        "ទិន្នន័យតេស្តល្អ",
        "វាត្រឹមត្រូវពេលត្រូវត្រឹមត្រូវ មិនត្រឹមត្រូវដោយចេតនាពេលសាកល្បងកំហុស និងតូចល្មមអាចអានបាន។",
      ],
      [
        "Cover the edges",
        "Include empty, minimum, maximum, Unicode and duplicate values, not just typical rows.",
        "គ្របដណ្តប់គែម",
        "រួមបញ្ចូលតម្លៃទទេ អប្បបរមា អតិបរមា យូនីកូដ និងស្ទួន មិនមែនតែជួរធម្មតាទេ។",
      ],
      [
        "Keep it repeatable",
        "Pin seeds so a failing test can be reproduced.",
        "ធ្វើឱ្យអាចធ្វើម្តងទៀត",
        "ចាក់សោគ្រាប់ពូជដើម្បីឱ្យតេស្តដែលបរាជ័យអាចបង្កើតឡើងវិញបាន។",
      ],
      [
        "Never real data",
        "Do not copy production records into tests. Generate or anonymize them.",
        "កុំប្រើទិន្នន័យពិត",
        "កុំចម្លងកំណត់ត្រាផលិតកម្មទៅក្នុងតេស្ត។ បង្កើត ឬធ្វើអនាមិកវា។",
      ],
    ],
  },
  "mock-data-reference": {
    en: "Mock data",
    kh: "ទិន្នន័យក្លែង",
    related: ["test-data-generation-reference", "rest-api-mock-data-generator", "synthetic-data-reference"],
    refs: ["http"],
    entries: [
      [
        "Mock vs fake vs stub",
        "A stub returns fixed answers, a mock also checks how it was called, and fake data is just realistic content.",
        "ការប្រៀបធៀប Mock, Fake និង Stub",
        "Stub ត្រឡប់ចម្លើយថេរ Mock ពិនិត្យថាត្រូវបានហៅយ៉ាងណាផងដែរ ហើយទិន្នន័យ fake គ្រាន់តែជាខ្លឹមសារជាក់ស្តែង។",
      ],
      [
        "Mock APIs",
        "A mock API lets the front end work before the back end exists. Match the real response shape.",
        "API ក្លែង",
        "API ក្លែងអនុញ្ញាតឱ្យផ្នែកខាងមុខដំណើរការមុនផ្នែកខាងក្រោយមាន។ ត្រូវតែផ្គូផ្គងរូបរាងការឆ្លើយតបពិត។",
      ],
      [
        "Drift",
        "Mocks go stale when the real API changes. Keep a contract test or a schema as the source of truth.",
        "ភាពលែងទាន់សម័យ",
        "ទិន្នន័យក្លែងលែងទាន់សម័យនៅពេល API ពិតផ្លាស់ប្តូរ។ រក្សាតេស្តកិច្ចសន្យា ឬស្គីម៉ាជាប្រភពការពិត។",
      ],
      [
        "Errors too",
        "Mock failures such as 404, 500 and timeouts, not only success.",
        "កំហុសផងដែរ",
        "ក្លែងការបរាជ័យដូចជា 404 500 និងអស់ពេល មិនមែនតែជោគជ័យទេ។",
      ],
    ],
  },
  "database-seeding-reference": {
    en: "Database seeding",
    kh: "ការបញ្ចូលទិន្នន័យក្នុងមូលដ្ឋានទិន្នន័យ",
    related: ["database-fixture-reference", "flyway-seed-migration-generator", "database-seeder-generator"],
    refs: ["flyway"],
    entries: [
      [
        "What seeding is",
        "Seeding loads starting data such as roles, lookups or demo rows into a database.",
        "អ្វីជាការបញ្ចូល",
        "ការបញ្ចូលផ្ទុកទិន្នន័យចាប់ផ្តើមដូចជាតួនាទី តារាងរក ឬជួរបង្ហាញ ទៅក្នុងមូលដ្ឋានទិន្នន័យ។",
      ],
      [
        "Two kinds",
        "Reference data belongs in every environment. Demo data belongs only in dev and test.",
        "ពីរប្រភេទ",
        "ទិន្នន័យយោងស្ថិតក្នុងគ្រប់បរិស្ថាន។ ទិន្នន័យបង្ហាញស្ថិតតែក្នុង dev និង test។",
      ],
      [
        "Make it idempotent",
        "Running the seed twice should not duplicate rows. Use upserts or existence checks.",
        "ធ្វើឱ្យ idempotent",
        "ការដំណើរការគ្រាប់ពូជពីរដងមិនគួរស្ទួនជួរទេ។ ប្រើ upsert ឬការពិនិត្យថាមាន។",
      ],
      ["Order matters", "Insert parents before children so foreign keys are satisfied.", "លំដាប់សំខាន់", "បញ្ចូលមេមុនកូន ដើម្បីបំពេញកូនសោបរទេស។"],
    ],
  },
  "database-fixture-reference": {
    en: "Database fixtures",
    kh: "Fixture មូលដ្ឋានទិន្នន័យ",
    related: ["database-seeding-reference", "sql-test-fixture-generator", "django-fixture-generator"],
    refs: ["flyway"],
    entries: [
      [
        "Fixture",
        "A fixture is a known set of rows a test loads before it runs, then removes after.",
        "Fixture",
        "Fixture គឺជាសំណុំជួរដែលស្គាល់ ដែលតេស្តផ្ទុកមុនដំណើរការ ហើយលុបក្រោយ។",
      ],
      [
        "Isolation",
        "Give each test its own data or wrap it in a transaction that rolls back.",
        "ភាពឯកោ",
        "ផ្តល់ទិន្នន័យផ្ទាល់ខ្លួនដល់តេស្តនីមួយៗ ឬរុំវាក្នុងប្រតិបត្តិការដែលបកក្រោយ។",
      ],
      [
        "Small and named",
        "Prefer a few named fixtures over one huge dump nobody understands.",
        "តូច និងមានឈ្មោះ",
        "ចូលចិត្ត fixture តិចតួចដែលមានឈ្មោះ ជាងការ dump ធំមួយដែលគ្មានអ្នកយល់។",
      ],
      [
        "Frameworks",
        "Django loaddata, Rails fixtures and Spring @Sql all load fixtures in their own way.",
        "ក្របខ័ណ្ឌ",
        "loaddata របស់ Django, fixtures របស់ Rails និង @Sql របស់ Spring សុទ្ធតែផ្ទុក fixture តាមរបៀបរបស់ខ្លួន។",
      ],
    ],
  },
  "json-schema-data-generation-reference": {
    en: "JSON Schema data generation",
    kh: "ការបង្កើតទិន្នន័យពី JSON Schema",
    related: ["json-schema-data-generator", "openapi-schema-data-generator", "custom-data-schema-builder"],
    refs: ["jsonschema"],
    entries: [
      [
        "Idea",
        "A JSON Schema describes valid data, so a generator can produce examples that satisfy it.",
        "គំនិត",
        "JSON Schema ពណ៌នាទិន្នន័យត្រឹមត្រូវ ដូច្នេះឧបករណ៍បង្កើតអាចផលិតឧទាហរណ៍ដែលបំពេញវា។",
      ],
      [
        "Keywords that help",
        "type, enum, minimum, maximum, minLength, pattern and format steer the values.",
        "ពាក្យគន្លឹះដែលជួយ",
        "type, enum, minimum, maximum, minLength, pattern និង format ដឹកនាំតម្លៃ។",
      ],
      [
        "Required",
        "Only required properties are guaranteed. Optional ones may be skipped.",
        "ត្រូវការ",
        "មានតែលក្ខណៈ required ទេដែលធានា។ លក្ខណៈស្រេចចិត្តអាចត្រូវរំលង។",
      ],
      [
        "Limits",
        "Complex keywords such as allOf, not and if/then can be only partly supported.",
        "ដែនកំណត់",
        "ពាក្យគន្លឹះស្មុគស្មាញដូចជា allOf, not និង if/then អាចត្រូវបានគាំទ្រតែមួយផ្នែក។",
      ],
    ],
  },
  "regular-expression-data-generation-reference": {
    en: "Regular expression data generation",
    kh: "ការបង្កើតទិន្នន័យពី Regular Expression",
    related: ["regex-based-data-generator", "pattern-based-data-generator", "custom-data-type-generator"],
    refs: ["regex"],
    entries: [
      [
        "Idea",
        "A generator walks a pattern and picks a matching character at each step.",
        "គំនិត",
        "ឧបករណ៍បង្កើតដើរតាមលំនាំ ហើយជ្រើសតួអក្សរដែលត្រូវគ្នាក្នុងជំហាននីមួយៗ។",
      ],
      [
        "Quantifiers",
        "Use bounded quantifiers such as {3,8}. Open ones like * and + need a sensible cap.",
        "ចំនួន",
        "ប្រើចំនួនមានព្រំដែនដូចជា {3,8}។ ចំនួនបើកដូចជា * និង + ត្រូវការកំណត់សមហេតុផល។",
      ],
      [
        "Classes",
        "\\d, \\w and [A-Z] are easy. Look-arounds and back-references are not supported.",
        "ថ្នាក់",
        "\\d \\w និង [A-Z] ងាយស្រួល។ Look-around និង back-reference មិនត្រូវបានគាំទ្រទេ។",
      ],
      [
        "Validate",
        "Always test generated values against the pattern to catch mistakes.",
        "ផ្ទៀងផ្ទាត់",
        "តែងតែសាកល្បងតម្លៃដែលបានបង្កើតជាមួយលំនាំ ដើម្បីចាប់កំហុស។",
      ],
    ],
  },
  "statistical-distribution-reference": {
    en: "Statistical distributions",
    kh: "ការចែកចាយស្ថិតិ",
    related: ["normal-distribution-generator", "poisson-distribution-generator", "random-data-generation-reference"],
    refs: ["distributions"],
    entries: [
      [
        "Normal",
        "A bell curve defined by a mean and a standard deviation. Heights and measurement errors look like this.",
        "ធម្មតា",
        "ខ្សែកោងកណ្តឹងកំណត់ដោយមធ្យម និងគម្លាតស្តង់ដារ។ កម្ពស់ និងកំហុសវាស់មើលទៅដូចនេះ។",
      ],
      [
        "Poisson and exponential",
        "Poisson counts events per interval. Exponential models the waiting time between them.",
        "ប៉ូអាសុង និងអិចស្ប៉ូណង់ស្យែល",
        "ប៉ូអាសុងរាប់ព្រឹត្តិការណ៍ក្នុងមួយចន្លោះ។ អិចស្ប៉ូណង់ស្យែលធ្វើគំរូពេលរង់ចាំរវាងពួកវា។",
      ],
      ["Log-normal", "Positive, right-skewed values such as incomes and file sizes.", "ឡូក-ណមល់", "តម្លៃវិជ្ជមានលំអៀងស្តាំដូចជាប្រាក់ចំណូល និងទំហំឯកសារ។"],
      [
        "Binomial and Bernoulli",
        "Bernoulli is one yes/no trial. Binomial counts yeses in n trials.",
        "ទ្វេធា និងប៊ែរនូលី",
        "ប៊ែរនូលីគឺជាការសាកល្បងបាទ/ចាស មួយ។ ទ្វេធារាប់ចំនួនបាទ/ចាសក្នុង n ការសាកល្បង។",
      ],
    ],
  },
  "time-series-data-generation-reference": {
    en: "Time series data generation",
    kh: "ការបង្កើតទិន្នន័យស៊េរីពេលវេលា",
    related: ["time-series-data-generator", "seasonal-data-generator", "trend-data-generator"],
    refs: ["distributions", "iso8601"],
    entries: [
      [
        "Components",
        "A series is trend plus seasonality plus noise. Generate each part and add them.",
        "សមាសភាគ",
        "ស៊េរីគឺទំនោរ បូកតាមរដូវ បូកសំឡេងរំខាន។ បង្កើតផ្នែកនីមួយៗ ហើយបូកបញ្ចូលគ្នា។",
      ],
      [
        "Timestamps",
        "Use ISO 8601 UTC timestamps at a fixed interval to avoid daylight-saving surprises.",
        "ត្រាពេលវេលា",
        "ប្រើត្រាពេលវេលា ISO 8601 UTC ក្នុងចន្លោះថេរ ដើម្បីជៀសវាងបញ្ហាម៉ោងរដូវ។",
      ],
      [
        "Anomalies",
        "Inject spikes at a known rate and keep a label column so detectors can be scored.",
        "ភាពមិនប្រក្រតី",
        "បញ្ចូលកំពូលក្នុងអត្រាដែលស្គាល់ ហើយរក្សាជួរស្លាក ដើម្បីដាក់ពិន្ទុឧបករណ៍រកឃើញ។",
      ],
      [
        "Missing points",
        "Real series have gaps. Drop a few points on purpose to test your handling.",
        "ចំណុចបាត់",
        "ស៊េរីពិតមានចន្លោះ។ ដកចំណុចខ្លះដោយចេតនាដើម្បីសាកល្បងការគ្រប់គ្រងរបស់អ្នក។",
      ],
    ],
  },
  "relational-data-generation-reference": {
    en: "Relational data generation",
    kh: "ការបង្កើតទិន្នន័យទំនាក់ទំនង",
    related: ["relationship-based-data-generator", "multi-table-dataset-generator", "database-foreign-key-data-generator"],
    refs: ["sqlInsert"],
    entries: [
      [
        "Parents first",
        "Generate parent tables first, then draw foreign keys only from rows that exist.",
        "មេមុន",
        "បង្កើតតារាងមេមុន បន្ទាប់មកទាញកូនសោបរទេសតែពីជួរដែលមាន។",
      ],
      [
        "Cardinality",
        "Decide one-to-many or many-to-many and how many children each parent gets.",
        "កាឌីណាលីតេ",
        "សម្រេចចិត្តមួយទៅច្រើន ឬច្រើនទៅច្រើន និងចំនួនកូនដែលមេនីមួយៗទទួល។",
      ],
      [
        "Consistency",
        "Dates in a child row should not be before the parent was created. Totals should add up.",
        "ភាពស៊ីសង្វាក់",
        "កាលបរិច្ឆេទក្នុងជួរកូនមិនគួរមុនមេត្រូវបានបង្កើតទេ។ ចំនួនសរុបត្រូវបូកត្រូវ។",
      ],
      [
        "Volume",
        "Keep a realistic ratio, for example many orders per customer, not one each.",
        "បរិមាណ",
        "រក្សាសមាមាត្រជាក់ស្តែង ឧទាហរណ៍ការបញ្ជាទិញច្រើនក្នុងអតិថិជនម្នាក់ មិនមែនមួយរៀងៗខ្លួនទេ។",
      ],
    ],
  },
  "data-anonymization-reference": {
    en: "Data anonymization",
    kh: "ការធ្វើទិន្នន័យអនាមិក",
    related: ["dataset-anonymizer", "data-masking-reference", "data-pseudonymization-reference"],
    refs: ["nist"],
    entries: [
      [
        "Goal",
        "Anonymization removes the link between data and a person so it cannot be reversed.",
        "គោលដៅ",
        "ការធ្វើអនាមិកដកទំនាក់ទំនងរវាងទិន្នន័យ និងបុគ្គល ដើម្បីកុំឱ្យអាចបកក្រោយបាន។",
      ],
      [
        "Beyond names",
        "Quasi-identifiers such as birth date, postcode and job can re-identify people when combined.",
        "លើសពីឈ្មោះ",
        "គុណលក្ខណៈស្រដៀងអត្តសញ្ញាណដូចជាថ្ងៃកំណើត លេខប្រៃសណីយ៍ និងការងារអាចកំណត់អត្តសញ្ញាណម្តងទៀតនៅពេលផ្សំ។",
      ],
      [
        "Techniques",
        "Replace with synthetic values, generalize (age bands), shuffle within a column, or drop columns.",
        "បច្ចេកទេស",
        "ជំនួសដោយតម្លៃសំយោគ ធ្វើទូទៅ (ក្រុមអាយុ) លាយក្នុងជួរឈរ ឬលុបជួរឈរ។",
      ],
      [
        "Verify",
        "Test that no original value survives, and review with a privacy expert for real personal data.",
        "ផ្ទៀងផ្ទាត់",
        "សាកល្បងថាគ្មានតម្លៃដើមនៅសល់ ហើយពិនិត្យជាមួយអ្នកជំនាញឯកជនភាពសម្រាប់ទិន្នន័យផ្ទាល់ខ្លួនពិត។",
      ],
    ],
  },
  "data-masking-reference": {
    en: "Data masking",
    kh: "ការបិទបាំងទិន្នន័យ",
    related: ["dataset-masking-tool", "data-anonymization-reference", "data-pseudonymization-reference"],
    refs: ["nist"],
    entries: [
      [
        "What it is",
        "Masking hides part of a value, such as ****1234 or j***@example.com, while keeping its shape.",
        "អ្វីជាការបិទបាំង",
        "ការបិទបាំងលាក់ផ្នែកនៃតម្លៃ ដូចជា ****1234 ឬ j***@example.com ខណៈរក្សារូបរាង។",
      ],
      [
        "Static vs dynamic",
        "Static masking changes a copy of the data. Dynamic masking hides values at read time.",
        "ឋិតិវន្ត ឬថាមវន្ត",
        "ការបិទបាំងឋិតិវន្តផ្លាស់ប្តូរច្បាប់ចម្លងទិន្នន័យ។ ថាមវន្តលាក់តម្លៃនៅពេលអាន។",
      ],
      [
        "Keep formats",
        "Preserve length and character types so validators and screens still work.",
        "រក្សាទម្រង់",
        "រក្សាប្រវែង និងប្រភេទតួអក្សរ ដើម្បីឱ្យឧបករណ៍ផ្ទៀងផ្ទាត់ និងអេក្រង់នៅដំណើរការ។",
      ],
      [
        "Not encryption",
        "Masked data is not protected like encrypted data and may still leak.",
        "មិនមែនការអ៊ិនគ្រីប",
        "ទិន្នន័យបិទបាំងមិនត្រូវបានការពារដូចទិន្នន័យអ៊ិនគ្រីបទេ ហើយអាចនៅតែលេចធ្លាយ។",
      ],
    ],
  },
  "data-pseudonymization-reference": {
    en: "Data pseudonymization",
    kh: "ការធ្វើទិន្នន័យក្លែងអត្តសញ្ញាណ",
    related: ["dataset-pseudonymization-tool", "data-anonymization-reference", "data-masking-reference"],
    refs: ["nist"],
    entries: [
      [
        "What it is",
        "Pseudonymization replaces identifiers with stable tokens, so records can still be linked.",
        "អ្វីជាការធ្វើ",
        "ការធ្វើទិន្នន័យក្លែងអត្តសញ្ញាណជំនួសអត្តសញ្ញាណដោយថូខឹនស្ថិរភាព ដូច្នេះកំណត់ត្រានៅតែអាចភ្ជាប់គ្នា។",
      ],
      [
        "Reversible by key",
        "Whoever holds the salt or mapping can re-identify, so the data is still personal data.",
        "បកក្រោយបានដោយកូនសោ",
        "អ្នកដែលកាន់ salt ឬការផ្គូផ្គងអាចកំណត់អត្តសញ្ញាណឡើងវិញ បានន័យថាទិន្នន័យនៅតែជាទិន្នន័យផ្ទាល់ខ្លួន។",
      ],
      [
        "Use a secret salt",
        "A public or guessable salt lets attackers test guesses. Store the salt separately.",
        "ប្រើ salt សម្ងាត់",
        "salt សាធារណៈ ឬអាចទាយបានអនុញ្ញាតឱ្យអ្នកវាយប្រហារសាកល្បងការទាយ។ រក្សា salt ដាច់ដោយឡែក។",
      ],
      [
        "Consistency",
        "The same input gives the same token, which keeps joins between tables working.",
        "ភាពស្ថិរភាព",
        "ធាតុចូលដូចគ្នាផ្តល់ថូខឹនដូចគ្នា ដែលរក្សាការភ្ជាប់រវាងតារាងឱ្យដំណើរការ។",
      ],
    ],
  },
  "boundary-value-testing-reference": {
    en: "Boundary value testing",
    kh: "ការតេស្តតម្លៃព្រំដែន",
    related: ["boundary-value-generator", "maximum-length-string-generator", "numeric-overflow-test-data-generator"],
    refs: ["unicode"],
    entries: [
      [
        "Idea",
        "Bugs cluster at the edges, so test just below, on and just above each limit.",
        "គំនិត",
        "កំហុសប្រមូលផ្តុំនៅគែម ដូច្នេះសាកល្បងខាងក្រោម លើ និងខាងលើដែនកំណត់នីមួយៗបន្តិច។",
      ],
      [
        "Seven points",
        "min-1, min, min+1, a nominal value, max-1, max and max+1 is a good default set.",
        "ប្រាំពីរចំណុច",
        "min-1, min, min+1, តម្លៃធម្មតា, max-1, max និង max+1 ជាសំណុំលំនាំដើមល្អ។",
      ],
      [
        "Equivalence classes",
        "Group inputs that should behave the same and test one from each group.",
        "ថ្នាក់សមមូល",
        "ដាក់ធាតុចូលដែលគួរមានឥរិយាបថដូចគ្នាជាក្រុម ហើយសាកល្បងមួយពីក្រុមនីមួយៗ។",
      ],
      [
        "Strings and dates",
        "Apply the same idea to lengths, leap days, month ends and time zone changes.",
        "ខ្សែអក្សរ និងកាលបរិច្ឆេទ",
        "អនុវត្តគំនិតដូចគ្នាចំពោះប្រវែង ថ្ងៃបន្ថែម ចុងខែ និងការប្តូរតំបន់ម៉ោង។",
      ],
    ],
  },
  "synthetic-data-privacy-reference": {
    en: "Synthetic data privacy",
    kh: "ឯកជនភាពទិន្នន័យសំយោគ",
    related: ["synthetic-data-reference", "data-anonymization-reference", "data-generation-best-practices"],
    refs: ["nist", "owasp"],
    entries: [
      [
        "Invented is not automatically safe",
        "A model trained on real records can leak information about those records. Assess disclosure risk before release.",
        "ប្រឌិតមិនមែនសុវត្ថិភាពដោយស្វ័យប្រវត្តិ",
        "ម៉ូដែលដែលបានបណ្ដុះបណ្ដាលលើកំណត់ត្រាពិតអាចធ្វើឱ្យព័ត៌មានអំពីកំណត់ត្រាទាំងនោះលេចធ្លាយ។ វាយតម្លៃហានិភ័យនៃការលេចធ្លាយមុនចេញផ្សាយ។",
      ],
      [
        "Reserved values",
        "Use reserved domains and IP ranges, published test card numbers and explicit test identifiers to reduce accidental contact with real systems.",
        "តម្លៃបម្រុង",
        "ប្រើដូមេន និងជួរ IP បម្រុង លេខកាតសាកល្បងដែលបានផ្សព្វផ្សាយ និងលេខសម្គាល់សម្រាប់តេស្ត ដើម្បីកាត់បន្ថយការទាក់ទងប្រព័ន្ធពិតដោយចៃដន្យ។",
      ],
      [
        "Coincidence",
        "A random name can match a real person. Treat names as fiction and never as evidence.",
        "ការចៃដន្យ",
        "ឈ្មោះចៃដន្យអាចត្រូវនឹងមនុស្សពិត។ ចាត់ទុកឈ្មោះជារឿងប្រឌិត ហើយមិនមែនភស្តុតាងឡើយ។",
      ],
      [
        "Label it",
        "Mark test data clearly so it is never mistaken for production data.",
        "ដាក់ស្លាក",
        "សម្គាល់ទិន្នន័យតេស្តឱ្យច្បាស់ ដើម្បីកុំឱ្យច្រឡំជាទិន្នន័យផលិតកម្ម។",
      ],
    ],
  },
  "data-generation-best-practices": {
    en: "Data generation best practices",
    kh: "ការអនុវត្តល្អបំផុតក្នុងការបង្កើតទិន្នន័យ",
    related: ["test-data-generation-reference", "synthetic-data-privacy-reference", "seed-based-random-generation-reference"],
    refs: ["faker", "nist"],
    entries: [
      [
        "Start from the schema",
        "Know the types, limits and relationships before generating anything.",
        "ចាប់ផ្តើមពីស្គីម៉ា",
        "ស្គាល់ប្រភេទ ដែនកំណត់ និងទំនាក់ទំនងមុនបង្កើតអ្វីមួយ។",
      ],
      [
        "Pin seeds and versions",
        "Record the seed, tool version and options with every dataset you share.",
        "ចាក់សោគ្រាប់ពូជ និងកំណែ",
        "កត់ត្រាគ្រាប់ពូជ កំណែឧបករណ៍ និងជម្រើស ជាមួយសំណុំទិន្នន័យនីមួយៗដែលអ្នកចែករំលែក។",
      ],
      [
        "Mix typical and nasty",
        "Combine realistic rows with edge cases, duplicates, nulls and long Unicode text.",
        "លាយធម្មតា និងអាក្រក់",
        "ផ្សំជួរជាក់ស្តែងជាមួយករណីគែម ស្ទួន null និងអត្ថបទយូនីកូដវែង។",
      ],
      [
        "Check the output",
        "Validate generated data with the same rules your application uses, and keep it clearly synthetic.",
        "ពិនិត្យលទ្ធផល",
        "ផ្ទៀងផ្ទាត់ទិន្នន័យដែលបានបង្កើតដោយច្បាប់ដូចកម្មវិធីរបស់អ្នក ហើយរក្សាវាឱ្យជាសំយោគយ៉ាងច្បាស់។",
      ],
    ],
  },
};

const opts: DgOption[] = [sel("language", ["auto", "en", "kh"], "auto"), sel("format", ["markdown", "text", "json"], "markdown")];

export const learningTools: Record<string, Body> = Object.fromEntries(
  Object.entries(R).map(([slug, r]): [string, Body] => [
    slug,
    {
      options: opts,
      samples: [
        { language: "auto", format: "markdown" },
        { language: "kh", format: "text" },
      ],
      related: r.related,
      refs: r.refs,
      overview: [
        `This reference explains ${r.en.toLowerCase()} in a few short points. Read it here, copy it, or download it as Markdown, text or JSON in English or Khmer.`,
        `ឯកសារយោងនេះពន្យល់អំពី ${r.kh} ក្នុងចំណុចខ្លីៗ។ អាន ចម្លង ឬទាញយកជា Markdown អត្ថបទ ឬ JSON ជាភាសាអង់គ្លេស ឬខ្មែរ។`,
      ],
      what: [`a short reference on ${r.en.toLowerCase()}`, `ឯកសារយោងខ្លីអំពី ${r.kh}`],
      run: (o) => {
        const lang = o.str("language", "auto");
        const kh = lang === "auto" ? typeof document !== "undefined" && document.documentElement.lang === "km" : lang === "kh";
        const run = startRun(o, { count: 1, format: "markdown" });
        const items = r.entries.map((e) => ({ heading: kh ? e[2] : e[0], text: kh ? e[3] : e[1] }));
        if (run.format === "json")
          return text(JSON.stringify({ title: kh ? r.kh : r.en, items }, null, 2), `${slug}.json`, {}, "application/json");
        if (run.format === "text")
          return text(`${kh ? r.kh : r.en}\n\n${items.map((i) => `${i.heading}: ${i.text}`).join("\n\n")}`, `${slug}.txt`);
        return text(
          `# ${kh ? r.kh : r.en}\n\n${items.map((i) => `## ${i.heading}\n\n${i.text}`).join("\n\n")}`,
          `${slug}.md`,
          {},
          "text/markdown",
        );
      },
    },
  ]),
);
