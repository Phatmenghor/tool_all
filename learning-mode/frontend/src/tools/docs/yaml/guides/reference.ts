import type { YamlGuide } from "../guide";

export const reference: Record<string, YamlGuide> = {
  "yaml-syntax-reference": [
    [
      "Browse core YAML grammar rules covering mappings, sequences, indentation, comments, document markers, directives, and quoting.",
      "រុករកច្បាប់វាក្យសម្ពន្ធ YAML ស្នូល រួមមាន mapping, sequence, ការចូលបន្ទាត់, មតិយោបល់, សញ្ញាបំបែកឯកសារ, directive និងសញ្ញាសម្រង់។",
    ],
    [
      "Confirm exact punctuation, spacing, and escaping rules without opening external specifications while editing configuration files.",
      "ផ្ទៀងផ្ទាត់ច្បាប់សញ្ញាវណ្ណយុត្តិ ដកឃ្លា និងការ escape យ៉ាងច្បាស់ ដោយមិនបាច់បើកឯកសារ specification ខាងក្រៅពេលកែកំណត់។",
    ],
    [
      "Consult this catalog whenever a parser rejects a colon inside a plain scalar, a directive placement, or nested indentation.",
      "ពិគ្រោះបញ្ជីនេះរាល់ពេលកម្មវិធីញែកបដិសេធសញ្ញា : ក្នុង plain scalar, ទីតាំង directive ឬការចូលបន្ទាត់ក្នុងស្រទាប់។",
    ],
    [
      "Enter mapping, sequence, directive, or comment into search to display matching grammar rules and minimal YAML snippets.",
      "វាយពាក្យ mapping, sequence, directive ឬ comment ក្នុង search ដើម្បីបង្ហាញច្បាប់វាក្យសម្ពន្ធ និងគំរូ YAML ខ្លីៗដែលត្រូវគ្នា។",
    ],
    [
      "Check how single-quoted strings escape apostrophes by doubling them while double-quoted strings interpret \\n escapes.",
      "ពិនិត្យរបៀបដែលសញ្ញាសម្រង់ទោល escape សញ្ញាបន្តក់ដោយសរសេរពីរដង ខណៈសញ្ញាសម្រង់ទ្វេបកស្រាយ escape ដូចជា \\n។",
    ],
    [
      "Always indent block collections with spaces rather than tabs and quote plain strings containing a colon followed by a space.",
      "តែងតែប្រើដកឃ្លាជំនួស tab សម្រាប់ការចូលបន្ទាត់ប្លុក ហើយដាក់សញ្ញាសម្រង់ជុំវិញអត្ថបទដែលមានសញ្ញា : តាមដោយដកឃ្លា។",
    ],
    [
      "All reference filtering executes locally in the browser, so typing internal key names into the filter never sends network traffic.",
      "ការច្រោះឯកសារយោងដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករក ដូច្នេះការវាយឈ្មោះសោខាងក្នុងមិនផ្ញើទិន្នន័យឆ្លងបណ្ដាញឡើយ។",
    ],
    "yaml-syntax-checker",
    "noResults",
    [
      "The entered keyword does not appear in any syntax term, explanation, or example snippet.",
      "ពាក្យគន្លឹះដែលបានបញ្ចូលមិនមាននៅក្នុងពាក្យវាក្យសម្ពន្ធ ការពន្យល់ ឬឧទាហរណ៍ណាមួយទេ។",
    ],
    [
      "Clear search to list every syntax card or try a broad word like scalar, mapping, or comment.",
      "សម្អាត search ដើម្បីបង្ហាញកាតវាក្យសម្ពន្ធទាំងអស់ ឬសាកល្បងពាក្យទូលំទូលាយដូចជា scalar, mapping ឬ comment។",
    ],
  ],
  "yaml-data-types-reference": [
    [
      "Inspect how YAML 1.2 core resolution classifies null, booleans, integers, floats, strings, mappings, and sequences.",
      "ពិនិត្យរបៀបដែល YAML 1.2 core បកស្រាយប្រភេទទិន្នន័យ null, boolean, integer, float, string, mapping និង sequence។",
    ],
    [
      "Verify how unquoted scalars resolve into runtime types before converting YAML into JSON, code models, or application config.",
      "ផ្ទៀងផ្ទាត់របៀបដែល scalar គ្មានសញ្ញាសម្រង់ត្រូវបកស្រាយជាប្រភេទទិន្នន័យ មុនបម្លែង YAML ទៅ JSON ឬការកំណត់កម្មវិធី។",
    ],
    [
      "Open this guide if an octal permission, version string like 1.0, or ~ sentinel deserializes into an unexpected type.",
      "បើកមគ្គុទ្ទេសក៍នេះប្រសិនបើលេខគោល ៨, ខ្សែអក្សរកំណែដូចជា 1.0 ឬសញ្ញា ~ ត្រូវបានញែកជាប្រភេទទិន្នន័យខុសពីការរំពឹងទុក។",
    ],
    [
      "Filter scalar and collection cards by putting null, boolean, float, or seq into search, or clear search to list every type.",
      "ច្រោះកាតប្រភេទទិន្នន័យដោយវាយ null, boolean, float ឬ seq ក្នុង search ឬសម្អាត search ដើម្បីមើលប្រភេទទាំងអស់។",
    ],
    [
      "Confirm that 0o755 represents an octal integer in YAML 1.2 core while '1.0' stays a string when quoted.",
      "បញ្ជាក់ថា 0o755 តំណាងឱ្យចំនួនគត់គោល ៨ ក្នុង YAML 1.2 core ខណៈ '1.0' នៅតែជាខ្សែអក្សរពេលដាក់សញ្ញាសម្រង់។",
    ],
    [
      "Quote version numbers, postal codes, and identifiers with leading zeros so parsers never coerce them into numbers.",
      "ដាក់សញ្ញាសម្រង់លើលេខកំណែ លេខកូដប្រៃសណីយ៍ និងលេខសម្គាល់មានសូន្យខាងដើម ដើម្បីកុំឱ្យកម្មវិធីញែកបម្លែងជាលេខ។",
    ],
    [
      "Remember that .inf and .nan are valid YAML 1.2 floats but fail JSON export unless serialized explicitly as strings.",
      "ចងចាំថា .inf និង .nan ជា float ត្រឹមត្រូវក្នុង YAML 1.2 ប៉ុន្តែនឹងបរាជ័យពេលនាំចេញទៅ JSON លុះត្រាសរសេរជាខ្សែអក្សរ។",
    ],
    "yaml-data-type-analyzer",
    "noResults",
    [
      "No data-type entry matches the exact spelling currently typed into the filter box.",
      "គ្មានធាតុប្រភេទទិន្នន័យណាត្រូវនឹងអក្ខរាវិរុទ្ធដែលកំពុងវាយក្នុងប្រអប់ច្រោះឡើយ។",
    ],
    [
      "Erase punctuation from search and try single type names such as integer, string, map, or null.",
      "លុបសញ្ញាវណ្ណយុត្តិចេញពី search ហើយសាកល្បងឈ្មោះប្រភេទខ្លីដូចជា integer, string, map ឬ null។",
    ],
  ],
  "yaml-anchors-and-aliases-reference": [
    [
      "Review YAML node reuse syntax including &anchor definitions, *alias references, legacy << merge keys, and expansion hazards.",
      "ពិនិត្យវាក្យសម្ពន្ធប្រើថ្នាំង YAML ឡើងវិញ រួមមានការប្រកាស &anchor, សេចក្ដីយោង *alias, សោ << merge ចាស់ និងហានិភ័យពង្រីក។",
    ],
    [
      "Understand scoping rules and precedence behavior before deduplicating repeated configuration blocks across a YAML file.",
      "យល់ពីច្បាប់វិសាលភាព និងអាទិភាពសោ មុនកាត់បន្ថយប្លុកការកំណត់ដែលស្ទួនគ្នាក្នុងឯកសារ YAML។",
    ],
    [
      "Check these rules when troubleshooting an unresolved alias error, testing merge precedence, or guarding against alias bombs.",
      "ពិនិត្យច្បាប់ទាំងនេះពេលដោះស្រាយកំហុស alias រកមិនឃើញ សាកល្បងអាទិភាព merge ឬការពារការវាយប្រហារ alias bomb។",
    ],
    [
      "Type &anchor, *alias, merge, or cycles into search to jump straight to node reuse mechanics and expansion warnings.",
      "វាយ &anchor, *alias, merge ឬ cycles ក្នុង search ដើម្បីចូលត្រង់ទៅយន្តការប្រើថ្នាំងឡើងវិញ និងការព្រមានអំពីការពង្រីក។",
    ],
    [
      "Verify that explicit keys override merged entries when combining &base defaults with environment-specific overrides.",
      "ផ្ទៀងផ្ទាត់ថាសោដែលសរសេរផ្ទាល់កំណត់ជាន់លើធាតុដែលបាន merge ពេលផ្សំ &base លំនាំដើមជាមួយការកំណត់តាមបរិស្ថាន។",
    ],
    [
      "Define every anchor before its first alias within the same document, because anchors do not cross --- document boundaries.",
      "ប្រកាស anchor នីមួយៗមុន alias ដំបូងក្នុងឯកសារដូចគ្នា ព្រោះ anchor មិនឆ្លងកាត់ព្រំដែនឯកសារ --- ឡើយ។",
    ],
    [
      "Bound alias expansion depth and node count when parsing untrusted YAML to prevent billion-laughs memory exhaustion.",
      "កំណត់ដែនជម្រៅ និងចំនួនថ្នាំងពេលពង្រីក alias លើ YAML ដែលមិនទុកចិត្ត ដើម្បីការពារការអស់អង្គចងចាំពី billion-laughs។",
    ],
    "yaml-anchor-and-alias-validator",
    "noResults",
    [
      "Your current search string does not match any anchor, alias, merge, or cycle topic in this reference.",
      "អត្ថបទក្នុង search មិនត្រូវនឹងប្រធានបទ anchor, alias, merge ឬ cycle ណាមួយក្នុងឯកសារយោងនេះទេ។",
    ],
    [
      "Reset search to empty or search for anchor, alias, merge, or expansion to view the reference entries.",
      "លុប search ឱ្យទទេ ឬស្វែងរកពាក្យ anchor, alias, merge ឬ expansion ដើម្បីមើលធាតុយោងទាំងអស់។",
    ],
  ],
  "yaml-tags-reference": [
    [
      "Explore standard !! core tags, local !application tags, verbatim !<uri> forms, and %TAG handle directives with examples.",
      "ស្វែងយល់អំពី tag ស្តង់ដារ !! core, tag មូលដ្ឋាន !application, ទម្រង់ verbatim !<uri> និងសេចក្ដីណែនាំ %TAG ព្រមទាំងឧទាហរណ៍។",
    ],
    [
      "Clarify how explicit tags override implicit scalar resolution and how custom tags behave in tools like CloudFormation.",
      "បំភ្លឺរបៀបដែល tag ជាក់លាក់កំណត់ជាន់លើការបកស្រាយ scalar ស្វ័យប្រវត្តិ និងរបៀបប្រើ tag ផ្ទាល់ខ្លួនដូចក្នុង CloudFormation។",
    ],
    [
      "Refer to this page when encountering !Ref, !!str, !!binary, or %TAG directives in infrastructure or serialization YAML.",
      "មើលទំព័រនេះពេលជួប !Ref, !!str, !!binary ឬសេចក្ដីណែនាំ %TAG ក្នុងឯកសារហេដ្ឋារចនាសម្ព័ន្ធ ឬការផ្ទុកទិន្នន័យ YAML។",
    ],
    [
      "Populate search with !!str, !local, verbatim, or %TAG to inspect tag resolution handles and document directives.",
      "បញ្ចូល !!str, !local, verbatim ឬ %TAG ក្នុង search ដើម្បីពិនិត្យ tag handles និងសេចក្ដីណែនាំក្នុងឯកសារ។",
    ],
    [
      "Compare how %TAG !app! maps a short handle to a full tag URI versus spelling out a verbatim !<tag:...> identifier.",
      "ប្រៀបធៀបរបៀបដែល %TAG !app! ភ្ជាប់ handle ខ្លីទៅ tag URI ពេញលេញ ធៀបនឹងការសរសេរ verbatim !<tag:...> ផ្ទាល់។",
    ],
    [
      "Prefer standard JSON-compatible !!str, !!int, and !!bool tags when documents must travel safely across diverse parsers.",
      "គួរប្រើ tag ស្តង់ដារ !!str, !!int និង !!bool ដែលត្រូវនឹង JSON ពេលឯកសារត្រូវផ្ទេរឆ្លងកម្មវិធីញែកច្រើនប្រភេទ។",
    ],
    [
      "Never load untrusted YAML with unsafe object-instantiation loaders that execute !!python/object or language constructor tags.",
      "កុំផ្ទុក YAML ដែលមិនទុកចិត្តជាមួយ loader ដែលដំណើរការកូដ tag បង្កើត object ដូចជា !!python/object ឱ្យសោះ។",
    ],
    "yaml-unsafe-tag-detector",
    "noResults",
    [
      "No built-in tag entry contains the exact text currently entered in the search filter.",
      "គ្មានធាតុ tag ណាមួយក្នុងបញ្ជីដែលមានអត្ថបទដូចគ្នាទាំងស្រុងនឹងអ្វីដែលបានវាយក្នុង search ទេ។",
    ],
    [
      "Try shorter queries like !!, !local, uri, or %TAG in search, or clear the field to browse every tag.",
      "សាកល្បងពាក្យខ្លីជាងដូចជា !!, !local, uri ឬ %TAG ក្នុង search ឬសម្អាតវាលដើម្បីមើល tag ទាំងអស់។",
    ],
  ],
  "yaml-multiline-strings-reference": [
    [
      "Compare YAML block scalar styles (| literal and > folded), chomping indicators (-, clip, +), and explicit indentation digits.",
      "ប្រៀបធៀបទម្រង់ block scalar របស់ YAML (| literal និង > folded), សញ្ញា chomping (-, clip, +) និងលេខកំណត់ការចូលបន្ទាត់។",
    ],
    [
      "Predict exact newline preservation and trailing line handling when embedding shell scripts, certificates, or prose in YAML.",
      "ទស្សន៍ទាយការរក្សាបន្ទាត់ថ្មី និងបន្ទាត់ចុងក្រោយបានត្រឹមត្រូវ ពេលដាក់ស្គ្រីប shell វិញ្ញាបនបត្រ ឬអត្ថបទវែងក្នុង YAML។",
    ],
    [
      "Check this cheat sheet whenever a CI script loses line breaks or a folded paragraph gains an unwanted trailing newline.",
      "ពិនិត្យតារាងនេះរាល់ពេលស្គ្រីប CI បាត់បន្ទាត់ថ្មី ឬកថាខណ្ឌ folded មានបន្ទាត់ថ្មីលើសនៅខាងចុង។",
    ],
    [
      "Query search with literal, folded, strip, keep, or indent to compare chomping modifiers and block scalar behavior.",
      "ស្វែងរកក្នុង search ដោយពាក្យ literal, folded, strip, keep ឬ indent ដើម្បីប្រៀបធៀបសញ្ញា chomping និង block scalar។",
    ],
    [
      "Choose |- for a single-line certificate or command without a trailing newline, and |2 when content starts with leading spaces.",
      "ជ្រើស |- សម្រាប់វិញ្ញាបនបត្រ ឬពាក្យបញ្ជាដែលមិនត្រូវការបន្ទាត់ថ្មីខាងចុង និង |2 ពេលខ្លឹមសារចាប់ផ្ដើមដោយដកឃ្លា។",
    ],
    [
      "Verify multiline output in the YAML Formatter or YAML to JSON tool whenever whitespace sensitivity affects hashes or scripts.",
      "ផ្ទៀងផ្ទាត់លទ្ធផល multiline ក្នុង YAML Formatter ឬ YAML to JSON រាល់ពេលចន្លោះ និងបន្ទាត់ថ្មីប៉ះពាល់ដល់ hash ឬស្គ្រីប។",
    ],
    [
      "Watch for accidental trailing spaces or extra blank lines inside literal |+ blocks that can alter cryptographic PEM payloads.",
      "ប្រុងប្រយ័ត្នដកឃ្លាខាងចុង ឬបន្ទាត់ទទេលើសក្នុងប្លុក |+ ដែលអាចផ្លាស់ប្ដូរទិន្នន័យ PEM ឬសោគ្រីបតូក្រាហ្វី។",
    ],
    "yaml-formatter",
    "noResults",
    [
      "None of the block-scalar style or chomping cards match the keyword currently in search.",
      "គ្មានកាតទម្រង់ block scalar ឬ chomping ណាមួយត្រូវនឹងពាក្យគន្លឹះក្នុង search បច្ចុប្បន្នទេ។",
    ],
    [
      "Clear search or enter one of literal, folded, strip, clip, keep, or indent to see the examples.",
      "សម្អាត search ឬបញ្ចូលពាក្យមួយដូចជា literal, folded, strip, clip, keep ឬ indent ដើម្បីមើលឧទាហរណ៍។",
    ],
  ],
  "yaml-schema-reference": [
    [
      "Distinguish YAML tag-resolution schemas (failsafe, JSON, core) from JSON Schema draft 2020-12 structural validation.",
      "បែងចែកឱ្យច្បាស់រវាង YAML tag-resolution schemas (failsafe, JSON, core) និងការផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធតាម JSON Schema draft 2020-12។",
    ],
    [
      "Clarify the often-confused boundary between YAML's scalar typing schemas and external data-contract validation schemas.",
      "បញ្ជាក់ព្រំដែនដែលតែងច្រឡំរវាង schema កំណត់ប្រភេទ scalar របស់ YAML និង schema ផ្ទៀងផ្ទាត់កិច្ចសន្យាទិន្នន័យខាងក្រៅ។",
    ],
    [
      "Read this reference before selecting a parser schema mode or writing a JSON Schema file to validate YAML configs.",
      "អានឯកសារយោងនេះមុនជ្រើសម៉ូដ schema របស់កម្មវិធីញែក ឬសរសេរឯកសារ JSON Schema ដើម្បីផ្ទៀងផ្ទាត់ការកំណត់ YAML។",
    ],
    [
      "Write failsafe, core, or 2020-12 inside search to contrast YAML tag-resolution schemas against JSON Schema validation.",
      "សរសេរ failsafe, core ឬ 2020-12 ក្នុង search ដើម្បីប្រៀបធៀប YAML tag-resolution schemas ជាមួយ JSON Schema validation។",
    ],
    [
      "See why failsafe leaves flag: on as a string while core recognizes 0x10 and ~ and draft 2020-12 enforces required keys.",
      "ស្វែងយល់មូលហេតុដែល failsafe រក្សា flag: on ជាខ្សែអក្សរ ខណៈ core ស្គាល់ 0x10 និង ~ ហើយ draft 2020-12 ពិនិត្យសោចាំបាច់។",
    ],
    [
      "Target the YAML 1.2 core schema for modern configs and express business rules separately in JSON Schema draft 2020-12.",
      "ប្រើ YAML 1.2 core schema សម្រាប់ការកំណត់ទំនើប ហើយកំណត់ច្បាប់អាជីវកម្មដាច់ដោយឡែកក្នុង JSON Schema draft 2020-12។",
    ],
    [
      "Avoid evaluating untrusted remote $ref schemas in production validators; pin local schema copies with bounded regex rules.",
      "ជៀសវាងផ្ទុក schema $ref ពីចម្ងាយដែលមិនទុកចិត្ត; គួរប្រើច្បាប់ចម្លង schema មូលដ្ឋានដែលមានដែនកំណត់ regex សុវត្ថិភាព។",
    ],
    "yaml-schema-validator",
    "noResults",
    [
      "The filter text in search did not match failsafe, JSON schema, core, or draft 2020-12 entries.",
      "អត្ថបទច្រោះក្នុង search មិនត្រូវនឹងធាតុ failsafe, JSON schema, core ឬ draft 2020-12 ទេ។",
    ],
    [
      "Empty search to inspect all four schema entries or enter core, failsafe, or 2020-12.",
      "ទុក search ទទេដើម្បីមើលធាតុ schema ទាំងបួន ឬបញ្ចូល core, failsafe ឬ 2020-12។",
    ],
  ],
  "yaml-1-1-and-1-2-comparison": [
    [
      "Compare YAML 1.1 and YAML 1.2 core behavior across yes/no/on/off booleans, octal numbers, sexagesimals, timestamps, and merges.",
      "ប្រៀបធៀបឥរិយាបថ YAML 1.1 និង YAML 1.2 core លើ boolean yes/no/on/off, លេខគោល ៨, sexagesimal, timestamp និងសោ merge។",
    ],
    [
      "Prevent cross-parser bugs when files move between legacy YAML 1.1 libraries (such as PyYAML) and YAML 1.2 tools.",
      "ការពារកំហុសឆ្លងកម្មវិធីញែក ពេលឯកសារផ្ទេររវាងបណ្ណាល័យ YAML 1.1 ចាស់ (ដូចជា PyYAML) និងឧបករណ៍ YAML 1.2។",
    ],
    [
      "Consult this comparison when a Norway country code NO, port mapping 80:80, or date literal behaves differently across environments.",
      "ពិនិត្យការប្រៀបធៀបនេះពេលលេខកូដប្រទេស NO, ការផ្គូផ្គងច្រក 80:80 ឬកាលបរិច្ឆេទដំណើរការខុសគ្នារវាងបរិស្ថាន។",
    ],
    [
      "Narrow the compatibility table by placing octal, sexagesimal, timestamp, or yes/no into search before migrating legacy files.",
      "បង្រួមតារាងភាពត្រូវគ្នាដោយបញ្ចូល octal, sexagesimal, timestamp ឬ yes/no ក្នុង search មុនផ្ទេរឯកសារជំនាន់ចាស់។",
    ],
    [
      "Verify why 0755 and 1:20 must be rewritten as 0o755 or quoted as '1:20' to mean the same thing in both 1.1 and 1.2.",
      "ផ្ទៀងផ្ទាត់មូលហេតុដែល 0755 និង 1:20 ត្រូវសរសេរជា 0o755 ឬដាក់សញ្ញាសម្រង់ '1:20' ដើម្បីមានន័យដូចគ្នាទាំងក្នុង 1.1 និង 1.2។",
    ],
    [
      "Quote ambiguous country codes, dates, durations, and toggle words so every consumer reads identical strings regardless of version.",
      "ដាក់សញ្ញាសម្រង់លើកូដប្រទេស កាលបរិច្ឆេទ រយៈពេល និងពាក្យបិទបើក ដើម្បីឱ្យគ្រប់កម្មវិធីអានជាខ្សែអក្សរដូចគ្នាមិនថាកំណែណា។",
    ],
    [
      "Watch for silent privilege or permission drift when legacy 1.1 octal literals like 0600 are read as decimal 600 under YAML 1.2.",
      "ប្រយ័ត្នការផ្លាស់ប្ដូរសិទ្ធិឯកសារដោយស្ងៀមស្ងាត់ ពេលលេខគោល ៨ ចាស់ដូច 0600 ត្រូវ YAML 1.2 អានជាលេខគោល ១០ 600។",
    ],
    "yaml-validator",
    "noResults",
    [
      "No YAML 1.1 vs 1.2 difference card contains the text currently entered in search.",
      "គ្មានកាតប្រៀបធៀប YAML 1.1 និង 1.2 ណាមានអត្ថបទដែលកំពុងបញ្ចូលក្នុង search ទេ។",
    ],
    [
      "Clear search to display every compatibility difference or try octal, timestamp, merge, or yes.",
      "សម្អាត search ដើម្បីបង្ហាញភាពខុសគ្នាទាំងអស់ ឬសាកល្បងពាក្យ octal, timestamp, merge ឬ yes។",
    ],
  ],
  "docker-compose-yaml-reference": [
    [
      "Look up Compose Specification keys including services, ports, environment, interpolation, profiles, depends_on, volumes, and secrets.",
      "ស្វែងរកសោរបស់ Compose Specification រួមមាន services, ports, environment, interpolation, profiles, depends_on, volumes និង secrets។",
    ],
    [
      "Double-check Compose YAML idioms like quoting short port mappings, escaping literal $$, and long-form healthcheck dependencies.",
      "ពិនិត្យឡើងវិញនូវទម្រង់ Compose YAML ដូចជាការដាក់សញ្ញាសម្រង់លើ ports, ការ escape $$ និង depends_on ជាមួយ healthcheck។",
    ],
    [
      "Keep this reference open while editing compose.yaml for local development stacks or migrating legacy version 2/3 files.",
      "បើកឯកសារយោងនេះពេលកែ compose.yaml សម្រាប់បរិស្ថានអភិវឌ្ឍន៍មូលដ្ឋាន ឬផ្ទេរឯកសារជំនាន់ 2/3 ចាស់។",
    ],
    [
      "Supply services, ports, healthcheck, profiles, or interpolation in search to review Compose Specification keys locally.",
      "បញ្ចូល services, ports, healthcheck, profiles ឬ interpolation ក្នុង search ដើម្បីពិនិត្យសោ Compose Specification ក្រៅបណ្ដាញ។",
    ],
    [
      "Confirm the exact long-form depends_on condition: service_healthy syntax before adding a database readiness gate.",
      "បញ្ជាក់វាក្យសម្ពន្ធ depends_on ទម្រង់វែង condition: service_healthy មុនបន្ថែមលក្ខខណ្ឌរង់ចាំមូលដ្ឋានទិន្នន័យរួចរាល់។",
    ],
    [
      "Quote short ports such as '127.0.0.1:8080:80' and boolean-looking environment strings so YAML parsers never misinterpret them.",
      "ដាក់សញ្ញាសម្រង់លើ ports ទម្រង់ខ្លីដូចជា '127.0.0.1:8080:80' និងតម្លៃ environment ដូច boolean ដើម្បីកុំឱ្យ YAML បកស្រាយខុស។",
    ],
    [
      "Declare top-level secrets backed by gitignored files rather than placing passwords directly in compose.yaml environment maps.",
      "ប្រកាស secrets ថ្នាក់កំពូលភ្ជាប់ទៅឯកសារក្រៅ git ជំនួសការដាក់ពាក្យសម្ងាត់ផ្ទាល់ក្នុង environment នៃ compose.yaml។",
    ],
    "docker-compose-validator",
    "noResults",
    [
      "The term typed into search does not appear in any Docker Compose reference key or snippet.",
      "ពាក្យដែលបានវាយក្នុង search មិនមាននៅក្នុងសោ ឬឧទាហរណ៍យោង Docker Compose ណាមួយឡើយ។",
    ],
    [
      "Clear search to browse all Compose entries or filter with services, ports, networks, or secrets.",
      "សម្អាត search ដើម្បីមើលធាតុ Compose ទាំងអស់ ឬច្រោះដោយពាក្យ services, ports, networks ឬ secrets។",
    ],
  ],
  "kubernetes-yaml-reference": [
    [
      "Review Kubernetes manifest structure covering apiVersion/kind, metadata, spec/status, selectors, probes, resources, securityContext, and stable groups.",
      "ពិនិត្យរចនាសម្ព័ន្ធ Kubernetes manifest រួមមាន apiVersion/kind, metadata, spec/status, selector, probes, resources, securityContext និង API groups។",
    ],
    [
      "Verify required Deployment label selectors, resource request/limit units, and stable API versions without leaving the workspace.",
      "ផ្ទៀងផ្ទាត់ label selector ចាំបាច់របស់ Deployment, ខ្នាត requests/limits និងកំណែ API ស្ថិរភាពដោយមិនចាកចេញពីផ្ទៃការងារ។",
    ],
    [
      "Consult these cards while drafting Deployments, CronJobs, NetworkPolicies, or auditing container hardening fields.",
      "ពិគ្រោះកាតទាំងនេះពេលព្រាង Deployment, CronJob, NetworkPolicy ឬត្រួតពិនិត្យការកំណត់ពង្រឹងសុវត្ថិភាពកុងតឺន័រ។",
    ],
    [
      "Look up apiVersion, selector, readinessProbe, securityContext, or limits through search when drafting cluster manifests.",
      "ស្វែងរក apiVersion, selector, readinessProbe, securityContext ឬ limits តាមរយៈ search ពេលព្រាង cluster manifests។",
    ],
    [
      "Confirm that Ingress and NetworkPolicy use networking.k8s.io/v1, HPA uses autoscaling/v2, and CronJob uses batch/v1.",
      "បញ្ជាក់ថា Ingress និង NetworkPolicy ប្រើ networking.k8s.io/v1, HPA ប្រើ autoscaling/v2 ហើយ CronJob ប្រើ batch/v1។",
    ],
    [
      "Keep Deployment selector.matchLabels identical to template.metadata.labels and declare both requests and limits on every container.",
      "រក្សា selector.matchLabels របស់ Deployment ឱ្យដូច template.metadata.labels ហើយប្រកាសទាំង requests និង limits លើគ្រប់កុងតឺន័រ។",
    ],
    [
      "Drop ALL Linux capabilities, disable allowPrivilegeEscalation in securityContext, and treat Secret data and stringData identically as sensitive.",
      "ទម្លាក់ Linux capabilities ទាំងអស់ បិទ allowPrivilegeEscalation ក្នុង securityContext ហើយការពារទាំង Secret data និង stringData។",
    ],
    "kubernetes-manifest-validator",
    "noResults",
    [
      "No Kubernetes reference card matches the exact substring currently placed in search.",
      "គ្មានកាតឯកសារយោង Kubernetes ណាត្រូវនឹងអត្ថបទដែលកំពុងវាយក្នុង search ទេ។",
    ],
    [
      "Remove extra characters from search or try metadata, probes, securityContext, or Secret.",
      "លុបតួអក្សរលើសចេញពី search ឬសាកល្បងពាក្យ metadata, probes, securityContext ឬ Secret។",
    ],
  ],
  "ci-cd-yaml-reference": [
    [
      "Contrast CI/CD YAML keywords across GitHub Actions, GitLab CI, Azure Pipelines, and Bitbucket including triggers, stages, matrices, and permissions.",
      "ប្រៀបធៀបពាក្យគន្លឹះ CI/CD YAML ឆ្លង GitHub Actions, GitLab CI, Azure Pipelines និង Bitbucket រួមមាន trigger, stages, matrix និង permissions។",
    ],
    [
      "Map equivalent automation concepts quickly when switching between Git providers or reviewing multi-platform build pipelines.",
      "ផ្គូផ្គងគោលគំនិតស្វ័យប្រវត្តិកម្មដែលសមមូលបានលឿន ពេលប្ដូរវេទិកា Git ឬពិនិត្យ build pipeline ឆ្លងវេទិកាច្រើន។",
    ],
    [
      "Open this guide when translating a GitLab stages/needs flow to GitHub Actions jobs/matrix or hardening workflow expressions.",
      "បើកមគ្គុទ្ទេសក៍នេះពេលបម្លែងលំហូរ stages/needs របស់ GitLab ទៅ jobs/matrix របស់ GitHub Actions ឬពង្រឹងសុវត្ថិភាពកន្សោម។",
    ],
    [
      "Pass matrix, expressions, stages, needs, or permissions to search to contrast pipeline keywords across GitHub, GitLab, Azure, and Bitbucket.",
      "បញ្ចូល matrix, expressions, stages, needs ឬ permissions ក្នុង search ដើម្បីប្រៀបធៀបពាក្យគន្លឹះ pipeline ឆ្លង GitHub, GitLab, Azure និង Bitbucket។",
    ],
    [
      "Compare how GitHub triggers workflows via on, Azure uses trigger, and Bitbucket structures runs under pipelines.",
      "ប្រៀបធៀបរបៀបដែល GitHub កំណត់ trigger តាម on, Azure ប្រើ trigger ហើយ Bitbucket រៀបចំការរត់ក្រោម pipelines។",
    ],
    [
      "Quote the GitHub 'on' key when interoperating with YAML 1.1 tools so parsers do not convert it into a boolean true key.",
      "ដាក់សញ្ញាសម្រង់លើសោ 'on' របស់ GitHub ពេលប្រើជាមួយឧបករណ៍ YAML 1.1 ដើម្បីកុំឱ្យកម្មវិធីញែកបម្លែងជា boolean true។",
    ],
    [
      "Pin external GitHub Actions to full 40-character commit SHAs and pass ${{ ... }} expression inputs through env variables.",
      "ភ្ជាប់ GitHub Actions ខាងក្រៅទៅ commit SHA ពេញ ៤០ តួអក្សរ ហើយផ្ញើតម្លៃកន្សោម ${{ ... }} តាមអថេរ env។",
    ],
    "github-actions-workflow-validator",
    "noResults",
    [
      "No CI/CD comparison entry includes the keyword currently entered in the search box.",
      "គ្មានធាតុប្រៀបធៀប CI/CD ណាមួយមានពាក្យគន្លឹះដែលកំពុងវាយក្នុងប្រអប់ search ទេ។",
    ],
    [
      "Clear search to show all pipeline reference cards or search for jobs, stages, matrix, or permissions.",
      "សម្អាត search ដើម្បីបង្ហាញកាត pipeline ទាំងអស់ ឬស្វែងរកពាក្យ jobs, stages, matrix ឬ permissions។",
    ],
  ],
  "spring-boot-yaml-reference": [
    [
      "Explore Spring Boot application.yaml concepts including relaxed binding, profile activation, ${name:default} placeholders, and multi-document precedence.",
      "ស្វែងយល់គោលគំនិត Spring Boot application.yaml រួមមាន relaxed binding, ការបើក profile, placeholder ${name:default} និងអាទិភាពឯកសារច្រើនផ្នែក។",
    ],
    [
      "Verify canonical kebab-case naming and document ordering rules before editing multi-profile Spring Boot configurations.",
      "ផ្ទៀងផ្ទាត់ការដាក់ឈ្មោះតាម kebab-case និងច្បាប់លំដាប់ឯកសារមុនកែសម្រួលការកំណត់ Spring Boot ដែលមាន profile ច្រើន។",
    ],
    [
      "Check this reference when troubleshooting why a profile block did not activate or how a fallback placeholder resolves.",
      "ពិនិត្យឯកសារយោងនេះពេលដោះស្រាយបញ្ហាប្លុក profile មិនសកម្ម ឬរបៀបបកស្រាយតម្លៃបម្រុងក្នុង placeholder។",
    ],
    [
      "Provide relaxed, profiles, placeholders, or precedence in search to verify Spring Boot application.yaml property rules.",
      "បញ្ចូល relaxed, profiles, placeholders ឬ precedence ក្នុង search ដើម្បីផ្ទៀងផ្ទាត់ច្បាប់ property របស់ Spring Boot application.yaml។",
    ],
    [
      "Confirm how a later --- document with spring.config.activate.on-profile: dev overrides server.port from the base section.",
      "បញ្ជាក់របៀបដែលឯកសារ --- ខាងក្រោយដែលមាន spring.config.activate.on-profile: dev កំណត់ជាន់លើ server.port ពីផ្នែកមូលដ្ឋាន។",
    ],
    [
      "Use lowercase kebab-case keys like connection-timeout in application.yaml and quote placeholder strings such as '${PORT:8080}'.",
      "ប្រើសោអក្សរតូច kebab-case ដូចជា connection-timeout ក្នុង application.yaml ហើយដាក់សញ្ញាសម្រង់លើ '${PORT:8080}'។",
    ],
    [
      "Supply database credentials and API secrets from external environment variables or vault mounts rather than fallback defaults.",
      "ផ្ដល់ព័ត៌មានចូលមូលដ្ឋានទិន្នន័យ និង API secrets ពីអថេរបរិស្ថានខាងក្រៅ ឬ vault ជំនួសការដាក់តម្លៃបម្រុងក្នុងឯកសារ។",
    ],
    "spring-boot-yaml-validator",
    "noResults",
    [
      "None of the five Spring Boot reference topics match the text currently typed in search.",
      "គ្មានប្រធានបទយោង Spring Boot ទាំងប្រាំណាមួយត្រូវនឹងអត្ថបទដែលកំពុងវាយក្នុង search ទេ។",
    ],
    [
      "Clear search to view every Spring Boot card or try binding, profiles, placeholders, or precedence.",
      "សម្អាត search ដើម្បីមើលកាត Spring Boot ទាំងអស់ ឬសាកល្បងពាក្យ binding, profiles, placeholders ឬ precedence។",
    ],
  ],
  "openapi-yaml-reference": [
    [
      "Inspect OpenAPI 3.0 and 3.1 YAML building blocks covering openapi/info, paths/responses, servers, components/$ref, schemas, and securitySchemes.",
      "ពិនិត្យផ្នែកស្នូលរបស់ OpenAPI 3.0 និង 3.1 YAML រួមមាន openapi/info, paths/responses, servers, components/$ref, schemas និង securitySchemes។",
    ],
    [
      "Check structural differences between OpenAPI 3.0 nullable flags and OpenAPI 3.1 JSON Schema 2020-12 type arrays at a glance.",
      "ពិនិត្យភាពខុសគ្នារវាង nullable របស់ OpenAPI 3.0 និង type array តាម JSON Schema 2020-12 របស់ OpenAPI 3.1 បានយ៉ាងរហ័ស។",
    ],
    [
      "Consult these snippets while writing REST contract components, local $ref pointers, or API authentication declarations.",
      "ពិគ្រោះឧទាហរណ៍ទាំងនេះពេលសរសេរ components របស់ REST contract, សេចក្ដីយោង $ref ក្នុងឯកសារ ឬការប្រកាសវិធីផ្ទៀងផ្ទាត់ API។",
    ],
    [
      "Input paths, servers, $ref, securitySchemes, or 3.1 into search to inspect OpenAPI specification sections and examples.",
      "បញ្ចូល paths, servers, $ref, securitySchemes ឬ 3.1 ក្នុង search ដើម្បីពិនិត្យផ្នែក specification និងឧទាហរណ៍ OpenAPI។",
    ],
    [
      "Verify that HTTP response codes like '200' are quoted as strings and local schema pointers start with '#/components/schemas/'.",
      "ផ្ទៀងផ្ទាត់ថាកូដឆ្លើយតប HTTP ដូចជា '200' ត្រូវបានដាក់សញ្ញាសម្រង់ជាខ្សែអក្សរ ហើយ $ref ខាងក្នុងចាប់ផ្ដើមដោយ '#/components/schemas/'។",
    ],
    [
      "Declare reusable schemas, parameters, and securitySchemes under components so operations stay concise and consistent.",
      "ប្រកាស schemas, parameters និង securitySchemes ដែលប្រើឡើងវិញបានក្រោម components ដើម្បីឱ្យ operations ខ្លី និងស្របគ្នា។",
    ],
    [
      "Review servers URLs carefully before feeding an OpenAPI spec into API clients so test requests never hit production endpoints.",
      "ពិនិត្យ servers URLs ឱ្យម៉ត់ចត់មុនផ្ទុក OpenAPI spec ចូលក្នុង API client ដើម្បីកុំឱ្យសំណើសាកល្បងប៉ះ production endpoints។",
    ],
    "openapi-yaml-validator",
    "noResults",
    [
      "The keyword typed into search does not appear in any OpenAPI section heading, note, or YAML example.",
      "ពាក្យគន្លឹះដែលបានវាយក្នុង search មិនមាននៅក្នុងចំណងជើង ការពន្យល់ ឬឧទាហរណ៍ YAML របស់ OpenAPI ណាមួយទេ។",
    ],
    [
      "Clear search to browse all six OpenAPI cards or search for info, paths, servers, $ref, or security.",
      "សម្អាត search ដើម្បីមើលកាត OpenAPI ទាំងប្រាំមួយ ឬស្វែងរកពាក្យ info, paths, servers, $ref ឬ security។",
    ],
  ],
};
