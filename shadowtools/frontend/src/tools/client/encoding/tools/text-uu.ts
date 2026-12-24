/* uuencode and xxencode: classic 45-byte line encoders with begin/end framing. */
import type { Opts } from "../../shared/opts";
import { ERR, fail, type Pair } from "../core/errors";
import { bool, sel, str, textOut, textTool, type EncOption, type EncTool } from "../core/spec";
import { inputFormatOpt, modeOpt, outputFormatOpt, readBytes, writeBytes } from "./enc-common";

const XX_ALPHABET = "+-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const LINE_BYTES = 45;
const MAX_LINES = 2_000_000;

interface Flavor {
  name: string;
  /** Value 0-63 to character. */
  put: (v: number, o: Opts) => string;
  /** Character to value 0-63, or -1. */
  get: (c: string, o: Opts) => number;
}

const UU: Flavor = {
  name: "uuencode",
  put: (v, o) =>
    v === 0 ? (o.choice("zeroChar", ["backtick", "space"], "backtick") === "backtick" ? "`" : " ") : String.fromCharCode(32 + v),
  get: (c) => {
    const code = c.charCodeAt(0);
    return code >= 32 && code <= 96 ? (code - 32) & 63 : -1;
  },
};
const XX: Flavor = { name: "xxencode", put: (v) => XX_ALPHABET[v], get: (c) => XX_ALPHABET.indexOf(c) };

function encodeBody(bytes: Uint8Array, f: Flavor, o: Opts): string[] {
  const lines: string[] = [];
  for (let i = 0; i < bytes.length; i += LINE_BYTES) {
    const chunk = bytes.subarray(i, i + LINE_BYTES);
    let line = f.put(chunk.length, o);
    for (let j = 0; j < chunk.length; j += 3) {
      const a = chunk[j];
      const b = chunk[j + 1] ?? 0;
      const c = chunk[j + 2] ?? 0;
      line += f.put(a >> 2, o) + f.put(((a & 3) << 4) | (b >> 4), o) + f.put(((b & 15) << 2) | (c >> 6), o) + f.put(c & 63, o);
    }
    lines.push(line);
  }
  lines.push(f.put(0, o));
  return lines;
}

const BAD_NAME: Pair = [
  "The file name must be 1-255 printable characters without line breaks.",
  "ឈ្មោះឯកសារត្រូវមាន 1-255 តួអក្សរដែលអាចបោះពុម្ពបាន ដោយគ្មានការចុះបន្ទាត់។",
];

function header(o: Opts): { perm: string; name: string } {
  const perm = (o.str("permissions", "644") ?? "644").trim();
  if (!/^[0-7]{3,4}$/.test(perm)) fail("BAD_PERMISSIONS", ERR.badInput, { detail: "permissions must be 3 or 4 octal digits such as 644" });
  const name = (o.str("filename", "data.bin") ?? "data.bin").trim();
  if (!name || name.length > 255 || /[\u0000-\u001f\u007f]/.test(name)) fail("BAD_FILENAME", BAD_NAME);
  return { perm, name };
}

function runEncode(f: Flavor, text: string, o: Opts) {
  const bytes = readBytes(text, o);
  const body = encodeBody(bytes, f, o);
  let out: string;
  if (o.bool("header", true)) {
    const h = header(o);
    out = `begin ${h.perm} ${h.name}\n${body.join("\n")}\nend\n`;
  } else out = body.join("\n") + "\n";
  return textOut(out, `${f.name}.txt`, { inputBytes: bytes.length, lines: body.length, outputChars: out.length });
}

