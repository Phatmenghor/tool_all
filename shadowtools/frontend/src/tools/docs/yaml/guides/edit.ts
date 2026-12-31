import type { YamlGuide } from "../guide";

export const editing: Record<string, YamlGuide> = {
  "yaml-formatter": [
    [
      "Standardize YAML spacing, line wrapping, and optional alphabetical mapping order without altering parsed values.",
      "រៀបចំចន្លោះការចូលបន្ទាត់ ការកាត់បន្ទាត់ និងការតម្រៀបសោតាមលំដាប់អក្ខរក្រមក្នុង YAML ដោយរក្សាតម្លៃដើម។",
    ],
    [
      "Turn dense or inconsistently spaced configuration files into uniform, review-ready block YAML.",
      "បម្លែងឯកសារកំណត់ដែលក្រាស់ ឬមានចន្លោះមិនស្មើគ្នា ទៅជា block YAML ដែលមានរបៀប និងងាយពិនិត្យ។",
    ],
    [
      "Reach for this formatter ahead of pull requests so diffs reflect real configuration changes rather than whitespace drift.",
      "ប្រើមុនបើក pull request ដើម្បីឱ្យ diff បង្ហាញតែការកែប្រែការកំណត់ពិតប្រាកដ ជំនួសឱ្យការផ្លាស់ប្ដូរចន្លោះ។",
    ],
    [
      "Paste YAML into source, select version 1.2 or 1.1, set indent between 1 and 8 spaces, toggle sortKeys if needed, and format.",
      "បិទភ្ជាប់ YAML ក្នុង source ជ្រើស version 1.2 ឬ 1.1 កំណត់ indent ពី 1 ដល់ 8 ចន្លោះ បើក sortKeys បើចាំបាច់ រួចដំណើរការ។",
    ],
    [
      "Normalize a sprawling Kubernetes values file copied from multiple contributors into clean two-space indentation.",
      "រៀបចំឯកសារ Kubernetes values ដែលចម្លងពីអ្នកអភិវឌ្ឍន៍ច្រើននាក់ ឱ្យមានការចូលបន្ទាត់ពីរចន្លោះស្មើគ្នា។",
    ],
    [
      "Keep sortKeys disabled whenever key order documents deployment steps or anchors rely on declaration sequence.",
      "បិទ sortKeys នៅពេលលំដាប់សោមានន័យសម្រាប់ជំហានដាក់ពង្រាយ ឬនៅពេល anchor ពឹងផ្អែកលើលំដាប់ប្រកាស។",
    ],
    [
      "Formatting runs locally in the browser, yet always scrub embedded tokens before committing formatted output to shared repositories.",
      "ការរៀបចំទម្រង់ដំណើរការក្នុងកម្មវិធីរុករក ប៉ុន្តែត្រូវលុប token សម្ងាត់មុន commit លទ្ធផលទៅ repository រួម។",
    ],
    "yaml-diff-checker",
    "core:parse",
    [
      "A stray colon, unclosed quote, or duplicate mapping key prevents the YAML parser from building a valid AST.",
      "សញ្ញាចុចពីរលើស សញ្ញាសម្រង់មិនបានបិទ ឬសោស្ទួនក្នុង mapping រារាំងកម្មវិធីញែកមិនឱ្យបង្កើត AST ត្រឹមត្រូវ។",
    ],
    [
      "Inspect the reported line and column, repair the broken scalar or mapping entry, and rerun the formatter.",
      "ពិនិត្យបន្ទាត់ និងជួរឈរដែលបានរាយការណ៍ ជួសជុល scalar ឬ mapping ដែលខូច រួចរៀបចំទម្រង់ម្ដងទៀត។",
    ],
  ],
  "yaml-minifier": [
    [
      "Compress multi-line YAML into compact flow collections while stripping comments and folding block scalars into quoted strings.",
      "បង្រួម YAML ច្រើនបន្ទាត់ទៅជា flow collection ខ្លី ដោយដកមតិយោបល់ និងបម្លែង block scalar ជាខ្សែអក្សរក្នុងសញ្ញាសម្រង់។",
    ],
    [
      "Shrink payload byte counts for environment variables, inline annotations, or bandwidth-constrained transport channels.",
      "កាត់បន្ថយទំហំបៃសម្រាប់អថេរបរិស្ថាន កំណត់សម្គាល់ក្នុងបន្ទាត់ ឬបណ្ដាញផ្ញើទិន្នន័យដែលមានដែនកំណត់ទំហំ។",
    ],
    [
      "Choose minification when embedding small structured data inside HTTP headers, CLI flags, or single-line log fields.",
      "ជ្រើសការបង្រួមនៅពេលដាក់ទិន្នន័យរចនាសម្ព័ន្ធតូចក្នុង HTTP header, ទង់ CLI ឬវាលកំណត់ហេតុមួយបន្ទាត់។",
    ],
    [
      "Load your document into source, pick the target YAML version for scalar resolution, and run to generate compact flow output.",
      "បញ្ចូលឯកសារក្នុង source ជ្រើស version របស់ YAML សម្រាប់ការបកស្រាយ scalar រួចដំណើរការដើម្បីបង្កើតលទ្ធផល flow បង្រួម។",
    ],
    [
      "Pack a structured webhook rule set into a compact single-line string suitable for a CI secret variable.",
      "បង្រួមសំណុំច្បាប់ webhook ជារចនាសម្ព័ន្ធខ្សែអក្សរមួយបន្ទាត់ សម្រាប់ដាក់ក្នុងអថេរសម្ងាត់របស់ CI។",
    ],
    [
      "Retain the original commented file in version control because minification permanently discards editorial notes and blank lines.",
      "រក្សាឯកសារដើមដែលមានមតិយោបល់ក្នុងប្រព័ន្ធគ្រប់គ្រងកំណែ ព្រោះការបង្រួមនឹងលុបកំណត់សម្គាល់ និងបន្ទាត់ទទេទាំងអស់។",
    ],
    [
      "Verify downstream consumers accept YAML flow syntax safely and avoid pasting unredacted credentials into minified CLI arguments.",
      "បញ្ជាក់ថាកម្មវិធីទទួលគាំទ្រវាក្យសម្ពន្ធ YAML flow ដោយសុវត្ថិភាព និងកុំដាក់ព័ត៌មានសម្ងាត់ក្នុងអាគុយម៉ង់ CLI។",
    ],
    "yaml-formatter",
    "core:size",
    [
      "The submitted document or its compact serialization crosses the 200,000-character browser processing limit.",
      "ឯកសារដែលបានបញ្ចូល ឬលទ្ធផលបង្រួមមានចំនួនតួអក្សរលើសដែនកំណត់ 200,000 តួអក្សររបស់កម្មវិធីរុករក។",
    ],
    [
      "Split oversized streams into independent documents and minify each payload separately within the character cap.",
      "បំបែកឯកសារដែលមានទំហំធំពេកជាផ្នែកដាច់ដោយឡែក ហើយបង្រួមផ្នែកនីមួយៗក្នុងដែនកំណត់តួអក្សរ។",
    ],
  ],
  "yaml-editor": [
    [
      "Modify YAML interactively with immediate AST parsing, customizable indentation, and optional alphabetical key ordering.",
      "កែសម្រួល YAML ដោយផ្ទាល់ជាមួយការញែក AST ភ្លាមៗ ការកំណត់ការចូលបន្ទាត់តាមចិត្ត និងការតម្រៀបសោតាមអក្ខរក្រមជាជម្រើស។",
    ],
    [
      "Apply quick hand edits to configuration snippets while verifying structural soundness before copying the updated text.",
      "អនុវត្តការកែដោយដៃរហ័សលើកំណាត់ការកំណត់ ព្រមទាំងផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធមុនចម្លងអត្ថបទដែលបានកែ។",
    ],
    [
      "Open the editor during incident debugging or staging tweaks when you need instant feedback on every manual adjustment.",
      "បើកកម្មវិធីកែសម្រួលពេលដោះស្រាយបញ្ហា ឬកែការកំណត់ staging ដើម្បីទទួលមតិត្រឡប់ភ្លាមៗក្រោយការកែនីមួយៗ។",
    ],
    [
      "Edit directly inside source, confirm version matches your runtime, adjust indent and sortKeys, then run to validate and serialize.",
      "កែផ្ទាល់ក្នុង source បញ្ជាក់ថា version ត្រូវនឹងកម្មវិធីដំណើរការ កំណត់ indent និង sortKeys រួចដំណើរការដើម្បីផ្ទៀងផ្ទាត់។",
    ],
    [
      "Update replica counts, timeout thresholds, and feature flags inside a service manifest before pasting it into a release ticket.",
      "ធ្វើបច្ចុប្បន្នភាពចំនួន replica ដែនកំណត់ timeout និង feature flag ក្នុង manifest សេវាមុនបិទភ្ជាប់ក្នុងសំបុត្រ release។",
    ],
    [
      "Quote values like yes, on, or version numbers such as 1.10 explicitly when working with YAML 1.1 consumers.",
      "ដាក់សញ្ញាសម្រង់លើតម្លៃដូចជា yes, on ឬលេខកំណែ 1.10 ឱ្យច្បាស់នៅពេលធ្វើការជាមួយកម្មវិធីទទួល YAML 1.1។",
    ],
    [
      "Edits stay exclusively in memory on your device; replace real passwords with placeholder tokens before sharing edited snippets.",
      "ការកែប្រែស្ថិតតែក្នុងអង្គចងចាំឧបករណ៍អ្នកប៉ុណ្ណោះ; ជំនួសពាក្យសម្ងាត់ពិតដោយ placeholder មុនចែករំលែកកំណាត់កូដ។",
    ],
    "yaml-validator",
    "core:parse",
    [
      "A manual edit introduced an unclosed string, mismatched indentation level, or invalid mapping indicator.",
      "ការកែដោយដៃបានបង្កឱ្យមានខ្សែអក្សរមិនបានបិទ កម្រិតចូលបន្ទាត់ខុសគ្នា ឬសញ្ញា mapping មិនត្រឹមត្រូវ។",
    ],
    [
      "Check the line and column highlighted in the parser error, close the quote or align sibling keys, and run again.",
      "ពិនិត្យបន្ទាត់ និងជួរឈរក្នុងសារកំហុស បិទសញ្ញាសម្រង់ ឬតម្រឹមសោនៅកម្រិតដូចគ្នា រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "yaml-viewer": [
    [
      "Display the exact original YAML text after confirming syntax validity and verifying safe, resolvable alias references.",
      "បង្ហាញអត្ថបទ YAML ដើមទាំងស្រុង ក្រោយបញ្ជាក់ភាពត្រឹមត្រូវនៃវាក្យសម្ពន្ធ និងផ្ទៀងផ្ទាត់សេចក្ដីយោង alias ដែលមានសុវត្ថិភាព។",
    ],
    [
      "Inspect untouched source formatting, inline comments, and anchor placements without reserializing a single character.",
      "ពិនិត្យទម្រង់ប្រភពដើម មតិយោបល់ក្នុងបន្ទាត់ និងទីតាំង anchor ដោយមិនសរសេរឡើងវិញសូម្បីតែមួយតួអក្សរ។",
    ],
    [
      "Ideal for auditing vendor-supplied manifests or generated exports where preserving literal quoting and comments is essential.",
      "សមស្របសម្រាប់ពិនិត្យ manifest ពីអ្នកផ្គត់ផ្គង់ ឬឯកសារនាំចេញដែលត្រូវរក្សាសញ្ញាសម្រង់ និងមតិយោបល់ដើម។",
    ],
    [
      "Supply the verbatim text in source, choose version to match the producer's YAML dialect, and run to inspect safely.",
      "បញ្ចូលអត្ថបទដើមទាំងស្រុងក្នុង source ជ្រើស version ឱ្យត្រូវនឹងកំណែ YAML របស់អ្នកបង្កើត រួចដំណើរការដើម្បីពិនិត្យ។",
    ],
    [
      "Read a third-party Helm chart values export verbatim to confirm how multiline scripts and comments were originally authored.",
      "អានឯកសារ values របស់ Helm chart ពីភាគីទីបីទាំងស្រុង ដើម្បីមើលរបៀបសរសេរស្គ្រីបច្រើនបន្ទាត់ និងមតិយោបល់ដើម។",
    ],
    [
      "Switch to the tree viewer whenever deeply nested mappings make linear text inspection slow or error-prone.",
      "ប្ដូរទៅកម្មវិធីមើលមែកធាង នៅពេល mapping មានស្រទាប់ជ្រៅធ្វើឱ្យការអានអត្ថបទតាមបន្ទាត់យឺត ឬងាយច្រឡំ។",
    ],
    [
      "Although alias expansion bombs are blocked during inspection, review untrusted custom tags carefully before loading the file elsewhere.",
      "ទោះបីការពង្រីក alias ហួសកម្រិតត្រូវបានទប់ស្កាត់ ត្រូវពិនិត្យ custom tag ដែលមិនទុកចិត្តមុនផ្ទុកឯកសារក្នុងកម្មវិធីផ្សេង។",
    ],
    "yaml-tree-viewer",
    "core:unresolved",
    [
      "An alias such as *defaults references an anchor name that was never declared earlier in the same document.",
      "alias ដូចជា *defaults យោងទៅឈ្មោះ anchor ដែលមិនបានប្រកាសមុននោះនៅក្នុងឯកសារដូចគ្នា។",
    ],
    [
      "Define the missing &anchor before its first alias reference or correct the misspelled alias identifier.",
      "ប្រកាស &anchor ដែលបាត់នៅមុនសេចក្ដីយោង alias ដំបូង ឬកែអក្ខរាវិរុទ្ធឈ្មោះ alias ឱ្យត្រូវគ្នា។",
    ],
  ],
  "yaml-tree-viewer": [
    [
      "Render every document in a YAML stream as an expandable hierarchy showing mappings, sequences, scalars, and alias targets.",
      "បង្ហាញឯកសារនីមួយៗក្នុងស្ទ្រីម YAML ជាមែកធាងដែលអាចពន្លាបាន ដោយបង្ហាញ mapping, sequence, scalar និងគោលដៅ alias។",
    ],
    [
      "Navigate complex nested configurations visually and trace exact parent-to-child paths across multi-document files.",
      "រុករកការកំណត់ដែលមានស្រទាប់ស្មុគស្មាញតាមរូបភាពមែកធាង និងតាមដានផ្លូវពីថ្នាំងមេទៅថ្នាំងកូនក្នុងឯកសារច្រើនផ្នែក។",
    ],
    [
      "Use this explorer when onboarding onto unfamiliar Kubernetes, OpenAPI, or CI pipelines that span hundreds of lines.",
      "ប្រើឧបករណ៍រុករកនេះពេលស្វែងយល់ពីឯកសារ Kubernetes, OpenAPI ឬ CI pipeline ដែលមានរាប់រយបន្ទាត់។",
    ],
    [
      "Enter your YAML stream into source, pick version 1.2 or 1.1, and execute to expand branches from $[0] downward.",
      "បញ្ចូលស្ទ្រីម YAML ក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីពន្លាសាខាចាប់ពី $[0] ចុះក្រោម។",
    ],
    [
      "Locate the exact container volumeMount path inside a multi-document Kubernetes deployment bundle without losing indentation context.",
      "រកទីតាំង volumeMount របស់កុងតឺន័រក្នុងឯកសារ Kubernetes deployment ច្រើនផ្នែកដោយមិនវង្វេងកម្រិតចូលបន្ទាត់។",
    ],
    [
      "Verify whether a branch is a mapping {} or sequence [] before drafting path queries or automated patches.",
      "ពិនិត្យថាសាខាណាមួយជា mapping {} ឬ sequence [] មុនសរសេរសំណួរផ្លូវ ឬការកែស្វ័យប្រវត្តិ។",
    ],
    [
      "Tree nodes display literal scalar values from your input, so mask credentials prior to capturing screenshots for documentation.",
      "ថ្នាំងមែកធាងបង្ហាញតម្លៃ scalar ដើមពីទិន្នន័យបញ្ចូល ដូច្នេះត្រូវបិទបាំងព័ត៌មានសម្ងាត់មុនថតរូបអេក្រង់សម្រាប់ឯកសារ។",
    ],
    "yaml-path-generator",
    "core:nodes",
    [
      "The submitted YAML stream exceeds the 20,000-node ceiling enforced to keep browser tree rendering responsive.",
      "ស្ទ្រីម YAML ដែលបានបញ្ចូលមានចំនួនថ្នាំងលើសដែនកំណត់ 20,000 ថ្នាំង ដើម្បីរក្សាដំណើរការបង្ហាញមែកធាងឱ្យរលូន។",
    ],
    [
      "Extract a single document or representative subtree and inspect it independently within the node budget.",
      "ស្រង់យកឯកសារតែមួយ ឬមែកធាងរងតំណាងមួយ ហើយពិនិត្យវាដោយឡែកក្នុងដែនកំណត់ចំនួនថ្នាំង។",
    ],
  ],
  "yaml-syntax-highlighter": [
    [
      "Colorize keys, scalars, anchors, comments, and document markers while keeping every character of the input intact.",
      "បន្ថែមពណ៌លើសោ, scalar, anchor, មតិយោបល់ និងសញ្ញាបំបែកឯកសារ ដោយរក្សាតួអក្សរទាំងអស់នៃប្រភពឱ្យនៅដដែល។",
    ],
    [
      "Make token boundaries and quoting nuances immediately visible during technical reviews and documentation prep.",
      "ធ្វើឱ្យព្រំដែន token និងភាពខុសគ្នានៃសញ្ញាសម្រង់ងាយមើលឃើញភ្លាមៗ ក្នុងការពិនិត្យបច្ចេកទេស និងការរៀបចំឯកសារ។",
    ],
    [
      "Helpful whenever plain-text logs or copied snippets hide where a comment starts or whether a string is quoted.",
      "មានប្រយោជន៍នៅពេលអត្ថបទធម្មតាពិបាកមើលថា មតិយោបល់ចាប់ផ្ដើមត្រង់ណា ឬខ្សែអក្សរមានសញ្ញាសម្រង់ឬអត់។",
    ],
    [
      "Paste the raw YAML document into source, select the appropriate version, and run to render syntax-colored output.",
      "បិទភ្ជាប់ឯកសារ YAML ដើមក្នុង source ជ្រើស version ដែលសមស្រប រួចដំណើរការដើម្បីបង្ហាញលទ្ធផលមានពណ៌វាក្យសម្ពន្ធ។",
    ],
    [
      "Spot an unquoted hash symbol inside a database URL that accidentally turned the rest of the line into a comment.",
      "រកសញ្ញា # ដែលមិនបានដាក់ក្នុងសញ្ញាសម្រង់ក្នុង URL មូលដ្ឋានទិន្នន័យ ដែលធ្វើឱ្យផ្នែកសេសសល់នៃបន្ទាត់ក្លាយជាមតិយោបល់។",
    ],
    [
      "Pair visual highlighting with the data type analyzer whenever implicit YAML 1.1 coercion could surprise a reader.",
      "ប្រើការបង្ហាញពណ៌រួមជាមួយឧបករណ៍វិភាគប្រភេទទិន្នន័យ នៅពេលការបម្លែងប្រភេទស្វ័យប្រវត្តិ YAML 1.1 អាចបង្កការភ័ន្តច្រឡំ។",
    ],
    [
      "Highlighting improves readability only; run dedicated security scanners before trusting pasted manifests from external sources.",
      "ការបង្ហាញពណ៌ជួយតែការអានប៉ុណ្ណោះ; ត្រូវប្រើឧបករណ៍ស្កេនសុវត្ថិភាពផ្ទាល់ មុនទុកចិត្តឯកសារពីប្រភពខាងក្រៅ។",
    ],
    "yaml-syntax-checker",
    "core:documents",
    [
      "The YAML stream contains more than 64 document separators, exceeding the maximum multi-document count.",
      "ស្ទ្រីម YAML មានឯកសារច្រើនជាង 64 ផ្នែក ដែលលើសពីចំនួនឯកសារអតិបរមាក្នុងស្ទ្រីមតែមួយ។",
    ],
    [
      "Divide the large multi-document stream into smaller batches of 64 documents or fewer before highlighting.",
      "បំបែកស្ទ្រីមឯកសារច្រើនជាក្រុមតូចៗដែលមានមិនលើសពី 64 ឯកសារ មុនដំណើរការបង្ហាញពណ៌។",
    ],
  ],
  "yaml-comment-remover": [
    [
      "Strip all leading, inline, and trailing YAML comments and extra blank separator lines while keeping every data node.",
      "លុបមតិយោបល់ខាងដើម ក្នុងបន្ទាត់ និងខាងចុង រួមទាំងបន្ទាត់ទទេបន្ថែម ដោយរក្សាថ្នាំងទិន្នន័យ YAML ទាំងអស់។",
    ],
    [
      "Produce clean, annotation-free configuration artifacts ready for production pipelines or external customer delivery.",
      "បង្កើតឯកសារការកំណត់ស្អាតគ្មានកំណត់សម្គាល់ សម្រាប់ប្រើក្នុងបំពង់ផលិតកម្ម ឬប្រគល់ជូនអតិថិជនខាងក្រៅ។",
    ],
    [
      "Run this cleaner before exporting templates that still contain internal TODOs, scratch notes, or commented-out settings.",
      "ដំណើរការឧបករណ៍សម្អាតនេះមុននាំចេញពុម្ពដែលនៅសល់កំណត់សម្គាល់ TODO ឬការកំណត់ដែលបានបិទជាមតិយោបល់។",
    ],
    [
      "Insert your commented YAML into source, choose version 1.2 or 1.1, and execute to serialize a comment-free result.",
      "បញ្ចូល YAML ដែលមានមតិយោបល់ក្នុង source ជ្រើស version 1.2 ឬ 1.1 រួចដំណើរការដើម្បីបង្កើតលទ្ធផលគ្មានមតិយោបល់។",
    ],
    [
      "Remove draft reviewer notes and disabled staging endpoints from an OpenAPI specification before publishing it publicly.",
      "លុបកំណត់សម្គាល់ព្រាងរបស់អ្នកពិនិត្យ និង endpoint staging ដែលបានបិទចេញពីឯកសារ OpenAPI មុនផ្សព្វផ្សាយជាសាធារណៈ។",
    ],
    [
      "Archive the annotated source file separately so future maintainers still understand why specific defaults were chosen.",
      "រក្សាទុកឯកសារប្រភពដែលមានមតិយោបល់ដោយឡែក ដើម្បីឱ្យអ្នកថែទាំពេលក្រោយយល់ពីមូលហេតុនៃការជ្រើសតម្លៃលំនាំដើម។",
    ],
    [
      "Removing comments never strips secrets stored in active keys or values; run sensitive data masking afterward if sharing externally.",
      "ការលុបមតិយោបល់មិនដកព័ត៌មានសម្ងាត់ក្នុងសោ ឬតម្លៃសកម្មទេ; ត្រូវបិទបាំងទិន្នន័យរសើបបន្ថែមមុនចែករំលែកខាងក្រៅ។",
    ],
    "yaml-sensitive-data-masking",
    "core:collection",
    [
      "A single mapping or sequence exceeds the 2,000-entry collection cap enforced during browser AST traversal.",
      "mapping ឬ sequence តែមួយមានធាតុលើសដែនកំណត់ 2,000 ធាតុ ដែលបានកំណត់សម្រាប់ការដើរពិនិត្យ AST ក្នុងកម្មវិធីរុករក។",
    ],
    [
      "Break oversized lists or maps into smaller logical sections and strip comments from each chunk separately.",
      "បំបែកបញ្ជី ឬ mapping ដ៏ធំជាផ្នែកតូចៗតាមតក្កវិជ្ជា ហើយលុបមតិយោបល់លើផ្នែកនីមួយៗដាច់ដោយឡែក។",
    ],
  ],
  "yaml-indentation-fixer": [
    [
      "Normalize valid YAML indentation to a uniform space width and repair simple leading tabs outside block scalars.",
      "រៀបចំការចូលបន្ទាត់ YAML ដែលត្រឹមត្រូវឱ្យមានទទឹងដកឃ្លាស្មើគ្នា និងជួសជុល tab ខាងដើមបន្ទាត់ក្រៅ block scalar។",
    ],
    [
      "Recover hand-edited files damaged by editor tab characters and unify mixed two-space and four-space nesting.",
      "ជួសជុលឯកសារដែលខូចដោយតួអក្សរ tab ពីកម្មវិធីកែអត្ថបទ និងបង្រួបបង្រួមការចូលបន្ទាត់ 2 និង 4 ចន្លោះឱ្យស្មើគ្នា។",
    ],
    [
      "Apply this tool after pasting snippets from chat apps, wikis, or spreadsheets that inject tab characters at line starts.",
      "ប្រើឧបករណ៍នេះក្រោយចម្លងកំណាត់កូដពីកម្មវិធីជជែក វិគី ឬតារាងដែលបន្ថែមតួអក្សរ tab នៅដើមបន្ទាត់។",
    ],
    [
      "Paste the misaligned file into source, pick version, specify the target space width in indent, and run to normalize.",
      "បិទភ្ជាប់ឯកសារដែលចូលបន្ទាត់មិនស្មើក្នុង source ជ្រើស version កំណត់ចំនួនដកឃ្លាគោលដៅក្នុង indent រួចដំណើរការ។",
    ],
    [
      "Clean up a Docker Compose file where copied service blocks introduced illegal leading tabs and uneven nesting widths.",
      "សម្អាតឯកសារ Docker Compose ដែលការចម្លងប្លុកសេវាបានបន្ថែម tab ខាងដើមខុសច្បាប់ និងទទឹងចូលបន្ទាត់មិនស្មើគ្នា។",
    ],
    [
      "Diff the repaired YAML carefully whenever tabs were replaced, because tab-to-space expansion can shift intended nesting.",
      "ប្រៀបធៀប diff នៃ YAML ដែលបានជួសជុលយ៉ាងប្រុងប្រយ័ត្ន ព្រោះការប្ដូរ tab ជាចន្លោះអាចប្ដូរកម្រិតស្រទាប់ដែលចង់បាន។",
    ],
    [
      "Verify inferred structural repairs on access-control or firewall policies before applying the rewritten file to any environment.",
      "ផ្ទៀងផ្ទាត់ការជួសជុលរចនាសម្ព័ន្ធលើគោលការណ៍សិទ្ធិចូលប្រើ ឬ firewall មុនអនុវត្តឯកសារដែលបានសរសេរឡើងវិញ។",
    ],
    "yaml-indentation-checker",
    "core:parse",
    [
      "Ambiguous space-only misalignment, broken block scalar indentation, or unclosed brackets cannot be safely guessed.",
      "ការចូលបន្ទាត់ដកឃ្លាមិនច្បាស់លាស់ ការចូលបន្ទាត់ block scalar ដែលខូច ឬវង់ក្រចកមិនបិទ មិនអាចស្មានជួសជុលដោយសុវត្ថិភាពបានទេ។",
    ],
    [
      "Manually align the reported line with its intended parent or sibling key, then rerun to standardize the entire document.",
      "តម្រឹមបន្ទាត់ដែលបានរាយការណ៍ដោយដៃឱ្យត្រូវនឹងសោមេ ឬសោកម្រិតដូចគ្នា រួចដំណើរការម្ដងទៀតដើម្បីរៀបចំឯកសារទាំងមូល។",
    ],
  ],
  "yaml-key-sorter": [
    [
      "Alphabetically order every mapping's keys across all documents while checking that anchor-and-alias bindings stay intact.",
      "តម្រៀបសោរបស់ mapping ទាំងអស់តាមលំដាប់អក្ខរក្រមក្នុងឯកសារទាំងមូល ដោយធានាថាការភ្ជាប់ anchor និង alias នៅតែត្រឹមត្រូវ។",
    ],
    [
      "Establish deterministic key ordering so environment configs, localization tables, and schemas remain easy to compare.",
      "បង្កើតលំដាប់សោដែលមានស្ថិរភាព ដើម្បីឱ្យការកំណត់បរិស្ថាន តារាងភាសា និង schema ងាយស្រួលប្រៀបធៀបគ្នា។",
    ],
    [
      "Select this sorter when comparing two large configuration exports whose keys were emitted in arbitrary runtime order.",
      "ជ្រើសឧបករណ៍តម្រៀបនេះពេលប្រៀបធៀបឯកសារកំណត់ធំពីរដែលសោត្រូវបានបញ្ចេញតាមលំដាប់មិនទៀងទាត់។",
    ],
    [
      "Provide the document in source, set version to match your YAML schema, and run to sort every nested mapping alphabetically.",
      "ផ្ដល់ឯកសារក្នុង source កំណត់ version ឱ្យត្រូវនឹង YAML schema របស់អ្នក រួចដំណើរការដើម្បីតម្រៀប mapping គ្រប់ជាន់។",
    ],
    [
      "Canonicalize a Helm values file and its staging override alphabetically so missing or diverging keys stand out immediately.",
      "តម្រៀបសោក្នុងឯកសារ Helm values និងឯកសារ staging override តាមអក្ខរក្រម ដើម្បីងាយរកសោដែលបាត់ ឬខុសគ្នា។",
    ],
    [
      "Leave sequence ordering untouched as expected, and confirm that no downstream tool assigns special meaning to mapping key order.",
      "លំដាប់ sequence ត្រូវបានរក្សាដដែល ហើយសូមបញ្ជាក់ថាគ្មានកម្មវិធីទទួលណាអាស្រ័យលើលំដាប់សោនៃ mapping ទេ។",
    ],
    [
      "Sorting fails fast rather than silently rewiring aliases when duplicate anchor names would resolve differently after reordering.",
      "ការតម្រៀបនឹងបញ្ឈប់ភ្លាមជំនួសឱ្យការប្ដូរការភ្ជាប់ alias ដោយស្ងាត់ៗ ប្រសិនបើឈ្មោះ anchor ស្ទួននឹងយោងតម្លៃផ្សេងក្រោយតម្រៀប។",
    ],
    "yaml-semantic-comparison",
    "core:anchorOrder",
    [
      "The document reuses an anchor name, so sorting mapping keys could change which anchor definition an alias resolves to.",
      "ឯកសារប្រើឈ្មោះ anchor ដដែលម្ដងទៀត ដូច្នេះការតម្រៀបសោអាចប្ដូរនិយមន័យ anchor ដែល alias ត្រូវយោងទៅ។",
    ],
    [
      "Give each anchor a distinct name with the anchor editor before sorting keys across the document.",
      "ដាក់ឈ្មោះខុសគ្នាឱ្យ anchor នីមួយៗដោយប្រើកម្មវិធីកែ anchor មុនពេលតម្រៀបសោក្នុងឯកសារ។",
    ],
  ],
  "yaml-anchor-and-alias-editor": [
    [
      "Safely rename a YAML anchor definition and automatically update every matching alias reference across the stream.",
      "ប្ដូរឈ្មោះនិយមន័យ YAML anchor ដោយសុវត្ថិភាព និងធ្វើបច្ចុប្បន្នភាពសេចក្ដីយោង alias ដែលត្រូវគ្នាទាំងអស់ក្នុងស្ទ្រីមដោយស្វ័យប្រវត្តិ។",
    ],
    [
      "Refactor vague or colliding anchor identifiers without breaking references or accidentally altering plain text strings.",
      "កែឈ្មោះ anchor ដែលមិនច្បាស់ ឬជាន់គ្នា ដោយមិនធ្វើឱ្យខូចសេចក្ដីយោង ឬកែច្រឡំខ្សែអក្សរធម្មតាដែលមានពាក្យដូចគ្នា។",
    ],
    [
      "Use AST-aware anchor renaming instead of text find-and-replace whenever anchor names overlap with normal key or string words.",
      "ប្រើការប្ដូរឈ្មោះ anchor តាម AST ជំនួស find-and-replace អត្ថបទ នៅពេលឈ្មោះ anchor ដូចពាក្យក្នុងសោ ឬខ្សែអក្សរធម្មតា។",
    ],
    [
      "Paste the file into source, select version, enter the existing name in anchor without &, type the new name in replacement, and run.",
      "បិទភ្ជាប់ឯកសារក្នុង source ជ្រើស version បញ្ចូលឈ្មោះចាស់ក្នុង anchor ដោយគ្មាន & វាយឈ្មោះថ្មីក្នុង replacement រួចដំណើរការ។",
    ],
    [
      "Rename a generic &defaults anchor in a GitLab CI pipeline to &node_defaults before introducing a second &python_defaults block.",
      "ប្ដូរឈ្មោះ anchor &defaults ក្នុង GitLab CI pipeline ទៅជា &node_defaults មុនបន្ថែមប្លុក &python_defaults ទីពីរ។",
    ],
    [
      "Choose descriptive alphanumeric or underscore identifiers without spaces or flow punctuation like brackets and commas.",
      "ជ្រើសឈ្មោះដែលមានន័យដោយប្រើតួអក្សរ លេខ ឬសញ្ញា _ ដោយគ្មានដកឃ្លា ឬវណ្ណយុត្តិ flow ដូចជាវង់ក្រចក និងក្បៀស។",
    ],
    [
      "Review the renamed count in the output metadata and validate aliases afterward to confirm no external template expected the old name.",
      "ពិនិត្យចំនួន renamed ក្នុងលទ្ធផល ហើយផ្ទៀងផ្ទាត់ alias ម្ដងទៀត ដើម្បីប្រាកដថាគ្មានពុម្ពខាងក្រៅរំពឹងឈ្មោះចាស់ទេ។",
    ],
    "yaml-anchor-and-alias-validator",
    "core:anchorMissing",
    [
      "No anchor definition matching the requested identifier exists in any document of the submitted YAML stream.",
      "គ្មាននិយមន័យ anchor ដែលត្រូវនឹងឈ្មោះដែលបានស្នើសុំនៅក្នុងឯកសារណាមួយនៃស្ទ្រីម YAML ឡើយ។",
    ],
    [
      "Confirm the exact anchor spelling without a leading & prefix and ensure it is declared in the pasted source.",
      "បញ្ជាក់អក្ខរាវិរុទ្ធឈ្មោះ anchor ឱ្យត្រឹមត្រូវដោយគ្មានបុព្វបទ & ហើយប្រាកដថាវាត្រូវបានប្រកាសក្នុងប្រភព។",
    ],
  ],
};
