/* File & media encoding tools: file / image / PDF / audio / video / SVG / font <-> Base64, hex, binary and data URI. */
import { formatSize, LIMITS } from "../core/bytes";
import { fail, type Pair } from "../core/errors";
import {
  b64Decode,
  b64Encode,
  binaryDecode,
  binaryEncode,
  capOutput,
  hexDecode,
  hexEncode,
  parseDataUri,
  dataUriBytes,
  safeFileName,
  baseName,
} from "../core/filebytes";
import { bool, binaryOut, fileTool, num, sel, str, textOut, type EncOption, type EncTool } from "../core/spec";
import { bigTextTool, KINDS, SAMPLE, typeInfo, type Kind } from "./files-common";
import { DETECT_TOOLS } from "./files-detect";
import { DATA_URI_TOOLS } from "./files-datauri";

const TO_B64_OPTS = (): EncOption[] => [
  bool("urlSafe", false, ["Use the URL-safe alphabet (- and _ instead of + and /).", "ប្រើអក្ខរក្រម URL-safe (- និង _ ជំនួស + និង /)។"]),
  bool("padding", true, ["Keep the = padding at the end.", "រក្សា = នៅចុងបញ្ចប់។"]),
  num("lineWidth", 0, 0, 1000, [
    "Wrap the output every N characters (0 = one line, 76 = MIME).",
    "ចុះបន្ទាត់រាល់ N តួអក្សរ (0 = មួយបន្ទាត់, 76 = MIME)។",
  ]),
  bool("dataUri", false, [
    "Prefix the output with a data: URI header for the detected type.",
    "ដាក់បឋមកថា data: URI តាមប្រភេទដែលបានរកឃើញនៅពីមុខលទ្ធផល។",
  ]),
];

const wrap = (s: string, w: number): string => {
  if (w <= 0) return s;
  const out: string[] = [];
  for (let i = 0; i < s.length; i += w) out.push(s.slice(i, i + w));
  return out.join("\n");
};

interface ToB64Meta {
  kind: Kind;
  nameKh: string;
  desc: Pair;
  use: Pair;
  sampleFile: { name: string; type: string; base64: string };
  limits?: Pair;
}

function toBase64(m: ToB64Meta): EncTool {
  const spec = KINDS[m.kind];
  return fileTool(
    {
      nameKh: m.nameKh,
      desc: m.desc,
      use: m.use,
      options: TO_B64_OPTS(),
      files: { label: spec.label[0], accept: spec.accept, min: 1, max: 1 },
      samples: [{ file: m.sampleFile }, { file: m.sampleFile, options: { urlSafe: true, padding: false, lineWidth: 32, dataUri: true } }],
      limits: m.limits ?? [
        `Files up to ${formatSize(LIMITS.fileBytes)}; the Base64 text is 33% larger than the file. Everything stays in your browser. Encoding is not encryption.`,
        `ឯកសារធំបំផុត ${formatSize(LIMITS.fileBytes)}៖ អត្ថបទ Base64 ធំជាងឯកសារ 33%។ ទាំងអស់នៅក្នុងកម្មវិធីរុករករបស់អ្នក។ ការអ៊ិនកូដមិនមែនជាការអ៊ិនគ្រីបទេ។`,
      ],
    },
    (bytes, file, o) => {
      const info = typeInfo(bytes, m.kind, file.type);
      capOutput(Math.ceil(bytes.length / 3) * 4 * 1.02, ["The Base64 text", "អត្ថបទ Base64"]);
      const asUri = o.bool("dataUri");
      const b64 = b64Encode(bytes, { urlSafe: !asUri && o.bool("urlSafe"), padding: asUri || o.bool("padding", true) });
      const text = asUri
        ? `data:${info.mime};base64,${wrap(b64, o.int("lineWidth", 0, 0, 1000))}`
        : wrap(b64, o.int("lineWidth", 0, 0, 1000));
      return textOut(text, `${safeFileName(baseName(file.name), "file")}.base64.txt`, {
        fileName: file.name,
        inputBytes: bytes.length,
        mimeType: info.mime,
        detectedType: info.typeName || "unknown",
        outputChars: text.length,
        overheadPercent: bytes.length ? Math.round(((b64.length - bytes.length) / bytes.length) * 1000) / 10 : 0,
        ...(info.warning ? { warning: info.warning } : {}),
      });
    },
  );
}

