import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import JSZip from "jszip";
import { PDFDocument } from "@cantoo/pdf-lib";
import { Download } from "lucide-react";
import { AppButton } from "@/components/custom";
import { PdfMetadataEditorTool } from "@/components/tools/custom/pdf-metadata-editor-tool";
import {
  PdfPasswordRequiredError,
  buildMetadataZip,
  inspectPdfMetadata,
  updatePdfMetadata,
} from "@/tools/engines/pdf-metadata-editor";
import { getCustomToolUi } from "@/tools/ui-registry";
import type { ToolDetail } from "@/types/catalog";

vi.mock("@/components/shared/common/show-toast", () => ({
  showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

async function makePdfFile(name: string, preset?: { title?: string; author?: string; subject?: string; producer?: string }): Promise<File> {
  const doc = await PDFDocument.create();
  doc.addPage([200, 200]);
  if (preset?.title) doc.setTitle(preset.title);
  if (preset?.author) doc.setAuthor(preset.author);
  if (preset?.subject) doc.setSubject(preset.subject);
  if (preset?.producer) doc.setProducer(preset.producer);
  const bytes = await doc.save({ useObjectStreams: false });
  return new File([bytes.slice()], name, { type: "application/pdf" });
}

const dummyDetail: ToolDetail = {
  tool: {
    id: "t-meta",
    code: "pdf_ext_pdf_metadata_editor",
    name: "PDF Metadata Editor",
    slug: "pdf-metadata-editor",
    categorySlug: "pdf-tools",
    categoryName: "PDF Tools",
    status: "READY",
    usable: true,
    strategy: "CLIENT_SIDE",
    engineCode: "pdf-metadata-editor",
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

describe("pdf-metadata-editor client engine", () => {
  it("inspects existing PDF metadata, preserves original producer, and updates all 6 fields on device", async () => {
    const file = await makePdfFile("sample.pdf", { title: "Old Title", author: "Old Author", producer: "OpenOffice.org 2.1" });
    const inspected = await inspectPdfMetadata(file);
    expect(inspected.pageCount).toBe(1);
    expect(inspected.current.title).toBe("Old Title");
    expect(inspected.current.author).toBe("Old Author");
    expect(inspected.current.producer).toBe("OpenOffice.org 2.1");

    // Merge mode with blank producer keeps original producer instead of overwriting with pdf-lib
    const mergedProducer = await updatePdfMetadata(
      file,
      { title: "Kept Producer", author: "", subject: "", keywords: "", creator: "", producer: "" },
      "merge",
    );
    expect(mergedProducer.metadata.producer).toBe("OpenOffice.org 2.1");

    // Merge mode: blank fields preserve existing values, filled fields update
    const updated = await updatePdfMetadata(
      file,
      {
        title: "",
        author: "Menghor",
        subject: "QA Subject",
        keywords: "alpha, beta",
        creator: "ShadowTools App",
        producer: "ShadowTools PDF",
      },
      "merge",
    );
    expect(updated.outputName).toBe("sample_metadata.pdf");
    expect(updated.metadata.title).toBe("Old Title");
    expect(updated.metadata.author).toBe("Menghor");
    expect(updated.metadata.subject).toBe("QA Subject");
    expect(updated.metadata.keywords).toContain("alpha");
    expect(updated.metadata.keywords).toContain("beta");
    expect(updated.metadata.creator).toBe("ShadowTools App");
    expect(updated.metadata.producer).toBe("ShadowTools PDF");

    // Reload output Blob via pdf-lib to prove changes persisted in binary bytes
    const reloaded = await PDFDocument.load(await updated.blob.arrayBuffer());
    expect(reloaded.getAuthor()).toBe("Menghor");
    expect(reloaded.getSubject()).toBe("QA Subject");

    // Replace mode: empty values clear properties
    const cleared = await updatePdfMetadata(
      new File([await updated.blob.arrayBuffer()], "cleared.pdf", { type: "application/pdf" }),
      { title: "Only Title", author: "", subject: "", keywords: "", creator: "", producer: "" },
      "replace",
    );
    expect(cleared.metadata.title).toBe("Only Title");
    expect(cleared.metadata.author).toBe("");
    expect(cleared.metadata.subject).toBe("");
    expect(cleared.metadata.creator).toBe("");
    expect(cleared.metadata.producer).toBe("");
  });

  it("packages multiple updated PDFs into a ZIP archive and deduplicates names", async () => {
    const f1 = await makePdfFile("doc.pdf");
    const f2 = await makePdfFile("doc.pdf");
    const r1 = await updatePdfMetadata(f1, { title: "A", author: "", subject: "", keywords: "", creator: "", producer: "" });
    const r2 = await updatePdfMetadata(f2, { title: "B", author: "", subject: "", keywords: "", creator: "", producer: "" });
    const zipBlob = await buildMetadataZip([
      { id: "1", ...r1 },
      { id: "2", ...r2 },
    ]);
    const zip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual(["doc_metadata (2).pdf", "doc_metadata.pdf"]);
  });

  it("handles owner-encrypted PDFs without password and unlocks user-password PDFs with password on-device", async () => {
    // 1. Owner-encrypted (empty user password): opens & updates silently on device
    const ownerDoc = await PDFDocument.create();
    ownerDoc.addPage([200, 200]);
    await ownerDoc.encrypt({ userPassword: "", ownerPassword: "owner" });
    const ownerFile = new File([(await ownerDoc.save({ useObjectStreams: false })).slice()], "owner.pdf", { type: "application/pdf" });

    const ownerInfo = await inspectPdfMetadata(ownerFile);
    expect(ownerInfo.pageCount).toBe(1);
    const ownerOut = await updatePdfMetadata(ownerFile, { title: "Owner Unlocked", author: "", subject: "", keywords: "", creator: "", producer: "" });
    expect(ownerOut.metadata.title).toBe("Owner Unlocked");

    // 2. User-password locked: throws PdfPasswordRequiredError without password, succeeds with password
    const lockedDoc = await PDFDocument.create();
    lockedDoc.addPage([200, 200]);
    await lockedDoc.encrypt({ userPassword: "secret", ownerPassword: "owner" });
    const lockedFile = new File([(await lockedDoc.save({ useObjectStreams: false })).slice()], "locked.pdf", { type: "application/pdf" });

    await expect(inspectPdfMetadata(lockedFile)).rejects.toBeInstanceOf(PdfPasswordRequiredError);
    const unlockedInfo = await inspectPdfMetadata(lockedFile, "secret");
    expect(unlockedInfo.pageCount).toBe(1);
    const lockedOut = await updatePdfMetadata(lockedFile, { title: "Secret OK", author: "Menghor", subject: "", keywords: "", creator: "", producer: "" }, "merge", "secret");
    expect(lockedOut.metadata.title).toBe("Secret OK");
    expect(lockedOut.metadata.author).toBe("Menghor");
  });
});

describe("Hybrid UI registry", () => {
  it("resolves lazy custom component for pdf-metadata-editor and null for generic tools", () => {
    expect(getCustomToolUi("pdf-metadata-editor")).toBeTruthy();
    expect(getCustomToolUi("some-other-tool")).toBeNull();
  });
});

describe("PdfMetadataEditorTool UI component", () => {
  let createObjectUrlSpy: ReturnType<typeof vi.spyOn> | null = null;
  let revokeObjectUrlSpy: ReturnType<typeof vi.spyOn> | null = null;

  beforeAll(() => {
    if (typeof URL.createObjectURL === "function") {
      createObjectUrlSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
    } else {
      URL.createObjectURL = vi.fn(() => "blob:test");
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

  it("supports multi-PDF upload with no size limit, edits all 6 fields, and offers single + ZIP download", async () => {
    const { container } = render(<PdfMetadataEditorTool detail={dummyDetail} />);
    expect(container.querySelectorAll('select:not([aria-hidden="true"])').length).toBe(0);

    const file1 = await makePdfFile("one.pdf", { title: "Original 1" });
    const file2 = await makePdfFile("two.pdf", { title: "Original 2" });
    // Simulate a very large file size (250 MB) to ensure client-side upload imposes NO file size cap
    Object.defineProperty(file2, "size", { value: 250 * 1024 * 1024 });

    const input = screen.getByTestId("pdf-meta-file-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file1, file2] } });

    await waitFor(() => expect(screen.getByText("one.pdf")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("two.pdf")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Update 2 PDFs/ })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Batch Title" } });
    fireEvent.change(screen.getByLabelText("Author"), { target: { value: "Menghor" } });
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Batch Subject" } });
    fireEvent.change(screen.getByLabelText("Keywords"), { target: { value: "pdf, metadata" } });
    fireEvent.change(screen.getByLabelText("Creator (Application)"), { target: { value: "ShadowApp" } });
    fireEvent.change(screen.getByLabelText("Producer (PDF tool)"), { target: { value: "ShadowTools" } });

    fireEvent.click(screen.getByRole("button", { name: /Update 2 PDFs/ }));

    await waitFor(() => expect(screen.getByTestId("pdf-meta-results")).toBeInTheDocument());
    expect(screen.getByText("one_metadata.pdf")).toBeInTheDocument();
    expect(screen.getByText("two_metadata.pdf")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Download all 2 \(\.zip\)/ })).toBeInTheDocument();
    const rowDownloadButtons = screen.getAllByRole("button", { name: "Download" });
    expect(rowDownloadButtons).toHaveLength(2);

    // Clicking Download shows left-side loading feedback first, then triggers blob download & resets
    fireEvent.click(rowDownloadButtons[0]);
    const activeDownloadBtn = screen.getByRole("button", { name: /Downloading/i });
    expect(activeDownloadBtn).toHaveAttribute("aria-busy", "true");
    expect(activeDownloadBtn.firstElementChild).toHaveClass("animate-spin");

    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Download" })).toHaveLength(2));
  });

  it("renders AppButton loading spinner on the left and hides leftIcon while loading", () => {
    render(
      <AppButton loading leftIcon={<Download data-testid="btn-left-icon" className="h-4 w-4" />}>
        Download PDF
      </AppButton>,
    );
    const btn = screen.getByRole("button", { name: "Download PDF" });
    expect(btn).toHaveAttribute("aria-busy", "true");
    expect(btn).toHaveAttribute("data-loading", "true");
    expect(btn.firstElementChild).toHaveClass("animate-spin");
    expect(screen.queryByTestId("btn-left-icon")).not.toBeInTheDocument();
  });
});
