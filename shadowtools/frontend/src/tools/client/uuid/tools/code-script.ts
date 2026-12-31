/* Code emitters for the scripting languages: JavaScript, TypeScript, Python, Ruby, PHP and Dart (UUID v4, v7, v5, parse and format). */
import { L, RFC_LINE, genHeader, indent, joinBlocks, select, type Block, type Ctx, type LangSpec } from "../core/codegen";

const NS = {
  dns: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  url: "6ba7b811-9dad-11d1-80b4-00c04fd430c8",
  oid: "6ba7b812-9dad-11d1-80b4-00c04fd430c8",
  x500: "6ba7b814-9dad-11d1-80b4-00c04fd430c8",
};
const RE_BODY =
  "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|0{8}-0{4}-0{4}-0{4}-0{12}|f{8}-f{4}-f{4}-f{4}-f{12}";
const RE_PLAIN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export const JS_SPEC: LangSpec = {
  runtimes: true,
  sources: {
    values: ["native", "uuid-package"],
    def: "native",
    desc: ["Built-in crypto, or the uuid npm package.", "crypto ដែលភ្ជាប់មកជាមួយ ឬកញ្ចប់ npm uuid។"],
  },
};

// -------------------------------------------------------------------------------------------------- JavaScript / TypeScript
export function jsEmit(c: Ctx, ts: boolean): string {
  const cls = c.style === "class";
  const browser = c.runtime === "browser";
  const pkg = c.source === "uuid-package";
  const T = (t: string) => (ts ? t : "");
  const decl = (key: Parameters<Ctx["n"]>[0], async = false) =>
    cls ? `static ${async ? "async " : ""}${c.n(key)}` : `export ${async ? "async " : ""}function ${c.n(key)}`;
  const call = (key: Parameters<Ctx["n"]>[0]) => (cls ? `${c.className}.${c.n(key)}` : c.n(key));
  const imports: string[] = [];
  if (pkg) {
    const names = [
      c.has.v4 && "v4",
      c.has.v5 && "v5",
      c.has.v7 && "v7",
      c.has.parse && "parse",
      c.has.format && "stringify",
      (c.has.parse || c.has.v5) && "validate",
    ].filter(Boolean);
    imports.push(`import { ${names.join(", ")} } from "uuid";`);
  } else if (!browser) {
    const names = [c.has.v4 && "randomUUID", c.has.v7 && "randomBytes", c.has.v5 && "createHash"].filter(Boolean);
    if (names.length) imports.push(`import { ${names.join(", ")} } from "node:crypto";`);
  }
  const v4Call = pkg ? "v4()" : browser ? "crypto.randomUUID()" : "randomUUID()";
  const rand = browser ? "crypto.getRandomValues(new Uint8Array(16))" : "randomBytes(16)";
  const bytesT = T(": Uint8Array");
  const blocks: Block[] = [
    { needs: ["parse", "v5", "format"], lines: [`const UUID_RE = /^(?:${RE_BODY})$/i;`] },
    {
      needs: ["v7", "v5", "format"],
      lines: L(`
function bytesToUuid(b${T(": Uint8Array")})${T(": string")} {
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
}`),
    },
    { f: "v4", lines: [`${decl("v4")}()${T(": string")} {`, `  return ${v4Call};`, "}"], snippet: [`const v4Id = ${v4Call};`] },
    {
      f: "v7",
      lines: pkg
        ? [`${decl("v7")}()${T(": string")} {`, "  return v7();", "}"]
        : L(`
${decl("v7")}(timestampMs${T(": number")} = Date.now())${T(": string")} {
  if (!Number.isSafeInteger(timestampMs) || timestampMs < 0 || timestampMs > 0xffffffffffff) throw new RangeError("timestampMs must fit in 48 bits");
  const b${bytesT} = ${rand};
  for (let i = 0; i < 6; i += 1) b[i] = Math.floor(timestampMs / 2 ** (8 * (5 - i))) % 256;
  b[6] = (b[6] & 0x0f) | 0x70; // version 7
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 9562 variant
  return bytesToUuid(b);
}`),
    },
    {
      needs: ["v5"],
      lines: [
        `export const NAMESPACE_DNS = "${NS.dns}";`,
        `export const NAMESPACE_URL = "${NS.url}";`,
        `export const NAMESPACE_OID = "${NS.oid}";`,
        `export const NAMESPACE_X500 = "${NS.x500}";`,
      ],
    },
    {
      f: "v5",
      lines: pkg
        ? [
            `${decl("v5")}(name${T(": string")}, namespace${T(": string")} = NAMESPACE_DNS)${T(": string")} {`,
            "  return v5(name, namespace);",
            "}",
          ]
        : L(`
${decl("v5", browser)}(name${T(": string")}, namespace${T(": string")} = NAMESPACE_DNS)${T(browser ? ": Promise<string>" : ": string")} {
  if (!${call("valid")}(namespace)) throw new TypeError("namespace must be a UUID");
  const hex = namespace.replaceAll("-", "");
  const ns${bytesT} = Uint8Array.from({ length: 16 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16));
${
  browser
    ? `  const nameBytes = new TextEncoder().encode(name);
  const data = new Uint8Array(16 + nameBytes.length);
  data.set(ns);
  data.set(nameBytes, 16);
  const b${bytesT} = new Uint8Array(await crypto.subtle.digest("SHA-1", data)).slice(0, 16);`
    : `  const b${bytesT} = createHash("sha1").update(ns).update(name, "utf8").digest().subarray(0, 16);`
}
  b[6] = (b[6] & 0x0f) | 0x50; // version 5
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 9562 variant
  return bytesToUuid(b);
}`),
      snippet: pkg
        ? [`const v5Id = v5("www.example.com", "${NS.dns}");`]
        : browser
          ? L(`
const v5Data = new Uint8Array([...Array.from({ length: 16 }, (_, i) => parseInt("${NS.dns}".replaceAll("-", "").slice(i * 2, i * 2 + 2), 16)), ...new TextEncoder().encode("www.example.com")]);
const v5Bytes = new Uint8Array(await crypto.subtle.digest("SHA-1", v5Data)).slice(0, 16);
v5Bytes[6] = (v5Bytes[6] & 0x0f) | 0x50;
v5Bytes[8] = (v5Bytes[8] & 0x3f) | 0x80;
const v5Hex = Array.from(v5Bytes, (x) => x.toString(16).padStart(2, "0")).join("");
const v5Id = v5Hex.slice(0, 8) + "-" + v5Hex.slice(8, 12) + "-" + v5Hex.slice(12, 16) + "-" + v5Hex.slice(16, 20) + "-" + v5Hex.slice(20);`)
          : L(`
const v5Hash = createHash("sha1").update(Buffer.from("${NS.dns}".replaceAll("-", ""), "hex")).update("www.example.com", "utf8").digest().subarray(0, 16);
v5Hash[6] = (v5Hash[6] & 0x0f) | 0x50;
v5Hash[8] = (v5Hash[8] & 0x3f) | 0x80;
const v5Hex = v5Hash.toString("hex");
const v5Id = v5Hex.slice(0, 8) + "-" + v5Hex.slice(8, 12) + "-" + v5Hex.slice(12, 16) + "-" + v5Hex.slice(16, 20) + "-" + v5Hex.slice(20);`),
    },
    {
      needs: ["parse", "v5", "format"],
      lines: L(`
${decl("valid")}(value${T(": unknown")})${T(": value is string")} {
  return typeof value === "string" && ${pkg ? "validate(value)" : "UUID_RE.test(value)"};
}`),
    },
    {
      f: "parse",
      lines: L(`
${decl("parse")}(value${T(": string")})${bytesT} {
  if (!${call("valid")}(value)) throw new TypeError("Invalid UUID: " + String(value));
  ${
    pkg
      ? "return parse(value);"
      : `const hex = value.replaceAll("-", "");
  return Uint8Array.from({ length: 16 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16));`
  }
}`),
      snippet: [
        `const isUuid = ${pkg ? 'validate("5df41881-3aed-3515-88a7-2f4a814cf09e");' : `/^(?:${RE_BODY})$/i.test("5df41881-3aed-3515-88a7-2f4a814cf09e");`}`,
      ],
    },
    {
      f: "format",
      lines: L(`
${decl("format")}(value${T(": string")}, { upper = false, compact = false, braces = false, urn = false }${T(": { upper?: boolean; compact?: boolean; braces?: boolean; urn?: boolean }")} = {})${T(": string")} {
  let s = ${pkg ? `stringify(${call("parse")}(value))` : `bytesToUuid(${call("parse")}(value))`};
  if (compact) s = s.replaceAll("-", "");
  if (upper) s = s.toUpperCase();
  if (braces) s = "{" + s + "}";
  if (urn) s = "urn:uuid:" + s;
  return s;
}`),
      snippet: L(`
const formatted = "{" + "5df41881-3aed-3515-88a7-2f4a814cf09e".toUpperCase() + "}";`),
    },
  ];
  const chosen = select(c, blocks);
  const head = genHeader("javascript", [
    RFC_LINE,
    pkg
      ? "Requires: npm install uuid (v10 or newer for v7)."
      : browser
        ? "Runs in browsers with Web Crypto (crypto.randomUUID needs a secure context: HTTPS or localhost)."
        : "Runs on Node.js 18 or newer (node:crypto).",
  ]);
  if (c.style === "snippet") {
    const body = joinBlocks(chosen.filter((b) => b.f).map((b) => [`// ${b.f}`, ...(b.snippet ?? [])]));
    return `${head}\n${imports.join("\n")}${imports.length ? "\n\n" : "\n"}${body}\n`;
  }
  const top = chosen.filter(
    (b) => !cls || b.lines[0].startsWith("const ") || b.lines[0].startsWith("function ") || b.lines[0].startsWith("export const "),
  );
  const members = chosen.filter((b) => !top.includes(b));
  const parts: string[][] = [...top.map((b) => b.lines)];
  if (cls) parts.push([`export class ${c.className} {`, ...members.flatMap((b, i) => [...(i ? [""] : []), ...indent(b.lines, 2)]), "}"]);
  else for (const b of members) parts.push(b.lines);
  return `${head}\n${imports.join("\n")}${imports.length ? "\n\n" : "\n"}${joinBlocks(parts)}\n`;
}

