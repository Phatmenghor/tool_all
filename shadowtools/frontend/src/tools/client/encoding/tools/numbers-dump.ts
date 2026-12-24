/* Binary Data Viewer, Hexadecimal Viewer, Hex Dump Generator (xxd, hexdump -C, od) and Hex Dump Decoder. */
import { LIMITS, checkBytes, shannonEntropy, toHex, utf8Lossy } from "../core/bytes";
import { encodeBase } from "../core/base-codecs";
import { ERR, fail, type Pair } from "../core/errors";
import { parseBytes, type ByteFormat } from "../core/io";
import { binaryOut, bool, num, sel, str, textOut, textTool, type EncOption, type EncTool } from "../core/spec";
import { charsetOpt, decodeBytes, parseByteTokens, type Charset } from "./numbers-shared";

const T = (en: string, kh: string): Pair => [en, kh];

const INPUT_FORMATS = ["hex", "base64", "base64url", "utf8", "latin1", "binary", "decimal", "octal"] as const;
const inputFormatOpt = (def: ByteFormat): EncOption =>
  sel(
    "inputFormat",
    INPUT_FORMATS,
    def,
    T(
      "How the input is written: hex, Base64, text (UTF-8 or Latin-1), binary, decimal or octal bytes.",
      "របៀបសរសេរទិន្នន័យបញ្ចូល៖ hex, Base64, អត្ថបទ (UTF-8 ឬ Latin-1) បៃគោលពីរ ទសភាគ ឬ octal។",
    ),
  );

function readInput(text: string, fmt: ByteFormat): Uint8Array {
  const bytes = parseBytes(text, fmt);
  checkBytes(bytes.length);
  return bytes;
}

const printable = (b: number): boolean => b >= 0x20 && b <= 0x7e;
const asciiOf = (chunk: Uint8Array, dot = "."): string => Array.from(chunk, (b) => (printable(b) ? String.fromCharCode(b) : dot)).join("");

/* ---------------------------------------------------------------- generators */

export type DumpStyle = "xxd" | "hexdump" | "od" | "xxd-plain";

