/* Unicode text tools (1/3): encoder, escape, code points, inspector, normalizer, finder and counter. */
import { utf8 } from "../core/bytes";
import { ERR, fail, pick } from "../core/errors";
import { sel, bool, num, textTool, textOut, type EncTool } from "../core/spec";
import { BLOCKS, charName, blockOf, namedCodePoints, NAME_NOTE } from "../core/char-names";
import { ESCAPE_FORMATS, escapeUnicode, unescapeUnicode, type EscapeFormat, type EscapeScope } from "../core/unicode-escape";
import { CATEGORIES, bidiHint, categoryOf, invisibleInfo, scriptOf } from "../core/unicode-props";
import { decodeUtfStrict, findLoneSurrogate } from "../core/utf";
import { MAX_ROWS, badToken, cpsOf, displayChar, hexCp, tokens, upperOpt, uplus, MODE_OPT } from "./unicode-common";

/* ---------- Unicode Encoder / Decoder ---------- */

const ENC_STYLES = ["u+", "decimal", "utf8-hex", "utf16-hex", "js", "es6", "html-hex", "html-dec"] as const;
type EncStyle = (typeof ENC_STYLES)[number];
const INLINE: readonly EncStyle[] = ["js", "es6", "html-hex", "html-dec"];

function scalarOrFail(cp: number, token: string, i: number): number {
  if (cp > 0x10ffff) badToken(token, "above U+10FFFF", i);
  if (cp >= 0xd800 && cp <= 0xdfff) badToken(token, "a surrogate is not a character (use the surrogate pair converter)", i);
  return cp;
}

function encodeUnicode(text: string, style: EncStyle, scope: string, sep: string, upper: boolean): string {
  const at = findLoneSurrogate(text);
  const hx = (n: number, w = 1) => (upper ? hexCp(n, w) : hexCp(n, w).toLowerCase());
  if (at >= 0 && style !== "js") {
    fail(
      "LONE_SURROGATE",
      ["The text contains a lone surrogate U+{code} at position {pos}.", "អត្ថបទមាន surrogate តែឯង U+{code} នៅទីតាំង {pos}។"],
      { code: hexCp(text.charCodeAt(at)), pos: at + 1 },
    );
  }
  const inline = INLINE.includes(style);
  const parts: string[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (inline && scope === "non-ascii" && cp < 0x80 && cp !== 0x5c && cp !== 0x26) {
      parts.push(ch);
      continue;
    }
    switch (style) {
      case "u+":
        parts.push(`U+${hx(cp, 4)}`);
        break;
      case "decimal":
        parts.push(String(cp));
        break;
      case "utf8-hex":
        parts.push(Array.from(utf8(ch), (b) => hx(b, 2)).join(" "));
        break;
      case "utf16-hex":
        parts.push(Array.from({ length: ch.length }, (_, k) => hx(ch.charCodeAt(k), 4)).join(" "));
        break;
      case "js":
        parts.push(Array.from({ length: ch.length }, (_, k) => `\\u${hx(ch.charCodeAt(k), 4)}`).join(""));
        break;
      case "es6":
        parts.push(`\\u{${hx(cp)}}`);
        break;
      case "html-hex":
        parts.push(`&#x${hx(cp)};`);
        break;
      default:
        parts.push(`&#${cp};`);
    }
  }
  return parts.join(inline ? "" : sep);
}