// ------------------------------------------------------------------------------------------------------------------ Python
export function pythonEmit(c: Ctx): string {
  const cls = c.style === "class";
  const std = c.source !== "manual";
  const def = (key: Parameters<Ctx["n"]>[0], sig: string) =>
    cls ? `def ${c.n(key)}(self${sig ? ", " : ""}${sig}):` : `def ${c.n(key)}(${sig}):`;
  const call = (key: Parameters<Ctx["n"]>[0]) => (cls ? `self.${c.n(key)}` : c.n(key));
  const imports = ["import re", ...(c.has.v7 && !std ? ["import os", "import time"] : []), "import uuid"].filter(
    (l) => l !== "import re" || c.has.parse || c.has.v5 || c.has.format,
  );
  const blocks: Block[] = [
    { needs: ["parse", "v5", "format"], lines: [`_UUID_RE = re.compile(r"^${RE_PLAIN}$", re.IGNORECASE)`] },
    {
      f: "v4",
      lines: [
        def("v4", "").replace(/\):$/, ") -> uuid.UUID:"),
        '    """Random UUID (version 4) from os.urandom."""',
        "    return uuid.uuid4()",
      ],
      snippet: ["id_v4 = uuid.uuid4()"],
    },
    {
      f: "v7",
      lines: std
        ? [
            def("v7", "").replace(/\):$/, ") -> uuid.UUID:"),
            '    """Time-ordered UUID (version 7). uuid.uuid7() exists in Python 3.14 and newer."""',
            "    return uuid.uuid7()",
          ]
        : [
            def("v7", "timestamp_ms: int | None = None").replace(/\):$/, ") -> uuid.UUID:"),
            '    """Time-ordered UUID (version 7), RFC 9562 section 5.7, for Python older than 3.14."""',
            "    ms = time.time_ns() // 1_000_000 if timestamp_ms is None else timestamp_ms",
            '    b = bytearray(ms.to_bytes(6, "big") + os.urandom(10))',
            "    b[6] = (b[6] & 0x0F) | 0x70  # version 7",
            "    b[8] = (b[8] & 0x3F) | 0x80  # RFC 9562 variant",
            "    return uuid.UUID(bytes=bytes(b))",
          ],
      snippet: std
        ? ["id_v7 = uuid.uuid7()  # Python 3.14+"]
        : L(`
ms = time.time_ns() // 1_000_000
b = bytearray(ms.to_bytes(6, "big") + os.urandom(10))
b[6] = (b[6] & 0x0F) | 0x70
b[8] = (b[8] & 0x3F) | 0x80
id_v7 = uuid.UUID(bytes=bytes(b))`),
    },
    {
      f: "v5",
      lines: [
        def("v5", "name: str, namespace: uuid.UUID = uuid.NAMESPACE_DNS").replace(/\):$/, ") -> uuid.UUID:"),
        '    """Name-based UUID (version 5, SHA-1) of a name inside a namespace."""',
        "    return uuid.uuid5(namespace, name)",
      ],
      snippet: ['id_v5 = uuid.uuid5(uuid.NAMESPACE_DNS, "www.example.com")'],
    },
    {
      f: "parse",
      lines: [
        def("parse", "value: str").replace(/\):$/, ") -> uuid.UUID:"),
        '    """Strict 8-4-4-4-12 parse (uuid.UUID alone also accepts braces, urn: and missing hyphens)."""',
        "    if not _UUID_RE.fullmatch(value):",
        '        raise ValueError(f"Invalid UUID: {value!r}")',
        "    return uuid.UUID(value)",
        "",
        def("valid", "value: object").replace(/\):$/, ") -> bool:"),
        "    return isinstance(value, str) and _UUID_RE.fullmatch(value) is not None",
      ],
      snippet: L(`
is_valid = re.fullmatch(r"${RE_PLAIN}", "5df41881-3aed-3515-88a7-2f4a814cf09e", re.IGNORECASE) is not None
parsed = uuid.UUID("5df41881-3aed-3515-88a7-2f4a814cf09e")`),
    },
    {
      f: "format",
      lines: L(`
${def("format", "value: str, upper: bool = False, compact: bool = False, braces: bool = False, urn: bool = False").replace(/\):$/, ") -> str:")}
    u = ${call("parse")}(value)
    s = u.hex if compact else str(u)
    if upper:
        s = s.upper()
    if braces:
        s = "{" + s + "}"
    if urn:
        s = "urn:uuid:" + s
    return s`),
      snippet: ['formatted = "{" + str(uuid.UUID("5df41881-3aed-3515-88a7-2f4a814cf09e")).upper() + "}"'],
    },
  ];
  const chosen = select(c, blocks);
  const head = genHeader("python", [
    RFC_LINE,
    std
      ? "uuid.uuid7() needs Python 3.14 or newer; choose the manual source for older versions."
      : "Works on Python 3.10 or newer (standard library only).",
  ]);
  if (c.style === "snippet")
    return `${head}\n${imports.join("\n")}\n\n${joinBlocks(chosen.filter((b) => b.f).map((b) => [`# ${b.f}`, ...(b.snippet ?? [])]))}\n`;
  const helpers = chosen.filter((b) => !b.f);
  const members = chosen.filter((b) => b.f);
  const body = cls
    ? [`class ${c.className}:`, ...members.flatMap((b, i) => [...(i ? [""] : []), ...indent(b.lines, 4)])]
    : members.flatMap((b, i) => [...(i ? ["", ""] : []), ...b.lines]);
  const gap = helpers.length ? `${joinBlocks(helpers.map((h) => h.lines))}\n\n\n` : "";
  return `${head}\n${imports.join("\n")}\n\n${gap}${body.join("\n")}\n`;
}

