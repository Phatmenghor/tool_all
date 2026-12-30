import { FileOut, TextOut } from "../../shared/report";
import { isKhmer } from "./errors";

/* Khmer wording for fixed labels, names and notes in encoding reports (exact whole strings only). */
export const KH_LABELS: Readonly<Record<string, string>> = {
  "Uppercase Letter": "អក្សរធំ",
  "Lowercase Letter": "អក្សរតូច",
  "Titlecase Letter": "អក្សរចំណងជើង",
  "Modifier Letter": "អក្សរកែប្រែ",
  "Other Letter": "អក្សរផ្សេង",
  "Nonspacing Mark": "សញ្ញាគ្មានចន្លោះ",
  "Spacing Mark": "សញ្ញាមានចន្លោះ",
  "Enclosing Mark": "សញ្ញាព័ទ្ធជុំវិញ",
  "Decimal Number": "លេខទសភាគ",
  "Letter Number": "លេខជាអក្សរ",
  "Other Number": "លេខផ្សេង",
  "Connector Punctuation": "វណ្ណយុត្តិភ្ជាប់",
  "Dash Punctuation": "វណ្ណយុត្តិសញ្ញាដាច់",
  "Open Punctuation": "វណ្ណយុត្តិបើក",
  "Close Punctuation": "វណ្ណយុត្តិបិទ",
  "Initial Punctuation": "វណ្ណយុត្តិដើម",
  "Final Punctuation": "វណ្ណយុត្តិចុង",
  "Other Punctuation": "វណ្ណយុត្តិផ្សេង",
  "Math Symbol": "និមិត្តសញ្ញាគណិតវិទ្យា",
  "Currency Symbol": "និមិត្តសញ្ញារូបិយប័ណ្ណ",
  "Modifier Symbol": "និមិត្តសញ្ញាកែប្រែ",
  "Other Symbol": "និមិត្តសញ្ញាផ្សេង",
  "Space Separator": "សញ្ញាចន្លោះ",
  "Line Separator": "សញ្ញាបំបែកបន្ទាត់",
  "Paragraph Separator": "សញ្ញាបំបែកកថាខណ្ឌ",
  Control: "តួបញ្ជា",
  "Private Use": "ប្រើប្រាស់ឯកជន",
  Unassigned: "មិនទាន់កំណត់",
  Latin: "ឡាតាំង",
  Common: "ទូទៅ",
  Cyrillic: "ស៊ីរីលីក",
  Greek: "ក្រិក",
  Khmer: "ខ្មែរ",
  Thai: "ថៃ",
  Arabic: "អារ៉ាប់",
  Hebrew: "ហេប្រឺ",
  Inherited: "ទទួលមរតក",
  Unknown: "មិនស្គាល់",
  "Null: no character; ends strings in C": "Null៖ គ្មានតួអក្សរ ប្រើបញ្ចប់ខ្សែអក្សរក្នុង C",
  "Start of heading": "ដើមបឋមកថា",
  "Start of text": "ដើមអត្ថបទ",
  "End of text (Ctrl+C interrupts a terminal program)": "ចុងអត្ថបទ (Ctrl+C ផ្អាកកម្មវិធីក្នុង terminal)",
  "End of transmission (Ctrl+D ends input on Unix)": "ចុងការបញ្ជូន (Ctrl+D បញ្ចប់ការបញ្ចូលក្នុង Unix)",
  Enquiry: "ការសាកសួរ",
  Acknowledge: "ការទទួលស្គាល់",
  "Bell: makes the terminal beep": "កណ្ដឹង៖ ធ្វើឲ្យ terminal បន្លឺសំឡេង",
  Backspace: "លុបថយក្រោយ",
  "Horizontal tab": "Tab ផ្ដេក",
  "Line feed: the newline on Unix and the web": "Line feed៖ បន្ទាត់ថ្មីក្នុង Unix និងវ៉ិប",
  "Vertical tab": "Tab បញ្ឈរ",
  "Form feed: page break": "Form feed៖ ចុះទំព័រថ្មី",
  "Carriage return: CR LF is the newline on Windows": "Carriage return៖ CR LF ជាបន្ទាត់ថ្មីក្នុង Windows",
  "Shift out": "ប្ដូរចេញ (Shift out)",
  "Shift in": "ប្ដូរចូល (Shift in)",
  "Data link escape": "Escape នៃតំណទិន្នន័យ",
  "Device control 1 (XON, resume output)": "បញ្ជាឧបករណ៍ 1 (XON បន្តលទ្ធផល)",
  "Device control 2": "បញ្ជាឧបករណ៍ 2",
  "Device control 3 (XOFF, pause output)": "បញ្ជាឧបករណ៍ 3 (XOFF ផ្អាកលទ្ធផល)",
  "Device control 4": "បញ្ជាឧបករណ៍ 4",
  "Negative acknowledge": "ការទទួលស្គាល់អវិជ្ជមាន",
  "Synchronous idle": "ទំនេរសមកាល",
  "End of transmission block": "ចុងប្លុកបញ្ជូន",
  Cancel: "បោះបង់",
  "End of medium": "ចុងឧបករណ៍ផ្ទុក",
  "Substitute (Ctrl+Z is end-of-file on DOS)": "ជំនួស (Ctrl+Z ជាចុងឯកសារក្នុង DOS)",
  "Escape: starts terminal escape sequences": "Escape៖ ចាប់ផ្ដើមលំដាប់ escape របស់ terminal",
  "File separator": "សញ្ញាបំបែកឯកសារ",
  "Group separator": "សញ្ញាបំបែកក្រុម",
  "Record separator": "សញ្ញាបំបែកកំណត់ត្រា",
  "Unit separator": "សញ្ញាបំបែកឯកតា",
  "URL component (unreserved only)": "ផ្នែកនៃ URL (តែតួមិនបម្រុងទុក)",
  "JSON string": "ខ្សែអក្សរ JSON",
  "XML 1.0 text": "អត្ថបទ XML 1.0",
  "HTML text": "អត្ថបទ HTML",
  "File name (Windows, macOS, Linux)": "ឈ្មោះឯកសារ (Windows, macOS, Linux)",
  "Email header (plain)": "Header អ៊ីមែល (ធម្មតា)",
  "No transformation (valid in Accept-Encoding only)": "គ្មានការបម្លែង (ត្រឹមត្រូវតែក្នុង Accept-Encoding)",
  "Any coding not listed": "ការអ៊ិនកូដណាមួយដែលមិនបានរាយ",
  "Content-Encoding must not carry q-values": "Content-Encoding មិនត្រូវមានតម្លៃ q ទេ",
  "The token looks like a JWT: decode it with the JWT tool (decoding does not verify it)":
    "token មើលទៅដូច JWT៖ ឌីកូដវាដោយឧបករណ៍ JWT (ការឌីកូដមិនផ្ទៀងផ្ទាត់វាទេ)",
  "Both Transfer-Encoding and Content-Length: the message may be a smuggling attempt (CL.TE / TE.CL). A recipient must let Transfer-Encoding win and should treat it as an error, or close the connection":
    "មានទាំង Transfer-Encoding និង Content-Length៖ សារអាចជាការប៉ុនប៉ង request smuggling (CL.TE / TE.CL)។ អ្នកទទួលត្រូវយក Transfer-Encoding ជាគោល ហើយគួរចាត់ទុកជាកំហុស ឬបិទការតភ្ជាប់",
  "Encoded more than once: servers that decode twice may accept values a filter blocked.":
    "បានអ៊ិនកូដច្រើនជាងម្ដង៖ ម៉ាស៊ីនមេដែលឌីកូដពីរដងអាចទទួលតម្លៃដែលតម្រងបានទប់ស្កាត់។",
  "The fully decoded value contains path traversal, script, javascript: or NUL patterns.":
    "តម្លៃដែលឌីកូដពេញលេញមានលំនាំ path traversal, script, javascript: ឬ NUL។",
  "These escapes are not a valid UTF-8 sequence.": "Escape ទាំងនេះមិនមែនជាលំដាប់ UTF-8 ត្រឹមត្រូវទេ។",
  "A % must be followed by two hex digits (write a literal % as %25).": "សញ្ញា % ត្រូវមានខ្ទង់ hex ពីរនៅពីក្រោយ (សរសេរ % ពិតជា %25)។",
  "A header only identifies the container; Brotli, raw deflate, LZ4/Snappy blocks have no header and cannot be detected here.":
    "header សម្គាល់បានតែប្រភេទធុងផ្ទុកប៉ុណ្ណោះ។ Brotli, raw deflate, block LZ4/Snappy គ្មាន header ហើយមិនអាចរកឃើញនៅទីនេះទេ។",
  "No known header. The data may be uncompressed, encrypted, or headerless (raw deflate, Brotli, LZ4/Snappy blocks), which cannot be detected reliably.":
    "គ្មាន header ដែលស្គាល់ទេ។ ទិន្នន័យអាចមិនបានបង្ហាប់ បានអ៊ិនគ្រីប ឬគ្មាន header (raw deflate, Brotli, block LZ4/Snappy) ដែលមិនអាចរកឃើញដោយទុកចិត្តបានទេ។",
  "Self-signed (issuer equals subject): it is trusted only if you add it yourself":
    "ចុះហត្ថលេខាដោយខ្លួនឯង (អ្នកចេញដូចម្ចាស់)៖ វាត្រូវបានទុកចិត្តលុះត្រាតែអ្នកបន្ថែមវាដោយខ្លួនឯង",
  "Plain text": "អត្ថបទធម្មតា",
  "SVG image": "រូបភាព SVG",
  "Intl.Segmenter (extended grapheme clusters)": "Intl.Segmenter (ចង្កោមតួអក្សរពង្រីក)",
  "fallback approximation (Intl.Segmenter is not available in this browser)": "ការប៉ាន់ស្មានជំនួស (កម្មវិធីរុករកនេះមិនមាន Intl.Segmenter)",
  "PDF document": "ឯកសារ PDF",
  "XML document": "ឯកសារ XML",
  "HTML document": "ឯកសារ HTML",
  "Cyrillic letters": "អក្សរស៊ីរីលីក",
};

