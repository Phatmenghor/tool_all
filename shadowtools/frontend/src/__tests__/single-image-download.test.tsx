import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ArchiveGallery } from "@/components/tools/archive-gallery";
import { FilePreviewModal } from "@/components/tools/file-preview-modal";
import { ResultPanel } from "@/components/tools/result-panel";
import { saveBlobAs, mimeForFilename } from "@/lib/download";
import { downloadUrlWithProgress } from "@/lib/progress";
import type { JobResponse } from "@/features/catalogs";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/utils/axios", () => ({ axiosClient: { get } }));
vi.mock("@/components/shared/common/show-toast", () => ({ showToast: { error: vi.fn(), success: vi.fn() } }));

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

let clicks: { download: string; href: string; type?: string }[] = [];
let blobsSeen: Blob[] = [];

beforeEach(() => {
  clicks = []; blobsSeen = [];
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { cb(0); return 1; });
  URL.createObjectURL = vi.fn((b: Blob) => { blobsSeen.push(b); return `blob:mock/${blobsSeen.length}`; });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicks.push({ download: this.download, href: this.href });
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); get.mockReset(); });

describe("saveBlobAs", () => {
  it("downloads with the exact filename, a real MIME type, and keeps the blob URL alive for 60s", () => {
    vi.useFakeTimers();
    saveBlobAs(new Blob([PNG]), "folder/doc_p1_1.png");
    expect(clicks).toEqual([{ download: "doc_p1_1.png", href: "blob:mock/1" }]);
    expect(blobsSeen[0].type).toBe("image/png");
    expect(blobsSeen[0].size).toBe(PNG.length);
    vi.advanceTimersByTime(5000);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock/1");
    vi.useRealTimers();
  });
  it("refuses an empty blob instead of silently doing nothing", () => {
    expect(() => saveBlobAs(new Blob([]), "x.png")).toThrow();
    expect(clicks).toHaveLength(0);
  });
  it("maps extensions to MIME types", () => {
    expect(mimeForFilename("a.JPG")).toBe("image/jpeg");
    expect(mimeForFilename("a.zip")).toBe("application/zip");
    expect(mimeForFilename("a.unknown")).toBe("application/octet-stream");
  });
});

describe("downloadUrlWithProgress always settles", () => {
  class FakeXhr {
    static last: FakeXhr; status = 0; response: Blob | null = null; timeout = 0; responseType = "";
    onload?: () => void; onerror?: () => void; onabort?: () => void; ontimeout?: () => void; onprogress?: (e: unknown) => void;
    open() { FakeXhr.last = this; } setRequestHeader() {} send() {}
  }
  beforeEach(() => vi.stubGlobal("XMLHttpRequest", FakeXhr));

  it("saves a real file on success", async () => {
    const done = downloadUrlWithProgress("/x", "pic.png", () => {});
    Object.assign(FakeXhr.last, { status: 200, response: new Blob([PNG]) }); FakeXhr.last.onload!();
    await done;
    expect(clicks[0].download).toBe("pic.png");
  });
  it.each([["onerror"], ["onabort"], ["ontimeout"]] as const)("rejects on %s instead of hanging", async (evt) => {
    const done = downloadUrlWithProgress("/x", "pic.png", () => {});
    (FakeXhr.last[evt] as () => void)();
    await expect(done).rejects.toThrow();
  });
  it("rejects HTTP errors and empty bodies", async () => {
    const a = downloadUrlWithProgress("/x", "pic.png", () => {});
    Object.assign(FakeXhr.last, { status: 500, response: new Blob(["err"]) }); FakeXhr.last.onload!();
    await expect(a).rejects.toThrow(/500/);
    const b = downloadUrlWithProgress("/x", "pic.png", () => {});
    Object.assign(FakeXhr.last, { status: 200, response: new Blob([]) }); FakeXhr.last.onload!();
    await expect(b).rejects.toThrow(/empty/);
  });
});

describe("ResultPanel single-image download", () => {
  const job = { id: "j", tool: "extract-pdf-images", status: "COMPLETED", filename: "doc_p1_1.png", contentType: "image/png", sizeBytes: PNG.length, durationMs: 900, downloadUrl: "/api/v1/public/jobs/j/download", metaJson: null } as JobResponse;
  class Xhr {
    status = 200; response: Blob | null = new Blob([PNG]); timeout = 0; responseType = "";
    onload?: () => void; onerror?: () => void; onprogress?: unknown; onabort?: unknown; ontimeout?: unknown;
    open() {} setRequestHeader() {} send() { setTimeout(() => this.onload?.(), 0); }
  }
  it("downloads the blob and resets the loading state", async () => {
    vi.stubGlobal("XMLHttpRequest", Xhr);
    render(<ResultPanel result={job} isJson={false} />);
    const link = screen.getByRole("link", { name: /download/i });
    fireEvent.click(link);
    await waitFor(() => expect(clicks.some((c) => c.download === "doc_p1_1.png")).toBe(true));
    await waitFor(() => expect(link).not.toHaveAttribute("aria-busy"));
    expect(blobsSeen[0].size).toBe(PNG.length);
  });
  it("shows an error and resets (no inline tab, no stuck spinner) when the request fails", async () => {
    class Bad extends Xhr { send() { setTimeout(() => this.onerror?.(), 0); } }
    vi.stubGlobal("XMLHttpRequest", Bad);
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    render(<ResultPanel result={job} isJson={false} />);
    const link = screen.getByRole("link", { name: /download/i });
    fireEvent.click(link);
    await waitFor(() => expect(link).not.toHaveAttribute("aria-busy"));
    expect(open).not.toHaveBeenCalled();
  });
});

describe("ArchiveGallery and FilePreviewModal single image save", () => {
  it("Save on a gallery image downloads that exact filename with non-empty bytes", async () => {
    const zip = new JSZip();
    zip.file("report/img_p1_1.png", PNG); zip.file("report/img_p2_1.png", PNG);
    const blob = await zip.generateAsync({ type: "blob" });
    render(<ArchiveGallery blob={blob} onPreview={() => {}} />);
    const btn = (await screen.findAllByRole("button", { name: /Save .*img_p2_1\.png/ }))[0];
    fireEvent.click(btn);
    await waitFor(() => expect(clicks.map((c) => c.download)).toContain("img_p2_1.png"), { timeout: 2000 });
    const saved = blobsSeen[blobsSeen.length - 1];
    expect(saved.size).toBe(PNG.length);
    expect(saved.type).toBe("image/png");
  });
  it("the modal header Download saves the previewed image under its own name", async () => {
    const target = { file: new File([PNG], "single.png", { type: "image/png" }), filename: "single.png" };
    render(<FilePreviewModal target={target} onClose={() => {}} />);
    const btn = await screen.findByRole("button", { name: /^download$/i });
    await act(async () => { fireEvent.click(btn); });
    expect(clicks.map((c) => c.download)).toContain("single.png");
    expect(blobsSeen.at(-1)!.size).toBe(PNG.length);
  });
});