function runDecode(f: Flavor, text: string, o: Opts) {
  const strict = o.bool("strict", false);
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.length > MAX_LINES) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "2,000,000 lines" });
  let i = 0;
  while (i < lines.length && lines[i].trim() === "") i++;
  let perm: string | null = null;
  let name: string | null = null;
  const head = /^begin(-base64)?\s+([0-7]{3,4})\s+(.+)$/.exec(lines[i] ?? "");
  if (head) {
    if (head[1])
      fail("BEGIN_BASE64", [
        "This is a begin-base64 file, which is plain Base64 with a header. Use the Base64 decoder.",
        "នេះជាឯកសារ begin-base64 ដែលជា Base64 ធម្មតាមានបឋមកថា។ សូមប្រើឧបករណ៍ឌីកូដ Base64។",
      ]);
    perm = head[2];
    name = head[3].trim();
    i++;
  } else if (/^begin\b/.test(lines[i] ?? "")) fail("BAD_BEGIN", ERR.badInput, { detail: `the begin line must look like "begin 644 name"` });
  else if (o.bool("requireHeader", false)) fail("NO_BEGIN", ERR.badInput, { detail: "no begin line found" });
  const out: number[] = [];
  let sawEnd = false;
  let sawZero = false;
  let count = 0;
  for (; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === "end" && (sawZero || head || out.length)) {
      sawEnd = true;
      break;
    }
    if (raw === "" && !strict) continue;
    const n = f.get(raw[0] ?? " ", o);
    if (n < 0) fail("BAD_LINE", ERR.badChar, { char: JSON.stringify(raw[0] ?? ""), pos: `${i + 1}:1` });
    if (n === 0) {
      sawZero = true;
      continue;
    }
    if (strict && n > LINE_BYTES) fail("BAD_LINE", ERR.badInput, { detail: `line ${i + 1} announces ${n} bytes (limit ${LINE_BYTES})` });
    const need = Math.ceil(n / 3) * 4;
    const data = raw.slice(1);
    if (strict && data.length !== need)
      fail("BAD_LINE_LENGTH", ERR.badLength, { detail: `line ${i + 1} has ${data.length} data characters, expected ${need}` });
    const vals: number[] = [];
    for (let k = 0; k < need; k++) {
      const v = k < data.length ? f.get(data[k], o) : f === UU ? 0 : -1;
      if (v < 0)
        fail(
          "BAD_LINE",
          k < data.length ? ERR.badChar : ERR.badLength,
          k < data.length ? { char: JSON.stringify(data[k]), pos: `${i + 1}:${k + 2}` } : { detail: `line ${i + 1} is too short` },
        );
      vals.push(v);
    }
    const bytes: number[] = [];
    for (let k = 0; k < need; k += 4) {
      bytes.push(
        (vals[k] << 2) | (vals[k + 1] >> 4),
        ((vals[k + 1] & 15) << 4) | (vals[k + 2] >> 2),
        ((vals[k + 2] & 3) << 6) | vals[k + 3],
      );
    }
    out.push(...bytes.slice(0, n));
    count++;
    sawZero = false;
  }
  if (strict && !sawEnd) fail("NO_END", ERR.badInput, { detail: "the closing end line is missing" });
  const decoded = Uint8Array.from(out);
  return textOut(writeBytes(decoded, o), "decoded.txt", {
    filename: name ?? "",
    permissions: perm ?? "",
    dataLines: count,
    outputBytes: decoded.length,
    hasEnd: sawEnd,
  });
}

function make(f: Flavor, meta: Pick<EncTool, "nameKh" | "desc" | "use" | "limits" | "samples">, extra: EncOption[]): EncTool {
  return textTool(
    {
      ...meta,
      options: [
        modeOpt,
        inputFormatOpt(),
        outputFormatOpt(),
        str("filename", "data.bin", ["File name written in the begin line.", "ឈ្មោះឯកសារដែលសរសេរក្នុងបន្ទាត់ begin។"]),
        str("permissions", "644", [
          "Unix permissions (3-4 octal digits) written in the begin line.",
          "សិទ្ធិ Unix (3-4 ខ្ទង់គោលប្រាំបី) ដែលសរសេរក្នុងបន្ទាត់ begin។",
        ]),
        bool("header", true, [
          "Encode: write the begin and end lines (turn off for the bare data lines).",
          "អ៊ិនកូដ៖ សរសេរបន្ទាត់ begin និង end (បិទសម្រាប់បន្ទាត់ទិន្នន័យទទេ)។",
        ]),
        bool("requireHeader", false, [
          "Decode: fail when there is no begin line instead of reading bare data lines.",
          "ឌីកូដ៖ បរាជ័យពេលគ្មានបន្ទាត់ begin ជំនួសឲ្យការអានបន្ទាត់ទិន្នន័យទទេ។",
        ]),
        ...extra,
        bool("strict", false, [
          "Decode: require exact line lengths, at most 45 bytes per line and the closing end line.",
          "ឌីកូដ៖ តម្រូវប្រវែងបន្ទាត់ត្រឹមត្រូវ អតិបរមា 45 បៃក្នុងមួយបន្ទាត់ និងបន្ទាត់ end បិទ។",
        ]),
      ],
    },
    (text, o) => (o.choice("mode", ["encode", "decode"], "encode") === "encode" ? runEncode(f, text, o) : runDecode(f, text, o)),
  );
}

