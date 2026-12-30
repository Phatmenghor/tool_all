/* Khmer wording for the JSON Tools. The engines write English messages and report lines; when the page shows Khmer they go
 * through jm() (error and warning sentences) and jr() (the text reports) once, in E() and out() of core.ts, so no engine needs its
 * own patch. English output is returned untouched. JSON keys, paths, JSON type names (object, array ...), units (B, KB), generated
 * code and the visitor's own data are never translated. */

/** True when the page shows Khmer (same test as runtimeT). */
export const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

type Rule = [RegExp, string];
const apply = (rules: Rule[], text: string): string | undefined => {
  for (const [re, km] of rules) if (re.test(text)) return text.replace(re, km);
  return undefined;
};

const NEED = (en: string, km: string): Rule => [new RegExp(`^This tool requires ${en}$`), `ឧបករណ៍នេះត្រូវការ${km}`];

const MESSAGES: Rule[] = [
  [
    /^The code is only text\. It is never run, so check it with your own compiler before you use it\.$/,
    "កូដនេះជាអត្ថបទប៉ុណ្ណោះ ហើយមិនត្រូវបានដំណើរការទេ។ សូមពិនិត្យដោយប្រើកម្មវិធីចងក្រងរបស់អ្នកមុនប្រើ។",
  ],
  [/^The SQL is only text\. It is never run\.$/, "SQL នេះជាអត្ថបទប៉ុណ្ណោះ ហើយមិនត្រូវបានដំណើរការទេ។"],
  [/^All values are invented sample data\.$/, "តម្លៃទាំងអស់ជាទិន្នន័យគំរូប្រឌិត។"],
  [
    /^XML has no arrays or numbers, so one repeated element becomes an array only when it appears more than once\.$/,
    "XML គ្មានប្រភេទអារេ ឬលេខទេ។ ធាតុមួយក្លាយជាអារេតែនៅពេលវាលេចឡើងច្រើនជាងមួយដង។",
  ],
  // JSONPath / JMESPath / expressions
  [
    /^The key "(.*)" is not allowed because it could change how objects behave\.$/s,
    'សោ "$1" មិនអនុញ្ញាតទេ ព្រោះវាអាចប្តូរការដំណើរការរបស់វត្ថុ (object)។',
  ],
  [/^The key "(.*)" is not allowed\.$/s, 'សោ "$1" មិនអនុញ្ញាតទេ។'],
  [/^The name "(.*)" is not allowed\.$/s, 'ឈ្មោះ "$1" មិនអនុញ្ញាតទេ។'],
  [/^The expression has an unexpected character near "(.*)"\.$/s, 'កន្សោមមានតួអក្សរមិនរំពឹងទុកនៅជិត "$1"។'],
  [/^The expression has something unexpected near "(.*)"\.$/s, 'កន្សោមមានអ្វីមួយមិនរំពឹងទុកនៅជិត "$1"។'],
  [/^The expression is too complex\.$/, "កន្សោមស្មុគស្មាញពេក។"],
  [/^The expression is not complete\.$/, "កន្សោមមិនទាន់ពេញលេញ។"],
  [/^A closing \) is missing\.$/, "ខ្វះសញ្ញាបិទ )។"],
  [/^A closing \] is missing\.$/, "ខ្វះសញ្ញាបិទ ]។"],
  [/^A ':' is missing in the \? : expression\.$/, "ខ្វះ ':' ក្នុងកន្សោម ? :។"],
  [/^The function (.*)\(\) does not exist\. Available: (.*)\.$/s, "អនុគមន៍ $1() មិនមានទេ។ អនុគមន៍ដែលមាន៖ $2។"],
  [/^The pattern after =~ is not a valid regular expression\.$/, "លំនាំក្រោយ =~ មិនមែនជា regular expression ត្រឹមត្រូវទេ។"],
  [/^A JSONPath expression starts with \$, for example (.*)$/s, "កន្សោម JSONPath ចាប់ផ្តើមដោយ $$ ឧទាហរណ៍ $1"],
  [/^Enter a valid JSONPath expression: (.*)$/s, "សូមបញ្ចូលកន្សោម JSONPath ត្រឹមត្រូវ៖ $1"],
  [/^Enter a valid JMESPath expression: (.*)$/s, "សូមបញ្ចូលកន្សោម JMESPath ត្រឹមត្រូវ៖ $1"],
  [/^The data has too many values to search with \.\. here\.$/, "ទិន្នន័យមានតម្លៃច្រើនពេកសម្រាប់ស្វែងរកដោយ .. នៅទីនេះ។"],
  [/^This query matches too many values\.$/, "សំណួរនេះត្រូវនឹងតម្លៃច្រើនពេក។"],
  [/^A JSON Pointer is empty or starts with \/, for example (.*)$/s, "JSON Pointer ទទេ ឬចាប់ផ្តើមដោយ / ឧទាហរណ៍ $1"],
  [/^Nothing exists at \(the root\)\.$/, "គ្មានអ្វីនៅត្រង់ (root) ទេ។"],
  [/^Nothing exists at (.*)\.$/s, "គ្មានអ្វីនៅត្រង់ $1 ទេ។"],
  // JSON Patch
  [/^The path "(.*)" must start with \/\.$/s, 'ផ្លូវ "$1" ត្រូវចាប់ផ្តើមដោយ /។'],
  [/^Cannot apply the patch: the path (.*) does not exist\.$/s, "មិនអាចអនុវត្ត patch បានទេ៖ ផ្លូវ $1 មិនមាន។"],
  [/^Cannot apply the patch: the position (.*) in (.*) is outside the list\.$/s, "មិនអាចអនុវត្ត patch បានទេ៖ ទីតាំង $1 ក្នុង $2 នៅក្រៅបញ្ជី។"],
  [/^Cannot apply the patch: (.*) does not exist\.$/s, "មិនអាចអនុវត្ត patch បានទេ៖ $1 មិនមាន។"],
  [/^The whole document cannot be removed\.$/, "មិនអាចលុបឯកសារទាំងមូលបានទេ។"],
  [/^The (.*) needs "op" and "path"\.$/s, '$1 ត្រូវមាន "op" និង "path"។'],
  [/^The (.*) needs "from"\.$/s, '$1 ត្រូវមាន "from"។'],
  [/^The test in (.*) failed: (.*) does not have the expected value\.$/s, "ការសាកល្បងក្នុង $1 បរាជ័យ៖ $2 មិនមានតម្លៃដែលរំពឹងទុកទេ។"],
  [/^The (.*) uses "(.*)", which is not a JSON Patch operation\.$/s, '$1 ប្រើ "$2" ដែលមិនមែនជាប្រតិបត្តិការ JSON Patch ទេ។'],
  [/^A JSON Patch is a list of operations, such as (.*)\.$/s, "JSON Patch គឺជាបញ្ជីប្រតិបត្តិការ ដូចជា $1។"],
  [/^The data is nested too deeply to compare\.$/, "ទិន្នន័យជ្រៅពេកក្នុងការប្រៀបធៀប។"],
  [/^The data is nested too deeply\.$/, "ទិន្នន័យជ្រៅពេក។"],
  // data generator, pagination, calculation
  [/^Add at least one field, such as name:name\.$/, "សូមបន្ថែមវាលយ៉ាងតិចមួយ ដូចជា name:name។"],
  [/^"(.*)" should look like name:type, for example email:email\.$/s, '"$1" ត្រូវមានទម្រង់ name:type ឧទាហរណ៍ email:email។'],
  [/^There are only (\d+) pages? with (\d+) items on each\.$/, "មានតែ $1 ទំព័រប៉ុណ្ណោះ ដែលមាន $2 ធាតុក្នុងមួយទំព័រ។"],
  [/^Enter the field to calculate, for example (.*)\.$/s, "សូមបញ្ចូលវាលដែលត្រូវគណនា ឧទាហរណ៍ $1។"],
  [/^"(.*)" is not an operation\. Use count, sum, avg, min or max\.$/s, '"$1" មិនមែនជាប្រតិបត្តិការទេ។ សូមប្រើ count, sum, avg, min ឬ max។'],
  // files and conversions
  [
    /^This file is larger than 25 MB, which is more than the browser can handle comfortably\.$/,
    "ឯកសារនេះធំជាង 25 MB ដែលលើសពីអ្វីដែលកម្មវិធីរុករកអាចដោះស្រាយបានស្រួល។",
  ],
  [
    /^This input is larger than (.*) million characters, which is more than the browser can handle comfortably\.$/s,
    "ទិន្នន័យនេះវែងជាង $1 លានតួអក្សរ ដែលលើសពីអ្វីដែលកម្មវិធីរុករកអាចដោះស្រាយបានស្រួល។",
  ],
  [/^No <table> was found in this HTML\.$/, "រកមិនឃើញ <table> ក្នុង HTML នេះទេ។"],
  [/^This table has no rows\.$/, "តារាងនេះគ្មានជួរទេ។"],
  [/^More than 200,000 rows is too much for one browser-made workbook\.$/, "ជួរលើស 200,000 ច្រើនពេកសម្រាប់សៀវភៅការងារមួយដែលបង្កើតក្នុងកម្មវិធីរុករក។"],
  [/^Add an Excel \(\.xlsx\) file first\.$/, "សូមបន្ថែមឯកសារ Excel (.xlsx) ជាមុនសិន។"],
  [
    /^This is not a readable \.xlsx file\. Older \.xls files are not supported\.$/,
    "នេះមិនមែនជាឯកសារ .xlsx ដែលអាចអានបានទេ។ ឯកសារ .xls ចាស់មិនត្រូវបានគាំទ្រទេ។",
  ],
  [/^This workbook has no sheets\.$/, "សៀវភៅការងារនេះគ្មានសន្លឹកទេ។"],
  [/^No sheet called '(.*)'\. This workbook has: (.*)\.$/s, "គ្មានសន្លឹកឈ្មោះ '$1' ទេ។ សៀវភៅការងារនេះមាន៖ $2។"],
  [/^The sheet is empty\.$/, "សន្លឹកនេះទទេ។"],
  [/^The Base64 text does not decode to valid UTF-8 text\.$/, "អត្ថបទ Base64 មិនអាចបកស្រាយជាអត្ថបទ UTF-8 ត្រឹមត្រូវបានទេ។"],
  [/^Line (\d+) is not in the form key: value\.$/, "បន្ទាត់ទី $1 មិនមានទម្រង់ key: value ទេ។"],
  [/^Invalid JSON5 at line (\d+), column (\d+)\.$/, "JSON5 មិនត្រឹមត្រូវនៅបន្ទាត់ទី $1 ជួរឈរទី $2។"],
  [/^This is not valid JSON5\.$/, "នេះមិនមែនជា JSON5 ត្រឹមត្រូវទេ។"],
  [/^TOML needs an object at the top, such as (.*)\.$/s, "TOML ត្រូវការវត្ថុ (object) នៅកម្រិតលើ ដូចជា $1។"],
  [
    /^TOML has no null value, so this data cannot be converted without losing information\. Remove the null values first\.$/,
    "TOML មិនមានតម្លៃ null ទេ ដូច្នេះទិន្នន័យនេះមិនអាចបំប្លែងដោយមិនបាត់ព័ត៌មានបានទេ។ សូមលុបតម្លៃ null ជាមុនសិន។",
  ],
  [/^This is not valid TOML: (?:Invalid TOML document: )?(.*)$/s, "TOML នេះមិនត្រឹមត្រូវទេ៖ $1"],
  [/^Invalid TOML document: (.*)$/s, "ឯកសារ TOML មិនត្រឹមត្រូវ៖ $1"],
  [
    /^Paste query results with a header line and at least one row \(.*\)\.$/s,
    "សូមបិទភ្ជាប់លទ្ធផលសំណួរ ដែលមានបន្ទាត់ក្បាល និងយ៉ាងតិចមួយជួរ (លទ្ធផល psql, MySQL ឬបំបែកដោយ tab)។",
  ],
  [/^This text could not be repaired safely: (.*)$/s, "អត្ថបទនេះមិនអាចជួសជុលដោយសុវត្ថិភាពបានទេ៖ $1"],
  [/^This text has an escape sequence that is not valid.*$/s, "អត្ថបទនេះមានលំដាប់ escape មិនត្រឹមត្រូវ (ឧទាហរណ៍ backslash តែឯង ឬកូដ \\u ខូច)។"],
  [/^Enter some text to continue\.$/, "សូមបញ្ចូលអត្ថបទមួយចំនួនដើម្បីបន្ត។"],
  // shapes of data
  NEED("an array, such as (.*) or a list of objects\\.", "អារ៉េ (array) ដូចជា $1 ឬបញ្ជីវត្ថុ (object)។"),
  NEED("an array, such as (.*)\\.", "អារ៉េ (array) ដូចជា $1។"),
  NEED("an array to split into parts\\.", "អារ៉េ (array) ដើម្បីបំបែកជាផ្នែក។"),
  NEED("an object to split by its keys\\.", "វត្ថុ (object) ដើម្បីបំបែកតាមសោរបស់វា។"),
  NEED("a flat object such as (.*)\\.", "វត្ថុ (object) សាមញ្ញ ដូចជា $1។"),
  NEED("an object, such as (.*)\\.", "វត្ថុ (object) ដូចជា $1។"),
  [/^Choose a key style\.$/, "សូមជ្រើសរើសរចនាបថនៃសោ។"],
  [/^"(.*)" is not in the form old=new\.$/s, '"$1" មិនមានទម្រង់ old=new ទេ។'],
  [/^The search pattern is not a valid regular expression\.$/, "លំនាំស្វែងរកមិនមែនជា regular expression ត្រឹមត្រូវទេ។"],
  [/^Two items have the same (.*) "(.*)", so they cannot become keys\.$/s, 'ធាតុពីរមាន $1 ដូចគ្នា "$2" ដូច្នេះមិនអាចក្លាយជាសោបានទេ។'],
  [/^The array is empty, so there is nothing to put in a table\.$/, "អារ៉េ (array) ទទេ ដូច្នេះគ្មានអ្វីដាក់ក្នុងតារាងទេ។"],
  [/^The array is empty\.$/, "អារ៉េ (array) ទទេ។"],
  [/^A quoted value is not closed, so the table cannot be read\.$/, "តម្លៃក្នុងសញ្ញាសម្រង់មិនបានបិទ ដូច្នេះមិនអាចអានតារាងបានទេ។"],
  [/^There are no rows to convert\.$/, "គ្មានជួរសម្រាប់បំប្លែងទេ។"],
  [/^Invalid XML near line (\d+): an XML declaration is not closed$/, "XML មិនត្រឹមត្រូវនៅជិតបន្ទាត់ទី $1៖ ការប្រកាស XML មិនបានបិទ"],
  [/^Invalid XML near line (\d+): a comment is not closed$/, "XML មិនត្រឹមត្រូវនៅជិតបន្ទាត់ទី $1៖ មតិយោបល់មិនបានបិទ"],
  [/^Invalid XML near line (\d+): the XML is nested too deeply$/, "XML មិនត្រឹមត្រូវនៅជិតបន្ទាត់ទី $1៖ XML ជ្រៅពេក"],
  [/^Invalid XML near line (\d+): expected a tag$/, "XML មិនត្រឹមត្រូវនៅជិតបន្ទាត់ទី $1៖ រំពឹងទុកស្លាក"],
  [/^Invalid XML near line (\d+): the tag has no name$/, "XML មិនត្រឹមត្រូវនៅជិតបន្ទាត់ទី $1៖ ស្លាកគ្មានឈ្មោះ"],
  [/^Invalid XML near line (\d+): a CDATA block is not closed$/, "XML មិនត្រឹមត្រូវនៅជិតបន្ទាត់ទី $1៖ ប្លុក CDATA មិនបានបិទ"],
  [/^Invalid XML near line (\d+): there is extra content after the root element$/, "XML មិនត្រឹមត្រូវនៅជិតបន្ទាត់ទី $1៖ មានមាតិកាលើសបន្ទាប់ពីធាតុ root"],
  [/^Invalid XML near line (\d+): (.*)$/s, "XML មិនត្រឹមត្រូវនៅជិតបន្ទាត់ទី $1៖ $2"],
  [
    /^BSON stores documents, so the JSON must be an object\. Wrap other values in an object first\.$/,
    "BSON រក្សាទុកឯកសារ ដូច្នេះ JSON ត្រូវតែជាវត្ថុ (object)។ សូមដាក់តម្លៃផ្សេងក្នុងវត្ថុជាមុនសិន។",
  ],
  [/^A BSON key cannot contain a null character\.$/, "សោ BSON មិនអាចមានតួអក្សរ null បានទេ។"],
  [
    /^This is not a valid BSON document \(it ends too early or has an unknown type\)\.$/,
    "នេះមិនមែនជាឯកសារ BSON ត្រឹមត្រូវទេ (វាបញ្ចប់មុនពេល ឬមានប្រភេទមិនស្គាល់)។",
  ],
  [/^This BSON document uses a value type \((.*)\) that this tool does not read\.$/, "ឯកសារ BSON នេះប្រើប្រភេទតម្លៃ ($1) ដែលឧបករណ៍នេះមិនអានទេ។"],
  [/^This is not valid MessagePack \(the data ends too early\)\.$/, "នេះមិនមែនជា MessagePack ត្រឹមត្រូវទេ (ទិន្នន័យបញ្ចប់មុនពេល)។"],
  [/^This MessagePack data uses a type \((.*)\) that this tool does not read\.$/, "ទិន្នន័យ MessagePack នេះប្រើប្រភេទ ($1) ដែលឧបករណ៍នេះមិនអានទេ។"],
  [/^There is extra data after the first MessagePack value\.$/, "មានទិន្នន័យលើសបន្ទាប់ពីតម្លៃ MessagePack ដំបូង។"],
  [/^This is not valid Base64 text\.$/, "នេះមិនមែនជាអត្ថបទ Base64 ត្រឹមត្រូវទេ។"],
  [/^"(.*)" is not correctly percent-encoded\.$/s, '"$1" មិនត្រូវបានអ៊ិនកូដភាគរយ (percent-encoded) ត្រឹមត្រូវទេ។'],
  [
    /^A properties Unicode escape requires exactly four hexadecimal digits\.$/,
    "Unicode escape ក្នុង properties ត្រូវមានខ្ទង់គោលដប់ប្រាំមួយ (hex) ចំនួនបួនត្រឹមត្រូវ។",
  ],
  [/^Line (\d+) is not in the form NAME=value\.$/, "បន្ទាត់ទី $1 មិនមានទម្រង់ NAME=value ទេ។"],
  [
    /^Paste a Markdown table with a header row and a line such as \| --- \| --- \|\.$/,
    "សូមបិទភ្ជាប់តារាង Markdown ដែលមានជួរក្បាល និងបន្ទាត់ដូចជា | --- | --- |។",
  ],
  [/^The second line must be the separator, such as \| --- \| --- \|\.$/, "បន្ទាត់ទីពីរត្រូវតែជាសញ្ញាបំបែក ដូចជា | --- | --- |។"],
  // generators, SQL, schema
  [
    /^This generator needs (.*)\. A single value such as a number has no fields to describe\.$/s,
    "ម៉ាស៊ីនបង្កើតនេះត្រូវការ $1។ តម្លៃតែមួយ ដូចជាលេខ មិនមានវាលសម្រាប់ពិពណ៌នាទេ។",
  ],
  [/^This generator needs an object or a list of objects\.$/, "ម៉ាស៊ីនបង្កើតនេះត្រូវការវត្ថុ (object) ឬបញ្ជីវត្ថុ។"],
  [/^The primary key "(.*)" is not (?:one of the simple fields|a field|a key) of this JSON\.$/s, 'សោចម្បង "$1" មិនមែនជាវាលនៃ JSON នេះទេ។'],
  [/^The table name may only have letters, numbers, underscores and dots\.$/, "ឈ្មោះតារាងអាចមានតែអក្សរ លេខ សញ្ញាគូសក្រោម និងចំណុចប៉ុណ្ណោះ។"],
  [/^Every item must be an object, because each item becomes a row\.$/, "ធាតុនីមួយៗត្រូវតែជាវត្ថុ (object) ព្រោះធាតុនីមួយៗក្លាយជាជួរ។"],
  [
    /^This tool needs an object or a list of objects, because each key becomes a column\.$/,
    "ឧបករណ៍នេះត្រូវការវត្ថុ (object) ឬបញ្ជីវត្ថុ ព្រោះសោនីមួយៗក្លាយជាជួរឈរ។",
  ],
  [/^The key "(.*)" is not a column in this JSON\.$/s, 'សោ "$1" មិនមែនជាជួរឈរក្នុង JSON នេះទេ។'],
  [/^There is nothing to update besides the key columns\.$/, "គ្មានអ្វីត្រូវធ្វើបច្ចុប្បន្នភាពក្រៅពីជួរឈរសោទេ។"],
  [
    /^A row has no value for the key "(.*)", so its UPDATE would match nothing useful\.$/s,
    'ជួរមួយគ្មានតម្លៃសម្រាប់សោ "$1" ដូច្នេះ UPDATE របស់វាមិនត្រូវនឹងអ្វីមានប្រយោជន៍ទេ។',
  ],
  [/^Enter a web address that starts with http:\/\/ or https:\/\/\.$/, "សូមបញ្ចូលអាសយដ្ឋានគេហទំព័រដែលចាប់ផ្តើមដោយ http:// ឬ https://។"],
  [/^The header "(.*)" should look like Name: value\.$/s, 'header "$1" ត្រូវមានទម្រង់ Name: value។'],
  [
    /^This schema points to another file or address\. Remote references are not loaded for your safety\.$/,
    "schema នេះចង្អុលទៅឯកសារ ឬអាសយដ្ឋានផ្សេង។ ការយោងពីចម្ងាយមិនត្រូវបានផ្ទុកដើម្បីសុវត្ថិភាពរបស់អ្នកទេ។",
  ],
  [/^The schema itself is not valid: (.*)$/s, "schema ខ្លួនឯងមិនត្រឹមត្រូវទេ៖ $1"],
  [/^Line (\d+) is not valid JSON: (.*)$/s, "បន្ទាត់ទី $1 មិនមែនជា JSON ត្រឹមត្រូវទេ៖ $2"],
  [
    /^Two keys became "(.*)" after the change, so one value replaced the other\.$/s,
    'សោពីរក្លាយជា "$1" បន្ទាប់ពីការប្តូរ ដូច្នេះតម្លៃមួយបានជំនួសតម្លៃមួយទៀត។',
  ],
];

