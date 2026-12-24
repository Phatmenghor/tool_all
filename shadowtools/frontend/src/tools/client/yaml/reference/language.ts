/* Offline bilingual entries for YAML 1.2.2 and legacy 1.1 resolution. */

export type Entry = readonly [term: string, english: string, khmer: string, example: string];

export const syntax: Entry[] = [
  [
    "mapping",
    "A colon followed by space separates a key from its value. Use braces in flow style.",
    "សញ្ញា : ដែលមានដកឃ្លាបន្ទាប់បំបែកសោពីតម្លៃ។ ប្រើវង់ក្រចកអង្កាញ់ក្នុងទម្រង់ flow។",
    "port: 8080",
  ],
  [
    "sequence",
    "Use a dash followed by space for each item of a block sequence, or brackets in flow style.",
    "ប្រើសញ្ញា - និងដកឃ្លាសម្រាប់ធាតុនីមួយៗក្នុងលំដាប់ទម្រង់ប្លុក ឬប្រើវង់ក្រចកជ្រុងក្នុងទម្រង់ flow។",
    "- apple\n- pear",
  ],
  [
    "indentation",
    "Use spaces to indent block collections. Align sibling keys at the same depth.",
    "ប្រើដកឃ្លាដើម្បីចូលបន្ទាត់ក្នុងប្លុក។ តម្រឹមសោកម្រិតដូចគ្នាឱ្យស្មើគ្នា។",
    "server:\n  port: 8080",
  ],
  [
    "comment",
    "Outside a quoted string, a separated hash starts a comment that ends at the line break.",
    "នៅខាងក្រៅខ្សែអក្សរដែលមានសញ្ញាសម្រង់ សញ្ញា # ដែលមានដកឃ្លាមុនវាចាប់ផ្តើមមតិយោបល់រហូតដល់ចប់បន្ទាត់។",
    "host: example.test # development",
  ],
  [
    "documents",
    "Use --- to start a new document and ... for an optional explicit end. Anchors are scoped to each document.",
    "ប្រើ --- ដើម្បីចាប់ផ្តើមឯកសារថ្មី និង ... ដើម្បីបញ្ចប់ជាក់លាក់បើចាំបាច់។ Anchor មានសុពលភាពក្នុងឯកសារនីមួយៗ។",
    "---\na: 1\n---\na: 2\n...",
  ],
  [
    "directive",
    "Place %YAML and %TAG directives before the explicit start marker of a document.",
    "ដាក់សេចក្ដីណែនាំ %YAML និង %TAG នៅមុខសញ្ញាចាប់ផ្ដើមឯកសារ។",
    "%YAML 1.2\n---\nready: true",
  ],
  [
    "plain scalar",
    "Quote ambiguous values and strings containing a colon followed by whitespace.",
    "ដាក់សញ្ញាសម្រង់ជុំវិញតម្លៃដែលអាចមានអត្ថន័យច្រើន និងខ្សែអក្សរដែលមានសញ្ញា : តាមពីក្រោយដោយដកឃ្លា។",
    "text: 'warning: disk full'",
  ],
  [
    "quoted scalar",
    "Use doubled single quotes inside single quotes. Double quotes support escapes such as newline and Unicode.",
    "ក្នុងសញ្ញាសម្រង់ទោល ប្រើសញ្ញាសម្រង់ទោលពីរជាប់គ្នា។ សញ្ញាសម្រង់ទ្វេគាំទ្រ escape ដូចជាបន្ទាត់ថ្មី និង Unicode។",
    "owner: 'Ada''s team'\nmessage: \"one\\ntwo\"",
  ],
];

export const types: Entry[] = [
  [
    "null",
    "The 1.2 core schema resolves null variants, ~ and empty scalar nodes as null. An explicitly quoted empty string remains a string.",
    "Schema core 1.2 បកស្រាយ null, ~ និង scalar ទទេជា null។ តម្លៃទទេក្នុងសញ្ញាសម្រង់នៅតែជាខ្សែអក្សរ។",
    "nothing: null\nempty: ''",
  ],
  [
    "boolean",
    "True and false have lowercase, title-case and uppercase forms in the 1.2 core schema.",
    "ក្នុង schema core 1.2 តម្លៃ true និង false អាចសរសេរជាអក្សរតូច អក្សរដំបូងធំ ឬអក្សរធំទាំងអស់។",
    "enabled: true",
  ],
  [
    "integer",
    "1.2 core includes base 10, octal with 0o and hexadecimal with 0x.",
    "Core 1.2 គាំទ្រចំនួនគត់គោល ១០ គោល ៨ ដោយប្រើ 0o និងគោល ១៦ ដោយប្រើ 0x។",
    "mode: 0o755",
  ],
  [
    "float",
    "Decimal and exponent forms can resolve as float. Infinity and NaN are available in core but absent in JSON.",
    "ទម្រង់ទសភាគ និងនិទស្សន្តអាចត្រូវបកស្រាយជា float។ Infinity និង NaN មានក្នុង core ប៉ុន្តែគ្មានក្នុង JSON។",
    "delay: 1.5e-2\nunknown: .nan",
  ],
  [
    "string",
    "Quoted numbers, dates and booleans remain strings on implicit resolution.",
    "ចំនួន កាលបរិច្ឆេទ និងតម្លៃប៊ូលីនដែលស្ថិតក្នុងសញ្ញាសម្រង់នៅតែជាខ្សែអក្សរ។",
    "version: '1.0'",
  ],
  [
    "map",
    "A mapping associates unique keys with values. YAML keys can be nodes beyond strings, subject to application support.",
    "Mapping ភ្ជាប់សោមិនស្ទួនទៅតម្លៃ។ សោ YAML អាចជាថ្នាំងប្រភេទផ្សេងក្រៅពីខ្សែអក្សរ អាស្រ័យលើកម្មវិធីដែលអាន។",
    "user: {name: Ada, team: search}",
  ],
  [
    "seq",
    "A sequence has ordered items. Items can mix node kinds.",
    "Sequence មានធាតុតាមលំដាប់ ហើយអាចលាយថ្នាំងប្រភេទផ្សេងៗគ្នា។",
    "items: [blue, 2, {size: small}]",
  ],
];

