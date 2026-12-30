/* API Tools: Protocol Buffers tools (schema editor, viewer, formatter, validator, generator, binary encoder/decoder, JSON conversion, comparison, breaking changes). */
import { Opts } from "../../shared/opts";
import { decodeWire, wireJson, wireText } from "../../encoding/core/protobuf";
import {
  boolOpt,
  defineTool,
  fail,
  fromBoth,
  fromText,
  inputOpt,
  numOpt,
  otherOpt,
  out,
  parseJson,
  selectOpt,
  textOpt,
  areaOpt,
  type ApiOption,
  type ApiToolMap,
  type Pair,
} from "../core/spec";
import { bytesFromText, bytesToJson, bytesToText, jsonToBytes } from "../core/protojs";
import { toHex } from "../core/rt-codecs";
import {
  MAX_FIELD_NUMBER,
  diffSchemas,
  formatProto,
  pascal,
  protoTree,
  schemaFromJson,
  snake,
  validateProto,
  type Change,
  type Issue,
} from "../core/protocheck";
import {
  ProtoSyntaxError,
  indexSymbols,
  isScalar,
  msgFields,
  msgReserved,
  parseProto,
  protoSyntax,
  topServices,
  type Msg,
  type MsgItem,
  type ProtoFile,
} from "../core/protoparse";

const SAMPLE_SCHEMA = `syntax = "proto3";
package acme.shop.v1;

// A customer order.
message Order {
  int64 id = 1;
  string customer = 2;
  repeated Item items = 3;
  Status status = 4;
  map<string, string> labels = 5;
  oneof payment { string card_token = 6; string invoice_ref = 7; }
  message Item { string sku = 1; int32 qty = 2; }
  enum Status { STATUS_UNSPECIFIED = 0; PAID = 1; SHIPPED = 2; }
}

service OrderService {
  rpc GetOrder(GetOrderRequest) returns (Order);
  rpc WatchOrders(WatchRequest) returns (stream Order);
}
message GetOrderRequest { int64 id = 1; }
message WatchRequest { string customer = 1; }
`;

const schemaBox = (en: string, kh: string): ApiOption => ({ ...inputOpt, desc: [en, kh] });
const LIM_PROTO: Pair = [
  "Parses proto2 and proto3 files in the browser (no imports are fetched: well-known google/protobuf types are built in, other imports must be pasted in). Groups, custom option resolution and editions features beyond syntax are not interpreted.",
  "ញែកឯកសារ proto2 និង proto3 ក្នុងកម្មវិធីរុករក (មិនទាញយក import ទេ៖ ប្រភេទ google/protobuf ដែលស្គាល់មានស្រាប់ import ផ្សេងត្រូវបិទភ្ជាប់)។ មិនបកស្រាយ group, ការដោះស្រាយ option ផ្ទាល់ខ្លួន និងលក្ខណៈ editions លើសពី syntax។",
];

function parseOrFail(src: string): ProtoFile {
  try {
    return parseProto(src);
  } catch (e) {
    if (e instanceof ProtoSyntaxError)
      return fail("PROTO_SYNTAX", ["Schema error at line {l}, column {c}: {m}.", "កំហុស schema នៅបន្ទាត់ {l} ជួរឈរ {c}៖ {m}។"], {
        l: e.line,
        c: e.col,
        m: e.message,
      });
    throw e;
  }
}
const issueLines = (iss: Issue[]): string[] =>
  iss.map(
    (i) =>
      `${String(i.line).padStart(4)}:${String(i.col).padEnd(3)} ${i.severity.toUpperCase().padEnd(7)} ${i.rule.padEnd(22)} ${i.message}`,
  );
const count = (iss: Issue[], s: Issue["severity"]): number => iss.filter((i) => i.severity === s).length;

/** Next free field number of a message: skips used, reserved and the 19000-19999 block. */
function nextNumber(m: Msg): number {
  const used = new Set(msgFields(m).map((f) => f.number));
  const res = msgReserved(m).flatMap((r) => r.ranges);
  for (let n = 1; n <= MAX_FIELD_NUMBER; n++)
    if (!used.has(n) && !(n >= 19000 && n <= 19999) && !res.some(([a, b]) => n >= a && n <= b)) return n;
  return fail("NO_NUMBER", ["No free field number is left.", "គ្មានលេខវាលទំនេរទេ។"]);
}
function findMsg(f: ProtoFile, name: string): Msg | undefined {
  const idx = indexSymbols(f);
  const pkg = f.package ? f.package + "." : "";
  return idx.msgs.get(name) ?? idx.msgs.get(pkg + name) ?? [...idx.msgs].find(([k]) => k.endsWith("." + name))?.[1];
}

const kindCount = (f: ProtoFile) => {
  const idx = indexSymbols(f);
  const fields = [...idx.msgs.values()].reduce((a, m) => a + msgFields(m).length, 0);
  const rpcs = topServices(f).reduce((a, s) => a + s.rpcs.length, 0);
  return { messages: idx.msgs.size, enums: idx.enums.size, services: idx.services.size, fields, rpcs };
};

