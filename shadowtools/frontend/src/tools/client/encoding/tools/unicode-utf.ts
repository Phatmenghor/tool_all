/* Unicode text tools (3/3): UTF-8/16/32 encoders and decoders, the ASCII encoder and the ASCII character table. */
import { C0_NAMES, charName } from "../core/char-names";
import { ERR, fail, type Pair } from "../core/errors";
import { bool, sel, textOut, textTool, type EncOption, type EncTool } from "../core/spec";
import { CATEGORIES, categoryOf } from "../core/unicode-props";
import { BOM_BYTES, REASON_TEXT, encodeUtf, scanUtf, type UtfName } from "../core/utf";
import { decodeBytes, getCharset } from "../core/legacy-charsets";
import {
  MODE_OPT,
  badToken,
  bytesFormatOpt,
  cpsOf,
  hexCp,
  readBytes,
  separatorOpt,
  sepOf,
  tokens,
  upperOpt,
  writeBytes,
} from "./unicode-common";

type Family = "utf-8" | "utf-16" | "utf-16le" | "utf-16be" | "utf-32" | "utf-32le" | "utf-32be";

interface UtfMeta {
  nameKh: string;
  desc: Pair;
  use: Pair;
  sample: [string, string];
  limits: Pair;
}

const fixed = (f: Family): boolean => f !== "utf-16" && f !== "utf-32";

function resolveName(f: Family, endian: string): UtfName {
  if (f === "utf-16" || f === "utf-32") return `${f}${endian === "le" ? "le" : "be"}` as UtfName;
  return f as UtfName;
}

function utfTool(f: Family, m: UtfMeta): EncTool {
  const label = f.toUpperCase();
  const defaultBom = f === "utf-16" || f === "utf-32";
  const options: EncOption[] = [
    MODE_OPT,
    bytesFormatOpt("format", "hex", [
      "How the bytes are written (encode) or read (decode): hex, binary, base64, decimal or octal.",
      "របៀបសរសេរ (encode) ឬអាន (decode) បៃ៖ hex, binary, base64, decimal ឬ octal។",
    ]),
    separatorOpt(),
    upperOpt(),
  ];
  if (!fixed(f)) {
    options.push(
      sel("endian", ["be", "le"], "be", [
        `Byte order used to encode, and to decode when no byte order mark is present (${label} defaults to big-endian).`,
        `លំដាប់បៃសម្រាប់អ៊ិនកូដ និងសម្រាប់ឌីកូដពេលគ្មាន BOM (${label} លំនាំដើមជា big-endian)។`,
      ]),
    );
  }
  options.push(
    bool("bom", defaultBom, ["Encode only: write a byte order mark at the start.", "សម្រាប់ encode តែប៉ុណ្ណោះ៖ សរសេរ byte order mark នៅដើម។"]),
    bool("stripBom", f === "utf-8" || !fixed(f), [
      "Decode only: remove a leading byte order mark (otherwise it stays as U+FEFF in the text).",
      "សម្រាប់ decode តែប៉ុណ្ណោះ៖ លុប byte order mark នៅដើម (បើមិនដូច្នោះទេវានៅជា U+FEFF ក្នុងអត្ថបទ)។",
    ]),
    bool("lenient", false, [
      "Decode only: replace invalid sequences with U+FFFD instead of stopping with an error.",
      "សម្រាប់ decode តែប៉ុណ្ណោះ៖ ជំនួសលំដាប់មិនត្រឹមត្រូវដោយ U+FFFD ជំនួសឱ្យការបញ្ឈប់ដោយមានកំហុស។",
    ]),
    sel("lone", ["error", "replace"], "error", [
      "Encode only: what to do with a lone surrogate in the text.",
      "សម្រាប់ encode តែប៉ុណ្ណោះ៖ ត្រូវធ្វើអ្វីជាមួយ surrogate តែឯងក្នុងអត្ថបទ។",
    ]),
  );
  return textTool(
    {
      nameKh: m.nameKh,
      desc: m.desc,
      use: m.use,
      options,
      samples: [
        { input: m.sample[0], options: {} },
        { input: m.sample[1], options: { mode: "decode", format: "base64", ...(fixed(f) ? {} : { endian: "le" }), lenient: true } },
      ],
      limits: m.limits,
      ui: { inputLanguage: "text", outputLanguage: "text" },
    },
    (text, o) => {
      const endian = o.choice("endian", ["be", "le"] as const, "be");
      const format = o.choice("format", ["hex", "binary", "base64", "decimal", "octal"] as const, "hex");
      if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
        const name = resolveName(f, endian);
        const bytes = encodeUtf(name, text, {
          bom: o.bool("bom", defaultBom),
          lone: o.choice("lone", ["error", "replace"] as const, "error"),
        });
        const out = writeBytes(bytes, format, o);
        return textOut(out, `${f}.txt`, { inputCodePoints: cpsOf(text).length, bytes: bytes.length, encoding: name.toUpperCase() });
      }
      let bytes = readBytes(text, format);
      let name = resolveName(f, endian);
      let bomSeen = "none";
      if (!fixed(f)) {
        const detected = detectGenericBom(f, bytes);
        if (detected) {
          name = detected;
          bomSeen = "yes";
        }
      }
      const bomBytes = BOM_BYTES[name];
      const hasBom = bomBytes.every((b, i) => bytes[i] === b) && bytes.length >= bomBytes.length;
      if (hasBom) bomSeen = "yes";
      if (hasBom && (o.bool("stripBom", f === "utf-8" || !fixed(f)) || !fixed(f))) bytes = bytes.subarray(bomBytes.length);
      const scan = scanUtf(name, bytes);
      if (scan.issues.length && !o.bool("lenient", false)) {
        const first = scan.issues[0];
        fail(
          "INVALID_BYTES",
          [
            "Invalid {charset} at byte offset {offset}: {reason}. Enable lenient decoding to replace such parts with U+FFFD.",
            "{charset} មិនត្រឹមត្រូវនៅបៃទីតាំង {offset}៖ {reason}។ បើកការឌីកូដបន្ធូរបន្ថយដើម្បីជំនួសជាមួយ U+FFFD។",
          ],
          {
            charset: name.toUpperCase(),
            offset: first.offset + (hasBom ? bomBytes.length : 0),
            reason: REASON_TEXT[first.reason][0],
          },
        );
      }
      return textOut(scan.text, "decoded.txt", {
        bytes: bytes.length,
        codePoints: cpsOf(scan.text).length,
        invalidSequences: scan.issueCount,
        byteOrderMark: bomSeen,
        decodedAs: name.toUpperCase(),
      });
    },
  );
}

