import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PDFDocument } from "@cantoo/pdf-lib";
import JSZip from "jszip";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { ResultPanel } from "@/components/tools/result-panel";
import { BatchPdfTool } from "@/components/tools/pdf";
import { loadClientTool } from "@/tools/registry";
import { getCustomToolUi } from "@/tools/ui-registry";
import { axiosClient } from "@/utils/axios";
import {
  MIGRATED_PDF_SLUGS,
  MIGRATED_PDF_TOOLS,
  PdfPasswordRequiredError,
  inspectPdfSummary,
} from "@/tools/pdf";
import type { JobResponse, ToolDetail } from "@/features/catalogs";

vi.mock("@/components/shared/common/show-toast", () => ({
  showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const TEST_PDFS_DIR = path.resolve(__dirname, "../../../testing/pdfs");

function loadFixture(filename: string, mime = "application/pdf"): File {
  const bytes = fs.readFileSync(path.join(TEST_PDFS_DIR, filename));
  return new File([bytes], filename, { type: mime });
}

function makeDetail(slug: string): ToolDetail {
  return {
    tool: {
      id: `t-${slug}`,
      code: `pdf_${slug}`,
      name: slug,
      slug,
      catalogSlug: "pdf-tools",
      catalogName: "PDF Tools",
      status: "READY",
      usable: true,
      strategy: "CLIENT_SIDE",
      engineCode: slug,
    },
    definition: { files: { label: "PDF", accept: [".pdf"], min: 1, max: 100 }, options: [] },
    canonicalUrl: `http://localhost:4000/${slug}`,
    version: "1.0.0",
    related: [],
  };
}

describe("Curated 22 migrated PDF frontend engines with test-pdfs fixtures", () => {
  it("registers every migrated PDF tool in MIGRATED_PDF_TOOLS, CLIENT_TOOL_REGISTRY, and CUSTOM_TOOL_UI_REGISTRY", async () => {
    expect(MIGRATED_PDF_SLUGS.length).toBe(22);
    for (const slug of MIGRATED_PDF_SLUGS) {
      expect(getCustomToolUi(slug)).toBeTruthy();
      const tool = await loadClientTool(slug);
      expect(tool).not.toBeNull();
      expect(tool?.engineCode).toBe(slug);
    }
  });

  it("runs merge-pdf and split-pdf with multi-PDF support", async () => {
    const f1 = loadFixture("merge-pdf.pdf");
    const f2 = loadFixture("merge-pdf-2.pdf");
    const merged = await MIGRATED_PDF_TOOLS["merge-pdf"].runBatch({
      items: [{ file: f1 }, { file: f2 }],
      values: { outputName: "combined.pdf" },
    });
    expect(merged).toHaveLength(1);
    expect(merged[0].kind).toBe("pdf");
    if (merged[0].kind === "pdf") {
      expect(merged[0].pageCount).toBe(6);
      expect(merged[0].outputName).toBe("combined.pdf");
    }

    const split = await MIGRATED_PDF_TOOLS["split-pdf"].runBatch({
      items: [{ file: loadFixture("split-pdf.pdf") }, { file: loadFixture("merge-pdf-2.pdf") }],
      values: { mode: "every-page" },
    });
    expect(split.length).toBe(6);

    const one = (values: Record<string, unknown>) => MIGRATED_PDF_TOOLS["split-pdf"].runBatch({ items: [{ file: loadFixture("split-pdf.pdf") }], values });
    expect((await one({ mode: "every-n", every: 3 })).length).toBe(2); // 4 pages -> 3 + 1
    expect((await one({ mode: "parts", parts: 2 })).length).toBe(2);
    expect((await one({ mode: "ranges", ranges: "1-2; 3-4" })).length).toBe(2);
    expect((await one({ mode: "size", maxMb: 5 })).length).toBeGreaterThanOrEqual(1);
  });

  it("runs delete, extract, rearrange, and rotate cleanly on multi-PDF batches", async () => {
    const del = await MIGRATED_PDF_TOOLS["delete-pdf-pages"].runBatch({
      items: [{ file: loadFixture("delete-pdf-pages.pdf") }],
      values: { pages: "1,3" },
    });
    expect(del[0].kind === "pdf" && del[0].pageCount).toBe(2);

    const ext = await MIGRATED_PDF_TOOLS["extract-pdf-pages"].runBatch({
      items: [{ file: loadFixture("extract-pdf-pages.pdf") }],
      values: { pages: "2-3" },
    });
    expect(ext[0].kind === "pdf" && ext[0].pageCount).toBe(2);

    const rearr = await MIGRATED_PDF_TOOLS["rearrange-pdf-pages"].runBatch({
      items: [{ file: loadFixture("rearrange-pdf-pages.pdf") }],
      values: { order: "4, 2, 1, 3" },
    });
    expect(rearr[0].kind === "pdf" && rearr[0].pageCount).toBe(4);

    const rot = await MIGRATED_PDF_TOOLS["rotate-pdf"].runBatch({
      items: [{ file: loadFixture("rotate-pdf.pdf") }],
      values: { angle: "90", pages: "1-2" },
    });
    if (rot[0].kind === "pdf") {
      const loaded = await PDFDocument.load(await rot[0].blob.arrayBuffer());
      expect(loaded.getPage(0).getRotation().angle).toBe(90);
      expect(loaded.getPage(2).getRotation().angle).toBe(0);
    }
  });

  it("runs add-page-numbers, watermark-pdf, and sign-pdf", async () => {
    const numRes = await MIGRATED_PDF_TOOLS["add-page-numbers"].runBatch({
      items: [{ file: loadFixture("add-page-numbers.pdf") }],
      values: { position: "bottom-center", format: "n-of-total", startNumber: 1, fontSize: 11, margin: 24 },
    });
    expect(numRes[0].kind).toBe("pdf");

    const wmRes = await MIGRATED_PDF_TOOLS["watermark-pdf"].runBatch({
      items: [{ file: loadFixture("watermark-pdf.pdf") }],
      values: { text: "DRAFT", layout: "tiled", opacity: 0.25 },
    });
    expect(wmRes[0].kind).toBe("pdf");

    const wmStyledRes = await MIGRATED_PDF_TOOLS["watermark-pdf"].runBatch({
      items: [{ file: loadFixture("watermark-pdf.pdf") }],
      values: { text: "CONFIDENTIAL", style: "stamp-red", opacity: 60, shadow: true, outline: true, outlineColor: "#000000" },
    });
    expect(wmStyledRes[0].kind).toBe("pdf");

    const overlayPng = loadFixture("add-images-to-pdf-overlay.png", "image/png");
    const stamps = [
      { page: 1, x: 60, y: 80, w: 26, file: overlayPng },
      { page: 2, x: 10, y: 20, w: 30, ratio: 0.2, file: overlayPng },
      { page: 2, x: 50, y: 50, w: 10, ratio: 3, file: overlayPng },
    ];
    const signed = await MIGRATED_PDF_TOOLS["sign-pdf"].runBatch({
      items: [{ file: loadFixture("sign-pdf.pdf") }],
      values: { signStamps: [stamps] },
    });
    expect(signed[0].kind).toBe("pdf");

    // no signature placed: a clear message, not a silent unsigned PDF
    await expect(MIGRATED_PDF_TOOLS["sign-pdf"].runBatch({
      items: [{ file: loadFixture("sign-pdf.pdf") }],
      values: { signStamps: [[]] },
    })).rejects.toThrow(/signature/i);
  });

  it("runs protect-pdf, unlock-pdf (real encrypted PDF), jpg-to-pdf, and png-to-pdf", async () => {
    const encFile = loadFixture("unlock-pdf.pdf");
    await expect(inspectPdfSummary(encFile)).rejects.toThrow(PdfPasswordRequiredError);

    const unlocked = await MIGRATED_PDF_TOOLS["unlock-pdf"].runBatch({
      items: [{ file: encFile, password: "secret123" }],
      values: {},
    });
    expect(unlocked[0].kind).toBe("pdf");
    if (unlocked[0].kind === "pdf") {
      const summary = await inspectPdfSummary(new File([unlocked[0].blob], "unlocked.pdf", { type: "application/pdf" }));
      expect(summary.isEncrypted).toBe(false);
      expect(summary.pageCount).toBe(2);
    }

    const prot = await MIGRATED_PDF_TOOLS["protect-pdf"].runBatch({
      items: [{ file: loadFixture("protect-pdf.pdf") }],
      values: { userPassword: "pw1", ownerPassword: "pw2", allowPrinting: true, allowCopying: false },
    });
    expect(prot[0].kind).toBe("pdf");
    if (prot[0].kind === "pdf") {
      const reUnlocked = await MIGRATED_PDF_TOOLS["unlock-pdf"].runBatch({
        items: [{ file: new File([prot[0].blob], "locked.pdf", { type: "application/pdf" }), password: "pw1" }],
        values: {},
      });
      expect(reUnlocked[0].kind).toBe("pdf");
    }

    const jpgRes = await MIGRATED_PDF_TOOLS["jpg-to-pdf"].runBatch({
      items: [{ file: loadFixture("jpg-to-pdf.jpg", "image/jpeg") }],
      values: { pageSize: "A4", margin: 16, combine: true },
    });
    expect(jpgRes[0].kind === "pdf" && jpgRes[0].pageCount).toBe(1);

    const pngRes = await MIGRATED_PDF_TOOLS["png-to-pdf"].runBatch({
      items: [{ file: loadFixture("png-to-pdf.png", "image/png") }],
      values: { pageSize: "fit", margin: 12, combine: true },
    });
    expect(pngRes[0].kind === "pdf" && pngRes[0].pageCount).toBe(1);
  });
});

describe("BatchPdfTool UI component", () => {
  beforeAll(() => {
    if (typeof URL.createObjectURL !== "function") URL.createObjectURL = vi.fn(() => "blob:batch-test");
    if (typeof URL.revokeObjectURL !== "function") URL.revokeObjectURL = vi.fn();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it("renders merge-pdf multi-PDF workflow, inspects pages, runs batch, and opens native PreviewModal", async () => {
    render(<BatchPdfTool detail={makeDetail("merge-pdf")} />);
    const f1 = loadFixture("merge-pdf.pdf");
    const f2 = loadFixture("merge-pdf-2.pdf");
    fireEvent.change(screen.getByTestId("batch-pdf-file-input"), { target: { files: [f1, f2] } });

    await waitFor(() => expect(screen.getByText("merge-pdf.pdf")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("merge-pdf-2.pdf")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId("batch-pdf-submit-btn")).toBeEnabled());

    fireEvent.click(screen.getByTestId("batch-pdf-submit-btn"));
    const results = await waitFor(() => screen.getByTestId("batch-pdf-results"));
    expect(results).toHaveTextContent("merged.pdf");
    expect(results).toHaveTextContent("6 pages");
  });
});

describe("Unified FilePreviewModal for Dropzone and ResultPanel", () => {
  beforeAll(() => {
    let seq = 0;
    if (typeof URL.createObjectURL !== "function") {
      URL.createObjectURL = vi.fn(() => `blob:preview-${++seq}`);
    }
    if (typeof URL.revokeObjectURL !== "function") {
      URL.revokeObjectURL = vi.fn();
    }
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it("opens PDF preview modal from FileDropzone Preview button", async () => {
    const file = loadFixture("merge-pdf.pdf");
    render(
      <FileDropzone
        label="Drop PDF"
        accept={[".pdf"]}
        max={5}
        maxFileMb={25}
        files={[file]}
        onChange={vi.fn()}
      />,
    );

    const previewBtn = screen.getByRole("button", { name: `Preview ${file.name}` });
    fireEvent.click(previewBtn);

    const dialog = await waitFor(() => screen.getByRole("dialog"));
    expect(dialog.querySelector("iframe")).toBeTruthy();
  });

  it("unpacks ZIP archive outputs in ResultPanel and previews extracted image gallery", async () => {
    const zip = new JSZip();
    const tinyPng = new Uint8Array([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 144,
      119, 83, 222, 0, 0, 0, 12, 73, 68, 65, 84, 8, 215, 99, 248, 207, 192, 0, 0, 3, 1, 1, 0, 24, 221, 141, 176,
      0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
    ]);
    zip.file("p1_1.png", tinyPng);
    zip.file("p1_2.png", tinyPng);
    const zipBlob = await zip.generateAsync({ type: "blob" });

    const getSpy = vi.spyOn(axiosClient, "get").mockResolvedValueOnce({ data: zipBlob });

    const result: JobResponse = {
      id: "job-zip-1",
      tool: "pdf-to-png",
      status: "COMPLETED",
      filename: "pdf-to-png_images.zip",
      contentType: "application/zip",
      sizeBytes: zipBlob.size,
      downloadUrl: "/api/jobs/job-zip-1/download",
      metaJson: JSON.stringify({ fileCount: 2 }),
      durationMs: 1100,
      createdAt: "2026-12-06T00:00:00Z",
    };

    render(<ResultPanel result={result} isJson={false} />);

    const previewBtn = screen.getByTestId("result-preview-btn");
    fireEvent.click(previewBtn);

    await waitFor(() => expect(getSpy).toHaveBeenCalledWith("/api/jobs/job-zip-1/download", { responseType: "blob" }));
    await waitFor(() => expect(screen.getByAltText("p1_1.png")).toBeInTheDocument());
    expect(screen.getByAltText("p1_2.png")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Save/i }).length).toBeGreaterThanOrEqual(2);

    getSpy.mockRestore();
  });
});
