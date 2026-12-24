/* Binary serialisation formats: Protocol Buffers, MessagePack, CBOR and BSON, each converted to and from JSON. */
import { parseBytes, formatBytes, type ByteFormat } from "../core/io";
import { cborDiag, cborToJson, decodeCbor, encodeCbor } from "../core/cbor";
import { decodeBsonDocs, encodeBsonDoc } from "../core/bson";
import { checkBytes } from "../core/bytes";
import { fail, type Pair } from "../core/errors";
import { decodeMsgpack, encodeMsgpack } from "../core/msgpack";
import { decodeWire, encodeWithSchema, wireJson, wireText } from "../core/protobuf";
import { area, num, sel, str, bool, textOut, textTool, type EncTool } from "../core/spec";
import { parseJson, stringifyJson } from "../core/values";

const FORMATS = ["hex", "base64", "base64url"] as const;
const JSON_UI = { inputLanguage: "json", outputLanguage: "json" } as const;
const FMT = sel("format", [...FORMATS], "hex", [
  "How the binary side is written: hex bytes, Base64 or Base64URL.",
  "របៀបសរសេរផ្នែកគោលពីរ៖ hex, Base64 ឬ Base64URL។",
]);
const INDENT = num("indent", 2, 0, 8, ["Spaces of JSON indentation (0 for one line).", "ចន្លោះចូលបន្ទាត់ JSON (0 សម្រាប់មួយបន្ទាត់)។"]);
const E_TRAIL: Pair = ["{n} extra bytes follow the first value (offset {pos}).", "មាន {n} បៃបន្ថែមបន្ទាប់ពីតម្លៃទីមួយ (ទីតាំង {pos})។"];

const bytesIn = (text: string, fmt: ByteFormat): Uint8Array => {
  const b = parseBytes(text, fmt);
  if (!b.length) fail("EMPTY_INPUT", ["No bytes were found in the input.", "រកមិនឃើញបៃក្នុងទិន្នន័យទេ។"]);
  checkBytes(b.length);
  return b;
};
const bytesOut = (b: Uint8Array, fmt: ByteFormat): string => formatBytes(b, fmt, { sep: "none" });

const SCHEMA_SAMPLE = `message Person {
  string name = 1;
  int32 id = 2;
  repeated int32 scores = 3;
  Kind kind = 4;
  enum Kind { UNKNOWN = 0; STAFF = 1; }
  Address home = 5;
  message Address { string city = 1; }
}`;