function detectGenericBom(f: Family, bytes: Uint8Array): UtfName | null {
  const cands: UtfName[] = f === "utf-16" ? ["utf-16le", "utf-16be"] : ["utf-32le", "utf-32be"];
  for (const c of cands) {
    const b = BOM_BYTES[c];
    if (bytes.length >= b.length && b.every((x, i) => bytes[i] === x)) return c;
  }
  return null;
}

const utf8Tool = utfTool("utf-8", {
  nameKh: "UTF-8 អ៊ិនកូដ / ឌីកូដ",
  desc: [
    "Converts text to UTF-8 bytes (hex, binary, Base64, decimal, octal) and strictly decodes UTF-8 bytes back, reporting overlong forms, surrogates and truncation with byte offsets.",
    "បម្លែងអត្ថបទទៅជាបៃ UTF-8 (hex, binary, Base64, decimal, octal) និងឌីកូដបៃ UTF-8 វិញយ៉ាងតឹងរឹង ព្រមរាយការណ៍ទម្រង់វែងហួស surrogate និងការកាត់ជាមួយទីតាំងបៃ។",
  ],
  use: [
    "Use it to see exactly which bytes a string becomes on the wire or in a file. For other encodings use UTF-16, UTF-32 or Character Encoding Converter.",
    "ប្រើដើម្បីមើលថាខ្សែអក្សរក្លាយជាបៃអ្វីខ្លះក្នុងបណ្ដាញ ឬឯកសារ។ សម្រាប់ការអ៊ិនកូដផ្សេងសូមប្រើ UTF-16, UTF-32 ឬ Character Encoding Converter។",
  ],
  sample: ["Aé€😀", "w6kg4oKsIPCfmIA="],
  limits: [
    "Strict by default: overlong forms (C0 80), UTF-8-encoded surrogates (ED A0 80) and values above U+10FFFF are errors. Lenient mode replaces each invalid span with one U+FFFD.",
    "តឹងរឹងតាមលំនាំដើម៖ ទម្រង់វែងហួស (C0 80) surrogate ក្នុង UTF-8 (ED A0 80) និងតម្លៃលើស U+10FFFF ជាកំហុស។ របៀបបន្ធូរបន្ថយជំនួសផ្នែកមិនត្រឹមត្រូវនីមួយៗដោយ U+FFFD មួយ។",
  ],
});

