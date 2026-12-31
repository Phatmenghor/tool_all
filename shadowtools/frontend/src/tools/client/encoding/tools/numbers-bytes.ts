/* Byte array tools: Byte Array Converter, Byte Array to Text, Text to Byte Array, Byte Array to Hexadecimal, Hexadecimal to Byte Array. */
import { LIMITS, checkBytes, formatSize, toHex } from "../core/bytes";
import { decodeBase, encodeBase } from "../core/base-codecs";
import type { Opts } from "../../shared/opts";
import { ERR, fail, type Pair } from "../core/errors";
import { bool, num, sel, textOut, textTool, type EncOption, type EncTool } from "../core/spec";
import { charsetOpt, decodeBytes, encodeText, parseByteTokens, SEPARATORS, SEP_NAMES, type Charset } from "./numbers-shared";

const T = (en: string, kh: string): Pair => [en, kh];

export const ARRAY_INPUTS = ["auto", "json", "java", "c", "python", "hex", "decimal", "binary", "octal", "base64", "text"] as const;
export const ARRAY_OUTPUTS = ["json", "java", "c", "python", "hex", "decimal", "binary", "octal", "base64", "text"] as const;
type ArrayIn = (typeof ARRAY_INPUTS)[number];
type ArrayOut = (typeof ARRAY_OUTPUTS)[number];

/* ---------------------------------------------------------------- parsing */

const NUMBER_RE = /^[+-]?(?:0[xX][0-9a-fA-F]+|0[bB][01]+|0[oO][0-7]+|\d+)[uUlL]*$/;

function literalToByte(tok: string, n: number): number {
  if (/^'(.|\\.)'$/.test(tok)) {
    const c = tok.length === 3 ? tok.charCodeAt(1) : ({ n: 10, r: 13, t: 9, "0": 0, "\\": 92, "'": 39 } as Record<string, number>)[tok[2]];
    if (c === undefined || c > 255) fail("BAD_BYTE", ERR.badInput, { detail: `item ${n}: character ${tok} is not a byte` });
    return c;
  }
  const clean = tok.replace(/[uUlL]+$/, "");
  if (!NUMBER_RE.test(tok)) fail("BAD_BYTE", ERR.badInput, { detail: `item ${n}: "${tok.slice(0, 30)}" is not a byte value` });
  const neg = clean.startsWith("-");
  const body = clean.replace(/^[+-]/, "");
  const v = /^0[xXbBoO]/.test(body) ? Number(body.toLowerCase()) : Number(body);
  const value = neg ? -v : v;
  if (!Number.isInteger(value) || value < -128 || value > 255) {
    fail("BAD_BYTE", ["Item {n} ({v}) is outside the byte range -128 to 255.", "ធាតុទី {n} ({v}) នៅក្រៅជួរបៃ -128 ដល់ 255។"], {
      n,
      v: tok.slice(0, 30),
    });
  }
  return value & 255;
}

function parseItems(body: string): Uint8Array {
  const toks = body.split(/[\s,;]+/).filter(Boolean);
  const out = new Uint8Array(toks.length);
  checkBytes(toks.length);
  toks.forEach((t, i) => (out[i] = literalToByte(t.replace(/^\(\s*[a-z_ ]*\)/i, ""), i + 1)));
  return out;
}

const stripComments = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");