// -------------------------------------------------------------------------------------------------------------------- Ruby
export function rubyEmit(c: Ctx): string {
  const cls = c.style === "class";
  const std = c.source !== "manual";
  const requires = ["securerandom", ...(c.has.v5 ? ["digest/sha1"] : [])].map((r) => `require "${r}"`);
  const call = (key: Parameters<Ctx["n"]>[0]) => c.n(key);
  const blocks: Block[] = [
    { needs: ["parse", "v5", "format"], lines: [`UUID_RE = /\\A(?:${RE_BODY})\\z/i`] },
    {
      needs: ["v7", "v5", "format"],
      lines: L(`
def self.bytes_to_uuid(bytes)
  hex = bytes.unpack1("H*")
  "#{hex[0, 8]}-#{hex[8, 4]}-#{hex[12, 4]}-#{hex[16, 4]}-#{hex[20, 12]}"
end`),
    },
    {
      f: "v4",
      lines: L(`
def ${c.n("v4")}
  SecureRandom.uuid
end`),
      snippet: ["id_v4 = SecureRandom.uuid"],
    },
    {
      f: "v7",
      lines: std
        ? L(`
# SecureRandom.uuid_v7 needs Ruby 3.3 or newer.
def ${c.n("v7")}
  SecureRandom.uuid_v7
end`)
        : L(`
def ${c.n("v7")}(timestamp_ms = Process.clock_gettime(Process::CLOCK_REALTIME, :millisecond))
  bytes = ([timestamp_ms].pack("Q>")[2, 6] + SecureRandom.random_bytes(10)).bytes
  bytes[6] = (bytes[6] & 0x0f) | 0x70 # version 7
  bytes[8] = (bytes[8] & 0x3f) | 0x80 # RFC 9562 variant
  bytes_to_uuid(bytes.pack("C*"))
end`),
      snippet: std
        ? ["id_v7 = SecureRandom.uuid_v7 # Ruby 3.3+"]
        : L(`
v7_bytes = ([(Time.now.to_f * 1000).to_i].pack("Q>")[2, 6] + SecureRandom.random_bytes(10)).bytes
v7_bytes[6] = (v7_bytes[6] & 0x0f) | 0x70
v7_bytes[8] = (v7_bytes[8] & 0x3f) | 0x80
v7_hex = v7_bytes.pack("C*").unpack1("H*")
id_v7 = "#{v7_hex[0, 8]}-#{v7_hex[8, 4]}-#{v7_hex[12, 4]}-#{v7_hex[16, 4]}-#{v7_hex[20, 12]}"`),
    },
    {
      f: "v5",
      lines: L(`
NAMESPACE_DNS = "${NS.dns}"
NAMESPACE_URL = "${NS.url}"
NAMESPACE_OID = "${NS.oid}"
NAMESPACE_X500 = "${NS.x500}"

def ${c.n("v5")}(name, namespace = NAMESPACE_DNS)
  raise ArgumentError, "namespace must be a UUID" unless ${call("valid")}(namespace)

  digest = Digest::SHA1.digest([namespace.delete("-")].pack("H*") + name.to_s.encode("UTF-8").b)
  bytes = digest.bytes.first(16)
  bytes[6] = (bytes[6] & 0x0f) | 0x50 # version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80 # RFC 9562 variant
  bytes_to_uuid(bytes.pack("C*"))
end`),
      snippet: L(`
v5_bytes = Digest::SHA1.digest(["${NS.dns}".delete("-")].pack("H*") + "www.example.com".b).bytes.first(16)
v5_bytes[6] = (v5_bytes[6] & 0x0f) | 0x50
v5_bytes[8] = (v5_bytes[8] & 0x3f) | 0x80
v5_hex = v5_bytes.pack("C*").unpack1("H*")
id_v5 = "#{v5_hex[0, 8]}-#{v5_hex[8, 4]}-#{v5_hex[12, 4]}-#{v5_hex[16, 4]}-#{v5_hex[20, 12]}"`),
    },
    {
      needs: ["parse", "v5", "format"],
      lines: L(`
def ${c.n("valid")}(value)
  value.is_a?(String) && UUID_RE.match?(value)
end`),
    },
    {
      f: "parse",
      lines: L(`
# Returns the 16 raw bytes of a valid UUID string.
def ${c.n("parse")}(value)
  raise ArgumentError, "Invalid UUID: #{value.inspect}" unless ${call("valid")}(value)

  [value.delete("-")].pack("H*")
end`),
      snippet: [`is_valid = /\\A(?:${RE_BODY})\\z/i.match?("5df41881-3aed-3515-88a7-2f4a814cf09e")`],
    },
    {
      f: "format",
      lines: L(`
def ${c.n("format")}(value, upper: false, compact: false, braces: false, urn: false)
  s = bytes_to_uuid(${call("parse")}(value))
  s = s.delete("-") if compact
  s = s.upcase if upper
  s = "{#{s}}" if braces
  s = "urn:uuid:#{s}" if urn
  s
end`),
      snippet: ['formatted = "{#{"5df41881-3aed-3515-88a7-2f4a814cf09e".upcase}}"'],
    },
  ];
  const chosen = select(c, blocks);
  const head = genHeader("ruby", [
    RFC_LINE,
    std
      ? "SecureRandom.uuid_v7 needs Ruby 3.3 or newer; choose the manual source for older versions."
      : "Standard library only (securerandom, digest).",
  ]);
  if (c.style === "snippet")
    return `${head}\n${requires.join("\n")}\n\n${joinBlocks(chosen.filter((b) => b.f).map((b) => [`# ${b.f}`, ...(b.snippet ?? [])]))}\n`;
  // Module functions: `def self.x` inside a module (function style) or instance methods inside a class (class style).
  const asModule = (lines: string[]) =>
    lines.map((l) => (cls ? l.replace(/^def self\./, "def ") : l.replace(/^def (?!self\.)/, "def self.")));
  const body = chosen.map((b) => asModule(b.lines));
  const inner = body.map((b) => indent(b, 2));
  const kind = cls ? "class" : "module";
  const text = [`${kind} ${c.className}`, ...inner.flatMap((b, i) => [...(i ? [""] : []), ...b]), "end"].join("\n");
  return `${head}\n${requires.join("\n")}\n\n${text}\n`;
}

