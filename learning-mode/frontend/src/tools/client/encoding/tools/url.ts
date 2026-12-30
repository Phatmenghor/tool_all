/* URL & URI encoding tools: ECMAScript URI semantics, RFC 3986 percent-encoding, query strings, paths, forms, IDN and Punycode. */
import type { Opts } from "../../shared/opts";
import { ERR, fail, type Pair } from "../core/errors";
import { bool, num, sel, str, textOut, textTool, type EncOption, type EncSample, type EncTool } from "../core/spec";
import { assertWellFormed, clip, hex4, modeOpt } from "./enc-common";
import {
  ALNUM,
  CHARSETS,
  ECMA_MARKS,
  ECMA_URI_RESERVED,
  GEN_DELIMS,
  SUB_DELIMS,
  UNRESERVED,
  decodeWith,
  percentDecode,
  percentEncode,
  setOf,
  type Charset,
} from "./percent";
import { IDN_TOOLS } from "./url-idn";

const DESC = {
  strict: [
    "Stop with an error on a malformed or invalid escape; when off the bad escape is kept as written.",
    "បញ្ឈប់ដោយមានកំហុសពេល escape មិនត្រឹមត្រូវ; ពេលបិទ escape ខុសត្រូវបានរក្សាដូចដែលបានសរសេរ។",
  ],
  charset: [
    "Character set used for the bytes of non-ASCII characters (utf-8 is the web default).",
    "សំណុំតួអក្សរសម្រាប់បៃនៃតួអក្សរមិនមែន ASCII (utf-8 ជាលំនាំដើមនៃវ៉ិប)។",
  ],
  plus: [
    "Treat a space as + (HTML form style) instead of %20; on decode, read + as a space.",
    "ចាត់ទុកដកឃ្លាជា + (បែបទម្រង់ HTML) ជំនួស %20; ពេលឌីកូដ អាន + ជាដកឃ្លា។",
  ],
  lower: ["Write the hex digits in lower case (%e2) instead of upper case (%E2).", "សរសេរខ្ទង់ hex ជាអក្សរតូច (%e2) ជំនួសអក្សរធំ (%E2)។"],
} satisfies Record<string, Pair>;

const strictOpt = (def: boolean): EncOption => bool("strict", def, DESC.strict);
const charsetOpt = (): EncOption => sel("charset", CHARSETS, "utf-8", DESC.charset);

function stats(input: string, out: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { inputChars: input.length, outputChars: out.length, ...extra };
}

// ---- ECMAScript encodeURI / encodeURIComponent ---------------------------------------------------------------------
const KEEP_URI = setOf(ALNUM + ECMA_MARKS + ECMA_URI_RESERVED);
const KEEP_COMPONENT = setOf(ALNUM + ECMA_MARKS);

function ecmaTool(kind: "uri" | "component"): EncTool {
  const uri = kind === "uri";
  const extra: EncOption = uri
    ? bool("escapeHash", false, ["Also escape # (encodeURI normally leaves it alone).", "escape # ផងដែរ (ជាធម្មតា encodeURI មិនប៉ះពាល់វាទេ)។"])
    : bool("rfc3986", false, [
        "Also escape ! ' ( ) * so the result follows RFC 3986 strictly.",
        "escape ! ' ( ) * ផងដែរ ដើម្បីឲ្យលទ្ធផលតាម RFC 3986 ឲ្យតឹងរ៉ឹង។",
      ]);
  const samples: [EncSample, EncSample] = uri
    ? [
        { input: "https://example.com/a b/ü?q=1&r=é#top" },
        { input: "https://example.com/%E2%82%AC%2F?q=%26#top", options: { mode: "decode", strict: false } },
      ]
    : [{ input: "name=Zoë & co/100%" }, { input: "name=Zo%C3%AB%20%26%20co%2F100%25", options: { mode: "decode", strict: false } }];
  return textTool(
    {
      nameKh: uri ? "URI អ៊ិនកូដ / ឌីកូដ" : "URI Component អ៊ិនកូដ / ឌីកូដ",
      desc: uri
        ? [
            "Applies JavaScript encodeURI and decodeURI exactly: reserved characters such as / ? # & = stay as they are, everything else is escaped as UTF-8.",
            "អនុវត្ត encodeURI និង decodeURI របស់ JavaScript យ៉ាងពិតប្រាកដ៖ តួរក្សាទុកដូចជា / ? # & = នៅដដែល ឯតួផ្សេងទៀតត្រូវ escape ជា UTF-8។",
          ]
        : [
            "Applies JavaScript encodeURIComponent and decodeURIComponent exactly: only letters, digits and - _ . ! ~ * ' ( ) stay literal, so it is safe for one parameter value.",
            "អនុវត្ត encodeURIComponent និង decodeURIComponent របស់ JavaScript យ៉ាងពិតប្រាកដ៖ មានតែអក្សរ លេខ និង - _ . ! ~ * ' ( ) ប៉ុណ្ណោះដែលនៅដដែល ដូច្នេះសុវត្ថិភាពសម្រាប់តម្លៃប៉ារ៉ាម៉ែត្រមួយ។",
          ],
      use: uri
        ? [
            "Use it for a whole URL that only needs illegal characters escaped. To escape a single value use URI Component; for plus-for-space rules use Percent or Form URL.",
            "ប្រើសម្រាប់ URL ទាំងមូលដែលត្រូវការ escape តែតួមិនត្រឹមត្រូវ។ ដើម្បី escape តម្លៃតែមួយ សូមប្រើ URI Component; សម្រាប់ច្បាប់ plus-for-space សូមប្រើ Percent ឬ Form URL។",
          ]
        : [
            "Use it to encode one query value, path piece or fragment you will place inside a URL. For a complete URL use URI; for options such as charsets use Percent.",
            "ប្រើដើម្បីអ៊ិនកូដតម្លៃ query មួយ ផ្នែក path ឬ fragment ដែលត្រូវដាក់ក្នុង URL។ សម្រាប់ URL ពេញលេញ សូមប្រើ URI; សម្រាប់ជម្រើសដូចជា charset សូមប្រើ Percent។",
          ],
      options: [modeOpt, extra, strictOpt(true)],
      samples,
      limits: [
        "Follows ECMAScript exactly: lone surrogates cannot be encoded and decoding rejects invalid UTF-8; with strict off, malformed escapes are kept literally instead of raising URIError.",
        "ធ្វើតាម ECMAScript យ៉ាងពិតប្រាកដ៖ surrogate តែឯងមិនអាចអ៊ិនកូដបាន ហើយការឌីកូដបដិសេធ UTF-8 មិនត្រឹមត្រូវ; ពេលបិទ strict escape ខុសត្រូវបានរក្សាតាមអក្សរ ជំនួសឲ្យ URIError។",
      ],
    },
    (text, o) => {
      if (o.choice("mode", ["encode", "decode"], "encode") === "decode") {
        const keep = uri ? ECMA_URI_RESERVED : "";
        const r = decodeWith(text, o.bool("strict", true), { keep });
        return textOut(r.text, "decoded.txt", stats(text, r.text, { escapes: r.escapes, problems: r.problems }));
      }
      const set = new Set(uri ? KEEP_URI : KEEP_COMPONENT);
      if (uri && o.bool("escapeHash", false)) set.delete(35);
      if (!uri && o.bool("rfc3986", false)) for (const c of "!'()*") set.delete(c.charCodeAt(0));
      const r = percentEncode(text, set);
      return textOut(r.text, "encoded.txt", stats(text, r.text, { escapes: r.escapes }));
    },
  );
}

