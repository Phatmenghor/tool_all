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