/** What the visitor is asked to enter ("the first schema"), as the sentence "Enter ..." names it. */
const WHAT: Record<string, string> = {
  JSON: "JSON",
  JSON5: "JSON5",
  TOML: "TOML",
  XML: "XML",
  TSV: "TSV",
  BSON: "BSON",
  MessagePack: "MessagePack",
  "JSON Lines": "JSON Lines",
  "Base64 text": "អត្ថបទ Base64",
  "URL parameters or a link": "ប៉ារ៉ាម៉ែត្រ URL ឬតំណ",
  "a .properties file": "ឯកសារ .properties",
  "a JSON Schema": "JSON Schema",
  "a JSON string": "អត្ថបទ JSON",
  "a Markdown table": "តារាង Markdown",
  "an .env file": "ឯកសារ .env",
  "an HTML table": "តារាង HTML",
  "an escaped JSON string": "អត្ថបទ JSON ដែលមាន escape",
  "an example JSON": "JSON គំរូ",
  "query results": "លទ្ធផលសំណួរ",
  "some text": "អត្ថបទមួយចំនួន",
  table: "តារាង",
  "the JSON": "JSON",
  "the JSON to check": "JSON ដែលត្រូវត្រួតពិនិត្យ",
  "the broken JSON": "JSON ដែលខូច",
  "the changed JSON": "JSON ដែលបានប្តូរ",
  "the first JSON": "JSON ទីមួយ",
  "the first schema": "schema ទីមួយ",
  "the key names to change, like old=new": "ឈ្មោះសោដែលត្រូវប្តូរ ដូចជា old=new",
  "the merge patch": "merge patch",
  "the modified JSON": "JSON ដែលបានកែ",
  "the original JSON": "JSON ដើម",
  "the patch": "patch",
  "the second JSON": "JSON ទីពីរ",
  "the second schema": "schema ទីពីរ",
};
const ENTER = /^Enter (.*?)( or add a file first| as Base64 or hex, or add a file first| to continue)\.$/s;
const ENTER_TAIL: Record<string, string> = {
  " or add a file first": " ឬបន្ថែមឯកសារជាមុនសិន",
  " as Base64 or hex, or add a file first": " ជា Base64 ឬ hex ឬបន្ថែមឯកសារជាមុនសិន",
  " to continue": " ដើម្បីបន្ត",
};

