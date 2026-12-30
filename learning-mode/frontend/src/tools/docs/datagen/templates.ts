/* Documentation templates for Data Generators (EN + KH): one shared base plus a few per-group overrides. `{name}` and `{opts}` are replaced per tool. */
import type { Pair } from "@/tools/client/datagen/core/spec";

export interface GroupTemplate {
  run: Pair;
  bestPractice: Pair;
  errorProblem: Pair;
  errorCause: Pair;
  errorFix: Pair;
  security: Pair;
  compat: readonly (readonly [name: string, support: Pair])[];
  verifyLabel: Pair;
  verifyCommand: string;
}

const WEB: readonly [string, Pair] = [
  "Modern browsers",
  ["Runs fully in the browser, nothing is uploaded.", "ដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករក គ្មានអ្វីត្រូវបានផ្ទុកឡើងទេ។"],
];

export const BASE: GroupTemplate = {
  run: [
    "Press Run: the data is generated in your browser from the seed, so the same options always give the same output.",
    "ចុច Run៖ ទិន្នន័យត្រូវបានបង្កើតក្នុងកម្មវិធីរុករកពីគ្រាប់ពូជ ដូច្នេះជម្រើសដដែលផ្តល់លទ្ធផលដដែលជានិច្ច។",
  ],
  bestPractice: [
    "Pin the seed in tests and bug reports so anyone can reproduce the exact data, and change it on purpose to explore new cases.",
    "ចាក់សោគ្រាប់ពូជក្នុងតេស្ត និងរបាយការណ៍កំហុស ដើម្បីឱ្យអ្នកណាក៏អាចបង្កើតទិន្នន័យដដែល ហើយប្តូរវាដោយចេតនាដើម្បីស្វែងរកករណីថ្មី។",
  ],
  errorProblem: ["The run stops with an error message.", "ការដំណើរការឈប់ជាមួយសារកំហុស។"],
  errorCause: [
    "A value is outside its allowed range, a field name is unknown, or the output would be larger than the 50,000 rows or 5 million characters cap.",
    "តម្លៃមួយនៅក្រៅចន្លោះដែលអនុញ្ញាត ឈ្មោះវាលមិនស្គាល់ ឬលទ្ធផលធំជាងកម្រិត ៥០,០០០ ជួរ ឬ ៥ លានតួអក្សរ។",
  ],
  errorFix: [
    "Check the option ranges in the table above, correct the field list, or lower the count and run again.",
    "ពិនិត្យចន្លោះជម្រើសក្នុងតារាងខាងលើ កែបញ្ជីវាល ឬបន្ថយចំនួន រួចដំណើរការម្តងទៀត។",
  ],
  security: [
    "Output is generated for testing only. It is not random enough for secrets, keys or tokens.",
    "លទ្ធផលត្រូវបានបង្កើតសម្រាប់ការសាកល្បងប៉ុណ្ណោះ។ វាមិនចៃដន្យគ្រប់គ្រាន់សម្រាប់អាថ៌កំបាំង កូនសោ ឬថូខឹនទេ។",
  ],
  compat: [
    WEB,
    [
      "Export formats",
      [
        "JSON, JSON Lines, CSV, TSV, SQL, XML, YAML, TOML, Markdown, HTML table and Excel where the tool offers them.",
        "JSON, JSON Lines, CSV, TSV, SQL, XML, YAML, TOML, Markdown, តារាង HTML និង Excel ក្នុងករណីឧបករណ៍ផ្តល់ជូន។",
      ],
    ],
  ],
  verifyLabel: ["Count the generated records", "រាប់កំណត់ត្រាដែលបានបង្កើត"],
  verifyCommand: 'python3 -c "import json,sys; print(len(json.load(open(sys.argv[1]))))" data.json',
};

