import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PDFDocument, rgb } from "@cantoo/pdf-lib";
import { PdfReaderTool } from "@/components/tools/custom/pdf-reader-tool";
import { PdfPasswordRequiredError } from "@/tools/engines/pdf-metadata-editor";
import {
  buildPdfViewerUrl,
  clampPageNumber,
  formatPaperSize,
  inspectPdfForReader,
  pdfReaderTool,
} from "@/tools/engines/pdf-reader";
import { getCustomToolUi } from "@/tools/ui-registry";
import type { ToolDetail } from "@/types/catalog";

vi.mock("@/components/shared/common/show-toast", () => ({
  showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

async function makeTestPdf(
  name: string,
  pages: number,
  opts?: {
    size?: [number, number];
    title?: string;
    author?: string;
    subject?: string;
    keywords?: string[];
    creator?: string;
    producer?: string;
    userPassword?: string;
    ownerPassword?: string;
  },
): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage(opts?.size ?? [595.28, 841.89]);
    p.drawRectangle({ x: 24, y: 24, width: 32, height: 32, color: rgb(0.15, 0.45, 0.85) });
  }
  if (opts?.title) doc.setTitle(opts.title);
  if (opts?.author) doc.setAuthor(opts.author);
  if (opts?.subject) doc.setSubject(opts.subject);
  if (opts?.keywords) doc.setKeywords(opts.keywords);
  if (opts?.creator) doc.setCreator(opts.creator);
  if (opts?.producer) doc.setProducer(opts.producer);
  if (opts?.userPassword || opts?.ownerPassword) {
    await doc.encrypt({
      userPassword: opts.userPassword ?? "",
      ownerPassword: opts.ownerPassword ?? "owner-secret",
    });
  }
  const bytes = await doc.save({ useObjectStreams: false });
  return new File([bytes.slice()], name, { type: "application/pdf" });
}

const dummyDetail: ToolDetail = {
  tool: {
    id: "t-pdf-reader",
    code: "pdf_ext_pdf_reader",
    name: "PDF Reader",
    slug: "pdf-reader",
    categorySlug: "pdf-tools",
    categoryName: "PDF Tools",
    status: "READY",
    usable: true,
    strategy: "CLIENT_SIDE",
    engineCode: "pdf-reader",
  },
  definition: {
    files: { label: "PDF files", accept: [".pdf"], min: 1, max: 100 },
    options: [],
    output: "pdf",
  },
  canonicalUrl: "",
  version: "1.0.0",
  related: [],
};

describe("pdf-reader client engine", () => {
  it("formats paper dimensions, clamps page numbers, and builds viewer URLs", () => {
    expect(formatPaperSize(595.28, 841.89)).toBe("A4 Portrait (210 × 297 mm)");
    expect(formatPaperSize(792, 612)).toBe("Letter Landscape (279 × 216 mm)");
    expect(formatPaperSize(500, 700)).toBe("176 × 247 mm");
    expect(formatPaperSize(0, 0)).toBe("0 × 0 mm");

    expect(clampPageNumber(0, 5)).toBe(1);
    expect(clampPageNumber(3, 5)).toBe(3);
    expect(clampPageNumber(99, 5)).toBe(5);
    expect(clampPageNumber(Number.NaN, 5)).toBe(1);

    expect(buildPdfViewerUrl("blob:x", 2, "FitH", "show")).toBe("blob:x#page=2&view=FitH&toolbar=1");
    expect(buildPdfViewerUrl("blob:x", 4, "125", "hide")).toBe("blob:x#page=4&zoom=125&toolbar=0");
  });

  it("inspects PDF structure and metadata, handles owner-locked and user-locked PDFs, and rejects invalid bytes", async () => {
    const richFile = await makeTestPdf("annual-report.pdf", 3, {
      title: "Annual Report 2026",
      author: "ShadowTools QA",
      subject: "Summary",
      keywords: ["annual", "pdf"],
      creator: "Writer",
      producer: "ShadowTools",
    });

    const inspected = await inspectPdfForReader(richFile);
    expect(inspected.info.pageCount).toBe(3);
    expect(inspected.info.paperLabel).toContain("A4 Portrait");
    expect(inspected.info.title).toBe("Annual Report 2026");
    expect(inspected.info.author).toBe("ShadowTools QA");
    expect(inspected.info.subject).toBe("Summary");
    expect(inspected.info.keywords).toBe("annual pdf");
    expect(inspected.info.unlocked).toBe(false);

    const ownerOnly = await makeTestPdf("owner-only.pdf", 2, { ownerPassword: "owner" });
    const ownerInspected = await inspectPdfForReader(ownerOnly);
    expect(ownerInspected.info.pageCount).toBe(2);

    const locked = await makeTestPdf("locked.pdf", 2, { userPassword: "secret" });
    await expect(inspectPdfForReader(locked)).rejects.toBeInstanceOf(PdfPasswordRequiredError);

    const unlocked = await inspectPdfForReader(locked, "secret");
    expect(unlocked.info.unlocked).toBe(true);
    expect(unlocked.info.pageCount).toBe(2);
    const decryptedDoc = await PDFDocument.load(await unlocked.viewBlob.arrayBuffer());
    expect(decryptedDoc.getPageCount()).toBe(2);

    const bad = new File([new Uint8Array([1, 2, 3, 4])], "broken.pdf", { type: "application/pdf" });
    await expect(inspectPdfForReader(bad)).rejects.toThrow("Could not read this file as a valid PDF.");
  });

  it("runs pdfReaderTool gracefully with missing, synthetic, or full PDFs", async () => {
    const empty = await pdfReaderTool.run({ text: "", options: {}, files: [] });
    expect(empty.text).toContain("Select a local PDF");

    const synth = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "stub.pdf", { type: "application/pdf" });
    const synthOut = await pdfReaderTool.run({ text: "", options: {}, files: [synth] });
    expect(synthOut.text).toContain("stub.pdf");

    const real = await makeTestPdf("real.pdf", 2, { title: "Real Doc" });
    const realOut = await pdfReaderTool.run({ text: "", options: {}, files: [real] });
    expect(realOut.text).toContain("Pages: 2");
    expect(realOut.text).toContain("Title: Real Doc");
  });
});

