/* Shared pieces of the formatting tools: the option set that maps onto the Norm transform and the per-line runner. */
import { bo, listOpt, se, ta, type Opts, type UrlOption } from "../core/kit";
import { NORM_OFF, transform, type Norm } from "../core/normalize";
import { out } from "../core/spec";
import { readLines } from "../core/url-common";

const F = (name: string, def: boolean, en: string, kh: string): UrlOption => bo(name, def, en, kh);

/** Every switch a formatting tool may expose, by option name. */
export const NORM_FIELDS: Record<string, UrlOption> = {
  lowerScheme: F("lowerScheme", true, "Lower-case the scheme (HTTP becomes http).", "ប្តូរ scheme ជាអក្សរតូច (HTTP ក្លាយជា http)។"),
  lowerHost: F("lowerHost", true, "Lower-case the host name (hosts are case-insensitive).", "ប្តូរឈ្មោះម៉ាស៊ីនជាអក្សរតូច (ម៉ាស៊ីនមិនប្រកាន់អក្សរធំតូច)។"),
  idn: se(
    "idn",
    ["keep", "ascii", "unicode"],
    "keep",
    "Host spelling: keep, ASCII (xn--) or Unicode.",
    "ការសរសេរម៉ាស៊ីន៖ រក្សា ASCII (xn--) ឬ Unicode។",
  ),
  removeDefaultPort: F(
    "removeDefaultPort",
    true,
    "Remove the default port of the scheme (:80 for http, :443 for https).",
    "លុបច្រកលំនាំដើមរបស់ scheme (:80 សម្រាប់ http, :443 សម្រាប់ https)។",
  ),
  www: se("www", ["keep", "add", "remove"], "keep", "www policy: keep, add or remove.", "គោលការណ៍ www៖ រក្សា បន្ថែម ឬលុប។"),
  protocol: se("protocol", ["keep", "https", "http"], "keep", "Force the scheme: keep, https or http.", "បង្ខំ scheme៖ រក្សា https ឬ http។"),
  removeCredentials: F("removeCredentials", false, "Remove user:password@ from the authority.", "លុប user:password@ ចេញពី authority។"),
  decodeUnreserved: F(
    "decodeUnreserved",
    true,
    "Decode escapes of unreserved characters (%41 becomes A).",
    "ឌីកូដ escape នៃតួអក្សរ unreserved (%41 ក្លាយជា A)។",
  ),
  upperEscapes: F(
    "upperEscapes",
    true,
    "Write the hex digits of escapes in upper case (%c3 becomes %C3).",
    "សរសេរខ្ទង់ hex នៃ escape ជាអក្សរធំ (%c3 ក្លាយជា %C3)។",
  ),
  dotSegments: F("dotSegments", true, "Resolve . and .. path segments.", "ដោះស្រាយផ្នែក path . និង ..។"),
  dupSlashes: F(
    "dupSlashes",
    false,
    "Collapse repeated slashes in the path (a//b becomes a/b).",
    "បង្រួម slash ស្ទួនក្នុង path (a//b ក្លាយជា a/b)។",
  ),
  trailingSlash: se(
    "trailingSlash",
    ["keep", "add", "remove"],
    "keep",
    "Trailing slash of the path: keep, add or remove.",
    "slash ចុងនៃ path៖ រក្សា បន្ថែម ឬលុប។",
  ),
  skipFiles: F(
    "skipFiles",
    true,
    "When adding a slash, skip names that look like files (a.html).",
    "ពេលបន្ថែម slash រំលងឈ្មោះដែលមើលទៅដូចឯកសារ (a.html)។",
  ),
  emptyPath: F(
    "emptyPath",
    true,
    "Turn an empty path into / for web schemes (http://a.com becomes http://a.com/).",
    "ប្តូរ path ទទេទៅ / សម្រាប់ scheme គេហទំព័រ (http://a.com ក្លាយជា http://a.com/)។",
  ),
  removeQuery: F("removeQuery", false, "Remove the whole query string.", "លុបខ្សែ query ទាំងមូល។"),
  sortQuery: F("sortQuery", false, "Sort query parameters by name.", "តម្រៀបប៉ារ៉ាម៉ែត្រ query តាមឈ្មោះ។"),
  removeEmpty: F("removeEmpty", false, "Remove query parameters with an empty value.", "លុបប៉ារ៉ាម៉ែត្រ query ដែលមានតម្លៃទទេ។"),
  removeTracking: F(
    "removeTracking",
    false,
    "Remove known tracking parameters (utm_*, gclid, fbclid and so on).",
    "លុបប៉ារ៉ាម៉ែត្រតាមដានដែលស្គាល់ (utm_* gclid fbclid ។ល។)។",
  ),
  removeNames: ta(
    "removeNames",
    "Extra parameter names to remove, one per line (trailing * for a prefix).",
    "ឈ្មោះប៉ារ៉ាម៉ែត្របន្ថែមដែលត្រូវលុប មួយក្នុងមួយបន្ទាត់ (* នៅចុងសម្រាប់បុព្វបទ)។",
  ),
  removeFragment: F("removeFragment", false, "Remove the #fragment.", "លុប #fragment។"),
};
export const opt = (...names: string[]): UrlOption[] => names.map((n) => ({ ...NORM_FIELDS[n] }));