function decodeUnicode(text: string, style: EncStyle): string {
  const inlineCheck = (s: string, marker: RegExp, what: string) => {
    const m = marker.exec(s);
    if (m) badToken(s.slice(m.index, m.index + 8), `malformed ${what} escape`, 0);
  };
  switch (style) {
    case "u+":
    case "decimal": {
      const list = tokens(text);
      return list
        .map((t, i) => {
          const hexForm = style === "u+";
          const m = hexForm ? /^(?:U\+|0x|\\u)?([0-9a-fA-F]{1,6})$/i.exec(t) : /^(\d{1,7})$/.exec(t);
          if (!m) return badToken(t, hexForm ? "expected a hexadecimal code point such as U+1F600" : "expected a decimal code point", i);
          return String.fromCodePoint(scalarOrFail(parseInt(m[1], hexForm ? 16 : 10), t, i));
        })
        .join("");
    }
    case "utf8-hex": {
      const clean = text.replace(/0x|\\x|[\s,;:]/gi, "");
      if (!/^[0-9a-fA-F]*$/.test(clean) || clean.length % 2) badToken(text.trim().slice(0, 20), "expected whole hexadecimal bytes", 0);
      const bytes = Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16));
      return decodeUtfStrict("utf-8", bytes);
    }
    case "utf16-hex": {
      const clean = text.replace(/0x|\\u|[\s,;:]/gi, "");
      if (!/^[0-9a-fA-F]*$/.test(clean) || clean.length % 4)
        badToken(text.trim().slice(0, 20), "expected 4-digit hexadecimal UTF-16 code units", 0);
      const s = (clean.match(/..../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join("");
      const at = findLoneSurrogate(s);
      if (at >= 0) badToken(hexCp(s.charCodeAt(at)), "lone surrogate (its partner is missing)", at);
      return s;
    }
    case "js": {
      const s = text.replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
      inlineCheck(s, /\\u/, "\\uXXXX");
      const at = findLoneSurrogate(s);
      if (at >= 0) badToken(hexCp(s.charCodeAt(at)), "lone surrogate (its partner is missing)", at);
      return s;
    }
    case "es6": {
      const s = text.replace(/\\u\{([0-9a-fA-F]{1,6})\}/g, (_, h: string) => String.fromCodePoint(scalarOrFail(parseInt(h, 16), h, 0)));
      inlineCheck(s, /\\u/, "\\u{...}");
      return s;
    }
    default: {
      const hex = style === "html-hex";
      const re = hex ? /&#[xX]([0-9a-fA-F]{1,6});/g : /&#(\d{1,7});/g;
      const s = text.replace(re, (_, h: string) => String.fromCodePoint(scalarOrFail(parseInt(h, hex ? 16 : 10), h, 0)));
      inlineCheck(s, /&#/, "numeric character reference");
      return s;
    }
  }
}

const unicodeEncoderDecoder = textTool(
  {
    nameKh: "Unicode អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Writes text as Unicode code points (U+1F600, decimal, UTF-8 or UTF-16 hex, \\u, \\u{...}, &#x...;) and reads them back.",
      "សរសេរអត្ថបទជាកូដប៉ូយ Unicode (U+1F600, ទសភាគ, hex UTF-8 ឬ UTF-16, \\u, \\u{...}, &#x...;) ហើយអានត្រឡប់មកវិញ។",
    ],
    use: [
      "Use it to see or type characters by code point in several notations. For source-code string literals with escapes of backslashes use Unicode Escape / Unescape instead.",
      "ប្រើដើម្បីមើល ឬវាយតួអក្សរតាមកូដប៉ូយក្នុងទម្រង់ផ្សេងៗ។ សម្រាប់ string literal ក្នុងកូដដែលមានការគេចសញ្ញា backslash សូមប្រើ Unicode Escape / Unescape។",
    ],
    options: [
      MODE_OPT,
      sel("style", ENC_STYLES, "u+", [
        "Notation: U+XXXX, decimal, UTF-8 hex bytes, UTF-16 hex units, \\uXXXX, \\u{X}, &#xX; or &#N;.",
        "ទម្រង់សរសេរ៖ U+XXXX, ទសភាគ, បៃ hex UTF-8, ឯកតា hex UTF-16, \\uXXXX, \\u{X}, &#xX; ឬ &#N;។",
      ]),
      sel("scope", ["all", "non-ascii"], "all", [
        "For the inline styles (js, es6, html) only: encode every character or keep printable ASCII as it is.",
        "សម្រាប់តែរចនាប័ទ្មក្នុងអត្ថបទ (js, es6, html)៖ អ៊ិនកូដគ្រប់តួ ឬទុក ASCII ដដែល។",
      ]),
      sel("separator", ["space", "comma", "newline"], "space", [
        "Separator between tokens for the token styles (U+, decimal, hex).",
        "សញ្ញាខណ្ឌរវាងតូខឹនសម្រាប់រចនាប័ទ្មតូខឹន (U+, ទសភាគ, hex)។",
      ]),
      upperOpt(),
    ],
    samples: [
      { input: "Hi é 😀", options: {} },
      { input: "Café 😀", options: { style: "es6", scope: "non-ascii", uppercase: false } },
    ],
    limits: [
      "Lone surrogates cannot be written in most styles (only \\uXXXX can carry them). Decoding is strict: every token or escape must be well formed.",
      "surrogate តែឯងមិនអាចសរសេរក្នុងរចនាប័ទ្មភាគច្រើនបានទេ (មានតែ \\uXXXX)។ ការឌីកូដតឹងរឹង៖ តូខឹន ឬការគេចនីមួយៗត្រូវត្រឹមត្រូវ។",
    ],
    ui: { inputLanguage: "text", outputLanguage: "text" },
  },
  (text, o) => {
    const style = o.choice("style", ENC_STYLES, "u+");
    const mode = o.choice("mode", ["encode", "decode"] as const, "encode");
    if (mode === "encode") {
      const sepName = o.choice("separator", ["space", "comma", "newline"] as const, "space");
      const sep = { space: " ", comma: ", ", newline: "\n" }[sepName];
      const out = encodeUnicode(text, style, o.choice("scope", ["all", "non-ascii"] as const, "all"), sep, o.bool("uppercase", true));
      return textOut(out, "unicode.txt", { codePoints: cpsOf(text).length, inputChars: text.length, outputChars: out.length });
    }
    const out = decodeUnicode(text, style);
    return textOut(out, "decoded.txt", { codePoints: cpsOf(out).length, outputChars: out.length, utf8Bytes: utf8(out).length });
  },
);

/* ---------- Unicode Escape / Unescape ---------- */

