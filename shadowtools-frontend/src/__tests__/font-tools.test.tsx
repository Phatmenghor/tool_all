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
import { colorGroupOf } from "@/lib/color-tools";
import { FONT_GROUPS, FONT_TOOL_SLUGS, fontExtraKey, fontGroupOf } from "@/lib/font-tools";
import { toolVisual } from "@/lib/tool-visual";
import { axiosClient } from "@/utils/axios";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn() } }));

const SLUGS = Object.values(FONT_GROUPS).flat();
const KHMER = /[ក-៿]/;

const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: null,
  options: [{ name: "count", label: "How many", type: "number", default: 5, min: 1, max: 100 }],
  output: "json",
  ...over,
});

const FILE_SLUGS = new Set(["font-specimen-waterfall-generator", "font-glyph-sheet-generator", "font-metadata-license-inspector", "font-metrics-baseline-analyzer", "font-glyph-unicode-coverage-checker", "font-file-converter", "font-subsetter", "font-base64-data-uri-encoder"]);
const fileDef = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => def({ files: { label: "Font file", accept: [".ttf", ".otf", ".woff"], min: 1, max: 1 }, ...over });
const defFor = (slug: string) => (FILE_SLUGS.has(slug) ? fileDef() : def());

describe("Font Tools classification", () => {
  it("has exactly 22 unique slugs across four groups", () => {
    expect(SLUGS).toHaveLength(22);
    expect(new Set(SLUGS).size).toBe(22);
    expect(FONT_TOOL_SLUGS.size).toBe(22);
    expect(Object.fromEntries(Object.entries(FONT_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ preview: 7, css: 7, files: 6, math: 2 });
  });

  it("never overlaps any other suite, including the existing CSS typography unit converter", () => {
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
      expect(colorGroupOf(slug), slug).toBeNull();
    }
    for (const old of ["css-typography-unit-converter", "random-color-generator", "merge-pdf"]) expect(fontGroupOf(old), old).toBeNull();
    expect(fontGroupOf("font-pairing-recommender")).toBe("preview");
    expect(fontGroupOf("css-font-face-rule-generator")).toBe("css");
    expect(fontGroupOf("font-subsetter")).toBe("files");
    expect(fontGroupOf("kerning-tracking-letter-spacing-calculator")).toBe("math");
    expect(fontExtraKey("font-pairing-recommender")).toBe("fontPairingRecommender");
    expect(fontExtraKey("css-font-face-rule-generator")).toBe("cssFontFaceRuleGenerator");
  });
});

describe("Font Tools icons", () => {
  it("gives every tool an icon and a gradient from its group", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(18);
    expect(toolVisual("font-pairing-recommender").gradient).not.toBe(toolVisual("font-subsetter").gradient);
  });

  it("keeps other suites' visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("color-harmony-generator").Icon).toBeTruthy();
    expect(toolVisual("css-typography-unit-converter").Icon).toBeTruthy();
  });

  it("shows the Font category with its own icon, not the Text category's Type icon", () => {
    const font = render(<CategoryIcon name="ALargeSmall" />);
    const cls = font.container.querySelector("svg")?.getAttribute("class") ?? "";
    expect(cls).toContain("lucide-a-large-small");
    expect(cls).not.toContain("lucide-wrench");
    const text = render(<CategoryIcon name="Type" />);
    expect(text.container.querySelector("svg")?.getAttribute("class")).toContain("lucide-type");
  });
});

describe("Font Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free guide with a tool-specific note for all 22 tools (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: defFor(slug), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a]), g.privacy];
        expect(g.steps.length, slug).toBe(4);
        expect(g.limits.length, slug).toBe(5);
        expect(g.faqs.length, slug).toBe(5);
        expect(g.about, slug).toContain(`Tool ${slug}`);
        if (FILE_SLUGS.has(slug)) expect(g.inputFormats.join(" ").toLowerCase(), slug).toContain("ttf");
        else expect(g.inputFormats, slug).toEqual([]);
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
    const en = JSON.parse(readFileSync(resolve(__dirname, "../i18n/messages/en.json"), "utf8")) as { guide: { font: { x: Record<string, { limit: string; q: string; a: string }> } } };
    const questions = new Set<string>();
    for (const slug of SLUGS) {
      const x = en.guide.font.x[fontExtraKey(slug)];
      expect(x, slug).toBeTruthy();
      const g = buildToolGuide({ tool: { name: slug, slug, strategy: "SERVER_PYTHON" }, definition: defFor(slug), locale: "en" });
      expect(g.limits, slug).toContain(x.limit);
      expect(g.faqs.map((f) => f.q), slug).toContain(x.q);
      expect(g.faqs.find((f) => f.q === x.q)?.a, slug).toBe(x.a);
      questions.add(x.q);
    }
    expect(questions.size).toBe(22);
  });

  it("explains the upload rules for font-file tools and the WCAG ratios for the readability checker", () => {
    const s = buildToolGuide({ tool: { name: "Font Subsetter", slug: "font-subsetter", strategy: "SERVER_PYTHON" }, definition: fileDef(), locale: "en" });
    expect(s.steps[0]).toMatch(/Font file/);
    expect(s.limits.join(" ")).toMatch(/WOFF2/);
    expect(s.privacy).toMatch(/font file/i);
    const c = buildToolGuide({ tool: { name: "Contrast", slug: "font-size-contrast-readability-checker", strategy: "SERVER_PYTHON" }, definition: def(), locale: "en" });
    expect(c.faqs.map((f) => f.a).join(" ")).toMatch(/4\.5:1/);
  });
});