interface FromB64Meta {
  kind: Kind;
  nameKh: string;
  desc: Pair;
  use: Pair;
  sample: string;
}

function fromBase64(m: FromB64Meta): EncTool {
  const spec = KINDS[m.kind];
  return bigTextTool(
    {
      nameKh: m.nameKh,
      desc: m.desc,
      use: m.use,
      options: [
        str("filename", "", [
          "Name of the downloaded file (empty = decoded.<detected extension>). Path parts are removed.",
          "ឈ្មោះឯកសារទាញយក (ទទេ = decoded.<ផ្នែកបន្ថែមដែលរកឃើញ>)។ ផ្នែកផ្លូវត្រូវបានដកចេញ។",
        ]),
      ],
      samples: [{ input: m.sample }, { input: `data:${spec.mime};base64,${m.sample}`, options: { filename: `my-${m.kind}` } }],
      limits: [
        "Decoded size is capped at 16 MiB. The real type is detected from magic bytes and a warning is shown when it differs from what this tool expects; the file is still returned as bytes and never rendered or executed.",
        "ទំហំបន្ទាប់ពីឌីកូដកំណត់ត្រឹម 16 MiB។ ប្រភេទពិតត្រូវបានរកឃើញពី magic bytes ហើយមានការព្រមាននៅពេលខុសពីការរំពឹង៖ ឯកសារនៅតែត្រូវបានប្រគល់ជាបៃ ហើយមិនត្រូវបានបង្ហាញ ឬដំណើរការទេ។",
      ],
    },
    (text, o) => {
      const trimmed = text.trim();
      let bytes: Uint8Array;
      let declared = "";
      if (/^data:/i.test(trimmed)) {
        const u = parseDataUri(trimmed);
        const b = dataUriBytes(u);
        if (!b)
          return fail("BAD_DATA_URI", ["Invalid data URI: {detail}", "data URI មិនត្រឹមត្រូវ៖ {detail}"], {
            detail: u.issues.find((i) => i.level === "error")?.message ?? "",
          });
        bytes = b;
        declared = u.mediaType;
      } else bytes = b64Decode(trimmed);
      if (bytes.length === 0) return fail("EMPTY_INPUT", ["The Base64 text decodes to zero bytes.", "អត្ថបទ Base64 ឌីកូដបានសូន្យបៃ។"]);
      const info = typeInfo(bytes, m.kind, declared);
      const name = safeFileName(o.str("filename", "") ?? "", `decoded.${info.ext}`);
      const filename = name.includes(".") || !o.str("filename", "") ? name : `${name}.${info.ext}`;
      return binaryOut(bytes, filename, info.mime, {
        fileName: filename,
        outputBytes: bytes.length,
        mimeType: info.mime,
        detectedType: info.typeName || "unknown",
        matchesExpected: info.matches,
        ...(info.warning ? { warning: info.warning } : {}),
        ...(m.kind === "pdf" ? { startsWithPdfHeader: info.matches } : {}),
      });
    },
  );
}

const T = (en: string, kh: string): Pair => [en, kh];