/** Report keys whose values are labels written by the tools. Keys that carry the visitor's data (text, output, decoded ...) are not listed. */
const LABEL_KEYS = new Set(
  "typeName bestMatch graphemeMethod categoryName category script scripts block description meaning context method warnings risks hints note notes evidence reason reasons message name type format detected detectedType contentType".split(
    " ",
  ),
);

const one = (s: string): string => {
  const hit = KH_LABELS[s];
  if (hit) return hit;
  // "Latin, Khmer": a list made only of known labels.
  const parts = s.split(", ");
  return parts.length > 1 && parts.every((p) => KH_LABELS[p]) ? parts.map((p) => KH_LABELS[p]).join(", ") : s;
};

function walk(v: unknown, label: boolean): unknown {
  if (typeof v === "string") return label ? one(v) : v;
  if (Array.isArray(v)) return v.map((x) => walk(x, label));
  if (v && Object.getPrototypeOf(v) === Object.prototype)
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, walk(x, LABEL_KEYS.has(k))]));
  return v;
}

/** Replaces the known labels of a report when the page language is Khmer; English reports are returned untouched. */
export function khLabels<V>(v: V): V {
  if (!isKhmer()) return v;
  if (v instanceof FileOut) return (v.summary ? new FileOut(v.blob, v.filename, walk(v.summary, false) as never, v.batchItems) : v) as V;
  if (v instanceof TextOut) return new TextOut(v.text, v.filename, v.mime, walk(v.meta, false) as never, v.batchItems) as V;
  return walk(v, false) as V;
}