const unicodeEscapeUnescape = textTool(
  {
    nameKh: "Unicode Escape / Unescape",
    desc: [
      "Escapes text into \\uXXXX, \\u{...}, \\UXXXXXXXX, \\xHH, CSS \\XXXXXX or JSON string escapes and strictly unescapes them again.",
      "គេចអត្ថបទជា \\uXXXX, \\u{...}, \\UXXXXXXXX, \\xHH, CSS \\XXXXXX ឬ JSON ហើយ unescape វិញយ៉ាងតឹងរឹង។",
    ],
    use: [
      "Use it for string literals in JavaScript, JSON, Python, C or CSS (backslashes are escaped too, so the result round-trips). For a plain list of code points use Unicode Encoder / Decoder.",
      "ប្រើសម្រាប់ string literal ក្នុង JavaScript, JSON, Python, C ឬ CSS (backslash ក៏ត្រូវគេចដែរ ដូច្នេះលទ្ធផលអាចត្រឡប់វិញបាន)។ សម្រាប់បញ្ជីកូដប៉ូយធម្មតាសូមប្រើ Unicode Encoder / Decoder។",
    ],
    options: [
      MODE_OPT,
      sel("format", ESCAPE_FORMATS, "js", [
        "Escape style: js, es6 (\\u{...}), json, python (\\u and \\U), c, css (\\1F600 ) or hex (UTF-8 bytes as \\xHH).",
        "រចនាប័ទ្មគេច៖ js, es6 (\\u{...}), json, python (\\u និង \\U), c, css (\\1F600 ) ឬ hex (បៃ UTF-8 ជា \\xHH)។",
      ]),
      sel("scope", ["non-ascii", "all", "non-printable"], "non-ascii", [
        "Escape only non-ASCII and control characters, every character, or only control and invisible characters.",
        "គេចតែតួមិនមែន ASCII និងតួបញ្ជា គ្រប់តួ ឬតែតួបញ្ជា និងតួមើលមិនឃើញ។",
      ]),
      upperOpt(),
      bool("strict", true, [
        "Decode only: reject unknown escapes instead of keeping them as they are.",
        "ឌីកូដតែប៉ុណ្ណោះ៖ បដិសេធការគេចមិនស្គាល់ជំនួសឱ្យការទុកដដែល។",
      ]),
      bool("allowLoneSurrogates", false, [
        "Decode only: allow \\uD800-style escapes that are not part of a pair (the result is not valid Unicode text).",
        "ឌីកូដតែប៉ុណ្ណោះ៖ អនុញ្ញាតការគេចដូច \\uD800 ដែលមិនមែនជាគូ (លទ្ធផលមិនមែនអត្ថបទ Unicode ត្រឹមត្រូវ)។",
      ]),
    ],
    samples: [
      { input: "Café 😀 \\ ok", options: {} },
      { input: "\\u{43}af\\u{e9} \\u{1F600}", options: { mode: "decode", format: "es6" } },
    ],
    limits: [
      "Backslashes are always escaped when encoding, so text such as C:\\dir doubles its backslashes. CSS and hex styles cannot carry lone surrogates. C \\x escapes are read as exactly two hex digits.",
      "backslash ត្រូវបានគេចជានិច្ចពេលអ៊ិនកូដ ដូច្នេះអត្ថបទដូច C:\\dir ទ្វេ backslash។ រចនាប័ទ្ម CSS និង hex មិនអាចផ្ទុក surrogate តែឯងទេ។ \\x ក្នុង C អានជាខ្ទង់ hex ពីរពិតប្រាកដ។",
    ],
    ui: { inputLanguage: "code", outputLanguage: "code" },
  },
  (text, o) => {
    const fmt = o.choice("format", ESCAPE_FORMATS, "js") as EscapeFormat;
    if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
      const scope = o.choice("scope", ["non-ascii", "all", "non-printable"] as const, "non-ascii") as EscapeScope;
      const out = escapeUnicode(text, fmt, scope, o.bool("uppercase", true));
      return textOut(out, "escaped.txt", { inputChars: text.length, outputChars: out.length, format: fmt });
    }
    const out = unescapeUnicode(text, fmt, { strict: o.bool("strict", true), allowLone: o.bool("allowLoneSurrogates", false) });
    return textOut(out, "unescaped.txt", { inputChars: text.length, outputChars: out.length, format: fmt });
  },
);

/* ---------- Unicode Code Point Converter ---------- */

const FORMS = ["text", "decimal", "hex", "binary", "octal", "u+"] as const;
type Form = (typeof FORMS)[number];

function parseCodePoints(text: string, from: Form): number[] {
  if (from === "text") return cpsOf(text);
  const radix = { decimal: 10, hex: 16, binary: 2, octal: 8, "u+": 16 }[from];
  const digits = { decimal: /^\d+$/, hex: /^[0-9a-f]+$/i, binary: /^[01]+$/, octal: /^[0-7]+$/, "u+": /^[0-9a-f]+$/i }[from];
  return tokens(text).map((t, i) => {
    const clean = t.replace(
      from === "u+" ? /^u\+/i : from === "hex" ? /^(?:0x|u\+)/i : from === "binary" ? /^0b/i : from === "octal" ? /^0o/i : /^$/,
      "",
    );
    if (!digits.test(clean)) return badToken(t, `not a valid ${from} number`, i);
    const cp = parseInt(clean, radix);
    if (cp > 0x10ffff) return badToken(t, "above U+10FFFF", i);
    return cp;
  });
}

function formatCodePoint(cp: number, to: Form, prefix: boolean, pad: boolean, upper: boolean): string {
  const c = (s: string) => (upper ? s.toUpperCase() : s);
  switch (to) {
    case "decimal":
      return String(cp);
    case "hex":
      return `${prefix ? "0x" : ""}${c(cp.toString(16).padStart(pad ? 4 : 1, "0"))}`;
    case "binary": {
      const b = cp.toString(2);
      return `${prefix ? "0b" : ""}${pad ? b.padStart(Math.ceil(b.length / 8) * 8, "0") : b}`;
    }
    case "octal":
      return `${prefix ? "0o" : ""}${cp.toString(8).padStart(pad ? 3 : 1, "0")}`;
    default:
      return `U+${c(cp.toString(16).padStart(4, "0"))}`;
  }
}

