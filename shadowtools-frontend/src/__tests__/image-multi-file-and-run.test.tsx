import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { unzipSync } from "fflate";
import UPNG from "upng-js";
import { ClientToolWorkspace } from "@/components/tools/client-tool-workspace";
import { IMAGE_ENGINES } from "@/tools/client/image";
import { FileOut, TextOut } from "@/tools/client/shared/report";
import { loadClientTool } from "@/tools/registry";
import type { OptionField, ToolDetail } from "@/types/catalog";
import type { ClientTool } from "@/tools/types";

vi.mock("@/tools/registry", async () => {
  const actual = await vi.importActual<typeof import("@/tools/registry")>("@/tools/registry");
  return { ...actual, loadClientTool: vi.fn(actual.loadClientTool) };
});

function makePngBytes(w = 18, h = 18, rgba: [number, number, number, number] = [37, 99, 235, 255]): Uint8Array {
  const buf = new Uint8Array(w * h * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = rgba[0]; buf[i + 1] = rgba[1]; buf[i + 2] = rgba[2]; buf[i + 3] = rgba[3];
  }
  return new Uint8Array(UPNG.encode([buf.buffer], w, h, 0));
}

function pngFile(name: string, w = 18, h = 18): File {
  return new File([makePngBytes(w, h).slice().buffer], name, { type: "image/png" });
}

function corruptJpg(name = "corrupt.jpg"): File {
  return new File([new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0x11, 0x22])], name, { type: "image/jpeg" });
}

function imgDetail(slug: string, options: OptionField[] = [], max = 20): ToolDetail {
  return {
    tool: { id: slug, code: slug, name: slug, slug, categorySlug: "image-tools", categoryName: "Image Tools", status: "READY", usable: true, strategy: "CLIENT_SIDE", engineCode: slug },
    definition: {
      files: { label: "Image", accept: [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".gif"], min: 1, max },
      options,
      output: "zip",
    },
    canonicalUrl: `https://x.test/${slug}`,
    version: "1",
    related: [],
  } as unknown as ToolDetail;
}