const SYN: Pair = [
  "Every record is invented: emails use example domains, phone and account numbers are test formats, and nothing refers to a real person or account.",
  "កំណត់ត្រាទាំងអស់ជាការប្រឌិត៖ អ៊ីមែលប្រើដូមេនឧទាហរណ៍ លេខទូរស័ព្ទ និងលេខគណនីជាទម្រង់សាកល្បង ហើយគ្មានអ្វីសំដៅលើមនុស្ស ឬគណនីពិតទេ។",
];

export const OVERRIDES: Record<string, Partial<GroupTemplate>> = {
  "personal-data-generators": {
    security: SYN,
    bestPractice: [
      "Keep names, ages and dates consistent across tables by generating them once with a seed and reusing the result.",
      "រក្សាឈ្មោះ អាយុ និងកាលបរិច្ឆេទឱ្យស៊ីសង្វាក់គ្នាតាមតារាង ដោយបង្កើតម្តងជាមួយគ្រាប់ពូជ ហើយប្រើលទ្ធផលឡើងវិញ។",
    ],
  },
  "contact-and-address-generators": {
    security: [
      "Emails use example.com, example.org or example.net, which can never receive mail. Phone numbers and addresses are invented formats.",
      "អ៊ីមែលប្រើ example.com, example.org ឬ example.net ដែលមិនអាចទទួលសំបុត្រ។ លេខទូរស័ព្ទ និងអាសយដ្ឋានជាទម្រង់ប្រឌិត។",
    ],
    verifyLabel: ["Check that no email uses a real domain", "ពិនិត្យថាគ្មានអ៊ីមែលប្រើដូមេនពិត"],
    verifyCommand: "grep -E '@' data.csv | grep -Ev '@example\\.(com|org|net)' || echo OK",
  },
  "banking-and-financial-test-data-generators": {
    security: [
      "SYNTHETIC ONLY. Card numbers are published provider test numbers that fail real issuers, IBANs use the unassigned country code ZZ, SWIFT codes start with TEST and account numbers are 000-prefixed test formats. Never use them for real payments.",
      "សំយោគតែប៉ុណ្ណោះ។ លេខកាតជាលេខសាកល្បងដែលក្រុមហ៊ុនបោះពុម្ពផ្សាយ ហើយបរាជ័យនឹងអ្នកចេញកាតពិត IBAN ប្រើកូដប្រទេស ZZ ដែលមិនបានចាត់ចែង កូដ SWIFT ចាប់ផ្តើមដោយ TEST និងលេខគណនីជាទម្រង់សាកល្បងចាប់ផ្តើម ០០០។ កុំប្រើវាសម្រាប់ការទូទាត់ពិតឡើយ។",
    ],
    verifyLabel: ["Verify a card number passes the Luhn check but is a test number", "ផ្ទៀងផ្ទាត់លេខកាតឆ្លងកាត់ Luhn ប៉ុន្តែជាលេខសាកល្បង"],
    verifyCommand:
      'python3 -c "import sys; d=[int(c) for c in sys.argv[1] if c.isdigit()]; print(sum(d[-1::-2])+sum(sum(divmod(2*x,10)) for x in d[-2::-2]))%10==0)" 4242424242424242',
  },
  "healthcare-test-data-generators": {
    security: [
      "SYNTHETIC ONLY. Patients, doctors and records are invented, diagnosis codes use the SYN- prefix and are not ICD codes, and lab values are not medical data. Never use this for clinical decisions.",
      "សំយោគតែប៉ុណ្ណោះ។ អ្នកជំងឺ វេជ្ជបណ្ឌិត និងកំណត់ត្រាជាការប្រឌិត កូដរោគវិនិច្ឆ័យប្រើបុព្វបទ SYN- ហើយមិនមែនជាកូដ ICD ទេ ហើយតម្លៃមន្ទីរពិសោធន៍មិនមែនជាទិន្នន័យវេជ្ជសាស្ត្រទេ។ កុំប្រើសម្រាប់ការសម្រេចចិត្តព្យាបាលឡើយ។",
    ],
  },
  "network-and-infrastructure-data-generators": {
    security: [
      "Addresses come from ranges reserved for documentation (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24, 2001:db8::/32) or private ranges, and hostnames use reserved test names.",
      "អាសយដ្ឋានមកពីជួរដែលបម្រុងទុកសម្រាប់ឯកសារ (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24, 2001:db8::/32) ឬជួរឯកជន ហើយឈ្មោះម៉ាស៊ីនប្រើឈ្មោះសាកល្បងបម្រុង។",
    ],
    verifyLabel: ["Check that an IPv4 address is a documentation address", "ពិនិត្យថាអាសយដ្ឋាន IPv4 ជាអាសយដ្ឋានឯកសារ"],
    verifyCommand: 'python3 -c "import ipaddress,sys; print(ipaddress.ip_address(sys.argv[1]).is_private)" 192.0.2.10',
  },
  "image-file-and-media-data-generators": {
    run: [
      "Press Run: the file is built in your browser and downloaded, nothing is uploaded. Open it with any viewer to check it.",
      "ចុច Run៖ ឯកសារត្រូវបានបង្កើតក្នុងកម្មវិធីរុករក ហើយទាញយក គ្មានអ្វីត្រូវបានផ្ទុកឡើងទេ។ បើកវាដោយកម្មវិធីមើលណាមួយដើម្បីពិនិត្យ។",
    ],
    verifyLabel: ["Check the file type", "ពិនិត្យប្រភេទឯកសារ"],
    verifyCommand: "file test.png",
  },
  "testing-and-edge-case-data-generators": {
    security: [
      "Invalid and security-style strings are inert test inputs. Use them only against your own applications and test environments.",
      "ខ្សែអក្សរមិនត្រឹមត្រូវ និងបែបសុវត្ថិភាពគឺជាធាតុចូលសាកល្បងដែលមិនបង្កគ្រោះថ្នាក់។ ប្រើវាតែជាមួយកម្មវិធី និងបរិស្ថានសាកល្បងរបស់អ្នកប៉ុណ្ណោះ។",
    ],
  },
  "programming-and-integration": {
    run: [
      "Press Run: the code is generated in your browser and is ready to paste into your project. Install the named library first.",
      "ចុច Run៖ កូដត្រូវបានបង្កើតក្នុងកម្មវិធីរុករក ហើយរួចរាល់សម្រាប់បិទភ្ជាប់ក្នុងគម្រោងរបស់អ្នក។ ដំឡើងបណ្ណាល័យដែលបានដាក់ឈ្មោះជាមុន។",
    ],
    verifyLabel: ["Compile or run the generated file in your project", "ចងក្រង ឬដំណើរការឯកសារដែលបានបង្កើតក្នុងគម្រោងរបស់អ្នក"],
    verifyCommand: "# build and run the generated file with your toolchain",
  },
  "learning-and-references": {
    run: [
      "Press Run to show the reference in English or Khmer, then copy it or download it as Markdown, text or JSON.",
      "ចុច Run ដើម្បីបង្ហាញឯកសារយោងជាភាសាអង់គ្លេស ឬខ្មែរ រួចចម្លង ឬទាញយកជា Markdown អត្ថបទ ឬ JSON។",
    ],
    verifyLabel: ["Open the original specification", "បើកលក្ខណៈបច្ចេកទេសដើម"],
    verifyCommand: "# read the linked specification under Links",
  },
  "custom-dataset-and-bulk-generation": {
    bestPractice: [
      "Preview a small dataset first, then raise the count. Keep column names stable so exports and imports stay compatible.",
      "មើលសំណុំទិន្នន័យតូចជាមុន រួចបង្កើនចំនួន។ រក្សាឈ្មោះជួរឈរឱ្យថេរ ដើម្បីឱ្យការនាំចេញ និងនាំចូលនៅត្រូវគ្នា។",
    ],
  },
};

export const templateFor = (group: string): GroupTemplate => ({ ...BASE, ...(OVERRIDES[group] ?? {}) });