const unicodeCodePointConverter = textTool(
  {
    nameKh: "កម្មវិធីបម្លែងកូដប៉ូយ Unicode",
    desc: [
      "Converts between characters and their code points written as decimal, hexadecimal, binary, octal or U+XXXX, safe for characters outside the BMP.",
      "បម្លែងរវាងតួអក្សរ និងកូដប៉ូយរបស់វាជាទសភាគ ហេក្សាដេស៊ីម៉ាល់ គោលពីរ គោលប្រាំបី ឬ U+XXXX ដោយគាំទ្រតួក្រៅ BMP។",
    ],
    use: [
      "Use it to turn a character into a number or the reverse, or to convert a list of code points from one base to another. To see what a character is, use Unicode Character Inspector.",
      "ប្រើដើម្បីបម្លែងតួអក្សរទៅជាលេខ ឬផ្ទុយវិញ ឬបម្លែងបញ្ជីកូដប៉ូយពីគោលមួយទៅមួយទៀត។ ដើម្បីដឹងថាតួអក្សរជាអ្វី សូមប្រើ Unicode Character Inspector។",
    ],
    options: [
      sel("from", FORMS, "text", [
        "What the input contains: text, or a list of numbers in the chosen base.",
        "អ្វីដែលទិន្នន័យបញ្ចូលមាន៖ អត្ថបទ ឬបញ្ជីលេខក្នុងគោលដែលបានជ្រើស។",
      ]),
      sel("to", FORMS, "u+", ["What to produce: text, or numbers in the chosen base.", "អ្វីដែលត្រូវបង្កើត៖ អត្ថបទ ឬលេខក្នុងគោលដែលបានជ្រើស។"]),
      sel("separator", ["space", "comma", "newline"], "space", ["Separator between numbers in the output.", "សញ្ញាខណ្ឌរវាងលេខក្នុងលទ្ធផល។"]),
      bool("prefix", true, [
        "Add 0x, 0b or 0o in front of hex, binary and octal numbers.",
        "បន្ថែម 0x, 0b ឬ 0o នៅមុខលេខ hex, binary និង octal។",
      ]),
      bool("pad", false, ["Pad hex to 4 digits, octal to 3 and binary to whole bytes.", "បំពេញ hex ឱ្យគ្រប់ 4 ខ្ទង់ octal 3 និង binary ជាបៃពេញ។"]),
      upperOpt(),
    ],
    samples: [
      { input: "A€😀", options: {} },
      { input: "0x48 0x1F600 0xE9", options: { from: "hex", to: "binary", pad: true } },
    ],
    limits: [
      "Surrogate code points (U+D800-U+DFFF) cannot be turned into text; use Unicode Surrogate Pair Converter for them.",
      "កូដប៉ូយ surrogate (U+D800-U+DFFF) មិនអាចបម្លែងទៅជាអត្ថបទទេ សូមប្រើ Unicode Surrogate Pair Converter។",
    ],
  },
  (text, o) => {
    const from = o.choice("from", FORMS, "text");
    const to = o.choice("to", FORMS, "u+");
    const list = parseCodePoints(text, from);
    if (!list.length) fail("EMPTY_INPUT", ERR.empty);
    if (list.length > 200_000) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "200,000 code points" });
    let out: string;
    if (to === "text") {
      const bad = list.findIndex((cp) => cp >= 0xd800 && cp <= 0xdfff);
      if (bad >= 0) badToken(uplus(list[bad]), "a surrogate cannot be written as text", bad);
      out = String.fromCodePoint(...list.slice(0, 200_000));
    } else {
      const sep = { space: " ", comma: ", ", newline: "\n" }[o.choice("separator", ["space", "comma", "newline"] as const, "space")];
      out = list.map((cp) => formatCodePoint(cp, to, o.bool("prefix", true), o.bool("pad", false), o.bool("uppercase", true))).join(sep);
    }
    return textOut(out, "code-points.txt", { codePoints: list.length, astral: list.filter((c) => c > 0xffff).length });
  },
);

/* ---------- Unicode Character Inspector ---------- */

function inspectRow(cp: number, index: number): Record<string, unknown> {
  const ch = String.fromCodePoint(cp);
  const surrogate = cp >= 0xd800 && cp <= 0xdfff;
  const nm = charName(cp);
  const cat = categoryOf(cp);
  const row: Record<string, unknown> = {
    index,
    char: displayChar(cp),
    codePoint: uplus(cp),
    decimal: cp,
    name: nm?.name ?? "(not in the bundled name table)",
    nameSource: nm?.source ?? "unavailable",
    category: cat,
    categoryName: CATEGORIES[cat],
    script: surrogate ? "-" : scriptOf(cp),
    block: blockOf(cp) ?? "(not in the bundled block list)",
    plane: Math.floor(cp / 0x10000),
    utf8: surrogate ? "(not encodable)" : Array.from(utf8(ch), (b) => hexCp(b, 2)).join(" "),
    utf16: Array.from({ length: ch.length }, (_, k) => hexCp(ch.charCodeAt(k), 4)).join(" "),
    combining: /^M/.test(cat),
    bidiHint: bidiHint(cp),
    invisible: invisibleInfo(cp, true)?.kind ?? "",
    escapeJs: cp > 0xffff ? `\\u{${cp.toString(16)}}` : `\\u${hexCp(cp, 4).toLowerCase()}`,
    htmlEntity: `&#x${cp.toString(16).toUpperCase()};`,
  };
  if (!surrogate) {
    for (const f of ["NFC", "NFD", "NFKC", "NFKD"] as const) {
      const n = ch.normalize(f);
      if (n !== ch) row[f.toLowerCase()] = Array.from(n, (c) => uplus(c.codePointAt(0)!)).join(" ");
    }
    const up = ch.toUpperCase();
    const low = ch.toLowerCase();
    if (up !== ch) row.uppercase = up;
    if (low !== ch) row.lowercase = low;
    if (/^\p{Extended_Pictographic}$/u.test(ch)) row.emoji = true;
  }
  return row;
}