// ---- Percent encoder ---------------------------------------------------------------------------------------------------
const percent = textTool(
  {
    nameKh: "Percent អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Generic RFC 3986 percent-encoding with a choice of safe set, character set, hex case and plus-for-space, and the matching decoder.",
      "ការអ៊ិនកូដភាគរយ RFC 3986 ទូទៅ ដោយជ្រើសសំណុំសុវត្ថិភាព សំណុំតួអក្សរ អក្សរ hex និង plus-for-space ព្រមទាំងឌីកូដដែលត្រូវគ្នា។",
    ],
    use: [
      "Use it when you need control over the details: legacy charsets like ISO-8859-1, escaping every byte, or lower-case hex. For JavaScript-exact results use URI or URI Component.",
      "ប្រើពេលត្រូវការគ្រប់គ្រងលម្អិត៖ charset បុរាណដូចជា ISO-8859-1 ការ escape គ្រប់បៃ ឬ hex អក្សរតូច។ សម្រាប់លទ្ធផលដូច JavaScript សូមប្រើ URI ឬ URI Component។",
    ],
    options: [
      modeOpt,
      charsetOpt(),
      sel("keep", ["unreserved", "alphanumeric", "none"], "unreserved", [
        "Characters left literal when encoding: unreserved = A-Z a-z 0-9 - . _ ~ (RFC 3986), alphanumeric only, or none (every byte escaped).",
        "តួដែលទុកដដែលពេលអ៊ិនកូដ៖ unreserved = A-Z a-z 0-9 - . _ ~ (RFC 3986), អក្សរលេខប៉ុណ្ណោះ ឬ none (escape គ្រប់បៃ)។",
      ]),
      str("extraSafe", "", ["Extra ASCII characters to leave literal, for example /:", "តួ ASCII បន្ថែមដែលត្រូវទុកដដែល ឧទាហរណ៍ /:"]),
      bool("plusForSpace", false, DESC.plus),
      bool("lowerHex", false, DESC.lower),
      strictOpt(false),
    ],
    samples: [
      { input: "Zoë Müller & Co." },
      { input: "caf%E9+au+lait", options: { mode: "decode", charset: "iso-8859-1", plusForSpace: true, strict: true } },
    ],
    limits: [
      "Charsets: UTF-8, ISO-8859-1, ASCII, UTF-16LE/BE. Characters outside the charset raise an error instead of being replaced.",
      "Charset៖ UTF-8, ISO-8859-1, ASCII, UTF-16LE/BE។ តួក្រៅ charset បណ្តាលឲ្យមានកំហុស ជំនួសឲ្យការជំនួសដោយស្ងាត់។",
    ],
  },
  (text, o) => {
    const charset = o.choice("charset", CHARSETS, "utf-8") as Charset;
    const plus = o.bool("plusForSpace", false);
    if (o.choice("mode", ["encode", "decode"], "encode") === "decode") {
      const r = decodeWith(text, o.bool("strict", false), { charset, plus });
      return textOut(r.text, "decoded.txt", stats(text, r.text, { escapes: r.escapes, problems: r.problems }));
    }
    const keepMode = o.choice("keep", ["unreserved", "alphanumeric", "none"], "unreserved");
    const base = keepMode === "unreserved" ? UNRESERVED : keepMode === "alphanumeric" ? ALNUM : "";
    const extra = (o.str("extraSafe", "") ?? "").replace(/[^\x21-\x7e]/g, "");
    const r = percentEncode(text, setOf(base + extra), { charset, plus, lower: o.bool("lowerHex", false) });
    return textOut(r.text, "encoded.txt", stats(text, r.text, { escapes: r.escapes, charset }));
  },
);

// ---- URL encoder (smart) ------------------------------------------------------------------------------------------------
const KEEP_FULL_URL = setOf(UNRESERVED + GEN_DELIMS + SUB_DELIMS);

