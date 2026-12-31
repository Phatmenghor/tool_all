/* YAML editing, query, transformation and security workflow regressions. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { yamlValues } from "../core";
import { YAML_ENGINES } from "..";

const run = (slug: string, text: string, options: Record<string, unknown> = {}) => YAML_ENGINES[slug]({ text, options });
const asYaml = async (slug: string, text: string, options?: Record<string, unknown>) => {
  const result = await run(slug, text, options);
  expect(result).toBeInstanceOf(TextOut);
  return (result as TextOut).text;
};

describe("YAML workflows", () => {
  it("keeps comments on edited nodes and never runs a path expression", async () => {
    const source = "a:\n  items: [{name: tea}, {name: rice}]\n  label: test # keep\n";
    const result = await asYaml("yaml-data-transformer", source, { path: ".a.label", replacement: '"a: b\\n!tag"' });
    expect(result).toContain("# keep");
    expect(yamlValues(result)).toMatchObject([{ a: { label: "a: b\n!tag" } }]);
    expect(() => run("yaml-path-tester", source, { path: "$.a[?(@.name)]" })).toThrow(/supported YAML path/i);
  });

  it("keeps arrays ordered and distinguishes string, null, number and boolean types", async () => {
    const source = "one: 1\nnone: null\nlist: [1, 2]\n";
    expect(await run("yaml-semantic-comparison", source, { other: "list: [1, 2]\nnone: null\none: 1\n" })).toMatchObject({ equal: true });
    expect(await run("yaml-semantic-comparison", source, { other: "list: [2, 1]\nnone: ''\none: '1'\n" })).toMatchObject({
      equal: false,
      changes: expect.arrayContaining([expect.objectContaining({ change: "type" })]),
    });
  });

  it("merges objects in array items by typed identifiers", async () => {
    const result = await asYaml("yaml-merge", "items: [{id: web, port: 8080}]", {
      strategy: "by-key",
      other: "items: [{id: web, host: local}, {id: api, port: 80}]",
    });
    expect(yamlValues(result)).toEqual([
      {
        items: [
          { id: "web", port: 8080, host: "local" },
          { id: "api", port: 80 },
        ],
      },
    ]);
  });

  it.each(["dot", "bracket", "slash"])("round-trips %s flattening with unusual keys and arrays", async (style) => {
    const source = '"a.b/c[#]": [1, {"": null}]\n"#0": {"~2": []}\n__proto__: {safe: true}';
    const flattened = await asYaml("yaml-flattener", source, { style });
    const expanded = await asYaml("yaml-unflattener", flattened, { style });
    expect(yamlValues(expanded)).toEqual(yamlValues(source));
  });

  it("retains the requested duplicate key entry", async () => {
    const input = "config:\n  port: 1\n  port: 2\n";
    expect(yamlValues(await asYaml("yaml-duplicate-key-remover", input, { keep: "first" }))).toEqual([{ config: { port: 1 } }]);
    expect(yamlValues(await asYaml("yaml-duplicate-key-remover", input, { keep: "last" }))).toEqual([{ config: { port: 2 } }]);
  });

  it("inserts template strings as data instead of allowing new keys and tags", async () => {
    const text = "a: # note\n- new\n---\n!!python/object &a quoted";
    const newValue = await asYaml("yaml-template-generator", "label: '{{text}}'", { other: JSON.stringify({ text }) });
    expect(yamlValues(newValue)).toEqual([{ label: text }]);
  });

  it("masks anchored values and removes risky tags without invoking them", async () => {
    const source = "password: &pwd demo-secret\ncopy: *pwd\nitem: !!python/object:None true\n";
    const result = await run("yaml-unsafe-tag-detector", source);
    expect(result).toMatchObject({ documents: [[expect.objectContaining({ ecosystem: "PyYAML" })]] });
    const output = await asYaml("yaml-sanitizer", source);
    expect(output).not.toContain("demo-secret");
    expect(output).not.toContain("python");
    expect(yamlValues(output)).toMatchObject([{ password: "[REDACTED]", copy: "[REDACTED]" }]);
  });

  it("exposes the exact original only when recovery was requested", async () => {
    const source = "# comment\npassword: 'demo-secret'\n";
    const [ordinary, recovery] = await Promise.all([
      run("yaml-sensitive-data-masking", source),
      run("yaml-sensitive-data-masking", source, { recoveryCopy: true }),
    ]);
    expect((ordinary as TextOut).meta).not.toHaveProperty("recovery");
    expect((recovery as TextOut).meta.recovery).toBe(source);
    expect((recovery as TextOut).text).not.toContain("demo-secret");
  });

  it("validates local schemas without consulting external references", async () => {
    expect(await run("yaml-schema-validator", "name: Tea", { schema: '{"properties":{"name":{"type":"integer"}}}' })).toMatchObject({
      valid: false,
    });
    expect(
      await run("yaml-schema-validator", "name: Tea", { schema: '{"properties":{"name":{"type":"string","pattern":"^Tea$"}}}' }),
    ).toMatchObject({ valid: true });
    expect(() => run("yaml-schema-validator", "name: Tea", { schema: '{"$ref":"https://example.invalid/schema"}' })).toThrow(
      /current schema document/i,
    );
  });
});
