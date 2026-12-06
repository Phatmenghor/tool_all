import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import JSZip from "jszip";
import { PDFDocument, rgb } from "@cantoo/pdf-lib";
import { NUpPdfTool } from "@/components/tools/custom/n-up-pdf-tool";
import { PdfPasswordRequiredError } from "@/tools/engines/pdf-metadata-editor";
import {
  DEFAULT_NUP_OPTIONS,
  buildNUpZip,
  createNUpPdf,
  createNUpSheetPreview,
  inspectPdfForNUp,
  resolveGrid,
  resolveSheetDimensions,
  type NUpCount,
} from "@/tools/engines/n-up-pdf";
import { getCustomToolUi } from "@/tools/ui-registry";
import type { ToolDetail } from "@/types/catalog";

vi.mock("@/components/shared/common/show-toast", () => ({
  showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

async function makeMultiPagePdf(name: string, pages: number, size: [number, number] = [612, 792]): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage(size);
    p.drawRectangle({ x: 20, y: 20, width: 40, height: 40, color: rgb(0.2, 0.4, 0.8) });
  }
  const bytes = await doc.save({ useObjectStreams: false });
  return new File([bytes.slice()], name, { type: "application/pdf" });
}

const dummyDetail: ToolDetail = {
  tool: {
    id: "t-nup",
    code: "pdf_ext_n_up_pdf",
    name: "N-up PDF",
    slug: "n-up-pdf",
    categorySlug: "pdf-tools",
    categoryName: "PDF Tools",
    status: "READY",
    usable: true,
    strategy: "CLIENT_SIDE",
    engineCode: "n-up-pdf",
  },
  definition: {
    files: { label: "PDF files", accept: [".pdf"], min: 1, max: 100 },
    options: [],
    output: "pdf|zip",
  },
  canonicalUrl: "",
  version: "1.0.0",
  related: [],
};

describe("n-up-pdf client engine", () => {
  it("supports 1, 2, 3, 4, 6, 9, and 16 pages per sheet with accurate sheet counts", async () => {
    const file = await makeMultiPagePdf("slides.pdf", 9);
    const inspected = await inspectPdfForNUp(file);
    expect(inspected.pageCount).toBe(9);
    expect(Math.round(inspected.firstWidth)).toBe(612);

    const expectedSheets: Array<[NUpCount, number]> = [
      [1, 9],
      [2, 5],
      [3, 3],
      [4, 3],
      [6, 2],
      [9, 1],
      [16, 1],
    ];

    for (const [n, sheets] of expectedSheets) {
      const out = await createNUpPdf(file, {
        ...DEFAULT_NUP_OPTIONS,
        pagesPerSheet: n,
        order: n === 4 ? "ttb" : n === 3 ? "rtl" : "ltr",
        border: n === 6 ? "thin" : "none",
      });
      expect(out.pagesPerSheet).toBe(n);
      expect(out.outputSheets).toBe(sheets);
      expect(out.outputName).toBe(`slides_${n}up.pdf`);

      const parsed = await PDFDocument.load(await out.blob.arrayBuffer());
      expect(parsed.getPageCount()).toBe(sheets);
    }
  });

  it("matches source page dimensions and orientation when requested", async () => {
    const landscapeFile = await makeMultiPagePdf("wide.pdf", 2, [900, 500]);
    const out = await createNUpPdf(landscapeFile, {
      ...DEFAULT_NUP_OPTIONS,
      pagesPerSheet: 1,
      pageSize: "source",
      orientation: "match",
      margin: "none",
    });
    const parsed = await PDFDocument.load(await out.blob.arrayBuffer());
    const size = parsed.getPage(0).getSize();
    expect(Math.round(size.width)).toBe(900);
    expect(Math.round(size.height)).toBe(500);

    expect(resolveSheetDimensions("letter", "portrait", 2, 612, 792).isLandscape).toBe(false);
    expect(resolveGrid(3, true)).toEqual({ cols: 3, rows: 1 });
    expect(resolveGrid(6, false)).toEqual({ cols: 2, rows: 3 });
  });

  it("handles owner-encrypted PDFs silently and unlocks password-protected PDFs with password", async () => {
    const ownerDoc = await PDFDocument.create();
    ownerDoc.addPage([400, 600]).drawRectangle({ x: 10, y: 10, width: 20, height: 20 });
    await ownerDoc.encrypt({ userPassword: "", ownerPassword: "owner" });
    const ownerFile = new File([(await ownerDoc.save({ useObjectStreams: false })).slice()], "owner.pdf", { type: "application/pdf" });
    const ownerOut = await createNUpPdf(ownerFile, { ...DEFAULT_NUP_OPTIONS, pagesPerSheet: 1 });
    expect(ownerOut.outputSheets).toBe(1);

    const lockedDoc = await PDFDocument.create();
    lockedDoc.addPage([400, 600]).drawRectangle({ x: 10, y: 10, width: 20, height: 20 });
    lockedDoc.addPage([400, 600]).drawRectangle({ x: 10, y: 10, width: 20, height: 20 });
    await lockedDoc.encrypt({ userPassword: "secret", ownerPassword: "owner" });
    const lockedFile = new File([(await lockedDoc.save({ useObjectStreams: false })).slice()], "locked.pdf", { type: "application/pdf" });

    await expect(inspectPdfForNUp(lockedFile)).rejects.toBeInstanceOf(PdfPasswordRequiredError);
    const unlockedOut = await createNUpPdf(lockedFile, { ...DEFAULT_NUP_OPTIONS, pagesPerSheet: 2 }, "secret");
    expect(unlockedOut.outputSheets).toBe(1);
  });

  it("renders fast single-sheet live preview before running full batch export", async () => {
    const file = await makeMultiPagePdf("preview.pdf", 5);
    const sheet0 = await createNUpSheetPreview(file, { ...DEFAULT_NUP_OPTIONS, pagesPerSheet: 2 }, 0);
    expect(sheet0.totalSheets).toBe(3);
    expect(sheet0.sheetIndex).toBe(0);
    expect(sheet0.cols).toBe(2);
    expect(sheet0.rows).toBe(1);
    expect(sheet0.isLandscape).toBe(true);
    const parsed0 = await PDFDocument.load(await sheet0.blob.arrayBuffer());
    expect(parsed0.getPageCount()).toBe(1);

    const sheet2 = await createNUpSheetPreview(file, { ...DEFAULT_NUP_OPTIONS, pagesPerSheet: 2 }, 2);
    expect(sheet2.sheetIndex).toBe(2);
    const parsed2 = await PDFDocument.load(await sheet2.blob.arrayBuffer());
    expect(parsed2.getPageCount()).toBe(1);
  });

  it("packages multi-file results into a ZIP and deduplicates colliding filenames", async () => {
    const f1 = await makeMultiPagePdf("deck.pdf", 2);
    const f2 = await makeMultiPagePdf("deck.pdf", 4);
    const r1 = await createNUpPdf(f1, DEFAULT_NUP_OPTIONS);
    const r2 = await createNUpPdf(f2, DEFAULT_NUP_OPTIONS);
    const zipBlob = await buildNUpZip([
      { id: "1", ...r1 },
      { id: "2", ...r2 },
    ]);
    const zip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual(["deck_2up (2).pdf", "deck_2up.pdf"]);
  });
});

describe("NUpPdfTool UI component", () => {
  let createObjectUrlSpy: ReturnType<typeof vi.spyOn> | null = null;
  let revokeObjectUrlSpy: ReturnType<typeof vi.spyOn> | null = null;

  beforeAll(() => {
    if (typeof URL.createObjectURL === "function") {
      createObjectUrlSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:nup-test");
    } else {
      URL.createObjectURL = vi.fn(() => "blob:nup-test");
    }
    if (typeof URL.revokeObjectURL === "function") {
      revokeObjectUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    } else {
      URL.revokeObjectURL = vi.fn();
    }
  });

  afterAll(() => {
    createObjectUrlSpy?.mockRestore();
    revokeObjectUrlSpy?.mockRestore();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("registers NUpPdfTool in the hybrid UI registry", () => {
    expect(getCustomToolUi("n-up-pdf")).toBeTruthy();
  });

  it("supports multi-PDF upload, shows sheet estimates, processes batch, and shows left-loading on Download", async () => {
    const { container } = render(<NUpPdfTool detail={dummyDetail} />);
    expect(container.querySelectorAll('select:not([aria-hidden="true"])').length).toBe(0);

    const file1 = await makeMultiPagePdf("notes-a.pdf", 4);
    const file2 = await makeMultiPagePdf("notes-b.pdf", 6);
    Object.defineProperty(file2, "size", { value: 220 * 1024 * 1024 });

    const input = screen.getByTestId("n-up-file-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file1, file2] } });

    await waitFor(() => expect(screen.getByText("notes-a.pdf")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("notes-b.pdf")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Create 2 N-up PDFs/ })).toBeInTheDocument();

    // No automatic live preview on upload — user clicks Preview when desired
    expect(screen.queryByTestId("n-up-live-preview")).not.toBeInTheDocument();
    expect(container.querySelector("iframe")).not.toBeInTheDocument();

    // Clicking Preview renders sheet 1 / 2 inside a modal and allows stepping to sheet 2 / 2
    fireEvent.click(screen.getByTestId("n-up-preview-btn"));
    const dialog = await waitFor(() => screen.getByRole("dialog"));
    expect(dialog.querySelector("iframe")).toBeInTheDocument();
    expect(screen.getByText("Sheet 1 / 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next sheet" }));
    await waitFor(() => expect(screen.getByText("Sheet 2 / 2")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Create 2 N-up PDFs/ }));

    await waitFor(() => expect(screen.getByTestId("n-up-results")).toBeInTheDocument());
    expect(screen.getByText("notes-a_2up.pdf")).toBeInTheDocument();
    expect(screen.getByText("notes-b_2up.pdf")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Download all 2 \(\.zip\)/ })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Preview" }).length).toBeGreaterThanOrEqual(2);

    const rowDownloads = screen.getAllByRole("button", { name: "Download" });
    expect(rowDownloads).toHaveLength(2);
    vi.clearAllMocks();
    fireEvent.click(rowDownloads[0]);

    const activeBtn = screen.getByRole("button", { name: /Downloading/i });
    expect(activeBtn).toHaveAttribute("aria-busy", "true");
    expect(activeBtn.firstElementChild).toHaveClass("animate-spin");

    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Download" })).toHaveLength(2));
  });
});
