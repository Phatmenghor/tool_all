/* HTML & XML encoding tools: entities (named, numeric), escaping, XML attribute values and SVG data URIs. */
import TABLES from "../../shared/html-entities.json";
import { escapeHtml, unescapeHtml } from "../../shared/html";
import { fail } from "../core/errors";
import { bool, num, sel, textOut, textTool, type EncTool } from "../core/spec";
import { hex4, modeOpt, wellFormedCodePoints } from "./enc-common";
import { SVG_TOOLS } from "./html-svg";

const T = TABLES as unknown as { html5: Record<string, string>; codepoint2name: Record<string, string> };
const MODES = ["encode", "decode"] as const;

// ---- Named entity table (code point -> best HTML5 name) -------------------------------------------------------------
let NAMES: Map<number, string> | null = null;
function nameMap(): Map<number, string> {
  if (NAMES) return NAMES;
  const m = new Map<number, string>();
  const rank = (n: string): string => `${String(n.length).padStart(3, "0")}${n === n.toLowerCase() ? "0" : "1"}${n}`;
  for (const [k, v] of Object.entries(T.html5)) {
    if (!k.endsWith(";")) continue;
    const cps = Array.from(v);
    if (cps.length !== 1) continue;
    const cp = cps[0].codePointAt(0)!;
    const name = k.slice(0, -1);
    const cur = m.get(cp);
    if (cur === undefined || rank(name) < rank(cur)) m.set(cp, name);
  }
  for (const [cp, name] of Object.entries(T.codepoint2name)) m.set(Number(cp), name);
  NAMES = m;
  return m;
}

const numeric = (cp: number, hex: boolean, upper = true, pad = 0): string => {
  const d = hex ? (upper ? cp.toString(16).toUpperCase() : cp.toString(16)) : String(cp);
  return `&#${hex ? "x" : ""}${d.padStart(pad, "0")};`;
};

const isMarkup = (cp: number): boolean => cp === 38 || cp === 60 || cp === 62 || cp === 34 || cp === 39;
const APOS: Record<string, string> = { numeric: "&#39;", hex: "&#x27;", named: "&apos;" };

const aposOpt = () =>
  sel("aposStyle", ["numeric", "hex", "named"], "numeric", [
    "How the apostrophe is written: &#39;, &#x27; or the HTML5 name &apos; (not valid in HTML 4).",
    "របៀបសរសេរសញ្ញាអញ្ញប្រកាសតែមួយ៖ &#39; &#x27; ឬឈ្មោះ HTML5 &apos; (មិនត្រឹមត្រូវក្នុង HTML 4)។",
  ]);

const stats = (input: string, out: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  inputChars: input.length,
  outputChars: out.length,
  ...extra,
});

