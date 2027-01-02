import { describe, expect, it } from "vitest";
import { fallbackSample, insertSuggestion, suggestCsv, suggestJson, type AssistKind } from "@/lib/option-assist";
import en from "@/i18n/messages/en.json";
import kh from "@/i18n/messages/kh.json";
import { loadCategoryEngines } from "@/tools/client";

const DOC = JSON.stringify({
  name: 'Sok "S"',
  title: "Owner",
  active: true,
  balance: 1250.75,
  "first name": "Dara",
  true: 1,
  address: { city: "Phnom Penh", ខេត្ត: "Kandal" },
  skills: ["Java", "SQL"],
  accounts: [
    { currency: "USD", amount: 500, tags: [{ id: 1 }], "odd key": 2 },
    { currency: "KHR", amount: 2000000 },
  ],
});
const LIST = JSON.stringify([
  { id: 1, name: "Sok", active: true, price: 12.5, "unit.cost": 2, address: { city: "Phnom Penh" } },
  { id: 2, name: "Dara", active: false, price: 7, "unit.cost": 3, address: { city: "Siem Reap" } },
]);

async function run(slug: string, input: string, options: Record<string, unknown>) {
  const engines = await loadCategoryEngines("json-tools");
  const res = await engines[slug]({ text: input, options: { input, ...options }, files: [] });
  return (res as { text: string }).text;
}

const CASES: [string, string, AssistKind, string, Record<string, unknown>?][] = [
  ["json-expression-evaluator", "expression", "expression", DOC],
  ["json-expression-evaluator", "expression", "expression", LIST],
  ["json-array-filter", "condition", "condition", LIST],
  ["jsonpath-tester", "query", "jsonpath", DOC],
  ["jsonpath-tester", "query", "jsonpath", LIST],
  ["jmespath-tester", "query", "jmespath", DOC],
  ["jmespath-tester", "query", "jmespath", LIST],
  ["json-pointer-tester", "pointer", "pointer", DOC],
  ["json-sort-array", "by", "itemPath", LIST],
  ["json-remove-duplicates", "by", "itemPath", LIST],
  ["json-array-group-by", "key", "itemPath", LIST],
  ["json-array-aggregator", "field", "numberPath", LIST],
  ["json-array-to-object", "key", "itemName", LIST],
  ["json-value-extractor", "key", "anyName", DOC],
  ["json-filter", "keys", "nameList", DOC],
  ["json-mask-sensitive-data", "fields", "leafNameList", DOC],
  ["json-redactor", "fields", "nameOrPathList", DOC],
  ["json-anonymizer", "fields", "nameOrPathList", DOC],
  ["json-table-viewer", "sortBy", "column", LIST],
  ["json-to-sql-update", "keys", "columnList", LIST],
  ["json-to-sql", "primaryKey", "primaryKey", LIST],
  ["json-to-sql-create-table", "primaryKey", "primaryKey", LIST],
  ["json-to-jpa-entity", "primaryKey", "primaryKey", LIST],
  ["json-to-prisma-schema", "primaryKey", "primaryKey", LIST],
];

describe("option suggestions", () => {
  it.each(CASES)("%s accepts every offered %s (%s)", async (slug, option, kind, input) => {
    const found = suggestJson(kind, input)!;
    expect(found.fields.length).toBeGreaterThan(0);
    for (const value of [...found.fields, ...found.rows.map((r) => r.code)]) {
      const text = await run(slug, input, { [option]: value });
      expect(text.length, value).toBeGreaterThan(0);
      // a suggestion must really find something
      if (slug === "json-expression-evaluator" || kind === "jsonpath" || kind === "jmespath") {
        expect(text.trim(), value).not.toBe("null");
      }
    }
  });

  it.each(CASES)("%s runs every %s line on the built-in sample, and each is described", async (slug, option, kind) => {
    const sample = fallbackSample(kind);
    const { rows } = suggestJson(kind, sample)!;
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect((await run(slug, sample, { [option]: r.code })).length, r.code).toBeGreaterThan(0);
      for (const m of [en, kh]) expect((m.optionAssist.row as Record<string, string>)[r.desc], r.desc).toBeTruthy();
    }
  });

  it("builds working expressions from the real fields", async () => {
    const { rows, fields } = suggestJson("expression", DOC)!;
    const examples = rows.map((r) => r.code);
    expect(examples).toContain("sum(accounts.amount) > 250");
    expect((await run("json-expression-evaluator", DOC, { expression: "sum(accounts.amount) > 250" })).trim()).toBe("true");
    expect(fields).toContain('$["first name"]');
    expect(fields).not.toContain("accounts.tags.id");
  });

  it("gives nothing for input that is not JSON", () => {
    expect(suggestJson("expression", "{oops")).toBeNull();
    expect(suggestJson("itemPath", '{"a":1}')!.fields).toEqual([]);
  });

  it("uses column numbers when a CSV name cannot be typed", () => {
    expect(suggestCsv(["name", "a,b", "name"], true).fields).toEqual(["name", "2", "3"]);
    expect(suggestCsv(["Sok", "12"], false).fields).toEqual(["1", "2"]);
  });

  it("appends to lists and keeps expressions valid", () => {
    const known = { fields: ["a", "b"], rows: [{ code: "len(a)", desc: "count", group: "calculate" as const }] };
    expect(insertSuggestion("nameList", "a", "b", known)).toBe("a, b");
    expect(insertSuggestion("nameList", "a, b", "b", known)).toBe("a, b");
    expect(insertSuggestion("expression", "len(a)", "b", known)).toBe("b");
    expect(insertSuggestion("expression", "x > ", "b", known)).toBe("x > b");
    expect(insertSuggestion("expression", "x > 1", "b", known)).toBe("x > 1 && b");
    expect(insertSuggestion("jsonpath", "$.x", "$.a", known)).toBe("$.a");
  });
});
