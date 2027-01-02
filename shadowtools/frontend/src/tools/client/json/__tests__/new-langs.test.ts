import { describe, expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { NEW_LANG_TOOLS } from "../new-langs";

const cases = [
  ["c", "#include <stdint.h>\n#include <stdbool.h>\n#include <stddef.h>\n\ntypedef struct {\n  %\n} Root;", "int64_t id;", "int64_t * id;"],
  ["zig", 'const std = @import("std");\n\npub const Root = struct {\n  %\n};', "id: i64,", "id: ?i64,"],
  ["fsharp", "type Root = {\n  [<System.Text.Json.Serialization.JsonPropertyName(\"id\")>]\n  %\n}", "Id: int64", "Id: int64 option"],
  ["ocaml", "type root = {\n  %\n}", "id : int64;", "id : int64 option;"],
  ["julia", "struct Root\n  %\nend", "id::Int64", "id::Union{Nothing, Int64}"],
  ["nim", "import std/[options, json]\n\ntype\n  Root* = object\n    %", "id*: int64", "id*: Option[int64]"],
  ["crystal", 'require "json"\n\nstruct Root\n  include JSON::Serializable\n  property %\nend', "id : Int64", "id : Int64?"],
  ["d", "import std.typecons : Nullable;\nimport std.json : JSONValue;\n\nstruct Root {\n  %\n}", "long id;", "Nullable!(long) id;"],
  ["clojure", "(defrecord Root [\n  %\n])", "id ;; Long", "id ;; nil or Long"],
  ["erlang", "-type root() :: #{\n  %\n}.", "id := integer()", "id => integer() | null"],
  ["pascal", "type\n  Root = record\n    // JSON: \"id\"\n    %\n  end;", "Id: Int64;", "Id: Variant;"],
  ["powershell", "class Root {\n  # JSON: \"id\"\n  %\n}", "[long] $Id", "[Nullable[long]] $Id"],
];

describe.each(cases)("%s", (lang, template, required, optional) => {
  const run = (input: string, options = {}) => NEW_LANG_TOOLS["json-to-" + lang](new Opts({ input, ...options })).text;
  it("prints the inferred declaration", () => {
    expect(run('{"id":42}')).toBe(template.replace("%", required) + "\n");
  });
  it("sanitizes custom names and makes fields optional", () => {
    const expected = template.replace("Root", "Order").replace("root", "order").replace("%", optional);
    expect(run('{"id":42}', { rootName: "Order!", allOptional: true })).toBe(expected + "\n");
  });
  it("rejects missing and malformed input", () => {
    expect(() => run("")).toThrow();
    expect(() => run("{")).toThrow();
  });
});

const julia = (input: string) => NEW_LANG_TOOLS["json-to-julia"](new Opts({ input })).text;

it("merges sparse nested records and preserves nullable elements", () => {
  expect(julia('[{"class":true,"tags":[null,"ខ្មែរ😀"]},{},null]')).toBe(
    "struct Value\n  class::Union{Nothing, Bool}\n  tags::Union{Nothing, Vector{Union{Nothing, String}}}\nend\n\n" +
    "struct Root\n  value::Vector{Union{Nothing, Value}}\nend\n",
  );
});

it("handles arbitrary keys and unknown types", () => {
  expect(julia('{"__proto__":null,"constructor":[],"😀":{},"ខ្មែរ":1.5,"TYPE":true,"type":false}')).toBe(
    "struct Item\nend\n\nstruct Root\n  __proto__::Any\n  constructor::Vector{Any}\n  var\"😀\"::Item\n" +
    "  var\"ខ្មែរ\"::Float64\n  TYPE::Bool\n  type::Bool\nend\n",
  );
  expect(julia("null")).toBe("struct Root\n  value::Any\nend\n");
  expect(julia("[]")).toBe("struct Root\n  value::Vector{Any}\nend\n");
  expect(julia("{}")).toBe("struct Root\nend\n");
});

it("keeps the parser precision warning", () => {
  const output = NEW_LANG_TOOLS["json-to-julia"](new Opts({ input: "9007199254740993" }));
  expect(output.meta.warnings).toContain("9007199254740993");
});

it.each(Object.keys(NEW_LANG_TOOLS))("accepts both catalog examples for %s", slug => {
  const example = (title: string, first: string, second: string) =>
    NEW_LANG_TOOLS[slug](new Opts({
      input: JSON.stringify({ id: 104, title, items: [{ color: first, quantity: 2 }, { color: second }] }),
      rootName: "Root",
      allOptional: false,
    })).text;
  const text = example("Notebook", "Blue", "Red");
  expect(text).toMatch(/quantity/i);
  expect(example("សៀវភៅ", "ខៀវ", "ក្រហម")).toBe(text);
});

function generate(lang: string, input: string, rootName = "Root") {
  return NEW_LANG_TOOLS["json-to-" + lang](new Opts({ input, rootName })).text;
}

it("maps names using the target language", () => {
  expect(generate("zig", '{"fn":1,"a-b":true}')).toBe(
    'const std = @import("std");\n\npub const Root = struct {\n  @"fn": i64,\n  @"a-b": bool,\n};\n');
  expect(generate("crystal", '{"firstName":"a"}', "String")).toBe(
    'require "json"\n\nstruct String2\n  include JSON::Serializable\n  @[JSON::Field(key: "firstName")]\n  property first_name : String\nend\n');
  expect(generate("ocaml", '{"type":1}', "list")).toBe(
    'type list2 = {\n  (* JSON: "type" *)\n  type2 : int64;\n}\n');
  expect(generate("clojure", '{"firstName":1}')).toBe(
    '(defrecord Root [\n  ;; JSON: "firstName"\n  first-name ;; Long\n])\n');
  expect(generate("erlang", '{}', "map")).toBe("-type map2() :: #{}.\n");
  expect(generate("c", '{"for":1,"1key":true,"myID":1,"my-id":2}', "Order")).toBe(
    '#include <stdint.h>\n#include <stdbool.h>\n#include <stddef.h>\n\ntypedef struct {\n  // JSON: "for"\n  int64_t for2;\n  // JSON: "1key"\n  bool n1key;\n  // JSON: "myID"\n  int64_t my_id;\n  // JSON: "my-id"\n  int64_t my_id2;\n} Order;\n');
});

it.each([
  ["fsharp", "type Root = unit"],
  ["ocaml", "type root = unit"],
  ["pascal", "type\n  Root = record\n  end;"],
  ["nim", "import std/[options, json]\n\ntype\n  Root* = object"],
  ["d", "import std.typecons : Nullable;\nimport std.json : JSONValue;\n\nstruct Root {}"],
  ["powershell", "class Root {}"],
  ["crystal", 'require "json"\n\nstruct Root\n  include JSON::Serializable\nend'],
  ["zig", 'const std = @import("std");\n\npub const Root = struct {};'],
  ["clojure", "(defrecord Root [])"],
  ["c", "#include <stdint.h>\n#include <stdbool.h>\n#include <stddef.h>\n\ntypedef struct { char unused; } Root;"],
])("renders an empty %s model", (lang, expected) => {
  expect(generate(lang, "{}")).toBe(expected + "\n");
});