export interface DumpOptions {
  style: DumpStyle;
  width: number;
  group: number;
  upper: boolean;
  start: number;
  ascii: boolean;
  squeeze: boolean;
  odOffset: "hex" | "decimal" | "octal";
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

/** Dumps bytes in the exact layout of xxd, hexdump -C or GNU od -t x1z (and xxd -p). */
export function hexDump(bytes: Uint8Array, o: DumpOptions): string {
  const w = o.width;
  const h = (v: number): string => (o.upper ? v.toString(16).toUpperCase() : v.toString(16)).padStart(2, "0");
  const off = (n: number, digits: number, radix = 16): string => {
    const s = n.toString(radix).padStart(digits, "0");
    return o.upper && radix === 16 ? s.toUpperCase() : s;
  };
  if (bytes.length === 0) return "";
  if (o.style === "xxd-plain") {
    const lines: string[] = [];
    for (let i = 0; i < bytes.length; i += w) lines.push(Array.from(bytes.subarray(i, i + w), h).join(""));
    return lines.join("\n");
  }
  const lines: string[] = [];
  let prev: Uint8Array | null = null;
  let squeezed = false;
  for (let i = 0; i < bytes.length; i += w) {
    const chunk = bytes.subarray(i, i + w);
    const at = o.start + i;
    if (o.style !== "xxd" && o.squeeze && prev && sameBytes(prev, chunk)) {
      if (!squeezed) lines.push("*");
      squeezed = true;
      continue;
    }
    squeezed = false;
    prev = chunk;
    if (o.style === "xxd") {
      let hex = "";
      const g = o.group === 0 ? w : o.group;
      for (let j = 0; j < w; j++) {
        hex += j < chunk.length ? h(chunk[j]) : "  ";
        if ((j + 1) % g === 0) hex += " ";
      }
      if (w % g !== 0) hex += " ";
      lines.push(o.ascii ? `${off(at, 8)}: ${hex} ${asciiOf(chunk)}` : `${off(at, 8)}: ${hex}`.trimEnd());
    } else if (o.style === "hexdump") {
      let hex = "";
      for (let j = 0; j < w; j++) {
        hex += j < chunk.length ? `${h(chunk[j])} ` : "   ";
        if (w % 2 === 0 && j === w / 2 - 1) hex += " ";
      }
      lines.push(o.ascii ? `${off(at, 8)}  ${hex} |${asciiOf(chunk)}|` : `${off(at, 8)}  ${hex}`.trimEnd());
    } else {
      const [radix, digits] = o.odOffset === "hex" ? [16, 6] : o.odOffset === "decimal" ? [10, 7] : [8, 7];
      let hex = "";
      for (let j = 0; j < w; j++) hex += j < chunk.length ? ` ${h(chunk[j])}` : "   ";
      lines.push(o.ascii ? `${off(at, digits, radix)}${hex}  >${asciiOf(chunk)}<` : `${off(at, digits, radix)}${hex}`.trimEnd());
    }
  }
  if (o.style === "hexdump") lines.push(off(o.start + bytes.length, 8));
  else if (o.style === "od") {
    const [radix, digits] = o.odOffset === "hex" ? [16, 6] : o.odOffset === "decimal" ? [10, 7] : [8, 7];
    lines.push(off(o.start + bytes.length, digits, radix));
  }
  return lines.join("\n");
}

const STYLE_DEFAULT_GROUP: Record<DumpStyle, number> = { xxd: 2, hexdump: 1, od: 1, "xxd-plain": 1 };

const hexDumpGenerator: EncTool = textTool(
  {
    nameKh: "កម្មវិធីបង្កើត Hex Dump",
    desc: T(
      "Produces a hex dump of text or bytes in the exact layout of xxd, hexdump -C or GNU od (-A x -t x1z), or plain xxd -p, with width, grouping, upper case and offset options.",
      "បង្កើត hex dump នៃអត្ថបទ ឬបៃតាមប្លង់ពិតប្រាកដរបស់ xxd, hexdump -C ឬ GNU od (-A x -t x1z) ឬ xxd -p ធម្មតា ជាមួយជម្រើសទទឹង ការដាក់ក្រុម អក្សរធំ និង offset។",
    ),
    use: T(
      "Use it when you need output that matches a Unix tool, for a bug report, a test fixture or documentation. To only read and inspect data use Hexadecimal Viewer; to turn a dump back into bytes use Hex Dump Decoder.",
      "ប្រើនៅពេលអ្នកត្រូវការលទ្ធផលដែលត្រូវនឹងឧបករណ៍ Unix សម្រាប់របាយការណ៍បញ្ហា test fixture ឬឯកសារ។ ដើម្បីអាន និងពិនិត្យទិន្នន័យ ប្រើ Hexadecimal Viewer ហើយដើម្បីប្តូរ dump ត្រឡប់ជាបៃវិញ ប្រើ Hex Dump Decoder។",
    ),
    limits: T(
      "Up to 8 MiB of bytes. The od style prints single bytes (no -t x2 words); duplicate-line squeezing (*) follows hexdump and od, not xxd.",
      "រហូតដល់ 8 MiB នៃបៃ។ ស្ទីល od បោះពុម្ពបៃតែមួយ (គ្មានពាក្យ -t x2) ហើយការបង្រួមបន្ទាត់ស្ទួន (*) ធ្វើតាម hexdump និង od មិនមែន xxd ទេ។",
    ),
    samples: [
      { input: "Hello world\n", options: { inputFormat: "utf8" } },
      { input: "48 65 6c 6c 6f 00 ff 10 41 42 43 44 45", options: { style: "hexdump", width: 8, uppercase: true, startOffset: 256 } },
    ],
    options: [
      inputFormatOpt("utf8"),
      sel(
        "style",
        ["xxd", "hexdump", "od", "xxd-plain"],
        "xxd",
        T("Dump layout: xxd, hexdump -C, GNU od -A x -t x1z or xxd -p.", "ប្លង់ dump៖ xxd, hexdump -C, GNU od -A x -t x1z ឬ xxd -p។"),
      ),
      num("width", 16, 1, 256, T("Bytes per line (xxd -c; the real xxd -p uses 30).", "បៃក្នុងមួយបន្ទាត់ (xxd -c; xxd -p ពិតប្រើ 30)។")),
      num(
        "group",
        -1,
        -1,
        64,
        T(
          "xxd only: bytes per group (-g); -1 uses the default of 2, 0 means no spaces.",
          "xxd តែប៉ុណ្ណោះ៖ បៃក្នុងមួយក្រុម (-g) -1 ប្រើលំនាំដើម 2 ហើយ 0 មានន័យថាគ្មានចន្លោះ។",
        ),
      ),
      bool("uppercase", false, T("Use capital letters in hex digits and offsets (xxd -u).", "ប្រើអក្សរធំក្នុងខ្ទង់ hex និង offset (xxd -u)។")),
      num("startOffset", 0, 0, 0xffffffff, T("Number added to the printed offsets (xxd -o).", "លេខបូកបន្ថែមលើ offset ដែលបោះពុម្ព (xxd -o)។")),
      bool("ascii", true, T("Show the ASCII column.", "បង្ហាញជួរ ASCII។")),
      bool("squeeze", true, T("hexdump and od: replace repeated lines with *.", "hexdump និង od៖ ជំនួសបន្ទាត់ដដែលៗដោយ *។")),
      sel(
        "odOffset",
        ["hex", "decimal", "octal"],
        "hex",
        T("od only: radix of the offsets (-A x, d or o).", "od តែប៉ុណ្ណោះ៖ គោលនៃ offset (-A x, d ឬ o)។"),
      ),
    ],
  },
  (text, o) => {
    const bytes = readInput(text, o.choice("inputFormat", INPUT_FORMATS, "utf8"));
    const style = o.choice("style", ["xxd", "hexdump", "od", "xxd-plain"] as const, "xxd");
    const widthRaw = o.int("width", 16, 1, 256);
    const rawGroup = o.int("group", -1, -1, 64);
    const dump = hexDump(bytes, {
      style,
      width: widthRaw,
      group: rawGroup < 0 ? STYLE_DEFAULT_GROUP[style] : rawGroup,
      upper: o.bool("uppercase", false),
      start: o.int("startOffset", 0, 0, 0xffffffff),
      ascii: o.bool("ascii", true),
      squeeze: o.bool("squeeze", true),
      odOffset: o.choice("odOffset", ["hex", "decimal", "octal"] as const, "hex"),
    });
    return textOut(dump, "hexdump.txt", { bytes: bytes.length, lines: dump === "" ? 0 : dump.split("\n").length, style });
  },
);

/* ---------------------------------------------------------------- decoder */

const HEX_AREA = /^[0-9a-fA-F]+(?: [0-9a-fA-F]+)*/;

interface DumpLine {
  offset: number | null;
  bytes: number[];
  star?: boolean;
}

function tokensToBytes(area: string, lineNo: number): number[] {
  const out: number[] = [];
  for (const t of area.split(/\s+/).filter(Boolean)) {
    if (!/^(?:[0-9a-fA-F]{2})+$/.test(t)) {
      fail("BAD_DUMP_LINE", ['Line {n}: "{t}" is not a hex byte (two digits each).', 'បន្ទាត់ {n}៖ "{t}" មិនមែនជាបៃ hex ទេ (ពីរខ្ទង់ក្នុងមួយ)។'], {
        n: lineNo,
        t: t.slice(0, 20),
      });
    }
    for (let i = 0; i < t.length; i += 2) out.push(parseInt(t.slice(i, i + 2), 16));
  }
  return out;
}

function parseLine(line: string, fmt: "xxd" | "hexdump" | "od", n: number, offBase: number): DumpLine {
  const bad = (): never =>
    fail("BAD_DUMP_LINE", ['Line {n} is not a valid {fmt} dump line: "{t}".', 'បន្ទាត់ {n} មិនមែនជាបន្ទាត់ dump {fmt} ត្រឹមត្រូវទេ៖ "{t}"។'], {
      n,
      fmt,
      t: line.slice(0, 50),
    });
  if (line.trim() === "*") return { offset: null, bytes: [], star: true };
  if (fmt === "xxd") {
    const m = /^([0-9a-fA-F]+):(?: (.*))?$/.exec(line);
    if (!m) return bad();
    const rest = m[2] ?? "";
    const area = HEX_AREA.exec(rest.trimStart());
    if (!area) return { offset: parseInt(m[1], 16), bytes: [] };
    const after = rest.trimStart().slice(area[0].length);
    if (after !== "" && !/^ {2}/.test(after) && after.trim() !== "") return bad();
    return { offset: parseInt(m[1], 16), bytes: tokensToBytes(area[0], n) };
  }
  if (fmt === "hexdump") {
    const m = /^([0-9a-fA-F]+)(?:\s{2}(.*))?$/.exec(line.trimEnd());
    if (!m) return bad();
    const left = (m[2] ?? "").split("|")[0];
    return { offset: parseInt(m[1], 16), bytes: tokensToBytes(left, n) };
  }
  const m = /^([0-9a-fA-F]+)(?: (.*))?$/.exec(line.trimEnd());
  if (!m) return bad();
  const left = (m[2] ?? "").split(">")[0];
  const offset = offBase === 16 ? parseInt(m[1], 16) : /^[0-9]+$/.test(m[1]) ? parseInt(m[1], offBase) : NaN;
  if (Number.isNaN(offset)) return bad();
  return { offset, bytes: tokensToBytes(left, n) };
}

/** Parses an xxd, hexdump -C, od or plain hex dump back into bytes (offsets and the ASCII gutter are ignored but checked). */
export function parseHexDump(
  text: string,
  format: "auto" | "xxd" | "hexdump" | "od" | "plain",
  odBase: number,
  checkOffsets: boolean,
): { bytes: Uint8Array; format: string } {
  const lines = text.split(/\r?\n/);
  const first = lines.find((l) => l.trim() !== "" && l.trim() !== "*") ?? "";
  let fmt = format;
  if (fmt === "auto") {
    if (/^\s*[0-9a-fA-F]+:(\s|$)/.test(first)) fmt = "xxd";
    else if (/^[0-9a-fA-F]{6,}\s{2}[0-9a-fA-F]{2}(\s|$)/.test(first)) fmt = "hexdump";
    else if (/^[0-9a-fA-F]{6,}( [0-9a-fA-F]{2})+/.test(first)) fmt = "od";
    else fmt = "plain";
  }
  if (fmt === "plain") return { bytes: parseByteTokens(text, "hex"), format: "plain" };
  const out: number[] = [];
  let last: number[] = [];
  let squeezed = false;
  let base: number | null = null;
  lines.forEach((raw, idx) => {
    const n = idx + 1;
    if (raw.trim() === "") return;
    const p = parseLine(raw, fmt, n, odBase);
    if (p.star) {
      if (last.length === 0)
        fail("BAD_DUMP_LINE", ["Line {n}: * has no previous line to repeat.", "បន្ទាត់ {n}៖ * គ្មានបន្ទាត់មុនដើម្បីធ្វើឡើងវិញ។"], { n });
      squeezed = true;
      return;
    }
    if (p.offset !== null) {
      if (base === null) base = p.offset;
      const expected = out.length + base;
      if (squeezed) {
        const gap = p.offset - expected;
        if (gap < 0 || gap % last.length !== 0) {
          fail(
            "BAD_OFFSET",
            [
              "Line {n}: offset {o} cannot be reached by repeating the previous line (expected {e}).",
              "បន្ទាត់ {n}៖ មិនអាចទៅដល់ offset {o} ដោយធ្វើបន្ទាត់មុនឡើងវិញទេ (រំពឹង {e})។",
            ],
            { n, o: p.offset.toString(16), e: expected.toString(16) },
          );
        }
        if (out.length + gap > LIMITS.inputBytes) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "8 MiB" });
        for (let k = 0; k < gap / last.length; k++) out.push(...last);
        squeezed = false;
      } else if (checkOffsets && p.offset !== expected) {
        fail(
          "BAD_OFFSET",
          [
            "Line {n}: offset {o} does not match the {e} bytes decoded so far (expected {x}).",
            "បន្ទាត់ {n}៖ offset {o} មិនត្រូវនឹងបៃ {e} ដែលបានឌីកូដរួចទេ (រំពឹង {x})។",
          ],
          { n, o: p.offset.toString(16), e: out.length, x: expected.toString(16) },
        );
      }
    }
    if (p.bytes.length) {
      out.push(...p.bytes);
      last = p.bytes;
    }
    if (out.length > LIMITS.inputBytes) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "8 MiB" });
  });
  if (squeezed)
    fail("BAD_DUMP_LINE", [
      "The dump ends right after a * line, so the repeated length is unknown.",
      "dump បញ្ចប់ភ្លាមបន្ទាប់ពីបន្ទាត់ * ដូច្នេះមិនដឹងប្រវែងដែលធ្វើឡើងវិញទេ។",
    ]);
  if (out.length === 0) fail("EMPTY_INPUT", ERR.empty);
  return { bytes: Uint8Array.from(out), format: fmt };
}

