import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResultPanel } from "@/components/tools/result-panel";
import { CategoryIcon } from "@/components/site/category-icon";
import type { JobResponse, ToolDefinitionJson } from "@/types/catalog";
import { buildToolGuide } from "@/lib/tool-guide";
import { devGroupOf } from "@/lib/dev-tools";
import { fileGroupOf } from "@/lib/file-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { textGroupOf } from "@/lib/text-tools";
import { officeGroupOf } from "@/lib/office-tools";
import { dataGroupOf } from "@/lib/data-tools";
import { qrGroupOf } from "@/lib/qr-tools";
import { calcGroupOf } from "@/lib/calc-tools";
import { timeGroupOf } from "@/lib/time-tools";
import { UNIT_GROUPS, UNIT_TOOL_SLUGS, unitExtraKey, unitGroupOf } from "@/lib/unit-tools";
import { toolVisual } from "@/lib/tool-visual";
import { axiosClient } from "@/utils/axios";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn() } }));

const SLUGS = Object.values(UNIT_GROUPS).flat();
const KHMER = /[ក-៿]/;

const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: null,
  options: [{ name: "value", label: "Value", type: "text", default: "1" }],
  output: "json",
  ...over,
});

describe("Unit Conversion Tools classification", () => {
  it("has exactly 28 unique slugs across four groups", () => {
    expect(SLUGS).toHaveLength(28);
    expect(new Set(SLUGS).size).toBe(28);
    expect(UNIT_TOOL_SLUGS.size).toBe(28);
    expect(Object.fromEntries(Object.entries(UNIT_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ physical: 7, engineering: 9, digital: 4, everyday: 8 });
  });

  it("never overlaps any other suite, including the older unit-converter calculator", () => {
    for (const slug of SLUGS) {
      expect(imageGroupOf(slug), slug).toBeNull();
      expect(devGroupOf(slug), slug).toBeNull();
      expect(textGroupOf(slug), slug).toBeNull();
      expect(fileGroupOf(slug), slug).toBeNull();
      expect(officeGroupOf(slug), slug).toBeNull();
      expect(dataGroupOf(slug), slug).toBeNull();
      expect(qrGroupOf(slug), slug).toBeNull();
      expect(calcGroupOf(slug), slug).toBeNull();
      expect(timeGroupOf(slug), slug).toBeNull();
    }
    expect(unitGroupOf("unit-converter")).toBeNull();
    expect(unitGroupOf("time-unit-converter")).toBeNull();
    expect(unitGroupOf("merge-pdf")).toBeNull();
    expect(unitGroupOf("temperature-converter")).toBe("physical");
    expect(unitGroupOf("pressure-converter")).toBe("engineering");
    expect(unitGroupOf("data-storage-converter")).toBe("digital");
    expect(unitGroupOf("paper-size-converter")).toBe("everyday");
    expect(unitExtraKey("length-distance-converter")).toBe("lengthDistanceConverter");
    expect(unitExtraKey("resolution-dpi-ppi-converter")).toBe("resolutionDpiPpiConverter");
  });
});

describe("Unit Conversion Tools icons", () => {
  it("gives every tool an icon and a gradient from its group", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(26);
    expect(toolVisual("temperature-converter").gradient).not.toBe(toolVisual("pressure-converter").gradient);
  });

  it("keeps other suites' visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("unit-converter").Icon).toBeTruthy();
    expect(toolVisual("timezone-converter").Icon).toBeTruthy();
  });

  it("shows the Unit Conversion category with the arrows icon", () => {
    const { container } = render(<CategoryIcon name="ArrowLeftRight" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-arrow-left-right");
  });
});

describe("Unit Conversion Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free guide with a tool-specific note for all 28 tools (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: def(), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a]), g.privacy];
        expect(g.steps.length, slug).toBe(4);
        expect(g.limits.length, slug).toBe(5);
        expect(g.faqs.length, slug).toBe(5);
        expect(g.about, slug).toContain(`Tool ${slug}`);
        expect(g.inputFormats, slug).toEqual([]);
        for (const s of all) {
          expect(s, slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, slug).not.toContain("{{");
          expect(s.trim().length, slug).toBeGreaterThan(5);
        }
        if (locale === "kh") for (const s of [g.steps[1], g.about, g.limits[0], g.faqs[0].q, g.faqs[0].a, g.privacy]) expect(s, slug).toMatch(KHMER);
      }
    });
  }

  it("adds each tool's own limit and question to the guide", () => {
    const en = JSON.parse(readFileSync(resolve(__dirname, "../i18n/messages/en.json"), "utf8")) as { guide: { unit: { x: Record<string, { limit: string; q: string; a: string }> } } };
    const questions = new Set<string>();
    for (const slug of SLUGS) {
      const x = en.guide.unit.x[unitExtraKey(slug)];
      expect(x, slug).toBeTruthy();
      const g = buildToolGuide({ tool: { name: slug, slug, strategy: "SERVER_PYTHON" }, definition: def(), locale: "en" });
      expect(g.limits, slug).toContain(x.limit);
      expect(g.faqs.map((f) => f.q), slug).toContain(x.q);
      expect(g.faqs.find((f) => f.q === x.q)?.a, slug).toBe(x.a);
      questions.add(x.q);
    }
    expect(questions.size).toBe(28);
  });

  it("tells people to fill in the boxes and read the answer here", () => {
    const g = buildToolGuide({ tool: { name: "Length & Distance Converter", slug: "length-distance-converter", strategy: "SERVER_PYTHON" }, definition: def(), locale: "en" });
    expect(g.steps[0]).toMatch(/Fill in/i);
    expect(g.steps[0]).not.toMatch(/Add your/i);
    expect(g.steps[3]).toMatch(/read them here/i);
  });
});

