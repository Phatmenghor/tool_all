/* Khmer text for the File & Archive tools' reports. The engines build English keys and phrases; when the page shows Khmer the
 * finished result goes through localizeArchive(): report keys, enumerations and fixed sentences become Khmer. File names, hashes,
 * numbers, sizes, algorithm names and user data are never translated. English output is returned untouched. */
import { FileOut, TextOut, type EngineResult, type ReportEngine, type ReportData } from "../shared/report";

/** True when the page shows Khmer (same test as runtimeT). */
const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

const KEY_KH: Record<string, string> = {
  file: "ឯកសារ",
  verdict: "សេចក្តីសន្និដ្ឋាន",
  safe: "សុវត្ថិភាព",
  entries: "ធាតុ",
  files: "ចំនួនឯកសារ",
  folders: "ចំនួនថត",
  sizeBytes: "ទំហំ (បៃ)",
  uncompressedBytes: "ទំហំបន្ទាប់ពីពន្លាត (បៃ)",
  uncompressedHuman: "ទំហំបន្ទាប់ពីពន្លាត (អាចអានបាន)",
  ratio: "សមាមាត្របង្ហាប់",
  passwordProtectedEntries: "ធាតុដែលមានពាក្យសម្ងាត់",
  comment: "មតិយោបល់",
  listed: "ចំនួនដែលបានរាយ",
  truncated: "ត្រូវបានកាត់ខ្លី",
  list: "បញ្ជី",
  path: "ផ្លូវ",
  type: "ប្រភេទ",
  bytes: "បៃ",
  packed: "ទំហំបង្ហាប់ (បៃ)",
  modified: "កែប្រែនៅ",
  method: "វិធីបង្ហាប់",
  encrypted: "បានអ៊ិនគ្រីប",
  problem: "បញ្ហា",
  match: "ត្រូវគ្នា",
  algorithm: "ក្បួនដោះស្រាយ",
  expected: "តម្លៃរំពឹងទុក",
  actual: "តម្លៃពិត",
  sizeBefore: "ទំហំមុន (បៃ)",
  sizeAfter: "ទំហំក្រោយ (បៃ)",
  savedPercent: "ភាគរយដែលសន្សំបាន",
  preview: "មើលជាមុន",
  note: "កំណត់ចំណាំ",
  rows: "ចំនួនជួរដេក",
  columns: "ចំនួនជួរឈរ",
  delimiter: "សញ្ញាបំបែក",
  encoding: "ការអ៊ិនកូដ",
  sheet: "សន្លឹក",
  sheets: "ចំនួនសន្លឹក",
  records: "ចំនួនកំណត់ត្រា",
  count: "ចំនួន",
  mismatches: "ចំនួនមិនត្រូវគ្នា",
  mismatch: "មិនត្រូវគ្នា",
  identical: "ដូចគ្នាបេះបិទ",
  fileBytes: "ទំហំឯកសារ (បៃ)",
  shown: "ចំនួនដែលបានបង្ហាញ",
  from: "ចាប់ពី",
  algorithmUsed: "ក្បួនដែលបានប្រើ",
};

/** Whole-word values of fixed enumerations (only for the keys in ENUM_KEYS). */
const ENUM_KH: Record<string, string> = {
  file: "ឯកសារ",
  folder: "ថត",
  link: "តំណ",
  special: "ឯកសារពិសេស",
  stored: "ទុកដោយមិនបង្ហាប់",
  comma: "ក្បៀស",
  semicolon: "ចុច-ក្បៀស",
  tab: "តាប់",
  pipe: "បន្ទាត់បញ្ឈរ",
};
const ENUM_KEYS = new Set(["type", "method", "delimiter"]);