/** An error or warning sentence in the page language; unchanged in English or when no sentence matches. */
export function jm(message: string): string {
  if (!khActive()) return message;
  const e = ENTER.exec(message);
  if (e && WHAT[e[1]]) return `សូមបញ្ចូល ${WHAT[e[1]]}${ENTER_TAIL[e[2]]}។`;
  return apply(MESSAGES, message) ?? message;
}

// ------------------------------------------------------------------------------------------------ text reports
const LABELS: Record<string, string> = {
  Type: "ប្រភេទ",
  Size: "ទំហំ",
  Lines: "បន្ទាត់",
  Keys: "សោ",
  Depth: "ជម្រៅ",
  Warning: "ព្រមាន",
  Input: "ទិន្នន័យចូល",
  Minified: "បង្រួម",
  "Pretty (2 spaces)": "ធ្វើទ្រង់ទ្រាយ (ចន្លោះ 2)",
  Characters: "តួអក្សរ",
  "Saved by minifying": "សន្សំបានពីការបង្រួម",
  "Root type": "ប្រភេទ root",
  "Total values": "តម្លៃសរុប",
  Objects: "វត្ថុ (objects)",
  Arrays: "អារ៉េ (arrays)",
  Strings: "អត្ថបទ (strings)",
  Numbers: "លេខ (numbers)",
  Booleans: "បូលីន (booleans)",
  "Null values": "តម្លៃ null",
  "Maximum depth": "ជម្រៅអតិបរមា",
  "Input size": "ទំហំទិន្នន័យចូល",
  "Minified size": "ទំហំបន្ទាប់ពីបង្រួម",
  "Total keys": "សោសរុប",
  "Different key names": "ឈ្មោះសោខុសគ្នា",
  "Arrays found": "អារ៉េដែលរកឃើញ",
  "Items in total": "ធាតុសរុប",
  "Deepest value at": "តម្លៃជ្រៅបំផុតនៅ",
  Differences: "ភាពខុសគ្នា",
};

