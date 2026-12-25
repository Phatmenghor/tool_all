/* Per-group bilingual texts: how the tool is used and what its honest limit is. Tools fill {name} into the overview. */
import type { Pair } from "./spec";

export interface GroupText {
  use: Pair;
  limit: Pair;
  /** Tools of this group print the synthetic-data notice. */
  synthetic?: boolean;
}

const SEED: Pair = [
  "Output is pseudo-random and reproducible from the seed; it is not suitable for passwords, keys or any security purpose.",
  "លទ្ធផលជាចៃដន្យសិប្បនិម្មិត និងអាចធ្វើឡើងវិញពីគ្រាប់ពូជ មិនសមស្របសម្រាប់ពាក្យសម្ងាត់ សោ ឬគោលបំណងសុវត្ថិភាពទេ។",
];
const PEOPLE: Pair = [
  "Every person, name, address and contact is invented; emails use reserved example domains and phone numbers are not checked against real subscribers. Never treat a value as a real identity.",
  "មនុស្ស ឈ្មោះ អាសយដ្ឋាន និងទំនាក់ទំនងទាំងអស់ត្រូវបានប្រឌិត; អ៊ីមែលប្រើដូមេនគំរូដែលបានបម្រុង ហើយលេខទូរស័ព្ទមិនត្រូវបានផ្ទៀងផ្ទាត់នឹងអ្នកជាវពិតទេ។ កុំចាត់ទុកតម្លៃណាមួយថាជាអត្តសញ្ញាណពិតឡើយ។",
];