/** Fixed sentences and fragments, longest first; numbers, sizes and names inside them are kept. */
const TEXT_RULES: Array<[RegExp, string | ((...m: string[]) => string)]> = [
  [/^Safe to extract$/, "សុវត្ថិភាពក្នុងការពន្លាត"],
  [/^Do not extract: /, "កុំពន្លាត៖ "],
  [/It has ([\d,]+) entries \(more than ([\d,]+)\)\./g, (_m, a, b) => `វាមាន ${a} ធាតុ (លើសពី ${b})។`],
  [/It expands to (.+?) \(more than (\d+) MB\)\./g, (_m, a, b) => `វាពន្លាតទៅជា ${a} (លើសពី ${b} MB)។`],
  [/It expands far more than a normal file would \(ZIP bomb\)\./g, "វាពន្លាតធំជាងឯកសារធម្មតាឆ្ងាយណាស់ (ZIP bomb)។"],
  [/\.\.\.and (\d+) more unsafe entries\./g, (_m, n) => `...និងធាតុមិនមានសុវត្ថិភាពចំនួន ${n} ទៀត។`],
  [
    /^MATCH: this file is exactly the one the (.+) checksum was made from\.$/,
    (_m, a) => `ត្រូវគ្នា៖ ឯកសារនេះគឺជាឯកសារដែល checksum ${a} ត្រូវបានបង្កើតពីវាយ៉ាងពិតប្រាកដ។`,
  ],
  [
    /^NO MATCH: this file is different from the one the checksum was made from\. Do not trust it\.$/,
    "មិនត្រូវគ្នា៖ ឯកសារនេះខុសពីឯកសារដែល checksum ត្រូវបានបង្កើតពីវា។ កុំទុកចិត្តវា។",
  ],
  [
    /File dates are not stored, so the same files always give the same ZIP\./g,
    "កាលបរិច្ឆេទឯកសារមិនត្រូវបានរក្សាទុកទេ ដូច្នេះឯកសារដដែលតែងតែផ្តល់ ZIP ដូចគ្នា។",
  ],
  [
    /File dates and owners are not stored, so the same files always give the same archive\./g,
    "កាលបរិច្ឆេទ និងម្ចាស់ឯកសារមិនត្រូវបានរក្សាទុកទេ ដូច្នេះឯកសារដដែលតែងតែផ្តល់ប័ណ្ណសារដូចគ្នា។",
  ],
  [/password protected/g, "មានពាក្យសម្ងាត់"],
  [/symbolic link/g, "តំណនិមិត្ត (symbolic link)"],
  [/special file/g, "ឯកសារពិសេស"],
  [/absolute path/g, "ផ្លូវពេញលេញ (absolute path)"],
  [/parent directory traversal \('\.\.'\)/g, "ឡើងទៅថតមេ ('..')"],
];
const TEXT_KEYS = new Set(["verdict", "problem", "note"]);

const trText = (s: string): string => TEXT_RULES.reduce((acc, [re, to]) => acc.replace(re, to as never), s);

function localizeValue(key: string, v: unknown): unknown {
  if (typeof v === "string") {
    if (ENUM_KEYS.has(key) && v in ENUM_KH) return ENUM_KH[v];
    if (TEXT_KEYS.has(key)) return trText(v);
    return v;
  }
  return localizeNode(v);
}

/** Renames known keys and replaces the fixed words of a report tree; unknown keys and all other data stay as they are. */
function localizeNode(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(localizeNode);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [KEY_KH[k] ?? k, localizeValue(k, x)]));
  }
  return v;
}

const localizeMeta = (m: ReportData): ReportData => localizeNode(m) as ReportData;

const HASH_BYTES = /^(.*)  \(([\d,]+) bytes\)$/gm;

/** Khmer version of one engine result. File bytes, names and CSV/hash text are never changed. */
export function localizeArchive(r: EngineResult): EngineResult {
  if (!khActive()) return r;
  if (r instanceof FileOut) return new FileOut(r.blob, r.filename, r.summary ? localizeMeta(r.summary) : r.summary, r.batchItems);
  if (r instanceof TextOut) {
    let text = r.text;
    if (r.mime === "application/json" && r.filename.endsWith("-contents.json"))
      text = JSON.stringify(localizeNode(JSON.parse(text)), null, 2);
    else if (r.filename === "checksum-result.json") text = JSON.stringify(localizeNode(JSON.parse(text)), null, 2);
    else if (r.filename === "hashes.txt") text = text.replace(HASH_BYTES, (_m, name, n) => `${name}  (${n} បៃ)`);
    return new TextOut(text, r.filename, r.mime, localizeMeta(r.meta), r.batchItems);
  }
  return localizeNode(r) as ReportData;
}

/** Wraps every engine so its result is localized once, in one place. */
export function localizeEngines(engines: Record<string, ReportEngine>): Record<string, ReportEngine> {
  return Object.fromEntries(Object.entries(engines).map(([slug, run]) => [slug, async (input) => localizeArchive(await run(input))]));
}

const LABEL_KH: Record<string, string> = {
  "Files to zip": "ឯកសារត្រូវ ZIP",
  "Files to archive": "ឯកសារត្រូវដាក់ក្នុងប័ណ្ណសារ",
  "ZIP file": "ឯកសារ ZIP",
  "GZ file": "ឯកសារ GZ",
  "TAR.GZ, TGZ or TAR file": "ឯកសារ TAR.GZ, TGZ ឬ TAR",
  "CSV file": "ឯកសារ CSV",
  "CSV files": "ឯកសារ CSV",
  "Excel workbook": "សៀវភៅការងារ Excel",
  "JSON file": "ឯកសារ JSON",
  "The two files": "ឯកសារទាំងពីរ",
  File: "ឯកសារ",
  Files: "ឯកសារ",
};

/** The upload label used in "Upload exactly N <label>" messages, in the page language. */
export const archiveLabel = (en: string): string => (khActive() ? (LABEL_KH[en] ?? en) : en);
