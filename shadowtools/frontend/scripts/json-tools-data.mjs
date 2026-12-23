/* The single source for the JSON Tools category: names, texts (English + Khmer), options and examples of every tool.
 * scripts/build-json-category.mjs turns this table into category/json-tools.json and the guide/FAQ seed. Edit here, then rebuild. */

export const SAMPLE = `{
  "id": 1001,
  "name": "Example User",
  "nameKh": "អ្នកប្រើប្រាស់",
  "active": true,
  "balance": 1250.75,
  "email": "example@example.com",
  "address": { "city": "Phnom Penh", "country": "Cambodia" },
  "skills": ["Java", "Spring Boot", "Next.js"],
  "accounts": [
    { "currency": "USD", "amount": 500 },
    { "currency": "KHR", "amount": 2000000 }
  ],
  "note": null
}`;
export const LIST = `[
  { "id": 1, "name": "Sok", "city": "Phnom Penh", "price": 12.5, "category": "book" },
  { "id": 2, "name": "Dara", "city": "Siem Reap", "price": 7, "category": "pen" },
  { "id": 3, "name": "Sophea", "city": "Phnom Penh", "price": 30, "category": "book" }
]`;
const SAMPLE2 = `{
  "id": 1001,
  "name": "Example User",
  "active": false,
  "email": "new@example.com",
  "address": { "city": "Siem Reap", "country": "Cambodia" },
  "skills": ["Java", "Next.js"],
  "role": "admin"
}`;

// ---- option builders -------------------------------------------------------------------------------------------------
const sel = (name, label, def, list, labelKh) => ({
  name,
  label,
  ...(labelKh ? { labelKh } : {}),
  type: "select",
  default: def,
  options: list.map(([value, l, k]) => ({ value, label: l, ...(k ? { labelKh: k } : {}) })),
});
const txt = (name, label, def, ph, labelKh) => ({
  name,
  label,
  ...(labelKh ? { labelKh } : {}),
  type: "text",
  required: false,
  default: def,
  placeholder: ph ?? def,
});
const bool = (name, label, def, labelKh) => ({ name, label, ...(labelKh ? { labelKh } : {}), type: "boolean", default: def });
const area = (name, label, required, ph, example, labelKh) => ({
  name,
  label,
  ...(labelKh ? { labelKh } : {}),
  type: "textarea",
  required,
  placeholder: ph,
  example,
});
const num = (name, label, def, ph) => ({ name, label, type: "number", required: false, default: def, placeholder: ph ?? String(def) });

export const JSON_IN = (label = "JSON", ex = SAMPLE, khLabel = "JSON") =>
  area("input", label, true, `Paste your JSON here, for example {"name":"Sok"}`, ex, khLabel);
const IN2 = (label, ex) => area("input2", label, true, "Paste the second JSON here", ex);
export const INDENT = sel(
  "indent",
  "Indentation",
  "2",
  [
    ["2", "2 spaces", "2 ដកឃ្លា"],
    ["4", "4 spaces", "4 ដកឃ្លា"],
    ["tab", "Tab", "Tab"],
  ],
  "ចន្លោះដើមបន្ទាត់",
);
const SORT = bool("sortKeys", "Sort keys alphabetically", false, "តម្រៀបគន្លឹះតាមអក្ខរក្រម");
const ROOT = (def = "Root") => txt("rootName", "Root name", def, def, "ឈ្មោះឫស");
const TYPES = bool("autoTypes", "Turn text such as 12 or true into numbers and booleans", true, "បម្លែងអត្ថបទដូចជា 12 ឬ true ទៅជាលេខ និងប៊ូលីន");
const DATES = bool("dates", "Detect date strings", false, "រកឃើញកាលបរិច្ឆេទ");
const DIALECT = sel(
  "dialect",
  "SQL dialect",
  "postgresql",
  [
    ["postgresql", "PostgreSQL"],
    ["mysql", "MySQL"],
    ["sqlserver", "SQL Server"],
    ["sqlite", "SQLite"],
  ],
  "ប្រភេទ SQL",
);
const TABLE = txt("table", "Table name", "my_table", "my_table", "ឈ្មោះតារាង");
const PKG = (ph = "com.example.app") => txt("package", "Package name", "", ph, "ឈ្មោះ package");
const ARR_BY = txt("by", "Sort by field (empty = by value)", "", "price");
const ORDER = sel(
  "order",
  "Order",
  "asc",
  [
    ["asc", "A to Z (small to large)"],
    ["desc", "Z to A (large to small)"],
  ],
  "លំដាប់",
);

const FILE_TEXT = (accept, label) => ({ files: { label, accept, min: 0, max: 1 } });
const FILE_ONLY = (accept, label) => ({ files: { label, accept, min: 1, max: 1 } });

// ---- the 150 listings, one row each ---------------------------------------------------------------------------------
// g: lang | conv | edit | schema | adv.   out: text | file extension.  rel: related slugs.
// d / dk: short description; n / nk: the "good to know" sentence; kw: search words.
export const TOOLS = [];
const add = (t) => TOOLS.push({ in: [JSON_IN()], out: "text", rel: [], kw: [], ...t });

// ============ Group A: JSON to programming languages ============
const lang = (slug, name, kh, ext, d, dk, opts, kw, n, nk) =>
  add({
    slug,
    g: "lang",
    name,
    kh,
    d,
    dk,
    opts: [ROOT(), INDENT, ...opts],
    kw: [name.replace("JSON to ", ""), ext, "model", "class", "struct", "generate code", ...kw],
    n,
    nk,
    ext,
  });
lang(
  "json-to-typescript",
  "JSON to TypeScript",
  "JSON ទៅ TypeScript",
  "ts",
  "Turn JSON into TypeScript interfaces or types with nested objects, arrays and optional fields.",
  "បម្លែង JSON ទៅជា interface ឬ type របស់ TypeScript ជាមួយ object ជ្រៅ array និងវាលស្រេចចិត្ត។",
  [
    sel(
      "kind",
      "Declare as",
      "interface",
      [
        ["interface", "interface"],
        ["type", "type alias"],
      ],
      "ប្រកាសជា",
    ),
    bool("export", "Add export", true, "បន្ថែម export"),
    bool("readonly", "Readonly properties", false, "ជាប់ readonly"),
    bool("semicolons", "Semicolons", true, "ចុងបន្ទាត់ ;"),
    sel(
      "nulls",
      "Null values",
      "union",
      [
        ["union", "string | null"],
        ["optional", "Optional field (?)"],
      ],
      "តម្លៃ null",
    ),
    DATES,
  ],
  ["ts", "interface", "types"],
  "Every item of an array is read, so a field that is missing in some items becomes optional.",
  "គ្រប់ធាតុក្នុង array ត្រូវបានអាន ដូច្នេះវាលដែលខ្វះក្នុងធាតុខ្លះក្លាយជាស្រេចចិត្ត។",
);
lang(
  "json-to-javascript",
  "JSON to JavaScript",
  "JSON ទៅ JavaScript",
  "js",
  "Turn JSON into a JavaScript object, JSDoc types or classes.",
  "បម្លែង JSON ទៅជា object JavaScript ប្រភេទ JSDoc ឬ class។",
  [
    sel(
      "kind",
      "Output",
      "object",
      [
        ["object", "Object literal"],
        ["typedef", "JSDoc types"],
        ["class", "Classes"],
      ],
      "លទ្ធផល",
    ),
    sel("declaration", "Declaration (object)", "const", [
      ["const", "const"],
      ["let", "let"],
      ["var", "var"],
    ]),
  ],
  ["js", "object literal", "jsdoc"],
  "The object literal keeps your values exactly; JSDoc and classes describe the shape.",
  "object literal រក្សាតម្លៃរបស់អ្នកដូចដើម ឯ JSDoc និង class ពិពណ៌នារូបរាងទិន្នន័យ។",
);
lang(
  "json-to-java",
  "JSON to Java",
  "JSON ទៅ Java",
  "java",
  "Generate Java classes, records or Lombok classes from JSON with Jackson annotations.",
  "បង្កើត class record ឬ Lombok របស់ Java ពី JSON ជាមួយ Jackson annotation។",
  [
    sel(
      "kind",
      "Style",
      "class",
      [
        ["class", "Plain class"],
        ["record", "Record"],
        ["lombok", "Lombok @Data"],
      ],
      "រចនាប័ទ្ម",
    ),
    PKG(),
    bool("jackson", "Jackson @JsonProperty", true),
    bool("accessors", "Getters and setters (plain class)", true),
    bool("builder", "Lombok @Builder", false),
  ],
  ["java", "pojo", "jackson", "lombok", "record"],
  "Numbers become Long or Double and every list becomes List<T>; the original JSON names are kept with @JsonProperty.",
  "លេខក្លាយជា Long ឬ Double ហើយបញ្ជីក្លាយជា List<T> ឈ្មោះ JSON ដើមរក្សាដោយ @JsonProperty។",
);
lang(
  "json-to-python",
  "JSON to Python",
  "JSON ទៅ Python",
  "py",
  "Turn JSON into a Python dictionary, dataclasses, Pydantic models or TypedDicts.",
  "បម្លែង JSON ទៅ dictionary របស់ Python dataclass Pydantic ឬ TypedDict។",
  [
    sel(
      "kind",
      "Output",
      "dataclass",
      [
        ["dict", "Dictionary literal"],
        ["dataclass", "Dataclasses"],
        ["pydantic", "Pydantic models"],
        ["typeddict", "TypedDict"],
      ],
      "លទ្ធផល",
    ),
  ],
  ["py", "dict", "dataclass", "pydantic"],
  "In a dictionary, true, false and null are written the Python way: True, False and None.",
  "ក្នុង dictionary តម្លៃ true false និង null ត្រូវសរសេរជា True False និង None។",
);
lang(
  "json-to-go",
  "JSON to Go",
  "JSON ទៅ Go",
  "go",
  "Generate Go structs with JSON tags from JSON.",
  "បង្កើត struct របស់ Go ជាមួយ JSON tag ពី JSON។",
  [
    txt("package", "Package name", "main", "main", "ឈ្មោះ package"),
    bool("pointers", "Pointers for optional fields", false, "ប្រើ pointer សម្រាប់វាលស្រេចចិត្ត"),
  ],
  ["golang", "struct"],
  "Field names are exported (capital first letter) and each keeps its JSON name in a tag.",
  "ឈ្មោះវាលចាប់ផ្តើមដោយអក្សរធំ ហើយរក្សាឈ្មោះ JSON ដើមក្នុង tag។",
);
lang(
  "json-to-kotlin",
  "JSON to Kotlin",
  "JSON ទៅ Kotlin",
  "kt",
  "Generate Kotlin data classes for Gson, Moshi, Jackson or kotlinx.serialization.",
  "បង្កើត data class របស់ Kotlin សម្រាប់ Gson Moshi Jackson ឬ kotlinx.serialization។",
  [
    sel(
      "library",
      "Library",
      "gson",
      [
        ["gson", "Gson"],
        ["moshi", "Moshi"],
        ["jackson", "Jackson"],
        ["kotlinx", "kotlinx.serialization"],
      ],
      "បណ្ណាល័យ",
    ),
  ],
  ["kt", "data class", "gson", "moshi"],
  "Optional fields get a null default value.",
  "វាលស្រេចចិត្តមានតម្លៃ null ជាលំនាំដើម។",
);
lang(
  "json-to-dart",
  "JSON to Dart",
  "JSON ទៅ Dart",
  "dart",
  "Generate Dart model classes with fromJson and toJson for Flutter.",
  "បង្កើត class model របស់ Dart ជាមួយ fromJson និង toJson សម្រាប់ Flutter។",
  [bool("nullSafety", "Null safety", true, "Null safety"), bool("fromJson", "fromJson", true), bool("toJson", "toJson", true), DATES],
  ["flutter", "model"],
  "The code needs no extra package; it reads maps and lists directly.",
  "កូដមិនត្រូវការ package បន្ថែមទេ វាអាន map និង list ផ្ទាល់។",
);
lang(
  "json-to-csharp",
  "JSON to C#",
  "JSON ទៅ C#",
  "cs",
  "Generate C# classes with System.Text.Json or Newtonsoft attributes.",
  "បង្កើត class របស់ C# ជាមួយ attribute របស់ System.Text.Json ឬ Newtonsoft។",
  [
    txt("namespace", "Namespace", "", "MyApp.Models", "Namespace"),
    sel(
      "library",
      "Library",
      "system",
      [
        ["system", "System.Text.Json"],
        ["newtonsoft", "Newtonsoft.Json"],
      ],
      "បណ្ណាល័យ",
    ),
    bool("record", "Use record", false),
  ],
  ["csharp", "dotnet", "poco"],
  "Numbers become long or double and optional numbers become nullable types.",
  "លេខក្លាយជា long ឬ double ហើយលេខស្រេចចិត្តក្លាយជា nullable។",
);
lang(
  "json-to-cpp",
  "JSON to C++",
  "JSON ទៅ C++",
  "hpp",
  "Generate C++ structs with nlohmann/json mapping from JSON.",
  "បង្កើត struct របស់ C++ ជាមួយ nlohmann/json ពី JSON។",
  [],
  ["c++", "struct", "nlohmann"],
  "Names are written in plain ASCII so every C++ compiler accepts them.",
  "ឈ្មោះត្រូវសរសេរជា ASCII ធម្មតា ដើម្បីឱ្យ compiler C++ ទាំងអស់ទទួលយក។",
);
lang(
  "json-to-php",
  "JSON to PHP",
  "JSON ទៅ PHP",
  "php",
  "Generate typed PHP classes from JSON.",
  "បង្កើត class PHP ដែលមានប្រភេទពី JSON។",
  [],
  ["php", "class"],
  "Lists are written as array with the item type in a comment.",
  "បញ្ជីត្រូវសរសេរជា array ហើយប្រភេទធាតុនៅក្នុងមតិយោបល់។",
);
lang(
  "json-to-swift",
  "JSON to Swift",
  "JSON ទៅ Swift",
  "swift",
  "Generate Swift Codable structs with CodingKeys from JSON.",
  "បង្កើត struct Codable របស់ Swift ជាមួយ CodingKeys ពី JSON។",
  [],
  ["ios", "codable", "struct"],
  "CodingKeys are added only when a JSON name differs from the Swift name.",
  "CodingKeys ត្រូវបានបន្ថែមតែពេលឈ្មោះ JSON ខុសពីឈ្មោះ Swift។",
);
lang(
  "json-to-rust",
  "JSON to Rust",
  "JSON ទៅ Rust",
  "rs",
  "Generate Rust structs with serde derive from JSON.",
  "បង្កើត struct របស់ Rust ជាមួយ serde derive ពី JSON។",
  [],
  ["serde", "struct"],
  "Optional fields become Option<T> and renamed fields use #[serde(rename)].",
  "វាលស្រេចចិត្តក្លាយជា Option<T> ហើយវាលដែលប្តូរឈ្មោះប្រើ #[serde(rename)]។",
);
lang(
  "json-to-ruby",
  "JSON to Ruby",
  "JSON ទៅ Ruby",
  "rb",
  "Generate Ruby Struct definitions from JSON.",
  "បង្កើត Struct របស់ Ruby ពី JSON។",
  [bool("keywordInit", "Keyword arguments", true, "Keyword arguments")],
  ["struct"],
  "Ruby has no static types, so only the field names are generated.",
  "Ruby គ្មានប្រភេទឋិតិវន្តទេ ដូច្នេះបង្កើតតែឈ្មោះវាល។",
);
lang(
  "json-to-scala",
  "JSON to Scala",
  "JSON ទៅ Scala",
  "scala",
  "Generate Scala case classes from JSON.",
  "បង្កើត case class របស់ Scala ពី JSON។",
  [],
  ["case class"],
  "Optional fields become Option[T] with a None default.",
  "វាលស្រេចចិត្តក្លាយជា Option[T] ដែលមាន None ជាលំនាំដើម។",
);
lang(
  "json-to-objective-c",
  "JSON to Objective-C",
  "JSON ទៅ Objective-C",
  "h",
  "Generate Objective-C interfaces with properties from JSON.",
  "បង្កើត interface របស់ Objective-C ជាមួយ property ពី JSON។",
  [],
  ["objc", "ios"],
  "Numbers and booleans are NSNumber, so they can be nil.",
  "លេខ និងប៊ូលីនជា NSNumber ដូច្នេះអាចជា nil។",
);
lang(
  "json-to-groovy",
  "JSON to Groovy",
  "JSON ទៅ Groovy",
  "groovy",
  "Generate Groovy classes from JSON.",
  "បង្កើត class របស់ Groovy ពី JSON។",
  [],
  ["gradle", "class"],
  "Groovy classes get their getters and setters automatically.",
  "class Groovy ទទួលបាន getter និង setter ដោយស្វ័យប្រវត្តិ។",
);
lang(
  "json-to-lua",
  "JSON to Lua",
  "JSON ទៅ Lua",
  "lua",
  "Turn JSON into a Lua table.",
  "បម្លែង JSON ទៅជា table របស់ Lua។",
  [],
  ["table"],
  "null becomes nil, so a key with a null value disappears from the table when Lua reads it.",
  "null ក្លាយជា nil ដូច្នេះ key ដែលមានតម្លៃ null បាត់ពី table ពេល Lua អាន។",
);
lang(
  "json-to-perl",
  "JSON to Perl",
  "JSON ទៅ Perl",
  "pl",
  "Turn JSON into a Perl hash and array structure.",
  "បម្លែង JSON ទៅជារចនាសម្ព័ន្ធ hash និង array របស់ Perl។",
  [],
  ["hash"],
  "true becomes 1, false becomes 0 and null becomes undef.",
  "true ក្លាយជា 1 false ក្លាយជា 0 និង null ក្លាយជា undef។",
);
lang(
  "json-to-r",
  "JSON to R",
  "JSON ទៅ R",
  "R",
  "Turn JSON into an R list.",
  "បម្លែង JSON ទៅជា list របស់ R។",
  [],
  ["rstats", "list"],
  "Objects and arrays both become list(), which is how R keeps mixed data.",
  "object និង array ក្លាយជា list() ដែលជារបៀប R រក្សាទិន្នន័យចម្រុះ។",
);
lang(
  "json-to-elixir",
  "JSON to Elixir",
  "JSON ទៅ Elixir",
  "ex",
  "Generate Elixir structs from JSON.",
  "បង្កើត struct របស់ Elixir ពី JSON។",
  [txt("module", "Module name", "App", "App", "ឈ្មោះ module")],
  ["defstruct"],
  "Field names are snake_case atoms.",
  "ឈ្មោះវាលជា atom ទម្រង់ snake_case។",
);
lang(
  "json-to-haskell",
  "JSON to Haskell",
  "JSON ទៅ Haskell",
  "hs",
  "Generate Haskell data types with Aeson instances from JSON.",
  "បង្កើតប្រភេទទិន្នន័យ Haskell ជាមួយ Aeson ពី JSON។",
  [],
  ["aeson", "data"],
  "Aeson uses field names as written, so rename fields if your JSON keys differ.",
  "Aeson ប្រើឈ្មោះវាលដូចសរសេរ ដូច្នេះត្រូវប្តូរឈ្មោះបើ key JSON ខុស។",
);
lang(
  "json-to-visual-basic",
  "JSON to Visual Basic",
  "JSON ទៅ Visual Basic",
  "vb",
  "Generate Visual Basic classes from JSON.",
  "បង្កើត class របស់ Visual Basic ពី JSON។",
  [],
  ["vb.net", "vbnet"],
  "Properties use PascalCase names.",
  "property ប្រើឈ្មោះទម្រង់ PascalCase។",
);

