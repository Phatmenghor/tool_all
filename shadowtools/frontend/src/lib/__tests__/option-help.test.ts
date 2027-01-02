import { describe, expect, it } from "vitest";
import { fallbackPlaceholder, helpTopic } from "@/lib/option-help";
import { MESSAGES } from "@/i18n";
import { loadCategoryEngines } from "@/tools/client";
import { parsePaletteText } from "@/tools/client/color/core/kit";
import { parseStops } from "@/tools/client/color/core/gradient";
import { dateLines, parseDate, parseDt, parseTime as parseDayTime } from "@/tools/client/datetime/common";
import { parseTime as parseClock } from "@/tools/client/video/common";

const examples = (slug: string, name: string) => helpTopic(slug, name)!.rows.map((r) => r[0]);

const DOC = JSON.stringify({ name: "Sok", email: "sok@example.com", note: "x" });

/** [category, tool, option, input, other options] */
const ENGINE_CASES: [string, string, string, string, Record<string, unknown>?][] = [
  ["developer-tools", "regex-tester", "pattern", "ann@site.com 555-1234 color", {}],
  ["developer-tools", "regex-tester", "replacement", "ann@site.com", { pattern: "(?P<user>\\w+)@(\\w+)" }],
  ["developer-tools", "cron-expression-parser", "input", "", {}],
  ["developer-tools", "unix-timestamp-converter", "input", "", {}],
  ["calculator-tools", "scientific-calculator", "expression", "", {}],
  ["json-tools", "json-array-aggregator", "operations", '[{"price":2}]', { field: "price" }],
  ["json-tools", "json-key-renamer", "map", DOC, {}],
  ["json-tools", "json-data-generator", "fields", "", {}],
  ["json-tools", "json-patch-apply", "patch", DOC, {}],
  ["json-tools", "json-merge-patch", "patch", DOC, {}],
  ["json-tools", "json-to-curl", "headers", DOC, {}],
  ["json-tools", "json-search-replace", "find", DOC, { regex: true }],
  ["text-tools", "find-and-replace-text", "find", "Phnom Penh 12", { mode: "regex" }],
];

describe("written option help", () => {
  it.each(ENGINE_CASES)("%s %s accepts every %s example", async (category, slug, name, text, options) => {
    const engines = await loadCategoryEngines(category as "json-tools");
    for (const example of examples(slug, name)) {
      const merged = { input: text, ...options, [name]: example };
      const res = await engines[slug]({ text: String(merged.input), options: merged, files: [] });
      expect(res, example).toBeTruthy();
    }
  });

  it("gives examples the date, time and colour readers accept", () => {
    for (const v of examples("age-calculator", "birthDate")) expect(() => parseDate(v), v).not.toThrow();
    for (const v of examples("timezone-converter", "dateTime")) expect(() => parseDt(v), v).not.toThrow();
    for (const v of examples("world-clock-meeting-planner", "workStart")) expect(() => parseDayTime(v), v).not.toThrow();
    for (const v of examples("working-days-calculator", "holidays")) expect(dateLines(v)).toHaveLength(2);
    for (const v of examples("video-trimmer-cutter", "start")) expect(parseClock(v, "Start", 0), v).toBeGreaterThan(0);
    for (const v of examples("css-gradient-generator", "stops")) expect(parseStops(v).length, v).toBeGreaterThan(1);
    for (const v of examples("color-contrast-matrix-checker", "colors")) expect(parsePaletteText(v)).toHaveLength(3);
    for (const v of examples("color-picker-inspector", "color")) expect(parsePaletteText(v), v).toHaveLength(1);
  });

  it("has English and Khmer text for every line", () => {
    for (const [slug, name] of [...ENGINE_CASES.map((c) => [c[1], c[2]]), ["filter-csv-rows", "value"]]) {
      const help = helpTopic(slug, name)!;
      for (const locale of ["en", "kh"] as const) {
        const m = MESSAGES[locale].optionAssist as unknown as { explain: Record<string, string>; row: Record<string, string> };
        expect(m.explain[help.explain], help.explain).toBeTruthy();
        for (const [, key] of help.rows) expect(m.row[key], key).toBeTruthy();
      }
    }
  });

  it("writes a placeholder only when the field's own says nothing", () => {
    const eg = (v: string) => `e.g. ${v}`;
    expect(fallbackPlaceholder({ label: "Table", placeholder: "my_table" }, eg)).toBe("my_table");
    expect(fallbackPlaceholder({ label: "Table", placeholder: "Enter table", defaultValue: "items" }, eg)).toBe("e.g. items");
    expect(fallbackPlaceholder({ label: "List", example: "a\nb" }, eg)).toBe("e.g. a");
    expect(fallbackPlaceholder({ label: "Password", defaultValue: "x", secret: true }, eg)).toBeUndefined();
    expect(fallbackPlaceholder({ label: "Note" }, eg)).toBeUndefined();
    expect(fallbackPlaceholder({ label: "Long", example: "x".repeat(90) }, eg)).toHaveLength(45);
  });
});
