import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import JSZip from "jszip";
import { PDFDocument, rgb } from "@cantoo/pdf-lib";
import { PdfBookletMakerTool } from "@/components/tools/custom/pdf-booklet-maker-tool";
import { PdfPasswordRequiredError } from "@/tools/engines/pdf-metadata-editor";
import {
  DEFAULT_BOOKLET_OPTIONS,
  buildBookletZip,
  computeBookletSpreads,
  createBookletPdf,
  createBookletSpreadPreview,
  inspectPdfForBooklet,
} from "@/tools/engines/pdf-booklet-maker";
import { getCustomToolUi } from "@/tools/ui-registry";
import type { ToolDetail } from "@/types/catalog";

vi.mock("@/components/shared/common/show-toast", () => ({
  showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

async function makeMultiPagePdf(name: string, pages: number, size: [number, number] = [595.28, 841.89]): Promise<File> {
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
    id: "t-booklet",
    code: "pdf_ext_pdf_booklet_maker",
    name: "PDF Booklet Maker",
    slug: "pdf-booklet-maker",
    categorySlug: "pdf-tools",
    categoryName: "PDF Tools",
    status: "READY",
    usable: true,
    strategy: "CLIENT_SIDE",
    engineCode: "pdf-booklet-maker",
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

describe("pdf-booklet-maker client engine", () => {
  it("computes saddle-stitch spreads accurately for 8-page LTR, RTL, and padded PDFs", () => {
    // 8-page LTR: [7,0], [1,6], [5,2], [3,4] (0-based indices)
    expect(computeBookletSpreads(8, "ltr", "end")).toEqual([
      { leftPage: 7, rightPage: 0, sheetNumber: 1, side: "front" },
      { leftPage: 1, rightPage: 6, sheetNumber: 1, side: "back" },
      { leftPage: 5, rightPage: 2, sheetNumber: 2, side: "front" },
      { leftPage: 3, rightPage: 4, sheetNumber: 2, side: "back" },
    ]);

    // 8-page RTL swaps each spread's left/right slot
    expect(computeBookletSpreads(8, "rtl", "end")[0]).toEqual({
      leftPage: 0,
      rightPage: 7,
      sheetNumber: 1,
      side: "front",
    });

    // 5 pages padded before back cover keeps page index 4 on the outside front-left back cover
    const padded = computeBookletSpreads(5, "ltr", "beforeBackCover");
    expect(padded).toHaveLength(4);
    expect(padded[0]).toEqual({ leftPage: 4, rightPage: 0, sheetNumber: 1, side: "front" });
    expect(padded[2]).toEqual({ leftPage: null, rightPage: 2, sheetNumber: 2, side: "front" });
  });

  it("imposes PDFs into 2-up landscape booklet sheets, supports guides & source matching, and inspects dimensions", async () => {
    const file = await makeMultiPagePdf("manual.pdf", 5, [500, 700]);
    const info = await inspectPdfForBooklet(file);
    expect(info.pageCount).toBe(5);

    const out = await createBookletPdf(file, {
      ...DEFAULT_BOOKLET_OPTIONS,
      pageSize: "source",
      padding: "beforeBackCover",
      guides: "both",
    });
    expect(out.outputName).toBe("manual_booklet.pdf");
    expect(out.spreadCount).toBe(4);
    expect(out.sheetCount).toBe(2);

    const parsed = await PDFDocument.load(await out.blob.arrayBuffer());
    expect(parsed.getPageCount()).toBe(4);
    const s = parsed.getPage(0).getSize();
    expect(Math.round(s.width)).toBe(1000);
    expect(Math.round(s.height)).toBe(700);
  });

  it("handles owner-encrypted PDFs silently, unlocks password-locked PDFs, and renders fast single-spread preview", async () => {
    const lockedDoc = await PDFDocument.create();
    for (let i = 0; i < 6; i++) {
      lockedDoc.addPage([400, 600]).drawRectangle({ x: 10, y: 10, width: 20, height: 20 });
    }
    await lockedDoc.encrypt({ userPassword: "secret", ownerPassword: "owner" });
    const lockedFile = new File([(await lockedDoc.save({ useObjectStreams: false })).slice()], "locked.pdf", { type: "application/pdf" });

    await expect(inspectPdfForBooklet(lockedFile)).rejects.toBeInstanceOf(PdfPasswordRequiredError);
    const preview = await createBookletSpreadPreview(lockedFile, DEFAULT_BOOKLET_OPTIONS, 1, "secret");
    expect(preview.totalSpreads).toBe(4);
    expect(preview.spreadIndex).toBe(1);
    expect(preview.side).toBe("back");
    const parsedPreview = await PDFDocument.load(await preview.blob.arrayBuffer());
    expect(parsedPreview.getPageCount()).toBe(1);
  });

  it("packages multiple booklet outputs into ZIP with deduplicated filenames", async () => {
    const f1 = await makeMultiPagePdf("zine.pdf", 4);
    const f2 = await makeMultiPagePdf("zine.pdf", 8);
    const r1 = await createBookletPdf(f1, DEFAULT_BOOKLET_OPTIONS);
    const r2 = await createBookletPdf(f2, DEFAULT_BOOKLET_OPTIONS);
    const zipBlob = await buildBookletZip([
      { id: "1", ...r1 },
      { id: "2", ...r2 },
    ]);
    const zip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual(["zine_booklet (2).pdf", "zine_booklet.pdf"]);
  });
});

describe("PdfBookletMakerTool UI component", () => {
  let createObjectUrlSpy: ReturnType<typeof vi.spyOn> | null = null;
  let revokeObjectUrlSpy: ReturnType<typeof vi.spyOn> | null = null;

  beforeAll(() => {
    if (typeof URL.createObjectURL === "function") {
      createObjectUrlSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:booklet-test");
    } else {
      URL.createObjectURL = vi.fn(() => "blob:booklet-test");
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

  it("registers PdfBookletMakerTool in the hybrid UI registry", () => {
    expect(getCustomToolUi("pdf-booklet-maker")).toBeTruthy();
  });

  it("supports multi-PDF upload, click-to-preview spread modal, ZIP download, and Download left-loading", async () => {
    const { container } = render(<PdfBookletMakerTool detail={dummyDetail} />);
    expect(container.querySelectorAll('select:not([aria-hidden="true"])').length).toBe(0);

    const file1 = await makeMultiPagePdf("guide-a.pdf", 4);
    const file2 = await makeMultiPagePdf("guide-b.pdf", 8);
    Object.defineProperty(file2, "size", { value: 250 * 1024 * 1024 });

    const input = screen.getByTestId("booklet-file-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file1, file2] } });

    await waitFor(() => expect(screen.getByText("guide-a.pdf")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("guide-b.pdf")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Create 2 booklet PDFs/ })).toBeInTheDocument();

    // Zero automatic iframes on upload; opens cleanly on Preview click
    expect(container.querySelector("iframe")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("booklet-preview-btn"));
    const dialog = await waitFor(() => screen.getByRole("dialog"));
    expect(dialog.querySelector("iframe")).toBeInTheDocument();
    expect(screen.getByText("Spread 1 / 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next spread" }));
    await waitFor(() => expect(screen.getByText("Spread 2 / 2")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Create 2 booklet PDFs/ }));

    await waitFor(() => expect(screen.getByTestId("booklet-results")).toBeInTheDocument());
    expect(screen.getByText("guide-a_booklet.pdf")).toBeInTheDocument();
    expect(screen.getByText("guide-b_booklet.pdf")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Download all 2 \(\.zip\)/ })).toBeInTheDocument();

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