// ============ Group B: format converters (the ones that already exist elsewhere are listed in REUSED) ============
const conv = (slug, name, kh, d, dk, ins, opts, n, nk, extra = {}) =>
  add({ slug, g: "conv", name, kh, d, dk, in: ins, opts, n, nk, kw: [], ...extra });
conv(
  "json-to-xml",
  "JSON to XML",
  "JSON ទៅ XML",
  "Convert JSON to well-formed XML with attributes, a custom root name and indentation.",
  "បម្លែង JSON ទៅ XML ត្រឹមត្រូវ ជាមួយ attribute ឈ្មោះ root និងការចូលបន្ទាត់។",
  [JSON_IN()],
  [
    txt("root", "Root element", "root", "root", "ធាតុ root"),
    sel(
      "indent",
      "Indentation",
      "2",
      [
        ["2", "2 spaces"],
        ["4", "4 spaces"],
        ["tab", "Tab"],
        ["0", "No indentation"],
      ],
      "ចន្លោះដើមបន្ទាត់",
    ),
    bool("declaration", "Add the XML declaration", true, "បន្ថែមការប្រកាស XML"),
  ],
  "Keys that start with @ become attributes and #text becomes the text of an element; characters like < and & are escaped.",
  "key ដែលចាប់ផ្តើមដោយ @ ក្លាយជា attribute ហើយ #text ជាអត្ថបទ ចំណែកតួអក្សរដូច < និង & ត្រូវបាន escape។",
  { out: "xml", kw: ["xml", "attributes"] },
);
conv(
  "xml-to-json",
  "XML to JSON",
  "XML ទៅ JSON",
  "Convert XML to JSON. Attributes, repeated elements and CDATA are kept.",
  "បម្លែង XML ទៅ JSON ដោយរក្សា attribute ធាតុដដែលៗ និង CDATA។",
  [
    area(
      "input",
      "XML",
      false,
      '<root><item id="1">A</item></root>',
      '<?xml version="1.0"?>\n<shop>\n  <book id="1"><title>Khmer Cooking</title><price>12.5</price></book>\n  <book id="2"><title>Angkor</title><price>9</price></book>\n</shop>',
    ),
  ],
  [bool("attributes", "Keep attributes (as @name)", true, "រក្សា attribute (ជា @name)"), TYPES, INDENT],
  "External entities and DTDs are never loaded. One element that appears twice becomes an array; one that appears once stays a single value.",
  "មិនដែលផ្ទុក external entity ឬ DTD ទេ។ ធាតុដែលលេចចេញពីរដងក្លាយជា array តែបើលេចចេញម្តងនៅតែជាតម្លៃតែមួយ។",
  { ...FILE_TEXT([".xml", ".txt"], "XML file (optional)"), kw: ["xml", "parse"], ext: "xml" },
);
conv(
  "json-to-excel",
  "JSON to Excel",
  "JSON ទៅ Excel",
  "Turn a JSON list into a real .xlsx workbook with a bold header and frozen first row.",
  "បម្លែងបញ្ជី JSON ទៅជា .xlsx ពិតប្រាកដ ជាមួយក្បាលតារាងដិត។",
  [JSON_IN("JSON list", LIST)],
  [txt("sheet", "Sheet name", "Data", "Data", "ឈ្មោះសន្លឹក")],
  "Nested objects become columns such as address.city. Text that starts with = is saved as text, never as a formula.",
  "object ជ្រៅក្លាយជាជួរដូច address.city។ អត្ថបទដែលចាប់ផ្តើមដោយ = រក្សាជាអត្ថបទ មិនមែនរូបមន្តទេ។",
  { out: "xlsx", kw: ["xlsx", "spreadsheet"] },
);
conv(
  "excel-to-json",
  "Excel to JSON",
  "Excel ទៅ JSON",
  "Read an .xlsx sheet and turn its rows into a JSON list.",
  "អាន sheet .xlsx ហើយបម្លែងជួរទៅជាបញ្ជី JSON។",
  [],
  [
    txt("sheet", "Sheet name (empty = first)", "", "Sheet1", "ឈ្មោះសន្លឹក (ទទេ = សន្លឹកទីមួយ)"),
    bool("header", "The first row has the column names", true, "ជួរទីមួយជាឈ្មោះជួរឈរ"),
    INDENT,
  ],
  "Only .xlsx files are read (not the old .xls). Formula cells give their last calculated value.",
  "អានតែឯកសារ .xlsx (មិនមែន .xls ចាស់ទេ)។ ក្រឡារូបមន្តផ្តល់តម្លៃដែលគណនាចុងក្រោយ។",
  { ...FILE_ONLY([".xlsx"], "Excel file (.xlsx)"), kw: ["xlsx", "spreadsheet"] },
);
conv(
  "json-to-html-table",
  "JSON to HTML Table",
  "JSON ទៅតារាង HTML",
  "Turn a JSON list into an HTML table you can paste into a web page.",
  "បម្លែងបញ្ជី JSON ទៅជាតារាង HTML ដែលអាចបិទភ្ជាប់ក្នុងទំព័រវេប។",
  [JSON_IN("JSON list", LIST)],
  [txt("className", "CSS class (optional)", "", "table", "CSS class (ស្រេចចិត្ត)")],
  "Every value is escaped, so the table cannot run scripts.",
  "គ្រប់តម្លៃត្រូវបាន escape ដូច្នេះតារាងមិនអាចដំណើរការ script បានទេ។",
  { out: "html", kw: ["table", "html"] },
);
conv(
  "html-table-to-json",
  "HTML Table to JSON",
  "តារាង HTML ទៅ JSON",
  "Read a table from HTML and turn its rows into a JSON list.",
  "អានតារាងពី HTML ហើយបម្លែងជួរទៅជាបញ្ជី JSON។",
  [
    area(
      "input",
      "HTML",
      true,
      "<table><tr><th>Name</th></tr><tr><td>Sok</td></tr></table>",
      "<table>\n<tr><th>Name</th><th>City</th><th>Price</th></tr>\n<tr><td>Sok</td><td>Phnom Penh</td><td>12.5</td></tr>\n<tr><td>Dara</td><td>Siem Reap</td><td>7</td></tr>\n</table>",
    ),
  ],
  [num("tableNumber", "Table number (when the page has several)", 1, "1"), TYPES, INDENT],
  "The HTML is only read as data. Nothing in it is run.",
  "HTML ត្រូវបានអានជាទិន្នន័យតែប៉ុណ្ណោះ គ្មានអ្វីក្នុងវាត្រូវបានដំណើរការទេ។",
  { kw: ["table", "scrape"], ext: "html" },
);
conv(
  "json-to-markdown",
  "JSON to Markdown",
  "JSON ទៅ Markdown",
  "Turn a JSON list into a Markdown table for README files and docs.",
  "បម្លែងបញ្ជី JSON ទៅជាតារាង Markdown សម្រាប់ README និងឯកសារ។",
  [JSON_IN("JSON list", LIST)],
  [],
  "The | character inside values is escaped so the table keeps its columns.",
  "តួអក្សរ | ក្នុងតម្លៃត្រូវបាន escape ដើម្បីរក្សាជួរឈរ។",
  { out: "md", kw: ["table", "readme", "md"] },
);
conv(
  "markdown-table-to-json",
  "Markdown Table to JSON",
  "តារាង Markdown ទៅ JSON",
  "Turn a Markdown table into a JSON list.",
  "បម្លែងតារាង Markdown ទៅជាបញ្ជី JSON។",
  [
    area(
      "input",
      "Markdown table",
      true,
      "| name | city |\n| --- | --- |\n| Sok | Phnom Penh |",
      "| name | city | price |\n| --- | --- | --- |\n| Sok | Phnom Penh | 12.5 |\n| Dara | Siem Reap | 7 |",
    ),
  ],
  [TYPES, INDENT],
  "The second line must be the separator line, such as | --- | --- |.",
  "បន្ទាត់ទីពីរត្រូវតែជាបន្ទាត់បំបែក ដូចជា | --- | --- |។",
  { kw: ["table", "md"], ext: "md" },
);
conv(
  "json-to-toml",
  "JSON to TOML",
  "JSON ទៅ TOML",
  "Convert JSON to TOML configuration text.",
  "បម្លែង JSON ទៅអត្ថបទកំណត់រចនាសម្ព័ន្ធ TOML។",
  [JSON_IN("JSON object", '{\n  "title": "My app",\n  "server": { "host": "localhost", "port": 8080 },\n  "tags": ["a", "b"]\n}')],
  [],
  "TOML has no null. If your JSON has null values you are told, and nothing is dropped silently.",
  "TOML គ្មាន null ទេ។ បើ JSON មាន null អ្នកនឹងត្រូវបានជូនដំណឹង ហើយគ្មានអ្វីត្រូវបានលុបដោយស្ងាត់ៗទេ។",
  { out: "toml", kw: ["config", "cargo"] },
);
conv(
  "toml-to-json",
  "TOML to JSON",
  "TOML ទៅ JSON",
  "Convert TOML configuration text to JSON.",
  "បម្លែងអត្ថបទ TOML ទៅ JSON។",
  [
    area(
      "input",
      "TOML",
      true,
      'title = "My app"\n[server]\nport = 8080',
      'title = "My app"\n\n[server]\nhost = "localhost"\nport = 8080\n\n[[plugins]]\nname = "a"\n',
    ),
  ],
  [INDENT],
  "Dates in TOML are written as ISO text in JSON.",
  "កាលបរិច្ឆេទក្នុង TOML ត្រូវសរសេរជាអត្ថបទ ISO ក្នុង JSON។",
  { kw: ["config", "cargo"], ext: "toml" },
);
conv(
  "json-to-bson",
  "JSON to BSON",
  "JSON ទៅ BSON",
  "Encode a JSON object as a real binary BSON file, as MongoDB stores it.",
  "អ៊ិនកូដ object JSON ជាឯកសារ BSON ប្រព័ន្ធគោលពីរពិតប្រាកដ ដូច MongoDB រក្សាទុក។",
  [JSON_IN("JSON object", '{ "name": "Sok", "age": 30, "tags": ["a", "b"] }')],
  [],
  "BSON stores documents, so the top level must be an object. Whole numbers become int32 or int64 and others double.",
  "BSON រក្សាទុកឯកសារ ដូច្នេះកម្រិតកំពូលត្រូវតែជា object។ លេខគត់ក្លាយជា int32 ឬ int64 ហើយផ្សេងទៀតជា double។",
  { out: "bson", kw: ["mongodb", "binary"] },
);
conv(
  "bson-to-json",
  "BSON to JSON",
  "BSON ទៅ JSON",
  "Read a BSON file, or BSON given as Base64 or hex, and show it as JSON.",
  "អានឯកសារ BSON ឬ BSON ជា Base64 ឬ hex ហើយបង្ហាញជា JSON។",
  [area("input", "BSON as Base64 or hex (or add a file)", false, "EwAAAAJuYW1lAAQAAABTb2sAAA==", "EwAAAAJuYW1lAAQAAABTb2sAAA==")],
  [INDENT],
  'ObjectId and dates are shown as {"$oid": ...} and {"$date": ...}.',
  'ObjectId និងកាលបរិច្ឆេទត្រូវបង្ហាញជា {"$oid": ...} និង {"$date": ...}។',
  { ...FILE_TEXT([".bson"], "BSON file (optional)"), kw: ["mongodb", "binary"], ext: "bson" },
);
conv(
  "json-to-jsonl",
  "JSON to JSONL",
  "JSON ទៅ JSONL",
  "Turn a JSON list into JSON Lines: one JSON value on each line.",
  "បម្លែងបញ្ជី JSON ទៅជា JSON Lines៖ តម្លៃ JSON មួយក្នុងមួយបន្ទាត់។",
  [JSON_IN("JSON list", LIST)],
  [],
  "JSONL is used for logs and big data files because each line can be read on its own.",
  "JSONL ប្រើសម្រាប់ log និងឯកសារទិន្នន័យធំ ពីព្រោះអាចអានបន្ទាត់នីមួយៗដាច់ដោយឡែក។",
  { out: "jsonl", kw: ["ndjson", "lines"] },
);
conv(
  "jsonl-to-json",
  "JSONL to JSON",
  "JSONL ទៅ JSON",
  "Turn JSON Lines into one JSON list. A broken line is reported with its line number.",
  "បម្លែង JSON Lines ទៅជាបញ្ជី JSON មួយ។ បន្ទាត់ខូចត្រូវបានរាយការណ៍ជាមួយលេខបន្ទាត់។",
  [area("input", "JSON Lines", false, '{"a":1}\n{"a":2}', '{"id":1,"name":"Sok"}\n{"id":2,"name":"Dara"}\n{"id":3,"name":"Sophea"}')],
  [bool("skipBad", "Skip broken lines", false, "រំលងបន្ទាត់ខូច"), INDENT],
  "Empty lines are ignored.",
  "បន្ទាត់ទទេត្រូវបានរំលង។",
  { ...FILE_TEXT([".jsonl", ".ndjson", ".txt"], "JSON Lines file (optional)"), kw: ["ndjson", "lines"], ext: "jsonl" },
);
conv(
  "json-to-base64",
  "JSON to Base64",
  "JSON ទៅ Base64",
  "Encode JSON as Base64 text. Unicode and Khmer are handled correctly.",
  "អ៊ិនកូដ JSON ជាអត្ថបទ Base64។ Unicode និងខ្មែរត្រូវបានដោះស្រាយត្រឹមត្រូវ។",
  [JSON_IN()],
  [
    bool("minify", "Remove spaces first", true, "លុបចន្លោះជាមុន"),
    bool("urlSafe", "URL-safe Base64", false, "Base64 សុវត្ថិភាព URL"),
    bool("dataUri", "Add data:application/json;base64,", false, "បន្ថែម data:application/json;base64,"),
  ],
  "Base64 is an encoding, not encryption: anyone can decode it.",
  "Base64 គឺជាការអ៊ិនកូដ មិនមែនការអ៊ិនគ្រីបទេ អ្នកណាក៏អាចឌិកូដបាន។",
  { kw: ["encode", "btoa"] },
);
conv(
  "base64-to-json",
  "Base64 to JSON",
  "Base64 ទៅ JSON",
  "Decode Base64 text back to formatted JSON.",
  "ឌិកូដអត្ថបទ Base64 ត្រឡប់ជា JSON ដែលបានរៀបចំ។",
  [area("input", "Base64", true, "eyJhIjoxfQ==", "eyJuYW1lIjoiU29rIiwibmFtZUtoIjoi4Z6F4Z624Z6TIn0=")],
  [INDENT],
  "Standard and URL-safe Base64 are both accepted, with or without a data: prefix.",
  "ទទួលយកទាំង Base64 ស្តង់ដារ និង URL-safe មានឬគ្មាន data: នៅខាងមុខ។",
  { kw: ["decode", "atob"], ext: "txt" },
);
conv(
  "json-to-url-parameters",
  "JSON to URL Parameters",
  "JSON ទៅប៉ារ៉ាម៉ែត្រ URL",
  "Turn a JSON object into a query string such as a=1&b[c]=2.",
  "បម្លែង object JSON ទៅជា query string ដូចជា a=1&b[c]=2។",
  [JSON_IN("JSON object", '{ "q": "phnom penh", "page": 2, "filter": { "type": "cafe", "open": true }, "tags": ["a", "b"] }')],
  [
    sel(
      "style",
      "Nested values",
      "brackets",
      [
        ["brackets", "filter[type]=cafe"],
        ["dots", "filter.type=cafe"],
        ["repeat", "tags=a&tags=b"],
      ],
      "តម្លៃជ្រៅ",
    ),
    bool("question", "Add ? at the start", false, "បន្ថែម ? នៅខាងមុខ"),
  ],
  "Every name and value is percent-encoded, including Khmer text.",
  "គ្រប់ឈ្មោះ និងតម្លៃត្រូវបាន percent-encode រួមទាំងអក្សរខ្មែរ។",
  { kw: ["query string", "querystring"] },
);
conv(
  "url-parameters-to-json",
  "URL Parameters to JSON",
  "ប៉ារ៉ាម៉ែត្រ URL ទៅ JSON",
  "Turn a query string or a link into JSON.",
  "បម្លែង query string ឬតំណទៅជា JSON។",
  [
    area(
      "input",
      "Query string or link",
      true,
      "https://example.com/?a=1&b[c]=2",
      "https://example.com/search?q=phnom+penh&page=2&filter[type]=cafe&tags[]=a&tags[]=b",
    ),
  ],
  [TYPES, INDENT],
  "The link is only read as text. It is never opened.",
  "តំណត្រូវបានអានជាអត្ថបទប៉ុណ្ណោះ មិនដែលបើកទេ។",
  { kw: ["query string"], ext: "txt" },
);
conv(
  "json-to-properties",
  "JSON to Properties",
  "JSON ទៅ Properties",
  "Turn JSON into a Java .properties file with dotted keys.",
  "បម្លែង JSON ទៅជាឯកសារ .properties របស់ Java ជាមួយ key មានចំណុច។",
  [JSON_IN()],
  [],
  "Properties files hold only text: null becomes an empty value and numbers lose their type.",
  "ឯកសារ properties មានតែអត្ថបទ៖ null ក្លាយជាតម្លៃទទេ ហើយលេខបាត់ប្រភេទ។",
  { out: "properties", kw: ["java", "spring"] },
);
conv(
  "properties-to-json",
  "Properties to JSON",
  "Properties ទៅ JSON",
  "Turn a Java .properties file into nested JSON.",
  "បម្លែងឯកសារ .properties របស់ Java ទៅជា JSON ជ្រៅ។",
  [
    area(
      "input",
      ".properties",
      true,
      "server.port=8080\napp.name=Demo",
      "# Spring settings\nserver.port=8080\napp.name=Demo\napp.tags[0]=a\napp.tags[1]=b",
    ),
  ],
  [TYPES, INDENT],
  "Escapes such as \\n and \\uXXXX are decoded.",
  "escape ដូចជា \\n និង \\uXXXX ត្រូវបានឌិកូដ។",
  { kw: ["java", "spring"], ext: "properties" },
);
conv(
  "json-to-env",
  "JSON to ENV",
  "JSON ទៅ ENV",
  "Turn JSON into .env variables such as DB_HOST=localhost.",
  "បម្លែង JSON ទៅជាអថេរ .env ដូចជា DB_HOST=localhost។",
  [JSON_IN('{ "db": { "host": "localhost", "port": 5432 }, "debug": true }')],
  [txt("separator", "Joiner for nested names", "_", "_", "តួភ្ជាប់ឈ្មោះជ្រៅ"), bool("export", "Add export", false, "បន្ថែម export")],
  "Environment variables are text, so numbers and booleans lose their type. Do not paste real secrets into any website.",
  "អថេរបរិស្ថានជាអត្ថបទ ដូច្នេះលេខ និងប៊ូលីនបាត់ប្រភេទ។ កុំបិទភ្ជាប់លេខសម្ងាត់ពិតនៅគេហទំព័រណាមួយ។",
  { out: "env", kw: ["dotenv", "environment"] },
);
conv(
  "env-to-json",
  "ENV to JSON",
  "ENV ទៅ JSON",
  "Turn a .env file into JSON.",
  "បម្លែងឯកសារ .env ទៅជា JSON។",
  [
    area(
      "input",
      ".env",
      true,
      "DB_HOST=localhost\nDB_PORT=5432",
      '# Example settings\nDB_HOST=localhost\nDB_PORT=5432\nDEBUG=true\nGREETING="Hello World"',
    ),
  ],
  [
    txt("separator", "Split names on (empty = keep flat)", "", "__", "បំបែកឈ្មោះដោយ (ទទេ = មិនបំបែក)"),
    bool("lowercase", "Lower-case the names", false, "ប្តូរឈ្មោះជាអក្សរតូច"),
    TYPES,
    INDENT,
  ],
  "Quotes, export and comments are understood. The file is only read as text.",
  "យល់ពី quote export និងមតិយោបល់។ ឯកសារត្រូវបានអានជាអត្ថបទតែប៉ុណ្ណោះ។",
  { kw: ["dotenv", "environment"], ext: "env" },
);
conv(
  "json-to-sql",
  "JSON to SQL",
  "JSON ទៅ SQL",
  "Turn a JSON list into CREATE TABLE, INSERT or UPDATE statements for four databases.",
  "បម្លែងបញ្ជី JSON ទៅជា CREATE TABLE INSERT ឬ UPDATE សម្រាប់មូលដ្ឋានទិន្នន័យបួនប្រភេទ។",
  [JSON_IN("JSON list", LIST)],
  [
    sel(
      "statement",
      "Statement",
      "insert",
      [
        ["create", "CREATE TABLE"],
        ["insert", "INSERT"],
        ["update", "UPDATE (needs key columns)"],
      ],
      "ប្រយោគ",
    ),
    DIALECT,
    TABLE,
    txt("keys", "Key columns for UPDATE", "id", "id", "ជួរឈរគន្លឹះសម្រាប់ UPDATE"),
    txt("primaryKey", "Primary key for CREATE TABLE", "", "id", "Primary key"),
  ],
  "The SQL is only text and is never run. UPDATE is not made without key columns.",
  "SQL គឺជាអត្ថបទប៉ុណ្ណោះ មិនដែលដំណើរការទេ។ UPDATE មិនត្រូវបានបង្កើតដោយគ្មានជួរឈរគន្លឹះទេ។",
  { out: "sql", kw: ["insert", "create table"], rel: ["json-to-sql-create-table", "json-to-sql-insert", "json-to-sql-update"] },
);
conv(
  "sql-results-to-json",
  "SQL Results to JSON",
  "លទ្ធផល SQL ទៅ JSON",
  "Paste query results from psql, MySQL or a tab-separated export and get JSON. No database connection is used.",
  "បិទភ្ជាប់លទ្ធផលសំណួរពី psql MySQL ឬ tab-separated ហើយទទួលបាន JSON។ មិនភ្ជាប់មូលដ្ឋានទិន្នន័យទេ។",
  [
    area(
      "input",
      "Query results",
      true,
      " id | name\n----+------\n  1 | Sok\n  2 | Dara\n(2 rows)",
      " id | name   | city\n----+--------+------------\n  1 | Sok    | Phnom Penh\n  2 | Dara   | Siem Reap\n(2 rows)",
    ),
  ],
  [INDENT],
  "Text results do not say whether a column is a number or text, so values that look like numbers or true/false are converted.",
  "លទ្ធផលអត្ថបទមិនប្រាប់ថាជួរឈរជាលេខ ឬអត្ថបទទេ ដូច្នេះតម្លៃដែលមើលទៅដូចលេខ ឬ true/false ត្រូវបានបម្លែង។",
  { kw: ["psql", "mysql", "query"], ext: "sql" },
);
conv(
  "json-to-pdf",
  "JSON to PDF",
  "JSON ទៅ PDF",
  "Make a PDF document from your formatted JSON.",
  "បង្កើតឯកសារ PDF ពី JSON ដែលបានរៀបចំរបស់អ្នក។",
  [JSON_IN()],
  [num("fontSize", "Font size", 9, "9")],
  "The PDF font covers Latin letters. Text in other scripts such as Khmer will not show correctly in the PDF.",
  "ពុម្ពអក្សរ PDF គ្របដណ្តប់អក្សរឡាតាំង។ អក្សរផ្សេងទៀតដូចជាខ្មែរនឹងមិនបង្ហាញត្រឹមត្រូវក្នុង PDF ទេ។",
  { out: "pdf", kw: ["print"] },
);
conv(
  "json-to-text",
  "JSON to Text",
  "JSON ទៅអត្ថបទ",
  "Turn JSON into a plain, readable outline of keys and values.",
  "បម្លែង JSON ទៅជាអត្ថបទធម្មតាដែលងាយអាន នៃ key និងតម្លៃ។",
  [JSON_IN()],
  [],
  "Good for reading or pasting into an email. It is not meant to be converted back.",
  "ល្អសម្រាប់អាន ឬបិទភ្ជាប់ក្នុងអ៊ីមែល។ មិនមែនសម្រាប់បម្លែងត្រឡប់មកវិញទេ។",
  { out: "txt", kw: ["plain text", "outline"] },
);
conv(
  "text-to-json",
  "Text to JSON",
  "អត្ថបទទៅ JSON",
  "Turn lines of text into a JSON list, or key: value lines into a JSON object.",
  "បម្លែងបន្ទាត់អត្ថបទទៅជាបញ្ជី JSON ឬបន្ទាត់ key: value ទៅជា object JSON។",
  [area("input", "Text", true, "first line\nsecond line", "name: Sok\ncity: Phnom Penh\nage: 30")],
  [
    sel(
      "mode",
      "Read the text as",
      "pairs",
      [
        ["lines", "One item per line (list)"],
        ["pairs", "key: value lines (object)"],
        ["string", "One text value"],
      ],
      "អានអត្ថបទជា",
    ),
    TYPES,
    bool("trim", "Trim spaces around lines", true, "កាត់ចន្លោះជុំវិញបន្ទាត់"),
    bool("keepEmpty", "Keep empty lines", false, "រក្សាបន្ទាត់ទទេ"),
    INDENT,
  ],
  "Choose how the text should be read; the tool does not guess.",
  "ជ្រើសរបៀបអានអត្ថបទ ឧបករណ៍មិនទាយទេ។",
  { kw: ["lines", "list"], ext: "txt" },
);
conv(
  "json-to-tsv",
  "JSON to TSV",
  "JSON ទៅ TSV",
  "Turn a JSON list into tab-separated values for spreadsheets.",
  "បម្លែងបញ្ជី JSON ទៅជាតម្លៃបំបែកដោយ tab សម្រាប់ spreadsheet។",
  [JSON_IN("JSON list", LIST)],
  [
    bool("header", "Add a header row", true, "បន្ថែមជួរក្បាល"),
    bool("safe", "Protect against spreadsheet formulas", true, "ការពារពីរូបមន្ត spreadsheet"),
  ],
  "Cells that start with = + - or @ get a leading apostrophe so a spreadsheet will not run them.",
  "ក្រឡាដែលចាប់ផ្តើមដោយ = + - ឬ @ ទទួលបានសញ្ញា ' នៅខាងមុខ ដើម្បីកុំឱ្យ spreadsheet ដំណើរការ។",
  { out: "tsv", kw: ["tab", "spreadsheet"] },
);
conv(
  "tsv-to-json",
  "TSV to JSON",
  "TSV ទៅ JSON",
  "Turn tab-separated values into a JSON list.",
  "បម្លែងតម្លៃបំបែកដោយ tab ទៅជាបញ្ជី JSON។",
  [area("input", "TSV", false, "name\tcity\nSok\tPhnom Penh", "name\tcity\tprice\nSok\tPhnom Penh\t12.5\nDara\tSiem Reap\t7")],
  [
    bool("header", "The first row has the column names", true, "ជួរទីមួយជាឈ្មោះជួរឈរ"),
    TYPES,
    bool("nested", "Columns like a.b become nested", false, "ជួរឈរដូច a.b ក្លាយជាជ្រៅ"),
    INDENT,
  ],
  "Quoted values with tabs and line breaks are read correctly.",
  "តម្លៃក្នុង quote ដែលមាន tab និងបន្ទាត់ថ្មី ត្រូវបានអានត្រឹមត្រូវ។",
  { ...FILE_TEXT([".tsv", ".txt"], "TSV file (optional)"), kw: ["tab", "spreadsheet"], ext: "tsv" },
);
conv(
  "json-to-json5",
  "JSON to JSON5",
  "JSON ទៅ JSON5",
  "Write JSON as JSON5 with unquoted keys and single quotes.",
  "សរសេរ JSON ជា JSON5 ដែល key គ្មាន quote និងប្រើ quote តែមួយ។",
  [JSON_IN()],
  [INDENT],
  "JSON5 is friendlier to write by hand, but not every program reads it.",
  "JSON5 ងាយសរសេរដោយដៃ ប៉ុន្តែមិនមែនគ្រប់កម្មវិធីអានវាបានទេ។",
  { out: "json5", kw: ["config"] },
);
conv(
  "json5-to-json",
  "JSON5 to JSON",
  "JSON5 ទៅ JSON",
  "Turn JSON5 (comments, trailing commas, single quotes) into strict JSON.",
  "បម្លែង JSON5 (មតិយោបល់ ក្បៀសចុងក្រោយ quote តែមួយ) ទៅជា JSON តឹងរ៉ឹង។",
  [
    area(
      "input",
      "JSON5",
      true,
      "{ a: 1, // comment\n b: 'x', }",
      "{\n  // a comment\n  name: 'Sok',\n  tags: ['a', 'b',],\n  hex: 0xFF,\n}",
    ),
  ],
  [INDENT],
  "Comments disappear, because JSON has no comments.",
  "មតិយោបល់បាត់ ព្រោះ JSON គ្មានមតិយោបល់ទេ។",
  { kw: ["config"], ext: "json5" },
);
conv(
  "json-to-messagepack",
  "JSON to MessagePack",
  "JSON ទៅ MessagePack",
  "Encode JSON as real binary MessagePack and download the .msgpack file.",
  "អ៊ិនកូដ JSON ជា MessagePack ប្រព័ន្ធគោលពីរពិតប្រាកដ ហើយទាញយកឯកសារ .msgpack។",
  [JSON_IN()],
  [],
  "MessagePack is a compact binary format, usually smaller than the JSON text.",
  "MessagePack ជាទ្រង់ទ្រាយគោលពីរតូច ជាធម្មតាតូចជាងអត្ថបទ JSON។",
  { out: "msgpack", kw: ["binary", "msgpack"] },
);
conv(
  "messagepack-to-json",
  "MessagePack to JSON",
  "MessagePack ទៅ JSON",
  "Read MessagePack from a file, Base64 or hex and show it as JSON.",
  "អាន MessagePack ពីឯកសារ Base64 ឬ hex ហើយបង្ហាញជា JSON។",
  [area("input", "MessagePack as Base64 or hex (or add a file)", false, "gqRuYW1lo1Nva6NhZ2Ue", "gqRuYW1lo1Nva6NhZ2Ue")],
  [INDENT],
  "Extension types are not read and give a clear error.",
  "ប្រភេទផ្នែកបន្ថែមមិនត្រូវបានអានទេ ហើយផ្តល់កំហុសច្បាស់លាស់។",
  { ...FILE_TEXT([".msgpack", ".mp", ".bin"], "MessagePack file (optional)"), kw: ["binary", "msgpack"], ext: "msgpack" },
);

