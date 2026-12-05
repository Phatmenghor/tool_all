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
import { unitGroupOf } from "@/lib/unit-tools";
import { randomGroupOf } from "@/lib/random-tools";
import { COLOR_GROUPS, COLOR_TOOL_SLUGS, colorExtraKey, colorGroupOf } from "@/lib/color-tools";
import { toolVisual } from "@/lib/tool-visual";
import { axiosClient } from "@/utils/axios";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn() } }));

const SLUGS = Object.values(COLOR_GROUPS).flat();
const KHMER = /[ក-៿]/;

const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: null,
  options: [{ name: "count", label: "How many", type: "number", default: 5, min: 1, max: 100 }],
  output: "json",
  ...over,
});

describe("Color Tools classification", () => {
  it("has exactly 22 unique slugs across four groups", () => {
    expect(SLUGS).toHaveLength(22);
    expect(new Set(SLUGS).size).toBe(22);
    expect(COLOR_TOOL_SLUGS.size).toBe(22);
    expect(Object.fromEntries(Object.entries(COLOR_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ palettes: 7, mixing: 5, gradients: 5, spaces: 5 });
  });

  it("never overlaps any other suite, including the older random colour generator", () => {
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
      expect(unitGroupOf(slug), slug).toBeNull();
      expect(randomGroupOf(slug), slug).toBeNull();
    }
    for (const old of ["random-color-generator", "color-converter", "password-generator", "merge-pdf"]) expect(colorGroupOf(old), old).toBeNull();
    expect(colorGroupOf("color-harmony-generator")).toBe("palettes");
    expect(colorGroupOf("color-mixer-blender")).toBe("mixing");
    expect(colorGroupOf("css-gradient-generator")).toBe("gradients");
    expect(colorGroupOf("color-difference-delta-e-calculator")).toBe("spaces");
    expect(colorExtraKey("color-harmony-generator")).toBe("colorHarmonyGenerator");
    expect(colorExtraKey("alpha-rgba-to-hex-flattener")).toBe("alphaRgbaToHexFlattener");
  });
});

describe("Color Tools icons", () => {
  it("gives every tool an icon and a gradient from its group", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(20);
    expect(toolVisual("color-harmony-generator").gradient).not.toBe(toolVisual("css-gradient-generator").gradient);
  });

  it("keeps other suites' visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("random-color-generator").Icon).toBeTruthy();
    expect(toolVisual("dice-roller").Icon).toBeTruthy();
  });

  it("shows the Color category with the palette icon", () => {
    const { container } = render(<CategoryIcon name="Palette" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-palette");
  });
});

describe("Color Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free guide with a tool-specific note for all 22 tools (${locale})`, () => {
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
    const en = JSON.parse(readFileSync(resolve(__dirname, "../i18n/messages/en.json"), "utf8")) as { guide: { color: { x: Record<string, { limit: string; q: string; a: string }> } } };
    const questions = new Set<string>();
    for (const slug of SLUGS) {
      const x = en.guide.color.x[colorExtraKey(slug)];
      expect(x, slug).toBeTruthy();
      const g = buildToolGuide({ tool: { name: slug, slug, strategy: "SERVER_PYTHON" }, definition: def(), locale: "en" });
      expect(g.limits, slug).toContain(x.limit);
      expect(g.faqs.map((f) => f.q), slug).toContain(x.q);
      expect(g.faqs.find((f) => f.q === x.q)?.a, slug).toBe(x.a);
      questions.add(x.q);
    }
    expect(questions.size).toBe(22);
  });

  it("explains WCAG levels and the Kelvin range in the right places", () => {
    const a = buildToolGuide({ tool: { name: "Accessible Text Color Finder", slug: "accessible-text-color-finder", strategy: "SERVER_PYTHON" }, definition: def(), locale: "en" });
    expect(a.faqs.map((f) => f.a).join(" ")).toMatch(/4\.5:1/);
    const k = buildToolGuide({ tool: { name: "Kelvin", slug: "color-temperature-kelvin-converter", strategy: "SERVER_PYTHON" }, definition: def(), locale: "en" });
    expect(k.limits.join(" ")).toMatch(/1,000 to 40,000/);
  });
});

