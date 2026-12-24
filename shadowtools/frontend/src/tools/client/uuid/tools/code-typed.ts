/* Code emitters for the compiled languages: Java, Kotlin, C#, Go, Rust and Swift (UUID v4, v7, v5, parse and format). */
import { L, RFC_LINE, genHeader, indent, joinBlocks, select, type Block, type Ctx, type LangSpec } from "../core/codegen";

const NS_DNS = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
const RE = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$";
type K = Parameters<Ctx["n"]>[0];
const sorted = (s: Iterable<string>) => [...new Set(s)].sort();
const body = (c: Ctx, blocks: Block[], pre: string[], open: string, close: string, ind: number): string => {
  const chosen = select(c, blocks);
  const members = chosen.flatMap((b, i) => [...(i ? [""] : []), ...indent(b.lines, ind)]);
  return [...pre, open, ...members, close].join("\n");
};
const snippet = (c: Ctx, blocks: Block[], comment: string) =>
  joinBlocks(
    select(c, blocks)
      .filter((b) => b.f)
      .map((b) => [`${comment} ${b.f}`, ...(b.snippet ?? [])]),
  );

export const JAVA_SPEC: LangSpec = {
  pkg: { def: "com.example.ids" },
  sources: {
    values: ["jdk", "uuid-creator"],
    def: "jdk",
    desc: ["JDK only, or the uuid-creator library (v7 and v5 in one call).", "ប្រើតែ JDK ឬបណ្ណាល័យ uuid-creator (v7 និង v5 ក្នុងការហៅតែមួយ)។"],
  },
};