const TO: Record<string, ToB64Meta> = {
  "file-to-base64": {
    kind: "file",
    nameKh: "ឯកសារទៅ Base64",
    desc: T(
      "Encodes any file into Base64 text, in your browser, with size statistics and the detected file type.",
      "អ៊ិនកូដឯកសារណាមួយទៅជាអត្ថបទ Base64 ក្នុងកម្មវិធីរុករក ជាមួយស្ថិតិទំហំ និងប្រភេទឯកសារដែលរកឃើញ។",
    ),
    use: T(
      "Pick this for an arbitrary file; the type-specific siblings (image, PDF, audio ...) add a warning when the file is not that type.",
      "ជ្រើសឧបករណ៍នេះសម្រាប់ឯកសារណាក៏បាន ឧបករណ៍ដែលជាប់ទាក់ទង (រូបភាព PDF សំឡេង ...) ព្រមានពេលឯកសារមិនត្រូវប្រភេទ។",
    ),
    sampleFile: { name: "hello.txt", type: "text/plain", base64: SAMPLE.txt },
  },
  "image-to-base64": {
    kind: "image",
    nameKh: "រូបភាពទៅ Base64",
    desc: T(
      "Converts an image (PNG, JPEG, GIF, WebP, BMP, ICO, SVG ...) to Base64 and warns when the bytes are not an image.",
      "បម្លែងរូបភាព (PNG JPEG GIF WebP BMP ICO SVG ...) ទៅ Base64 ហើយព្រមានពេលបៃមិនមែនជារូបភាព។",
    ),
    use: T(
      "Use it to inline a picture in CSS, HTML or JSON; add the data URI prefix option for ready-to-paste output.",
      "ប្រើដើម្បីបង្កប់រូបភាពក្នុង CSS HTML ឬ JSON ជ្រើសជម្រើស data URI សម្រាប់លទ្ធផលបិទភ្ជាប់បានភ្លាម។",
    ),
    sampleFile: { name: "pixel.png", type: "image/png", base64: SAMPLE.png },
  },
  "pdf-to-base64": {
    kind: "pdf",
    nameKh: "PDF ទៅ Base64",
    desc: T(
      "Encodes a PDF document to Base64 and checks that it starts with the %PDF header.",
      "អ៊ិនកូដឯកសារ PDF ទៅ Base64 ហើយពិនិត្យថាវាចាប់ផ្តើមដោយបឋមកថា %PDF។",
    ),
    use: T(
      "Use it to embed a PDF in an API request or JSON field; the header check catches renamed files.",
      "ប្រើដើម្បីបង្កប់ PDF ក្នុងសំណើ API ឬវាល JSON ការពិនិត្យបឋមកថាចាប់ឯកសារដែលប្តូរឈ្មោះ។",
    ),
    sampleFile: { name: "empty.pdf", type: "application/pdf", base64: SAMPLE.pdf },
  },
  "audio-to-base64": {
    kind: "audio",
    nameKh: "សំឡេងទៅ Base64",
    desc: T(
      "Encodes an audio file (MP3, WAV, OGG, FLAC, M4A ...) to Base64 for data URIs or API payloads.",
      "អ៊ិនកូដឯកសារសំឡេង (MP3 WAV OGG FLAC M4A ...) ទៅ Base64 សម្រាប់ data URI ឬ API។",
    ),
    use: T(
      "Use it for short sound effects embedded in a page; large audio makes huge text, so keep it small.",
      "ប្រើសម្រាប់សំឡេងខ្លីបង្កប់ក្នុងទំព័រ សំឡេងធំបង្កើតអត្ថបទធំ ដូច្នេះរក្សាវាតូច។",
    ),
    sampleFile: { name: "tone.wav", type: "audio/wav", base64: SAMPLE.wav },
  },
  "video-to-base64": {
    kind: "video",
    nameKh: "វីដេអូទៅ Base64",
    desc: T(
      "Encodes a video file (MP4, WebM, MOV, MKV ...) to Base64 in slices so the tab stays responsive.",
      "អ៊ិនកូដឯកសារវីដេអូ (MP4 WebM MOV MKV ...) ទៅ Base64 ជាចំណែក ដើម្បីកុំឲ្យផ្ទាំងគាំង។",
    ),
    use: T(
      "Use it only for tiny clips; a 16 MiB video becomes about 21 MB of text.",
      "ប្រើសម្រាប់តែឃ្លីបតូច វីដេអូ 16 MiB ក្លាយជាអត្ថបទប្រហែល 21 MB។",
    ),
    sampleFile: { name: "clip.mp4", type: "video/mp4", base64: SAMPLE.mp4 },
  },
  "svg-to-base64": {
    kind: "svg",
    nameKh: "SVG ទៅ Base64",
    desc: T(
      "Encodes an SVG file to Base64 and verifies it is SVG text. The SVG is never rendered or run.",
      "អ៊ិនកូដឯកសារ SVG ទៅ Base64 ហើយផ្ទៀងផ្ទាត់ថាជាអត្ថបទ SVG។ SVG មិនត្រូវបានបង្ហាញ ឬដំណើរការទេ។",
    ),
    use: T(
      "Use it to put an icon into a CSS url() or an img src; for a percent-encoded (smaller) form use the data URI generator.",
      "ប្រើដើម្បីដាក់អាយខុនក្នុង url() របស់ CSS ឬ src របស់ img ចំពោះទម្រង់ percent-encoded (តូចជាង) ប្រើ data URI generator។",
    ),
    sampleFile: { name: "dot.svg", type: "image/svg+xml", base64: SAMPLE.svg },
  },
  "font-to-base64": {
    kind: "font",
    nameKh: "ពុម្ពអក្សរទៅ Base64",
    desc: T(
      "Encodes a font (TTF, OTF, WOFF, WOFF2) to Base64 for an @font-face data URI.",
      "អ៊ិនកូដពុម្ពអក្សរ (TTF OTF WOFF WOFF2) ទៅ Base64 សម្រាប់ data URI របស់ @font-face។",
    ),
    use: T(
      "Use it to ship a small subsetted font inside a stylesheet; prefer WOFF2 for the smallest size.",
      "ប្រើដើម្បីដាក់ពុម្ពអក្សរតូចក្នុង stylesheet ហើយពេញចិត្ត WOFF2 សម្រាប់ទំហំតូចបំផុត។",
    ),
    sampleFile: { name: "font.ttf", type: "font/ttf", base64: SAMPLE.ttf },
  },
};