// ---- HTML entity encoder / decoder -----------------------------------------------------------------------------------
const ENTITY_REF = /&(?:#[0-9]+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]{0,31});?/g;

function strictUnescape(text: string): string {
  return text.replace(
    /&(#[0-9]{1,9}|#[xX][0-9a-fA-F]{1,8}|[A-Za-z][A-Za-z0-9]{0,31})(;?)/g,
    (m, ref: string, semi: string, idx: number) => {
      const bad = (detail: string): never =>
        fail(
          "BAD_ENTITY",
          ['Invalid character reference "{ref}" at position {pos}: {detail}.', 'ការយោងតួអក្សរមិនត្រឹមត្រូវ "{ref}" នៅទីតាំង {pos}៖ {detail}។'],
          { ref: m, pos: idx + 1, detail },
        );
      if (!semi) return bad("missing the closing semicolon");
      if (ref[0] === "#") {
        const cp = ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
        if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return bad("not a valid Unicode scalar value");
        return String.fromCodePoint(cp);
      }
      const v = T.html5[`${ref};`];
      return v === undefined ? bad("unknown named entity") : v;
    },
  );
}

const entityTool = textTool(
  {
    nameKh: "HTML Entity អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes characters as HTML entities (named, decimal or hex) for markup only, non-ASCII or everything, and decodes all HTML5 named and numeric references.",
      "អ៊ិនកូដតួអក្សរជា HTML entity (ឈ្មោះ ទសភាគ ឬ hex) សម្រាប់តែ markup មិនមែន ASCII ឬទាំងអស់ ហើយឌីកូដការយោងឈ្មោះ និងលេខ HTML5 ទាំងអស់។",
    ],
    use: [
      "Use it when you need to choose the entity style and scope yourself. For just the five markup characters use HTML Escape; for numbers only use the Numeric tool, for names only the Named tool.",
      "ប្រើពេលត្រូវការជ្រើសរចនាប័ទ្ម និងវិសាលភាព entity ដោយខ្លួនឯង។ សម្រាប់តែតួ markup ទាំងប្រាំ ប្រើ HTML Escape; សម្រាប់តែលេខ ប្រើឧបករណ៍ Numeric សម្រាប់តែឈ្មោះ ប្រើឧបករណ៍ Named។",
    ],
    options: [
      modeOpt,
      sel("scope", ["markup", "non-ascii", "all"], "non-ascii", [
        "Which characters to encode: markup (& < > \" '), markup plus non-ASCII, or every character.",
        "តួណាដែលត្រូវអ៊ិនកូដ៖ markup (& < > \" ') markup បូកមិនមែន ASCII ឬគ្រប់តួ។",
      ]),
      sel("style", ["named", "decimal", "hex"], "named", [
        "Entity style: named where a name exists (numeric otherwise), decimal &#233; or hex &#xE9;.",
        "ប្រភេទ entity៖ ឈ្មោះកន្លែងដែលមាន (បើមិនដូច្នេះជាលេខ) ទសភាគ &#233; ឬ hex &#xE9;។",
      ]),
      aposOpt(),
      bool("strict", false, [
        "Decode: only accept references ending in a semicolon and fail on unknown names instead of the lenient HTML5 rules.",
        "ឌីកូដ៖ ទទួលតែការយោងដែលបញ្ចប់ដោយ semicolon ហើយបរាជ័យពេលឈ្មោះមិនស្គាល់ ជំនួសឲ្យច្បាប់បន្ធូរបន្ថយរបស់ HTML5។",
      ]),
    ],
    samples: [
      { input: 'Café <b>"naïve"</b> © 2024 — 日本 😀' },
      { input: "Caf&eacute; &lt;b&gt; &#169; &#x1F600; &amp;amp;", options: { mode: "decode", strict: true } },
    ],
    limits: [
      "Decoding follows HTML5 for lenient mode (legacy names without semicolon, windows-1252 numeric remapping); text is never executed or rendered.",
      "ការឌីកូដធ្វើតាម HTML5 ក្នុងរបៀបបន្ធូរបន្ថយ (ឈ្មោះបុរាណគ្មាន semicolon ការផ្គូផ្គងលេខ windows-1252); អត្ថបទមិនត្រូវបានដំណើរការ ឬបង្ហាញទេ។",
    ],
  },
  (text, o) => {
    if (o.choice("mode", MODES, "encode") === "decode") {
      const out = o.bool("strict", false) ? strictUnescape(text) : unescapeHtml(text);
      return textOut(out, "decoded.txt", stats(text, out, { references: (text.match(ENTITY_REF) ?? []).length }));
    }
    const scope = o.choice("scope", ["markup", "non-ascii", "all"], "non-ascii");
    const style = o.choice("style", ["named", "decimal", "hex"], "named");
    const apos = APOS[o.choice("aposStyle", ["numeric", "hex", "named"], "numeric")];
    const names = nameMap();
    let named = 0;
    let numericCount = 0;
    const parts: string[] = [];
    for (const cp of wellFormedCodePoints(text)) {
      const want = scope === "all" || isMarkup(cp) || (scope === "non-ascii" && cp > 127);
      if (!want) {
        parts.push(String.fromCodePoint(cp));
      } else if (cp === 39) {
        parts.push(apos);
        numericCount++;
      } else if (style === "named" && names.has(cp)) {
        parts.push(`&${names.get(cp)};`);
        named++;
      } else {
        parts.push(numeric(cp, style === "hex"));
        numericCount++;
      }
    }
    const out = parts.join("");
    return textOut(out, "encoded.html", stats(text, out, { named, numeric: numericCount }), "text/html");
  },
);

// ---- HTML escape / unescape ---------------------------------------------------------------------------------------------
const MINIMAL = /&(amp|lt|gt|quot|apos|#39|#x27|#34|#x22|#38|#60|#62);/gi;
const MIN_MAP: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
  "#x27": "'",
  "#34": '"',
  "#x22": '"',
  "#38": "&",
  "#60": "<",
  "#62": ">",
};

const escapeTool = textTool(
  {
    nameKh: "HTML Escape / Unescape",
    desc: [
      "Escapes the five characters that matter in HTML (& < > \" ') and reverses them; unescape can decode only those five or every HTML5 reference.",
      "Escape តួទាំងប្រាំដែលសំខាន់ក្នុង HTML (& < > \" ') និងបញ្ច្រាសវា; unescape អាចឌីកូដតែប្រាំនោះ ឬគ្រប់ការយោង HTML5។",
    ],
    use: [
      "Use it to put untrusted text safely inside HTML content or attributes and to undo that. For non-ASCII or entity-style control use the HTML Entity tool.",
      "ប្រើដើម្បីដាក់អត្ថបទមិនទុកចិត្តក្នុងខ្លឹមសារ ឬ attribute របស់ HTML ដោយសុវត្ថិភាព និងដើម្បីបញ្ច្រាសវា។ សម្រាប់មិនមែន ASCII ឬគ្រប់គ្រងរចនាប័ទ្ម entity ប្រើឧបករណ៍ HTML Entity។",
    ],
    options: [
      modeOpt,
      sel("quotes", ["both", "double", "none"], "both", [
        'Which quotes to escape: both " and \', only ", or none (text content only).',
        'សញ្ញាអញ្ញប្រកាសណាត្រូវ escape៖ ទាំង " និង \' ប្រើតែ " ឬគ្មាន (ខ្លឹមសារអត្ថបទប៉ុណ្ណោះ)។',
      ]),
      aposOpt(),
      sel("decodeScope", ["minimal", "all"], "minimal", [
        "Unescape: decode only the five basic references (single pass, so &amp;lt; becomes &lt;) or every HTML5 reference.",
        "Unescape៖ ឌីកូដតែការយោងមូលដ្ឋានទាំងប្រាំ (ម្តងតែមួយ ដូច្នេះ &amp;lt; ក្លាយជា &lt;) ឬគ្រប់ការយោង HTML5។",
      ]),
    ],
    samples: [
      { input: "<a href=\"x\">Tom & 'Jerry'</a>" },
      { input: "&lt;p&gt;Tom &amp;amp; &#39;Jerry&#39; &eacute;&lt;/p&gt;", options: { mode: "decode", decodeScope: "all" } },
    ],
  },
  (text, o) => {
    if (o.choice("mode", MODES, "encode") === "decode") {
      const out =
        o.choice("decodeScope", ["minimal", "all"], "minimal") === "all"
          ? unescapeHtml(text)
          : text.replace(MINIMAL, (_m, k: string) => MIN_MAP[k.toLowerCase()]);
      return textOut(out, "unescaped.txt", stats(text, out));
    }
    const quotes = o.choice("quotes", ["both", "double", "none"], "both");
    const apos = APOS[o.choice("aposStyle", ["numeric", "hex", "named"], "numeric")];
    let out = escapeHtml(text, false);
    if (quotes !== "none") out = out.replace(/"/g, "&quot;");
    if (quotes === "both") out = out.replace(/'/g, apos);
    return textOut(out, "escaped.html", stats(text, out), "text/html");
  },
);

// ---- Numeric & named encoders --------------------------------------------------------------------------------------------
const numericTool = textTool(
  {
    nameKh: "HTML Numeric Entity Encoder",
    desc: [
      "Writes characters as numeric entities in decimal (&#233;) or hex (&#xE9;), with astral characters as one entity, and decodes numeric entities back.",
      "សរសេរតួអក្សរជា entity លេខទសភាគ (&#233;) ឬ hex (&#xE9;) ដោយតួក្រៅ BMP ជា entity មួយ ហើយឌីកូដ entity លេខត្រឡប់វិញ។",
    ],
    use: [
      "Use it when the target cannot know named entities, such as XML or an e-mail template. For names use the Named tool; for mixed styles use the Entity tool.",
      "ប្រើពេលគោលដៅមិនស្គាល់ entity ឈ្មោះ ដូចជា XML ឬគំរូអ៊ីមែល។ សម្រាប់ឈ្មោះ ប្រើឧបករណ៍ Named; សម្រាប់ចម្រុះ ប្រើឧបករណ៍ Entity។",
    ],
    options: [
      modeOpt,
      sel("base", ["decimal", "hex"], "decimal", ["Number base of the entities.", "គោលនៃលេខ entity។"]),
      sel("scope", ["non-ascii", "all", "markup", "markup-and-non-ascii"], "non-ascii", [
        "Which characters to encode: non-ASCII only, every character, markup only, or markup plus non-ASCII.",
        "តួណាដែលត្រូវអ៊ិនកូដ៖ មិនមែន ASCII ប៉ុណ្ណោះ គ្រប់តួ markup ប៉ុណ្ណោះ ឬ markup បូកមិនមែន ASCII។",
      ]),
      bool("upperHex", true, ["Write hex digits in upper case (&#xE9; instead of &#xe9;).", "សរសេរខ្ទង់ hex ជាអក្សរធំ (&#xE9; ជំនួស &#xe9;)។"]),
      num("pad", 0, 0, 8, ["Minimum number of digits, padded with zeros.", "ចំនួនខ្ទង់អប្បបរមា បំពេញដោយសូន្យ។"]),
    ],
    samples: [{ input: "Café 日本 😀" }, { input: "Caf&#xE9; &#26085;&#26412; &#x1F600; &amp;", options: { mode: "decode" } }],
  },
  (text, o) => {
    if (o.choice("mode", MODES, "encode") === "decode") {
      let count = 0;
      const out = text.replace(/&#([0-9]{1,9}|[xX][0-9a-fA-F]{1,8});/g, (m, ref: string, idx: number) => {
        const cp = ref[0] === "x" || ref[0] === "X" ? parseInt(ref.slice(1), 16) : parseInt(ref, 10);
        if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
          return fail(
            "BAD_ENTITY",
            [
              'Invalid character reference "{ref}" at position {pos}: not a valid Unicode scalar value.',
              'ការយោងតួអក្សរមិនត្រឹមត្រូវ "{ref}" នៅទីតាំង {pos}៖ មិនមែនជាតម្លៃ Unicode ត្រឹមត្រូវ។',
            ],
            { ref: m, pos: idx + 1 },
          );
        }
        count++;
        return String.fromCodePoint(cp);
      });
      return textOut(out, "decoded.txt", stats(text, out, { entities: count }));
    }
    const scope = o.choice("scope", ["non-ascii", "all", "markup", "markup-and-non-ascii"], "non-ascii");
    const hex = o.choice("base", ["decimal", "hex"], "decimal") === "hex";
    const upper = o.bool("upperHex", true);
    const pad = o.int("pad", 0, 0, 8);
    let n = 0;
    const out = wellFormedCodePoints(text)
      .map((cp) => {
        const want = scope === "all" || (scope !== "non-ascii" && isMarkup(cp)) || (scope !== "markup" && cp > 127);
        if (!want) return String.fromCodePoint(cp);
        n++;
        return numeric(cp, hex, upper, pad);
      })
      .join("");
    return textOut(out, "encoded.html", stats(text, out, { entities: n }), "text/html");
  },
);

const namedTool = textTool(
  {
    nameKh: "HTML Named Entity Encoder",
    desc: [
      "Writes characters as HTML5 named entities (&eacute; &copy; &euro;) using the full HTML5 table, falls back to a numeric entity only when no name exists, and reports which characters fell back.",
      "សរសេរតួអក្សរជា entity ឈ្មោះ HTML5 (&eacute; &copy; &euro;) ដោយប្រើតារាង HTML5 ពេញលេញ ប្តូរទៅ entity លេខតែពេលគ្មានឈ្មោះ ហើយរាយការណ៍តួដែលត្រូវប្តូរ។",
    ],
    use: [
      "Use it to produce readable HTML source such as &copy; and &mdash;. If names must never appear, use the Numeric tool.",
      "ប្រើដើម្បីបង្កើតកូដ HTML ដែលអាចអានបាន ដូចជា &copy; និង &mdash;។ បើមិនត្រូវមានឈ្មោះទេ ប្រើឧបករណ៍ Numeric។",
    ],
    options: [
      sel("scope", ["non-ascii", "markup", "symbols"], "non-ascii", [
        "Which characters to encode: markup plus non-ASCII, markup only, or additionally the ASCII punctuation that has a name (&excl; &lpar; ...).",
        "តួណាដែលត្រូវអ៊ិនកូដ៖ markup បូកមិនមែន ASCII markup ប៉ុណ្ណោះ ឬបន្ថែមវណ្ណយុត្តិ ASCII ដែលមានឈ្មោះ (&excl; &lpar; ...)។",
      ]),
      sel("fallback", ["hex", "decimal", "keep"], "hex", [
        "When a character has no name: use a hex entity, a decimal entity or leave the character as it is.",
        "ពេលតួអក្សរគ្មានឈ្មោះ៖ ប្រើ entity hex entity ទសភាគ ឬទុកតួដដែល។",
      ]),
      aposOpt(),
    ],
    samples: [
      { input: "© 2024 Café — “quoted” € ∑ 日本" },
      { input: "<p>x ≠ y!</p>", options: { scope: "symbols", fallback: "decimal", aposStyle: "named" } },
    ],
    limits: [
      "Entities that stand for two code points (such as &NotEqualTilde;) are never produced; only single-character names are used.",
      "entity ដែលតំណាងកូដពីរ (ដូចជា &NotEqualTilde;) មិនត្រូវបានបង្កើតទេ; ប្រើតែឈ្មោះតួអក្សរតែមួយ។",
    ],
  },
  (text, o) => {
    const scope = o.choice("scope", ["non-ascii", "markup", "symbols"], "non-ascii");
    const fb = o.choice("fallback", ["hex", "decimal", "keep"], "hex");
    const apos = APOS[o.choice("aposStyle", ["numeric", "hex", "named"], "numeric")];
    const names = nameMap();
    let named = 0;
    let fallbacks = 0;
    const missing = new Set<string>();
    const out = wellFormedCodePoints(text)
      .map((cp) => {
        const symbol = scope === "symbols" && cp < 128 && !/[A-Za-z0-9 \t\r]/.test(String.fromCodePoint(cp)) && names.has(cp);
        if (!(isMarkup(cp) || (scope !== "markup" && cp > 127) || symbol)) return String.fromCodePoint(cp);
        if (cp === 39) return apos;
        const n = names.get(cp);
        if (n) {
          named++;
          return `&${n};`;
        }
        missing.add(`U+${hex4(cp)}`);
        if (fb === "keep") return String.fromCodePoint(cp);
        fallbacks++;
        return numeric(cp, fb === "hex");
      })
      .join("");
    return textOut(
      out,
      "encoded.html",
      stats(text, out, { named, numericFallbacks: fallbacks, fallbackChars: [...missing].slice(0, 30).join(" ") }),
      "text/html",
    );
  },
);

// ---- XML ------------------------------------------------------------------------------------------------------------------
const xmlLegal = (cp: number): boolean =>
  cp === 9 || cp === 10 || cp === 13 || (cp >= 0x20 && cp <= 0xd7ff) || (cp >= 0xe000 && cp <= 0xfffd) || (cp >= 0x10000 && cp <= 0x10ffff);
const XML_NAMES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Applies the XML Char production: error, strip or replace illegal characters. */
function xmlChars(text: string, illegal: string): { cps: number[]; removed: number } {
  const cps: number[] = [];
  let removed = 0;
  let pos = 0;
  for (const cp of wellFormedCodePoints(text)) {
    pos++;
    if (xmlLegal(cp)) cps.push(cp);
    else if (illegal === "error") {
      fail(
        "XML_ILLEGAL_CHAR",
        [
          "The character U+{code} at position {pos} is not allowed in XML 1.0. Choose strip or replace to handle it.",
          "តួអក្សរ U+{code} នៅទីតាំង {pos} មិនត្រូវបានអនុញ្ញាតក្នុង XML 1.0 ទេ។ ជ្រើស strip ឬ replace ដើម្បីដោះស្រាយ។",
        ],
        { code: hex4(cp), pos },
      );
    } else {
      removed++;
      if (illegal === "replace") cps.push(0xfffd);
    }
  }
  return { cps, removed };
}

function xmlDecode(text: string, unknown: "error" | "keep"): { out: string; count: number } {
  let count = 0;
  const out = text.replace(/&(?:(#[0-9]{1,9}|#x[0-9a-fA-F]{1,8}|[A-Za-z_][\w.-]{0,40});)?/g, (m, ref: string | undefined, idx: number) => {
    const bad = (detail: string): string => {
      if (unknown === "keep") return m;
      return fail("XML_BAD_REFERENCE", ['Cannot decode "{ref}" at position {pos}: {detail}.', 'មិនអាចឌីកូដ "{ref}" នៅទីតាំង {pos}៖ {detail}។'], {
        ref: m,
        pos: idx + 1,
        detail,
      });
    };
    if (ref === undefined) return bad("a bare & is not well-formed XML, write it as &amp;");
    if (ref[0] === "#") {
      const cp = ref[1] === "x" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      if (!xmlLegal(cp)) return bad("not a legal XML character");
      count++;
      return String.fromCodePoint(cp);
    }
    if (ref in XML_NAMES) {
      count++;
      return XML_NAMES[ref];
    }
    return bad("only amp, lt, gt, quot, apos and numeric references exist in XML without a DTD");
  });
  return { out, count };
}

const ILLEGAL_OPT = () =>
  sel("illegal", ["error", "strip", "replace"], "error", [
    "Characters XML 1.0 forbids (most control characters, U+FFFE): fail, remove them or replace them with U+FFFD.",
    "តួដែល XML 1.0 ហាមឃាត់ (តួបញ្ជាភាគច្រើន U+FFFE)៖ បរាជ័យ លុបចោល ឬជំនួសដោយ U+FFFD។",
  ]);

const xmlEntityTool = textTool(
  {
    nameKh: "XML Entity អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes the five predefined XML entities plus optional numeric references for non-ASCII, and decodes them with strict checks for legal XML characters.",
      "អ៊ិនកូដ entity XML ដែលកំណត់ទុកទាំងប្រាំ បូកការយោងលេខសម្រាប់មិនមែន ASCII ហើយឌីកូដដោយពិនិត្យតួ XML ត្រឹមត្រូវ។",
    ],
    use: [
      "Use it when the XML must be pure ASCII or must be checked strictly. For plain escaping of text or attributes use XML Escape; for attribute values with whitespace use the Attribute tool.",
      "ប្រើពេល XML ត្រូវតែជា ASCII សុទ្ធ ឬត្រូវពិនិត្យតឹងរ៉ឹង។ សម្រាប់ escape អត្ថបទ ឬ attribute ធម្មតា ប្រើ XML Escape; សម្រាប់តម្លៃ attribute ដែលមានដកឃ្លា ប្រើឧបករណ៍ Attribute។",
    ],
    options: [
      modeOpt,
      sel("nonAscii", ["keep", "decimal", "hex"], "keep", [
        "Encode: leave non-ASCII characters as they are, or write them as decimal or hex numeric references.",
        "អ៊ិនកូដ៖ ទុកតួមិនមែន ASCII ដដែល ឬសរសេរជាការយោងលេខទសភាគ ឬ hex។",
      ]),
      bool("quotes", true, [
        "Encode: also escape \" and ' (needed inside attribute values).",
        "អ៊ិនកូដ៖ escape \" និង ' ផងដែរ (ត្រូវការក្នុងតម្លៃ attribute)។",
      ]),
      ILLEGAL_OPT(),
      sel("unknown", ["error", "keep"], "error", [
        "Decode: fail on unknown entities such as &nbsp; and a bare &, or keep them unchanged.",
        "ឌីកូដ៖ បរាជ័យលើ entity មិនស្គាល់ដូចជា &nbsp; និង & ទទេ ឬទុកដដែល។",
      ]),
    ],
    samples: [
      { input: '<note a="1">Tom & Jerry — café</note>' },
      { input: "&lt;a&gt; &#169; &#x1F600; &quot;ok&quot;", options: { mode: "decode", unknown: "keep" } },
    ],
    limits: [
      "Only the predefined entities exist; entities declared in a DTD are not expanded (so no entity-expansion attacks).",
      "មានតែ entity ដែលកំណត់ទុកប៉ុណ្ណោះ; entity ដែលប្រកាសក្នុង DTD មិនត្រូវបានពង្រីកទេ (ដូច្នេះគ្មានការវាយប្រហារពង្រីក entity)។",
    ],
  },
  (text, o) => {
    if (o.choice("mode", MODES, "encode") === "decode") {
      const r = xmlDecode(text, o.choice("unknown", ["error", "keep"], "error"));
      return textOut(r.out, "decoded.txt", stats(text, r.out, { references: r.count }));
    }
    const { cps, removed } = xmlChars(text, o.choice("illegal", ["error", "strip", "replace"], "error"));
    const na = o.choice("nonAscii", ["keep", "decimal", "hex"], "keep");
    const quotes = o.bool("quotes", true);
    const map: Partial<Record<number, string>> = { 38: "&amp;", 60: "&lt;", 62: "&gt;", ...(quotes ? { 34: "&quot;", 39: "&apos;" } : {}) };
    const out = cps.map((cp) => map[cp] ?? (cp > 127 && na !== "keep" ? numeric(cp, na === "hex") : String.fromCodePoint(cp))).join("");
    return textOut(out, "encoded.xml", stats(text, out, { illegalRemoved: removed }), "application/xml");
  },
);

const xmlEscapeTool = textTool(
  {
    nameKh: "XML Escape / Unescape",
    desc: [
      "Escapes text for XML element content or attribute values, or wraps it in a CDATA section, and unescapes entities and CDATA back to plain text.",
      "Escape អត្ថបទសម្រាប់ខ្លឹមសារធាតុ XML ឬតម្លៃ attribute ឬរុំវាក្នុងផ្នែក CDATA ហើយ unescape entity និង CDATA ត្រឡប់ទៅអត្ថបទធម្មតា។",
    ],
    use: [
      "Use it for everyday XML, RSS and config files. For ASCII-only output or numeric references use XML Entity; for attribute values containing line breaks use the Attribute tool.",
      "ប្រើសម្រាប់ឯកសារ XML RSS និង config ប្រចាំថ្ងៃ។ សម្រាប់លទ្ធផល ASCII ប៉ុណ្ណោះ ឬការយោងលេខ ប្រើ XML Entity; សម្រាប់តម្លៃ attribute ដែលមានការចុះបន្ទាត់ ប្រើឧបករណ៍ Attribute។",
    ],
    options: [
      modeOpt,
      sel("context", ["text", "attribute"], "text", [
        "Where the result goes: element text (escape & < >) or an attribute value (also escape quotes).",
        "កន្លែងដែលលទ្ធផលទៅ៖ អត្ថបទធាតុ (escape & < >) ឬតម្លៃ attribute (escape សញ្ញាអញ្ញប្រកាសផងដែរ)។",
      ]),
      sel("style", ["entities", "cdata"], "entities", [
        "Encode: use entities or wrap everything in <![CDATA[ ]]> (text context only; ]]> is split safely).",
        "អ៊ិនកូដ៖ ប្រើ entity ឬរុំទាំងអស់ក្នុង <![CDATA[ ]]> (បរិបទអត្ថបទប៉ុណ្ណោះ; ]]> ត្រូវបានបំបែកដោយសុវត្ថិភាព)។",
      ]),
      sel("quote", ["both", "double", "single"], "both", [
        "Attribute context: which quote characters to escape.",
        "បរិបទ attribute៖ សញ្ញាអញ្ញប្រកាសណាត្រូវ escape។",
      ]),
      ILLEGAL_OPT(),
      bool("cdata", true, [
        "Decode: unwrap <![CDATA[ ]]> sections before decoding the remaining entities.",
        "ឌីកូដ៖ ដកផ្នែក <![CDATA[ ]]> ចេញមុនឌីកូដ entity ដែលនៅសល់។",
      ]),
    ],
    samples: [
      { input: 'if (a < b && c > d) { print("hi") }' },
      { input: "<![CDATA[<b>raw</b>]]> &amp; &lt;i&gt;", options: { mode: "decode" } },
    ],
    limits: [
      "CDATA wrapping cannot be used inside attribute values; choose entities there.",
      "ការរុំ CDATA មិនអាចប្រើក្នុងតម្លៃ attribute បានទេ; សូមជ្រើស entities នៅទីនោះ។",
    ],
  },
  (text, o) => {
    if (o.choice("mode", MODES, "encode") === "decode") {
      let src = text;
      const parts: string[] = [];
      if (o.bool("cdata", true) && src.includes("<![CDATA[")) {
        let i = 0;
        for (;;) {
          const s = src.indexOf("<![CDATA[", i);
          if (s < 0) {
            parts.push(xmlDecode(src.slice(i), "keep").out);
            break;
          }
          const e = src.indexOf("]]>", s + 9);
          if (e < 0)
            fail(
              "XML_BAD_CDATA",
              [
                "A <![CDATA[ section starting at position {pos} is never closed with ]]>.",
                "ផ្នែក <![CDATA[ ចាប់ផ្តើមនៅទីតាំង {pos} មិនត្រូវបានបិទដោយ ]]> ទេ។",
              ],
              { pos: s + 1 },
            );
          parts.push(xmlDecode(src.slice(i, s), "keep").out, src.slice(s + 9, e));
          i = e + 3;
        }
        src = parts.join("");
        return textOut(src, "unescaped.txt", stats(text, src));
      }
      const r = xmlDecode(src, "keep");
      return textOut(r.out, "unescaped.txt", stats(text, r.out, { references: r.count }));
    }
    const attr = o.choice("context", ["text", "attribute"], "text") === "attribute";
    const { cps, removed } = xmlChars(text, o.choice("illegal", ["error", "strip", "replace"], "error"));
    const clean = cps.map((c) => String.fromCodePoint(c)).join("");
    if (o.choice("style", ["entities", "cdata"], "entities") === "cdata") {
      if (attr)
        fail("XML_CDATA_ATTR", [
          "CDATA sections are not allowed in attribute values; use the entities style.",
          "ផ្នែក CDATA មិនត្រូវបានអនុញ្ញាតក្នុងតម្លៃ attribute ទេ; សូមប្រើរចនាប័ទ្ម entities។",
        ]);
      const out = `<![CDATA[${clean.replace(/\]\]>/g, "]]]]><![CDATA[>")}]]>`;
      return textOut(out, "escaped.xml", stats(text, out, { illegalRemoved: removed }), "application/xml");
    }
    const quote = o.choice("quote", ["both", "double", "single"], "both");
    let out = clean.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    if (attr && quote !== "single") out = out.replace(/"/g, "&quot;");
    if (attr && quote !== "double") out = out.replace(/'/g, "&apos;");
    return textOut(out, "escaped.xml", stats(text, out, { illegalRemoved: removed }), "application/xml");
  },
);

const xmlAttrTool = textTool(
  {
    nameKh: "XML Attribute អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes a string for an XML attribute value, writing tab, line feed and carriage return as &#9; &#10; &#13; so attribute-value normalisation keeps them, and decodes it like an XML parser.",
      "អ៊ិនកូដខ្សែអក្សរសម្រាប់តម្លៃ attribute របស់ XML ដោយសរសេរ tab, line feed និង carriage return ជា &#9; &#10; &#13; ដើម្បីឲ្យ normalisation រក្សាវា ហើយឌីកូដដូចកម្មវិធីវិភាគ XML។",
    ],
    use: [
      "Use it for attribute values that contain line breaks or tabs and must survive a round trip. For ordinary element text use XML Escape.",
      "ប្រើសម្រាប់តម្លៃ attribute ដែលមានការចុះបន្ទាត់ ឬ tab ហើយត្រូវតែរក្សាបានពេលបញ្ជូនទៅមក។ សម្រាប់អត្ថបទធាតុធម្មតា ប្រើ XML Escape។",
    ],
    options: [
      modeOpt,
      sel("quote", ["both", "double", "single"], "both", [
        "Which quote characters to escape (use the quote you will wrap the value in, or both).",
        "សញ្ញាអញ្ញប្រកាសណាត្រូវ escape (ប្រើសញ្ញាដែលអ្នកនឹងរុំតម្លៃ ឬទាំងពីរ)។",
      ]),
      bool("wrap", false, [
        "Encode: wrap the result in double quotes, ready to paste after name=.",
        "អ៊ិនកូដ៖ រុំលទ្ធផលក្នុងសញ្ញាអញ្ញប្រកាសពីរ រួចរាល់សម្រាប់បិទភ្ជាប់ក្រោយ name=។",
      ]),
      ILLEGAL_OPT(),
      bool("normalize", true, [
        "Decode: apply XML attribute-value normalisation, so literal tab and line breaks become spaces while &#10; stays a line feed.",
        "ឌីកូដ៖ អនុវត្ត normalisation តម្លៃ attribute របស់ XML ដូច្នេះ tab និងការចុះបន្ទាត់ដើមក្លាយជាដកឃ្លា ឯ &#10; នៅជា line feed។",
      ]),
    ],
    samples: [{ input: 'line one\nline two\t"quoted" & <tag>' }, { input: '"a&#10;b&#9;c&amp;d"', options: { mode: "decode" } }],
    limits: [
      "Decoding reads only the predefined and numeric references; entities declared in a DTD are left as written.",
      "ការឌីកូដអានតែការយោងដែលកំណត់ទុក និងលេខប៉ុណ្ណោះ; entity ដែលប្រកាសក្នុង DTD ត្រូវបានទុកតាមដែលបានសរសេរ។",
    ],
  },
  (text, o) => {
    if (o.choice("mode", MODES, "encode") === "decode") {
      let src = text.trim();
      if (src.length >= 2 && ((src[0] === '"' && src.endsWith('"')) || (src[0] === "'" && src.endsWith("'")))) src = src.slice(1, -1);
      if (o.bool("normalize", true)) src = src.replace(/\r\n|[\t\n\r]/g, " ");
      const r = xmlDecode(src, "keep");
      return textOut(r.out, "decoded.txt", stats(text, r.out, { references: r.count }));
    }
    const { cps, removed } = xmlChars(text, o.choice("illegal", ["error", "strip", "replace"], "error"));
    const quote = o.choice("quote", ["both", "double", "single"], "both");
    const map: Record<number, string> = { 38: "&amp;", 60: "&lt;", 62: "&gt;", 9: "&#9;", 10: "&#10;", 13: "&#13;" };
    if (quote !== "single") map[34] = "&quot;";
    if (quote !== "double") map[39] = "&apos;";
    let out = cps.map((cp) => map[cp] ?? String.fromCodePoint(cp)).join("");
    if (o.bool("wrap", false)) out = `"${out.replace(/"/g, "&quot;")}"`;
    return textOut(out, "attribute.txt", stats(text, out, { illegalRemoved: removed }));
  },
);

export const HTML_TOOLS: Record<string, EncTool> = {
  "html-entity-encoder-decoder": entityTool,
  "html-escape-unescape": escapeTool,
  "html-numeric-entity-encoder": numericTool,
  "html-named-entity-encoder": namedTool,
  "xml-entity-encoder-decoder": xmlEntityTool,
  "xml-escape-unescape": xmlEscapeTool,
  "xml-attribute-encoder-decoder": xmlAttrTool,
  ...SVG_TOOLS,
};
