/* Per-group documentation templates (EN + KH). `{name}` and `{opts}` are replaced per tool so every section stays tool-specific. */
import type { Pair } from "@/tools/client/uuid/core/spec";

export interface GroupTemplate {
  /** Second step: what Run does for this family. */
  run: Pair;
  bestPractice: Pair;
  errorProblem: Pair;
  errorCause: Pair;
  errorFix: Pair;
  /** Family-wide security / honesty note appended to the tool's own limit. */
  security: Pair;
  /** Compatibility rows: name plus support text. */
  compat: readonly (readonly [name: string, support: Pair])[];
  verifyLabel: Pair;
  verifyCommand: string;
}

const RFC: readonly [string, Pair] = [
  "RFC 9562 (2024)",
  ["Followed for layout, version and variant bits.", "អនុវត្តតាមរចនាសម្ព័ន្ធ ចំណុចកំណែ និង variant។"],
];
const WEB: readonly [string, Pair] = [
  "Browsers with Web Crypto",
  ["Needs crypto.getRandomValues (all current browsers).", "ត្រូវការ crypto.getRandomValues (កម្មវិធីរុករកទាន់សម័យទាំងអស់)។"],
];

export const TEMPLATES: Record<string, GroupTemplate> = {
  "uuid-generators": {
    run: [
      "Press Run: random bits come from crypto.getRandomValues and time from your device clock, nothing is sent anywhere.",
      "ចុច Run៖ ប៊ីតចៃដន្យមកពី crypto.getRandomValues ហើយពេលវេលាមកពីនាឡិកាឧបករណ៍ គ្មានអ្វីត្រូវបានផ្ញើចេញទេ។",
    ],
    bestPractice: [
      "Store UUIDs in a native uuid or binary(16) column, not in text, and pick the version for the job (v4 random, v7 time-ordered).",
      "ផ្ទុក UUID ក្នុងជួរ uuid ឬ binary(16) ដើម កុំប្រើអត្ថបទ ហើយជ្រើសកំណែតាមការប្រើប្រាស់ (v4 ចៃដន្យ v7 តាមលំដាប់ពេល)។",
    ],
    errorProblem: ["The count is rejected.", "ចំនួនត្រូវបានបដិសេធ។"],
    errorCause: [
      "The count is below 1 or above the 100,000 cap that keeps the tab responsive.",
      "ចំនួនតិចជាង ១ ឬលើសកម្រិត ១០០,០០០ ដែលរក្សាទំព័រឱ្យដំណើរការរលូន។",
    ],
    errorFix: ["Use a count between 1 and 100,000, or run the tool several times.", "ប្រើចំនួនពី ១ ដល់ ១០០,០០០ ឬដំណើរការឧបករណ៍ច្រើនដង។"],
    security: [
      "UUIDs identify records, they are not secrets or access tokens; random versions make a clash extremely unlikely but never impossible.",
      "UUID គឺសម្រាប់កំណត់អត្តសញ្ញាណកំណត់ត្រា មិនមែនសម្ងាត់ ឬ token ទេ; កំណែចៃដន្យធ្វើឱ្យការបុកគ្នាមិនទំនងខ្លាំង ប៉ុន្តែមិនមែនមិនអាចទៅរួចទេ។",
    ],
    compat: [
      RFC,
      WEB,
      ["PostgreSQL, MySQL, SQL Server, Oracle", ["Values load into native UUID or binary columns.", "តម្លៃអាចដាក់ក្នុងជួរ UUID ឬ binary ដើម។"]],
    ],
    verifyLabel: ["Check version and variant with Python", "ពិនិត្យកំណែ និង variant ដោយ Python"],
    verifyCommand: 'python3 -c "import uuid,sys; u=uuid.UUID(sys.argv[1]); print(u.version, u.variant)" <uuid>',
  },
  "uuid-validation-and-analysis": {
    run: [
      "Press Run: the text is parsed locally against the RFC 9562 layout and the findings are listed.",
      "ចុច Run៖ អត្ថបទត្រូវបានញែកក្នុងកុំព្យូទ័រតាមរចនាសម្ព័ន្ធ RFC 9562 ហើយលទ្ធផលត្រូវបានរាយ។",
    ],
    bestPractice: [
      "Validate untrusted UUIDs at the edge of your API and treat a syntactically valid UUID as nothing more than well-formed.",
      "ផ្ទៀងផ្ទាត់ UUID ដែលមិនទុកចិត្តនៅមាត់ទ្វារ API ហើយចាត់ទុក UUID ត្រឹមត្រូវតាមវាក្យសម្ព័ន្ធថាគ្រាន់តែមានទម្រង់ត្រឹមត្រូវប៉ុណ្ណោះ។",
    ],
    errorProblem: ["A value is reported as invalid.", "តម្លៃត្រូវបានរាយការណ៍ថាមិនត្រឹមត្រូវ។"],
    errorCause: [
      "It is not 32 hex digits in the 8-4-4-4-12, braced, urn:uuid: or compact form.",
      "វាមិនមែនជាខ្ទង់ hex ចំនួន ៣២ ក្នុងទម្រង់ 8-4-4-4-12 វង់ក្រចក urn:uuid: ឬបង្រួមទេ។",
    ],
    errorFix: ["Remove stray characters and check for a missing or extra digit.", "លុបតួអក្សរលើស ហើយពិនិត្យថាមានខ្ទង់ខ្វះ ឬលើសឬអត់។"],
    security: [
      "A version or timestamp inside a UUID is a claim in the bytes, not proof of who created it or when.",
      "កំណែ ឬពេលវេលាក្នុង UUID គ្រាន់តែជាការអះអាងក្នុងបៃ មិនមែនភស្តុតាងនៃអ្នកបង្កើត ឬពេលវេលាពិតទេ។",
    ],
    compat: [
      RFC,
      ["RFC 4122 UUIDs", ["Versions 1 to 5 stay valid under RFC 9562.", "កំណែ ១ ដល់ ៥ នៅតែមានសុពលភាពក្រោម RFC 9562។"]],
      [
        "Microsoft GUIDs",
        ["Mixed-endian byte order is documented in the conversion tools.", "លំដាប់បៃ mixed-endian ត្រូវបានពន្យល់ក្នុងឧបករណ៍បម្លែង។"],
      ],
    ],
    verifyLabel: ["Parse with Python", "ញែកដោយ Python"],
    verifyCommand: 'python3 -c "import uuid,sys; print(repr(uuid.UUID(sys.argv[1])))" <uuid>',
  },
  "uuid-conversion": {
    run: [
      "Press Run: every value is converted byte for byte, so the original can always be recovered with the reverse tool.",
      "ចុច Run៖ តម្លៃនីមួយៗត្រូវបានបម្លែងបៃទៅបៃ ដូច្នេះអាចស្តារដើមវិញបានជានិច្ចដោយឧបករណ៍បញ្ច្រាស។",
    ],
    bestPractice: [
      "Round-trip a sample value through both directions before changing stored data, and keep the byte order explicit.",
      "សាកល្បងបម្លែងតម្លៃគំរូទាំងពីរទិសមុនប្តូរទិន្នន័យដែលរក្សាទុក ហើយបញ្ជាក់លំដាប់បៃឱ្យច្បាស់។",
    ],
    errorProblem: ["The input cannot be converted.", "មិនអាចបម្លែងទិន្នន័យបញ្ចូលបានទេ។"],
    errorCause: [
      "The text is not a valid value for the source format (wrong length, characters or checksum).",
      "អត្ថបទមិនមែនជាតម្លៃត្រឹមត្រូវសម្រាប់ទម្រង់ប្រភពទេ (ប្រវែង តួអក្សរ ឬ checksum ខុស)។",
    ],
    errorFix: [
      "Check the source format, the byte order option and that the whole value was pasted.",
      "ពិនិត្យទម្រង់ប្រភព ជម្រើសលំដាប់បៃ និងថាបានបិទភ្ជាប់តម្លៃទាំងមូល។",
    ],
    security: [
      "Encodings such as Base64 or Base58 only change how the bytes are written; they add no secrecy.",
      "ការអ៊ិនកូដដូចជា Base64 ឬ Base58 គ្រាន់តែប្តូរវិធីសរសេរបៃ មិនបន្ថែមភាពសម្ងាត់ទេ។",
    ],
    compat: [
      RFC,
      [
        "Base64 RFC 4648, Base58 Bitcoin alphabet, Base62 0-9A-Za-z",
        ["Standard alphabets, no custom variants unless stated.", "អក្ខរក្រមស្តង់ដារ គ្មានវ៉ារ្យ៉ង់ផ្ទាល់ខ្លួនលុះត្រាតែបញ្ជាក់។"],
      ],
    ],
    verifyLabel: ["Round-trip check with Python", "ពិនិត្យបម្លែងទៅមកដោយ Python"],
    verifyCommand: 'python3 -c "import uuid,base64,sys; u=uuid.UUID(sys.argv[1]); print(base64.b64encode(u.bytes).decode())" <uuid>',
  },
  "distributed-id-generators": {
    run: [
      "Press Run: the ID is built from the device clock and crypto.getRandomValues using the published layout.",
      "ចុច Run៖ លេខសម្គាល់ត្រូវបានបង្កើតពីនាឡិកាឧបករណ៍ និង crypto.getRandomValues តាមរចនាសម្ព័ន្ធដែលបានបោះពុម្ព។",
    ],
    bestPractice: [
      "Give every generator process its own worker id and keep clocks synchronised; a browser-generated ID is not coordinated with your servers.",
      "ផ្តល់ worker id ផ្ទាល់ខ្លួនដល់ដំណើរការបង្កើតនីមួយៗ និងរក្សានាឡិកាឱ្យស៊ីគ្នា; លេខសម្គាល់ដែលបង្កើតក្នុងកម្មវិធីរុករកមិនត្រូវបានសម្របសម្រួលជាមួយម៉ាស៊ីនមេរបស់អ្នកទេ។",
    ],
    errorProblem: ["Generation stops with an option error.", "ការបង្កើតឈប់ដោយមានកំហុសជម្រើស។"],
    errorCause: [
      "A worker, datacenter, epoch or length value is outside the range the layout allows.",
      "តម្លៃ worker datacenter epoch ឬប្រវែងនៅក្រៅជួរដែលរចនាសម្ព័ន្ធអនុញ្ញាត។",
    ],
    errorFix: ["Use values inside the stated minimum and maximum of each field.", "ប្រើតម្លៃក្នុងអប្បបរមា និងអតិបរមាដែលបានបញ្ជាក់នៃវាលនីមួយៗ។"],
    security: [
      "Generated IDs are not guaranteed unique: uniqueness depends on randomness, clocks and the worker ids you assign.",
      "លេខសម្គាល់ដែលបានបង្កើតមិនធានាភាពមិនស្ទួនទេ៖ ភាពមិនស្ទួនអាស្រ័យលើភាពចៃដន្យ នាឡិកា និង worker id ដែលអ្នកកំណត់។",
    ],
    compat: [
      WEB,
      [
        "Published specifications",
        ["Layouts follow the project specification linked below.", "រចនាសម្ព័ន្ធតាមការបញ្ជាក់គម្រោងដែលបានភ្ជាប់ខាងក្រោម។"],
      ],
    ],
    verifyLabel: ["Decode with the matching decoder tool", "ឌិកូដដោយឧបករណ៍ឌិកូដដែលត្រូវគ្នា"],
    verifyCommand: 'node -e "console.log(process.version)"',
  },
  "distributed-id-validation-and-analysis": {
    run: [
      "Press Run: the value is checked against the published layout and the embedded fields are decoded locally.",
      "ចុច Run៖ តម្លៃត្រូវបានពិនិត្យតាមរចនាសម្ព័ន្ធដែលបានបោះពុម្ព ហើយវាលដែលបង្កប់ត្រូវបានឌិកូដក្នុងកុំព្យូទ័រ។",
    ],
    bestPractice: [
      "Decode IDs only for debugging and analytics; never let clients rely on a timestamp or worker id embedded in an ID.",
      "ឌិកូដលេខសម្គាល់សម្រាប់ debug និងវិភាគប៉ុណ្ណោះ; កុំឱ្យម៉ាស៊ីនកូនពឹងផ្អែកលើពេលវេលា ឬ worker id ដែលបង្កប់ក្នុងលេខសម្គាល់។",
    ],
    errorProblem: ["The ID is reported as invalid.", "លេខសម្គាល់ត្រូវបានរាយការណ៍ថាមិនត្រឹមត្រូវ។"],
    errorCause: ["The length, alphabet, prefix or checksum does not match the format.", "ប្រវែង អក្ខរក្រម បុព្វបទ ឬ checksum មិនត្រូវនឹងទម្រង់។"],
    errorFix: [
      "Check the format with the format detector and the exact epoch or layout options.",
      "ពិនិត្យទម្រង់ដោយឧបករណ៍ស្គាល់ទម្រង់ និងជម្រើស epoch ឬរចនាសម្ព័ន្ធឱ្យច្បាស់។",
    ],
    security: [
      "A decoded timestamp or worker id is information read from the bytes, it does not prove the ID was issued by anyone.",
      "ពេលវេលា ឬ worker id ដែលឌិកូដគឺជាព័ត៌មានអានពីបៃ មិនបញ្ជាក់ថាមាននរណាម្នាក់ចេញលេខសម្គាល់នោះទេ។",
    ],
    compat: [
      [
        "Published specifications",
        ["Decoding follows the project specification linked below.", "ការឌិកូដតាមការបញ្ជាក់គម្រោងដែលបានភ្ជាប់ខាងក្រោម។"],
      ],
    ],
    verifyLabel: ["Cross-check with a second implementation", "ផ្ទៀងផ្ទាត់ជាមួយការអនុវត្តទីពីរ"],
    verifyCommand: 'node -e "console.log(new Date(Number(process.argv[1])).toISOString())" <unix-ms>',
  },
  "random-id-generators": {
    run: [
      "Press Run: characters are drawn without bias from crypto.getRandomValues, so every allowed character is equally likely.",
      "ចុច Run៖ តួអក្សរត្រូវបានជ្រើសដោយគ្មានភាពលម្អៀងពី crypto.getRandomValues ដូច្នេះតួអក្សរដែលអនុញ្ញាតទាំងអស់មានឱកាសស្មើគ្នា។",
    ],
    bestPractice: [
      "Choose the length from the number of IDs you expect, using the collision calculator, and never reuse short IDs as secrets.",
      "ជ្រើសប្រវែងតាមចំនួនលេខសម្គាល់ដែលរំពឹង ដោយប្រើម៉ាស៊ីនគណនាការបុកគ្នា ហើយកុំប្រើលេខសម្គាល់ខ្លីជាសម្ងាត់។",
    ],
    errorProblem: ["Generation fails with a length or alphabet error.", "ការបង្កើតបរាជ័យដោយមានកំហុសប្រវែង ឬអក្ខរក្រម។"],
    errorCause: [
      "The alphabet has fewer than 2 distinct characters or the length is outside the allowed range.",
      "អក្ខរក្រមមានតួអក្សរខុសគ្នាតិចជាង ២ ឬប្រវែងនៅក្រៅជួរអនុញ្ញាត។",
    ],
    errorFix: ["Provide at least two distinct characters and a length within the limits.", "ផ្តល់តួអក្សរខុសគ្នាយ៉ាងតិចពីរ និងប្រវែងក្នុងកម្រិតអនុញ្ញាត។"],
    security: [
      "Random IDs are not guaranteed unique; the entropy line shows how many bits each value carries.",
      "លេខសម្គាល់ចៃដន្យមិនធានាភាពមិនស្ទួនទេ; បន្ទាត់ entropy បង្ហាញចំនួនប៊ីតក្នុងតម្លៃនីមួយៗ។",
    ],
    compat: [WEB],
    verifyLabel: ["Count distinct values with sort and uniq", "រាប់តម្លៃខុសគ្នាដោយ sort និង uniq"],
    verifyCommand: "sort ids.txt | uniq -d",
  },
  "sequential-and-business-id-generators": {
    run: [
      "Press Run: numbers and dates are formatted locally from your template, starting at the value you give.",
      "ចុច Run៖ លេខ និងកាលបរិច្ឆេទត្រូវបានធ្វើទ្រង់ទ្រាយក្នុងកុំព្យូទ័រតាមគំរូរបស់អ្នក ចាប់ពីតម្លៃដែលអ្នកផ្តល់។",
    ],
    bestPractice: [
      "Let one authoritative service or database sequence issue business numbers in production; use this tool for samples, tests and migrations.",
      "ឱ្យសេវាកម្មតែមួយ ឬ sequence មូលដ្ឋានទិន្នន័យចេញលេខអាជីវកម្មក្នុងផលិតកម្ម; ប្រើឧបករណ៍នេះសម្រាប់គំរូ តេស្ត និងការផ្លាស់ប្តូរទិន្នន័យ។",
    ],
    errorProblem: ["The numbers start or end unexpectedly.", "លេខចាប់ផ្តើម ឬបញ្ចប់ដោយមិនរំពឹងទុក។"],
    errorCause: [
      "Start, step, padding or the date part was set differently from what you expected.",
      "ការចាប់ផ្តើម ជំហាន ការបំពេញសូន្យ ឬផ្នែកកាលបរិច្ឆេទត្រូវបានកំណត់ខុសពីការរំពឹង។",
    ],
    errorFix: [
      "Re-check start, step and padding, and use the fixed date option for reproducible output.",
      "ពិនិត្យការចាប់ផ្តើម ជំហាន និងការបំពេញសូន្យ ហើយប្រើជម្រើសកាលបរិច្ឆេទថេរសម្រាប់លទ្ធផលដដែលៗ។",
    ],
    security: [
      "Numbers made in a browser are not coordinated across users or sessions, so they are not guaranteed unique and must not be treated as issued numbers.",
      "លេខដែលបង្កើតក្នុងកម្មវិធីរុករកមិនត្រូវបានសម្របសម្រួលរវាងអ្នកប្រើ ឬសម័យទេ ដូច្នេះមិនធានាភាពមិនស្ទួន ហើយមិនត្រូវចាត់ទុកជាលេខដែលបានចេញជាផ្លូវការទេ។",
    ],
    compat: [
      ["Text templates", ["Works with any system that accepts plain text identifiers.", "ដំណើរការជាមួយប្រព័ន្ធណាដែលទទួលលេខសម្គាល់ជាអត្ថបទធម្មតា។"]],
    ],
    verifyLabel: ["Check ordering with sort", "ពិនិត្យលំដាប់ដោយ sort"],
    verifyCommand: "sort -c ids.txt && echo sorted",
  },
  "database-id-tools": {
    run: [
      "Press Run: SQL is built with the dialect quoting rules of the SQL Tools core, and nothing is executed.",
      "ចុច Run៖ SQL ត្រូវបានបង្កើតតាមច្បាប់សម្រង់ dialect នៃស្នូល SQL Tools ហើយគ្មានអ្វីត្រូវបានដំណើរការទេ។",
    ],
    bestPractice: [
      "Review the generated SQL, run it in a transaction on a copy first, and prefer native UUID types over text.",
      "ពិនិត្យ SQL ដែលបានបង្កើត ដំណើរការក្នុង transaction លើច្បាប់ចម្លងជាមុន ហើយចូលចិត្តប្រភេទ UUID ដើមជាងអត្ថបទ។",
    ],
    errorProblem: ["The generated SQL fails on your database.", "SQL ដែលបានបង្កើតបរាជ័យលើមូលដ្ឋានទិន្នន័យរបស់អ្នក។"],
    errorCause: [
      "The chosen dialect or version differs from the server, or an object name already exists.",
      "dialect ឬកំណែដែលបានជ្រើសខុសពីម៉ាស៊ីនមេ ឬឈ្មោះវត្ថុមានរួចហើយ។",
    ],
    errorFix: [
      "Pick the dialect that matches the server and rename or drop the clashing object deliberately.",
      "ជ្រើស dialect ដែលត្រូវនឹងម៉ាស៊ីនមេ ហើយប្តូរឈ្មោះ ឬលុបវត្ថុដែលជាន់គ្នាដោយចេតនា។",
    ],
    security: [
      "Names are quoted and values escaped, but always review SQL before running it against real data.",
      "ឈ្មោះត្រូវបានដាក់សញ្ញាសម្រង់ ហើយតម្លៃត្រូវបាន escape ប៉ុន្តែត្រូវពិនិត្យ SQL ជានិច្ចមុនដំណើរការលើទិន្នន័យពិត។",
    ],
    compat: [
      [
        "PostgreSQL 14-17, MySQL 8, MariaDB 10.7+, SQL Server 2019+, Oracle 19c+, SQLite 3.35+",
        ["Syntax is dialect specific and noted in the output.", "វាក្យសម្ព័ន្ធអាស្រ័យ dialect ហើយបានកត់សម្គាល់ក្នុងលទ្ធផល។"],
      ],
    ],
    verifyLabel: ["Dry-run in PostgreSQL inside a rolled back transaction", "សាកល្បងក្នុង PostgreSQL ដោយ transaction ដែល rollback"],
    verifyCommand: 'psql -v ON_ERROR_STOP=1 -c "BEGIN; \\i generated.sql; ROLLBACK;"',
  },
  "barcode-and-standard-identifiers": {
    run: [
      "Press Run: the check digit is computed with the published algorithm and the number is validated locally.",
      "ចុច Run៖ ខ្ទង់ត្រួតពិនិត្យត្រូវបានគណនាតាមក្បួនដែលបានបោះពុម្ព ហើយលេខត្រូវបានផ្ទៀងផ្ទាត់ក្នុងកុំព្យូទ័រ។",
    ],
    bestPractice: [
      "Use generated numbers only as syntactically valid test data; real GTINs, ISBNs and ISSNs must be assigned by GS1, an ISBN agency or the ISSN network.",
      "ប្រើលេខដែលបានបង្កើតជាទិន្នន័យតេស្តត្រឹមត្រូវតាមវាក្យសម្ព័ន្ធប៉ុណ្ណោះ; GTIN ISBN និង ISSN ពិតត្រូវបានចេញដោយ GS1 ទីភ្នាក់ងារ ISBN ឬបណ្តាញ ISSN។",
    ],
    errorProblem: ["A number is reported as invalid.", "លេខត្រូវបានរាយការណ៍ថាមិនត្រឹមត្រូវ។"],
    errorCause: ["The length is wrong or the check digit does not match the digits before it.", "ប្រវែងខុស ឬខ្ទង់ត្រួតពិនិត្យមិនត្រូវនឹងខ្ទង់ខាងមុខ។"],
    errorFix: [
      "Re-enter the digits without spaces or hyphens and compare with the computed check digit.",
      "បញ្ចូលខ្ទង់ឡើងវិញដោយគ្មានចន្លោះ ឬសញ្ញាដក ហើយប្រៀបធៀបនឹងខ្ទង់ត្រួតពិនិត្យដែលបានគណនា។",
    ],
    security: [
      "A number that passes the check digit is well-formed, not registered or owned by anyone; a check digit catches typing slips, not forgery.",
      "លេខដែលជាប់ខ្ទង់ត្រួតពិនិត្យមានទម្រង់ត្រឹមត្រូវ មិនមែនបានចុះបញ្ជី ឬមានម្ចាស់ទេ; ខ្ទង់ត្រួតពិនិត្យចាប់បានតែកំហុសវាយ មិនមែនការក្លែងបន្លំទេ។",
    ],
    compat: [
      [
        "GS1 General Specifications, ISO 2108, ISO 3297, ISO/IEC 7812",
        ["Check digit rules follow the published standards.", "ច្បាប់ខ្ទង់ត្រួតពិនិត្យតាមស្តង់ដារដែលបានបោះពុម្ព។"],
      ],
    ],
    verifyLabel: ["Recompute the check digit with Python", "គណនាខ្ទង់ត្រួតពិនិត្យឡើងវិញដោយ Python"],
    verifyCommand:
      'python3 -c "import sys; d=[int(c) for c in sys.argv[1]]; print((10-sum(x*(3 if i%2==0 else 1) for i,x in enumerate(reversed(d)))%10)%10)" <digits-without-check-digit>',
  },
  "bulk-generation-and-processing": {
    run: [
      "Press Run: the list is processed in chunks so the tab stays responsive, up to 100,000 items per run.",
      "ចុច Run៖ បញ្ជីត្រូវបានដំណើរការជាដុំៗ ដើម្បីឱ្យទំព័ររក្សាភាពរលូន រហូតដល់ ១០០,០០០ ធាតុក្នុងមួយដង។",
    ],
    bestPractice: [
      "Keep a copy of the original list and compare counts before and after every bulk step.",
      "រក្សាច្បាប់ចម្លងបញ្ជីដើម ហើយប្រៀបធៀបចំនួនមុន និងក្រោយជំហានជាបណ្តុំនីមួយៗ។",
    ],
    errorProblem: ["The list is truncated or rejected.", "បញ្ជីត្រូវបានកាត់ ឬបដិសេធ។"],
    errorCause: [
      "More than 100,000 items, a line longer than 4,096 characters or input beyond the size cap.",
      "ធាតុលើស ១០០,០០០ បន្ទាត់វែងជាង ៤,០៩៦ តួអក្សរ ឬទិន្នន័យលើសកម្រិតទំហំ។",
    ],
    errorFix: ["Split the list with the splitter tool and process the parts one by one.", "បំបែកបញ្ជីដោយឧបករណ៍បំបែក ហើយដំណើរការផ្នែកនីមួយៗម្តងមួយ។"],
    security: [
      "Everything stays in your browser; lists are never uploaded, but exported files contain your IDs in clear text.",
      "អ្វីៗនៅក្នុងកម្មវិធីរុករករបស់អ្នក; បញ្ជីមិនត្រូវបានផ្ទុកឡើងទេ ប៉ុន្តែឯកសារនាំចេញមានលេខសម្គាល់ជាអត្ថបទធម្មតា។",
    ],
    compat: [
      [
        "CSV RFC 4180, JSON RFC 8259, XLSX",
        ["Exports open in common spreadsheet and database tools.", "ការនាំចេញបើកបានក្នុងឧបករណ៍តារាងគណនា និងមូលដ្ឋានទិន្នន័យទូទៅ។"],
      ],
    ],
    verifyLabel: ["Count lines and duplicates", "រាប់បន្ទាត់ និងតម្លៃស្ទួន"],
    verifyCommand: "wc -l ids.txt && sort ids.txt | uniq -d | wc -l",
  },
  "programming-and-integration": {
    run: [
      "Press Run: code is generated from fixed templates with every option escaped for the target language.",
      "ចុច Run៖ កូដត្រូវបានបង្កើតពីគំរូថេរ ដោយជម្រើសនីមួយៗត្រូវបាន escape សម្រាប់ភាសាគោលដៅ។",
    ],
    bestPractice: [
      "Read the generated code, pin library versions and add a unit test that checks the version and variant of one generated value.",
      "អានកូដដែលបានបង្កើត ចាក់សោកំណែបណ្ណាល័យ ហើយបន្ថែមតេស្តឯកតាដែលពិនិត្យកំណែ និង variant នៃតម្លៃមួយ។",
    ],
    errorProblem: ["The generated code does not compile.", "កូដដែលបានបង្កើតមិនអាច compile បាន។"],
    errorCause: [
      "The project uses a different language level, library version or package name than the template assumes.",
      "គម្រោងប្រើកម្រិតភាសា កំណែបណ្ណាល័យ ឬឈ្មោះ package ខុសពីគំរូសន្មត។",
    ],
    errorFix: [
      "Adjust the package, class name and imports to your project and update the library version.",
      "កែ package ឈ្មោះ class និង imports ឱ្យត្រូវគម្រោង ហើយធ្វើបច្ចុប្បន្នភាពកំណែបណ្ណាល័យ។",
    ],
    security: [
      "Identifiers in generated code are validated and escaped; never place real secrets in names or comments of generated code.",
      "អត្តសញ្ញាណក្នុងកូដដែលបានបង្កើតត្រូវបានផ្ទៀងផ្ទាត់ និង escape; កុំដាក់សម្ងាត់ពិតក្នុងឈ្មោះ ឬមតិយោបល់នៃកូដ។",
    ],
    compat: [
      [
        "Java 17+, Node.js 18+, Python 3.9+, .NET 8, Go 1.21+, Rust stable, PHP 8, Ruby 3, Swift 5, Dart 3",
        ["Templates target current long-term-support releases.", "គំរូផ្តោតលើកំណែគាំទ្របន្តវែងបច្ចុប្បន្ន។"],
      ],
    ],
    verifyLabel: ["Compile or run the snippet in your toolchain", "Compile ឬដំណើរការកូដនៅក្នុង toolchain របស់អ្នក"],
    verifyCommand: "node --check generated.js",
  },
  "learning-and-references": {
    run: [
      "Press Run: the offline reference is filtered by your search words, in the language of the page.",
      "ចុច Run៖ ឯកសារយោងក្នុងកុំព្យូទ័រត្រូវបានត្រងតាមពាក្យស្វែងរករបស់អ្នក តាមភាសានៃទំព័រ។",
    ],
    bestPractice: [
      "Confirm version-specific details in the linked primary specification before relying on them in production.",
      "បញ្ជាក់ព័ត៌មានលម្អិតតាមកំណែក្នុងការបញ្ជាក់ដើមដែលបានភ្ជាប់មុនពឹងផ្អែកក្នុងផលិតកម្ម។",
    ],
    errorProblem: ["The search returns no entries.", "ការស្វែងរកមិនឃើញធាតុណាមួយទេ។"],
    errorCause: ["The search words do not appear in any entry.", "ពាក្យស្វែងរកមិនមានក្នុងធាតុណាមួយទេ។"],
    errorFix: ["Clear the search box or try a shorter word.", "សម្អាតប្រអប់ស្វែងរក ឬសាកល្បងពាក្យខ្លីជាងនេះ។"],
    security: [
      "References summarise public specifications and may lag behind them; the linked primary source is authoritative.",
      "ឯកសារយោងសង្ខេបការបញ្ជាក់សាធារណៈ ហើយអាចយឺតជាង; ប្រភពដើមដែលបានភ្ជាប់ជាប្រភពផ្លូវការ។",
    ],
    compat: [["Offline", ["Works without a network connection.", "ដំណើរការដោយគ្មានអ៊ីនធឺណិត។"]]],
    verifyLabel: ["Open the primary specification", "បើកការបញ្ជាក់ដើម"],
    verifyCommand: "curl -sI https://www.rfc-editor.org/rfc/rfc9562 | head -n 1",
  },
};
