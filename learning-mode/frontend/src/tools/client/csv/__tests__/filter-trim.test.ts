import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { TextOut } from "@/tools/client/shared/report";

const CSV = "name,city\nAlice,Phnom Penh\nDan, Kampot \nEve,Kampot City\n";

async function filter(options: Record<string, unknown>) {
  const engines = await loadCategoryEngines("data-csv-tools");
  const r = await engines["filter-csv-rows"]({ text: "", options: { column: "city", ...options }, files: [new File([CSV], "c.csv")] });
  return (r as TextOut).text.trim().split(/\r?\n/).slice(1);
}

describe("filter-csv-rows ignores stray spaces for equals / starts / ends with", () => {
  it("equals matches a padded cell", async () => {
    expect(await filter({ operator: "equals", value: "Kampot" })).toEqual(["Dan, Kampot"]);
  });
  it("does not equal drops the padded cell", async () => {
    expect(await filter({ operator: "notEquals", value: "kampot" })).toEqual(["Alice,Phnom Penh", "Eve,Kampot City"]);
  });
  it("starts with / ends with ignore padding", async () => {
    expect(await filter({ operator: "startsWith", value: "Kamp" })).toHaveLength(2);
    expect(await filter({ operator: "endsWith", value: "Kampot" })).toEqual(["Dan, Kampot"]);
  });
  it("contains still sees the spaces it is asked for", async () => {
    expect(await filter({ operator: "contains", value: " Kampot " })).toEqual(["Dan, Kampot"]);
  });
});
