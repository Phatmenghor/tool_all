/* Golden fixtures, YAML 1.1/1.2 edge cases, AST preservation and hostile boundary caps. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { inspectAliases, parseYaml, stringifyDocuments, stringifyYaml, YAML_LIMITS, yamlValues } from "../core";
import { YAML_ENGINES } from "..";

const run = (slug: string, text: string, options: Record<string, unknown> = {}) => YAML_ENGINES[slug]({ text, options });

describe("YAML parser golden fixtures and coordinates", () => {
  it("distinguishes YAML 1.1 and 1.2 scalars across booleans, octals, sexagesimals and merge keys", () => {
    const sample = "a: yes\nb: no\nc: on\nd: off\ne: 012\nf: 0o12\ng: 1:20\nbase: &b {k: 1}\next: {<<: *b, m: 2}\n";
    expect(yamlValues(sample, { version: "1.2" })[0]).toEqual({
      a: "yes",
      b: "no",
      c: "on",
      d: "off",
      e: 12,
      f: 10,
      g: "1:20",
      base: { k: 1 },
      ext: { "<<": { k: 1 }, m: 2 },
    });
    expect(yamlValues(sample, { version: "1.1" })[0]).toEqual({
      a: true,
      b: false,
      c: true,
      d: false,
      e: 10,
      f: "0o12",
      g: 80,
      base: { k: 1 },
      ext: { k: 1, m: 2 },
    });
  });

  it("preserves multiline block scalar chomping and indentation indicators", () => {
    const source = [
      "clip: |",
      "  line 1",
      "  line 2",
      "strip: |-",
      "  line 1",
      "keep: |+",
      "  line 1",
      "",
      "indented: |2-",
      "    two leading spaces",
      "folded: >-",
      "  alpha",
      "  beta",
      "",
    ].join("\n");
    expect(yamlValues(source)[0]).toEqual({
      clip: "line 1\nline 2\n",
      strip: "line 1",
      keep: "line 1\n\n",
      indented: "  two leading spaces",
      folded: "alpha beta",
    });
  });

  it("reports exact line and column coordinates for syntax and duplicate-key errors", () => {
    expect(() => parseYaml("ok: true\nbad: [1, 2\n")).toThrow(/line 3, column 1/i);
    expect(() => parseYaml("a: 1\n  b: 2\n")).toThrow(/line 1, column 4/i);
    expect(() => parseYaml("ok: 1\n\tbad: 2\n")).toThrow(/line 2, column 1/i);
    expect(() => parseYaml("first: 1\nsecond: 2\nfirst: 3\n")).toThrow(/line 3, column 1/i);
    expect(() => parseYaml("nested:\n  k: 1\n  k: 2\n")).toThrow(/line 3, column 3/i);
  });

  it("round-trips multi-document streams, comments, custom tags and flow collections", () => {
    const source = "# doc one\n---\nitem: &x !CustomTag {a: 1, b: [2, 3]} # inline\ncopy: *x\n---\n# doc two\nplain: ok\n";
    const docs = parseYaml(source);
    expect(docs).toHaveLength(2);
    const serialized = stringifyDocuments(docs);
    expect(serialized).toContain("# doc one");
    expect(serialized).toContain("# inline");
    expect(serialized).toContain("!CustomTag");
    expect(serialized).toContain("*x");
    expect(yamlValues(serialized)).toEqual([{ item: { a: 1, b: [2, 3] }, copy: { a: 1, b: [2, 3] } }, { plain: "ok" }]);
  });

  it("removes comments without damaging hash characters inside scalars or block strings", async () => {
    const source = "# header\nlabel: 'item #1' # trailing\nblock: |-\n  # keep inside literal\n# footer\n";
    const out = (await run("yaml-comment-remover", source)) as TextOut;
    expect(out.text).not.toContain("# header");
    expect(out.text).not.toContain("# trailing");
    expect(out.text).not.toContain("# footer");
    expect(yamlValues(out.text)[0]).toEqual({ label: "item #1", block: "# keep inside literal" });
  });

  it("prevents prototype pollution across __proto__, constructor and prototype keys", () => {
    const source = "__proto__:\n  polluted: true\nconstructor:\n  prototype:\n    injected: yes\n";
    const [parsed] = yamlValues(source) as [Record<string, unknown>];
    expect(Object.hasOwn(parsed, "__proto__")).toBe(true);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    expect(({} as { injected?: string }).injected).toBeUndefined();
  });

  it("handles non-string mapping keys and sets without crashing", () => {
    const source = "1: one\ntrue: truthy\nitems: !!set {a: null, b: null}\n";
    const [value] = yamlValues(source);
    expect(value).toBeInstanceOf(Map);
    const map = value as Map<unknown, unknown>;
    expect(map.get(1)).toBe("one");
    expect(map.get(true)).toBe("truthy");
    expect(map.get("items")).toBeInstanceOf(Set);
  });

  it("enforces all preflight and alias-expansion budgets against hostile inputs", () => {
    expect(() => parseYaml("a".repeat(YAML_LIMITS.characters + 1))).toThrow(/200000/);
    expect(() => parseYaml("---\n1\n".repeat(YAML_LIMITS.documents + 1))).toThrow(/64 documents/);
    expect(() => parseYaml("[".repeat(YAML_LIMITS.depth + 5) + "]".repeat(YAML_LIMITS.depth + 5))).toThrow(/64 levels/);
    expect(() =>
      parseYaml(
        "[" +
          Array(YAML_LIMITS.collection + 1)
            .fill("1")
            .join(",") +
          "]",
      ),
    ).toThrow(/2000 entries/);
    // Billion-laughs exponential expansion
    const bomb = [
      "a0: &a0 [x, x, x, x]",
      ...Array.from({ length: 8 }, (_, i) => `a${i + 1}: &a${i + 1} [*a${i}, *a${i}, *a${i}, *a${i}]`),
    ].join("\n");
    const analysis = inspectAliases(parseYaml(bomb)[0]);
    expect(analysis.issues.some((issue) => issue.kind === "budget")).toBe(true);
    expect(() => yamlValues(bomb)).toThrow(/expansion/i);
    // Cyclic anchor
    expect(() => yamlValues("a: &a\n  self: *a\n")).toThrow(/cycle/i);
    // Unresolved alias
    expect(() => yamlValues("ref: *nope\n")).toThrow(/preceding anchor/i);
  });

  it("serializes arbitrary special strings safely through escape and unescape round-trips", async () => {
    for (const text of ["plain", "key: # comment\n---\n- item", "&anchor *alias !tag", "quote\"and'single", "line\t\r\nខ្មែរ"]) {
      const escaped = (await run("yaml-escape", text)) as TextOut;
      const unescaped = (await run("yaml-unescape", escaped.text)) as TextOut;
      expect(unescaped.text).toBe(text);
      expect(yamlValues(stringifyYaml({ value: text }))).toEqual([{ value: text }]);
    }
  });

  it("renames anchors and rejects colliding or invalid anchor names", async () => {
    const source = "a: &base {k: 1}\nb: *base\n";
    const out = (await run("yaml-anchor-and-alias-editor", source, { anchor: "base", replacement: "shared" })) as TextOut;
    expect(out.text).toContain("&shared");
    expect(out.text).toContain("*shared");
    expect(() => run("yaml-anchor-and-alias-editor", source, { anchor: "missing", replacement: "shared" })).toThrow(/no anchor/i);
    expect(() => run("yaml-anchor-and-alias-editor", source, { anchor: "base", replacement: "bad name" })).toThrow(/anchor name/i);
  });
});