/** Reads a Norm from the options a tool exposes; options a tool does not expose keep the tool's preset. */
export function readNorm(o: Opts, preset: Norm): Norm {
  const has = (n: string): boolean => o.raw[n] !== undefined && o.raw[n] !== null && o.raw[n] !== "";
  const b = (n: string, d: boolean): boolean => (has(n) ? o.bool(n, d) : d);
  return {
    lowerScheme: b("lowerScheme", preset.lowerScheme),
    lowerHost: b("lowerHost", preset.lowerHost),
    idn: has("idn") ? o.choice("idn", ["keep", "ascii", "unicode"] as const, "keep") : preset.idn,
    removeDefaultPort: b("removeDefaultPort", preset.removeDefaultPort),
    www: has("www") ? o.choice("www", ["keep", "add", "remove"] as const, "keep") : preset.www,
    protocol: has("protocol") ? o.choice("protocol", ["keep", "https", "http"] as const, "keep") : preset.protocol,
    credentials: b("removeCredentials", preset.credentials === "remove") ? "remove" : "keep",
    decodeUnreserved: b("decodeUnreserved", preset.decodeUnreserved),
    upperEscapes: b("upperEscapes", preset.upperEscapes),
    dotSegments: b("dotSegments", preset.dotSegments),
    dupSlashes: b("dupSlashes", preset.dupSlashes),
    trailingSlash: has("trailingSlash") ? o.choice("trailingSlash", ["keep", "add", "remove"] as const, "keep") : preset.trailingSlash,
    skipFiles: b("skipFiles", preset.skipFiles),
    emptyPath: b("emptyPath", preset.emptyPath),
    query: b("removeQuery", preset.query === "remove") ? "remove" : "keep",
    sortQuery: b("sortQuery", preset.sortQuery),
    removeEmpty: b("removeEmpty", preset.removeEmpty),
    removeTracking: b("removeTracking", preset.removeTracking),
    removeNames: [...preset.removeNames, ...listOpt(o, "removeNames")],
    fragment: b("removeFragment", preset.fragment === "remove") ? "remove" : "keep",
  };
}

/** Per-line runner: applies the Norm to every URL and reports how many lines changed. */
export function runNorm(o: Opts, text: string, preset: Norm, post?: (url: string) => string): ReturnType<typeof out> {
  const lines = readLines(text, true);
  const n = readNorm(o, { ...NORM_OFF, ...preset });
  let changed = 0;
  const all = new Set<string>();
  const rows = lines.map((l) => {
    const r = transform(l, n);
    const url = post ? post(r.url) : r.url;
    if (url !== l) changed += 1;
    for (const c of r.changes) all.add(c);
    return url;
  });
  return out(rows.join("\n"), "urls.txt", { lines: lines.length, changed, unchanged: lines.length - changed, steps: [...all].join(", ") });
}
