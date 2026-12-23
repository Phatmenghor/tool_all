"use client";

/* Khmer for the words used by the PDF page tools (sign, split, page picker, position placers). The English text is the key,
 * so English stays exactly as written in the components and a missing Khmer line simply falls back to English. */
import { useMemo } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";

export const PDF_UI_KH: Record<string, string> = {
  // split planner
  "Every page": "រាល់ទំព័រ",
  "One file per page": "មួយឯកសារក្នុងមួយទំព័រ",
  Groups: "ក្រុម",
  "Every N pages": "រាល់ N ទំព័រ",
  "Equal parts": "ផ្នែកស្មើគ្នា",
  "Into N files": "ជា N ឯកសារ",
  Ranges: "ជួរទំព័រ",
  "Pick pages": "ជ្រើសទំព័រ",
  "File size": "ទំហំឯកសារ",
  "Max MB each": "អតិបរមា MB ក្នុងមួយឯកសារ",
  "Split mode": "របៀបបំបែក",
  "Pages per file": "ទំព័រក្នុងមួយឯកសារ",
  "Split into": "បំបែកជា",
  "Max size": "ទំហំអតិបរមា",
  pages: "ទំព័រ",
  files: "ឯកសារ",
  "Page ranges": "ជួរទំព័រ",
  "Each group between “;” becomes its own file. Use commas inside a group (1-2, 5) to join pages.":
    "ក្រុមនីមួយៗដែលបំបែកដោយ «;» ក្លាយជាឯកសារមួយ។ ប្រើសញ្ញាក្បៀសក្នុងក្រុម (1-2, 5) ដើម្បីបូកទំព័រចូលគ្នា។",
  "Every page is saved as its own PDF.": "រាល់ទំព័រត្រូវបានរក្សាទុកជា PDF ដាច់ដោយឡែក។",
  "Add a PDF to see what it will make.": "បន្ថែម PDF ដើម្បីមើលអ្វីដែលវានឹងបង្កើត។",
  "Preview PDF:": "មើល PDF ជាមុន៖",
  "Select PDF to preview split": "ជ្រើសរើស PDF ដើម្បីមើលការបំបែកជាមុន",
  "Splits into files of up to {{mb}} MB, keeping whole pages together.": "បំបែកជាឯកសារធំបំផុត {{mb}} MB ដោយរក្សាទំព័រទាំងមូលជាមួយគ្នា។",
  "Type the pages for each file to see the result.": "វាយទំព័រសម្រាប់ឯកសារនីមួយៗ ដើម្បីមើលលទ្ធផល។",
  "{{count}} files from {{total}} pages": "{{count}} ឯកសារពី {{total}} ទំព័រ",
  "{{count}} file from {{total}} pages": "{{count}} ឯកសារពី {{total}} ទំព័រ",
  " · Previewing {{name}}; {{count}} PDFs total": " · កំពុងមើល {{name}}; សរុប {{count}} PDF",
  "+{{n}} more": "+{{n}} ទៀត",
  // page preview
  "Add a PDF above to preview it here.": "បន្ថែម PDF ខាងលើ ដើម្បីមើលជាមុននៅទីនេះ។",
  Page: "ទំព័រ",
  "Previous page": "ទំព័រមុន",
  "Next page": "ទំព័របន្ទាប់",
  "Go to page": "ទៅកាន់ទំព័រ",
  "Type a page number": "វាយលេខទំព័រ",
  "Toggle alignment grid": "បើក/បិទក្រឡាតម្រឹម",
  "Toggle grid": "បើក/បិទក្រឡា",
  Grid: "ក្រឡា",
  "Rotate 15 degrees": "បង្វិល 15 ដឺក្រេ",
  "Rotate 15°": "បង្វិល 15°",
  "Reset position": "កំណត់ទីតាំងឡើងវិញ",
  Reset: "កំណត់ឡើងវិញ",
  "Page {{n}}": "ទំព័រ {{n}}",
  "This page could not be shown.": "មិនអាចបង្ហាញទំព័រនេះបានទេ។",
  "Drag to rotate": "អូសដើម្បីបង្វិល",
  "Drag to resize": "អូសដើម្បីប្តូរទំហំ",
  "Drag on the page to move it. Fine-tune size and angle in the options below.": "អូសលើទំព័រដើម្បីផ្លាស់ទី។ កែតម្រូវទំហំ និងមុំនៅក្នុងជម្រើសខាងក្រោម។",
  // page picker
  "Add a PDF above to pick its pages here.": "បន្ថែម PDF ខាងលើ ដើម្បីជ្រើសទំព័ររបស់វានៅទីនេះ។",
  "No page picked, so every page will be {{verb}}d.": "មិនទាន់ជ្រើសទំព័រទេ ដូច្នេះគ្រប់ទំព័រនឹងត្រូវបាន {{verb}}។",
  "Tap the pages you want to {{verb}}.": "ចុចលើទំព័រដែលអ្នកចង់ {{verb}}។",
  "Drag a page to a new spot.": "អូសទំព័រទៅទីតាំងថ្មី។",
  Invert: "បញ្ច្រាសការជ្រើស",
  Reverse: "បញ្ច្រាសលំដាប់",
  "Page order": "លំដាប់ទំព័រ",
  All: "ទាំងអស់",
  None: "គ្មាន",
  Odd: "សេស",
  Even: "គូ",
  "{{n}} of {{total}} pages to {{verb}}": "{{n}} ក្នុងចំណោម {{total}} ទំព័រ ដើម្បី{{verb}}",
  "verb:convert": "បំលែង",
  "verb:rotate": "បង្វិល",
  "verb:remove": "ដកចេញ",
  "verb:extract": "ដកស្រង់",
  "verb:move": "ផ្លាស់ទី",
  "verb:choose": "ជ្រើសរើស",
  Pages: "ទំព័រ",
  // position fields
  "Position (% of page)": "ទីតាំង (% នៃទំព័រ)",
  "Across (%)": "ផ្តេក (%)",
  Across: "ផ្តេក",
  "Down (%)": "បញ្ឈរ (%)",
  Down: "បញ្ឈរ",
  // live previews
  "Swap PDF": "ប្តូរ PDF",
  "Apply to all": "អនុវត្តលើទាំងអស់",
  "Apply to all pages": "អនុវត្តលើគ្រប់ទំព័រ",
  "Only this page": "តែទំព័រនេះ",
  "This page's own number. Drag it anywhere on the page.": "លេខរបស់ទំព័រនេះ។ អូសវាទៅកន្លែងណាក៏បានលើទំព័រ។",
  // placers
  "Top left": "ខាងលើឆ្វេង",
  "Top center": "ខាងលើកណ្តាល",
  "Top right": "ខាងលើស្តាំ",
  Center: "កណ្តាល",
  "Bottom left": "ខាងក្រោមឆ្វេង",
  "Bottom center": "ខាងក្រោមកណ្តាល",
  "Bottom right": "ខាងក្រោមស្តាំ",
  "Your text": "អត្ថបទរបស់អ្នក",
  "Quick positions": "ទីតាំងរហ័ស",
  "Add a PDF above to place the image on its page.": "បន្ថែម PDF ខាងលើ ដើម្បីដាក់រូបភាពលើទំព័ររបស់វា។",
  "Add a PDF above to place the text on its page.": "បន្ថែម PDF ខាងលើ ដើម្បីដាក់អត្ថបទលើទំព័ររបស់វា។",
  "This page could not be shown. You can still use the number fields below.": "មិនអាចបង្ហាញទំព័រនេះបានទេ។ អ្នកនៅតែអាចប្រើប្រអប់លេខខាងក្រោម។",
  "Image position: drag to move, arrow keys to nudge": "ទីតាំងរូបភាព៖ អូសដើម្បីផ្លាស់ទី ឬប្រើព្រួញដើម្បីរំកិល",
  "Text position: drag to move, arrow keys to nudge, + and - change the size": "ទីតាំងអត្ថបទ៖ អូសដើម្បីផ្លាស់ទី ប្រើព្រួញដើម្បីរំកិល ហើយ + និង - ប្តូរទំហំ",
  "Choose the image above to place it here.": "ជ្រើសរូបភាពខាងលើ ដើម្បីដាក់វានៅទីនេះ។",
  "Add a PDF above to preview the headers and footers here.": "បន្ថែម PDF ខាងលើ ដើម្បីមើលក្បាលទំព័រ និងបាតទំព័រជាមុននៅទីនេះ។",
  "This page could not be shown. You can still use the fields below.": "មិនអាចបង្ហាញទំព័រនេះបានទេ។ អ្នកនៅតែអាចប្រើប្រអប់ខាងក្រោម។",
  "Edit this text": "កែអត្ថបទនេះ",
  "{{label}} margin: drag or use the arrow keys": "គែម{{label}}៖ អូស ឬប្រើព្រួញ",
  "Add a PDF above to see what will be kept.": "បន្ថែម PDF ខាងលើ ដើម្បីមើលអ្វីដែលនឹងរក្សាទុក។",
  "This page could not be shown. You can still use the fields.": "មិនអាចបង្ហាញទំព័រនេះបានទេ។ អ្នកនៅតែអាចប្រើប្រអប់។",
  "{{label}} trim: drag or use the arrow keys": "ការកាត់{{label}}៖ អូស ឬប្រើព្រួញ",
  Top: "ខាងលើ",
  Bottom: "ខាងក្រោម",
  Left: "ឆ្វេង",
  Right: "ស្តាំ",
  // sign editor
  "Add a PDF above to sign it.": "បន្ថែម PDF ខាងលើ ដើម្បីចុះហត្ថលេខា។",
  "Could not add this signature.": "មិនអាចបន្ថែមហត្ថលេខានេះបានទេ។",
  "Draw your signature first.": "សូមគូរហត្ថលេខារបស់អ្នកជាមុនសិន។",
  "Type your name first.": "សូមវាយឈ្មោះរបស់អ្នកជាមុនសិន។",
  "Ink colour": "ពណ៌ទឹកថ្នាំ",
  "Page {{n}}, {{count}} signature": "ទំព័រ {{n}}, ហត្ថលេខា {{count}}",
  "Page {{n}}, {{count}} signatures": "ទំព័រ {{n}}, ហត្ថលេខា {{count}}",
  "Add to page {{n}}": "បន្ថែមទៅទំព័រ {{n}}",
  Draw: "គូរ",
  Type: "វាយ",
  Upload: "ផ្ទុកឡើង",
  "Copy to all pages": "ចម្លងទៅគ្រប់ទំព័រ",
  "Signature drawing pad": "ក្តារគូរហត្ថលេខា",
  Pen: "ប៊ិច",
  "Pen thickness": "កម្រាស់ប៊ិច",
  Clear: "សម្អាត",
  Cancel: "បោះបង់",
  "Typed signature": "ហត្ថលេខាដែលបានវាយ",
  "Your name": "ឈ្មោះរបស់អ្នក",
  "Signature font": "ពុម្ពអក្សរហត្ថលេខា",
  "Signature: drag to move": "ហត្ថលេខា៖ អូសដើម្បីផ្លាស់ទី",
  "Remove signature": "ដកហត្ថលេខាចេញ",
  Remove: "ដកចេញ",
  Width: "ទទឹង",
  Height: "កម្ពស់",
  Zoom: "ពង្រីក",
  "{{count}} signature on this PDF · drag to move · drag the edge dots to stretch width or height, the corner dot to zoom · drag to the bin or press Delete to remove":
    "ហត្ថលេខា {{count}} លើ PDF នេះ · អូសដើម្បីផ្លាស់ទី · អូសចំណុចគែមដើម្បីបន្លាតទទឹង ឬកម្ពស់ អូសចំណុចជ្រុងដើម្បីពង្រីក · អូសទៅធុងសំរាម ឬចុច Delete ដើម្បីដកចេញ",
  "{{count}} signatures on this PDF · drag to move · drag the edge dots to stretch width or height, the corner dot to zoom · drag to the bin or press Delete to remove":
    "ហត្ថលេខា {{count}} លើ PDF នេះ · អូសដើម្បីផ្លាស់ទី · អូសចំណុចគែមដើម្បីបន្លាតទទឹង ឬកម្ពស់ អូសចំណុចជ្រុងដើម្បីពង្រីក · អូសទៅធុងសំរាម ឬចុច Delete ដើម្បីដកចេញ",
  "Draw, type or upload a signature, then drag it into place.": "គូរ វាយ ឬផ្ទុកឡើងហត្ថលេខា រួចអូសវាទៅកន្លែងរបស់វា។",
};

export type PdfUiT = ((en: string, vars?: Record<string, string | number>) => string) & { kh: boolean };

/** `tr("English text", { n: 3 })`: Khmer when the page is Khmer and a line exists, English otherwise. {{vars}} are filled in. */
export function usePdfUi(): PdfUiT {
  const { locale } = useOptionalI18n();
  return useMemo(() => {
    const kh = locale === "kh";
    const tr = ((en: string, vars?: Record<string, string | number>) => {
      const text = (kh && PDF_UI_KH[en]) || (en.startsWith("verb:") ? en.slice(5) : en);
      return vars ? text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{{${k}}}`)) : text;
    }) as PdfUiT;
    tr.kh = kh;
    return tr;
  }, [locale]);
}
