import type { YamlGuide } from "../guide";

export const conversions: Record<string, YamlGuide> = {
  "yaml-to-json": [
    [
      "Serialize YAML mappings, sequences, and multi-document streams into strict RFC 8259 JSON text.",
      "បម្លែងរចនាសម្ព័ន្ធ mapping, sequence និងឯកសារ YAML ច្រើនផ្នែក ទៅជាអត្ថបទ JSON ស្តង់ដារ RFC 8259។",
    ],
    [
      "Deliver parsed YAML configuration to APIs, browser scripts, and linters that only accept JSON payloads.",
      "បញ្ជូនការកំណត់ YAML ដែលបានញែក ទៅកាន់ API, ស្គ្រីបកម្មវិធីរុករក និងឧបករណ៍ដែលទទួលតែទិន្នន័យ JSON។",
    ],
    [
      "Reach for this converter when downstream REST clients or schema tools cannot read YAML syntax directly.",
      "ប្រើឧបករណ៍បម្លែងនេះ នៅពេលកម្មវិធី REST client ឬឧបករណ៍ផ្ទៀងផ្ទាត់ schema មិនអាចអានវាក្យសម្ព័ន្ធ YAML ផ្ទាល់បាន។",
    ],
    [
      "Paste YAML into source, choose YAML 1.1 or 1.2 in version, set indent spacing or tabs, and toggle sortKeys before converting.",
      "បិទភ្ជាប់ YAML ក្នុង source, ជ្រើសកំណែ YAML 1.1 ឬ 1.2 ក្នុង version, កំណត់ចន្លោះ indent និងបើកឬបិទ sortKeys មុនបម្លែង។",
    ],
    [
      "Export a Kubernetes manifest or CI workflow into formatted JSON for jq filtering and automated diffs.",
      "នាំចេញឯកសារ Kubernetes manifest ឬលំហូរ CI ជា JSON មានទម្រង់ល្អ សម្រាប់ត្រងដោយ jq និងប្រៀបធៀបស្វ័យប្រវត្តិ។",
    ],
    [
      "Switch version to 1.2 when bare words like on, off, or yes should remain strings rather than booleans.",
      "ប្ដូរ version ទៅ 1.2 នៅពេលពាក្យដូចជា on, off ឬ yes ត្រូវរក្សាជាខ្សែអក្សរ មិនមែនតម្លៃ boolean ទេ។",
    ],
    [
      "Because YAML comments, tags, and anchor names vanish in JSON, scrub sensitive tokens before sharing the exported payload.",
      "ដោយសារមតិយោបល់ tag និងឈ្មោះ anchor របស់ YAML បាត់ក្នុង JSON សូមសម្អាតព័ត៌មានសម្ងាត់មុនចែករំលែកទិន្នន័យនាំចេញ។",
    ],
    "json-to-yaml",
    "core:parse",
    [
      "Broken indentation, an unclosed flow bracket, or an unquoted colon broke YAML parsing before JSON emission.",
      "ការចូលបន្ទាត់ខុស វង់ក្រចក flow មិនទាន់បិទ ឬសញ្ញាចុចពីរគ្មានសម្រង់ បានបង្អាក់ការញែក YAML មុនបម្លែងជា JSON។",
    ],
    [
      "Fix the syntax error at the reported line and column, quote ambiguous scalars, and convert the input again.",
      "ជួសជុលកំហុសវាក្យសម្ព័ន្ធត្រង់បន្ទាត់ និងជួរឈរដែលបានរាយការណ៍ ដាក់សម្រង់លើអត្ថបទស្រពិចស្រពិល រួចបម្លែងម្ដងទៀត។",
    ],
  ],
  "json-to-yaml": [
    [
      "Transform strict JSON objects and arrays into clean, human-readable block-style YAML documents.",
      "បម្លែង object និង array របស់ JSON ទៅជាឯកសារ YAML ទម្រង់ block ដែលស្អាត និងងាយអានសម្រាប់មនុស្ស។",
    ],
    [
      "Turn dense machine-generated JSON payloads into maintainable configuration files for repositories and ops teams.",
      "ប្រែក្លាយទិន្នន័យ JSON ក្រាស់ៗដែលបង្កើតដោយកម្មវិធី ទៅជាឯកសារកំណត់ងាយថែទាំសម្រាប់ឃ្លាំងកូដ និងក្រុមប្រតិបត្តិការ។",
    ],
    [
      "Helpful whenever you migrate JSON application settings or API fixtures into YAML-based deployment pipelines.",
      "មានប្រយោជន៍នៅពេលផ្ទេរការកំណត់កម្មវិធី JSON ឬទិន្នន័យសាកល្បង API ទៅកាន់បំពង់ដាក់ពង្រាយដែលប្រើ YAML។",
    ],
    [
      "Enter JSON text in source, select target schema in version, pick 2 or 4 spaces in indent, and enable sortKeys if needed.",
      "បញ្ចូលអត្ថបទ JSON ក្នុង source, ជ្រើស schema គោលដៅក្នុង version, កំណត់ចន្លោះ 2 ឬ 4 ក្នុង indent និងបើក sortKeys តាមតម្រូវការ។",
    ],
    [
      "Convert a Postman environment export or package configuration from JSON into indented YAML for Helm values.",
      "បម្លែងឯកសារបរិស្ថាន Postman ឬការកំណត់កញ្ចប់កម្មវិធីពី JSON ទៅជា YAML សម្រាប់ប្រើជា Helm values។",
    ],
    [
      "Verify how strings like yes, no, or octal-looking codes are quoted when targeting legacy YAML 1.1 parsers.",
      "ពិនិត្យរបៀបដាក់សញ្ញាសម្រង់លើខ្សែអក្សរដូចជា yes, no ឬលេខគោល ៨ នៅពេលប្រើសម្រាប់កម្មវិធីញែក YAML 1.1 ចាស់។",
    ],
    [
      "Review generated YAML for embedded API keys or credentials from the original JSON before committing it to version control.",
      "ពិនិត្យមើល YAML ដែលបានបង្កើតក្រែងមានសោ API ឬព័ត៌មានសម្ងាត់ពី JSON ដើម មុនបញ្ចូលទៅក្នុងប្រព័ន្ធគ្រប់គ្រងកូដ។",
    ],
    "yaml-to-json",
    "conversion:numberJson",
    [
      "A numeric literal in the JSON source overflowed finite IEEE-754 floating-point range supported by the converter.",
      "តម្លៃលេខមួយនៅក្នុងប្រភព JSON មានទំហំលើសដែនកំណត់ទសភាគ IEEE-754 ដែលកម្មវិធីបម្លែងអាចដំណើរការបាន។",
    ],
    [
      "Store out-of-range numeric values as quoted JSON strings before running the conversion to YAML.",
      "រក្សាទុកតម្លៃលេខដែលលើសដែនកំណត់ជាខ្សែអក្សរ JSON ក្នុងសញ្ញាសម្រង់ មុននឹងដំណើរការបម្លែងទៅ YAML។",
    ],
  ],
  "yaml-to-xml": [
    [
      "Reconstruct well-formed XML markup from an ordered YAML interchange list of element, attribute, text, CDATA, and comment events.",
      "សាងសង់ស្លាក XML ត្រឹមត្រូវឡើងវិញ ពីបញ្ជីព្រឹត្តិការណ៍ YAML តាមលំដាប់ ដែលរួមមានធាតុ គុណលក្ខណៈ អត្ថបទ CDATA និងមតិយោបល់។",
    ],
    [
      "Restore exact document order, namespace declarations, and mixed content after editing XML structures in YAML form.",
      "ស្ដារលំដាប់ឯកសារពិតប្រាកដ ការប្រកាស namespace និងខ្លឹមសារចម្រុះឡើងវិញ ក្រោយកែរចនាសម្ព័ន្ធ XML ក្នុងទម្រង់ YAML។",
    ],
    [
      "Ideal after modifying an XML-to-YAML event stream when you need faithful markup without losing sibling sequence.",
      "សមស្របក្រោយកែសម្រួលបញ្ជីព្រឹត្តិការណ៍ពី XML ទៅ YAML នៅពេលត្រូវការស្លាក XML ត្រឹមត្រូវដោយមិនបាត់លំដាប់ធាតុ។",
    ],
    [
      "Supply a YAML document with an ordered events sequence in source, ensuring every open event pairs with a matching close event.",
      "បញ្ចូលឯកសារ YAML ដែលមានបញ្ជី events តាមលំដាប់ក្នុង source ដោយធានាថាព្រឹត្តិការណ៍ open នីមួយៗមាន close ត្រូវគ្នា។",
    ],
    [
      "Rebuild a namespaced invoice or SOAP message after programmatically updating text and CDATA nodes in YAML.",
      "សង់វិក្កយបត្រមាន namespace ឬសារ SOAP ឡើងវិញ ក្រោយកែសម្រួលថ្នាំងអត្ថបទ និង CDATA ដោយស្វ័យប្រវត្តិក្នុង YAML។",
    ],
    [
      "Place attribute and namespace events immediately beneath their opening element event so the serializer binds them cleanly.",
      "ដាក់ព្រឹត្តិការណ៍គុណលក្ខណៈ និង namespace ភ្លាមៗនៅក្រោមព្រឹត្តិការណ៍ open របស់ធាតុ ដើម្បីឱ្យកម្មវិធីសរសេរភ្ជាប់បានត្រឹមត្រូវ។",
    ],
    [
      "YAML aliases are disallowed during reconstruction; audit generated XML namespaces and CDATA content before feeding external parsers.",
      "Alias របស់ YAML មិនត្រូវបានអនុញ្ញាតពេលសង់ឡើងវិញទេ សូមពិនិត្យ namespace និងខ្លឹមសារ CDATA មុនផ្ញើទៅកម្មវិធីញែកខាងក្រៅ។",
    ],
    "xml-to-yaml",
    "conversion:mapping",
    [
      "The YAML input omitted the top-level events list or included an unrecognized event kind or unbalanced tag stack.",
      "ទិន្នន័យ YAML បាត់បញ្ជី events ថ្នាក់កំពូល ឬមានប្រភេទព្រឹត្តិការណ៍មិនស្គាល់ ឬលំដាប់បើកបិទស្លាកមិនស្មើគ្នា។",
    ],
    [
      "Start from a valid XML-to-YAML export, keep supported event kinds intact, and balance every open and close entry.",
      "ចាប់ផ្ដើមពីលទ្ធផល XML ទៅ YAML ដែលត្រឹមត្រូវ រក្សាប្រភេទព្រឹត្តិការណ៍ដែលគាំទ្រ និងផ្គូផ្គងរាល់ open និង close ឱ្យស្មើគ្នា។",
    ],
  ],
  "xml-to-yaml": [
    [
      "Capture an XML document as a deterministic YAML event sequence preserving elements, attributes, namespaces, CDATA, and comments.",
      "កត់ត្រាឯកសារ XML ជាបញ្ជីព្រឹត្តិការណ៍ YAML តាមលំដាប់ ដែលរក្សាធាតុ គុណលក្ខណៈ namespace, CDATA និងមតិយោបល់។",
    ],
    [
      "Inspect and edit complex XML trees in readable YAML without collapsing mixed text or dropping markup metadata.",
      "ពិនិត្យ និងកែមែកធាង XML ស្មុគស្មាញក្នុង YAML ងាយអាន ដោយមិនបំបាត់អត្ថបទចម្រុះ ឬលុបទិន្នន័យមេនៃស្លាកឡើយ។",
    ],
    [
      "Choose this tool when ordinary object-based XML converters scramble sibling order or discard processing metadata.",
      "ជ្រើសឧបករណ៍នេះ នៅពេលកម្មវិធីបម្លែង XML ជា object ធម្មតាធ្វើឱ្យខូចលំដាប់ធាតុ ឬបោះបង់ព័ត៌មានមេរបស់ស្លាក។",
    ],
    [
      "Paste a well-formed XML document into source and run to inspect the ordered YAML events list produced from every node.",
      "បិទភ្ជាប់ឯកសារ XML មានទម្រង់ត្រឹមត្រូវក្នុង source រួចដំណើរការ ដើម្បីពិនិត្យបញ្ជី events YAML តាមលំដាប់នៃថ្នាំងនីមួយៗ។",
    ],
    [
      "Snapshot a vendor XML feed containing CDATA sections and comments into version-controllable YAML fixtures.",
      "រក្សាទុកមតិព័ត៌មាន XML របស់អ្នកផ្គត់ផ្គង់ដែលមានផ្នែក CDATA និងមតិយោបល់ ទៅជាឯកសារគំរូ YAML សម្រាប់គ្រប់គ្រងកំណែ។",
    ],
    [
      "Remember that XML entity spelling and line endings normalize during parsing, so compare logical content rather than raw bytes.",
      "សូមចងចាំថាការសរសេរ entity និងចុងបន្ទាត់ XML ត្រូវបានសម្រួលពេលញែក ដូច្នេះគួរប្រៀបធៀបខ្លឹមសារពិតជំនួសឱ្យបៃដើម។",
    ],
    [
      "Parsing stays inside the browser without fetching external DTDs, yet you should still treat exported event text as untrusted data.",
      "ការញែកដំណើរការក្នុងកម្មវិធីរុករកដោយមិនទាញយក DTD ខាងក្រៅ ប៉ុន្តែនៅតែត្រូវចាត់ទុកអត្ថបទព្រឹត្តិការណ៍ជាទិន្នន័យមិនទាន់ទុកចិត្ត។",
    ],
    "yaml-to-xml",
    "conversion:limit",
    [
      "The submitted XML payload exceeded the 200,000-character browser processing cap configured for safe local conversion.",
      "ទិន្នន័យ XML ដែលបានបញ្ចូលមានប្រវែងលើសដែនកំណត់ ២០០,០០០ តួអក្សរ សម្រាប់ដំណើរការបម្លែងសុវត្ថិភាពក្នុងកម្មវិធីរុករក។",
    ],
    [
      "Split oversized XML files into smaller standalone fragments within 200,000 characters and convert each fragment separately.",
      "បំបែកឯកសារ XML ធំពេកជាផ្នែកដាច់ដោយឡែកតូចជាង ២០០,០០០ តួអក្សរ រួចបម្លែងផ្នែកនីមួយៗម្ដងមួយ។",
    ],
  ],
  "yaml-to-csv": [
    [
      "Flatten a YAML sequence of flat scalar mappings into delimited CSV rows with optional spreadsheet formula protection.",
      "បម្លែងបញ្ជី mapping YAML រាបស្មើដែលមានតម្លៃសាមញ្ញ ទៅជាជួរដេក CSV មានសញ្ញាបំបែក និងការការពាររូបមន្តសៀវភៅបញ្ជី។",
    ],
    [
      "Prepare structured YAML records for spreadsheet analysis, BI dashboards, or bulk CSV importers.",
      "រៀបចំកំណត់ត្រា YAML មានរចនាសម្ព័ន្ធ សម្រាប់វិភាគក្នុងសៀវភៅបញ្ជី ផ្ទាំងគ្រប់គ្រងទិន្នន័យ ឬកម្មវិធីនាំចូល CSV ម្ដងច្រើន។",
    ],
    [
      "Best suited for uniform lists of YAML objects containing scalar fields like product rows, user tables, or metric snapshots.",
      "សមស្របបំផុតសម្រាប់បញ្ជី object YAML ឯកភាពគ្នាដែលមានវាលសាមញ្ញ ដូចជាជួរផលិតផល តារាងអ្នកប្រើ ឬទិន្នន័យស្ថិតិ។",
    ],
    [
      "Paste flat records in source, select version, choose comma, semicolon, tab, or pipe in delimiter, and configure header and protect.",
      "បិទភ្ជាប់កំណត់ត្រារាបស្មើក្នុង source, កំណត់ version, ជ្រើសសញ្ញាបំបែកក្នុង delimiter និងកំណត់ជម្រើស header និង protect។",
    ],
    [
      "Export a YAML inventory catalog into semicolon-delimited CSV ready for regional Excel imports.",
      "នាំចេញកាតាឡុកសារពើភណ្ឌ YAML ទៅជា CSV បំបែកដោយសញ្ញា ; ដើម្បីនាំចូលក្នុងកម្មវិធី Excel តាមតំបន់។",
    ],
    [
      "Keep in mind that CSV stores plain text, so missing keys, nulls, and empty strings all serialize into blank cells.",
      "ត្រូវចងចាំថា CSV រក្សាទុកតែអត្ថបទធម្មតា ដូច្នេះសោដែលបាត់ null និងខ្សែអក្សរទទេ នឹងក្លាយជាក្រឡាទទេដូចគ្នា។",
    ],
    [
      "Leave protect enabled whenever untrusted YAML values will be opened in Excel or Sheets to block CSV formula injection.",
      "ទុក protect ឱ្យបើកជានិច្ច នៅពេលតម្លៃ YAML មិនទាន់ទុកចិត្តនឹងត្រូវបើកក្នុង Excel ឬ Sheets ដើម្បីការពារការចាក់បញ្ចូលរូបមន្ត។",
    ],
    "csv-to-yaml",
    "conversion:tableShape",
    [
      "One or more records contained nested mappings or arrays, or the dataset exceeded 2,000 rows or 128 columns.",
      "កំណត់ត្រាមួយ ឬច្រើនមាន mapping ឬ array នៅខាងក្នុង ឬទិន្នន័យលើសពី ២,០០០ ជួរដេក ឬ ១២៨ ជួរឈរ។",
    ],
    [
      "Flatten nested structures into scalar columns first and keep the table within 2,000 records and 128 columns.",
      "ពង្រាបរចនាសម្ព័ន្ធស្រទាប់ក្នុងទៅជាជួរឈរសាមញ្ញជាមុន ហើយរក្សាតារាងឱ្យនៅក្រោម ២,០០០ កំណត់ត្រា និង ១២៨ ជួរឈរ។",
    ],
  ],
  "csv-to-yaml": [
    [
      "Parse delimited CSV tables into a YAML sequence of mappings with configurable headers and optional scalar type inference.",
      "ញែកតារាង CSV ដែលបំបែកដោយសញ្ញាកំណត់ ទៅជាបញ្ជី mapping YAML ដោយអាចកំណត់ចំណងជើង និងការសន្និដ្ឋានប្រភេទទិន្នន័យ។",
    ],
    [
      "Bring spreadsheet exports and tabular datasets directly into YAML configuration files or test fixtures.",
      "នាំយកឯកសារនាំចេញពីសៀវភៅបញ្ជី និងសំណុំទិន្នន័យតារាង ចូលផ្ទាល់ទៅក្នុងឯកសារកំណត់ YAML ឬទិន្នន័យសាកល្បង។",
    ],
    [
      "Turn to this importer when business teams maintain lookup tables in CSV that developers consume as YAML.",
      "ប្រើឧបករណ៍នាំចូលនេះ នៅពេលក្រុមអាជីវកម្មរក្សាតារាងទិន្នន័យក្នុង CSV ហើយអ្នកអភិវឌ្ឍន៍ត្រូវប្រើវាជា YAML។",
    ],
    [
      "Paste tabular text into source, pick the matching delimiter, specify whether a header row exists, and toggle autoTypes.",
      "បិទភ្ជាប់អត្ថបទតារាងក្នុង source, ជ្រើស delimiter ដែលត្រូវគ្នា, កំណត់ថាតើមានជួរ header ឬអត់ និងបើកឬបិទ autoTypes។",
    ],
    [
      "Convert a semicolon-separated feature flag table from a spreadsheet into typed YAML records for an application config.",
      "បម្លែងតារាង feature flag ដែលបំបែកដោយសញ្ញា ; ពីសៀវភៅបញ្ជី ទៅជាកំណត់ត្រា YAML មានប្រភេទសម្រាប់ការកំណត់កម្មវិធី។",
    ],
    [
      "Keep autoTypes off when columns contain ZIP codes, phone numbers, or SKUs with leading zeros that must remain text.",
      "បិទ autoTypes នៅពេលជួរឈរមានលេខកូដប្រៃសណីយ៍ លេខទូរសព្ទ ឬលេខ SKU មានសូន្យខាងដើមដែលត្រូវរក្សាជាអត្ថបទ។",
    ],
    [
      "Inspect imported text for apostrophe formula guards or unexpected line breaks before deploying the YAML to production.",
      "ពិនិត្យអត្ថបទដែលបាននាំចូលក្រែងមានសញ្ញា apostrophe ការពាររូបមន្ត ឬការចុះបន្ទាត់ខុសប្រក្រតី មុនដាក់ប្រើពិតប្រាកដ។",
    ],
    "yaml-to-csv",
    "conversion:duplicateKey",
    [
      "The CSV header row contained an empty column name or repeated the same heading across multiple columns.",
      "ជួរចំណងជើង CSV មានឈ្មោះជួរឈរទទេ ឬប្រើឈ្មោះចំណងជើងដដែលៗស្ទួនគ្នាលើជួរឈរច្រើន។",
    ],
    [
      "Give every column a unique non-empty header name, or disable header to generate sequential column_1 keys automatically.",
      "ដាក់ឈ្មោះចំណងជើងមិនទទេ និងមិនស្ទួនសម្រាប់ជួរឈរនីមួយៗ ឬបិទ header ដើម្បីបង្កើតសោ column_1 ដោយស្វ័យប្រវត្តិ។",
    ],
  ],
  "yaml-to-toml": [
    [
      "Convert a single YAML mapping into TOML 1.0 tables, arrays, and typed scalar assignments.",
      "បម្លែង YAML mapping តែមួយ ទៅជាតារាង array និងការកំណត់តម្លៃសាមញ្ញតាមស្តង់ដារ TOML 1.0។",
    ],
    [
      "Translate YAML settings into TOML syntax used by Rust Cargo manifests, Python pyproject files, and static site generators.",
      "បកប្រែការកំណត់ YAML ទៅជាវាក្យសម្ព័ន្ធ TOML ដែលប្រើដោយ Cargo របស់ Rust, pyproject របស់ Python និងម៉ាស៊ីនបង្កើតគេហទំព័រ។",
    ],
    [
      "Handy when porting service configuration from Kubernetes or Docker YAML ecosystems into TOML-native tooling.",
      "ងាយស្រួលនៅពេលផ្ទេរការកំណត់សេវាពីប្រព័ន្ធ YAML របស់ Kubernetes ឬ Docker ទៅកាន់ឧបករណ៍ដែលប្រើ TOML ជាគោល។",
    ],
    [
      "Place one YAML mapping into source, choose YAML 1.2 or 1.1 resolution in version, and run to emit formatted TOML tables.",
      "ដាក់ YAML mapping តែមួយក្នុង source, ជ្រើសការបកស្រាយ YAML 1.2 ឬ 1.1 ក្នុង version រួចដំណើរការដើម្បីបង្កើតតារាង TOML។",
    ],
    [
      "Migrate a Hugo site or Rust service settings block from YAML into cleanly sectioned TOML.",
      "ផ្ទេរការកំណត់គេហទំព័រ Hugo ឬសេវា Rust ពីទម្រង់ YAML ទៅជាឯកសារ TOML ដែលបែងចែកផ្នែកយ៉ាងច្បាស់លាស់។",
    ],
    [
      "Verify 64-bit integer limits and remove null keys ahead of time because TOML forbids untyped null literals.",
      "ពិនិត្យដែនកំណត់ចំនួនគត់ 64-bit និងដកសោដែលមានតម្លៃ null ជាមុន ព្រោះ TOML មិនអនុញ្ញាតតម្លៃ null ទេ។",
    ],
    [
      "YAML comments and custom tags are dropped in TOML output, so review emitted keys for secrets before sharing the file.",
      "មតិយោបល់ និង tag ផ្ទាល់ខ្លួនរបស់ YAML ត្រូវបានដកចេញក្នុង TOML ដូច្នេះសូមពិនិត្យសោសម្ងាត់មុនចែករំលែកឯកសារ។",
    ],
    "toml-to-yaml",
    "conversion:nullToml",
    [
      "The YAML document included a null value, which has no valid representation in the TOML 1.0 specification.",
      "ឯកសារ YAML មានតម្លៃ null ដែលគ្មានទម្រង់តំណាងត្រឹមត្រូវនៅក្នុងស្តង់ដារ TOML 1.0 ឡើយ។",
    ],
    [
      "Remove keys holding null or replace them with explicit empty strings or sentinel defaults before converting to TOML.",
      "លុបសោដែលមានតម្លៃ null ឬជំនួសវាដោយខ្សែអក្សរទទេ ឬតម្លៃលំនាំដើមច្បាស់លាស់ មុននឹងបម្លែងទៅ TOML។",
    ],
  ],
  "toml-to-yaml": [
    [
      "Decode TOML tables, arrays of tables, integers, and dates into clean block-indented YAML.",
      "បកប្រែតារាង TOML, array នៃតារាង, ចំនួនគត់ និងកាលបរិច្ឆេទ ទៅជាឯកសារ YAML ទម្រង់ block ដែលស្អាត។",
    ],
    [
      "Reuse existing Cargo, Hugo, or pyproject TOML settings inside YAML-driven CI pipelines and orchestration templates.",
      "ប្រើប្រាស់ឡើងវិញនូវការកំណត់ TOML ពី Cargo, Hugo ឬ pyproject នៅក្នុងបំពង់ CI និងពុម្ពគ្រប់គ្រងដែលប្រើ YAML។",
    ],
    [
      "Useful when consolidating multi-language repository configurations onto a single YAML management workflow.",
      "មានប្រយោជន៍ពេលបង្រួបបង្រួមការកំណត់ឃ្លាំងកូដច្រើនភាសា មកប្រើលំហូរគ្រប់គ្រង YAML តែមួយ។",
    ],
    [
      "Paste valid TOML 1.0 configuration into source and convert to obtain indented YAML with ISO 8601 date strings.",
      "បិទភ្ជាប់ការកំណត់ TOML 1.0 ត្រឹមត្រូវក្នុង source រួចបម្លែង ដើម្បីទទួលបាន YAML ដែលមានកាលបរិច្ឆេទជាអត្ថបទ ISO 8601។",
    ],
    [
      "Translate a pyproject.toml tool configuration with repeated [[service]] tables into an Ansible or Helm YAML document.",
      "បកប្រែការកំណត់ pyproject.toml ដែលមានតារាង [[service]] ស្ទួនគ្នា ទៅជាឯកសារ YAML សម្រាប់ Ansible ឬ Helm។",
    ],
    [
      "Check converted local dates and 64-bit integers because TOML temporal types normalize to ISO 8601 YAML strings.",
      "ពិនិត្យកាលបរិច្ឆេទ និងចំនួនគត់ 64-bit ដែលបានបម្លែង ព្រោះប្រភេទពេលវេលា TOML ត្រូវបានបម្លែងជាអត្ថបទ ISO 8601 ក្នុង YAML។",
    ],
    [
      "Original TOML comments are omitted during parsing; check the resulting YAML for private tokens or internal endpoints before publishing.",
      "មតិយោបល់ TOML ដើមត្រូវបានរំលងពេលញែក សូមពិនិត្យ YAML លទ្ធផលក្រែងមាន token ឯកជន ឬអាសយដ្ឋានផ្ទៃក្នុងមុនផ្សព្វផ្សាយ។",
    ],
    "yaml-to-toml",
    "conversion:invalidToml",
    [
      "The source contained malformed TOML syntax, duplicate table headers, or values that violate TOML 1.0 grammar.",
      "ប្រភពមានវាក្យសម្ព័ន្ធ TOML ខុសទម្រង់ ក្បាលតារាងស្ទួនគ្នា ឬតម្លៃដែលផ្ទុយនឹងក្បួនវេយ្យាករណ៍ TOML 1.0។",
    ],
    [
      "Validate table brackets, quote string values properly, remove duplicate keys, and run the conversion again.",
      "ផ្ទៀងផ្ទាត់វង់ក្រចកតារាង ដាក់សម្រង់លើខ្សែអក្សរឱ្យត្រឹមត្រូវ លុបសោស្ទួន រួចដំណើរការបម្លែងម្ដងទៀត។",
    ],
  ],
  "yaml-to-excel": [
    [
      "Package flat YAML records into a downloadable .xlsx spreadsheet workbook with one header row and typed scalar cells.",
      "វេចខ្ចប់កំណត់ត្រា YAML រាបស្មើ ទៅជាសៀវភៅបញ្ជី .xlsx ដែលអាចទាញយកបាន ដោយមានជួរចំណងជើងមួយ និងក្រឡាតម្លៃសាមញ្ញ។",
    ],
    [
      "Share tabular YAML extracts directly with analysts and stakeholders who review data inside Microsoft Excel.",
      "ចែករំលែកទិន្នន័យតារាង YAML ផ្ទាល់ទៅកាន់អ្នកវិភាគ និងភាគីពាក់ព័ន្ធដែលពិនិត្យទិន្នន័យក្នុង Microsoft Excel។",
    ],
    [
      "Pick this export when CSV delimiter ambiguity or character encoding issues break opening files in desktop spreadsheets.",
      "ជ្រើសការនាំចេញនេះ នៅពេលភាពស្រពិចស្រពិលនៃសញ្ញាបំបែក CSV ឬបញ្ហាការអ៊ិនកូដតួអក្សរ ធ្វើឱ្យពិបាកបើកក្នុងសៀវភៅបញ្ជី។",
    ],
    [
      "Provide a YAML list of flat objects in source, pick YAML 1.2 or 1.1 in version, and download the generated .xlsx file.",
      "ផ្ដល់បញ្ជី object YAML រាបស្មើក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version រួចទាញយកឯកសារ .xlsx ដែលបានបង្កើត។",
    ],
    [
      "Generate an Excel workbook of server asset rows or product SKUs from an infrastructure YAML inventory.",
      "បង្កើតសៀវភៅបញ្ជី Excel នៃបញ្ជីម៉ាស៊ីនមេ ឬលេខកូដផលិតផល SKU ពីឯកសារសារពើភណ្ឌហេដ្ឋារចនាសម្ព័ន្ធ YAML។",
    ],
    [
      "Expect oversized integers and non-finite numbers to become text cells, while missing keys and nulls both appear blank.",
      "ចំនួនគត់ធំពេក និងលេខអនន្តនឹងក្លាយជាក្រឡាអត្ថបទ ចំណែកសោដែលបាត់ និង null នឹងបង្ហាញជាក្រឡាទទេដូចគ្នា។",
    ],
    [
      "Audit untrusted text cells starting with =, +, -, or @ before enabling calculations or macros inside Excel.",
      "ពិនិត្យក្រឡាអត្ថបទមិនទាន់ទុកចិត្តដែលចាប់ផ្ដើមដោយ =, +, - ឬ @ មុននឹងបើកការគណនា ឬ macro ក្នុង Excel។",
    ],
    "excel-to-yaml",
    "conversion:tableShape",
    [
      "The YAML data contained nested objects or sequences inside row cells, or surpassed the 2,000-row and 128-column bounds.",
      "ទិន្នន័យ YAML មាន object ឬ sequence នៅក្នុងក្រឡាជួរដេក ឬលើសដែនកំណត់ ២,០០០ ជួរដេក និង ១២៨ ជួរឈរ។",
    ],
    [
      "Reshape each entry into a flat scalar mapping and split large lists so every export stays within workbook limits.",
      "កែរចនាសម្ព័ន្ធធាតុនីមួយៗជា mapping តម្លៃសាមញ្ញ ហើយបំបែកបញ្ជីធំៗឱ្យស្ថិតក្នុងដែនកំណត់សៀវភៅបញ្ជី។",
    ],
  ],
  "excel-to-yaml": [
    [
      "Extract rows from a chosen .xlsx worksheet and serialize them as a clean YAML sequence of mappings.",
      "ស្រង់ជួរដេកពីសន្លឹកការងារ .xlsx ដែលបានជ្រើស ហើយបម្លែងវាជាបញ្ជី mapping YAML ដែលមានរបៀបរៀបរយ។",
    ],
    [
      "Convert business spreadsheets into developer-ready YAML data without manually retyping rows or fighting CSV escaping.",
      "បម្លែងសៀវភៅបញ្ជីអាជីវកម្ម ទៅជាទិន្នន័យ YAML សម្រាប់អ្នកអភិវឌ្ឍន៍ ដោយមិនបាច់វាយបញ្ចូលដៃ ឬជួបបញ្ហា escape របស់ CSV។",
    ],
    [
      "Ideal when product managers deliver multi-sheet Excel workbooks that must become structured YAML fixtures.",
      "សមស្របបំផុតពេលអ្នកគ្រប់គ្រងផលិតផលផ្ដល់ឯកសារ Excel ច្រើនសន្លឹក ដែលត្រូវបម្លែងជាទិន្នន័យគំរូ YAML។",
    ],
    [
      "Upload an .xlsx file in workbook, enter the 1-based worksheet index in sheet, and toggle header to treat row one as keys.",
      "ផ្ទុកឯកសារ .xlsx ក្នុង workbook, បញ្ចូលលេខលំដាប់សន្លឹកចាប់ពី 1 ក្នុង sheet និងកំណត់ header ដើម្បីប្រើជួរទីមួយជាសោ។",
    ],
    [
      "Import the second tab of an operations workbook into YAML records for seed data or configuration overlays.",
      "នាំចូលសន្លឹកទីពីរនៃសៀវភៅបញ្ជីប្រតិបត្តិការ ទៅជាកំណត់ត្រា YAML សម្រាប់ទិន្នន័យចាប់ផ្ដើម ឬស្រទាប់កំណត់បន្ថែម។",
    ],
    [
      "Review converted dates and blank cells carefully because Excel empty cells cannot distinguish missing YAML keys from null.",
      "ពិនិត្យកាលបរិច្ឆេទ និងក្រឡាទទេដែលបានបម្លែងឱ្យល្អិតល្អន់ ព្រោះក្រឡាទទេក្នុង Excel មិនអាចបែងចែកសោបាត់ និង null បានទេ។",
    ],
    [
      "The browser importer enforces archive size caps and rejects formula cells, preventing macro or XML-bomb payload execution.",
      "កម្មវិធីនាំចូលក្នុងកម្មវិធីរុករកកំណត់ទំហំឯកសារ និងបដិសេធក្រឡារូបមន្ត ដើម្បីការពារការដំណើរការ macro ឬឯកសារបង្កគ្រោះថ្នាក់។",
    ],
    "yaml-to-excel",
    "conversion:workbookCell",
    [
      "The selected worksheet contained a formula, hyperlink object, or unsupported cell type outside the plain-value import profile.",
      "សន្លឹកដែលបានជ្រើសមានរូបមន្ត តំណភ្ជាប់ ឬប្រភេទក្រឡាដែលស្ថិតក្រៅទម្រង់នាំចូលតម្លៃធម្មតា។",
    ],
    [
      "Copy and paste values only in Excel to replace formulas with literal numbers or text, then re-upload the .xlsx file.",
      "ចម្លង និងបិទភ្ជាប់តែតម្លៃសុទ្ធក្នុង Excel ដើម្បីជំនួសរូបមន្តដោយលេខ ឬអត្ថបទពិត រួចផ្ទុកឯកសារ .xlsx ម្ដងទៀត។",
    ],
  ],
  "yaml-to-properties": [
    [
      "Flatten nested YAML mappings and lists into dot-delimited Java .properties key-value pairs with proper escaping.",
      "ពង្រាប mapping និងបញ្ជី YAML ជាស្រទាប់ ទៅជាគូសោនិងតម្លៃ Java .properties បំបែកដោយសញ្ញាចំណុច ជាមួយការ escape ត្រឹមត្រូវ។",
    ],
    [
      "Bridge Spring Boot application.yaml configurations to legacy Java services or JVM tooling expecting .properties files.",
      "ភ្ជាប់ការកំណត់ Spring Boot application.yaml ទៅកាន់សេវា Java ចាស់ៗ ឬឧបករណ៍ JVM ដែលត្រូវការឯកសារ .properties។",
    ],
    [
      "Choose this converter when migrating nested YAML settings into flat Java ResourceBundle or Spring properties syntax.",
      "ជ្រើសឧបករណ៍បម្លែងនេះ នៅពេលផ្ទេរការកំណត់ YAML ជាស្រទាប់ ទៅជាទម្រង់ Java ResourceBundle ឬ Spring properties រាបស្មើ។",
    ],
    [
      "Supply a nested YAML mapping through source, pick the scalar resolution schema via version, and emit escaped Java key=value lines.",
      "បិទភ្ជាប់ YAML mapping តែមួយក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version រួចបង្កើតបន្ទាត់ key=value ដែលបាន escape។",
    ],
    [
      "Convert hierarchical server, logging, and datasource settings from application.yml into an app.properties artifact.",
      "បម្លែងការកំណត់ server, logging និង datasource តាមលំដាប់ថ្នាក់ពី application.yml ទៅជាឯកសារ app.properties។",
    ],
    [
      "Check how multiline strings, colons, and null scalars serialize because .properties stores every entry as escaped text.",
      "ពិនិត្យរបៀបបម្លែងអត្ថបទច្រើនបន្ទាត់ សញ្ញាចុចពីរ និង null ព្រោះឯកសារ .properties រក្សាគ្រប់ធាតុជាអត្ថបទដែលបាន escape។",
    ],
    [
      "Java .properties files often hold database passwords; redact secrets and avoid committing unencrypted production exports.",
      "ឯកសារ Java .properties តែងមានពាក្យសម្ងាត់មូលដ្ឋានទិន្នន័យ សូមបិទបាំងព័ត៌មានសម្ងាត់ និងកុំបញ្ចូលឯកសារផលិតកម្មចូលឃ្លាំងកូដ។",
    ],
    "properties-to-yaml",
    "conversion:flatCollection",
    [
      "The YAML mapping contained an empty nested object or empty list, which cannot produce a key path in flat .properties format.",
      "YAML mapping មាន object ឬបញ្ជីទទេនៅខាងក្នុង ដែលមិនអាចបង្កើតផ្លូវសោក្នុងទម្រង់ .properties រាបស្មើបានទេ។",
    ],
    [
      "Populate empty nested collections with at least one scalar item or remove them before converting to Java properties.",
      "បំពេញធាតុសាមញ្ញយ៉ាងតិចមួយក្នុងបណ្ដុំទទេ ឬលុបបណ្ដុំទទេនោះចេញ មុននឹងបម្លែងទៅជា Java properties។",
    ],
  ],
  "properties-to-yaml": [
    [
      "Read Java .properties assignments, unescape Unicode and delimiter sequences, and output clean YAML key-value mappings.",
      "អានការកំណត់ Java .properties, បកកូដសញ្ញា escape Unicode និងសញ្ញាបំបែក រួចបង្ហាញជា YAML mapping ស្អាត។",
    ],
    [
      "Modernize legacy JVM property files into structured YAML ready for Spring Boot, Helm, or cross-platform tooling.",
      "ធ្វើឱ្យឯកសារ property JVM ចាស់ៗទំនើបឡើង ទៅជា YAML មានរចនាសម្ព័ន្ធសម្រាប់ Spring Boot, Helm ឬឧបករណ៍ឆ្លងវេទិកា។",
    ],
    [
      "Helpful during Java service upgrades when teams replace flat .properties files with YAML configuration.",
      "មានប្រយោជន៍ពេលដំឡើងកំណែសេវា Java នៅពេលក្រុមការងារជំនួសឯកសារ .properties រាបស្មើដោយការកំណត់ YAML។",
    ],
    [
      "Paste Java properties text into source and toggle autoTypes to either keep literal strings or infer numbers and booleans.",
      "បិទភ្ជាប់អត្ថបទ Java properties ក្នុង source រួចបើកឬបិទ autoTypes ដើម្បីរក្សាអត្ថបទដើម ឬសន្និដ្ឋានលេខ និង boolean។",
    ],
    [
      "Import a Spring Boot application.properties file containing escaped newlines and feature flags into YAML format.",
      "នាំចូលឯកសារ Spring Boot application.properties ដែលមានការចុះបន្ទាត់ escape និងទង់មុខងារ ទៅជាទម្រង់ YAML។",
    ],
    [
      "Verify inferred numbers and booleans when autoTypes is enabled, especially for version codes or string identifiers.",
      "ពិនិត្យលេខ និង boolean ដែលបានសន្និដ្ឋានពេលបើក autoTypes ជាពិសេសសម្រាប់លេខកំណែ ឬលេខសម្គាល់ជាអត្ថបទ។",
    ],
    [
      "Mask credentials, keystore passwords, and JDBC URLs from imported property files before sharing YAML output with teammates.",
      "បិទបាំងព័ត៌មានចូលប្រើ ពាក្យសម្ងាត់ keystore និង JDBC URL ពីឯកសារ property មុនចែករំលែក YAML ជាមួយមិត្តរួមក្រុម។",
    ],
    "yaml-to-properties",
    "conversion:propertiesSyntax",
    [
      "A property key or value included a truncated or non-hexadecimal \\u Unicode escape sequence.",
      "សោ ឬតម្លៃ property មានលំដាប់ escape Unicode \\u មិនគ្រប់ខ្ទង់ ឬមានតួអក្សរក្រៅពីលេខគោលដប់ប្រាំមួយ។",
    ],
    [
      "Rewrite every \\u escape with exactly four hexadecimal digits or escape literal backslashes as \\\\ before retrying.",
      "សរសេរគ្រប់ \\u escape ដោយប្រើលេខគោលដប់ប្រាំមួយបួនខ្ទង់ពេញ ឬដាក់ \\\\ សម្រាប់សញ្ញា backslash ធម្មតា រួចសាកម្ដងទៀត។",
    ],
  ],
  "yaml-to-env": [
    [
      "Flatten YAML mappings into underscore-joined dotenv NAME=value assignments with safe double-quoted literal escaping.",
      "ពង្រាប YAML mapping ទៅជាការកំណត់ dotenv ទម្រង់ NAME=value ភ្ជាប់ដោយសញ្ញាគូសក្រោម ជាមួយការ escape ក្នុងសម្រង់ពីរសុវត្ថិភាព។",
    ],
    [
      "Export structured YAML settings into .env files consumed by Docker Compose, Node.js, Python, and container runtimes.",
      "នាំចេញការកំណត់ YAML មានរចនាសម្ព័ន្ធ ទៅជាឯកសារ .env ដែលប្រើដោយ Docker Compose, Node.js, Python និងកុងតឺន័រ។",
    ],
    [
      "Reach for this adapter when translating environment overlays stored in YAML into flat container variable files.",
      "ប្រើឧបករណ៍នេះនៅពេលបកប្រែការកំណត់បរិស្ថានដែលរក្សាទុកក្នុង YAML ទៅជាឯកសារអថេរកុងតឺន័ររាបស្មើ។",
    ],
    [
      "Load your YAML mapping inside source, confirm the desired parser mode with version, and export double-quoted dotenv lines.",
      "បញ្ចូល YAML mapping តែមួយក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version រួចបង្កើតបន្ទាត់អថេរ dotenv ដែលបាន escape។",
    ],
    [
      "Turn nested APP and DATABASE blocks from a deployment config into APP_PROFILE and DATABASE_HOST dotenv entries.",
      "បម្លែងប្លុក APP និង DATABASE ជាស្រទាប់ពីការកំណត់ដាក់ពង្រាយ ទៅជាធាតុ dotenv ដូចជា APP_PROFILE និង DATABASE_HOST។",
    ],
    [
      "Ensure YAML key segments use letters, digits, and underscores so flattened names satisfy POSIX environment naming rules.",
      "ធានាថាផ្នែកសោ YAML ប្រើតែអក្សរ លេខ និងសញ្ញាគូសក្រោម ដើម្បីឱ្យឈ្មោះដែលបានពង្រាបស្របតាមច្បាប់អថេរបរិស្ថាន POSIX។",
    ],
    [
      "Load generated .env files through a dotenv parser rather than shell source, and keep real secrets outside shared repositories.",
      "ផ្ទុកឯកសារ .env តាមកម្មវិធីញែក dotenv ជំនួសឱ្យការដំណើរការក្នុង shell ហើយរក្សាព័ត៌មានសម្ងាត់ពិតនៅក្រៅឃ្លាំងកូដរួម។",
    ],
    "env-to-yaml",
    "conversion:envKey",
    [
      "A flattened variable name began with a digit or contained hyphens, spaces, or symbols prohibited in dotenv keys.",
      "ឈ្មោះអថេរដែលបានពង្រាបចាប់ផ្ដើមដោយលេខ ឬមានសញ្ញាដក ចន្លោះ ឬនិមិត្តសញ្ញាដែលហាមឃាត់ក្នុងសោ dotenv។",
    ],
    [
      "Rename offending YAML keys to start with a Latin letter or underscore and use only letters, digits, and underscores.",
      "ប្ដូរឈ្មោះសោ YAML ដែលខុស ឱ្យចាប់ផ្ដើមដោយអក្សរឡាតាំង ឬសញ្ញាគូសក្រោម និងប្រើតែអក្សរ លេខ និងសញ្ញាគូសក្រោមប៉ុណ្ណោះ។",
    ],
  ],
  "env-to-yaml": [
    [
      "Parse literal dotenv NAME=value assignments, including optional export prefixes and comments, into a clean YAML mapping.",
      "ញែកការកំណត់ dotenv ទម្រង់ NAME=value រួមទាំងបុព្វបទ export និងមតិយោបល់ ទៅជា YAML mapping ស្អាត។",
    ],
    [
      "Convert flat .env configuration files into YAML suitable for Kubernetes ConfigMaps, Helm values, or CI matrices.",
      "បម្លែងឯកសារកំណត់ .env រាបស្មើ ទៅជា YAML ដែលសមស្របសម្រាប់ Kubernetes ConfigMaps, Helm values ឬតារាង CI។",
    ],
    [
      "Ideal when moving local developer .env files into declarative cluster manifests or YAML config templates.",
      "សមស្របបំផុតពេលផ្ទេរឯកសារ .env ក្នុងម៉ាស៊ីនអ្នកអភិវឌ្ឍន៍ ទៅជា manifest របស់ cluster ឬពុម្ពការកំណត់ YAML។",
    ],
    [
      "Paste dotenv lines into source and toggle autoTypes to infer numbers and booleans on unquoted values while preserving quoted text.",
      "បិទភ្ជាប់បន្ទាត់ dotenv ក្នុង source ហើយបើកឬបិទ autoTypes ដើម្បីសន្និដ្ឋានលេខ និង boolean លើតម្លៃគ្មានសម្រង់។",
    ],
    [
      "Import a local service .env file containing ports, feature toggles, and paths into a Kubernetes ConfigMap data block.",
      "នាំចូលឯកសារ .env របស់សេវាកម្មដែលមាន port, ទង់មុខងារ និងផ្លូវឯកសារ ទៅជាប្លុកទិន្នន័យ Kubernetes ConfigMap។",
    ],
    [
      "Remember that variable expansion like $HOME stays literal text; resolve host environment references separately if needed.",
      "សូមចងចាំថាការពន្លាតអថេរដូចជា $HOME នៅតែជាអត្ថបទដើម ដូច្នេះត្រូវដោះស្រាយសេចក្ដីយោងបរិស្ថានម៉ាស៊ីនដោយឡែកបើចាំបាច់។",
    ],
    [
      "Never paste live production credentials into shared guides; replace secret values with placeholders before saving YAML.",
      "កុំបិទភ្ជាប់ព័ត៌មានសម្ងាត់ផលិតកម្មពិតប្រាកដក្នុងឯកសារចែករំលែក សូមជំនួសតម្លៃសម្ងាត់ដោយ placeholder មុនរក្សាទុក YAML។",
    ],
    "yaml-to-env",
    "conversion:envSyntax",
    [
      "A line lacked an equals sign, used an invalid identifier, or left a single-quoted or double-quoted value unclosed.",
      "បន្ទាត់មួយខ្វះសញ្ញាស្មើ ប្រើឈ្មោះអថេរមិនត្រឹមត្រូវ ឬទុកសញ្ញាសម្រង់មួយ ឬសម្រង់ពីរមិនបានបិទ។",
    ],
    [
      "Format each entry as NAME=value on its own line, close every quoted string, and escape embedded double quotes.",
      "រៀបចំធាតុនីមួយៗជា NAME=value មួយក្នុងមួយបន្ទាត់ បិទសញ្ញាសម្រង់ឱ្យគ្រប់ និងដាក់ escape លើសម្រង់ពីរនៅខាងក្នុង។",
    ],
  ],
  "yaml-to-ini": [
    [
      "Serialize root scalar entries and one-level YAML sub-mappings into classic sectioned INI configuration blocks.",
      "បម្លែងធាតុសាមញ្ញថ្នាក់ឫស និង mapping រងមួយស្រទាប់របស់ YAML ទៅជាប្លុកការកំណត់ INI ដែលមានផ្នែកច្បាស់លាស់។",
    ],
    [
      "Produce INI configuration files for PHP, MySQL, systemd-like tools, and desktop utilities from YAML definitions.",
      "បង្កើតឯកសារកំណត់ INI សម្រាប់ PHP, MySQL, ឧបករណ៍ប្រព័ន្ធ និងកម្មវិធីលើកុំព្យូទ័រ ពីការកំណត់ YAML។",
    ],
    [
      "Use when exporting simple two-tier YAML settings into legacy software that reads bracketed [section] files.",
      "ប្រើនៅពេលនាំចេញការកំណត់ YAML ពីរកម្រិតសាមញ្ញ ទៅកាន់កម្មវិធីចាស់ដែលអានឯកសារផ្នែកក្នុងវង់ក្រចក [section]។",
    ],
    [
      "Write flat or one-level sectioned YAML into source, adjust schema parsing under version, and produce bracketed INI blocks.",
      "បិទភ្ជាប់ YAML mapping រាបស្មើ ឬមានផ្នែកមួយស្រទាប់ក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version រួចបម្លែងជា INI។",
    ],
    [
      "Generate a settings.ini file with [server] and [logging] sections from a compact YAML service configuration.",
      "បង្កើតឯកសារ settings.ini ដែលមានផ្នែក [server] និង [logging] ពីការកំណត់សេវា YAML ដ៏ខ្លីងាយយល់។",
    ],
    [
      "Check how target INI parsers handle double-quoted values, since this emitter quotes text to preserve colons and hashes.",
      "ពិនិត្យរបៀបដែលកម្មវិធីញែក INI គោលដៅអានតម្លៃក្នុងសម្រង់ពីរ ព្រោះឧបករណ៍នេះដាក់សម្រង់ដើម្បីរក្សាសញ្ញា : និង #។",
    ],
    [
      "INI sections frequently configure database credentials and file paths; sanitize sensitive fields before distributing output.",
      "ផ្នែក INI តែងកំណត់ព័ត៌មានចូលមូលដ្ឋានទិន្នន័យ និងផ្លូវឯកសារ សូមសម្អាតវាលសម្ងាត់មុនចែកចាយលទ្ធផល។",
    ],
    "ini-to-yaml",
    "conversion:mapping",
    [
      "The YAML document included arrays or nesting deeper than one [section] level, which standard INI cannot represent.",
      "ឯកសារ YAML មាន array ឬស្រទាប់ជ្រៅជាងមួយកម្រិត [section] ដែលទម្រង់ INI ស្តង់ដារមិនអាចតំណាងបានទេ។",
    ],
    [
      "Flatten deeply nested YAML keys and replace arrays with scalar values before exporting to sectioned INI.",
      "ពង្រាបសោ YAML ដែលមានស្រទាប់ជ្រៅ និងជំនួស array ដោយតម្លៃសាមញ្ញ មុននឹងនាំចេញទៅជា INI តាមផ្នែក។",
    ],
  ],
  "ini-to-yaml": [
    [
      "Convert global and [section]-scoped INI key=value assignments into a clean nested YAML document.",
      "បម្លែងការកំណត់ INI ទម្រង់ key=value ទាំងកម្រិតសកល និងក្នុង [section] ទៅជាឯកសារ YAML ជាស្រទាប់ស្អាត។",
    ],
    [
      "Bring traditional INI settings into YAML-native automation frameworks, Ansible inventories, or cloud config pipelines.",
      "នាំយកការកំណត់ INI បែបប្រពៃណី ទៅកាន់ប្រព័ន្ធស្វ័យប្រវត្តិកម្ម YAML, បញ្ជី Ansible ឬបំពង់ការកំណត់លើពពក។",
    ],
    [
      "Useful when retiring INI configuration files and consolidating service options into a unified YAML hierarchy.",
      "មានប្រយោជន៍ពេលឈប់ប្រើឯកសារ INI ចាស់ និងបង្រួមជម្រើសសេវាទាំងអស់ទៅក្នុងរចនាសម្ព័ន្ធ YAML តែមួយ។",
    ],
    [
      "Paste INI content into source and enable autoTypes if unquoted numeric and boolean values should convert from strings.",
      "បិទភ្ជាប់ខ្លឹមសារ INI ក្នុង source ហើយបើក autoTypes បើចង់ឱ្យលេខ និង boolean គ្មានសម្រង់បម្លែងចេញពីអត្ថបទ។",
    ],
    [
      "Transform a legacy [server] INI configuration with port numbers and log messages into typed YAML mappings.",
      "បម្លែងការកំណត់ INI ចាស់ដែលមានផ្នែក [server] លេខ port និងសារកំណត់ហេតុ ទៅជា YAML mapping មានប្រភេទទិន្នន័យ។",
    ],
    [
      "Keep autoTypes off when INI values like version strings or numeric usernames must stay quoted strings in YAML.",
      "បិទ autoTypes នៅពេលតម្លៃ INI ដូចជាលេខកំណែ ឬឈ្មោះអ្នកប្រើជាលេខ ត្រូវរក្សាជាខ្សែអក្សរក្នុង YAML។",
    ],
    [
      "Inspect converted YAML sections for leftover passwords, host addresses, or internal paths before committing to Git.",
      "ពិនិត្យផ្នែក YAML ដែលបានបម្លែងក្រែងនៅសល់ពាក្យសម្ងាត់ អាសយដ្ឋានម៉ាស៊ីន ឬផ្លូវផ្ទៃក្នុង មុនបញ្ចូលទៅក្នុង Git។",
    ],
    "yaml-to-ini",
    "conversion:iniSyntax",
    [
      "The INI input had duplicate sections or keys, invalid bracket headers, or malformed double-quoted escape sequences.",
      "ប្រភព INI មានផ្នែក ឬសោស្ទួនគ្នា ក្បាលវង់ក្រចកមិនត្រឹមត្រូវ ឬលំដាប់ escape ក្នុងសម្រង់ពីរខុសទម្រង់។",
    ],
    [
      "Ensure section and key names are unique, use key=value syntax, and fix any unclosed or malformed double quotes.",
      "ធានាថាឈ្មោះផ្នែក និងសោមិនស្ទួនគ្នា ប្រើទម្រង់ key=value និងជួសជុលសញ្ញាសម្រង់ពីរដែលមិនបិទ ឬខុសទម្រង់។",
    ],
  ],
  "yaml-to-sql": [
    [
      "Generate a multi-row PostgreSQL INSERT statement with quoted identifiers and typed SQL literals from flat YAML records.",
      "បង្កើតពាក្យបញ្ជា PostgreSQL INSERT ច្រើនជួរ ជាមួយឈ្មោះសម្គាល់ក្នុងសម្រង់ និងតម្លៃ SQL មានប្រភេទ ពីកំណត់ត្រា YAML រាបស្មើ។",
    ],
    [
      "Seed development or staging PostgreSQL tables directly from reviewed YAML fixture collections.",
      "បញ្ចូលទិន្នន័យចាប់ផ្ដើមទៅតារាង PostgreSQL សម្រាប់ការអភិវឌ្ឍ ឬសាកល្បង ផ្ទាល់ពីសំណុំគំរូ YAML ដែលបានពិនិត្យ។",
    ],
    [
      "Reach for this generator after creating a PostgreSQL table whose column names match your YAML record keys.",
      "ប្រើឧបករណ៍បង្កើតនេះ ក្រោយពេលបង្កើតតារាង PostgreSQL ដែលមានឈ្មោះជួរឈរត្រូវនឹងសោកំណត់ត្រា YAML របស់អ្នក។",
    ],
    [
      "Feed tabular YAML entries via source, configure schema parsing under version, and name the existing PostgreSQL destination in table.",
      "បិទភ្ជាប់កំណត់ត្រា YAML រាបស្មើក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version និងបញ្ចូលឈ្មោះតារាងគោលដៅក្នុង table។",
    ],
    [
      "Turn a YAML list of catalog SKUs and quantities into a ready-to-run PostgreSQL INSERT script for local testing.",
      "បម្លែងបញ្ជី YAML នៃលេខ SKU និងបរិមាណ ទៅជាស្គ្រីប PostgreSQL INSERT ដែលត្រៀមដំណើរការសម្រាប់ការសាកល្បងក្នុងមូលដ្ឋាន។",
    ],
    [
      "Verify column types on the target table first because missing YAML keys and explicit nulls both emit SQL NULL.",
      "ពិនិត្យប្រភេទជួរឈរលើតារាងគោលដៅជាមុន ព្រោះសោ YAML ដែលបាត់ និងតម្លៃ null សុទ្ធតែបង្កើតជា SQL NULL ដូចគ្នា។",
    ],
    [
      "Review generated SQL scripts before executing them, and always use parameterized queries inside live application code.",
      "ពិនិត្យស្គ្រីប SQL ដែលបានបង្កើតមុនដំណើរការ ហើយត្រូវប្រើ parameterized query ជានិច្ចក្នុងកូដកម្មវិធីផ្ទាល់។",
    ],
    "yaml-to-csv",
    "conversion:sqlName",
    [
      "The table option or a YAML column key was empty, contained a NUL byte, or exceeded PostgreSQL's 63-byte UTF-8 limit.",
      "ជម្រើស table ឬសោជួរឈរ YAML ទទេ មានតួអក្សរ NUL ឬមានប្រវែងលើសដែនកំណត់ ៦៣ បៃ UTF-8 របស់ PostgreSQL។",
    ],
    [
      "Use non-empty table and column identifiers between 1 and 63 UTF-8 bytes without NUL characters, then regenerate the SQL.",
      "ប្រើឈ្មោះតារាង និងជួរឈរមិនទទេ ប្រវែងពី ១ ដល់ ៦៣ បៃ UTF-8 ដោយគ្មានតួអក្សរ NUL រួចបង្កើត SQL ឡើងវិញ។",
    ],
  ],
  "yaml-to-markdown": [
    [
      "Render flat YAML record lists as GitHub-flavored Markdown pipe tables with escaped special characters and line breaks.",
      "បង្ហាញបញ្ជីកំណត់ត្រា YAML រាបស្មើ ជាតារាង Markdown ប្រើសញ្ញា | ដោយ escape តួអក្សរពិសេស និងការចុះបន្ទាត់។",
    ],
    [
      "Embed clean, readable tables of configuration options, environments, or inventories inside READMEs and pull requests.",
      "ដាក់បញ្ចូលតារាងងាយអាននៃជម្រើសកំណត់ បរិស្ថាន ឬសារពើភណ្ឌ ទៅក្នុងឯកសារ README និង pull request។",
    ],
    [
      "Handy whenever documentation authors want to publish YAML tabular data without manually aligning pipes and dashes.",
      "ងាយស្រួលនៅពេលអ្នកសរសេរឯកសារចង់បង្ហាញទិន្នន័យតារាង YAML ដោយមិនបាច់តម្រឹមសញ្ញា | និងសញ្ញា - ដោយដៃ។",
    ],
    [
      "Input flat record rows into source, set the YAML parser revision with version, and copy the rendered Markdown pipe table.",
      "បញ្ចូលឯកសារ YAML តែមួយនៃកំណត់ត្រារាបស្មើក្នុង source, ជ្រើស YAML 1.2 ឬ 1.1 ក្នុង version រួចចម្លងតារាង Markdown។",
    ],
    [
      "Document a YAML list of service endpoints and feature statuses directly inside a repository changelog or wiki page.",
      "កត់ត្រាបញ្ជី YAML នៃចំណុចសេវា និងស្ថានភាពមុខងារ ដោយផ្ទាល់ទៅក្នុងទំព័រកំណត់ត្រាផ្លាស់ប្ដូរ ឬ wiki របស់ឃ្លាំងកូដ។",
    ],
    [
      "Check escaped pipes, brackets, and <br> breaks in your Markdown renderer because missing keys and nulls render as blank cells.",
      "ពិនិត្យសញ្ញា | វង់ក្រចក និង <br> ដែលបាន escape ក្នុងកម្មវិធីបង្ហាញ Markdown ព្រោះសោបាត់ និង null បង្ហាញជាក្រឡាទទេ។",
    ],
    [
      "HTML angle brackets and Markdown punctuation are escaped automatically, yet you should still redact internal secrets before publishing docs.",
      "សញ្ញា < > របស់ HTML និងសញ្ញា Markdown ត្រូវបាន escape ស្វ័យប្រវត្តិ ប៉ុន្តែនៅតែត្រូវលុបព័ត៌មានសម្ងាត់ផ្ទៃក្នុងមុនផ្សព្វផ្សាយ។",
    ],
    "yaml-to-csv",
    "conversion:singleDocument",
    [
      "The YAML input was empty or contained multiple documents separated by --- markers instead of one table source.",
      "ទិន្នន័យ YAML ទទេ ឬមានឯកសារច្រើនបំបែកដោយសញ្ញា --- ជំនួសឱ្យប្រភពតារាងតែមួយ។",
    ],
    [
      "Provide exactly one YAML document containing a single record or sequence of flat records, then render the table again.",
      "ផ្ដល់ឯកសារ YAML តែមួយដែលមានកំណត់ត្រាមួយ ឬបញ្ជីកំណត់ត្រារាបស្មើ រួចដំណើរការបង្កើតតារាងម្ដងទៀត។",
    ],
  ],
};