// ---------------------------------------------------------------------------------------------------------------------- PHP
export function phpEmit(c: Ctx): string {
  const cls = c.style === "class";
  const ns = c.packageName ? `namespace ${c.packageName};\n\n` : "";
  const uses = ["use Ramsey\\Uuid\\Uuid;", "use Ramsey\\Uuid\\UuidInterface;"];
  const f = (key: Parameters<Ctx["n"]>[0], sig: string, ret: string) =>
    cls ? `public static function ${c.n(key)}(${sig}): ${ret}` : `function ${c.n(key)}(${sig}): ${ret}`;
  const call = (key: Parameters<Ctx["n"]>[0]) => (cls ? `self::${c.n(key)}` : c.n(key));
  const blocks: Block[] = [
    {
      f: "v4",
      lines: L(`
${f("v4", "", "UuidInterface")}
{
    return Uuid::uuid4();
}`),
      snippet: ["$idV4 = Uuid::uuid4();"],
    },
    {
      f: "v7",
      lines: L(`
${f("v7", "", "UuidInterface")}
{
    return Uuid::uuid7(); // ramsey/uuid 4.7 or newer
}`),
      snippet: ["$idV7 = Uuid::uuid7(); // ramsey/uuid 4.7+"],
    },
    {
      f: "v5",
      lines: L(`
${f("v5", "string $name, string $namespace = Uuid::NAMESPACE_DNS", "UuidInterface")}
{
    return Uuid::uuid5($namespace, $name);
}`),
      snippet: ["$idV5 = Uuid::uuid5(Uuid::NAMESPACE_DNS, 'www.example.com');"],
    },
    {
      needs: ["parse", "v5", "format"],
      lines: L(`
${f("valid", "mixed $value", "bool")}
{
    return is_string($value) && Uuid::isValid($value);
}`),
    },
    {
      f: "parse",
      lines: L(`
${f("parse", "string $value", "UuidInterface")}
{
    if (!${call("valid")}($value)) {
        throw new \\InvalidArgumentException('Invalid UUID');
    }

    return Uuid::fromString($value);
}`),
      snippet: ["$isValid = Uuid::isValid('5df41881-3aed-3515-88a7-2f4a814cf09e');"],
    },
    {
      f: "format",
      lines: L(`
${f("format", "string $value, bool $upper = false, bool $compact = false, bool $braces = false, bool $urn = false", "string")}
{
    $uuid = ${call("parse")}($value);
    $s = $compact ? $uuid->getHex()->toString() : $uuid->toString();
    if ($upper) {
        $s = strtoupper($s);
    }
    if ($braces) {
        $s = '{' . $s . '}';
    }
    if ($urn) {
        $s = 'urn:uuid:' . $s;
    }

    return $s;
}`),
      snippet: ["$formatted = '{' . strtoupper(Uuid::fromString('5df41881-3aed-3515-88a7-2f4a814cf09e')->toString()) . '}';"],
    },
  ];
  const chosen = select(c, blocks);
  const head = genHeader("php", [
    RFC_LINE,
    "Requires: composer require ramsey/uuid (4.7 or newer for v7). PHP has no built-in UUID generator.",
  ]);
  if (c.style === "snippet")
    return `<?php\n${head}\n\ndeclare(strict_types=1);\n\n${uses[0]}\n\n${joinBlocks(chosen.filter((b) => b.f).map((b) => [`// ${b.f}`, ...(b.snippet ?? [])]))}\n`;
  const body = cls
    ? [`final class ${c.className}`, "{", ...chosen.flatMap((b, i) => [...(i ? [""] : []), ...indent(b.lines, 4)]), "}"]
    : chosen.flatMap((b, i) => [...(i ? [""] : []), ...b.lines]);
  return `<?php\n${head}\n\ndeclare(strict_types=1);\n\n${ns}${uses.join("\n")}\n\n${body.join("\n")}\n`;
}

