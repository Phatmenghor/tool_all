/* UUID Conversion (part 2, 16 tools): Base64, Base64URL, Base58, Base62 (reusing Encoding base codecs), Integer, Byte Array,
 * SQL Binary, UUID v1 <-> v6, and Byte Order conversion. */
import { decodeBase, encodeBase } from "../../encoding/core/base-codecs";
import type { Opts } from "../../shared/opts";
import { bigToBytes, bytesToBig, fromHex, toHex } from "../core/bytes";
import { fail } from "../core/errors";
import { readList } from "../core/listops";
import { defineTool, hyphensOpt, inputOpt, out, sel, upperOpt, type IdOption, type IdTool } from "../core/spec";
import { buildV1, buildV6, formatUuid, gregorianTimestamp, parseUuid, variantOf, versionOf, type Uuid } from "../core/uuid";
import { mysqlSwap, mysqlUnswap } from "./database-sql";

const inOpt = inputOpt();
const SAMPLE_A = "5df41881-3aed-3515-88a7-2f4a814cf09e";
const SAMPLE_B = "017f22e2-79b0-7cc3-98c4-dc0c0c07398f";
const SAMPLE_V1 = "c232ab00-9414-11ec-b3c8-9f6bdeced846";
const SAMPLE_V6 = "1ec9414c-232a-6b00-b3c8-9f6bdeced846";
const TWO_128 = 1n << 128n;
const TWO_127 = 1n << 127n;

export type ByteOrder = "standard" | "microsoft" | "mysql-swap" | "little-endian";
const BYTE_ORDERS = ["standard", "microsoft", "mysql-swap", "little-endian"] as const;

/** Reorders 16 UUID bytes from RFC 9562 big-endian to the requested wire/storage order. */
export function toByteOrder(b: Uuid, order: ByteOrder): Uint8Array {
  const c = Uint8Array.from(b);
  if (order === "standard") return c;
  if (order === "microsoft") {
    c.subarray(0, 4).reverse();
    c.subarray(4, 6).reverse();
    c.subarray(6, 8).reverse();
    return c;
  }
  if (order === "mysql-swap") return mysqlSwap(c);
  return c.reverse();
}

/** Reorders 16 bytes from the given wire/storage order back to RFC 9562 big-endian. */
export function fromByteOrder(b: Uint8Array, order: ByteOrder): Uuid {
  if (b.length !== 16) fail("invalidLength");
  if (order === "mysql-swap") return mysqlUnswap(b);
  return toByteOrder(b, order); // standard, microsoft, and little-endian are self-inverse involutions
}

const byteOrderOpt: IdOption = sel("byteOrder", BYTE_ORDERS, "standard");
const formatOut = (o: Opts, list: readonly Uuid[]) =>
  list.map((u) => formatUuid(u, { upper: o.bool("uppercase", false), hyphens: o.bool("hyphens", true) }));
const parseUuids = (text: string): Uuid[] => readList(text).map((line) => parseUuid(line).bytes);

function padTo16(raw: Uint8Array): Uint8Array {
  if (raw.length > 16) fail("invalidLength");
  if (raw.length === 16) return raw;
  const padded = new Uint8Array(16);
  padded.set(raw, 16 - raw.length);
  return padded;
}

const SQL_DIALECTS = ["mysql", "postgresql", "sqlserver", "oracle", "sqlite", "standard"] as const;
type SqlBinDialect = (typeof SQL_DIALECTS)[number];

function encodeSqlBinary(u: Uuid, dialect: SqlBinDialect, mysqlTimeSwap: boolean): string {
  if (dialect === "mysql") {
    const bytes = mysqlTimeSwap ? mysqlSwap(u) : u;
    return `0x${toHex(bytes, true)}`;
  }
  if (dialect === "postgresql") return `'\\x${toHex(u)}'::bytea`;
  if (dialect === "sqlserver") return `0x${toHex(toByteOrder(u, "microsoft"), true)}`;
  if (dialect === "oracle") return `HEXTORAW('${toHex(u, true)}')`;
  return `X'${toHex(u, true)}'`;
}

function decodeSqlBinary(line: string, order: ByteOrder): Uuid {
  let s = line.trim().replace(/;$/, "").trim();
  const bytea = /^'\\x([0-9a-fA-F]+)'(?:::\s*bytea)?$/i.exec(s);
  const hextoraw = /^(?:HEXTORAW|UNHEX)\(\s*'([0-9a-fA-F]+)'\s*\)$/i.exec(s);
  const xlit = /^X'([0-9a-fA-F]+)'$/i.exec(s);
  const zeroX = /^0x([0-9a-fA-F]+)$/i.exec(s);
  if (bytea) s = bytea[1];
  else if (hextoraw) s = hextoraw[1];
  else if (xlit) s = xlit[1];
  else if (zeroX) s = zeroX[1];
  else fail("invalidFormat");
  if (s.length !== 32) fail("invalidLength");
  return fromByteOrder(fromHex(s), order);
}

function parseByteArrayLine(line: string): Uint8Array {
  let s = line.trim();
  const py = /^bytes\(\s*\[([\s\S]*)\]\s*\)$/.exec(s);
  if (py) s = py[1];
  else if ((s.startsWith("[") && s.endsWith("]")) || (s.startsWith("{") && s.endsWith("}"))) s = s.slice(1, -1);
  const tokens = s
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length !== 16) fail("invalidLength");
  const outBytes = new Uint8Array(16);
  for (let i = 0; i < 16; i += 1) {
    const tok = tokens[i];
    let n: number;
    if (/^0x[0-9a-fA-F]{1,2}$/i.test(tok)) n = parseInt(tok.slice(2), 16);
    else if (/^-?\d+$/.test(tok)) {
      n = Number(tok);
      if (n < -128 || n > 255) fail("invalidRange");
      if (n < 0) n += 256;
    } else fail("invalidInteger");
    outBytes[i] = n;
  }
  return outBytes;
}

