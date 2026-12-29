/* Khmer wording for the Audio Tools' report values, progress notes and file-count messages. The engines build English
 * phrases; each fixed phrase goes through tx() so the page language decides. English output is unchanged. Numbers, units
 * (Hz, kbps, LUFS, dBFS, MB), format names and file names are never translated. */
import { ClientToolError } from "../shared/report";
import { needFiles } from "../video/common";

/** True when the page shows Khmer (same test as runtimeT). */
export const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

const KH: Record<string, string> = {
  // summary values
  kept: "រក្សាដដែល",
  "changes with speed": "ប្តូរតាមល្បឿន",
  off: "បិទ",
  silent: "ស្ងាត់",
  light: "ស្រាល",
  medium: "មធ្យម",
  strong: "ខ្លាំង",
  "Nothing to change, so this is your original file": "គ្មានអ្វីត្រូវផ្លាស់ប្តូរទេ ដូច្នេះនេះជាឯកសារដើមរបស់អ្នក",
  // option labels used in time errors
  "Start time": "ពេលចាប់ផ្តើម",
  "End time": "ពេលបញ្ចប់",
  // progress notes
  saving: "កំពុងរក្សាទុក",
  filtering: "កំពុងត្រងសំឡេង",
  "reducing hiss": "កំពុងកាត់បន្ថយសំឡេងស៊ីស",
};

/** A fixed phrase in the page language; anything not listed stays as written. */
export const tx = (en: string): string => (khActive() ? (KH[en] ?? en) : en);

/** "reading 2 / 5" in the page language. */
export const readingNote = (i: number, n: number): string => (khActive() ? `កំពុងអាន ${i} / ${n}` : `reading ${i} / ${n}`);

/** needFiles() for audio with the count message in the page language. */
export function needAudioFiles(files: File[] | undefined, min: number, max: number): File[] {
  const list = files ?? [];
  if (khActive() && (list.length < min || list.length > max)) {
    throw new ClientToolError(
      "WRONG_FILE_COUNT",
      min === max ? `សូមផ្ទុកឡើងឯកសារសំឡេង ${min}។` : `សូមផ្ទុកឡើងឯកសារសំឡេងពី ${min} ដល់ ${max}។`,
    );
  }
  return needFiles(files, min, max, "audio");
}