// ---------------------------------------------------------------------------------------------------------------------- Java
export function javaEmit(c: Ctx): string {
  const lib = c.source === "uuid-creator";
  const fn = c.style !== "class";
  const st = fn ? "static " : "";
  const rnd = fn ? "RANDOM" : "random";
  const now = fn ? "System.currentTimeMillis()" : "clock.millis()";
  const call = (k: K) => (fn ? c.n(k) : `this.${c.n(k)}`);
  const imp = new Set<string>(["java.util.UUID"]);
  if (c.has.v7 && !lib) imp.add("java.security.SecureRandom");
  if (c.has.v7 && !fn && !lib) imp.add("java.time.Clock");
  if (c.has.v5 && !lib)
    [
      "java.nio.ByteBuffer",
      "java.nio.charset.StandardCharsets",
      "java.security.MessageDigest",
      "java.security.NoSuchAlgorithmException",
    ].forEach((i) => imp.add(i));
  if (c.has.parse || c.has.v5) imp.add("java.util.regex.Pattern");
  if (c.has.format) imp.add("java.util.Locale");
  if (lib) imp.add("com.github.f4b6a3.uuid.UuidCreator");
  const blocks: Block[] = [
    ...(c.has.v7 && !lib
      ? [
          {
            f: undefined,
            needs: ["v7"] as "v7"[],
            lines: fn
              ? ["private static final SecureRandom RANDOM = new SecureRandom();"]
              : [
                  "private final Clock clock;",
                  "private final SecureRandom random;",
                  "",
                  `public ${c.className}() {`,
                  "    this(Clock.systemUTC(), new SecureRandom());",
                  "}",
                  "",
                  `public ${c.className}(Clock clock, SecureRandom random) {`,
                  "    this.clock = clock;",
                  "    this.random = random;",
                  "}",
                ],
          } as Block,
        ]
      : !fn
        ? [{ needs: ["v4", "v5", "parse", "format", "v7"] as "v4"[], lines: [`public ${c.className}() {}`] } as Block]
        : []),
    { needs: ["parse", "v5"], lines: [`private static final Pattern UUID_PATTERN = Pattern.compile("${RE}");`] },
    {
      f: "v4",
      lines: lib
        ? [`public ${st}UUID ${c.n("v4")}() {`, "    return UuidCreator.getRandomBased();", "}"]
        : [
            "/** Random UUID (version 4); java.util.UUID uses SecureRandom. */",
            `public ${st}UUID ${c.n("v4")}() {`,
            "    return UUID.randomUUID();",
            "}",
          ],
      snippet: ["UUID idV4 = UUID.randomUUID();"],
    },
    {
      f: "v7",
      lines: lib
        ? [`public ${st}UUID ${c.n("v7")}() {`, "    return UuidCreator.getTimeOrderedEpoch(); // RFC 9562 version 7", "}"]
        : L(`
/** Time-ordered UUID (version 7, RFC 9562 section 5.7). java.util.UUID has no v7 generator. */
public ${st}UUID ${c.n("v7")}() {
    return ${c.n("v7")}(${now});
}

public ${st}UUID ${c.n("v7")}(long timestampMs) {
    if (timestampMs < 0 || timestampMs > 0xFFFFFFFFFFFFL) {
        throw new IllegalArgumentException("timestampMs must fit in 48 bits");
    }
    long msb = (timestampMs << 16) | 0x7000L | (${rnd}.nextInt() & 0x0FFFL); // 48-bit time, version 7, 12 random bits
    long lsb = (${rnd}.nextLong() & 0x3FFFFFFFFFFFFFFFL) | 0x8000000000000000L; // RFC variant, 62 random bits
    return new UUID(msb, lsb);
}`),
      snippet: lib
        ? ["UUID idV7 = UuidCreator.getTimeOrderedEpoch();"]
        : L(`
long v7Ms = System.currentTimeMillis();
long v7Msb = (v7Ms << 16) | 0x7000L | (new SecureRandom().nextInt() & 0x0FFFL);
long v7Lsb = (new SecureRandom().nextLong() & 0x3FFFFFFFFFFFFFFFL) | 0x8000000000000000L;
UUID idV7 = new UUID(v7Msb, v7Lsb);`),
    },
    {
      f: "v5",
      lines: lib
        ? [
            `public static final UUID NAMESPACE_DNS = UUID.fromString("${NS_DNS}");`,
            "",
            `public ${st}UUID ${c.n("v5")}(UUID namespace, String name) {`,
            "    return UuidCreator.getNameBasedSha1(namespace, name);",
            "}",
          ]
        : L(`
public static final UUID NAMESPACE_DNS = UUID.fromString("${NS_DNS}");

/** Name-based UUID (version 5, SHA-1). java.util.UUID only offers the MD5 version 3. */
public ${st}UUID ${c.n("v5")}(UUID namespace, String name) {
    try {
        MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
        sha1.update(ByteBuffer.allocate(16).putLong(namespace.getMostSignificantBits()).putLong(namespace.getLeastSignificantBits()).array());
        sha1.update(name.getBytes(StandardCharsets.UTF_8));
        byte[] h = sha1.digest();
        h[6] = (byte) ((h[6] & 0x0F) | 0x50); // version 5
        h[8] = (byte) ((h[8] & 0x3F) | 0x80); // RFC variant
        ByteBuffer bb = ByteBuffer.wrap(h);
        return new UUID(bb.getLong(), bb.getLong());
    } catch (NoSuchAlgorithmException e) {
        throw new IllegalStateException("SHA-1 is required on every Java platform", e);
    }
}`),
      snippet: lib
        ? [`UUID idV5 = UuidCreator.getNameBasedSha1(UUID.fromString("${NS_DNS}"), "www.example.com");`]
        : L(`
byte[] v5Hash;
try {
    MessageDigest v5Sha1 = MessageDigest.getInstance("SHA-1");
    UUID v5Ns = UUID.fromString("${NS_DNS}");
    v5Sha1.update(ByteBuffer.allocate(16).putLong(v5Ns.getMostSignificantBits()).putLong(v5Ns.getLeastSignificantBits()).array());
    v5Sha1.update("www.example.com".getBytes(StandardCharsets.UTF_8));
    v5Hash = v5Sha1.digest();
} catch (NoSuchAlgorithmException e) {
    throw new IllegalStateException(e);
}
v5Hash[6] = (byte) ((v5Hash[6] & 0x0F) | 0x50);
v5Hash[8] = (byte) ((v5Hash[8] & 0x3F) | 0x80);
ByteBuffer v5Buf = ByteBuffer.wrap(v5Hash);
UUID idV5 = new UUID(v5Buf.getLong(), v5Buf.getLong());`),
    },
    {
      f: "parse",
      lines: L(`
/** Strict 8-4-4-4-12 check; UUID.fromString alone also accepts shortened groups such as 1-1-1-1-1. */
public ${st}boolean ${c.n("valid")}(String value) {
    return value != null && UUID_PATTERN.matcher(value).matches();
}

public ${st}UUID ${c.n("parse")}(String value) {
    if (!${call("valid")}(value)) {
        throw new IllegalArgumentException("Invalid UUID");
    }
    return UUID.fromString(value);
}`),
      snippet: ['boolean isValid = "5df41881-3aed-3515-88a7-2f4a814cf09e".matches("' + RE + '");'],
    },
    {
      f: "format",
      lines: L(`
public ${st}String ${c.n("format")}(UUID id, boolean upper, boolean compact, boolean braces, boolean urn) {
    String s = compact ? id.toString().replace("-", "") : id.toString();
    if (upper) {
        s = s.toUpperCase(Locale.ROOT);
    }
    if (braces) {
        s = "{" + s + "}";
    }
    if (urn) {
        s = "urn:uuid:" + s;
    }
    return s;
}`),
      snippet: [
        'String formatted = "{" + UUID.fromString("5df41881-3aed-3515-88a7-2f4a814cf09e").toString().toUpperCase(java.util.Locale.ROOT) + "}";',
      ],
    },
  ];
  const head = genHeader("java", [
    RFC_LINE,
    lib
      ? "Requires: com.github.f4b6a3:uuid-creator (Maven). java.util.UUID has no v7 generator."
      : "JDK only (Java 17 or newer). java.util.UUID has no v7 generator, so v7 is written out below.",
  ]);
  const imports = sorted(imp)
    .map((i) => `import ${i};`)
    .join("\n");
  const pkg = c.packageName ? `package ${c.packageName};\n\n` : "";
  if (c.style === "snippet") return `${head}\n${imports}\n\n${snippet(c, blocks, "//")}\n`;
  const text = fn
    ? body(c, blocks, [], `public final class ${c.className} {`, "}", 4).replace(
        `public final class ${c.className} {`,
        `public final class ${c.className} {\n    private ${c.className}() {}\n`,
      )
    : body(c, blocks, [], `public class ${c.className} {`, "}", 4);
  return `${head}\n${pkg}${imports}\n\n${text}\n`;
}