export const uuidConvertMoreTools: Record<string, IdTool> = {
  "uuid-to-base64": defineTool({
    nameKh: "បម្លែង UUID ទៅ Base64",
    overview: [
      "Encodes the 16 raw bytes of each UUID into standard Base64 (RFC 4648, 24 characters with padding or 22 without) using the shared Base codec.",
      "អ៊ិនកូដបៃឆៅ ១៦ នៃ UUID នីមួយៗទៅ Base64 ស្តង់ដារ (RFC 4648 ២៤ តួដោយមាន padding ឬ ២២ គ្មាន) ដោយប្រើ Base codec រួម។",
    ],
    use: [
      "you want to store or transmit a UUID in 22-24 ASCII characters instead of 36 hex characters.",
      "អ្នកចង់រក្សាទុក ឬបញ្ជូន UUID ក្នុង ២២-២៤ តួអក្សរ ASCII ជំនួស ៣៦ តួ hex។",
    ],
    limit: [
      "Encodes the 16 binary bytes, not the 36-character text string. Base64 contains +, / and = which must be escaped in URLs; use Base64URL for links. Byte order matters when sharing with .NET or MongoDB.",
      "អ៊ិនកូដបៃគោលពីរ ១៦ បៃ មិនមែនអត្ថបទ ៣៦ តួទេ។ Base64 មាន + / និង = ដែលត្រូវ escape ក្នុង URL; ប្រើ Base64URL សម្រាប់តំណ។ លំដាប់បៃសំខាន់ពេលចែករំលែកជាមួយ .NET ឬ MongoDB។",
    ],
    input: true,
    options: [
      inOpt,
      {
        name: "padding",
        type: "boolean",
        default: true,
        desc: ["Keep trailing '=' padding characters (24 chars vs 22).", "រក្សាសញ្ញា '=' padding ខាងចុង (២៤ តួ ទល់នឹង ២២)។"],
      },
      byteOrderOpt,
    ],
    samples: [{ input: SAMPLE_A }, { input: `${SAMPLE_A}\n${SAMPLE_B}`, padding: false, byteOrder: "microsoft" }],
    related: ["base64-to-uuid", "uuid-to-base64url", "uuid-byte-order-converter"],
    refs: ["rfc9562", "rfc4648"],
    verify: 'python3 -c "import uuid,base64,sys; print(base64.b64encode(uuid.UUID(sys.argv[1]).bytes).decode())" <uuid>',
    run: (o, text) => {
      const order = o.choice("byteOrder", BYTE_ORDERS, "standard");
      const pad = o.bool("padding", true);
      const list = parseUuids(text).map((u) => encodeBase("base64", toByteOrder(u, order), { padding: pad }));
      return out(list.join("\n"), "uuids-base64.txt", { count: list.length, byteOrder: order, padding: pad });
    },
  }),
  "base64-to-uuid": defineTool({
    nameKh: "បម្លែង Base64 ទៅ UUID",
    overview: [
      "Decodes 16-byte Base64 strings (padded or unpadded) back into canonical UUIDs using the shared Base64 codec.",
      "ឌីកូដខ្សែអក្សរ Base64 ១៦ បៃ (មាន ឬគ្មាន padding) ត្រឡប់ទៅ UUID ស្តង់ដារដោយប្រើ Base64 codec រួម។",
    ],
    use: [
      "you read binary UUIDs stored as Base64 in JSON payloads, MongoDB BSON dumps or .NET exports.",
      "អ្នកអាន UUID binary ដែលរក្សាទុកជា Base64 ក្នុង JSON payload, MongoDB BSON ឬការនាំចេញ .NET។",
    ],
    limit: [
      "Decoded length must be exactly 16 bytes; Base64 of the 36-character UUID string is rejected. Pick Microsoft byte order for .NET Guid.ToByteArray() exports.",
      "ប្រវែងបន្ទាប់ពីឌីកូដត្រូវតែជា ១៦ បៃពិតប្រាកដ; Base64 នៃខ្សែអក្សរ ៣៦ តួត្រូវបានបដិសេធ។ ជ្រើសលំដាប់បៃ Microsoft សម្រាប់ .NET Guid.ToByteArray()។",
    ],
    input: true,
    options: [inOpt, byteOrderOpt, upperOpt, hyphensOpt],
    samples: [{ input: "XfQYgTrtNRWIpy9KgUzwng==" }, { input: "gRj0Xe06FTWIpy9KgUzwng", byteOrder: "microsoft", uppercase: true }],
    related: ["uuid-to-base64", "base64url-to-uuid", "uuid-inspector"],
    refs: ["rfc9562", "rfc4648"],
    run: (o, text) => {
      const order = o.choice("byteOrder", BYTE_ORDERS, "standard");
      const list = readList(text).map((line) => {
        const bytes = decodeBase("base64", line, { strict: false });
        if (bytes.length !== 16) fail("invalidLength");
        return fromByteOrder(bytes, order);
      });
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length, byteOrder: order });
    },
  }),
  "uuid-to-base64url": defineTool({
    nameKh: "បម្លែង UUID ទៅ Base64URL",
    overview: [
      "Encodes the 16 bytes of each UUID into URL-safe Base64URL (RFC 4648 section 5, 22 characters without padding by default).",
      "អ៊ិនកូដ ១៦ បៃនៃ UUID នីមួយៗទៅ Base64URL សុវត្ថិភាព URL (RFC 4648 ផ្នែក ៥ លំនាំដើម ២២ តួគ្មាន padding)។",
    ],
    use: [
      "you want compact, URL- and filename-safe UUID slugs without percent-encoding.",
      "អ្នកចង់បាន UUID slug ខ្លី សុវត្ថិភាព URL និងឈ្មោះឯកសារ ដោយមិនបាច់ percent-encode។",
    ],
    limit: [
      "Base64URL is case-sensitive and is only a shorter encoding of the same 16 bytes; it adds no secrecy or uniqueness.",
      "Base64URL ប្រកាន់អក្សរធំតូច ហើយគ្រាន់តែជាការអ៊ិនកូដខ្លីជាងនៃ ១៦ បៃដដែល; វាមិនបន្ថែមភាពសម្ងាត់ ឬភាពមិនស្ទួនទេ។",
    ],
    input: true,
    options: [
      inOpt,
      {
        name: "padding",
        type: "boolean",
        default: false,
        desc: ["Include trailing '=' padding characters.", "បញ្ចូលសញ្ញា '=' padding ខាងចុង។"],
      },
      byteOrderOpt,
    ],
    samples: [{ input: SAMPLE_A }, { input: `${SAMPLE_A}\n${SAMPLE_B}`, padding: true }],
    related: ["base64url-to-uuid", "uuid-to-base64", "uuid-to-base58"],
    refs: ["rfc9562", "rfc4648"],
    verify:
      "python3 -c \"import uuid,base64,sys; print(base64.urlsafe_b64encode(uuid.UUID(sys.argv[1]).bytes).rstrip(b'=').decode())\" <uuid>",
    run: (o, text) => {
      const order = o.choice("byteOrder", BYTE_ORDERS, "standard");
      const pad = o.bool("padding", false);
      const list = parseUuids(text).map((u) => encodeBase("base64url", toByteOrder(u, order), { padding: pad }));
      return out(list.join("\n"), "uuids-base64url.txt", { count: list.length, byteOrder: order, padding: pad });
    },
  }),
  "base64url-to-uuid": defineTool({
    nameKh: "បម្លែង Base64URL ទៅ UUID",
    overview: [
      "Decodes 16-byte Base64URL strings (using '-' and '_') back into canonical UUIDs using the shared Base64URL codec.",
      "ឌីកូដខ្សែអក្សរ Base64URL ១៦ បៃ (ប្រើ '-' និង '_') ត្រឡប់ទៅ UUID ស្តង់ដារដោយប្រើ Base64URL codec រួម។",
    ],
    use: [
      "you decode compact Base64URL UUID slugs from API paths or tokens back into standard UUIDs.",
      "អ្នកឌីកូដ Base64URL UUID slug ខ្លីពីផ្លូវ API ឬ token ត្រឡប់ទៅ UUID ស្តង់ដារ។",
    ],
    limit: [
      "Input must decode to exactly 16 bytes; standard Base64 with '+' or '/' is rejected in strict Base64URL mode.",
      "ទិន្នន័យបញ្ចូលត្រូវឌីកូដបាន ១៦ បៃពិតប្រាកដ; Base64 ស្តង់ដារដែលមាន '+' ឬ '/' ត្រូវបានបដិសេធ។",
    ],
    input: true,
    options: [inOpt, byteOrderOpt, upperOpt, hyphensOpt],
    samples: [{ input: "XfQYgTrtNRWIpy9KgUzwng" }, { input: "AX8i4nmwfMOYxNwMDAd5jw==", uppercase: true }],
    related: ["uuid-to-base64url", "base64-to-uuid", "uuid-validator"],
    refs: ["rfc9562", "rfc4648"],
    run: (o, text) => {
      const order = o.choice("byteOrder", BYTE_ORDERS, "standard");
      const list = readList(text).map((line) => {
        const bytes = decodeBase("base64url", line, { strict: true });
        if (bytes.length !== 16) fail("invalidLength");
        return fromByteOrder(bytes, order);
      });
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length, byteOrder: order });
    },
  }),
  "uuid-to-base58": defineTool({
    nameKh: "បម្លែង UUID ទៅ Base58",
    overview: [
      "Encodes each 16-byte UUID in Base58 (Bitcoin, Flickr or Ripple alphabet, omitting 0, O, I and l) using the shared Encoding Base58 codec.",
      "អ៊ិនកូដ UUID ១៦ បៃនីមួយៗជា Base58 (អក្ខរក្រម Bitcoin, Flickr ឬ Ripple ដោយលុប 0, O, I និង l) ដោយប្រើ Encoding Base58 codec រួម។",
    ],
    use: [
      "you want short, double-click-selectable UUIDs without visually ambiguous characters (like shortuuid).",
      "អ្នកចង់បាន UUID ខ្លីដែលងាយជ្រើសរើស ដោយគ្មានតួអក្សរច្រឡំគ្នា (ដូច shortuuid)។",
    ],
    limit: [
      "Preserves leading zero bytes using the first alphabet symbol (standard Base58 byte encoding). Different libraries use Bitcoin or Flickr alphabets, so match the alphabet on both sides.",
      "រក្សាបៃសូន្យខាងមុខដោយប្រើនិមិត្តសញ្ញាដំបូងនៃអក្ខរក្រម (ការអ៊ិនកូដបៃ Base58 ស្តង់ដារ)។ បណ្ណាល័យផ្សេងគ្នាប្រើអក្ខរក្រម Bitcoin ឬ Flickr ដូច្នេះត្រូវផ្គូផ្គងអក្ខរក្រមទាំងសងខាង។",
    ],
    input: true,
    options: [
      inOpt,
      {
        ...sel("alphabet", ["bitcoin", "flickr", "ripple"], "bitcoin"),
        desc: [
          "Base58 alphabet variant (Bitcoin is the most common; Flickr is used by shortuuid).",
          "វ៉ារ្យ៉ង់អក្ខរក្រម Base58 (Bitcoin ពេញនិយមបំផុត; Flickr ប្រើដោយ shortuuid)។",
        ],
      },
    ],
    samples: [{ input: SAMPLE_A }, { input: `${SAMPLE_A}\n00000000-0000-0000-0000-000000000000`, alphabet: "flickr" }],
    related: ["base58-to-uuid", "uuid-to-base62", "base58-id-generator"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const alphabet = o.choice("alphabet", ["bitcoin", "flickr", "ripple"] as const, "bitcoin");
      const list = parseUuids(text).map((u) => encodeBase("base58", u, { alphabet }));
      return out(list.join("\n"), "uuids-base58.txt", { count: list.length, alphabet });
    },
  }),
  "base58-to-uuid": defineTool({
    nameKh: "បម្លែង Base58 ទៅ UUID",
    overview: [
      "Decodes Base58-encoded UUID strings back into canonical 128-bit UUIDs using the shared Encoding Base58 codec.",
      "ឌីកូដខ្សែអក្សរ UUID អ៊ិនកូដ Base58 ត្រឡប់ទៅ UUID ១២៨ ប៊ីតស្តង់ដារ ដោយប្រើ Encoding Base58 codec រួម។",
    ],
    use: [
      "you turn Base58 short UUIDs from URLs or support tickets back into database UUIDs.",
      "អ្នកបម្លែង short UUID Base58 ពី URL ឬសំបុត្រជំនួយត្រឡប់ទៅ UUID មូលដ្ឋានទិន្នន័យ។",
    ],
    limit: [
      "Values shorter than 16 bytes are left-padded with zero bytes; values exceeding 16 bytes are rejected. Ensure the alphabet matches the encoder.",
      "តម្លៃខ្លីជាង ១៦ បៃត្រូវបានបំពេញបៃសូន្យខាងឆ្វេង; តម្លៃលើស ១៦ បៃត្រូវបានបដិសេធ។ សូមប្រាកដថាអក្ខរក្រមត្រូវនឹងអ្នកអ៊ិនកូដ។",
    ],
    input: true,
    options: [
      inOpt,
      {
        ...sel("alphabet", ["bitcoin", "flickr", "ripple"], "bitcoin"),
        desc: ["Base58 alphabet variant used to encode the value.", "វ៉ារ្យ៉ង់អក្ខរក្រម Base58 ដែលបានប្រើដើម្បីអ៊ិនកូដតម្លៃ។"],
      },
      upperOpt,
      hyphensOpt,
    ],
    samples: [{ input: "Cb2K582v5wT3M9k5R8m3hN" }, { input: "1111111111111111", uppercase: true }],
    related: ["uuid-to-base58", "base62-to-uuid", "uuid-inspector"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const alphabet = o.choice("alphabet", ["bitcoin", "flickr", "ripple"] as const, "bitcoin");
      const list = readList(text).map((line) => padTo16(decodeBase("base58", line, { alphabet, strict: true })));
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length, alphabet });
    },
  }),
  "uuid-to-base62": defineTool({
    nameKh: "បម្លែង UUID ទៅ Base62",
    overview: [
      "Encodes each 16-byte UUID into alphanumeric Base62 (0-9, A-Z, a-z) using the shared Encoding Base62 codec.",
      "អ៊ិនកូដ UUID ១៦ បៃនីមួយៗជា Base62 អក្សរលេខ (0-9, A-Z, a-z) ដោយប្រើ Encoding Base62 codec រួម។",
    ],
    use: [
      "you want compact, punctuation-free UUID strings for URLs, cookies or alphanumeric ID fields.",
      "អ្នកចង់បានខ្សែអក្សរ UUID ខ្លីគ្មានសញ្ញាវណ្ណយុត្តិ សម្រាប់ URL cookie ឬវាលអក្សរលេខ។",
    ],
    limit: [
      "Base62 is case-sensitive and preserves leading zero bytes as leading first-alphabet characters. Match digitsFirst vs lettersFirst when decoding elsewhere.",
      "Base62 ប្រកាន់អក្សរធំតូច ហើយរក្សាបៃសូន្យខាងមុខជាតួអក្សរដំបូងនៃអក្ខរក្រម។ ផ្គូផ្គង digitsFirst ទល់នឹង lettersFirst ពេលឌីកូដនៅកន្លែងផ្សេង។",
    ],
    input: true,
    options: [
      inOpt,
      {
        ...sel("alphabet", ["digitsFirst", "lettersFirst"], "digitsFirst"),
        desc: [
          "Base62 character order: 0-9A-Za-z (digitsFirst) or A-Za-z0-9 (lettersFirst).",
          "លំដាប់តួអក្សរ Base62៖ 0-9A-Za-z (digitsFirst) ឬ A-Za-z0-9 (lettersFirst)។",
        ],
      },
    ],
    samples: [{ input: SAMPLE_A }, { input: `${SAMPLE_A}\n${SAMPLE_B}`, alphabet: "lettersFirst" }],
    related: ["base62-to-uuid", "uuid-to-base58", "base62-id-generator"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const alphabet = o.choice("alphabet", ["digitsFirst", "lettersFirst"] as const, "digitsFirst");
      const list = parseUuids(text).map((u) => encodeBase("base62", u, { alphabet }));
      return out(list.join("\n"), "uuids-base62.txt", { count: list.length, alphabet });
    },
  }),
  "base62-to-uuid": defineTool({
    nameKh: "បម្លែង Base62 ទៅ UUID",
    overview: [
      "Decodes alphanumeric Base62 strings back into canonical 128-bit UUIDs using the shared Encoding Base62 codec.",
      "ឌីកូដខ្សែអក្សរ Base62 អក្សរលេខត្រឡប់ទៅ UUID ១២៨ ប៊ីតស្តង់ដារ ដោយប្រើ Encoding Base62 codec រួម។",
    ],
    use: [
      "you decode Base62 short UUIDs from APIs or short links back into standard UUIDs.",
      "អ្នកឌីកូដ short UUID Base62 ពី API ឬតំណខ្លីត្រឡប់ទៅ UUID ស្តង់ដារ។",
    ],
    limit: [
      "Decoded values shorter than 16 bytes are left-padded with zeros; values larger than 2^128 - 1 or 16 bytes are rejected.",
      "តម្លៃឌីកូដខ្លីជាង ១៦ បៃត្រូវបានបំពេញសូន្យខាងឆ្វេង; តម្លៃធំជាង 2^128 - 1 ឬ ១៦ បៃត្រូវបានបដិសេធ។",
    ],
    input: true,
    options: [
      inOpt,
      {
        ...sel("alphabet", ["digitsFirst", "lettersFirst"], "digitsFirst"),
        desc: ["Base62 character order used to encode the value.", "លំដាប់តួអក្សរ Base62 ដែលបានប្រើដើម្បីអ៊ិនកូដតម្លៃ។"],
      },
      upperOpt,
      hyphensOpt,
    ],
    samples: [{ input: "2rN7K2aZ8W2E7rR4C7r23e" }, { input: "0000000000000000", uppercase: true }],
    related: ["uuid-to-base62", "base58-to-uuid", "uuid-inspector"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const alphabet = o.choice("alphabet", ["digitsFirst", "lettersFirst"] as const, "digitsFirst");
      const list = readList(text).map((line) => padTo16(decodeBase("base62", line, { alphabet, strict: true })));
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length, alphabet });
    },
  }),
  "uuid-to-integer": defineTool({
    nameKh: "បម្លែង UUID ទៅចំនួនគត់",
    overview: [
      "Converts each 128-bit UUID into a decimal integer, with unsigned or signed two's-complement interpretation and big- or little-endian byte order.",
      "បម្លែង UUID ១២៨ ប៊ីតនីមួយៗទៅចំនួនគត់គោលដប់ ដោយគាំទ្រ unsigned ឬ signed two's-complement និងលំដាប់បៃ big- ឬ little-endian។",
    ],
    use: [
      "you compare UUIDs numerically, compute shard buckets or interoperate with Python uuid.UUID.int or Java BigInteger.",
      "អ្នកប្រៀបធៀប UUID ជាលេខ គណនា shard bucket ឬធ្វើការជាមួយ Python uuid.UUID.int ឬ Java BigInteger។",
    ],
    limit: [
      "128-bit integers exceed JavaScript's 53-bit Number limit, so output is formatted via exact BigInt decimal strings; do not parse it with JSON.parse into a JS Number.",
      "ចំនួនគត់ ១២៨ ប៊ីតលើសកម្រិត ៥៣ ប៊ីតរបស់ JavaScript Number ដូច្នេះលទ្ធផលត្រូវបានសរសេរជាខ្សែអក្សរ BigInt ពិតប្រាកដ; កុំញែកវាជា JS Number។",
    ],
    input: true,
    options: [inOpt, sel("endian", ["big", "little"], "big"), { name: "signed", type: "boolean", default: false }],
    samples: [{ input: SAMPLE_A }, { input: "ffffffff-ffff-ffff-ffff-ffffffffffff", signed: true }],
    related: ["integer-to-uuid", "uuid-to-hexadecimal", "uuid-to-binary"],
    refs: ["rfc9562"],
    verify: 'python3 -c "import uuid,sys; print(uuid.UUID(sys.argv[1]).int)" <uuid>',
    run: (o, text) => {
      const endian = o.choice("endian", ["big", "little"] as const, "big");
      const signed = o.bool("signed", false);
      const list = parseUuids(text).map((u) => {
        const bytes = endian === "little" ? Uint8Array.from(u).reverse() : u;
        let n = bytesToBig(bytes);
        if (signed && n >= TWO_127) n -= TWO_128;
        return n.toString(10);
      });
      return out(list.join("\n"), "uuids-int.txt", { count: list.length, endian, signed });
    },
  }),
  "integer-to-uuid": defineTool({
    nameKh: "បម្លែងចំនួនគត់ទៅ UUID",
    overview: [
      "Converts 128-bit decimal integers (unsigned 0..2^128-1 or signed -2^127..2^127-1) back into canonical UUIDs.",
      "បម្លែងចំនួនគត់គោលដប់ ១២៨ ប៊ីត (unsigned 0..2^128-1 ឬ signed -2^127..2^127-1) ត្រឡប់ទៅ UUID ស្តង់ដារ។",
    ],
    use: [
      "you reconstruct a UUID from a stored 128-bit integer, Python uuid.UUID(int=...) or numeric test fixture.",
      "អ្នកស្តារ UUID ពីចំនួនគត់ ១២៨ ប៊ីតដែលរក្សាទុក, Python uuid.UUID(int=...) ឬ fixture លេខ។",
    ],
    limit: [
      "Values outside 0..2^128-1 (unsigned) or -2^127..2^127-1 (signed) are rejected. Arbitrary integers do not automatically carry valid RFC 9562 version and variant bits.",
      "តម្លៃក្រៅ 0..2^128-1 (unsigned) ឬ -2^127..2^127-1 (signed) ត្រូវបានបដិសេធ។ ចំនួនគត់ធម្មតាមិនមានប៊ីតកំណែ និង variant RFC 9562 ដោយស្វ័យប្រវត្តិទេ។",
    ],
    input: true,
    options: [inOpt, sel("endian", ["big", "little"], "big"), { name: "signed", type: "boolean", default: false }, upperOpt, hyphensOpt],
    samples: [{ input: "124844991378440328336734696306072547486" }, { input: "-1", signed: true, uppercase: true }],
    related: ["uuid-to-integer", "hexadecimal-to-uuid", "uuid-inspector"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const endian = o.choice("endian", ["big", "little"] as const, "big");
      const signed = o.bool("signed", false);
      const list = readList(text).map((line) => {
        if (!/^-?\d+$/.test(line)) fail("invalidInteger");
        let n = BigInt(line);
        if (signed) {
          if (n < -TWO_127 || n >= TWO_127) fail("valueTooLarge");
          if (n < 0n) n += TWO_128;
        } else if (n < 0n || n >= TWO_128) fail("valueTooLarge");
        const bytes = bigToBytes(n, 16);
        return endian === "little" ? bytes.reverse() : bytes;
      });
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length, endian, signed });
    },
  }),
  "uuid-to-byte-array": defineTool({
    nameKh: "បម្លែង UUID ទៅ Byte Array",
    overview: [
      "Formats each 16-byte UUID as a byte array literal for JSON, Java signed byte[], C/C#/Go hex braces or Python bytes(...).",
      "ធ្វើទ្រង់ទ្រាយ UUID ១៦ បៃនីមួយៗជា byte array សម្រាប់ JSON, Java signed byte[], C/C#/Go hex ឬ Python bytes(...)។",
    ],
    use: [
      "you embed fixed UUID constants in unit tests, firmware, binary protocols or database drivers.",
      "អ្នកដាក់តម្លៃ UUID ថេរក្នុងតេស្តឯកតា firmware protocol binary ឬ driver មូលដ្ឋានទិន្នន័យ។",
    ],
    limit: [
      "Select Microsoft byte order if you target .NET Guid.ToByteArray(); standard RFC 9562 order is big-endian across all 16 bytes.",
      "ជ្រើសលំដាប់បៃ Microsoft ប្រសិនបើប្រើសម្រាប់ .NET Guid.ToByteArray(); លំដាប់ RFC 9562 ស្តង់ដារជា big-endian គ្រប់ ១៦ បៃ។",
    ],
    input: true,
    options: [inOpt, sel("style", ["json", "hex", "signed", "c", "python"], "json"), byteOrderOpt],
    samples: [{ input: SAMPLE_A }, { input: SAMPLE_A, style: "hex", byteOrder: "microsoft" }],
    related: ["byte-array-to-uuid", "uuid-to-hexadecimal", "uuid-byte-order-converter"],
    refs: ["rfc9562", "guid"],
    run: (o, text) => {
      const style = o.choice("style", ["json", "hex", "signed", "c", "python"] as const, "json");
      const order = o.choice("byteOrder", BYTE_ORDERS, "standard");
      const list = parseUuids(text).map((u) => {
        const b = [...toByteOrder(u, order)];
        if (style === "json") return `[${b.join(", ")}]`;
        if (style === "signed") return `[${b.map((x) => (x > 127 ? x - 256 : x)).join(", ")}]`;
        if (style === "hex") return `[${b.map((x) => `0x${x.toString(16).padStart(2, "0")}`).join(", ")}]`;
        if (style === "c") return `{${b.map((x) => `0x${x.toString(16).padStart(2, "0")}`).join(", ")}}`;
        return `bytes([${b.join(", ")}])`;
      });
      return out(list.join("\n"), "uuid-bytes.txt", { count: list.length, style, byteOrder: order });
    },
  }),
  "byte-array-to-uuid": defineTool({
    nameKh: "បម្លែង Byte Array ទៅ UUID",
    overview: [
      "Parses 16-element byte arrays (unsigned 0..255, signed -128..127 or 0x.. hex, in [...], {...} or bytes([...])) back into UUIDs.",
      "ញែក byte array ១៦ ធាតុ (unsigned 0..255, signed -128..127 ឬ 0x.. hex ក្នុង [...], {...} ឬ bytes([...])) ត្រឡប់ទៅ UUID។",
    ],
    use: [
      "you inspect raw 16-byte buffers captured from network traces, debugger watches or database dumps.",
      "អ្នកពិនិត្យ buffer ១៦ បៃឆៅដែលចាប់បានពីបណ្តាញ debugger ឬ dump មូលដ្ឋានទិន្នន័យ។",
    ],
    limit: [
      "Every line must contain exactly 16 byte values in [-128, 255]. Set Microsoft byte order if the bytes came from .NET Guid.ToByteArray().",
      "បន្ទាត់នីមួយៗត្រូវមានតម្លៃបៃ ១៦ ពិតប្រាកដក្នុងចន្លោះ [-128, 255]។ កំណត់លំដាប់បៃ Microsoft ប្រសិនបើបៃមកពី .NET Guid.ToByteArray()។",
    ],
    input: true,
    options: [inOpt, byteOrderOpt, upperOpt, hyphensOpt],
    samples: [
      { input: "[93, 244, 24, 129, 58, 237, 53, 21, 136, 167, 47, 74, 129, 76, 240, 158]" },
      { input: "{0x81, 0x18, 0xf4, 0x5d, 0xed, 0x3a, 0x15, 0x35, 0x88, 0xa7, 0x2f, 0x4a, 0x81, 0x4c, 0xf0, 0x9e}", byteOrder: "microsoft" },
    ],
    related: ["uuid-to-byte-array", "hexadecimal-to-uuid", "uuid-inspector"],
    refs: ["rfc9562", "guid"],
    run: (o, text) => {
      const order = o.choice("byteOrder", BYTE_ORDERS, "standard");
      const list = readList(text).map((line) => fromByteOrder(parseByteArrayLine(line), order));
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length, byteOrder: order });
    },
  }),
  "uuid-to-sql-binary": defineTool({
    nameKh: "បម្លែង UUID ទៅ SQL Binary",
    overview: [
      "Converts UUIDs into dialect-correct SQL binary literals for MySQL (with optional UUID_TO_BIN time swap), PostgreSQL bytea, SQL Server, Oracle HEXTORAW and SQLite.",
      "បម្លែង UUID ទៅ SQL binary literal ត្រឹមត្រូវតាម dialect សម្រាប់ MySQL (ដោយអាចប្តូរលំដាប់ពេល UUID_TO_BIN) PostgreSQL bytea SQL Server Oracle HEXTORAW និង SQLite។",
    ],
    use: [
      "you query or seed BINARY(16), RAW(16), BYTEA or BLOB columns without hand-converting hex.",
      "អ្នកសួរ ឬបញ្ចូលទិន្នន័យជួរ BINARY(16) RAW(16) BYTEA ឬ BLOB ដោយមិនបាច់បម្លែង hex ដោយដៃ។",
    ],
    limit: [
      "SQL Server uses Microsoft mixed-endian byte order for uniqueidentifier, and MySQL swap_flag=1 reorders v1 timestamps. Always verify against your column type before running statements.",
      "SQL Server ប្រើលំដាប់បៃ Microsoft mixed-endian សម្រាប់ uniqueidentifier ហើយ MySQL swap_flag=1 តម្រៀបពេលវេលា v1 ឡើងវិញ។ ផ្ទៀងផ្ទាត់ប្រភេទជួរឈរជានិច្ចមុនដំណើរការ។",
    ],
    input: true,
    options: [
      inOpt,
      sel("dialect", SQL_DIALECTS, "mysql"),
      {
        name: "swapTime",
        type: "boolean",
        default: false,
        desc: [
          "Apply MySQL UUID_TO_BIN(uuid, 1) timestamp swap (MySQL dialect only).",
          "អនុវត្តការប្តូរលំដាប់ពេល MySQL UUID_TO_BIN(uuid, 1) (សម្រាប់ dialect MySQL ប៉ុណ្ណោះ)។",
        ],
      },
    ],
    samples: [
      { input: SAMPLE_A, dialect: "mysql" },
      { input: SAMPLE_V1, dialect: "mysql", swapTime: true },
    ],
    related: ["sql-binary-to-uuid", "mysql-uuid-generator", "uuid-byte-order-converter"],
    refs: ["mysql", "pguuid", "oracle", "sqlserver"],
    run: (o, text) => {
      const dialect = o.choice("dialect", SQL_DIALECTS, "mysql");
      const swap = o.bool("swapTime", false);
      const list = parseUuids(text).map((u) => encodeSqlBinary(u, dialect, swap));
      return out(
        list.join("\n"),
        "uuids-sql-binary.sql",
        { count: list.length, dialect, swapTime: dialect === "mysql" ? swap : false },
        "application/sql",
      );
    },
  }),
  "sql-binary-to-uuid": defineTool({
    nameKh: "បម្លែង SQL Binary ទៅ UUID",
    overview: [
      "Parses SQL binary literals (0x..., X'...', '\\x...'::bytea, HEXTORAW('...'), UNHEX('...')) back into canonical UUIDs with selectable byte order.",
      "ញែក SQL binary literal (0x..., X'...', '\\x...'::bytea, HEXTORAW('...'), UNHEX('...')) ត្រឡប់ទៅ UUID ស្តង់ដារ ដោយអាចជ្រើសលំដាប់បៃ។",
    ],
    use: [
      "you read raw BINARY(16), RAW(16) or BYTEA hex values from SQL query logs and dumps.",
      "អ្នកអានតម្លៃ hex ឆៅពី BINARY(16) RAW(16) ឬ BYTEA ក្នុងកំណត់ហេតុ SQL និង dump។",
    ],
    limit: [
      "Requires 32 hex digits (16 bytes) inside a recognised SQL binary literal. Choose mysql-swap for MySQL UUID_TO_BIN(..., 1) values or microsoft for SQL Server bytes.",
      "ត្រូវការខ្ទង់ hex ៣២ (១៦ បៃ) ក្នុង SQL binary literal ដែលស្គាល់។ ជ្រើស mysql-swap សម្រាប់ MySQL UUID_TO_BIN(..., 1) ឬ microsoft សម្រាប់បៃ SQL Server។",
    ],
    input: true,
    options: [inOpt, byteOrderOpt, upperOpt, hyphensOpt],
    samples: [{ input: "0x5DF418813AED351588A72F4A814CF09E" }, { input: "'\\x017f22e279b07cc398c4dc0c0c07398f'::bytea", uppercase: true }],
    related: ["uuid-to-sql-binary", "hexadecimal-to-uuid", "uuid-inspector"],
    refs: ["mysql", "pguuid", "oracle", "sqlserver"],
    run: (o, text) => {
      const order = o.choice("byteOrder", BYTE_ORDERS, "standard");
      const list = readList(text).map((line) => decodeSqlBinary(line, order));
      return out(formatOut(o, list).join("\n"), "uuids.txt", { count: list.length, byteOrder: order });
    },
  }),
  "uuid-v1-to-uuid-v6-converter": defineTool({
    nameKh: "ឧបករណ៍បម្លែង UUID v1 ទៅ UUID v6",
    overview: [
      "Converts RFC 9562 version 1 UUIDs to sortable version 6 UUIDs (and optionally v6 back to v1), preserving the exact 60-bit Gregorian timestamp, clock sequence and node.",
      "បម្លែង UUID កំណែ 1 តាម RFC 9562 ទៅកំណែ 6 ដែលអាចតម្រៀបបាន (និងអាចបម្លែង v6 ត្រឡប់ទៅ v1) ដោយរក្សាពេលវេលា Gregorian ៦០ ប៊ីត លំដាប់នាឡិកា និង node ពិតប្រាកដ។",
    ],
    use: [
      "you migrate legacy UUID v1 keys to time-ordered UUID v6 without losing the original timestamps or node IDs.",
      "អ្នកផ្លាស់ប្តូរគន្លឹះ UUID v1 ចាស់ទៅ UUID v6 តាមលំដាប់ពេល ដោយមិនបាត់បង់ពេលវេលាដើម ឬ node ID។",
    ],
    limit: [
      "Only RFC 9562 variant v1 (or v6 in reverse mode) UUIDs can be converted; other versions are rejected. Matches RFC 9562 Appendix A.1 <-> A.2 exactly.",
      "បម្លែងបានតែ UUID variant RFC 9562 កំណែ 1 (ឬកំណែ 6 ក្នុងរបៀបបញ្ច្រាស); កំណែផ្សេងត្រូវបានបដិសេធ។ ត្រូវនឹង RFC 9562 ឧបសម្ព័ន្ធ A.1 <-> A.2 ពិតប្រាកដ។",
    ],
    input: true,
    options: [inOpt, sel("direction", ["v1-to-v6", "v6-to-v1"], "v1-to-v6"), upperOpt, hyphensOpt],
    samples: [{ input: SAMPLE_V1 }, { input: SAMPLE_V6, direction: "v6-to-v1", uppercase: true }],
    related: ["uuid-v1-generator", "uuid-v6-generator", "uuid-timestamp-extractor"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const dir = o.choice("direction", ["v1-to-v6", "v6-to-v1"] as const, "v1-to-v6");
      const want = dir === "v1-to-v6" ? 1 : 6;
      const list = parseUuids(text).map((u) => {
        if (variantOf(u) !== "rfc9562" || versionOf(u) !== want) fail("invalidFormat");
        const parts = { timestamp: gregorianTimestamp(u), clockSeq: ((u[8] & 0x3f) << 8) | u[9], node: u.subarray(10, 16) };
        return dir === "v1-to-v6" ? buildV6(parts) : buildV1(parts);
      });
      return out(formatOut(o, list).join("\n"), "uuids-converted.txt", { count: list.length, direction: dir });
    },
  }),
  "uuid-byte-order-converter": defineTool({
    nameKh: "ឧបករណ៍បម្លែងលំដាប់បៃ UUID",
    overview: [
      "Reorders the 16 bytes of a UUID between RFC 9562 big-endian, Microsoft mixed-endian GUID, MySQL UUID_TO_BIN(u, 1) time-swapped and full little-endian orders.",
      "តម្រៀប ១៦ បៃនៃ UUID ឡើងវិញរវាង RFC 9562 big-endian, Microsoft mixed-endian GUID, MySQL UUID_TO_BIN(u, 1) និង little-endian ពេញលេញ។",
    ],
    use: [
      "you debug mismatched UUID bytes between .NET/SQL Server, MySQL, PostgreSQL, C/C++ structs and Java/Python.",
      "អ្នក debug បៃ UUID មិនត្រូវគ្នារវាង .NET/SQL Server, MySQL, PostgreSQL, struct C/C++ និង Java/Python។",
    ],
    limit: [
      "Reordering bytes changes the version and variant nibble positions when read as standard UUID text; store and document which byte order your column or wire format uses.",
      "ការតម្រៀបបៃឡើងវិញផ្លាស់ប្តូរទីតាំងប៊ីតកំណែ និង variant ពេលអានជាអត្ថបទ UUID ស្តង់ដារ; កត់ត្រាលំដាប់បៃដែលជួរឈរ ឬទម្រង់បណ្តាញរបស់អ្នកប្រើ។",
    ],
    input: true,
    options: [
      inOpt,
      { ...sel("fromOrder", BYTE_ORDERS, "standard"), desc: ["Byte order of the input UUID bytes.", "លំដាប់បៃនៃបៃ UUID បញ្ចូល។"] },
      { ...sel("toOrder", BYTE_ORDERS, "microsoft"), desc: ["Target byte order for the output.", "លំដាប់បៃគោលដៅសម្រាប់លទ្ធផល។"] },
      upperOpt,
      hyphensOpt,
    ],
    samples: [
      { input: SAMPLE_A, fromOrder: "standard", toOrder: "microsoft" },
      { input: SAMPLE_V1, fromOrder: "standard", toOrder: "mysql-swap", hyphens: false, uppercase: true },
    ],
    related: ["uuid-to-guid", "uuid-to-sql-binary", "uuid-comparison"],
    refs: ["rfc9562", "guid", "mysql"],
    run: (o, text) => {
      const from = o.choice("fromOrder", BYTE_ORDERS, "standard");
      const to = o.choice("toOrder", BYTE_ORDERS, "microsoft");
      const list = parseUuids(text).map((u) => toByteOrder(fromByteOrder(u, from), to));
      return out(formatOut(o, list).join("\n"), "uuids-reordered.txt", { count: list.length, fromOrder: from, toOrder: to });
    },
  }),
};
