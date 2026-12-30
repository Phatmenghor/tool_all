/* Detectors and converters for files: MIME type, file signature, text encoding and character set conversion. */
import { Opts } from "../../shared/opts";
import { formatSize, toHex } from "../core/bytes";
import { fail, type Pair } from "../core/errors";
import { baseName, safeFileName } from "../core/filebytes";
import { detectFileType, extensionMatches, extensionOf, SIGNATURES } from "../core/filesig";
import { detectTextEncoding } from "../core/filetext";
import { CHARSETS, charsetAvailable, decodeBytes, decodeStrict, encodeText, getCharset, type Unmappable } from "../core/legacy-charsets";
import { encodeUtf, type UtfName } from "../core/utf";
import { binaryOut, bool, sel, str, type EncOption, type EncTool } from "../core/spec";
import { readBlob, SAMPLE, formatOpts } from "./files-common";

const T = (en: string, kh: string): Pair => [en, kh];

const FILE_OR_TEXT = { label: "File", accept: ["*"], min: 0, max: 1 };
const DECLARED: EncOption = str("fileName", "", [
  "Declared file name, used only to check its extension when the input is pasted text (a chosen file brings its own name).",
  "ឈ្មោះឯកសារដែលបានប្រកាស ប្រើតែដើម្បីពិនិត្យផ្នែកបន្ថែមពេលបញ្ចូលជាអត្ថបទ (ឯកសារដែលបានជ្រើសមានឈ្មោះរបស់វា)។",
]);
const NOTE_PASTE = T(
  "Files up to 16 MiB, or pasted hex / Base64 / data URI text. Detection reads only the first bytes (plus container listings of ZIP-based files), so a file that is truncated later is still reported by its start.",
  "ឯកសារដល់ 16 MiB ឬអត្ថបទ hex / Base64 / data URI ដែលបានបិទភ្ជាប់។ ការរកឃើញអានតែបៃដំបូង (បូករួមបញ្ជី container នៃឯកសារផ្អែកលើ ZIP) ដូច្នេះឯកសារដែលកាត់ក្រោយនៅតែត្រូវបានរាយការណ៍តាមការចាប់ផ្តើម។",
);

const mimeDetector: EncTool = {
  nameKh: "ឧបករណ៍រក MIME Type",
  desc: T(
    "Detects the real MIME type and extension of a file from its magic bytes and compares them with the declared extension.",
    "រក MIME type និងផ្នែកបន្ថែមពិតរបស់ឯកសារពី magic bytes ហើយប្រៀបធៀបជាមួយផ្នែកបន្ថែមដែលបានប្រកាស។",
  ),
  use: T(
    'Use it to answer "what is this file really?" and to spot renamed or spoofed uploads; for the full list of matching signatures use the file signature detector.',
    'ប្រើដើម្បីឆ្លើយ "ឯកសារនេះពិតជាអ្វី?" និងរកឯកសារប្តូរឈ្មោះ ឬក្លែងក្លាយ ចំពោះបញ្ជីពេញនៃ signature ប្រើ file signature detector។',
  ),
  options: [{ name: "input", type: "textarea" }, formatOpts.inputFormat(), DECLARED],
  files: FILE_OR_TEXT,
  samples: [
    { file: { name: "photo.png", type: "image/png", base64: SAMPLE.png } },
    { input: SAMPLE.pdf, options: { inputFormat: "base64", fileName: "report.docx" } },
  ],
  limits: NOTE_PASTE,
  run: async (input) => {
    const o = new Opts(input.options);
    const blob = await readBlob(input, o);
    const { best, all } = detectFileType(blob.bytes);
    const name = blob.name || (o.str("fileName", "") ?? "");
    const declared = extensionOf(name);
    const match = best && declared ? extensionMatches(declared, best) : null;
    return {
      detectedMime: best?.mime ?? "application/octet-stream",
      detectedExtension: best?.ext ?? null,
      typeName: best?.name ?? "unknown binary data",
      category: best?.kind ?? "unknown",
      confidence: best?.confidence ?? "none",
      declaredFileName: name || null,
      declaredExtension: declared || null,
      extensionMatches: match,
      mismatch: match === false,
      sizeBytes: blob.bytes.length,
      size: formatSize(blob.bytes.length),
      evidence: best?.note ?? "no known signature or text pattern",
      alternatives: all.slice(1, 6).map((m) => ({ type: m.name, mime: m.mime, confidence: m.confidence })),
    };
  },
};