describe("Unit Conversion Tools result panel", () => {
  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j", tool: "length-distance-converter", status: "SUCCEEDED", filename: "r.json", downloadUrl: "/d/1", ...over }) as JobResponse;

  it("shows the converted value as a headline, readable names and the all-units table", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({
      data: {
        answer: "2.54 cm", summary: "1 in = 2.54 cm", quantity: "Length", factor: "1 in = 2.54 cm", baseUnit: "metre (m)", inBaseUnit: "0.0254 metre (m)",
        allUnits: [{ unit: "Centimetre", symbol: "cm", value: "2.54" }, { unit: "Inch", symbol: "in", value: "1" }],
      },
    });
    render(<ResultPanel result={job({})} isJson isText={false} />);
    expect(await screen.findByLabelText("Answer")).toHaveTextContent("2.54 cm");
    expect(screen.getByText("Base unit")).toBeTruthy();
    expect(screen.getByText("In base unit")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Symbol" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Value" })).toBeTruthy();
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });

  it("writes DPI, PPI and CSS as acronyms, and shows size tables", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({
      data: { answer: "91.7877987534 PPI", ppi: "91.78", dpi: "300", cssNote: "x", pixelPitchMm: "0.2767", fromStandard: "IEC binary (powers of 1,024)", allSizes: [{ system: "US", size: "9" }, { system: "EU", size: "42" }] },
    });
    render(<ResultPanel result={job({ tool: "resolution-dpi-ppi-converter" })} isJson isText={false} />);
    expect(await screen.findByLabelText("Answer")).toHaveTextContent("PPI");
    expect(screen.getByText("PPI")).toBeTruthy();
    expect(screen.getByText("DPI")).toBeTruthy();
    expect(screen.getByText("CSS note")).toBeTruthy();
    expect(screen.getByText("Pixel pitch mm")).toBeTruthy();
    expect(screen.getByText("From standard")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "System" })).toBeTruthy();
  });

  it("leaves other suites' JSON reports exactly as they were", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({ data: { answer: "x", valid: true, rows: [{ colName: 1 }] } });
    render(<ResultPanel result={job({ tool: "validate-csv-structure" })} isJson isText={false} />);
    expect(await screen.findByText("true")).toBeTruthy();
    expect(screen.queryByLabelText("Answer")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "colName" })).toBeTruthy();
  });
});

describe("backend Unit Conversion catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/unit-conversion-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };

  run("matches the frontend's 28 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect(catalog.map((c) => c.slug).sort()).toEqual([...SLUGS].sort());
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_unit");
      expect(c.status).toBe("READY");
      expect(c.strategy).toBe("SERVER_PYTHON");
      expect(c.khName).toMatch(KHMER);
      expect(c.khShortDesc).toMatch(KHMER);
      expect(c.limitations.length).toBeGreaterThan(20);
      expect(c.definition.files, c.slug).toBeNull();
      expect(c.definition.output, c.slug).toBe("json");
      for (const f of c.definition.options) {
        expect(f.label.length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
        if (f.type === "select") expect((f.options ?? []).length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
        if (f.type === "number") expect(f.min !== undefined && f.max !== undefined, `${c.slug}.${f.name}`).toBe(true);
        if (f.type === "text") expect(f.placeholder || f.default !== undefined || f.example !== undefined, `${c.slug}.${f.name}`).toBeTruthy();
      }
      for (const locale of ["en", "kh"] as const) {
        const g = buildToolGuide({ tool: { name: c.name, slug: c.slug, strategy: "SERVER_PYTHON" }, definition: c.definition, locale });
        expect(g.steps.length, c.slug).toBe(4);
        for (const s of [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a])]) {
          expect(s, c.slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, c.slug).not.toContain("{{");
        }
      }
    }
  });
});