const urlTool = textTool(
  {
    nameKh: "URL អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes a whole URL or a single component for the web: full-URL mode escapes only illegal characters and keeps valid %XX escapes, component mode escapes everything except unreserved.",
      "អ៊ិនកូដ URL ទាំងមូល ឬផ្នែកតែមួយសម្រាប់វ៉ិប៖ របៀប full-URL escape តែតួមិនត្រឹមត្រូវ ហើយរក្សា %XX ត្រឹមត្រូវ ឯរបៀប component escape ទាំងអស់លើកលែង unreserved។",
    ],
    use: [
      "Use it as the everyday URL encoder when the URL may already contain escapes. For ECMAScript-exact output pick URI or URI Component; for forms use Form URL.",
      "ប្រើជាឧបករណ៍អ៊ិនកូដ URL ប្រចាំថ្ងៃ ពេល URL អាចមាន escape រួចហើយ។ សម្រាប់លទ្ធផលដូច ECMAScript ជ្រើស URI ឬ URI Component; សម្រាប់ទម្រង់ ប្រើ Form URL។",
    ],
    options: [
      modeOpt,
      sel("scope", ["full-url", "component"], "full-url", [
        "full-url keeps reserved characters (: / ? # & =) and valid %XX escapes; component escapes everything except letters, digits and - . _ ~.",
        "full-url រក្សាតួរក្សាទុក (: / ? # & =) និង %XX ត្រឹមត្រូវ; component escape ទាំងអស់លើកលែងអក្សរ លេខ និង - . _ ~។",
      ]),
      bool("plusForSpace", false, DESC.plus),
      charsetOpt(),
      strictOpt(false),
    ],
    samples: [
      { input: "https://example.com/my path/ü?q=a b&x=100%25#frag ment" },
      { input: "a%20b+c%C3%BC", options: { mode: "decode", plusForSpace: true, strict: true } },
    ],
    limits: [
      "Full-URL mode does not parse the URL: a literal % that is not followed by two hex digits is escaped as %25.",
      "របៀប full-URL មិនវិភាគ URL ទេ៖ % ដែលមិនមានខ្ទង់ hex ពីរតាមក្រោយត្រូវបាន escape ជា %25។",
    ],
  },
  (text, o) => {
    const charset = o.choice("charset", CHARSETS, "utf-8") as Charset;
    const plus = o.bool("plusForSpace", false);
    if (o.choice("mode", ["encode", "decode"], "encode") === "decode") {
      const r = decodeWith(text, o.bool("strict", false), { charset, plus });
      return textOut(r.text, "decoded.txt", stats(text, r.text, { escapes: r.escapes, problems: r.problems }));
    }
    const full = o.choice("scope", ["full-url", "component"], "full-url") === "full-url";
    const r = percentEncode(text, full ? KEEP_FULL_URL : setOf(UNRESERVED), { charset, plus, keepEscapes: full });
    return textOut(r.text, "encoded.txt", stats(text, r.text, { escapes: r.escapes, scope: full ? "full-url" : "component" }));
  },
);

// ---- Query string ------------------------------------------------------------------------------------------------------
const MAX_PAIRS = 20_000;
const MAX_DEPTH = 6;
type Dict = Record<string, unknown>;

const enc = (s: string, plus: boolean): string => percentEncode(s, setOf(UNRESERVED), { plus }).text;
const scalar = (v: unknown): string =>
  typeof v === "string" ? v : v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);

function flatten(value: unknown, key: string, fmt: string, nested: boolean, plus: boolean, out: string[], depth: number): void {
  if (out.length > MAX_PAIRS)
    fail("TOO_MANY_PAIRS", ["More than {n} parameters; reduce the input.", "មានប៉ារ៉ាម៉ែត្រលើស {n}; សូមកាត់បន្ថយទិន្នន័យ។"], { n: MAX_PAIRS });
  if (Array.isArray(value)) {
    if (fmt === "comma") out.push(`${key}=${enc(value.map(scalar).join(","), plus)}`);
    else
      value.forEach((v, i) =>
        flatten(v, fmt === "repeat" ? key : fmt === "brackets" ? `${key}[]` : `${key}[${i}]`, fmt, nested, plus, out, depth + 1),
      );
  } else if (value !== null && typeof value === "object" && nested && depth < MAX_DEPTH) {
    for (const [k, v] of Object.entries(value as Dict)) flatten(v, `${key}[${k}]`, fmt, nested, plus, out, depth + 1);
  } else if (value === null) out.push(`${key}=`);
  else out.push(`${key}=${enc(scalar(value), plus)}`);
}

/** Encodes a key but leaves the structural [ ] literal. */
const encKey = (k: string, plus: boolean): string =>
  k.replace(/([^[\]]+)|(\[|\])/g, (_m, text?: string, br?: string) => (text ? enc(text, plus) : br!));

function encodeQuery(text: string, o: Opts) {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return fail("BAD_JSON", [
      'The input must be a JSON object such as {"a":1,"b":[1,2]}.',
      'ទិន្នន័យត្រូវតែជា JSON object ដូចជា {"a":1,"b":[1,2]}។',
    ]);
  }
  if (data === null || typeof data !== "object" || Array.isArray(data))
    fail("BAD_JSON", ['The input must be a JSON object such as {"a":1,"b":[1,2]}.', 'ទិន្នន័យត្រូវតែជា JSON object ដូចជា {"a":1,"b":[1,2]}។']);
  const fmt = o.choice("arrayFormat", ["repeat", "brackets", "indices", "comma"], "repeat");
  const plus = o.bool("plusForSpace", false);
  const nested = o.bool("nested", true);
  let entries = Object.entries(data as Dict);
  if (o.bool("sort", false)) entries = entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const parts: string[] = [];
  for (const [k, v] of entries) {
    if (v === null && o.bool("skipNull", false)) continue;
    flatten(v, k, fmt, nested, plus, parts, 0);
  }
  const body = parts.map((p) => {
    const i = p.indexOf("=");
    return encKey(p.slice(0, i), plus) + p.slice(i);
  });
  const out = (o.bool("leadingQuestion", false) ? "?" : "") + body.join("&");
  return textOut(out, "query.txt", stats(text, out, { parameters: body.length }));
}

const isIndex = (s: string): boolean => /^\d{1,3}$/.test(s);

