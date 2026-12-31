import type { YamlGuide } from "../guide";

export const generation: Record<string, YamlGuide> = {
  "yaml-generator": [
    [
      "Serialize JSON payloads or flow-style YAML data into clean, canonical block-style YAML across every document in the stream.",
      "សរសេរទិន្នន័យ JSON ឬ YAML ទម្រង់ flow ឡើងវិញទៅជា YAML ទម្រង់ block ស្អាត និងមានស្តង់ដារ នៅគ្រប់ឯកសារក្នុងស្ទ្រីម។",
    ],
    [
      "Normalize raw structured input into readable, properly quoted YAML ready for version control or service configuration.",
      "រៀបចំទិន្នន័យមានរចនាសម្ព័ន្ធឱ្យក្លាយជា YAML ងាយអាន និងមានសញ្ញាសម្រង់ត្រឹមត្រូវ រួចរាល់សម្រាប់គ្រប់គ្រងកំណែ ឬកំណត់សេវា។",
    ],
    [
      "Use this generator whenever you start from compact JSON API output or hand-typed flow braces and want crisp YAML blocks.",
      "ប្រើឧបករណ៍បង្កើតនេះ នៅពេលអ្នកចាប់ផ្ដើមពីលទ្ធផល JSON API បង្រួម ឬវង់ក្រចក flow ហើយចង់បានប្លុក YAML ច្បាស់លាស់។",
    ],
    [
      "Paste valid YAML or JSON data into source, choose the scalar resolution version (1.2 or 1.1), and generate the normalized YAML output.",
      "បិទភ្ជាប់ទិន្នន័យ YAML ឬ JSON ត្រឹមត្រូវក្នុង source ជ្រើស version សម្រាប់ការបកស្រាយ scalar (1.2 ឬ 1.1) រួចបង្កើតលទ្ធផល YAML ស្តង់ដារ។",
    ],
    [
      'Turn an inline JSON configuration snippet like {"port":8080,"hosts":["web"]} into indented YAML with consistent scalar quoting.',
      'បម្លែងបំណែកការកំណត់ JSON មួយបន្ទាត់ដូចជា {"port":8080,"hosts":["web"]} ទៅជា YAML មានការចូលបន្ទាត់ និងសញ្ញាសម្រង់ស្របគ្នា។',
    ],
    [
      "Prefer YAML 1.2 for new configurations so strings such as yes, no, or on stay plain text instead of legacy booleans.",
      "គួរប្រើ YAML 1.2 សម្រាប់ការកំណត់ថ្មី ដើម្បីឱ្យពាក្យដូចជា yes, no ឬ on នៅតែជាអត្ថបទធម្មតា មិនក្លាយជា boolean ជំនាន់ចាស់។",
    ],
    [
      "Generation evaluates data locally in your browser, yet copied API payloads often carry auth tokens that must be stripped before committing.",
      "ការបង្កើតដំណើរការក្នុងកម្មវិធីរុករកផ្ទាល់ ប៉ុន្តែទិន្នន័យ API ដែលចម្លងមកជារឿយៗមាន token សម្ងាត់ដែលត្រូវលុបមុន commit។",
    ],
    "json-to-yaml",
    "core:parse",
    [
      "The text in source contains broken indentation, unclosed brackets, or an invalid escape sequence that blocks YAML parsing.",
      "អត្ថបទក្នុង source មានការចូលបន្ទាត់ខូច វង់ក្រចកមិនបិទ ឬលំដាប់ escape មិនត្រឹមត្រូវដែលរារាំងការញែក YAML។",
    ],
    [
      "Fix the syntax error at the reported line and column, ensuring colons inside plain scalars are quoted, then regenerate.",
      "ជួសជុលកំហុសវាក្យសម្ពន្ធត្រង់បន្ទាត់ និងជួរឈរដែលបានរាយការណ៍ ដោយដាក់សញ្ញាសម្រង់លើ scalar ដែលមានសញ្ញា : រួចបង្កើតម្ដងទៀត។",
    ],
  ],
  "yaml-sample-data-generator": [
    [
      "Synthesize a valid YAML sample document directly from an offline JSON Schema using defaults, examples, enums, and type bounds.",
      "សំយោគឯកសារ YAML គំរូត្រឹមត្រូវផ្ទាល់ពី JSON Schema ដោយគ្មានអ៊ីនធឺណិត តាមរយៈ default, example, enum និងដែនកំណត់ប្រភេទទិន្នន័យ។",
    ],
    [
      "Bootstrap realistic test fixtures and starter configuration files that immediately pass validation against your local schema.",
      "បង្កើតទិន្នន័យសាកល្បងជាក់ស្ដែង និងឯកសារកំណត់ដំបូងដែលឆ្លងកាត់ការផ្ទៀងផ្ទាត់ជាមួយ schema មូលដ្ឋានភ្លាមៗ។",
    ],
    [
      "Reach for sample synthesis when documenting an API or config contract and you need a compliant YAML fixture without typing fields manually.",
      "ប្រើការសំយោគគំរូនេះ ពេលសរសេរឯកសារណែនាំ API ឬកិច្ចសន្យាការកំណត់ ហើយត្រូវការឯកសារ YAML ត្រឹមត្រូវដោយមិនបាច់វាយវាលដោយដៃ។",
    ],
    [
      "Paste a local JSON Schema (draft 2020-12, 2019-09, or draft-07) into source and run to generate and self-validate a matching YAML sample.",
      "បិទភ្ជាប់ JSON Schema មូលដ្ឋាន (draft 2020-12, 2019-09 ឬ draft-07) ក្នុង source រួចដំណើរការដើម្បីបង្កើត និងផ្ទៀងផ្ទាត់គំរូ YAML។",
    ],
    [
      "Generate a populated YAML object or bounded array meeting minItems and enum rules from a service settings JSON Schema.",
      "បង្កើត YAML object ឬ array ដែលបំពេញតាមលក្ខខណ្ឌ minItems និង enum ពី JSON Schema នៃការកំណត់សេវា។",
    ],
    [
      "Add concise default or example values on constrained fields so generated YAML reflects meaningful domain terminology rather than placeholder tokens.",
      "បន្ថែមតម្លៃ default ឬ example ខ្លីៗលើវាលដែលមានលក្ខខណ្ឌ ដើម្បីឱ្យ YAML ដែលបង្កើតឆ្លុះបញ្ចាំងពាក្យបច្ចេកទេសពិតប្រាកដ។",
    ],
    [
      "Offline compilation disables remote HTTP or file $ref fetching, preventing outbound network requests while synthesizing sample payloads.",
      "ការចងក្រងដោយគ្មានអ៊ីនធឺណិតបិទការទាញយក $ref ពី HTTP ឬឯកសារខាងក្រៅ ដើម្បីការពារមិនឱ្យមានសំណើបណ្ដាញចេញក្រៅពេលសំយោគគំរូ។",
    ],
    "yaml-schema-validator",
    "core:schemaSample",
    [
      "Conflicting or complex combinators such as allOf, oneOf, not, or strict pattern rules prevented synthesized defaults from passing validation.",
      "លក្ខខណ្ឌស្មុគស្មាញ ឬផ្ទុយគ្នាដូចជា allOf, oneOf, not ឬលំនាំតឹងរ៉ឹង បានរារាំងតម្លៃគំរូមិនឱ្យឆ្លងកាត់ការផ្ទៀងផ្ទាត់។",
    ],
    [
      "Provide an explicit example or default value on the constrained schema branch, or simplify mutually restrictive keywords and rerun.",
      "បន្ថែមតម្លៃ example ឬ default ច្បាស់លាស់លើសាខា schema ដែលមានលក្ខខណ្ឌ ឬសម្រួលពាក្យគន្លឹះដែលរឹតបន្តឹងគ្នា រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "yaml-schema-generator": [
    [
      "Infer a JSON Schema draft 2020-12 definition automatically from a single JSON-compatible YAML document.",
      "ទាញយកនិយមន័យ JSON Schema draft 2020-12 ដោយស្វ័យប្រវត្តិពីឯកសារ YAML តែមួយដែលត្រូវនឹងគំរូទិន្នន័យ JSON។",
    ],
    [
      "Draft an initial structural contract with sorted properties, required keys, scalar types, and array item alternatives.",
      "ព្រាងកិច្ចសន្យារចនាសម្ព័ន្ធដំបូងដែលមានលក្ខណៈសម្បត្តិបានតម្រៀប សោចាំបាច់ ប្រភេទ scalar និងជម្រើសធាតុ array។",
    ],
    [
      "Start with schema inference when introducing automated validation to a legacy YAML configuration that lacks any formal schema.",
      "ចាប់ផ្ដើមជាមួយការទាញយក schema នៅពេលដាក់បញ្ចូលការផ្ទៀងផ្ទាត់ស្វ័យប្រវត្តិទៅលើឯកសារ YAML ចាស់ដែលមិនទាន់មាន schema ផ្លូវការ។",
    ],
    [
      "Enter one representative YAML document in source, choose the YAML version for type interpretation, and generate the draft 2020-12 schema.json.",
      "បញ្ចូលឯកសារ YAML តំណាងតែមួយក្នុង source ជ្រើស version របស់ YAML សម្រាប់ការបកស្រាយប្រភេទ រួចបង្កើត schema.json draft 2020-12។",
    ],
    [
      "Derive a starter schema from a list of product records containing both integer and decimal prices so array items capture both shapes.",
      "ទាញយក schema ដំបូងពីបញ្ជីកំណត់ត្រាផលិតផលដែលមានទាំងតម្លៃលេខគត់ និងលេខទសភាគ ដើម្បីឱ្យ items គ្របដណ្ដប់ទម្រង់ទាំងពីរ។",
    ],
    [
      "Review inferred required arrays and loosen optional keys manually because every field present in the single sample starts out required.",
      "ពិនិត្យបញ្ជី required ដែលបានទាញយក និងបន្ធូរបន្ថយសោជម្រើសដោយដៃ ព្រោះគ្រប់វាលក្នុងឯកសារគំរូដំបូងត្រូវបានចាត់ទុកថាចាំបាច់ទាំងអស់។",
    ],
    [
      "Schema inference inspects keys and types without copying sample values, though property names still mirror internal business entities.",
      "ការទាញយក schema ពិនិត្យតែឈ្មោះសោ និងប្រភេទទិន្នន័យដោយមិនចម្លងតម្លៃគំរូ ប៉ុន្តែឈ្មោះវាលនៅតែឆ្លុះបញ្ចាំងរចនាសម្ព័ន្ធខាងក្នុង។",
    ],
    "yaml-schema-validator",
    "core:schemaData",
    [
      "The YAML document uses non-JSON constructs such as non-string mapping keys, timestamps, NaN, Infinity, or binary tags.",
      "ឯកសារ YAML ប្រើរចនាសម្ពន្ធក្រៅ JSON ដូចជាសោ mapping មិនមែនខ្សែអក្សរ, timestamp, NaN, Infinity ឬស្លាក binary។",
    ],
    [
      "Convert keys to strings and represent dates or special numbers as JSON-compatible scalars before inferring a schema.",
      "បម្លែងសោទៅជាខ្សែអក្សរ ហើយសរសេរកាលបរិច្ឆេទ ឬលេខពិសេសជា scalar ដែលត្រូវនឹង JSON មុនទាញយក schema។",
    ],
  ],
  "yaml-template-generator": [
    [
      "Render a YAML template by substituting {{variable}} placeholders from a separate YAML mapping of variable values.",
      "បង្ហាញពុម្ព YAML ដោយជំនួស placeholder {{variable}} ពី YAML mapping ដាច់ដោយឡែកដែលផ្ទុកតម្លៃអថេរ។",
    ],
    [
      "Produce environment-ready YAML files from reusable templates while preserving comments, structure, and automatic YAML quoting.",
      "បង្កើតឯកសារ YAML រួចរាល់តាមបរិស្ថានពីពុម្ពប្រើឡើងវិញ ដោយរក្សាមតិយោបល់ រចនាសម្ព័ន្ធ និងការដាក់សញ្ញាសម្រង់ YAML ដោយស្វ័យប្រវត្តិ។",
    ],
    [
      "Select template rendering when multiple deployments share one manifest skeleton and differ only by named placeholder inputs.",
      "ជ្រើសការបង្ហាញពុម្ពនៅពេលការដាក់ពង្រាយច្រើនប្រើគ្រោងឯកសារដូចគ្នា ហើយខុសគ្នាតែតម្លៃអថេរដែលបញ្ចូលតាមឈ្មោះ។",
    ],
    [
      "Place the parameterized YAML template in source, choose version, supply a single YAML mapping of values in other, and render the output.",
      "ដាក់ពុម្ព YAML ដែលមានប៉ារ៉ាម៉ែត្រក្នុង source ជ្រើស version ផ្ដល់ YAML mapping តែមួយនៃតម្លៃអថេរក្នុង other រួចបង្កើតលទ្ធផល។",
    ],
    [
      "Fill application and color placeholders across a deployment template where values containing # or colons are safely escaped as YAML.",
      "បំពេញ placeholder application និង color ក្នុងពុម្ពដាក់ពង្រាយ ដែលតម្លៃមានសញ្ញា # ឬ : ត្រូវបានដាក់សញ្ញាសម្រង់ជា YAML ដោយសុវត្ថិភាព។",
    ],
    [
      "Use a standalone '{{variable}}' scalar when injecting arrays or nested objects, and keep embedded string interpolation strictly scalar.",
      "ប្រើ scalar '{{variable}}' ដាច់ដោយឡែកពេលបញ្ចូល array ឬ object ហើយរក្សាការជំនួសក្នុងខ្សែអក្សរចម្រុះសម្រាប់តែតម្លៃ scalar ប៉ុណ្ណោះ។",
    ],
    [
      "Keep real production secrets out of shared variable mappings; inject placeholder names locally and bind real credentials at deploy time.",
      "កុំដាក់ព័ត៌មានសម្ងាត់ផលិតកម្មពិតក្នុង mapping អថេរដែលចែករំលែក ប្រើតម្លៃសាកល្បងក្នុងមូលដ្ឋាន និងភ្ជាប់សោពិតពេលដាក់ពង្រាយ។",
    ],
    "yaml-environment-config-generator",
    "core:variable",
    [
      "A {{name}} placeholder in source references a key that is missing from the variable mapping provided in other.",
      "placeholder {{name}} ក្នុង source យោងទៅសោដែលមិនមានក្នុង mapping អថេរដែលបានផ្ដល់ក្នុង other។",
    ],
    [
      "Add the missing key and value to the other mapping or correct the placeholder spelling in source before rendering again.",
      "បន្ថែមសោ និងតម្លៃដែលបាត់ចូលក្នុង other ឬកែការសរសេរឈ្មោះ placeholder ក្នុង source មុនបង្ហាញម្ដងទៀត។",
    ],
  ],
  "yaml-configuration-generator": [
    [
      "Build a clean, canonically key-sorted YAML configuration document from a single root mapping.",
      "បង្កើតឯកសារកំណត់ YAML ស្អាតដែលបានតម្រៀបសោតាមស្តង់ដារ ពី mapping ឫសតែមួយ។",
    ],
    [
      "Standardize ad-hoc service settings into a consistent mapping layout with deterministic key order for team repositories.",
      "ធ្វើឱ្យការកំណត់សេវាផ្សេងៗមានទម្រង់ mapping ស្របគ្នា និងលំដាប់សោច្បាស់លាស់សម្រាប់ឃ្លាំងកូដក្រុមការងារ។",
    ],
    [
      "Use this tool when consolidating scattered service properties into a single canonical config file before checking it into Git.",
      "ប្រើឧបករណ៍នេះ ពេលផ្ដុំលក្ខណៈសម្បត្តិសេវាដែលរាយប៉ាយទៅជាឯកសារកំណត់ស្តង់ដារតែមួយមុនបញ្ចូលក្នុង Git។",
    ],
    [
      "Paste a single YAML mapping into source, select the YAML version (1.2 or 1.1), and generate the sorted configuration file.",
      "បិទភ្ជាប់ YAML mapping តែមួយក្នុង source ជ្រើស version របស់ YAML (1.2 ឬ 1.1) រួចបង្កើតឯកសារកំណត់ដែលបានតម្រៀបសោ។",
    ],
    [
      "Canonicalize database, cache, and HTTP port sections so every environment config starts with identically ordered keys.",
      "រៀបចំផ្នែកមូលដ្ឋានទិន្នន័យ cache និង port HTTP ឱ្យមានលំដាប់សោដូចគ្នាទាំងស្រុងសម្រាប់ឯកសារកំណត់គ្រប់បរិស្ថាន។",
    ],
    [
      "Validate the generated file against your service schema afterward because key sorting guarantees structure cleanliness, not semantic rules.",
      "ផ្ទៀងផ្ទាត់ឯកសារដែលបានបង្កើតជាមួយ schema របស់សេវាបន្ថែម ព្រោះការតម្រៀបសោធានាភាពស្អាតនៃទម្រង់ មិនមែនច្បាប់អត្ថន័យទេ។",
    ],
    [
      "Review configuration mappings for embedded database passwords or API keys before saving output into shared configuration repositories.",
      "ពិនិត្យ mapping ការកំណត់រកពាក្យសម្ងាត់មូលដ្ឋានទិន្នន័យ ឬ API key មុនរក្សាទុកលទ្ធផលទៅឃ្លាំងកូដរួម។",
    ],
    "yaml-key-sorter",
    "core:mapping",
    [
      "The root of source parses as a sequence, scalar, or empty value rather than a key-value YAML mapping.",
      "ឫសរបស់ source ញែកបានជា sequence, scalar ឬតម្លៃទទេ ជំនួសឱ្យ YAML mapping ដែលមានសោ និងតម្លៃ។",
    ],
    [
      "Wrap top-level settings inside a single YAML mapping object (for example service: { host: localhost }) and run again.",
      "រុំការកំណត់ថ្នាក់កំពូលក្នុង YAML mapping តែមួយ (ដូចជា service: { host: localhost }) រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "yaml-environment-config-generator": [
    [
      "Overlay dev, stage, or prod environment overrides recursively onto a shared base YAML mapping.",
      "បូកបញ្ចូលការកំណត់ជំនួសតាមបរិស្ថាន dev, stage ឬ prod ជាជាន់ៗទៅលើ YAML mapping មូលដ្ឋាន base រួម។",
    ],
    [
      "Materialize a single concrete deployment config from layered environment definitions without manually duplicating shared defaults.",
      "បង្កើតឯកសារកំណត់ដាក់ពង្រាយជាក់ស្ដែងតែមួយពីនិយមន័យតាមស្រទាប់បរិស្ថាន ដោយមិនបាច់ចម្លងតម្លៃលំនាំដើមដោយដៃ។",
    ],
    [
      "Choose environment composition whenever you keep base defaults alongside per-stage port, debug, or replica overrides in one YAML file.",
      "ជ្រើសការផ្សំបរិស្ថាននេះ នៅពេលអ្នករក្សាតម្លៃលំនាំដើម base ជាមួយការកែតម្រូវ port, debug ឬ replica តាមដំណាក់កាលក្នុងឯកសារតែមួយ។",
    ],
    [
      "Provide a single YAML mapping with base and optional overrides in source, set version, pick dev, stage, or prod in environment, and run.",
      "ផ្ដល់ YAML mapping តែមួយដែលមាន base និងផ្នែកជំនួសក្នុង source កំណត់ version ជ្រើស dev, stage ឬ prod ក្នុង environment រួចដំណើរការ។",
    ],
    [
      "Merge prod service.port 8443 onto base service defaults (port 8080, debug false) while retaining untouched nested settings.",
      "ផ្សំ prod service.port 8443 ទៅលើលំនាំដើម base (port 8080, debug false) ដោយរក្សាការកំណត់ជាន់ក្នុងផ្សេងទៀតឱ្យនៅដដែល។",
    ],
    [
      "Remember that nested objects merge recursively while sequences and scalars in the selected environment completely replace base values.",
      "ចងចាំថា object ជាន់ក្នុងត្រូវផ្សំបញ្ចូលគ្នាជាជាន់ៗ ខណៈ sequence និង scalar ក្នុងបរិស្ថានដែលបានជ្រើសនឹងជំនួសតម្លៃ base ទាំងស្រុង។",
    ],
    [
      "Inspect the resolved prod output carefully to verify debug toggles are disabled and no development credentials leaked from base.",
      "ពិនិត្យលទ្ធផល prod ឱ្យបានច្បាស់ ដើម្បីធានាថា debug ត្រូវបានបិទ ហើយគ្មានព័ត៌មានចូលប្រើពី dev លេចធ្លាយចេញពី base។",
    ],
    "yaml-merge",
    "core:environment",
    [
      "The input lacks a base mapping or defines the chosen dev, stage, or prod section as a non-mapping value.",
      "ទិន្នន័យបញ្ចូលខ្វះ mapping base ឬកំណត់ផ្នែក dev, stage ឬ prod ដែលបានជ្រើសជាតម្លៃមិនមែន mapping។",
    ],
    [
      "Ensure source is one YAML mapping with a base object and express every optional environment override as a mapping.",
      "ធានាថា source ជា YAML mapping តែមួយដែលមាន object base ហើយសរសេរគ្រប់ផ្នែកបរិស្ថានជំនួសជា mapping។",
    ],
  ],
  "yaml-application-config-generator": [
    [
      "Generate a standardized application and server YAML configuration block from a compact name, port, and settings input.",
      "បង្កើតប្លុកការកំណត់ YAML ស្តង់ដារសម្រាប់ application និង server ពីទិន្នន័យសង្ខេប name, port និង settings។",
    ],
    [
      "Enforce valid TCP port bounds and consistent top-level layout when scaffolding boilerplate service configurations.",
      "អនុវត្តដែនកំណត់ port TCP ត្រឹមត្រូវ និងប្លង់ថ្នាក់កំពូលស្របគ្នា នៅពេលបង្កើតគ្រោងការកំណត់សេវាថ្មី។",
    ],
    [
      "Use this scaffolder when spinning up a new microservice config that needs validated application metadata and server port structure.",
      "ប្រើឧបករណ៍បង្កើតគ្រោងនេះ ពេលចាប់ផ្ដើមការកំណត់ microservice ថ្មីដែលត្រូវការរចនាសម្ព័ន្ធ application និង port server ត្រឹមត្រូវ។",
    ],
    [
      "Enter a single YAML mapping with name and optional port and settings into source, select version, and emit the structured application YAML.",
      "បញ្ចូល YAML mapping តែមួយដែលមាន name និងជម្រើស port ព្រមទាំង settings ក្នុង source ជ្រើស version រួចបង្កើត YAML កម្មវិធី។",
    ],
    [
      "Transform a concise storefront input (port 8443 and logging warning) into nested application.name, application.settings, and server.port blocks.",
      "បម្លែងទិន្នន័យសង្ខេប storefront (port 8443 និង logging warning) ទៅជាប្លុក application.name, application.settings និង server.port។",
    ],
    [
      "Omit port to inherit the safe 8080 default during prototyping, then pin an explicit non-privileged port before staging deployment.",
      "អាចទុក port ចោលដើម្បីប្រើលំនាំដើម 8080 ពេលសាកល្បង រួចកំណត់ port ជាក់លាក់ដែលមិនត្រូវការសិទ្ធិខ្ពស់មុនដាក់ពង្រាយ។",
    ],
    [
      "Avoid placing literal secrets inside the settings map; store references to environment variables or secret manager keys instead.",
      "ជៀសវាងការដាក់ព័ត៌មានសម្ងាត់ផ្ទាល់ក្នុង mapping settings គួរដាក់ឈ្មោះអថេរបរិស្ថាន ឬសោយោងទៅប្រព័ន្ធគ្រប់គ្រងព័ត៌មានសម្ងាត់ជំនួសវិញ។",
    ],
    "spring-boot-yaml-generator",
    "core:appConfig",
    [
      "The input is missing a non-empty string name, specifies a port outside integer range 1 to 65535, or supplies non-mapping settings.",
      "ទិន្នន័យបញ្ចូលខ្វះ name ជាខ្សែអក្សរមិនទទេ កំណត់ port ក្រៅចន្លោះលេខគត់ 1 ដល់ 65535 ឬផ្ដល់ settings ដែលមិនមែន mapping។",
    ],
    [
      "Provide a non-empty name string, an integer port between 1 and 65535 (or omit it for 8080), and a YAML mapping for settings.",
      "ផ្ដល់ខ្សែអក្សរ name មិនទទេ លេខគត់ port ចន្លោះ 1 ដល់ 65535 (ឬទុកចោលសម្រាប់ 8080) និង YAML mapping សម្រាប់ settings។",
    ],
  ],
  "yaml-multi-document-generator": [
    [
      "Convert a single YAML sequence of 1 to 64 items into a multi-document YAML stream delimited by --- markers.",
      "បម្លែង YAML sequence តែមួយដែលមានពី ១ ដល់ ៦៤ ធាតុ ទៅជាស្ទ្រីមឯកសារ YAML ច្រើនផ្នែកបំបែកដោយសញ្ញា ---។",
    ],
    [
      "Turn an array of Kubernetes resources or configuration records into an apply-ready multi-document YAML bundle.",
      "បម្លែងបញ្ជីធនធាន Kubernetes ឬកំណត់ត្រាការកំណត់ ទៅជាកញ្ចប់ឯកសារ YAML ច្រើនផ្នែកដែលរួចរាល់សម្រាប់ប្រើប្រាស់។",
    ],
    [
      "Reach for multi-document generation when a script produces a JSON or YAML array of manifests that your tool expects separated by ---.",
      "ប្រើឧបករណ៍បង្កើតឯកសារច្រើនផ្នែកនេះ នៅពេលស្គ្រីបបង្កើត array នៃឯកសារដែលកម្មវិធីគោលដៅតម្រូវឱ្យបំបែកដោយសញ្ញា ---។",
    ],
    [
      "Paste a single YAML document containing a sequence of entries into source, pick the YAML version, and generate the --- separated stream.",
      "បិទភ្ជាប់ឯកសារ YAML តែមួយដែលផ្ទុក sequence នៃធាតុចូលក្នុង source ជ្រើស version របស់ YAML រួចបង្កើតស្ទ្រីមបំបែកដោយ ---។",
    ],
    [
      "Emit a Namespace and ConfigMap pair from a two-element list into a single multi-document Kubernetes manifest stream.",
      "បញ្ចេញគូ Namespace និង ConfigMap ពីបញ្ជីមានធាតុពីរ ទៅជាស្ទ្រីមឯកសារ Kubernetes ច្រើនផ្នែកតែមួយ។",
    ],
    [
      "Order prerequisite resources such as Namespaces or ServiceAccounts earlier in the input sequence so downstream apply tools succeed cleanly.",
      "រៀបចំធនធានមូលដ្ឋានដូចជា Namespace ឬ ServiceAccount នៅខាងដើមបញ្ជីបញ្ចូល ដើម្បីឱ្យកម្មវិធីដាក់ពង្រាយដំណើរការបានរលូន។",
    ],
    [
      "Every generated stream document shares the same file boundary, so keep Secret documents out of bundles shared broadly with reviewers.",
      "គ្រប់ឯកសារក្នុងស្ទ្រីមស្ថិតក្នុងឯកសារតែមួយ ដូច្នេះកុំដាក់ឯកសារ Secret លាយក្នុងកញ្ចប់ដែលត្រូវចែករំលែកទូលំទូលាយ។",
    ],
    "yaml-multi-document-processor",
    "core:documentList",
    [
      "The parsed root value in source is not a sequence, is an empty list, or contains more than the 64-document stream cap.",
      "តម្លៃឫសដែលបានញែកក្នុង source មិនមែនជា sequence, ជាបញ្ជីទទេ ឬមានធាតុលើសដែនកំណត់ ៦៤ ឯកសារក្នុងស្ទ្រីម។",
    ],
    [
      "Supply a single YAML sequence holding between 1 and 64 document items, splitting larger collections across separate runs.",
      "ផ្ដល់ YAML sequence តែមួយដែលមានធាតុឯកសារចន្លោះពី ១ ដល់ ៦៤ ហើយបំបែកបណ្ដុំធំជាងនេះជាការដំណើរការផ្សេងគ្នា។",
    ],
  ],
};