describe("PdfReaderTool UI component", () => {
  let urlCounter = 0;
  let createObjectUrlSpy: ReturnType<typeof vi.spyOn> | null = null;
  let revokeObjectUrlSpy: ReturnType<typeof vi.spyOn> | null = null;

  beforeAll(() => {
    if (typeof URL.createObjectURL === "function") {
      createObjectUrlSpy = vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:reader-${++urlCounter}`);
    } else {
      URL.createObjectURL = vi.fn(() => `blob:reader-${++urlCounter}`);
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
    urlCounter = 0;
    vi.clearAllMocks();
  });

  it("registers PdfReaderTool in the hybrid UI registry", () => {
    expect(getCustomToolUi("pdf-reader")).toBeTruthy();
  });

  it("supports multi-PDF upload, click-to-open reader stage, page stepper, info panel, fullscreen modal, download spinner, and clear", async () => {
    const { container } = render(<PdfReaderTool detail={dummyDetail} />);
    expect(container.querySelectorAll('select:not([aria-hidden="true"])').length).toBe(0);

    const input = screen.getByTestId("pdf-reader-file-input") as HTMLInputElement;

    // Non-PDF rejection
    const txt = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [txt] } });
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());

    const doc1 = await makeTestPdf("first-book.pdf", 3, { title: "First Book", author: "Alice" });
    const doc2 = await makeTestPdf("second-doc.pdf", 5, { title: "Second Doc" });
    Object.defineProperty(doc2, "size", { value: 250 * 1024 * 1024 });

    fireEvent.change(input, { target: { files: [doc1, doc2] } });

    await waitFor(() => expect(screen.getByText("first-book.pdf")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("second-doc.pdf")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: /Open 2 PDFs/ })).toBeEnabled());

    // No automatic iframe before user clicks Open / Read
    expect(container.querySelector("iframe")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("pdf-reader-open-btn"));
    const stage = await waitFor(() => screen.getByTestId("pdf-reader-stage"));
    expect(screen.getByText("Page 1 / 3")).toBeInTheDocument();
    expect(stage.querySelector("iframe")?.getAttribute("src")).toContain("#page=1&view=FitH&toolbar=1");

    // Step to next page
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(screen.getByText("Page 2 / 3")).toBeInTheDocument());
    expect(stage.querySelector("iframe")?.getAttribute("src")).toContain("#page=2&view=FitH&toolbar=1");

    // Toggle metadata info panel
    fireEvent.click(screen.getByTestId("pdf-reader-info-toggle"));
    const infoBox = await waitFor(() => screen.getByTestId("pdf-reader-info"));
    expect(infoBox).toHaveTextContent("First Book");
    expect(infoBox).toHaveTextContent("Alice");

    // Switch to second PDF via batch pill tab
    fireEvent.click(screen.getByRole("tab", { name: "second-doc.pdf" }));
    await waitFor(() => expect(screen.getByText("Page 1 / 5")).toBeInTheDocument());
    expect(screen.getByTestId("pdf-reader-info")).toHaveTextContent("Second Doc");

    // Open fullscreen dialog
    fireEvent.click(screen.getByTestId("pdf-reader-fullscreen-btn"));
    const dialog = await waitFor(() => screen.getByRole("dialog"));
    expect(dialog.querySelector("iframe")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // Download button shows left loading feedback then downloads
    const dlButtons = screen.getAllByRole("button", { name: "Download" });
    vi.clearAllMocks();
    fireEvent.click(dlButtons[0]);

    const activeDl = screen.getByRole("button", { name: /Downloading/i });
    expect(activeDl).toHaveAttribute("aria-busy", "true");
    expect(activeDl.firstElementChild).toHaveClass("animate-spin");

    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Download" }).length).toBeGreaterThanOrEqual(1));

    // Clear resets queue and reader stage
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.queryByTestId("pdf-reader-stage")).not.toBeInTheDocument();
    expect(screen.queryByText("first-book.pdf")).not.toBeInTheDocument();
  });

  it("unlocks password-locked PDFs inline and marks them Unlocked", async () => {
    render(<PdfReaderTool detail={dummyDetail} />);
    const locked = await makeTestPdf("secret-reader.pdf", 2, { userPassword: "open-sesame" });

    fireEvent.change(screen.getByTestId("pdf-reader-file-input"), { target: { files: [locked] } });

    const pwdInput = await waitFor(() => screen.getByPlaceholderText("Enter PDF password"));
    fireEvent.change(pwdInput, { target: { value: "open-sesame" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));

    await waitFor(() => expect(screen.getByText("Unlocked")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Open PDF Reader/ })).toBeEnabled();
  });
});
