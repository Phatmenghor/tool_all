import JSZip from "jszip";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { ResultPanel, batchItemsOf, statChips } from "@/components/tools/result-panel";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import accountReducer from "@/redux/features/account/store/slice/account-slice";
import type { JobResponse, PlanLimits, ToolDetail } from "@/types/catalog";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/utils/axios", () => ({ axiosClient: { get } }));

const file = (name: string, size = 2048, type = "application/pdf") => new File([new Uint8Array(size)], name, { type });
const job = (over: Partial<JobResponse> = {}): JobResponse => ({
  id: "j1", tool: "extract-pdf-images", status: "COMPLETED", filename: "extracted_images.zip", contentType: "application/zip", sizeBytes: 4096,
  durationMs: 1100, downloadUrl: "/api/v1/public/jobs/j1/download?token=t", metaJson: null, ...over,
} as JobResponse);

describe("FileDropzone multi-file queue", () => {
  const setup = (files: File[] = [], props: Partial<React.ComponentProps<typeof FileDropzone>> = {}) => {
    const onChange = vi.fn();
    render(<FileDropzone label="PDF files" accept={[".pdf"]} max={50} files={files} onChange={onChange} maxFileMb={15} {...props} />);
    return onChange;
  };

  it("frames the limits as a badge line for multi-file tools", () => {
    setup();
    expect(screen.getByText("Up to 50 files · .pdf · 15 MB each")).toBeInTheDocument();
  });

  it("shows a summary strip with count and total size, and clears everything in one click", async () => {
    const files = [file("a.pdf", 1024 * 1024), file("b.pdf", 1024 * 1024), file("c.pdf", 1024 * 1024)];
    const onChange = setup(files);
    const summary = screen.getByTestId("queue-summary");
    expect(summary).toHaveTextContent("3 files ready");
    expect(summary).toHaveTextContent("3.0 MB total");
    await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("gives every row a type badge, a size pill, preview and remove buttons", () => {
    setup([file("report.pdf", 1536), file("other.pdf", 100)]);
    const rows = within(screen.getByRole("list", { name: "Selected files" })).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("pdf");
    expect(rows[0]).toHaveTextContent("1.5 KB");
    expect(within(rows[0]).getByRole("button", { name: "Preview report.pdf" })).toBeInTheDocument();
    expect(within(rows[0]).getByRole("button", { name: "Remove report.pdf" })).toBeInTheDocument();
  });

  it("uses the singular for one file and keeps single-file tools simple", () => {
    setup([file("only.pdf")], { max: 1 });
    expect(screen.getByTestId("queue-summary")).toHaveTextContent("1 file ready");
    expect(screen.queryByRole("button", { name: /Move only.pdf/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear" })).toBeInTheDocument();
  });

  it("offers to add more files once some are queued", () => {
    setup([file("a.pdf")]);
    expect(screen.getByText("Add more files")).toBeInTheDocument();
  });
});

describe("ResultPanel header, chips and actions", () => {
  beforeEach(() => get.mockReset());

  it("shows the done badge, a filename pill with size and stat chips instead of raw 'Files in ZIP' text", () => {
    get.mockResolvedValue({ data: new Blob([]) });
    render(<ResultPanel result={job({ metaJson: JSON.stringify({ files: 3, images: 3 }) })} isJson={false} />);
    expect(screen.getByText("Done in 1.1 s")).toBeInTheDocument();
    expect(screen.getByTestId("result-filename")).toHaveTextContent("extracted_images.zip");
    expect(screen.getByTestId("result-filename")).toHaveTextContent("4.0 KB");
    const chips = screen.getByTestId("result-chips");
    expect(chips).toHaveTextContent("3 images");
    expect(screen.queryByText(/Files in ZIP/)).not.toBeInTheDocument();
  });

  it("keeps the long filename out of the buttons: Download ZIP / PDF / result and Open gallery", () => {
    get.mockResolvedValue({ data: new Blob([]) });
    const long = "extract-pdf-images_images_with_a_really_long_name.zip";
    const { unmount } = render(<ResultPanel result={job({ filename: long })} isJson={false} />);
    const actions = screen.getByTestId("result-actions");
    expect(within(actions).getByRole("link", { name: "Download ZIP" })).toHaveAttribute("download", long);
    expect(within(actions).getByRole("button", { name: "Open gallery" })).toBeInTheDocument();
    expect(actions).not.toHaveTextContent(long);
    unmount();
    render(<ResultPanel result={job({ filename: "doc_compressed.pdf", contentType: "application/pdf" })} isJson={false} />);
    expect(screen.getByRole("link", { name: "Download PDF" })).toBeInTheDocument();
  });

  it("keeps action labels visible on mobile, as full-width buttons", () => {
    render(<ResultPanel result={job({ filename: "doc.pdf", contentType: "application/pdf" })} isJson={false} />);
    const actions = screen.getByTestId("result-actions");
    expect(actions.className).toMatch(/grid-cols-1/);
    expect(actions.innerHTML).not.toMatch(/sr-only/);
  });

  it("shows a chevron and ok / failed counts on the per-file results toggle", () => {
    const meta = { filesCount: 2, items: [
      { input: "a.pdf", output: "a_out.pdf", status: "ok" },
      { input: "bad.pdf", status: "failed", error: "Broken" },
    ] };
    get.mockResolvedValue({ data: new Blob([]) });
    render(<ResultPanel result={job({ filename: "batch.zip", metaJson: JSON.stringify(meta) })} isJson={false} />);
    const summary = screen.getByTestId("batch-report").querySelector("summary")!;
    expect(summary.querySelector("svg.lucide-chevron-down")).not.toBeNull();
    expect(summary).toHaveTextContent("1");
  });

  it("lists per-file results of a batch and opens failures", () => {
    const meta = { filesCount: 3, filesProcessed: 2, failed: 1, items: [
      { input: "a.pdf", output: "a_compressed.pdf", sizeBytes: 100, status: "ok" },
      { input: "b.pdf", output: "b_compressed.pdf", sizeBytes: 200, status: "ok" },
      { input: "bad.pdf", status: "failed", error: "This file is not a valid PDF or is damaged." },
    ] };
    get.mockResolvedValue({ data: new Blob([]) });
    render(<ResultPanel result={job({ filename: "compress-batch.zip", metaJson: JSON.stringify(meta) })} isJson={false} />);
    const report = screen.getByTestId("batch-report");
    expect(report).toHaveAttribute("open");
    expect(report).toHaveTextContent("bad.pdf");
    expect(report).toHaveTextContent("This file is not a valid PDF or is damaged.");
    expect(report).toHaveTextContent("a_compressed.pdf");
    expect(screen.getByTestId("result-chips")).not.toHaveTextContent("files processed");
    expect(screen.getByTestId("result-chips")).toHaveTextContent("1 failed");
  });

  it("statChips / batchItemsOf are tolerant of bad meta", () => {
    const t = (k: string, v?: Record<string, string | number>) => `${k}:${JSON.stringify(v ?? {})}`;
    expect(statChips("not json", t)).toEqual([]);
    expect(batchItemsOf("{\"items\":[1,{\"input\":\"x\",\"status\":\"ok\"}]}")).toHaveLength(1);
    expect(statChips(JSON.stringify({ pages: 1, savedPercent: 42.5 }), t)).toEqual(['workspace.chipPagesOne:{"count":1}', 'workspace.chipSaved:{"pct":42.5}']);
  });
});

async function zipBlob(entries: Record<string, Uint8Array | string>) {
  const zip = new JSZip();
  for (const [name, data] of Object.entries(entries)) zip.file(name, data);
  return zip.generateAsync({ type: "blob" });
}

describe("ResultPanel inline archive gallery", () => {
  beforeEach(() => {
    get.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:mock");
    URL.revokeObjectURL = vi.fn();
  });

  it("unpacks an image ZIP automatically and shows thumbnails with Preview / Save per item", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    get.mockResolvedValue({ data: await zipBlob({ "doc_1/p1_1.png": png, "doc_2/p1_1.png": png, "notes.txt": "hello" }) });
    render(<ResultPanel result={job({ metaJson: JSON.stringify({ files: 3 }) })} isJson={false} />);
    const gallery = await screen.findByTestId("archive-gallery");
    await waitFor(() => expect(within(gallery).getAllByTestId("archive-image")).toHaveLength(2));
    expect(within(gallery).getAllByRole("img")).toHaveLength(2);
    expect(within(gallery).getByTestId("archive-file")).toHaveTextContent("notes.txt");
    expect(within(gallery).getAllByRole("button", { name: /^Save/ }).length).toBeGreaterThanOrEqual(3);
    // previewing a thumbnail opens the shared preview modal (no extra "what is inside?" click needed first)
    await userEvent.click(within(gallery).getAllByRole("button", { name: /^Preview p1_1\.png/ })[0]);
    await waitFor(() => expect(screen.getAllByText("p1_1.png").length).toBeGreaterThan(0));
  });

  it("falls back quietly when the archive cannot be read", async () => {
    get.mockResolvedValue({ data: new Blob(["definitely not a zip"]) });
    render(<ResultPanel result={job()} isJson={false} />);
    expect(await screen.findByText(/could not be opened here/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download ZIP" })).toBeInTheDocument();
  });

  it("does not unpack in the page when the archive is very large", () => {
    render(<ResultPanel result={job({ sizeBytes: 200 * 1024 * 1024 })} isJson={false} />);
    expect(get).not.toHaveBeenCalled();
    expect(screen.queryByTestId("archive-gallery")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download ZIP" })).toBeInTheDocument();
  });

  it("shows file names as text, never as markup", async () => {
    get.mockResolvedValue({ data: await zipBlob({ "<img src=x onerror=alert(1)>.txt": "x" }) });
    const { container } = render(<ResultPanel result={job()} isJson={false} />);
    await screen.findByTestId("archive-file");
    expect(container.querySelector("img[src=x]")).toBeNull();
  });
});

describe("ToolWorkspace multi-file", () => {
  const LIMITS: PlanLimits = { maxFileMb: 15, maxPages: 50, batchEnabled: true, authenticated: false };
  const detail = (): ToolDetail => ({
    tool: { id: "1", code: "c", name: "Compress PDF", slug: "compress-pdf", categorySlug: "pdf-tools", categoryName: "PDF Tools", strategy: "SERVER_PYTHON", status: "IMPLEMENTED", usable: true },
    definition: { files: { label: "PDF files", accept: [".pdf"], min: 1, max: 50 }, options: [], output: "pdf" },
    canonicalUrl: "https://x.test/compress-pdf", version: "1.0.0", related: [],
  } as ToolDetail);
  const renderIt = () => {
    const store = configureStore({ reducer: { account: accountReducer }, preloadedState: { account: { limits: LIMITS, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true } } });
    return render(<Provider store={store}><ToolWorkspace detail={detail()} /></Provider>);
  };

  it("sends one multi-file job and labels the primary action with the number of files", async () => {
    const sent: FormData[] = [];
    class FakeXhr {
      upload: Record<string, unknown> = {}; status = 201; responseText = JSON.stringify({ success: true, data: { id: "j", tool: "compress-pdf", status: "COMPLETED", filename: "compress-pdf-batch.zip", contentType: "application/zip", sizeBytes: 10, durationMs: 900, downloadUrl: "/d", metaJson: "{\"filesCount\":3}" } });
      onload: (() => void) | null = null;
      open() {} setRequestHeader() {} abort() {}
      send(body: FormData) { sent.push(body); queueMicrotask(() => this.onload?.()); }
    }
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    get.mockResolvedValue({ data: await zipBlob({ "a_compressed.pdf": "x" }) });
    const { container } = renderIt();
    const input = container.querySelector("input[type=file]") as HTMLInputElement;
    await userEvent.upload(input, [file("a.pdf"), file("b.pdf"), file("c.pdf")]);
    expect(screen.getByText("3 files will be processed together as one job.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Process 3 files" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].getAll("files").map((f) => (f as File).name)).toEqual(["a.pdf", "b.pdf", "c.pdf"]);
    expect(await screen.findByTestId("result-header")).toBeInTheDocument();
    expect(screen.queryByText(/files processed/)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("keeps the single-file label for one file", async () => {
    const { container } = renderIt();
    await userEvent.upload(container.querySelector("input[type=file]") as HTMLInputElement, [file("a.pdf")]);
    expect(screen.getByRole("button", { name: "Process file" })).toBeEnabled();
  });
});