const utf16Tool = utfTool("utf-16", {
  nameKh: "UTF-16 អ៊ិនកូដ / ឌីកូដ",
  desc: [
    "Converts text to UTF-16 bytes with an optional byte order mark (big- or little-endian) and decodes UTF-16 bytes, honouring a BOM when present.",
    "បម្លែងអត្ថបទទៅជាបៃ UTF-16 ជាមួយ byte order mark ស្រេចចិត្ត (big ឬ little-endian) និងឌីកូដបៃ UTF-16 ដោយគោរព BOM ពេលមាន។",
  ],
  use: [
    "Use it for the generic UTF-16 form that normally carries a BOM (Windows, Java). When the byte order is fixed and there is no BOM, use UTF-16LE or UTF-16BE instead.",
    "ប្រើសម្រាប់ UTF-16 ទូទៅដែលជាធម្មតាមាន BOM (Windows, Java)។ ពេលលំដាប់បៃថេរ ហើយគ្មាន BOM សូមប្រើ UTF-16LE ឬ UTF-16BE។",
  ],
  sample: ["Hi😀", "//5IAGkAPdgA3g=="],
  limits: [
    "Decoding rejects lone surrogates and an odd number of bytes unless lenient mode is on. Without a BOM the byte order option decides; the tool cannot guess it.",
    "ការឌីកូដបដិសេធ surrogate តែឯង និងចំនួនបៃសេស លើកលែងតែបើករបៀបបន្ធូរបន្ថយ។ ពេលគ្មាន BOM ជម្រើសលំដាប់បៃជាអ្នកសម្រេច ឧបករណ៍មិនអាចទាយបានទេ។",
  ],
});

const utf16leTool = utfTool("utf-16le", {
  nameKh: "UTF-16LE អ៊ិនកូដ / ឌីកូដ",
  desc: [
    "Converts text to little-endian UTF-16 bytes (the Windows and .NET native form) and back, with strict validation of surrogate pairs.",
    "បម្លែងអត្ថបទទៅជាបៃ UTF-16 little-endian (ទម្រង់ដើមរបស់ Windows និង .NET) និងត្រឡប់វិញ ដោយផ្ទៀងផ្ទាត់គូ surrogate យ៉ាងតឹងរឹង។",
  ],
  use: [
    "Use it when the byte order is known to be little-endian and no BOM is present (for example Windows APIs or UTF-16LE columns). For a generic UTF-16 with BOM use UTF-16.",
    "ប្រើនៅពេលដឹងថាលំដាប់បៃជា little-endian ហើយគ្មាន BOM (ឧ. Windows API ឬជួរ UTF-16LE)។ សម្រាប់ UTF-16 ទូទៅដែលមាន BOM សូមប្រើ UTF-16។",
  ],
  sample: ["Hi😀", "SABpAD3YAN4="],
  limits: [
    "A leading FF FE is kept as the character U+FEFF unless Strip BOM is on, because in the LE form it is no longer a byte order mark by definition.",
    "FF FE នៅដើមត្រូវរក្សាជាតួ U+FEFF លើកលែងតែបើក Strip BOM ព្រោះក្នុងទម្រង់ LE វាមិនមែនជា byte order mark តាមនិយមន័យទេ។",
  ],
});