const LINES: Rule[] = [
  [/^Valid JSON$/, "JSON ត្រឹមត្រូវ"],
  [/^Invalid JSON$/, "JSON មិនត្រឹមត្រូវ"],
  [/^Problem at (.*)$/s, "បញ្ហានៅ $1"],
  [/^Valid: the JSON matches the schema\.$/, "ត្រឹមត្រូវ៖ JSON ត្រូវនឹង schema។"],
  [/^Invalid: (\d+) problems? found$/, "មិនត្រឹមត្រូវ៖ រកឃើញបញ្ហា $1"],
  [/^No arrays were found in this JSON\.$/, "រកមិនឃើញអារ៉េ (array) ក្នុង JSON នេះទេ។"],
  [/^Items  Path$/, "ធាតុ  ផ្លូវ"],
  [/^Path( +)Types$/, "ផ្លូវ$1ប្រភេទ"],
  [/^\* = required$/, "* = ចាំបាច់"],
  [
    /^No differences: both JSON documents have the same data( \(key order is ignored\))?\.$/,
    "គ្មានភាពខុសគ្នា៖ ឯកសារ JSON ទាំងពីរមានទិន្នន័យដូចគ្នា$1។",
  ],
  [/^Differences: (\d+)  \(added (\d+), removed (\d+), changed (\d+)\)$/, "ភាពខុសគ្នា៖ $1  (បន្ថែម $2 លុប $3 ប្តូរ $4)"],
  [/^The two schemas describe the same fields and rules\.$/, "schema ទាំងពីរពិពណ៌នាវាល និងច្បាប់ដូចគ្នា។"],
  [/^(\d+) differences?:$/, "ភាពខុសគ្នា $1៖"],
  [/^(.*)└─ \.\.\. \(deeper levels hidden\)$/, "$1└─ ... (បានលាក់កម្រិតជ្រៅជាងនេះ)"],
  [/^\.\.\. \(the tree was cut after 5000 lines\)$/, "... (ដើមឈើត្រូវបានកាត់បន្ទាប់ពី 5000 បន្ទាត់)"],
  [/^Rows (\d+)-(\d+) of (\d+) \(page (\d+) of (\d+)\)$/, "ជួរ $1-$2 ក្នុងចំណោម $3 (ទំព័រ $4 ក្នុងចំណោម $5)"],
  // schema diff
  [/^([~\-+!]) (.*): changed$/, "$1 $2៖ បានប្តូរ"],
  [/^- (.*): removed$/, "- $1៖ បានលុប"],
  [/^\+ (.*): added \((.*)\)$/, "+ $1៖ បានបន្ថែម ($2)"],
  [/^! (.*): now required$/, "! $1៖ ឥឡូវចាំបាច់"],
  [/^! (.*): no longer required$/, "! $1៖ លែងចាំបាច់"],
  [/^~ (.*): type (.*) -> (.*)$/, "~ $1៖ ប្រភេទ $2 -> $3"],
];

