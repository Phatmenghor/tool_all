import type { Opts } from "../shared/opts";
import type { TextOut } from "../shared/report";
import { isObj, out, readJson, type J } from "./core";
import { ident, inferModel, type TRef } from "./infer";

interface Language {
  ext: string;
  header?: string;
  forward?: boolean;
  lower?: boolean;
  // Integer, float, boolean, string, unknown, array, optional.
  types: string[];
  field: string;
  record: string;
  separator?: string;
  empty?: string;
}

const languages: Record<string, Language> = {
  c: {
    ext: "h", header: "#include <stdint.h>\n#include <stdbool.h>\n#include <stddef.h>",
    types: ["int64_t", "double", "bool", "const char *", "void *", "struct { size_t length; @ *items; }", "@ *"],
    field: "@ #;", record: "typedef struct {\n@\n} #;", empty: "typedef struct { char unused; } #;",
  },
  zig: {
    ext: "zig", forward: true, header: 'const std = @import("std");',
    types: ["i64", "f64", "bool", "[]const u8", "std.json.Value", "[]const @", "?@"],
    field: "#: @,", record: "pub const # = struct {\n@\n};",
  },
  fsharp: {
    ext: "fsx",
    types: ["int64", "float", "bool", "string", "obj", "@ list", "@ option"],
    field: "#: @", record: "type # = {\n@\n}", empty: "type # = unit",
  },
  ocaml: {
    ext: "ml", lower: true,
    types: ["int64", "float", "bool", "string", "Obj.t", "@ list", "@ option"],
    field: "# : @;", record: "type # = {\n@\n}", empty: "type # = unit",
  },
  julia: {
    ext: "jl",
    types: ["Int64", "Float64", "Bool", "String", "Any", "Vector{@}", "Union{Nothing, @}"],
    field: "#::@", record: "struct #\n@\nend",
  },
  nim: {
    ext: "nim", forward: true, header: "import std/[options, json]\n\ntype",
    types: ["int64", "float64", "bool", "string", "JsonNode", "seq[@]", "Option[@]"],
    field: "#*: @", record: "  #* = object\n@",
  },
  crystal: {
    ext: "cr", forward: true, header: 'require "json"',
    types: ["Int64", "Float64", "Bool", "String", "JSON::Any", "Array(@)", "@?"],
    field: "property # : @", record: "struct #\n  include JSON::Serializable\n@\nend",
  },
  d: {
    ext: "d", forward: true, header: "import std.typecons : Nullable;\nimport std.json : JSONValue;",
    types: ["long", "double", "bool", "string", "JSONValue", "@[]", "Nullable!(@)"],
    field: "@ #;", record: "struct # {\n@\n}",
  },
  clojure: {
    ext: "clj", forward: true,
    types: ["Long", "Double", "Boolean", "String", "Object", "vector<@>", "nil or @"],
    field: "# ;; @", record: "(defrecord # [\n@\n])",
  },
  erlang: {
    ext: "hrl", forward: true, lower: true,
    types: ["integer()", "float()", "boolean()", "binary()", "term()", "[@]", "@ | null"],
    field: "# := @", record: "-type #() :: #{\n@\n}.", separator: ",\n",
  },
  pascal: {
    ext: "inc", header: "type",
    types: ["Int64", "Double", "Boolean", "UnicodeString", "Variant", "array of @", "Variant"],
    field: "#: @;", record: "  # = record\n@\n  end;",
  },
  powershell: {
    ext: "ps1", forward: true,
    types: ["long", "double", "bool", "string", "object", "@[]", "Nullable[@]"],
    field: "[@] $#", record: "class # {\n@\n}",
  },
};

