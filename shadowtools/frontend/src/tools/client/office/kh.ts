/* Khmer wording for the office family: file-type labels, option labels, the removed-metadata list and generated titles.
   English stays byte-identical; every function returns its input when the page is not Khmer. */
const isKm = () => typeof document !== "undefined" && document.documentElement.lang === "km";

const WORDS: Record<string, string> = {
  "Word document": "ឯកសារ Word",
  "Excel workbook": "សៀវភៅ Excel",
  "Text file": "ឯកសារអត្ថបទ",
  "Markdown file": "ឯកសារ Markdown",
  "HTML file": "ឯកសារ HTML",
  "Office file": "ឯកសារ Office",
  "OpenDocument text": "ឯកសារអត្ថបទ OpenDocument",
  "RTF document": "ឯកសារ RTF",
  "PowerPoint presentation": "ឯកសារបទបង្ហាញ PowerPoint",
  "Resolution (DPI)": "គុណភាពបង្ហាញ (DPI)",
  "First slide": "ស្លាយដំបូង",
  "Last slide": "ស្លាយចុងក្រោយ",
  // metadata groups listed after "remove-office-metadata"
  author: "អ្នកនិពន្ធ",
  "last editor": "អ្នកកែចុងក្រោយ",
  company: "ក្រុមហ៊ុន",
  manager: "អ្នកគ្រប់គ្រង",
  title: "ចំណងជើង",
  subject: "ប្រធានបទ",
  keywords: "ពាក្យគន្លឹះ",
  comments: "មតិយោបល់",
  template: "ទម្រង់គំរូ",
  application: "កម្មវិធី",
  dates: "កាលបរិច្ឆេទ",
  "custom properties": "លក្ខណៈសម្បត្តិផ្ទាល់ខ្លួន",
  thumbnail: "រូបតូច",
  "reviewer names": "ឈ្មោះអ្នកពិនិត្យ",
  // titles written into generated files
  Merged: "បានបញ្ចូលគ្នា",
  "Merged document": "ឯកសារដែលបានបញ្ចូលគ្នា",
  Document: "ឯកសារ",
};

/** Khmer word for a known English label; anything unknown (user data) is returned unchanged. */
export function khOffice(en: string): string {
  return isKm() ? (WORDS[en] ?? en) : en;
}

/** Language code for generated HTML pages. */
export const pageLang = () => (isKm() ? "km" : "en");
