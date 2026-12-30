/* Khmer wording for the Developer Tools' reports, notes and messages. The engines build English phrases; each fixed phrase
 * goes through tx() so the page language decides. English output is unchanged. User text, numbers, JSON keys and algorithm
 * names are never translated. */
import { Opts, textIn as sharedTextIn } from "../shared/opts";

/** True when the page shows Khmer (same test as runtimeT). */
export const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

const KH: Record<string, string> = {
  // what the visitor is asked to paste ("Paste {label} first")
  "some JSON": "JSON",
  "the JSON document to check": "ឯកសារ JSON ដែលត្រូវពិនិត្យ",
  "a JSON Schema": "JSON Schema",
  "a JSON array": "អារេ JSON",
  "a JSON object": "វត្ថុ JSON",
  "some CSV": "CSV",
  "some XML": "XML",
  "some TOML": "TOML",
  "some SQL": "SQL",
  "the contents of a .env file": "មាតិកាឯកសារ .env",
  "some text": "អក្សរ",
  "some text to hash": "អក្សរដែលត្រូវ hash",
  "a message": "សារ",
  "some Base64": "Base64",
  "some URL-encoded text": "អក្សរដែលបានអ៊ិនកូដ URL",
  "some text with HTML entities": "អក្សរដែលមាន HTML entity",
  "some text or hex": "អក្សរ ឬ hex",
  "some text or binary": "អក្សរ ឬលេខគោលពីរ",
  "the original text": "អក្សរដើម",
  "the changed text": "អក្សរដែលបានកែ",
  "the original JSON": "JSON ដើម",
  "the changed JSON": "JSON ដែលបានកែ",
  "some lines of text": "បន្ទាត់អក្សរ",
  "a cron expression": "កន្សោម cron",
  "a Unix timestamp or a date": "Unix timestamp ឬកាលបរិច្ឆេទ",
  "a URL": "URL",
  "a query string or URL": "query string ឬ URL",
  "a number": "លេខ",
  "a User-Agent string": "ខ្សែ User-Agent",
  "a PEM certificate": "វិញ្ញាបនបត្រ PEM",
  "a curl command": "ពាក្យបញ្ជា curl",
  // notes and warnings
  "Only the first 100 errors are listed.": "បង្ហាញតែកំហុស 100 ដំបូងប៉ុណ្ណោះ។",
  "Only the first 2000 differences are listed.": "បង្ហាញតែភាពខុសគ្នា 2000 ដំបូងប៉ុណ្ណោះ។",
  "v3/v5 are deterministic: the same namespace and name always give the same UUID.":
    "v3/v5 ជាប្រភេទកំណត់ជាក់លាក់៖ namespace និងឈ្មោះដូចគ្នា តែងតែផ្តល់ UUID ដូចគ្នា។",
  "Words are counted between spaces; languages written without spaces (Khmer, Thai, Chinese) count each space-separated phrase as one word.":
    "ពាក្យត្រូវបានរាប់តាមដកឃ្លា។ ភាសាដែលសរសេរគ្មានដកឃ្លា (ខ្មែរ ថៃ ចិន) រាប់ឃ្លានីមួយៗដែលញែកដោយដកឃ្លាជាមួយពាក្យ។",
  "No run time was found in the next 8 years (for example, February 30th never happens).":
    "រកមិនឃើញពេលដំណើរការក្នុងរយៈពេល 8 ឆ្នាំខាងមុខទេ (ឧទាហរណ៍ ថ្ងៃទី 30 ខែកុម្ភៈ មិនដែលមាន)។",
  // Base64 messages
  "This is not valid Base64: '=' padding can only appear at the end.": "នេះមិនមែនជា Base64 ត្រឹមត្រូវទេ៖ សញ្ញា '=' អាចនៅបានតែខាងចុងប៉ុណ្ណោះ។",
  "This is not valid Base64: the length is not possible for Base64 data (some characters are missing).":
    "នេះមិនមែនជា Base64 ត្រឹមត្រូវទេ៖ ប្រវែងនេះមិនអាចមានក្នុងទិន្នន័យ Base64 ទេ (បាត់តួអក្សរមួយចំនួន)។",
  "This is not valid Base64.": "នេះមិនមែនជា Base64 ត្រឹមត្រូវទេ។",
  // timestamp
  "Unix timestamp in seconds": "Unix timestamp ជាវិនាទី",
  "Unix timestamp in milliseconds": "Unix timestamp ជាមិល្លីវិនាទី",
  "Unix timestamp in microseconds": "Unix timestamp ជាមីក្រូវិនាទី",
  "Unix timestamp in nanoseconds": "Unix timestamp ជាណាណូវិនាទី",
  "current time": "ពេលវេលាបច្ចុប្បន្ន",
  "date and time": "កាលបរិច្ឆេទ និងម៉ោង",
};

/** The fixed phrase in the page language; unknown text stays as written. */
export const tx = (en: string): string => (khActive() ? (KH[en] ?? en) : en);

/** textIn() with the "Paste {label} first" label in the page language. */
export function textIn(o: Opts, name = "input", required = true, maxLen?: number, label: string | null = null): string {
  return sharedTextIn(o, name, required, maxLen, label === null ? null : tx(label));
}

export const WEEKDAYS_KH = ["ថ្ងៃច័ន្ទ", "ថ្ងៃអង្គារ", "ថ្ងៃពុធ", "ថ្ងៃព្រហស្បតិ៍", "ថ្ងៃសុក្រ", "ថ្ងៃសៅរ៍", "ថ្ងៃអាទិត្យ"] as const;
export const MONTHS_KH = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"] as const;

/** Plain sentences with numbers/names written into them. */
export const khPhrase = {
  base64Char: (bad: string) => `នេះមិនមែនជា Base64 ត្រឹមត្រូវទេ៖ មានតួអក្សរមិនរំពឹងទុក ${bad}។`,
  matchesShown: (n: number, total: number) => `បង្ហាញ ${n} ដំបូងក្នុងចំណោម ${total} ការផ្គូរផ្គង។`,
  weakHash: (algo: string) => `${algo} មិនមានសុវត្ថិភាពសម្រាប់ពាក្យសម្ងាត់ ឬហត្ថលេខាទេ សូមប្រើ SHA-256 ឬខ្ពស់ជាងនេះ។`,
  readAs: (tz: string) => ` (អានជា ${tz} ព្រោះមិនបានផ្តល់ offset)`,
  invalidXml: (where: string) => `XML មិនត្រឹមត្រូវ៖ មិនមែនជា well-formed${where}។`,
  invalidToml: (m: string) => `TOML មិនត្រឹមត្រូវ៖ ${m}។`,
};