export const UU_TOOLS: Record<string, EncTool> = {
  "uuencoder-uudecoder": make(
    UU,
    {
      nameKh: "UUEncoder / UUDecoder",
      desc: [
        "Classic Unix uuencode: writes bytes as begin/end framed lines of up to 45 bytes (characters 32-96, backtick for zero) and decodes uuencoded text back to bytes.",
        "uuencode បុរាណរបស់ Unix៖ សរសេរបៃជាបន្ទាត់មានស៊ុម begin/end រហូតដល់ 45 បៃ (តួ 32-96 backtick សម្រាប់សូន្យ) ហើយឌីកូដអត្ថបទ uuencode ត្រឡប់ជាបៃ។",
      ],
      use: [
        "Use it for old Usenet and mail attachments and for output of the uuencode command. For the xx alphabet use XXEncoder; for modern text use Base64.",
        "ប្រើសម្រាប់ឯកសារភ្ជាប់ Usenet និងអ៊ីមែលចាស់ៗ និងលទ្ធផលពីពាក្យបញ្ជា uuencode។ សម្រាប់អក្ខរក្រម xx ប្រើ XXEncoder; សម្រាប់អត្ថបទទំនើប ប្រើ Base64។",
      ],
      samples: [
        { input: "Cat", options: { filename: "cat.txt" } },
        { input: "begin 600 note.bin\n#0V%T\n`\nend\n", options: { mode: "decode", strict: true } },
      ],
      limits: [
        "Decoded bytes are limited to 8 MiB. The alternative begin-base64 format is not uuencode and is rejected.",
        "បៃដែលបានឌីកូដកំណត់ត្រឹម 8 MiB។ ទម្រង់ begin-base64 មិនមែនជា uuencode ទេ ហើយត្រូវបានបដិសេធ។",
      ],
    },
    [
      sel("zeroChar", ["backtick", "space"], "backtick", [
        "Encode: character for the value 0 (backtick survives mail systems that trim spaces; space is the original form).",
        "អ៊ិនកូដ៖ តួសម្រាប់តម្លៃ 0 (backtick រួចផុតពីប្រព័ន្ធអ៊ីមែលដែលកាត់ដកឃ្លា; ដកឃ្លាជាទម្រង់ដើម)។",
      ]),
    ],
  ),
  "xxencoder-xxdecoder": make(
    XX,
    {
      nameKh: "XXEncoder / XXDecoder",
      desc: [
        "xxencode: like uuencode but with the mail-safe alphabet + - 0-9 A-Z a-z, so it survives EBCDIC and case-preserving gateways; encodes and decodes begin/end framed text.",
        "xxencode៖ ដូច uuencode ប៉ុន្តែប្រើអក្ខរក្រមសុវត្ថិភាពអ៊ីមែល + - 0-9 A-Z a-z ដូច្នេះរួចផុតពី EBCDIC និងច្រកដែលរក្សាអក្សរធំតូច; អ៊ិនកូដ និងឌីកូដអត្ថបទមានស៊ុម begin/end។",
      ],
      use: [
        "Use it for xxencoded files from old archives. For the classic uuencode alphabet use UUEncoder.",
        "ប្រើសម្រាប់ឯកសារ xxencode ពីបណ្ណសារចាស់ៗ។ សម្រាប់អក្ខរក្រម uuencode បុរាណ ប្រើ UUEncoder។",
      ],
      samples: [
        { input: "Cat", options: { filename: "cat.txt" } },
        { input: "begin 644 cat.txt\n1Eq3o\n+\nend\n", options: { mode: "decode", strict: true } },
      ],
      limits: ["Decoded bytes are limited to 8 MiB.", "បៃដែលបានឌីកូដកំណត់ត្រឹម 8 MiB។"],
    },
    [],
  ),
};
