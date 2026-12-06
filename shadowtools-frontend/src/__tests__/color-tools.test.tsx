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

