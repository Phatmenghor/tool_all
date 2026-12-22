import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { unzipSync } from "fflate";
import UPNG from "upng-js";
import { ClientToolWorkspace } from "@/components/tools/client-tool-workspace";
import { IMAGE_ENGINES } from "@/tools/client/image";
import { FileOut, TextOut } from "@/tools/client/shared/report";
import { loadClientTool } from "@/tools/registry";
import type { OptionField, ToolDetail } from "@/features/catalogs";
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
    tool: { id: slug, code: slug, name: slug, slug, catalogSlug: "image-tools", catalogName: "Image Tools", status: "READY", usable: true, strategy: "CLIENT_SIDE", engineCode: slug },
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
    const runSpy = vi.fn<ClientTool["run"]>(
      ({ onProgress }) =>
        new Promise((res) => {
          onProgress?.(55, "5 / 9");
          resolveRun = res;
        }),
    );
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
    expect(runBtn).toHaveTextContent("Processing…");
    expect(runBtn).not.toHaveTextContent(/%/);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.getByTestId("activity-progress")).toHaveTextContent("55%");
    expect(screen.getByTestId("activity-progress-detail")).toHaveTextContent("5 / 9");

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
    render(<ClientToolWorkspace detail={{ tool: { id: "x", code: "x", name: "Live", slug: "live-upper", catalogSlug: "text-tools", catalogName: "Text", status: "READY", usable: true, strategy: "CLIENT_SIDE", engineCode: "live-upper" }, definition: { files: null, options: [], output: "text" }, canonicalUrl: "x", version: "1", related: [] } as unknown as ToolDetail} />);
    const ta = await screen.findByLabelText("Input");
    fireEvent.change(ta, { target: { value: "hello" } });
    await waitFor(() => expect(liveSpy).toHaveBeenCalled(), { timeout: 1000 });
    expect(screen.queryByRole("button", { name: /^run$/i })).toBeNull();
  });
});

describe("Task 2: Multi-file image engines (1, 3, and mixed good/bad files)", () => {
  const multiFileFive = ["resize-image", "crop-image", "compress-image", "image-editor", "strip-image-metadata"] as const;

  it.each(multiFileFive)("%s supports 1 file, 3 files (ZIP), and mixed good+corrupt batches", async (slug) => {
    const fn = IMAGE_ENGINES[slug];
    const opts = slug === "crop-image" ? { x: 0, y: 0, width: 10, height: 10 } : {};

    // 1 file: legacy single-file contract preserved (no batchItems)
    const one = (await fn({ text: "", options: opts, files: [pngFile("one.png")] })) as FileOut;
    expect(one).toBeInstanceOf(FileOut);
    expect(one.batchItems).toBeUndefined();

    // 3 files: 3 batchItems, valid ZIP
    const three = (await fn({ text: "", options: opts, files: [pngFile("a.png"), pngFile("b.png"), pngFile("c.png")] })) as FileOut;
    expect(three.batchItems).toHaveLength(3);
    expect(three.batchItems!.every((r) => r.status === "ok" && r.blob && (r.sizeBytes ?? 0) > 0)).toBe(true);
    const entries = unzipSync(new Uint8Array(await three.blob.arrayBuffer()));
    expect(Object.keys(entries)).toHaveLength(3);

    // Mixed good + corrupt: preserves upload order, keeps good files, records clear error on corrupt
    const mixed = (await fn({ text: "", options: opts, files: [pngFile("ok1.png"), corruptJpg("bad.jpg"), pngFile("ok2.png")] })) as FileOut;
    expect(mixed.batchItems?.map((r) => r.status)).toEqual(["ok", "error", "ok"]);
    expect(mixed.batchItems![1].input).toBe("bad.jpg");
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

  it("image-collage-maker handles columns=0 automatic grid, mode=fit/fill, transparent=true, and cell_size > 1200", async () => {
    // 6 images with columns=0 -> round(sqrt(6) + 0.3) = 3 columns x 2 rows
    const sixFiles = Array.from({ length: 6 }, (_, i) => pngFile(`p${i + 1}.png`, 20, 10));
    const autoOut = (await IMAGE_ENGINES["image-collage-maker"]({
      text: "",
      options: { columns: 0, cell_size: 200, gap: 10, mode: "fill", background: "#ffffff", transparent: false, format: "png" },
      files: sixFiles,
    })) as FileOut;
    const autoDec = UPNG.decode(new Uint8Array(await autoOut.blob.arrayBuffer()));
    expect(autoDec.width).toBe(3 * 200 + 4 * 10);
    expect(autoDec.height).toBe(2 * 200 + 3 * 10);

    // Wide 40x10 red images with mode="fit" + transparent=true -> top-left gap corner is alpha 0 and top of cell (above 10px bar) stays transparent
    const widePng = (name: string) => {
      const w = 40;
      const h = 10;
      const buf = new Uint8Array(w * h * 4);
      for (let i = 0; i < buf.length; i += 4) {
        buf[i] = 220; buf[i + 1] = 38; buf[i + 2] = 38; buf[i + 3] = 255;
      }
      return new File([new Uint8Array(UPNG.encode([buf.buffer], w, h, 0)).slice().buffer], name, { type: "image/png" });
    };
    const fitOut = (await IMAGE_ENGINES["image-collage-maker"]({
      text: "",
      options: { columns: 2, cell_size: 80, gap: 10, mode: "fit", background: "#ffffff", transparent: true, format: "png" },
      files: [widePng("w1.png"), widePng("w2.png")],
    })) as FileOut;
    const fitDec = UPNG.decode(new Uint8Array(await fitOut.blob.arrayBuffer()));
    const fitRgba = new Uint8Array(UPNG.toRGBA8(fitDec)[0]);
    expect(fitDec.width).toBe(2 * 80 + 3 * 10);
    expect(fitDec.height).toBe(1 * 80 + 2 * 10);
    // Corner pixel (0,0) in transparent gap has alpha = 0
    expect(fitRgba[3]).toBe(0);
    // Inside first cell at top-middle (x=50, y=12): scaled height of 40x10 in 80x80 is 20px centered at y=30..50, so y=12 stays transparent (not cropped/filled)
    const topCellIdx = (12 * fitDec.width + 50) * 4;
    expect(fitRgba[topCellIdx + 3]).toBe(0);
    // Center of first cell (x=50, y=50) is opaque red
    const midCellIdx = (50 * fitDec.width + 50) * 4;
    expect(fitRgba[midCellIdx]).toBeGreaterThan(200);
    expect(fitRgba[midCellIdx + 3]).toBe(255);

    // cell_size > 1200 (e.g. 1500) is no longer silently clamped to 1200
    const bigOut = (await IMAGE_ENGINES["image-collage-maker"]({
      text: "",
      options: { columns: 2, cell_size: 1500, gap: 0, mode: "fill", transparent: false, format: "png" },
      files: [pngFile("b1.png", 10, 10), pngFile("b2.png", 10, 10)],
    })) as FileOut;
    const bigDec = UPNG.decode(new Uint8Array(await bigOut.blob.arrayBuffer()));
    expect(bigDec.width).toBe(3000);
    expect(bigDec.height).toBe(1500);
  });
});