describe("Task 1: ClientToolWorkspace Run lifecycle & stale banner", () => {
  const scrollSpy = vi.fn();
  const realRaf = window.requestAnimationFrame;

  beforeEach(() => {
    scrollSpy.mockClear();
    HTMLElement.prototype.scrollIntoView = scrollSpy;
    window.requestAnimationFrame = (cb) => {
      cb(0);
      return 1;
    };
    if (!URL.createObjectURL) URL.createObjectURL = vi.fn(() => "blob:mock");
    if (!URL.revokeObjectURL) URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    window.requestAnimationFrame = realRaf;
    vi.clearAllMocks();
  });

  it("never auto-runs on file upload, disables Run when invalid, shows spinner + Done in + scroll, refreshes on re-Run, and flags stale changes", async () => {
    let resolveRun!: (v: Awaited<ReturnType<ClientTool["run"]>>) => void;
    const runSpy = vi.fn<ClientTool["run"]>(() => new Promise((res) => { resolveRun = res; }));
    const mockEngine: ClientTool = {
      engineCode: "resize-image",
      hideTextInput: true,
      outputLabel: "Result",
      run: runSpy,
    };
    vi.mocked(loadClientTool).mockResolvedValueOnce(mockEngine);

    const { container } = render(
      <ClientToolWorkspace
        detail={imgDetail("resize-image", [{ name: "width", label: "Width", type: "number", default: 400, min: 1, max: 5000 }])}
      />,
    );

    const runBtn = await screen.findByRole("button", { name: /^run$/i });
    expect(runBtn).toBeDisabled();
    expect(screen.getByTestId("submit-hint")).toHaveTextContent(/select/i);

    const input = container.querySelector("input[type=file]") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [pngFile("a.png")] } });
    expect(await screen.findByText("a.png")).toBeInTheDocument();
    expect(runSpy).not.toHaveBeenCalled();

    await waitFor(() => expect(runBtn).toBeEnabled());
    fireEvent.click(runBtn);
    await waitFor(() => expect(runSpy).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("progressbar")).toBeInTheDocument();

    await act(async () => {
      resolveRun({ file: { name: "a-resized.png", content: new Blob([makePngBytes().slice().buffer], { type: "image/png" }), mime: "image/png" } });
    });

    expect(await screen.findByTestId("done-in-badge")).toHaveTextContent(/Done in .* s/);
    expect(scrollSpy).toHaveBeenCalledTimes(1);

    // Changing an option flags stale banner instead of leaving silent old result
    fireEvent.change(document.getElementById("opt-width")!, { target: { value: "600" } });
    expect(screen.getByTestId("stale-result-banner")).toHaveTextContent("Settings changed. Run again to update.");

    // Invalid option disables Run and explains why
    fireEvent.change(document.getElementById("opt-width")!, { target: { value: "0" } });
    expect(runBtn).toBeDisabled();
    expect(screen.getByTestId("submit-hint")).toHaveTextContent(/at least 1/i);

    // Fix option and click Run again -> spinner + refreshed result + scrolls again
    fireEvent.change(document.getElementById("opt-width")!, { target: { value: "600" } });
    expect(runBtn).toBeEnabled();
    fireEvent.click(runBtn);
    await waitFor(() => expect(runSpy).toHaveBeenCalledTimes(2));
    await act(async () => {
      resolveRun({ file: { name: "a-resized.png", content: new Blob([makePngBytes().slice().buffer], { type: "image/png" }), mime: "image/png" } });
    });
    expect(screen.queryByTestId("stale-result-banner")).toBeNull();
    expect(scrollSpy).toHaveBeenCalledTimes(2);
  });

  it("keeps liveRun text tools updating automatically without requiring Run", async () => {
    const liveSpy = vi.fn<ClientTool["run"]>(({ text }) => ({ text: text.toUpperCase() }));
    vi.mocked(loadClientTool).mockResolvedValueOnce({
      engineCode: "live-upper",
      liveRun: true,
      run: liveSpy,
    });
    render(<ClientToolWorkspace detail={{ tool: { id: "x", code: "x", name: "Live", slug: "live-upper", categorySlug: "text-tools", categoryName: "Text", status: "READY", usable: true, strategy: "CLIENT_SIDE", engineCode: "live-upper" }, definition: { files: null, options: [], output: "text" }, canonicalUrl: "x", version: "1", related: [] } as unknown as ToolDetail} />);
    const ta = await screen.findByLabelText("Input");
    fireEvent.change(ta, { target: { value: "hello" } });
    await waitFor(() => expect(liveSpy).toHaveBeenCalled(), { timeout: 1000 });
    expect(screen.queryByRole("button", { name: /^run$/i })).toBeNull();
  });
});

