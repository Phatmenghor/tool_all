import { describe, expect, it } from "vitest";
import type { OptionField } from "@/features/categories";
import { optionSummary } from "./options";

describe("optionSummary", () => {
  it("does not list a number whose 0 only means automatic", () => {
    const fields = [
      { name: "year", label: "Year", type: "number", default: 0, help: "Year of syslog lines (0 = the current year)." },
      { name: "zone", label: "Zone", type: "text", default: "UTC" },
    ] as unknown as OptionField[];
    expect(optionSummary(fields, { year: 0, zone: "UTC" }, "en")).toEqual(["Zone: UTC"]);
    expect(optionSummary(fields, { year: 2026, zone: "UTC" }, "en")).toEqual(["Year: 2026"]);
  });
});
