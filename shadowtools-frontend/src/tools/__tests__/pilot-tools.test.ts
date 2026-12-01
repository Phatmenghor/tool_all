import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import jsonFormatter from "@/tools/engines/json-formatter";
import caseConverter from "@/tools/engines/case-converter";
import percentageCalculator from "@/tools/engines/percentage-calculator";
import { CLIENT_ENGINE_CODES, loadClientTool } from "@/tools/registry";

describe("Phase 0 client tool runtime & pilot tools", () => {
  it("manifest matches CLIENT_ENGINE_CODES", () => {
    const manifestPath = path.resolve(__dirname, "../client-manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as string[];
    expect([...manifest].sort()).toEqual([...CLIENT_ENGINE_CODES].sort());
  });

  it("loads every registered engine dynamically", async () => {
    for (const code of CLIENT_ENGINE_CODES) {
      const mod = await loadClientTool(code);
      expect(mod?.engineCode).toBe(code);
    }
    expect(await loadClientTool("non-existent-engine")).toBeNull();
  });

  it("json-formatter formats, sorts keys, minifies, and rejects invalid JSON", async () => {
    const formatted = await jsonFormatter.run({
      text: '{"b":1,"a":{"y":2,"x":3}}',
      options: { indent: "2", sortKeys: true },
    });
    expect(formatted.text).toBe('{\n  "a": {\n    "x": 3,\n    "y": 2\n  },\n  "b": 1\n}');
    expect(formatted.stats).toContainEqual({ label: "Status", value: "Valid JSON" });

    const minified = await jsonFormatter.run({
      text: '{\n  "a": 1,\n  "b": 2\n}',
      options: { indent: "minify", sortKeys: false },
    });
    expect(minified.text).toBe('{"a":1,"b":2}');

    expect(() => jsonFormatter.run({ text: "{bad json", options: {} })).toThrow(/Invalid JSON/);
  });

  it("case-converter converts between all major case styles", async () => {
    expect((await caseConverter.run({ text: "hello world", options: { caseType: "upper" } })).text).toBe("HELLO WORLD");
    expect((await caseConverter.run({ text: "HELLO WORLD", options: { caseType: "lower" } })).text).toBe("hello world");
    expect((await caseConverter.run({ text: "hello world", options: { caseType: "title" } })).text).toBe("Hello World");
    expect((await caseConverter.run({ text: "getUserAccountBalance", options: { caseType: "snake" } })).text).toBe("get_user_account_balance");
    expect((await caseConverter.run({ text: "get_user_account", options: { caseType: "camel" } })).text).toBe("getUserAccount");
    expect((await caseConverter.run({ text: "hello world", options: { caseType: "kebab" } })).text).toBe("hello-world");
  });

  it("percentage-calculator computes all 5 modes and guards divide-by-zero", async () => {
    const pOf = await percentageCalculator.run({ text: "", options: { mode: "percent_of", valueA: 20, valueB: 150, decimals: 2 } });
    expect(pOf.text).toContain("30");

    const whatP = await percentageCalculator.run({ text: "", options: { mode: "what_percent", valueA: 25, valueB: 200, decimals: 2 } });
    expect(whatP.text).toContain("12.5%");

    const change = await percentageCalculator.run({ text: "", options: { mode: "percent_change", valueA: 80, valueB: 100, decimals: 2 } });
    expect(change.text).toContain("25% increase");

    const inc = await percentageCalculator.run({ text: "", options: { mode: "increase_by", valueA: 200, valueB: 15, decimals: 2 } });
    expect(inc.text).toContain("230");

    const dec = await percentageCalculator.run({ text: "", options: { mode: "decrease_by", valueA: 200, valueB: 10, decimals: 2 } });
    expect(dec.text).toContain("180");

    expect(() => percentageCalculator.run({ text: "", options: { mode: "what_percent", valueA: 10, valueB: 0 } })).toThrow(/cannot be 0/i);
  });
});