describe("Task 2: All 8 newly multi-file image engines (1, 3, and mixed good/bad files)", () => {
  const binaryEight = ["resize-image", "crop-image", "blur-image-region", "split-image-grid", "favicon-generator"] as const;
  const textEight = ["image-to-base64", "image-metadata-viewer", "color-palette-extractor"] as const;

  it.each(binaryEight)("%s supports 1 file, 3 files (ZIP), and mixed good+corrupt batches", async (slug) => {
    const fn = IMAGE_ENGINES[slug];
    const opts = slug === "crop-image" ? { x: 0, y: 0, width: 10, height: 10 } : slug === "split-image-grid" ? { columns: 2, rows: 2 } : {};

    // 1 file: legacy single-file contract preserved (no batchItems)
    const one = (await fn({ text: "", options: opts, files: [pngFile("one.png")] })) as FileOut;
    expect(one).toBeInstanceOf(FileOut);
    expect(one.batchItems).toBeUndefined();
    if (slug === "split-image-grid") expect(one.filename).toBe("image-pieces.zip");
    if (slug === "favicon-generator") expect(one.filename).toBe("favicons.zip");

    // 3 files: 3 batchItems, valid ZIP (folder per input for split-image-grid & favicon-generator)
    const three = (await fn({ text: "", options: opts, files: [pngFile("a.png"), pngFile("b.png"), pngFile("c.png")] })) as FileOut;
    expect(three.batchItems).toHaveLength(3);
    expect(three.batchItems!.every((r) => r.status === "ok" && r.blob && (r.sizeBytes ?? 0) > 0)).toBe(true);
    const entries = unzipSync(new Uint8Array(await three.blob.arrayBuffer()));
    const names = Object.keys(entries);
    if (slug === "split-image-grid" || slug === "favicon-generator") {
      expect(names.some((n) => n.startsWith("a/"))).toBe(true);
      expect(names.some((n) => n.startsWith("b/"))).toBe(true);
      expect(names.some((n) => n.startsWith("c/"))).toBe(true);
    } else {
      expect(names).toHaveLength(3);
    }

    // Mixed good + corrupt: preserves upload order, keeps good files, records clear error on corrupt
    const mixed = (await fn({ text: "", options: opts, files: [pngFile("ok1.png"), corruptJpg("bad.jpg"), pngFile("ok2.png")] })) as FileOut;
    expect(mixed.batchItems?.map((r) => r.status)).toEqual(["ok", "error", "ok"]);
    expect(mixed.batchItems![1].input).toBe("bad.jpg");
    expect(mixed.batchItems![1].error).toBeTruthy();
  });

  it.each(textEight)("%s supports 1 file, 3 files (sections / JSON array), and mixed good+corrupt", async (slug) => {
    const fn = IMAGE_ENGINES[slug];

    // 1 file
    const one = (await fn({ text: "", options: {}, files: [pngFile("one.png")] })) as TextOut;
    expect(one).toBeInstanceOf(TextOut);
    expect(one.batchItems).toBeUndefined();

    // 3 files
    const three = (await fn({ text: "", options: {}, files: [pngFile("a.png"), pngFile("b.png"), pngFile("c.png")] })) as TextOut;
    expect(three.batchItems).toHaveLength(3);
    expect(three.batchItems!.every((r) => r.status === "ok")).toBe(true);
    if (slug === "image-to-base64") {
      expect(three.text).toContain("=== a.png ===");
      expect(three.text).toContain("=== b.png ===");
      expect(three.text).toContain("=== c.png ===");
    } else {
      const parsed = JSON.parse(three.text) as Array<{ file: string }>;
      expect(parsed.map((x) => x.file)).toEqual(["a.png", "b.png", "c.png"]);
    }

    // Mixed good + corrupt
    const mixed = (await fn({ text: "", options: {}, files: [pngFile("good.png"), corruptJpg("corrupt.jpg"), pngFile("good2.png")] })) as TextOut;
    expect(mixed.batchItems?.map((r) => r.status)).toEqual(["ok", "error", "ok"]);
    expect(mixed.batchItems![1].error).toBeTruthy();
  });
});

describe("Task 2.3 & 2.4: Grouped Results UI with Preview, Download, ZIP, and red error rows", () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    if (!URL.createObjectURL) URL.createObjectURL = vi.fn(() => "blob:mock");
    if (!URL.revokeObjectURL) URL.revokeObjectURL = vi.fn();
  });

  it("renders per-file result rows, red error row for corrupt file, ZIP download, and opens FilePreviewModal", async () => {
    const actualLoad = (await vi.importActual<typeof import("@/tools/registry")>("@/tools/registry")).loadClientTool;
    vi.mocked(loadClientTool).mockImplementation((code) => actualLoad(code));

    const { container } = render(
      <ClientToolWorkspace
        detail={imgDetail("resize-image", [{ name: "width", label: "Width", type: "number", default: 12, min: 1, max: 5000 }])}
      />,
    );
    const runBtn = await screen.findByRole("button", { name: /^run$/i });
    const input = container.querySelector("input[type=file]") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [pngFile("first.png"), corruptJpg("corrupt.jpg"), pngFile("third.png")] } });

    await waitFor(() => expect(runBtn).toBeEnabled());
    fireEvent.click(runBtn);

    const results = await screen.findByTestId("client-batch-results");
    expect(results).toHaveTextContent("Ready (3 results)");
    expect(screen.getByTestId("client-result-row-0")).toHaveTextContent("first-resized.png");
    expect(screen.getByTestId("client-result-row-1")).toHaveTextContent("corrupt.jpg");
    expect(screen.getByTestId("client-result-row-1").className).toContain("destructive");
    expect(screen.getByTestId("client-result-row-2")).toHaveTextContent("third-resized.png");
    expect(screen.getByRole("button", { name: /Download all \(2\) \(\.zip\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("client-result-preview-0"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
