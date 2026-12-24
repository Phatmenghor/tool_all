/* UUID Conversion (28 tools total: 12 textual/binary/hex tools here + 16 Base/Integer/Byte/SQL/v1-v6/ByteOrder tools in uuid-convert-more.ts). */
import type { Opts } from "../../shared/opts";
import { fromHex, toHex } from "../core/bytes";
import { fail } from "../core/errors";
import { readList } from "../core/listops";
import { defineTool, hyphensOpt, inputOpt, out, sel, upperOpt, type IdTool } from "../core/spec";
import { formatUuid, parseUuid, type Uuid } from "../core/uuid";
import { uuidConvertMoreTools } from "./uuid-convert-more";

const inOpt = inputOpt();
const SAMPLE_A = "5df41881-3aed-3515-88a7-2f4a814cf09e";
const SAMPLE_B = "017f22e2-79b0-7cc3-98c4-dc0c0c07398f";

const formatOut = (o: Opts, list: readonly Uuid[]) =>
  list.map((u) => formatUuid(u, { upper: o.bool("uppercase", false), hyphens: o.bool("hyphens", true) }));
const parseUuids = (text: string): Uuid[] => readList(text).map((line) => parseUuid(line).bytes);

const GUID_FORMATS = ["B", "D", "N", "P", "X"] as const;
type GuidFmt = (typeof GUID_FORMATS)[number];

function formatGuid(u: Uuid, f: GuidFmt, upper: boolean): string {
  const h = toHex(u);
  const d = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  let s = d;
  if (f === "N") s = h;
  else if (f === "B") s = `{${d}}`;
  else if (f === "P") s = `(${d})`;
  else if (f === "X") {
    const pair = (i: number) => `0x${h.slice(i, i + 2)}`;
    s = `{0x${h.slice(0, 8)},0x${h.slice(8, 12)},0x${h.slice(12, 16)},{${[16, 18, 20, 22, 24, 26, 28, 30].map(pair).join(",")}}}`;
  }
  return upper ? s.toUpperCase().replace(/0X/g, "0x") : s;
}

/** Parses Microsoft GUID formats D, N, B ({...}), P ((...)) and X ({0x...,0x...,0x...,{0x..,...}}). */
function parseGuid(raw: string): Uuid {
  const s = raw.trim();
  if (/^\(.*\)$/.test(s)) return parseUuid(s.slice(1, -1)).bytes;
  const x = /^\{\s*0x([0-9a-fA-F]{1,8})\s*,\s*0x([0-9a-fA-F]{1,4})\s*,\s*0x([0-9a-fA-F]{1,4})\s*,\s*\{\s*([^}]+)\s*\}\s*\}$/i.exec(s);
  if (x) {
    const tail = x[4].split(",").map((p) => p.trim());
    if (tail.length !== 8) fail("invalidUuid", { value: raw.slice(0, 60) });
    let tailHex = "";
    for (const part of tail) {
      const m = /^0x([0-9a-fA-F]{1,2})$/i.exec(part);
      if (!m) fail("invalidUuid", { value: raw.slice(0, 60) });
      tailHex += m[1].padStart(2, "0");
    }
    const hex = x[1].padStart(8, "0") + x[2].padStart(4, "0") + x[3].padStart(4, "0") + tailHex;
    return fromHex(hex);
  }
  return parseUuid(s).bytes;
}

function bytesToBits(u: Uuid, grouping: "none" | "byte" | "field"): string {
  const byteBits = [...u].map((b) => b.toString(2).padStart(8, "0"));
  if (grouping === "byte") return byteBits.join(" ");
  const all = byteBits.join("");
  if (grouping === "field") return `${all.slice(0, 32)}-${all.slice(32, 48)}-${all.slice(48, 64)}-${all.slice(64, 80)}-${all.slice(80)}`;
  return all;
}

function bitsToBytes(line: string): Uuid {
  const clean = line
    .trim()
    .replace(/^0b/i, "")
    .replace(/[\s_-]+/g, "");
  if (clean.length !== 128 || !/^[01]{128}$/.test(clean)) fail("invalidLength");
  const outBytes = new Uint8Array(16);
  for (let i = 0; i < 16; i += 1) outBytes[i] = parseInt(clean.slice(i * 8, i * 8 + 8), 2);
  return outBytes;
}

