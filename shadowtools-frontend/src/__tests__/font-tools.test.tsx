import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResultPanel } from "@/components/tools/result-panel";
import { CategoryIcon } from "@/components/site/category-icon";
import type { JobResponse, ToolDefinitionJson } from "@/types/catalog";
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
    expect(screen.getByRole("link", { name: /download result/i })).toBeTruthy();
  });

  it("previews a PNG specimen in a picture instead of reading it as JSON", async () => {
    vi.mocked(axiosClient.get).mockClear();
    render(<ResultPanel result={job({ tool: "font-specimen-waterfall-generator", filename: "specimen.png" })} isJson={false} isText={false} />);
    expect(axiosClient.get).not.toHaveBeenCalled();
    expect(screen.getByRole("img")).toBeTruthy();
  });
});