const keywords: Record<string, string> = {
  c: "auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while bool true false offsetof",
  zig: "addrspace align allowzero and anyframe anytype asm async await break callconv catch comptime const continue defer else enum errdefer error export extern fn for if inline linksection noalias noinline nosuspend opaque or orelse packed pub resume return struct suspend switch test threadlocal try union unreachable usingnamespace var volatile while _",
  ocaml: "and as assert asr begin class constraint do done downto else end exception external false for fun function functor if in include inherit initializer land lazy let lor lsl lsr lxor match method mod module mutable new nonrec object of open or private rec sig struct then to true try type val virtual when while with effect perform continue",
  julia: "baremodule begin break catch const continue do else elseif end export false finally for function global if import let local macro module quote return struct true try using while",
  nim: "addr and as asm bind block break case cast concept const continue converter defer discard distinct div do elif else end enum except export finally for from func generic if import in include interface is isnot iterator let macro method mixin mod nil not notin object of or out proc ptr raise ref return shl shr static template try tuple type using var when while with without xor yield",
  crystal: "abstract alias annotation as asm begin break case class def do else elsif end ensure enum extend false for fun if in include instance_sizeof is_a lib macro module next nil of offsetof out pointerof private protected require rescue responds_to return select self sizeof struct super then true type typeof uninitialized union unless until verbatim when while with yield initialize to_json",
  d: "abstract alias align asm assert auto body bool break byte case cast catch cdouble cent cfloat char class const continue creal dchar debug default delegate delete deprecated do double else enum export extern false final finally float for foreach foreach_reverse function goto idouble if ifloat immutable import in inout int interface invariant ireal is lazy long macro mixin module new nothrow null out override package pragma private protected public pure real ref return scope shared short static struct super switch synchronized template this throw true try typedef typeid typeof ubyte ucent uint ulong union unittest ushort version void wchar while with string sizeof alignof init mangleof stringof tupleof",
  clojure: "nil true false this",
  erlang: "after begin case try cond catch andalso orelse end fun if let of receive when bnot not div rem band and bor bxor bsl bsr or xor maybe else",
  pascal: "absolute abstract and array as asm assembler begin case class const constructor destructor dispinterface div do downto else end except exports file finalization finally for function goto if implementation in inherited initialization inline interface is label library mod nil not object of on operator or out packed procedure program property raise record repeat resourcestring set shl shr string then threadvar to try type unit until uses var while with xor",
  powershell: "this true false null",
};

const builtins: Record<string, string> = {
  c: "NULL SIZE_MAX INT_MAX INT_MIN PTRDIFF_MAX PTRDIFF_MIN",
  zig: "",
  fsharp: "List Option String Object System Int64 Boolean Double",
  ocaml: "int int32 int64 float bool string list option unit char bytes array result exn ref nativeint",
  julia: "Any Nothing Int Int64 Float64 Bool String Vector Union Array Tuple Number Real AbstractString Symbol Dict Set Pair Type Module Core Base Main IO Integer Function Missing DataType Char Complex AbstractArray Matrix",
  nim: "Int Int64 Float Float64 Bool String Seq Option JsonNode JsonNodeKind JsonParser JsonError JsonEventKind",
  crystal: "JSON Int Int64 Float Float64 Bool String Array Hash Object Nil Symbol Tuple NamedTuple Class Struct Reference Value Number Char IO Time Set Enum",
  d: "Nullable JSONValue Object TypeInfo ClassInfo Exception Error Throwable",
  clojure: "Long Double Boolean String Object Class Exception Number Integer Float Short Byte Character Math System Thread Runtime Error",
  erlang: "any none atom map pid port reference tuple float integer list nonempty_list binary bitstring boolean byte char number string term arity identifier iodata iolist mfa module node timeout function no_return non_neg_integer pos_integer neg_integer nonempty_string maybe_improper_list improper_list nonempty_improper_list nonempty_maybe_improper_list nonempty_binary nonempty_bitstring",
  pascal: "Int64 Integer Double Boolean UnicodeString Variant Byte Char Real Pointer Word LongInt Single TObject Text",
  powershell: "long double bool string object int nullable array hashtable void type byte char float decimal datetime guid psobject switch class enum using namespace",
};