const hexAscii = (b: Uint8Array): string => Array.from(b, (c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : ".")).join("");

const signatureDetector: EncTool = {
  nameKh: "ឧបករណ៍រក File Signature",
  desc: T(
    "Lists every known file signature (magic number) that matches the start of a file, with offsets, hex pattern and confidence.",
    "រាយបញ្ជី file signature (magic number) ដែលស្គាល់ទាំងអស់ដែលត្រូវនឹងការចាប់ផ្តើមនៃឯកសារ ជាមួយ offset លំនាំ hex និងកម្រិតទំនុកចិត្ត។",
  ),
  use: T(
    "Use it when you need the evidence: the first bytes, which of the 100+ built-in signatures matched and where; the MIME detector gives only the verdict.",
    "ប្រើពេលត្រូវការភស្តុតាង៖ បៃដំបូង signature ណាក្នុងចំណោម 100+ ដែលត្រូវ និងនៅឯណា ឯ MIME detector ផ្តល់តែសេចក្តីសម្រេច។",
  ),
  options: [
    { name: "input", type: "textarea" },
    formatOpts.inputFormat(),
    {
      name: "headBytes",
      type: "number",
      default: 32,
      min: 4,
      max: 256,
      desc: T("How many leading bytes to show as hex and ASCII.", "ចំនួនបៃដំបូងដែលបង្ហាញជា hex និង ASCII។"),
    },
  ],
  files: FILE_OR_TEXT,
  samples: [
    { file: { name: "clip.wav", type: "audio/wav", base64: SAMPLE.wav } },
    { input: SAMPLE.gz, options: { inputFormat: "base64", headBytes: 16 } },
  ],
  limits: NOTE_PASTE,
  run: async (input) => {
    const o = new Opts(input.options);
    const blob = await readBlob(input, o);
    const n = o.int("headBytes", 32, 4, 256);
    const head = blob.bytes.subarray(0, n);
    const { best, all } = detectFileType(blob.bytes);
    return {
      bestMatch: best?.name ?? null,
      mime: best?.mime ?? null,
      extension: best?.ext ?? null,
      matchCount: all.length,
      signaturesChecked: SIGNATURES.length + 3,
      sizeBytes: blob.bytes.length,
      firstBytesHex: toHex(head, " ", true),
      firstBytesAscii: hexAscii(head),
      matches: all.map((m) => ({
        type: m.name,
        extension: m.ext,
        mime: m.mime,
        offset: m.offset,
        magicHex: m.magicHex || null,
        confidence: m.confidence,
        note: m.note,
      })),
    };
  },
};