export const BINFMT_TOOLS: Record<string, EncTool> = {
  "protocol-buffers-encoder-decoder": textTool(
    {
      nameKh: "Protocol Buffers អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Decodes protobuf wire bytes without a schema into a field tree with wire types and honest interpretation hints, or encodes JSON with a small .proto message schema (scalars, enums, nested and repeated fields, 64-bit via BigInt).",
        "ឌីកូដបៃ protobuf ដោយគ្មាន schema ជាដើមឈើវាលជាមួយប្រភេទ wire និងការណែនាំ ឬអ៊ិនកូដ JSON ដោយ schema .proto តូចមួយ។",
      ],
      use: [
        "Use this for protobuf payloads; MessagePack, CBOR and BSON have their own tools because their formats are self-describing.",
        "ប្រើសម្រាប់ទិន្នន័យ protobuf។ MessagePack, CBOR និង BSON មានឧបករណ៍ផ្ទាល់ខ្លួន។",
      ],
      options: [
        sel("mode", ["decode", "encode"], "decode"),
        FMT,
        sel("view", ["json", "tree"], "json", [
          "Decode output: a JSON field list with interpretations, or a compact text tree.",
          "លទ្ធផលឌីកូដ៖ បញ្ជីវាល JSON ឬដើមឈើអត្ថបទ។",
        ]),
        area("schema", false, [
          "Encode only: message definitions in a small .proto subset (no oneof, map or groups).",
          "អ៊ិនកូដប៉ុណ្ណោះ៖ និយមន័យសារក្នុងសំណុំរងតូចនៃ .proto។",
        ]),
        str("messageName", "", [
          "Encode only: which message of the schema to use (default: the first).",
          "អ៊ិនកូដប៉ុណ្ណោះ៖ សារណាមួយក្នុង schema (លំនាំដើម៖ ទីមួយ)។",
        ]),
        bool("packed", true, ["Encode repeated numeric fields packed (the proto3 default).", "អ៊ិនកូដវាលលេខដដែលៗជា packed (លំនាំដើម proto3)។"]),
        bool("omitDefaults", true, [
          "Encode only: skip scalar fields equal to their proto3 default (0, false, empty).",
          "ដកវាល scalar ដែលស្មើតម្លៃលំនាំដើម proto3 ចេញ។",
        ]),
      ],
      samples: [
        { input: "08 96 01 12 07 74 65 73 74 69 6e 67" },
        {
          input: '{"name":"Sokha","id":150,"scores":[3,270,-1],"kind":"STAFF","home":{"city":"Phnom Penh"}}',
          options: { mode: "encode", schema: SCHEMA_SAMPLE, format: "base64" },
        },
      ],
      limits: [
        "Without a schema the wire format cannot tell strings from nested messages, packed numbers from bytes, or int32 from sint32: every guess is listed, none is asserted. Groups are rejected; oneof and map are not supported by the schema subset.",
        "ដោយគ្មាន schema ទម្រង់ wire មិនអាចបែងចែក string ពីសារដែលនៅក្នុងបានទេ៖ ការទាយទាំងអស់ត្រូវបានរាយ។",
      ],
      ui: JSON_UI,
    },
    (text, o) => {
      const fmt = o.choice("format", FORMATS, "hex");
      if (o.choice("mode", ["decode", "encode"] as const, "decode") === "decode") {
        const fields = decodeWire(bytesIn(text, fmt));
        const out = o.choice("view", ["json", "tree"] as const, "json") === "json" ? stringifyJson(wireJson(fields), 2) : wireText(fields);
        return textOut(out, "protobuf.txt", {
          fields: fields.length,
          topLevelFieldNumbers: [...new Set(fields.map((f) => f.field))].join(","),
        });
      }
      const schema = o.str("schema");
      if (!schema)
        fail("NO_SCHEMA", [
          "Encoding needs a schema: paste a message definition in the Schema option.",
          "ការអ៊ិនកូដត្រូវការ schema៖ បិទភ្ជាប់និយមន័យសារ។",
        ]);
      const r = encodeWithSchema(schema!, o.str("messageName") ?? "", parseJson(text), {
        packed: o.bool("packed", true),
        omitDefaults: o.bool("omitDefaults", true),
      });
      return textOut(bytesOut(r.bytes, fmt), "protobuf.txt", { message: r.root, bytes: r.bytes.length });
    },
  ),

  "messagepack-encoder-decoder": textTool(
    {
      nameKh: "MessagePack អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Converts JSON to MessagePack bytes and back, covering ints up to 64 bits, floats, str, bin, arrays, maps, ext types and the timestamp extension.",
        "បំប្លែង JSON ទៅជាបៃ MessagePack និងត្រឡប់វិញ គ្របដណ្តប់ int 64 ប៊ីត float str bin array map ext និង timestamp។",
      ],
      use: [
        "Use this for MessagePack payloads; CBOR looks similar but has tags and indefinite lengths, so it has its own tool.",
        "ប្រើសម្រាប់ MessagePack។ CBOR ស្រដៀងគ្នា ប៉ុន្តែមានឧបករណ៍ផ្ទាល់ខ្លួន។",
      ],
      options: [sel("mode", ["encode", "decode"], "encode"), FMT, INDENT],
      samples: [
        { input: '{"compact":true,"schema":0,"list":[1,-5,300,70000,1.5],"name":"សួស្តី"}' },
        { input: "83a46e616d65a5416c696365a3616765d6ff0000000ba5626c6f6273c4020102", options: { mode: "decode", indent: 0 } },
      ],
      limits: [
        'Non-JSON types use markers: {"$binary":"base64"}, {"$ext":type,"$data":"hex"}, {"$date":"ISO"} (timestamp ext -1, nanoseconds kept) and {"$map":[[k,v]]} for non-string keys. Floats are always written as float64. Depth 64, 1,000,000 items.',
        "ប្រភេទមិនមែន JSON ប្រើសញ្ញា $binary, $ext, $date និង $map។ float សរសេរជា float64 ជានិច្ច។",
      ],
      ui: JSON_UI,
    },
    (text, o) => {
      const fmt = o.choice("format", FORMATS, "hex");
      if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
        const b = encodeMsgpack(parseJson(text));
        return textOut(bytesOut(b, fmt), "messagepack.txt", { bytes: b.length });
      }
      const data = bytesIn(text, fmt);
      const r = decodeMsgpack(data);
      if (r.used < data.length) fail("TRAILING", E_TRAIL, { n: data.length - r.used, pos: r.used });
      return textOut(
        stringifyJson(r.value, o.int("indent", 2, 0, 8)),
        "messagepack.json",
        { bytes: data.length, items: r.stats.items, maxDepth: r.stats.maxDepth, extTypes: r.stats.ext, timestamps: r.stats.timestamps },
        "application/json",
      );
    },
  ),

  "cbor-encoder-decoder": textTool(
    {
      nameKh: "CBOR អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Converts JSON to CBOR (RFC 8949, preferred shortest encoding) and back, or prints RFC diagnostic notation, with indefinite lengths, tags, half floats and simple values.",
        "បំប្លែង JSON ទៅ CBOR (RFC 8949) និងត្រឡប់វិញ ឬបោះពុម្ពសញ្ញាវិនិច្ឆ័យ ជាមួយប្រវែងមិនកំណត់ tag half float និង simple value។",
      ],
      use: [
        "Use this for CBOR (COSE, CWT, WebAuthn, FIDO); the diagnostic mode helps when comparing against RFC examples.",
        "ប្រើសម្រាប់ CBOR (COSE, CWT, WebAuthn)។ របៀប diagnostic ជួយប្រៀបធៀបជាមួយឧទាហរណ៍ RFC។",
      ],
      options: [sel("mode", ["encode", "decode", "diagnostic"], "encode"), FMT, INDENT],
      samples: [
        { input: '{"id":7,"ratio":1.5,"tiny":5.960464477539063e-8,"big":18446744073709551616,"tags":["a","b"]}' },
        { input: "9f018202039f0405ffff", options: { mode: "diagnostic" } },
      ],
      limits: [
        'Non-JSON items use markers: {"$binary":"base64"}, {"$tag":n,"$value":x}, {"$simple":n}, {"$undefined":true}, {"$float":"NaN"} and {"$map":[[k,v]]}; tags 2 and 3 become big integers and 55799 is dropped. Output is always definite-length and shortest-form: indefinite input is shown faithfully only in diagnostic mode. Depth 64, 1,000,000 items.',
        "Non-JSON ប្រើសញ្ញា $binary $tag $simple $undefined $float $map។ លទ្ធផលជាប្រវែងកំណត់ជានិច្ច។",
      ],
      ui: JSON_UI,
    },
    (text, o) => {
      const fmt = o.choice("format", FORMATS, "hex");
      const mode = o.choice("mode", ["encode", "decode", "diagnostic"] as const, "encode");
      if (mode === "encode") {
        const b = encodeCbor(parseJson(text));
        return textOut(bytesOut(b, fmt), "cbor.txt", { bytes: b.length });
      }
      const data = bytesIn(text, fmt);
      const r = decodeCbor(data);
      if (r.used < data.length) fail("TRAILING", E_TRAIL, { n: data.length - r.used, pos: r.used });
      const meta = { bytes: data.length, items: r.items, tags: r.tags.join(", ") };
      if (mode === "diagnostic") return textOut(cborDiag(r.node), "cbor-diagnostic.txt", meta);
      return textOut(stringifyJson(cborToJson(r.node), o.int("indent", 2, 0, 8)), "cbor.json", meta, "application/json");
    },
  ),

  "bson-encoder-decoder": textTool(
    {
      nameKh: "BSON អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Converts a JSON document to BSON 1.1 bytes and back with MongoDB Extended JSON markers for ObjectId, dates, binary, regex, timestamps and 64-bit integers; Decimal128 stays raw hex.",
        "បំប្លែងឯកសារ JSON ទៅជាបៃ BSON 1.1 និងត្រឡប់វិញ ជាមួយសញ្ញា Extended JSON សម្រាប់ ObjectId កាលបរិច្ឆេទ binary regex និងចំនួនគត់ 64 ប៊ីត។",
      ],
      use: [
        "Use this for MongoDB dumps and wire documents; the top level must be one document.",
        "ប្រើសម្រាប់ MongoDB dump។ កម្រិតកំពូលត្រូវតែជាឯកសារតែមួយ។",
      ],
      options: [sel("mode", ["encode", "decode"], "encode"), FMT, INDENT],
      samples: [
        {
          input:
            '{"_id":{"$oid":"507f1f77bcf86cd799439011"},"name":"Sokha","age":30,"score":9.5,"joined":{"$date":"2024-01-15T10:30:00Z"},"tags":["a","b"],"big":{"$numberLong":"9007199254740993"}}',
        },
        { input: "0c0000001061000100000000", options: { mode: "decode", indent: 0 } },
      ],
      limits: [
        'Decimal128 is carried as raw hex ({"$decimal128":"32 hex digits"}), never converted to a decimal number. A file of several concatenated documents (mongodump) decodes to a JSON array. Deprecated types (undefined, DBPointer, symbol) decode but are marked. Depth 100.',
        "Decimal128 ត្រូវបានរក្សាជា hex ឆៅ មិនបំប្លែងជាលេខទសភាគទេ។",
      ],
      ui: JSON_UI,
    },
    (text, o) => {
      const fmt = o.choice("format", FORMATS, "hex");
      if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
        const b = encodeBsonDoc(parseJson(text));
        return textOut(bytesOut(b, fmt), "bson.txt", { bytes: b.length });
      }
      const data = bytesIn(text, fmt);
      const r = decodeBsonDocs(data);
      return textOut(
        stringifyJson(r.docs.length === 1 ? r.docs[0] : r.docs, o.int("indent", 2, 0, 8)),
        "bson.json",
        {
          bytes: data.length,
          documents: r.docs.length,
          types: Object.entries(r.typeCounts)
            .map(([k, v]) => `${k}:${v}`)
            .join(", "),
        },
        "application/json",
      );
    },
  ),
};