const changeLines = (ch: Change[]): string[] =>
  ch.map((c) => `${c.severity.toUpperCase().padEnd(8)} ${c.rule.padEnd(28)} ${c.path.padEnd(28)} ${c.message}`);

const twoSchemas = (): ApiOption[] => [
  schemaBox("The OLD (baseline) .proto schema.", "schema .proto ចាស់ (មូលដ្ឋាន)។"),
  { ...otherOpt, desc: ["The NEW .proto schema to compare against the baseline.", "schema .proto ថ្មីដែលត្រូវប្រៀបធៀបជាមួយមូលដ្ឋាន។"] },
];
const OLD = `syntax = "proto3";
package shop.v1;
message Order { int64 id = 1; string customer = 2; int32 total = 3; Status status = 4; reserved 9; enum Status { UNSPECIFIED = 0; PAID = 1; SHIPPED = 2; } }
service OrderService { rpc Get(GetReq) returns (Order); rpc Cancel(GetReq) returns (Order); }
message GetReq { int64 id = 1; }`;
const NEW = `syntax = "proto3";
package shop.v1;
message Order { int64 id = 1; string customer_name = 2; string total = 3; Status status = 4; string note = 5; enum Status { UNSPECIFIED = 0; PAID = 1; } }
service OrderService { rpc Get(GetReq) returns (Order); }
message GetReq { int64 id = 1; }`;

