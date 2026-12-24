/* Exercises YAML conversion fixtures, format round-trips and escaping into downstream languages. */
import { File as NodeFile } from "node:buffer";
import { describe, expect, it } from "vitest";
import { parse as parseToml } from "smol-toml";
import { TextOut, FileOut } from "../../shared/report";
import { convertTools } from "../../xml/tools/convert";
import { stringifyYaml, yamlValues } from "../core";
import { conversionTools } from "../tools/convert";
import { advancedConversionSamples, conversionSamples, type ConversionSample } from "../tools/convert-samples";

const engines = {
  ...conversionTools,
  "xml-to-yaml": convertTools["xml-to-yaml"],
  "yaml-to-xml": convertTools["yaml-to-xml"],
};

async function run(slug: string, sample: ConversionSample) {
  const { workbook, source, options } = sample;
  const files: File[] = [];
  if (workbook) {
    const ExcelJS = (await import("exceljs")).default;
    const book = new ExcelJS.Workbook();
    for (const { name, rows } of workbook.sheets) book.addWorksheet(name).addRows(rows);
    files.push(new NodeFile([new Uint8Array(await book.xlsx.writeBuffer())], "orders.xlsx") as unknown as File);
  }
  return (engines as typeof conversionTools)[slug].run({ text: source, options: options ?? {}, files });
}

async function text(slug: string, source: string, options: Record<string, unknown> = {}): Promise<TextOut> {
  const result = await run(slug, { source, options });
  expect(result).toBeInstanceOf(TextOut);
  return result as TextOut;
}

describe("documented conversions", () => {
  it.each(Object.keys(conversionSamples))("runs both %s samples", async (slug) => {
    for (const sample of [conversionSamples[slug], advancedConversionSamples[slug]]) {
      const result = await run(slug, sample);
      if (result instanceof FileOut) {
        expect(result.blob.size).toBeGreaterThan(0);
        expect(result.filename).toMatch(/\.xlsx$/);
      } else {
        expect(result).toBeInstanceOf(TextOut);
        const { text } = result as TextOut;
        expect(text.trim()).not.toBe("");
        if (slug.endsWith("-to-yaml")) expect(yamlValues(text)).toHaveLength(1);
      }
    }
  });
});