describe("Font Tools result panel", () => {
  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j", tool: "font-metrics-baseline-analyzer", status: "SUCCEEDED", filename: "r.json", downloadUrl: "/d/1", ...over }) as JobResponse;

  it("writes font formats and variation axes as acronyms and never adds colour swatches", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({ data: { answer: "ok", unitsPerEm: 2048, fromFormat: "TTF", cssEm: "letter-spacing: 0.05em;", woffSize: 10, wghtMin: 100, color: "#112233" } });
    render(<ResultPanel result={job({})} isJson isText={false} />);
    expect(await screen.findByText("Units per em")).toBeTruthy();
    expect(screen.getByText("CSS em")).toBeTruthy();
    expect(screen.getByText("WOFF size")).toBeTruthy();
    expect(screen.queryByTestId("color-swatch")).toBeNull();
  });

  it("shows before and after sizes of a converted or subset font", () => {
    render(<ResultPanel result={job({ tool: "font-subsetter", filename: "a-subset.ttf", metaJson: JSON.stringify({ originalBytes: 757076, newBytes: 17444, savedPercent: 97.7, glyphsBefore: 6253, glyphsAfter: 10 }) })} isJson={false} isText={false} />);
    expect(screen.getByText("Size before:")).toBeTruthy();
    expect(screen.getByText("Size after:")).toBeTruthy();
    expect(screen.getByText("Glyphs after:")).toBeTruthy();
    expect(screen.getByRole("link", { name: /a-subset\.ttf/ })).toBeTruthy();
  });

  it("previews a PNG specimen in a picture instead of reading it as JSON", async () => {
    vi.mocked(axiosClient.get).mockClear();
    render(<ResultPanel result={job({ tool: "font-specimen-waterfall-generator", filename: "specimen.png" })} isJson={false} isText={false} />);
    expect(axiosClient.get).not.toHaveBeenCalled();
    expect(screen.getByRole("img")).toBeTruthy();
  });
});

describe("backend Font catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/font-typography-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };
  const OUTPUT: Record<string, string> = { "font-specimen-waterfall-generator": "png", "font-glyph-sheet-generator": "png", "css-text-shadow-stroke-generator": "json|png", "font-file-converter": "ttf|otf|woff", "font-subsetter": "ttf|otf|woff", "font-base64-data-uri-encoder": "css" };

  run("matches the frontend's 22 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect(catalog.map((c) => c.slug).sort()).toEqual([...SLUGS].sort());
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_font");
      expect(c.status).toBe("READY");
      expect(c.strategy).toBe("SERVER_PYTHON");
      expect(c.khName).toMatch(KHMER);
      expect(c.khShortDesc).toMatch(KHMER);
      expect(c.limitations.length).toBeGreaterThan(20);
      if (FILE_SLUGS.has(c.slug)) expect(c.definition.files, c.slug).toEqual({ label: "Font file", accept: [".ttf", ".otf", ".woff"], min: 1, max: 1 });
      else expect(c.definition.files, c.slug).toBeNull();
      expect(c.definition.output, c.slug).toBe(OUTPUT[c.slug] ?? "json");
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
  (existsSync(syncPath) ? it : it.skip)("seeds the Font category with its own icon and a description under the 400-character database limit", () => {
    const sync = readFileSync(syncPath, "utf8");
    const m = sync.match(/new CategorySeed\("cat_font", "font-typography-tools", "Font & Typography Tools", "ឧបករណ៍ពុម្ពអក្សរ និងការរចនាអក្សរ", "ALargeSmall",\n\s*"([^"]+)"/);
    expect(m).toBeTruthy();
    expect(m![1].length).toBeLessThan(400);
    expect(sync).toMatch(/new CategorySeed\("cat_font"[\s\S]*?, 14, 22\)/);
  });
});
