import type { OptionField } from "@/features/categories";
import type { Pair } from "@/tools/client/encoding/core/spec";

const LABELS: Record<string, Pair> = {
  input: ["Input", "ទិន្នន័យបញ្ចូល"],
  mode: ["Operation", "ប្រតិបត្តិការ"],
  inputFormat: ["Input format", "ទម្រង់បញ្ចូល"],
  outputFormat: ["Output format", "ទម្រង់លទ្ធផល"],
  format: ["Format", "ទម្រង់"],
  dataFormat: ["Encoded data format", "ទម្រង់ទិន្នន័យអ៊ិនកូដ"],
  urlSafe: ["URL-safe alphabet", "សំណុំតួអក្សរសម្រាប់ URL"],
  padding: ["Padding", "ការបំពេញតួអក្សរ"],
  lineWidth: ["Characters per line", "ចំនួនតួអក្សរក្នុងមួយបន្ទាត់"],
  dataUri: ["Data URI", "Data URI"],
  chain: ["Encoding steps", "ជំហានអ៊ិនកូដ"],
  from: ["Source encoding", "ការអ៊ិនកូដដើម"],
  to: ["Target encoding", "ការអ៊ិនកូដគោលដៅ"],
  charset: ["Character set", "សំណុំតួអក្សរ"],
  source: ["Source", "ប្រភព"],
  fileName: ["Declared filename", "ឈ្មោះឯកសារដែលបានប្រកាស"],
  headBytes: ["Bytes to inspect", "ចំនួនបៃដែលត្រូវពិនិត្យ"],
  preview: ["Show decoded preview", "បង្ហាញការមើលជាមុននៃអត្ថបទដែលបានឌីកូដ"],
  tryDecode: ["Try decoding", "សាកល្បងឌីកូដ"],
  search: ["Search entries", "ស្វែងរកធាតុ"],
  section: ["Section", "ផ្នែក"],
  locale: ["Description language", "ភាសានៃការពិពណ៌នា"],
  limit: ["Result limit", "ចំនួនលទ្ធផលអតិបរមា"],
  view: ["View", "ទិដ្ឋភាព"],
  extendedCharset: ["Extended character set", "សំណុំតួអក្សរពង្រីក"],
};

const CHOICES: Record<string, Pair> = {
  auto: ["Auto", "ស្វ័យប្រវត្តិ"],
  text: ["Text", "អត្ថបទ"],
  utf8: ["UTF-8", "UTF-8"],
  hex: ["Hexadecimal", "គោលដប់ប្រាំមួយ"],
  base64: ["Base64", "Base64"],
  base64url: ["Base64URL", "Base64URL"],
  binary: ["Binary", "គោលពីរ"],
  octal: ["Octal", "គោលប្រាំបី"],
  decimal: ["Decimal", "គោលដប់"],
  "data-uri": ["Data URI", "Data URI"],
  encode: ["Encode", "អ៊ិនកូដ"],
  decode: ["Decode", "ឌីកូដ"],
  escape: ["Escape", "ដាក់សញ្ញា Escape"],
  unescape: ["Unescape", "ដកសញ្ញា Escape"],
  compress: ["Compress", "បង្ហាប់"],
  decompress: ["Decompress", "ពន្លា"],
  inspect: ["Inspect", "ពិនិត្យ"],
  detect: ["Detect", "រកឃើញ"],
  compare: ["Compare", "ប្រៀបធៀប"],
  diagnostic: ["Show diagnostics", "បង្ហាញព័ត៌មានវិនិច្ឆ័យ"],
  "from-pair": ["Join a surrogate pair", "បញ្ចូលគូ surrogate"],
  "to-pair": ["Split into a surrogate pair", "បំបែកទៅជាគូ surrogate"],
  mark: ["Mark", "សម្គាល់"],
  remove: ["Remove", "ដកចេញ"],
  scan: ["Scan", "ស្កេន"],
  space: ["Replace with a space", "ជំនួសដោយចន្លោះ"],
  visualize: ["Show visually", "បង្ហាញជារូបភាព"],
};

const FIELD_CHOICES: Record<string, Record<string, Pair>> = {
  section: { all: ["All sections", "ផ្នែកទាំងអស់"] },
  locale: { auto: ["Page language", "ភាសាទំព័រ"], en: ["English", "អង់គ្លេស"], kh: ["Khmer", "ខ្មែរ"] },
  view: {
    standard: ["Standard ASCII", "ASCII ស្តង់ដារ"],
    extended: ["Extended", "ពង្រីក"],
    printable: ["Printable characters", "តួអក្សរដែលអាចបោះពុម្ព"],
    control: ["Control characters", "តួអក្សរបញ្ជា"],
  },
  source: { compressed: ["Already compressed", "បានបង្ហាប់រួច"], raw: ["Compress the file first", "បង្ហាប់ឯកសារជាមុន"] },
};

export function encodingField(
  field: OptionField & { description?: string; descriptionKh?: string },
  overrides: Partial<OptionField> = {},
): OptionField {
  const label = LABELS[field.name];
  return {
    ...field,
    label: label?.[0] ?? field.label,
    labelKh: label?.[1] ?? field.labelKh,
    help: field.help || field.description,
    helpKh: field.helpKh || field.descriptionKh,
    options: field.options?.map((option) => {
      const text = FIELD_CHOICES[field.name]?.[option.value] ?? (field.name === "section" ? undefined : CHOICES[option.value]);
      return text ? { ...option, label: text[0], labelKh: text[1] } : option;
    }),
    ...overrides,
  };
}

export const PASTE_TEXT: Partial<OptionField> = {
  label: "Or paste hex, Base64 or a data URI",
  labelKh: "ឬបិទភ្ជាប់ hex, Base64 ឬ data URI",
  placeholder: "89 50 4E 47 …, iVBORw0KGgo… or data:image/png;base64,…",
  placeholderKh: "89 50 4E 47 …, iVBORw0KGgo… ឬ data:image/png;base64,…",
  help: undefined,
  helpKh: undefined,
  rows: 5,
};