/** Ajv (JSON Schema validator) wording inside the problem lines. */
const AJV: Rule[] = [
  [/^must be (string|number|integer|boolean|object|array|null)$/, "ត្រូវតែជា $1"],
  [/^must have required property '(.*)'$/, "ត្រូវមានលក្ខណៈចាំបាច់ '$1'"],
  [/^must NOT have additional properties$/, "មិនត្រូវមានលក្ខណៈបន្ថែមទេ"],
  [/^must be >= (.*)$/, "ត្រូវតែ >= $1"],
  [/^must be <= (.*)$/, "ត្រូវតែ <= $1"],
  [/^must be > (.*)$/, "ត្រូវតែ > $1"],
  [/^must be < (.*)$/, "ត្រូវតែ < $1"],
  [/^must NOT have fewer than (\d+) characters$/, "មិនត្រូវមានតួអក្សរតិចជាង $1 ទេ"],
  [/^must NOT have more than (\d+) characters$/, "មិនត្រូវមានតួអក្សរច្រើនជាង $1 ទេ"],
  [/^must NOT have fewer than (\d+) items$/, "មិនត្រូវមានធាតុតិចជាង $1 ទេ"],
  [/^must NOT have more than (\d+) items$/, "មិនត្រូវមានធាតុច្រើនជាង $1 ទេ"],
  [/^must be equal to one of the allowed values$/, "ត្រូវតែស្មើនឹងតម្លៃមួយក្នុងចំណោមតម្លៃដែលអនុញ្ញាត"],
  [/^must match pattern "(.*)"$/, 'ត្រូវតែត្រូវនឹងលំនាំ "$1"'],
  [/^must match format "(.*)"$/, 'ត្រូវតែត្រូវនឹងទ្រង់ទ្រាយ "$1"'],
  [/^must be multiple of (.*)$/, "ត្រូវតែជាពហុគុណនៃ $1"],
  [/^must NOT have duplicate items.*$/, "មិនត្រូវមានធាតុស្ទួនទេ"],
  [/^must match a schema in (anyOf|oneOf)$/, "ត្រូវតែត្រូវនឹង schema មួយក្នុង $1"],
  [/^must match "then" schema$/, 'ត្រូវតែត្រូវនឹង schema "then"'],
  [/^is not valid$/, "មិនត្រឹមត្រូវ"],
];

