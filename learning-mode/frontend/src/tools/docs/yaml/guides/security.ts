import type { YamlGuide } from "../guide";

export const security: Record<string, YamlGuide> = {
  "yaml-security-analyzer": [
    [
      "Perform a unified offline security review covering alias expansion risk, non-core tags, exposed secrets, and insecure config flags.",
      "ធ្វើការត្រួតពិនិត្យសុវត្ថិភាពរួមគ្មានអ៊ីនធឺណិត ដែលគ្របដណ្ដប់ហានិភ័យពង្រីក alias, tag ក្រៅ core, ព័ត៌មានសម្ងាត់ និងទង់កំណត់គ្មានសុវត្ថិភាព។",
    ],
    [
      "Triage every major YAML threat class in a single pass without executing custom tag constructors or contacting external servers.",
      "វាយតម្លៃប្រភេទហានិភ័យ YAML សំខាន់ៗទាំងអស់ក្នុងការដំណើរការតែមួយ ដោយមិនដំណើរការ custom tag constructor ឬភ្ជាប់ម៉ាស៊ីនមេខាងក្រៅ។",
    ],
    [
      "Start here when reviewing an unfamiliar manifest from a third-party vendor, pull request, or support attachment.",
      "ចាប់ផ្ដើមពីឧបករណ៍នេះពេលពិនិត្យ manifest មិនស្គាល់ពីអ្នកផ្គត់ផ្គង់ភាគីទីបី, pull request ឬឯកសារភ្ជាប់ជំនួយ។",
    ],
    [
      "Paste the untrusted YAML into source, choose version 1.2 or 1.1, and run to inspect aliases, tags, and findings per document.",
      "បិទភ្ជាប់ YAML មិនទាន់ទុកចិត្តក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីពិនិត្យ aliases, tags និង findings តាមឯកសារ។",
    ],
    [
      "Screen a community-contributed deployment bundle for hardcoded tokens, privileged containers, and PyYAML tags before importing it.",
      "ពិនិត្យកញ្ចប់ deployment ពីសហគមន៍ដើម្បីរក token សរសេរផ្ទាល់, កុងតឺន័រ privileged និង PyYAML tag មុននាំចូល។",
    ],
    [
      "Investigate every finding in context and follow up with platform-specific policy tools such as OPA or Kyverno in CI.",
      "ពិនិត្យការរកឃើញនីមួយៗក្នុងបរិបទជាក់ស្ដែង ហើយប្រើឧបករណ៍គោលការណ៍តាមវេទិកាដូចជា OPA ឬ Kyverno បន្ថែមក្នុង CI។",
    ],
    [
      "An empty findings list reduces obvious risk but never replaces safe-loader configuration or runtime least-privilege controls.",
      "បញ្ជី findings ទទេជួយកាត់បន្ថយហានិភ័យជាក់ស្ដែង ប៉ុន្តែមិនអាចជំនួសការកំណត់ safe loader ឬសិទ្ធិតិចបំផុតពេលដំណើរការទេ។",
    ],
    "yaml-sanitizer",
    "core:size",
    [
      "The submitted payload exceeds the 200,000-character limit imposed for responsive client-side security analysis.",
      "ទិន្នន័យដែលបានបញ្ចូលលើសដែនកំណត់ 200,000 តួអក្សរ សម្រាប់ការវិភាគសុវត្ថិភាពរហ័សក្នុងកម្មវិធីរុករក។",
    ],
    [
      "Break large multi-manifest archives into individual files and scan each document within the character cap.",
      "បំបែកឯកសារ manifest ដ៏ធំជាឯកសារដាច់ដោយឡែក ហើយស្កេនឯកសារនីមួយៗក្នុងដែនកំណត់តួអក្សរ។",
    ],
  ],
  "yaml-sensitive-data-detector": [
    [
      "Locate credential-named keys, known token patterns, private key blocks, and credentials embedded inside YAML comments.",
      "រកសោដែលមានឈ្មោះជាព័ត៌មានសម្ងាត់ លំនាំ token ស្គាល់ស្រាប់ ប្លុក private key និងព័ត៌មានសម្ងាត់ដែលលាក់ក្នុងមតិយោបល់ YAML។",
    ],
    [
      "Identify explicit sensitive fields quickly with low false positives by focusing on key names and concrete secret formats.",
      "កំណត់វាលរសើបច្បាស់លាស់បានរហ័សដោយមានការព្រមានខុសតិច តាមរយៈការផ្ដោតលើឈ្មោះសោ និងទម្រង់ព័ត៌មានសម្ងាត់ជាក់លាក់។",
    ],
    [
      "Run this detector before posting configuration examples to issue trackers, chat channels, or onboarding documentation.",
      "ដំណើរការឧបករណ៍រកទិន្នន័យរសើបនេះមុនបង្ហោះគំរូការកំណត់ក្នុង issue tracker, ក្រុមជជែក ឬឯកសារណែនាំ។",
    ],
    [
      "Paste your YAML into source, set version 1.2 or 1.1, and run to review each finding's rule and character offset.",
      "បិទភ្ជាប់ YAML ក្នុង source កំណត់ version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីពិនិត្យ rule និងទីតាំង offset នៃការរកឃើញនីមួយៗ។",
    ],
    [
      "Spot a PostgreSQL connection string with embedded credentials and an api_key field inside a copied staging config.",
      "រកឃើញ connection string របស់ PostgreSQL ដែលមានពាក្យសម្ងាត់ភ្ជាប់ និងវាល api_key ក្នុងឯកសារកំណត់ staging។",
    ],
    [
      "Switch to the secret scanner as well whenever opaque high-entropy tokens might sit under innocuous key names.",
      "ប្រើឧបករណ៍ស្កេន secret បន្ថែម នៅពេល token ដែលមាន entropy ខ្ពស់អាចត្រូវបានដាក់ក្រោមឈ្មោះសោធម្មតា។",
    ],
    [
      "Pattern matching cannot identify every proprietary identifier or PII field; inspect custom business values manually before sharing.",
      "ការផ្គូផ្គងលំនាំមិនអាចស្គាល់អត្តសញ្ញាណឯកជន ឬ PII គ្រប់ប្រភេទទេ; ត្រូវពិនិត្យតម្លៃអាជីវកម្មដោយដៃមុនចែករំលែក។",
    ],
    "yaml-sensitive-data-masking",
    "core:documents",
    [
      "The pasted YAML stream contains more than 64 documents, exceeding the maximum multi-document scan ceiling.",
      "ស្ទ្រីម YAML ដែលបានបិទភ្ជាប់មានច្រើនជាង 64 ឯកសារ ដែលលើសដែនកំណត់អតិបរមានៃការស្កេនឯកសារច្រើន។",
    ],
    [
      "Split oversized manifest bundles into batches of at most 64 documents and inspect every batch.",
      "បំបែកបណ្ដុំ manifest ដ៏ធំជាក្រុមដែលមានមិនលើស 64 ឯកសារ ហើយពិនិត្យគ្រប់ក្រុមទាំងអស់។",
    ],
  ],
  "yaml-sensitive-data-masking": [
    [
      "Replace detected secrets, high-entropy tokens, sensitive keys, and secret comments with a custom redaction marker across the AST.",
      "ជំនួសព័ត៌មានសម្ងាត់ token entropy ខ្ពស់ សោរសើប និងមតិយោបល់សម្ងាត់ដោយសញ្ញាបិទបាំងតាមចិត្តនៅលើ AST ទាំងមូល។",
    ],
    [
      "Prepare shareable configuration copies while preserving document structure, anchor bindings, and non-sensitive settings.",
      "រៀបចំច្បាប់ចម្លងការកំណត់ដែលអាចចែករំលែកបាន ដោយរក្សារចនាសម្ព័ន្ធឯកសារ ការភ្ជាប់ anchor និងការកំណត់មិនរសើប។",
    ],
    [
      "Use masking whenever a support engineer or colleague needs a realistic config file without seeing real credentials.",
      "ប្រើការបិទបាំងពេលវិស្វករជំនួយ ឬសហការីត្រូវការឯកសារកំណត់ជាក់ស្ដែងដោយមិនឱ្យឃើញព័ត៌មានចូលប្រើពិត។",
    ],
    [
      "Enter YAML in source, select version, set the mask text in replacement, enable recoveryCopy if you need a local original backup, and run.",
      "បញ្ចូល YAML ក្នុង source ជ្រើស version កំណត់អត្ថបទជំនួសក្នុង replacement បើក recoveryCopy បើត្រូវការឯកសារដើមបម្រុង រួចដំណើរការ។",
    ],
    [
      "Redact AWS access keys, JWTs, and password anchors inside a production Compose file before attaching it to a vendor bug report.",
      "បិទបាំង AWS access key, JWT និង password anchor ក្នុងឯកសារ Compose ផលិតកម្ម មុនភ្ជាប់ទៅរបាយការណ៍កំហុសជូនអ្នកផ្គត់ផ្គង់។",
    ],
    [
      "Inspect the maskedNodes count and read the entire redacted output line by line before pasting it into an external ticket.",
      "ពិនិត្យចំនួន maskedNodes និងអានលទ្ធផលដែលបានបិទបាំងគ្រប់បន្ទាត់ មុនបិទភ្ជាប់ចូលក្នុងសំបុត្រជំនួយខាងក្រៅ។",
    ],
    [
      "Keep recoveryCopy disabled unless you intentionally want a local download of the unredacted original, and never share that recovery file.",
      "បិទ recoveryCopy លុះត្រាតែអ្នកពិតជាត្រូវការទាញយកច្បាប់ដើមក្នុងម៉ាស៊ីន ហើយកុំចែករំលែកឯកសារបម្រុងនោះជាដាច់ខាត។",
    ],
    "yaml-sanitizer",
    "core:unresolved",
    [
      "An alias references an undeclared anchor, so the masker cannot safely trace whether the target node holds a secret.",
      "alias យោងទៅ anchor ដែលមិនបានប្រកាស ដូច្នេះឧបករណ៍បិទបាំងមិនអាចតាមដានដោយសុវត្ថិភាពថាថ្នាំងគោលដៅមានព័ត៌មានសម្ងាត់ឬអត់។",
    ],
    [
      "Restore the missing anchor definition or remove the dangling alias before running sensitive data masking.",
      "ស្ដារនិយមន័យ anchor ដែលបាត់ ឬលុប alias ដែលគ្មានគោលដៅ មុនដំណើរការការបិទបាំងទិន្នន័យរសើប។",
    ],
  ],
  "yaml-secret-scanner": [
    [
      "Scan YAML values, keys, and comments for credential patterns, private keys, cloud tokens, and high-entropy secret strings.",
      "ស្កេនតម្លៃ សោ និងមតិយោបល់ YAML ដើម្បីរកលំនាំព័ត៌មានចូលប្រើ private key, token ពពក និងខ្សែអក្សរសម្ងាត់ដែលមាន entropy ខ្ពស់។",
    ],
    [
      "Catch randomized API tokens and bearer secrets even when they hide under generic field names like value or payload.",
      "ចាប់ API token ចៃដន្យ និង bearer secret ទោះបីវាត្រូវបានលាក់ក្រោមឈ្មោះវាលទូទៅដូចជា value ឬ payload ក៏ដោយ។",
    ],
    [
      "Run this deeper scan during pre-commit audits or repository cleanups where high-entropy leaks must not slip past review.",
      "ដំណើរការស្កេនស៊ីជម្រៅនេះពេលត្រួតពិនិត្យមុន commit ឬសម្អាត repository ដើម្បីកុំឱ្យលេចធ្លាយសោដែលមាន entropy ខ្ពស់។",
    ],
    [
      "Paste the YAML file into source, pick version 1.2 or 1.1, and run to list secret-key, secret-pattern, and high-entropy matches.",
      "បិទភ្ជាប់ឯកសារ YAML ក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីរាយ secret-key, secret-pattern និង high-entropy។",
    ],
    [
      "Audit an application.yaml file for stray GitHub personal access tokens, Slack webhooks, and 40-character random signing keys.",
      "ត្រួតពិនិត្យឯកសារ application.yaml ដើម្បីរក GitHub personal access token, Slack token និងសោចុះហត្ថលេខាចៃដន្យប្រវែង 40 តួអក្សរ។",
    ],
    [
      "Verify high-entropy hits against known public hashes or UUIDs so genuine secrets get rotated immediately while benign IDs stay clear.",
      "ផ្ទៀងផ្ទាត់លទ្ធផល high-entropy ទល់នឹង hash សាធារណៈ ឬ UUID ដើម្បីប្ដូរព័ត៌មានសម្ងាត់ពិតភ្លាមៗដោយមិនច្រឡំនឹង ID ធម្មតា។",
    ],
    [
      "If any live credential is detected in a committed file, revoke and rotate it at the provider rather than relying solely on redaction.",
      "បើរកឃើញព័ត៌មានចូលប្រើពិតក្នុងឯកសារដែលបាន commit ត្រូវលុបចោល និងប្ដូរសោថ្មីនៅអ្នកផ្ដល់សេវាភ្លាម មិនមែនគ្រាន់តែបិទបាំងទេ។",
    ],
    "yaml-sensitive-data-masking",
    "core:time",
    [
      "Complex or unusually dense YAML syntax exceeded the 750-millisecond client-side parsing time limit.",
      "វាក្យសម្ពន្ធ YAML ដែលស្មុគស្មាញ ឬក្រាស់ខុសធម្មតាបានលើសដែនកំណត់ពេលវេលាញែក 750 មិល្លីវិនាទីក្នុងកម្មវិធីរុករក។",
    ],
    [
      "Divide the oversized document into smaller YAML files and scan each piece separately within the time budget.",
      "បំបែកឯកសារដែលធំពេកជាឯកសារ YAML តូចៗ ហើយស្កេនផ្នែកនីមួយៗដាច់ដោយឡែកក្នុងដែនកំណត់ពេលវេលា។",
    ],
  ],
  "yaml-unsafe-tag-detector": [
    [
      "Inspect every YAML node for explicit tags outside the standard core tag set and classify PyYAML, Ruby, JavaScript, and SnakeYAML constructors.",
      "ពិនិត្យថ្នាំង YAML ទាំងអស់ដើម្បីរក tag ច្បាស់លាស់ក្រៅសំណុំ core ស្តង់ដារ និងបែងចែក constructor របស់ PyYAML, Ruby, JavaScript និង SnakeYAML។",
    ],
    [
      "Spot deserialization gadgets before an unsafe YAML loader instantiates arbitrary classes or executes OS commands.",
      "រកឃើញឧបករណ៍ deserialization គ្រោះថ្នាក់ មុនកម្មវិធីផ្ទុក YAML ដែលគ្មានសុវត្ថិភាពបង្កើត class ឬដំណើរការពាក្យបញ្ជាប្រព័ន្ធ។",
    ],
    [
      "Use this detector whenever accepting YAML uploads, plugin manifests, or legacy configs targeting Python, Java, or Ruby services.",
      "ប្រើឧបករណ៍នេះរាល់ពេលទទួលឯកសារ YAML ផ្ទុកឡើង, plugin manifest ឬការកំណត់ចាស់សម្រាប់សេវា Python, Java ឬ Ruby។",
    ],
    [
      "Paste the raw YAML document into source, choose version 1.2 or 1.1, and run to view each non-core tag, ecosystem, and offset.",
      "បិទភ្ជាប់ឯកសារ YAML ដើមក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីមើល tag ក្រៅ core, ecosystem និង offset។",
    ],
    [
      "Flag a !!python/object/apply or !!javax.script.ScriptEngineManager tag hidden inside an uploaded workflow template.",
      "សម្គាល់ tag !!python/object/apply ឬ !!javax.script.ScriptEngineManager ដែលលាក់ក្នុងពុម្ព workflow ដែលបានផ្ទុកឡើង។",
    ],
    [
      "Distinguish benign domain tags like CloudFormation !Ref from runtime constructor tags before deciding whether to strip or allow them.",
      "បែងចែក domain tag ធម្មតាដូចជា CloudFormation !Ref ចេញពី constructor tag គ្រោះថ្នាក់ មុនសម្រេចចិត្តដកចេញ ឬអនុញ្ញាត។",
    ],
    [
      "Always pair browser tag detection with safe loaders such as yaml.safe_load or SnakeYAML SafeConstructor on the receiving server.",
      "ប្រើការរក tag នេះរួមជាមួយ safe loader ដូចជា yaml.safe_load ឬ SnakeYAML SafeConstructor នៅលើម៉ាស៊ីនមេទទួលជានិច្ច។",
    ],
    "yaml-sanitizer",
    "core:depth",
    [
      "Deeply nested tagged collections exceed the 64-level parsing depth limit used to prevent stack exhaustion.",
      "collection ដែលមាន tag ជាន់គ្នាជ្រៅពេកលើសដែនកំណត់ជម្រៅ 64 កម្រិត សម្រាប់ការពារការពេញ stack។",
    ],
    [
      "Isolate a shallower section of the payload or reject abnormally deep untrusted input at the application boundary.",
      "បំបែកផ្នែកដែលមានជម្រៅតិចជាងដើម្បីពិនិត្យ ឬបដិសេធទិន្នន័យមិនទុកចិត្តដែលជ្រៅខុសធម្មតានៅច្រកចូលកម្មវិធី។",
    ],
  ],
  "yaml-alias-expansion-analyzer": [
    [
      "Compute expanded node counts, character totals, and maximum depth for YAML anchors and aliases without materializing the expanded tree.",
      "គណនាចំនួនថ្នាំងក្រោយពង្រីក ចំនួនតួអក្សរសរុប និងជម្រៅអតិបរមាសម្រាប់ YAML anchor និង alias ដោយមិនបង្កើតមែកធាងពង្រីកក្នុងអង្គចងចាំ។",
    ],
    [
      "Detect billion-laughs denial-of-service payloads and runaway alias amplification safely inside a bounded offline check.",
      "រកឃើញទិន្នន័យវាយប្រហារ billion-laughs DoS និងការពង្រីក alias ហួសកម្រិតដោយសុវត្ថិភាព ក្នុងការពិនិត្យគ្មានអ៊ីនធឺណិតដែលមានដែនកំណត់។",
    ],
    [
      "Analyze incoming YAML here before allowing user-supplied files with anchors into backend services or CI runners.",
      "វិភាគ YAML ដែលចូលមកទីនេះ មុនអនុញ្ញាតឱ្យឯកសារពីអ្នកប្រើដែលមាន anchor ចូលទៅក្នុងសេវា backend ឬ CI runner។",
    ],
    [
      "Place the YAML stream into source, pick version 1.2 or 1.1, and run to read expandedNodes, expandedCharacters, expandedDepth, and issues.",
      "ដាក់ស្ទ្រីម YAML ក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីអាន expandedNodes, expandedCharacters, expandedDepth និង issues។",
    ],
    [
      "Measure how a small 20-line chain of nested *a, *b, and *c aliases multiplies into tens of thousands of expanded nodes.",
      "វាស់មើលថាខ្សែចង្វាក់ alias *a, *b និង *c ត្រឹម 20 បន្ទាត់ អាចពង្រីកក្លាយជាថ្នាំងរាប់ម៉ឺនយ៉ាងដូចម្ដេច។",
    ],
    [
      "Compare raw input size against expandedNodes to spot disproportionate growth well before it reaches hard server limits.",
      "ប្រៀបធៀបទំហំប្រភពដើមជាមួយ expandedNodes ដើម្បីចាប់ការកើនឡើងខុសប្រក្រតីមុនវាប៉ះដែនកំណត់ម៉ាស៊ីនមេ។",
    ],
    [
      "Configure explicit alias count and memory caps in your production YAML parser even when upstream inputs look small on disk.",
      "កំណត់ដែនកំណត់ចំនួន alias និងអង្គចងចាំឱ្យច្បាស់ក្នុងកម្មវិធីញែក YAML ផលិតកម្ម ទោះបីឯកសារដើមមើលទៅតូចក៏ដោយ។",
    ],
    "yaml-anchor-and-alias-validator",
    "core:budget",
    [
      "Simulated alias expansion crossed the limit of 100 aliases, 50,000 expanded nodes, 1,000,000 characters, or 64 levels of depth.",
      "ការគណនាការពង្រីក alias បានលើសដែនកំណត់ 100 alias, 50,000 ថ្នាំង, 1,000,000 តួអក្សរ ឬជម្រៅ 64 កម្រិត។",
    ],
    [
      "Flatten chained aliases into direct references or reject the exponential payload instead of expanding it downstream.",
      "កាត់បន្ថយខ្សែចង្វាក់ alias ជាន់គ្នាទៅជាសេចក្ដីយោងផ្ទាល់ ឬបដិសេធទិន្នន័យពង្រីកស្វ័យគុណនោះមុនបញ្ជូនបន្ត។",
    ],
  ],
  "yaml-sanitizer": [
    [
      "Strip all comments, remove non-core custom tags and tag directives, and redact detected secrets into clean YAML output.",
      "ដកមតិយោបល់ទាំងអស់ លុប custom tag ក្រៅ core និង tag directive ហើយបិទបាំងព័ត៌មានសម្ងាត់ទៅជាលទ្ធផល YAML ស្អាត។",
    ],
    [
      "Neutralize common deserialization tags and credential leaks simultaneously before storing or sharing an untrusted document.",
      "បន្សាប deserialization tag ទូទៅ និងការលេចធ្លាយព័ត៌មានសម្ងាត់ក្នុងពេលតែមួយ មុនរក្សាទុក ឬចែករំលែកឯកសារមិនទុកចិត្ត។",
    ],
    [
      "Reach for the sanitizer when cleaning externally submitted YAML fixtures prior to archiving them in tests or docs.",
      "ប្រើឧបករណ៍សម្អាតសុវត្ថិភាពនេះពេលរៀបចំឯកសារ YAML ពីខាងក្រៅ មុនរក្សាទុកក្នុងករណីសាកល្បង ឬឯកសារ។",
    ],
    [
      "Load the raw YAML into source, pick version 1.2 or 1.1, customize the mask string in replacement, and run to sanitize.",
      "បញ្ចូល YAML ដើមក្នុង source ជ្រើស version 1.2 ឬ 1.1 កំណត់អត្ថបទជំនួសក្នុង replacement រួចដំណើរការដើម្បីសម្អាត។",
    ],
    [
      "Strip a !!python/name tag, inline debug comments, and a hardcoded bearer token from a customer-submitted config snippet.",
      "លុប tag !!python/name មតិយោបល់ debug ក្នុងបន្ទាត់ និង bearer token សរសេរផ្ទាល់ចេញពីកំណាត់ការកំណត់របស់អតិថិជន។",
    ],
    [
      "Diff the sanitized output against the original to confirm required application keys stayed intact while unsafe tags vanished.",
      "ប្រៀបធៀបលទ្ធផលដែលបានសម្អាតជាមួយឯកសារដើម ដើម្បីប្រាកដថាសោកម្មវិធីចាំបាច់នៅដដែល ខណៈ tag គ្រោះថ្នាក់ត្រូវបានដកចេញ។",
    ],
    [
      "Sanitization removes known YAML-level hazards only; validate schema constraints and business rules before feeding output to production.",
      "ការសម្អាតដកតែហានិភ័យកម្រិត YAML ដែលស្គាល់ប៉ុណ្ណោះ; ត្រូវផ្ទៀងផ្ទាត់ schema និងច្បាប់អាជីវកម្មមុនប្រើក្នុងផលិតកម្ម។",
    ],
    "yaml-security-analyzer",
    "core:cycle",
    [
      "A cyclic alias reference blocks safe AST traversal, preventing the sanitizer from rewriting anchors and secret nodes.",
      "សេចក្ដីយោង alias ជារង្វង់រារាំងការដើរពិនិត្យ AST ដោយសុវត្ថិភាព ធ្វើឱ្យមិនអាចសរសេរឡើងវិញ anchor និងថ្នាំងសម្ងាត់បាន។",
    ],
    [
      "Eliminate the recursive alias loop in the source document before sanitizing its tags, comments, and secrets.",
      "លុបរង្វង់ alias ដដែលៗក្នុងឯកសារប្រភព មុនដំណើរការសម្អាត tag, មតិយោបល់ និងព័ត៌មានសម្ងាត់។",
    ],
  ],
  "yaml-configuration-security-checker": [
    [
      "Audit YAML configuration mappings for risky hardening flags including privileged mode, root users, disabled TLS, hostPath mounts, and unpinned images.",
      "ត្រួតពិនិត្យ YAML mapping សម្រាប់ទង់ការកំណត់ដែលមានហានិភ័យ រួមមាន privileged, root user, បិទ TLS, hostPath mount និង image មិនចាក់សោកំណែ។",
    ],
    [
      "Catch common infrastructure misconfigurations early across Docker Compose, Kubernetes, and application config files.",
      "ចាប់កំហុសការកំណត់ហេដ្ឋារចនាសម្ព័ន្ធទូទៅបានឆាប់រហ័ស លើឯកសារ Docker Compose, Kubernetes និងការកំណត់កម្មវិធី។",
    ],
    [
      "Run this security checker before merging container or service manifests so weak defaults never reach production clusters.",
      "ដំណើរការឧបករណ៍ពិនិត្យសុវត្ថិភាពនេះមុន merge manifest កុងតឺន័រ ឬសេវា ដើម្បីកុំឱ្យតម្លៃលំនាំដើមខ្សោយចូលដល់ cluster ផលិតកម្ម។",
    ],
    [
      "Paste your configuration YAML into source, select version 1.2 or 1.1, and run to inspect per-document hardening rule findings.",
      "បិទភ្ជាប់ YAML ការកំណត់ក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីពិនិត្យការរកឃើញច្បាប់សុវត្ថិភាពតាមឯកសារ។",
    ],
    [
      "Identify a container running with runAsUser: 0, verify_ssl: false, and an unpinned nginx:latest image in a staging manifest.",
      "រកឃើញកុងតឺន័រដែលដំណើរការដោយ runAsUser: 0, verify_ssl: false និង image nginx:latest មិនចាក់សោក្នុង manifest staging។",
    ],
    [
      "Pin container images by immutable digest or explicit version tag and enforce runAsNonRoot: true wherever workloads allow it.",
      "ចាក់សោ container image ដោយ digest ថេរ ឬ tag កំណែច្បាស់លាស់ ហើយកំណត់ runAsNonRoot: true គ្រប់កន្លែងដែលសេវាអាចដំណើរការបាន។",
    ],
    [
      "These heuristic checks complement but do not replace cluster admission policies, RBAC reviews, and container image vulnerability scanning.",
      "ការពិនិត្យតាមច្បាប់ទាំងនេះជួយបំពេញបន្ថែម ប៉ុន្តែមិនជំនួសគោលការណ៍ admission cluster, ការពិនិត្យ RBAC និងការស្កេនភាពងាយរងគ្រោះ image ទេ។",
    ],
    "kubernetes-security-analyzer",
    "core:parse",
    [
      "Malformed YAML syntax or a duplicate mapping key halted parsing before configuration hardening rules could execute.",
      "វាក្យសម្ពន្ធ YAML ខុសទម្រង់ ឬសោស្ទួនក្នុង mapping បានបញ្ឈប់ការញែក មុនច្បាប់ពិនិត្យសុវត្ថិភាពការកំណត់អាចដំណើរការបាន។",
    ],
    [
      "Repair the syntax or duplicate key at the reported line and column, then rerun the configuration security check.",
      "ជួសជុលវាក្យសម្ពន្ធ ឬសោស្ទួននៅបន្ទាត់ និងជួរឈរដែលបានរាយការណ៍ រួចដំណើរការការពិនិត្យសុវត្ថិភាពម្ដងទៀត។",
    ],
  ],
};