describe("Color Tools result panel", () => {
  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j", tool: "color-harmony-generator", status: "SUCCEEDED", filename: "r.json", downloadUrl: "/d/1", ...over }) as JobResponse;

  it("shows swatches for every colour in the headline and in the table, with readable column names", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({
      data: { answer: "#FF0000 #00FF00", scheme: "triadic", base: "#FF0000", palette: [{ role: "Base", hex: "#FF0000", rgb: "rgb(255, 0, 0)", hsl: "hsl(0, 100%, 50%)", nearestName: "red" }, { role: "Triad 2", hex: "#00FF00", rgb: "rgb(0, 255, 0)", hsl: "hsl(120, 100%, 50%)", nearestName: "lime" }] },
    });
    render(<ResultPanel result={job({})} isJson isText={false} />);
    expect(await screen.findByLabelText("Answer")).toHaveTextContent("#FF0000");
    // 2 in the headline + 1 for the single "Base" scalar + 2 in the table
    expect(screen.getAllByTestId("color-swatch")).toHaveLength(5);
    expect(screen.getByRole("columnheader", { name: "HEX" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "RGB" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "HSL" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Nearest name" })).toBeTruthy();
  });

  it("writes colour spaces and WCAG levels as acronyms", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({ data: { answer: "ok", oklch: "oklch(0.6 0.2 30)", oklab: "oklab(0.6 0.2 0.1)", cmykTotal: 200, hex8: "#FF000080", aaPairs: 2, aaaPairs: 1, wcagLevel: "AA" } });
    render(<ResultPanel result={job({ tool: "oklch-oklab-color-converter" })} isJson isText={false} />);
    expect(await screen.findByText("OKLCH")).toBeTruthy();
    expect(screen.getByText("OKLab")).toBeTruthy();
    expect(screen.getByText("CMYK total")).toBeTruthy();
    expect(screen.getByText("HEX8")).toBeTruthy();
    expect(screen.getByText("AA pairs")).toBeTruthy();
    expect(screen.getByText("AAA pairs")).toBeTruthy();
    expect(screen.getByText("WCAG level")).toBeTruthy();
  });

  it("previews a PNG result in a picture instead of reading it as JSON", async () => {
    vi.mocked(axiosClient.get).mockClear();
    render(<ResultPanel result={job({ tool: "css-gradient-generator", filename: "gradient.png" })} isJson={false} isText={false} />);
    expect(axiosClient.get).not.toHaveBeenCalled();
  });

  it("does not turn hex-looking text into swatches for other suites", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({ data: { answer: "x", rows: [{ colour: "#112233" }] } });
    render(<ResultPanel result={job({ tool: "validate-csv-structure" })} isJson isText={false} />);
    expect(await screen.findByText("#112233")).toBeTruthy();
    expect(screen.queryByTestId("color-swatch")).toBeNull();
    expect(screen.queryByLabelText("Answer")).toBeNull();
  });
});

describe("backend Color catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/color-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };
  const PNG = new Set(["css-gradient-generator", "css-mesh-gradient-generator", "color-swatch-card-generator"]);

  run("matches the frontend's 22 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect(catalog.map((c) => c.slug).sort()).toEqual([...SLUGS].sort());
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_color");
      expect(c.status).toBe("READY");
      expect(c.strategy).toBe("SERVER_PYTHON");
      expect(c.khName).toMatch(KHMER);
      expect(c.khShortDesc).toMatch(KHMER);
      expect(c.limitations.length).toBeGreaterThan(20);
      expect(c.definition.files, c.slug).toBeNull();
      expect(c.definition.output, c.slug).toBe(PNG.has(c.slug) ? "json|png" : "json");
      for (const f of c.definition.options) {
        expect(f.label.length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
        if (f.type === "select") expect((f.options ?? []).length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
        if (f.type === "number") expect(f.min !== undefined && f.max !== undefined, `${c.slug}.${f.name}`).toBe(true);
        if (f.type === "text" || f.type === "textarea") expect(f.placeholder || f.default !== undefined || f.example !== undefined, `${c.slug}.${f.name}`).toBeTruthy();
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

  const syncPath = resolve(__dirname, "../../../shadowtools-backend/src/main/java/com/shadowtools/features/catalog/service/CatalogSyncService.java");
  (existsSync(syncPath) ? it : it.skip)("keeps the category description under the 400-character database limit", () => {
    const sync = readFileSync(syncPath, "utf8");
    const m = sync.match(/new CategorySeed\("cat_color"[^\n]*\n\s*"([^"]+)"/);
    expect(m).toBeTruthy();
    expect(m![1].length).toBeLessThan(350);
  });
});