function ajvLine(line: string): string | undefined {
  // "<path>  <message>[ (expected t, found u)][: name]"
  const m = /^(\$\S*)  (.*?)(?: \(expected (\S+), found (\S+)\))?(?:: (\S+))?$/s.exec(line);
  if (!m) return undefined;
  const msg = apply(AJV, m[2]);
  if (msg === undefined) return undefined;
  return `${m[1]}  ${msg}${m[3] ? ` (រំពឹងទុក ${m[3]} ប៉ុន្តែឃើញ ${m[4]})` : ""}${m[5] ? `៖ ${m[5]}` : ""}`;
}

function reportLine(line: string): string {
  const direct = apply(LINES, line);
  if (direct !== undefined) return direct;
  const m = /^([A-Z][A-Za-z() 0-9]*): (.*)$/s.exec(line);
  if (m && LABELS[m[1]]) {
    const value = m[1] === "Warning" ? jm(m[2]) : m[2].replace(/\((\d+) bytes\)/, "($1 បៃ)").replace(/^(\d+) bytes$/, "$1 បៃ");
    return `${LABELS[m[1]]}៖ ${value}`;
  }
  return ajvLine(line) ?? line;
}

/** Report files whose lines are fixed words around the visitor's data; every other output (code, JSON, tables of data) is left alone. */
const REPORT_FILES = new Set([
  "validation.txt",
  "size.txt",
  "statistics.txt",
  "key-count.txt",
  "array-count.txt",
  "depth.txt",
  "structure.txt",
  "diff.txt",
  "tree.txt",
  "table.txt",
  "schema-outline.txt",
  "schema-diff.txt",
]);

/** A text report in the page language; unchanged in English. */
export function jr(text: string, filename: string): string {
  if (!khActive() || !REPORT_FILES.has(filename)) return text;
  return text.split("\n").map(reportLine).join("\n");
}