const unicodeCharacterInspector = textTool(
  {
    nameKh: "កម្មវិធីពិនិត្យតួអក្សរ Unicode",
    desc: [
      "Shows, for every code point of the text, its U+ code, name, general category, script, block, UTF-8 and UTF-16 bytes, normalization and more.",
      "បង្ហាញសម្រាប់កូដប៉ូយនីមួយៗនៃអត្ថបទ៖ កូដ U+ ឈ្មោះ ប្រភេទទូទៅ អក្សរ (script) ប្លុក បៃ UTF-8 និង UTF-16 ការ normalize និងច្រើនទៀត។",
    ],
    use: [
      "Use it to find out exactly what a mysterious character is. For counting use Unicode Character Counter, to search by name use Unicode Character Finder.",
      "ប្រើដើម្បីដឹងច្បាស់ថាតួអក្សរចម្លែកមួយជាអ្វី។ សម្រាប់រាប់សូមប្រើ Unicode Character Counter ហើយដើម្បីស្វែងរកតាមឈ្មោះសូមប្រើ Unicode Character Finder។",
    ],
    options: [
      num("maxChars", 200, 1, MAX_ROWS, [
        "Maximum number of code points to list (the rest is only counted).",
        "ចំនួនកូដប៉ូយអតិបរមាដែលត្រូវរាយ (ផ្នែកដែលនៅសល់ត្រូវបានរាប់តែប៉ុណ្ណោះ)។",
      ]),
    ],
    samples: [
      { input: "Aé€😀", options: {} },
      { input: "e\u0301 \u200B កម្ពុជា", options: { maxChars: 50 } },
    ],
    limits: [
      `${NAME_NOTE[0]} The bidirectional class is an approximation derived from category and script (browsers do not expose Bidi_Class). Combining class values are not exposed by browsers; only a yes/no combining flag is given.`,
      `${NAME_NOTE[1]} ថ្នាក់ទិសដៅ (bidi) គ្រាន់តែជាការប៉ាន់ស្មាន ព្រោះកម្មវិធីរុករកមិនបង្ហាញ Bidi_Class។`,
    ],
  },
  (text, o) => {
    const cps = cpsOf(text);
    const max = o.int("maxChars", 200, 1, MAX_ROWS);
    const rows = cps.slice(0, max).map((cp, i) => inspectRow(cp, i));
    const scripts = new Set(rows.map((r) => r.script as string).filter((s) => s !== "Common" && s !== "Inherited" && s !== "-"));
    const namedCount = rows.filter((r) => r.nameSource !== "unavailable").length;
    return {
      codePoints: cps.length,
      utf16Units: text.length,
      utf8Bytes: utf8(text).length,
      listed: rows.length,
      truncated: cps.length > rows.length,
      scripts: Array.from(scripts).join(", "),
      nameCoverage: pick([
        `${namedCount} of ${rows.length} listed characters have a bundled name`,
        `តួអក្សរ ${namedCount} ក្នុងចំណោម ${rows.length} ដែលបានរាយ មានឈ្មោះក្នុងតារាងភ្ជាប់មកជាមួយ។`,
      ]),
      characters: rows,
    };
  },
);

/* ---------- Unicode Normalizer ---------- */

const FORMS_NORM = ["NFC", "NFD", "NFKC", "NFKD"] as const;

