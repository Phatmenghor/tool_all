/* Authoring kit for agent A tools: compact option builders (each with its own EN + KH description) and the `mk` spec shorthand. */
import { Opts } from "../../shared/opts";
import { defineTool, type Pair, type Sample, type UrlOption, type UrlTool } from "./spec";

export { Opts };
export type { Pair, Sample, UrlOption, UrlTool };

export const tx = (name: string, def: string, en: string, kh: string): UrlOption => ({ name, type: "text", default: def, desc: [en, kh] });
export const ta = (name: string, en: string, kh: string, def = ""): UrlOption => ({ name, type: "textarea", default: def, desc: [en, kh] });
export const bo = (name: string, def: boolean, en: string, kh: string): UrlOption => ({
  name,
  type: "boolean",
  default: def,
  desc: [en, kh],
});
export const nu = (name: string, def: number, min: number, max: number, en: string, kh: string): UrlOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc: [en, kh],
});
export const se = (name: string, values: readonly string[], def: string, en: string, kh: string): UrlOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc: [en, kh],
});
export const pw = (name: string, en: string, kh: string): UrlOption => ({ name, type: "password", default: "", desc: [en, kh] });

export const INPUT: UrlOption = { name: "input", type: "textarea", required: true };

// ------------------------------------------------------------------------------------------------- shared options
export const O = {
  assume: bo(
    "assumeScheme",
    true,
    "When a line has no scheme, add https:// before parsing (so example.com/a works).",
    "ពេលបន្ទាត់គ្មាន scheme សូមបន្ថែម https:// មុនពេលញែក (ដូច្នេះ example.com/a ដំណើរការ)។",
  ),
  reveal: bo(
    "reveal",
    false,
    "Show passwords and secret parameter values. Off by default: they are masked as ***.",
    "បង្ហាញពាក្យសម្ងាត់ និងតម្លៃប៉ារ៉ាម៉ែត្រសម្ងាត់។ បិទជាលំនាំដើម៖ ពួកវាត្រូវបានបិទបាំងជា ***។",
  ),
  plus: bo(
    "plusAsSpace",
    true,
    "Read + as a space (application/x-www-form-urlencoded, the browser query rule).",
    "អាន + ជាចន្លោះ (application/x-www-form-urlencoded ជាច្បាប់ query របស់កម្មវិធីរុករក)។",
  ),
  style: se(
    "style",
    ["rfc3986", "form"],
    "rfc3986",
    "Encoding style: rfc3986 writes a space as %20, form writes it as + (form-urlencoded).",
    "រចនាប័ទ្មអ៊ិនកូដ៖ rfc3986 សរសេរចន្លោះជា %20 ហើយ form សរសេរជា + (form-urlencoded)។",
  ),
  sort: bo("sort", false, "Sort the parameters by name.", "តម្រៀបប៉ារ៉ាម៉ែត្រតាមឈ្មោះ។"),
  base: tx(
    "base",
    "https://example.com/a/b/c",
    "Base URL used to resolve relative references (RFC 3986 section 5).",
    "URL មូលដ្ឋានសម្រាប់ដោះស្រាយតំណធៀប (RFC 3986 ផ្នែក 5)។",
  ),
  other: ta("other", "The second URL or query string to compare or merge with.", "URL ឬ query string ទីពីរសម្រាប់ប្រៀបធៀប ឬបញ្ចូលគ្នា។"),
  names: ta(
    "names",
    "Parameter names, one per line. A trailing * matches a prefix (utm_*).",
    "ឈ្មោះប៉ារ៉ាម៉ែត្រ មួយក្នុងមួយបន្ទាត់។ * នៅចុងត្រូវនឹងបុព្វបទ (utm_*)។",
  ),
  keepOrder: bo("keepOrder", true, "Keep the original order of the parameters.", "រក្សាលំដាប់ដើមនៃប៉ារ៉ាម៉ែត្រ។"),
} as const;