function setPath(root: Dict, path: string[], value: string, dup: string): void {
  let cur: Dict | unknown[] = root;
  for (let i = 0; i < path.length; i++) {
    const seg = path[i];
    const last = i === path.length - 1;
    const nextSeg = path[i + 1];
    const fresh = (): unknown => (nextSeg === "" || (nextSeg !== undefined && isIndex(nextSeg)) ? [] : Object.create(null));
    if (Array.isArray(cur)) {
      const idx = seg === "" || !isIndex(seg) ? cur.length : Number(seg);
      if (last) cur[idx] = value;
      else {
        cur[idx] ??= fresh();
        cur = cur[idx] as Dict | unknown[];
      }
      continue;
    }
    const rec = cur as Dict;
    if (last) {
      const existing = rec[seg];
      if (existing === undefined || dup === "last") rec[seg] = dup === "last" || existing === undefined ? value : existing;
      else if (dup === "array") rec[seg] = Array.isArray(existing) ? [...existing, value] : [existing, value];
    } else {
      if (typeof rec[seg] !== "object" || rec[seg] === null) rec[seg] = fresh();
      cur = rec[seg] as Dict | unknown[];
    }
  }
}

function keyPath(key: string, nested: boolean): string[] {
  if (!nested) return [key];
  const m = /^([^[\]]+)((?:\[[^[\]]{0,64}\]){1,5})$/.exec(key);
  if (!m) return [key];
  return [m[1], ...Array.from(m[2].matchAll(/\[([^[\]]*)\]/g), (x) => x[1])];
}

function decodeQuery(text: string, o: Opts) {
  let q = text.trim();
  const qm = q.indexOf("?");
  if (q.startsWith("?")) q = q.slice(1);
  else if (qm >= 0 && !/[=&]/.test(q.slice(0, qm))) q = q.slice(qm + 1);
  const hash = q.indexOf("#");
  if (hash >= 0) q = q.slice(0, hash);
  const plus = o.bool("plusAsSpace", true);
  const strict = o.bool("strict", false);
  const nested = o.bool("nested", true);
  const dup = o.choice("duplicates", ["array", "first", "last"], "array");
  const types = o.bool("types", false);
  const root: Dict = Object.create(null);
  const segs = q.split("&").filter(Boolean);
  if (segs.length > MAX_PAIRS)
    fail("TOO_MANY_PAIRS", ["More than {n} parameters; reduce the input.", "មានប៉ារ៉ាម៉ែត្រលើស {n}; សូមកាត់បន្ថយទិន្នន័យ។"], { n: MAX_PAIRS });
  const seen = new Map<string, number>();
  for (const seg of segs) {
    const eq = seg.indexOf("=");
    const dec = (s: string): string => decodeWith(s, strict, { plus }).text;
    const k = dec(eq < 0 ? seg : seg.slice(0, eq));
    const v = eq < 0 ? "" : dec(seg.slice(eq + 1));
    seen.set(k, (seen.get(k) ?? 0) + 1);
    setPath(root, keyPath(k, nested), v, dup);
  }
  const conv = (x: unknown): unknown => {
    if (typeof x === "string")
      return types ? (/^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,10})?$/.test(x) ? Number(x) : x === "true" ? true : x === "false" ? false : x) : x;
    if (Array.isArray(x)) return x.map(conv);
    if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, conv(v)]));
    return x;
  };
  const json = JSON.stringify(conv(root), null, 2);
  const repeated = [...seen.values()].filter((n) => n > 1).length;
  return textOut(
    json,
    "query.json",
    { parameters: segs.length, keys: Object.keys(root).length, repeatedKeys: repeated },
    "application/json",
  );
}

const queryTool = textTool(
  {
    nameKh: "URL Query String អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Turns a JSON object into a percent-encoded query string and parses a query string (or a full URL) back into JSON, with repeated keys, arrays and key[sub] nesting.",
      "បំប្លែង JSON object ទៅជា query string ដែលបានអ៊ិនកូដភាគរយ ហើយវិភាគ query string (ឬ URL ពេញ) ត្រឡប់ទៅ JSON ដោយគាំទ្រ key ដដែល array និង key[sub]។",
    ],
    use: [
      "Use it to build or read the ?a=1&b=2 part of a URL as structured data. To escape one value use URI Component; for HTML form bodies use Form URL.",
      "ប្រើដើម្បីបង្កើត ឬអាចផ្នែក ?a=1&b=2 នៃ URL ជាទិន្នន័យមានរចនាសម្ព័ន្ធ។ ដើម្បី escape តម្លៃតែមួយ សូមប្រើ URI Component; សម្រាប់ទម្រង់ HTML សូមប្រើ Form URL។",
    ],
    options: [
      modeOpt,
      sel("arrayFormat", ["repeat", "brackets", "indices", "comma"], "repeat", [
        "How arrays are written when encoding: a=1&a=2, a[]=1&a[]=2, a[0]=1&a[1]=2 or a=1,2.",
        "របៀបសរសេរ array ពេលអ៊ិនកូដ៖ a=1&a=2, a[]=1&a[]=2, a[0]=1&a[1]=2 ឬ a=1,2។",
      ]),
      bool("nested", true, [
        "Read and write key[sub] and key[] as nested objects and arrays; when off keys stay flat.",
        "អាន និងសរសេរ key[sub] និង key[] ជា object និង array ក្នុងគ្នា; ពេលបិទ key នៅរាបស្មើ។",
      ]),
      bool("plusForSpace", false, DESC.plus),
      bool("sort", false, ["Sort the keys alphabetically when encoding.", "តម្រៀប key តាមអក្ខរក្រមពេលអ៊ិនកូដ។"]),
      bool("skipNull", false, [
        "Leave out keys whose value is null when encoding (otherwise they become key=).",
        "លុប key ដែលតម្លៃជា null ពេលអ៊ិនកូដ (បើមិនដូច្នេះវាក្លាយជា key=)។",
      ]),
      bool("leadingQuestion", false, ["Start the encoded result with ?.", "ចាប់ផ្តើមលទ្ធផលដែលបានអ៊ិនកូដដោយ ?។"]),
      bool("plusAsSpace", true, ["Decode: read + as a space.", "ឌីកូដ៖ អាន + ជាដកឃ្លា។"]),
      sel("duplicates", ["array", "first", "last"], "array", [
        "Decode: what to do with a key that appears twice (collect into an array, keep the first, keep the last).",
        "ឌីកូដ៖ ធ្វើអ្វីជាមួយ key ដែលលេចឡើងពីរដង (ប្រមូលជា array រក្សាមុនគេ រក្សាចុងក្រោយ)។",
      ]),
      bool("types", false, [
        "Decode: turn values that look like numbers, true or false into JSON numbers and booleans.",
        "ឌីកូដ៖ បំប្លែងតម្លៃដែលមើលទៅដូចលេខ true ឬ false ទៅជាលេខ និង boolean របស់ JSON។",
      ]),
      strictOpt(false),
    ],
    samples: [
      { input: '{"q":"hello world","tags":["a","b"],"page":2}' },
      {
        input: "https://example.com/s?q=hello+world&tag[]=a&tag[]=b&user[name]=Zo%C3%AB&page=2&page=3",
        options: { mode: "decode", types: true, duplicates: "last" },
      },
    ],
    limits: [
      "At most 20,000 parameters and 6 nesting levels. Objects are kept flat as JSON text when nesting is off.",
      "អតិបរមា 20,000 ប៉ារ៉ាម៉ែត្រ និង 6 កម្រិតនៃការដាក់ក្នុងគ្នា។ object ត្រូវរក្សាជាអត្ថបទ JSON ពេលបិទ nested។",
    ],
  },
  (text, o) => (o.choice("mode", ["encode", "decode"], "encode") === "encode" ? encodeQuery(text, o) : decodeQuery(text, o)),
);

