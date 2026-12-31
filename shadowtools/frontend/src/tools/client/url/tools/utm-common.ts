/* Shared pieces of the UTM tools: option builders and the function that applies utm values to a URL. */
import type { Opts } from "../../shared/opts";
import { bo, fail, se, tx, type Pair, type UrlOption } from "../core/b-kit";
import { setParam, splitUrl, joinUrl, type SpaceStyle } from "../core/b-utm";

export const REFS = ["ga-utm", "rfc3986", "whatwg-url"];
export const L_UTM: Pair = [
  "UTM values are free text chosen by you: the tool formats and validates them but cannot know your analytics naming rules. Names are case-sensitive in most analytics tools, so keep one convention. Google Analytics 4 expects utm_source, utm_medium and utm_campaign; others are optional.",
  "តម្លៃ UTM ជាអត្ថបទសេរីដែលអ្នកជ្រើស៖ ឧបករណ៍ធ្វើទម្រង់ និងផ្ទៀងផ្ទាត់ តែមិនអាចដឹងច្បាប់ដាក់ឈ្មោះ analytics របស់អ្នកទេ។ ឈ្មោះប្រកាន់អក្សរធំតូចក្នុង analytics ភាគច្រើន ដូច្នេះរក្សាអនុសញ្ញាតែមួយ។ Google Analytics 4 រំពឹង utm_source utm_medium និង utm_campaign ចំណែកផ្សេងជាជម្រើស។",
];

export const spaceOpt: UrlOption = se("spaces", ["percent", "plus", "hyphen", "underscore"], "hyphen", [
  "How spaces inside values are written.",
  "របៀបសរសេរចន្លោះក្នុងតម្លៃ។",
]);
export const lowerOpt = bo("lowercase", true, [
  "Lowercase the values (recommended: analytics treats Email and email as different).",
  "ធ្វើតម្លៃជាអក្សរតូច (ណែនាំ៖ analytics ចាត់ Email និង email ជាខុសគ្នា)។",
]);
export const overwriteOpt = bo("overwrite", true, [
  "Replace utm_ parameters already in the URL (otherwise the existing ones are kept).",
  "ជំនួសប៉ារ៉ាម៉ែត្រ utm_ ដែលមានស្រាប់ក្នុង URL (បើមិនដូច្នេះទេ រក្សាវាដដែល)។",
]);
export const field = (name: string, en: string, kh: string, def = "") => tx(name, def, [en, kh]);

export interface UtmValues {
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
  id: string;
  [k: string]: string;
}

export const utmFieldOpts: UrlOption[] = [
  field(
    "source",
    "utm_source: where the traffic comes from (newsletter, google, facebook).",
    "utm_source៖ កន្លែងដែលចរាចរមកពី (newsletter google facebook)។",
  ),
  field("medium", "utm_medium: the channel type (email, cpc, social).", "utm_medium៖ ប្រភេទឆានែល (email cpc social)។"),
  field("campaign", "utm_campaign: the campaign name.", "utm_campaign៖ ឈ្មោះយុទ្ធនាការ។"),
  field("term", "utm_term: paid keyword (optional).", "utm_term៖ ពាក្យគន្លឹះបង់ប្រាក់ (ជាជម្រើស)។"),
  field("content", "utm_content: ad or link variant (optional).", "utm_content៖ វ៉ារ្យ៉ង់ការផ្សាយ ឬតំណ (ជាជម្រើស)។"),
  field("id", "utm_id: campaign id (optional, used by GA4 imports).", "utm_id៖ លេខសម្គាល់យុទ្ធនាការ (ជាជម្រើស ប្រើដោយ GA4)។"),
];

export function fmtValue(v: string, o: Opts): string {
  const t = v.trim();
  return o.bool("lowercase", true) ? t.toLowerCase() : t;
}

/** Applies the utm values to one URL line; returns the URL and notes. */
export function applyUtm(line: string, vals: Record<string, string>, o: Opts): { url: string; notes: string[] } {
  const p = splitUrl(line);
  const notes: string[] = [];
  const space = o.choice("spaces", ["percent", "plus", "hyphen", "underscore"] as const, "hyphen") as SpaceStyle;
  for (const [k, v] of Object.entries(vals)) {
    const name = k.startsWith("utm_") ? k : `utm_${k}`;
    if (!v.trim()) continue;
    if (!o.bool("overwrite", true) && p.segs.some((s) => s.name === name)) {
      notes.push(`${name} already present: kept`);
      continue;
    }
    setParam(p, name, fmtValue(v, o), space);
  }
  return { url: joinUrl(p), notes };
}

export function utmValues(o: Opts, keys = ["source", "medium", "campaign", "term", "content", "id"]): Record<string, string> {
  const r: Record<string, string> = {};
  for (const k of keys) r[k] = o.str(k, "") ?? "";
  return r;
}

export function requireBase(line: string): string {
  const t = line.trim();
  if (!/^(https?:\/\/|\/\/)?[^\s/?#]+\.[^\s/?#]+/i.test(t) && !/^https?:\/\//i.test(t)) fail("bNeedWebUrl");
  return /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t.replace(/^\/\//, "")}`;
}

export const requiredMissing = (vals: Record<string, string>): string[] =>
  ["source", "medium", "campaign"].filter((k) => !(vals[k] ?? "").trim());