const FROM: Record<string, FromB64Meta> = {
  "base64-to-file": {
    kind: "file",
    nameKh: "Base64 ទៅឯកសារ",
    desc: T(
      "Decodes Base64 (or a data URI) back into a downloadable file with the detected type and extension.",
      "ឌីកូដ Base64 (ឬ data URI) ត្រឡប់ជាឯកសារទាញយកបាន ជាមួយប្រភេទ និងផ្នែកបន្ថែមដែលរកឃើញ។",
    ),
    use: T(
      "Pick this when you do not know what the Base64 contains; the siblings for image, PDF, audio ... warn when the type is wrong.",
      "ជ្រើសនេះនៅពេលអ្នកមិនដឹងថា Base64 មានអ្វី ឧបករណ៍ដែលជាប់ទាក់ទងសម្រាប់រូបភាព PDF សំឡេង ... ព្រមានពេលប្រភេទខុស។",
    ),
    sample: SAMPLE.txt,
  },
  "base64-to-image": {
    kind: "image",
    nameKh: "Base64 ទៅរូបភាព",
    desc: T(
      "Decodes Base64 into an image file, detecting PNG, JPEG, GIF, WebP and more from the magic bytes.",
      "ឌីកូដ Base64 ជាឯកសាររូបភាព ដោយរកឃើញ PNG JPEG GIF WebP ... ពី magic bytes។",
    ),
    use: T(
      "Use it to recover a picture from a pasted Base64 string or an <img src=data:...> value.",
      "ប្រើដើម្បីទាញយករូបភាពពីអក្សរ Base64 ឬតម្លៃ <img src=data:...>។",
    ),
    sample: SAMPLE.png,
  },
  "base64-to-pdf": {
    kind: "pdf",
    nameKh: "Base64 ទៅ PDF",
    desc: T(
      "Decodes Base64 into a PDF file and warns when the result does not start with %PDF.",
      "ឌីកូដ Base64 ជាឯកសារ PDF ហើយព្រមានពេលលទ្ធផលមិនចាប់ផ្តើមដោយ %PDF។",
    ),
    use: T(
      "Use it for PDF payloads returned by APIs as Base64; the header warning reveals truncated or wrong data.",
      "ប្រើសម្រាប់ PDF ដែល API ប្រគល់ជា Base64 ការព្រមានបឋមកថាបង្ហាញទិន្នន័យកាត់ ឬខុស។",
    ),
    sample: SAMPLE.pdf,
  },
  "base64-to-audio": {
    kind: "audio",
    nameKh: "Base64 ទៅសំឡេង",
    desc: T(
      "Decodes Base64 into an audio file (MP3, WAV, OGG, FLAC ...) with a correct extension and MIME type.",
      "ឌីកូដ Base64 ជាឯកសារសំឡេង (MP3 WAV OGG FLAC ...) ជាមួយផ្នែកបន្ថែម និង MIME ត្រឹមត្រូវ។",
    ),
    use: T("Use it to turn a stored audio blob back into a playable file.", "ប្រើដើម្បីបម្លែង audio blob ដែលបានរក្សាទុកត្រឡប់ជាឯកសារដែលអាចចាក់បាន។"),
    sample: SAMPLE.wav,
  },
  "base64-to-video": {
    kind: "video",
    nameKh: "Base64 ទៅវីដេអូ",
    desc: T(
      "Decodes Base64 into a video file (MP4, WebM, MOV ...) with the detected container type.",
      "ឌីកូដ Base64 ជាឯកសារវីដេអូ (MP4 WebM MOV ...) ជាមួយប្រភេទ container ដែលរកឃើញ។",
    ),
    use: T("Use it to recover a small clip from a data URI or JSON field.", "ប្រើដើម្បីទាញយកឃ្លីបតូចពី data URI ឬវាល JSON។"),
    sample: SAMPLE.mp4,
  },
  "base64-to-svg": {
    kind: "svg",
    nameKh: "Base64 ទៅ SVG",
    desc: T(
      "Decodes Base64 into SVG text and returns it as a file. The SVG is never rendered or executed here.",
      "ឌីកូដ Base64 ជាអត្ថបទ SVG ហើយប្រគល់ជាឯកសារ។ SVG មិនត្រូវបានបង្ហាញ ឬដំណើរការទេ។",
    ),
    use: T(
      "Use it to read or save the markup behind a data:image/svg+xml;base64 value safely.",
      "ប្រើដើម្បីអាន ឬរក្សាទុកកូដនៅពីក្រោមតម្លៃ data:image/svg+xml;base64 ដោយសុវត្ថិភាព។",
    ),
    sample: SAMPLE.svg,
  },
  "base64-to-font": {
    kind: "font",
    nameKh: "Base64 ទៅពុម្ពអក្សរ",
    desc: T(
      "Decodes Base64 into a font file (TTF, OTF, WOFF, WOFF2) and reports the detected format.",
      "ឌីកូដ Base64 ជាឯកសារពុម្ពអក្សរ (TTF OTF WOFF WOFF2) ហើយរាយការណ៍ទម្រង់ដែលរកឃើញ។",
    ),
    use: T(
      "Use it to extract a font embedded in a stylesheet's @font-face data URI.",
      "ប្រើដើម្បីទាញយកពុម្ពអក្សរដែលបង្កប់ក្នុង data URI របស់ @font-face។",
    ),
    sample: SAMPLE.ttf,
  },
};

