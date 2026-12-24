import type { YamlGuide } from "../guide";

export const processing: Record<string, YamlGuide> = {
  "yaml-diff-checker": [
    [
      "Compare two YAML documents or streams semantically and output a unified-style textual diff grouped by JSONPath hunks.",
      "ប្រៀបធៀបឯកសារ ឬស្ទ្រីម YAML ពីរតាមអត្ថន័យទិន្នន័យ ហើយបញ្ចេញលទ្ធផល diff ជាអត្ថបទដែលដាក់ក្រុមតាមផ្លូវ JSONPath។",
    ],
    [
      "Spotlight real value additions, removals, edits, and scalar type flips without noise from reordered keys or whitespace tweaks.",
      "បង្ហាញការបន្ថែម ការលុប ការកែប្រែ និងការប្ដូរប្រភេទ scalar ពិតប្រាកដ ដោយគ្មានភាពរំខានពីការប្ដូរលំដាប់សោ ឬដកឃ្លា។",
    ],
    [
      "Use this diff checker during pull requests or release audits when two YAML files look different line-by-line due to reformatting.",
      "ប្រើឧបករណ៍ពិនិត្យ diff នេះពេលពិនិត្យ pull request ឬសវនកម្មការចេញផ្សាយ នៅពេលឯកសារ YAML ពីរខុសបន្ទាត់គ្នាដោយសារការរៀបទម្រង់។",
    ],
    [
      "Paste the baseline YAML into source, choose version, place the revised YAML into other, and inspect the generated path-based diff.",
      "បិទភ្ជាប់ YAML គោលក្នុង source ជ្រើស version ដាក់ YAML ដែលបានកែក្នុង other រួចពិនិត្យលទ្ធផល diff តាមផ្លូវដែលបានបង្កើត។",
    ],
    [
      "Catch a subtle port change from integer 8080 to string '8080' alongside an added key in an updated deployment configuration.",
      "រកឃើញការផ្លាស់ប្ដូរល្អិតល្អន់នៃ port ពីលេខគត់ 8080 ទៅខ្សែអក្សរ '8080' រួមជាមួយសោថ្មីក្នុងការកំណត់ដាក់ពង្រាយ។",
    ],
    [
      "Check the truncated flag on large diffs because output caps at 200 reported changes to keep browser inspection responsive.",
      "ពិនិត្យទង់ truncated លើ diff ធំៗ ព្រោះលទ្ធផលកំណត់ត្រឹម ២០០ ការផ្លាស់ប្ដូរ ដើម្បីរក្សាល្បឿនពិនិត្យក្នុងកម្មវិធីរុករក។",
    ],
    [
      "Diff lines display before-and-after values verbatim up to 200 characters, so redact rotated secrets before pasting output into tickets.",
      "បន្ទាត់ diff បង្ហាញតម្លៃមុន និងក្រោយតាមអក្សរដើមដល់ ២០០ តួអក្សរ ដូច្នេះសូមបិទបាំងព័ត៌មានសម្ងាត់មុនដាក់លទ្ធផលក្នុងរបាយការណ៍។",
    ],
    "yaml-semantic-comparison",
    "core:parse",
    [
      "Either source or other fails YAML parsing due to malformed indentation, duplicate keys, or broken flow syntax.",
      "source ឬ other មិនអាចញែកជា YAML បាន ដោយសារការចូលបន្ទាត់ខុស សោស្ទួន ឬវាក្យសម្ពន្ធ flow ខូច។",
    ],
    [
      "Repair the reported syntax error in the affected input pane and run the diff comparison again.",
      "ជួសជុលកំហុសវាក្យសម្ពន្ធដែលបានរាយការណ៍ក្នុងប្រអប់បញ្ចូលដែលមានបញ្ហា រួចប្រៀបធៀប diff ម្ដងទៀត។",
    ],
  ],
  "yaml-semantic-comparison": [
    [
      "Evaluate whether two YAML payloads represent the exact same typed data model and return a structured JSON equivalence report.",
      "វាយតម្លៃថាតើទិន្នន័យ YAML ពីរតំណាងឱ្យគំរូទិន្នន័យតាមប្រភេទដូចគ្នាបេះបិទឬទេ ហើយផ្ដល់របាយការណ៍ភាពសមមូលជា JSON។",
    ],
    [
      "Verify data-model parity after formatting, key sorting, or anchor resolution while still flagging sequence reordering and type drift.",
      "ផ្ទៀងផ្ទាត់ភាពដូចគ្នានៃគំរូទិន្នន័យក្រោយការរៀបទម្រង់ តម្រៀបសោ ឬពន្លា anchor ខណៈនៅតែចាប់ការប្ដូរលំដាប់ sequence និងប្រភេទទិន្នន័យ។",
    ],
    [
      "Reach for semantic comparison when confirming that a refactored or minified YAML file preserves 100% of its runtime meaning.",
      "ប្រើការប្រៀបធៀបតាមអត្ថន័យនេះ ពេលចង់បញ្ជាក់ថាឯកសារ YAML ដែលបានកែទម្រង់ ឬបង្រួមនៅតែរក្សាអត្ថន័យដំណើរការ 100%។",
    ],
    [
      "Enter the first document in source, pick the scalar resolution version, paste the second document into other, and read the equal boolean and changes array.",
      "បញ្ចូលឯកសារទីមួយក្នុង source ជ្រើស version បកស្រាយ scalar បិទភ្ជាប់ឯកសារទីពីរក្នុង other រួចអានតម្លៃ equal និងបញ្ជី changes។",
    ],
    [
      "Prove that mapping {a: 1, b: false} equals {b: false, a: 1} while detecting that sequence [a, b] differs from [b, a].",
      "បញ្ជាក់ថា mapping {a: 1, b: false} សមមូលនឹង {b: false, a: 1} ខណៈចាប់បានថា sequence [a, b] ខុសពី [b, a]។",
    ],
    [
      "Keep both inputs on the same YAML version when checking refactoring parity so 1.1 legacy booleans do not cause false mismatches.",
      "ប្រើ YAML version ដូចគ្នាសម្រាប់ប្រៀបធៀបការកែទម្រង់ ដើម្បីកុំឱ្យ boolean ជំនាន់ 1.1 បង្កភាពខុសគ្នាបញ្ឆោត។",
    ],
    [
      "Structured change entries include before and after snippets from both inputs, so avoid attaching raw comparison JSON to public issues.",
      "ធាតុផ្លាស់ប្ដូរក្នុងរបាយការណ៍ JSON មានបំណែកតម្លៃមុន និងក្រោយពីឯកសារទាំងពីរ ដូច្នេះកុំភ្ជាប់វាក្នុងបញ្ហាសាធារណៈដោយមិនពិនិត្យ។",
    ],
    "yaml-diff-checker",
    "core:parse",
    [
      "One of the compared YAML inputs contains invalid syntax, unresolved aliases, or broken quoting that halts model resolution.",
      "ទិន្នន័យ YAML មួយក្នុងចំណោមពីរមានវាក្យសម្ពន្ធមិនត្រឹមត្រូវ alias ដែលគ្មាន anchor ឬសញ្ញាសម្រង់ខូចដែលបញ្ឈប់ការបកស្រាយ។",
    ],
    [
      "Validate both source and other individually, resolve the highlighted syntax issue, and rerun the equivalence check.",
      "ផ្ទៀងផ្ទាត់ source និង other ដាច់ដោយឡែក កែបញ្ហាវាក្យសម្ពន្ធដែលបានបង្ហាញ រួចដំណើរការការពិនិត្យភាពសមមូលម្ដងទៀត។",
    ],
  ],
  "yaml-merge": [
    [
      "Combine two single-document YAML inputs using deep mapping merge, full replacement, array append, or identifier-based by-key array merging.",
      "ផ្សំឯកសារ YAML ទោលពីរដោយប្រើការផ្សំ mapping ជ្រៅ ការជំនួសទាំងស្រុង ការបន្ថែមចុង array ឬការផ្សំធាតុ array តាមសោសម្គាល់ by-key។",
    ],
    [
      "Layer configuration overrides predictably across nested maps and keyed lists of records without losing untouched sibling properties.",
      "ដាក់ស្រទាប់ការកំណត់ជំនួសយ៉ាងច្បាស់លាស់លើ mapping ជាន់ក្នុង និងបញ្ជីកំណត់ត្រាមានសោ ដោយមិនបាត់បង់លក្ខណៈសម្បត្តិជុំវិញ។",
    ],
    [
      "Turn to YAML Merge whenever base and overlay files need explicit array handling such as appending items or merging services by id.",
      "ប្រើ YAML Merge នៅពេលឯកសារមូលដ្ឋាន និងឯកសារជំនួសត្រូវការការគ្រប់គ្រង array ជាក់លាក់ ដូចជាបន្ថែមធាតុ ឬផ្សំសេវាតាម id។",
    ],
    [
      "Paste the base YAML in source, choose version, supply the override YAML in other, pick strategy (deep, replace, append, or by-key), set key for by-key arrays, and merge.",
      "បិទភ្ជាប់ YAML មូលដ្ឋានក្នុង source ជ្រើស version ផ្ដល់ YAML ជំនួសក្នុង other ជ្រើស strategy (deep, replace, append ឬ by-key) កំណត់ key សម្រាប់ by-key រួចផ្សំ។",
    ],
    [
      "Merge an overlay list of service objects by id so the existing web service gains active: true while worker is appended cleanly.",
      "ផ្សំបញ្ជីសេវាជំនួសតាម id ដើម្បីឱ្យសេវា web ដែលមានស្រាប់ទទួលបាន active: true ខណៈសេវា worker ត្រូវបន្ថែមយ៉ាងស្អាត។",
    ],
    [
      "Verify whether arrays should overwrite (deep), concatenate (append), or coalesce matching objects (by-key) before applying overrides in production.",
      "ផ្ទៀងផ្ទាត់ថា array គួរតែជំនួស (deep), តភ្ជាប់បន្ថែម (append) ឬផ្សំ object ដែលមានសោដូចគ្នា (by-key) មុនអនុវត្តលើប្រព័ន្ធផលិតកម្ម។",
    ],
    [
      "Merging untrusted overlays can silently override security flags like tls or privileged, so inspect the resulting diff before deploying.",
      "ការផ្សំឯកសារជំនួសដែលមិនទុកចិត្តអាចប្ដូរទង់សុវត្ថិភាពដូចជា tls ឬ privileged ដោយស្ងាត់ៗ សូមពិនិត្យ diff មុនដាក់ពង្រាយ។",
    ],
    "yaml-environment-config-generator",
    "core:mergeKey",
    [
      "In by-key mode, an array element is not a mapping, lacks the configured identifier key, uses a non-scalar key, or duplicates an identifier within one array.",
      "ក្នុងរបៀប by-key ធាតុ array មួយមិនមែនជា mapping, ខ្វះសោសម្គាល់ដែលបានកំណត់, ប្រើសោមិនមែន scalar ឬមានសោស្ទួនក្នុងបញ្ជីតែមួយ។",
    ],
    [
      "Give every record in each merged array a unique string or numeric value for key, or switch strategy to deep or append.",
      "ផ្ដល់តម្លៃខ្សែអក្សរ ឬលេខមិនស្ទួនសម្រាប់ key លើគ្រប់កំណត់ត្រាក្នុង array នីមួយៗ ឬប្ដូរ strategy ទៅ deep ឬ append។",
    ],
  ],
  "yaml-splitter": [
    [
      "Split a multi-document YAML stream delimited by --- markers into standalone individual documents with comment preservation.",
      "បំបែកស្ទ្រីម YAML ច្រើនឯកសារដែលខណ្ឌដោយសញ្ញា --- ទៅជាឯកសារដាច់ដោយឡែកនីមួយៗ ដោយរក្សាមតិយោបល់។",
    ],
    [
      "Isolate individual resources or profile blocks from a combined bundle so each piece can be inspected, edited, or saved on its own.",
      "ញែកធនធាន ឬប្លុក profile នីមួយៗចេញពីកញ្ចប់រួម ដើម្បីឱ្យផ្នែកនីមួយៗអាចពិនិត្យ កែសម្រួល ឬរក្សាទុកដាច់ដោយឡែក។",
    ],
    [
      "Open the splitter when a rendered Helm chart or Kubernetes export bundles dozens of objects into one long YAML file.",
      "បើកឧបករណ៍បំបែកនេះ នៅពេលលទ្ធផល Helm chart ឬឯកសារនាំចេញ Kubernetes ផ្ដុំធនធានរាប់សិបក្នុងឯកសារ YAML វែងតែមួយ។",
    ],
    [
      "Paste the multi-document YAML stream into source, choose the parsing version, and run to view the document count and each separated YAML block.",
      "បិទភ្ជាប់ស្ទ្រីម YAML ច្រើនឯកសារក្នុង source ជ្រើស version សម្រាប់ការញែក រួចដំណើរការដើម្បីមើលចំនួនឯកសារ និងប្លុក YAML នីមួយៗ។",
    ],
    [
      "Break a combined manifest containing a Deployment, Service, and trailing null document into discrete reviewable YAML snippets.",
      "បំបែកឯកសាររួមដែលមាន Deployment, Service និងឯកសារ null ខាងចុង ទៅជាបំណែក YAML ដាច់ដោយឡែកងាយពិនិត្យ។",
    ],
    [
      "Remember that YAML anchors do not cross document boundaries, so every separated document remains independently parseable.",
      "ចងចាំថា YAML anchor មិនឆ្លងព្រំដែនឯកសារទេ ដូច្នេះឯកសារនីមួយៗក្រោយបំបែកនៅតែអាចញែកដាច់ដោយឡែកបានពេញលេញ។",
    ],
    [
      "Splitting helps isolate Secret manifests from public Deployment specs so sensitive documents can be removed before sharing.",
      "ការបំបែកជួយញែកឯកសារ Secret ចេញពី Deployment សាធារណៈ ដើម្បីអាចដកឯកសាររសើបចេញមុនចែករំលែក។",
    ],
    "yaml-multi-document-processor",
    "core:parse",
    [
      "A misplaced --- marker, invalid indentation, or malformed block inside one document prevents the stream parser from separating documents.",
      "សញ្ញា --- ដាក់ខុសទីតាំង ការចូលបន្ទាត់មិនត្រឹមត្រូវ ឬប្លុកខូចក្នុងឯកសារមួយ បានរារាំងកម្មវិធីញែកមិនឱ្យបំបែកស្ទ្រីមបាន។",
    ],
    [
      "Fix the syntax error at the indicated line and column, keeping --- document separators at column zero, then split again.",
      "ជួសជុលកំហុសវាក្យសម្ពន្ធត្រង់បន្ទាត់ និងជួរឈរដែលបានបង្ហាញ ដោយដាក់ --- នៅជួរឈរសូន្យ រួចបំបែកម្ដងទៀត។",
    ],
  ],
  "yaml-flattener": [
    [
      "Collapse nested YAML mappings and sequences into a single-level key-value mapping keyed by dot, slash, or bracket paths.",
      "បង្រួម YAML mapping និង sequence ជាន់ក្នុងទៅជា mapping មួយកម្រិត ដែលប្រើផ្លូវទម្រង់ dot, slash ឬ bracket ជាសោ។",
    ],
    [
      "Translate deep hierarchical settings into flat leaf-path pairs suited for tabular audits, property comparisons, or key-value stores.",
      "បម្លែងការកំណត់ឋានានុក្រមជ្រៅទៅជាគូផ្លូវស្លឹករាបស្មើ សមស្របសម្រាប់សវនកម្មតារាង ការប្រៀបធៀបលក្ខណៈសម្បត្តិ ឬឃ្លាំង key-value។",
    ],
    [
      "Use flattening when comparing deep configs in spreadsheets or preparing path-indexed entries for a later unflattening round-trip.",
      "ប្រើការធ្វើឱ្យរាបស្មើនេះ ពេលប្រៀបធៀបការកំណត់ជាន់ជ្រៅក្នុងសៀវភៅបញ្ជី ឬរៀបចំធាតុតាមផ្លូវសម្រាប់បម្លែងត្រឡប់វិញពេលក្រោយ។",
    ],
    [
      "Insert your nested YAML in source, select version, pick dot, slash, or bracket in style, and generate the flattened mapping.",
      "បញ្ចូល YAML ជាន់ក្នុងក្នុង source ជ្រើស version ជ្រើស dot, slash ឬ bracket ក្នុង style រួចបង្កើត mapping រាបស្មើ។",
    ],
    [
      'Flatten shop.regions [eu, asia] into "$.shop.regions[0]": eu and "$.shop.regions[1]": asia, or encode keys with / in slash style.',
      'បង្រួម shop.regions [eu, asia] ទៅជា "$.shop.regions[0]": eu និង "$.shop.regions[1]": asia ឬបម្លែងសោដែលមាន / ក្នុងទម្រង់ slash។',
    ],
    [
      "Record which style (dot, slash, or bracket) you chose because YAML Unflattener requires the exact matching notation to rebuild the tree.",
      "កត់ត្រាទម្រង់ style (dot, slash ឬ bracket) ដែលបានជ្រើស ព្រោះ YAML Unflattener ត្រូវការទម្រង់ដូចគ្នាដើម្បីសង់មែកធាងឡើងវិញ។",
    ],
    [
      "Flattening preserves every scalar value in plain view under full path keys, so mask sensitive leaf values before exporting tables.",
      "ការធ្វើឱ្យរាបស្មើរក្សាគ្រប់តម្លៃ scalar ឱ្យឃើញច្បាស់ក្រោមសោផ្លូវពេញ ដូច្នេះសូមបិទបាំងតម្លៃស្លឹករសើបមុននាំចេញតារាង។",
    ],
    "yaml-unflattener",
    "core:parse",
    [
      "Malformed YAML syntax, invalid indentation, or an unresolved alias in source stopped the flattener from traversing the document.",
      "វាក្យសម្ពន្ធ YAML ខុសទម្រង់ ការចូលបន្ទាត់ខូច ឬ alias គ្មាន anchor ក្នុង source បានបញ្ឈប់ការដើរឆ្លងឯកសារដើម្បីបង្រួម។",
    ],
    [
      "Correct the syntax issue reported at line and column in source and rerun the flattening step.",
      "កែបញ្ហាវាក្យសម្ពន្ធដែលបានរាយការណ៍តាមបន្ទាត់ និងជួរឈរក្នុង source រួចដំណើរការការបង្រួមម្ដងទៀត។",
    ],
  ],
  "yaml-unflattener": [
    [
      "Rebuild nested YAML mappings and contiguous sequences from a flat mapping of dot, slash, or bracket path keys.",
      "សង់ YAML mapping និង sequence ជាន់ក្នុងឡើងវិញពី mapping រាបស្មើដែលប្រើសោផ្លូវទម្រង់ dot, slash ឬ bracket។",
    ],
    [
      "Restore human-readable hierarchical YAML after editing flattened configuration rows or importing path-keyed key-value exports.",
      "ស្ដារ YAML ឋានានុក្រមងាយអានឡើងវិញ ក្រោយកែសម្រួលជួរការកំណត់រាបស្មើ ឬនាំចូលទិន្នន័យ key-value ដែលប្រើសោជាផ្លូវ។",
    ],
    [
      "Choose unflattening after modifying flattened properties when you need structured nested YAML back for your application runtime.",
      "ជ្រើសការសង់រចនាសម្ព័ន្ធឡើងវិញបន្ទាប់ពីកែលក្ខណៈសម្បត្តិរាបស្មើ នៅពេលអ្នកត្រូវការ YAML ជាន់ក្នុងត្រឡប់ទៅកម្មវិធីដំណើរការ។",
    ],
    [
      "Paste the flat path-keyed YAML mapping into source, pick version, select the matching dot, slash, or bracket notation in style, and run.",
      "បិទភ្ជាប់ YAML mapping រាបស្មើក្នុង source ជ្រើស version ជ្រើសទម្រង់ dot, slash ឬ bracket ដែលត្រូវគ្នាក្នុង style រួចដំណើរការ។",
    ],
    [
      'Reconstruct a nested a/b.items boolean sequence from slash-encoded keys "/a~1b/items/#0": true and "/a~1b/items/#1": false.',
      'សង់បញ្ជី boolean ជាន់ក្នុង a/b.items ឡើងវិញពីសោទម្រង់ slash "/a~1b/items/#0": true និង "/a~1b/items/#1": false។',
    ],
    [
      "Keep array indices zero-based and consecutive (0, 1, 2) without gaps so every sequence materializes cleanly without path conflicts.",
      "រក្សាសន្ទស្សន៍ array ចាប់ពីសូន្យ និងបន្តបន្ទាប់គ្នា (0, 1, 2) ដោយគ្មានចន្លោះ ដើម្បីឱ្យគ្រប់ sequence សង់ឡើងវិញដោយគ្មានជម្លោះផ្លូវ។",
    ],
    [
      "Validate reconstructed configs before deployment because a typo in a flattened path key silently creates an unexpected nested branch.",
      "ផ្ទៀងផ្ទាត់ការកំណត់ដែលសង់ឡើងវិញមុនដាក់ពង្រាយ ព្រោះកំហុសអក្ខរាវិរុទ្ធក្នុងសោផ្លូវអាចបង្កើតសាខាជាន់ក្នុងដែលមិនចង់បាន។",
    ],
    "yaml-flattener",
    "core:pathConflict",
    [
      "Two flat keys disagree on a shared parent type (scalar vs container or object vs array), or an array skips indices such as 0 and 2.",
      "សោរាបស្មើពីរផ្ទុយគ្នាលើប្រភេទថ្នាំងមេរួម (scalar ទល់នឹង container ឬ object ទល់នឹង array) ឬ array រំលងសន្ទស្សន៍ដូចជា 0 និង 2។",
    ],
    [
      "Resolve conflicting parent-child paths, ensure every sequence starts at 0 without gaps, and verify that style matches the key notation.",
      "ដោះស្រាយជម្លោះផ្លូវមេ និងកូន ធានាថាគ្រប់ sequence ចាប់ពី 0 គ្មានចន្លោះ និងផ្ទៀងផ្ទាត់ថា style ត្រូវនឹងទម្រង់សោ។",
    ],
  ],
  "yaml-duplicate-key-remover": [
    [
      "Eliminate repeated mapping keys across every YAML document while letting you choose whether the first or last entry survives.",
      "លុបសោ mapping ដែលស្ទួនគ្នានៅគ្រប់ឯកសារ YAML ដោយអនុញ្ញាតឱ្យអ្នកជ្រើសរើសរក្សាធាតុដំបូង ឬធាតុចុងក្រោយ។",
    ],
    [
      "Repair non-compliant YAML files that trigger silent overwrites or strict-parser rejections due to accidental duplicate properties.",
      "ជួសជុលឯកសារ YAML មិនស្របស្តង់ដារដែលបង្កការជំនួសដោយស្ងាត់ៗ ឬការបដិសេធពីកម្មវិធីញែកតឹងរ៉ឹងដោយសារសោស្ទួនដោយចៃដន្យ។",
    ],
    [
      "Run duplicate key cleanup right after YAML Duplicate Key Finder identifies colliding properties inside a hand-merged configuration.",
      "ដំណើរការការសម្អាតសោស្ទួនភ្លាមៗ ក្រោយពេល YAML Duplicate Key Finder រកឃើញលក្ខណៈសម្បត្តិជាន់គ្នាក្នុងឯកសារដែលផ្សំដោយដៃ។",
    ],
    [
      "Paste the YAML with repeated keys into source, set version, select first or last in keep to choose precedence, and run cleanup.",
      "បិទភ្ជាប់ YAML ដែលមានសោស្ទួនក្នុង source កំណត់ version ជ្រើស first ឬ last ក្នុង keep ដើម្បីកំណត់អាទិភាព រួចដំណើរការសម្អាត។",
    ],
    [
      "Deduplicate a config block declaring port: 8080 followed by port: 8181 by selecting last when mimicking last-write-wins parsers.",
      "លុបភាពស្ទួនក្នុងប្លុកកំណត់ដែលប្រកាស port: 8080 ហើយបន្តដោយ port: 8181 ដោយជ្រើស last ដើម្បីឱ្យដូចកម្មវិធីញែកយកតម្លៃចុងក្រោយ។",
    ],
    [
      "Compare the removed count and output diff before committing so you never accidentally discard the intended override value.",
      "ពិនិត្យចំនួនសោដែលបានលុប និងភាពខុសគ្នាលទ្ធផលមុន commit ដើម្បីកុំឱ្យលុបចោលតម្លៃជំនួសដែលអ្នកចង់រក្សាដោយអចេតនា។",
    ],
    [
      "Duplicate keys can hide conflicting security policies depending on parser precedence, so inspect both removed and retained values closely.",
      "សោស្ទួនអាចលាក់គោលការណ៍សុវត្ថិភាពដែលផ្ទុយគ្នាតាមអាទិភាពកម្មវិធីញែក ដូច្នេះសូមពិនិត្យទាំងតម្លៃដែលលុប និងតម្លៃដែលរក្សា។",
    ],
    "yaml-duplicate-key-finder",
    "core:parse",
    [
      "Beyond duplicate keys, the document has broken indentation, unclosed quotes, or invalid YAML syntax that prevents AST construction.",
      "ក្រៅពីសោស្ទួន ឯកសារមានការចូលបន្ទាត់ខូច សញ្ញាសម្រង់មិនបិទ ឬវាក្យសម្ពន្ធ YAML មិនត្រឹមត្រូវដែលរារាំងការបង្កើត AST។",
    ],
    [
      "Fix the syntax error at the reported line and column first, then rerun duplicate key removal.",
      "ជួសជុលកំហុសវាក្យសម្ពន្ធត្រង់បន្ទាត់ និងជួរឈរដែលបានរាយការណ៍ជាមុន រួចដំណើរការការលុបសោស្ទួនម្ដងទៀត។",
    ],
  ],
  "yaml-escape": [
    [
      "Encode arbitrary raw plain text into a single safe double-quoted YAML scalar string with every control and indicator character escaped.",
      "បម្លែងអត្ថបទធម្មតាណាមួយទៅជាខ្សែអក្សរ YAML scalar ក្នុងសញ្ញាសម្រង់ទ្វេតែមួយ ដោយ escape គ្រប់តួអក្សរបញ្ជា និងសញ្ញាពិសេស។",
    ],
    [
      "Prepare multiline snippets, colons, hashes, quotes, or document markers for safe insertion into any YAML value slot.",
      "រៀបចំអត្ថបទច្រើនបន្ទាត់ សញ្ញា : សញ្ញា # សញ្ញាសម្រង់ ឬសញ្ញា --- ដើម្បីបញ្ចូលក្នុងតម្លៃ YAML ណាមួយដោយសុវត្ថិភាព។",
    ],
    [
      "Use YAML escaping whenever embedding raw log lines, shell commands, or user text into a single-line YAML property without syntax surprises.",
      "ប្រើការ escape YAML នៅពេលបង្កប់បន្ទាត់ log, ពាក្យបញ្ជា shell ឬអត្ថបទអ្នកប្រើក្នុងវាល YAML មួយបន្ទាត់ដោយមិនឱ្យខូចវាក្យសម្ពន្ធ។",
    ],
    [
      "Paste the raw literal text you want encoded into source and run to obtain a single-line double-quoted YAML string scalar.",
      "បិទភ្ជាប់អត្ថបទដើមដែលអ្នកចង់បម្លែងក្នុង source រួចដំណើរការដើម្បីទទួលបាន YAML string scalar ក្នុងសញ្ញាសម្រង់ទ្វេមួយបន្ទាត់។",
    ],
    [
      "Escape text containing --- markers, &anchor tokens, double quotes, and newlines so YAML parsers read it strictly as plain string data.",
      "escape អត្ថបទដែលមានសញ្ញា ---, &anchor, សញ្ញាសម្រង់ទ្វេ និងចុងបន្ទាត់ ដើម្បីឱ្យកម្មវិធីញែក YAML អានវាជាខ្សែអក្សរសុទ្ធ។",
    ],
    [
      "Consider a literal block scalar (|) instead of a double-quoted string if humans will frequently edit long multiline scripts in YAML.",
      "គួរពិចារណាប្រើ block scalar (|) ជំនួសខ្សែអក្សរក្នុងសញ្ញាសម្រង់ទ្វេ បើមនុស្សត្រូវកែសម្រួលស្គ្រីបច្រើនបន្ទាត់វែងៗក្នុង YAML ញឹកញាប់។",
    ],
    [
      "Escaping prevents YAML syntax injection when embedding untrusted text, but downstream shells or SQL engines still require their own escaping.",
      "ការ escape ការពារការចាក់បញ្ចូលវាក្យសម្ពន្ធ YAML ពេលបង្កប់អត្ថបទមិនទុកចិត្ត ប៉ុន្តែ shell ឬ SQL ខាងក្រោមនៅតែត្រូវការ escape ផ្ទាល់ខ្លួន។",
    ],
    "yaml-unescape",
    "core:size",
    [
      "The raw input text or its escaped double-quoted representation exceeds the browser workspace character budget.",
      "អត្ថបទបញ្ចូលដើម ឬទម្រង់ក្នុងសញ្ញាសម្រង់ទ្វេក្រោយ escape លើសដែនកំណត់ចំនួនតួអក្សររបស់ផ្ទាំងការងារក្នុងកម្មវិធីរុករក។",
    ],
    [
      "Shorten the text payload or split large multiline documents into smaller segments before escaping.",
      "បង្រួមទំហំអត្ថបទ ឬបំបែកឯកសារច្រើនបន្ទាត់ធំៗជាផ្នែកតូចៗមុនដំណើរការ escape។",
    ],
  ],
  "yaml-unescape": [
    [
      "Decode a single YAML string scalar—double-quoted, single-quoted, or block style—back into its exact raw plain text.",
      "បកកូដ YAML string scalar តែមួយ ទាំងសញ្ញាសម្រង់ទ្វេ សញ្ញាសម្រង់ទោល ឬទម្រង់ block ត្រឡប់ទៅជាអត្ថបទដើមពិតប្រាកដ។",
    ],
    [
      "Recover real newlines, tabs, Unicode characters, and literal quotes from escaped YAML strings for reading or reuse.",
      "ស្ដារចុងបន្ទាត់ tab តួអក្សរ Unicode និងសញ្ញាសម្រង់ពិតប្រាកដពីខ្សែអក្សរ YAML ដែលបាន escape សម្រាប់អាន ឬប្រើឡើងវិញ។",
    ],
    [
      "Reach for unescaping when inspecting a densely escaped YAML string containing \\n, \\t, or \\uXXXX sequences copied from a config file.",
      "ប្រើការ unescape ពេលពិនិត្យខ្សែអក្សរ YAML ដែលមាន \\n, \\t ឬ \\uXXXX ច្រើន ដែលបានចម្លងចេញពីឯកសារកំណត់។",
    ],
    [
      "Paste one YAML string scalar into source, pick the YAML version for scalar parsing, and run to extract the decoded plain text.",
      "បិទភ្ជាប់ YAML string scalar តែមួយក្នុង source ជ្រើស version របស់ YAML សម្រាប់ការញែក scalar រួចដំណើរការដើម្បីទទួលអត្ថបទដើម។",
    ],
    [
      'Decode "shop\\nstore\\t\\u1780" into two readable lines containing a tab character and the Khmer letter ក.',
      'បកកូដ "shop\\nstore\\t\\u1780" ទៅជាអត្ថបទពីរបន្ទាត់ងាយអានដែលមានតួអក្សរ tab និងអក្សរខ្មែរ ក។',
    ],
    [
      "Copy only the scalar token itself (including its surrounding quotes) rather than the full key: value line when unescaping.",
      "ចម្លងតែតម្លៃ scalar ផ្ទាល់ (រួមទាំងសញ្ញាសម្រង់ជុំវិញវា) ជំនួសឱ្យបន្ទាត់ key: value ទាំងមូលនៅពេលបកកូដ។",
    ],
    [
      "Decoded text can reveal embedded shell commands, control characters, or hidden lines, so inspect the result carefully before executing it.",
      "អត្ថបទក្រោយបកកូដអាចបង្ហាញពាក្យបញ្ជា shell តួអក្សរបញ្ជា ឬបន្ទាត់លាក់ ដូច្នេះសូមពិនិត្យលទ្ធផលឱ្យច្បាស់មុនប្រតិបត្តិ។",
    ],
    "yaml-escape",
    "core:stringScalar",
    [
      "The input parses as a mapping, sequence, number, boolean, null, or multi-document stream instead of a single YAML string scalar.",
      "ទិន្នន័យបញ្ចូលញែកបានជា mapping, sequence, លេខ, boolean, null ឬស្ទ្រីមច្រើនឯកសារ ជំនួសឱ្យ YAML string scalar តែមួយ។",
    ],
    [
      'Pass a single YAML string value such as "line 1\\nline 2" without a surrounding mapping key or extra --- documents.',
      'បញ្ចូលតម្លៃខ្សែអក្សរ YAML តែមួយដូចជា "line 1\\nline 2" ដោយគ្មានសោ mapping ជុំវិញ ឬឯកសារ --- បន្ថែម។',
    ],
  ],
  "yaml-multi-document-processor": [
    [
      "Join, validate, or reverse documents across multi-document YAML streams delimited by --- markers in one workspace.",
      "ភ្ជាប់ ផ្ទៀងផ្ទាត់ ឬបញ្ច្រាសលំដាប់ឯកសារនៅទូទាំងស្ទ្រីម YAML ច្រើនឯកសារដែលខណ្ឌដោយសញ្ញា --- ក្នុងផ្ទាំងការងារតែមួយ។",
    ],
    [
      "Manage multi-manifest streams cleanly by appending additional documents, checking every root node type, or inverting application order.",
      "គ្រប់គ្រងស្ទ្រីមឯកសារច្រើនផ្នែកយ៉ាងស្អាត ដោយបន្ថែមឯកសារផ្សេង ពិនិត្យប្រភេទឫសនីមួយៗ ឬបញ្ច្រាសលំដាប់អនុវត្ត។",
    ],
    [
      "Use this processor when assembling deployment bundles from separate files, checking stream integrity, or reversing teardown order.",
      "ប្រើឧបករណ៍ដំណើរការនេះ ពេលផ្គុំកញ្ចប់ដាក់ពង្រាយពីឯកសារដាច់គ្នា ពិនិត្យភាពពេញលេញនៃស្ទ្រីម ឬបញ្ច្រាសលំដាប់លុបធនធាន។",
    ],
    [
      "Load the primary stream into source, pick version, select join, validate, or reverse in operation, optionally provide a second stream in other for join, and run.",
      "ផ្ទុកស្ទ្រីមចម្បងក្នុង source ជ្រើស version ជ្រើស join, validate ឬ reverse ក្នុង operation អាចផ្ដល់ស្ទ្រីមទីពីរក្នុង other សម្រាប់ join រួចដំណើរការ។",
    ],
    [
      "Join dev and prod YAML documents into one stream or reverse a multi-resource Kubernetes manifest to inspect deletion sequence.",
      "ភ្ជាប់ឯកសារ YAML dev និង prod ចូលស្ទ្រីមតែមួយ ឬបញ្ច្រាសឯកសារ Kubernetes ច្រើនធនធានដើម្បីពិនិត្យលំដាប់លុប។",
    ],
    [
      "Run operation set to validate first on combined streams so every document's root type (mapping, sequence, or scalar) is verified before joining.",
      "ដំណើរការ operation ជា validate ជាមុនលើស្ទ្រីមរួម ដើម្បីផ្ទៀងផ្ទាត់ប្រភេទឫសរបស់គ្រប់ឯកសារមុនពេលភ្ជាប់បន្ថែម។",
    ],
    [
      "Joining streams merges separate files under one artifact boundary, so verify no sensitive documents slip into a shared deployment bundle.",
      "ការភ្ជាប់ស្ទ្រីមរួមបញ្ចូលឯកសារដាច់គ្នាក្នុងឯកសារតែមួយ សូមពិនិត្យកុំឱ្យឯកសាររសើបលាយចូលក្នុងកញ្ចប់ដាក់ពង្រាយរួម។",
    ],
    "yaml-splitter",
    "core:parse",
    [
      "A syntax defect, malformed --- boundary, or invalid indentation inside source or other prevented parsing the YAML stream.",
      "កំហុសវាក្យសម្ពន្ធ ព្រំដែន --- ខុសទម្រង់ ឬការចូលបន្ទាត់មិនត្រឹមត្រូវក្នុង source ឬ other បានរារាំងការញែកស្ទ្រីម YAML។",
    ],
    [
      "Correct the syntax diagnostic at the cited line and column in the failing stream and execute the chosen operation again.",
      "កែសម្រួលកំហុសវាក្យសម្ពន្ធត្រង់បន្ទាត់ និងជួរឈរដែលបានបង្ហាញក្នុងស្ទ្រីមដែលបរាជ័យ រួចដំណើរការប្រតិបត្តិការម្ដងទៀត។",
    ],
  ],
};