// ---- Path ---------------------------------------------------------------------------------------------------------------
const KEEP_PCHAR = setOf(UNRESERVED + SUB_DELIMS + ":@");

function removeDotSegments(path: string): string {
  const out: string[] = [];
  const parts = path.split("/");
  parts.forEach((p) => {
    if (p === ".") return;
    if (p === "..") {
      if (out.length > 1 || (out.length === 1 && out[0] !== "")) out.pop();
      return;
    }
    out.push(p);
  });
  const last = parts[parts.length - 1];
  if ((last === "." || last === "..") && out[out.length - 1] !== "") out.push("");
  return out.join("/");
}

const pathTool = textTool(
  {
    nameKh: "URL Path អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes each path segment separately so the / separators survive, and decodes a path while keeping %2F encoded unless asked otherwise.",
      "អ៊ិនកូដផ្នែក path នីមួយៗដោយឡែក ដើម្បីឲ្យសញ្ញាបំបែក / នៅដដែល ហើយឌីកូដ path ដោយរក្សា %2F ជា encoded លុះត្រាតែស្នើផ្សេង។",
    ],
    use: [
      "Use it for file-like URL paths such as /docs/My File.pdf. To escape a value that may itself contain slashes use URI Component.",
      "ប្រើសម្រាប់ path URL បែបឯកសារ ដូចជា /docs/My File.pdf។ ដើម្បី escape តម្លៃដែលអាចមានសញ្ញា / ខ្លួនឯង សូមប្រើ URI Component។",
    ],
    options: [
      modeOpt,
      sel("keep", ["pchar", "unreserved"], "pchar", [
        "Characters left literal in a segment: pchar (RFC 3986: unreserved plus ! $ & ' ( ) * + , ; = : @) or only unreserved.",
        "តួដែលទុកដដែលក្នុងផ្នែកមួយ៖ pchar (RFC 3986៖ unreserved បូក ! $ & ' ( ) * + , ; = : @) ឬ unreserved ប៉ុណ្ណោះ។",
      ]),
      bool("keepEscapes", false, [
        "Encode: leave existing valid %XX escapes alone instead of escaping the % again.",
        "អ៊ិនកូដ៖ ទុក %XX ត្រឹមត្រូវដែលមានរួចដដែល ជំនួសឲ្យ escape % ម្តងទៀត។",
      ]),
      bool("normalize", false, [
        "Encode: first remove . and .. segments (RFC 3986 section 5.2.4).",
        "អ៊ិនកូដ៖ លុបផ្នែក . និង .. ជាមុន (RFC 3986 ផ្នែក 5.2.4)។",
      ]),
      bool("decodeSlash", false, [
        "Decode: also turn %2F into / (this changes the number of path segments).",
        "ឌីកូដ៖ បំប្លែង %2F ទៅ / ផងដែរ (វាផ្លាស់ប្តូរចំនួនផ្នែក path)។",
      ]),
      strictOpt(false),
    ],
    samples: [
      { input: "/docs/My File (v2).pdf" },
      { input: "/a%2Fb/%E2%82%AC/x%20y", options: { mode: "decode", decodeSlash: true, strict: true } },
    ],
    limits: [
      "Works on a path only: ? and # are escaped (%3F, %23). Use URL Encoder for whole URLs.",
      "ដំណើរការលើ path ប៉ុណ្ណោះ៖ ? និង # ត្រូវបាន escape (%3F, %23)។ ប្រើ URL Encoder សម្រាប់ URL ទាំងមូល។",
    ],
  },
  (text, o) => {
    if (o.choice("mode", ["encode", "decode"], "encode") === "decode") {
      const keep = o.bool("decodeSlash", false) ? "" : "/";
      const strict = o.bool("strict", false);
      const out = text
        .split("/")
        .map((seg) => decodeWith(seg, strict, { keep }).text)
        .join("/");
      return textOut(out, "decoded.txt", stats(text, out, { segments: text.split("/").length }));
    }
    const input = o.bool("normalize", false) ? removeDotSegments(text) : text;
    const set = o.choice("keep", ["pchar", "unreserved"], "pchar") === "pchar" ? KEEP_PCHAR : setOf(UNRESERVED);
    const keepEscapes = o.bool("keepEscapes", false);
    const out = input
      .split("/")
      .map((seg) => percentEncode(seg, set, { keepEscapes }).text)
      .join("/");
    return textOut(out, "encoded.txt", stats(text, out, { segments: input.split("/").length }));
  },
);