// ============ Group C: formatting and editing ============
const edit = (slug, name, kh, d, dk, opts, n, nk, extra = {}) => add({ slug, g: "edit", name, kh, d, dk, opts, n, nk, kw: [], ...extra });
edit(
  "json-beautifier",
  "JSON Beautifier",
  "ឧបករណ៍ធ្វើឱ្យ JSON ស្អាត",
  "Make messy JSON easy to read with clean indentation. Reports the exact line and column of any mistake.",
  "ធ្វើឱ្យ JSON រញ៉េរញ៉ៃងាយអាន ជាមួយការចូលបន្ទាត់ស្អាត។ រាយការណ៍បន្ទាត់ និងជួរឈរពិតប្រាកដនៃកំហុស។",
  [INDENT, SORT],
  "Repeated keys and numbers that are too large for JavaScript are reported as warnings.",
  "key ដដែលៗ និងលេខធំពេកសម្រាប់ JavaScript ត្រូវបានរាយការណ៍ជាការព្រមាន។",
  { rel: ["json-formatter", "json-minifier", "json-validator"], kw: ["pretty print", "format"] },
);
edit(
  "json-editor",
  "JSON Editor",
  "កម្មវិធីកែសម្រួល JSON",
  "Edit JSON, then format or minify it in one place, with clear errors.",
  "កែសម្រួល JSON បន្ទាប់មករៀបចំ ឬបង្រួមនៅកន្លែងតែមួយ ជាមួយកំហុសច្បាស់លាស់។",
  [
    sel(
      "mode",
      "Action",
      "pretty",
      [
        ["pretty", "Format"],
        ["minify", "Minify"],
      ],
      "សកម្មភាព",
    ),
    INDENT,
    SORT,
  ],
  "Edit in the box on the left; the result appears on the right when you press the button.",
  "កែសម្រួលក្នុងប្រអប់ខាងឆ្វេង លទ្ធផលលេចឡើងខាងស្តាំពេលចុចប៊ូតុង។",
  { kw: ["edit", "format", "minify"] },
);
edit(
  "json-validator",
  "JSON Validator",
  "ឧបករណ៍ផ្ទៀងផ្ទាត់ JSON",
  "Check if your JSON is valid and see the exact line and column of the first error.",
  "ពិនិត្យថា JSON ត្រឹមត្រូវឬអត់ ហើយមើលបន្ទាត់ និងជួរឈរពិតប្រាកដនៃកំហុសដំបូង។",
  [],
  "Strict JSON only: comments, single quotes and trailing commas are errors. Use JSON Repair to fix them.",
  "JSON តឹងរ៉ឹងប៉ុណ្ណោះ៖ មតិយោបល់ quote តែមួយ និងក្បៀសចុងក្រោយជាកំហុស។ ប្រើ JSON Repair ដើម្បីជួសជុល។",
  { rel: ["json-repair", "json-schema-validator"], kw: ["lint", "check", "syntax"] },
);
edit(
  "json-viewer",
  "JSON Viewer",
  "កម្មវិធីមើល JSON",
  "View JSON as a tree with types, sizes and values.",
  "មើល JSON ជាមែកធាង ជាមួយប្រភេទ ទំហំ និងតម្លៃ។",
  [num("depth", "Open levels", 6, "6")],
  "Deep levels are folded so large documents stay readable.",
  "កម្រិតជ្រៅត្រូវបានបត់ ដើម្បីឱ្យឯកសារធំនៅតែអានបាន។",
  { kw: ["tree", "explore"] },
);
edit(
  "json-tree-viewer",
  "JSON Tree Viewer",
  "កម្មវិធីមើលមែកធាង JSON",
  "Show JSON as an indented tree with the type of every value.",
  "បង្ហាញ JSON ជាមែកធាងចូលបន្ទាត់ ជាមួយប្រភេទនៃគ្រប់តម្លៃ។",
  [num("depth", "Open levels", 6, "6")],
  "The tree is cut after 5000 lines to keep the page fast.",
  "មែកធាងត្រូវបានកាត់បន្ទាប់ពី 5000 បន្ទាត់ ដើម្បីឱ្យទំព័រលឿន។",
  { kw: ["tree", "explore"] },
);
edit(
  "json-table-viewer",
  "JSON Table Viewer",
  "កម្មវិធីមើលតារាង JSON",
  "See a JSON list as a table you can search, sort and page through.",
  "មើលបញ្ជី JSON ជាតារាងដែលអាចស្វែងរក តម្រៀប និងបង្វិលទំព័រ។",
  [
    txt("search", "Search", "", "Phnom"),
    txt("sortBy", "Sort by column", "", "price"),
    ORDER,
    num("pageSize", "Rows per page", 20, "20"),
    num("page", "Page", 1, "1"),
  ],
  "Nested objects become columns such as address.city.",
  "object ជ្រៅក្លាយជាជួរឈរដូច address.city។",
  { in: [JSON_IN("JSON list", LIST)], kw: ["grid", "rows"] },
);
edit(
  "json-graph-viewer",
  "JSON Graph Viewer",
  "កម្មវិធីមើលក្រាហ្វ JSON",
  "Draw JSON as a graph of connected boxes and download it as an SVG picture.",
  "គូរ JSON ជាក្រាហ្វនៃប្រអប់ភ្ជាប់គ្នា ហើយទាញយកជារូប SVG។",
  [num("maxNodes", "Largest number of boxes", 300, "300")],
  "Only the first boxes are drawn so the picture stays readable and the page stays fast.",
  "គូរតែប្រអប់ដំបូងៗ ដើម្បីឱ្យរូបអានបាន និងទំព័រលឿន។",
  { out: "svg", kw: ["diagram", "visualize"] },
);
edit(
  "json-compare",
  "JSON Compare",
  "ប្រៀបធៀប JSON",
  "Compare two JSON documents and see what was added, removed or changed. Key order is ignored.",
  "ប្រៀបធៀបឯកសារ JSON ពីរ ហើយមើលអ្វីដែលបានបន្ថែម លុប ឬផ្លាស់ប្តូរ។ មិនគិតលំដាប់ key ទេ។",
  [
    sel(
      "arrays",
      "Compare lists",
      "index",
      [
        ["index", "By position"],
        ["unordered", "Ignore the order"],
        ["key", "Match items by a field"],
      ],
      "ប្រៀបធៀបបញ្ជី",
    ),
    txt("arrayKey", "Field to match items (id)", "id", "id", "វាលសម្រាប់ផ្គូផ្គងធាតុ"),
  ],
  "Compare tells you the counts and each path. Use JSON Diff for the plain list of changes.",
  "Compare ប្រាប់ចំនួន និងគ្រប់ផ្លូវ។ ប្រើ JSON Diff សម្រាប់បញ្ជីបម្លែងសុទ្ធ។",
  {
    in: [JSON_IN("Original JSON", SAMPLE), IN2("Modified JSON", SAMPLE2)],
    rel: ["json-diff", "json-patch-generator"],
    kw: ["difference", "diff"],
  },
);
edit(
  "json-diff",
  "JSON Diff",
  "ភាពខុសគ្នា JSON",
  "List the differences between two JSON documents, line by line.",
  "រាយភាពខុសគ្នារវាងឯកសារ JSON ពីរ បន្ទាត់ម្តងមួយៗ។",
  [
    sel(
      "arrays",
      "Compare lists",
      "index",
      [
        ["index", "By position"],
        ["unordered", "Ignore the order"],
        ["key", "Match items by a field"],
      ],
      "ប្រៀបធៀបបញ្ជី",
    ),
    txt("arrayKey", "Field to match items (id)", "id", "id", "វាលសម្រាប់ផ្គូផ្គងធាតុ"),
  ],
  "+ means added, - removed and ~ changed.",
  "+ មានន័យថាបានបន្ថែម - លុប និង ~ ផ្លាស់ប្តូរ។",
  { in: [JSON_IN("Original JSON", SAMPLE), IN2("Modified JSON", SAMPLE2)], rel: ["json-compare"], kw: ["difference", "changes"] },
);
edit(
  "json-repair",
  "JSON Repair",
  "ជួសជុល JSON",
  "Fix broken JSON: missing quotes or commas, single quotes, comments, trailing commas and unclosed brackets.",
  "ជួសជុល JSON ខូច៖ ខ្វះ quote ឬក្បៀស quote តែមួយ មតិយោបល់ ក្បៀសចុងក្រោយ និងវង់ក្រចកមិនបិទ។",
  [INDENT],
  "Always check the result: the tool repairs the form, it cannot know what you meant.",
  "ពិនិត្យលទ្ធផលជានិច្ច៖ ឧបករណ៍ជួសជុលទម្រង់ វាមិនដឹងថាអ្នកចង់បានអ្វីទេ។",
  {
    in: [
      area(
        "input",
        "Broken JSON",
        true,
        "{name: 'Sok', age: 30,}",
        "{\n  name: 'Sok',   // a comment\n  tags: ['a', 'b',],\n  active: True\n",
      ),
    ],
    rel: ["json-validator"],
    kw: ["fix", "broken"],
  },
);
edit(
  "json-escape",
  "JSON Escape",
  "Escape JSON",
  "Escape text so it can sit safely inside a JSON string: quotes, backslashes and line breaks.",
  "Escape អត្ថបទដើម្បីដាក់ក្នុងខ្សែ JSON សុវត្ថិភាព៖ quote backslash និងបន្ទាត់ថ្មី។",
  [bool("quotes", "Keep the surrounding quotes", false, "រក្សា quote ជុំវិញ")],
  "Unicode text such as Khmer is kept as it is.",
  "អត្ថបទ Unicode ដូចជាខ្មែរ ត្រូវបានរក្សាដូចដើម។",
  { in: [area("input", "Text", true, 'He said "hi"\nNew line', 'He said "hello"\nC:\\folder\\file.txt')], kw: ["backslash", "quotes"] },
);
edit(
  "json-unescape",
  "JSON Unescape",
  "Unescape JSON",
  'Turn an escaped JSON string (\\n, \\", \\uXXXX) back into normal text.',
  'បម្លែងខ្សែ JSON ដែលបាន escape (\\n \\" \\uXXXX) ត្រឡប់ជាអត្ថបទធម្មតា។',
  [],
  "A broken escape such as a lone backslash is reported.",
  "escape ខូចដូចជា backslash តែមួយ ត្រូវបានរាយការណ៍។",
  {
    in: [area("input", "Escaped text", true, 'He said \\"hi\\"\\nNew line', 'He said \\"hello\\"\\nC:\\\\folder\\\\file.txt')],
    kw: ["backslash", "decode"],
  },
);
edit(
  "json-stringify",
  "JSON Stringify",
  "JSON Stringify",
  "Turn JSON into a single line of text, or into a quoted JavaScript string.",
  "បម្លែង JSON ទៅជាអត្ថបទមួយបន្ទាត់ ឬខ្សែ JavaScript ក្នុង quote។",
  [
    sel(
      "mode",
      "Result",
      "string",
      [
        ["string", "One line of JSON"],
        ["literal", "Quoted string (escaped again)"],
      ],
      "លទ្ធផល",
    ),
    SORT,
  ],
  "Use the quoted string when you must put JSON inside another JSON value.",
  "ប្រើខ្សែក្នុង quote ពេលត្រូវដាក់ JSON ក្នុងតម្លៃ JSON ផ្សេង។",
  { kw: ["serialize", "one line"] },
);
edit(
  "json-parse",
  "JSON Parse",
  "JSON Parse",
  "Parse a JSON string, even one that was stringified twice, and show it formatted.",
  "Parse ខ្សែ JSON សូម្បីតែមួយដែលត្រូវបាន stringify ពីរដង ហើយបង្ហាញជាទម្រង់រៀបចំ។",
  [INDENT],
  'A value like "{\\"a\\":1}" (JSON inside a string) is opened for you.',
  'តម្លៃដូច "{\\"a\\":1}" (JSON ក្នុងខ្សែ) ត្រូវបានបើកឱ្យអ្នក។',
  { in: [area("input", "JSON text", true, '"{\\"a\\":1}"', '"{\\"name\\":\\"Sok\\",\\"tags\\":[\\"a\\",\\"b\\"]}"')], kw: ["deserialize"] },
);
edit(
  "json-sort-keys",
  "JSON Sort Keys",
  "តម្រៀប key JSON",
  "Sort the keys of JSON objects alphabetically, at every level or only the top.",
  "តម្រៀប key នៃ object JSON តាមអក្ខរក្រម គ្រប់កម្រិត ឬតែកម្រិតកំពូល។",
  [ORDER, bool("deep", "Sort nested objects too", true, "តម្រៀប object ជ្រៅដែរ"), INDENT],
  "Lists keep their order, because the order of items usually matters.",
  "បញ្ជីរក្សាលំដាប់ ព្រោះលំដាប់ធាតុជាធម្មតាមានសារៈសំខាន់។",
  { kw: ["order", "alphabetical"] },
);
edit(
  "json-sort-array",
  "JSON Sort Array",
  "តម្រៀប array JSON",
  "Sort a JSON list by value or by a field such as price or user.name.",
  "តម្រៀបបញ្ជី JSON តាមតម្លៃ ឬតាមវាលដូចជា price ឬ user.name។",
  [ARR_BY, ORDER, INDENT],
  "Numbers are sorted as numbers and text as text.",
  "លេខត្រូវបានតម្រៀបជាលេខ និងអត្ថបទជាអត្ថបទ។",
  { in: [JSON_IN("JSON list", LIST)], kw: ["order", "sort by"] },
);
edit(
  "json-remove-duplicates",
  "JSON Remove Duplicates",
  "លុប JSON ស្ទួន",
  "Remove repeated items from a JSON list, by whole value or by one field.",
  "លុបធាតុដដែលៗចេញពីបញ្ជី JSON តាមតម្លៃទាំងមូល ឬតាមវាលមួយ។",
  [txt("by", "Compare only this field (empty = whole item)", "", "id", "ប្រៀបធៀបតែវាលនេះ (ទទេ = ធាតុទាំងមូល)"), INDENT],
  "The first copy of each item is kept.",
  "ច្បាប់ចម្លងទីមួយនៃធាតុនីមួយៗត្រូវបានរក្សា។",
  { in: [JSON_IN("JSON list", '[1, 2, 2, 3, 3, 3, {"a":1}, {"a":1}]')], kw: ["unique", "dedupe"] },
);
edit(
  "json-remove-null-values",
  "JSON Remove Null Values",
  "លុបតម្លៃ null ក្នុង JSON",
  "Remove every key whose value is null, at any depth.",
  "លុបគ្រប់ key ដែលមានតម្លៃ null គ្រប់កម្រិត។",
  [bool("arrays", "Also remove null items in lists", false, "លុប null ក្នុងបញ្ជីដែរ"), INDENT],
  "Null items inside lists stay unless you turn the option on, because removing them moves the positions.",
  "null ក្នុងបញ្ជីនៅដដែល លុះត្រាតែបើកជម្រើស ព្រោះការលុបផ្លាស់ទីទីតាំង។",
  { kw: ["clean", "null"] },
);
edit(
  "json-remove-empty-fields",
  "JSON Remove Empty Fields",
  "លុបវាលទទេក្នុង JSON",
  "Remove keys that are null, an empty string, an empty list or an empty object.",
  "លុប key ដែលជា null ខ្សែទទេ បញ្ជីទទេ ឬ object ទទេ។",
  [bool("arrays", "Also remove empty items in lists", false, "លុបធាតុទទេក្នុងបញ្ជីដែរ"), INDENT],
  "A value of 0 or false is not empty and is kept.",
  "តម្លៃ 0 ឬ false មិនទទេទេ ហើយត្រូវបានរក្សា។",
  { in: [JSON_IN('{ "a": "", "b": [], "c": {}, "d": null, "e": 0, "f": false, "g": "x" }')], kw: ["clean", "empty"] },
);
edit(
  "json-merge",
  "JSON Merge",
  "បញ្ចូល JSON",
  "Merge two JSON objects deeply. Choose what happens to lists.",
  "បញ្ចូល object JSON ពីរជ្រៅ។ ជ្រើសអ្វីដែលកើតឡើងចំពោះបញ្ជី។",
  [
    sel(
      "arrays",
      "Lists",
      "replace",
      [
        ["replace", "Second replaces first"],
        ["concat", "Join them"],
        ["union", "Join without repeats"],
      ],
      "បញ្ជី",
    ),
    INDENT,
  ],
  "The second JSON wins when both have the same key. Keys such as __proto__ cannot change how objects behave.",
  "JSON ទីពីរឈ្នះពេលទាំងពីរមាន key ដូចគ្នា។ key ដូច __proto__ មិនអាចផ្លាស់ប្តូរឥរិយាបថ object បានទេ។",
  { in: [JSON_IN("First JSON", SAMPLE), IN2("Second JSON", SAMPLE2)], rel: ["json-merge-patch"], kw: ["combine", "deep merge"] },
);
edit(
  "json-split",
  "JSON Split",
  "បំបែក JSON",
  "Split a JSON list into parts of a chosen size, or an object into one piece per key.",
  "បំបែកបញ្ជី JSON ជាផ្នែកទំហំជាក់លាក់ ឬ object ជាបំណែកមួយក្នុងមួយ key។",
  [
    sel(
      "mode",
      "Split",
      "chunks",
      [
        ["chunks", "A list into parts of N items"],
        ["keys", "An object into one part per key"],
      ],
      "បំបែក",
    ),
    num("size", "Items in each part", 100, "100"),
  ],
  "The parts are shown one after the other, each with a comment line naming it.",
  "ផ្នែកត្រូវបានបង្ហាញបន្តបន្ទាប់ ជាមួយបន្ទាត់មតិយោបល់ដាក់ឈ្មោះ។",
  { in: [JSON_IN("JSON list", LIST)], kw: ["chunk", "divide"] },
);
edit(
  "json-flatten",
  "JSON Flatten",
  "ធ្វើឱ្យ JSON រាបស្មើ",
  "Flatten nested JSON into one level with keys such as address.city.",
  "ធ្វើឱ្យ JSON ជ្រៅរាបស្មើមួយកម្រិត ជាមួយ key ដូចជា address.city។",
  [txt("separator", "Joiner", ".", ".", "តួភ្ជាប់"), bool("arrays", "Flatten lists too (a.0.b)", true, "ធ្វើឱ្យបញ្ជីរាបស្មើដែរ (a.0.b)"), INDENT],
  "Empty objects and lists are kept as values.",
  "object និងបញ្ជីទទេត្រូវបានរក្សាជាតម្លៃ។",
  { rel: ["json-unflatten"], kw: ["dot notation"] },
);
edit(
  "json-unflatten",
  "JSON Unflatten",
  "ធ្វើឱ្យ JSON ជ្រៅវិញ",
  "Turn flat keys such as a.b.c back into nested JSON.",
  "បម្លែង key រាបស្មើដូចជា a.b.c ត្រឡប់ជា JSON ជ្រៅ។",
  [txt("separator", "Joiner", ".", ".", "តួភ្ជាប់"), bool("arrays", "Numbers make lists (a.0)", true, "លេខបង្កើតបញ្ជី (a.0)"), INDENT],
  "Keys such as __proto__ are refused for safety.",
  "key ដូច __proto__ ត្រូវបានបដិសេធដើម្បីសុវត្ថិភាព។",
  { in: [JSON_IN('{ "a.b": 1, "a.c.0": "x", "a.c.1": "y" }')], rel: ["json-flatten"], kw: ["dot notation"] },
);
edit(
  "json-search-replace",
  "JSON Search and Replace",
  "ស្វែងរក និងជំនួសក្នុង JSON",
  "Find and replace text inside the values or keys of a JSON document.",
  "ស្វែងរក និងជំនួសអត្ថបទក្នុងតម្លៃ ឬ key នៃឯកសារ JSON។",
  [
    { ...txt("find", "Find", "", "Phnom"), required: true, example: "Phnom" },
    { ...txt("replace", "Replace with", "", "Kampot"), example: "Kampot" },
    sel(
      "where",
      "Look in",
      "values",
      [
        ["values", "Values"],
        ["keys", "Keys"],
        ["both", "Keys and values"],
      ],
      "រកក្នុង",
    ),
    bool("regex", "The search is a regular expression", false),
    bool("matchCase", "Match case", false),
  ],
  "Numbers, booleans and null are never changed, only text.",
  "លេខ ប៊ូលីន និង null មិនដែលផ្លាស់ប្តូរទេ មានតែអត្ថបទ។",
  { kw: ["replace", "find"] },
);
edit(
  "json-key-renamer",
  "JSON Key Renamer",
  "ប្តូរឈ្មោះ key JSON",
  "Rename keys at every level using lines such as oldName=newName.",
  "ប្តូរឈ្មោះ key គ្រប់កម្រិត ដោយប្រើបន្ទាត់ដូចជា oldName=newName។",
  [area("map", "Names to change (old=new, one per line)", true, "name=fullName", "name=fullName\nemail=mail")],
  "Only exact key names are changed. Values are not touched.",
  "ប្តូរតែឈ្មោះ key ដែលត្រូវគ្នាពិតប្រាកដ។ តម្លៃមិនត្រូវបានប៉ះពាល់ទេ។",
  { kw: ["rename", "keys"] },
);
edit(
  "json-case-converter",
  "JSON Case Converter",
  "បម្លែងទម្រង់អក្សរ key JSON",
  "Change every key to camelCase, snake_case, kebab-case, PascalCase or CONSTANT_CASE.",
  "ប្តូរគ្រប់ key ទៅ camelCase snake_case kebab-case PascalCase ឬ CONSTANT_CASE។",
  [
    sel(
      "style",
      "Key style",
      "camel",
      [
        ["camel", "camelCase"],
        ["snake", "snake_case"],
        ["kebab", "kebab-case"],
        ["pascal", "PascalCase"],
        ["constant", "CONSTANT_CASE"],
      ],
      "ទម្រង់ key",
    ),
    INDENT,
  ],
  "If two keys become the same after the change, you are told.",
  "បើ key ពីរក្លាយជាដូចគ្នាក្រោយបម្លែង អ្នកនឹងត្រូវបានជូនដំណឹង។",
  { in: [JSON_IN('{ "first_name": "Sok", "lastName": "Chea", "home-city": "Phnom Penh" }')], kw: ["camelcase", "snake_case"] },
);
edit(
  "json-size-calculator",
  "JSON Size Calculator",
  "គណនាទំហំ JSON",
  "See how big your JSON is in bytes, minified and pretty-printed.",
  "មើលថា JSON របស់អ្នកធំប៉ុនណាជា byte បង្រួម និងរៀបចំ។",
  [],
  "Sizes are counted in UTF-8 bytes, the way files and networks count them.",
  "ទំហំរាប់ជា byte UTF-8 ដូចឯកសារ និងបណ្តាញរាប់។",
  { kw: ["bytes", "kb"] },
);
edit(
  "json-mask-sensitive-data",
  "JSON Mask Sensitive Data",
  "លាក់ទិន្នន័យរសើបក្នុង JSON",
  "Hide passwords, tokens, API keys, emails, phone numbers and fields you name.",
  "លាក់ពាក្យសម្ងាត់ token API key អ៊ីមែល លេខទូរស័ព្ទ និងវាលដែលអ្នកដាក់ឈ្មោះ។",
  [
    sel(
      "style",
      "Hide with",
      "partial",
      [
        ["partial", "Stars (keep first and last letters)"],
        ["redact", "[REDACTED]"],
        ["null", "null"],
      ],
      "លាក់ដោយ",
    ),
    txt("fields", "More field names (commas)", "", "nationalId, iban", "ឈ្មោះវាលបន្ថែម"),
    bool("patterns", "Also find emails, phone numbers and tokens by their look", true, "រកអ៊ីមែល លេខទូរស័ព្ទ និង token តាមរូបរាងដែរ"),
    INDENT,
  ],
  "Automatic masking may not find every sensitive value. Check the result before you share it.",
  "ការលាក់ដោយស្វ័យប្រវត្តិអាចរកមិនឃើញតម្លៃរសើបទាំងអស់។ ពិនិត្យលទ្ធផលមុនចែករំលែក។",
  {
    in: [
      JSON_IN(
        '{ "user": "sok", "password": "Secret123", "email": "sok@example.com", "apiKey": "sk_live_abcdefgh", "phone": "+855 12 345 678" }',
      ),
    ],
    rel: ["json-redactor", "json-anonymizer"],
    kw: ["privacy", "redact", "pii"],
  },
);
edit(
  "json-random-data-generator",
  "JSON Random Data Generator",
  "បង្កើតទិន្នន័យ JSON ចៃដន្យ",
  "Make random sample data that follows the shape of an example JSON you give.",
  "បង្កើតទិន្នន័យគំរូចៃដន្យដែលធ្វើតាមរូបរាង JSON គំរូដែលអ្នកផ្តល់។",
  [num("count", "How many", 5, "5"), num("seed", "Seed (same seed = same data)", 1, "1"), INDENT],
  "All values are invented. The same seed always makes the same data, which helps in tests.",
  "គ្រប់តម្លៃត្រូវបានបង្កើត។ seed ដូចគ្នាបង្កើតទិន្នន័យដូចគ្នា ជួយក្នុងការសាកល្បង។",
  { rel: ["json-data-generator"], kw: ["fake", "sample", "mock"] },
);
edit(
  "json-filter",
  "JSON Filter",
  "ត្រង JSON",
  "Keep only the keys you list, or remove the keys you list, at every level.",
  "រក្សាតែ key ដែលអ្នករាយ ឬលុប key ដែលអ្នករាយ គ្រប់កម្រិត។",
  [
    sel(
      "mode",
      "Action",
      "keep",
      [
        ["keep", "Keep only these keys"],
        ["remove", "Remove these keys"],
      ],
      "សកម្មភាព",
    ),
    area("keys", "Keys (commas or one per line)", true, "name, email", "name, city"),
    INDENT,
  ],
  "In keep mode, objects that hold none of the keys are dropped.",
  "ក្នុងរបៀបរក្សា object ដែលមិនមាន key ណាមួយត្រូវបានលុប។",
  { in: [JSON_IN("JSON", LIST)], kw: ["pick", "omit", "select fields"] },
);
edit(
  "json-key-extractor",
  "JSON Key Extractor",
  "ទាញយក key JSON",
  "List every key used in a JSON document, as names or as full paths.",
  "រាយគ្រប់ key ដែលប្រើក្នុងឯកសារ JSON ជាឈ្មោះ ឬផ្លូវពេញ។",
  [
    sel(
      "mode",
      "Show",
      "paths",
      [
        ["paths", "Full paths"],
        ["names", "Names only"],
      ],
      "បង្ហាញ",
    ),
    INDENT,
  ],
  "Each key is listed once.",
  "គ្រប់ key ត្រូវបានរាយម្តង។",
  { kw: ["list keys", "field names"] },
);
edit(
  "json-value-extractor",
  "JSON Value Extractor",
  "ទាញយកតម្លៃ JSON",
  "Collect all values, or all values of one key name, from anywhere in the JSON.",
  "ប្រមូលតម្លៃទាំងអស់ ឬតម្លៃទាំងអស់នៃឈ្មោះ key មួយ ពីគ្រប់ទីកន្លែងក្នុង JSON។",
  [txt("key", "Key name (empty = all values)", "", "email", "ឈ្មោះ key (ទទេ = តម្លៃទាំងអស់)"), INDENT],
  "For exact paths, use the JSONPath Tester.",
  "សម្រាប់ផ្លូវច្បាស់លាស់ ប្រើ JSONPath Tester។",
  { rel: ["jsonpath-tester"], kw: ["collect", "values"] },
);
edit(
  "json-array-to-object",
  "JSON Array to Object",
  "បម្លែង array JSON ទៅ object",
  "Turn a JSON list into an object, using a field such as id as the key.",
  "បម្លែងបញ្ជី JSON ទៅជា object ដោយប្រើវាលដូចជា id ជា key។",
  [txt("key", "Field to use as the key", "id", "id", "វាលប្រើជា key"), INDENT],
  "If two items have the same key value you are told, because one would overwrite the other.",
  "បើធាតុពីរមានតម្លៃ key ដូចគ្នា អ្នកនឹងត្រូវបានជូនដំណឹង ព្រោះមួយនឹងសរសេរជាន់មួយទៀត។",
  { in: [JSON_IN("JSON list", LIST)], rel: ["json-object-to-array"], kw: ["index by"] },
);
edit(
  "json-object-to-array",
  "JSON Object to Array",
  "បម្លែង object JSON ទៅ array",
  "Turn a JSON object into a list of its values, keys or key-value pairs.",
  "បម្លែង object JSON ទៅជាបញ្ជីនៃតម្លៃ key ឬគូ key-value។",
  [
    sel(
      "mode",
      "List of",
      "entries",
      [
        ["entries", "Key and value pairs"],
        ["values", "Values"],
        ["keys", "Keys"],
      ],
      "បញ្ជីនៃ",
    ),
    txt("keyName", "Name for the key", "key", "key", "ឈ្មោះសម្រាប់ key"),
    bool("addKey", "Add the key inside each object value", false),
    INDENT,
  ],
  "Pairs are written as {key, value}.",
  "គូត្រូវបានសរសេរជា {key, value}។",
  { in: [JSON_IN('{ "a": { "n": 1 }, "b": { "n": 2 } }')], rel: ["json-array-to-object"], kw: ["entries"] },
);
edit(
  "json-structure-analyzer",
  "JSON Structure Analyzer",
  "វិភាគរចនាសម្ព័ន្ធ JSON",
  "See every path in the JSON with the types found there.",
  "មើលគ្រប់ផ្លូវក្នុង JSON ជាមួយប្រភេទដែលរកឃើញនៅទីនោះ។",
  [],
  "Paths in lists use [] and show every type used by the items, which reveals inconsistent data.",
  "ផ្លូវក្នុងបញ្ជីប្រើ [] ហើយបង្ហាញគ្រប់ប្រភេទដែលធាតុប្រើ ដែលបង្ហាញទិន្នន័យមិនស្របគ្នា។",
  { in: [JSON_IN("JSON", LIST)], kw: ["schema", "types", "paths"] },
);
edit(
  "json-statistics",
  "JSON Statistics",
  "ស្ថិតិ JSON",
  "Count keys, objects, arrays, strings, numbers, booleans and nulls, and find the depth.",
  "រាប់ key object array ខ្សែ លេខ ប៊ូលីន និង null និងរកជម្រៅ។",
  [],
  "Sizes are in bytes of the text as written (UTF-8).",
  "ទំហំជា byte នៃអត្ថបទដូចសរសេរ (UTF-8)។",
  { kw: ["count", "summary"] },
);
edit(
  "json-key-counter",
  "JSON Key Counter",
  "រាប់ key JSON",
  "Count how many times each key name is used.",
  "រាប់ថាឈ្មោះ key នីមួយៗត្រូវបានប្រើប៉ុន្មានដង។",
  [num("limit", "Show the top", 100, "100")],
  "Useful to find keys that are missing from some items.",
  "មានប្រយោជន៍ដើម្បីរក key ដែលខ្វះពីធាតុខ្លះ។",
  { in: [JSON_IN("JSON", LIST)], kw: ["frequency"] },
);
edit(
  "json-array-counter",
  "JSON Array Counter",
  "រាប់ array JSON",
  "Find every list in the JSON and count its items.",
  "រកគ្រប់បញ្ជីក្នុង JSON ហើយរាប់ធាតុរបស់វា។",
  [],
  "The path of each list is shown.",
  "ផ្លូវនៃបញ្ជីនីមួយៗត្រូវបានបង្ហាញ។",
  { kw: ["length", "items"] },
);
edit(
  "json-depth-calculator",
  "JSON Depth Calculator",
  "គណនាជម្រៅ JSON",
  "Find how deeply the JSON is nested and where the deepest value is.",
  "រកថា JSON ជ្រៅប៉ុនណា និងតម្លៃជ្រៅបំផុតនៅឯណា។",
  [],
  "Very deep JSON (more than 200 levels) is refused to protect your browser.",
  "JSON ជ្រៅខ្លាំង (លើស 200 កម្រិត) ត្រូវបានបដិសេធដើម្បីការពារកម្មវិធីរុករក។",
  { kw: ["nesting", "levels"] },
);