export const PROTO_TOOLS: ApiToolMap = {
  "protocol-buffers-editor": defineTool({
    nameKh: "កម្មវិធីកែសម្រួល Protocol Buffers",
    desc: [
      "Edit a .proto file with live feedback: syntax and semantic problems with line/column, a canonical reformat, an outline, and a helper that adds a field with the next free, non-reserved field number.",
      "កែសម្រួលឯកសារ .proto ជាមួយមតិកែលម្អភ្លាមៗ៖ បញ្ហា syntax និង semantic ជាមួយបន្ទាត់/ជួរឈរ ការតម្រឹមស្តង់ដារ គ្រោង និងជំនួយបន្ថែមវាលដោយប្រើលេខវាលទំនេរបន្ទាប់ដែលមិនត្រូវបានកក់។",
    ],
    use: [
      "Use it as a scratchpad while designing a schema; the addField option appends a field safely (it never picks a used, reserved or 19000-19999 number).",
      "ប្រើជាក្រដាសព្រាងពេលរចនា schema ជម្រើស addField បន្ថែមវាលដោយសុវត្ថិភាព (វាមិនជ្រើសលេខដែលប្រើ កក់ ឬ 19000-19999 ទេ)។",
    ],
    kind: "formatter",
    options: [
      schemaBox("The .proto schema to edit.", "schema .proto ដែលត្រូវកែ។"),
      textOpt("addField", "", [
        "Optional: `Message: type name` (for example `Order: string note`) to append a field with the next free number.",
        "ជាជម្រើស៖ `Message: type name` (ឧទាហរណ៍ `Order: string note`) ដើម្បីបន្ថែមវាលដោយលេខទំនេរបន្ទាប់។",
      ]),
      boolOpt("showOutline", true, ["Append an outline of messages, enums and services.", "បន្ថែមគ្រោងនៃ message, enum និង service។"]),
    ],
    samples: [
      { input: SAMPLE_SCHEMA },
      {
        input: 'syntax = "proto3";\nmessage User {\n  reserved 2;\n  string name = 1;\n  string name = 3;\n}',
        options: { addField: "User: int32 age", showOutline: false },
      },
    ],
    limits: LIM_PROTO,
    related: ["protocol-buffers-formatter", "protocol-buffers-validator", "protocol-buffers-viewer"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text, o) => {
      let src = text;
      const add = (o.str("addField", "", false, null, 400) ?? "").trim();
      const { issues, file } = validateProto(src);
      if (!file) return out(`Syntax error\n${issueLines(issues).join("\n")}\n`, "schema-problems.txt", "text/plain", { errors: 1 });
      let f = file;
      if (add) {
        const m = /^([\w.]+)\s*:\s*((?:repeated\s+|optional\s+)?[\w.<>, ]+?)\s+([a-z_][a-z0-9_]*)$/.exec(add);
        if (!m) fail("INVALID_OPTION", ["addField must look like `Message: type name`.", "addField ត្រូវមានទម្រង់ `Message: type name`។"]);
        const msg = findMsg(f, m![1]);
        if (!msg) fail("NO_MESSAGE", ['Message "{n}" was not found.', 'រកមិនឃើញសារ "{n}"។'], { n: m![1] });
        const parts = m![2].trim().split(/\s+/);
        const label = ["repeated", "optional"].includes(parts[0]) ? (parts.shift() as "repeated" | "optional") : undefined;
        const item: MsgItem = {
          k: "field",
          f: { label, type: parts.join(" "), name: m![3], number: nextNumber(msg!), options: [], line: 0, col: 0, comments: { lead: [] } },
        };
        msg!.items.push(item);
      }
      src = formatProto(f);
      f = parseOrFail(src);
      const after = validateProto(src).issues;
      const parts = [
        `Problems: ${count(after, "error")} error(s), ${count(after, "warning")} warning(s), ${count(after, "info")} hint(s)`,
        ...issueLines(after),
        "",
        "---- formatted schema ----",
        src.trimEnd(),
      ];
      if (o.bool("showOutline", true)) parts.push("", "---- outline ----", protoTree(f));
      return out(parts.join("\n") + "\n", "schema.proto", "text/plain", {
        errors: count(after, "error"),
        warnings: count(after, "warning"),
      });
    }),
  }),

  "protocol-buffers-viewer": defineTool({
    nameKh: "កម្មវិធីមើល Protocol Buffers",
    desc: [
      "Show a .proto file as a tree of messages (fields, numbers, oneofs, nested types), enums and services with the call style of every rpc, plus counts and the imports it needs.",
      "បង្ហាញឯកសារ .proto ជាដើមឈើនៃ message (វាល លេខ oneof ប្រភេទដែលនៅក្នុង) enum និង service ជាមួយរបៀបហៅនៃ rpc នីមួយៗ ព្រមទាំងចំនួន និង import ដែលត្រូវការ។",
    ],
    use: [
      "Use it to understand an unfamiliar schema quickly; it only reads, it never changes the text.",
      "ប្រើដើម្បីយល់ schema ដែលមិនធ្លាប់ស្គាល់បានរហ័ស វាអានតែប៉ុណ្ណោះ មិនកែអត្ថបទទេ។",
    ],
    kind: "parser",
    options: [schemaBox("The .proto schema to view.", "schema .proto ដែលត្រូវមើល។")],
    samples: [
      { input: SAMPLE_SCHEMA },
      {
        input:
          'syntax = "proto2";\nimport "google/protobuf/timestamp.proto";\nmessage Evt { required int32 id = 1; optional google.protobuf.Timestamp at = 2; reserved 5 to max; extensions 100 to 199; }',
      },
    ],
    limits: LIM_PROTO,
    related: ["protocol-buffers-validator", "protocol-buffers-formatter"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text) => {
      const f = parseOrFail(text);
      const k = kindCount(f);
      return out(
        `Messages: ${k.messages}, enums: ${k.enums}, services: ${k.services}, fields: ${k.fields}, rpcs: ${k.rpcs}\nSyntax: ${protoSyntax(f)}\n\n${protoTree(f)}\n`,
        "schema-tree.txt",
        "text/plain",
        k,
      );
    }),
  }),

  "protocol-buffers-formatter": defineTool({
    nameKh: "ឧបករណ៍តម្រឹម Protocol Buffers",
    desc: [
      "Reformat a .proto file canonically: syntax, package, sorted imports, options, definitions with 2-space indentation, one field per line, comments preserved.",
      "តម្រឹមឯកសារ .proto តាមស្តង់ដារ៖ syntax, package, import តាមលំដាប់ option និយមន័យដែលចូលបន្ទាត់ ២ ដកឃ្លា មួយវាលមួយបន្ទាត់ ហើយរក្សាមតិយោបល់។",
    ],
    use: [
      "Use it before committing a schema so diffs only show real changes; field order and numbers are never changed.",
      "ប្រើមុន commit schema ដើម្បីឱ្យ diff បង្ហាញតែការផ្លាស់ប្តូរពិត លំដាប់វាល និងលេខមិនត្រូវបានប្តូរទេ។",
    ],
    kind: "formatter",
    options: [
      schemaBox("The .proto schema to format.", "schema .proto ដែលត្រូវតម្រឹម។"),
      boolOpt("sortImports", true, ["Sort import statements alphabetically.", "តម្រៀប import តាមអក្ខរក្រម។"]),
    ],
    samples: [
      {
        input:
          'syntax="proto3";package a.b;import "z.proto";import "a.proto";message M{string a=1;repeated int32 b=2[packed=true];enum E{X=0;}}',
      },
      { input: SAMPLE_SCHEMA, options: { sortImports: false } },
    ],
    limits: LIM_PROTO,
    related: ["protocol-buffers-editor", "protocol-buffers-validator"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text, o) => {
      const f = parseOrFail(text);
      const res = formatProto(f, { sortImports: o.bool("sortImports", true) });
      parseOrFail(res); // the output must parse again
      return out(res, "schema.proto", "text/plain", { changed: res.trim() !== text.trim() });
    }),
  }),

  "protocol-buffers-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ Protocol Buffers",
    desc: [
      "Check a .proto file: syntax errors with line and column, field numbers (1 to 536870911, 19000-19999 reserved, duplicates), reserved names and numbers, proto3 rules, enums, map keys, oneofs, rpc types and naming style.",
      "ពិនិត្យឯកសារ .proto៖ កំហុស syntax ជាមួយបន្ទាត់ និងជួរឈរ លេខវាល (1 ដល់ 536870911, 19000-19999 កក់, ស្ទួន) ឈ្មោះ និងលេខដែលកក់ ច្បាប់ proto3 enum map key oneof ប្រភេទ rpc និងរចនាប័ទ្មឈ្មោះ។",
    ],
    use: [
      "Use it in review or CI: errors would fail protoc, warnings are style and compatibility advice; strict mode turns warnings into failures.",
      "ប្រើក្នុងការពិនិត្យ ឬ CI៖ កំហុសនឹងធ្វើឱ្យ protoc បរាជ័យ ការព្រមានជាដំបូន្មានរចនាប័ទ្ម និងភាពឆបគ្នា របៀបតឹងរឹងប្តូរការព្រមានជាការបរាជ័យ។",
    ],
    kind: "validator",
    options: [
      schemaBox("The .proto schema to validate.", "schema .proto ដែលត្រូវផ្ទៀងផ្ទាត់។"),
      boolOpt("strict", false, ["Treat warnings as errors.", "ចាត់ទុកការព្រមានជាកំហុស។"]),
    ],
    samples: [
      { input: SAMPLE_SCHEMA },
      {
        input:
          'syntax = "proto3";\nmessage Bad {\n  string a = 0;\n  string b = 19500;\n  string c = 2;\n  int32 c2 = 2;\n  required string d = 3;\n  map<float, string> m = 4;\n  reserved 7;\n  string e = 7;\n  Missing x = 8;\n}\nenum E { A = 1; }',
      },
    ],
    limits: LIM_PROTO,
    related: ["protocol-buffers-editor", "protocol-buffers-breaking-change-detector"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text, o) => {
      const { issues } = validateProto(text);
      const strict = o.bool("strict", false);
      const errors = count(issues, "error") + (strict ? count(issues, "warning") : 0);
      const verdict = errors ? `INVALID: ${errors} problem(s) would fail${strict ? " (strict mode)" : ""}` : "VALID: no errors";
      return out(
        `${verdict}\nerrors ${count(issues, "error")}, warnings ${count(issues, "warning")}, hints ${count(issues, "info")}\n\n${issueLines(issues).join("\n") || "No problems found."}\n`,
        "schema-validation.txt",
        "text/plain",
        { valid: !errors, errors: count(issues, "error"), warnings: count(issues, "warning") },
      );
    }),
  }),

  "protocol-buffers-schema-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត schema Protocol Buffers",
    desc: [
      "Generate a .proto schema from a JSON sample (nested objects become messages, arrays become repeated fields, numbers become int32/int64/double) or from a simple list of `name: type` lines.",
      "បង្កើត schema .proto ពីគំរូ JSON (object ដែលនៅក្នុងក្លាយជា message array ក្លាយជាវាល repeated លេខក្លាយជា int32/int64/double) ឬពីបញ្ជីបន្ទាត់ `name: type` ធម្មតា។",
    ],
    use: [
      "Use it to bootstrap a schema from an existing REST payload; review the result: one sample cannot reveal optional fields, enums or the right integer width.",
      "ប្រើដើម្បីចាប់ផ្តើម schema ពី payload REST ដែលមាន ត្រូវពិនិត្យលទ្ធផល៖ គំរូតែមួយមិនអាចបង្ហាញវាលស្រេចចិត្ត enum ឬទទឹងចំនួនគត់ត្រឹមត្រូវទេ។",
    ],
    kind: "generator",
    options: [
      {
        ...inputOpt,
        desc: [
          "JSON sample, or in fields mode lines like `id: int64`, `tags: repeated string`, `owner: User`.",
          "គំរូ JSON ឬក្នុងរបៀប fields បន្ទាត់ដូច `id: int64`, `tags: repeated string`, `owner: User`។",
        ],
      },
      selectOpt("mode", ["json", "fields"], "json", [
        "json = infer from a sample, fields = from a list of name: type lines.",
        "json = ទាញចេញពីគំរូ fields = ពីបញ្ជីបន្ទាត់ name: type។",
      ]),
      textOpt("rootName", "Root", ["Name of the top-level message.", "ឈ្មោះសារកម្រិតកំពូល។"]),
      textOpt("package", "", ["Optional package (for example acme.api.v1).", "package ជាជម្រើស (ឧទាហរណ៍ acme.api.v1)។"]),
      selectOpt("syntax", ["proto3", "proto2"], "proto3", ["proto3 (default) or proto2.", "proto3 (លំនាំដើម) ឬ proto2។"]),
      boolOpt("optional", false, [
        "Mark singular fields `optional` (explicit presence, proto3).",
        "សម្គាល់វាលតែមួយថា `optional` (វត្តមានច្បាស់លាស់ proto3)។",
      ]),
      boolOpt("wide", false, ["Use int64 for every integer.", "ប្រើ int64 សម្រាប់ចំនួនគត់ទាំងអស់។"]),
    ],
    samples: [
      {
        input:
          '{"id": 12, "name": "Sokha", "active": true, "score": 4.5, "tags": ["a","b"], "address": {"city": "Phnom Penh", "zip": 12000}, "orders": [{"sku": "x", "qty": 2}]}',
        options: { rootName: "Customer", package: "acme.crm.v1" },
      },
      {
        input: "id: int64\nname: string\ntags: repeated string\nowner: User",
        options: { mode: "fields", rootName: "Account", optional: true },
      },
    ],
    limits: LIM_PROTO,
    related: ["protocol-buffers-editor", "json-to-protocol-buffers"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text, o) => {
      const mode = o.choice("mode", ["json", "fields"], "json");
      const opts = {
        rootName: o.str("rootName", "Root", false, null, 100) ?? "Root",
        pkg: o.str("package", "", false, null, 200) ?? "",
        syntax: o.choice("syntax", ["proto3", "proto2"], "proto3"),
        optional: o.bool("optional", false),
        wide: o.bool("wide", false),
      };
      if (opts.pkg && !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/.test(opts.pkg))
        fail("INVALID_OPTION", ["The package must be lowercase dot-separated names.", "package ត្រូវជាឈ្មោះអក្សរតូចញែកដោយចុច។"]);
      let proto: string;
      let warnings: string[] = [];
      if (mode === "json") {
        try {
          ({ proto, warnings } = schemaFromJson(parseJson(text), opts));
        } catch (e) {
          if (e instanceof ProtoSyntaxError) return fail("INVALID_INPUT", ["Cannot generate: {d}.", "មិនអាចបង្កើត៖ {d}។"], { d: e.message });
          throw e;
        }
      } else {
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith("#") && !l.startsWith("//"));
        if (lines.length > 500) fail("TOO_LARGE", ["At most 500 fields.", "វាលអតិបរមា ៥០០។"]);
        const body: string[] = [];
        const seen = new Set<string>();
        let n = 1;
        for (const l of lines) {
          const m = /^([A-Za-z_][\w]*)\s*[:\s]\s*((?:repeated\s+|optional\s+)?)([\w.]+)$/.exec(l);
          if (!m)
            fail("INVALID_INPUT", ['Line "{l}" must look like name: type.', 'បន្ទាត់ "{l}" ត្រូវមានទម្រង់ name: type។'], { l: l.slice(0, 40) });
          const name = snake(m![1]);
          if (seen.has(name)) fail("INVALID_INPUT", ['Field "{n}" appears twice.', 'វាល "{n}" លេចឡើងពីរដង។'], { n: name });
          seen.add(name);
          if (!isScalar(m![3]) && !/^[A-Z]/.test(m![3]) && !m![3].includes("."))
            warnings.push(`type "${m![3]}" of ${name} is not a scalar type: use a PascalCase message name`);
          const label = m![2].trim() || (opts.syntax === "proto2" ? "optional" : opts.optional ? "optional" : "");
          if (n === 19000) n = 20000;
          body.push(`  ${label ? label + " " : ""}${m![3]} ${name} = ${n++};`);
        }
        proto = `syntax = "${opts.syntax}";\n\n${opts.pkg ? `package ${opts.pkg};\n\n` : ""}message ${pascal(opts.rootName) || "Root"} {\n${body.join("\n")}\n}\n`;
        if (/\bgoogle\.protobuf\./.test(proto)) proto = proto.replace("\nmessage", '\nimport "google/protobuf/struct.proto";\n\nmessage');
      }
      const check = validateProto(proto).issues.filter((i) => i.severity === "error");
      return out(
        proto + (warnings.length ? `\n// Notes:\n${warnings.map((w) => `// - ${w}`).join("\n")}\n` : ""),
        "schema.proto",
        "text/plain",
        { warnings: warnings.length, errors: check.length },
      );
    }),
  }),

  "protocol-buffers-encoder-decoder": defineTool({
    nameKh: "Protocol Buffers អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Convert between JSON and protobuf binary (hex or base64) with a .proto schema, or decode bytes without a schema like `protoc --decode_raw` (varint, fixed64, length-delimited, fixed32, with nested-message guesses).",
      "បំលែងរវាង JSON និង binary protobuf (hex ឬ base64) ដោយ schema .proto ឬឌីកូដ byte ដោយគ្មាន schema ដូច `protoc --decode_raw` (varint, fixed64, length-delimited, fixed32 ជាមួយការទាយសារដែលនៅក្នុង)។",
    ],
    use: [
      "Use it for one-off conversions; raw decoding is delegated to the shared Encoding engine so both families show identical field trees (08 96 01 is field 1 varint 150).",
      "ប្រើសម្រាប់ការបំលែងម្តងម្កាល ការឌីកូដដើមត្រូវបានផ្ទេរទៅម៉ាស៊ីនរួមរបស់ Encoding ដូច្នេះទាំងពីរគ្រួសារបង្ហាញដើមឈើវាលដូចគ្នា (08 96 01 គឺវាល 1 varint 150)។",
    ],
    kind: "converter",
    options: [
      {
        ...inputOpt,
        desc: ["Encode: the JSON message. Decode: the bytes as hex or base64.", "អ៊ិនកូដ៖ សារ JSON។ ឌីកូដ៖ byte ជា hex ឬ base64។"],
      },
      selectOpt("mode", ["encode", "decode", "decode-raw"], "decode-raw", [
        "encode (JSON to bytes), decode (bytes to JSON, needs schema) or decode-raw (no schema).",
        "encode (JSON ទៅ byte) decode (byte ទៅ JSON ត្រូវការ schema) ឬ decode-raw (គ្មាន schema)។",
      ]),
      areaOpt("schema", "", ["The .proto schema (encode and decode modes).", "schema .proto (របៀប encode និង decode)។"]),
      textOpt("messageName", "", ["Message to use (default: the first message).", "សារដែលត្រូវប្រើ (លំនាំដើម៖ សារទីមួយ)។"]),
      selectOpt("format", ["auto", "hex", "base64"], "auto", [
        "How the bytes are written (auto detects hex or base64).",
        "របៀបសរសេរ byte (auto រកឃើញ hex ឬ base64)។",
      ]),
      selectOpt("view", ["json", "tree"], "tree", ["decode-raw output: JSON or a text tree.", "លទ្ធផល decode-raw៖ JSON ឬដើមឈើអត្ថបទ។"]),
    ],
    samples: [
      { input: "08 96 01 12 07 74 65 73 74 69 6e 67", options: { mode: "decode-raw" } },
      {
        input: '{"id": 150, "customer": "testing", "items": [{"sku": "A1", "qty": 2}], "status": "PAID"}',
        options: { mode: "encode", schema: SAMPLE_SCHEMA, messageName: "Order", format: "hex" },
      },
    ],
    limits: [
      "Raw decoding cannot tell strings from nested messages or int32 from sint32: guesses are listed, not asserted. Input is capped at 1 MB; groups are rejected.",
      "ការឌីកូដដើមមិនអាចបែងចែក string ពីសារដែលនៅក្នុង ឬ int32 ពី sint32 បានទេ៖ ការទាយត្រូវបានរាយ មិនបានអះអាង។ ទិន្នន័យកំណត់ ១ MB; group ត្រូវបានបដិសេធ។",
    ],
    related: ["protocol-buffers-to-json", "json-to-protocol-buffers"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromBoth(async (text, o) => {
      const mode = o.choice("mode", ["encode", "decode", "decode-raw"], "decode-raw");
      const fmt = o.choice("format", ["auto", "hex", "base64"], "auto");
      if (mode === "encode") {
        const { bytes, message } = await jsonToBytes(requireSchema(o), o.str("messageName", "") ?? "", parseJson(text));
        return out(
          `Message: ${message}\nBytes: ${bytes.length}\nhex: ${toHex(bytes)}\nbase64: ${bytesToText(bytes, "base64")}\n\n${wireText(decodeWire(bytes))}\n`,
          "protobuf.txt",
          "text/plain",
          { bytes: bytes.length },
        );
      }
      const bytes = bytesFromText(text, fmt);
      if (mode === "decode") {
        const { json, message } = await bytesToJson(requireSchema(o), o.str("messageName", "") ?? "", bytes);
        return out(`Message: ${message}\n${JSON.stringify(json, null, 2)}\n`, "protobuf.json", "application/json", { bytes: bytes.length });
      }
      const fields = decodeWire(bytes);
      return out(
        (o.choice("view", ["json", "tree"], "tree") === "json" ? JSON.stringify(wireJson(fields), null, 2) : wireText(fields)) + "\n",
        "protobuf.txt",
        "text/plain",
        { fields: fields.length, bytes: bytes.length },
      );
    }),
  }),

  "protocol-buffers-to-json": defineTool({
    nameKh: "Protocol Buffers ទៅ JSON",
    desc: [
      "Decode protobuf binary (hex or base64) into JSON using a .proto schema: enums by name, 64-bit integers as strings, bytes as base64, oneof and map fields supported.",
      "ឌីកូដ binary protobuf (hex ឬ base64) ទៅជា JSON ដោយ schema .proto៖ enum តាមឈ្មោះ ចំនួនគត់ 64 ប៊ីតជា string bytes ជា base64 គាំទ្រ oneof និង map។",
    ],
    use: [
      "Use it to read a captured gRPC message body or a stored blob; without a schema fall back to the raw decoder of the encoder/decoder tool.",
      "ប្រើដើម្បីអានខ្លឹមសារសារ gRPC ដែលបានចាប់ ឬ blob ដែលបានរក្សាទុក បើគ្មាន schema ប្រើឧបករណ៍ឌីកូដដើម។",
    ],
    kind: "converter",
    options: [
      { ...inputOpt, desc: ["The protobuf bytes as hex or base64.", "byte protobuf ជា hex ឬ base64។"] },
      areaOpt("schema", "", ["The .proto schema describing the message.", "schema .proto ដែលពិពណ៌នាសារ។"], true),
      textOpt("messageName", "", ["Message to decode as (default: the first).", "សារដែលត្រូវឌីកូដ (លំនាំដើម៖ ទីមួយ)។"]),
      selectOpt("format", ["auto", "hex", "base64"], "auto", ["Byte text format.", "ទម្រង់អត្ថបទ byte។"]),
      boolOpt("defaults", false, ["Include fields that hold their default value.", "រួមបញ្ចូលវាលដែលមានតម្លៃលំនាំដើម។"]),
    ],
    samples: [
      {
        input: "08 96 01 12 07 74 65 73 74 69 6e 67",
        options: { schema: 'syntax = "proto3"; message Person { int32 id = 1; string name = 2; }', messageName: "Person" },
      },
      { input: "CgJBMRACGAE=", options: { schema: SAMPLE_SCHEMA, messageName: "Order.Item", format: "base64", defaults: true } },
    ],
    limits: LIM_PROTO,
    related: ["json-to-protocol-buffers", "protocol-buffers-encoder-decoder"],
    ui: { inputLanguage: "text", outputLanguage: "json" },
    run: fromBoth(async (text, o) => {
      const bytes = bytesFromText(text, o.choice("format", ["auto", "hex", "base64"] as const, "auto"));
      const { json, message } = await bytesToJson(requireSchema(o), o.str("messageName", "") ?? "", bytes, {
        defaults: o.bool("defaults", false),
      });
      return out(`${JSON.stringify(json, null, 2)}\n`, "message.json", "application/json", { message, bytes: bytes.length });
    }),
  }),

  "json-to-protocol-buffers": defineTool({
    nameKh: "JSON ទៅ Protocol Buffers",
    desc: [
      "Encode a JSON message into protobuf binary using a .proto schema (snake_case and camelCase keys both accepted), with hex, base64 and an annotated wire breakdown.",
      "អ៊ិនកូដសារ JSON ទៅជា binary protobuf ដោយ schema .proto (ទទួលទាំង key snake_case និង camelCase) ជាមួយ hex base64 និងការបំបែក wire ដែលមានចំណារ។",
    ],
    use: [
      "Use it to craft a request body for a gRPC call or a test fixture; the JSON is verified against the schema first and mismatches are named.",
      "ប្រើដើម្បីបង្កើតខ្លឹមសារសំណើសម្រាប់ការហៅ gRPC ឬ fixture សាកល្បង JSON ត្រូវបានផ្ទៀងផ្ទាត់ជាមួយ schema មុន ហើយចង្អុលអ្វីដែលមិនត្រូវគ្នា។",
    ],
    kind: "converter",
    options: [
      { ...inputOpt, desc: ["The JSON message.", "សារ JSON។"] },
      areaOpt("schema", "", ["The .proto schema describing the message.", "schema .proto ដែលពិពណ៌នាសារ។"], true),
      textOpt("messageName", "", ["Message to encode as (default: the first).", "សារដែលត្រូវអ៊ិនកូដ (លំនាំដើម៖ ទីមួយ)។"]),
      selectOpt("outputFormat", ["hex", "base64", "both"], "both", ["Output format.", "ទម្រង់លទ្ធផល។"]),
    ],
    samples: [
      {
        input: '{"id":150,"name":"testing"}',
        options: { schema: 'syntax = "proto3"; message Person { int32 id = 1; string name = 2; }', outputFormat: "hex" },
      },
      {
        input: '{"customer":"Sok","items":[{"sku":"A1","qty":2}],"status":"SHIPPED","labels":{"k":"v"},"card_token":"tok_1"}',
        options: { schema: SAMPLE_SCHEMA, messageName: "Order" },
      },
    ],
    limits: LIM_PROTO,
    related: ["protocol-buffers-to-json", "protocol-buffers-encoder-decoder", "grpc-request-builder"],
    ui: { inputLanguage: "json", outputLanguage: "text" },
    run: fromBoth(async (text, o) => {
      const { bytes, message } = await jsonToBytes(requireSchema(o), o.str("messageName", "") ?? "", parseJson(text));
      const of = o.choice("outputFormat", ["hex", "base64", "both"], "both");
      const lines = [`Message: ${message}`, `Bytes: ${bytes.length}`];
      if (of !== "base64") lines.push(`hex: ${toHex(bytes)}`);
      if (of !== "hex") lines.push(`base64: ${bytesToText(bytes, "base64")}`);
      lines.push("", "Wire breakdown:", wireText(decodeWire(bytes)));
      return out(lines.join("\n") + "\n", "message.txt", "text/plain", { bytes: bytes.length });
    }),
  }),

  "protocol-buffers-schema-comparison": defineTool({
    nameKh: "ឧបករណ៍ប្រៀបធៀប schema Protocol Buffers",
    desc: [
      "Compare two .proto schemas and list every difference: added, removed and changed messages, fields, enum values, services and rpcs, each marked breaking, risky or safe.",
      "ប្រៀបធៀប schema .proto ពីរ ហើយរាយភាពខុសគ្នាទាំងអស់៖ message វាល តម្លៃ enum service និង rpc ដែលបានបន្ថែម លុប និងផ្លាស់ប្តូរ ដោយសម្គាល់ថាបំបែក ប្រថុយ ឬសុវត្ថិភាព។",
    ],
    use: [
      "Use it to review a schema change in a pull request; the breaking-change detector shows only what can break consumers.",
      "ប្រើដើម្បីពិនិត្យការផ្លាស់ប្តូរ schema ក្នុង pull request ឧបករណ៍រកការបំបែកបង្ហាញតែអ្វីដែលអាចបំបែកអ្នកប្រើ។",
    ],
    kind: "comparison",
    options: twoSchemas(),
    samples: [
      { input: OLD, options: { other: NEW } },
      {
        input: 'syntax = "proto3"; message A { string x = 1; }',
        options: { other: 'syntax = "proto3"; message A { string x = 1; int32 y = 2; } message B { bool z = 1; }' },
      },
    ],
    limits: LIM_PROTO,
    related: ["protocol-buffers-breaking-change-detector", "protocol-buffers-validator"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromBoth((text, o) => {
      const a = parseOrFail(text);
      const b = parseOrFail(o.str("other", "", true, null, 1_000_000) ?? "");
      const ch = diffSchemas(a, b);
      const n = (s: Change["severity"]) => ch.filter((c) => c.severity === s).length;
      return out(
        `Changes: ${ch.length} (breaking ${n("breaking")}, risky ${n("warning")}, safe ${n("info")})\n\n${changeLines(ch).join("\n") || "The schemas are equivalent."}\n`,
        "schema-comparison.txt",
        "text/plain",
        { changes: ch.length, breaking: n("breaking") },
      );
    }),
  }),

  "protocol-buffers-breaking-change-detector": defineTool({
    nameKh: "ឧបករណ៍រកការផ្លាស់ប្តូរបំបែក Protocol Buffers",
    desc: [
      "Decide whether a schema change is safe for existing clients and stored data: field number reuse, type changes, removed fields without reserved, enum value removal, rpc and streaming changes, package and service renames.",
      "សម្រេចថាតើការផ្លាស់ប្តូរ schema មានសុវត្ថិភាពសម្រាប់ client និងទិន្នន័យដែលមានឬអត់៖ ប្រើលេខវាលឡើងវិញ ប្តូរប្រភេទ លុបវាលដោយគ្មាន reserved លុបតម្លៃ enum ប្តូរ rpc និង streaming ប្តូរឈ្មោះ package និង service។",
    ],
    use: [
      "Use it as a CI gate on the old vs new schema; the verdict fails on breaking changes (and on risky ones when failOn is warning).",
      "ប្រើជាច្រកត្រួតពិនិត្យ CI លើ schema ចាស់ធៀបថ្មី សេចក្តីសម្រេចបរាជ័យនៅពេលមានការបំបែក (និងប្រថុយនៅពេល failOn ជា warning)។",
    ],
    kind: "validator",
    options: [
      ...twoSchemas(),
      selectOpt("failOn", ["breaking", "warning"], "breaking", [
        "Fail on breaking changes only, or also on risky ones.",
        "បរាជ័យលើការបំបែកតែប៉ុណ្ណោះ ឬលើការប្រថុយផងដែរ។",
      ]),
      textOpt("ignoreRules", "", [
        "Rule ids to ignore, comma separated (for example field-renamed).",
        "លេខសម្គាល់ច្បាប់ដែលត្រូវរំលង ញែកដោយក្បៀស (ឧទាហរណ៍ field-renamed)។",
      ]),
    ],
    samples: [
      { input: OLD, options: { other: NEW } },
      {
        input: 'syntax = "proto3"; package a.v1; message M { string x = 1; } service S { rpc Go(M) returns (M); }',
        options: {
          other: 'syntax = "proto3"; package a.v2; message M { string x = 1; } service Renamed { rpc Go(M) returns (M); }',
          failOn: "warning",
        },
      },
    ],
    limits: LIM_PROTO,
    related: ["protocol-buffers-schema-comparison", "protocol-buffers-validator"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromBoth((text, o) => {
      const a = parseOrFail(text);
      const b = parseOrFail(o.str("other", "", true, null, 1_000_000) ?? "");
      const ignore = new Set(
        (o.str("ignoreRules", "") ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      );
      const ch = diffSchemas(a, b).filter((c) => !ignore.has(c.rule) && c.severity !== "info");
      const breaking = ch.filter((c) => c.severity === "breaking").length;
      const risky = ch.length - breaking;
      const fail1 = breaking > 0 || (o.choice("failOn", ["breaking", "warning"], "breaking") === "warning" && risky > 0);
      return out(
        `${fail1 ? "BREAKING: this change is not backward compatible" : "COMPATIBLE: no blocking change found"}\nbreaking ${breaking}, risky ${risky}\n\n${changeLines(ch).join("\n") || "No breaking or risky change detected."}\n\nRule of thumb: never reuse or renumber a field, reserve what you delete, add instead of change.\n`,
        "breaking-changes.txt",
        "text/plain",
        { breaking, risky, pass: !fail1 },
      );
    }),
  }),
};

function requireSchema(o: Opts): string {
  const s = o.str("schema", "", false, null, 1_000_000) ?? "";
  if (!s.trim())
    fail("NEED_SCHEMA", [
      "Give a .proto schema (and the message name) so the JSON can be converted.",
      "សូមផ្តល់ schema .proto (និងឈ្មោះសារ) ដើម្បីបំលែង JSON។",
    ]);
  return s;
}

void numOpt;
