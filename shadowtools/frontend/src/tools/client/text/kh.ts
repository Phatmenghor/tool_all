/* Khmer wording for the Text Tools' reports. The engines build English phrases; each phrase goes through tx() so the page
 * language decides. English output is unchanged. User text, list items and numbers are never translated. */

/** True when the page shows Khmer (same test as runtimeT). */
export const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

const KH = {
  "some text": "អក្សរ",
  "List A": "បញ្ជី A",
  "List B": "បញ្ជី B",
  "Only in list A": "មានតែក្នុងបញ្ជី A",
  "Only in list B": "មានតែក្នុងបញ្ជី B",
  "In both lists": "មានក្នុងបញ្ជីទាំងពីរ",
  "(none)": "(គ្មាន)",
  "No email addresses found.": "រកមិនឃើញអាសយដ្ឋានអ៊ីមែលទេ។",
  "No web addresses (URLs) found.": "រកមិនឃើញអាសយដ្ឋានគេហទំព័រ (URL) ទេ។",
  "No words found.": "រកមិនឃើញពាក្យទេ។",
  "Total words": "ចំនួនពាក្យសរុប",
  "Different words": "ចំនួនពាក្យខុសគ្នា",
  Word: "ពាក្យ",
  Count: "ចំនួន",
  Share: "ភាគរយ",
} as const;

export type KhKey = keyof typeof KH;

/** The phrase in the page language. */
export const tx = (en: KhKey): string => (khActive() ? KH[en] : en);

/** Width on screen: Khmer vowel signs and other combining marks take no column. */
export const shownWidth = (s: string): number => [...s].filter((c) => !/\p{M}/u.test(c)).length;