export const anchors: Entry[] = [
  [
    "&anchor",
    "Attach an anchor to identify a node for later references in the same document.",
    "ដាក់ anchor លើថ្នាំងមួយ ដើម្បីយោងពីកន្លែងក្រោយក្នុងឯកសារដូចគ្នា។",
    "main: &service {port: 8080}",
  ],
  [
    "*alias",
    "An alias resolves to the nearest preceding node with that anchor name.",
    "Alias ចង្អុលទៅថ្នាំងដែលនៅមុនវាជិតបំផុត និងមានឈ្មោះ anchor ដូចគ្នា។",
    "main: &svc {port: 8080}\nbackup: *svc",
  ],
  [
    "<< merge",
    "Legacy merge syntax copies mapping entries into another mapping. Explicit keys take precedence with merge support enabled.",
    "វាក្យសម្ពន្ធ merge ចាស់ចម្លងធាតុ mapping ទៅ mapping មួយទៀត។ ពេលបើក merge សោដែលបានកំណត់ផ្ទាល់មានអាទិភាព។",
    "base: &base {port: 8080, enabled: true}\ndev: {<<: *base, port: 3000}",
  ],
  [
    "cycles and expansion",
    "A cyclic graph or repeated aliases can overwhelm a consumer that expands the graph into independent nodes. Bound the expanded size before converting.",
    "ក្រាហ្វមានវដ្ត ឬ alias ដែលប្រើច្រើនដងអាចធ្វើឱ្យកម្មវិធីដែលពង្រីកវាទៅថ្នាំងដាច់ដោយឡែកផ្ទុកលើសកម្រិត។ កំណត់ទំហំពង្រីកមុនបម្លែង។",
    "first: &settings {mode: dev}\nsecond: *settings",
  ],
];

export const tags: Entry[] = [
  ...types.map(([term, en, kh, example]): Entry => [`!!${term}`, en, kh, example]),
  [
    "!local",
    "An application-specific tag annotates a node. Its interpretation depends on the receiving application.",
    "Tag របស់កម្មវិធីភ្ជាប់អត្ថន័យទៅថ្នាំង។ របៀបបកស្រាយអាស្រ័យលើកម្មវិធីទទួល។",
    "bucket: !Ref DataBucket",
  ],
  [
    "!<uri>",
    "The verbatim syntax identifies a tag without handle expansion.",
    "ទម្រង់ verbatim កំណត់ឈ្មោះ tag ដោយមិនត្រូវពង្រីកបុព្វបទ handle។",
    "id: !<tag:example.test,2026:identifier> abc",
  ],
  [
    "%TAG",
    "A directive maps a handle to a prefix within a document.",
    "សេចក្ដីណែនាំនេះផ្គូផ្គង handle ទៅបុព្វបទក្នុងឯកសារមួយ។",
    "%TAG !app! tag:example.test,2026:\n---\nname: !app!id demo",
  ],
];

