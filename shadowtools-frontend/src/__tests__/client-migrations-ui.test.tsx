import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BatchPdfTool } from "@/components/tools/pdf";
import { MIGRATED_PDF_TOOLS } from "@/tools/pdf";
import type { ToolDetail } from "@/types/catalog";

vi.mock("@/components/shared/common/show-toast", () => ({ showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const DIR = path.resolve(__dirname, "../../../test-pdfs");
const fx = (n: string, type = "application/pdf") => new File([fs.readFileSync(path.join(DIR, n))], n, { type });
const detail = (slug: string): ToolDetail => ({
  tool: { id: slug, code: slug, name: slug, slug, categorySlug: "pdf-tools", categoryName: "PDF", status: "READY", usable: true, strategy: "CLIENT_SIDE", engineCode: slug },
  definition: { files: { label: "PDF files", accept: [".pdf"], min: 1, max: 50 }, options: [] }, canonicalUrl: "http://x/" + slug, version: "1", related: [],
} as unknown as ToolDetail);

let downloads: { name: string; size: number; type: string; blob?: Blob }[] = [];
beforeEach(() => {
  downloads = [];
  const blobs = new Map<string, Blob>();
  let n = 0;
  URL.createObjectURL = vi.fn((b: Blob) => { const u = `blob:t/${++n}`; blobs.set(u, b); return u; });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    const b = blobs.get(this.href); if (this.download) downloads.push({ name: this.download, size: b?.size ?? -1, type: b?.type ?? "", blob: b });
  });
});
afterEach(() => vi.restoreAllMocks());

describe("registered as browser-side batch tools with up to 50 files", () => {
  it.each(["extract-pdf-images", "tiff-to-pdf", "markdown-to-pdf", "pdf-to-html", "pdf-to-excel", "pdf-to-powerpoint"])("%s", (slug) => {
    expect(MIGRATED_PDF_TOOLS[slug]).toBeTruthy();
    expect(MIGRATED_PDF_TOOLS[slug].maxFiles ?? 50).toBeGreaterThanOrEqual(50);
  });
});

describe("extract-pdf-images UI (real fixture, real engine)", () => {
  it("multi-PDF batch: shows the found images and downloads a real ZIP with folders per PDF", async () => {
    render(<BatchPdfTool detail={detail("extract-pdf-images")} />);
    fireEvent.change(screen.getByTestId("batch-pdf-file-input"), { target: { files: [fx("extract-pdf-images.pdf"), fx("compress-pdf.pdf")] } });
    await waitFor(() => expect(screen.getByTestId("batch-pdf-submit-btn")).toBeEnabled());
    fireEvent.click(screen.getByTestId("batch-pdf-submit-btn"));
    const results = await waitFor(() => screen.getByTestId("batch-pdf-results"), { timeout: 10000 });
    expect(results).toHaveTextContent("3 image(s) found");
    expect(results).toHaveTextContent("1 image(s) found");
    const dl = within(results).getAllByRole("button", { name: /download/i }).find((b) => /all|zip/i.test(b.textContent ?? ""));
    if (dl) fireEvent.click(dl);
    await waitFor(() => expect(downloads.length).toBeGreaterThan(0), { timeout: 8000 });
    expect(downloads[0].name).toMatch(/\.zip$/);
    expect(downloads[0].size).toBeGreaterThan(1000);
  });

  it("a PDF without pictures gives a clear message and no download", async () => {
    render(<BatchPdfTool detail={detail("extract-pdf-images")} />);
    fireEvent.change(screen.getByTestId("batch-pdf-file-input"), { target: { files: [fx("pdf-to-word.pdf")] } });
    await waitFor(() => expect(screen.getByTestId("batch-pdf-submit-btn")).toBeEnabled());
    fireEvent.click(screen.getByTestId("batch-pdf-submit-btn"));
    expect(await screen.findByText(/No embedded images were found/)).toBeInTheDocument();
    expect(downloads).toHaveLength(0);
  });
});

describe("other migrated tools through the UI", () => {
  it("pdf-to-excel lists a real .xlsx and downloads it", async () => {
    render(<BatchPdfTool detail={detail("pdf-to-excel")} />);
    fireEvent.change(screen.getByTestId("batch-pdf-file-input"), { target: { files: [fx("pdf-to-excel.pdf")] } });
    await waitFor(() => expect(screen.getByTestId("batch-pdf-submit-btn")).toBeEnabled());
    fireEvent.click(screen.getByTestId("batch-pdf-submit-btn"));
    const results = await waitFor(() => screen.getByTestId("batch-pdf-results"), { timeout: 10000 });
    expect(results).toHaveTextContent("pdf-to-excel.xlsx");
    fireEvent.click(within(results).getAllByRole("button", { name: /^download$/i })[0]);
    await waitFor(() => expect(downloads.some((d) => d.name === "pdf-to-excel.xlsx")).toBe(true), { timeout: 8000 });
    const saved = downloads.find((d) => d.name === "pdf-to-excel.xlsx")!;
    expect(saved.type).toContain("spreadsheetml");
    const zip = await JSZip.loadAsync(await saved.blob!.arrayBuffer());
    expect(Object.keys(zip.files)).toContain("xl/workbook.xml");
  });
  it("markdown-to-pdf converts pasted Markdown", async () => {
    render(<BatchPdfTool detail={detail("markdown-to-pdf")} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "# Hello\n\n- a\n- b\n" } });
    await waitFor(() => expect(screen.getByTestId("batch-pdf-submit-btn")).toBeEnabled());
    fireEvent.click(screen.getByTestId("batch-pdf-submit-btn"));
    const results = await waitFor(() => screen.getByTestId("batch-pdf-results"), { timeout: 10000 });
    expect(results).toHaveTextContent("document.pdf");
  });
});
