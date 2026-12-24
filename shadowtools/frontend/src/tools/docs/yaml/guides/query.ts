import type { YamlGuide } from "../guide";

export const queries: Record<string, YamlGuide> = {
  "yaml-path-tester": [
    [
      "Test JSONPath and yq-style selectors directly against a parsed YAML AST across every document in the stream.",
      "សាកល្បងកន្សោមជ្រើស JSONPath និង yq ផ្ទាល់លើ YAML AST ដែលបានញែក នៅគ្រប់ឯកសារក្នុងស្ទ្រីម។",
    ],
    [
      "Confirm which canonical paths and resolved display values match an expression before wiring it into automation scripts.",
      "ផ្ទៀងផ្ទាត់ផ្លូវស្តង់ដារ និងតម្លៃដែលត្រូវនឹងកន្សោម មុនពេលយកវាទៅប្រើក្នុងស្គ្រីបស្វ័យប្រវត្តិកម្ម។",
    ],
    [
      "Reach for this tester whenever a pipeline query returns empty results or selects unexpected nested fields.",
      "ប្រើឧបករណ៍សាកល្បងនេះ នៅពេល query ក្នុងបំពង់ការងារមិនផ្ដល់លទ្ធផល ឬជ្រើសចំវាលជាន់ក្នុងដែលមិនរំពឹងទុក។",
    ],
    [
      "Paste the YAML payload into source, pick the YAML version (1.2 or 1.1), enter a supported expression in path, and inspect matched locations.",
      "បិទភ្ជាប់ទិន្នន័យ YAML ក្នុង source ជ្រើស version របស់ YAML (1.2 ឬ 1.1) បញ្ចូលកន្សោមដែលគាំទ្រក្នុង path រួចពិនិត្យទីតាំងដែលត្រូវគ្នា។",
    ],
    [
      "Verify that $.services[*].name reaches every container entry inside a multi-service deployment manifest.",
      "ផ្ទៀងផ្ទាត់ថា $.services[*].name អាចចាប់យកធាតុសេវាទាំងអស់ក្នុងឯកសារដាក់ពង្រាយដែលមានសេវាច្រើន។",
    ],
    [
      'Wrap keys containing dots or spaces in JSON-quoted brackets such as ["a.b"] so dot splitting never truncates the key.',
      'ដាក់សោដែលមានចំណុច ឬដកឃ្លាក្នុងវង់ក្រចកធំមានសញ្ញាសម្រង់ JSON ដូចជា ["a.b"] ដើម្បីកុំឱ្យការបំបែកតាមចំណុចកាត់ផ្ដាច់ឈ្មោះសោ។',
    ],
    [
      "Evaluation runs locally without executing script expressions, yet matched previews echo raw values that should be scrubbed before sharing.",
      "ការវាយតម្លៃដំណើរការក្នុងមូលដ្ឋានដោយគ្មានការដំណើរការស្គ្រីប ប៉ុន្តែលទ្ធផលបង្ហាញតម្លៃដើមដែលគួរលុបបំបាត់ព័ត៌មានរសើបមុនចែករំលែក។",
    ],
    "yaml-value-extractor",
    "core:path",
    [
      "The expression relies on recursive descent, filter predicates, slices, or malformed brackets outside the bounded AST path grammar.",
      "កន្សោមប្រើការស្វែងរកជាន់ជ្រៅ (..) លក្ខខណ្ឌតម្រង ការកាត់ array ឬវង់ក្រចកមិនត្រឹមត្រូវដែលស្ថិតក្រៅវេយ្យាករណ៍ផ្លូវ AST។",
    ],
    [
      "Rewrite the selector with $, dot keys, zero-based indices, quoted bracket keys, or * wildcards up to 64 steps.",
      "សរសេរកន្សោមជ្រើសឡើងវិញដោយប្រើ $, សោតាមចំណុច, សន្ទស្សន៍ចាប់ពីសូន្យ, សោក្នុងវង់ក្រចកមានសញ្ញាសម្រង់ ឬ wildcard * ត្រឹម ៦៤ ជំហាន។",
    ],
  ],
  "yaml-path-generator": [
    [
      "Enumerate canonical JSONPath expressions for every reachable descendant under a chosen starting node in YAML.",
      "បង្កើតបញ្ជីកន្សោម JSONPath ស្តង់ដារសម្រាប់គ្រប់ថ្នាំងកូនចៅដែលអាចចូលដល់ ក្រោមថ្នាំងចាប់ផ្ដើមដែលបានជ្រើសក្នុង YAML។",
    ],
    [
      "Discover exact quoted and indexed addresses inside unfamiliar nested configurations without counting indentation by hand.",
      "ស្វែងរកអាសយដ្ឋានពិតប្រាកដដែលមានសញ្ញាសម្រង់ និងសន្ទស្សន៍ក្នុងឯកសារកំណត់ស្មុគស្មាញ ដោយមិនបាច់រាប់ចូលបន្ទាត់ដោយដៃ។",
    ],
    [
      "Open this generator when onboarding a third-party manifest whose keys include dots, hyphens, or deeply nested sequences.",
      "បើកឧបករណ៍បង្កើតនេះ ពេលចាប់ផ្ដើមធ្វើការជាមួយឯកសារភាគីទីបីដែលមានសោផ្ទុកចំណុច សញ្ញាដក ឬបញ្ជីជាន់ជ្រៅ។",
    ],
    [
      "Load your YAML document into source, choose the scalar resolution version, optionally narrow the subtree via path, and copy the generated paths.",
      "ផ្ទុកឯកសារ YAML ចូល source ជ្រើស version សម្រាប់ការបកស្រាយ scalar អាចកំណត់ដែនមែកធាងរងតាម path រួចចម្លងផ្លូវដែលបានបង្កើត។",
    ],
    [
      "List every addressable field under .services[0] before writing automated extraction or replacement rules.",
      "រាយវាលទាំងអស់ដែលអាចកំណត់ទីតាំងបានក្រោម .services[0] មុនសរសេរច្បាប់ស្រង់ទិន្នន័យ ឬជំនួសតម្លៃដោយស្វ័យប្រវត្តិ។",
    ],
    [
      "Narrow the root scope to a single section on large files so generated path lists stay readable and focused.",
      "បង្រួមវិសាលភាពចាប់ផ្ដើមទៅផ្នែកតែមួយសម្រាប់ឯកសារធំ ដើម្បីឱ្យបញ្ជីផ្លូវដែលបង្កើតងាយអាន និងចំគោលដៅ។",
    ],
    [
      "Generated paths expose mapping key names verbatim, so avoid publishing path inventories taken from confidential tenant schemas.",
      "ផ្លូវដែលបានបង្កើតបង្ហាញឈ្មោះសោ mapping តាមអក្សរដើម ដូច្នេះកុំផ្សព្វផ្សាយបញ្ជីផ្លូវដែលទាញពីរចនាសម្ព័ន្ធសម្ងាត់របស់អតិថិជន។",
    ],
    "yaml-path-tester",
    "core:path",
    [
      "The starting path contains unsupported syntax or exceeds the 64-step limit allowed by the local path parser.",
      "ផ្លូវចាប់ផ្ដើមមានវាក្យសម្ពន្ធដែលមិនគាំទ្រ ឬលើសដែនកំណត់ ៦៤ ជំហានរបស់កម្មវិធីញែកផ្លូវក្នុងមូលដ្ឋាន។",
    ],
    [
      "Reset path to $ for the full document or specify a valid root-relative branch such as $.metadata.",
      "កំណត់ path ទៅ $ សម្រាប់ឯកសារទាំងមូល ឬបញ្ជាក់សាខាត្រឹមត្រូវចាប់ពីឫសដូចជា $.metadata។",
    ],
  ],
  "yaml-value-extractor": [
    [
      "Pull scalar values or serialized subtrees from every node matching a path query across single or multi-document YAML.",
      "ទាញយកតម្លៃ scalar ឬមែកធាងរងដែលបានសរសេរជាអត្ថបទ ពីគ្រប់ថ្នាំងដែលត្រូវនឹងផ្លូវសំណួរក្នុង YAML មួយ ឬច្រើនឯកសារ។",
    ],
    [
      "Harvest concrete configuration values into a clean per-document list without keeping surrounding boilerplate markup.",
      "ប្រមូលតម្លៃការកំណត់ជាក់ស្ដែងទៅជាបញ្ជីស្អាតតាមឯកសារ ដោយមិនរក្សារចនាសម្ព័ន្ធជុំវិញដែលមិនចាំបាច់។",
    ],
    [
      "Choose extraction after validating a selector when you only need the matched values for spreadsheets, audits, or scripts.",
      "ជ្រើសការស្រង់ទិន្នន័យបន្ទាប់ពីផ្ទៀងផ្ទាត់កន្សោមជ្រើស នៅពេលអ្នកត្រូវការតែតម្លៃសម្រាប់តារាង សវនកម្ម ឬស្គ្រីប។",
    ],
    [
      "Supply your YAML text in source, set version to match your target parser, type the selector into path, and collect the extracted matches.",
      "បញ្ចូលអត្ថបទ YAML ក្នុង source កំណត់ version ឱ្យត្រូវនឹងកម្មវិធីញែកគោលដៅ វាយកន្សោមជ្រើសក្នុង path រួចប្រមូលតម្លៃលទ្ធផល។",
    ],
    [
      "Gather every container image tag or active flag across all documents in a Kubernetes release bundle.",
      "ប្រមូលស្លាក image កុងតឺន័រ ឬទង់ active ទាំងអស់ពីគ្រប់ឯកសារក្នុងកញ្ចប់ដាក់ពង្រាយ Kubernetes។",
    ],
    [
      "Select YAML 1.1 only when reading legacy files where unquoted yes or octal values must resolve under older rules.",
      "ជ្រើស YAML 1.1 តែនៅពេលអានឯកសារជំនាន់ចាស់ដែលតម្លៃ yes គ្មានសញ្ញាសម្រង់ ឬលេខគោល ៨ ត្រូវបកស្រាយតាមច្បាប់ចាស់។",
    ],
    [
      "Broad wildcard extractions can inadvertently sweep up passwords or tokens alongside public settings, so audit output before exporting.",
      "ការស្រង់ដោយ wildcard ទូលំទូលាយអាចទាញយកពាក្យសម្ងាត់ ឬ token លាយជាមួយការកំណត់សាធារណៈ សូមពិនិត្យលទ្ធផលមុននាំចេញ។",
    ],
    "yaml-key-extractor",
    "core:path",
    [
      "An invalid selector token prevented the extractor from locating target nodes in the parsed document tree.",
      "និមិត្តសញ្ញាកន្សោមជ្រើសមិនត្រឹមត្រូវ បានរារាំងឧបករណ៍ស្រង់មិនឱ្យរកឃើញថ្នាំងគោលដៅក្នុងមែកធាងឯកសារ។",
    ],
    [
      "Replace unsupported operators with standard dot traversal, array indices, or wildcard steps like $.services[*].name.",
      "ជំនួសសញ្ញាប្រមាណវិធីដែលមិនគាំទ្រដោយការដើរតាមចំណុច សន្ទស្សន៍ array ឬ wildcard ដូចជា $.services[*].name។",
    ],
  ],
  "yaml-key-extractor": [
    [
      "Collect the direct mapping key names inside every YAML object selected by a path expression.",
      "ប្រមូលឈ្មោះសោផ្ទាល់នៃរាល់ YAML mapping ដែលត្រូវបានជ្រើសរើសដោយកន្សោមផ្លូវ។",
    ],
    [
      "Inventory available property names at a specific structural level without printing noisy child values.",
      "រាយឈ្មោះលក្ខណៈសម្ព័ន្ធដែលមាននៅកម្រិតរចនាសម្ព័ន្ធជាក់លាក់មួយ ដោយមិនបង្ហាញតម្លៃកូនដែលរញ៉េរញ៉ៃ។",
    ],
    [
      "Turn to this utility when auditing configuration sections for unexpected keys or comparing field schemas across services.",
      "ប្រើឧបករណ៍នេះពេលធ្វើសវនកម្មផ្នែកការកំណត់ដើម្បីរកសោដែលមិនរំពឹងទុក ឬប្រៀបធៀបឈ្មោះវាលរវាងសេវាផ្សេងៗ។",
    ],
    [
      "Insert the YAML input into source, select the appropriate YAML version, point path at one or more mappings, and review the returned keys.",
      "បញ្ចូលទិន្នន័យ YAML ក្នុង source ជ្រើស version របស់ YAML ដែលសមស្រប ដាក់ path ចង្អុលទៅ mapping មួយ ឬច្រើន រួចពិនិត្យសោដែលទទួលបាន។",
    ],
    [
      "Inspect every option key declared under $.outer.* across multiple environment blocks in a single pass.",
      "ពិនិត្យសោជម្រើសទាំងអស់ដែលបានប្រកាសក្រោម $.outer.* នៅទូទាំងប្លុកបរិស្ថានច្រើនក្នុងការដំណើរការតែម្ដង។",
    ],
    [
      "Point path directly at mapping nodes because scalar values and sequences yield zero keys in the extraction report.",
      "ដាក់ path ចង្អុលផ្ទាល់ទៅថ្នាំង mapping ព្រោះតម្លៃ scalar និង sequence មិនបញ្ចេញសោក្នុងរបាយការណ៍ស្រង់ទេ។",
    ],
    [
      "Even without values, extracted key names can reveal internal service topology or feature flags if shared outside your team.",
      "ទោះគ្មានតម្លៃក៏ដោយ ឈ្មោះសោដែលស្រង់បានអាចបង្ហាញរចនាសម្ព័ន្ធសេវាខាងក្នុង ឬ feature flag បើចែករំលែកក្រៅក្រុមការងារ។",
    ],
    "yaml-value-extractor",
    "core:path",
    [
      "The query string in path cannot be parsed by the bounded JSONPath/yq AST selector.",
      "ខ្សែអក្សរសំណួរក្នុង path មិនអាចញែកបានដោយកម្មវិធីជ្រើស JSONPath/yq AST ដែលមានដែនកំណត់ទេ។",
    ],
    [
      "Use a valid mapping selector such as $, $.services[0], or $.outer.* without filter clauses.",
      "ប្រើកន្សោមជ្រើស mapping ត្រឹមត្រូវដូចជា $, $.services[0] ឬ $.outer.* ដោយគ្មានលក្ខខណ្ឌតម្រង។",
    ],
  ],
  "yaml-node-filter": [
    [
      "Retain only sequence items or mapping entries whose YAML value matches a typed JSON literal at the chosen path.",
      "រក្សាទុកតែធាតុក្នុង sequence ឬគូក្នុង mapping ដែលមានតម្លៃ YAML ត្រូវគ្នាតាមប្រភេទជាមួយតម្លៃ JSON នៅផ្លូវដែលបានជ្រើស។",
    ],
    [
      "Prune unwanted entries from a list or dictionary in place while leaving the rest of the YAML document intact.",
      "កាត់ចោលធាតុដែលមិនត្រូវការពីបញ្ជី ឬវចនានុក្រមនៅនឹងកន្លែង ដោយរក្សាផ្នែកផ្សេងទៀតនៃឯកសារ YAML ឱ្យនៅដដែល។",
    ],
    [
      "Apply this filter when narrowing feature-flag maps or status arrays down to entries equal to an exact typed value.",
      "អនុវត្តតម្រងនេះនៅពេលបង្រួម mapping នៃ feature flag ឬបញ្ជីស្ថានភាព ឱ្យសល់តែធាតុដែលស្មើតម្លៃតាមប្រភេទជាក់លាក់។",
    ],
    [
      "Provide the document in source, choose version, target a mapping or sequence with path, set the JSON comparison literal in equals, and run.",
      "ផ្ដល់ឯកសារក្នុង source ជ្រើស version កំណត់ mapping ឬ sequence គោលដៅដោយ path ដាក់តម្លៃ JSON សម្រាប់ប្រៀបធៀបក្នុង equals រួចដំណើរការ។",
    ],
    [
      "Filter a counter map at .count with equals set to 2 so integer 2 entries survive while quoted '2' strings are dropped.",
      "ច្រោះ mapping រាប់ចំនួននៅ .count ដោយកំណត់ equals ជា 2 ដើម្បីរក្សាតម្លៃលេខគត់ 2 និងដកខ្សែអក្សរ '2' ចេញ។",
    ],
    [
      'Quote string targets inside equals as valid JSON (for example "enabled") because unquoted tokens parse as booleans, numbers, or fail.',
      'ដាក់សញ្ញាសម្រង់ជុំវិញតម្លៃអក្សរក្នុង equals ជាទម្រង់ JSON ត្រឹមត្រូវ (ឧទាហរណ៍ "enabled") ព្រោះពាក្យគ្មានសញ្ញាសម្រង់អាចញែកជា boolean លេខ ឬបរាជ័យ។',
    ],
    [
      "Filtering alters collections structurally without scrubbing secrets elsewhere in the file, so inspect retained sections before distribution.",
      "ការច្រោះផ្លាស់ប្ដូរតែបណ្ដុំគោលដៅ ដោយមិនសម្អាតព័ត៌មានសម្ងាត់នៅផ្នែកផ្សេងនៃឯកសារទេ សូមពិនិត្យផ្នែកដែលនៅសល់មុនចែកចាយ។",
    ],
    "yaml-node-remover",
    "core:collectionRequired",
    [
      "The node resolved by path is a scalar or null rather than a YAML mapping or sequence that can be filtered.",
      "ថ្នាំងដែលរកឃើញដោយ path គឺជា scalar ឬ null មិនមែនជា YAML mapping ឬ sequence ដែលអាចច្រោះបានទេ។",
    ],
    [
      "Adjust path to point at the parent mapping or sequence holding the entries you want to compare against equals.",
      "កែ path ឱ្យចង្អុលទៅ mapping ឬ sequence មេដែលផ្ទុកធាតុដែលអ្នកចង់ប្រៀបធៀបជាមួយ equals។",
    ],
  ],
  "yaml-node-sorter": [
    [
      "Sort sequence elements or mapping keys at a selected YAML path using natural numeric-aware ordering.",
      "តម្រៀបធាតុក្នុង sequence ឬសោក្នុង mapping ត្រង់ផ្លូវ YAML ដែលបានជ្រើស ដោយប្រើលំដាប់ដែលយល់ដឹងពីតម្លៃលេខ។",
    ],
    [
      "Normalize item ordering inside a targeted branch so diffs stay predictable without reorganizing unrelated sections.",
      "ធ្វើឱ្យលំដាប់ធាតុក្នុងសាខាគោលដៅមានស្តង់ដារ ដើម្បីឱ្យការប្រៀបធៀប diff ងាយតាមដាន ដោយមិនរំខានផ្នែកផ្សេង។",
    ],
    [
      "Use targeted sorting when one host list or settings map drifts in order while other arrays in the file remain order-sensitive.",
      "ប្រើការតម្រៀបតាមគោលដៅ នៅពេលបញ្ជីម៉ាស៊ីន ឬផ្នែកការកំណត់មួយខុសលំដាប់ ខណៈបញ្ជីផ្សេងទៀតក្នុងឯកសារត្រូវរក្សាលំដាប់ដើម។",
    ],
    [
      "Paste the YAML into source, pick version, identify the collection with path, toggle descending when reverse order is needed, and execute.",
      "បិទភ្ជាប់ YAML ក្នុង source ជ្រើស version កំណត់បណ្ដុំគោលដៅដោយ path បើក descending ពេលត្រូវការលំដាប់បញ្ច្រាស រួចដំណើរការ។",
    ],
    [
      "Order server labels like server-1, server-2, and server-10 naturally at .items in either ascending or descending sequence.",
      "តម្រៀបស្លាកម៉ាស៊ីនដូចជា server-1, server-2 និង server-10 តាមលំដាប់លេខធម្មជាតិនៅ .items ទាំងឡើង និងចុះ។",
    ],
    [
      "Avoid sorting firewall rules, middleware chains, or fallback lists whose runtime evaluation depends on declaration order.",
      "ជៀសវាងការតម្រៀបច្បាប់ firewall ខ្សែសង្វាក់ middleware ឬបញ្ជីជំនួសដែលលំដាប់ប្រកាសមានឥទ្ធិពលលើការដំណើរការពិត។",
    ],
    [
      "Reordering collections containing anchors ahead of or behind their aliases can change downstream reference validity, so validate afterward.",
      "ការប្ដូរលំដាប់បណ្ដុំដែលមាន anchor មុន ឬក្រោយ alias អាចប៉ះពាល់ដល់សុពលភាពសេចក្ដីយោង ដូច្នេះគួរផ្ទៀងផ្ទាត់ឡើងវិញក្រោយតម្រៀប។",
    ],
    "yaml-key-sorter",
    "core:collectionRequired",
    [
      "The selected path resolves to an individual scalar value instead of a sortable mapping or sequence.",
      "ផ្លូវដែលបានជ្រើសចង្អុលទៅតម្លៃ scalar តែមួយ ជំនួសឱ្យ mapping ឬ sequence ដែលអាចតម្រៀបបាន។",
    ],
    [
      "Point path to the enclosing list or object (for instance $.items) rather than a single leaf field.",
      "ដាក់ path ចង្អុលទៅបញ្ជី ឬ object មេ (ដូចជា $.items) ជំនួសឱ្យវាលស្លឹកតែមួយ។",
    ],
  ],
  "yaml-node-remover": [
    [
      "Delete every mapping pair or sequence item matched by a path selector while keeping surrounding YAML comments and formatting.",
      "លុបគូ mapping ឬធាតុ sequence ទាំងអស់ដែលត្រូវនឹងកន្សោមផ្លូវ ដោយរក្សាមតិយោបល់ និងទម្រង់ YAML ជុំវិញ។",
    ],
    [
      "Strip deprecated keys or obsolete list records cleanly across single or multi-document streams in one deterministic pass.",
      "ដកសោហួសសម័យ ឬកំណត់ត្រាក្នុងបញ្ជីដែលលែងប្រើចេញយ៉ាងស្អាត នៅទូទាំងស្ទ្រីមឯកសារមួយ ឬច្រើនក្នុងការដំណើរការតែម្ដង។",
    ],
    [
      "Turn to node removal when preparing a clean subset of a manifest by dropping debug blocks, temporary flags, or disabled services.",
      "ប្រើការលុបថ្នាំងនៅពេលរៀបចំឯកសារស្អាត ដោយដកប្លុក debug ទង់បណ្ដោះអាសន្ន ឬសេវាដែលបានបិទចេញ។",
    ],
    [
      "Enter your YAML into source, select the parsing version, specify the target selector in path, and run to prune all matched nodes.",
      "បញ្ចូល YAML របស់អ្នកក្នុង source ជ្រើស version សម្រាប់ការញែក បញ្ជាក់កន្សោមគោលដៅក្នុង path រួចដំណើរការដើម្បីលុបថ្នាំងដែលត្រូវគ្នា។",
    ],
    [
      "Remove every .services[*].active flag or drop a single worker entry at $.services[1] without shifting earlier indices.",
      "លុបទង់ .services[*].active ទាំងអស់ ឬដកធាតុ worker តែមួយនៅ $.services[1] ដោយមិនប៉ះពាល់ដល់សន្ទស្សន៍មុនៗ។",
    ],
    [
      "Preview matches in YAML Path Tester before deleting wildcard branches so you never drop an unintended sibling subtree.",
      "ពិនិត្យធាតុដែលត្រូវគ្នាក្នុង YAML Path Tester មុនលុបសាខា wildcard ដើម្បីកុំឱ្យលុបមែកធាងរងផ្សេងដោយអចេតនា។",
    ],
    [
      "Deleting a named field does not erase aliased copies or sensitive values stored under other keys, so run a secret check before sharing.",
      "ការលុបវាលតាមឈ្មោះមិនលុបច្បាប់ចម្លង alias ឬតម្លៃសម្ងាត់ក្រោមសោផ្សេងទេ ដូច្នេះសូមស្កេនព័ត៌មានសម្ងាត់មុនចែករំលែក។",
    ],
    "yaml-node-filter",
    "core:path",
    [
      "The supplied path expression contains unsupported syntax or invalid index notation, blocking safe AST removal.",
      "កន្សោម path ដែលបានបញ្ចូលមានវាក្យសម្ពន្ធមិនគាំទ្រ ឬទម្រង់សន្ទស្សន៍មិនត្រឹមត្រូវ ដែលរារាំងការលុប AST ដោយសុវត្ថិភាព។",
    ],
    [
      "Supply a concrete or wildcard AST path such as $.services[1] or .services[*].active and execute again.",
      "បញ្ចូលផ្លូវ AST ជាក់លាក់ ឬប្រើ wildcard ដូចជា $.services[1] ឬ .services[*].active រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "yaml-search-and-replace": [
    [
      "Perform literal substring replacement across every string scalar value in YAML without corrupting keys, numbers, or quotes.",
      "ជំនួសអក្សររងតាមអក្សរដើមនៅគ្រប់តម្លៃ string scalar ក្នុង YAML ដោយមិនធ្វើឱ្យខូចឈ្មោះសោ លេខ ឬសញ្ញាសម្រង់។",
    ],
    [
      "Update recurring hostnames, brand labels, or environment prefixes safely while letting the serializer re-quote special YAML characters.",
      "ធ្វើបច្ចុប្បន្នភាពឈ្មោះម៉ាស៊ីន ស្លាកផលិតផល ឬបុព្វបទបរិស្ថានដែលកើតឡើងដដែលៗ ដោយឱ្យកម្មវិធីសរសេរ YAML ដាក់សញ្ញាសម្រង់ដោយស្វ័យប្រវត្តិ។",
    ],
    [
      "Reach for AST-aware replacement instead of plain text find-and-replace whenever the new value contains colons, hashes, or spaces.",
      "ជ្រើសការជំនួសដែលស្គាល់ AST ជំនួសការជំនួសអត្ថបទធម្មតា នៅពេលតម្លៃថ្មីមានសញ្ញាពីរចំណុច សញ្ញា # ឬដកឃ្លា។",
    ],
    [
      "Place the YAML content in source, select version, enter the exact substring to match in search, type the new text in replacement, and run.",
      "ដាក់ខ្លឹមសារ YAML ក្នុង source ជ្រើស version បញ្ចូលអក្សររងពិតប្រាកដដែលត្រូវរកក្នុង search វាយអត្ថបទថ្មីក្នុង replacement រួចដំណើរការ។",
    ],
    [
      "Swap a staging domain suffix across dozens of service URLs while automatically quoting values that introduce a colon or # character.",
      "ប្ដូរឈ្មោះ domain បរិស្ថាន staging នៅទូទាំង URL សេវារាប់សិប ដោយដាក់សញ្ញាសម្រង់ស្វ័យប្រវត្តិពេលតម្លៃថ្មីមានសញ្ញា : ឬ #។",
    ],
    [
      "Review the diff carefully because literal matching replaces every occurrence inside string values, including partial word matches.",
      "ពិនិត្យភាពខុសគ្នាឱ្យបានហ្មត់ចត់ ព្រោះការផ្គូផ្គងតាមអក្សរនឹងជំនួសគ្រប់កន្លែងក្នុងតម្លៃ string រួមទាំងផ្នែកនៃពាក្យផ្សេងផងដែរ។",
    ],
    [
      "Never treat string replacement as a complete secret-redaction step because mapping keys and non-string nodes remain untouched.",
      "កុំចាត់ទុកការជំនួសអត្ថបទជាការលុបព័ត៌មានសម្ងាត់ពេញលេញ ព្រោះឈ្មោះសោ mapping និងថ្នាំងមិនមែន string មិនត្រូវបានប៉ះពាល់ទេ។",
    ],
    "yaml-data-transformer",
    "core:size",
    [
      "Expanding short repeated substrings into a much longer replacement pushed the rewritten scalars past the 200,000-character safety cap.",
      "ការពង្រីកអក្សររងខ្លីដែលស្ទួនច្រើនដងទៅជា replacement វែង បានធ្វើឱ្យទំហំ scalar លើសដែនសុវត្ថិភាព 200,000 តួអក្សរ។",
    ],
    [
      "Use a more specific search string, shorten replacement, or split the YAML stream into smaller files before running.",
      "ប្រើពាក្យ search ដែលជាក់លាក់ជាងមុន បង្រួម replacement ឬបំបែកស្ទ្រីម YAML ជាឯកសារតូចៗមុនដំណើរការ។",
    ],
  ],
  "yaml-data-transformer": [
    [
      "Replace targeted YAML AST nodes with any structured JSON value—scalar, array, or object—while preserving attached comments.",
      "ជំនួសថ្នាំង YAML AST គោលដៅដោយតម្លៃ JSON គ្រប់ប្រភេទ ទាំង scalar, array ឬ object ដោយរក្សាមតិយោបល់ដែលភ្ជាប់ជាមួយ។",
    ],
    [
      "Mutate typed configuration values or upgrade a scalar field into a nested structure without rewriting surrounding lines manually.",
      "ផ្លាស់ប្ដូរតម្លៃការកំណត់តាមប្រភេទទិន្នន័យ ឬដំឡើងវាល scalar ទៅជារចនាសម្ព័ន្ធជាន់ក្នុង ដោយមិនចាំបាច់សរសេរបន្ទាត់ជុំវិញឡើងវិញ។",
    ],
    [
      "Use this transformer when you need to inject booleans, numbers, arrays, or objects at an exact path rather than plain text.",
      "ប្រើឧបករណ៍បម្លែងនេះ នៅពេលអ្នកត្រូវបញ្ចូល boolean, លេខ, array ឬ object ត្រង់ផ្លូវជាក់លាក់ ជំនួសឱ្យអត្ថបទធម្មតា។",
    ],
    [
      "Load your YAML into source, pick version, specify the target node selector in path, supply a valid JSON value in replacement, and run.",
      "ផ្ទុក YAML ក្នុង source ជ្រើស version បញ្ជាក់កន្សោមជ្រើសថ្នាំងគោលដៅក្នុង path ផ្ដល់តម្លៃ JSON ត្រឹមត្រូវក្នុង replacement រួចដំណើរការ។",
    ],
    [
      "Flip $.services[1].active to boolean true or convert a single message scalar into a structured object with a lines array.",
      "ប្ដូរ $.services[1].active ទៅជា boolean true ឬបម្លែង scalar message តែមួយទៅជា object មានរចនាសម្ព័ន្ធផ្ទុកបញ្ជី lines។",
    ],
    [
      'Pass valid JSON syntax in replacement—such as true, 42, "text", or {"lines":["one"]}—so the created YAML node keeps the intended type.',
      'បញ្ចូលវាក្យសម្ពន្ធ JSON ត្រឹមត្រូវក្នុង replacement ដូចជា true, 42, "text" ឬ {"lines":["one"]} ដើម្បីឱ្យថ្នាំង YAML ថ្មីរក្សាប្រភេទទិន្នន័យត្រឹមត្រូវ។',
    ],
    [
      "Avoid pasting untrusted JSON snippets into production manifests without checking that injected keys do not override security defaults.",
      "ជៀសវាងការបិទភ្ជាប់បំណែក JSON ដែលមិនទុកចិត្តចូលឯកសារផលិតកម្ម ដោយមិនពិនិត្យថាវាមិនជំនួសការកំណត់សុវត្ថិភាពលំនាំដើម។",
    ],
    "yaml-search-and-replace",
    "core:json",
    [
      "The replacement field contains invalid JSON syntax, such as single-quoted strings, unquoted keys, or trailing commas.",
      "វាល replacement មានវាក្យសម្ពន្ធ JSON មិនត្រឹមត្រូវ ដូចជាខ្សែអក្សរប្រើសញ្ញាសម្រង់ទោល សោគ្មានសញ្ញាសម្រង់ ឬសញ្ញាក្បៀសចុងក្រោយ។",
    ],
    [
      "Format replacement as strict RFC 8259 JSON with double-quoted strings and property names, then run the transformation again.",
      "កែទម្រង់ replacement ជា JSON RFC 8259 តឹងរ៉ឹងដោយប្រើសញ្ញាសម្រង់ទ្វេសម្រាប់ខ្សែអក្សរ និងឈ្មោះសោ រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "yaml-anchor-resolver": [
    [
      "Expand every YAML anchor, alias, and YAML 1.1 merge key into standalone resolved YAML documents without reference markers.",
      "ពន្លាគ្រប់ anchor, alias និងសោផ្សំ << របស់ YAML 1.1 ទៅជាឯកសារ YAML ឯករាជ្យពេញលេញដោយគ្មាននិមិត្តសញ្ញាយោង។",
    ],
    [
      "Produce concrete, self-contained YAML for downstream parsers, diff tools, or platforms that forbid or misread alias reuse.",
      "បង្កើត YAML ឯករាជ្យពេញលេញសម្រាប់កម្មវិធីញែក ឧបករណ៍ប្រៀបធៀប diff ឬវេទិកាដែលហាមឃាត់ ឬអាន alias មិនត្រឹមត្រូវ។",
    ],
    [
      "Invoke anchor resolution before feeding anchored Compose or CI files into validators that inspect each service block independently.",
      "ដំណើរការការដោះស្រាយ anchor មុនបញ្ចូលឯកសារ Compose ឬ CI ដែលមាន alias ទៅកម្មវិធីផ្ទៀងផ្ទាត់ដែលពិនិត្យប្លុកសេវានីមួយៗដាច់ដោយឡែក។",
    ],
    [
      "Paste the anchored YAML stream into source, choose version (select 1.1 when expanding << merge keys), and run to materialize every alias.",
      "បិទភ្ជាប់ស្ទ្រីម YAML ដែលមាន anchor ក្នុង source ជ្រើស version (ជ្រើស 1.1 ពេលពន្លាសោផ្សំ <<) រួចដំណើរការដើម្បីពន្លាគ្រប់ alias។",
    ],
    [
      "Materialize a shared &base defaults mapping merged via <<: *base into explicit production settings for clear code review.",
      "ពន្លា mapping លំនាំដើម &base ដែលភ្ជាប់តាម <<: *base ទៅជាការកំណត់ផលិតកម្មជាក់លាក់ ដើម្បីងាយស្រួលពិនិត្យកូដ។",
    ],
    [
      "Keep the original anchored template in version control if your team relies on DRY reuse, and commit resolved output only where required.",
      "រក្សាឯកសារដើមដែលមាន anchor ក្នុងប្រព័ន្ធគ្រប់គ្រងកំណែ បើក្រុមការងារប្រើវាដើម្បីកាត់បន្ថយការសរសេរស្ទួន ហើយប្រើលទ្ធផលពន្លាតែនៅកន្លែងចាំបាច់។",
    ],
    [
      "Alias expansion is strictly bounded in memory to defend against billion-laughs payloads, and resolved output duplicates any anchored secrets.",
      "ការពន្លា alias មានដែនកំណត់អង្គចងចាំតឹងរ៉ឹងដើម្បីការពារការវាយប្រហារ billion-laughs ហើយលទ្ធផលនឹងចម្លងព័ត៌មានសម្ងាត់ដែលជាប់ anchor ទៅគ្រប់ទីតាំង។",
    ],
    "yaml-anchor-and-alias-validator",
    "core:unresolved",
    [
      "An alias such as *base appears before its matching &base anchor definition or references an anchor name that was never declared.",
      "alias ដូចជា *base បង្ហាញមុនការប្រកាស &base ដែលត្រូវគ្នា ឬយោងទៅឈ្មោះ anchor ដែលមិនដែលត្រូវបានប្រកាស។",
    ],
    [
      "Declare the &anchor earlier in the same YAML document or fix the misspelled alias identifier before resolving again.",
      "ប្រកាស &anchor ឱ្យនៅខាងលើក្នុងឯកសារ YAML ដូចគ្នា ឬកែឈ្មោះ alias ដែលសរសេរខុសមុនដំណើរការដោះស្រាយម្ដងទៀត។",
    ],
  ],
};
