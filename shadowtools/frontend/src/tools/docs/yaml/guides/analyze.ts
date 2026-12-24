import type { YamlGuide } from "../guide";

export const analysis: Record<string, YamlGuide> = {
  "yaml-validator": [
    [
      "Verify YAML syntax, enforce unique mapping keys, and confirm every alias resolves safely within expansion limits.",
      "ផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធ YAML បង្ខំឱ្យសោក្នុង mapping មិនស្ទួន និងបញ្ជាក់ថា alias ទាំងអស់យោងបានត្រឹមត្រូវក្នុងដែនកំណត់។",
    ],
    [
      "Act as a strict pre-deployment gate that catches structural, duplicate-key, and alias hazards before services load a file.",
      "ដើរតួជាច្រកត្រួតពិនិត្យតឹងរ៉ឹងមុនដាក់ពង្រាយ ដើម្បីចាប់កំហុសរចនាសម្ព័ន្ធ សោស្ទួន និងហានិភ័យ alias មុនសេវាផ្ទុកឯកសារ។",
    ],
    [
      "Run full validation prior to applying infrastructure manifests or shipping configuration changes to automated pipelines.",
      "ដំណើរការការផ្ទៀងផ្ទាត់ពេញលេញមុនអនុវត្ត manifest ហេដ្ឋារចនាសម្ព័ន្ធ ឬបញ្ជូនការកែការកំណត់ទៅបំពង់ស្វ័យប្រវត្តិ។",
    ],
    [
      "Paste your YAML into source, pick version 1.2 or 1.1 to match the target parser, and run to inspect valid and documents.",
      "បិទភ្ជាប់ YAML ក្នុង source ជ្រើស version 1.2 ឬ 1.1 ឱ្យត្រូវនឹងកម្មវិធីញែកគោលដៅ រួចដំណើរការដើម្បីពិនិត្យ valid និង documents។",
    ],
    [
      "Catch a silently overwritten environment key and a broken anchor reference in a Kubernetes ConfigMap before running kubectl apply.",
      "ចាប់សោបរិស្ថានដែលត្រូវបានសរសេរជាន់ដោយស្ងាត់ៗ និងសេចក្ដីយោង anchor ដែលខូចក្នុង Kubernetes ConfigMap មុនដំណើរការ kubectl apply។",
    ],
    [
      "Follow a passing structural check with a domain or JSON Schema validator to verify required fields and value ranges.",
      "បន្តពីការផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធដែលជោគជ័យ ដោយប្រើឧបករណ៍ផ្ទៀងផ្ទាត់ JSON Schema ដើម្បីពិនិត្យវាលចាំបាច់ និងជួរតម្លៃ។",
    ],
    [
      "Validation checks YAML integrity only and does not guarantee safe application semantics or absence of plaintext secrets.",
      "ការផ្ទៀងផ្ទាត់ពិនិត្យតែភាពត្រឹមត្រូវ YAML ប៉ុណ្ណោះ ហើយមិនធានាអត្ថន័យកម្មវិធីមានសុវត្ថិភាព ឬគ្មានព័ត៌មានសម្ងាត់ទេ។",
    ],
    "yaml-schema-validator",
    "core:duplicate",
    [
      "A mapping declares the same key more than once, which causes different YAML parsers to silently disagree on the winning value.",
      "mapping ប្រកាសសោដូចគ្នាច្រើនជាងម្ដង ដែលធ្វើឱ្យកម្មវិធីញែក YAML ខុសគ្នាជ្រើសតម្លៃចុងក្រោយមិនដូចគ្នា។",
    ],
    [
      "Remove or merge the repeated mapping key so every key within the same object appears exactly once.",
      "លុប ឬបញ្ចូលគ្នានូវសោដែលស្ទួន ដើម្បីឱ្យសោនីមួយៗក្នុង mapping តែមួយបង្ហាញតែម្ដងគត់។",
    ],
  ],
  "yaml-syntax-checker": [
    [
      "Check pure YAML lexical and structural grammar without rejecting duplicate mapping keys or evaluating alias graphs.",
      "ពិនិត្យវេយ្យាករណ៍ និងរចនាសម្ពន្ធ YAML សុទ្ធ ដោយមិនបដិសេធសោ mapping ស្ទួន ឬវាយតម្លៃក្រាហ្វ alias។",
    ],
    [
      "Pinpoint the exact line and column where the parser stopped reading malformed indentation, quotes, or brackets.",
      "បង្ហាញបន្ទាត់ និងជួរឈរច្បាស់លាស់ដែលកម្មវិធីញែកឈប់អានដោយសារការចូលបន្ទាត់ សញ្ញាសម្រង់ ឬវង់ក្រចកខុសទម្រង់។",
    ],
    [
      "Reach for the syntax checker first when debugging broken hand-typed files or truncated copy-paste payloads.",
      "ប្រើឧបករណ៍ពិនិត្យវាក្យសម្ពន្ធជាមុន ពេលដោះស្រាយឯកសារវាយដោយដៃដែលខូច ឬទិន្នន័យចម្លងដែលដាច់កណ្ដាលទី។",
    ],
    [
      "Insert the document into source, select version 1.2 or 1.1, and run to check valid status or read the line diagnostic.",
      "បញ្ចូលឯកសារក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីពិនិត្យលទ្ធផល valid ឬអានទីតាំងកំហុស។",
    ],
    [
      "Locate a missing space after a colon in a multi-line GitHub Actions workflow step that broke workflow loading.",
      "រកចន្លោះដែលបាត់បន្ទាប់ពីសញ្ញាចុចពីរ ក្នុងជំហាន GitHub Actions workflow ដែលធ្វើឱ្យមិនអាចផ្ទុក workflow បាន។",
    ],
    [
      "Rerun after fixing the first reported error because one syntax break often masks additional typos lower in the file.",
      "ដំណើរការម្ដងទៀតក្រោយកែកំហុសទីមួយ ព្រោះកំហុសវាក្យសម្ពន្ធមួយអាចបិទបាំងកំហុសវាយអក្សរផ្សេងទៀតនៅខាងក្រោម។",
    ],
    [
      "Passing syntax checks never implies unique keys or bounded alias expansion; follow up with full validation on untrusted input.",
      "ការឆ្លងកាត់ការពិនិត្យវាក្យសម្ពន្ធមិនបញ្ជាក់ថាសោមិនស្ទួន ឬ alias មានសុវត្ថិភាពទេ; ត្រូវផ្ទៀងផ្ទាត់ពេញលេញលើទិន្នន័យមិនទុកចិត្ត។",
    ],
    "yaml-indentation-fixer",
    "core:parse",
    [
      "The parser encountered illegal syntax such as an unclosed flow bracket, bad block indentation, or stray tab character.",
      "កម្មវិធីញែកជួបវាក្យសម្ពន្ធខុសច្បាប់ ដូចជាវង់ក្រចក flow មិនបិទ ការចូលបន្ទាត់ប្លុកខុស ឬតួអក្សរ tab ខុសទីតាំង។",
    ],
    [
      "Go to the reported line and column, fix the punctuation or indentation, and run the syntax check again.",
      "ទៅកាន់បន្ទាត់ និងជួរឈរដែលបានរាយការណ៍ កែវណ្ណយុត្តិ ឬការចូលបន្ទាត់ រួចពិនិត្យវាក្យសម្ពន្ធម្ដងទៀត។",
    ],
  ],
  "yaml-schema-validator": [
    [
      "Validate JSON-compatible YAML documents offline against a local JSON Schema draft 2020-12, 2019-09, or draft-07 specification.",
      "ផ្ទៀងផ្ទាត់ឯកសារ YAML ដែលស្របនឹង JSON ដោយគ្មានអ៊ីនធឺណិត តាម JSON Schema draft 2020-12, 2019-09 ឬ draft-07 ក្នុងមូលដ្ឋាន។",
    ],
    [
      "Enforce required properties, data types, enums, and numeric constraints with per-document instance path error reporting.",
      "បង្ខំឱ្យគោរពលក្ខណៈសម្បត្តិចាំបាច់ ប្រភេទទិន្នន័យ enum និងដែនកំណត់លេខ ដោយរាយការណ៍ផ្លូវកំហុសតាមឯកសារនីមួយៗ។",
    ],
    [
      "Use schema validation whenever application configs or API payloads must obey a documented contract before release.",
      "ប្រើការផ្ទៀងផ្ទាត់ schema នៅពេលការកំណត់កម្មវិធី ឬទិន្នន័យ API ត្រូវគោរពកិច្ចសន្យាទម្រង់មុនដាក់ឱ្យប្រើ។",
    ],
    [
      "Paste the YAML instance into source, choose version, supply a self-contained JSON Schema in schema, and run to inspect errors.",
      "បិទភ្ជាប់ទិន្នន័យ YAML ក្នុង source ជ្រើស version បញ្ចូល JSON Schema ពេញលេញក្នុង schema រួចដំណើរការដើម្បីពិនិត្យកំហុស។",
    ],
    [
      "Verify that a Helm values.yaml file satisfies every type and enum rule declared in its companion values.schema.json.",
      "ផ្ទៀងផ្ទាត់ថាឯកសារ Helm values.yaml បំពេញតាមច្បាប់ប្រភេទ និង enum ទាំងអស់ដែលបានកំណត់ក្នុង values.schema.json។",
    ],
    [
      "Test both a valid fixture and a deliberately broken sample against your schema to confirm constraints behave as intended.",
      "សាកល្បងទាំងឯកសារគំរូត្រឹមត្រូវ និងគំរូខុសដោយចេតនាជាមួយ schema ដើម្បីបញ្ជាក់ថាលក្ខខណ្ឌដំណើរការតាមការរំពឹងទុក។",
    ],
    [
      "External $ref URLs and arbitrary regular expressions are disabled offline to prevent network fetches and ReDoS stalls.",
      "URL $ref ខាងក្រៅ និងកន្សោមធម្មតាទូទៅត្រូវបានបិទក្នុងរបៀបគ្មានអ៊ីនធឺណិត ដើម្បីការពារការទាញបណ្ដាញ និងការគាំង ReDoS។",
    ],
    "yaml-schema-generator",
    "core:schemaReference",
    [
      "The schema references an external HTTP or file $ref target outside the current self-contained JSON Schema document.",
      "schema យោងទៅគោលដៅ $ref ខាងក្រៅតាម HTTP ឬឯកសារផ្សេង ដែលនៅក្រៅឯកសារ JSON Schema បច្ចុប្បន្ន។",
    ],
    [
      "Inline external definitions under $defs and rewrite every $ref to use internal fragment pointers starting with #/.",
      "ដាក់និយមន័យខាងក្រៅចូលក្នុង $defs ហើយសរសេរ $ref ទាំងអស់ជាសេចក្ដីយោងខាងក្នុងដែលចាប់ផ្ដើមដោយ #/។",
    ],
  ],
  "yaml-linter": [
    [
      "Combine strict YAML validation with line-level style rules for trailing whitespace, tab indentation, and lines over 120 characters.",
      "រួមបញ្ចូលការផ្ទៀងផ្ទាត់ YAML តឹងរ៉ឹងជាមួយច្បាប់រចនាប័ទ្មតាមបន្ទាត់ សម្រាប់ចន្លោះខាងចុង tab ចូលបន្ទាត់ និងបន្ទាត់លើស 120 តួអក្សរ។",
    ],
    [
      "Surface readability defects alongside structural errors so configuration files conform to team style conventions.",
      "បង្ហាញចំណុចខ្វះខាតផ្នែករចនាប័ទ្មរួមជាមួយកំហុសរចនាសម្ព័ន្ធ ដើម្បីឱ្យឯកសារការកំណត់ស្របតាមស្តង់ដារក្រុម។",
    ],
    [
      "Run the linter before committing YAML changes to repositories with strict CI formatting and yamllint checks.",
      "ដំណើរការ linter មុន commit ការកែ YAML ទៅ repository ដែលមានការពិនិត្យទម្រង់ CI និង yamllint តឹងរ៉ឹង។",
    ],
    [
      "Load your file into source, select version 1.2 or 1.1, and run to review the combined valid flag and diagnostics array.",
      "បញ្ចូលឯកសារក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីពិនិត្យលទ្ធផល valid និងបញ្ជី diagnostics។",
    ],
    [
      "Catch invisible trailing spaces and overlong inline script lines in an Ansible playbook before CI rejects the pull request.",
      "ចាប់ចន្លោះខាងចុងដែលមើលមិនឃើញ និងបន្ទាត់ស្គ្រីបវែងពេកក្នុង Ansible playbook មុន CI បដិសេធ pull request។",
    ],
    [
      "Resolve parser and duplicate-key errors before fixing line-length warnings so line numbers stay accurate while editing.",
      "ដោះស្រាយកំហុសញែក និងសោស្ទួនមុនកែការព្រមានប្រវែងបន្ទាត់ ដើម្បីឱ្យលេខបន្ទាត់នៅតែត្រឹមត្រូវពេលកែសម្រួល។",
    ],
    [
      "Lint diagnostics enforce style hygiene rather than security policy; check credentials and unsafe tags with dedicated scanners.",
      "លទ្ធផល lint ពិនិត្យតែរចនាប័ទ្មសរសេរប៉ុណ្ណោះ មិនមែនគោលការណ៍សុវត្ថិភាពទេ; ត្រូវពិនិត្យព័ត៌មានសម្ងាត់ដោយឧបករណ៍ផ្សេង។",
    ],
    "yaml-formatter",
    "core:parse",
    [
      "A syntax violation or repeated mapping key prevented clean parsing in addition to any reported line style diagnostics.",
      "កំហុសវាក្យសម្ពន្ធ ឬសោស្ទួនក្នុង mapping បានរារាំងការញែកឱ្យបានស្អាត បន្ថែមពីលើការព្រមានរចនាប័ទ្មតាមបន្ទាត់។",
    ],
    [
      "Fix the syntax issue shown in error and eliminate each trailing-whitespace, tab-indentation, or line-length diagnostic.",
      "ជួសជុលកំហុសវាក្យសម្ពន្ធក្នុងសារ error ហើយដកចេញនូវកំហុស trailing-whitespace, tab-indentation ឬ line-length នីមួយៗ។",
    ],
  ],
  "yaml-structure-analyzer": [
    [
      "Profile each YAML document's collection count, mapping count, expanded nesting depth, anchor definitions, and alias usage.",
      "វិភាគឯកសារ YAML នីមួយៗដើម្បីរាយចំនួន collection, ចំនួន mapping, ជម្រៅស្រទាប់ក្រោយពង្រីក, និយមន័យ anchor និងការប្រើ alias។",
    ],
    [
      "Understand structural complexity and reuse patterns across unfamiliar configurations without expanding aliases into memory.",
      "យល់ពីភាពស្មុគស្មាញនៃរចនាសម្ព័ន្ធ និងការប្រើឡើងវិញក្នុងការកំណត់មិនស្គាល់ ដោយមិនចាំបាច់ពង្រីក alias ក្នុងអង្គចងចាំ។",
    ],
    [
      "Consult this report when assessing whether a deeply nested manifest risks hitting parser depth ceilings in downstream tools.",
      "ប្រើរបាយការណ៍នេះពេលវាយតម្លៃថា manifest ដែលមានស្រទាប់ជ្រៅអាចប៉ះដែនកំណត់ជម្រៅរបស់កម្មវិធីញែកបន្ទាប់ឬអត់។",
    ],
    [
      "Paste the YAML stream into source, pick version 1.2 or 1.1, and execute to inspect per-document structural metrics.",
      "បិទភ្ជាប់ស្ទ្រីម YAML ក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីពិនិត្យតួលេខរចនាសម្ព័ន្ធតាមឯកសារនីមួយៗ។",
    ],
    [
      "Compare structural depth and anchor counts across microservices templates before standardizing shared CI include libraries.",
      "ប្រៀបធៀបជម្រៅរចនាសម្ព័ន្ធ និងចំនួន anchor រវាងពុម្ព microservice មុនរៀបចំបណ្ណាល័យ CI include រួមគ្នា។",
    ],
    [
      "Pair structural counts with the tree viewer when unexpected nesting depth points to an accidentally indented block.",
      "ប្រើតួលេខរចនាសម្ព័ន្ធរួមជាមួយកម្មវិធីមើលមែកធាង នៅពេលជម្រៅស្រទាប់ខ្ពស់ខុសធម្មតាបង្ហាញពីប្លុកដែលចូលបន្ទាត់ខុស។",
    ],
    [
      "Share structural summary numbers instead of raw configuration files when discussing architecture complexity in public issues.",
      "ចែករំលែកតែតួលេខសង្ខេបរចនាសម្ព័ន្ធជំនួសឯកសារកំណត់ដើម ពេលពិភាក្សាភាពស្មុគស្មាញស្ថាបត្យកម្មក្នុងបញ្ហាសាធារណៈ។",
    ],
    "yaml-tree-viewer",
    "core:depth",
    [
      "Nested mappings or sequences exceed the 64-level depth limit allowed by the browser YAML parser.",
      "mapping ឬ sequence ដែលជាន់គ្នាមានជម្រៅលើសដែនកំណត់ 64 កម្រិតដែលកម្មវិធីញែក YAML អនុញ្ញាត។",
    ],
    [
      "Flatten excessively deep hierarchies or isolate a shallower subtree to analyze its structure within 64 levels.",
      "បន្ថយជម្រៅស្រទាប់ដែលជ្រៅពេក ឬបំបែកមែកធាងរងដែលមានជម្រៅតិចជាង 64 កម្រិតដើម្បីវិភាគ។",
    ],
  ],
  "yaml-statistics-analyzer": [
    [
      "Measure document count, line count, character length, UTF-8 byte size, and total AST nodes for a YAML stream.",
      "វាស់ចំនួនឯកសារ ចំនួនបន្ទាត់ ប្រវែងតួអក្សរ ទំហំបៃ UTF-8 និងចំនួនថ្នាំង AST សរុបសម្រាប់ស្ទ្រីម YAML។",
    ],
    [
      "Quantify payload footprint accurately before uploading configs to platforms with strict ConfigMap or API size quotas.",
      "វាស់ទំហំទិន្នន័យឱ្យបានច្បាស់ មុនផ្ទុកឯកសារកំណត់ទៅវេទិកាដែលមានដែនកំណត់ទំហំ ConfigMap ឬ API តឹងរ៉ឹង។",
    ],
    [
      "Use these metrics when budgeting storage limits, comparing before-and-after minification, or checking multi-byte UTF-8 overhead.",
      "ប្រើតួលេខទាំងនេះពេលគណនាដែនកំណត់ផ្ទុក ប្រៀបធៀបមុន និងក្រោយបង្រួម ឬពិនិត្យទំហំបៃ UTF-8 នៃអក្សរច្រើនបៃ។",
    ],
    [
      "Enter your YAML text in source, set version 1.2 or 1.1, and run to record documents, lines, characters, bytes, and nodes.",
      "បញ្ចូលអត្ថបទ YAML ក្នុង source កំណត់ version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីមើល documents, lines, characters, bytes និង nodes។",
    ],
    [
      "Verify whether a localized Kubernetes ConfigMap containing Khmer and emoji strings stays well below cluster size limits.",
      "ពិនិត្យថា Kubernetes ConfigMap ដែលមានអក្សរខ្មែរ និង emoji មានទំហំបៃ UTF-8 ទាបជាងដែនកំណត់របស់ cluster។",
    ],
    [
      "Track bytes separately from characters because non-ASCII text expands significantly in UTF-8 encoding.",
      "ពិនិត្យចំនួន bytes ដាច់ពី characters ព្រោះអត្ថបទក្រៅ ASCII ប្រើទំហំបៃច្រើនជាងក្នុងកូដអក្សរ UTF-8។",
    ],
    [
      "Aggregate statistics contain no secret values, making the JSON output safe to attach to capacity-planning tickets.",
      "ស្ថិតិសរុបមិនបង្ហាញតម្លៃសម្ងាត់ទេ ដូច្នេះលទ្ធផល JSON មានសុវត្ថិភាពសម្រាប់ភ្ជាប់ក្នុងសំបុត្រផែនការទំហំប្រព័ន្ធ។",
    ],
    "yaml-structure-analyzer",
    "core:nodes",
    [
      "The YAML stream contains more than 20,000 AST nodes, exceeding the in-browser statistics budget.",
      "ស្ទ្រីម YAML មានចំនួនថ្នាំង AST លើសពី 20,000 ថ្នាំង ដែលហួសដែនកំណត់ប្រមូលស្ថិតិក្នុងកម្មវិធីរុករក។",
    ],
    [
      "Split large generated exports into smaller document groups and sum their individual statistics reports.",
      "បំបែកឯកសារនាំចេញដ៏ធំជាក្រុមតូចៗ ហើយបូកសរុបតួលេខពីរបាយការណ៍ស្ថិតិនីមួយៗ។",
    ],
  ],
  "yaml-duplicate-key-finder": [
    [
      "Scan every mapping across all YAML documents without aborting on first error and list every repeated key with its offset.",
      "ស្កេន mapping ទាំងអស់ក្នុងឯកសារ YAML ដោយមិនឈប់ត្រឹមកំហុសដំបូង ហើយរាយសោស្ទួននីមួយៗជាមួយទីតាំង offset របស់វា។",
    ],
    [
      "Uncover silent configuration overrides where a later duplicate key quietly cancels out an earlier setting.",
      "រកឃើញការកំណត់ជាន់គ្នាដោយស្ងាត់ៗ ដែលសោស្ទួននៅខាងក្រោមលុបចោលតម្លៃការកំណត់នៅខាងលើដោយមិនដឹងខ្លួន។",
    ],
    [
      "Run this finder after merging branches, pasting blocks, or migrating legacy configs where duplicate entries easily creep in.",
      "ដំណើរការឧបករណ៍នេះក្រោយ merge សាខា បិទភ្ជាប់ប្លុក ឬផ្ទេរការកំណត់ចាស់ដែលងាយមានសោស្ទួនលេចឡើង។",
    ],
    [
      "Place the suspect YAML in source, select version 1.2 or 1.1, and run to inspect count and the duplicates list.",
      "ដាក់ YAML ដែលសង្ស័យក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីពិនិត្យ count និងបញ្ជី duplicates។",
    ],
    [
      "Detect two separate env blocks accidentally defined under the same Docker Compose service after resolving a git merge conflict.",
      "រកឃើញប្លុក env ពីរដែលបានកំណត់ច្រឡំក្រោមសេវា Docker Compose តែមួយ ក្រោយដោះស្រាយ git merge conflict។",
    ],
    [
      "Review both occurrences manually before deleting anything, because the earlier entry may hold values the later block omitted.",
      "ពិនិត្យសោស្ទួនទាំងពីរដោយដៃមុនលុប ព្រោះធាតុខាងលើអាចមានតម្លៃសំខាន់ដែលប្លុកខាងក្រោមមិនបានដាក់បញ្ចូល។",
    ],
    [
      "Duplicate keys can cause security-critical discrepancies when a validator inspects the first key while a runtime reads the last.",
      "សោស្ទួនអាចបង្កភាពខុសគ្នាផ្នែកសុវត្ថិភាព ពេលឧបករណ៍ពិនិត្យអានសោទីមួយ ប៉ុន្តែកម្មវិធីដំណើរការអានសោចុងក្រោយ។",
    ],
    "yaml-duplicate-key-remover",
    "core:collection",
    [
      "A mapping or sequence contains more than 2,000 entries, surpassing the per-collection analysis cap.",
      "mapping ឬ sequence មួយមានធាតុលើសពី 2,000 ធាតុ ដែលហួសដែនកំណត់ការវិភាគក្នុង collection តែមួយ។",
    ],
    [
      "Isolate the oversized mapping into smaller segments and check each section for repeated keys.",
      "បំបែក mapping ដែលមានទំហំធំពេកជាផ្នែកតូចៗ ហើយពិនិត្យសោស្ទួនលើផ្នែកនីមួយៗ។",
    ],
  ],
  "yaml-data-type-analyzer": [
    [
      "Inventory resolved YAML data types, explicit scalar tags, and concise root previews across every document in a stream.",
      "រាយប្រភេទទិន្នន័យ YAML ដែលបានបកស្រាយ, scalar tag ច្បាស់លាស់ និងការមើលជាមុននៃតម្លៃឫសក្នុងឯកសារនីមួយៗ។",
    ],
    [
      "Reveal implicit scalar typing surprises such as unquoted octal numbers, timestamps, nulls, or YAML 1.1 sexagesimal and boolean quirks.",
      "បង្ហាញការបម្លែងប្រភេទ scalar ដោយស្វ័យប្រវត្តិដែលមិនរំពឹងទុក ដូចជាលេខគោល ៨, timestamp, null ឬ boolean ក្នុង YAML 1.1។",
    ],
    [
      "Run this analyzer when switching parsers between YAML 1.1 and 1.2 or before generating typed code models.",
      "ដំណើរការឧបករណ៍វិភាគនេះពេលប្ដូរកម្មវិធីញែករវាង YAML 1.1 និង 1.2 ឬមុនបង្កើតគំរូកូដដែលមានប្រភេទទិន្នន័យ។",
    ],
    [
      "Paste your YAML into source, toggle version between 1.2 and 1.1 to compare resolution, and run to inspect types and tags.",
      "បិទភ្ជាប់ YAML ក្នុង source ប្ដូរ version រវាង 1.2 និង 1.1 ដើម្បីប្រៀបធៀបការបកស្រាយ រួចដំណើរការពិនិត្យ types និង tags។",
    ],
    [
      "Discover that country code NO and port string 0800 resolve differently between YAML 1.1 and YAML 1.2 before migrating a config loader.",
      "រកឃើញថាកូដប្រទេស NO និងលេខ 0800 ត្រូវបានបកស្រាយខុសគ្នារវាង YAML 1.1 និង 1.2 មុនប្ដូរកម្មវិធីផ្ទុកការកំណត់។",
    ],
    [
      "Quote identifiers, postal codes, and version strings whenever the type counts report unexpected integers, floats, or booleans.",
      "ដាក់សញ្ញាសម្រង់លើលេខសម្គាល់ កូដប្រៃសណីយ៍ និងលេខកំណែ ពេលរបាយការណ៍ប្រភេទបង្ហាញថាវាក្លាយជា integer, float ឬ boolean។",
    ],
    [
      "Inspect any explicit tags reported in the tags list because non-core tags may invoke constructors in unsafe downstream loaders.",
      "ពិនិត្យ tag ច្បាស់លាស់ទាំងអស់ក្នុងបញ្ជី tags ព្រោះ tag ក្រៅ core អាចដំណើរការ constructor ក្នុងកម្មវិធីផ្ទុកដែលគ្មានសុវត្ថិភាព។",
    ],
    "yaml-schema-generator",
    "core:budget",
    [
      "Alias references expand beyond the safe node, character, or alias count budget during value projection.",
      "សេចក្ដីយោង alias ពង្រីកលើសដែនកំណត់ចំនួនថ្នាំង តួអក្សរ ឬចំនួន alias ដែលមានសុវត្ថិភាពពេលបកស្រាយតម្លៃ។",
    ],
    [
      "Reduce nested alias fan-out or test a smaller document before projecting resolved scalar types.",
      "កាត់បន្ថយការពង្រីក alias ជាន់គ្នា ឬសាកល្បងឯកសារតូចជាងមុនបកស្រាយប្រភេទ scalar។",
    ],
  ],
  "yaml-indentation-checker": [
    [
      "Audit YAML indentation validity and list every line number that begins with an illegal tab character.",
      "ត្រួតពិនិត្យភាពត្រឹមត្រូវនៃការចូលបន្ទាត់ YAML និងរាយលេខបន្ទាត់ទាំងអស់ដែលចាប់ផ្ដើមដោយតួអក្សរ tab ខុសច្បាប់។",
    ],
    [
      "Distinguish spacing errors from other syntax problems so contributors can quickly clean mixed tab-and-space files.",
      "បែងចែកកំហុសការចូលបន្ទាត់ចេញពីបញ្ហាវាក្យសម្ពន្ធផ្សេង ដើម្បីឱ្យអ្នកកែអាចសម្អាតឯកសារដែលលាយ tab និងដកឃ្លាបានរហ័ស។",
    ],
    [
      "Use this checker whenever a file looks aligned on screen in an editor yet fails to parse due to invisible tabs.",
      "ប្រើឧបករណ៍ពិនិត្យនេះពេលឯកសារមើលទៅត្រង់ជួរលើអេក្រង់ ប៉ុន្តែញែកមិនបានដោយសារតួអក្សរ tab ដែលមើលមិនឃើញ។",
    ],
    [
      "Drop your YAML document into source, choose version 1.2 or 1.1, and run to examine valid status alongside tabLines.",
      "ដាក់ឯកសារ YAML ក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីពិនិត្យលទ្ធផល valid និងបញ្ជី tabLines។",
    ],
    [
      "Pinpoint every tab-indented line pasted from a wiki table into a Prometheus scrape configuration.",
      "កំណត់បន្ទាត់ទាំងអស់ដែលចូលបន្ទាត់ដោយ tab ក្រោយចម្លងពីតារាងវិគីចូលទៅក្នុងការកំណត់ Prometheus scrape។",
    ],
    [
      "Configure your code editor to insert spaces for YAML files so tab characters never re-enter committed configs.",
      "កំណត់កម្មវិធីសរសេរកូដរបស់អ្នកឱ្យប្រើដកឃ្លាជំនួស tab សម្រាប់ឯកសារ YAML ដើម្បីកុំឱ្យ tab កើតឡើងម្ដងទៀត។",
    ],
    [
      "Silent indentation shifts can move a security setting out of its intended block, so inspect parent scope after every fix.",
      "ការផ្លាស់ប្ដូរការចូលបន្ទាត់អាចរំកិលការកំណត់សុវត្ថិភាពចេញពីប្លុកគោលដៅ ដូច្នេះត្រូវពិនិត្យវិសាលភាពមេក្រោយកែរួច។",
    ],
    "yaml-indentation-fixer",
    "core:parse",
    [
      "Block indentation levels disagree with parent keys or sequences, preventing the YAML parser from determining structure.",
      "កម្រិតចូលបន្ទាត់ប្លុកមិនត្រូវគ្នានឹងសោមេ ឬ sequence ដែលធ្វើឱ្យកម្មវិធីញែក YAML មិនអាចកំណត់រចនាសម្ព័ន្ធបាន។",
    ],
    [
      "Replace leading tabs on the listed tabLines with spaces and align sibling entries to the exact same column.",
      "ជំនួស tab ខាងដើមលើបន្ទាត់ក្នុង tabLines ដោយដកឃ្លា ហើយតម្រឹមធាតុកម្រិតដូចគ្នាឱ្យនៅជួរឈរតែមួយ។",
    ],
  ],
  "yaml-anchor-and-alias-validator": [
    [
      "Verify every YAML anchor and alias across a stream for unresolved references, cyclic loops, and expansion budget overruns.",
      "ផ្ទៀងផ្ទាត់ YAML anchor និង alias ទាំងអស់ក្នុងស្ទ្រីម ដើម្បីរកសេចក្ដីយោងមិនបានប្រកាស រង្វង់ជុំវិញខ្លួន និងការពង្រីកលើសដែនកំណត់។",
    ],
    [
      "Audit alias graphs statically without allocating expanded objects, reporting exact issue types and byte offsets.",
      "ត្រួតពិនិត្យក្រាហ្វ alias ដោយមិនពង្រីកទិន្នន័យក្នុងអង្គចងចាំ ហើយរាយការណ៍ប្រភេទបញ្ហា និងទីតាំង offset ច្បាស់លាស់។",
    ],
    [
      "Use before deploying anchor-heavy Docker Compose, GitLab CI, or Kubernetes templates that share nested defaults.",
      "ប្រើមុនដាក់ពង្រាយ Docker Compose, GitLab CI ឬពុម្ព Kubernetes ដែលប្រើ anchor ច្រើនសម្រាប់ចែករំលែកតម្លៃលំនាំដើម។",
    ],
    [
      "Supply your YAML stream in source, pick version 1.2 or 1.1, and run to check valid and per-document alias issues.",
      "បញ្ចូលស្ទ្រីម YAML ក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីពិនិត្យលទ្ធផល valid និងបញ្ហា alias តាមឯកសារ។",
    ],
    [
      "Confirm that a shared CI job template defines &base_job before every *base_job alias and contains no self-referencing cycle.",
      "បញ្ជាក់ថាពុម្ព CI job រួមប្រកាស &base_job មុនសេចក្ដីយោង *base_job ទាំងអស់ ហើយគ្មានរង្វង់យោងត្រឡប់មកខ្លួនឯង។",
    ],
    [
      "Keep anchor scopes localized to a single document because YAML aliases cannot reference anchors declared in an earlier document.",
      "រក្សាវិសាលភាព anchor ក្នុងឯកសារតែមួយ ព្រោះ YAML alias មិនអាចយោងទៅ anchor ដែលប្រកាសក្នុងឯកសារមុនបានទេ។",
    ],
    [
      "Treat budget warnings seriously because exponential alias nesting can exhaust memory in servers that expand YAML eagerly.",
      "យកចិត្តទុកដាក់លើការព្រមាន budget ព្រោះការជាន់ alias ជាស្វ័យគុណអាចធ្វើឱ្យអស់អង្គចងចាំលើម៉ាស៊ីនមេដែលពង្រីក YAML។",
    ],
    "yaml-anchor-resolver",
    "core:cycle",
    [
      "An alias points back to an enclosing anchor, forming a recursive loop that cannot be expanded into finite data.",
      "alias យោងត្រឡប់ទៅ anchor ដែលគ្របដណ្ដប់ខ្លួនវា បង្កើតជារង្វង់ដដែលៗដែលមិនអាចពង្រីកជាទិន្នន័យមានកំណត់បាន។",
    ],
    [
      "Break the circular reference by moving shared defaults into an independent sibling anchor declared before its aliases.",
      "បំបែកសេចក្ដីយោងជារង្វង់ ដោយផ្លាស់ទីតម្លៃលំនាំដើមរួមទៅ anchor ឯករាជ្យដែលប្រកាសមុន alias ទាំងអស់។",
    ],
  ],
};