function parseHexLine(line: string): Uuid {
  let s = line.trim();
  if (/^0x/i.test(s)) s = s.slice(2);
  s = s.replace(/\\x/gi, "").replace(/[\s:_-]+/g, "");
  if (s.length !== 32 || !/^[0-9a-fA-F]{32}$/.test(s)) fail("invalidHex");
  return fromHex(s);
}

const caseConvert = (o: Opts, text: string, upper: boolean) => {
  const keep = o.bool("preserveFormat", true);
  const list = readList(text).map((line) => {
    const p = parseUuid(line);
    if (!keep) return formatUuid(p.bytes, { upper });
    return formatUuid(p.bytes, { upper, hyphens: p.form !== "compact", braces: p.form === "braced", urn: p.form === "urn" });
  });
  return out(list.join("\n"), "uuids.txt", { count: list.length, case: upper ? "upper" : "lower" });
};

export const uuidConvertTools: Record<string, IdTool> = {
  "uuid-to-uppercase": defineTool({
    nameKh: "បម្លែង UUID ទៅអក្សរធំ",
    overview: [
      "Converts every UUID line to uppercase hexadecimal letters (A-F) while validating the UUID syntax.",
      "បម្លែងបន្ទាត់ UUID នីមួយៗទៅអក្សរ hex ធំ (A-F) ព្រមទាំងផ្ទៀងផ្ទាត់វាក្យសម្ព័ន្ធ UUID។",
    ],
    use: [
      "you feed UUIDs into Windows, Oracle or legacy APIs that expect uppercase hex digits.",
      "អ្នកបញ្ចូល UUID ទៅ Windows, Oracle ឬ API ចាស់ដែលរំពឹងខ្ទង់ hex អក្សរធំ។",
    ],
    limit: [
      "RFC 9562 recommends lowercase on output; uppercase is valid on input but breaks case-sensitive string equality if mixed with lowercase values.",
      "RFC 9562 ណែនាំអក្សរតូចសម្រាប់លទ្ធផល; អក្សរធំត្រឹមត្រូវពេលបញ្ចូល ប៉ុន្តែអាចធ្វើឱ្យការប្រៀបធៀបអត្ថបទប្រកាន់អក្សរធំតូចខុសគ្នា។",
    ],
    input: true,
    options: [inOpt, { name: "preserveFormat", type: "boolean", default: true }],
    samples: [{ input: SAMPLE_A }, { input: `{${SAMPLE_A}}\n${SAMPLE_B.replace(/-/g, "")}`, preserveFormat: false }],
    related: ["uuid-to-lowercase", "uuid-format-checker", "uuid-to-guid"],
    refs: ["rfc9562"],
    run: (o, text) => caseConvert(o, text, true),
  }),
  "uuid-to-lowercase": defineTool({
    nameKh: "បម្លែង UUID ទៅអក្សរតូច",
    overview: [
      "Converts every UUID line to RFC 9562 canonical lowercase hexadecimal letters (a-f) after validating syntax.",
      "បម្លែងបន្ទាត់ UUID នីមួយៗទៅអក្សរ hex តូចស្តង់ដារ RFC 9562 (a-f) បន្ទាប់ពីផ្ទៀងផ្ទាត់វាក្យសម្ព័ន្ធ។",
    ],
    use: [
      "you normalise mixed-case or uppercase UUIDs before indexing, hashing or comparing strings.",
      "អ្នកធ្វើឱ្យ UUID អក្សរចម្រុះ ឬអក្សរធំទៅជាស្តង់ដារមុនដាក់ index ហាស ឬប្រៀបធៀបអត្ថបទ។",
    ],
    limit: [
      "Changes letter case only; turn off preserveFormat if you also want to normalise braced, URN or compact forms to standard 8-4-4-4-12.",
      "ប្តូរតែអក្សរធំតូច; បិទ preserveFormat ប្រសិនបើចង់បម្លែងទម្រង់វង់ក្រចក URN ឬបង្រួមទៅ 8-4-4-4-12 ស្តង់ដារផងដែរ។",
    ],
    input: true,
    options: [inOpt, { name: "preserveFormat", type: "boolean", default: true }],
    samples: [
      { input: SAMPLE_A.toUpperCase() },
      { input: `{${SAMPLE_A.toUpperCase()}}\nURN:UUID:${SAMPLE_B.toUpperCase()}`, preserveFormat: false },
    ],
    related: ["uuid-to-uppercase", "uuid-format-checker", "compact-uuid-to-standard-format"],
    refs: ["rfc9562"],
    run: (o, text) => caseConvert(o, text, false),
  }),
  "uuid-to-compact-format": defineTool({
    nameKh: "បម្លែង UUID ទៅទម្រង់បង្រួម",
    overview: [
      "Strips hyphens, braces and urn:uuid: wrappers to produce the 32-character compact hexadecimal form of each UUID.",
      "លុបសញ្ញាដក វង់ក្រចក និង urn:uuid: ដើម្បីផ្តល់ទម្រង់ hex បង្រួម ៣២ តួនៃ UUID នីមួយៗ។",
    ],
    use: [
      "you store UUIDs in 32-character fields, filenames or .NET 'N' format without punctuation.",
      "អ្នករក្សាទុក UUID ក្នុងវាល ៣២ តួ ឈ្មោះឯកសារ ឬទម្រង់ .NET 'N' គ្មានសញ្ញាវណ្ណយុត្តិ។",
    ],
    limit: [
      "Compact hex is 32 bytes as ASCII text; a native UUID or BINARY(16) database column still uses half the space (16 bytes).",
      "Hex បង្រួមមាន ៣២ បៃជាអត្ថបទ ASCII; ជួរ UUID ឬ BINARY(16) ដើមនៅតែប្រើទំហំត្រឹមពាក់កណ្តាល (១៦ បៃ)។",
    ],
    input: true,
    options: [inOpt, upperOpt],
    samples: [{ input: SAMPLE_A }, { input: `{${SAMPLE_A}}\nurn:uuid:${SAMPLE_B}`, uppercase: true }],
    related: ["compact-uuid-to-standard-format", "uuid-to-hexadecimal", "uuid-to-base64url"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const upper = o.bool("uppercase", false);
      const list = parseUuids(text).map((u) => formatUuid(u, { upper, hyphens: false }));
      return out(list.join("\n"), "uuids-compact.txt", { count: list.length });
    },
  }),
  "compact-uuid-to-standard-format": defineTool({
    nameKh: "បម្លែង UUID បង្រួមទៅទម្រង់ស្តង់ដារ",
    overview: [
      "Inserts the 8-4-4-4-12 hyphens into 32-digit compact UUIDs (also accepts braced and URN inputs) to emit standard RFC 9562 text.",
      "បញ្ចូលសញ្ញាដក 8-4-4-4-12 ទៅក្នុង UUID បង្រួម ៣២ ខ្ទង់ (ទទួលទម្រង់វង់ក្រចក និង URN ផងដែរ) ដើម្បីផ្តល់អត្ថបទ RFC 9562 ស្តង់ដារ។",
    ],
    use: [
      "you turn 32-character hex strings from MySQL HEX(), Oracle RAW or logs back into standard hyphenated UUIDs.",
      "អ្នកបម្លែងខ្សែអក្សរ hex ៣២ តួពី MySQL HEX() Oracle RAW ឬកំណត់ហេតុត្រឡប់ទៅ UUID មានសញ្ញាដកស្តង់ដារ។",
    ],
    limit: [
      "Validates 32 hexadecimal digits only; it does not check whether the bytes came from a mixed-endian store.",
      "ផ្ទៀងផ្ទាត់តែខ្ទង់ hex ៣២ ប៉ុណ្ណោះ; វាមិនពិនិត្យថាបៃមកពីប្រព័ន្ធ mixed-endian ឬអត់ទេ។",
    ],
    input: true,
    options: [inOpt, upperOpt],
    samples: [
      { input: "5df418813aed351588a72f4a814cf09e" },
      { input: "5DF418813AED351588A72F4A814CF09E\n017F22E279B07CC398C4DC0C0C07398F", uppercase: true },
    ],
    related: ["uuid-to-compact-format", "uuid-format-checker", "uuid-validator"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const upper = o.bool("uppercase", false);
      const list = parseUuids(text).map((u) => formatUuid(u, { upper, hyphens: true }));
      return out(list.join("\n"), "uuids.txt", { count: list.length });
    },
  }),
  "uuid-to-urn": defineTool({
    nameKh: "បម្លែង UUID ទៅ URN",
    overview: [
      "Formats each UUID as an RFC 9562 Uniform Resource Name (`urn:uuid:<8-4-4-4-12>`).",
      "ធ្វើទ្រង់ទ្រាយ UUID នីមួយៗជា Uniform Resource Name តាម RFC 9562 (`urn:uuid:<8-4-4-4-12>`)។",
    ],
    use: [
      "you need globally unique URN identifiers for XML namespaces, Atom feeds, SAML assertions or RDF graphs.",
      "អ្នកត្រូវការលេខសម្គាល់ URN សម្រាប់ XML namespace, Atom feed, SAML ឬ RDF។",
    ],
    limit: [
      "A UUID URN is a name syntax, not a network location; it does not resolve over HTTP or DNS.",
      "UUID URN គ្រាន់តែជាវាក្យសម្ព័ន្ធឈ្មោះ មិនមែនទីតាំងបណ្តាញទេ; វាមិនអាចដោះស្រាយតាម HTTP ឬ DNS ឡើយ។",
    ],
    input: true,
    options: [inOpt, upperOpt],
    samples: [{ input: SAMPLE_A }, { input: `${SAMPLE_A}\n${SAMPLE_B}`, uppercase: true }],
    related: ["urn-to-uuid", "uuid-to-guid", "uuid-format-checker"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const upper = o.bool("uppercase", false);
      const list = parseUuids(text).map((u) => formatUuid(u, { upper, urn: true }));
      return out(list.join("\n"), "uuids-urn.txt", { count: list.length });
    },
  }),
  "urn-to-uuid": defineTool({
    nameKh: "បម្លែង URN ទៅ UUID",
    overview: [
      "Strips the `urn:uuid:` prefix from UUID URNs and outputs clean standard or compact UUIDs.",
      "ដកបុព្វបទ `urn:uuid:` ចេញពី UUID URN ហើយបញ្ចេញ UUID ស្តង់ដារ ឬបង្រួមស្អាត។",
    ],
    use: [
      "you extract raw UUID keys from XML documents, Atom entry IDs or JSON-LD resources.",
      "អ្នកស្រង់គន្លឹះ UUID ឆៅពីឯកសារ XML, Atom entry ID ឬធនធាន JSON-LD។",
    ],
    limit: [
      "By default every line must start with `urn:uuid:` (case-insensitive); disable requireUrn to accept mixed plain and URN lines.",
      "តាមលំនាំដើម បន្ទាត់នីមួយៗត្រូវចាប់ផ្តើមដោយ `urn:uuid:` (មិនប្រកាន់អក្សរធំតូច); បិទ requireUrn ដើម្បីទទួលបន្ទាត់ចម្រុះ។",
    ],
    input: true,
    options: [inOpt, { name: "requireUrn", type: "boolean", default: true }, upperOpt, hyphensOpt],
    samples: [{ input: `urn:uuid:${SAMPLE_A}` }, { input: `URN:UUID:${SAMPLE_A}\nurn:uuid:${SAMPLE_B}`, uppercase: true, hyphens: false }],
    related: ["uuid-to-urn", "uuid-validator", "uuid-inspector"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const req = o.bool("requireUrn", true);
      const list = readList(text).map((line) => {
        const p = parseUuid(line);
        if (req && p.form !== "urn") fail("invalidFormat");
        return p.bytes;
      });
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length });
    },
  }),
  "uuid-to-guid": defineTool({
    nameKh: "បម្លែង UUID ទៅ GUID",
    overview: [
      "Formats RFC 9562 UUIDs into Microsoft .NET / Windows GUID string formats: B (`{...}`), D, N, P (`(...)`) or X (`{0x...,{...}}`).",
      "ធ្វើទ្រង់ទ្រាយ UUID តាម RFC 9562 ទៅទម្រង់ខ្សែអក្សរ GUID របស់ Microsoft .NET / Windows៖ B (`{...}`), D, N, P (`(...)`) ឬ X (`{0x...,{...}}`)។",
    ],
    use: [
      "you paste UUIDs into Windows Registry keys, COM/IDL headers, C# constants or PowerShell scripts.",
      "អ្នកបិទភ្ជាប់ UUID ទៅក្នុង Windows Registry, COM/IDL, តម្លៃថេរ C# ឬស្គ្រីប PowerShell។",
    ],
    limit: [
      "Textual GUIDs display the same hex digits as RFC 9562 UUIDs; only binary serialisation differs (use UUID Byte Order Converter for raw .NET/SQL Server bytes).",
      "GUID ជាអត្ថបទបង្ហាញខ្ទង់ hex ដូច RFC 9562 UUID; ខុសគ្នាតែការសរសេរជា binary ប៉ុណ្ណោះ (ប្រើឧបករណ៍បម្លែងលំដាប់បៃសម្រាប់បៃ .NET/SQL Server)។",
    ],
    input: true,
    options: [inOpt, sel("format", GUID_FORMATS, "B"), upperOpt],
    samples: [
      { input: SAMPLE_A, format: "B", uppercase: true },
      { input: SAMPLE_A, format: "X" },
    ],
    related: ["guid-to-uuid", "guid-generator", "uuid-byte-order-converter"],
    refs: ["guid", "rfc9562"],
    run: (o, text) => {
      const f = o.choice("format", GUID_FORMATS, "B");
      const upper = o.bool("uppercase", false);
      const list = parseUuids(text).map((u) => formatGuid(u, f, upper));
      return out(list.join("\n"), "guids.txt", { count: list.length, format: f });
    },
  }),
  "guid-to-uuid": defineTool({
    nameKh: "បម្លែង GUID ទៅ UUID",
    overview: [
      "Parses Microsoft GUID text in D, N, B (`{...}`), P (`(...)`) or X (`{0x...,{...}}`) format into canonical RFC 9562 UUIDs.",
      "ញែកអត្ថបទ Microsoft GUID ក្នុងទម្រង់ D, N, B (`{...}`), P (`(...)`) ឬ X (`{0x...,{...}}`) ទៅជា UUID RFC 9562 ស្តង់ដារ។",
    ],
    use: [
      "you normalise Windows Registry, C++ DEFINE_GUID or .NET GUID strings into standard lowercase UUIDs.",
      "អ្នកធ្វើឱ្យខ្សែអក្សរ Windows Registry, C++ DEFINE_GUID ឬ .NET GUID ទៅជា UUID អក្សរតូចស្តង់ដារ។",
    ],
    limit: [
      "Converts textual GUID representations without swapping bytes; if you have raw mixed-endian bytes from Guid.ToByteArray(), use Byte Array to UUID with Microsoft byte order.",
      "បម្លែងទម្រង់អត្ថបទ GUID ដោយមិនប្តូរលំដាប់បៃ; ប្រសិនបើមានបៃឆៅពី Guid.ToByteArray() សូមប្រើ Byte Array to UUID ជាមួយលំដាប់បៃ Microsoft។",
    ],
    input: true,
    options: [inOpt, upperOpt, hyphensOpt],
    samples: [
      { input: `{${SAMPLE_A.toUpperCase()}}\n(${SAMPLE_B})` },
      { input: "{0x5df41881,0x3aed,0x3515,{0x88,0xa7,0x2f,0x4a,0x81,0x4c,0xf0,0x9e}}" },
    ],
    related: ["uuid-to-guid", "guid-reference", "uuid-inspector"],
    refs: ["guid", "rfc9562"],
    run: (o, text) => {
      const list = readList(text).map(parseGuid);
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length });
    },
  }),
  "uuid-to-binary": defineTool({
    nameKh: "បម្លែង UUID ទៅប្រព័ន្ធគោលពីរ",
    overview: [
      "Converts each 128-bit UUID into 128 binary bits (`0` and `1`), ungrouped, space-separated per byte or hyphenated by UUID field.",
      "បម្លែង UUID ១២៨ ប៊ីតនីមួយៗទៅ ១២៨ ប៊ីតគោលពីរ (`0` និង `1`) គ្មានក្រុម ខណ្ឌតាមបៃ ឬខណ្ឌតាមវាល UUID។",
    ],
    use: [
      "you inspect the exact version nibble (bits 48-51), variant bits (bits 64-65) or timestamp bit layout.",
      "អ្នកពិនិត្យប៊ីតកំណែ (ប៊ីត ៤៨-៥១) ប៊ីត variant (ប៊ីត ៦៤-៦៥) ឬរចនាសម្ព័ន្ធប៊ីតពេលវេលា។",
    ],
    limit: [
      "Binary text is 128+ characters per UUID and meant for inspection and learning, not storage.",
      "អត្ថបទគោលពីរមាន ១២៨+ តួអក្សរក្នុងមួយ UUID ហើយសម្រាប់ពិនិត្យ និងរៀនប៉ុណ្ណោះ មិនមែនសម្រាប់រក្សាទុកទេ។",
    ],
    input: true,
    options: [inOpt, sel("grouping", ["byte", "field", "none"], "byte")],
    samples: [{ input: SAMPLE_A }, { input: SAMPLE_B, grouping: "field" }],
    related: ["binary-to-uuid", "uuid-parser", "uuid-to-hexadecimal"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const grouping = o.choice("grouping", ["byte", "field", "none"] as const, "byte");
      const list = parseUuids(text).map((u) => bytesToBits(u, grouping));
      return out(list.join("\n"), "uuids-binary.txt", { count: list.length, grouping, bits: 128 });
    },
  }),
  "binary-to-uuid": defineTool({
    nameKh: "បម្លែងប្រព័ន្ធគោលពីរទៅ UUID",
    overview: [
      "Parses 128-bit binary strings (ignoring spaces, underscores, hyphens and optional `0b` prefix) back into canonical UUIDs.",
      "ញែកខ្សែអក្សរគោលពីរ ១២៨ ប៊ីត (មិនគិតចន្លោះ សញ្ញាគូសក្រោម សញ្ញាដក និងបុព្វបទ `0b`) ត្រឡប់ទៅ UUID ស្តង់ដារ។",
    ],
    use: [
      "you assemble a custom RFC 9562 UUID from bit fields or verify hand-crafted bitmasks.",
      "អ្នកផ្គុំ UUID RFC 9562 ផ្ទាល់ខ្លួនពីវាលប៊ីត ឬផ្ទៀងផ្ទាត់ bitmask ដែលបង្កើតដោយដៃ។",
    ],
    limit: [
      "Each line must contain exactly 128 binary digits (`0` or `1`); shorter or longer bit strings are rejected.",
      "បន្ទាត់នីមួយៗត្រូវមានខ្ទង់គោលពីរ (`0` ឬ `1`) ១២៨ ខ្ទង់ពិតប្រាកដ; ខ្សែប៊ីតខ្លី ឬវែងជាងត្រូវបានបដិសេធ។",
    ],
    input: true,
    options: [inOpt, upperOpt, hyphensOpt],
    samples: [
      {
        input:
          "01011101 11110100 00011000 10000001 00111010 11101101 00110101 00010101 10001000 10100111 00101111 01001010 10000001 01001100 11110000 10011110",
      },
      {
        input:
          "00000000000000000000000000000000-0000000000000000-0000000000000000-0000000000000000-000000000000000000000000000000000000000000000000",
        uppercase: true,
      },
    ],
    related: ["uuid-to-binary", "uuid-inspector", "uuid-validator"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const list = readList(text).map(bitsToBytes);
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length });
    },
  }),
  "uuid-to-hexadecimal": defineTool({
    nameKh: "បម្លែង UUID ទៅ Hexadecimal",
    overview: [
      "Converts each UUID to hexadecimal: plain 32 hex digits, `0x`-prefixed, `\\x`-escaped or space-separated byte pairs.",
      "បម្លែង UUID នីមួយៗទៅ hexadecimal៖ ៣២ ខ្ទង់ hex ធម្មតា, មានបុព្វបទ `0x`, មាន `\\x` ឬខណ្ឌគូបៃដោយចន្លោះ។",
    ],
    use: [
      "you paste 16-byte hex literals into shell scripts, packet tools, hex editors or database queries.",
      "អ្នកបិទភ្ជាប់តម្លៃ hex ១៦ បៃទៅក្នុងស្គ្រីប shell ឧបករណ៍ packet កម្មវិធីកែ hex ឬសំណួរមូលដ្ឋានទិន្នន័យ។",
    ],
    limit: [
      "Outputs RFC 9562 big-endian byte order; use UUID Byte Order Converter if you need Microsoft mixed-endian hex.",
      "បញ្ចេញលំដាប់បៃ RFC 9562 big-endian; ប្រើឧបករណ៍បម្លែងលំដាប់បៃ ប្រសិនបើត្រូវការ hex លំដាប់ Microsoft mixed-endian។",
    ],
    input: true,
    options: [inOpt, sel("style", ["plain", "0x", "escaped", "spaced"], "0x"), upperOpt],
    samples: [{ input: SAMPLE_A }, { input: SAMPLE_A, style: "spaced", uppercase: true }],
    related: ["hexadecimal-to-uuid", "uuid-to-compact-format", "uuid-to-sql-binary"],
    refs: ["rfc9562", "rfc4648"],
    run: (o, text) => {
      const style = o.choice("style", ["plain", "0x", "escaped", "spaced"] as const, "0x");
      const upper = o.bool("uppercase", false);
      const list = parseUuids(text).map((u) => {
        const h = toHex(u, upper);
        if (style === "plain") return h;
        if (style === "0x") return `0x${h}`;
        const pairs = h.match(/../g)!;
        return style === "escaped" ? pairs.map((p) => `\\x${p}`).join("") : pairs.join(" ");
      });
      return out(list.join("\n"), "uuids-hex.txt", { count: list.length, style });
    },
  }),
  "hexadecimal-to-uuid": defineTool({
    nameKh: "បម្លែង Hexadecimal ទៅ UUID",
    overview: [
      "Parses 16-byte hexadecimal strings (`0x...`, `\\x..`, spaced, colon-separated or plain 32 hex digits) back into canonical UUIDs.",
      "ញែកខ្សែអក្សរ hexadecimal ១៦ បៃ (`0x...`, `\\x..`, ខណ្ឌចន្លោះ, ខណ្ឌសញ្ញាចុចពីរ ឬ ៣២ ខ្ទង់ hex ធម្មតា) ត្រឡប់ទៅ UUID ស្តង់ដារ។",
    ],
    use: [
      "you turn hex dumps, debugger memory views or 0x literals into standard UUID strings.",
      "អ្នកបម្លែង hex dump ទិដ្ឋភាពអង្គចងចាំ debugger ឬតម្លៃ 0x ទៅជាខ្សែអក្សរ UUID ស្តង់ដារ។",
    ],
    limit: [
      "Input must contain exactly 32 hexadecimal digits (16 bytes) after stripping prefixes and separators.",
      "ទិន្នន័យបញ្ចូលត្រូវមានខ្ទង់ hex ៣២ ពិតប្រាកដ (១៦ បៃ) បន្ទាប់ពីលុបបុព្វបទ និងសញ្ញាខណ្ឌ។",
    ],
    input: true,
    options: [inOpt, upperOpt, hyphensOpt],
    samples: [
      { input: "0x5df418813aed351588a72f4a814cf09e" },
      { input: "5d f4 18 81 3a ed 35 15 88 a7 2f 4a 81 4c f0 9e", uppercase: true },
    ],
    related: ["uuid-to-hexadecimal", "compact-uuid-to-standard-format", "sql-binary-to-uuid"],
    refs: ["rfc9562", "rfc4648"],
    run: (o, text) => {
      const list = readList(text).map(parseHexLine);
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length });
    },
  }),
  ...uuidConvertMoreTools,
};