const utf16beTool = utfTool("utf-16be", {
  nameKh: "UTF-16BE អ៊ិនកូដ / ឌីកូដ",
  desc: [
    "Converts text to big-endian UTF-16 bytes (network order, used by Java and many file formats) and back, with strict surrogate validation.",
    "បម្លែងអត្ថបទទៅជាបៃ UTF-16 big-endian (លំដាប់បណ្តាញ ប្រើដោយ Java និងទម្រង់ឯកសារជាច្រើន) និងត្រឡប់វិញ ដោយផ្ទៀងផ្ទាត់ surrogate យ៉ាងតឹងរឹង។",
  ],
  use: [
    "Use it when the byte order is known to be big-endian and no BOM is present. For little-endian use UTF-16LE.",
    "ប្រើនៅពេលដឹងថាលំដាប់បៃជា big-endian ហើយគ្មាន BOM។ សម្រាប់ little-endian សូមប្រើ UTF-16LE។",
  ],
  sample: ["Hi😀", "AEgAadg93gA="],
  limits: [
    "A leading FE FF is kept as the character U+FEFF unless Strip BOM is on. Lone surrogates and odd byte counts are errors unless lenient mode is on.",
    "FE FF នៅដើមត្រូវរក្សាជាតួ U+FEFF លើកលែងតែបើក Strip BOM។ surrogate តែឯង និងចំនួនបៃសេសជាកំហុសលើកលែងតែបើករបៀបបន្ធូរបន្ថយ។",
  ],
});

const utf32Tool = utfTool("utf-32", {
  nameKh: "UTF-32 អ៊ិនកូដ / ឌីកូដ",
  desc: [
    "Converts text to UTF-32 bytes (four bytes per code point, big- or little-endian, optional BOM) and strictly decodes them back.",
    "បម្លែងអត្ថបទទៅជាបៃ UTF-32 (បួនបៃក្នុងមួយកូដប៉ូយ big ឬ little-endian BOM ស្រេចចិត្ត) និងឌីកូដវិញយ៉ាងតឹងរឹង។",
  ],
  use: [
    "Use it for fixed-width code point storage and for checking that every code point is valid. For compact encodings use UTF-8 or UTF-16.",
    "ប្រើសម្រាប់ការផ្ទុកកូដប៉ូយទទឹងថេរ និងពិនិត្យថាកូដប៉ូយនីមួយៗត្រឹមត្រូវ។ សម្រាប់ការអ៊ិនកូដតូចសូមប្រើ UTF-8 ឬ UTF-16។",
  ],
  sample: ["A😀", "//4AAEEAAAAA9gEA"],
  limits: [
    "Values above U+10FFFF, surrogate values and lengths that are not a multiple of four bytes are errors unless lenient mode is on. Without a BOM the byte order option decides.",
    "តម្លៃលើស U+10FFFF តម្លៃ surrogate និងប្រវែងដែលមិនមែនជាពហុគុណនៃបួនបៃ ជាកំហុសលើកលែងតែបើករបៀបបន្ធូរបន្ថយ។ ពេលគ្មាន BOM ជម្រើសលំដាប់បៃជាអ្នកសម្រេច។",
  ],
});

/* ---------- ASCII ---------- */

const ABBR = "NUL SOH STX ETX EOT ENQ ACK BEL BS HT LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US".split(
  " ",
);
const ABBR_ALL = [...ABBR];
const CONTROL_DESC = [
  "Null: no character; ends strings in C",
  "Start of heading",
  "Start of text",
  "End of text (Ctrl+C interrupts a terminal program)",
  "End of transmission (Ctrl+D ends input on Unix)",
  "Enquiry",
  "Acknowledge",
  "Bell: makes the terminal beep",
  "Backspace",
  "Horizontal tab",
  "Line feed: the newline on Unix and the web",
  "Vertical tab",
  "Form feed: page break",
  "Carriage return: CR LF is the newline on Windows",
  "Shift out",
  "Shift in",
  "Data link escape",
  "Device control 1 (XON, resume output)",
  "Device control 2",
  "Device control 3 (XOFF, pause output)",
  "Device control 4",
  "Negative acknowledge",
  "Synchronous idle",
  "End of transmission block",
  "Cancel",
  "End of medium",
  "Substitute (Ctrl+Z is end-of-file on DOS)",
  "Escape: starts terminal escape sequences",
  "File separator",
  "Group separator",
  "Record separator",
  "Unit separator",
];

const NAME_TO_CODE = new Map<string, number>([...ABBR_ALL.map((a, i) => [a, i] as [string, number]), ["DEL", 127]]);