export const GROUP_TEXT: Record<string, GroupText> = {
  "random-data-generators": {
    use: [
      "you need repeatable random values or records for tests, demos and prototypes.",
      "អ្នកត្រូវការតម្លៃ ឬកំណត់ត្រាចៃដន្យដែលអាចធ្វើឡើងវិញសម្រាប់ការសាកល្បង ការបង្ហាញ និងគំរូ។",
    ],
    limit: SEED,
  },
  "personal-data-generators": {
    use: [
      "you need believable but fictional people, names and profiles for forms, demos and test databases.",
      "អ្នកត្រូវការមនុស្ស ឈ្មោះ និងប្រវត្តិរូបប្រឌិតដែលមើលទៅដូចពិត សម្រាប់ទម្រង់បែបបទ ការបង្ហាញ និងមូលដ្ឋានទិន្នន័យសាកល្បង។",
    ],
    limit: PEOPLE,
    synthetic: true,
  },
  "contact-and-address-generators": {
    use: [
      "you need fake emails, phone numbers and addresses (Cambodian or international) to fill forms and test validators.",
      "អ្នកត្រូវការអ៊ីមែល លេខទូរស័ព្ទ និងអាសយដ្ឋានក្លែងក្លាយ (កម្ពុជា ឬអន្តរជាតិ) ដើម្បីបំពេញទម្រង់ និងសាកល្បងអ្នកផ្ទៀងផ្ទាត់។",
    ],
    limit: PEOPLE,
    synthetic: true,
  },
  "text-and-content-generators": {
    use: [
      "you need placeholder words, sentences, titles or markup to fill layouts and test text handling.",
      "អ្នកត្រូវការពាក្យ ប្រយោគ ចំណងជើង ឬ markup តំណាង ដើម្បីបំពេញប្លង់ និងសាកល្បងការដោះស្រាយអត្ថបទ។",
    ],
    limit: [
      "The text is assembled from small word banks, so it is meaningless filler and not suitable for real content or SEO.",
      "អត្ថបទត្រូវបានផ្គុំពីបណ្តុំពាក្យតូចៗ ដូច្នេះជាអត្ថបទបំពេញគ្មានន័យ មិនសមស្របសម្រាប់មាតិកាពិត ឬ SEO ទេ។",
    ],
  },
  "date-and-time-generators": {
    use: [
      "you need dates, times, timestamps, ranges and schedules for tests and sample data.",
      "អ្នកត្រូវការកាលបរិច្ឆេទ ម៉ោង ត្រាពេលវេលា ជួរ និងកាលវិភាគសម្រាប់ការសាកល្បង និងទិន្នន័យគំរូ។",
    ],
    limit: [
      "Dates are generated around a fixed anchor (2026-01-01 UTC by default) so a seed reproduces exactly; set the anchor option to move them.",
      "កាលបរិច្ឆេទត្រូវបានបង្កើតជុំវិញចំណុចយោងថេរ (២០២៦-០១-០១ UTC តាមលំនាំដើម) ដើម្បីឱ្យគ្រាប់ពូជផលិតលទ្ធផលដដែល; កំណត់ជម្រើស anchor ដើម្បីផ្លាស់ទី។",
    ],
  },
  "structured-data-generators": {
    use: [
      "you need sample JSON, XML, YAML, TOML, CSV, tables, trees or graphs in the exact shape your code expects.",
      "អ្នកត្រូវការគំរូ JSON XML YAML TOML CSV តារាង ដើមឈើ ឬក្រាហ្វ តាមរូបរាងដែលកូដរបស់អ្នកត្រូវការ។",
    ],
    limit: SEED,
  },
  "database-and-sql-data-generators": {
    use: [
      "you need INSERT statements, seeds or documents to load into a test database.",
      "អ្នកត្រូវការ INSERT seed ឬឯកសារ ដើម្បីផ្ទុកចូលមូលដ្ឋានទិន្នន័យសាកល្បង។",
    ],
    limit: [
      "Statements are generated text and are not executed; review identifiers and types for your database before running them, and only on a test database.",
      "សេចក្តីថ្លែងត្រូវបានបង្កើតជាអត្ថបទ ហើយមិនត្រូវបានដំណើរការទេ; ពិនិត្យអត្តសញ្ញាណ និងប្រភេទសម្រាប់មូលដ្ឋានទិន្នន័យរបស់អ្នកមុនដំណើរការ ហើយធ្វើតែលើមូលដ្ឋានទិន្នន័យសាកល្បង។",
    ],
  },
  "business-and-company-data-generators": {
    use: [
      "you need companies, employees, invoices, orders or CRM records for demos and tests.",
      "អ្នកត្រូវការក្រុមហ៊ុន និយោជិត វិក្កយបត្រ ការបញ្ជាទិញ ឬកំណត់ត្រា CRM សម្រាប់ការបង្ហាញ និងការសាកល្បង។",
    ],
    limit: [
      "Companies, tax numbers and amounts are invented; a company name may by coincidence resemble a real business and no value is registered anywhere.",
      "ក្រុមហ៊ុន លេខពន្ធដារ និងចំនួនទឹកប្រាក់ត្រូវបានប្រឌិត; ឈ្មោះក្រុមហ៊ុនអាចចៃដន្យស្រដៀងអាជីវកម្មពិត ហើយគ្មានតម្លៃណាត្រូវបានចុះបញ្ជីនៅកន្លែងណាទេ។",
    ],
    synthetic: true,
  },
  "e-commerce-data-generators": {
    use: [
      "you need products, carts, orders, coupons and shipping data to test a shop.",
      "អ្នកត្រូវការផលិតផល កន្ត្រក ការបញ្ជាទិញ គូប៉ុង និងទិន្នន័យដឹកជញ្ជូន ដើម្បីសាកល្បងហាង។",
    ],
    limit: [
      "Products, prices, tracking numbers and coupons are invented and do not exist in any carrier or store system.",
      "ផលិតផល តម្លៃ លេខតាមដាន និងគូប៉ុងត្រូវបានប្រឌិត ហើយមិនមាននៅក្នុងប្រព័ន្ធដឹកជញ្ជូន ឬហាងណាទេ។",
    ],
  },
  "banking-and-financial-test-data-generators": {
    use: [
      "you need synthetic bank customers, accounts, cards and transactions to test banking software safely.",
      "អ្នកត្រូវការអតិថិជនធនាគារ គណនី កាត និងប្រតិបត្តិការសំយោគ ដើម្បីសាកល្បងកម្មវិធីធនាគារដោយសុវត្ថិភាព។",
    ],
    limit: [
      "SYNTHETIC ONLY: card numbers are published payment-provider test numbers that fail real issuers, IBANs use the unassigned country code ZZ, SWIFT codes start with TEST and account numbers are test-format. Never use them for real payments or identity.",
      "សំយោគតែប៉ុណ្ណោះ៖ លេខកាតគឺជាលេខសាកល្បងដែលបានផ្សព្វផ្សាយដោយអ្នកផ្តល់សេវាទូទាត់ ហើយបរាជ័យនៅអ្នកចេញកាតពិត IBAN ប្រើកូដប្រទេស ZZ ដែលមិនបានកំណត់ SWIFT ចាប់ផ្តើមដោយ TEST ហើយលេខគណនីជាទម្រង់សាកល្បង។ កុំប្រើវាសម្រាប់ការទូទាត់ ឬអត្តសញ្ញាណពិតឡើយ។",
    ],
    synthetic: true,
  },
  "movie-and-entertainment-data-generators": {
    use: [
      "you need movies, series, cast and watch history for a streaming demo.",
      "អ្នកត្រូវការខ្សែភាពយន្ត ស៊េរី តួសម្តែង និងប្រវត្តិមើល សម្រាប់ការបង្ហាញសេវាផ្សាយ។",
    ],
    limit: [
      "Titles, casts and ratings are invented; any resemblance to real films or people is a coincidence, and poster and trailer URLs point to reserved example domains.",
      "ចំណងជើង តួសម្តែង និងការវាយតម្លៃត្រូវបានប្រឌិត; ភាពស្រដៀងគ្នាណាមួយទៅនឹងខ្សែភាពយន្ត ឬមនុស្សពិតគឺចៃដន្យ ហើយ URL ផូស្ទ័រ និងវីដេអូផ្សព្វផ្សាយចង្អុលទៅដូមេនគំរូដែលបានបម្រុង។",
    ],
  },
  "education-data-generators": {
    use: [
      "you need students, courses, grades and timetables for a school or university system.",
      "អ្នកត្រូវការសិស្ស វគ្គសិក្សា ពិន្ទុ និងកាលវិភាគ សម្រាប់ប្រព័ន្ធសាលា ឬសាកលវិទ្យាល័យ។",
    ],
    limit: PEOPLE,
    synthetic: true,
  },
  "healthcare-test-data-generators": {
    use: [
      "you need synthetic patients, appointments and lab results to test healthcare software.",
      "អ្នកត្រូវការអ្នកជំងឺ ការណាត់ជួប និងលទ្ធផលមន្ទីរពិសោធន៍សំយោគ ដើម្បីសាកល្បងកម្មវិធីសុខាភិបាល។",
    ],
    limit: [
      "SYNTHETIC ONLY: patients, diagnoses and lab values are invented, diagnosis codes use an invented SYN- scheme (not ICD), and nothing here is medical data or advice. Never mix it with real patient records.",
      "សំយោគតែប៉ុណ្ណោះ៖ អ្នកជំងឺ ការធ្វើរោគវិនិច្ឆ័យ និងតម្លៃមន្ទីរពិសោធន៍ត្រូវបានប្រឌិត កូដរោគវិនិច្ឆ័យប្រើគ្រោង SYN- ដែលប្រឌិត (មិនមែន ICD) ហើយគ្មានអ្វីនៅទីនេះជាទិន្នន័យ ឬដំបូន្មានវេជ្ជសាស្ត្រទេ។ កុំលាយជាមួយកំណត់ត្រាអ្នកជំងឺពិតឡើយ។",
    ],
    synthetic: true,
  },
  "geographic-and-location-data-generators": {
    use: [
      "you need coordinates, countries, regions, tracks or GeoJSON for maps and location tests.",
      "អ្នកត្រូវការកូអរដោណេ ប្រទេស តំបន់ ផ្លូវ ឬ GeoJSON សម្រាប់ផែនទី និងការសាកល្បងទីតាំង។",
    ],
    limit: [
      "Random coordinates may fall in the sea or outside any border; place names are a small bank and are not an authoritative gazetteer.",
      "កូអរដោណេចៃដន្យអាចធ្លាក់ក្នុងសមុទ្រ ឬក្រៅព្រំដែន; ឈ្មោះទីកន្លែងជាបណ្តុំតូច មិនមែនសៀវភៅឈ្មោះទីតាំងផ្លូវការទេ។",
    ],
  },
  "network-and-infrastructure-data-generators": {
    use: [
      "you need IPs, hostnames, MACs, URLs and HTTP samples to test network tools and logs.",
      "អ្នកត្រូវការ IP ឈ្មោះម៉ាស៊ីន MAC URL និងគំរូ HTTP ដើម្បីសាកល្បងឧបករណ៍បណ្តាញ និងកំណត់ហេតុ។",
    ],
    limit: [
      "Hostnames use reserved example and test domains; public IPs are random and may belong to real hosts, so use the documentation-address tools when you must avoid real networks.",
      "ឈ្មោះម៉ាស៊ីនប្រើដូមេនគំរូ និងសាកល្បងដែលបានបម្រុង; IP សាធារណៈជាចៃដន្យ ហើយអាចជារបស់ម៉ាស៊ីនពិត ដូច្នេះប្រើឧបករណ៍អាសយដ្ឋានឯកសារពេលត្រូវជៀសវាងបណ្តាញពិត។",
    ],
  },
  "application-and-api-data-generators": {
    use: [
      "you need API payloads, mock tokens, events and messages to test clients and brokers.",
      "អ្នកត្រូវការទិន្នន័យ API token ក្លែងធ្វើ ព្រឹត្តិការណ៍ និងសារ ដើម្បីសាកល្បងអតិថិជន និងឈ្មួញកណ្តាល។",
    ],
    limit: [
      "Mock tokens and JWTs are unsigned or signed with a throwaway test key and grant access to nothing; never paste a real secret into a generator.",
      "token និង JWT ក្លែងធ្វើគ្មានហត្ថលេខា ឬចុះហត្ថលេខាដោយសោសាកល្បងបោះចោល ហើយមិនផ្តល់សិទ្ធិចូលប្រើអ្វីទេ; កុំបិទភ្ជាប់សម្ងាត់ពិតក្នុងឧបករណ៍បង្កើតឡើយ។",
    ],
  },
  "log-and-monitoring-data-generators": {
    use: [
      "you need realistic log lines and metrics to test parsers, dashboards and alert rules.",
      "អ្នកត្រូវការបន្ទាត់កំណត់ហេតុ និងរង្វាស់ដូចពិត ដើម្បីសាកល្បងអ្នកញែក ផ្ទាំងគ្រប់គ្រង និងច្បាប់ជូនដំណឹង។",
    ],
    limit: [
      "Logs follow the documented format of each product but describe events that never happened; IPs use documentation ranges.",
      "កំណត់ហេតុធ្វើតាមទម្រង់ដែលបានចងក្រងឯកសាររបស់ផលិតផលនីមួយៗ ប៉ុន្តែពិពណ៌នាព្រឹត្តិការណ៍ដែលមិនដែលកើតឡើង; IP ប្រើជួរអាសយដ្ឋានឯកសារ។",
    ],
  },
  "statistical-and-analytics-data-generators": {
    use: [
      "you need numbers drawn from a known distribution, or a labelled dataset, to test analytics and models.",
      "អ្នកត្រូវការលេខដែលទាញពីការចែកចាយស្គាល់ ឬសំណុំទិន្នន័យមានស្លាក ដើម្បីសាកល្បងការវិភាគ និងម៉ូដែល។",
    ],
    limit: [
      "Samples come from a pseudo-random generator, so their statistics only approach the theoretical values as the count grows; do not use them as real measurements.",
      "គំរូមកពីម៉ាស៊ីនបង្កើតចៃដន្យសិប្បនិម្មិត ដូច្នេះស្ថិតិរបស់វាខិតជិតតម្លៃទ្រឹស្តីតែនៅពេលចំនួនកើនឡើង; កុំប្រើជាការវាស់ពិត។",
    ],
  },
  "image-file-and-media-data-generators": {
    use: [
      "you need a real PNG, JPEG, WebP, GIF, PDF, DOCX, XLSX, ZIP, audio or video file of a known size to test uploads and viewers.",
      "អ្នកត្រូវការឯកសារ PNG JPEG WebP GIF PDF DOCX XLSX ZIP សំឡេង ឬវីដេអូពិតប្រាកដ ដែលមានទំហំស្គាល់ ដើម្បីសាកល្បងការបង្ហោះ និងកម្មវិធីមើល។",
    ],
    limit: [
      "Files are generated in your browser and contain only synthetic placeholder content; encoding support depends on the browser and very large sizes are capped to keep the tab responsive.",
      "ឯកសារត្រូវបានបង្កើតក្នុងកម្មវិធីរុករករបស់អ្នក ហើយមានតែមាតិកាតំណាងសំយោគប៉ុណ្ណោះ; ការគាំទ្រការអ៊ិនកូដអាស្រ័យលើកម្មវិធីរុករក ហើយទំហំធំខ្លាំងត្រូវបានកំណត់ដើម្បីរក្សាទំព័រឱ្យរលូន។",
    ],
  },
  "testing-and-edge-case-data-generators": {
    use: [
      "you need boundary values, invalid inputs and tricky characters to break your validation before users do.",
      "អ្នកត្រូវការតម្លៃព្រំដែន ទិន្នន័យមិនត្រឹមត្រូវ និងតួអក្សរពិបាក ដើម្បីបំបែកការផ្ទៀងផ្ទាត់របស់អ្នកមុនអ្នកប្រើ។",
    ],
    limit: [
      "Invalid and hostile-looking strings are for testing your own software only; they are samples, not a complete security test suite.",
      "ខ្សែអក្សរមិនត្រឹមត្រូវ និងមើលទៅដូចការវាយប្រហារសម្រាប់សាកល្បងកម្មវិធីរបស់អ្នកផ្ទាល់ប៉ុណ្ណោះ; ជាគំរូ មិនមែនបណ្តុំសាកល្បងសុវត្ថិភាពពេញលេញទេ។",
    ],
  },
  "custom-dataset-and-bulk-generation": {
    use: [
      "you need to define your own fields, rules and tables, or to process, mask and export whole datasets.",
      "អ្នកត្រូវការកំណត់វាល ច្បាប់ និងតារាងផ្ទាល់ខ្លួន ឬដំណើរការ បិទបាំង និងនាំចេញសំណុំទិន្នន័យទាំងមូល។",
    ],
    limit: [
      "Dataset tools run entirely in your browser on the text you paste; masking and pseudonymization here are test aids, not a certified anonymization.",
      "ឧបករណ៍សំណុំទិន្នន័យដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករកលើអត្ថបទដែលអ្នកបិទភ្ជាប់; ការបិទបាំង និងការប្រើឈ្មោះក្លែងនៅទីនេះជាជំនួយសាកល្បង មិនមែនការធ្វើអនាមិកដែលបានបញ្ជាក់ទេ។",
    ],
  },
  "programming-and-integration": {
    use: [
      "you need ready-to-paste code or fixtures that create the same data in your own language or framework.",
      "អ្នកត្រូវការកូដ ឬ fixture ដែលអាចបិទភ្ជាប់បាន ដើម្បីបង្កើតទិន្នន័យដដែលក្នុងភាសា ឬក្របខ័ណ្ឌរបស់អ្នក។",
    ],
    limit: [
      "Generated code targets the common API of each library and is not compiled here; check library versions and run your own tests before relying on it.",
      "កូដដែលបង្កើតតម្រង់ទៅ API ទូទៅនៃបណ្ណាល័យនីមួយៗ ហើយមិនត្រូវបានចងក្រងនៅទីនេះទេ; ពិនិត្យកំណែបណ្ណាល័យ ហើយដំណើរការតេស្តរបស់អ្នកមុនពឹងផ្អែក។",
    ],
  },
  "learning-and-references": {
    use: [
      "you want a short, accurate reference on a data-generation topic with examples you can run.",
      "អ្នកចង់បានឯកសារយោងខ្លីត្រឹមត្រូវអំពីប្រធានបទបង្កើតទិន្នន័យ ជាមួយឧទាហរណ៍ដែលអ្នកអាចដំណើរការ។",
    ],
    limit: [
      "References summarize common practice and link to primary sources; they are not legal or compliance advice.",
      "ឯកសារយោងសង្ខេបការអនុវត្តទូទៅ ហើយភ្ជាប់ទៅប្រភពចម្បង; មិនមែនជាដំបូន្មានផ្នែកច្បាប់ ឬអនុលោមភាពទេ។",
    ],
  },
};