// ---- Form URL (application/x-www-form-urlencoded, WHATWG) --------------------------------------------------------------------
const KEEP_FORM = setOf(ALNUM + "*-._");
const normNl = (s: string): string => s.replace(/\r\n|\r|\n/g, "\r\n");
const formEnc = (s: string, nl: boolean): string => percentEncode(nl ? normNl(s) : s, KEEP_FORM, { plus: true }).text;

/** WHATWG decoding: + is a space, escapes become bytes, bytes are read as UTF-8 and bad sequences become U+FFFD. */
function formDecode(s: string): string {
  const bytes: number[] = [];
  const enc8 = new TextEncoder();
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (c === "%") {
      const a = parseInt(s.slice(i + 1, i + 3), 16);
      if (/^[0-9a-fA-F]{2}$/.test(s.slice(i + 1, i + 3))) {
        bytes.push(a);
        i += 3;
        continue;
      }
    }
    const cp = s.codePointAt(i)!;
    if (c === "+") bytes.push(32);
    else bytes.push(...enc8.encode(String.fromCodePoint(cp)));
    i += cp > 0xffff ? 2 : 1;
  }
  return new TextDecoder("utf-8", { fatal: false, ignoreBOM: true }).decode(Uint8Array.from(bytes));
}

function formPairs(text: string, format: string): [string, string][] {
  if (format === "text") return [["", text]];
  if (format === "json") {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return fail("BAD_JSON", [
        'The input must be a JSON object such as {"a":"1","b":["x","y"]}.',
        'ទិន្នន័យត្រូវតែជា JSON object ដូចជា {"a":"1","b":["x","y"]}។',
      ]);
    }
    if (data === null || typeof data !== "object" || Array.isArray(data))
      fail("BAD_JSON", [
        'The input must be a JSON object such as {"a":"1","b":["x","y"]}.',
        'ទិន្នន័យត្រូវតែជា JSON object ដូចជា {"a":"1","b":["x","y"]}។',
      ]);
    return Object.entries(data as Dict).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x): [string, string] => [k, scalar(x)]));
  }
  return text
    .split(/\r\n|\r|\n/)
    .filter((l) => l !== "")
    .map((l): [string, string] => {
      const i = l.indexOf("=");
      return i < 0 ? [l, ""] : [l.slice(0, i), l.slice(i + 1)];
    });
}

const formTool = textTool(
  {
    nameKh: "Form URL អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Serialises name/value pairs as application/x-www-form-urlencoded exactly as browsers do (space as +, CRLF line breaks, only * - . _ literal) and parses such bodies back.",
      "ប្រែក្លាយគូ name/value ជា application/x-www-form-urlencoded ដូចកម្មវិធីរុករក (ដកឃ្លាជា + បន្ទាត់ CRLF មានតែ * - . _ ដដែល) ហើយវិភាគតួខ្លួនបែបនេះត្រឡប់វិញ។",
    ],
    use: [
      "Use it for HTML form POST bodies and fetch URLSearchParams payloads. For query strings in URLs with nesting use URL Query String; for generic escaping use Percent.",
      "ប្រើសម្រាប់តួ POST នៃទម្រង់ HTML និង payload URLSearchParams ។ សម្រាប់ query string ក្នុង URL ដែលមាន nesting ប្រើ URL Query String; សម្រាប់ escape ទូទៅ ប្រើ Percent។",
    ],
    options: [
      modeOpt,
      sel("inputFormat", ["pairs", "json", "text"], "pairs", [
        "Encode: how the input is read, as name=value lines, as a JSON object, or as one single value.",
        "អ៊ិនកូដ៖ របៀបអានទិន្នន័យបញ្ចូល ជាបន្ទាត់ name=value ជា JSON object ឬជាតម្លៃតែមួយ។",
      ]),
      sel("output", ["json", "pairs", "text"], "json", [
        "Decode: show the pairs as a JSON object, as name=value lines or as the decoded text of the whole body.",
        "ឌីកូដ៖ បង្ហាញគូជា JSON object ជាបន្ទាត់ name=value ឬជាអត្ថបទដែលបានឌីកូដនៃតួទាំងមូល។",
      ]),
      bool("normalizeNewlines", true, [
        "Encode: convert every line break in names and values to CRLF, as a browser does on form submit.",
        "អ៊ិនកូដ៖ បំប្លែងការចុះបន្ទាត់ទាំងអស់ក្នុងឈ្មោះ និងតម្លៃទៅ CRLF ដូចកម្មវិធីរុករកពេលដាក់ទម្រង់។",
      ]),
    ],
    samples: [
      { input: "name=Zoë Müller\ncity=Phnom Penh\nnote=a&b=c" },
      { input: "name=Zo%C3%AB+M%C3%BCller&tag=a&tag=b&note=x%0D%0Ay", options: { mode: "decode", output: "pairs" } },
    ],
    limits: [
      "Names and values are read as UTF-8; invalid byte sequences become U+FFFD as in the WHATWG specification.",
      "ឈ្មោះ និងតម្លៃត្រូវបានអានជា UTF-8; លំដាប់បៃមិនត្រឹមត្រូវក្លាយជា U+FFFD ដូចក្នុងលក្ខណៈបច្ចេកទេស WHATWG។",
    ],
  },
  (text, o) => {
    if (o.choice("mode", ["encode", "decode"], "encode") === "encode") {
      const nl = o.bool("normalizeNewlines", true);
      const format = o.choice("inputFormat", ["pairs", "json", "text"], "pairs");
      const pairs = formPairs(text, format);
      const out = format === "text" ? formEnc(text, nl) : pairs.map(([k, v]) => `${formEnc(k, nl)}=${formEnc(v, nl)}`).join("&");
      return textOut(out, "form.txt", stats(text, out, { pairs: format === "text" ? 1 : pairs.length }));
    }
    const format = o.choice("output", ["json", "pairs", "text"], "json");
    const body = text.trim().replace(/^\?/, "");
    if (format === "text") {
      const out = formDecode(body);
      return textOut(out, "decoded.txt", stats(text, out));
    }
    const pairs = body
      .split("&")
      .filter(Boolean)
      .map((s): [string, string] => {
        const i = s.indexOf("=");
        return i < 0 ? [formDecode(s), ""] : [formDecode(s.slice(0, i)), formDecode(s.slice(i + 1))];
      });
    if (pairs.length > MAX_PAIRS)
      fail("TOO_MANY_PAIRS", ["More than {n} parameters; reduce the input.", "មានប៉ារ៉ាម៉ែត្រលើស {n}; សូមកាត់បន្ថយទិន្នន័យ។"], { n: MAX_PAIRS });
    if (format === "pairs") {
      const out = pairs.map(([k, v]) => `${k}=${v}`).join("\n");
      return textOut(out, "decoded.txt", stats(text, out, { pairs: pairs.length }));
    }
    const obj: Dict = Object.create(null);
    for (const [k, v] of pairs) obj[k] = k in obj ? [...(Array.isArray(obj[k]) ? (obj[k] as string[]) : [obj[k] as string]), v] : v;
    const out = JSON.stringify(obj, null, 2);
    return textOut(out, "form.json", stats(text, out, { pairs: pairs.length }), "application/json");
  },
);

