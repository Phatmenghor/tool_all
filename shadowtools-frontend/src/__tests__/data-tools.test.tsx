import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { ResultPanel } from "@/components/tools/result-panel";
import { CategoryIcon } from "@/components/site/category-icon";
import type { JobResponse, ToolDefinitionJson } from "@/types/catalog";
import { buildToolGuide } from "@/lib/tool-guide";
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

  it("shows the Data & CSV category with its own icon", () => {
    const { container } = render(<CategoryIcon name="Database" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-database");
  });
});

describe("Data & CSV Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free guide with a tool-specific note for all 24 tools (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: def(), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a]), g.privacy];
        expect(g.steps.length, slug).toBe(4);
        expect(g.limits.length, slug).toBe(5);
        expect(g.faqs.length, slug).toBe(5);
        expect(g.about, slug).toContain(`Tool ${slug}`);
        expect(g.inputFormats, slug).toEqual([".CSV", ".TSV", ".TXT"]);
        expect(g.outputFormats, slug).toEqual([".CSV"]);
        for (const s of all) {
          expect(s, slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, slug).not.toContain("{{");
          expect(s.trim().length, slug).toBeGreaterThan(5);
        }
        if (locale === "kh") for (const s of [g.steps[1], g.about, g.limits[0], g.faqs[0].q, g.faqs[0].a, g.privacy]) expect(s, slug).toMatch(KHMER);
      }
    });
  }

  it("handles the mock data tool that takes no upload", () => {
    const g = buildToolGuide({ tool: { name: "Generate Mock CSV Data", slug: "generate-mock-csv-data", strategy: "SERVER_PYTHON" }, definition: def({ files: null as unknown as undefined }), locale: "en" });
    expect(g.steps.length).toBe(4);
    expect(g.steps[0]).not.toMatch(/Add your/i);
  });

  it("tells people to read a report for profilers and to download for files", () => {
    const rep = buildToolGuide({ tool: { name: "CSV Profiler", slug: "csv-profiler-summary", strategy: "SERVER_PYTHON" }, definition: def({ output: "json" }), locale: "en" });
    expect(rep.steps[3]).toMatch(/report/i);
    const file = buildToolGuide({ tool: { name: "Join CSV Files", slug: "join-csv-files", strategy: "SERVER_PYTHON" }, definition: def({ files: { label: "Two CSV files", accept: [".csv"], min: 2, max: 2 } }), locale: "en" });
    expect(file.steps[0]).toMatch(/2/);
    expect(file.steps[3]).toMatch(/Download/);
    expect(file.limits.join(" ")).toMatch(/2 files/);
  });
});

describe("Data & CSV Tools result panel", () => {
  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j", tool: "x", status: "SUCCEEDED", ...over }) as JobResponse;

  it("offers data files for download and names the new result details", () => {
    const meta = { rowsKept: 8, cellsFilled: 3, groups: 4, pivotColumns: 6, statements: 2, dialect: "postgres", issues: 1, joinType: "left" };
    for (const filename of ["out.csv", "out.sql", "out.ndjson", "out.md", "out.zip"]) {
      const { container, getByText, unmount } = render(<ResultPanel result={job({ filename, downloadUrl: "/d/1", metaJson: JSON.stringify(meta) })} isJson={false} isText={false} />);
      expect(container.querySelector("a[download]"), filename).toBeTruthy();
      expect(getByText("Rows kept:")).toBeTruthy();
      expect(getByText("Cells filled:")).toBeTruthy();
      expect(getByText("SQL statements:")).toBeTruthy();
      expect(getByText("Join type:")).toBeTruthy();
      unmount();
    }
  });

  it("never renders an HTML table result inside the page", () => {
    const { container } = render(<ResultPanel result={job({ filename: "table.html", downloadUrl: "/d/2" })} isJson={false} isText={false} />);
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("a[download]")).toBeTruthy();
  });
});

describe("backend data catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/data-csv-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };

  run("matches the frontend's 24 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect([...catalog.map((c) => c.slug)].sort()).toEqual([...SLUGS].sort());
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_data");
      expect(c.status).toBe("READY");
      expect(c.strategy).toBe("SERVER_PYTHON");
      expect(c.khName).toMatch(KHMER);
      expect(c.khShortDesc).toMatch(KHMER);
      expect(c.limitations.length).toBeGreaterThan(20);
      if (c.slug === "generate-mock-csv-data") expect(c.definition.files).toBeFalsy();
      else expect(c.definition.files!.accept.length, c.slug).toBeGreaterThan(0);
      expect(c.definition.output, c.slug).toBeTruthy();
      for (const f of c.definition.options) {
        expect(f.label.length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
        if (f.type === "select") expect((f.options ?? []).length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
      }
      for (const locale of ["en", "kh"] as const) {
        const g = buildToolGuide({ tool: { name: c.name, slug: c.slug, strategy: "SERVER_PYTHON" }, definition: c.definition, locale });
        expect(g.steps.length, c.slug).toBeGreaterThanOrEqual(3);
        for (const s of [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a])]) {
          expect(s, c.slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, c.slug).not.toContain("{{");
        }
      }
    }
  });
});
