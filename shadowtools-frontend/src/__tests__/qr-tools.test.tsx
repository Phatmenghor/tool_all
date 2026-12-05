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

describe("QR & Barcode Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free guide with a tool-specific note for all 22 tools (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: def(), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a]), g.privacy];
        expect(g.steps.length, slug).toBe(4);
        expect(g.limits.length, slug).toBe(5);
        expect(g.faqs.length, slug).toBe(5);
        expect(g.about, slug).toContain(`Tool ${slug}`);
        expect(g.inputFormats, slug).toEqual([".PNG", ".JPG"]);
        expect(g.outputFormats, slug).toEqual([".PNG", ".SVG"]);
        for (const s of all) {
          expect(s, slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, slug).not.toContain("{{");
          expect(s.trim().length, slug).toBeGreaterThan(5);
        }
        if (locale === "kh") for (const s of [g.steps[1], g.about, g.limits[0], g.faqs[0].q, g.faqs[0].a, g.privacy]) expect(s, slug).toMatch(KHMER);
      }
    });
  }

  it("handles generators that take no upload", () => {
    const g = buildToolGuide({ tool: { name: "Wi-Fi QR Code Generator", slug: "wifi-qr-generator", strategy: "SERVER_PYTHON" }, definition: def({ files: null as unknown as undefined }), locale: "en" });
    expect(g.steps.length).toBe(4);
    expect(g.steps[0]).not.toMatch(/Add your/i);
    expect(g.steps[0]).toMatch(/Fill in/i);
  });

  it("tells people to read a report for scanners and to download for files", () => {
    const rep = buildToolGuide({ tool: { name: "QR Code Scanner", slug: "qr-code-scanner", strategy: "SERVER_PYTHON" }, definition: def({ output: "json" }), locale: "en" });
    expect(rep.steps[3]).toMatch(/read it here/i);
    const file = buildToolGuide({ tool: { name: "Barcode Scanner", slug: "barcode-scanner", strategy: "SERVER_PYTHON" }, definition: def({ files: { label: "Pictures", accept: [".png"], min: 2, max: 2 } }), locale: "en" });
    expect(file.steps[0]).toMatch(/2/);
    expect(file.steps[3]).toMatch(/Download/);
    expect(file.limits.join(" ")).toMatch(/2 files/);
  });
});

describe("QR & Barcode Tools result panel", () => {
  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j", tool: "x", status: "SUCCEEDED", ...over }) as JobResponse;

  it("previews a PNG or SVG code as a picture and names the new result details", () => {
    const meta = { version: 4, errorCorrection: "M", widthPx: 328, network: "Home", scansBack: true, checkDigit: "7", labels: 24, pagesScanned: 3, codes: 2, distinctCodes: 5 };
    for (const filename of ["wifi-qr.png", "qr.svg"]) {
      const { container, getByText, unmount } = render(<ResultPanel result={job({ filename, downloadUrl: "/d/1", metaJson: JSON.stringify(meta) })} isJson={false} isText={false} />);
      expect(container.querySelector("img"), filename).toBeTruthy();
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

describe("backend QR & Barcode catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/qr-barcode-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };

  run("matches the frontend's 22 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect([...catalog.map((c) => c.slug)].sort()).toEqual([...SLUGS].sort());
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_qr");
      expect(c.status).toBe("READY");
      expect(c.strategy).toBe("SERVER_PYTHON");
      expect(c.khName).toMatch(KHMER);
      expect(c.khShortDesc).toMatch(KHMER);
      expect(c.limitations.length).toBeGreaterThan(20);
      if (c.definition.files) expect(c.definition.files.accept.length, c.slug).toBeGreaterThan(0);
      else expect(["styled-qr-code-generator", "qr-code-scanner", "barcode-scanner", "qr-from-pdf-scanner"]).not.toContain(c.slug);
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
