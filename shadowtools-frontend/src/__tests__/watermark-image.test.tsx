import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { encode as encodePng } from "fast-png";
import { ToolAssist } from "@/components/tools/tool-assist";
import { IMAGE_ENGINES } from "@/tools/client/image";
import { decodeImageEx } from "@/tools/client/image/common";
type FileOut = { filename: string; blob: Blob; mime?: string };

function makePngFile(name: string, w = 80, h = 60, rgba: [number, number, number, number] = [235, 240, 248, 255]): File {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgba[0];
    data[i + 1] = rgba[1];
    data[i + 2] = rgba[2];
    data[i + 3] = rgba[3];
  }
  const bytes = encodePng({ width: w, height: h, data, channels: 4, depth: 8 });
  return new File([bytes.slice().buffer], name, { type: "image/png" });
}

async function fileBytes(out: FileOut): Promise<Uint8Array> {
  return new Uint8Array(await out.blob.arrayBuffer());
}

describe("watermark-image styled engine", () => {
  it("applies Center, Tiled, Stamp, Band, and Edge presets with offsets, fonts, outline, and output formats", async () => {
    const src = makePngFile("photo.png", 96, 72);
    const baseBytes = new Uint8Array(await src.arrayBuffer());

    for (const [style, format, ext] of [
      ["diagonal", "png", "png"],
      ["tiled", "png", "png"],
      ["tiled-stagger", "jpg", "jpg"],
      ["stamp-red", "png", "png"],
      ["ribbon", "png", "png"],
      ["banner", "webp", "webp"],
    ] as const) {
      const out = (await IMAGE_ENGINES["watermark-image"]({
        text: "",
        options: {
          text: "BRAND",
          style,
          font: "serif",
          size: 14,
          opacity: 55,
          color: "#dc2626",
          offset_x: 10,
          offset_y: -8,
          shadow: true,
          outline: true,
          outline_color: "#000000",
          format,
          quality: 88,
        },
        files: [src],
      })) as FileOut;

      expect(out.filename).toBe(`photo-watermarked.${ext}`);
      const bytes = await fileBytes(out);
      expect(bytes.length).toBeGreaterThan(0);
      expect(Buffer.from(bytes).equals(Buffer.from(baseBytes))).toBe(false);
    }

    const stamp = (await IMAGE_ENGINES["watermark-image"]({
      text: "",
      options: { text: "PAID", style: "stamp-red", color: "#dc2626", opacity: 80, size: 18, format: "png" },
      files: [src],
    })) as FileOut;
    const dec = await decodeImageEx(await fileBytes(stamp), stamp.filename);
    // At least some pixels should have changed to red-ish watermark ink
    let hasRedInk = false;
    for (let i = 0; i < dec.frames[0].rgba.length; i += 4) {
      if (dec.frames[0].rgba[i] < 230 && dec.frames[0].rgba[i + 2] < 200) {
        hasRedInk = true;
        break;
      }
    }
    expect(hasRedInk).toBe(true);
  });

  it("supports apply_to=current (Only this image) vs apply_to=all (Apply to all)", async () => {
    const f1 = makePngFile("first.png", 64, 48);
    const f2 = makePngFile("second.png", 64, 48);

    const onlySecond = (await IMAGE_ENGINES["watermark-image"]({
      text: "",
      options: { text: "BRAND", style: "diagonal", apply_to: "current", target_index: 1, format: "png" },
      files: [f1, f2],
    })) as FileOut;
    expect(onlySecond.filename).toBe("second-watermarked.png");

    const allZip = (await IMAGE_ENGINES["watermark-image"]({
      text: "",
      options: { text: "BRAND", style: "diagonal", apply_to: "all", format: "png" },
      files: [f1, f2],
    })) as FileOut;
    expect(allZip.filename).toBe("watermarked-images.zip");
  });
});

describe("ImageWatermarkAssist UI under StrictMode", () => {
  const revoked: string[] = [];
  let seq = 0;
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    revoked.length = 0;
    seq = 0;
    URL.createObjectURL = vi.fn(() => `blob:wm-live-${++seq}`);
    URL.revokeObjectURL = vi.fn((u: string) => {
      revoked.push(u);
    });
  });

  afterEach(() => {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  });

  it("keeps active preview URL, uses select-only mode (no card gallery), applies style changes, and supports grid, pills, +15° rotate, and reset", () => {
    const f1 = makePngFile("img-one.png");
    const f2 = makePngFile("img-two.png");
    const onChange = vi.fn();
    const baseValues = {
      text: "CONFIDENTIAL",
      style: "diagonal",
      font: "sans",
      size: 10,
      opacity: 35,
      color: "#64748b",
      angle: 45,
      offset_x: 12,
      offset_y: -6,
      shadow: true,
      outline: false,
    };

    const { rerender } = render(
      <StrictMode>
        <ToolAssist slug="watermark-image" files={[f1, f2]} values={baseValues} onChange={onChange} />
      </StrictMode>,
    );

    const img = screen.getByAltText("Preview") as HTMLImageElement;
    const src = img.getAttribute("src");
    expect(src).toMatch(/^blob:wm-live-\d+$/);
    expect(revoked).not.toContain(src);

    // Style cards must NOT render; style is selected via the Options dropdown
    expect(screen.queryByTestId("watermark-style-picker")).not.toBeInTheDocument();

    expect(screen.getByTestId("wm-file-switcher")).toBeInTheDocument();
    expect(screen.getByTestId("wm-file-pill-0")).toHaveTextContent("img-one.png");
    expect(screen.getByTestId("wm-file-pill-1")).toHaveTextContent("img-two.png");
    expect(screen.getByTestId("wm-apply-all")).toBeInTheDocument();
    expect(screen.getByTestId("wm-only-current")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("wm-only-current"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ apply_to: "current", target_index: 0 }));

    fireEvent.click(screen.getByTestId("wm-apply-all"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ apply_to: "all" }));
    expect(screen.getByTestId("wm-drag-box")).toBeInTheDocument();
    expect(screen.getByTestId("wm-resize-handle")).toBeInTheDocument();
    expect(screen.getByTestId("wm-rotate-handle")).toBeInTheDocument();

    // Grid toggle shows 3x3 alignment overlay
    expect(screen.queryByTestId("wm-grid-overlay")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("wm-grid-toggle"));
    expect(screen.getByTestId("wm-grid-overlay")).toBeInTheDocument();

    // Changing style via the dropdown applies style angle, opacity, colour, and resets offset
    rerender(
      <StrictMode>
        <ToolAssist
          slug="watermark-image"
          files={[f1, f2]}
          values={{ ...baseValues, style: "stamp-red" }}
          onChange={onChange}
        />
      </StrictMode>,
    );
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        style: "stamp-red",
        angle: 18,
        opacity: 60,
        color: "#dc2626",
        offset_x: 0,
        offset_y: 0,
      }),
    );

    // +15° rotate button increments angle
    fireEvent.click(screen.getByTestId("wm-rotate-15"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ angle: 60 }));

    // Reset position clears offset_x / offset_y
    fireEvent.click(screen.getByTestId("wm-reset-pos"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ offset_x: 0, offset_y: 0 }));
  });
});