const unicodeNormalizer = textTool(
  {
    nameKh: "កម្មវិធី Normalize Unicode",
    desc: [
      "Normalizes text to NFC, NFD, NFKC or NFKD and shows how many code points, UTF-16 units and bytes changed, or which characters were rewritten.",
      "Normalize អត្ថបទទៅ NFC, NFD, NFKC ឬ NFKD ហើយបង្ហាញចំនួនកូដប៉ូយ ឯកតា UTF-16 និងបៃដែលផ្លាស់ប្តូរ ឬតួដែលត្រូវសរសេរឡើងវិញ។",
    ],
    use: [
      "Use it before comparing or storing text that may mix precomposed and combining characters (for example é versus e + U+0301). To spot lookalike letters instead, use Unicode Confusable Character Detector.",
      "ប្រើមុនប្រៀបធៀប ឬរក្សាទុកអត្ថបទដែលអាចលាយតួផ្សំ (ឧ. é ទល់នឹង e + U+0301)។ ដើម្បីរកអក្សរស្រដៀងគ្នា សូមប្រើ Unicode Confusable Character Detector។",
    ],
    options: [
      sel("form", FORMS_NORM, "NFC", [
        "NFC/NFD change composition; NFKC/NFKD also replace compatibility characters (ﬁ, ², fullwidth letters).",
        "NFC/NFD ផ្លាស់ប្តូរការផ្សំ ឯ NFKC/NFKD ក៏ជំនួសតួ compatibility ដែរ (ﬁ, ², អក្សរទទឹងពេញ)។",
      ]),
      sel("output", ["text", "changes"], "text", [
        "Return the normalized text, or a per-character list of what changed.",
        "ត្រឡប់អត្ថបទដែល normalize ឬបញ្ជីតួដែលផ្លាស់ប្តូរ។",
      ]),
      num("maxChanges", 200, 1, MAX_ROWS, ["Maximum number of changed characters to list.", "ចំនួនតួផ្លាស់ប្តូរអតិបរមាដែលត្រូវរាយ។"]),
    ],
    samples: [
      { input: "Cafe\u0301 ﬁne ²", options: {} },
      { input: "Cafe\u0301 ﬁne ²", options: { form: "NFKC", output: "changes" } },
    ],
    limits: [
      "Uses the browser's own Unicode tables, so very new characters may normalize differently on older browsers. Normalization does not fix lookalikes from different scripts.",
      "ប្រើតារាង Unicode របស់កម្មវិធីរុករក ដូច្នេះតួថ្មីៗអាច normalize ខុសគ្នាលើកម្មវិធីរុករកចាស់។ Normalization មិនដោះស្រាយតួស្រដៀងគ្នាពី script ផ្សេងទេ។",
    ],
  },
  (text, o) => {
    const form = o.choice("form", FORMS_NORM, "NFC");
    if (findLoneSurrogate(text) >= 0)
      fail("LONE_SURROGATE", [
        "Normalization needs well-formed text: the input has a lone surrogate.",
        "Normalization ត្រូវការអត្ថបទត្រឹមត្រូវ៖ ទិន្នន័យមាន surrogate តែឯង។",
      ]);
    const out = text.normalize(form);
    const before = cpsOf(text).length;
    const after = cpsOf(out).length;
    const stats = {
      form,
      changed: out !== text,
      codePointsBefore: before,
      codePointsAfter: after,
      utf16UnitsBefore: text.length,
      utf16UnitsAfter: out.length,
      utf8BytesBefore: utf8(text).length,
      utf8BytesAfter: utf8(out).length,
    };
    if (o.choice("output", ["text", "changes"] as const, "text") === "text") return textOut(out, "normalized.txt", stats);
    // per-character changes: normalize each grapheme-like cluster (base + following marks) on its own
    const rows: Record<string, unknown>[] = [];
    let total = 0;
    for (const cluster of text.match(/[^\p{M}][\p{M}]*|[\p{M}]+/gu) ?? []) {
      const n = cluster.normalize(form);
      if (n !== cluster) {
        total++;
        if (rows.length < o.int("maxChanges", 200, 1, MAX_ROWS)) {
          rows.push({
            before: cluster,
            beforeCodePoints: cpsOf(cluster).map(uplus).join(" "),
            after: n,
            afterCodePoints: cpsOf(n).map(uplus).join(" "),
          });
        }
      }
    }
    return { ...stats, changedClusters: total, changes: rows };
  },
);

/* ---------- Unicode Character Finder ---------- */

interface Found {
  cp: number;
  name: string | null;
}

function finderRow(f: Found): Record<string, unknown> {
  return {
    char: displayChar(f.cp),
    codePoint: uplus(f.cp),
    name: f.name ?? "(no bundled name)",
    category: categoryOf(f.cp),
    script: scriptOf(f.cp),
    block: blockOf(f.cp) ?? "",
  };
}

function scanProperty(re: RegExp, limit: number): { list: Found[]; capped: boolean } {
  const list: Found[] = [];
  for (let cp = 0; cp <= 0x10ffff; cp++) {
    if (cp >= 0xd800 && cp <= 0xdfff) continue;
    if (re.test(String.fromCodePoint(cp))) {
      list.push({ cp, name: charName(cp)?.name ?? null });
      if (list.length >= limit) return { list, capped: true };
    }
  }
  return { list, capped: false };
}

function parseCode(q: string): number | null {
  const m = /^(?:u\+|0x|\\u\{?)?([0-9a-f]{1,6})\}?$/i.exec(q.trim());
  if (!m) return null;
  const cp = parseInt(m[1], 16);
  return cp <= 0x10ffff ? cp : null;
}