const asciiRadix = { decimal: 10, hex: 16, binary: 2, octal: 8 } as const;
type AsciiFormat = keyof typeof asciiRadix;

function asciiToken(code: number, fmt: AsciiFormat, upper: boolean, width: number): string {
  if (fmt === "decimal") return String(code);
  const s = code.toString(asciiRadix[fmt]).padStart(fmt === "hex" ? 2 : fmt === "octal" ? 3 : width, "0");
  return upper ? s.toUpperCase() : s;
}

const asciiEncoderDecoder = textTool(
  {
    nameKh: "ASCII អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Converts text to 7-bit ASCII codes (decimal, hex, binary or octal) and back, rejecting or reporting every character outside ASCII.",
      "បម្លែងអត្ថបទទៅជាកូដ ASCII 7 ប៊ីត (ទសភាគ hex binary ឬ octal) និងត្រឡប់វិញ ដោយបដិសេធ ឬរាយការណ៍តួក្រៅ ASCII។",
    ],
    use: [
      "Use it for strict ASCII work and to learn the codes, with control characters shown by name such as <LF>. For text outside ASCII use UTF-8 Encoder / Decoder or Text to Decimal ASCII style tools.",
      "ប្រើសម្រាប់ការងារ ASCII តឹងរឹង និងរៀនកូដ ដោយបង្ហាញតួបញ្ជាតាមឈ្មោះដូច <LF>។ សម្រាប់អត្ថបទក្រៅ ASCII សូមប្រើ UTF-8 Encoder / Decoder។",
    ],
    options: [
      MODE_OPT,
      sel("format", ["decimal", "hex", "binary", "octal"], "decimal", ["Number base of the codes.", "គោលនៃកូដ។"]),
      sel("width", ["7", "8"], "8", ["Binary only: number of bits per code (7 or 8).", "សម្រាប់ binary តែប៉ុណ្ណោះ៖ ចំនួនប៊ីតក្នុងមួយកូដ (7 ឬ 8)។"]),
      separatorOpt(),
      upperOpt(),
      bool("controlNames", false, [
        "Write control characters as names such as <LF>, and accept those names when decoding.",
        "សរសេរតួបញ្ជាជាឈ្មោះដូច <LF> ហើយទទួលឈ្មោះទាំងនោះពេលឌីកូដ។",
      ]),
      sel("nonAscii", ["error", "skip", "replace"], "error", [
        "Encode only: what to do with characters above U+007F (error lists their positions).",
        "សម្រាប់ encode តែប៉ុណ្ណោះ៖ ត្រូវធ្វើអ្វីជាមួយតួលើស U+007F (error រាយទីតាំងរបស់វា)។",
      ]),
    ],
    samples: [
      { input: "Hi!\n", options: {} },
      { input: "48 69 <LF>", options: { mode: "decode", format: "hex", controlNames: true } },
    ],
    limits: [
      "Strictly 7-bit: codes above 127 are errors (use a Latin-1 or Windows-1252 converter for 8-bit text). Control-character names are only recognised inside angle brackets when the option is on.",
      "ជា 7 ប៊ីតយ៉ាងតឹងរឹង៖ កូដលើស 127 ជាកំហុស (ប្រើកម្មវិធីបម្លែង Latin-1 ឬ Windows-1252 សម្រាប់អត្ថបទ 8 ប៊ីត)។ ឈ្មោះតួបញ្ជាត្រូវបានស្គាល់តែក្នុងសញ្ញា < > ពេលបើកជម្រើស។",
    ],
  },
  (text, o) => {
    const fmt = o.choice("format", ["decimal", "hex", "binary", "octal"] as const, "decimal");
    const names = o.bool("controlNames", false);
    const upper = o.bool("uppercase", true);
    const width = Number(o.choice("width", ["7", "8"] as const, "8"));
    const sep = sepOf(o) === "" ? " " : sepOf(o);
    if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
      const how = o.choice("nonAscii", ["error", "skip", "replace"] as const, "error");
      const out: string[] = [];
      const bad: number[] = [];
      let i = 0;
      for (const ch of text) {
        i++;
        const cp = ch.codePointAt(0)!;
        if (cp > 127) {
          bad.push(i);
          if (how === "replace") out.push(asciiToken(0x3f, fmt, upper, width));
          continue;
        }
        out.push(names && (cp < 32 || cp === 127) ? `<${cp === 127 ? "DEL" : ABBR[cp]}>` : asciiToken(cp, fmt, upper, width));
      }
      if (bad.length && how === "error") {
        fail(
          "NOT_ASCII",
          [
            "{n} character(s) are not ASCII, first at position {pos} (all positions: {list}).",
            "{n} តួមិនមែន ASCII ទី១នៅទីតាំង {pos} (ទីតាំងទាំងអស់៖ {list})។",
          ],
          {
            n: bad.length,
            pos: bad[0],
            list: bad.slice(0, 10).join(", ") + (bad.length > 10 ? " ..." : ""),
          },
        );
      }
      return textOut(out.join(sep), "ascii.txt", {
        characters: out.length,
        skippedNonAscii: how === "skip" ? bad.length : 0,
        replacedNonAscii: how === "replace" ? bad.length : 0,
      });
    }
    const list = tokens(text);
    const chars: string[] = [];
    const high: number[] = [];
    list.forEach((t, idx) => {
      const nm = /^<([A-Za-z0-9]{2,3})>$/.exec(t);
      if (nm && names) {
        const code = NAME_TO_CODE.get(nm[1].toUpperCase());
        if (code === undefined) return badToken(t, "unknown control character name", idx);
        chars.push(String.fromCharCode(code));
        return;
      }
      const clean = t.replace(fmt === "hex" ? /^0x/i : fmt === "binary" ? /^0b/i : fmt === "octal" ? /^0o/i : /^$/, "");
      const re = { decimal: /^\d{1,3}$/, hex: /^[0-9a-f]{1,2}$/i, binary: /^[01]{1,8}$/, octal: /^[0-7]{1,3}$/ }[fmt];
      if (!re.test(clean)) return badToken(t, `not a valid ${fmt} byte`, idx);
      const code = parseInt(clean, asciiRadix[fmt]);
      if (code > 255) return badToken(t, "above 255", idx);
      if (code > 127) high.push(idx + 1);
      else chars.push(String.fromCharCode(code));
    });
    if (high.length) {
      fail(
        "NOT_ASCII",
        [
          "{n} code(s) are above 127 and not ASCII, first at item {pos} (all items: {list}).",
          "{n} កូដលើស 127 ហើយមិនមែន ASCII ទី១នៅធាតុ {pos} (ធាតុទាំងអស់៖ {list})។",
        ],
        {
          n: high.length,
          pos: high[0],
          list: high.slice(0, 10).join(", ") + (high.length > 10 ? " ..." : ""),
        },
      );
    }
    if (!chars.length) fail("EMPTY_INPUT", ERR.empty);
    return textOut(chars.join(""), "decoded.txt", { characters: chars.length });
  },
);