const encodingDetector: EncTool = {
  nameKh: "ឧបករណ៍រក Encoding របស់ឯកសារ",
  desc: T(
    "Guesses the character encoding of a text file from BOM, UTF-8 validity and script analysis, and lists candidates with honest confidence.",
    "ទាយ character encoding របស់ឯកសារអត្ថបទពី BOM សុពលភាព UTF-8 និងការវិភាគអក្សរ ហើយរាយបេក្ខភាពជាមួយទំនុកចិត្តដោយស្មោះត្រង់។",
  ),
  use: T(
    "Use it before converting a legacy text file; only a BOM or valid multi-byte UTF-8 is strong evidence, every other answer is a heuristic guess.",
    "ប្រើមុនបម្លែងឯកសារអត្ថបទចាស់ មានតែ BOM ឬ UTF-8 ពហុបៃត្រឹមត្រូវទើបជាភស្តុតាងខ្លាំង ចម្លើយផ្សេងគឺជាការស្មាន។",
  ),
  options: [
    { name: "input", type: "textarea" },
    formatOpts.inputFormat(),
    bool("preview", true, ["Show a short decoded preview of the best guess.", "បង្ហាញការមើលជាមុនខ្លីនៃការទាយល្អបំផុត។"]),
  ],
  files: FILE_OR_TEXT,
  samples: [
    { file: { name: "hello.txt", type: "text/plain", base64: "SGVsbG8gdsOpbMOgIOKCrA==" } },
    { input: "82 b1 82 f1 82 c9 82 bf 82 cd 81 41 90 a2 8a 45", options: { inputFormat: "hex", preview: true } },
  ],
  limits: T(
    "Reads up to 1 MiB. Legacy charset detection is statistical: short or ASCII-heavy text cannot be told apart (windows-1252 decodes any byte), and GBK / Big5 / Shift JIS can be confused on short samples.",
    "អានដល់ 1 MiB។ ការរក charset ចាស់ជាស្ថិតិ៖ អត្ថបទខ្លី ឬភាគច្រើន ASCII មិនអាចញែកបានទេ (windows-1252 ឌីកូដបៃណាក៏បាន) ហើយ GBK / Big5 / Shift JIS អាចច្រឡំលើគំរូខ្លី។",
  ),
  run: async (input) => {
    const o = new Opts(input.options);
    const blob = await readBlob(input, o);
    const r = detectTextEncoding(blob.bytes);
    const top = r.candidates[0];
    let preview: string | null = null;
    if (o.bool("preview", true) && top && top.encoding !== "binary") {
      try {
        const id = top.encoding === "us-ascii" ? "ascii" : top.encoding;
        const cs = CHARSETS.find((c) => c.id === id);
        if (cs && charsetAvailable(cs)) preview = decodeBytes(cs, blob.bytes.subarray(r.bomBytes, r.bomBytes + 400)).text.slice(0, 120);
      } catch {
        preview = null;
      }
    }
    return {
      bestGuess: top?.encoding ?? "unknown",
      confidence: top?.confidence ?? "low",
      bom: r.bom,
      allAscii: r.allAscii,
      validUtf8: r.utf8Valid,
      nulBytes: r.nulBytes,
      sizeBytes: blob.bytes.length,
      lineEndings:
        r.lineEndings.crlf + r.lineEndings.lf + r.lineEndings.cr === 0
          ? "none"
          : `CRLF ${r.lineEndings.crlf}, LF ${r.lineEndings.lf}, CR ${r.lineEndings.cr}`,
      ...(preview !== null ? { preview } : {}),
      candidates: r.candidates.map((c) => ({ encoding: c.encoding, score: c.score, confidence: c.confidence, reason: c.reason })),
    };
  },
};

const TARGETS = CHARSETS.map((c) => c.id);
const UNMAPPABLE = ["error", "replace", "skip", "numeric"] as const;