const unicodeCharacterFinder = textTool(
  {
    nameKh: "កម្មវិធីស្វែងរកតួអក្សរ Unicode",
    desc: [
      "Finds characters by name, code point (U+2603), range (range:2600-26FF), script, general category or block.",
      "ស្វែងរកតួអក្សរតាមឈ្មោះ កូដប៉ូយ (U+2603) ជួរ (range:2600-26FF) script ប្រភេទទូទៅ ឬប្លុក។",
    ],
    use: [
      "Use it when you know what a character is called or which script or block it is in. To analyse characters you already have, use Unicode Character Inspector.",
      "ប្រើនៅពេលអ្នកដឹងឈ្មោះតួអក្សរ ឬ script/ប្លុករបស់វា។ ដើម្បីវិភាគតួដែលមានស្រាប់ សូមប្រើ Unicode Character Inspector។",
    ],
    options: [num("limit", 100, 1, MAX_ROWS, ["Maximum number of results.", "ចំនួនលទ្ធផលអតិបរមា។"])],
    samples: [
      { input: "snowman", options: {} },
      { input: "script:Khmer", options: { limit: 40 } },
    ],
    limits: [
      `Name search covers only the bundled subset. Script, category and range searches use the browser's Unicode data and work for every character. Queries: name:text, code:U+2603, range:2600-26FF, script:Greek, cat:Sc, block:Arrows (a bare word searches names; U+XXXX searches a code). ${NAME_NOTE[0]}`,
      `ការស្វែងរកតាមឈ្មោះគ្របដណ្តប់តែសំណុំរងដែលភ្ជាប់មក។ ការស្វែងរកតាម script ប្រភេទ និងជួរប្រើទិន្នន័យ Unicode របស់កម្មវិធីរុករក។ ${NAME_NOTE[1]}`,
    ],
  },
  (text, o) => {
    const limit = o.int("limit", 100, 1, MAX_ROWS);
    const q = text.trim();
    const m = /^(name|code|range|script|sc|cat|category|gc|block):\s*(.+)$/i.exec(q);
    const kind = m ? m[1].toLowerCase() : /^(?:u\+|0x)/i.test(q) ? "code" : "name";
    const arg = (m ? m[2] : q).trim();
    let found: Found[] = [];
    let capped = false;
    let how = kind;
    if (kind === "code") {
      const cp = parseCode(arg);
      if (cp === null) fail("BAD_QUERY", ERR.badInput, { detail: "expected a code point such as U+2603" });
      if (cp >= 0xd800 && cp <= 0xdfff) fail("BAD_QUERY", ERR.badInput, { detail: "surrogates are not characters" });
      found = [{ cp, name: charName(cp)?.name ?? null }];
    } else if (kind === "range") {
      const r = /^(?:u\+)?([0-9a-f]{1,6})\s*[-–:]\s*(?:u\+)?([0-9a-f]{1,6})$/i.exec(arg);
      if (!r) fail("BAD_QUERY", ERR.badInput, { detail: "expected a range such as 2600-26FF" });
      const a = parseInt(r[1], 16);
      const b = Math.min(parseInt(r[2], 16), 0x10ffff);
      for (let cp = a; cp <= b && !capped; cp++) {
        if (cp >= 0xd800 && cp <= 0xdfff) continue;
        if (!/^\p{Cn}$/u.test(String.fromCodePoint(cp))) found.push({ cp, name: charName(cp)?.name ?? null });
        capped = found.length >= limit;
      }
    } else if (kind === "script" || kind === "sc") {
      let re: RegExp;
      try {
        re = new RegExp(`^\\p{Script=${arg.replace(/[^A-Za-z_]/g, "")}}$`, "u");
      } catch {
        return fail("BAD_QUERY", ERR.badInput, { detail: `unknown script "${arg}"` });
      }
      ({ list: found, capped } = scanProperty(re, limit));
      how = "script";
    } else if (kind === "cat" || kind === "category" || kind === "gc") {
      let re: RegExp;
      try {
        re = new RegExp(`^\\p{${arg.replace(/[^A-Za-z_=]/g, "")}}$`, "u");
      } catch {
        return fail("BAD_QUERY", ERR.badInput, { detail: `unknown category "${arg}" (try Lu, Sc, Nd ...)` });
      }
      ({ list: found, capped } = scanProperty(re, limit));
      how = "category";
    } else if (kind === "block") {
      const needle = arg.toLowerCase();
      const b = BLOCKS.find((x) => x.name.toLowerCase() === needle) ?? BLOCKS.find((x) => x.name.toLowerCase().includes(needle));
      if (!b) fail("BAD_QUERY", ERR.badInput, { detail: `block "${arg}" is not in the bundled block list` });
      for (let cp = b.start; cp <= b.end && !capped; cp++) {
        if (cp >= 0xd800 && cp <= 0xdfff) continue;
        if (!/^\p{Cn}$/u.test(String.fromCodePoint(cp))) found.push({ cp, name: charName(cp)?.name ?? null });
        capped = found.length >= limit;
      }
    } else {
      const needle = arg.toUpperCase();
      if (needle.length < 2) fail("BAD_QUERY", ERR.badInput, { detail: "type at least 2 characters of the name" });
      for (const [cp, nm] of namedCodePoints()) {
        if (nm.name.includes(needle)) {
          found.push({ cp, name: nm.name });
          if (found.length >= limit) {
            capped = true;
            break;
          }
        }
      }
      how = "name";
    }
    return {
      query: q,
      searchedBy: how,
      matches: found.length,
      capped,
      note: pick(
        how === "name"
          ? NAME_NOTE
          : ["Results come from the browser's Unicode data.", "លទ្ធផលបានមកពីទិន្នន័យ Unicode របស់កម្មវិធីរុករក។"],
      ),
      results: found.map(finderRow),
    };
  },
);

/* ---------- Unicode Character Counter ---------- */

function graphemes(text: string): { count: number; method: string } {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: object) => { segment(s: string): Iterable<unknown> } }).Segmenter;
  if (Seg) {
    let n = 0;
    for (const _ of new Seg(undefined, { granularity: "grapheme" }).segment(text)) n++;
    return { count: n, method: "Intl.Segmenter (extended grapheme clusters)" };
  }
  const re =
    /\p{RI}\p{RI}|(?:[^\p{M}\u200D\uFE0F\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}])(?:[\p{M}\uFE0F\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]|\u200D\p{Extended_Pictographic})*|[\p{M}\u200D\uFE0F]+/gu;
  return { count: (text.match(re) ?? []).length, method: "fallback approximation (Intl.Segmenter is not available in this browser)" };
}