// -------------------------------------------------------------------------------------------------------------------- Kotlin
export function kotlinEmit(c: Ctx): string {
  const native = c.source !== "jvm-uuid";
  const cls = c.style === "class";
  const T = native ? "Uuid" : "UUID";
  const rnd = cls ? "random" : "RANDOM";
  const now = cls ? "clock.millis()" : "System.currentTimeMillis()";
  const call = (k: K) => (cls ? `this.${c.n(k)}` : c.n(k));
  const imp = new Set<string>();
  if (native) ["kotlin.uuid.ExperimentalUuidApi", "kotlin.uuid.Uuid"].forEach((i) => imp.add(i));
  else imp.add("java.util.UUID");
  if (c.has.v7) imp.add("java.security.SecureRandom");
  if (c.has.v7 && cls) imp.add("java.time.Clock");
  if (c.has.v5) imp.add("java.security.MessageDigest");
  if (!native && c.has.v5) imp.add("java.nio.ByteBuffer");
  const bytesOf = (v: string) =>
    native ? `${v}.toByteArray()` : `ByteBuffer.allocate(16).putLong(${v}.mostSignificantBits).putLong(${v}.leastSignificantBits).array()`;
  const fromBytes = (v: string) => (native ? `Uuid.fromByteArray(${v})` : `ByteBuffer.wrap(${v}).let { UUID(it.long, it.long) }`);
  const blocks: Block[] = [
    { needs: ["parse", "v5"], lines: [`private val UUID_REGEX = Regex("${RE}")`] },
    ...(c.has.v7 && !cls ? [{ needs: ["v7"] as "v7"[], lines: ["private val RANDOM = SecureRandom()"] } as Block] : []),
    {
      f: "v4",
      lines: [`fun ${c.n("v4")}(): ${T} = ${native ? "Uuid.random()" : "UUID.randomUUID()"}`],
      snippet: [`val idV4 = ${native ? "Uuid.random()" : "UUID.randomUUID()"}`],
    },
    {
      f: "v7",
      lines: L(`
/** Time-ordered UUID (version 7, RFC 9562 section 5.7). */
fun ${c.n("v7")}(timestampMs: Long = ${now}): ${T} {
    require(timestampMs in 0..0xFFFFFFFFFFFFL) { "timestampMs must fit in 48 bits" }
    val b = ByteArray(16).also { ${rnd}.nextBytes(it) }
    for (i in 0..5) b[i] = (timestampMs ushr (8 * (5 - i))).toByte()
    b[6] = ((b[6].toInt() and 0x0F) or 0x70).toByte() // version 7
    b[8] = ((b[8].toInt() and 0x3F) or 0x80).toByte() // RFC variant
    return ${fromBytes("b")}
}`),
      snippet: L(`
val v7Bytes = ByteArray(16).also { SecureRandom().nextBytes(it) }
val v7Ms = System.currentTimeMillis()
for (i in 0..5) v7Bytes[i] = (v7Ms ushr (8 * (5 - i))).toByte()
v7Bytes[6] = ((v7Bytes[6].toInt() and 0x0F) or 0x70).toByte()
v7Bytes[8] = ((v7Bytes[8].toInt() and 0x3F) or 0x80).toByte()
val idV7 = ${fromBytes("v7Bytes")}`),
    },
    {
      f: "v5",
      lines: L(`
val NAMESPACE_DNS: ${T} = ${native ? "Uuid.parse" : "UUID.fromString"}("${NS_DNS}")

/** Name-based UUID (version 5, SHA-1). */
fun ${c.n("v5")}(name: String, namespace: ${T} = NAMESPACE_DNS): ${T} {
    val sha1 = MessageDigest.getInstance("SHA-1")
    sha1.update(${bytesOf("namespace")})
    sha1.update(name.toByteArray(Charsets.UTF_8))
    val b = sha1.digest().copyOf(16)
    b[6] = ((b[6].toInt() and 0x0F) or 0x50).toByte() // version 5
    b[8] = ((b[8].toInt() and 0x3F) or 0x80).toByte() // RFC variant
    return ${fromBytes("b")}
}`),
      snippet: L(`
val v5Ns = ${native ? "Uuid.parse" : "UUID.fromString"}("${NS_DNS}")
val v5Sha1 = MessageDigest.getInstance("SHA-1")
v5Sha1.update(${bytesOf("v5Ns")})
v5Sha1.update("www.example.com".toByteArray(Charsets.UTF_8))
val v5Bytes = v5Sha1.digest().copyOf(16)
v5Bytes[6] = ((v5Bytes[6].toInt() and 0x0F) or 0x50).toByte()
v5Bytes[8] = ((v5Bytes[8].toInt() and 0x3F) or 0x80).toByte()
val idV5 = ${fromBytes("v5Bytes")}`),
    },
    {
      f: "parse",
      lines: L(`
/** Strict 8-4-4-4-12 check. */
fun ${c.n("valid")}(value: String): Boolean = UUID_REGEX.matches(value)

fun ${c.n("parse")}(value: String): ${T} {
    require(${call("valid")}(value)) { "Invalid UUID" }
    return ${native ? "Uuid.parse(value)" : "UUID.fromString(value)"}
}`),
      snippet: [`val isValid = Regex("${RE}").matches("5df41881-3aed-3515-88a7-2f4a814cf09e")`],
    },
    {
      f: "format",
      lines: L(`
fun ${c.n("format")}(id: ${T}, upper: Boolean = false, compact: Boolean = false, braces: Boolean = false, urn: Boolean = false): String {
    var s = ${native ? "if (compact) id.toHexString() else id.toString()" : 'if (compact) id.toString().replace("-", "") else id.toString()'}
    if (upper) s = s.uppercase()
    if (braces) s = "{" + s + "}"
    if (urn) s = "urn:uuid:" + s
    return s
}`),
      snippet: [
        `val formatted = "{" + ${native ? 'Uuid.parse("5df41881-3aed-3515-88a7-2f4a814cf09e")' : 'UUID.fromString("5df41881-3aed-3515-88a7-2f4a814cf09e")'}.toString().uppercase() + "}"`,
      ],
    },
  ];
  const head = genHeader("kotlin", [
    RFC_LINE,
    native
      ? "kotlin.uuid.Uuid is experimental (needs Kotlin 2.0.20 or newer and @OptIn(ExperimentalUuidApi::class)); v7 is written out below."
      : "Uses java.util.UUID on the JVM, which has no v7 generator; v7 is written out below.",
  ]);
  const opt = native ? "@file:OptIn(ExperimentalUuidApi::class)\n" : "";
  const pkg = c.packageName ? `package ${c.packageName}\n\n` : "";
  const imports = sorted(imp)
    .map((i) => `import ${i}`)
    .join("\n");
  if (c.style === "snippet") return `${head}\n${imports}\n\n${snippet(c, blocks, "//")}\n`;
  const chosen = select(c, blocks);
  const text = cls
    ? [
        `class ${c.className}(`,
        ...(c.has.v7
          ? ["    private val clock: Clock = Clock.systemUTC(),", "    private val random: SecureRandom = SecureRandom(),"]
          : []),
        ") {",
        ...chosen.flatMap((b, i) => [...(i ? [""] : []), ...indent(b.lines, 4)]),
        "}",
      ].join("\n")
    : joinBlocks(chosen.map((b) => b.lines));
  return `${head}\n${opt}${pkg}${imports}\n\n${text}\n`;
}