const hexDumpDecoder: EncTool = textTool(
  {
    nameKh: "កម្មវិធីឌីកូដ Hex Dump",
    desc: T(
      "Parses an xxd, hexdump -C, od or plain hex dump back into bytes, ignoring offsets and the ASCII column, expanding * repeats and validating every line.",
      "វិភាគ hex dump របស់ xxd, hexdump -C, od ឬ hex ធម្មតា ត្រឡប់ជាបៃ ដោយមិនអើពើ offset និងជួរ ASCII ពង្រីក * ដែលធ្វើឡើងវិញ និងផ្ទៀងផ្ទាត់គ្រប់បន្ទាត់។",
    ),
    use: T(
      "Use it to recover binary data from a pasted dump (a log, bug report or tutorial). To create a dump use Hex Dump Generator; for a bare hex string use Hexadecimal to Byte Array.",
      "ប្រើដើម្បីស្តារទិន្នន័យគោលពីរពី dump ដែលបានបិទភ្ជាប់ (log របាយការណ៍បញ្ហា ឬមេរៀន)។ ដើម្បីបង្កើត dump ប្រើ Hex Dump Generator ហើយសម្រាប់ខ្សែ hex ទទេ ប្រើ Hexadecimal to Byte Array។",
    ),
    limits: T(
      "Strict: a malformed line, an offset that does not match the decoded length or a * line that cannot be expanded is an error with the line number. od offsets default to hexadecimal. Up to 8 MiB of bytes.",
      "តឹងរ៉ឹង៖ បន្ទាត់មិនត្រឹមត្រូវ offset ដែលមិនត្រូវនឹងប្រវែងឌីកូដ ឬបន្ទាត់ * ដែលមិនអាចពង្រីកបានជាកំហុសជាមួយលេខបន្ទាត់។ offset របស់ od លំនាំដើមជា hexadecimal។ រហូតដល់ 8 MiB នៃបៃ។",
    ),
    samples: [
      { input: "00000000: 4865 6c6c 6f20 776f 726c 640a            Hello world.", options: { output: "text" } },
      {
        input:
          "00000000  48 65 6c 6c 6f 00 00 00  00 00 00 00 00 00 00 00  |Hello...........|\n*\n00000030  21                                                |!|\n00000031",
        options: { format: "hexdump", output: "base64" },
      },
    ],
    options: [
      sel(
        "format",
        ["auto", "xxd", "hexdump", "od", "plain"],
        "auto",
        T("Dump format; auto detects xxd, hexdump -C and od from the first line.", "ទម្រង់ dump auto រកឃើញ xxd, hexdump -C និង od ពីបន្ទាត់ទីមួយ។"),
      ),
      sel(
        "output",
        ["hex", "base64", "text", "file"],
        "hex",
        T(
          "Result as spaced hex, Base64, decoded text or a downloadable binary file.",
          "លទ្ធផលជា hex មានចន្លោះ Base64 អត្ថបទដែលបានឌីកូដ ឬឯកសារគោលពីរដែលអាចទាញយក។",
        ),
      ),
      charsetOpt(),
      bool(
        "checkOffsets",
        true,
        T("Fail when a line offset does not continue from the previous bytes.", "បរាជ័យនៅពេល offset បន្ទាត់មិនបន្តពីបៃមុន។"),
      ),
      sel(
        "odOffset",
        ["hex", "decimal", "octal"],
        "hex",
        T("od only: radix of the offsets (-A x, d or o).", "od តែប៉ុណ្ណោះ៖ គោលនៃ offset (-A x, d ឬ o)។"),
      ),
    ],
  },
  (text, o) => {
    const odBase = { hex: 16, decimal: 10, octal: 8 }[o.choice("odOffset", ["hex", "decimal", "octal"] as const, "hex")];
    const { bytes, format } = parseHexDump(
      text,
      o.choice("format", ["auto", "xxd", "hexdump", "od", "plain"] as const, "auto"),
      odBase,
      o.bool("checkOffsets", true),
    );
    const out = o.choice("output", ["hex", "base64", "text", "file"] as const, "hex");
    const meta = { bytes: bytes.length, format };
    if (out === "file") return binaryOut(bytes, "dump.bin", "application/octet-stream", meta);
    if (out === "base64") return textOut(encodeBase("base64", bytes), "dump.base64.txt", meta);
    if (out === "text")
      return textOut(
        decodeBytes(bytes, o.choice("charset", ["utf8", "ascii", "latin1", "utf16le", "utf16be"] as const, "utf8") as Charset),
        "dump.txt",
        meta,
      );
    return textOut(toHex(bytes, " "), "dump.hex.txt", meta);
  },
);

