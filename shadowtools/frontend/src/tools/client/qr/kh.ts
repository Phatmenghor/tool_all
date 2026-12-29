/* Khmer wording for the QR & Barcode notes that engines build as plain sentences (everything else goes through runtimeT).
 * English stays byte-identical; Khmer is chosen only when the page shows Khmer (same test as runtimeT). */
const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

/** Returns the English sentence, or its Khmer form when the page shows Khmer. */
const pick = (en: string, km: () => string): string => (khActive() ? km() : en);

export const qrNote = {
  isbn10AsEan13: (full13: string) =>
    pick(`An ISBN-10 is printed as the EAN-13 barcode ${full13}.`, () => `ISBN-10 ត្រូវបានបោះពុម្ពជាបាកូដ EAN-13 ${full13}។`),
  itfLeadingZero: () =>
    pick("ITF needs an even number of digits, so a leading 0 was added.", () => "ITF ត្រូវការចំនួនខ្ទង់ជាគូ ដូច្នេះបានបន្ថែមលេខ 0 នៅខាងមុខ។"),
  code39Capitals: () => pick("Letters were turned into capitals.", () => "អក្សរតូចត្រូវបានប្តូរទៅជាអក្សរធំ។"),
  styledNotReadable: () =>
    pick(
      "This design could not be read back by our scanner. Try square dots, a smaller logo, a larger size or stronger error correction before printing.",
      () =>
        "ម៉ាស៊ីនស្កេនរបស់យើងមិនអាចអានការរចនានេះត្រឡប់មកវិញបានទេ។ មុនបោះពុម្ព សូមសាកល្បងចំណុចការ៉េ និមិត្តសញ្ញាតូចជាងមុន ទំហំធំជាងមុន ឬកម្រិតកែកំហុសខ្ពស់ជាងមុន។",
    ),
  noCodeFound: () =>
    pick(
      "No code was found. Try a sharper, larger picture with the whole code in view and a plain border around it.",
      () => "រកមិនឃើញកូដទេ។ សូមសាកល្បងរូបភាពច្បាស់ជាង ធំជាង ដែលឃើញកូដទាំងមូល ហើយមានគែមស្អាតជុំវិញកូដ។",
    ),
  noCodeOnPages: () => pick("No code was found on the scanned pages.", () => "រកមិនឃើញកូដនៅលើទំព័រដែលបានស្កេនទេ។"),
  pagesLimited: (limit: number, total: number, max: number) =>
    pick(
      `Only the first ${limit} of ${total} pages were scanned. Raise the page limit (up to ${max}) or split the PDF.`,
      () => `បានស្កេនតែ ${limit} ទំព័រដំបូងក្នុងចំណោម ${total} ទំព័រប៉ុណ្ណោះ។ សូមបង្កើនដែនកំណត់ទំព័រ (រហូតដល់ ${max}) ឬបំបែក PDF។`,
    ),
  captionsSkipped: (n: number) =>
    pick(
      `${n} caption(s) were left out because they use letters the printed font cannot show. The codes themselves are complete.`,
      () => `ចំណងជើង ${n} ត្រូវបានលុបចេញ ព្រោះប្រើអក្សរដែលពុម្ពអក្សរបោះពុម្ពមិនអាចបង្ហាញបាន។ កូដខ្លួនឯងពេញលេញ។`,
    ),
  lineError: (n: number, snippet: string, message: string) =>
    pick(`Line ${n} (${snippet}): ${message}`, () => `ជួរទី ${n} (${snippet}): ${message}`),
};
