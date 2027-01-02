import { describe, expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { ClientToolError } from "../../shared/report";
import { OBJECT_TOOLS } from "../object-tools";

const run = (slug: string, options: Record<string, unknown>) => OBJECT_TOOLS[slug](new Opts(options));

const pretty = (v: unknown, indent: number | string = 2) => JSON.stringify(v, null, indent) + "\n";

const ALL_SLUGS = [
  "json-object-pick",
  "json-object-omit",
  "json-key-value-swap",
  "json-key-prefix",
  "json-type-converter",
  "json-null-value-replacer",
  "json-default-value-injector",
  "json-key-path-extractor",
  "json-value-replacer",
  "json-field-mapper",
  "json-pivot",
  "json-unpivot",
] as const;

describe("OBJECT_TOOLS shared guarantees", () => {
  it("exports all 12 expected slugs", () => {
    expect(Object.keys(OBJECT_TOOLS)).toEqual([...ALL_SLUGS]);
  });

  it("rejects empty input and invalid JSON with ClientToolError across every tool", () => {
    for (const slug of ALL_SLUGS) {
      expect(() => run(slug, { input: "" })).toThrowError(ClientToolError);
      try {
        run(slug, { input: "   " });
      } catch (e) {
        expect(e).toBeInstanceOf(ClientToolError);
        expect((e as ClientToolError).code).toBe("MISSING_OPTION");
      }

      expect(() => run(slug, { input: "{not valid json" })).toThrowError(ClientToolError);
      try {
        run(slug, { input: "{not valid json" });
      } catch (e) {
        expect(e).toBeInstanceOf(ClientToolError);
        expect((e as ClientToolError).code).toBe("INVALID_JSON");
      }
    }
  });
});

// ---------------------------------------------------------------------------------------------- 1. json-object-pick
describe("json-object-pick", () => {
  const sample = JSON.stringify({
    id: 1001,
    name: "Sokha Chan",
    email: "sokha@example.com",
    role: "editor",
    address: { city: "Phnom Penh", country: "Cambodia" },
  });

  it("picks top-level keys and nested dot paths in requested order", () => {
    const res = run("json-object-pick", { input: sample, keys: "id, name, address.city" });
    expect(res.text).toBe(pretty({ id: 1001, name: "Sokha Chan", address: { city: "Phnom Penh" } }));
    expect(res.filename).toBe("picked.json");
    expect(res.meta).toEqual({ picked: 3 });
  });

  it("picks from arrays of objects and supports literal dotted keys", () => {
    const arr = JSON.stringify([
      { id: 1, name: "សុខ", secret: "x" },
      { id: 2, name: "ដារ៉ា 🎉", secret: "y" },
    ]);
    const res = run("json-object-pick", { input: arr, keys: "name, id" });
    expect(res.text).toBe(
      pretty([
        { name: "សុខ", id: 1 },
        { name: "ដារ៉ា 🎉", id: 2 },
      ]),
    );
    expect(res.meta).toEqual({ picked: 4 });

    const dotted = run("json-object-pick", { input: '{"a.b": 10, "c": 20}', keys: "a.b" });
    expect(dotted.text).toBe(pretty({ "a.b": 10 }));
  });

  it("supports recursive picking while dropping unmatched primitive arrays", () => {
    const nested = JSON.stringify({
      id: 1,
      tags: ["a", "b"],
      user: { id: 2, secret: "hidden" },
      items: [{ id: 3, price: 9 }, { price: 5 }],
      empty: { other: 4 },
    });
    const res = run("json-object-pick", { input: nested, keys: "id", recursive: true });
    expect(res.text).toBe(pretty({ id: 1, user: { id: 2 }, items: [{ id: 3 }] }));
    expect(res.meta).toEqual({ picked: 3 });
  });

  it("handles missing option: skip, null, and error", () => {
    const skipped = run("json-object-pick", { input: '{"id": 1}', keys: "id, missing, addr.city", missing: "skip" });
    expect(skipped.text).toBe(pretty({ id: 1 }));

    const nulled = run("json-object-pick", { input: '{"id": 1}', keys: "id, missing, addr.city", missing: "null" });
    expect(nulled.text).toBe(pretty({ id: 1, missing: null, addr: { city: null } }));

    expect(() => run("json-object-pick", { input: '{"id": 1}', keys: "id, missing", missing: "error" })).toThrowError(
      'The key "missing" was not found.',
    );
  });

  it("handles indentation, empty containers, __proto__/constructor, large integers, and invalid options", () => {
    expect(run("json-object-pick", { input: '{"a": 1, "b": 2}', keys: "a", indent: "4" }).text).toBe('{\n    "a": 1\n}\n');
    expect(run("json-object-pick", { input: '{"a": 1, "b": 2}', keys: "a", indent: "tab" }).text).toBe('{\n\t"a": 1\n}\n');
    expect(run("json-object-pick", { input: "{}", keys: "a" }).text).toBe("{}\n");
    expect(run("json-object-pick", { input: "[]", keys: "a" }).text).toBe("[]\n");

    const protoRes = run("json-object-pick", {
      input: '{"__proto__": {"polluted": true}, "constructor": "safe", "drop": 1}',
      keys: "__proto__, constructor",
    });
    expect(protoRes.text).toBe('{\n  "__proto__": {\n    "polluted": true\n  },\n  "constructor": "safe"\n}\n');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    const big = run("json-object-pick", { input: '{"id": 9007199254740993, "x": 1}', keys: "id" });
    expect(typeof big.meta.warnings).toBe("string");
    expect(String(big.meta.warnings)).toContain("9007199254740993");

    expect(() => run("json-object-pick", { input: '{"a": 1}', keys: "" })).toThrowError(ClientToolError);
    expect(() => run("json-object-pick", { input: "42", keys: "a" })).toThrowError(ClientToolError);
  });
});

// ---------------------------------------------------------------------------------------------- 2. json-object-omit
describe("json-object-omit", () => {
  const sample = JSON.stringify({
    id: 1001,
    name: "Sokha Chan",
    password: "hashed-example-value",
    secret: "demo-token",
    profile: { city: "Phnom Penh", secret: "nested-demo" },
  });

  it("omits keys recursively by default", () => {
    const res = run("json-object-omit", { input: sample, keys: "password, secret" });
    expect(res.text).toBe(pretty({ id: 1001, name: "Sokha Chan", profile: { city: "Phnom Penh" } }));
    expect(res.filename).toBe("omitted.json");
    expect(res.meta).toEqual({ removed: 3 });
  });

  it("respects recursive=false and supports dot-path omission", () => {
    const shallow = run("json-object-omit", { input: sample, keys: "password, secret", recursive: false });
    expect(shallow.text).toBe(
      pretty({
        id: 1001,
        name: "Sokha Chan",
        profile: { city: "Phnom Penh", secret: "nested-demo" },
      }),
    );
    expect(shallow.meta).toEqual({ removed: 2 });

    const dotPath = run("json-object-omit", { input: sample, keys: "profile.secret", recursive: false });
    expect(dotPath.text).toBe(
      pretty({
        id: 1001,
        name: "Sokha Chan",
        password: "hashed-example-value",
        secret: "demo-token",
        profile: { city: "Phnom Penh" },
      }),
    );
    expect(dotPath.meta).toEqual({ removed: 1 });
  });

  it("supports caseSensitive=false on keys and dot paths", () => {
    const input = JSON.stringify({ ID: 1, Password: "p", Profile: { Secret: "s", City: "ភ្នំពេញ" } });
    const res = run("json-object-omit", { input, keys: "password, profile.secret", recursive: false, caseSensitive: false });
    expect(res.text).toBe(pretty({ ID: 1, Profile: { City: "ភ្នំពេញ" } }));
    expect(res.meta).toEqual({ removed: 2 });
  });

  it("handles arrays, empty inputs, __proto__/constructor, indentation, and errors", () => {
    const arr = run("json-object-omit", {
      input: '[{"id": 1, "secret": "a"}, {"id": 2, "secret": "b"}]',
      keys: "secret",
      indent: "tab",
    });
    expect(arr.text).toBe('[\n\t{\n\t\t"id": 1\n\t},\n\t{\n\t\t"id": 2\n\t}\n]\n');

    expect(run("json-object-omit", { input: "{}", keys: "a" }).text).toBe("{}\n");
    expect(run("json-object-omit", { input: "[]", keys: "a" }).text).toBe("[]\n");

    const omitProto = run("json-object-omit", {
      input: '{"__proto__": "x", "constructor": "y", "keep": "🇰🇭"}',
      keys: "__proto__, constructor",
    });
    expect(omitProto.text).toBe(pretty({ keep: "🇰🇭" }));

    const keepProto = run("json-object-omit", {
      input: '{"__proto__": "x", "constructor": "y", "drop": 1}',
      keys: "drop",
    });
    expect(keepProto.text).toBe('{\n  "__proto__": "x",\n  "constructor": "y"\n}\n');
    expect(({} as Record<string, unknown>).x).toBeUndefined();

    expect(() => run("json-object-omit", { input: '{"a": 1}', keys: "" })).toThrowError(ClientToolError);
    expect(() => run("json-object-omit", { input: "null", keys: "a" })).toThrowError(ClientToolError);
  });
});

// ---------------------------------------------------------------------------------------------- 3. json-key-value-swap
describe("json-key-value-swap", () => {
  it("swaps keys and values including Khmer, emoji, and primitives", () => {
    const res = run("json-key-value-swap", {
      input: '{"en": "English", "km": "ខ្មែរ", "flag": "🇰🇭", "count": 5, "ok": true, "empty": null}',
    });
    expect(res.text).toBe(
      pretty({
        English: "en",
        ខ្មែរ: "km",
        "🇰🇭": "flag",
        "5": "count",
        true: "ok",
        null: "empty",
      }),
    );
    expect(res.filename).toBe("swapped.json");
    expect(res.meta).toEqual({ swapped: 6, collisions: 0 });
  });

  it("handles duplicate value modes: last, first, array, and error", () => {
    const dup = '{"a": "x", "b": "x", "c": "y"}';

    const last = run("json-key-value-swap", { input: dup, duplicates: "last" });
    expect(last.text).toBe(pretty({ x: "b", y: "c" }));
    expect(last.meta.collisions).toBe(1);
    expect(String(last.meta.warnings)).toContain('Duplicate value "x"');

    const first = run("json-key-value-swap", { input: dup, duplicates: "first" });
    expect(first.text).toBe(pretty({ x: "a", y: "c" }));
    expect(first.meta.collisions).toBe(1);
    expect(String(first.meta.warnings)).toContain('Duplicate value "x"');

    const grouped = run("json-key-value-swap", { input: dup, duplicates: "array" });
    expect(grouped.text).toBe(pretty({ x: ["a", "b"], y: ["c"] }));
    expect(grouped.meta).toEqual({ swapped: 3, collisions: 1 });

    expect(() => run("json-key-value-swap", { input: dup, duplicates: "error" })).toThrowError(
      'Duplicate value "x" cannot become a unique key.',
    );
  });

  it("handles nonPrimitive modes: stringify, skip, error, and recursive=true", () => {
    const nested = '{"a": 1, "arr": [2, 3], "obj": {"k": "v"}}';

    const str = run("json-key-value-swap", { input: nested, nonPrimitive: "stringify" });
    expect(str.text).toBe(pretty({ "1": "a", "[2,3]": "arr", '{"k":"v"}': "obj" }));

    const skip = run("json-key-value-swap", { input: nested, nonPrimitive: "skip" });
    expect(skip.text).toBe(pretty({ "1": "a" }));

    expect(() => run("json-key-value-swap", { input: nested, nonPrimitive: "error" })).toThrowError(ClientToolError);

    const rec = run("json-key-value-swap", {
      input: '{"group": {"a": "x", "b": "x"}, "list": [{"k": "v"}]}',
      recursive: true,
      duplicates: "array",
    });
    expect(rec.text).toBe(pretty({ group: { x: ["a", "b"] }, list: [{ v: ["k"] }] }));
  });

  it("handles arrays of objects, empty inputs, and __proto__/constructor values safely", () => {
    const arr = run("json-key-value-swap", { input: '[{"a": "1"}, {"b": "2"}]' });
    expect(arr.text).toBe(pretty([{ "1": "a" }, { "2": "b" }]));

    expect(run("json-key-value-swap", { input: "{}" }).text).toBe("{}\n");
    expect(run("json-key-value-swap", { input: "[]" }).text).toBe("[]\n");

    const proto = run("json-key-value-swap", { input: '{"a": "__proto__", "b": "constructor"}' });
    expect(proto.text).toBe('{\n  "__proto__": "a",\n  "constructor": "b"\n}\n');
    expect(({} as Record<string, unknown>).a).toBeUndefined();

    expect(() => run("json-key-value-swap", { input: '"text"' })).toThrowError(ClientToolError);
  });
});

// ---------------------------------------------------------------------------------------------- 4. json-key-prefix
describe("json-key-prefix", () => {
  const sample = JSON.stringify({
    id: 1001,
    name: "សុខា",
    profile: { city: "ភ្នំពេញ", active: true },
  });

  it("adds prefix and suffix recursively and non-recursively", () => {
    const deep = run("json-key-prefix", { input: sample, prefix: "app_", suffix: "", mode: "add", recursive: true });
    expect(deep.text).toBe(
      pretty({
        app_id: 1001,
        app_name: "សុខា",
        app_profile: { app_city: "ភ្នំពេញ", app_active: true },
      }),
    );
    expect(deep.filename).toBe("prefixed.json");
    expect(deep.meta).toEqual({ renamed: 5 });

    const shallow = run("json-key-prefix", { input: sample, prefix: "pre_", suffix: "_v1", mode: "add", recursive: false });
    expect(shallow.text).toBe(
      pretty({
        pre_id_v1: 1001,
        pre_name_v1: "សុខា",
        pre_profile_v1: { city: "ភ្នំពេញ", active: true },
      }),
    );
    expect(shallow.meta).toEqual({ renamed: 3 });
  });

  it("supports skipExisting and remove mode with collision warnings", () => {
    const skipped = run("json-key-prefix", {
      input: '{"app_id": 1, "name_v1": "Sok", "code": "A"}',
      prefix: "app_",
      suffix: "_v1",
      mode: "add",
      skipExisting: true,
    });
    expect(skipped.text).toBe(pretty({ app_id_v1: 1, app_name_v1: "Sok", app_code_v1: "A" }));
    expect(skipped.meta).toEqual({ renamed: 3 });

    const removed = run("json-key-prefix", {
      input: '{"app_id_v1": 1, "app_name_v1": "Sok", "other": 2}',
      prefix: "app_",
      suffix: "_v1",
      mode: "remove",
    });
    expect(removed.text).toBe(pretty({ id: 1, name: "Sok", other: 2 }));
    expect(removed.meta).toEqual({ renamed: 2 });

    const collision = run("json-key-prefix", {
      input: '{"old_id": 1, "id": 2}',
      prefix: "old_",
      mode: "remove",
    });
    expect(collision.text).toBe(pretty({ id: 2 }));
    expect(String(collision.meta.warnings)).toContain('Two keys became "id"');
  });

  it("handles nested arrays, Khmer/emoji affixes, __proto__/constructor, and empty inputs", () => {
    const nestedArr = run("json-key-prefix", { input: '[[{"id": 1}]]', prefix: "🚀_", suffix: "_ខ្មែរ", recursive: true });
    expect(nestedArr.text).toBe(pretty([[{ "🚀_id_ខ្មែរ": 1 }]]));

    const protoRemove = run("json-key-prefix", {
      input: '{"x___proto__": 1, "x_constructor": 2}',
      prefix: "x_",
      mode: "remove",
    });
    expect(protoRemove.text).toBe('{\n  "__proto__": 1,\n  "constructor": 2\n}\n');
    expect(({} as Record<string, unknown>)[1]).toBeUndefined();

    expect(run("json-key-prefix", { input: "{}", prefix: "a_" }).text).toBe("{}\n");
    expect(run("json-key-prefix", { input: "[]", prefix: "a_" }).text).toBe("[]\n");
    expect(run("json-key-prefix", { input: "42", prefix: "a_" }).text).toBe("42\n");
  });
});

// ---------------------------------------------------------------------------------------------- 5. json-type-converter
describe("json-type-converter", () => {
  it("auto-infers numbers, booleans, and null while protecting leading zeros and large integers", () => {
    const input = JSON.stringify({
      id: "1001",
      name: "សុខា",
      price: "19.95",
      active: "true",
      archived: "false",
      note: "null",
      postalCode: "01205",
      bigId: "9007199254740993",
    });
    const res = run("json-type-converter", { input, mode: "auto", preserveLargeIntegers: true });
    expect(res.text).toBe(
      pretty({
        id: 1001,
        name: "សុខា",
        price: 19.95,
        active: true,
        archived: false,
        note: null,
        postalCode: "01205",
        bigId: "9007199254740993",
      }),
    );
    expect(res.filename).toBe("converted.json");
    expect(res.meta.converted).toBe(5);
    expect(String(res.meta.warnings)).toContain("9007199254740993");

    const unsafe = run("json-type-converter", { input: '{"bigId": "9007199254740993"}', mode: "auto", preserveLargeIntegers: false });
    expect(unsafe.text).toBe(pretty({ bigId: 9007199254740992 }));
    expect(String(unsafe.meta.warnings)).toContain("lost precision");
  });

  it("supports toString, toNumber, and toBoolean modes", () => {
    const toStr = run("json-type-converter", { input: '{"a": 42, "b": true, "c": null, "d": "ok"}', mode: "toString" });
    expect(toStr.text).toBe(pretty({ a: "42", b: "true", c: null, d: "ok" }));
    expect(toStr.meta).toEqual({ converted: 2 });

    const toNum = run("json-type-converter", {
      input: '{"a": "42", "b": "-3.5", "c": true, "d": false, "e": "abc", "f": null}',
      mode: "toNumber",
    });
    expect(toNum.text).toBe(pretty({ a: 42, b: -3.5, c: 1, d: 0, e: "abc", f: null }));
    expect(toNum.meta).toEqual({ converted: 4 });

    const toBool = run("json-type-converter", {
      input: '{"a": "YES", "b": "off", "c": "1", "d": "0", "e": 5, "f": 0, "g": "maybe", "h": null}',
      mode: "toBoolean",
    });
    expect(toBool.text).toBe(pretty({ a: true, b: false, c: true, d: false, e: true, f: false, g: "maybe", h: null }));
    expect(toBool.meta).toEqual({ converted: 6 });
  });

  it("supports fields filter, recursive=false, __proto__/constructor, and empty inputs", () => {
    const filtered = run("json-type-converter", {
      input: '{"id": "1001", "price": "9.5", "scores": ["10", "20"]}',
      mode: "auto",
      fields: "price, scores",
    });
    expect(filtered.text).toBe(pretty({ id: "1001", price: 9.5, scores: [10, 20] }));

    const shallow = run("json-type-converter", {
      input: '{"id": "1", "nested": {"id": "2"}}',
      mode: "auto",
      recursive: false,
    });
    expect(shallow.text).toBe(pretty({ id: 1, nested: { id: "2" } }));

    const proto = run("json-type-converter", { input: '{"__proto__": "123", "constructor": "true"}', mode: "auto" });
    expect(proto.text).toBe('{\n  "__proto__": 123,\n  "constructor": true\n}\n');
    expect(run("json-type-converter", { input: "{}" }).text).toBe("{}\n");
    expect(run("json-type-converter", { input: "[]" }).text).toBe("[]\n");
  });
});

// ---------------------------------------------------------------------------------------------- 6. json-null-value-replacer
describe("json-null-value-replacer", () => {
  const sample = JSON.stringify({
    name: "Sokha",
    nickname: null,
    bio: "",
    note: "   ",
    tags: [],
    meta: {},
    scores: [10, null, 20],
  });

  it("replaces null values by default in objects and arrays", () => {
    const res = run("json-null-value-replacer", { input: sample, replacement: "N/A" });
    expect(res.text).toBe(
      pretty({
        name: "Sokha",
        nickname: "N/A",
        bio: "",
        note: "   ",
        tags: [],
        meta: {},
        scores: [10, "N/A", 20],
      }),
    );
    expect(res.filename).toBe("replaced-nulls.json");
    expect(res.meta).toEqual({ replaced: 2 });
  });

  it("replaces empty strings, whitespace strings, empty arrays, and empty objects when enabled", () => {
    const res = run("json-null-value-replacer", {
      input: sample,
      replacement: "គ្មាន",
      replaceEmptyStrings: true,
      replaceWhitespaceStrings: true,
      replaceEmptyArrays: true,
      replaceEmptyObjects: true,
    });
    expect(res.text).toBe(
      pretty({
        name: "Sokha",
        nickname: "គ្មាន",
        bio: "គ្មាន",
        note: "គ្មាន",
        tags: "គ្មាន",
        meta: "គ្មាន",
        scores: [10, "គ្មាន", 20],
      }),
    );
    expect(res.meta).toEqual({ replaced: 6 });
  });

  it("supports parseAsJson, inArrays=false, recursive=false, root null, and __proto__", () => {
    const numRep = run("json-null-value-replacer", { input: '{"a": null, "b": [null]}', replacement: "0", parseAsJson: true });
    expect(numRep.text).toBe(pretty({ a: 0, b: [0] }));

    const boolRep = run("json-null-value-replacer", { input: '{"a": null}', replacement: false, parseAsJson: true });
    expect(boolRep.text).toBe(pretty({ a: false }));

    const noArr = run("json-null-value-replacer", { input: '{"a": null, "b": [null, 1]}', replacement: "X", inArrays: false });
    expect(noArr.text).toBe(pretty({ a: "X", b: [null, 1] }));
    expect(noArr.meta).toEqual({ replaced: 1 });

    const shallow = run("json-null-value-replacer", {
      input: '{"a": null, "nested": {"b": null}}',
      replacement: "X",
      recursive: false,
    });
    expect(shallow.text).toBe(pretty({ a: "X", nested: { b: null } }));

    expect(run("json-null-value-replacer", { input: "null", replacement: "none" }).text).toBe('"none"\n');

    const proto = run("json-null-value-replacer", { input: '{"__proto__": null, "constructor": null}', replacement: "safe" });
    expect(proto.text).toBe('{\n  "__proto__": "safe",\n  "constructor": "safe"\n}\n');

    expect(() => run("json-null-value-replacer", { input: '{"a": null}', replacement: "{bad", parseAsJson: true })).toThrowError(
      ClientToolError,
    );
  });
});

// ---------------------------------------------------------------------------------------------- 7. json-default-value-injector
describe("json-default-value-injector", () => {
  const sample = JSON.stringify([
    { id: 1, name: "Sok", role: null },
    { id: 2, name: "Dara", role: "admin", active: false },
  ]);

  it("injects missing keys and fills nulls while preserving false and 0", () => {
    const res = run("json-default-value-injector", {
      input: sample,
      defaults: '{"role": "member", "active": true, "country": "Cambodia"}',
    });
    expect(res.text).toBe(
      pretty([
        { id: 1, name: "Sok", role: "member", active: true, country: "Cambodia" },
        { id: 2, name: "Dara", role: "admin", active: false, country: "Cambodia" },
      ]),
    );
    expect(res.filename).toBe("with-defaults.json");
    expect(res.meta).toEqual({ injected: 4 });
  });

  it("respects replaceNulls, replaceEmptyStrings, and deep options", () => {
    const keepNull = run("json-default-value-injector", {
      input: '{"role": null, "bio": ""}',
      defaults: '{"role": "member", "bio": "N/A", "active": true}',
      replaceNulls: false,
      replaceEmptyStrings: true,
    });
    expect(keepNull.text).toBe(pretty({ role: null, bio: "N/A", active: true }));
    expect(keepNull.meta).toEqual({ injected: 2 });

    const deepInput = '{"name": "សុខ", "settings": {"theme": "dark"}}';
    const deepDefs = '{"settings": {"theme": "light", "lang": "km"}, "active": true}';
    expect(run("json-default-value-injector", { input: deepInput, defaults: deepDefs, deep: true }).text).toBe(
      pretty({ name: "សុខ", settings: { theme: "dark", lang: "km" }, active: true }),
    );
    expect(run("json-default-value-injector", { input: deepInput, defaults: deepDefs, deep: false }).text).toBe(
      pretty({ name: "សុខ", settings: { theme: "dark" }, active: true }),
    );
  });

  it("handles empty objects/arrays, __proto__/constructor, and errors", () => {
    expect(run("json-default-value-injector", { input: "{}", defaults: '{"a": 1}' }).text).toBe(pretty({ a: 1 }));
    expect(run("json-default-value-injector", { input: "[]", defaults: '{"a": 1}' }).text).toBe("[]\n");

    const proto = run("json-default-value-injector", {
      input: '{"ok": 1}',
      defaults: '{"__proto__": "p", "constructor": "c"}',
    });
    expect(proto.text).toBe('{\n  "ok": 1,\n  "__proto__": "p",\n  "constructor": "c"\n}\n');
    expect(({} as Record<string, unknown>).p).toBeUndefined();

    expect(() => run("json-default-value-injector", { input: "{}", defaults: "" })).toThrowError(ClientToolError);
    expect(() => run("json-default-value-injector", { input: "{}", defaults: "[1, 2]" })).toThrowError(ClientToolError);
    expect(() => run("json-default-value-injector", { input: "123", defaults: '{"a": 1}' })).toThrowError(ClientToolError);
  });
});

// ---------------------------------------------------------------------------------------------- 8. json-key-path-extractor
describe("json-key-path-extractor", () => {
  const sample = JSON.stringify({
    id: 1001,
    user: { name: "Sokha", city: "Phnom Penh" },
    items: [
      { sku: "BK-1", price: 12.5 },
      { sku: "PN-2", price: null },
    ],
  });

  it("extracts paths in dot, jsonpath, and pointer formats", () => {
    const dot = run("json-key-path-extractor", { input: sample, format: "dot", leafOnly: true });
    expect(dot.text).toBe("id\nuser.name\nuser.city\nitems[0].sku\nitems[0].price\nitems[1].sku\nitems[1].price\n");
    expect(dot.filename).toBe("paths.txt");
    expect(dot.meta).toEqual({ paths: 7 });

    const jp = run("json-key-path-extractor", { input: sample, format: "jsonpath", leafOnly: true });
    expect(jp.text).toBe("$.id\n$.user.name\n$.user.city\n$.items[0].sku\n$.items[0].price\n$.items[1].sku\n$.items[1].price\n");

    const ptr = run("json-key-path-extractor", { input: sample, format: "pointer", leafOnly: true });
    expect(ptr.text).toBe("/id\n/user/name\n/user/city\n/items/0/sku\n/items/0/price\n/items/1/sku\n/items/1/price\n");
  });

  it("supports wildcard deduplication, outputFormat json/withTypes, leafOnly=false, and sort", () => {
    const wildTypes = run("json-key-path-extractor", {
      input: sample,
      format: "dot",
      leafOnly: true,
      arrayMode: "wildcard",
      outputFormat: "withTypes",
    });
    expect(wildTypes.text).toBe(
      "id: number\nuser.name: string\nuser.city: string\nitems[*].sku: string\nitems[*].price: number | null\n",
    );
    expect(wildTypes.meta).toEqual({ paths: 5 });

    const asJson = run("json-key-path-extractor", {
      input: '{"b": 1, "a": {"c": 2}}',
      leafOnly: false,
      outputFormat: "json",
      sort: true,
    });
    expect(asJson.filename).toBe("paths.json");
    expect(asJson.text).toBe(pretty(["a", "a.c", "b"]));
  });

  it("handles special keys (dots, slashes, tildes, literal *, Khmer, emoji, __proto__) and empty roots", () => {
    const special = '{"a.b": {"c/d": "~1", "*": 1, "ខ្មែរ": "🇰🇭"}, "__proto__": 1, "emptyObj": {}, "emptyArr": []}';
    expect(run("json-key-path-extractor", { input: special, format: "dot", leafOnly: true }).text).toBe(
      '["a.b"]["c/d"]\n["a.b"]["*"]\n["a.b"]["ខ្មែរ"]\n__proto__\nemptyObj\nemptyArr\n',
    );
    expect(run("json-key-path-extractor", { input: special, format: "pointer", leafOnly: true }).text).toBe(
      "/a.b/c~1d\n/a.b/*\n/a.b/ខ្មែរ\n/__proto__\n/emptyObj\n/emptyArr\n",
    );

    expect(run("json-key-path-extractor", { input: "{}" }).text).toBe("");
    expect(run("json-key-path-extractor", { input: "[]", outputFormat: "json" }).text).toBe("[]\n");
    expect(run("json-key-path-extractor", { input: "42" }).meta).toEqual({ paths: 0 });
  });
});

// ---------------------------------------------------------------------------------------------- 9. json-value-replacer
describe("json-value-replacer", () => {
  const sample = JSON.stringify({
    orderId: 101,
    status: "pending",
    items: [
      { name: "Book", status: "pending", note: "still pending" },
      { name: "Pen", status: "shipped", note: "done" },
    ],
  });

  it("replaces exact string values by default without touching substrings", () => {
    const res = run("json-value-replacer", { input: sample, find: "pending", replace: "completed" });
    expect(res.text).toBe(
      pretty({
        orderId: 101,
        status: "completed",
        items: [
          { name: "Book", status: "completed", note: "still pending" },
          { name: "Pen", status: "shipped", note: "done" },
        ],
      }),
    );
    expect(res.filename).toBe("replaced.json");
    expect(res.meta).toEqual({ replacements: 2 });
  });

  it("supports contains, regex with capture groups, caseSensitive=false, and fields filter", () => {
    const contains = run("json-value-replacer", {
      input: '{"note": "PENDING order", "status": "pending"}',
      find: "pending",
      replace: "$&done",
      matchMode: "contains",
      caseSensitive: false,
      fields: "note",
    });
    expect(contains.text).toBe(pretty({ note: "$&done order", status: "pending" }));
    expect(contains.meta).toEqual({ replacements: 1 });

    const regex = run("json-value-replacer", {
      input: '{"email": "sok@example.com", "kh": "សុខ @example.com"}',
      find: "(\\w+)@example\\.com",
      replace: "$1@shadowtools.dev",
      matchMode: "regex",
    });
    expect(regex.text).toBe(pretty({ email: "sok@shadowtools.dev", kh: "សុខ @example.com" }));
    expect(regex.meta).toEqual({ replacements: 1 });
  });

  it("supports typed JSON replacement via parseValues=true and safe __proto__ comparison", () => {
    const typed = run("json-value-replacer", {
      input: '{"retries": 0, "ok": false, "empty": null, "pair": {"a": 1}}',
      find: "0",
      replace: "3",
      matchMode: "exact",
      parseValues: true,
    });
    expect(typed.text).toBe(pretty({ retries: 3, ok: false, empty: null, pair: { a: 1 } }));

    const objMatch = run("json-value-replacer", {
      input: '{"a": {"__proto__": {}}, "b": {"x": {}}}',
      find: '{"__proto__": {}}',
      replace: '{"replaced": true}',
      matchMode: "exact",
      parseValues: true,
    });
    expect(objMatch.text).toBe(pretty({ a: { replaced: true }, b: { x: {} } }));
    expect(objMatch.meta).toEqual({ replacements: 1 });

    expect(() => run("json-value-replacer", { input: '{"a": "x"}', find: "", replace: "y", matchMode: "contains" })).toThrowError(
      ClientToolError,
    );
    expect(() => run("json-value-replacer", { input: '{"a": "x"}', find: "[bad", replace: "y", matchMode: "regex" })).toThrowError(
      ClientToolError,
    );
  });
});

// ---------------------------------------------------------------------------------------------- 10. json-field-mapper
describe("json-field-mapper", () => {
  const sample = JSON.stringify({
    id: 1001,
    name: "Sokha Chan",
    address: { city: "Phnom Penh", country: "Cambodia" },
  });

  it("maps source paths to nested target paths", () => {
    const res = run("json-field-mapper", {
      input: sample,
      mapping: "id -> userId, name -> fullName, address.city -> location.city",
    });
    expect(res.text).toBe(pretty({ userId: 1001, fullName: "Sokha Chan", location: { city: "Phnom Penh" } }));
    expect(res.filename).toBe("mapped.json");
    expect(res.meta).toEqual({ mapped: 3 });
  });

  it("supports keepUnmapped=true, field swaps, and missing policies (skip, null, error)", () => {
    const kept = run("json-field-mapper", {
      input: sample,
      mapping: "id -> userId\naddress.city => location.city",
      keepUnmapped: true,
    });
    expect(kept.text).toBe(
      pretty({
        name: "Sokha Chan",
        address: { country: "Cambodia" },
        userId: 1001,
        location: { city: "Phnom Penh" },
      }),
    );

    const swap = run("json-field-mapper", {
      input: '{"a": 1, "b": 2, "c": 3}',
      mapping: "a = b, b : a",
      keepUnmapped: true,
    });
    expect(swap.text).toBe(pretty({ c: 3, b: 1, a: 2 }));

    const nulled = run("json-field-mapper", {
      input: '{"id": 1}',
      mapping: "id -> userId, phone -> contact.phone",
      missing: "null",
    });
    expect(nulled.text).toBe(pretty({ userId: 1, contact: { phone: null } }));

    expect(() =>
      run("json-field-mapper", { input: '{"id": 1}', mapping: "phone -> contact.phone", missing: "error" }),
    ).toThrowError('The source path "phone" was not found.');
  });

  it("handles arrays of objects, __proto__/constructor, Khmer keys, empty inputs, and errors", () => {
    const arr = run("json-field-mapper", {
      input: '[{"ឈ្មោះ": "សុខ", "a.b": 1}]',
      mapping: "ឈ្មោះ -> name, a.b -> code",
    });
    expect(arr.text).toBe(pretty([{ name: "សុខ", code: 1 }]));

    const proto = run("json-field-mapper", {
      input: '{"a": 1, "b": 2}',
      mapping: "a -> __proto__, b -> constructor",
    });
    expect(proto.text).toBe('{\n  "__proto__": 1,\n  "constructor": 2\n}\n');
    expect(({} as Record<string, unknown>)[1]).toBeUndefined();

    expect(run("json-field-mapper", { input: "{}", mapping: "a -> b" }).text).toBe("{}\n");
    expect(run("json-field-mapper", { input: "[]", mapping: "a -> b" }).text).toBe("[]\n");
    expect(() => run("json-field-mapper", { input: "{}", mapping: "invalid rule" })).toThrowError(ClientToolError);
    expect(() => run("json-field-mapper", { input: "123", mapping: "a -> b" })).toThrowError(ClientToolError);
  });
});

// ---------------------------------------------------------------------------------------------- 11. json-pivot
describe("json-pivot", () => {
  const sample = JSON.stringify([
    { city: "Phnom Penh", quarter: "Q1", sales: 1200 },
    { city: "Phnom Penh", quarter: "Q1", sales: 300 },
    { city: "Phnom Penh", quarter: "Q2", sales: 1500 },
    { city: "Siem Reap", quarter: "Q1", sales: 800 },
  ]);

  it("pivots rows with sum aggregation and fillMissing options", () => {
    const sumNull = run("json-pivot", {
      input: sample,
      rowKey: "city",
      columnKey: "quarter",
      valueKey: "sales",
      aggregate: "sum",
      fillMissing: "null",
    });
    expect(sumNull.text).toBe(
      pretty([
        { city: "Phnom Penh", Q1: 1500, Q2: 1500 },
        { city: "Siem Reap", Q1: 800, Q2: null },
      ]),
    );
    expect(sumNull.filename).toBe("pivoted.json");
    expect(sumNull.meta).toEqual({ rows: 2, columns: 2 });

    const sumZero = run("json-pivot", {
      input: sample,
      rowKey: "city",
      columnKey: "quarter",
      valueKey: "sales",
      aggregate: "sum",
      fillMissing: "zero",
    });
    expect(sumZero.text).toBe(
      pretty([
        { city: "Phnom Penh", Q1: 1500, Q2: 1500 },
        { city: "Siem Reap", Q1: 800, Q2: 0 },
      ]),
    );

    const sumOmit = run("json-pivot", {
      input: sample,
      rowKey: "city",
      columnKey: "quarter",
      valueKey: "sales",
      aggregate: "sum",
      fillMissing: "omit",
    });
    expect(sumOmit.text).toBe(
      pretty([
        { city: "Phnom Penh", Q1: 1500, Q2: 1500 },
        { city: "Siem Reap", Q1: 800 },
      ]),
    );
  });

  it("supports avg, min, max, count, first, last, and list aggregations", () => {
    const base = { input: sample, rowKey: "city", columnKey: "quarter", valueKey: "sales", fillMissing: "omit" };

    expect(run("json-pivot", { ...base, aggregate: "avg" }).text).toBe(
      pretty([
        { city: "Phnom Penh", Q1: 750, Q2: 1500 },
        { city: "Siem Reap", Q1: 800 },
      ]),
    );
    expect(run("json-pivot", { ...base, aggregate: "min" }).text).toBe(
      pretty([
        { city: "Phnom Penh", Q1: 300, Q2: 1500 },
        { city: "Siem Reap", Q1: 800 },
      ]),
    );
    expect(run("json-pivot", { ...base, aggregate: "max" }).text).toBe(
      pretty([
        { city: "Phnom Penh", Q1: 1200, Q2: 1500 },
        { city: "Siem Reap", Q1: 800 },
      ]),
    );
    expect(run("json-pivot", { ...base, valueKey: "", aggregate: "count" }).text).toBe(
      pretty([
        { city: "Phnom Penh", Q1: 2, Q2: 1 },
        { city: "Siem Reap", Q1: 1 },
      ]),
    );
    expect(run("json-pivot", { ...base, aggregate: "first" }).text).toBe(
      pretty([
        { city: "Phnom Penh", Q1: 1200, Q2: 1500 },
        { city: "Siem Reap", Q1: 800 },
      ]),
    );
    expect(run("json-pivot", { ...base, aggregate: "last" }).text).toBe(
      pretty([
        { city: "Phnom Penh", Q1: 300, Q2: 1500 },
        { city: "Siem Reap", Q1: 800 },
      ]),
    );
    expect(run("json-pivot", { ...base, aggregate: "list" }).text).toBe(
      pretty([
        { city: "Phnom Penh", Q1: [1200, 300], Q2: [1500] },
        { city: "Siem Reap", Q1: [800] },
      ]),
    );
  });

  it("supports composite rowKey, sortColumns, Khmer, __proto__ columns, empty array, and errors", () => {
    const comp = run("json-pivot", {
      input: JSON.stringify([
        { country: "កម្ពុជា", city: "ភ្នំពេញ", q: "Q2", v: 20 },
        { country: "កម្ពុជា", city: "ភ្នំពេញ", q: "Q1", v: 10 },
      ]),
      rowKey: "country, city",
      columnKey: "q",
      valueKey: "v",
      sortColumns: true,
    });
    expect(comp.text).toBe(pretty([{ country: "កម្ពុជា", city: "ភ្នំពេញ", Q1: 10, Q2: 20 }]));

    const proto = run("json-pivot", {
      input: '[{"k": "r1", "c": "__proto__", "v": 1}, {"k": "r1", "c": "constructor", "v": 2}]',
      rowKey: "k",
      columnKey: "c",
      valueKey: "v",
    });
    expect(proto.text).toBe('[\n  {\n    "k": "r1",\n    "__proto__": 1,\n    "constructor": 2\n  }\n]\n');

    expect(run("json-pivot", { input: "[]", rowKey: "city", columnKey: "quarter", valueKey: "sales" }).text).toBe("[]\n");
    expect(() => run("json-pivot", { input: "{}", rowKey: "a", columnKey: "b", valueKey: "c" })).toThrowError(ClientToolError);
    expect(() => run("json-pivot", { input: "[1]", rowKey: "a", columnKey: "b", valueKey: "c" })).toThrowError(ClientToolError);
    expect(() => run("json-pivot", { input: "[]", rowKey: "", columnKey: "b", valueKey: "c" })).toThrowError(ClientToolError);
  });
});

// ---------------------------------------------------------------------------------------------- 12. json-unpivot
describe("json-unpivot", () => {
  const sample = JSON.stringify([
    { city: "Phnom Penh", Q1: 1200, Q2: 1500 },
    { city: "Siem Reap", Q1: 800, Q2: null },
  ]);

  it("unpivots wide rows into long key-value rows", () => {
    const res = run("json-unpivot", {
      input: sample,
      idKeys: "city",
      keyField: "quarter",
      valueField: "sales",
    });
    expect(res.text).toBe(
      pretty([
        { city: "Phnom Penh", quarter: "Q1", sales: 1200 },
        { city: "Phnom Penh", quarter: "Q2", sales: 1500 },
        { city: "Siem Reap", quarter: "Q1", sales: 800 },
        { city: "Siem Reap", quarter: "Q2", sales: null },
      ]),
    );
    expect(res.filename).toBe("unpivoted.json");
    expect(res.meta).toEqual({ rows: 4 });
  });

  it("supports valueKeys, skipNulls, single object input, and empty idKeys", () => {
    const filtered = run("json-unpivot", {
      input: sample,
      idKeys: "city",
      valueKeys: "Q2",
      keyField: "quarter",
      valueField: "sales",
      skipNulls: true,
    });
    expect(filtered.text).toBe(pretty([{ city: "Phnom Penh", quarter: "Q2", sales: 1500 }]));
    expect(filtered.meta).toEqual({ rows: 1 });

    const singleObj = run("json-unpivot", {
      input: '{"ភ្នំពេញ": 100, "សៀមរាប": 200}',
      idKeys: "",
      keyField: "city",
      valueField: "total",
    });
    expect(singleObj.text).toBe(
      pretty([
        { city: "ភ្នំពេញ", total: 100 },
        { city: "សៀមរាប", total: 200 },
      ]),
    );
  });

  it("round-trips with json-pivot and handles __proto__, empty inputs, and errors", () => {
    const pivoted = run("json-pivot", {
      input: JSON.stringify([
        { city: "Phnom Penh", quarter: "Q1", sales: 1200 },
        { city: "Phnom Penh", quarter: "Q2", sales: 1500 },
        { city: "Siem Reap", quarter: "Q1", sales: 800 },
        { city: "Siem Reap", quarter: "Q2", sales: 950 },
      ]),
      rowKey: "city",
      columnKey: "quarter",
      valueKey: "sales",
    });
    const unpivoted = run("json-unpivot", {
      input: pivoted.text,
      idKeys: "city",
      keyField: "quarter",
      valueField: "sales",
    });
    expect(unpivoted.text).toBe(
      pretty([
        { city: "Phnom Penh", quarter: "Q1", sales: 1200 },
        { city: "Phnom Penh", quarter: "Q2", sales: 1500 },
        { city: "Siem Reap", quarter: "Q1", sales: 800 },
        { city: "Siem Reap", quarter: "Q2", sales: 950 },
      ]),
    );

    const proto = run("json-unpivot", {
      input: '{"__proto__": 1, "constructor": 2}',
      idKeys: "",
      keyField: "k",
      valueField: "v",
    });
    expect(proto.text).toBe(
      pretty([
        { k: "__proto__", v: 1 },
        { k: "constructor", v: 2 },
      ]),
    );

    expect(run("json-unpivot", { input: "{}" }).text).toBe("[]\n");
    expect(run("json-unpivot", { input: "[]" }).text).toBe("[]\n");
    expect(() => run("json-unpivot", { input: '{"a": 1}', keyField: "same", valueField: "same" })).toThrowError(ClientToolError);
    expect(() => run("json-unpivot", { input: "42" })).toThrowError(ClientToolError);
    expect(() => run("json-unpivot", { input: "[1, 2]" })).toThrowError(ClientToolError);
  });
});
