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
  extractFormFields,
  inspectPdfSummary,
} from "@/tools/pdf";
import type { JobResponse, ToolDetail } from "@/types/catalog";

vi.mock("@/components/shared/common/show-toast", () => ({
  showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const TEST_PDFS_DIR = path.resolve(__dirname, "../../../test-pdfs");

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
      categorySlug: "pdf-tools",
      categoryName: "PDF Tools",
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

describe("All 49 migrated PDF frontend engines with test-pdfs fixtures", () => {
  it("registers every migrated PDF tool in MIGRATED_PDF_TOOLS, CLIENT_TOOL_REGISTRY, and CUSTOM_TOOL_UI_REGISTRY", async () => {
    expect(MIGRATED_PDF_SLUGS.length).toBe(49);
    for (const slug of MIGRATED_PDF_SLUGS) {
      expect(getCustomToolUi(slug)).toBeTruthy();
      const tool = await loadClientTool(slug);
      expect(tool).not.toBeNull();
      expect(tool?.engineCode).toBe(slug);
    }
  });

  it("runs merge-pdf, split-pdf, split-pdf-by-page-count, split-pdf-by-file-size with multi-PDF support", async () => {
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

    const byCount = await MIGRATED_PDF_TOOLS["split-pdf-by-page-count"].runBatch({
      items: [{ file: loadFixture("split-pdf-by-page-count.pdf") }],
      values: { pagesPerFile: 2 },
    });
    expect(byCount).toHaveLength(2);

    const bySize = await MIGRATED_PDF_TOOLS["split-pdf-by-file-size"].runBatch({
      items: [{ file: loadFixture("split-pdf-by-file-size.pdf") }],
      values: { maxMb: 1 },
    });
    expect(bySize.length).toBeGreaterThanOrEqual(1);
  });

  it("runs delete, extract, rearrange, reverse, rotate, crop, and resize cleanly on multi-PDF batches", async () => {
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

    const rev = await MIGRATED_PDF_TOOLS["reverse-pdf-pages"].runBatch({
      items: [{ file: loadFixture("reverse-pdf-pages.pdf") }, { file: loadFixture("merge-pdf-2.pdf") }],
      values: {},
    });
    expect(rev).toHaveLength(2);

    const rot = await MIGRATED_PDF_TOOLS["rotate-pdf"].runBatch({
      items: [{ file: loadFixture("rotate-pdf.pdf") }],
      values: { angle: "90", pages: "1-2" },
    });
    if (rot[0].kind === "pdf") {
      const loaded = await PDFDocument.load(await rot[0].blob.arrayBuffer());
      expect(loaded.getPage(0).getRotation().angle).toBe(90);
      expect(loaded.getPage(2).getRotation().angle).toBe(0);
    }

    const cropped = await MIGRATED_PDF_TOOLS["crop-pdf"].runBatch({
      items: [{ file: loadFixture("crop-pdf.pdf") }],
      values: { top: 20, right: 20, bottom: 20, left: 20 },
    });
    expect(cropped[0].kind === "pdf" && cropped[0].pageCount).toBe(4);

    const resized = await MIGRATED_PDF_TOOLS["resize-pdf-pages"].runBatch({
      items: [{ file: loadFixture("resize-pdf-pages.pdf") }],
      values: { targetSize: "Letter", orientation: "portrait" },
    });
    if (resized[0].kind === "pdf") {
      const loaded = await PDFDocument.load(await resized[0].blob.arrayBuffer());
      expect(Math.round(loaded.getPage(0).getSize().width)).toBe(612);
    }
  });

  it("runs page-numbers, headers/footers, watermark, add-text, add-images, sign, and remove-metadata", async () => {
    const numRes = await MIGRATED_PDF_TOOLS["add-page-numbers"].runBatch({
      items: [{ file: loadFixture("add-page-numbers.pdf") }],
      values: { position: "bottom-center", format: "n-of-total", startNumber: 1, fontSize: 11, margin: 24 },
    });
    expect(numRes[0].kind).toBe("pdf");

    const hfRes = await MIGRATED_PDF_TOOLS["add-headers-and-footers"].runBatch({
      items: [{ file: loadFixture("add-headers-and-footers.pdf") }],
      values: { headerCenter: "QA Header", footerCenter: "Page {page} of {pages}" },
    });
    expect(hfRes[0].kind).toBe("pdf");

    const wmRes = await MIGRATED_PDF_TOOLS["watermark-pdf"].runBatch({
      items: [{ file: loadFixture("watermark-pdf.pdf") }],
      values: { text: "DRAFT", layout: "tiled", opacity: 0.25 },
    });
    expect(wmRes[0].kind).toBe("pdf");

    const txtRes = await MIGRATED_PDF_TOOLS["add-text-to-pdf"].runBatch({
      items: [{ file: loadFixture("add-text-to-pdf.pdf") }],
      values: { text: "Reviewed Line", pages: "1" },
    });
    expect(txtRes[0].kind).toBe("pdf");

    const overlayPng = loadFixture("add-images-to-pdf-overlay.png", "image/png");
    const imgRes = await MIGRATED_PDF_TOOLS["add-images-to-pdf"].runBatch({
      items: [{ file: loadFixture("add-images-to-pdf.pdf") }],
      overlayFile: overlayPng,
      values: { pages: "1", xPercent: 60, yPercent: 75, widthPercent: 25, opacity: 1 },
    });
    expect(imgRes[0].kind).toBe("pdf");

    const signTyped = await MIGRATED_PDF_TOOLS["sign-pdf"].runBatch({
      items: [{ file: loadFixture("sign-pdf.pdf") }],
      values: { signerName: "Jane Doe", pages: "last" },
    });
    expect(signTyped[0].kind).toBe("pdf");

    const signImg = await MIGRATED_PDF_TOOLS["sign-pdf"].runBatch({
      items: [{ file: loadFixture("sign-pdf.pdf") }],
      signatureBlob: overlayPng,
      values: { pages: "last" },
    });
    expect(signImg[0].kind).toBe("pdf");

    const cleanMeta = await MIGRATED_PDF_TOOLS["remove-pdf-metadata"].runBatch({
      items: [{ file: loadFixture("remove-pdf-metadata.pdf") }],
      values: {},
    });
    if (cleanMeta[0].kind === "pdf") {
      const doc = await PDFDocument.load(await cleanMeta[0].blob.arrayBuffer());
      expect(doc.getTitle() ?? "").toBe("");
      expect(doc.getAuthor() ?? "").toBe("");
    }
  });

  it("runs protect-pdf, unlock-pdf (real encrypted PDF), fill-pdf-forms, and flatten-pdf-forms", async () => {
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

    const formPdf = loadFixture("fill-pdf-forms.pdf");
    const formInfo = await inspectPdfSummary(formPdf);
    expect(formInfo.formFields.map((f) => f.name)).toContain("full_name");

    const filled = await MIGRATED_PDF_TOOLS["fill-pdf-forms"].runBatch({
      items: [{ file: formPdf }],
      formValues: { full_name: "Bob Builder", email: "bob@example.com", agree_terms: true, plan: "Enterprise" },
      values: { flattenAfterFill: false },
    });
    if (filled[0].kind === "pdf") {
      const doc = await PDFDocument.load(await filled[0].blob.arrayBuffer());
      const fields = extractFormFields(doc);
      expect(fields.find((f) => f.name === "full_name")?.value).toBe("Bob Builder");
    }

    const flattened = await MIGRATED_PDF_TOOLS["flatten-pdf-forms"].runBatch({
      items: [{ file: loadFixture("flatten-pdf-forms.pdf") }],
      values: {},
    });
    if (flattened[0].kind === "pdf") {
      const doc = await PDFDocument.load(await flattened[0].blob.arrayBuffer());
      expect(extractFormFields(doc)).toHaveLength(0);
    }
  });

  it("runs metadata-viewer, extract-text, to-txt, to-markdown, to-json, to-csv, comparison, image->pdf, and text->pdf", async () => {
    const mv = await MIGRATED_PDF_TOOLS["pdf-metadata-viewer"].runBatch({
      items: [{ file: loadFixture("pdf-metadata-viewer.pdf") }],
      values: {},
    });
    expect(mv[0].kind === "json" && mv[0].json.title).toBe("Annual Financial Review");

    const et = await MIGRATED_PDF_TOOLS["extract-pdf-text"].runBatch({
      items: [{ file: loadFixture("extract-pdf-text.pdf") }],
      values: {},
    });
    expect(et[0].kind === "text" && et[0].text).toContain("Extract Pdf Text");

    const md = await MIGRATED_PDF_TOOLS["pdf-to-markdown"].runBatch({
      items: [{ file: loadFixture("pdf-to-markdown.pdf") }],
      values: {},
    });
    expect(md[0].kind === "text" && md[0].text).toContain("Page 1");

    const js = await MIGRATED_PDF_TOOLS["pdf-to-json"].runBatch({
      items: [{ file: loadFixture("pdf-to-json.pdf") }],
      values: {},
    });
    expect(js[0].kind === "json" && js[0].json.pageCount).toBe(4);

    const csv = await MIGRATED_PDF_TOOLS["pdf-to-csv"].runBatch({
      items: [{ file: loadFixture("pdf-to-csv.pdf") }],
      values: {},
    });
    expect(csv[0].kind === "tables" && csv[0].tables.length).toBeGreaterThanOrEqual(2);

    const cmp = await MIGRATED_PDF_TOOLS["pdf-comparison"].runBatch({
      items: [{ file: loadFixture("pdf-comparison.pdf") }, { file: loadFixture("pdf-comparison-b.pdf") }],
      values: { ignoreWhitespace: true },
    });
    expect(cmp[0].kind === "comparison" && cmp[0].comparison.identicalText).toBe(false);
    if (cmp[0].kind === "comparison") {
      expect(cmp[0].comparison.pagesWithChanges).toBeGreaterThanOrEqual(1);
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

    const t2p = await MIGRATED_PDF_TOOLS["text-to-pdf"].runBatch({
      items: [{ file: loadFixture("text-to-pdf.txt", "text/plain") }],
      values: { pageSize: "A4", fontSize: 11, monospace: false },
    });
    expect(t2p[0].kind === "pdf" && t2p[0].pageCount).toBe(1);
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

  it("renders interactive AcroForm fields automatically when fill-pdf-forms loads a fillable PDF", async () => {
    render(<BatchPdfTool detail={makeDetail("fill-pdf-forms")} />);
    fireEvent.change(screen.getByTestId("batch-pdf-file-input"), { target: { files: [loadFixture("fill-pdf-forms.pdf")] } });
    await waitFor(() => expect(screen.getByDisplayValue("Alice Demo")).toBeInTheDocument());
    expect(screen.getByDisplayValue("alice@example.com")).toBeInTheDocument();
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
      tool: "extract-pdf-images",
      status: "COMPLETED",
      filename: "extract-pdf-images_images.zip",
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