const converter: EncTool = {
  nameKh: "ឧបករណ៍បម្លែង Character Encoding របស់ឯកសារ",
  desc: T(
    "Converts a text file from one character encoding to another (UTF-8, UTF-16, Latin-1, Windows code pages, Shift JIS, EUC, GBK, GB18030, Big5 ...) and returns the new file.",
    "បម្លែងឯកសារអត្ថបទពី character encoding មួយទៅមួយទៀត (UTF-8 UTF-16 Latin-1 Windows code page Shift JIS EUC GBK GB18030 Big5 ...) ហើយប្រគល់ឯកសារថ្មី។",
  ),
  use: T(
    "Use it to fix a whole file (for example a legacy CSV to UTF-8); to repair garbled text already pasted, use the mojibake repair tool.",
    "ប្រើដើម្បីជួសជុលឯកសារទាំងមូល (ឧទាហរណ៍ CSV ចាស់ទៅ UTF-8) ចំពោះអត្ថបទបែកអក្សរដែលបានបិទភ្ជាប់ ប្រើ mojibake repair tool។",
  ),
  options: [
    sel("from", ["auto", ...TARGETS], "auto", [
      "Source encoding of the file (auto = BOM, then UTF-8, then best heuristic guess).",
      "encoding ប្រភពនៃឯកសារ (auto = BOM បន្ទាប់មក UTF-8 បន្ទាប់មកការទាយល្អបំផុត)។",
    ]),
    sel("to", TARGETS, "utf-8", ["Target encoding of the converted file.", "encoding គោលដៅនៃឯកសារដែលបានបម្លែង។"]),
    bool("bom", false, [
      "Write a byte order mark (UTF-8 / UTF-16 / UTF-32 targets only).",
      "សរសេរ byte order mark (សម្រាប់តែ UTF-8 / UTF-16 / UTF-32)។",
    ]),
    sel("unmappable", [...UNMAPPABLE], "error", [
      "What to do with characters the target cannot hold: error, replace with ?, skip, or write &#N; numeric references.",
      "អ្វីដែលត្រូវធ្វើជាមួយតួអក្សរដែលគោលដៅមិនអាចផ្ទុក៖ error ជំនួសដោយ ? រំលង ឬសរសេរ &#N;។",
    ]),
    bool("strict", true, [
      "Fail on bytes that are invalid in the source encoding instead of replacing them with U+FFFD.",
      "បរាជ័យលើបៃដែលមិនត្រឹមត្រូវក្នុង encoding ប្រភព ជំនួសឲ្យជំនួសដោយ U+FFFD។",
    ]),
  ],
  files: {
    label: "Text file",
    accept: ["text/*", ".txt", ".csv", ".tsv", ".xml", ".html", ".json", ".log", ".srt", ".ini", "*"],
    min: 1,
    max: 1,
  },
  samples: [
    { file: { name: "latin1.txt", type: "text/plain", base64: "Q2Fmw6k=" }, options: { from: "utf-8", to: "iso-8859-1" } },
    { file: { name: "cyr.txt", type: "text/plain", base64: "z/Du4uXw6g==" }, options: { from: "windows-1251", to: "utf-8", bom: true } },
  ],
  limits: T(
    "Files up to 16 MiB. Decoding and encoding use the shared charset tables built from the browser's own decoder, so every listed charset converts both ways; GB18030 four-byte sequences are supported. Unmappable characters follow the chosen policy.",
    "ឯកសារដល់ 16 MiB។ ការឌីកូដ និងអ៊ិនកូដប្រើតារាង charset រួមដែលសាងសង់ពី decoder របស់កម្មវិធីរុករក ដូច្នេះ charset ទាំងអស់បម្លែងបានទាំងពីរទិស ហើយ GB18030 បួនបៃត្រូវបានគាំទ្រ។ តួអក្សរមិនអាចផ្គូផ្គងធ្វើតាមគោលការណ៍ដែលបានជ្រើស។",
  ),
  run: async (input) => {
    const o = new Opts(input.options);
    const file = input.files?.[0];
    if (!file) return fail("FILE_MISSING", ["Choose a file first.", "សូមជ្រើសឯកសារជាមុនសិន។"]);
    const blob = await readBlob(input, o);
    const fromOpt = o.choice("from", ["auto", ...TARGETS], "auto");
    let from = fromOpt;
    let detected = "";
    if (fromOpt === "auto") {
      const r = detectTextEncoding(blob.bytes);
      from = r.candidates[0]?.encoding ?? "utf-8";
      if (from === "us-ascii") from = "utf-8";
      if (from === "binary")
        fail("NOT_TEXT", [
          "The file contains NUL bytes and does not look like text; pick the source encoding yourself.",
          "ឯកសារមានបៃ NUL ហើយមិនដូចអត្ថបទទេ សូមជ្រើស encoding ប្រភពដោយខ្លួនឯង។",
        ]);
      detected = from;
    }
    const src = getCharset(from);
    const dst = getCharset(o.choice("to", TARGETS, "utf-8"));
    let body = blob.bytes;
    const bomLen = src.kind === "unicode" ? detectTextEncoding(body).bomBytes : 0;
    if (bomLen && detectTextEncoding(body).bom === src.id) body = body.subarray(bomLen);
    const text = o.bool("strict", true) ? decodeStrict(src, body) : decodeBytes(src, body).text;
    let bytes: Uint8Array;
    let unmapped = 0;
    if (dst.kind === "unicode") bytes = encodeUtf(dst.id as UtfName, text, { bom: o.bool("bom"), lone: "replace" });
    else {
      const r = encodeText(dst, text, o.choice("unmappable", UNMAPPABLE, "error") as Unmappable);
      bytes = r.bytes;
      unmapped = r.unmapped.length;
    }
    const filename = `${safeFileName(baseName(file.name), "converted")}.${dst.id}.${file.name.split(".").pop() && file.name.includes(".") ? file.name.split(".").pop() : "txt"}`;
    return binaryOut(bytes, filename, "application/octet-stream", {
      sourceEncoding: src.id,
      targetEncoding: dst.id,
      ...(detected ? { detectedSource: detected } : {}),
      inputBytes: blob.bytes.length,
      outputBytes: bytes.length,
      characters: Array.from(text).length,
      unmappableCharacters: unmapped,
      bomWritten: dst.kind === "unicode" && o.bool("bom"),
    });
  },
};

export const DETECT_TOOLS: Record<string, EncTool> = {
  "mime-type-detector": mimeDetector,
  "file-signature-detector": signatureDetector,
  "file-encoding-detector": encodingDetector,
  "file-character-encoding-converter": converter,
};