function names(id: string, type: boolean, extra: string[] = []) {
  const canonical = (n: string) => id === "nim" ? n.replaceAll("_", "").toLowerCase()
    : ["pascal", "powershell"].includes(id) ? n.toLowerCase() : n;
  const used = new Set([...extra, ...(keywords[id] ?? "").split(" "), ...(type ? builtins[id].split(" ") : [])].map(canonical));
  const next = new Map<string, number>();
  return (raw: string) => {
    const style = type ? (languages[id].lower ? "snake" : "pascal")
      : ["fsharp", "pascal", "powershell"].includes(id) ? "pascal"
      : ["nim", "d"].includes(id) ? "camel" : "snake";
    let base = ident(raw.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2"), style, "", true);
    if (base.startsWith("_")) base = (style === "pascal" ? "N" : "n") + base.slice(1);
    if (style === "pascal" && base === "field") base = "Field";
    if (id === "clojure" && !type) base = base.replaceAll("_", "-");
    if (id === "erlang") base = base.slice(0, 240);
    if (id === "pascal") base = base.slice(0, 120);
    const key = canonical(base);
    let name = base;
    let suffix = next.get(key) ?? 2;
    while (used.has(canonical(name))) name = base + suffix++;
    next.set(key, suffix);
    used.add(canonical(name));
    return name;
  };
}

const zigKeywords = new Set(keywords.zig.split(" "));
const juliaKeywords = new Set(keywords.julia.split(" "));

function exactField(id: string, key: string) {
  if (!key || /[\0\ud800-\udfff]/u.test(key)) return;
  const plain = /^[a-zA-Z_]\w*$/.test(key);
  if (id === "zig") {
    if (plain && !zigKeywords.has(key)) return key;
    const escaped = key.replace(/[\x01-\x1f\x7f"\\]/g, c => "\\x" + c.charCodeAt(0).toString(16).padStart(2, "0"));
    return '@"' + escaped + '"';
  }
  if (id === "julia" && !/^_+$/.test(key) && !/[\x00-\x1f"\\]/.test(key)) {
    return plain && !juliaKeywords.has(key) ? key : 'var"' + key + '"';
  }
}

function literal(key: string) {
  return JSON.stringify(key).replace(/[\u0085\u2028\u2029]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

function mapping(id: string, key: string) {
  const value = literal(key);
  switch (id) {
    case "fsharp": return "[<System.Text.Json.Serialization.JsonPropertyName(" + value + ")>]";
    case "crystal": return "@[JSON::Field(key: " + value.replaceAll("#{", "\\#{") + ")]";
    case "ocaml": return "(* JSON: " + value + " *)";
    case "erlang": return "% JSON: " + value;
    case "powershell": case "nim": case "julia": return "# JSON: " + value;
    case "clojure": return ";; JSON: " + value;
    default: return "// JSON: " + value.replaceAll("?", "\\u003f");
  }
}

function generate(o: Opts, id: string, lang: Language): TextOut {
  const { value, warnings } = readJson(o);
  const rootName = o.str("rootName", "Root") || "Root";
  const optional = o.bool("allOptional", false);
  const sample = isObj(value) ? value : { value };
  const model = inferModel(sample, { rootName, dates: false });
  const unique = names(id, true);
  const refs = new Map(model.classes.map((c, i) => [c.name, unique(i ? c.name : rootName)]));
  const nullable = new Set<TRef>();
  // Inference merges array elements but only records nullability on object fields.
  function inspect(t: TRef, sample: J) {
    if (sample === null) nullable.add(t);
    else if (t.k === "arr" && Array.isArray(sample)) {
      for (const item of sample) inspect(t.of, item);
    } else if (t.k === "obj" && isObj(sample)) {
      const fields = byKey.get(t.name)!;
      for (const key of Object.keys(sample)) {
        const field = fields.get(key);
        if (field) inspect(field.type, sample[key]);
      }
    }
  }
  const byKey = new Map(model.classes.map(c => [c.name, new Map(c.fields.map(f => [f.key, f]))]));
  inspect(model.root, sample);

  function render(t: TRef, maybe = false): string {
    const types = lang.types;
    let type: string;
    if (t.k === "obj") type = refs.get(t.name)! + (id === "erlang" ? "()" : "");
    else if (t.k === "arr") type = types[5].replace("@", render(t.of));
    else type = types[{ int: 0, float: 1, bool: 2, string: 3, date: 3, any: 4 }[t.k]];
    if (t.k === "any" || !(maybe || nullable.has(t))) return type;
    if (id === "powershell" && !["int", "float", "bool"].includes(t.k)) return type;
    return types[6].replace("@", type);
  }

  const definitions = (lang.forward ? model.classes : model.classes.reverse()).map(c => {
    const typeName = refs.get(c.name)!;
    if (!c.fields.length && lang.empty) return lang.empty.replace("#", typeName);
    const protectedNames = id === "powershell" ? [typeName]
      : ["zig", "julia"].includes(id) ? c.fields.map(f => f.key) : [];
    const fieldName = names(id, false, protectedNames);
    const lines = c.fields.map(f => {
      const missing = optional || f.optional;
      const pattern = id === "erlang" && missing ? "# => @" : lang.field;
      const key = f.key;
      const exact = exactField(id, f.key);
      const name = exact ?? fieldName(f.key);
      const mapped = !exact && name !== f.key;
      const indent = id === "nim" || id === "pascal" ? "    " : "  ";
      const prefix = mapped ? indent + mapping(id, f.key) + "\n" : "";
      return prefix + indent + pattern.replace("@", render(f.type, missing || f.nullable)).replace("#", () => name);
    });
    const record = lang.record.replace("#", typeName);
    if (!lines.length) return record.replace("\n@", "").replace("\n}", "}").replace("\n]", "]");
    return record.replace("@", () => lines.join(lang.separator ?? "\n"));
  });
  const gap = lang.header?.endsWith("type") ? "\n" : "\n\n";
  return out((lang.header ? lang.header + gap : "") + definitions.join("\n\n") + "\n", "model." + lang.ext, {}, undefined, warnings);
}

export const NEW_LANG_TOOLS: Record<string, (o: Opts) => TextOut> = Object.fromEntries(
  Object.entries(languages).map(([id, lang]) => ["json-to-" + id, (o: Opts) => generate(o, id, lang)]),
);