// ---------------------------------------------------------------------------------------------------------------------- C#
export function csharpEmit(c: Ctx): string {
  const fn = c.style !== "class";
  const st = fn ? "static " : "";
  const net9 = c.source !== "manual";
  const now = fn ? "DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()" : "_time.GetUtcNow().ToUnixTimeMilliseconds()";
  const usings = [
    "System",
    ...((c.has.v7 && !net9) || c.has.v5 ? ["System.Security.Cryptography"] : []),
    ...(c.has.v5 ? ["System.Text"] : []),
  ];
  const blocks: Block[] = [
    ...(!fn && c.has.v7 && !net9
      ? [
          {
            needs: ["v7"] as "v7"[],
            lines: [
              "private readonly TimeProvider _time;",
              "",
              `public ${c.className}(TimeProvider? time = null) => _time = time ?? TimeProvider.System;`,
            ],
          } as Block,
        ]
      : []),
    {
      f: "v4",
      lines: ["/// <summary>Random UUID (version 4).</summary>", `public ${st}Guid ${c.n("v4")}() => Guid.NewGuid();`],
      snippet: ["var idV4 = Guid.NewGuid();"],
    },
    {
      f: "v7",
      lines: net9
        ? [
            "/// <summary>Time-ordered UUID (version 7); Guid.CreateVersion7 needs .NET 9 or newer.</summary>",
            `public ${st}Guid ${c.n("v7")}() => Guid.CreateVersion7();`,
          ]
        : L(`
/// <summary>Time-ordered UUID (version 7, RFC 9562 section 5.7) for .NET 8.</summary>
public ${st}Guid ${c.n("v7")}() => ${c.n("v7")}(${now});

public ${st}Guid ${c.n("v7")}(long timestampMs)
{
    if (timestampMs < 0 || timestampMs > 0xFFFFFFFFFFFFL) throw new ArgumentOutOfRangeException(nameof(timestampMs));
    Span<byte> b = stackalloc byte[16];
    RandomNumberGenerator.Fill(b);
    for (var i = 0; i < 6; i++) b[i] = (byte)(timestampMs >> (8 * (5 - i)));
    b[6] = (byte)((b[6] & 0x0F) | 0x70); // version 7
    b[8] = (byte)((b[8] & 0x3F) | 0x80); // RFC variant
    return new Guid(b, bigEndian: true);
}`),
      snippet: net9
        ? ["var idV7 = Guid.CreateVersion7();"]
        : L(`
Span<byte> v7Bytes = stackalloc byte[16];
RandomNumberGenerator.Fill(v7Bytes);
var v7Ms = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
for (var i = 0; i < 6; i++) v7Bytes[i] = (byte)(v7Ms >> (8 * (5 - i)));
v7Bytes[6] = (byte)((v7Bytes[6] & 0x0F) | 0x70);
v7Bytes[8] = (byte)((v7Bytes[8] & 0x3F) | 0x80);
var idV7 = new Guid(v7Bytes, bigEndian: true);`),
    },
    {
      f: "v5",
      lines: L(`
public static readonly Guid NamespaceDns = new("${NS_DNS}");

/// <summary>Name-based UUID (version 5, SHA-1), bytes in RFC order (big-endian), not the Guid memory layout.</summary>
public ${st}Guid ${c.n("v5")}(string name, Guid? ns = null)
{
    Span<byte> nsBytes = stackalloc byte[16];
    (ns ?? NamespaceDns).TryWriteBytes(nsBytes, bigEndian: true, out _);
    var nameBytes = Encoding.UTF8.GetBytes(name);
    var data = new byte[16 + nameBytes.Length];
    nsBytes.CopyTo(data);
    nameBytes.CopyTo(data, 16);
    var b = SHA1.HashData(data).AsSpan(0, 16).ToArray();
    b[6] = (byte)((b[6] & 0x0F) | 0x50); // version 5
    b[8] = (byte)((b[8] & 0x3F) | 0x80); // RFC variant
    return new Guid(b, bigEndian: true);
}`),
      snippet: L(`
var v5Ns = new Guid("${NS_DNS}");
Span<byte> v5NsBytes = stackalloc byte[16];
v5Ns.TryWriteBytes(v5NsBytes, bigEndian: true, out _);
var v5Name = Encoding.UTF8.GetBytes("www.example.com");
var v5Data = new byte[16 + v5Name.Length];
v5NsBytes.CopyTo(v5Data);
v5Name.CopyTo(v5Data, 16);
var v5Bytes = SHA1.HashData(v5Data).AsSpan(0, 16).ToArray();
v5Bytes[6] = (byte)((v5Bytes[6] & 0x0F) | 0x50);
v5Bytes[8] = (byte)((v5Bytes[8] & 0x3F) | 0x80);
var idV5 = new Guid(v5Bytes, bigEndian: true);`),
    },
    {
      f: "parse",
      lines: L(`
public ${st}bool ${c.n("valid")}(string? value) => value is not null && Guid.TryParseExact(value, "D", out _);

public ${st}Guid ${c.n("parse")}(string value) => Guid.ParseExact(value, "D");`),
      snippet: ['var isValid = Guid.TryParseExact("5df41881-3aed-3515-88a7-2f4a814cf09e", "D", out var parsed);'],
    },
    {
      f: "format",
      lines: L(`
public ${st}string ${c.n("format")}(Guid id, bool upper = false, bool compact = false, bool braces = false, bool urn = false)
{
    var s = id.ToString(compact ? "N" : "D");
    if (upper) s = s.ToUpperInvariant();
    if (braces) s = "{" + s + "}";
    if (urn) s = "urn:uuid:" + s;
    return s;
}`),
      snippet: ['var formatted = "{" + Guid.NewGuid().ToString("D").ToUpperInvariant() + "}";'],
    },
  ];
  const head = genHeader("csharp", [
    RFC_LINE,
    net9
      ? "Needs .NET 9 or newer for Guid.CreateVersion7 (v7); the Guid(ReadOnlySpan<byte>, bool bigEndian) constructor needs .NET 8."
      : "Needs .NET 8 or newer (the bigEndian Guid constructor); v7 is written out below.",
  ]);
  const us = usings.map((u) => `using ${u};`).join("\n");
  if (c.style === "snippet") return `${head}\n${us}\n\n${snippet(c, blocks, "//")}\n`;
  const ns = c.packageName ? `namespace ${c.packageName};\n\n` : "";
  const text = body(c, blocks, [], fn ? `public static class ${c.className}\n{` : `public sealed class ${c.className}\n{`, "}", 4);
  return `${head}\n${us}\n\n${ns}${text}\n`;
}