// ---- Double-encoding detector ---------------------------------------------------------------------------------------------
const TRAVERSAL = /\.\.[/\\]|<\s*script|javascript:|%00|\u0000/i;

const doubleDetector = textTool(
  {
    nameKh: "ឧបករណ៍រកឃើញ URL Double Encoding",
    desc: [
      "Decodes the text layer by layer, counts how many times it was percent-encoded, lists the %25XX patterns and shows the fully decoded value with security hints.",
      "ឌីកូដអត្ថបទម្តងមួយស្រទាប់ រាប់ចំនួនដងដែលវាត្រូវបានអ៊ិនកូដភាគរយ រាយគំរូ %25XX និងបង្ហាញតម្លៃដែលបានឌីកូដទាំងស្រុងជាមួយការណែនាំសុវត្ថិភាព។",
    ],
    use: [
      "Use it to investigate suspicious or broken URLs such as %252e%252e%252f. To only check for malformed escapes use the URL Encoding Validator.",
      "ប្រើដើម្បីស៊ើបអង្កេត URL គួរឲ្យសង្ស័យ ឬខូច ដូចជា %252e%252e%252f។ ដើម្បីពិនិត្យតែ escape ខុស សូមប្រើ URL Encoding Validator។",
    ],
    options: [
      num("maxLayers", 8, 1, 20, ["Maximum number of decoding rounds to try.", "ចំនួនជុំឌីកូដអតិបរមាដែលត្រូវសាកល្បង។"]),
      bool("plusAsSpace", false, DESC.plus),
    ],
    samples: [
      { input: "https://example.com/a%2520b?next=%252e%252e%252fetc%252fpasswd" },
      { input: "%25253Cscript%25253E", options: { maxLayers: 3, plusAsSpace: true } },
    ],
    limits: [
      "Bytes that are not valid UTF-8 stay encoded, so binary payloads stop the decoding early. Input is capped at 100,000 characters.",
      "បៃដែលមិនមែនជា UTF-8 ត្រឹមត្រូវនៅតែបានអ៊ិនកូដ ដូច្នេះទិន្នន័យគោលពីរបញ្ឈប់ការឌីកូដមុនកំណត់។ ទិន្នន័យកំណត់ត្រឹម 100,000 តួអក្សរ។",
    ],
  },
  (text, o) => {
    if (text.length > 100_000) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "100,000 characters" });
    const max = o.int("maxLayers", 8, 1, 20);
    const plus = o.bool("plusAsSpace", false);
    const steps: { layer: number; value: string }[] = [{ layer: 0, value: clip(text, 300) }];
    let cur = text;
    let layers = 0;
    while (layers < max) {
      const next = percentDecode(cur, { plus }).text;
      if (next === cur) break;
      cur = next;
      layers++;
      steps.push({ layer: layers, value: clip(cur, 300) });
    }
    const patterns = [...text.matchAll(/%25(?:25)*[0-9a-fA-F]{2}/g)].slice(0, 100).map((m) => {
      const first = percentDecode(m[0]).text;
      return { position: (m.index ?? 0) + 1, pattern: m[0], decodesOnceTo: first, decodesFullyTo: clip(percentDecode(first).text) };
    });
    const hints: string[] = [];
    if (layers >= 2) hints.push("Encoded more than once: servers that decode twice may accept values a filter blocked.");
    if (TRAVERSAL.test(cur)) hints.push("The fully decoded value contains path traversal, script, javascript: or NUL patterns.");
    const stillEncoded = /%[0-9a-fA-F]{2}/.test(cur);
    return {
      layers,
      encoding: layers === 0 ? "none" : layers === 1 ? "single" : layers === 2 ? "double" : "multiple",
      doubleEncoded: layers >= 2,
      stoppedAtLimit: layers >= max && stillEncoded,
      fullyDecoded: clip(cur, 2000),
      hints,
      doubleEscapePatterns: patterns,
      steps,
    };
  },
);

// ---- Validator -----------------------------------------------------------------------------------------------------------------
const CONTEXT_KEEP: Record<string, string> = {
  component: UNRESERVED,
  query: UNRESERVED + "!$'()*,;:@/?&=+",
  path: UNRESERVED + SUB_DELIMS + ":@/",
  url: UNRESERVED + GEN_DELIMS + SUB_DELIMS,
};

interface Finding {
  severity: "error" | "warning" | "info";
  type: string;
  position: number;
  text: string;
  message: string;
}