function wordCount(text: string): number {
  const Seg = (
    Intl as unknown as { Segmenter?: new (l?: string, o?: object) => { segment(s: string): Iterable<{ isWordLike?: boolean }> } }
  ).Segmenter;
  if (Seg) {
    let n = 0;
    for (const s of new Seg(undefined, { granularity: "word" }).segment(text)) if (s.isWordLike) n++;
    return n;
  }
  return text.split(/\s+/).filter(Boolean).length;
}

const unicodeCharacterCounter = textTool(
  {
    nameKh: "កម្មវិធីរាប់តួអក្សរ Unicode",
    desc: [
      "Counts code points, UTF-16 units, grapheme clusters, UTF-8 bytes, lines, words and the characters of each script in a text.",
      "រាប់កូដប៉ូយ ឯកតា UTF-16 ក្រុមក្រាហ្វីម បៃ UTF-8 បន្ទាត់ ពាក្យ និងតួអក្សរនៃ script នីមួយៗក្នុងអត្ថបទ។",
    ],
    use: [
      "Use it to understand why one text has different lengths (user-visible characters versus JavaScript length versus bytes). For a per-character table use Unicode Character Inspector.",
      "ប្រើដើម្បីយល់ពីមូលហេតុដែលអត្ថបទមួយមានប្រវែងខុសគ្នា (តួដែលអ្នកប្រើឃើញ ទល់នឹង length ក្នុង JavaScript ទល់នឹងបៃ)។ សម្រាប់តារាងតួនីមួយៗ សូមប្រើ Unicode Character Inspector។",
    ],
    options: [bool("scriptBreakdown", true, ["Add a per-script count of the characters.", "បន្ថែមចំនួនតួតាម script។"])],
    samples: [
      { input: "Hello កម្ពុជា 👨‍👩‍👧 café", options: {} },
      { input: "ab\ncd e\u0301 日本語", options: { scriptBreakdown: false } },
    ],
    limits: [
      "Grapheme and word counts use Intl.Segmenter when the browser has it, otherwise a documented approximation. Script breakdown is skipped above 100,000 distinct characters and covers about 50 common scripts (others show as Unknown).",
      "ចំនួនក្រាហ្វីម និងពាក្យប្រើ Intl.Segmenter ប្រសិនបើមាន បើមិនដូច្នោះទេប្រើការប៉ាន់ស្មាន។ ការបែងចែកតាម script ត្រូវរំលងពេលមានតួផ្សេងគ្នាលើស 100,000 និងគ្របដណ្តប់ប្រហែល 50 script ទូទៅ។",
    ],
  },
  (text, o) => {
    const counts = new Map<number, number>();
    let astral = 0;
    let ascii = 0;
    let combining = 0;
    let lone = 0;
    let whitespace = 0;
    let total = 0;
    for (const ch of text) {
      const cp = ch.codePointAt(0)!;
      total++;
      counts.set(cp, (counts.get(cp) ?? 0) + 1);
      if (cp > 0xffff) astral++;
      if (cp < 0x80) ascii++;
      if (cp >= 0xd800 && cp <= 0xdfff) lone++;
      if (/^\s$/u.test(ch)) whitespace++;
    }
    for (const [cp, n] of counts) if (cp < 0xd800 || cp > 0xdfff) if (/^\p{M}$/u.test(String.fromCodePoint(cp))) combining += n;
    const g = graphemes(text);
    const bytes = utf8(text).length;
    const report: Record<string, unknown> = {
      characters: g.count,
      codePoints: total,
      utf16Units: text.length,
      utf8Bytes: bytes,
      utf16Bytes: text.length * 2,
      utf32Bytes: total * 4,
      lines: text === "" ? 0 : text.split(/\r\n|\r|\n/).length,
      words: wordCount(text),
      whitespace,
      ascii,
      nonAscii: total - ascii,
      astral,
      combiningMarks: combining,
      loneSurrogates: lone,
      distinctCodePoints: counts.size,
      graphemeMethod: g.method,
    };
    if (o.bool("scriptBreakdown", true)) {
      if (counts.size > 100_000) report.scripts = "skipped: too many distinct characters";
      else {
        const by = new Map<string, number>();
        for (const [cp, n] of counts) {
          const s = cp >= 0xd800 && cp <= 0xdfff ? "Surrogate" : scriptOf(cp);
          by.set(s, (by.get(s) ?? 0) + n);
        }
        report.scripts = Array.from(by, ([script, count]) => ({ script, count, share: `${((100 * count) / total).toFixed(1)}%` })).sort(
          (a, b) => b.count - a.count,
        );
      }
    }
    return report;
  },
);

export const unicodeTextTools: Record<string, EncTool> = {
  "unicode-encoder-decoder": unicodeEncoderDecoder,
  "unicode-escape-unescape": unicodeEscapeUnescape,
  "unicode-code-point-converter": unicodeCodePointConverter,
  "unicode-character-inspector": unicodeCharacterInspector,
  "unicode-normalizer": unicodeNormalizer,
  "unicode-character-finder": unicodeCharacterFinder,
  "unicode-character-counter": unicodeCharacterCounter,
};