/* ---------------------------------------------------------------- viewers */

const MAX_VIEW_ROWS = 4096;

function typed(bytes: Uint8Array): Record<string, string> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Record<string, string> = {};
  if (bytes.length >= 2) {
    out.uint16BE = String(dv.getUint16(0, false));
    out.uint16LE = String(dv.getUint16(0, true));
    out.int16BE = String(dv.getInt16(0, false));
    out.int16LE = String(dv.getInt16(0, true));
  }
  if (bytes.length >= 4) {
    out.uint32BE = String(dv.getUint32(0, false));
    out.uint32LE = String(dv.getUint32(0, true));
    out.int32BE = String(dv.getInt32(0, false));
    out.int32LE = String(dv.getInt32(0, true));
    out.float32BE = String(dv.getFloat32(0, false));
    out.float32LE = String(dv.getFloat32(0, true));
  }
  if (bytes.length >= 8) {
    out.uint64BE = dv.getBigUint64(0, false).toString();
    out.uint64LE = dv.getBigUint64(0, true).toString();
    out.int64BE = dv.getBigInt64(0, false).toString();
    out.int64LE = dv.getBigInt64(0, true).toString();
    out.float64BE = String(dv.getFloat64(0, false));
    out.float64LE = String(dv.getFloat64(0, true));
  }
  return out;
}

