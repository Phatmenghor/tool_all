/* YAML scalar, AST, graph and input limits regression tests. */
import { describe, expect, it } from "vitest";
import { inspectAliases, parseYaml, stringifyDocuments, stringifyYaml, stringifyYamlStream, yamlValues } from "../core";

describe("YAML core", () => {
  it("resolves 1.1 and 1.2 separately and follows stream version directives", () => {
    const input = "switch: on\nnumber: 012\nclock: 1:20\n";
    expect(yamlValues(input)).toEqual([{ switch: "on", number: 12, clock: "1:20" }]);
    expect(yamlValues(input, { version: "1.1" })).toEqual([{ switch: true, number: 10, clock: 80 }]);
    expect(yamlValues("%YAML 1.1\n---\n" + input)).toEqual([{ switch: true, number: 10, clock: 80 }]);
  });

  it("honors the 1.1 merge key and treats the untagged 1.2 key as ordinary data", () => {
    const source = "base: &base {port: 80, name: web}\nnext: {<<: *base, port: 81}";
    expect(yamlValues(source, { version: "1.1" })[0]).toMatchObject({ next: { name: "web", port: 81 } });
    expect(yamlValues(source)[0]).toMatchObject({ next: { "<<": { port: 80, name: "web" }, port: 81 } });
  });

  it("preserves unknown tags, aliases, quoted style, block scalars and comments in the AST", () => {
    const source = "# header\nname: &label !Project 'green' # label\ncopy: *label\ntext: |2-\n  alpha\n  beta\nfold: >+\n  alpha\n  beta\n";
    const first = parseYaml(source);
    const rendered = stringifyDocuments(first);
    expect(rendered).toContain("# header");
    expect(rendered).toContain("!Project 'green' # label");
    expect(rendered).toContain("*label");
    expect(yamlValues(rendered)).toEqual([{ name: "green", copy: "green", text: "alpha\nbeta", fold: "alpha beta\n" }]);
  });

  it("round-trips tagged binary, large integers and ordinary special keys", () => {
    const source = "wide: 9007199254740993\nbytes: !!binary dGVh\n__proto__: { safe: true }\n";
    const [value] = yamlValues(source);
    expect(value).toEqual({ wide: 9007199254740993n, bytes: new Uint8Array([116, 101, 97]), ["__proto__"]: { safe: true } });
    expect(Object.hasOwn(value as object, "__proto__")).toBe(true);
    expect(({} as { safe?: boolean }).safe).toBeUndefined();
  });

  it("reports the line and column for scalar and complex duplicate keys", () => {
    expect(() => parseYaml("a: first\na: second\n")).toThrow(/line 2, column 1/i);
    expect(() => parseYaml("? [a, b]\n: 1\n? [a, b]\n: 2\n")).toThrow(/line 3, column 3/i);
    expect(() => parseYaml("a: first\na: second\n", { uniqueKeys: false })).not.toThrow();
  });

  it("retains explicit stream version directives and data across generated boundaries", () => {
    const values = [{ enabled: "on" }, { key: "no" }, null, "text"];
    const text = stringifyYamlStream(values, "1.1");
    expect(text.match(/%YAML 1\.1/g)).toHaveLength(values.length);
    expect(yamlValues(text)).toEqual(values);
  });

  it("rejects undefined and cyclic aliases before allocating expanded data", () => {
    expect(inspectAliases(parseYaml("item: *missing")[0]).issues[0].kind).toBe("unresolved");
    expect(() => yamlValues("item: &self [*self]")).toThrow(/cycle/i);
    expect(() => yamlValues("item: *missing")).toThrow(/preceding anchor/i);
  });

  it("checks an excessive alias count and an expanded graph independently", () => {
    const tooMany = "a: &a 0\nitems: [" + Array(102).fill("*a").join(", ") + "]";
    expect(() => yamlValues(tooMany)).toThrow(/expansion/i);
    const lines = Array.from({ length: 8 }, (_, i) =>
      i === 0
        ? "a0: &a0 [1, 2]"
        : `a${i}: &a${i} [${Array(6)
            .fill(`*a${i - 1}`)
            .join(", ")}]`,
    );
    expect(inspectAliases(parseYaml(lines.join("\n"))[0]).issues.some(({ kind }) => kind === "budget")).toBe(true);
  });

  it("caps source, document count, nesting and collections before composing", () => {
    expect(() => parseYaml("x".repeat(200_001))).toThrow(/200000/);
    expect(() => parseYaml("[]\n---\n".repeat(65))).toThrow(/64 documents/);
    expect(() => parseYaml("[".repeat(1000) + "]".repeat(1000))).toThrow(/64 levels/);
    expect(() => parseYaml("[" + Array(2001).fill("0").join(",") + "]")).toThrow(/2000 entries/);
  });

  it.each(["q: x\n- new", "---\n&anchor !Type", "a: # note", "yes", "'both\"quotes'", "a\rb\t\0", "𝑥😀"])(
    "serializes hostile text as data: %j",
    (text) => {
      expect(yamlValues(stringifyYaml({ [text]: text }))).toEqual([{ [text]: text }]);
    },
  );
});