// ------------------------------------------------------------------------------------------------------------------------ Go
export function goEmit(c: Ctx): string {
  const cls = c.style === "class";
  const recv = cls ? `(${c.className}) ` : "";
  const f = (k: K, sig: string, ret: string) => `func ${recv}${c.n(k)}(${sig})${ret ? ` ${ret}` : ""}`;
  const call = (k: K) => (cls ? `${c.className}{}.${c.n(k)}` : c.n(k));
  const imp = new Set<string>(["github.com/google/uuid"]);
  if (c.has.parse) imp.add("fmt");
  if (c.has.format) imp.add("strings");
  const blocks: Block[] = [
    {
      f: "v4",
      lines: [`// ${c.n("v4")} returns a random (version 4) UUID.`, `${f("v4", "", "uuid.UUID")} {`, "\treturn uuid.New()", "}"],
      snippet: ["idV4 := uuid.New()", "_ = idV4"],
    },
    {
      f: "v7",
      lines: [
        `// ${c.n("v7")} returns a time-ordered (version 7) UUID; needs github.com/google/uuid v1.6.0 or newer.`,
        `${f("v7", "", "(uuid.UUID, error)")} {`,
        "\treturn uuid.NewV7()",
        "}",
      ],
      snippet: ["idV7, err := uuid.NewV7() // v1.6.0+", "if err != nil {", "\tpanic(err)", "}", "_ = idV7"],
    },
    {
      f: "v5",
      lines: [
        `// ${c.n("v5")} returns the name-based (version 5, SHA-1) UUID of name inside namespace (for example uuid.NameSpaceDNS).`,
        `${f("v5", "name string, namespace uuid.UUID", "uuid.UUID")} {`,
        "\treturn uuid.NewSHA1(namespace, []byte(name))",
        "}",
      ],
      snippet: ['idV5 := uuid.NewSHA1(uuid.NameSpaceDNS, []byte("www.example.com"))', "_ = idV5"],
    },
    {
      f: "parse",
      lines: [
        `// ${c.n("parse")} accepts only the 36-character 8-4-4-4-12 form (uuid.Parse alone also takes braces, urn: and 32 hex digits).`,
        `${f("parse", "value string", "(uuid.UUID, error)")} {`,
        "\tif len(value) != 36 {",
        '\t\treturn uuid.Nil, fmt.Errorf("invalid UUID %q: want 36 characters", value)',
        "\t}",
        "\treturn uuid.Parse(value)",
        "}",
        "",
        `${f("valid", "value string", "bool")} {`,
        `\t_, err := ${call("parse")}(value)`,
        "\treturn err == nil",
        "}",
      ],
      snippet: [
        'parsed, parseErr := uuid.Parse("5df41881-3aed-3515-88a7-2f4a814cf09e")',
        "if parseErr != nil {",
        "\tpanic(parseErr)",
        "}",
        "_ = parsed",
      ],
    },
    {
      f: "format",
      lines: [
        `${f("format", "id uuid.UUID, upper, compact, braces, urn bool", "string")} {`,
        "\ts := id.String()",
        "\tif compact {",
        '\t\ts = strings.ReplaceAll(s, "-", "")',
        "\t}",
        "\tif upper {",
        "\t\ts = strings.ToUpper(s)",
        "\t}",
        "\tif braces {",
        '\t\ts = "{" + s + "}"',
        "\t}",
        "\tif urn {",
        '\t\ts = "urn:uuid:" + s',
        "\t}",
        "\treturn s",
        "}",
      ],
      snippet: ['formatted := "{" + strings.ToUpper(uuid.New().String()) + "}"', "_ = formatted"],
    },
  ];
  const head = genHeader("go", [
    RFC_LINE,
    "Requires: go get github.com/google/uuid (the Go standard library has no UUID package; NewV7 needs v1.6.0 or newer).",
  ]);
  const importBlock = (set: Iterable<string>) =>
    `import (\n${sorted(set)
      .map((i) => `\t"${i}"`)
      .join("\n")}\n)`;
  if (c.style === "snippet")
    return `${head}\npackage main\n\n${importBlock(["github.com/google/uuid", ...(c.has.format ? ["strings"] : [])])}\n\nfunc main() {\n${snippet(
      c,
      blocks,
      "//",
    )
      .split("\n")
      .map((l) => (l ? `\t${l}` : l))
      .join("\n")}\n}\n`;
  const imports = importBlock(imp);
  const chosen = select(c, blocks);
  const typeDecl = cls ? `// ${c.className} groups the UUID helpers; it holds no state.\ntype ${c.className} struct{}\n\n` : "";
  return `${head}\npackage ${c.packageName || "ids"}\n\n${imports}\n\n${typeDecl}${joinBlocks(chosen.map((b) => b.lines))}\n`;
}

