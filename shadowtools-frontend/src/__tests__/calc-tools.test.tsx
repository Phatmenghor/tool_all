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
import { CALC_GROUPS, CALC_TOOL_SLUGS, calcExtraKey, calcGroupOf } from "@/lib/calc-tools";
import { toolVisual } from "@/lib/tool-visual";
import { axiosClient } from "@/utils/axios";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn() } }));

const SLUGS = Object.values(CALC_GROUPS).flat();
const KHMER = /[ក-៿]/;

const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: null,
  options: [{ name: "principal", label: "Loan amount", type: "number", default: 1000 }],
  output: "json",
  ...over,
});

describe("Calculator Tools classification", () => {
  it("has exactly 28 unique slugs across four groups", () => {
    expect(SLUGS).toHaveLength(28);
    expect(new Set(SLUGS).size).toBe(28);
    expect(CALC_TOOL_SLUGS.size).toBe(28);
    expect(Object.fromEntries(Object.entries(CALC_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ math: 6, money: 10, date: 4, health: 8 });
  });

  it("never overlaps PDF, Image, Developer, Text, File, Office, Data or QR tools", () => {
    for (const slug of SLUGS) {
      expect(imageGroupOf(slug), slug).toBeNull();
      expect(devGroupOf(slug), slug).toBeNull();
      expect(textGroupOf(slug), slug).toBeNull();
      expect(fileGroupOf(slug), slug).toBeNull();
      expect(officeGroupOf(slug), slug).toBeNull();
      expect(dataGroupOf(slug), slug).toBeNull();
      expect(qrGroupOf(slug), slug).toBeNull();
    }
    expect(calcGroupOf("merge-pdf")).toBeNull();
    expect(calcGroupOf("loan-emi-calculator")).toBe("money");
    expect(calcGroupOf("bmi-calculator")).toBe("health");
    expect(calcExtraKey("loan-emi-calculator")).toBe("loanEmiCalculator");
  });
});

describe("Calculator Tools icons", () => {
  it("gives every tool an icon and a gradient from its group", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(25);
    expect(toolVisual("loan-emi-calculator").gradient).not.toBe(toolVisual("bmi-calculator").gradient);
  });

  it("keeps other suites' visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("wifi-qr-generator").Icon).toBeTruthy();
    expect(toolVisual("clean-csv-data").Icon).toBeTruthy();
  });

  it("shows the Calculator category with its own icon", () => {
    const { container } = render(<CategoryIcon name="Calculator" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-calculator");
  });
});

describe("Calculator Tools result panel", () => {
  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j", tool: "loan-emi-calculator", status: "SUCCEEDED", filename: "r.json", downloadUrl: "/d/1", ...over }) as JobResponse;

  it("shows the answer as a headline, readable names, Yes/No and a schedule table", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({
      data: {
        answer: "15", expression: "(12+8)*3/4", isPrime: true, roiPercent: 50, kwhPerDay: 3, co2Kg: 55.4,
        schedule: [{ year: 1, startBalance: "1000.00", endBalance: "500.00" }, { year: 2, startBalance: "500.00", endBalance: "0.00" }],
      },
    });
    render(<ResultPanel result={job({})} isJson isText={false} />);
    expect(await screen.findByLabelText("Answer")).toHaveTextContent("15");
    expect(screen.getByText("Is prime")).toBeTruthy();
    expect(screen.getByText("Yes")).toBeTruthy();
    expect(screen.getByText("ROI percent")).toBeTruthy();
    expect(screen.getByText("kWh per day")).toBeTruthy();
    expect(screen.getByText("CO2 kg")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Start balance" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "End balance" })).toBeTruthy();
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });

  it("leaves other suites' JSON reports exactly as they were", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({ data: { answer: "x", valid: true, rows: [{ colName: 1 }] } });
    render(<ResultPanel result={job({ tool: "validate-csv-structure" })} isJson isText={false} />);
    expect(await screen.findByText("true")).toBeTruthy();
    expect(screen.queryByLabelText("Answer")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "colName" })).toBeTruthy();
  });
});

