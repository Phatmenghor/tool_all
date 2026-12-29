/* Locale-aware wording for image-tool summaries (English stays byte-identical). */
const isKm = () => typeof document !== "undefined" && document.documentElement.lang === "km";
const pick = (en: string, km: string) => (isKm() ? km : en);

export const imgWords = {
  keptOriginal: () => pick("Already optimal · kept original", "បានបង្រួមល្អបំផុតហើយ · រក្សាឯកសារដើម"),
  saved: (pct: number, from: string) => pick(`Saved ${pct}% (from ${from})`, `សន្សំបាន ${pct}% (ពី ${from})`),
  from: (from: string) => pick(`From ${from}`, `ពី ${from}`),
  frames: (n: number) => pick(`${n} frames`, `${n} ស៊ុម`),
  files: (n: number) => pick(`${n} files`, `${n} ឯកសារ`),
  couldNotProcess: () => pick("Could not process the image.", "មិនអាចដំណើរការរូបភាពបានទេ។"),
  noMetadata: () => pick("No metadata found · saved clean", "រកមិនឃើញទិន្នន័យមេតា · បានរក្សាទុកស្អាត"),
  removed: (items: string[]) => pick(`Removed ${items.join(", ")}`, `បានលុប ${items.join(", ")}`),
  exifTags: (n: number) => pick(`${n} EXIF tag${n === 1 ? "" : "s"}`, `ស្លាក EXIF ${n}`),
  gps: () => pick("GPS location", "ទីតាំង GPS"),
  comments: () => pick("comments", "មតិយោបល់"),
  autoOriented: () => pick("auto-oriented", "បង្វិលទិសដោយស្វ័យប្រវត្តិ"),
  icc: () => pick("ICC profile", "ប្រូហ្វាល ICC"),
};