/** Python bytes literal: b'\x01abc' with the usual escapes. */
export function parsePythonBytes(text: string): Uint8Array {
  const m = /(?:^|[^A-Za-z0-9_])(?:bytes\(|bytearray\()?\s*[bB]((?:'''|"""|'|"))/.exec(text);
  if (!m) fail("BAD_PYTHON", ERR.badInput, { detail: "no b'...' bytes literal found" });
  const quote = m[1];
  let i = m.index + m[0].length;
  const out: number[] = [];
  let closed = false;
  while (i < text.length) {
    if (text.startsWith(quote, i)) {
      closed = true;
      break;
    }
    const c = text[i];
    if (c !== "\\") {
      const code = c.charCodeAt(0);
      if (code > 127)
        fail("BAD_PYTHON", ERR.badInput, { detail: `non-ASCII character ${JSON.stringify(c)} is not allowed in a bytes literal` });
      out.push(code);
      i++;
      continue;
    }
    const e = text[i + 1];
    i += 2;
    const simple: Record<string, number> = { "\\": 92, "'": 39, '"': 34, a: 7, b: 8, f: 12, n: 10, r: 13, t: 9, v: 11 };
    if (e === undefined) fail("BAD_PYTHON", ERR.badInput, { detail: "the literal ends with a lone backslash" });
    else if (e in simple) out.push(simple[e]);
    else if (e === "\n") continue;
    else if (e === "x") {
      const h = text.slice(i, i + 2);
      if (!/^[0-9a-fA-F]{2}$/.test(h)) fail("BAD_PYTHON", ERR.badInput, { detail: "\\x needs two hex digits" });
      out.push(parseInt(h, 16));
      i += 2;
    } else if (/[0-7]/.test(e)) {
      let o = e;
      while (o.length < 3 && /[0-7]/.test(text[i] ?? "")) o += text[i++];
      const v = parseInt(o, 8);
      if (v > 255) fail("BAD_PYTHON", ERR.badInput, { detail: `octal escape \\${o} is above 255` });
      out.push(v);
    } else fail("BAD_PYTHON", ERR.badInput, { detail: `unknown escape \\${e}` });
    checkBytes(out.length);
  }
  if (!closed) fail("BAD_PYTHON", ERR.badInput, { detail: "the bytes literal is not closed" });
  return Uint8Array.from(out);
}

function detect(text: string): Exclude<ArrayIn, "auto"> {
  const s = text.trim();
  if (/(?:^|[^A-Za-z0-9_])[bB]['"]/.test(s)) return "python";
  if (/\(\s*byte\s*\)|new\s+byte\s*\[|byte\s*\[\s*\]/.test(s)) return "java";
  if (/\[/.test(s) && /\]/.test(s)) return "json";
  if (/\{/.test(s) && /\}/.test(s)) return "c";
  return fail("CANNOT_DETECT", [
    "Cannot detect the byte array format. Choose the input format explicitly (json, java, c, python, hex, decimal, binary, octal, base64 or text).",
    "មិនអាចរកឃើញទម្រង់អារេបៃទេ។ សូមជ្រើសទម្រង់បញ្ចូលដោយខ្លួនឯង (json, java, c, python, hex, decimal, binary, octal, base64 ឬ text)។",
  ]);
}

/** Parses a byte array written in any supported notation. Negative values -128..-1 are read as signed bytes. */
export function parseByteArray(text: string, from: ArrayIn, charset: Charset = "utf8"): Uint8Array {
  if (text.trim() === "" && from !== "text") fail("EMPTY_INPUT", ERR.empty);
  const kind = from === "auto" ? detect(text) : from;
  switch (kind) {
    case "json": {
      const a = text.indexOf("[");
      const b = text.lastIndexOf("]");
      return parseItems(stripComments(a >= 0 && b > a ? text.slice(a + 1, b) : text));
    }
    case "java":
    case "c": {
      const t = stripComments(text);
      const a = t.indexOf("{");
      const b = t.lastIndexOf("}");
      return parseItems(a >= 0 && b > a ? t.slice(a + 1, b) : t);
    }
    case "python":
      return parsePythonBytes(text);
    case "decimal":
      return parseItems(text);
    case "hex":
    case "binary":
    case "octal":
      return parseByteTokens(text, kind);
    case "base64":
      return decodeBase("base64", text, { strict: false });
    default:
      return encodeText(text, charset);
  }
}

/* ---------------------------------------------------------------- formatting */

export interface ArrayFormat {
  signed?: boolean;
  perLine?: number;
  upper?: boolean;
  declaration?: boolean;
  separator?: string;
  javaStyle?: "decimal" | "cast";
  cStyle?: "hex" | "decimal";
  charset?: Charset;
  lossy?: boolean;
}

function lay(items: string[], perLine: number, open: string, close: string): string {
  if (!perLine || items.length <= perLine) return `${open}${items.join(", ")}${close}`;
  const lines: string[] = [];
  for (let i = 0; i < items.length; i += perLine) lines.push(`  ${items.slice(i, i + perLine).join(", ")}`);
  return `${open}\n${lines.join(",\n")}\n${close}`;
}

/** Python repr-style bytes literal (single quotes unless only the string contains a single quote). */
export function pythonBytes(b: Uint8Array): string {
  const hasSingle = b.includes(39);
  const quote = hasSingle && !b.includes(34) ? '"' : "'";
  let s = "";
  for (const v of b) {
    if (v === 92) s += "\\\\";
    else if (v === quote.charCodeAt(0)) s += `\\${quote}`;
    else if (v === 9) s += "\\t";
    else if (v === 10) s += "\\n";
    else if (v === 13) s += "\\r";
    else if (v >= 32 && v < 127) s += String.fromCharCode(v);
    else s += `\\x${v.toString(16).padStart(2, "0")}`;
  }
  return `b${quote}${s}${quote}`;
}

export function formatByteArray(bytes: Uint8Array, to: ArrayOut, o: ArrayFormat = {}): string {
  const up = (s: string): string => (o.upper ? s.toUpperCase() : s);
  const perLine = o.perLine ?? 0;
  const sep = o.separator ?? " ";
  const signed = (v: number): number => (v > 127 ? v - 256 : v);
  switch (to) {
    case "json": {
      const body = lay(
        Array.from(bytes, (v) => String(o.signed ? signed(v) : v)),
        perLine,
        "[",
        "]",
      );
      return o.declaration ? `const data = new Uint8Array(${body});` : body;
    }
    case "java": {
      const items = Array.from(bytes, (v) =>
        o.javaStyle === "cast" ? `(byte) 0x${up(v.toString(16).padStart(2, "0"))}` : String(signed(v)),
      );
      const body = lay(items, perLine, "{", "}");
      return o.declaration ? `byte[] data = new byte[] ${body};` : `new byte[] ${body}`;
    }
    case "c": {
      const items = Array.from(bytes, (v) => (o.cStyle === "decimal" ? String(v) : `0x${up(v.toString(16).padStart(2, "0"))}`));
      const body = lay(items, perLine, "{", "}");
      return o.declaration ? `const unsigned char data[] = ${body};\nconst size_t data_len = ${bytes.length};` : body;
    }
    case "python":
      return o.declaration ? `data = ${pythonBytes(bytes)}` : pythonBytes(bytes);
    case "hex":
      return toHex(bytes, sep === "" ? "" : sep, o.upper);
    case "decimal":
      return Array.from(bytes, (v) => String(o.signed ? signed(v) : v)).join(sep || " ");
    case "binary":
      return Array.from(bytes, (v) => v.toString(2).padStart(8, "0")).join(sep);
    case "octal":
      return Array.from(bytes, (v) => v.toString(8).padStart(3, "0")).join(sep);
    case "base64":
      return encodeBase("base64", bytes);
    default:
      return decodeBytes(bytes, o.charset ?? "utf8", o.lossy);
  }
}

/* ---------------------------------------------------------------- option sets */

const fromOpt = (def: ArrayIn, values: readonly ArrayIn[] = ARRAY_INPUTS): EncOption =>
  sel(
    "from",
    values,
    def,
    T(
      "Notation of the input bytes; auto detects JSON, Java, C and Python literals only.",
      "ទម្រង់នៃបៃបញ្ចូល auto រកឃើញតែ literal JSON, Java, C និង Python ប៉ុណ្ណោះ។",
    ),
  );
const signedOpt = bool(
  "signed",
  false,
  T("Write bytes as signed values -128..127 (Java style) instead of 0..255.", "សរសេរបៃជាតម្លៃមានសញ្ញា -128..127 (បែប Java) ជំនួសឱ្យ 0..255។"),
);
const perLineOpt = num(
  "perLine",
  0,
  0,
  256,
  T("Items per line in array output (0 = one line).", "ធាតុក្នុងមួយបន្ទាត់នៃលទ្ធផលអារេ (0 = មួយបន្ទាត់)។"),
);
const declOpt = bool(
  "declaration",
  false,
  T("Wrap the array in a variable declaration for the target language.", "ព័ទ្ធអារេក្នុងការប្រកាសអថេរសម្រាប់ភាសាគោលដៅ។"),
);
const javaOpt = sel(
  "javaStyle",
  ["decimal", "cast"],
  "decimal",
  T("Java output: signed decimals (72, -1) or casts ((byte) 0xFF).", "លទ្ធផល Java៖ ទសភាគមានសញ្ញា (72, -1) ឬ cast ((byte) 0xFF)។"),
);
const cOpt = sel(
  "cStyle",
  ["hex", "decimal"],
  "hex",
  T("C output: hexadecimal (0x48) or decimal (72) items.", "លទ្ធផល C៖ ធាតុ hexadecimal (0x48) ឬទសភាគ (72)។"),
);
const upperOpt = bool("uppercase", false, T("Use capital letters A-F in hex output.", "ប្រើអក្សរធំ A-F ក្នុងលទ្ធផល hex។"));

function formatFrom(o: Opts): ArrayFormat {
  return {
    signed: o.bool("signed", false),
    perLine: o.int("perLine", 0, 0, 256),
    upper: o.bool("uppercase", false),
    declaration: o.bool("declaration", false),
    separator: SEPARATORS[o.choice("separator", SEP_NAMES, "space")],
    javaStyle: o.choice("javaStyle", ["decimal", "cast"] as const, "decimal"),
    cStyle: o.choice("cStyle", ["hex", "decimal"] as const, "hex"),
    charset: o.choice("charset", ["utf8", "ascii", "latin1", "utf16le", "utf16be"] as const, "utf8") as Charset,
    lossy: o.bool("lossy", false),
  };
}

const LIMIT_BYTES = T(
  `Up to ${formatSize(LIMITS.inputBytes)} of bytes. Items outside -128..255 are an error; negative items are read as signed bytes.`,
  `រហូតដល់ ${formatSize(LIMITS.inputBytes)} នៃបៃ។ ធាតុក្រៅ -128..255 ជាកំហុស ធាតុអវិជ្ជមានត្រូវអានជាបៃមានសញ្ញា។`,
);

/* ---------------------------------------------------------------- tools */

const byteArrayConverter: EncTool = textTool(
  {
    nameKh: "កម្មវិធីបម្លែងអារេបៃ",
    desc: T(
      "Converts a byte array between JSON/JavaScript, Java (signed bytes), C, Python bytes literals, hex, decimal, binary, octal, Base64 and text in one step.",
      "បម្លែងអារេបៃរវាង JSON/JavaScript, Java (បៃមានសញ្ញា) C, Python bytes literal, hex, ទសភាគ, គោលពីរ, octal, Base64 និងអត្ថបទ ក្នុងជំហានតែមួយ។",
    ),
    use: T(
      "Use it to move bytes between languages or notations, for example a Java byte[] into a C array. For a focused text or hex job use the dedicated byte array tools.",
      "ប្រើដើម្បីផ្លាស់ប្តូរបៃរវាងភាសា ឬទម្រង់ ឧទាហរណ៍ Java byte[] ទៅអារេ C។ សម្រាប់ការងារអត្ថបទ ឬ hex ជាក់លាក់ ប្រើឧបករណ៍អារេបៃឯកទេស។",
    ),
    limits: LIMIT_BYTES,
    samples: [
      { input: "[72, 101, 108, 108, 111, -1]" },
      { input: "{(byte)0x48, (byte)0xFF, (byte)0x00}", options: { from: "java", to: "c", cStyle: "decimal", declaration: true } },
    ],
    options: [
      fromOpt("auto"),
      sel("to", ARRAY_OUTPUTS, "hex", T("Notation of the result.", "ទម្រង់នៃលទ្ធផល។")),
      charsetOpt(),
      signedOpt,
      perLineOpt,
      declOpt,
      javaOpt,
      cOpt,
      upperOpt,
      sepOptNoNone(),
      bool("lossy", false, T("Text output: replace invalid sequences instead of failing.", "លទ្ធផលអត្ថបទ៖ ជំនួសលំដាប់មិនត្រឹមត្រូវជំនួសឱ្យការបរាជ័យ។")),
    ],
  },
  (text, o) => {
    const fmt = formatFrom(o);
    const bytes = parseByteArray(text, o.choice("from", ARRAY_INPUTS, "auto"), fmt.charset);
    const to = o.choice("to", ARRAY_OUTPUTS, "hex");
    const out = formatByteArray(bytes, to, fmt);
    return textOut(out, `bytes.${to}.txt`, { bytes: bytes.length, to });
  },
);

function sepOptNoNone(): EncOption {
  return sel(
    "separator",
    SEP_NAMES,
    "space",
    T("Separator for hex, decimal, binary and octal output.", "សញ្ញាបំបែកសម្រាប់លទ្ធផល hex ទសភាគ គោលពីរ និង octal។"),
  );
}

const byteArrayToText: EncTool = textTool(
  {
    nameKh: "អារេបៃទៅអត្ថបទ",
    desc: T(
      "Decodes a byte array (JSON, Java, C, Python, hex, decimal ...) into readable text using UTF-8, ASCII, Latin-1 or UTF-16, optionally removing a BOM.",
      "ឌីកូដអារេបៃ (JSON, Java, C, Python, hex, ទសភាគ ...) ទៅជាអត្ថបទអាចអានបានដោយប្រើ UTF-8, ASCII, Latin-1 ឬ UTF-16 ហើយអាចដក BOM ចេញ។",
    ),
    use: T(
      "Use it when you have the bytes of a string, for example from a Java debugger or a Python bytes repr, and want the text back. To only change the notation of the bytes use Byte Array Converter.",
      "ប្រើនៅពេលអ្នកមានបៃនៃអក្សរ ឧទាហរណ៍ពី Java debugger ឬ Python bytes repr ហើយចង់បានអត្ថបទវិញ។ ដើម្បីប្តូរតែទម្រង់នៃបៃ ប្រើ Byte Array Converter។",
    ),
    limits: T(
      "Invalid sequences are an error unless lossy decoding is on. Up to 8 MiB of bytes.",
      "លំដាប់មិនត្រឹមត្រូវជាកំហុស លើកលែងតែបើកការឌីកូដបែបបាត់បង់។ រហូតដល់ 8 MiB នៃបៃ។",
    ),
    samples: [
      { input: "[72, 101, 108, 108, 111, 32, -30, -100, -109]" },
      { input: "b'Caf\\xe9'", options: { charset: "latin1", from: "python" } },
    ],
    options: [
      fromOpt(
        "auto",
        ARRAY_INPUTS.filter((f) => f !== "text"),
      ),
      charsetOpt(),
      bool("lossy", false, T("Replace invalid sequences with U+FFFD instead of failing.", "ជំនួសលំដាប់មិនត្រឹមត្រូវដោយ U+FFFD ជំនួសឱ្យការបរាជ័យ។")),
      bool(
        "stripBom",
        true,
        T(
          "Remove a leading byte order mark (UTF-8 EF BB BF or UTF-16 FEFF) from the result.",
          "ដក byte order mark នៅខាងមុខ (UTF-8 EF BB BF ឬ UTF-16 FEFF) ចេញពីលទ្ធផល។",
        ),
      ),
    ],
  },
  (text, o) => {
    const charset = o.choice("charset", ["utf8", "ascii", "latin1", "utf16le", "utf16be"] as const, "utf8") as Charset;
    const bytes = parseByteArray(text, o.choice("from", ARRAY_INPUTS, "auto"));
    let decoded = decodeBytes(bytes, charset, o.bool("lossy", false));
    const hadBom = decoded.charCodeAt(0) === 0xfeff;
    if (hadBom && o.bool("stripBom", true)) decoded = decoded.slice(1);
    return textOut(decoded, "text.txt", {
      bytes: bytes.length,
      chars: decoded.length,
      charset,
      bomRemoved: hadBom && o.bool("stripBom", true),
    });
  },
);

const textToByteArray: EncTool = textTool(
  {
    nameKh: "អត្ថបទទៅអារេបៃ",
    desc: T(
      "Encodes text into a byte array literal for JSON/JavaScript, Java, C, Python or a plain decimal or hex list, with the character set, line endings and signed bytes you choose.",
      "អ៊ិនកូដអត្ថបទទៅជា literal អារេបៃសម្រាប់ JSON/JavaScript, Java, C, Python ឬបញ្ជីទសភាគ ឬ hex ធម្មតា ជាមួយសំណុំតួអក្សរ ចុងបន្ទាត់ និងបៃមានសញ្ញាតាមការជ្រើស។",
    ),
    use: T(
      "Use it to embed a string as bytes in source code (a Java byte[] or C array). To convert an existing byte list between notations use Byte Array Converter.",
      "ប្រើដើម្បីបង្កប់អក្សរជាបៃក្នុងកូដប្រភព (Java byte[] ឬអារេ C)។ ដើម្បីបម្លែងបញ្ជីបៃដែលមានរួចរវាងទម្រង់ ប្រើ Byte Array Converter។",
    ),
    limits: T(
      "ascii and latin1 refuse characters they cannot represent; lone surrogates are an error. Up to 2,000,000 characters.",
      "ascii និង latin1 បដិសេធតួអក្សរដែលពួកវាមិនអាចតំណាងបាន ហើយ surrogate ឯកោជាកំហុស។ រហូតដល់ 2,000,000 តួអក្សរ។",
    ),
    samples: [
      { input: "Hello, World" },
      { input: "Héllo\nKH", options: { to: "java", javaStyle: "cast", lineEndings: "crlf", declaration: true, perLine: 4 } },
    ],
    options: [
      sel("to", ["json", "java", "c", "python", "decimal", "hex"], "json", T("Array notation to write.", "ទម្រង់អារេដែលត្រូវសរសេរ។")),
      charsetOpt(),
      sel("lineEndings", ["keep", "lf", "crlf"], "keep", T("Normalise line endings before encoding.", "កែសម្រួលចុងបន្ទាត់មុនពេលអ៊ិនកូដ។")),
      signedOpt,
      perLineOpt,
      declOpt,
      javaOpt,
      cOpt,
      upperOpt,
      sepOptNoNone(),
    ],
  },
  (text, o) => {
    const fmt = formatFrom(o);
    const eol = o.choice("lineEndings", ["keep", "lf", "crlf"] as const, "keep");
    const src = eol === "keep" ? text : text.replace(/\r\n|\r|\n/g, eol === "lf" ? "\n" : "\r\n");
    const bytes = encodeText(src, fmt.charset!);
    const to = o.choice("to", ["json", "java", "c", "python", "decimal", "hex"] as const, "json");
    return textOut(formatByteArray(bytes, to, fmt), `text.${to}.txt`, { chars: src.length, bytes: bytes.length, charset: fmt.charset });
  },
);

const HEX_STYLES = ["plain", "space", "colon", "comma0x", "backslashx", "percent"] as const;

const byteArrayToHex: EncTool = textTool(
  {
    nameKh: "អារេបៃទៅគោលដប់ប្រាំមួយ",
    desc: T(
      "Writes a byte array (JSON, Java, C, Python, decimal ...) as hexadecimal in plain, spaced, colon, 0x-comma, \\x or percent style with byte grouping and line wrapping.",
      "សរសេរអារេបៃ (JSON, Java, C, Python, ទសភាគ ...) ជា hexadecimal ក្នុងស្ទីល plain, spaced, colon, 0x-comma, \\x ឬ percent ជាមួយការដាក់បៃជាក្រុម និងការបំបែកបន្ទាត់។",
    ),
    use: T(
      "Use it when the result must be a clean hex string for a hash, MAC address, key or log. For a multi-language array literal use Byte Array Converter.",
      "ប្រើនៅពេលលទ្ធផលត្រូវជាខ្សែ hex ស្អាតសម្រាប់ hash MAC address key ឬ log។ សម្រាប់ literal អារេច្រើនភាសា ប្រើ Byte Array Converter។",
    ),
    limits: LIMIT_BYTES,
    samples: [
      { input: "[222, 173, 190, 239]" },
      {
        input: "{(byte)0x00, (byte)0x1A, (byte)0x2B, (byte)0x3C, (byte)0x4D, (byte)0x5E}",
        options: { from: "java", style: "colon", uppercase: true },
      },
    ],
    options: [
      fromOpt(
        "auto",
        ARRAY_INPUTS.filter((f) => f !== "text" && f !== "hex"),
      ),
      sel(
        "style",
        HEX_STYLES,
        "space",
        T(
          "plain: 48656c; space: 48 65 6c; colon: 48:65:6c; comma0x: 0x48, 0x65; backslashx: \\x48\\x65; percent: %48%65.",
          "plain៖ 48656c space៖ 48 65 6c colon៖ 48:65:6c comma0x៖ 0x48, 0x65 backslashx៖ \\x48\\x65 percent៖ %48%65។",
        ),
      ),
      upperOpt,
      num(
        "group",
        1,
        1,
        64,
        T("Bytes per group (only for plain, space and colon styles).", "បៃក្នុងមួយក្រុម (សម្រាប់ស្ទីល plain, space និង colon ប៉ុណ្ណោះ)។"),
      ),
      num("perLine", 0, 0, 256, T("Bytes per output line (0 = one line).", "បៃក្នុងមួយបន្ទាត់លទ្ធផល (0 = មួយបន្ទាត់)។")),
    ],
  },
  (text, o) => {
    const bytes = parseByteArray(text, o.choice("from", ARRAY_INPUTS, "auto"));
    const out = hexStyle(
      bytes,
      o.choice("style", HEX_STYLES, "space"),
      o.bool("uppercase", false),
      o.int("group", 1, 1, 64),
      o.int("perLine", 0, 0, 256),
    );
    return textOut(out, "bytes.hex.txt", { bytes: bytes.length, hexChars: bytes.length * 2 });
  },
);

/** Hex text in one of the common styles, optionally wrapped per line. */
export function hexStyle(bytes: Uint8Array, style: (typeof HEX_STYLES)[number], upper: boolean, group: number, perLine: number): string {
  const h = Array.from(bytes, (v) => {
    const s = v.toString(16).padStart(2, "0");
    return upper ? s.toUpperCase() : s;
  });
  const prefix = style === "comma0x" ? "0x" : style === "backslashx" ? "\\x" : style === "percent" ? "%" : "";
  const joiner = style === "colon" ? ":" : style === "space" ? " " : style === "comma0x" ? ", " : "";
  const g = ["plain", "space", "colon"].includes(style) ? group : 1;
  const unit = (items: string[]): string[] => {
    const parts: string[] = [];
    for (let i = 0; i < items.length; i += g) parts.push(prefix + items.slice(i, i + g).join(""));
    return parts;
  };
  if (!perLine) return unit(h).join(joiner);
  const lines: string[] = [];
  for (let i = 0; i < h.length; i += perLine) lines.push(unit(h.slice(i, i + perLine)).join(joiner));
  return lines.join(style === "comma0x" ? ",\n" : "\n");
}

const hexToByteArray: EncTool = textTool(
  {
    nameKh: "គោលដប់ប្រាំមួយទៅអារេបៃ",
    desc: T(
      "Reads a hexadecimal string in any common style (48656c, 48 65 6c, 0x48,0x65, \\x48\\x65, 48:65) and writes the bytes as a JSON, Java, C or Python array or a decimal list.",
      "អានខ្សែ hexadecimal ក្នុងស្ទីលទូទៅណាមួយ (48656c, 48 65 6c, 0x48,0x65, \\x48\\x65, 48:65) ហើយសរសេរបៃជាអារេ JSON, Java, C ឬ Python ឬបញ្ជីទសភាគ។",
    ),
    use: T(
      "Use it to turn a hex key, hash or payload into a source-code array, optionally checking its byte length. For a notation-to-notation conversion of arrays use Byte Array Converter.",
      "ប្រើដើម្បីប្តូរ key hash ឬ payload hex ទៅជាអារេកូដប្រភព ហើយអាចពិនិត្យប្រវែងបៃ។ សម្រាប់ការបម្លែងអារេពីទម្រង់មួយទៅមួយទៀត ប្រើ Byte Array Converter។",
    ),
    limits: T(
      "Strict: every byte needs two hex digits and any non-hex character is an error. Up to 8 MiB of bytes.",
      "តឹងរ៉ឹង៖ បៃនីមួយៗត្រូវការខ្ទង់ hex ពីរ ហើយតួអក្សរមិនមែន hex ជាកំហុស។ រហូតដល់ 8 MiB នៃបៃ។",
    ),
    samples: [
      { input: "de ad be ef" },
      { input: "0x00,0xFF,0x7F,0x80", options: { to: "java", signed: true, declaration: true, expectedBytes: 4 } },
    ],
    options: [
      sel("to", ["json", "java", "c", "python", "decimal"], "json", T("Array notation to write.", "ទម្រង់អារេដែលត្រូវសរសេរ។")),
      num(
        "expectedBytes",
        0,
        0,
        LIMITS.inputBytes,
        T("Fail unless the input has exactly this many bytes (0 = do not check).", "បរាជ័យលើកលែងតែទិន្នន័យមានបៃចំនួននេះពិតប្រាកដ (0 = មិនពិនិត្យ)។"),
      ),
      signedOpt,
      perLineOpt,
      declOpt,
      javaOpt,
      cOpt,
      sepOptNoNone(),
    ],
  },
  (text, o) => {
    const bytes = parseByteTokens(text, "hex");
    const want = o.int("expectedBytes", 0, 0, LIMITS.inputBytes);
    if (want && bytes.length !== want) {
      fail("LENGTH_MISMATCH", ["Expected {want} bytes but the hex has {got}.", "រំពឹង {want} បៃ ប៉ុន្តែ hex មាន {got}។"], {
        want,
        got: bytes.length,
      });
    }
    const to = o.choice("to", ["json", "java", "c", "python", "decimal"] as const, "json");
    return textOut(formatByteArray(bytes, to, formatFrom(o)), `hex.${to}.txt`, { bytes: bytes.length, to });
  },
);

export const BYTE_TOOLS: Record<string, EncTool> = {
  "byte-array-converter": byteArrayConverter,
  "byte-array-to-text": byteArrayToText,
  "text-to-byte-array": textToByteArray,
  "byte-array-to-hexadecimal": byteArrayToHex,
  "hexadecimal-to-byte-array": hexToByteArray,
};