// ============ Group D: schema and code generators ============
const sch = (slug, name, kh, d, dk, opts, n, nk, extra = {}) => add({ slug, g: "schema", name, kh, d, dk, opts, n, nk, kw: [], ...extra });
const SCHEMA_DRAFT = sel(
  "draft",
  "Schema version",
  "2020-12",
  [
    ["2020-12", "2020-12"],
    ["2019-09", "2019-09"],
    ["draft-07", "draft-07"],
  ],
  "កំណែ schema",
);
sch(
  "json-to-json-schema",
  "JSON to JSON Schema",
  "JSON ទៅ JSON Schema",
  "Create a JSON Schema from a sample JSON by reading every item of every list.",
  "បង្កើត JSON Schema ពី JSON គំរូ ដោយអានគ្រប់ធាតុនៃគ្រប់បញ្ជី។",
  [
    ROOT("Root"),
    SCHEMA_DRAFT,
    bool("requireAll", "Mark every field as required", false, "កំណត់គ្រប់វាលថាចាំបាច់"),
    bool("additionalPropertiesFalse", "Do not allow other fields", false, "មិនអនុញ្ញាតវាលផ្សេង"),
    INDENT,
  ],
  "A schema made from one sample only describes that sample. Review it before you rely on it.",
  "schema ដែលបង្កើតពីគំរូតែមួយ ពិពណ៌នាតែគំរូនោះ។ ពិនិត្យវាមុនពឹងផ្អែក។",
  { rel: ["json-schema-generator", "json-schema-validator"], kw: ["schema", "draft", "ajv"] },
);
sch(
  "json-schema-generator",
  "JSON Schema Generator",
  "កម្មវិធីបង្កើត JSON Schema",
  "Generate a JSON Schema from your JSON with options for required fields and extra fields.",
  "បង្កើត JSON Schema ពី JSON របស់អ្នក ជាមួយជម្រើសសម្រាប់វាលចាំបាច់ និងវាលបន្ថែម។",
  [
    ROOT("Root"),
    SCHEMA_DRAFT,
    bool("requireAll", "Mark every field as required", false, "កំណត់គ្រប់វាលថាចាំបាច់"),
    bool("additionalPropertiesFalse", "Do not allow other fields", true, "មិនអនុញ្ញាតវាលផ្សេង"),
    INDENT,
  ],
  "Fields that are missing in some items of a list are left out of required.",
  "វាលដែលខ្វះក្នុងធាតុខ្លះនៃបញ្ជីត្រូវបានទុកចេញពី required។",
  { rel: ["json-to-json-schema"], kw: ["schema"] },
);
sch(
  "json-schema-to-json",
  "JSON Schema to JSON",
  "JSON Schema ទៅ JSON",
  "Make a sample JSON document from a JSON Schema, using defaults, examples and enums.",
  "បង្កើតឯកសារ JSON គំរូពី JSON Schema ដោយប្រើ default example និង enum។",
  [INDENT],
  "Only references inside the same schema (#/...) are followed. Web addresses are never fetched.",
  "តាមតែ reference ក្នុង schema ដូចគ្នា (#/...) ប៉ុណ្ណោះ។ មិនដែលទាញអាសយដ្ឋានវេបទេ។",
  {
    in: [
      area(
        "input",
        "JSON Schema",
        true,
        '{"type":"object","properties":{"name":{"type":"string"}}}',
        '{\n  "type": "object",\n  "properties": {\n    "name": { "type": "string" },\n    "age": { "type": "integer", "minimum": 18 },\n    "email": { "type": "string", "format": "email" },\n    "role": { "enum": ["admin", "user"] }\n  }\n}',
      ),
    ],
    kw: ["example", "sample"],
  },
);
sch(
  "json-schema-validator",
  "JSON Schema Validator",
  "ផ្ទៀងផ្ទាត់ JSON Schema",
  "Check a JSON document against a JSON Schema and see every error with its path.",
  "ពិនិត្យឯកសារ JSON ជាមួយ JSON Schema ហើយមើលគ្រប់កំហុសជាមួយផ្លូវរបស់វា។",
  [SCHEMA_DRAFT],
  "Supports drafts 2020-12, 2019-09 and 07 with common formats such as email and date-time. Remote references are not loaded.",
  "គាំទ្រ draft 2020-12 2019-09 និង 07 ជាមួយទ្រង់ទ្រាយទូទៅដូច email និង date-time។ មិនផ្ទុក reference ពីចម្ងាយទេ។",
  {
    in: [
      area(
        "schema",
        "JSON Schema",
        true,
        '{"type":"object","required":["name"]}',
        '{\n  "type": "object",\n  "required": ["id", "email"],\n  "properties": {\n    "id": { "type": "integer" },\n    "email": { "type": "string", "format": "email" },\n    "active": { "type": "boolean" }\n  }\n}',
      ),
      JSON_IN("JSON to check", '{ "id": "1001", "email": "not-an-email", "active": true }'),
    ],
    rel: ["json-validator"],
    kw: ["ajv", "validate"],
  },
);
sch(
  "json-schema-faker",
  "JSON Schema Faker",
  "បង្កើតទិន្នន័យពី JSON Schema",
  "Create sample data from a JSON Schema, ready for tests and mock APIs.",
  "បង្កើតទិន្នន័យគំរូពី JSON Schema ត្រៀមសម្រាប់ការសាកល្បង និង mock API។",
  [INDENT],
  "Values come from defaults, examples and the first allowed value; others are simple placeholders.",
  "តម្លៃមកពី default example និងតម្លៃដែលអនុញ្ញាតដំបូង ឯផ្សេងទៀតជាតម្លៃជំនួសសាមញ្ញ។",
  {
    in: [
      area(
        "input",
        "JSON Schema",
        true,
        '{"type":"object","properties":{"name":{"type":"string"}}}',
        '{\n  "type": "object",\n  "properties": {\n    "id": { "type": "integer" },\n    "title": { "type": "string", "minLength": 5 },\n    "created": { "type": "string", "format": "date-time" },\n    "tags": { "type": "array", "items": { "type": "string" } }\n  }\n}',
      ),
    ],
    rel: ["json-schema-to-json"],
    kw: ["mock", "fake"],
  },
);
sch(
  "json-schema-editor",
  "JSON Schema Editor",
  "កម្មវិធីកែសម្រួល JSON Schema",
  "Tidy a JSON Schema into a standard order and check it is a valid schema.",
  "រៀបចំ JSON Schema ជាលំដាប់ស្តង់ដារ និងពិនិត្យថាវាជា schema ត្រឹមត្រូវ។",
  [SCHEMA_DRAFT, bool("tidy", "Put keywords in the usual order", true, "ដាក់ keyword តាមលំដាប់ធម្មតា"), INDENT],
  "The schema is checked against the chosen draft.",
  "schema ត្រូវបានពិនិត្យតាម draft ដែលបានជ្រើស។",
  {
    in: [
      area(
        "input",
        "JSON Schema",
        true,
        '{"type":"object"}',
        '{ "properties": { "name": { "type": "string" } }, "type": "object", "title": "Person", "required": ["name"] }',
      ),
    ],
    kw: ["format schema"],
  },
);
sch(
  "json-schema-viewer",
  "JSON Schema Viewer",
  "កម្មវិធីមើល JSON Schema",
  "Read a JSON Schema as a simple outline of fields, types and rules.",
  "អាន JSON Schema ជារចនាសម្ព័ន្ធសាមញ្ញនៃវាល ប្រភេទ និងច្បាប់។",
  [],
  "Required fields are marked with a star.",
  "វាលចាំបាច់ត្រូវបានសម្គាល់ដោយផ្កាយ។",
  {
    in: [
      area(
        "input",
        "JSON Schema",
        true,
        '{"type":"object"}',
        '{\n  "title": "Person",\n  "type": "object",\n  "required": ["name"],\n  "properties": {\n    "name": { "type": "string", "minLength": 1 },\n    "age": { "type": "integer", "minimum": 0 }\n  }\n}',
      ),
    ],
    kw: ["outline", "read schema"],
  },
);
sch(
  "json-schema-compare",
  "JSON Schema Compare",
  "ប្រៀបធៀប JSON Schema",
  "Compare two JSON Schemas and see added, removed and changed fields, types and required rules.",
  "ប្រៀបធៀប JSON Schema ពីរ ហើយមើលវាល ប្រភេទ និងច្បាប់ចាំបាច់ដែលបានបន្ថែម លុប និងផ្លាស់ប្តូរ។",
  [],
  "Useful to spot changes that could break users of an API.",
  "មានប្រយោជន៍ដើម្បីរកការផ្លាស់ប្តូរដែលអាចបំបែកអ្នកប្រើ API។",
  {
    in: [
      area(
        "input",
        "Original schema",
        true,
        '{"type":"object"}',
        '{ "type": "object", "required": ["id"], "properties": { "id": { "type": "integer" }, "name": { "type": "string" } } }',
      ),
      area(
        "input2",
        "New schema",
        true,
        '{"type":"object"}',
        '{ "type": "object", "required": ["id", "name"], "properties": { "id": { "type": "string" }, "name": { "type": "string" }, "email": { "type": "string" } } }',
      ),
    ],
    rel: ["json-compare"],
    kw: ["breaking change"],
  },
);
const LIBSCHEMA = () => [ROOT("Root"), txt("constName", "Constant name (empty = automatic)", "", "userSchema"), DATES];
sch(
  "json-to-zod",
  "JSON to Zod",
  "JSON ទៅ Zod",
  "Generate a Zod schema and its TypeScript type from JSON.",
  "បង្កើត Zod schema និងប្រភេទ TypeScript របស់វាពី JSON។",
  LIBSCHEMA(),
  "Optional and null fields use .optional() and .nullable().",
  "វាលស្រេចចិត្ត និង null ប្រើ .optional() និង .nullable()។",
  { out: "ts", kw: ["zod", "validation"] },
);
sch(
  "json-to-yup",
  "JSON to Yup",
  "JSON ទៅ Yup",
  "Generate a Yup validation schema from JSON.",
  "បង្កើត Yup validation schema ពី JSON។",
  LIBSCHEMA(),
  "Fields that were not in every item are marked notRequired().",
  "វាលដែលមិនមានក្នុងគ្រប់ធាតុត្រូវបានសម្គាល់ notRequired()។",
  { out: "ts", kw: ["yup", "validation", "formik"] },
);
sch(
  "json-to-joi",
  "JSON to Joi",
  "JSON ទៅ Joi",
  "Generate a Joi validation schema from JSON.",
  "បង្កើត Joi validation schema ពី JSON។",
  LIBSCHEMA(),
  "Nulls use .allow(null).",
  "null ប្រើ .allow(null)។",
  { out: "js", kw: ["joi", "validation", "hapi"] },
);
sch(
  "json-to-openapi",
  "JSON to OpenAPI",
  "JSON ទៅ OpenAPI",
  "Create an OpenAPI 3 document with component schemas and one example endpoint.",
  "បង្កើតឯកសារ OpenAPI 3 ជាមួយ schema សមាសភាគ និង endpoint គំរូមួយ។",
  [ROOT("Item"), txt("path", "Example path", "/items", "/items", "ផ្លូវគំរូ"), INDENT],
  "Only a read example is made. Add other operations and error responses yourself.",
  "បង្កើតតែគំរូអានប៉ុណ្ណោះ។ បន្ថែមប្រតិបត្តិការផ្សេង និងចម្លើយកំហុសដោយខ្លួនឯង។",
  { rel: ["json-to-json-schema"], kw: ["swagger", "api"] },
);
sch(
  "json-to-graphql",
  "JSON to GraphQL",
  "JSON ទៅ GraphQL",
  "Generate GraphQL types, and optionally input types, from JSON.",
  "បង្កើតប្រភេទ GraphQL និងជាជម្រើសប្រភេទ input ពី JSON។",
  [ROOT("Root"), bool("inputs", "Also make input types", false, "បង្កើតប្រភេទ input ដែរ")],
  "Fields that are always present are non-null (!).",
  "វាលដែលមានជានិច្ចជា non-null (!)។",
  { out: "graphql", kw: ["graphql", "sdl"] },
);
sch(
  "json-to-protobuf",
  "JSON to Protobuf",
  "JSON ទៅ Protobuf",
  "Generate a proto3 file with messages from JSON.",
  "បង្កើតឯកសារ proto3 ជាមួយ message ពី JSON។",
  [ROOT("Root"), txt("package", "Package", "", "example.v1", "Package")],
  "Field numbers follow the order of the keys. Keep them fixed once data has been written.",
  "លេខវាលតាមលំដាប់ key។ រក្សាវាឱ្យថេរពេលទិន្នន័យត្រូវបានសរសេររួច។",
  { out: "proto", kw: ["grpc", "proto3"] },
);
sch(
  "json-to-avro-schema",
  "JSON to Avro Schema",
  "JSON ទៅ Avro Schema",
  "Generate an Avro record schema from JSON.",
  "បង្កើត Avro record schema ពី JSON។",
  [ROOT("Root"), txt("namespace", "Namespace", "example.avro", "example.avro", "Namespace"), INDENT],
  "Mixed or unknown values become optional strings; check them.",
  "តម្លៃចម្រុះ ឬមិនស្គាល់ក្លាយជា string ស្រេចចិត្ត។ សូមពិនិត្យ។",
  { out: "avsc", kw: ["avro", "kafka"] },
);
sch(
  "json-to-mongoose-schema",
  "JSON to Mongoose Schema",
  "JSON ទៅ Mongoose Schema",
  "Generate a Mongoose model with types and required fields from JSON.",
  "បង្កើត Mongoose model ជាមួយប្រភេទ និងវាលចាំបាច់ពី JSON។",
  [ROOT("Root"), bool("timestamps", "Add createdAt and updatedAt", true, "បន្ថែម createdAt និង updatedAt")],
  "Nested objects become sub-documents.",
  "object ជ្រៅក្លាយជា sub-document។",
  { out: "js", kw: ["mongodb", "mongoose"] },
);
sch(
  "json-to-prisma-schema",
  "JSON to Prisma Schema",
  "JSON ទៅ Prisma Schema",
  "Generate a Prisma model from JSON. You choose the primary key.",
  "បង្កើត Prisma model ពី JSON។ អ្នកជ្រើស primary key។",
  [ROOT("Root"), txt("primaryKey", "Primary key field", "", "id", "វាល primary key")],
  "Nested objects and lists are stored as Json. Relations are not invented.",
  "object ជ្រៅ និងបញ្ជីត្រូវបានរក្សាជា Json។ មិនបង្កើតទំនាក់ទំនងទេ។",
  { out: "prisma", kw: ["prisma", "orm"] },
);
const JAVA_COMMON = [ROOT("Root"), PKG(), bool("jackson", "Jackson @JsonProperty", true)];
sch(
  "json-to-spring-boot-dto",
  "JSON to Spring Boot DTO",
  "JSON ទៅ Spring Boot DTO",
  "Generate Spring Boot DTOs as records or Lombok classes with Jackson and optional Jakarta validation.",
  "បង្កើត DTO របស់ Spring Boot ជា record ឬ class Lombok ជាមួយ Jackson និង Jakarta validation ស្រេចចិត្ត។",
  [
    ROOT("User"),
    txt("suffix", "Class name ending", "Dto", "Dto", "ចុងឈ្មោះ class"),
    sel(
      "style",
      "Style",
      "record",
      [
        ["record", "Java Record"],
        ["lombok", "Lombok @Data"],
      ],
      "រចនាប័ទ្ម",
    ),
    PKG("com.example.dto"),
    bool("jackson", "Jackson @JsonProperty", true),
    bool("validation", "Add @Valid on nested objects", false),
    bool("builder", "Lombok @Builder", false),
  ],
  "No business rules such as @NotBlank or @Size are guessed from a single sample.",
  "មិនទាយច្បាប់អាជីវកម្មដូចជា @NotBlank ឬ @Size ពីគំរូតែមួយទេ។",
  { out: "java", kw: ["spring", "dto", "jackson", "record"] },
);
sch(
  "json-to-jpa-entity",
  "JSON to JPA Entity",
  "JSON ទៅ JPA Entity",
  "Generate a Jakarta Persistence entity from flat JSON. You choose the primary key and table name.",
  "បង្កើត entity Jakarta Persistence ពី JSON រាបស្មើ។ អ្នកជ្រើស primary key និងឈ្មោះតារាង។",
  [
    ROOT("User"),
    TABLE,
    txt("primaryKey", "Primary key field", "", "id", "វាល primary key"),
    PKG("com.example.entity"),
    bool("lombok", "Lombok @Data", false),
  ],
  "Nested objects and lists are left out with a note: relations and keys are never invented.",
  "object ជ្រៅ និងបញ្ជីត្រូវបានទុកចេញជាមួយកំណត់ចំណាំ៖ មិនបង្កើតទំនាក់ទំនង និង key ទេ។",
  { out: "java", kw: ["jpa", "hibernate", "entity", "jakarta"] },
);
sch(
  "json-to-java-lombok",
  "JSON to Java Lombok",
  "JSON ទៅ Java Lombok",
  "Generate Java classes using Lombok @Data, optionally with @Builder.",
  "បង្កើត class របស់ Java ដោយប្រើ Lombok @Data ជាមួយ @Builder ជាជម្រើស។",
  [...JAVA_COMMON, bool("builder", "Add @Builder", false)],
  "Lombok must be added to your project for the code to compile.",
  "ត្រូវបន្ថែម Lombok ទៅគម្រោងរបស់អ្នក ដើម្បីឱ្យកូដ compile បាន។",
  { out: "java", kw: ["lombok", "pojo"] },
);
sch(
  "json-to-java-record",
  "JSON to Java Record",
  "JSON ទៅ Java Record",
  "Generate immutable Java records from JSON (Java 16 and newer).",
  "បង្កើត record របស់ Java ដែលមិនអាចផ្លាស់ប្តូរពី JSON (Java 16 ឡើងទៅ)។",
  JAVA_COMMON,
  "Records need Java 16 or newer.",
  "Record ត្រូវការ Java 16 ឬថ្មីជាង។",
  { out: "java", kw: ["record", "immutable"] },
);
sch(
  "json-to-react-props",
  "JSON to React Props",
  "JSON ទៅ React Props",
  "Generate a TypeScript props interface and a small component from JSON.",
  "បង្កើត interface props របស់ TypeScript និង component តូចមួយពី JSON។",
  [ROOT("Item"), INDENT, DATES],
  "The component only prints the data; replace it with your own markup.",
  "component គ្រាន់តែបោះពុម្ពទិន្នន័យ។ ជំនួសវាដោយ markup របស់អ្នក។",
  { out: "tsx", kw: ["react", "props", "tsx"] },
);
sch(
  "json-to-angular-interface",
  "JSON to Angular Interface",
  "JSON ទៅ Angular Interface",
  "Generate exported TypeScript interfaces for an Angular service from JSON.",
  "បង្កើត interface TypeScript ដែល export សម្រាប់ service របស់ Angular ពី JSON។",
  [ROOT("Item"), INDENT, DATES],
  "Use them with HttpClient: this.http.get<Item>(url).",
  "ប្រើជាមួយ HttpClient៖ this.http.get<Item>(url)។",
  { out: "ts", kw: ["angular", "typescript", "service"] },
);
sch(
  "json-to-python-pydantic",
  "JSON to Python Pydantic",
  "JSON ទៅ Python Pydantic",
  "Generate Pydantic models with type hints from JSON.",
  "បង្កើត Pydantic model ជាមួយ type hint ពី JSON។",
  [ROOT("Root"), INDENT],
  "Keys that are not valid Python names get an alias that keeps the original key.",
  "key ដែលមិនមែនជាឈ្មោះ Python ត្រឹមត្រូវទទួលបាន alias រក្សា key ដើម។",
  { out: "py", kw: ["pydantic", "fastapi"] },
);
sch(
  "json-to-python-dataclass",
  "JSON to Python Dataclass",
  "JSON ទៅ Python Dataclass",
  "Generate Python dataclasses with type hints from JSON.",
  "បង្កើត dataclass របស់ Python ជាមួយ type hint ពី JSON។",
  [ROOT("Root"), INDENT],
  "Fields with defaults are moved last, as Python requires.",
  "វាលដែលមានតម្លៃលំនាំដើមត្រូវផ្លាស់ទីទៅចុងក្រោយ ដូចដែល Python តម្រូវ។",
  { out: "py", kw: ["dataclass"] },
);
sch(
  "json-to-sql-create-table",
  "JSON to SQL CREATE TABLE",
  "JSON ទៅ SQL CREATE TABLE",
  "Generate a CREATE TABLE statement from JSON for PostgreSQL, MySQL, SQL Server or SQLite.",
  "បង្កើតប្រយោគ CREATE TABLE ពី JSON សម្រាប់ PostgreSQL MySQL SQL Server ឬ SQLite។",
  [
    DIALECT,
    TABLE,
    txt("primaryKey", "Primary key column", "", "id", "ជួរឈរ primary key"),
    num("varchar", "Text length (MySQL, SQL Server)", 255, "255"),
  ],
  "Nested values are stored in one JSON or text column. No keys or relations are invented.",
  "តម្លៃជ្រៅត្រូវបានរក្សាក្នុងជួរឈរ JSON ឬអត្ថបទមួយ។ មិនបង្កើត key ឬទំនាក់ទំនងទេ។",
  { in: [JSON_IN("JSON list", LIST)], out: "sql", kw: ["create table", "ddl"] },
);
sch(
  "json-to-sql-insert",
  "JSON to SQL INSERT",
  "JSON ទៅ SQL INSERT",
  "Generate INSERT statements from a JSON list with correct escaping and NULLs.",
  "បង្កើតប្រយោគ INSERT ពីបញ្ជី JSON ជាមួយ escape និង NULL ត្រឹមត្រូវ។",
  [DIALECT, TABLE, bool("multiRow", "One INSERT with many rows", true, "INSERT មួយជាមួយជួរច្រើន")],
  "Quotes are doubled and the SQL is never run. Check it before using it on real data.",
  "quote ត្រូវបានដាក់ពីរដង ហើយ SQL មិនដែលដំណើរការទេ។ ពិនិត្យមុនប្រើលើទិន្នន័យពិត។",
  { in: [JSON_IN("JSON list", LIST)], out: "sql", kw: ["insert", "dml"] },
);
sch(
  "json-to-sql-update",
  "JSON to SQL UPDATE",
  "JSON ទៅ SQL UPDATE",
  "Generate UPDATE statements from a JSON list. You must name the key columns for WHERE.",
  "បង្កើតប្រយោគ UPDATE ពីបញ្ជី JSON។ អ្នកត្រូវដាក់ឈ្មោះជួរឈរគន្លឹះសម្រាប់ WHERE។",
  [DIALECT, TABLE, txt("keys", "Key column(s) for WHERE", "id", "id", "ជួរឈរគន្លឹះសម្រាប់ WHERE")],
  "An UPDATE without a WHERE is never made, because it would change every row.",
  "មិនបង្កើត UPDATE ដែលគ្មាន WHERE ទេ ព្រោះវានឹងផ្លាស់ប្តូរគ្រប់ជួរ។",
  { in: [JSON_IN("JSON list", LIST)], out: "sql", kw: ["update", "dml"] },
);
sch(
  "json-to-mongodb-document",
  "JSON to MongoDB Document",
  "JSON ទៅឯកសារ MongoDB",
  "Generate a mongosh insertOne or insertMany command with ISODate values.",
  "បង្កើតពាក្យបញ្ជា insertOne ឬ insertMany របស់ mongosh ជាមួយតម្លៃ ISODate។",
  [
    txt("collection", "Collection", "items", "items", "Collection"),
    bool("dates", "Turn date strings into ISODate()", true, "បម្លែងកាលបរិច្ឆេទទៅ ISODate()"),
  ],
  "The command is only text and is never run.",
  "ពាក្យបញ្ជាគឺជាអត្ថបទ ហើយមិនដែលដំណើរការទេ។",
  { in: [JSON_IN("JSON", LIST)], out: "js", kw: ["mongo", "mongosh", "nosql"] },
);
sch(
  "json-to-mock-api-response",
  "JSON to Mock API Response",
  "JSON ទៅ Mock API Response",
  "Wrap JSON in a mock API response with a status, headers, delay and optional paging.",
  "ដាក់ JSON ក្នុងចម្លើយ mock API ជាមួយ status header ការពន្យារ និងការបែងទំព័រស្រេចចិត្ត។",
  [
    num("status", "HTTP status", 200, "200"),
    sel(
      "envelope",
      "Body",
      "data",
      [
        ["none", "Your JSON as it is"],
        ["data", "{ status, data }"],
        ["paged", "{ data, page, total }"],
      ],
      "តួ",
    ),
    num("delay", "Delay (ms)", 0, "0"),
    INDENT,
  ],
  "This describes a response. It does not start a server.",
  "វាពិពណ៌នាចម្លើយ។ វាមិនចាប់ផ្តើមម៉ាស៊ីនបម្រើទេ។",
  { kw: ["mock", "fake api", "stub"] },
);
sch(
  "json-to-curl",
  "JSON to cURL",
  "JSON ទៅ cURL",
  "Build a cURL command that sends your JSON to an address. The command is not run.",
  "បង្កើតពាក្យបញ្ជា cURL ដែលផ្ញើ JSON របស់អ្នកទៅអាសយដ្ឋាន។ ពាក្យបញ្ជាមិនដំណើរការទេ។",
  [
    txt("url", "Address", "https://api.example.com/items", "https://api.example.com/items", "អាសយដ្ឋាន"),
    sel(
      "method",
      "Method",
      "POST",
      [
        ["POST", "POST"],
        ["PUT", "PUT"],
        ["PATCH", "PATCH"],
        ["DELETE", "DELETE"],
        ["GET", "GET"],
      ],
      "វិធីសាស្ត្រ",
    ),
    area("headers", "Extra headers (one per line)", false, "Authorization: Bearer TOKEN", "X-Request-Id: 123"),
    bool("pretty", "Keep the JSON formatted", false),
  ],
  "Nothing is sent. Replace placeholders such as TOKEN yourself and never paste real secrets into a website.",
  "គ្មានអ្វីត្រូវបានផ្ញើទេ។ ជំនួស placeholder ដូច TOKEN ដោយខ្លួនឯង ហើយកុំបិទភ្ជាប់លេខសម្ងាត់ពិតនៅគេហទំព័រ។",
  { out: "sh", kw: ["curl", "http", "request"] },
);
sch(
  "json-to-form-data",
  "JSON to Form Data",
  "JSON ទៅ Form Data",
  "Turn a JSON object into form-urlencoded text, multipart text or JavaScript FormData code.",
  "បម្លែង object JSON ទៅជាអត្ថបទ form-urlencoded អត្ថបទ multipart ឬកូដ FormData របស់ JavaScript។",
  [
    sel(
      "style",
      "Output",
      "urlencoded",
      [
        ["urlencoded", "application/x-www-form-urlencoded"],
        ["multipart", "multipart/form-data (text)"],
        ["js", "JavaScript FormData code"],
      ],
      "លទ្ធផល",
    ),
  ],
  "Nested values use names such as user[name].",
  "តម្លៃជ្រៅប្រើឈ្មោះដូច user[name]។",
  { kw: ["form", "multipart", "urlencoded"] },
);
sch(
  "json-to-html-form",
  "JSON to HTML Form",
  "JSON ទៅទម្រង់ HTML",
  "Generate an HTML form with the right input type for each value.",
  "បង្កើតទម្រង់ HTML ជាមួយប្រភេទ input ត្រឹមត្រូវសម្រាប់តម្លៃនីមួយៗ។",
  [txt("action", "Form action", "/submit", "/submit", "Action របស់ទម្រង់")],
  "All text is escaped. The form is only generated, never submitted.",
  "គ្រប់អត្ថបទត្រូវបាន escape។ ទម្រង់គ្រាន់តែត្រូវបានបង្កើត មិនដែលបញ្ជូនទេ។",
  { out: "html", kw: ["form", "html input"] },
);
sch(
  "json-schema-to-typescript",
  "JSON Schema to TypeScript",
  "JSON Schema ទៅ TypeScript",
  "Turn a JSON Schema into TypeScript types, with enums, unions and required fields.",
  "បម្លែង JSON Schema ទៅជាប្រភេទ TypeScript ជាមួយ enum union និងវាលចាំបាច់។",
  [ROOT("Root")],
  "Only references inside the same schema (#/...) are used.",
  "ប្រើតែ reference ក្នុង schema ដូចគ្នា (#/...)។",
  {
    in: [
      area(
        "input",
        "JSON Schema",
        true,
        '{"type":"object","properties":{"id":{"type":"integer"}}}',
        '{\n  "title": "Person",\n  "type": "object",\n  "required": ["name"],\n  "properties": {\n    "name": { "type": "string" },\n    "age": { "type": "integer" },\n    "role": { "enum": ["admin", "user"] }\n  }\n}',
      ),
    ],
    out: "ts",
    kw: ["json2ts", "types"],
  },
);

