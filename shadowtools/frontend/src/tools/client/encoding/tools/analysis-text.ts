/* Frequency, length, entropy and printable / control character tools. */
import { shannonEntropy, utf8 } from "../core/bytes";
import { fail, pick, type Pair } from "../core/errors";
import { bool, num, sel, textTool, textOut, type EncTool } from "../core/spec";
import { CHARSETS, charBytes } from "./analysis-charsets";
import { inputFormatOpt, magicOf, previewBytes, readBytes, round } from "./analysis-lib";

const D = (en: string, kh: string): Pair => [en, kh];
const hexCp = (c: number): string => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`;
const jsonOut = { outputLanguage: "json" as const };

const C0 = "NUL SOH STX ETX EOT ENQ ACK BEL BS HT LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US".split(" ");
const C1 =
  "PAD HOP BPH NBH IND NEL SSA ESA HTS HTJ VTS PLD PLU RI SS2 SS3 DCS PU1 PU2 STS CCH MW SPA EPA SOS SGCI SCI CSI ST OSC PM APC".split(" ");
const FORMAT_NAMES: Record<number, string> = {
  0xad: "SOFT HYPHEN",
  0x61c: "ARABIC LETTER MARK",
  0x180e: "MONGOLIAN VOWEL SEPARATOR",
  0x200b: "ZERO WIDTH SPACE",
  0x200c: "ZERO WIDTH NON-JOINER",
  0x200d: "ZERO WIDTH JOINER",
  0x200e: "LEFT-TO-RIGHT MARK",
  0x200f: "RIGHT-TO-LEFT MARK",
  0x2028: "LINE SEPARATOR",
  0x2029: "PARAGRAPH SEPARATOR",
  0x202a: "LEFT-TO-RIGHT EMBEDDING",
  0x202b: "RIGHT-TO-LEFT EMBEDDING",
  0x202c: "POP DIRECTIONAL FORMATTING",
  0x202d: "LEFT-TO-RIGHT OVERRIDE",
  0x202e: "RIGHT-TO-LEFT OVERRIDE",
  0x2060: "WORD JOINER",
  0x2066: "LEFT-TO-RIGHT ISOLATE",
  0x2067: "RIGHT-TO-LEFT ISOLATE",
  0x2068: "FIRST STRONG ISOLATE",
  0x2069: "POP DIRECTIONAL ISOLATE",
  0xfeff: "ZERO WIDTH NO-BREAK SPACE (BOM)",
};

export type CharClass =
  | "control-c0"
  | "delete"
  | "control-c1"
  | "format"
  | "separator"
  | "private-use"
  | "unassigned"
  | "surrogate"
  | "noncharacter"
  | "whitespace"
  | "printable-ascii"
  | "printable";

/** Classifies a code point. Whitespace controls (tab, LF, CR) are reported as whitespace-class `control-c0` only by the control tools. */
export function classify(cp: number): CharClass {
  if (cp >= 0xd800 && cp <= 0xdfff) return "surrogate";
  if (cp < 32) return "control-c0";
  if (cp === 127) return "delete";
  if (cp < 0xa0 && cp >= 0x80) return "control-c1";
  if (cp < 127) return cp === 32 ? "whitespace" : "printable-ascii";
  if ((cp >= 0xfdd0 && cp <= 0xfdef) || (cp & 0xfffe) === 0xfffe) return "noncharacter";
  const ch = String.fromCodePoint(cp);
  if (cp === 0x2028 || cp === 0x2029) return "separator";
  if (/\p{Cf}/u.test(ch)) return "format";
  if (/\p{Co}/u.test(ch)) return "private-use";
  if (/\p{Cn}/u.test(ch)) return "unassigned";
  if (/\p{Z}/u.test(ch)) return "whitespace";
  return "printable";
}

export function charName(cp: number): string {
  if (cp < 32) return C0[cp];
  if (cp === 127) return "DEL";
  if (cp >= 0x80 && cp < 0xa0) return C1[cp - 0x80];
  return FORMAT_NAMES[cp] ?? hexCp(cp);
}

const isWsControl = (cp: number): boolean => cp === 9 || cp === 10 || cp === 13;

interface Located {
  index: number;
  line: number;
  column: number;
  cp: number;
}

/** Walks the text once and gives code point, line and column (1-based, column in code points). */
function* walk(text: string): Generator<Located> {
  let line = 1;
  let col = 0;
  let index = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    col++;
    yield { index: index++, line, column: col, cp };
    if (cp === 10) {
      line++;
      col = 0;
    }
  }
}

const show = (cp: number): string => (cp < 32 ? String.fromCharCode(0x2400 + cp) : cp === 127 ? "\u2421" : String.fromCodePoint(cp));
const display = (cp: number): string => {
  const c = classify(cp);
  return c === "printable" || c === "printable-ascii"
    ? String.fromCodePoint(cp)
    : cp === 32
      ? "\u2420"
      : c === "surrogate"
        ? "\ufffd"
        : cp < 32 || cp === 127
          ? show(cp)
          : `\u27e8${hexCp(cp)}\u27e9`;
};

const maxFindingsOpt = {
  ...num("maxFindings", 100, 1, 2000),
  desc: D("Maximum number of findings listed (counts are always complete).", "ចំនួនលទ្ធផលអតិបរមាដែលបង្ហាញ (ចំនួនសរុបតែងពេញលេញ)។"),
};

/** Removes or visualises characters selected by `pick`. Shared by both remover tools. */
function strip(
  text: string,
  selectFn: (cp: number, prev: number | null, next: number | null) => boolean,
  mode: string,
): { out: string; removed: number } {
  const cps = Array.from(text, (c) => c.codePointAt(0)!);
  const out: string[] = [];
  let removed = 0;
  cps.forEach((cp, i) => {
    if (!selectFn(cp, i > 0 ? cps[i - 1] : null, i + 1 < cps.length ? cps[i + 1] : null)) return void out.push(String.fromCodePoint(cp));
    removed++;
    if (mode === "visualize")
      out.push(
        cp < 32 || cp === 127
          ? show(cp)
          : `\u27e8${hexCp(cp)} ${charName(cp) === hexCp(cp) ? "" : charName(cp)}\u27e9`.replace(" \u27e9", "\u27e9"),
      );
    else if (mode === "space") out.push(" ");
  });
  return { out: out.join(""), removed };
}

const modeOpt = {
  ...sel("mode", ["remove", "visualize", "space"], "remove"),
  desc: D(
    "remove deletes them, visualize shows symbols like \u240a or \u27e8U+200B\u27e9, space replaces each with a space.",
    "remove លុបពួកវា visualize បង្ហាញនិមិត្តសញ្ញាដូច \u240a ឬ \u27e8U+200B\u27e9 ហើយ space ជំនួសនីមួយៗដោយចន្លោះ។",
  ),
};

function chiSquare(counts: number[], n: number): number {
  const exp = n / 256;
  return counts.reduce((a, c) => a + (c - exp) ** 2 / exp, 0);
}

export const textTools: Record<string, EncTool> = {
  "character-frequency-analyzer": textTool(
    {
      nameKh: "ឧបករណ៍វិភាគប្រេកង់តួអក្សរ",
      desc: D(
        "Counts how often each Unicode code point (or grapheme cluster) occurs, with percentages, case folding and a top-N list.",
        "រាប់ថាតើ code point របស់ Unicode នីមួយៗ (ឬក្រុម grapheme) កើតឡើងប៉ុន្មានដង ជាមួយភាគរយ ការបត់តូច/ធំ និងបញ្ជី top-N។",
      ),
      use: D(
        "Use it for text statistics (cipher analysis, language checks). For raw bytes use the Byte Frequency Analyzer.",
        "ប្រើសម្រាប់ស្ថិតិអត្ថបទ (វិភាគអក្សរសម្ងាត់ ពិនិត្យភាសា)។ សម្រាប់បៃឆៅ សូមប្រើអ្នកវិភាគប្រេកង់បៃ។",
      ),
      options: [
        { ...bool("caseFold", false), desc: D("Count upper and lower case as one.", "រាប់អក្សរធំ និងតូចជាមួយ។") },
        {
          ...bool("byGrapheme", false),
          desc: D(
            "Count user-perceived characters (emoji sequences, Khmer clusters) instead of code points.",
            "រាប់តួអក្សរដែលអ្នកប្រើឃើញ (លំដាប់ emoji ក្រុមខ្មែរ) ជំនួស code point។",
          ),
        },
        { ...bool("includeWhitespace", true), desc: D("Count spaces and line breaks too.", "រាប់ចន្លោះ និងការចុះបន្ទាត់ផងដែរ។") },
        { ...num("topN", 20, 1, 500), desc: D("How many of the most frequent characters to list.", "ចំនួនតួអក្សរញឹកញាប់បំផុតដែលត្រូវរាយ។") },
      ],
      samples: [
        { input: "Hello, World!" },
        { input: "Aabb \u1781\u17d2\u1798\u17c2\u179a", options: { caseFold: true, byGrapheme: true, topN: 5, includeWhitespace: false } },
      ],
      limits: D(
        "Grapheme mode needs Intl.Segmenter (all current browsers). Case folding uses the simple lower-case mapping.",
        "របៀប grapheme ត្រូវការ Intl.Segmenter (កម្មវិធីរុករកបច្ចុប្បន្នទាំងអស់)។ ការបត់អក្សរប្រើការបម្លែងអក្សរតូចធម្មតា។",
      ),
      ui: jsonOut,
    },
    (text, o) => {
      let units: string[];
      if (o.bool("byGrapheme", false) && typeof Intl !== "undefined" && "Segmenter" in Intl)
        units = Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (s) => s.segment);
      else units = Array.from(text);
      if (!o.bool("includeWhitespace", true)) units = units.filter((u) => !/^\s+$/u.test(u));
      if (o.bool("caseFold", false)) units = units.map((u) => u.toLowerCase());
      const counts = new Map<string, number>();
      for (const u of units) counts.set(u, (counts.get(u) ?? 0) + 1);
      const total = units.length;
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, o.int("topN", 20, 1, 500));
      return {
        totalUnits: total,
        distinctUnits: counts.size,
        entropyBitsPerUnit: round(shannonEntropy(units)),
        top: top.map(([u, c], i) => ({
          rank: i + 1,
          character: Array.from(u).length === 1 ? display(u.codePointAt(0)!) : u,
          codePoints: Array.from(u, (ch) => hexCp(ch.codePointAt(0)!)).join(" "),
          count: c,
          percent: round((c / Math.max(1, total)) * 100, 2),
        })),
      };
    },
  ),

  "byte-frequency-analyzer": textTool(
    {
      nameKh: "ឧបករណ៍វិភាគប្រេកង់បៃ",
      desc: D(
        "Builds the 256-bin byte histogram of text, hex or Base64 data, lists the top bytes and tests the distribution against uniform with chi-square.",
        "បង្កើត histogram បៃ 256 ប្រភេទនៃអត្ថបទ hex ឬ Base64 រាយបៃកំពូល និងសាកល្បងការចែកចាយធៀបនឹង uniform ដោយ chi-square។",
      ),
      use: D(
        "Use it to see what a binary blob looks like (text, compressed, encrypted). For a single entropy figure with windows use the Binary Entropy Calculator.",
        "ប្រើដើម្បីមើលថា blob binary មើលទៅដូចអ្វី (អត្ថបទ បង្ហាប់ អ៊ិនគ្រីប)។ សម្រាប់តម្លៃអ៊ិនត្រូពីតែមួយជាមួយបង្អួច សូមប្រើឧបករណ៍គណនាអ៊ិនត្រូពី binary។",
      ),
      options: [
        inputFormatOpt("text"),
        { ...num("topN", 10, 1, 256), desc: D("How many of the most frequent byte values to list.", "ចំនួនតម្លៃបៃញឹកញាប់បំផុតដែលត្រូវរាយ។") },
        { ...bool("includeHistogram", false), desc: D("Include all 256 counts as an array.", "បញ្ចូលចំនួនទាំង 256 ជាអារេ។") },
      ],
      samples: [
        { input: "Hello, World!" },
        { input: "00 00 00 ff ff 41 42", options: { inputFormat: "hex", topN: 3, includeHistogram: true } },
      ],
      limits: D(
        "Chi-square is only meaningful with about 1280 bytes or more (5 per bin); smaller samples are flagged.",
        "Chi-square មានន័យតែពេលមានប្រហែល 1280 បៃឡើងទៅ (5 ក្នុងមួយ bin) គំរូតូចជាងត្រូវបានចំណាំ។",
      ),
      ui: jsonOut,
    },
    (text, o) => {
      const b = readBytes(text, o.choice("inputFormat", ["text", "hex", "base64", "binary", "decimal"], "text"));
      if (!b.length) fail("EMPTY_INPUT", D("The input has no bytes.", "ទិន្នន័យគ្មានបៃទេ។"));
      const counts = new Array<number>(256).fill(0);
      for (const x of b) counts[x]++;
      const chi = chiSquare(counts, b.length);
      const z = (chi - 255) / Math.sqrt(2 * 255);
      const top = counts
        .map((c, v) => ({ v, c }))
        .filter((e) => e.c)
        .sort((a, c) => c.c - a.c || a.v - c.v)
        .slice(0, o.int("topN", 10, 1, 256));
      return {
        totalBytes: b.length,
        distinctBytes: counts.filter(Boolean).length,
        entropyBitsPerByte: round(shannonEntropy(b)),
        chiSquare: round(chi, 2),
        degreesOfFreedom: 255,
        zScoreVsUniform: round(z, 2),
        looksUniform: b.length >= 1280 ? Math.abs(z) < 3 : null,
        note: pick(
          b.length >= 1280
            ? D("A random byte stream gives chi-square near 255 (z near 0).", "ស្ទ្រីមបៃចៃដន្យផ្ដល់ chi-square ជិត 255 (z ជិត 0)។")
            : D("Too few bytes for a reliable chi-square test.", "បៃតិចពេកសម្រាប់តេស្ត chi-square ដែលទុកចិត្តបាន។"),
        ),
        topBytes: top.map((e, i) => ({
          rank: i + 1,
          byte: `0x${e.v.toString(16).padStart(2, "0")}`,
          decimal: e.v,
          character: e.v > 32 && e.v < 127 ? String.fromCharCode(e.v) : null,
          count: e.c,
          percent: round((e.c / b.length) * 100, 2),
        })),
        ...(o.bool("includeHistogram", false) ? { histogram: counts } : {}),
      };
    },
  ),

  "byte-length-calculator": textTool(
    {
      nameKh: "ឧបករណ៍គណនាប្រវែងបៃ",
      desc: D(
        "Counts the bytes of a text in UTF-8, UTF-16, UTF-32, ASCII, Latin-1, Windows-1252 and East Asian charsets, and flags characters a charset cannot encode.",
        "រាប់បៃនៃអត្ថបទក្នុង UTF-8, UTF-16, UTF-32, ASCII, Latin-1, Windows-1252 និង charset អាស៊ីបូព៌ា ហើយចំណាំតួអក្សរដែល charset មិនអាចអ៊ិនកូដ។",
      ),
      use: D(
        "Use it to check limits in bytes (database columns, headers, SMS). For which charsets can hold a text at all, the Encoding Compatibility Checker lists the bad characters.",
        "ប្រើដើម្បីពិនិត្យដែនកំណត់ជាបៃ (ជួរមូលដ្ឋានទិន្នន័យ header SMS)។ សម្រាប់ដឹងថា charset ណាអាចផ្ទុកអត្ថបទបាន ឧបករណ៍ពិនិត្យភាពឆបគ្នារាយតួអក្សរមិនត្រូវ។",
      ),
      options: [
        {
          ...bool("perCharacter", false),
          desc: D("List the byte count of every character (first 200).", "រាយចំនួនបៃនៃតួអក្សរនីមួយៗ (200 ដំបូង)។"),
        },
        {
          ...bool("utf16Bom", false),
          desc: D(
            "Count the 2-byte BOM in the UTF-16 and 4-byte BOM in the UTF-32 totals.",
            "រាប់ BOM 2 បៃក្នុង UTF-16 និង BOM 4 បៃក្នុង UTF-32។",
          ),
        },
      ],
      samples: [
        { input: "Hello \u00e9 \u1781\u17d2\u1798\u17c2\u179a \ud83d\ude00" },
        { input: "A\u00e9\u3042", options: { perCharacter: true, utf16Bom: true } },
      ],
      limits: D(
        "Legacy sizes come from the browser's own TextDecoder tables (reverse lookup), so they match what the browser decodes. EUC-JP three-byte JIS X 0212 and GB18030 four-byte forms are reported as unknown bytes where not in the two-byte table.",
        "ទំហំ legacy មកពីតារាង TextDecoder របស់កម្មវិធីរុករក (រកបញ្ច្រាស) ដូច្នេះត្រូវនឹងអ្វីដែលកម្មវិធីរុករកឌីកូដ។ ទម្រង់ JIS X 0212 បីបៃរបស់ EUC-JP និង GB18030 បួនបៃ ត្រូវបានរាយការណ៍ជាមិនស្គាល់ទំហំ បើមិនមានក្នុងតារាងពីរបៃ។",
      ),
      ui: jsonOut,
    },
    (text, o) => {
      const cps = Array.from(text, (c) => c.codePointAt(0)!);
      const bom = o.bool("utf16Bom", false);
      const graphemes =
        typeof Intl !== "undefined" && "Segmenter" in Intl
          ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)).length
          : null;
      const rows = CHARSETS.map((cs) => {
        let bytes = 0;
        let bad = 0;
        let first: string | null = null;
        let approx = false;
        for (const cp of cps) {
          const r = charBytes(cs, cp);
          if (!r) {
            bad++;
            first ??= hexCp(cp);
          } else {
            bytes += r.length;
            if (!r.bytes && cs.id === "gb18030") approx = true;
          }
        }
        if (cs.id === "utf-16le" || cs.id === "utf-16be") bytes += bom ? 2 : 0;
        if (cs.id === "utf-32") bytes += bom ? 4 : 0;
        return {
          charset: pick(cs.title),
          bytes: bad ? null : bytes,
          encodableBytes: bytes,
          unencodableCharacters: bad,
          firstUnencodable: first,
          exact: !approx,
        };
      });
      const out: Record<string, unknown> = {
        characters: text.length,
        codePoints: cps.length,
        graphemeClusters: graphemes,
        utf8Bytes: utf8(text).length,
        charsets: rows,
      };
      if (o.bool("perCharacter", false)) {
        out.perCharacter = cps.slice(0, 200).map((cp) => ({
          character: display(cp),
          codePoint: hexCp(cp),
          utf8:
            charBytes(
              CHARSETS.find((c) => c.id === "utf-8")!,
              cp,
            )?.length ?? null,
          utf16: cp > 0xffff ? 4 : 2,
          utf32: 4,
          latin1: cp < 256 ? 1 : null,
        }));
      }
      return out;
    },
  ),

  "text-entropy-calculator": textTool(
    {
      nameKh: "ឧបករណ៍គណនាអ៊ិនត្រូពីអត្ថបទ",
      desc: D(
        "Computes the Shannon entropy of a text per code point and per UTF-8 byte, the maximum entropy for its alphabet and the redundancy.",
        "គណនាអ៊ិនត្រូពី Shannon នៃអត្ថបទក្នុងមួយ code point និងមួយបៃ UTF-8 អ៊ិនត្រូពីអតិបរមាសម្រាប់អក្សររបស់វា និងភាពលើស។",
      ),
      use: D(
        "Use it to compare how predictable texts are. For raw bytes in windows use the Binary Entropy Calculator.",
        "ប្រើដើម្បីប្រៀបធៀបភាពអាចទាយទុកនៃអត្ថបទ។ សម្រាប់បៃឆៅជាបង្អួច សូមប្រើឧបករណ៍គណនាអ៊ិនត្រូពី binary។",
      ),
      samples: [{ input: "hello world, hello entropy" }, { input: "aaaaaaaaaaaaaaab" }],
      limits: D(
        "Entropy of a short text measures symbol frequency only. It is NOT a password-strength measure: a short common password can have high Shannon entropy and still be trivially guessable.",
        "អ៊ិនត្រូពីនៃអត្ថបទខ្លីវាស់តែប្រេកង់និមិត្តសញ្ញា។ វាមិនមែនជារង្វាស់កម្លាំងពាក្យសម្ងាត់ទេ ពាក្យសម្ងាត់ទូទៅខ្លីអាចមានអ៊ិនត្រូពី Shannon ខ្ពស់ ប៉ុន្តែនៅតែស្មានបានស្រួល។",
      ),
      ui: jsonOut,
    },
    (text) => {
      const cps = Array.from(text, (c) => c.codePointAt(0)!);
      const bytes = utf8(text);
      const h = shannonEntropy(cps);
      const hb = shannonEntropy(bytes);
      const distinct = new Set(cps).size;
      const max = distinct > 1 ? Math.log2(distinct) : 0;
      return {
        codePoints: cps.length,
        distinctCodePoints: distinct,
        entropyBitsPerCodePoint: round(h),
        maxEntropyBitsPerCodePoint: round(max),
        redundancyPercent: round(max > 0 ? (1 - h / max) * 100 : 100, 2),
        totalInformationBits: round(h * cps.length, 1),
        entropyBitsPerUtf8Byte: round(hb),
        utf8Bytes: bytes.length,
        note: pick(
          D(
            "Shannon entropy of this text describes symbol frequencies, not guessability. Do not use it to rate passwords.",
            "អ៊ិនត្រូពី Shannon នៃអត្ថបទនេះពិពណ៌នាប្រេកង់និមិត្តសញ្ញា មិនមែនភាពស្មានបានទេ។ កុំប្រើវាវាយតម្លៃពាក្យសម្ងាត់។",
          ),
        ),
      };
    },
  ),

  "binary-entropy-calculator": textTool(
    {
      nameKh: "ឧបករណ៍គណនាអ៊ិនត្រូពី Binary",
      desc: D(
        "Shannon entropy of bytes (text, hex or Base64), entropy per block window, chi-square, and a cautious hint whether the data looks compressed or encrypted.",
        "អ៊ិនត្រូពី Shannon នៃបៃ (អត្ថបទ hex ឬ Base64) អ៊ិនត្រូពីតាមបង្អួចប្លុក chi-square និងតម្រុយប្រុងប្រយ័ត្នថាទិន្នន័យមើលទៅបង្ហាប់ ឬអ៊ិនគ្រីបឬអត់។",
      ),
      use: D(
        "Use it on files or payloads to find high-entropy regions. For a per-byte histogram use the Byte Frequency Analyzer.",
        "ប្រើលើឯកសារ ឬ payload ដើម្បីរកតំបន់អ៊ិនត្រូពីខ្ពស់។ សម្រាប់ histogram តាមបៃ សូមប្រើអ្នកវិភាគប្រេកង់បៃ។",
      ),
      options: [
        inputFormatOpt("hex"),
        {
          ...num("windowSize", 256, 16, 65536),
          desc: D("Block size in bytes for the sliding entropy windows.", "ទំហំប្លុកជាបៃសម្រាប់បង្អួចអ៊ិនត្រូពី។"),
        },
      ],
      samples: [
        { input: "00 00 00 00 41 42 43 44 ff ee dd cc", options: { inputFormat: "hex", windowSize: 16 } },
        { input: "The quick brown fox jumps over the lazy dog", options: { inputFormat: "text", windowSize: 16 } },
      ],
      limits: D(
        "Order-0 entropy only (byte frequencies, no structure). High entropy suggests compression or encryption but cannot prove it: random-looking Base64 also scores high, and a low value does not prove the data is plain.",
        "អ៊ិនត្រូពីលំដាប់ 0 តែប៉ុណ្ណោះ (ប្រេកង់បៃ គ្មានរចនាសម្ព័ន្ធ)។ អ៊ិនត្រូពីខ្ពស់បង្ហាញពីការបង្ហាប់ ឬអ៊ិនគ្រីប ប៉ុន្តែមិនអាចបញ្ជាក់បាន Base64 ដែលមើលទៅចៃដន្យក៏ខ្ពស់ដែរ ហើយតម្លៃទាបមិនបញ្ជាក់ថាទិន្នន័យធម្មតាទេ។",
      ),
      ui: jsonOut,
    },
    (text, o) => {
      const b = readBytes(text, o.choice("inputFormat", ["text", "hex", "base64", "binary", "decimal"], "hex"));
      if (!b.length) fail("EMPTY_INPUT", D("The input has no bytes.", "ទិន្នន័យគ្មានបៃទេ។"));
      const w = o.int("windowSize", 256, 16, 65536);
      const counts = new Array<number>(256).fill(0);
      for (const x of b) counts[x]++;
      const h = shannonEntropy(b);
      const wins: { offset: number; entropy: number }[] = [];
      for (let i = 0; i < b.length; i += w)
        wins.push({ offset: i, entropy: round(shannonEntropy(b.subarray(i, Math.min(b.length, i + w)))) });
      const full = wins.filter((x) => x.offset + w <= b.length);
      const use = full.length ? full : wins;
      const magic = magicOf(b);
      const verdict =
        magic === "gzip" ||
        magic === "zlib" ||
        magic === "zip" ||
        magic === "zstd" ||
        magic === "xz" ||
        magic === "bzip2" ||
        magic === "7z" ||
        magic === "png" ||
        magic === "jpeg"
          ? `compressed container (${magic}) by its header`
          : b.length < 256
            ? "too short to judge"
            : h > 7.5
              ? "high entropy: consistent with compressed or encrypted (or random) data"
              : h > 6
                ? "mixed: binary, packed or dense data"
                : h > 3.5
                  ? "structured data or natural-language text"
                  : "low entropy: repetitive or very regular data";
      return {
        bytes: b.length,
        entropyBitsPerByte: round(h),
        entropyPercentOfMax: round((h / 8) * 100, 1),
        distinctBytes: counts.filter(Boolean).length,
        chiSquare: round(chiSquare(counts, b.length), 2),
        windowSize: w,
        windowCount: wins.length,
        minWindowEntropy: Math.min(...use.map((x) => x.entropy)),
        maxWindowEntropy: Math.max(...use.map((x) => x.entropy)),
        meanWindowEntropy: round(use.reduce((a, x) => a + x.entropy, 0) / use.length),
        magic: magic ?? "none",
        verdict,
        caveat: pick(
          D(
            "Heuristic only: entropy cannot tell encrypted from compressed or random data.",
            "heuristic តែប៉ុណ្ណោះ៖ អ៊ិនត្រូពីមិនអាចបែងចែកអ៊ិនគ្រីប បង្ហាប់ ឬចៃដន្យបានទេ។",
          ),
        ),
        windows: wins.slice(0, 64),
        preview: previewBytes(b, 40),
      };
    },
  ),

  "printable-character-detector": textTool(
    {
      nameKh: "ឧបករណ៍រកតួអក្សរដែលបោះពុម្ពបាន",
      desc: D(
        "Separates printable ASCII, printable Unicode and non-printable characters (controls, format, unassigned, private use), with positions and categories.",
        "ញែកតួអក្សរ ASCII ដែលបោះពុម្ពបាន Unicode ដែលបោះពុម្ពបាន និងតួអក្សរមិនអាចបោះពុម្ព (control format មិនទាន់កំណត់ private use) ជាមួយទីតាំង និងប្រភេទ។",
      ),
      use: D(
        "Use it to find out whether a string has hidden characters. To strip them use the Non-Printable Character Remover; for control codes only use the Control Character Detector.",
        "ប្រើដើម្បីដឹងថាខ្សែមានតួអក្សរលាក់ឬអត់។ ដើម្បីលុបវា សូមប្រើឧបករណ៍លុបតួអក្សរមិនអាចបោះពុម្ព ហើយសម្រាប់កូដ control តែប៉ុណ្ណោះ សូមប្រើឧបករណ៍រកតួអក្សរ control។",
      ),
      options: [
        {
          ...bool("whitespaceIsPrintable", true),
          desc: D("Count tab, line feed and carriage return as printable.", "រាប់ tab, line feed និង carriage return ជាអាចបោះពុម្ពបាន។"),
        },
        maxFindingsOpt,
      ],
      samples: [
        { input: "Hello\u200b World\u0007!" },
        { input: "A\tB\nC\u00a0\ue000", options: { whitespaceIsPrintable: false, maxFindings: 10 } },
      ],
      limits: D(
        "Unicode assignment follows the Unicode version of this browser. Printable means 'has a visible or spacing glyph', not that a font can draw it.",
        "ការកំណត់ Unicode តាមកំណែ Unicode របស់កម្មវិធីរុករកនេះ។ អាចបោះពុម្ពបាន មានន័យថា 'មានរូបអក្សរមើលឃើញ ឬចន្លោះ' មិនមែនថាពុម្ពអក្សរអាចគូរបានទេ។",
      ),
      ui: jsonOut,
    },
    (text, o) => {
      const wsOk = o.bool("whitespaceIsPrintable", true);
      const counts: Record<string, number> = {};
      const findings: Record<string, unknown>[] = [];
      let n = 0;
      let nonPrint = 0;
      for (const c of walk(text)) {
        n++;
        let cls: string = classify(c.cp);
        if (cls === "control-c0" && wsOk && isWsControl(c.cp)) cls = "whitespace";
        counts[cls] = (counts[cls] ?? 0) + 1;
        const bad = !["printable", "printable-ascii", "whitespace"].includes(cls);
        if (bad) {
          nonPrint++;
          if (findings.length < o.int("maxFindings", 100, 1, 2000))
            findings.push({
              position: c.index + 1,
              line: c.line,
              column: c.column,
              codePoint: hexCp(c.cp),
              name: charName(c.cp),
              category: cls,
            });
        }
      }
      return {
        characters: n,
        printableAscii: counts["printable-ascii"] ?? 0,
        printableUnicode: counts["printable"] ?? 0,
        whitespace: counts["whitespace"] ?? 0,
        nonPrintable: nonPrint,
        printableRatio: round(n ? (n - nonPrint) / n : 1),
        categories: counts,
        findings,
      };
    },
  ),

  "non-printable-character-remover": textTool(
    {
      nameKh: "ឧបករណ៍លុបតួអក្សរមិនអាចបោះពុម្ព",
      desc: D(
        "Removes or makes visible control and format characters (zero-width, bidi, BOM ...), optionally keeping tabs, line breaks and joiners used in emoji and scripts.",
        "លុប ឬធ្វើឲ្យតួអក្សរ control និង format (zero-width, bidi, BOM ...) មើលឃើញ ជាជម្រើសរក្សា tab ការចុះបន្ទាត់ និង joiner ដែលប្រើក្នុង emoji និងអក្សរ។",
      ),
      use: D(
        "Use it to clean pasted text of invisible characters. To only remove C0/C1 control codes use the Control Character Remover.",
        "ប្រើដើម្បីសម្អាតអត្ថបទបិទភ្ជាប់ពីតួអក្សរមើលមិនឃើញ។ ដើម្បីលុបតែកូដ control C0/C1 សូមប្រើឧបករណ៍លុបតួអក្សរ control។",
      ),
      options: [
        modeOpt,
        { ...bool("keepNewlines", true), desc: D("Keep line feeds and carriage returns.", "រក្សា line feed និង carriage return។") },
        { ...bool("keepTabs", true), desc: D("Keep tab characters.", "រក្សាតួអក្សរ tab។") },
        {
          ...bool("keepJoiners", true),
          desc: D(
            "Keep ZWJ/ZWNJ inside emoji sequences and between non-ASCII letters (Khmer, Arabic, Indic).",
            "រក្សា ZWJ/ZWNJ ក្នុងលំដាប់ emoji និងរវាងអក្សរមិនមែន ASCII (ខ្មែរ អារ៉ាប់ ឥណ្ឌា)។",
          ),
        },
        { ...bool("removePrivateUse", false), desc: D("Also remove private-use characters.", "លុបតួអក្សរ private-use ផងដែរ។") },
      ],
      samples: [
        { input: "a\u200bb\u0007c\ufeffd\n" },
        { input: "x\u200dy \ud83d\udc68\u200d\ud83d\udcbb\tz", options: { mode: "visualize", keepJoiners: true, keepTabs: false } },
      ],
      limits: D(
        "Zero-width space and joiners are legitimate in Khmer and Indic text; keepJoiners protects the common cases but check the result for those scripts.",
        "Zero-width space និង joiner ត្រឹមត្រូវក្នុងអក្សរខ្មែរ និងឥណ្ឌា។ keepJoiners ការពារករណីទូទៅ ប៉ុន្តែត្រូវពិនិត្យលទ្ធផលសម្រាប់អក្សរទាំងនោះ។",
      ),
      ui: jsonOut,
    },
    (text, o) => {
      const keepNl = o.bool("keepNewlines", true);
      const keepTab = o.bool("keepTabs", true);
      const keepJoin = o.bool("keepJoiners", true);
      const priv = o.bool("removePrivateUse", false);
      const r = strip(
        text,
        (cp, prev, next) => {
          const cls = classify(cp);
          if (cls === "control-c0" && ((keepNl && (cp === 10 || cp === 13)) || (keepTab && cp === 9))) return false;
          if ((cp === 0x200d || cp === 0x200c) && keepJoin) {
            const around = (x: number | null) => x !== null && x > 127 && classify(x) !== "whitespace";
            if (around(prev) && around(next)) return false;
          }
          return (
            cls === "control-c0" ||
            cls === "delete" ||
            cls === "control-c1" ||
            cls === "format" ||
            cls === "separator" ||
            cls === "noncharacter" ||
            (priv && cls === "private-use")
          );
        },
        o.choice("mode", ["remove", "visualize", "space"], "remove"),
      );
      return textOut(r.out, "cleaned.txt", {
        removedCharacters: r.removed,
        inputCharacters: Array.from(text).length,
        outputCharacters: Array.from(r.out).length,
      });
    },
  ),

  "control-character-detector": textTool(
    {
      nameKh: "ឧបករណ៍រកតួអក្សរ Control",
      desc: D(
        "Finds C0 control codes, DEL and C1 control codes with their standard names, positions, line and column, and summarises line endings.",
        "រកកូដ control C0 DEL និងកូដ control C1 ជាមួយឈ្មោះស្តង់ដារ ទីតាំង បន្ទាត់ និងជួរឈរ ព្រមទាំងសង្ខេបចុងបន្ទាត់។",
      ),
      use: D(
        "Use it to debug stray NUL, ESC or BEL bytes and mixed line endings. For every kind of non-printable character (zero-width, bidi) use the Printable Character Detector.",
        "ប្រើដើម្បីដោះស្រាយបៃ NUL ESC ឬ BEL ដែលដាច់ខ្លួន និងចុងបន្ទាត់ចម្រុះ។ សម្រាប់តួអក្សរមិនអាចបោះពុម្ពគ្រប់ប្រភេទ (zero-width, bidi) សូមប្រើឧបករណ៍រកតួអក្សរអាចបោះពុម្ពបាន។",
      ),
      options: [
        {
          ...bool("ignoreWhitespaceControls", true),
          desc: D("Do not list tab, line feed and carriage return.", "កុំរាយ tab, line feed និង carriage return។"),
        },
        maxFindingsOpt,
      ],
      samples: [
        { input: "line1\r\nline2\u0000\u001b[0m\u0085" },
        { input: "a\tb\nc\u007f", options: { ignoreWhitespaceControls: false, maxFindings: 5 } },
      ],
      limits: D(
        "Only control characters are listed. Unicode format characters such as zero-width space are a different category (see the Printable Character Detector).",
        "រាយតែតួអក្សរ control ប៉ុណ្ណោះ។ តួអក្សរ format របស់ Unicode ដូច zero-width space ជាប្រភេទផ្សេង (មើលឧបករណ៍រកតួអក្សរអាចបោះពុម្ពបាន)។",
      ),
      ui: jsonOut,
    },
    (text, o) => {
      const ign = o.bool("ignoreWhitespaceControls", true);
      const rows: Record<string, unknown>[] = [];
      const byName: Record<string, number> = {};
      let c0 = 0;
      let c1 = 0;
      let del = 0;
      for (const c of walk(text)) {
        const cls = classify(c.cp);
        if (cls !== "control-c0" && cls !== "delete" && cls !== "control-c1") continue;
        if (ign && isWsControl(c.cp)) continue;
        if (cls === "control-c0") c0++;
        else if (cls === "delete") del++;
        else c1++;
        const nm = charName(c.cp);
        byName[nm] = (byName[nm] ?? 0) + 1;
        if (rows.length < o.int("maxFindings", 100, 1, 2000))
          rows.push({
            position: c.index + 1,
            line: c.line,
            column: c.column,
            codePoint: hexCp(c.cp),
            name: nm,
            group: cls === "control-c0" ? "C0" : cls === "delete" ? "DEL" : "C1",
          });
      }
      const crlf = (text.match(/\r\n/g) ?? []).length;
      const lf = (text.match(/\n/g) ?? []).length - crlf;
      const cr = (text.match(/\r/g) ?? []).length - crlf;
      return {
        controlCharacters: c0 + c1 + del,
        c0,
        c1,
        delete: del,
        hasNul: text.includes("\u0000"),
        lineEndings: { crlf, lf, cr, mixed: [crlf, lf, cr].filter(Boolean).length > 1 },
        byName,
        findings: rows,
      };
    },
  ),

  "control-character-remover": textTool(
    {
      nameKh: "ឧបករណ៍លុបតួអក្សរ Control",
      desc: D(
        "Removes C0, DEL and C1 control characters from text, or shows them as symbols, while keeping the whitespace controls you choose.",
        "លុបតួអក្សរ control C0 DEL និង C1 ពីអត្ថបទ ឬបង្ហាញជានិមិត្តសញ្ញា ខណៈរក្សា control ចន្លោះដែលអ្នកជ្រើស។",
      ),
      use: D(
        "Use it to sanitise logs or input before storing. To also remove zero-width and bidi characters use the Non-Printable Character Remover.",
        "ប្រើដើម្បីសម្អាត log ឬទិន្នន័យមុនរក្សាទុក។ ដើម្បីលុប zero-width និង bidi ផងដែរ សូមប្រើឧបករណ៍លុបតួអក្សរមិនអាចបោះពុម្ព។",
      ),
      options: [
        modeOpt,
        { ...bool("keepTabs", true), desc: D("Keep tab (U+0009).", "រក្សា tab (U+0009)។") },
        { ...bool("keepNewlines", true), desc: D("Keep line feed (U+000A).", "រក្សា line feed (U+000A)។") },
        { ...bool("keepCarriageReturns", true), desc: D("Keep carriage return (U+000D).", "រក្សា carriage return (U+000D)។") },
        {
          ...bool("includeC1", true),
          desc: D("Also treat U+0080-U+009F as control characters.", "ចាត់ U+0080-U+009F ជាតួអក្សរ control ផងដែរ។"),
        },
      ],
      samples: [
        { input: "a\u0000b\u001bc\u0007d" },
        { input: "a\tb\u0085c\r\nd", options: { mode: "visualize", keepTabs: false, keepNewlines: false, keepCarriageReturns: false } },
      ],
      limits: D(
        "Removing ESC drops only the escape byte; the rest of an ANSI sequence like [31m stays as visible text.",
        "ការលុប ESC លុបតែបៃ escape ចំណែកដែលនៅសល់នៃលំដាប់ ANSI ដូច [31m នៅតែជាអត្ថបទមើលឃើញ។",
      ),
      ui: jsonOut,
    },
    (text, o) => {
      const r = strip(
        text,
        (cp) => {
          if (
            (cp === 9 && o.bool("keepTabs", true)) ||
            (cp === 10 && o.bool("keepNewlines", true)) ||
            (cp === 13 && o.bool("keepCarriageReturns", true))
          )
            return false;
          return cp < 32 || cp === 127 || (cp >= 0x80 && cp < 0xa0 && o.bool("includeC1", true));
        },
        o.choice("mode", ["remove", "visualize", "space"], "remove"),
      );
      return textOut(r.out, "cleaned.txt", {
        removedCharacters: r.removed,
        inputCharacters: Array.from(text).length,
        outputCharacters: Array.from(r.out).length,
      });
    },
  ),
};
