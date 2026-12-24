/* Sequential & Business ID Generators (33 tools): template-driven numbering plus trace, span, session and message IDs. */
import { type IdTool } from "../core/spec";
import { businessSpecialTools } from "./business-special";
import { templated } from "./business-common";

export const businessTools: Record<string, IdTool> = {
  "sequential-number-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខតាមលំដាប់",
    overview: [
      "Counts from a start value by a step, with zero padding and an optional prefix and suffix.",
      "រាប់ពីតម្លៃចាប់ផ្តើមតាមជំហាន ដោយបំពេញសូន្យ និងមានបុព្វបទ និងបច្ច័យជាជម្រើស។",
    ],
    use: [
      "you need a plain run of numbers for test data, labels or a numbered list.",
      "អ្នកត្រូវការលេខតាមលំដាប់ធម្មតាសម្រាប់ទិន្នន័យសាកល្បង ស្លាក ឬបញ្ជីមានលេខ។",
    ],
    limit: [
      "The counter starts where you tell it; it does not know which numbers you used before.",
      "អ្នករាប់ចាប់ផ្តើមកន្លែងដែលអ្នកប្រាប់ វាមិនដឹងថាអ្នកបានប្រើលេខណាពីមុនទេ។",
    ],
    template: "{SEQ}",
    simple: true,
    padding: 4,
    samples: [{ count: 5 }, { count: 4, startAt: 100, step: 10, padding: 6, prefix: "LOT-", suffix: "/A" }],
    related: ["incremental-id-generator", "custom-sequence-generator", "postgresql-sequence-generator"],
  }),
  "custom-sequence-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលំដាប់លេខផ្ទាល់ខ្លួន",
    overview: [
      "Renders your own template with date, counter and random tokens, and can restart the counter every year, month or day.",
      "បង្កើតតាមគំរូផ្ទាល់ខ្លួនរបស់អ្នកដោយ token កាលបរិច្ឆេទ អ្នករាប់ និងចៃដន្យ ហើយអាចចាប់ផ្តើមរាប់ឡើងវិញរៀងរាល់ឆ្នាំ ខែ ឬថ្ងៃ។",
    ],
    use: [
      "no ready-made numbering tool fits and you want to try a format such as {YYYY}-{MM}-{SEQ:4}.",
      "គ្មានឧបករណ៍លេខរៀងសម្រេចរូបណាត្រូវនឹង ហើយអ្នកចង់សាកល្បងទម្រង់ដូចជា {YYYY}-{MM}-{SEQ:4}។",
    ],
    limit: [
      "A bad token is refused, never copied into the output. The restart rule applies inside one run only.",
      "token មិនត្រឹមត្រូវត្រូវបានបដិសេធ មិនដែលចម្លងចូលលទ្ធផលទេ។ ច្បាប់ចាប់ផ្តើមឡើងវិញអនុវត្តតែក្នុងការដំណើរការមួយប៉ុណ្ណោះ។",
    ],
    template: "{YYYY}-{MM}-{SEQ:4}",
    period: "select",
    samples: [{ count: 3 }, { count: 2, template: "{YY}{WW}-{SEQ:3}-{RAND:3:code}", date: "2026-03-15", reset: "month", periods: 2 }],
    related: ["date-based-id-generator", "pattern-based-id-generator", "monthly-sequence-generator"],
  }),
  "date-based-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់តាមកាលបរិច្ឆេទ",
    overview: [
      "Builds IDs from a calendar date and a counter, such as 20260315-0001, using your clock or a fixed date.",
      "បង្កើតលេខសម្គាល់ពីកាលបរិច្ឆេទប្រតិទិន និងអ្នករាប់ ដូចជា 20260315-0001 ដោយប្រើនាឡិការបស់អ្នក ឬកាលបរិច្ឆេទថេរ។",
    ],
    use: [
      "records are grouped by day and you want the date readable inside the number.",
      "កំណត់ត្រាត្រូវបានដាក់ជាក្រុមតាមថ្ងៃ ហើយអ្នកចង់ឱ្យកាលបរិច្ឆេទអានបានក្នុងលេខ។",
    ],
    limit: [
      "Dates are UTC unless you set an offset; the counter does not restart by itself, use the daily sequence tool for that.",
      "កាលបរិច្ឆេទជា UTC លុះត្រាតែអ្នកកំណត់ offset; អ្នករាប់មិនចាប់ផ្តើមឡើងវិញដោយខ្លួនឯងទេ សូមប្រើឧបករណ៍លំដាប់ប្រចាំថ្ងៃ។",
    ],
    template: "{YYYY}{MM}{DD}-{SEQ:4}",
    samples: [{ count: 3 }, { count: 3, date: "2026-03-15", template: "{YYYY}-{DOY}-{SEQ:3}", startAt: 40 }],
    related: ["daily-sequence-generator", "timestamp-based-id-generator", "year-based-id-generator"],
  }),
  "timestamp-based-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់តាមត្រាពេលវេលា",
    overview: [
      "Builds IDs from the Unix time in milliseconds (or seconds) plus a counter, so they sort by creation time.",
      "បង្កើតលេខសម្គាល់ពីពេលវេលា Unix ជាមីលីវិនាទី (ឬវិនាទី) បូកអ្នករាប់ ដូច្នេះវាតម្រៀបតាមពេលបង្កើត។",
    ],
    use: [
      "you want ID strings that order by creation time without a database, for logs or temporary files.",
      "អ្នកចង់បានខ្សែលេខសម្គាល់ដែលតម្រៀបតាមពេលបង្កើតដោយគ្មានមូលដ្ឋានទិន្នន័យ សម្រាប់ log ឬឯកសារបណ្ដោះអាសន្ន។",
    ],
    limit: [
      "One run shares one timestamp and the counter separates the items; two machines with different clocks will not order consistently. For distributed ordering use ULID, UUID v7 or Snowflake.",
      "ការដំណើរការមួយចែករំលែកត្រាពេលវេលាតែមួយ ហើយអ្នករាប់ញែកធាតុ; ម៉ាស៊ីនពីរដែលមានម៉ោងខុសគ្នានឹងមិនតម្រៀបស្រប។ សម្រាប់ការតម្រៀបចែកចាយ សូមប្រើ ULID, UUID v7 ឬ Snowflake។",
    ],
    template: "T{TSMS}-{SEQ:3}",
    samples: [{ count: 3 }, { count: 3, template: "{TS}{SEQ:2}", date: "2026-03-15T09:30:00Z" }],
    related: ["time-sortable-id-generator", "ulid-generator", "uuid-v7-generator"],
  }),
  "year-based-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់តាមឆ្នាំ",
    overview: [
      "Builds numbers like 2026-00001 where the counter restarts at the start value every year.",
      "បង្កើតលេខដូចជា 2026-00001 ដែលអ្នករាប់ចាប់ផ្តើមឡើងវិញនៅតម្លៃចាប់ផ្តើមរៀងរាល់ឆ្នាំ។",
    ],
    use: [
      "a register numbers items per calendar year, such as cases, contracts or annual forms.",
      "បញ្ជីដាក់លេខធាតុតាមឆ្នាំប្រតិទិន ដូចជាករណី កិច្ចសន្យា ឬទម្រង់ប្រចាំឆ្នាំ។",
    ],
    limit: [
      "It cannot see the last number you used in an earlier run; set the start value yourself.",
      "វាមិនអាចឃើញលេខចុងក្រោយដែលអ្នកបានប្រើក្នុងការដំណើរការមុនទេ សូមកំណត់តម្លៃចាប់ផ្តើមដោយខ្លួនឯង។",
    ],
    template: "{YYYY}-{SEQ:5}",
    period: "year",
    samples: [{ count: 3 }, { count: 2, periods: 3, date: "2026-06-01", template: "Y{YY}/{SEQ:3}" }],
    related: ["monthly-sequence-generator", "invoice-number-generator", "custom-sequence-generator"],
  }),
  "monthly-sequence-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលំដាប់លេខប្រចាំខែ",
    overview: [
      "Builds numbers like 202603-0001 where the counter restarts every month, for as many months in a row as you ask.",
      "បង្កើតលេខដូចជា 202603-0001 ដែលអ្នករាប់ចាប់ផ្តើមឡើងវិញរៀងរាល់ខែ សម្រាប់ចំនួនខែជាប់គ្នាតាមដែលអ្នកស្នើ។",
    ],
    use: [
      "numbering restarts each month, for example monthly reports, payroll runs or batches.",
      "លេខរៀងចាប់ផ្តើមឡើងវិញរៀងរាល់ខែ ឧទាហរណ៍របាយការណ៍ប្រចាំខែ បើកប្រាក់ខែ ឬបណ្តុំ។",
    ],
    limit: [
      "Month boundaries follow the date and offset you give; the tool does not know numbers already issued this month.",
      "ព្រំដែនខែតាមកាលបរិច្ឆេទ និង offset ដែលអ្នកផ្តល់ ឧបករណ៍មិនដឹងលេខដែលបានចេញរួចក្នុងខែនេះទេ។",
    ],
    template: "{YYYY}{MM}-{SEQ:4}",
    period: "month",
    samples: [{ count: 3 }, { count: 2, periods: 3, date: "2026-11-15", template: "{MMM}-{YY}-{SEQ:3}" }],
    related: ["daily-sequence-generator", "year-based-id-generator", "batch-id-generator"],
  }),
  "daily-sequence-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលំដាប់លេខប្រចាំថ្ងៃ",
    overview: [
      "Builds numbers like 20260315-0001 where the counter restarts every day, for as many days in a row as you ask.",
      "បង្កើតលេខដូចជា 20260315-0001 ដែលអ្នករាប់ចាប់ផ្តើមឡើងវិញរៀងរាល់ថ្ងៃ សម្រាប់ចំនួនថ្ងៃជាប់គ្នាតាមដែលអ្នកស្នើ។",
    ],
    use: ["a queue, ticket desk or shop numbers items fresh each day.", "ជួរ តុសំបុត្រ ឬហាងដាក់លេខធាតុថ្មីរៀងរាល់ថ្ងៃ។"],
    limit: [
      "The day changes at midnight in the offset you choose, not at your server's midnight.",
      "ថ្ងៃប្តូរនៅពាក់កណ្តាលអធ្រាត្រក្នុង offset ដែលអ្នកជ្រើស មិនមែនម៉ោងអធ្រាត្រនៃម៉ាស៊ីនមេរបស់អ្នកទេ។",
    ],
    template: "{YYYY}{MM}{DD}-{SEQ:4}",
    period: "day",
    samples: [{ count: 3 }, { count: 2, periods: 3, date: "2026-12-30", utcOffset: 420 }],
    related: ["monthly-sequence-generator", "date-based-id-generator", "ticket-id-generator"],
  }),
  "invoice-number-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខវិក្កយបត្រ",
    overview: [
      "Builds invoice number candidates such as INV-2026-000123 from a year and a padded counter.",
      "បង្កើតបេក្ខភាពលេខវិក្កយបត្រដូចជា INV-2026-000123 ពីឆ្នាំ និងអ្នករាប់ដែលបំពេញសូន្យ។",
    ],
    use: [
      "you are drafting invoices and want a consistent number format to start from.",
      "អ្នកកំពុងធ្វើសេចក្តីព្រាងវិក្កយបត្រ ហើយចង់បានទម្រង់លេខជាប់លាប់ដើម្បីចាប់ផ្តើម។",
    ],
    limit: [
      "Many tax rules require invoice numbers to be consecutive and without gaps; a generator in a browser cannot guarantee that, so keep the official register in your accounting system.",
      "ច្បាប់ពន្ធជាច្រើនតម្រូវឱ្យលេខវិក្កយបត្រតាមលំដាប់ជាប់គ្នា គ្មានចន្លោះ; ឧបករណ៍ក្នុងកម្មវិធីរុករកមិនអាចធានាបានទេ ដូច្នេះសូមរក្សាបញ្ជីផ្លូវការក្នុងប្រព័ន្ធគណនេយ្យរបស់អ្នក។",
    ],
    template: "INV-{YYYY}-{SEQ:6}",
    startAt: 1,
    samples: [{ count: 3 }, { count: 3, template: "{YY}/{MM}/INV{SEQ:4}", startAt: 125, date: "2026-03-15" }],
    related: ["receipt-number-generator", "payment-reference-generator", "year-based-id-generator"],
  }),
  "order-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខបញ្ជាទិញ",
    overview: [
      "Builds order IDs from the date and a short random code, such as ORD-20260315-K7M2Q, so neighbouring orders cannot be guessed.",
      "បង្កើតលេខបញ្ជាទិញពីកាលបរិច្ឆេទ និងកូដចៃដន្យខ្លី ដូចជា ORD-20260315-K7M2Q ដូច្នេះមិនអាចទាយការបញ្ជាទិញជិតខាងបានទេ។",
    ],
    use: [
      "customers see order numbers in links or emails and you do not want them to count upward.",
      "អតិថិជនឃើញលេខបញ្ជាទិញក្នុងតំណ ឬអ៊ីមែល ហើយអ្នកមិនចង់ឱ្យពួកគេរាប់ឡើងលើ។",
    ],
    limit: [
      "A random part makes guessing harder but is not authorization: always check on the server that the viewer owns the order.",
      "ផ្នែកចៃដន្យធ្វើឱ្យការទាយពិបាកជាង ប៉ុន្តែមិនមែនការអនុញ្ញាតទេ៖ ត្រូវពិនិត្យនៅម៉ាស៊ីនមេជានិច្ចថាអ្នកមើលជាម្ចាស់ការបញ្ជាទិញ។",
    ],
    template: "ORD-{YYYY}{MM}{DD}-{RAND:5:code}",
    unique: true,
    samples: [{ count: 3 }, { count: 3, template: "O{YY}{DOY}{RAND:6:ualnum}", date: "2026-03-15" }],
    related: ["booking-reference-generator", "transaction-id-generator", "random-id-generator"],
  }),
  "transaction-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខប្រតិបត្តិការ",
    overview: [
      "Builds transaction label candidates from a millisecond timestamp and random characters, such as TXN-1767225600000-8F3A2C.",
      "បង្កើតបេក្ខភាពស្លាកប្រតិបត្តិការពីត្រាពេលវេលាមីលីវិនាទី និងតួអក្សរចៃដន្យ ដូចជា TXN-1767225600000-8F3A2C។",
    ],
    use: [
      "you need unique-looking reference labels for sandbox payments, ledger tests or log lines.",
      "អ្នកត្រូវការស្លាកយោងដែលមើលទៅមិនស្ទួនសម្រាប់ការទូទាត់ sandbox ការសាកល្បង ledger ឬបន្ទាត់ log។",
    ],
    limit: [
      "It is only a label: it is not issued by a payment processor or ledger and proves nothing about money moving. Use the identifiers your payment provider returns.",
      "វាគ្រាន់តែជាស្លាក៖ មិនត្រូវបានចេញដោយអ្នកដំណើរការការទូទាត់ ឬ ledger ទេ ហើយមិនបញ្ជាក់អ្វីអំពីការផ្លាស់ប្តូរប្រាក់ឡើយ។ សូមប្រើលេខសម្គាល់ដែលអ្នកផ្តល់សេវាទូទាត់ប្រគល់ឱ្យ។",
    ],
    template: "TXN-{TSMS}-{RAND:6:uhex}",
    unique: true,
    samples: [{ count: 3 }, { count: 3, template: "{YYYY}{MM}{DD}{HH}{mm}{ss}{RAND:4:digits}", date: "2026-03-15T09:30:00Z" }],
    related: ["payment-reference-generator", "event-id-generator", "request-id-generator"],
  }),
  "payment-reference-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខយោងការទូទាត់",
    overview: [
      "Builds plain payment reference candidates such as PAY-20260315-00042 that a payer can quote in a transfer note.",
      "បង្កើតបេក្ខភាពលេខយោងការទូទាត់ធម្មតាដូចជា PAY-20260315-00042 ដែលអ្នកបង់អាចដាក់ក្នុងកំណត់ចំណាំផ្ទេរ។",
    ],
    use: [
      "you reconcile bank transfers by a short reference the payer copies into the transfer.",
      "អ្នកផ្ទៀងផ្ទាត់ការផ្ទេរធនាគារតាមលេខយោងខ្លីដែលអ្នកបង់ចម្លងដាក់ក្នុងការផ្ទេរ។",
    ],
    limit: [
      "This is not an ISO 11649 Creditor Reference, not a bank-issued code and has no check digit, so a typo is not detected. Banks may restrict characters or length.",
      "នេះមិនមែនជា Creditor Reference របស់ ISO 11649 មិនមែនជាកូដចេញដោយធនាគារ ហើយគ្មានខ្ទង់ត្រួតពិនិត្យ ដូច្នេះកំហុសវាយមិនត្រូវបានរកឃើញទេ។ ធនាគារអាចដាក់កំហិតតួអក្សរ ឬប្រវែង។",
    ],
    template: "PAY-{YYYY}{MM}{DD}-{SEQ:5}",
    samples: [{ count: 3 }, { count: 3, template: "R{YY}{MM}{SEQ:6}", startAt: 1200, date: "2026-03-15" }],
    related: ["luhn-check-digit-calculator", "invoice-number-generator", "transaction-id-generator"],
    refs: ["luhn"],
  }),
  "customer-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខអតិថិជន",
    overview: [
      "Builds customer number candidates such as CUS-000123 with a prefix and a padded counter.",
      "បង្កើតបេក្ខភាពលេខអតិថិជនដូចជា CUS-000123 ដោយមានបុព្វបទ និងអ្នករាប់ដែលបំពេញសូន្យ។",
    ],
    use: [
      "you set up a customer list or CRM import and want one consistent numbering style.",
      "អ្នកបង្កើតបញ្ជីអតិថិជន ឬការនាំចូល CRM ហើយចង់បានរចនាបថលេខជាប់លាប់មួយ។",
    ],
    limit: [
      "A number made here identifies nobody and verifies nothing; do not build names, birth dates or national ID numbers into it.",
      "លេខដែលបង្កើតនៅទីនេះមិនកំណត់អត្តសញ្ញាណនរណាម្នាក់ ហើយមិនផ្ទៀងផ្ទាត់អ្វីទេ កុំដាក់ឈ្មោះ ថ្ងៃកំណើត ឬលេខអត្តសញ្ញាណប័ណ្ណក្នុងវា។",
    ],
    template: "CUS-{SEQ:6}",
    samples: [{ count: 3 }, { count: 3, template: "C{YY}-{SEQ:5}", startAt: 2500, step: 5, date: "2026-03-15" }],
    related: ["employee-id-generator", "student-id-generator", "ticket-id-generator"],
  }),
  "employee-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខបុគ្គលិក",
    overview: [
      "Builds employee number candidates such as EMP-26-0042 from the hiring year and a counter.",
      "បង្កើតបេក្ខភាពលេខបុគ្គលិកដូចជា EMP-26-0042 ពីឆ្នាំជួល និងអ្នករាប់។",
    ],
    use: [
      "HR needs draft staff numbers for onboarding sheets or test directories.",
      "ធនធានមនុស្សត្រូវការលេខបុគ្គលិកព្រាងសម្រាប់សន្លឹកស្វាគមន៍ ឬថតសាកល្បង។",
    ],
    limit: [
      "It is a draft format, not a payroll or social-security number; keep it free of personal details and assign final numbers in your HR system.",
      "វាជាទម្រង់ព្រាង មិនមែនលេខបើកប្រាក់ខែ ឬសន្តិសុខសង្គមទេ សូមកុំដាក់ព័ត៌មានផ្ទាល់ខ្លួន ហើយកំណត់លេខចុងក្រោយក្នុងប្រព័ន្ធ HR របស់អ្នក។",
    ],
    template: "EMP-{YY}-{SEQ:4}",
    startAt: 1,
    samples: [{ count: 3 }, { count: 3, template: "{YYYY}{SEQ:4}", date: "2027-01-10", startAt: 15 }],
    related: ["student-id-generator", "customer-id-generator", "year-based-id-generator"],
  }),
  "student-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខសិស្ស និស្សិត",
    overview: [
      "Builds student number candidates such as STU-26-00123 from the intake year and a counter.",
      "បង្កើតបេក្ខភាពលេខសិស្ស និស្សិតដូចជា STU-26-00123 ពីឆ្នាំចូលរៀន និងអ្នករាប់។",
    ],
    use: [
      "a school or course needs draft enrolment numbers for rosters and exports.",
      "សាលា ឬវគ្គសិក្សាត្រូវការលេខចុះឈ្មោះព្រាងសម្រាប់បញ្ជីឈ្មោះ និងការនាំចេញ។",
    ],
    limit: [
      "A generated number is not an official registration and carries no personal data. Final numbers must come from the school's own system.",
      "លេខដែលបង្កើតមិនមែនជាការចុះឈ្មោះផ្លូវការទេ ហើយមិនមានទិន្នន័យផ្ទាល់ខ្លួនឡើយ។ លេខចុងក្រោយត្រូវមកពីប្រព័ន្ធរបស់សាលា។",
    ],
    template: "STU-{YY}-{SEQ:5}",
    samples: [{ count: 3 }, { count: 3, template: "{YYYY}{Q}{SEQ:4}", date: "2026-09-01", startAt: 101 }],
    related: ["employee-id-generator", "customer-id-generator", "year-based-id-generator"],
  }),
  "product-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខផលិតផល",
    overview: [
      "Builds internal product number candidates such as PRD-000456 for catalogues and imports.",
      "បង្កើតបេក្ខភាពលេខផលិតផលខាងក្នុងដូចជា PRD-000456 សម្រាប់កាតាឡុក និងការនាំចូល។",
    ],
    use: ["you number catalogue items before they get barcodes or supplier codes.", "អ្នកដាក់លេខទំនិញក្នុងកាតាឡុកមុនពេលពួកវាមានបារកូដ ឬកូដអ្នកផ្គត់ផ្គង់។"],
    limit: [
      "This is an internal number. A GTIN, EAN or UPC barcode must come from GS1, and nothing here is registered with GS1.",
      "នេះជាលេខខាងក្នុង។ បារកូដ GTIN, EAN ឬ UPC ត្រូវមកពី GS1 ហើយគ្មានអ្វីនៅទីនេះត្រូវបានចុះបញ្ជីជាមួយ GS1 ទេ។",
    ],
    template: "PRD-{SEQ:6}",
    startAt: 1,
    samples: [{ count: 3 }, { count: 3, template: "P{SEQ:5}-{RAND:2:upper}", startAt: 10 }],
    related: ["sku-generator", "asset-id-generator", "gtin-generator-validator"],
    refs: ["gs1"],
  }),
  "sku-generator": templated({
    nameKh: "ឧបករណ៍បង្កើត SKU",
    overview: [
      "Builds stock-keeping unit candidates such as ABC-00042 from a letter group and a counter; edit the template to add size or colour codes.",
      "បង្កើតបេក្ខភាព SKU ដូចជា ABC-00042 ពីក្រុមអក្សរ និងអ្នករាប់ ហើយកែគំរូដើម្បីបន្ថែមកូដទំហំ ឬពណ៌។",
    ],
    use: [
      "you set up stock lists, variants or warehouse labels and need readable SKUs.",
      "អ្នកបង្កើតបញ្ជីស្តុក ប្រភេទរង ឬស្លាកឃ្លាំង ហើយត្រូវការ SKU ដែលអានបាន។",
    ],
    limit: [
      "A SKU must be unique inside your own catalogue and this tool cannot see that catalogue. It is not a GTIN or barcode number.",
      "SKU ត្រូវតែមិនស្ទួនក្នុងកាតាឡុករបស់អ្នកផ្ទាល់ ហើយឧបករណ៍នេះមិនអាចឃើញកាតាឡុកនោះទេ។ វាមិនមែនជាលេខ GTIN ឬបារកូដទេ។",
    ],
    template: "{RAND:3:upper}-{SEQ:5}",
    samples: [{ count: 3 }, { count: 3, template: "TSH-{RAND:1:upper}{RAND:1:upper}-{SEQ:3}", startAt: 7 }],
    related: ["product-id-generator", "gtin-generator-validator", "asset-id-generator"],
    refs: ["gs1"],
  }),
  "ticket-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខសំបុត្រ",
    overview: [
      "Builds support or issue ticket keys such as SUP-1042 in the project-key style of issue trackers.",
      "បង្កើតលេខគន្លឹះសំបុត្រជំនួយ ឬបញ្ហាដូចជា SUP-1042 តាមរចនាបថគន្លឹះគម្រោងរបស់ឧបករណ៍តាមដានបញ្ហា។",
    ],
    use: [
      "you draft ticket numbers for a help desk, a migration plan or documentation examples.",
      "អ្នកធ្វើព្រាងលេខសំបុត្រសម្រាប់តុជំនួយ ផែនការផ្លាស់ប្តូរ ឬឧទាហរណ៍ឯកសារ។",
    ],
    limit: [
      "Your tracker assigns the real keys; numbers made here can clash with tickets that already exist there.",
      "ឧបករណ៍តាមដានរបស់អ្នកកំណត់គន្លឹះពិត លេខដែលបង្កើតនៅទីនេះអាចបុកសំបុត្រដែលមានស្រាប់ក្នុងនោះ។",
    ],
    template: "SUP-{SEQ}",
    startAt: 1001,
    samples: [{ count: 3 }, { count: 3, template: "OPS-{YY}{SEQ:4}", startAt: 17, date: "2026-03-15" }],
    related: ["request-id-generator", "daily-sequence-generator", "incremental-id-generator"],
  }),
  "booking-reference-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខយោងការកក់",
    overview: [
      "Builds short booking codes of six characters without 0, 1, I and O, so they are easy to read out over the phone.",
      "បង្កើតកូដកក់ខ្លីប្រវែងប្រាំមួយតួអក្សរដែលគ្មាន 0, 1, I និង O ដូច្នេះងាយអានតាមទូរស័ព្ទ។",
    ],
    use: [
      "guests or passengers quote a code at a desk, in a call or on a printed voucher.",
      "ភ្ញៀវ ឬអ្នកដំណើរប្រាប់កូដនៅតុ ក្នុងការហៅ ឬលើប័ណ្ណបោះពុម្ព។",
    ],
    limit: [
      "It is not an airline record locator or ticket number: those are issued by the reservation system. Six characters hold about 30 bits, so check for repeats in your own bookings.",
      "វាមិនមែនជាលេខកំណត់ត្រាអាកាសចរណ៍ ឬលេខសំបុត្រទេ ទាំងនោះត្រូវចេញដោយប្រព័ន្ធកក់។ ប្រាំមួយតួអក្សរមានប្រហែល 30 ប៊ីត ដូច្នេះសូមពិនិត្យការស្ទួនក្នុងការកក់របស់អ្នក។",
    ],
    template: "{RAND:6:code}",
    unique: true,
    samples: [{ count: 4 }, { count: 3, template: "BK-{RAND:3:code}{RAND:3:code}" }],
    related: ["ambiguous-character-free-id-generator", "order-id-generator", "random-id-generator"],
  }),
  "receipt-number-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខបង្កាន់ដៃ",
    overview: [
      "Builds receipt number candidates such as RCT-20260315-0007 that restart each day.",
      "បង្កើតបេក្ខភាពលេខបង្កាន់ដៃដូចជា RCT-20260315-0007 ដែលចាប់ផ្តើមឡើងវិញរៀងរាល់ថ្ងៃ។",
    ],
    use: [
      "a till or event desk prints sequential receipts and you want to preview the numbering.",
      "ម៉ាស៊ីនគិតលុយ ឬតុព្រឹត្តិការណ៍បោះពុម្ពបង្កាន់ដៃតាមលំដាប់ ហើយអ្នកចង់មើលលេខរៀងជាមុន។",
    ],
    limit: [
      "Fiscal receipts are often regulated and must come from certified software; this tool only drafts a format.",
      "បង្កាន់ដៃសារពើពន្ធច្រើនតែមានបទប្បញ្ញត្តិ ហើយត្រូវមកពីកម្មវិធីដែលមានការបញ្ជាក់; ឧបករណ៍នេះគ្រាន់តែធ្វើព្រាងទម្រង់។",
    ],
    template: "RCT-{YYYY}{MM}{DD}-{SEQ:4}",
    period: "day",
    samples: [{ count: 3 }, { count: 2, periods: 2, date: "2026-03-15", template: "R{YY}{DOY}/{SEQ:3}" }],
    related: ["invoice-number-generator", "daily-sequence-generator", "payment-reference-generator"],
  }),
  "document-reference-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខយោងឯកសារ",
    overview: [
      "Builds document reference candidates such as DOC/2026/MAR/0012 for letters, contracts and filing systems.",
      "បង្កើតបេក្ខភាពលេខយោងឯកសារដូចជា DOC/2026/MAR/0012 សម្រាប់លិខិត កិច្ចសន្យា និងប្រព័ន្ធថតឯកសារ។",
    ],
    use: ["you reference documents by year, month and running number in a registry.", "អ្នកយោងឯកសារតាមឆ្នាំ ខែ និងលេខរត់ក្នុងបញ្ជី។"],
    limit: [
      "The reference is a label. Version control, legal numbering and archive rules belong in your document system.",
      "លេខយោងគ្រាន់តែជាស្លាក។ ការគ្រប់គ្រងកំណែ លេខរៀងផ្លូវច្បាប់ និងច្បាប់ប័ណ្ណសារស្ថិតក្នុងប្រព័ន្ធឯកសាររបស់អ្នក។",
    ],
    template: "DOC/{YYYY}/{MMM}/{SEQ:4}",
    period: "month",
    samples: [{ count: 3 }, { count: 2, periods: 2, date: "2026-11-20", template: "REF-{YY}{MM}-{SEQ:3}" }],
    related: ["monthly-sequence-generator", "file-id-generator", "year-based-id-generator"],
  }),
  "request-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខសំណើ",
    overview: [
      "Builds request IDs such as req_7k2m9x4q8d1b3n5p6w0z for the X-Request-Id header and log lines.",
      "បង្កើតលេខសំណើដូចជា req_7k2m9x4q8d1b3n5p6w0z សម្រាប់ header X-Request-Id និងបន្ទាត់ log។",
    ],
    use: [
      "you need an ID to find one request across logs, proxies and error reports.",
      "អ្នកត្រូវការលេខសម្គាល់ដើម្បីរកសំណើមួយឆ្លងកាត់ log proxy និងរបាយការណ៍កំហុស។",
    ],
    limit: [
      "A request ID is a log label, not a secret or an access token. Do not use it for sessions or authorization.",
      "លេខសំណើជាស្លាក log មិនមែនអាថ៌កំបាំង ឬ access token ទេ។ កុំប្រើវាសម្រាប់ session ឬការអនុញ្ញាត។",
    ],
    template: "req_{RAND:20:lalnum}",
    unique: true,
    samples: [{ count: 3 }, { count: 3, template: "{TSMS}-{RAND:8:hex}" }],
    related: ["correlation-id-generator", "trace-id-generator", "uuid-v4-generator"],
  }),
  "correlation-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខទំនាក់ទំនង",
    overview: [
      "Builds correlation IDs such as cid-20260315-9f3a1c5e7b2d4a60 that follow a business flow across several services.",
      "បង្កើតលេខទំនាក់ទំនងដូចជា cid-20260315-9f3a1c5e7b2d4a60 ដែលតាមដានលំហូរអាជីវកម្មឆ្លងកាត់សេវាច្រើន។",
    ],
    use: ["messages, jobs or calls that belong together must carry one shared label.", "សារ ការងារ ឬការហៅដែលជាកម្មសិទ្ធិរួមត្រូវមានស្លាករួមមួយ។"],
    limit: [
      "A correlation ID groups related work: it is created once and passed along, not made per hop. It is not a trace ID in the W3C format; use the trace ID tool for that.",
      "លេខទំនាក់ទំនងដាក់ការងារដែលពាក់ព័ន្ធជាក្រុម៖ បង្កើតម្តងហើយបញ្ជូនបន្ត មិនបង្កើតក្នុងមួយជំហានទេ។ វាមិនមែនជា trace ID ទម្រង់ W3C ទេ សូមប្រើឧបករណ៍ trace ID។",
    ],
    template: "cid-{YYYY}{MM}{DD}-{RAND:16:hex}",
    unique: true,
    samples: [{ count: 3 }, { count: 2, template: "flow-{RAND:12:lalnum}", date: "2026-03-15" }],
    related: ["request-id-generator", "trace-id-generator", "event-id-generator"],
  }),
  "batch-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខបណ្តុំ",
    overview: [
      "Builds batch or lot IDs such as BATCH-20260315-03 so every row of an import or production run can point to one run.",
      "បង្កើតលេខបណ្តុំ ឬឡូដូចជា BATCH-20260315-03 ដើម្បីឱ្យជួរនីមួយៗនៃការនាំចូល ឬការផលិតចង្អុលទៅការដំណើរការតែមួយ។",
    ],
    use: [
      "you tag records with the import, shipment or production run they came from.",
      "អ្នកដាក់ស្លាកកំណត់ត្រាជាមួយការនាំចូល ការដឹកជញ្ជូន ឬការផលិតដែលវាមកពី។",
    ],
    limit: [
      "A lot number printed on goods may be controlled by food, medicine or safety rules: use your quality system for those.",
      "លេខឡូដែលបោះពុម្ពលើទំនិញអាចត្រូវបានគ្រប់គ្រងដោយច្បាប់អាហារ ឱសថ ឬសុវត្ថិភាព សូមប្រើប្រព័ន្ធគុណភាពរបស់អ្នកសម្រាប់ទាំងនោះ។",
    ],
    template: "BATCH-{YYYY}{MM}{DD}-{SEQ:2}",
    period: "day",
    samples: [{ count: 3 }, { count: 2, periods: 2, date: "2026-03-15", template: "LOT{YY}{DOY}{SEQ:2}" }],
    related: ["job-id-generator", "daily-sequence-generator", "document-reference-generator"],
  }),
  "job-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខការងារ",
    overview: [
      "Builds job IDs such as job_x8k2m4n7q1w3 for queues, schedulers and background tasks.",
      "បង្កើតលេខការងារដូចជា job_x8k2m4n7q1w3 សម្រាប់ជួរ កម្មវិធីកំណត់ពេល និងការងារផ្ទៃខាងក្រោយ។",
    ],
    use: ["a task needs a handle that clients can poll or cancel.", "ការងារមួយត្រូវការ handle ដែលអតិថិជនអាចសាកសួរ ឬបោះបង់។"],
    limit: [
      "The queue or scheduler that runs the job must create and store its real ID; a made-up job ID refers to nothing until you register it.",
      "ជួរ ឬកម្មវិធីកំណត់ពេលដែលដំណើរការការងារត្រូវបង្កើត និងរក្សាទុកលេខពិត លេខការងារដែលបង្កើតមិនយោងអ្វីទេរហូតដល់អ្នកចុះបញ្ជីវា។",
    ],
    template: "job_{RAND:12:lalnum}",
    unique: true,
    samples: [{ count: 3 }, { count: 3, template: "{YY}{MM}{DD}-{RAND:6:ualnum}", date: "2026-03-15" }],
    related: ["batch-id-generator", "request-id-generator", "event-id-generator"],
  }),
  "event-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខព្រឹត្តិការណ៍",
    overview: [
      "Builds event IDs such as evt_1767225600000_k3m9x2q7 that start with a time so events sort roughly in order.",
      "បង្កើតលេខព្រឹត្តិការណ៍ដូចជា evt_1767225600000_k3m9x2q7 ដែលចាប់ផ្តើមដោយពេលវេលា ដូច្នេះព្រឹត្តិការណ៍តម្រៀបប្រហែលតាមលំដាប់។",
    ],
    use: [
      "you design webhooks, audit trails or event streams that need an ID per event.",
      "អ្នករចនា webhook audit trail ឬ event stream ដែលត្រូវការលេខសម្គាល់ក្នុងមួយព្រឹត្តិការណ៍។",
    ],
    limit: [
      "Ordering by this prefix is only as good as the clocks that wrote it. Receivers should deduplicate by ID, since the same event can be delivered more than once.",
      "ការតម្រៀបតាមបុព្វបទនេះល្អត្រឹមនាឡិកាដែលសរសេរវា។ អ្នកទទួលគួរលុបការស្ទួនតាមលេខសម្គាល់ ព្រោះព្រឹត្តិការណ៍តែមួយអាចត្រូវបានបញ្ជូនច្រើនដង។",
    ],
    template: "evt_{TSMS}_{RAND:8:lalnum}",
    unique: true,
    samples: [{ count: 3 }, { count: 3, template: "{YYYY}{MM}{DD}T{HH}{mm}{ss}-{RAND:6:uhex}", date: "2026-03-15T09:30:15Z" }],
    related: ["time-sortable-id-generator", "ulid-generator", "notification-id-generator"],
  }),
  "notification-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខការជូនដំណឹង",
    overview: [
      "Builds notification IDs such as NTF-20260315-7QK4M2XA for push, email or in-app messages.",
      "បង្កើតលេខការជូនដំណឹងដូចជា NTF-20260315-7QK4M2XA សម្រាប់សារ push អ៊ីមែល ឬក្នុងកម្មវិធី។",
    ],
    use: ["you track whether a notification was sent, opened or retried.", "អ្នកតាមដានថាការជូនដំណឹងត្រូវបានផ្ញើ បើក ឬព្យាយាមម្តងទៀតឬអត់។"],
    limit: [
      "The ID labels your own record; push or email providers return their own message IDs which you should store separately.",
      "លេខសម្គាល់ដាក់ស្លាកកំណត់ត្រារបស់អ្នក ហើយអ្នកផ្តល់សេវា push ឬអ៊ីមែលប្រគល់លេខសារផ្ទាល់ខ្លួនដែលអ្នកគួររក្សាទុកដោយឡែក។",
    ],
    template: "NTF-{YYYY}{MM}{DD}-{RAND:8:code}",
    unique: true,
    samples: [{ count: 3 }, { count: 3, template: "n{TS}{RAND:3:digits}", date: "2026-03-15" }],
    related: ["message-id-generator", "event-id-generator", "request-id-generator"],
  }),
  "file-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខឯកសារ",
    overview: [
      "Builds file IDs such as file_2026_03_x8k2m4n7q1w3a9 for uploads, keeping the real file name out of storage keys.",
      "បង្កើតលេខឯកសារដូចជា file_2026_03_x8k2m4n7q1w3a9 សម្រាប់ការផ្ទុកឡើង ដោយមិនដាក់ឈ្មោះឯកសារពិតក្នុងគន្លឹះរក្សាទុក។",
    ],
    use: [
      "uploaded files need storage keys that cannot clash or leak original names.",
      "ឯកសារដែលផ្ទុកឡើងត្រូវការគន្លឹះរក្សាទុកដែលមិនបុក ឬបង្ហាញឈ្មោះដើម។",
    ],
    limit: [
      "An ID does not make a file private: access still has to be checked by the server. Keep the extension separately and validate it.",
      "លេខសម្គាល់មិនធ្វើឱ្យឯកសារឯកជនទេ៖ ម៉ាស៊ីនមេនៅតែត្រូវពិនិត្យសិទ្ធិចូល។ រក្សាកន្ទុយដោយឡែក ហើយផ្ទៀងផ្ទាត់វា។",
    ],
    template: "file_{YYYY}_{MM}_{RAND:14:lalnum}",
    unique: true,
    samples: [{ count: 3 }, { count: 3, template: "{RAND:10:lalnum}.pdf", date: "2026-03-15" }],
    related: ["asset-id-generator", "suffix-id-generator", "document-reference-generator"],
  }),
  "asset-id-generator": templated({
    nameKh: "ឧបករណ៍បង្កើតលេខទ្រព្យសកម្ម",
    overview: [
      "Builds asset tag candidates such as AST-26-00042 for equipment, devices and furniture.",
      "បង្កើតបេក្ខភាពស្លាកទ្រព្យសកម្មដូចជា AST-26-00042 សម្រាប់ឧបករណ៍ ឧបករណ៍អេឡិចត្រូនិក និងគ្រឿងសង្ហារិម។",
    ],
    use: [
      "you label equipment for an inventory sheet or a stocktake before tags are printed.",
      "អ្នកដាក់ស្លាកឧបករណ៍សម្រាប់សន្លឹកសារពើភ័ណ្ឌ ឬការរាប់ស្តុកមុនពេលបោះពុម្ពស្លាក។",
    ],
    limit: [
      "A tag number must not repeat inside your asset register and this tool cannot see that register. It is not a serial number assigned by the manufacturer.",
      "លេខស្លាកមិនត្រូវស្ទួនក្នុងបញ្ជីទ្រព្យសកម្មរបស់អ្នកទេ ហើយឧបករណ៍នេះមិនអាចឃើញបញ្ជីនោះ។ វាមិនមែនជាលេខស៊េរីដែលអ្នកផលិតកំណត់ទេ។",
    ],
    template: "AST-{YY}-{SEQ:5}",
    samples: [{ count: 3 }, { count: 3, template: "IT-{SEQ:4}", startAt: 250, step: 1 }],
    related: ["product-id-generator", "sku-generator", "file-id-generator"],
  }),
  ...businessSpecialTools,
};