function validateUrl(text: string, context: string): Finding[] {
  const keep = CONTEXT_KEEP[context];
  const reserved = new Set(Array.from(GEN_DELIMS + SUB_DELIMS));
  const out: Finding[] = [];
  const add = (f: Finding): void => {
    if (out.length < 200) out.push(f);
  };
  const dec = percentDecode(text);
  for (const i of dec.issues)
    add({
      severity: "error",
      type: i.kind === "malformed" ? "malformed-escape" : "invalid-utf8",
      position: i.pos,
      text: i.escape,
      message:
        i.kind === "malformed"
          ? "A % must be followed by two hex digits (write a literal % as %25)."
          : "These escapes are not a valid UTF-8 sequence.",
    });
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const code = text.charCodeAt(i);
    if (ch === "%") {
      const hexs = text.slice(i + 1, i + 3);
      if (/^[0-9a-fA-F]{2}$/.test(hexs)) {
        if (/[a-f]/.test(hexs))
          add({
            severity: "info",
            type: "lowercase-hex",
            position: i + 1,
            text: `%${hexs}`,
            message: "RFC 3986 recommends upper-case hex digits.",
          });
        const b = parseInt(hexs, 16);
        if (b === 0)
          add({
            severity: "warning",
            type: "nul-byte",
            position: i + 1,
            text: "%00",
            message: "An encoded NUL byte is often used to truncate strings.",
          });
        else if (UNRESERVED.includes(String.fromCharCode(b)) && b < 128)
          add({
            severity: "info",
            type: "unnecessary-escape",
            position: i + 1,
            text: `%${hexs}`,
            message: "An unreserved character does not need escaping.",
          });
        i += 2;
      }
    } else if (code > 127) {
      const cp = text.codePointAt(i)!;
      add({
        severity: "error",
        type: "non-ascii",
        position: i + 1,
        text: String.fromCodePoint(cp),
        message: `Non-ASCII character U+${hex4(cp)} must be percent-encoded as UTF-8.`,
      });
      if (cp > 0xffff) i++;
    } else if (!keep.includes(ch)) {
      if (code <= 32 || code === 127 || '"<>\\^`{|}'.includes(ch))
        add({
          severity: "error",
          type: "illegal-character",
          position: i + 1,
          text: ch,
          message: `The character ${code <= 32 ? `U+${hex4(code)}` : `"${ch}"`} is not allowed in a URL and must be escaped.`,
        });
      else if (reserved.has(ch))
        add({
          severity: "warning",
          type: "unencoded-reserved",
          position: i + 1,
          text: ch,
          message: `Reserved character "${ch}" is a delimiter in this context; escape it if it is data.`,
        });
    } else if (ch === "+" && context === "component")
      add({
        severity: "info",
        type: "plus-sign",
        position: i + 1,
        text: "+",
        message: "A + means a space only in form-encoded data; elsewhere it is a literal plus.",
      });
  }
  return out.sort((a, b) => a.position - b.position);
}

const validator = textTool(
  {
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ URL Encoding",
    desc: [
      "Checks a URL or fragment for malformed % escapes, invalid UTF-8, unencoded non-ASCII, illegal characters and reserved characters, with the position of every problem.",
      "ពិនិត្យ URL ឬបំណែកសម្រាប់ escape % ខុស UTF-8 មិនត្រឹមត្រូវ តួមិនមែន ASCII ដែលមិនទាន់អ៊ិនកូដ តួខុសច្បាប់ និងតួរក្សាទុក ជាមួយទីតាំងនៃបញ្ហានីមួយៗ។",
    ],
    use: [
      "Use it to find out why a URL fails or is rejected. For layered encoding such as %2520 use the Double Encoding Detector; to fix the URL use URL Encoder.",
      "ប្រើដើម្បីរកមូលហេតុដែល URL បរាជ័យ ឬត្រូវបានបដិសេធ។ សម្រាប់ការអ៊ិនកូដច្រើនស្រទាប់ដូចជា %2520 សូមប្រើ Double Encoding Detector; ដើម្បីកែ URL សូមប្រើ URL Encoder។",
    ],
    options: [
      sel("context", ["url", "component", "query", "path"], "url", [
        "Where the text will be used: a whole URL, a single component value, a query string or a path. It decides which characters count as reserved.",
        "កន្លែងដែលអត្ថបទនឹងត្រូវប្រើ៖ URL ទាំងមូល តម្លៃ component តែមួយ query string ឬ path។ វាកំណត់ថាតួណាជាតួរក្សាទុក។",
      ]),
    ],
    samples: [{ input: "https://example.com/a b/ü?q=100%&x=%e2%82%ac" }, { input: "name=a/b&c=%C3", options: { context: "component" } }],
    limits: [
      "Checks characters and escapes only; it does not parse the URL structure (scheme, host, port). Input is capped at 100,000 characters.",
      "ពិនិត្យតែតួអក្សរ និង escape ប៉ុណ្ណោះ; វាមិនវិភាគរចនាសម្ព័ន្ធ URL (scheme, host, port) ទេ។ ទិន្នន័យកំណត់ត្រឹម 100,000 តួអក្សរ។",
    ],
  },
  (text, o) => {
    if (text.length > 100_000) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "100,000 characters" });
    assertWellFormed(text);
    const context = o.choice("context", ["url", "component", "query", "path"], "url");
    const issues = validateUrl(text, context);
    const count = (s: Finding["severity"]): number => issues.filter((i) => i.severity === s).length;
    return {
      valid: count("error") === 0,
      context,
      errors: count("error"),
      warnings: count("warning"),
      infos: count("info"),
      escapes: (text.match(/%[0-9a-fA-F]{2}/g) ?? []).length,
      decodedPreview: clip(percentDecode(text).text, 300),
      issues,
    };
  },
);

export const URL_TOOLS: Record<string, EncTool> = {
  "url-encoder-decoder": urlTool,
  "uri-encoder-decoder": ecmaTool("uri"),
  "uri-component-encoder-decoder": ecmaTool("component"),
  "percent-encoder-decoder": percent,
  "url-query-string-encoder-decoder": queryTool,
  "url-path-encoder-decoder": pathTool,
  "form-url-encoder-decoder": formTool,
  "url-double-encoding-detector": doubleDetector,
  "url-encoding-validator": validator,
  ...IDN_TOOLS,
};