describe("conversion boundaries", () => {
  const punctuation = "`\n: key\n# comment\n- list\n&anchor\n*alias\n!tag\n' \" <script> & $HOME \\u0041";
  it("round-trips hostile JSON data and exact large integers through YAML", async () => {
    const input = `{"value":${JSON.stringify(punctuation)},"yes":"yes","id":90071992547409932542}`;
    const yaml = await text("json-to-yaml", input);
    expect(yamlValues(yaml.text)[0]).toEqual({ value: punctuation, yes: "yes", id: 90071992547409932542n });
    const json = await text("yaml-to-json", yaml.text);
    expect(json.text).toContain("90071992547409932542");
    expect(JSON.parse(json.text).value).toBe(punctuation);
    expect(json.meta.notes).toHaveLength(1);
  });

  it("reports comments, tags, aliases and document packaging separately", async () => {
    const result = await text("yaml-to-json", "# note\na: &base !custom word\nb: *base\n---\na: yes\n");
    expect(JSON.parse(result.text)).toEqual([{ a: "word", b: "word" }, { a: true }]);
    expect(result.meta.notes).toHaveLength(4);
  });

  it("carries non-string YAML keys as JSON entry pairs", async () => {
    const result = await text("yaml-to-json", "1: one\ntrue: yes\n");
    expect(JSON.parse(result.text)).toEqual([
      [1, "one"],
      [true, true],
    ]);
    expect(result.meta.notes).toHaveLength(2);
  });

  it("refuses document streams for TOML and captures TOML integers without rounding", async () => {
    await expect(run("yaml-to-toml", { source: "a: 1\n---\na: 2\n" })).rejects.toThrow();
    const yaml = await text("toml-to-yaml", 'id = 9007199254740993\ndescription = "Tea Shop"\n');
    expect(yamlValues(yaml.text)[0]).toEqual({ id: 9007199254740993n, description: "Tea Shop" });
    const toml = await text("yaml-to-toml", yaml.text);
    expect(parseToml(toml.text, { integersAsBigInt: "asNeeded" })).toEqual({ id: 9007199254740993n, description: "Tea Shop" });
  });

  it.each(["properties", "env", "ini"])("round-trips escaped %s values", async (format) => {
    const original = { TEST_VALUE: punctuation, DESCRIPTION: "  Tea Shop\\\r\n" };
    const output = await text(`yaml-to-${format}`, stringifyYaml(original));
    const yaml = await text(`${format}-to-yaml`, output.text);
    expect(yamlValues(yaml.text)[0]).toEqual(original);
  });

  it("protects spreadsheet-like cells and preserves CSV quoting", async () => {
    const yaml = stringifyYaml([{ label: "\t=2+3", note: 'Tea, "fresh"\nand cold' }]);
    const csv = await text("yaml-to-csv", yaml);
    const roundTrip = await text("csv-to-yaml", csv.text);
    const records = yamlValues(roundTrip.text)[0];
    expect(records).toEqual([{ label: "'\t=2+3", note: 'Tea, "fresh"\nand cold' }]);
    expect(csv.meta.notes).toHaveLength(2);
  });

  it("quotes PostgreSQL names and literals and keeps Markdown HTML inert", async () => {
    const input = stringifyYaml([{ name: "tea');\nDROP TABLE example; --", markup: "<script>x()</script>" }]);
    expect((await text("yaml-to-sql", input, { table: 'a"b' })).text).toContain(`INSERT INTO "a""b" ("name", "markup") VALUES`);
    expect((await text("yaml-to-sql", input)).text).toContain("E'tea'');\nDROP TABLE example; --'");
    const markdown = await text("yaml-to-markdown", input);
    expect(markdown.text).toContain("&lt;script&gt;");
    expect(markdown.text).not.toContain("<script>");
  });

  it("keeps hostile XML events and Go field keys inert", async () => {
    const xml = "<a><![CDATA[\n- fake: *x\n# note\n]]></a>";
    const yaml = (await text("xml-to-yaml", xml)).text;
    expect((await text("yaml-to-xml", yaml)).text).toBe(xml);
    const go = await text("yaml-to-go", stringifyYaml({ [punctuation]: "tea" }));
    expect(go.text).toContain(' "json:\\"');
    expect(go.text).not.toContain("\n# comment");
    await expect(run("yaml-to-go", { source: "name: tea", options: { rootName: "x\npackage other" } })).rejects.toThrow();
  });

  it("round-trips tabular YAML through Excel XLSX and rejects out-of-range TOML integers or nulls", async () => {
    const source = "- sku: A01\n  qty: 4\n  active: true\n- sku: B02\n  qty: 9\n  active: false\n";
    const xlsx = await run("yaml-to-excel", { source });
    expect(xlsx).toBeInstanceOf(FileOut);
    const buffer = new Uint8Array(await (xlsx as FileOut).blob.arrayBuffer());
    const file = new NodeFile([buffer], "records.xlsx") as unknown as File;
    const imported = (await conversionTools["excel-to-yaml"].run({
      text: "",
      options: { sheet: 1, header: true },
      files: [file],
    })) as TextOut;
    expect(yamlValues(imported.text)[0]).toEqual([
      { sku: "A01", qty: 4, active: true },
      { sku: "B02", qty: 9, active: false },
    ]);
    await expect(run("yaml-to-toml", { source: "empty: null\n" })).rejects.toThrow(/null/i);
    await expect(run("yaml-to-toml", { source: "huge: 99999999999999999999999\n" })).rejects.toThrow(/64-bit/i);
  });

  it("round-trips XML namespaces and comments through YAML events", async () => {
    const xml = '<ns:order xmlns:ns="https://example.test/ns"><!--keep--><ns:item id="1">Tea</ns:item></ns:order>';
    const yaml = (await text("xml-to-yaml", xml)).text;
    expect((await text("yaml-to-xml", yaml)).text).toBe(xml);
  });
});