/* ---------- ASCII character table ---------- */

const EXT_CHARSETS = ["iso-8859-1", "windows-1252", "windows-1251", "iso-8859-15", "iso-8859-2", "koi8-r"] as const;

function tableRow(code: number, ext: string): Record<string, unknown> {
  const control = code < 32 || code === 127;
  const cp = code < 128 ? code : (decodeBytes(getCharset(ext), Uint8Array.of(code)).text.codePointAt(0) ?? 0xfffd);
  const nm = control ? (code === 127 ? "DELETE" : (C0_NAMES[code] ?? "")) : (charName(cp)?.name ?? "(no bundled name)");
  const cat = categoryOf(cp);
  return {
    dec: code,
    hex: hexCp(code, 2),
    oct: code.toString(8).padStart(3, "0"),
    bin: code.toString(2).padStart(8, "0"),
    char: control
      ? code === 127
        ? "\u2421"
        : String.fromCodePoint(0x2400 + code)
      : code === 32
        ? "\u2420"
        : cp === 0xfffd
          ? "\uFFFD"
          : String.fromCodePoint(cp),
    abbreviation: code < 32 ? ABBR[code] : code === 127 ? "DEL" : "",
    name: nm,
    description: control
      ? code === 127
        ? "Delete: erases the previous character on old terminals"
        : CONTROL_DESC[code]
      : (CATEGORIES[cat] ?? ""),
    type: code > 127 ? "extended" : control ? "control" : "printable",
  };
}

