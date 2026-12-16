import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { encode as encodePng } from "fast-png";
import { ToolAssist } from "@/components/tools/tool-assist";
import { IMAGE_ENGINES } from "@/tools/client/image";
import { decodeImageEx } from "@/tools/client/image/common";
import { computeResizeTarget } from "@/tools/client/image/transform";

type FileOut = { filename: string; blob: Blob; mime?: string };

function makePngFile(name: string, w = 80, h = 40): File {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 90;
    data[i + 1] = 150;
    data[i + 2] = 220;
    data[i + 3] = 255;
  }
  const bytes = encodePng({ width: w, height: h, data, channels: 4, depth: 8 });
  return new File([bytes.slice().buffer], name, { type: "image/png" });
}

describe("resize-image engine & computeResizeTarget", () => {
  it("respects no_upscale in pixels and percent modes and supports keep_aspect=false", async () => {
    expect(computeResizeTarget(80, 40, { mode: "pixels", width: 200, no_upscale: true })).toEqual([80, 40]);
    expect(computeResizeTarget(80, 40, { mode: "percent", percent: 200, no_upscale: true })).toEqual([80, 40]);
    expect(computeResizeTarget(80, 40, { mode: "pixels", width: 200, keep_aspect: true, no_upscale: false })).toEqual([200, 100]);
    expect(computeResizeTarget(80, 40, { mode: "pixels", width: 60, height: 60, keep_aspect: false })).toEqual([60, 60]);

    const src = makePngFile("small.png", 40, 20);
    const capped = (await IMAGE_ENGINES["resize-image"]({
      text: "",
      options: { mode: "pixels", width: 100, keep_aspect: true, no_upscale: true },
      files: [src],
    })) as FileOut;
    const dec = await decodeImageEx(new Uint8Array(await capped.blob.arrayBuffer()), capped.filename);
    expect(dec.frames[0].width).toBe(40);
    expect(dec.frames[0].height).toBe(20);
  });
});

describe("ImageResizeAssist UI under StrictMode", () => {
  const revoked: string[] = [];
  let seq = 0;
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    revoked.length = 0;
    seq = 0;
    URL.createObjectURL = vi.fn(() => `blob:rs-live-${++seq}`);
    URL.revokeObjectURL = vi.fn((u: string) => {
      revoked.push(u);
    });
  });

  afterEach(() => {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  });

  it("keeps active preview URL, supports presets, aspect lock toggle, multi-file pills, and renders drag handles", () => {
    const f1 = makePngFile("photo-a.png");
    const f2 = makePngFile("photo-b.png");
    const onChange = vi.fn();

    render(
      <StrictMode>
        <ToolAssist
          slug="resize-image"
          files={[f1, f2]}
          values={{ mode: "pixels", width: 400, keep_aspect: true, no_upscale: false }}
          onChange={onChange}
        />
      </StrictMode>,
    );

    const img = screen.getByAltText("Image to resize") as HTMLImageElement;
    const src = img.getAttribute("src");
    expect(src).toMatch(/^blob:rs-live-\d+$/);
    expect(revoked).not.toContain(src);

    expect(screen.getByTestId("resize-file-switcher")).toBeInTheDocument();
    expect(screen.getByTestId("resize-file-pill-0")).toHaveTextContent("photo-a.png");
    expect(screen.getByTestId("resize-file-pill-1")).toHaveTextContent("photo-b.png");
    expect(screen.getByTestId("resize-handle-se")).toBeInTheDocument();
    expect(screen.getByTestId("resize-handle-e")).toBeInTheDocument();
    expect(screen.getByTestId("resize-handle-s")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("resize-preset-50"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ width: 400, height: 300 }));

    fireEvent.click(screen.getByTestId("resize-lock-aspect"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ keep_aspect: false }));

    fireEvent.click(screen.getByTestId("resize-reset"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ width: undefined, height: undefined, percent: undefined }));
  });
});