// ---------------------------------------------------------------------------------------------------------------------- Rust
export function rustEmit(c: Ctx): string {
  const cls = c.style === "class";
  const f = (k: K, sig: string, ret: string) => `pub fn ${c.n(k)}(${sig}) -> ${ret}`;
  const call = (k: K) => (cls ? `Self::${c.n(k)}` : c.n(k));
  const features = [c.has.v4 && "v4", c.has.v5 && "v5", c.has.v7 && "v7"].filter(Boolean).map((x) => `"${x}"`);
  const blocks: Block[] = [
    {
      f: "v4",
      lines: ["/// Random UUID (version 4).", `${f("v4", "", "Uuid")} {`, "    Uuid::new_v4()", "}"],
      snippet: ["let id_v4 = Uuid::new_v4();"],
    },
    {
      f: "v7",
      lines: ["/// Time-ordered UUID (version 7, RFC 9562).", `${f("v7", "", "Uuid")} {`, "    Uuid::now_v7()", "}"],
      snippet: ["let id_v7 = Uuid::now_v7();"],
    },
    {
      f: "v5",
      lines: [
        "/// Name-based UUID (version 5, SHA-1), for example with `Uuid::NAMESPACE_DNS`.",
        `${f("v5", "name: &str, namespace: &Uuid", "Uuid")} {`,
        "    Uuid::new_v5(namespace, name.as_bytes())",
        "}",
      ],
      snippet: ['let id_v5 = Uuid::new_v5(&Uuid::NAMESPACE_DNS, b"www.example.com");'],
    },
    {
      f: "parse",
      lines: [
        "/// Accepts only the 36-character hyphenated form (Uuid::parse_str alone also takes simple, braced and urn forms).",
        `${f("parse", "value: &str", "Result<Uuid, String>")} {`,
        "    if value.len() != 36 {",
        '        return Err(format!("invalid UUID: expected 36 characters, got {}", value.len()));',
        "    }",
        "    Uuid::parse_str(value).map_err(|e| e.to_string())",
        "}",
        "",
        `${f("valid", "value: &str", "bool")} {`,
        `    ${call("parse")}(value).is_ok()`,
        "}",
      ],
      snippet: ['let parsed = Uuid::parse_str("5df41881-3aed-3515-88a7-2f4a814cf09e").expect("valid UUID");'],
    },
    {
      f: "format",
      lines: [
        `${f("format", "id: &Uuid, upper: bool, compact: bool, braces: bool, urn: bool", "String")} {`,
        "    let mut s = if compact { id.simple().to_string() } else { id.hyphenated().to_string() };",
        "    if upper {",
        "        s = s.to_uppercase();",
        "    }",
        "    if braces {",
        '        s = format!("{{{s}}}");',
        "    }",
        "    if urn {",
        '        s = format!("urn:uuid:{s}");',
        "    }",
        "    s",
        "}",
      ],
      snippet: ['let formatted = format!("{{{}}}", Uuid::new_v4().hyphenated().to_string().to_uppercase());'],
    },
  ];
  const head = genHeader("rust", [RFC_LINE, `Cargo.toml: uuid = { version = "1", features = [${features.join(", ")}] }`]);
  if (c.style === "snippet")
    return `${head}\nuse uuid::Uuid;\n\nfn main() {\n${indent(snippet(c, blocks, "//").split("\n"), 4).join("\n")}\n}\n`;
  const chosen = select(c, blocks);
  const text = cls
    ? [
        `pub struct ${c.className};`,
        "",
        `impl ${c.className} {`,
        ...chosen.flatMap((b, i) => [...(i ? [""] : []), ...indent(b.lines, 4)]),
        "}",
      ].join("\n")
    : joinBlocks(chosen.map((b) => b.lines));
  return `${head}\nuse uuid::Uuid;\n\n${text}\n`;
}