export const multiline: Entry[] = [
  ["| literal", "Keeps line breaks between content lines.", "រក្សាបន្ទាត់ថ្មីនៅចន្លោះបន្ទាត់ខ្លឹមសារ។", "text: |\n  one\n  two"],
  [
    "> folded",
    "Folds ordinary adjacent lines to spaces. Blank lines and more-indented lines have special handling.",
    "បម្លែងបន្ទាត់ថ្មីរវាងបន្ទាត់ធម្មតាជាប់គ្នាទៅជាដកឃ្លា។ បន្ទាត់ទទេ និងបន្ទាត់ចូលជ្រៅជាងត្រូវបានដោះស្រាយដោយឡែក។",
    "text: >\n  one sentence\n  across two lines",
  ],
  ["- strip", "Drops the final line break and trailing empty lines.", "ដកបន្ទាត់ថ្មីចុងក្រោយ និងបន្ទាត់ទទេនៅខាងចុង។", "text: |-\n  no final newline"],
  [
    "clip",
    "The default keeps the final line break when present and discards trailing empty lines.",
    "លំនាំដើមរក្សាបន្ទាត់ថ្មីចុងក្រោយបើមាន ហើយដកបន្ទាត់ទទេដែលនៅបន្ទាប់។",
    "text: |\n  one final newline",
  ],
  [
    "+ keep",
    "Keeps the final line break and trailing empty lines.",
    "រក្សាបន្ទាត់ថ្មីចុងក្រោយ និងបន្ទាត់ទទេនៅបន្ទាប់។",
    "text: |+\n  trailing lines remain\n\n",
  ],
  [
    "indent indicator",
    "A digit from 1 through 9 sets content indentation relative to the parent block level.",
    "លេខពី ១ ដល់ ៩ កំណត់ការចូលបន្ទាត់របស់ខ្លឹមសារធៀបនឹងកម្រិតប្លុកមេ។",
    "text: |2\n    two leading spaces remain",
  ],
];

export const schemas: Entry[] = [
  [
    "failsafe",
    "A baseline for representing mappings, sequences and strings.",
    "គោលមូលដ្ឋានសម្រាប់តំណាង mapping, sequence និងខ្សែអក្សរ។",
    "flag: on",
  ],
  [
    "JSON schema",
    "YAML's JSON resolution schema supports JSON scalar types. The YAML grammar and JSON Schema validation are separate concepts.",
    "Schema សម្រាប់កំណត់ប្រភេទ JSON ក្នុង YAML គាំទ្រប្រភេទ scalar របស់ JSON។ វាក្យសម្ពន្ធ YAML និងការផ្ទៀងផ្ទាត់ JSON Schema ជាគោលគំនិតពីរដាច់ដោយឡែក។",
    "data: {ok: true, count: 4, empty: null}",
  ],
  [
    "core",
    "The recommended 1.2 default adds common scalar spellings to the JSON schema.",
    "លំនាំដើមដែលបានណែនាំសម្រាប់ YAML 1.2 បន្ថែមទម្រង់សរសេរ scalar ទូទៅលើ schema JSON។",
    "data: {ok: TRUE, count: 0x10, empty: ~}",
  ],
  [
    "JSON Schema draft 2020-12",
    "A separate validation vocabulary describes fields, constraints and references in data.",
    "វាក្យសព្ទផ្ទៀងផ្ទាត់ដាច់ដោយឡែកដែលពិពណ៌នាវាល លក្ខខណ្ឌកំណត់ និងសេចក្ដីយោងនៃទិន្នន័យ។",
    "type: object\nrequired: [name]\nproperties: {name: {type: string}}",
  ],
];

export const versions: Entry[] = [
  [
    "yes/no/on/off",
    "These are booleans in YAML 1.1 resolution and strings in YAML 1.2 core. Quote them for compatibility.",
    "តម្លៃទាំងនេះជា boolean ក្នុង YAML 1.1 និងជាខ្សែអក្សរក្នុង YAML 1.2 core។ ដាក់សញ្ញាសម្រង់ដើម្បីរក្សាភាពត្រូវគ្នា។",
    "switch: 'on'",
  ],
  [
    "octal",
    "Legacy 1.1 accepts 0755 as octal. In 1.2 core use 0o755 to identify octal.",
    "YAML 1.1 ចាត់ទុក 0755 ជាគោល ៨។ ក្នុង 1.2 core ប្រើ 0o755 ដើម្បីបញ្ជាក់គោល ៨។",
    "mode: 0o755",
  ],
  [
    "sexagesimal",
    "A plain scalar such as 1:20 can resolve to 80 in 1.1. In 1.2 core it resolves as a string.",
    "Scalar ដូចជា 1:20 អាចត្រូវបកស្រាយជា 80 ក្នុង 1.1។ ក្នុង 1.2 core វាជាខ្សែអក្សរ។",
    "duration: '1:20'",
  ],
  [
    "timestamp",
    "Legacy resolvers can interpret unquoted dates as timestamps. Core 1.2 keeps them as strings.",
    "កម្មវិធីញែកចាស់អាចបកស្រាយកាលបរិច្ឆេទគ្មានសញ្ញាសម្រង់ជា timestamp។ Core 1.2 រក្សាវាជាខ្សែអក្សរ។",
    "released: '2026-01-15'",
  ],
  [
    "merge keys",
    "Merge keys are a legacy extension. Enable this extension only when the target consumer supports it.",
    "សោ merge ជាផ្នែកបន្ថែមពីជំនាន់ចាស់។ បើកវាតែក្នុងករណីកម្មវិធីទទួលគាំទ្រប៉ុណ្ណោះ។",
    "key: '<<'",
  ],
];
