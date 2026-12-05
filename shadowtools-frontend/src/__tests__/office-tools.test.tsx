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
import { OFFICE_GROUPS, OFFICE_TOOL_SLUGS, officeExtraKey, officeGroupOf } from "@/lib/office-tools";
import { toolVisual } from "@/lib/tool-visual";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn() } }));

const SLUGS = Object.values(OFFICE_GROUPS).flat();
const KHMER = /[ក-៿]/;

const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: { label: "Word document", accept: [".docx"], min: 1, max: 1 },
  options: [{ name: "fullPage", label: "Make a complete web page", type: "boolean", default: true }],
  output: "docx",
  ...over,
});

describe("Document & Office Tools classification", () => {
  it("has exactly 34 unique slugs across six groups", () => {
    expect(SLUGS).toHaveLength(34);
    expect(new Set(SLUGS).size).toBe(34);
    expect(OFFICE_TOOL_SLUGS.size).toBe(34);
    expect(Object.fromEntries(Object.entries(OFFICE_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ word: 8, convert: 9, excel: 8, ppt: 5, text: 3, privacy: 1 });
  });

  it("never overlaps PDF, Image, Developer, Text or File tools", () => {
    for (const slug of SLUGS) {
      expect(imageGroupOf(slug), slug).toBeNull();
      expect(devGroupOf(slug), slug).toBeNull();
      expect(textGroupOf(slug), slug).toBeNull();
      expect(fileGroupOf(slug), slug).toBeNull();
    }
    expect(officeGroupOf("merge-pdf")).toBeNull();
    expect(officeGroupOf("excel-to-csv")).toBeNull();
    expect(officeGroupOf("word-inspector")).toBe("text");
    expect(officeExtraKey("extract-images-from-word")).toBe("extractImagesFromWord");
  });
});

describe("Document & Office Tools icons", () => {
  it("gives every tool an icon and a gradient from its group", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(15);
    expect(toolVisual("word-to-txt").gradient).not.toBe(toolVisual("merge-excel-workbooks").gradient);
  });

  it("keeps PDF and File tool visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("create-zip-archive").Icon).toBeTruthy();
  });

  it("shows the Document & Office category with its own icon", () => {
    const { container } = render(<CategoryIcon name="Briefcase" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-briefcase");
  });
});

describe("Document & Office Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free guide with a tool-specific note for all 34 tools (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: def(), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a]), g.privacy];
        expect(g.steps.length, slug).toBe(4);
        expect(g.limits.length, slug).toBe(5);
        expect(g.faqs.length, slug).toBe(5);
        expect(g.about, slug).toContain(`Tool ${slug}`);
        expect(g.inputFormats, slug).toEqual([".DOCX"]);
        expect(g.outputFormats, slug).toEqual([".DOCX"]);
        for (const s of all) {
          expect(s, slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, slug).not.toContain("{{");
          expect(s.trim().length, slug).toBeGreaterThan(5);
        }
        if (locale === "kh") for (const s of [g.steps[1], g.about, g.limits[0], g.faqs[0].q, g.faqs[0].a, g.privacy]) expect(s, slug).toMatch(KHMER);
      }
    });
  }

  it("tells people to read a report for inspectors and to download for files", () => {
    const rep = buildToolGuide({ tool: { name: "Word Inspector", slug: "word-inspector", strategy: "SERVER_PYTHON" }, definition: def({ output: "json" }), locale: "en" });
    expect(rep.steps[3]).toMatch(/report/i);
    const file = buildToolGuide({ tool: { name: "Merge Word Documents", slug: "merge-word-documents", strategy: "SERVER_PYTHON" }, definition: def({ files: { label: "Word documents", accept: [".docx"], min: 2, max: 20 } }), locale: "en" });
    expect(file.steps[0]).toMatch(/2/);
    expect(file.steps[3]).toMatch(/Download/);
    expect(file.limits.join(" ")).toMatch(/20 files/);
  });
});

describe("Document & Office Tools result panel", () => {
  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j", tool: "x", status: "SUCCEEDED", ...over }) as JobResponse;

  it("offers Office files for download and names the new result details", () => {
    const meta = { slides: 3, words: 120, cellsChanged: 4, rowsRemoved: 2, formulas: 5, withoutSavedValue: 1 };
    const { container, getByText } = render(<ResultPanel result={job({ filename: "merged.docx", downloadUrl: "/d/1", metaJson: JSON.stringify(meta) })} isJson={false} isText={false} />);
    expect(container.querySelector("a[download]")).toBeTruthy();
    expect(getByText("Words:")).toBeTruthy();
    expect(getByText("Cells cleaned:")).toBeTruthy();
    expect(getByText("Duplicate rows removed:")).toBeTruthy();
    expect(getByText("Formulas turned into values:")).toBeTruthy();
  });

  it("never renders an HTML result inside the page", () => {
    const { container } = render(<ResultPanel result={job({ filename: "t.html", downloadUrl: "/d/2" })} isJson={false} isText={false} />);
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("a[download]")).toBeTruthy();
  });
});

describe("backend office catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/document-office-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };

  run("matches the frontend's 34 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect([...catalog.map((c) => c.slug)].sort()).toEqual([...SLUGS].sort());
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_office");
      expect(c.status).toBe("READY");
      expect(c.strategy).toBe("SERVER_PYTHON");
      expect(c.khName).toMatch(KHMER);
      expect(c.khShortDesc).toMatch(KHMER);
      expect(c.limitations.length).toBeGreaterThan(20);
      expect(c.definition.files, c.slug).toBeTruthy();
      expect(c.definition.files!.accept.length, c.slug).toBeGreaterThan(0);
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