// -------------------------------------------------------------------------------------------------------------------- Swift
export function swiftEmit(c: Ctx): string {
  const cls = c.style === "class";
  const f = (k: K, sig: string, ret: string) => `func ${c.n(k)}(${sig}) -> ${ret}`;
  const call = (k: K) => (cls ? `self.${c.n(k)}` : c.n(k));
  const tupleOf = (v: string) => Array.from({ length: 16 }, (_, i) => `${v}[${i}]`).join(", ");
  const tuple = tupleOf("b");
  const blocks: Block[] = [
    { needs: ["v5"], lines: [`private let uuidNamespaceDNS = UUID(uuidString: "${NS_DNS}")!`] },
    {
      needs: ["v7", "v5"],
      lines: L(`
private func uuidFromBytes(_ b: [UInt8]) -> UUID {
    precondition(b.count == 16)
    return UUID(uuid: (${tuple}))
}`),
    },
    {
      f: "v4",
      lines: [
        "/// Random UUID (version 4); Foundation's UUID() uses the system secure random generator.",
        `${f("v4", "", "UUID")} {`,
        "    UUID()",
        "}",
      ],
      snippet: ["let idV4 = UUID()"],
    },
    {
      f: "v7",
      lines: L(`
/// Time-ordered UUID (version 7, RFC 9562 section 5.7). Foundation has no v7 generator.
${f("v7", "timestampMs: UInt64 = UInt64(Date().timeIntervalSince1970 * 1000)", "UUID")} {
    var b = [UInt8](repeating: 0, count: 16)
    for i in 0..<6 { b[i] = UInt8((timestampMs >> UInt64(8 * (5 - i))) & 0xff) }
    for i in 6..<16 { b[i] = UInt8.random(in: 0...255) } // SystemRandomNumberGenerator
    b[6] = (b[6] & 0x0f) | 0x70 // version 7
    b[8] = (b[8] & 0x3f) | 0x80 // RFC variant
    return uuidFromBytes(b)
}`),
      snippet: L(`
var v7Bytes = [UInt8](repeating: 0, count: 16)
let v7Ms = UInt64(Date().timeIntervalSince1970 * 1000)
for i in 0..<6 { v7Bytes[i] = UInt8((v7Ms >> UInt64(8 * (5 - i))) & 0xff) }
for i in 6..<16 { v7Bytes[i] = UInt8.random(in: 0...255) }
v7Bytes[6] = (v7Bytes[6] & 0x0f) | 0x70
v7Bytes[8] = (v7Bytes[8] & 0x3f) | 0x80
let idV7 = UUID(uuid: (${tupleOf("v7Bytes")}))`),
    },
    {
      f: "v5",
      lines: L(`
/// Name-based UUID (version 5, SHA-1). On Linux use swift-crypto and \`import Crypto\` instead of CryptoKit.
${f("v5", "name: String, namespace: UUID = uuidNamespaceDNS", "UUID")} {
    var data = Data()
    withUnsafeBytes(of: namespace.uuid) { data.append(contentsOf: $0) }
    data.append(contentsOf: Array(name.utf8))
    var b = Array(Insecure.SHA1.hash(data: data).prefix(16))
    b[6] = (b[6] & 0x0f) | 0x50 // version 5
    b[8] = (b[8] & 0x3f) | 0x80 // RFC variant
    return uuidFromBytes(b)
}`),
      snippet: L(`
var v5Data = Data()
let v5Ns = UUID(uuidString: "${NS_DNS}")!
withUnsafeBytes(of: v5Ns.uuid) { v5Data.append(contentsOf: $0) }
v5Data.append(contentsOf: Array("www.example.com".utf8))
var v5Bytes = Array(Insecure.SHA1.hash(data: v5Data).prefix(16))
v5Bytes[6] = (v5Bytes[6] & 0x0f) | 0x50
v5Bytes[8] = (v5Bytes[8] & 0x3f) | 0x80
let idV5 = UUID(uuid: (${tupleOf("v5Bytes")}))`),
    },
    {
      f: "parse",
      lines: L(`
/// UUID(uuidString:) accepts only the 36-character 8-4-4-4-12 form and returns nil otherwise.
${f("parse", "_ value: String", "UUID?")} {
    UUID(uuidString: value)
}

${f("valid", "_ value: String", "Bool")} {
    ${call("parse")}(value) != nil
}`),
      snippet: ['let parsed = UUID(uuidString: "5df41881-3aed-3515-88a7-2f4a814cf09e")'],
    },
    {
      f: "format",
      lines: L(`
${f("format", "_ id: UUID, upper: Bool = false, compact: Bool = false, braces: Bool = false, urn: Bool = false", "String")} {
    var s = id.uuidString.lowercased() // Foundation prints upper case
    if compact { s = s.replacingOccurrences(of: "-", with: "") }
    if upper { s = s.uppercased() }
    if braces { s = "{" + s + "}" }
    if urn { s = "urn:uuid:" + s }
    return s
}`),
      snippet: ['let formatted = "{" + UUID().uuidString + "}"'],
    },
  ];
  const head = genHeader("swift", [
    RFC_LINE,
    "Foundation has no v7 generator, so v7 is written out below; v5 uses CryptoKit (Apple platforms).",
  ]);
  const imports = ["import Foundation", ...(c.has.v5 ? ["import CryptoKit"] : [])].join("\n");
  if (c.style === "snippet") return `${head}\n${imports}\n\n${snippet(c, blocks, "//")}\n`;
  const chosen = select(c, blocks);
  const helper = chosen.filter((b) => !b.f).map((b) => b.lines);
  const members = chosen.filter((b) => b.f);
  const text = cls
    ? [`struct ${c.className} {`, ...members.flatMap((b, i) => [...(i ? [""] : []), ...indent(b.lines, 4)]), "}"].join("\n")
    : joinBlocks(members.map((b) => b.lines));
  return `${head}\n${imports}\n\n${helper.length ? `${joinBlocks(helper)}\n\n` : ""}${text}\n`;
}