const binaryDataViewer: EncTool = textTool(
  {
    nameKh: "កម្មវិធីមើលទិន្នន័យគោលពីរ",
    desc: T(
      "Shows bytes (from hex, Base64, text ...) as an offset, hex, binary and ASCII table, reads the first bytes as big and little-endian integers and floats, and reports byte statistics.",
      "បង្ហាញបៃ (ពី hex, Base64, អត្ថបទ ...) ជាតារាង offset, hex, គោលពីរ និង ASCII អានបៃដំបូងជាចំនួនគត់ និង float បែប big និង little-endian និងរាយការណ៍ស្ថិតិបៃ។",
    ),
    use: T(
      "Use it to inspect an unknown blob: see each byte in binary, how a header would read in either endianness, entropy and the most common bytes. For a classic 16-wide hex view with highlighted control characters use Hexadecimal Viewer.",
      "ប្រើដើម្បីពិនិត្យ blob ដែលមិនស្គាល់៖ មើលបៃនីមួយៗជាគោលពីរ របៀបដែល header អានក្នុង endianness ទាំងពីរ entropy និងបៃទូទៅបំផុត។ សម្រាប់ទិដ្ឋភាព hex ទទឹង 16 បែបបុរាណដែលបន្លិចតួអក្សរបញ្ជា ប្រើ Hexadecimal Viewer។",
    ),
    limits: T(
      "Up to 8 MiB of bytes; the table shows at most 4,096 rows (set by maxRows) and the endian view reads the first 2, 4 and 8 bytes only.",
      "រហូតដល់ 8 MiB នៃបៃ តារាងបង្ហាញយ៉ាងច្រើន 4,096 ជួរ (កំណត់ដោយ maxRows) ហើយទិដ្ឋភាព endian អានតែ 2, 4 និង 8 បៃដំបូង។",
    ),
    samples: [
      { input: "48 65 6c 6c 6f 21 00 ff 3f 80 00 00" },
      { input: "SGVsbG8gd29ybGQh", options: { inputFormat: "base64", rowWidth: 4, maxRows: 2 } },
    ],
    options: [
      inputFormatOpt("hex"),
      num("rowWidth", 8, 1, 32, T("Bytes per table row.", "បៃក្នុងមួយជួរតារាង។")),
      num("maxRows", 256, 1, MAX_VIEW_ROWS, T("Maximum number of table rows to show.", "ចំនួនជួរតារាងអតិបរមាដែលត្រូវបង្ហាញ។")),
    ],
  },
  (text, o) => {
    const bytes = readInput(text, o.choice("inputFormat", INPUT_FORMATS, "hex"));
    const width = o.int("rowWidth", 8, 1, 32);
    const maxRows = o.int("maxRows", 256, 1, MAX_VIEW_ROWS);
    const counts = new Array<number>(256).fill(0);
    for (const b of bytes) counts[b]++;
    const top = counts
      .map((count, byte) => ({ byte, count }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count || a.byte - b.byte)
      .slice(0, 8)
      .map((x) => ({
        byte: `0x${x.byte.toString(16).padStart(2, "0")}`,
        char: printable(x.byte) ? String.fromCharCode(x.byte) : "",
        count: x.count,
        percent: Math.round((x.count / bytes.length) * 10000) / 100,
      }));
    const rows: { offset: string; hex: string; binary: string; ascii: string }[] = [];
    for (let i = 0; i < bytes.length && rows.length < maxRows; i += width) {
      const chunk = bytes.subarray(i, i + width);
      rows.push({
        offset: i.toString(16).padStart(8, "0"),
        hex: toHex(chunk, " "),
        binary: Array.from(chunk, (b) => b.toString(2).padStart(8, "0")).join(" "),
        ascii: asciiOf(chunk),
      });
    }
    return {
      byteCount: bytes.length,
      distinctBytes: counts.filter(Boolean).length,
      entropyBitsPerByte: Math.round(shannonEntropy(bytes) * 1000) / 1000,
      printableBytes: bytes.filter(printable).length,
      zeroBytes: counts[0],
      highBitBytes: bytes.filter((b) => b > 127).length,
      validUtf8: (() => {
        try {
          new TextDecoder("utf-8", { fatal: true }).decode(bytes);
          return true;
        } catch {
          return false;
        }
      })(),
      textPreview: utf8Lossy(bytes.subarray(0, 64)).replace(/[\u0000-\u001f\u007f]/g, "."),
      ...typed(bytes),
      rowsShown: rows.length,
      truncated: rows.length * width < bytes.length,
      mostCommonBytes: top,
      rows,
    };
  },
);

const hexViewer: EncTool = textTool(
  {
    nameKh: "កម្មវិធីមើល Hexadecimal",
    desc: T(
      "Shows bytes as a classic hex and ASCII view (offset, hex bytes, text gutter) with non-printable bytes highlighted by a marker character and listed by offset.",
      "បង្ហាញបៃជាទិដ្ឋភាព hex និង ASCII បែបបុរាណ (offset បៃ hex ជួរអក្សរ) ដោយបន្លិចបៃមិនអាចបោះពុម្ពបានដោយតួសម្គាល់ ហើយរាយតាម offset។",
    ),
    use: T(
      "Use it to read data and spot control or binary bytes inside text. To produce output identical to xxd or hexdump use Hex Dump Generator; for endian and statistics use Binary Data Viewer.",
      "ប្រើដើម្បីអានទិន្នន័យ និងរកឃើញបៃបញ្ជា ឬគោលពីរនៅក្នុងអត្ថបទ។ ដើម្បីបង្កើតលទ្ធផលដូចគ្នានឹង xxd ឬ hexdump ប្រើ Hex Dump Generator ហើយសម្រាប់ endian និងស្ថិតិប្រើ Binary Data Viewer។",
    ),
    limits: T(
      "Up to 8 MiB of bytes; the view shows at most 4,096 rows and lists the first 200 non-printable offsets.",
      "រហូតដល់ 8 MiB នៃបៃ ទិដ្ឋភាពបង្ហាញយ៉ាងច្រើន 4,096 ជួរ ហើយរាយ offset មិនអាចបោះពុម្ពបាន 200 ដំបូង។",
    ),
    samples: [
      { input: "Hello\tWorld\u0000!\n", options: { inputFormat: "utf8" } },
      { input: "48656c6c6f00ff", options: { width: 8, marker: "·", uppercase: true } },
    ],
    options: [
      inputFormatOpt("hex"),
      num("width", 16, 1, 64, T("Bytes per row.", "បៃក្នុងមួយជួរ។")),
      str("marker", ".", T("Character shown in the text gutter for non-printable bytes.", "តួអក្សរដែលបង្ហាញក្នុងជួរអក្សរសម្រាប់បៃមិនអាចបោះពុម្ពបាន។")),
      bool("uppercase", false, T("Use capital letters A-F.", "ប្រើអក្សរធំ A-F។")),
      num("maxRows", 512, 1, MAX_VIEW_ROWS, T("Maximum number of rows to show.", "ចំនួនជួរអតិបរមាដែលត្រូវបង្ហាញ។")),
    ],
  },
  (text, o) => {
    const bytes = readInput(text, o.choice("inputFormat", INPUT_FORMATS, "hex"));
    const width = o.int("width", 16, 1, 64);
    const marker = Array.from(o.str("marker", ".") ?? ".")[0] ?? ".";
    const upper = o.bool("uppercase", false);
    const maxRows = o.int("maxRows", 512, 1, MAX_VIEW_ROWS);
    const rows: { offset: string; hex: string; ascii: string; nonPrintable: number }[] = [];
    const bad: string[] = [];
    let nonPrintable = 0;
    for (let i = 0; i < bytes.length; i += width) {
      const chunk = bytes.subarray(i, i + width);
      let np = 0;
      chunk.forEach((b, j) => {
        if (!printable(b)) {
          np++;
          if (bad.length < 200) bad.push(`${(i + j).toString(16).padStart(8, "0")}:${b.toString(16).padStart(2, "0")}`);
        }
      });
      nonPrintable += np;
      if (rows.length < maxRows) {
        const hex = toHex(chunk, " ", upper);
        rows.push({
          offset: i.toString(16).padStart(8, "0"),
          hex: hex.padEnd(width * 3 - 1, " "),
          ascii: asciiOf(chunk, marker),
          nonPrintable: np,
        });
      }
    }
    return {
      byteCount: bytes.length,
      nonPrintableCount: nonPrintable,
      nonPrintablePercent: bytes.length ? Math.round((nonPrintable / bytes.length) * 10000) / 100 : 0,
      width,
      rowsShown: rows.length,
      truncated: rows.length * width < bytes.length,
      nonPrintableOffsets: bad,
      rows,
    };
  },
);

export const DUMP_TOOLS: Record<string, EncTool> = {
  "binary-data-viewer": binaryDataViewer,
  "hexadecimal-viewer": hexViewer,
  "hex-dump-generator": hexDumpGenerator,
  "hex-dump-decoder": hexDumpDecoder,
};
