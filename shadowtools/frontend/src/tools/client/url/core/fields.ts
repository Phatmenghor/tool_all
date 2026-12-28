/* Shared bilingual option descriptions by option name. A tool may add `desc` to an option for tool-specific wording. */
import type { UrlOption, Pair } from "./spec";

export const COMMON_FIELDS: Record<string, Pair> = {
  input: [
    "The text to process: one value per line unless the tool says otherwise.",
    "អត្ថបទដែលត្រូវដំណើរការ៖ មួយតម្លៃក្នុងមួយបន្ទាត់ លុះត្រាតែឧបករណ៍បញ្ជាក់ផ្សេង។",
  ],
  count: ["How many values to generate (capped at 100,000 per run).", "ចំនួនតម្លៃដែលត្រូវបង្កើត (អតិបរមា ១០០,០០០ ក្នុងមួយដង)។"],
  separator: ["Text placed between values or segments.", "អត្ថបទដែលដាក់រវាងតម្លៃ ឬផ្នែក។"],
  prefix: ["Text added before every value.", "អត្ថបទដែលបន្ថែមមុនតម្លៃនីមួយៗ។"],
  suffix: ["Text added after every value.", "អត្ថបទដែលបន្ថែមក្រោយតម្លៃនីមួយៗ។"],
  length: ["Number of characters in each generated value.", "ចំនួនតួអក្សរក្នុងតម្លៃនីមួយៗ។"],
  format: ["Output format.", "ទម្រង់លទ្ធផល។"],
  sort: ["Sort order of the result.", "លំដាប់តម្រៀបនៃលទ្ធផល។"],
};

export const BULK_LIFETIME_HELP: Pair = [
  "Leave blank or enter 0 for links that never expire. Otherwise enter 1 to 525,600 minutes.",
  "ទុកទទេ ឬបញ្ចូល ០ សម្រាប់តំណគ្មានថ្ងៃផុតកំណត់។ ឬបញ្ចូលពី ១ ដល់ ៥២៥ ៦០០ នាទី។",
];

export function describeOption(o: UrlOption): Pair | undefined {
  return o.desc ?? COMMON_FIELDS[o.name];
}
