/* Khmer for the fixed English text the video tools write themselves: summary keys and values, notes, progress details, and
 * the few error sentences that are not already in the message files. One step in `outFile` / `videoError` (common.ts)
 * instead of a patch per tool. Numbers, units (MB, KB, s, x), file names and format names are never translated; English
 * output is returned untouched. */

export const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

const KEYS: Record<string, string> = {
  format: "ទ្រង់ទ្រាយ",
  size: "ទំហំ",
  resolution: "គុណភាពបង្ហាញ",
  before: "មុន",
  after: "ក្រោយ",
  saved: "សន្សំបាន",
  target: "គោលដៅ",
  result: "លទ្ធផល",
  fits: "ស៊ីនឹងទំហំគោលដៅ",
  note: "កំណត់ចំណាំ",
  from: "ចាប់ពី",
  to: "ដល់",
  start: "ចាប់ផ្តើម",
  end: "បញ្ចប់",
  picture: "រូបភាព",
  file: "ឯកសារ",
  fit: "របៀបសម្រួលទំហំ",
  rotate: "ការបង្វិល",
  mirror: "ការត្រឡប់",
  length: "រយៈពេល",
  clips: "ចំនួនឈុតវីដេអូ",
  transition: "ការផ្លាស់ប្តូរ",
  speed: "ល្បឿន",
  frames: "ចំនួនស៊ុម",
};

/** Whole values (also each word of "look (1.0 s)"). */
const VALUES: Record<string, string> = {
  yes: "បាន",
  no: "មិនបាន",
  unchanged: "មិនបានប្តូរ",
  none: "គ្មាន",
  crop: "កាត់គែម",
  pad: "បន្ថែមគែមខ្មៅ",
  stretch: "ទាញលាត",
  h: "ផ្ដេក",
  v: "បញ្ឈរ",
  both: "ទាំងពីរ",
  "0": "0°",
  "90cw": "90° តាមទ្រនិចនាឡិកា",
  "90ccw": "90° ច្រាសទ្រនិចនាឡិកា",
  "180": "180°",
  fade: "រលាយបន្តិចម្ដងៗ",
  dip: "ងងឹតបន្តិចរួចភ្លឺឡើង",
  slide_left: "រុញទៅឆ្វេង",
  slide_right: "រុញទៅស្តាំ",
  slide_up: "រុញឡើងលើ",
  slide_down: "រុញចុះក្រោម",
  wipe: "ជូតឆ្លង",
  circle: "រង្វង់",
  zoom: "ពង្រីក",
  mixed: "លាយច្រើនបែប",
};

const SENTENCES: Record<string, string> = {
  "Nothing to change, so this is your original file": "គ្មានអ្វីត្រូវប្តូរទេ ដូច្នេះនេះជាឯកសារដើមរបស់អ្នក",
  "This video is already very small, so re-encoding could not shrink it": "វីដេអូនេះតូចណាស់ហើយ ដូច្នេះការអ៊ិនកូដឡើងវិញមិនអាចធ្វើឱ្យតូចជាងនេះទេ",
  "The animation was shortened because a clip is short": "ចលនាត្រូវបានបន្ថយរយៈពេល ព្រោះមានឈុតវីដេអូមួយខ្លី",
  "reading frames": "កំពុងអានស៊ុម",
  "building the GIF": "កំពុងបង្កើត GIF",
  "Start time": "ម៉ោងចាប់ផ្តើម",
  "End time": "ម៉ោងបញ្ចប់",
  "this browser cannot read it": "កម្មវិធីរុករកនេះមិនអាចអានវាបានទេ",
  "its format is not known": "មិនស្គាល់ទ្រង់ទ្រាយរបស់វា",
  "this browser cannot write it in the chosen format": "កម្មវិធីរុករកនេះមិនអាចសរសេរវាក្នុងទ្រង់ទ្រាយដែលបានជ្រើសទេ",
};

const noun = (w: string) => (w === "video" ? "វីដេអូ" : w);

/** One English phrase in the page language; unknown text is returned as it is. */
export function vk(english: string): string {
  if (!khActive()) return english;
  if (SENTENCES[english]) return SENTENCES[english];
  const failed = /^This video cannot be converted here(?:: (.*))?\.$/.exec(english);
  if (failed) {
    const why = failed[1]?.split(", ").map(vk).join("، ");
    return `វីដេអូនេះមិនអាចបំលែងនៅទីនេះបានទេ${why ? `៖ ${why}` : ""}។`;
  }
  const two = /^Upload (\d+) to (\d+) (\w+) files\.$/.exec(english);
  if (two) return `សូមផ្ទុកឡើងឯកសារ${noun(two[3])} ពី ${two[1]} ដល់ ${two[2]}។`;
  const one = /^Upload (\d+) (\w+) files?\.$/.exec(english);
  if (one) return `សូមផ្ទុកឡើងឯកសារ${noun(one[2])} ចំនួន ${one[1]}។`;
  const cap = /^Limited to (\d+) pixels on the long side$/.exec(english);
  if (cap) return `កំណត់ត្រឹម ${cap[1]} ភីកសែលលើជ្រុងវែង`;
  return english;
}

const value = (v: string): string => {
  if (VALUES[v]) return VALUES[v];
  if (SENTENCES[v] || /^(Limited to|Upload) /.test(v)) return vk(v);
  const withTime = /^(\w+) (\(\d+(?:\.\d+)? s\))$/.exec(v); // "fade (0.5 s)"
  if (withTime && VALUES[withTime[1]]) return `${VALUES[withTime[1]]} ${withTime[2]}`;
  return v;
};

/** A finished summary in the page language: keys renamed, enumerations and notes translated. */
export function localizeSummary<T extends Record<string, unknown>>(summary: T): T {
  if (!khActive()) return summary;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(summary)) out[KEYS[k] ?? k] = typeof v === "string" ? value(v) : v;
  return out as T;
}