// --------------------------------------------------------------------------------------------------------------------- Dart
export function dartEmit(c: Ctx): string {
  const cls = c.style === "class";
  const f = (key: Parameters<Ctx["n"]>[0], ret: string, sig: string) =>
    cls ? `static ${ret} ${c.n(key)}(${sig})` : `${ret} ${c.n(key)}(${sig})`;
  const call = (key: Parameters<Ctx["n"]>[0]) => (cls ? `${c.className}.${c.n(key)}` : c.n(key));
  const blocks: Block[] = [
    { needs: ["v4", "v7", "v5"], lines: [cls ? "static const _uuid = Uuid();" : "const _uuid = Uuid();"] },
    { f: "v4", lines: [`${f("v4", "String", "")} => _uuid.v4();`], snippet: ["final idV4 = const Uuid().v4();"] },
    { f: "v7", lines: [`${f("v7", "String", "")} => _uuid.v7(); // uuid package 4.x`], snippet: ["final idV7 = const Uuid().v7();"] },
    {
      f: "v5",
      lines: [`${f("v5", "String", "String name, [String? namespace]")} => _uuid.v5(namespace ?? Namespace.dns.value, name);`],
      snippet: ["final idV5 = const Uuid().v5(Namespace.dns.value, 'www.example.com');"],
    },
    {
      needs: ["parse", "format"],
      lines: [
        `${f("valid", "bool", "String value")} => Uuid.isValidUUID(fromString: value, validationMode: ValidationMode.strictRFC4122);`,
      ],
    },
    {
      f: "parse",
      lines: L(`
${f("parse", "List<int>", "String value")} {
  if (!${call("valid")}(value)) throw FormatException('Invalid UUID', value);
  return Uuid.parse(value);
}`),
      snippet: ["final isValid = Uuid.isValidUUID(fromString: '5df41881-3aed-3515-88a7-2f4a814cf09e');"],
    },
    {
      f: "format",
      lines: L(`
${f("format", "String", "String value, {bool upper = false, bool compact = false, bool braces = false, bool urn = false}")} {
  var s = Uuid.unparse(${call("parse")}(value));
  if (compact) s = s.replaceAll('-', '');
  if (upper) s = s.toUpperCase();
  if (braces) s = '{$s}';
  if (urn) s = 'urn:uuid:$s';
  return s;
}`),
      snippet: ["final formatted = '{${'5df41881-3aed-3515-88a7-2f4a814cf09e'.toUpperCase()}}';"],
    },
  ];
  const chosen = select(c, blocks);
  const head = genHeader("dart", [RFC_LINE, "Requires: dart pub add uuid (package uuid 4.x; v7 and Namespace need 4.0 or newer)."]);
  const imp = "import 'package:uuid/uuid.dart';";
  if (c.style === "snippet")
    return `${head}\n${imp}\n\n${joinBlocks(chosen.filter((b) => b.f).map((b) => [`// ${b.f}`, ...(b.snippet ?? [])]))}\n`;
  const body = cls
    ? [`class ${c.className} {`, `  ${c.className}._();`, "", ...chosen.flatMap((b, i) => [...(i ? [""] : []), ...indent(b.lines, 2)]), "}"]
    : chosen.flatMap((b, i) => [...(i ? [""] : []), ...b.lines]);
  return `${head}\n${imp}\n\n${body.join("\n")}\n`;
}