// ============ Group E: advanced ============
const adv = (slug, name, kh, d, dk, opts, n, nk, extra = {}) => add({ slug, g: "adv", name, kh, d, dk, opts, n, nk, kw: [], ...extra });
adv(
  "jsonpath-tester",
  "JSONPath Tester",
  "សាកល្បង JSONPath",
  "Test JSONPath expressions on your JSON with live results, filters, slices and paths.",
  "សាកល្បង JSONPath លើ JSON របស់អ្នក ជាមួយលទ្ធផលផ្ទាល់ តម្រង និងផ្លូវ។",
  [
    txt("query", "JSONPath expression", "$.accounts[*].currency", "$.store.book[*].title"),
    bool("paths", "Show the paths instead of values", false, "បង្ហាញផ្លូវជំនួសតម្លៃ"),
    bool("unwrap", "Show a single match without the list", false),
    INDENT,
  ],
  "Filters such as [?(@.price > 10)] are read by a safe parser. No code is ever run.",
  "តម្រងដូច [?(@.price > 10)] ត្រូវបានអានដោយ parser សុវត្ថិភាព។ គ្មានកូដត្រូវបានដំណើរការទេ។",
  { rel: ["jmespath-tester", "json-pointer-tester"], kw: ["jsonpath", "query", "path"] },
);
adv(
  "jmespath-tester",
  "JMESPath Tester",
  "សាកល្បង JMESPath",
  "Test JMESPath queries on your JSON, the query language of the AWS CLI.",
  "សាកល្បងសំណួរ JMESPath លើ JSON របស់អ្នក ដែលជាភាសាសំណួររបស់ AWS CLI។",
  [txt("query", "JMESPath expression", "accounts[?amount > `1000`].currency", "people[?age > `20`].name"), INDENT],
  "Uses the standard JMESPath library. Numbers in conditions are written with backticks, such as `20`.",
  "ប្រើបណ្ណាល័យ JMESPath ស្តង់ដារ។ លេខក្នុងលក្ខខណ្ឌសរសេរជាមួយ backtick ដូច `20`។",
  { rel: ["jsonpath-tester"], kw: ["jmespath", "aws", "query"] },
);
adv(
  "json-pointer-tester",
  "JSON Pointer Tester",
  "សាកល្បង JSON Pointer",
  "Read the value at a JSON Pointer such as /accounts/0/currency (RFC 6901).",
  "អានតម្លៃនៅ JSON Pointer ដូចជា /accounts/0/currency (RFC 6901)។",
  [
    txt("pointer", "JSON Pointer", "/address/city", "/store/book/0/title"),
    bool("listAll", "List every pointer in the document", false, "រាយគ្រប់ pointer ក្នុងឯកសារ"),
    INDENT,
  ],
  "In a pointer, ~1 means / and ~0 means ~.",
  "ក្នុង pointer ~1 មានន័យថា / និង ~0 មានន័យថា ~។",
  { kw: ["rfc 6901", "pointer"] },
);
adv(
  "json-patch-generator",
  "JSON Patch Generator",
  "បង្កើត JSON Patch",
  "Create the JSON Patch (RFC 6902) that turns one JSON document into another.",
  "បង្កើត JSON Patch (RFC 6902) ដែលបម្លែងឯកសារ JSON មួយទៅឯកសារមួយទៀត។",
  [INDENT],
  "Lists are compared by position. Apply the patch with JSON Patch Apply.",
  "បញ្ជីត្រូវបានប្រៀបធៀបតាមទីតាំង។ អនុវត្ត patch ដោយ JSON Patch Apply។",
  { in: [JSON_IN("Original JSON", SAMPLE), IN2("Changed JSON", SAMPLE2)], rel: ["json-patch-apply"], kw: ["rfc 6902", "diff"] },
);
adv(
  "json-patch-apply",
  "JSON Patch Apply",
  "អនុវត្ត JSON Patch",
  "Apply a JSON Patch (add, remove, replace, move, copy, test) to a JSON document.",
  "អនុវត្ត JSON Patch (add remove replace move copy test) លើឯកសារ JSON។",
  [INDENT],
  "If an operation cannot be applied you get a clear message and nothing is changed.",
  "បើប្រតិបត្តិការមិនអាចអនុវត្តបាន អ្នកទទួលបានសារច្បាស់លាស់ ហើយគ្មានអ្វីត្រូវបានផ្លាស់ប្តូរទេ។",
  {
    in: [
      JSON_IN("JSON", SAMPLE),
      area(
        "patch",
        "JSON Patch",
        true,
        '[{"op":"replace","path":"/name","value":"New"}]',
        '[\n  { "op": "replace", "path": "/name", "value": "New Name" },\n  { "op": "add", "path": "/skills/-", "value": "Docker" },\n  { "op": "remove", "path": "/note" }\n]',
      ),
    ],
    rel: ["json-patch-generator"],
    kw: ["rfc 6902", "patch"],
  },
);
adv(
  "json-merge-patch",
  "JSON Merge Patch",
  "JSON Merge Patch",
  "Apply or create a JSON Merge Patch (RFC 7386), where null means delete.",
  "អនុវត្ត ឬបង្កើត JSON Merge Patch (RFC 7386) ដែល null មានន័យថាលុប។",
  [
    sel(
      "mode",
      "Action",
      "apply",
      [
        ["apply", "Apply a merge patch"],
        ["create", "Create a merge patch"],
      ],
      "សកម្មភាព",
    ),
    INDENT,
  ],
  "A merge patch cannot set a value to null, and it replaces whole lists.",
  "merge patch មិនអាចកំណត់តម្លៃជា null បានទេ ហើយវាជំនួសបញ្ជីទាំងមូល។",
  {
    in: [
      JSON_IN("JSON", SAMPLE),
      area(
        "patch",
        "Merge patch (or the changed JSON when creating)",
        true,
        '{"name":"New","note":null}',
        '{ "name": "New Name", "note": null, "address": { "city": "Kampot" } }',
      ),
    ],
    rel: ["json-patch-apply", "json-merge"],
    kw: ["rfc 7386"],
  },
);
adv(
  "json-query-editor",
  "JSON Query Editor",
  "កម្មវិធីកែសំណួរ JSON",
  "Query JSON with JSONPath or JMESPath in one place.",
  "សួរ JSON ដោយ JSONPath ឬ JMESPath នៅកន្លែងតែមួយ។",
  [
    sel(
      "language",
      "Query language",
      "jsonpath",
      [
        ["jsonpath", "JSONPath"],
        ["jmespath", "JMESPath"],
      ],
      "ភាសាសំណួរ",
    ),
    txt("query", "Query", "$.skills[*]", "$.skills[*]"),
    bool("unwrap", "Show a single match without the list", false),
    INDENT,
  ],
  "Switch the language to try the same question in both.",
  "ប្តូរភាសាដើម្បីសាកល្បងសំណួរដូចគ្នាក្នុងទាំងពីរ។",
  { rel: ["jsonpath-tester", "jmespath-tester"], kw: ["query", "jsonpath", "jmespath"] },
);
adv(
  "json-expression-evaluator",
  "JSON Expression Evaluator",
  "វាយតម្លៃកន្សោមលើ JSON",
  "Calculate with your JSON: sums, counts, conditions and text, using a small safe expression language.",
  "គណនាជាមួយ JSON របស់អ្នក៖ ផលបូក ចំនួន លក្ខខណ្ឌ និងអត្ថបទ ដោយប្រើភាសាកន្សោមតូចដែលសុវត្ថិភាព។",
  [txt("expression", "Expression", "sum(accounts.amount) > 1000", "len(skills) + 1"), INDENT],
  "Available functions: len, sum, avg, min, max, upper, lower, contains, round, type and more. It cannot run code.",
  "អនុគមន៍មាន៖ len sum avg min max upper lower contains round type និងច្រើនទៀត។ វាមិនអាចដំណើរការកូដទេ។",
  { kw: ["formula", "calculate"] },
);
adv(
  "json-data-generator",
  "JSON Data Generator",
  "កម្មវិធីបង្កើតទិន្នន័យ JSON",
  "Generate lists of sample records from a field list such as name:name, email:email.",
  "បង្កើតបញ្ជីកំណត់ត្រាគំរូពីបញ្ជីវាលដូចជា name:name, email:email។",
  [
    area(
      "fields",
      "Fields (name:type, one per line)",
      true,
      "id:id\nname:name\nemail:email",
      "id:id\nname:name\nemail:email\nage:age\nactive:boolean\ncity:city\ncreated:datetime",
    ),
    num("count", "How many records", 10, "10"),
    num("seed", "Seed (same seed = same data)", 1, "1"),
    INDENT,
  ],
  "Types: id, uuid, name, first, last, email, phone, city, country, boolean, int, float, age, date, datetime, word, text, url, color. All data is invented.",
  "ប្រភេទ៖ id uuid name first last email phone city country boolean int float age date datetime word text url color។ ទិន្នន័យទាំងអស់ត្រូវបានបង្កើត។",
  { in: [], rel: ["json-random-data-generator"], kw: ["fake", "mock", "faker"] },
);
adv(
  "json-redactor",
  "JSON Redactor",
  "លុបព័ត៌មានក្នុង JSON",
  "Remove or black out chosen fields, by name or by full path, everywhere in the JSON.",
  "លុប ឬគូសខ្មៅវាលដែលបានជ្រើស តាមឈ្មោះ ឬផ្លូវពេញ គ្រប់ទីកន្លែងក្នុង JSON។",
  [
    area("fields", "Fields to redact (names or paths, commas or lines)", true, "password, user.ssn", "password, token"),
    sel(
      "action",
      "Action",
      "replace",
      [
        ["replace", "Replace with [REDACTED]"],
        ["null", "Replace with null"],
        ["remove", "Remove the field"],
      ],
      "សកម្មភាព",
    ),
    INDENT,
  ],
  "Matching is by exact field name or path, ignoring capital letters.",
  "ការផ្គូផ្គងតាមឈ្មោះវាល ឬផ្លូវពិតប្រាកដ មិនគិតអក្សរធំតូច។",
  {
    in: [JSON_IN('{ "user": "sok", "password": "Secret123", "profile": { "ssn": "123-45-6789", "city": "Phnom Penh" } }')],
    rel: ["json-mask-sensitive-data", "json-anonymizer"],
    kw: ["redact", "remove fields"],
  },
);
adv(
  "json-anonymizer",
  "JSON Anonymizer",
  "ធ្វើឱ្យ JSON អនាមិក",
  "Replace chosen fields with consistent fake values, so the same person always gets the same alias.",
  "ជំនួសវាលដែលបានជ្រើសដោយតម្លៃក្លែងក្លាយស្របគ្នា ដូច្នេះមនុស្សដូចគ្នាទទួលបានឈ្មោះក្លែងដូចគ្នាជានិច្ច។",
  [
    area("fields", "Fields to anonymize (names or paths)", true, "name, email, phone", "name, email"),
    txt("salt", "Secret salt (keep it private)", "", "any text", "Salt សម្ងាត់"),
    INDENT,
  ],
  "The same input gives the same alias, so relations stay. Short or guessable values can be found by trying guesses; keep the salt secret.",
  "ធាតុចូលដូចគ្នាផ្តល់ alias ដូចគ្នា ដូច្នេះទំនាក់ទំនងនៅដដែល។ តម្លៃខ្លី ឬអាចទាយបានអាចត្រូវបានរកឃើញដោយការសាកល្បង រក្សា salt ជាសម្ងាត់។",
  {
    in: [JSON_IN('[{ "name": "Sok", "email": "sok@example.com", "order": 1 }, { "name": "Sok", "email": "sok@example.com", "order": 2 }]')],
    rel: ["json-redactor", "json-mask-sensitive-data"],
    kw: ["pseudonymize", "gdpr", "privacy"],
  },
);
adv(
  "json-canonicalizer",
  "JSON Canonicalizer",
  "JSON Canonicalizer",
  "Write JSON in one canonical form (sorted keys, no spaces) as in RFC 8785, ready for hashing or signing.",
  "សរសេរ JSON ជាទម្រង់ស្តង់ដារតែមួយ (key តម្រៀប គ្មានចន្លោះ) ដូច RFC 8785 ត្រៀមសម្រាប់ hash ឬចុះហត្ថលេខា។",
  [],
  "Two documents with the same data always give the same text.",
  "ឯកសារពីរដែលមានទិន្នន័យដូចគ្នា ផ្តល់អត្ថបទដូចគ្នាជានិច្ច។",
  { kw: ["rfc 8785", "jcs", "signature", "hash"] },
);
adv(
  "json-array-pagination",
  "JSON Array Pagination",
  "ការបែងទំព័រ array JSON",
  "Cut a JSON list into pages and get one page with totals and next/previous flags.",
  "កាត់បញ្ជី JSON ជាទំព័រ ហើយទទួលបានទំព័រមួយជាមួយចំនួនសរុប និងទង់បន្ទាប់/មុន។",
  [
    num("page", "Page", 1, "1"),
    num("pageSize", "Items per page", 10, "10"),
    bool("meta", "Wrap with page details", true, "ដាក់ព័ត៌មានលម្អិតទំព័រ"),
    INDENT,
  ],
  "Pages start at 1.",
  "ទំព័រចាប់ផ្តើមពី 1។",
  { in: [JSON_IN("JSON list", LIST)], kw: ["paging", "page"] },
);
adv(
  "json-array-group-by",
  "JSON Array Group By",
  "ដាក់ក្រុម array JSON",
  "Group the items of a JSON list by a field, and show the groups or just their counts.",
  "ដាក់ធាតុនៃបញ្ជី JSON ជាក្រុមតាមវាលមួយ ហើយបង្ហាញក្រុម ឬតែចំនួនរបស់វា។",
  [
    txt("key", "Field to group by", "city", "city", "វាលដាក់ក្រុមតាម"),
    sel(
      "output",
      "Show",
      "groups",
      [
        ["groups", "The groups"],
        ["counts", "Only counts"],
      ],
      "បង្ហាញ",
    ),
    INDENT,
  ],
  "Items without the field go into a group called null.",
  "ធាតុដែលគ្មានវាលនេះចូលក្រុមឈ្មោះ null។",
  { in: [JSON_IN("JSON list", LIST)], kw: ["group", "count by"] },
);
adv(
  "json-array-filter",
  "JSON Array Filter",
  "ត្រង array JSON",
  'Keep only the items that match a condition such as price > 10 && category == "book".',
  'រក្សាតែធាតុដែលត្រូវនឹងលក្ខខណ្ឌដូចជា price > 10 && category == "book"។',
  [txt("condition", "Condition", 'price > 10 && category == "book"', 'price > 10 && category == "book"', "លក្ខខណ្ឌ"), INDENT],
  "Use field names directly. Operators: == != < > <= >= && || ! and =~ for a pattern. No code is run.",
  "ប្រើឈ្មោះវាលផ្ទាល់។ សញ្ញា៖ == != < > <= >= && || ! និង =~ សម្រាប់ pattern។ គ្មានកូដត្រូវបានដំណើរការទេ។",
  { in: [JSON_IN("JSON list", LIST)], kw: ["where", "query", "filter"] },
);
adv(
  "json-array-aggregator",
  "JSON Array Aggregator",
  "គណនាសរុប array JSON",
  "Count, sum, average, minimum and maximum of a field in a JSON list, with optional groups.",
  "រាប់ បូក មធ្យម អប្បបរមា និងអតិបរមានៃវាលក្នុងបញ្ជី JSON ជាមួយក្រុមស្រេចចិត្ត។",
  [
    txt("field", "Field to calculate", "price", "price", "វាលត្រូវគណនា"),
    txt("groupBy", "Group by (optional)", "", "category", "ដាក់ក្រុមតាម (ស្រេចចិត្ត)"),
    txt("operations", "Operations", "count,sum,avg,min,max", "count,sum,avg,min,max", "ប្រតិបត្តិការ"),
    INDENT,
  ],
  "Only numbers are used for sum, avg, min and max.",
  "ប្រើតែលេខសម្រាប់ sum avg min និង max។",
  { in: [JSON_IN("JSON list", LIST)], kw: ["sum", "average", "group by"] },
);

// ---- listing map: which of the 150 requested names is served by what ---------------------------------------------------
// Requested names that are served by a tool that already exists in the Developer Tools category.
export const REUSED = {
  "JSON to YAML": "json-to-yaml",
  "YAML to JSON": "yaml-to-json",
  "JSON to CSV": "json-to-csv",
  "CSV to JSON": "csv-to-json",
  "JSON Formatter": "json-formatter",
  "JSON Minifier": "json-minifier",
};
export const GROUP_NAMES = {
  lang: ["Programming Languages", "ភាសាសរសេរកម្មវិធី"],
  conv: ["Converters", "កម្មវិធីបម្លែង"],
  edit: ["Formatter and Editor", "រៀបចំ និងកែសម្រួល"],
  schema: ["Schema and Code", "Schema និងកូដ"],
  adv: ["Advanced Tools", "ឧបករណ៍កម្រិតខ្ពស់"],
};
