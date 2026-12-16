import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { ResultPanel } from "@/components/tools/result-panel";
import { CategoryIcon } from "@/components/site/category-icon";
import type { JobResponse, ToolDefinitionJson } from "@/types/catalog";
import { devGroupOf } from "@/lib/dev-tools";
import { fileGroupOf } from "@/lib/file-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { textGroupOf } from "@/lib/text-tools";
import { officeGroupOf } from "@/lib/office-tools";
import { dataGroupOf } from "@/lib/data-tools";
import { QR_GROUPS, QR_TOOL_SLUGS, qrExtraKey, qrGroupOf } from "@/lib/qr-tools";
import { toolVisual } from "@/lib/tool-visual";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn() } }));

const SLUGS = Object.values(QR_GROUPS).flat();
const KHMER = /[ក-៿]/;

const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: { label: "Picture", accept: [".png", ".jpg"], min: 1, max: 1 },
  options: [{ name: "errorCorrection", label: "Error correction", type: "boolean", default: true }],
  output: "png|svg",
  ...over,
});

describe("QR & Barcode Tools classification", () => {
  it("has exactly 22 unique slugs across four groups", () => {
    expect(SLUGS).toHaveLength(22);
    expect(new Set(SLUGS).size).toBe(22);
    expect(QR_TOOL_SLUGS.size).toBe(22);
    expect(Object.fromEntries(Object.entries(QR_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ qr: 10, barcode: 6, scan: 4, sheet: 2 });
  });

  it("never overlaps PDF, Image, Developer, Text, File, Office or Data tools", () => {
    for (const slug of SLUGS) {
      expect(imageGroupOf(slug), slug).toBeNull();
      expect(devGroupOf(slug), slug).toBeNull();
      expect(textGroupOf(slug), slug).toBeNull();
      expect(fileGroupOf(slug), slug).toBeNull();
      expect(officeGroupOf(slug), slug).toBeNull();
      expect(dataGroupOf(slug), slug).toBeNull();
    }
    expect(qrGroupOf("merge-pdf")).toBeNull();
    expect(qrGroupOf("qr-code-generator")).toBeNull();   // the existing Developer Tools QR generator is untouched
    expect(qrGroupOf("qr-code-scanner")).toBe("scan");
    expect(qrExtraKey("wifi-qr-generator")).toBe("wifiQrGenerator");
  });
});

describe("QR & Barcode Tools icons", () => {
  it("gives every tool an icon and a gradient from its group", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(15);
    expect(toolVisual("wifi-qr-generator").gradient).not.toBe(toolVisual("qr-code-scanner").gradient);
  });

  it("keeps PDF, Developer and Data tool visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("qr-code-generator").Icon).toBeTruthy();
    expect(toolVisual("clean-csv-data").Icon).toBeTruthy();
  });

  it("shows the QR & Barcode category with its own icon", () => {
    const { container } = render(<CategoryIcon name="QrCode" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-qr-code");
  });
});

describe("QR & Barcode Tools result panel", () => {
  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j", tool: "x", status: "SUCCEEDED", ...over }) as JobResponse;

  it("offers Preview button and Download without inline <img> for PNG/SVG outputs and names the result details", () => {
    const meta = { version: 4, errorCorrection: "M", widthPx: 328, network: "Home", scansBack: true, checkDigit: "7", labels: 24, pagesScanned: 3, codes: 2, distinctCodes: 5 };
    for (const filename of ["wifi-qr.png", "qr.svg"]) {
      const { container, getByTestId, getByText, unmount } = render(<ResultPanel result={job({ filename, downloadUrl: "/d/1", metaJson: JSON.stringify(meta) })} isJson={false} isText={false} />);
      expect(container.querySelector("img"), filename).toBeNull();
      expect(getByTestId("result-preview-btn")).toBeTruthy();
      expect(container.querySelector("a[download]"), filename).toBeTruthy();
      expect(getByText("QR version:")).toBeTruthy();
      expect(getByText("Read back by our scanner:")).toBeTruthy();
      expect(getByText("Check digit:")).toBeTruthy();
      expect(getByText("Labels:")).toBeTruthy();
      expect(getByText("Codes found:")).toBeTruthy();
      unmount();
    }
  });

  it("offers a PDF label sheet and a ZIP batch for download, without a preview", () => {
    for (const filename of ["qr-labels.pdf", "qr-codes.zip"]) {
      const { container, unmount } = render(<ResultPanel result={job({ filename, downloadUrl: "/d/2" })} isJson={false} isText={false} />);
      expect(container.querySelector("a[download]"), filename).toBeTruthy();
      expect(container.querySelector("img"), filename).toBeNull();
      expect(container.querySelector("iframe"), filename).toBeNull();
      unmount();
    }
  });
});