/** Shared honest-limit sentences. */
export const L = {
  whatwg:
    "Web URLs are parsed with the browser WHATWG URL engine, which is more forgiving than RFC 3986/3987 (it repairs backslashes, strips tabs and newlines, and percent-encodes some characters), so its result can differ from a strict RFC 3986 parser.",
  whatwgKh:
    "URL គេហទំព័រត្រូវបានញែកដោយម៉ាស៊ីន WHATWG URL របស់កម្មវិធីរុករក ដែលអត់ធ្មត់ជាង RFC 3986/3987 (វាកែ backslash លុប tab និងបន្ទាត់ថ្មី ហើយ percent-encode តួអក្សរខ្លះ) ដូច្នេះលទ្ធផលអាចខុសពីកម្មវិធីញែក RFC 3986 តឹងរ៉ឹង។",
  bulk: "Bulk input is capped at 100,000 lines of at most 4,096 characters each and 5,000,000 characters in total.",
  bulkKh: "ទិន្នន័យច្រើនត្រូវកំណត់ត្រឹម ១០០,០០០ បន្ទាត់ ក្នុងមួយបន្ទាត់មិនលើស ៤,០៩៦ តួអក្សរ និងសរុប ៥,០០០,០០០ តួអក្សរ។",
  local: "Everything runs in this browser tab; no URL is sent anywhere.",
  localKh: "អ្វីៗទាំងអស់ដំណើរការក្នុងផ្ទាំងកម្មវិធីរុករកនេះ គ្មាន URL ណាត្រូវបានផ្ញើទៅកន្លែងណាទេ។",
} as const;

/** Compact tool description. */
export interface Spec {
  kh: string;
  ov: Pair;
  use: Pair;
  lim: Pair;
  opts?: readonly UrlOption[];
  input?: boolean;
  s: readonly [Sample, Sample];
  rel: readonly string[];
  refs: readonly string[];
  sensitive?: boolean;
  volatile?: boolean;
  run: UrlTool["run"];
}

export function mk(d: Spec): UrlTool {
  const input = d.input ?? true;
  return defineTool({
    nameKh: d.kh,
    overview: d.ov,
    use: d.use,
    limit: d.lim,
    options: input ? [INPUT, ...(d.opts ?? [])] : (d.opts ?? []),
    input,
    samples: [d.s[0], d.s[1]],
    related: d.rel,
    refs: d.refs,
    ...(d.sensitive ? { sensitive: true } : {}),
    ...(d.volatile ? { volatile: true } : {}),
    run: d.run,
  });
}

/** Builds a limit pair from sentences, appending the shared WHATWG and bulk notes when asked. */
export function limit(en: string, kh: string, o: { whatwg?: boolean; bulk?: boolean; local?: boolean } = {}): Pair {
  const e = [en];
  const k = [kh];
  if (o.whatwg) {
    e.push(L.whatwg);
    k.push(L.whatwgKh);
  }
  if (o.bulk) {
    e.push(L.bulk);
    k.push(L.bulkKh);
  }
  if (o.local) {
    e.push(L.local);
    k.push(L.localKh);
  }
  return [e.join(" "), k.join(" ")];
}

/** Reads a textarea option as trimmed non-empty lines. */
export function listOpt(o: Opts, name: string): string[] {
  return (o.str(name, "", false, null, 1_000_000) ?? "")
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Lines of `key=value` (first `=` splits); a line without `=` gives an empty value. */
export function kvLines(text: string): [string, string][] {
  return text
    .split(/\r\n|\r|\n/)
    .filter((l) => l.trim() !== "")
    .map((l) => {
      const i = l.indexOf("=");
      return i < 0 ? [l.trim(), ""] : [l.slice(0, i).trim(), l.slice(i + 1)];
    });
}

export const yesNo = (v: boolean): string => (v ? "yes" : "no");
export const clip = (s: string, n = 120): string => (s.length > n ? `${s.slice(0, n)}…` : s);

/** A report for a URL list: one URL gives the flat `single` report, several give a summary plus capped rows. */
export function listReport<T extends Record<string, unknown>>(
  lines: readonly string[],
  one: (line: string) => T,
  rowOf: (r: T, line: string) => Record<string, unknown>,
  validOf: (r: T) => boolean,
): Record<string, unknown> {
  if (lines.length === 1) return one(lines[0]);
  const all = lines.map((l) => ({ line: l, r: one(l) }));
  const rows = all.map((x) => rowOf(x.r, x.line));
  const valid = all.filter((x) => validOf(x.r)).length;
  return { total: lines.length, valid, invalid: lines.length - valid, truncated: rows.length > 1000, results: rows.slice(0, 1000) };
}