/* ---------- hex and binary ---------- */

const SEP_SEPARATORS: Record<string, string> = { space: " ", none: "", colon: ":", comma: ", " };

function textDump(kind: "hex" | "binary"): EncTool {
  const isHex = kind === "hex";
  return fileTool(
    {
      nameKh: isHex ? "ឯកសារទៅ Hexadecimal" : "ឯកសារទៅ Binary",
      desc: isHex
        ? T(
            "Writes every byte of a file as two hexadecimal digits with a separator and line length of your choice.",
            "សរសេរបៃនីមួយៗនៃឯកសារជាខ្ទង់ hexadecimal ពីរ ជាមួយសញ្ញាបំបែក និងប្រវែងបន្ទាត់តាមជម្រើស។",
          )
        : T(
            "Writes every byte of a file as eight binary digits (0 and 1) with a separator and line length of your choice.",
            "សរសេរបៃនីមួយៗនៃឯកសារជាខ្ទង់គោលពីរ 8 (0 និង 1) ជាមួយសញ្ញាបំបែក និងប្រវែងបន្ទាត់តាមជម្រើស។",
          ),
      use: isHex
        ? T(
            "Use it to inspect or paste raw bytes; for a classic offset/ASCII dump use a hex dump tool, for compact text use Base64.",
            "ប្រើដើម្បីពិនិត្យ ឬបិទភ្ជាប់បៃដើម ចំពោះ hex dump ជាមួយ offset ប្រើឧបករណ៍ hex dump ចំពោះអត្ថបទបង្ហាប់ ប្រើ Base64។",
          )
        : T(
            "Use it for teaching or bit-level inspection of small files; output is 8-9 characters per byte, so keep files small.",
            "ប្រើសម្រាប់ការបង្រៀន ឬពិនិត្យកម្រិតប៊ីតនៃឯកសារតូច លទ្ធផល 8-9 តួអក្សរក្នុងមួយបៃ ដូច្នេះរក្សាឯកសារតូច។",
          ),
      options: [
        ...(isHex ? [bool("upper", false, ["Use upper-case digits (FF instead of ff).", "ប្រើខ្ទង់អក្សរធំ (FF ជំនួស ff)។"])] : []),
        sel("separator", isHex ? Object.keys(SEP_SEPARATORS) : ["space", "none", "comma"], isHex ? "space" : "space", [
          "Text placed between bytes.",
          "អត្ថបទដាក់រវាងបៃ។",
        ]),
        num("bytesPerLine", isHex ? 16 : 8, 0, 4096, ["Bytes per output line (0 = a single line).", "ចំនួនបៃក្នុងមួយបន្ទាត់ (0 = មួយបន្ទាត់)។"]),
      ],
      samples: [
        { file: { name: "hello.txt", type: "text/plain", base64: SAMPLE.txt } },
        {
          file: { name: "hello.txt", type: "text/plain", base64: SAMPLE.txt },
          options: isHex ? { upper: true, separator: "colon", bytesPerLine: 4 } : { separator: "none", bytesPerLine: 2 },
        },
      ],
      limits: [
        `Output is capped at ${formatSize(LIMITS.outputBytes)} of text, so ${isHex ? "about 10 MiB" : "about 3.5 MiB"} of file at most. Larger files get a clear error.`,
        `លទ្ធផលកំណត់ត្រឹមអត្ថបទ ${formatSize(LIMITS.outputBytes)} ដូច្នេះឯកសារធំបំផុត${isHex ? "ប្រហែល 10 MiB" : "ប្រហែល 3.5 MiB"}។ ឯកសារធំជាងនេះទទួលបានកំហុសច្បាស់លាស់។`,
      ],
    },
    (bytes, file, o) => {
      const sepName = o.choice("separator", Object.keys(SEP_SEPARATORS), "space");
      const sep = SEP_SEPARATORS[sepName];
      const per = isHex ? 2 : 8;
      capOutput(bytes.length * (per + sep.length) * 1.05, ["The hexadecimal text", "អត្ថបទ hexadecimal"]);
      const perLine = o.int("bytesPerLine", isHex ? 16 : 8, 0, 4096);
      const text = isHex ? hexEncode(bytes, sep, o.bool("upper"), perLine) : binaryEncode(bytes, sep, perLine);
      return textOut(text, `${safeFileName(baseName(file.name), "file")}.${isHex ? "hex" : "bin"}.txt`, {
        fileName: file.name,
        inputBytes: bytes.length,
        outputChars: text.length,
        bytesPerLine: perLine,
      });
    },
  );
}

