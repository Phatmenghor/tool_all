import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { CatalogIcon } from "@/components/site/catalog-icon";
import type { ToolDefinitionJson } from "@/features/catalogs";
import { devGroupOf } from "@/lib/dev-tools";
import { fileGroupOf } from "@/lib/file-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { textGroupOf } from "@/lib/text-tools";
import { officeGroupOf } from "@/lib/office-tools";
import { DATA_GROUPS, DATA_TOOL_SLUGS, dataExtraKey, dataGroupOf } from "@/lib/data-tools";
import { toolVisual } from "@/lib/tool-visual";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn() } }));

const SLUGS = Object.values(DATA_GROUPS).flat();
const KHMER = /[ក-៿]/;

const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: { label: "CSV file", accept: [".csv", ".tsv", ".txt"], min: 1, max: 1 },
  options: [{ name: "header", label: "The first row is a header", type: "boolean", default: true }],
  output: "csv",
  ...over,
});

describe("Data & CSV Tools classification", () => {
  it("has exactly 24 unique slugs across five groups", () => {
    expect(SLUGS).toHaveLength(24);
    expect(new Set(SLUGS).size).toBe(24);
    expect(DATA_TOOL_SLUGS.size).toBe(24);
    expect(Object.fromEntries(Object.entries(DATA_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ clean: 7, reshape: 5, analyze: 4, convert: 7, mock: 1 });
  });

  it("never overlaps PDF, Image, Developer, Text, File or Office tools", () => {
    for (const slug of SLUGS) {
      expect(imageGroupOf(slug), slug).toBeNull();
      expect(devGroupOf(slug), slug).toBeNull();
      expect(textGroupOf(slug), slug).toBeNull();
      expect(fileGroupOf(slug), slug).toBeNull();
      expect(officeGroupOf(slug), slug).toBeNull();
    }
    expect(dataGroupOf("merge-pdf")).toBeNull();
    expect(dataGroupOf("merge-csv-files")).toBeNull();
    expect(dataGroupOf("join-csv-files")).toBe("reshape");
    expect(dataExtraKey("csv-to-sql-inserts")).toBe("csvToSqlInserts");
  });
});

describe("Data & CSV Tools icons", () => {
  it("gives every tool an icon and a gradient from its group", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(15);
    expect(toolVisual("clean-csv-data").gradient).not.toBe(toolVisual("csv-profiler-summary").gradient);
  });

  it("keeps PDF and Office tool visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("word-to-txt").Icon).toBeTruthy();
  });

  it("shows the Data & CSV catalog with its own icon", () => {
    const { container } = render(<CatalogIcon name="Database" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-database");
  });
});