const asciiCharacterTable = textTool(
  {
    nameKh: "តារាងតួអក្សរ ASCII",
    desc: [
      "A full ASCII table (0-127) with decimal, hex, octal, binary, the character, its name and a description, plus an optional 128-255 extended view for a chosen charset.",
      "តារាង ASCII ពេញលេញ (0-127) ជាមួយទសភាគ hex octal binary តួអក្សរ ឈ្មោះ និងការពិពណ៌នា ព្រមទាំងទិដ្ឋភាពពង្រីក 128-255 សម្រាប់សំណុំតួអក្សរដែលបានជ្រើស។",
    ],
    use: [
      "Use it as a quick reference or to look up a code by typing a filter (65, 0x41, A, tab, escape). To convert text use ASCII Encoder / Decoder.",
      "ប្រើជាឯកសារយោងរហ័ស ឬរកកូដដោយវាយតម្រង (65, 0x41, A, tab, escape)។ ដើម្បីបម្លែងអត្ថបទសូមប្រើ ASCII Encoder / Decoder។",
    ],
    optional: true,
    options: [
      sel("view", ["standard", "printable", "control", "extended"], "standard", [
        "standard: 0-127; printable: 32-126; control: 0-31 and 127; extended: 0-255 using the charset below.",
        "standard៖ 0-127; printable៖ 32-126; control៖ 0-31 និង 127; extended៖ 0-255 ដោយប្រើសំណុំតួអក្សរខាងក្រោម។",
      ]),
      sel("extendedCharset", EXT_CHARSETS, "windows-1252", [
        "Charset that gives the characters 128-255 in the extended view (ASCII itself has none).",
        "សំណុំតួអក្សរដែលផ្តល់តួ 128-255 ក្នុងទិដ្ឋភាពពង្រីក (ASCII ខ្លួនឯងមិនមានទេ)។",
      ]),
    ],
    samples: [
      { input: "", options: {} },
      { input: "tab", options: { view: "extended", extendedCharset: "iso-8859-1" } },
    ],
    limits: [
      "ASCII only defines 0-127. The extended view shows what the chosen 8-bit charset does with 128-255, and the descriptions of those rows are the Unicode category. Names come from the compact bundled table.",
      "ASCII កំណត់តែ 0-127។ ទិដ្ឋភាពពង្រីកបង្ហាញអ្វីដែលសំណុំតួអក្សរ 8 ប៊ីតធ្វើជាមួយ 128-255 ហើយការពិពណ៌នាជាប្រភេទ Unicode។ ឈ្មោះមកពីតារាងតូចដែលភ្ជាប់មក។",
    ],
  },
  (text, o) => {
    const view = o.choice("view", ["standard", "printable", "control", "extended"] as const, "standard");
    const ext = o.choice("extendedCharset", EXT_CHARSETS, "windows-1252");
    const max = view === "extended" ? 255 : 127;
    const q = text.trim().toLowerCase();
    const rows: Record<string, unknown>[] = [];
    for (let code = 0; code <= max; code++) {
      const control = code < 32 || code === 127;
      if (view === "printable" && (control || code > 126)) continue;
      if (view === "control" && !control) continue;
      const r = tableRow(code, ext);
      if (q) {
        const hay = `${r.dec} 0x${r.hex} ${r.hex} ${r.oct} ${r.bin} ${r.char} ${r.abbreviation} ${r.name} ${r.description}`.toLowerCase();
        const numeric = /^\d+$/.test(q) && Number(q) === code;
        if (!hay.includes(q) && !numeric) continue;
      }
      rows.push(r);
    }
    return { view, charset: view === "extended" ? ext : "US-ASCII", rows: rows.length, characters: rows };
  },
);

export const unicodeUtfTools: Record<string, EncTool> = {
  "utf-8-encoder-decoder": utf8Tool,
  "utf-16-encoder-decoder": utf16Tool,
  "utf-16le-encoder-decoder": utf16leTool,
  "utf-16be-encoder-decoder": utf16beTool,
  "utf-32-encoder-decoder": utf32Tool,
  "ascii-encoder-decoder": asciiEncoderDecoder,
  "ascii-character-table": asciiCharacterTable,
};