function fromDump(kind: "hex" | "binary"): EncTool {
  const isHex = kind === "hex";
  const sample = isHex ? "68 65 6c 6c 6f 20 65 6e 63 6f 64 69 6e 67" : "01101000 01100101 01101100 01101100 01101111";
  return bigTextTool(
    {
      nameKh: isHex ? "Hexadecimal ទៅឯកសារ" : "Binary ទៅឯកសារ",
      desc: isHex
        ? T(
            "Turns hexadecimal digits (with optional spaces, 0x, \\x or colons) back into a file and detects its type.",
            "បម្លែងខ្ទង់ hexadecimal (ជាមួយចន្លោះ 0x \\x ឬ colon ជាជម្រើស) ត្រឡប់ជាឯកសារ ហើយរកប្រភេទរបស់វា។",
          )
        : T(
            "Turns groups of eight binary digits back into a file and detects its type.",
            "បម្លែងក្រុមខ្ទង់គោលពីរ 8 ត្រឡប់ជាឯកសារ ហើយរកប្រភេទរបស់វា។",
          ),
      use: isHex
        ? T(
            "Use it to rebuild a file from a pasted hex string, for example a payload copied from a debugger or packet capture.",
            "ប្រើដើម្បីបង្កើតឯកសារឡើងវិញពី hex ដែលបានបិទភ្ជាប់ ឧទាហរណ៍ payload ពី debugger ឬ packet capture។",
          )
        : T(
            "Use it to rebuild bytes from a 0/1 listing; every group must be exactly eight bits in total.",
            "ប្រើដើម្បីបង្កើតបៃឡើងវិញពីបញ្ជី 0/1 ចំនួនប៊ីតសរុបត្រូវជាពហុគុណនៃ 8។",
          ),
      options: [
        str("filename", "", [
          "Name of the downloaded file (empty = decoded.<detected extension>).",
          "ឈ្មោះឯកសារទាញយក (ទទេ = decoded.<ផ្នែកបន្ថែមដែលរកឃើញ>)។",
        ]),
      ],
      samples: [
        { input: sample },
        {
          input: isHex ? "0x25,0x50,0x44,0x46,0x2d,0x31,0x2e,0x34" : "00100101 01010000 01000100 01000110 00101101",
          options: { filename: "doc" },
        },
      ],
      limits: [
        "Decoded size is capped at 16 MiB. Separators and prefixes are ignored; any other character is reported with its position.",
        "ទំហំបន្ទាប់ពីឌីកូដកំណត់ត្រឹម 16 MiB។ សញ្ញាបំបែក និង prefix ត្រូវបានមិនអើពើ តួអក្សរផ្សេងត្រូវបានរាយការណ៍ជាមួយទីតាំង។",
      ],
    },
    (text, o) => {
      const bytes = isHex ? hexDecode(text) : binaryDecode(text);
      if (!bytes.length) return fail("EMPTY_INPUT", ["No bytes found in the input.", "រកមិនឃើញបៃក្នុងទិន្នន័យបញ្ចូលទេ។"]);
      const info = typeInfo(bytes, "file");
      const given = o.str("filename", "") ?? "";
      const filename = given
        ? safeFileName(given.includes(".") ? given : `${given}.${info.ext}`, `decoded.${info.ext}`)
        : `decoded.${info.ext}`;
      return binaryOut(bytes, filename, info.mime, {
        fileName: filename,
        outputBytes: bytes.length,
        mimeType: info.mime,
        detectedType: info.typeName || "unknown",
      });
    },
  );
}

const EXTRA: Record<string, EncTool> = {
  "file-to-hexadecimal": textDump("hex"),
  "hexadecimal-to-file": fromDump("hex"),
  "file-to-binary": textDump("binary"),
  "binary-to-file": fromDump("binary"),
};

export const FILE_TOOLS: Record<string, EncTool> = {
  ...Object.fromEntries(Object.entries(TO).map(([k, v]) => [k, toBase64(v)])),
  ...Object.fromEntries(Object.entries(FROM).map(([k, v]) => [k, fromBase64(v)])),
  ...EXTRA,
  ...DATA_URI_TOOLS,
  ...DETECT_TOOLS,
};
