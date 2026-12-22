import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { unzipSync } from "fflate";
import jpeg from "jpeg-js";
import UPNG from "upng-js";
import { ClientToolWorkspace } from "@/components/tools/client-tool-workspace";
import { OptionsForm, isFieldHidden, serializeOptions } from "@/components/tools/options-form";
import { IMAGE_ENGINES } from "@/tools/client/image";
import { decodeImageEx } from "@/tools/client/image/common";
import { exifOrientation, exifReport } from "@/tools/client/shared/exif";
import { FileOut } from "@/tools/client/shared/report";
import imageSpecs from "@/tools/client/specs/image-tools.json";
import type { OptionField, ToolDetail } from "@/features/catalogs";

vi.mock("@/tools/registry", async () => {
  const actual = await vi.importActual<typeof import("@/tools/registry")>("@/tools/registry");
  return { ...actual, loadClientTool: vi.fn(actual.loadClientTool) };
});

async function fileBytes(out: FileOut): Promise<Uint8Array> {
  return new Uint8Array(await out.blob.arrayBuffer());
}

function opts(values: string[]): Array<{ value: string; label: string }> {
  return values.map((v) => ({ value: v, label: v }));
}

function makePngBytes(w = 24, h = 24, rgba: [number, number, number, number] = [40, 120, 220, 255]): Uint8Array {
  const buf = new Uint8Array(w * h * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = rgba[0];
    buf[i + 1] = rgba[1];
    buf[i + 2] = rgba[2];
    buf[i + 3] = rgba[3];
  }
  return new Uint8Array(UPNG.encode([buf.buffer], w, h, 0));
}

function makeGradientPngBytes(w = 32, h = 16): Uint8Array {
  const buf = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = Math.round((x / (w - 1)) * 255);
      const i = (y * w + x) * 4;
      buf[i] = v;
      buf[i + 1] = v;
      buf[i + 2] = v;
      buf[i + 3] = 255;
    }
  }
  return new Uint8Array(UPNG.encode([buf.buffer], w, h, 0));
}

function pngFile(name: string, w = 24, h = 24, rgba: [number, number, number, number] = [40, 120, 220, 255]): File {
  return new File([makePngBytes(w, h, rgba).slice().buffer], name, { type: "image/png" });
}

function buildExifGpsJpeg(w = 32, h = 20, orient = 1): Uint8Array {
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 120;
    rgba[i + 1] = 160;
    rgba[i + 2] = 200;
    rgba[i + 3] = 255;
  }
  const base = new Uint8Array(jpeg.encode({ data: rgba, width: w, height: h }, 85).data);
  const makeStr = "TestCam\0";
  const ifd0Count = 3;
  const ifd0Start = 8;
  const makeOffset = ifd0Start + 2 + ifd0Count * 12 + 4;
  const gpsStart = makeOffset + makeStr.length;
  const gpsCount = 1;
  const tiffLen = gpsStart + 2 + gpsCount * 12 + 4;
  const payload = new Uint8Array(6 + tiffLen);
  payload.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 0);
  const dv = new DataView(payload.buffer, 6);
  payload[6] = 0x49;
  payload[7] = 0x49;
  dv.setUint16(2, 42, true);
  dv.setUint32(4, 8, true);
  dv.setUint16(ifd0Start, ifd0Count, true);
  const wEntry = (off: number, tag: number, type: number, cnt: number, val: number) => {
    dv.setUint16(off, tag, true);
    dv.setUint16(off + 2, type, true);
    dv.setUint32(off + 4, cnt, true);
    dv.setUint32(off + 8, val, true);
  };
  wEntry(ifd0Start + 2, 0x010f, 2, 8, makeOffset);
  wEntry(ifd0Start + 14, 0x0112, 3, 1, orient);
  wEntry(ifd0Start + 26, 0x8825, 4, 1, gpsStart);
  dv.setUint32(ifd0Start + 38, 0, true);
  for (let i = 0; i < makeStr.length; i++) payload[6 + makeOffset + i] = makeStr.charCodeAt(i);
  dv.setUint16(gpsStart, gpsCount, true);
  dv.setUint16(gpsStart + 2, 0x0001, true);
  dv.setUint16(gpsStart + 4, 2, true);
  dv.setUint32(gpsStart + 6, 2, true);
  payload[6 + gpsStart + 10] = 0x4e;
  payload[6 + gpsStart + 11] = 0x00;
  dv.setUint32(gpsStart + 14, 0, true);

  const app1Len = 2 + payload.length;
  const out = new Uint8Array(base.length + 2 + app1Len);
  out.set(base.subarray(0, 2), 0);
  out[2] = 0xff;
  out[3] = 0xe1;
  out[4] = (app1Len >> 8) & 0xff;
  out[5] = app1Len & 0xff;
  out.set(payload, 6);
  out.set(base.subarray(2), 6 + payload.length);
  return out;
}

describe("curated image-tools & unified image-editor", () => {
  it("image-editor rotates, flips, adjusts brightness/contrast, blurs, pixelates, adds borders, and applies filter presets", async () => {
    const src = pngFile("photo.png", 32, 20, [100, 140, 200, 255]);

    const rotBorder = (await IMAGE_ENGINES["image-editor"]({
      text: "",
      options: { rotate: "90", flip: "horizontal", border_width: 4, border_color: "#ff0000", format: "png" },
      files: [src],
    })) as FileOut;
    const rotDec = await decodeImageEx(await fileBytes(rotBorder), rotBorder.filename);
    expect(rotBorder.filename).toBe("photo-edited.png");
    expect(rotDec.frames[0].width).toBe(20 + 8);
    expect(rotDec.frames[0].height).toBe(32 + 8);
    expect(rotDec.frames[0].rgba[0]).toBe(255);
    expect(rotDec.frames[0].rgba[1]).toBe(0);

    for (const filter of ["grayscale", "bw", "sepia", "invert", "duotone", "vintage", "warm", "cool", "dramatic", "vivid"] as const) {
      const fOut = (await IMAGE_ENGINES["image-editor"]({
        text: "",
        options: {
          filter,
          exposure: 10,
          temperature: 15,
          brightness: 15,
          contrast: 10,
          saturation: -20,
          blur: 2,
          sharpen: 20,
          pixelate: 4,
          vignette: 30,
          noise: 12,
          corner_radius: 4,
          format: "jpg",
          quality: 85,
        },
        files: [src],
      })) as FileOut;
      expect(fOut.filename).toBe("photo-edited.jpg");
      expect((await fileBytes(fOut)).length).toBeGreaterThan(0);
    }

    const expBright = (await IMAGE_ENGINES["image-editor"]({
      text: "",
      options: { exposure: 40, temperature: 30, noise: 10, format: "png" },
      files: [src],
    })) as FileOut;
    const eDec = await decodeImageEx(await fileBytes(expBright), expBright.filename);
    expect(eDec.frames[0].rgba[0]).toBeGreaterThan(100);

    const rounded = (await IMAGE_ENGINES["image-editor"]({
      text: "",
      options: { corner_radius: 10, format: "png" },
      files: [src],
    })) as FileOut;
    const rcDec = await decodeImageEx(await fileBytes(rounded), rounded.filename);
    expect(rcDec.frames[0].rgba[3]).toBe(0); // Top-left corner pixel cropped to transparent

    const gray = (await IMAGE_ENGINES["image-editor"]({
      text: "",
      options: { filter: "grayscale", format: "png" },
      files: [src],
    })) as FileOut;
    const gDec = await decodeImageEx(await fileBytes(gray), gray.filename);
    expect(gDec.frames[0].rgba[0]).toBe(gDec.frames[0].rgba[1]);
    expect(gDec.frames[0].rgba[1]).toBe(gDec.frames[0].rgba[2]);

    const inv = (await IMAGE_ENGINES["image-editor"]({
      text: "",
      options: { filter: "invert", format: "png" },
      files: [src],
    })) as FileOut;
    const iDec = await decodeImageEx(await fileBytes(inv), inv.filename);
    expect(iDec.frames[0].rgba[0]).toBe(155);
    expect(iDec.frames[0].rgba[1]).toBe(115);
    expect(iDec.frames[0].rgba[2]).toBe(55);
  });

  it("png-to-webp, ico-converter, compress-image, and watermark-image keep parity after cleanup", async () => {
    const src = new File([makeGradientPngBytes(40, 40).slice().buffer], "grad.png", { type: "image/png" });
    const lossless = (await IMAGE_ENGINES["png-to-webp"]({ text: "", options: { quality: 10, lossless: true }, files: [src] })) as FileOut;
    expect(lossless.filename).toBe("grad.webp");

    for (const [preset, expectedCount] of [["web", 6], ["classic", 3], ["small", 2], ["large", 3]] as const) {
      const out = (await IMAGE_ENGINES["ico-converter"]({ text: "", options: { sizes: preset }, files: [pngFile("icon.png", 32, 32)] })) as FileOut;
      const b = await fileBytes(out);
      expect(b[4] | (b[5] << 8)).toBe(expectedCount);
    }

    const keepComp = (await IMAGE_ENGINES["compress-image"]({ text: "", options: { format: "keep", quality: 80 }, files: [src] })) as FileOut;
    expect(keepComp.filename.endsWith(".png")).toBe(true);
    expect((await fileBytes(keepComp)).length).toBeLessThanOrEqual(src.size);
    expect(String(keepComp.summary?.summary ?? "")).toMatch(/Saved|Already optimal|From/);

    const largeGrad = new File([makeGradientPngBytes(160, 160).slice().buffer], "photo-grad.png", { type: "image/png" });
    const comp50 = (await IMAGE_ENGINES["compress-image"]({ text: "", options: { format: "keep", quality: 50 }, files: [largeGrad] })) as FileOut;
    const comp50Bytes = await fileBytes(comp50);
    expect(comp50.filename).toBe("photo-grad-compressed.png");
    expect(comp50Bytes.length).toBeLessThan(largeGrad.size);

    const canvas = pngFile("canvas.png", 120, 80, [240, 240, 240, 255]);
    const wm0 = (await IMAGE_ENGINES["watermark-image"]({
      text: "",
      options: { text: "DEMO", size: 15, opacity: 80, angle: 0, color: "#000000", layout: "single", position: "center" },
      files: [canvas],
    })) as FileOut;
    const wmRot = (await IMAGE_ENGINES["watermark-image"]({
      text: "",
      options: { text: "DEMO", size: 15, opacity: 80, angle: -30, color: "#000000", layout: "single", position: "center" },
      files: [canvas],
    })) as FileOut;
    expect(Buffer.from(await fileBytes(wm0)).equals(Buffer.from(await fileBytes(wmRot)))).toBe(false);
  });

  it("OptionsForm hides inactive conditional fields including border_color when border_width=0 and curated specs match 16 curated image tools", () => {
    const specsList = imageSpecs as Array<{ slug: string; definition: { options: OptionField[] } }>;
    expect(specsList).toHaveLength(16);
    expect(specsList.some((t) => t.slug === "image-editor")).toBe(true);

    const resizeFields: OptionField[] = [
      { name: "mode", label: "Resize by", type: "select", default: "pixels", options: opts(["pixels", "percent"]) },
      { name: "width", label: "Width", type: "number", default: 800 },
      { name: "height", label: "Height", type: "number", default: 600 },
      { name: "keep_aspect", label: "Keep aspect", type: "boolean", default: true },
      { name: "percent", label: "Scale (%)", type: "number", default: 50 },
    ];
    expect(isFieldHidden(resizeFields[4], resizeFields, {})).toBe(true);
    expect(isFieldHidden(resizeFields[1], resizeFields, { mode: "percent" })).toBe(true);
    expect(serializeOptions(resizeFields, { mode: "percent", width: 800, percent: 50 })).toEqual({ mode: "percent", percent: 50 });

    const editorFields: OptionField[] = [
      { name: "border_width", label: "Border width (px)", type: "number", default: 0 },
      { name: "border_color", label: "Border colour", type: "color", default: "#ffffff" },
      { name: "format", label: "Format", type: "select", default: "png", options: opts(["png", "jpg"]) },
      { name: "quality", label: "Quality", type: "number", default: 90 },
    ];
    expect(isFieldHidden(editorFields[1], editorFields, {})).toBe(true);
    expect(isFieldHidden(editorFields[1], editorFields, { border_width: 12 })).toBe(false);

    render(<OptionsForm fields={editorFields} values={{ format: "png", quality: 90, border_width: 0 }} onChange={vi.fn()} />);
    expect(screen.queryByLabelText("Quality")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Border colour")).not.toBeInTheDocument();

    const fullEditor = specsList.find((t) => t.slug === "image-editor")!;
    render(<OptionsForm fields={fullEditor.definition.options} values={{ rotate: "0", flip: "none", filter: "none", format: "keep", border_width: 4 }} onChange={vi.fn()} />);
    expect(screen.queryByTestId("opt-more")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Exposure/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Temperature/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Film grain/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Rounded corners/)).toBeInTheDocument();
    expect(screen.getAllByLabelText(/Border colour/).length).toBeGreaterThan(0);
  });

  it("strip-image-metadata losslessly removes EXIF/GPS, handles all formats & orientation 6, and surfaces summary in ClientToolWorkspace", async () => {
    const rawExifJpg = buildExifGpsJpeg(32, 20, 1);
    const jpgFile = new File([rawExifJpg.slice().buffer], "camera.jpg", { type: "image/jpeg" });
    const keepOut = (await IMAGE_ENGINES["strip-image-metadata"]({
      text: "",
      options: { format: "keep", quality: 95 },
      files: [jpgFile],
    })) as FileOut;
    const keepBytes = await fileBytes(keepOut);
    expect(keepOut.filename).toBe("camera-clean.jpg");
    expect(keepBytes.length).toBeLessThan(rawExifJpg.length);
    expect(exifReport(keepBytes).exif.size).toBe(0);
    expect(exifReport(keepBytes).gps.size).toBe(0);
    expect(String(keepOut.summary?.summary ?? "")).toMatch(/Removed .*EXIF.*GPS location/i);

    for (const [format, quality, ext] of [["jpg", 80, ".jpg"], ["png", 95, ".png"], ["webp", 95, ".webp"]] as const) {
      const out = (await IMAGE_ENGINES["strip-image-metadata"]({
        text: "",
        options: { format, quality },
        files: [jpgFile],
      })) as FileOut;
      const bytes = await fileBytes(out);
      expect(out.filename.endsWith(ext)).toBe(true);
      expect(exifReport(bytes).exif.size).toBe(0);
      expect(exifReport(bytes).gps.size).toBe(0);
    }

    const rot6Jpg = buildExifGpsJpeg(32, 20, 6);
    expect(exifOrientation(rot6Jpg)).toBe(6);
    const rotOut = (await IMAGE_ENGINES["strip-image-metadata"]({
      text: "",
      options: { format: "keep", quality: 95 },
      files: [new File([rot6Jpg.slice().buffer], "rot6.jpg", { type: "image/jpeg" })],
    })) as FileOut;
    const rotDec = await decodeImageEx(await fileBytes(rotOut), rotOut.filename);
    expect(rotDec.frames[0].width).toBe(20);
    expect(rotDec.frames[0].height).toBe(32);

    const fixturePath = path.resolve("D:/Development/tool_all/shadowtools/testing/images/image-tools/strip-image-metadata.jpg");
    if (fs.existsSync(fixturePath)) {
      const realBytes = new Uint8Array(fs.readFileSync(fixturePath));
      const realOut = (await IMAGE_ENGINES["strip-image-metadata"]({
        text: "",
        options: { format: "keep", quality: 95 },
        files: [new File([realBytes.slice().buffer], "strip-image-metadata.jpg", { type: "image/jpeg" })],
      })) as FileOut;
      const realClean = await fileBytes(realOut);
      expect(realClean.length).toBeLessThan(realBytes.length);
      expect(exifReport(realClean).exif.size).toBe(0);
      expect(exifReport(realClean).gps.size).toBe(0);
    }

    const stripDetail = {
      tool: {
        id: "strip-image-metadata",
        code: "imgt_052",
        name: "Strip Image Metadata",
        slug: "strip-image-metadata",
        catalogSlug: "image-tools",
        catalogName: "Image Tools",
        status: "READY",
        usable: true,
        strategy: "CLIENT_SIDE",
        engineCode: "strip-image-metadata",
      },
      definition: {
        files: { label: "Images", accept: [".jpg", ".jpeg", ".png", ".webp"], min: 1, max: 20 },
        options: [
          { name: "format", label: "Save as", type: "select", default: "keep", options: opts(["keep", "jpg", "png", "webp"]) },
          { name: "quality", label: "Quality (1-100)", type: "number", min: 1, max: 100, default: 95 },
        ],
        output: "zip",
      },
      canonicalUrl: "https://x.test/strip-image-metadata",
      version: "1",
      related: [],
    } as unknown as ToolDetail;

    const { container } = render(<ClientToolWorkspace detail={stripDetail} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { files: [jpgFile] } });
    });
    const runBtn = await screen.findByRole("button", { name: /^run$/i });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    await act(async () => {
      fireEvent.click(runBtn);
    });
    const row = await screen.findByTestId("client-result-row-0");
    expect(row).toHaveTextContent("camera-clean.jpg");
    expect(row).toHaveTextContent(/Removed .*EXIF.*GPS location/i);
  });

  it("webp-to-png converts single-frame WebP with dimension summary and extracts all animated frames via ImageDecoder", async () => {
    const webpFixturePath = path.resolve("D:/Development/tool_all/shadowtools/testing/images/image-tools/webp-to-png.webp");
    if (fs.existsSync(webpFixturePath)) {
      const wBytes = new Uint8Array(fs.readFileSync(webpFixturePath));
      const wFile = new File([wBytes.slice().buffer], "sample.webp", { type: "image/webp" });
      const firstOut = (await IMAGE_ENGINES["webp-to-png"]({
        text: "",
        options: { frames: "first" },
        files: [wFile],
      })) as FileOut;
      expect(firstOut.filename).toBe("sample.png");
      expect(String(firstOut.summary?.summary ?? "")).toMatch(/\d+×\d+ px/);
    }

    // Minimal RIFF WEBP header for animated WebP detection + mocked ImageDecoder & Canvas2D
    const fakeWebp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x20, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58, 0, 0, 0, 0, 0, 0, 0, 0, 15, 0, 0, 15, 0, 0]);
    const animFile = new File([fakeWebp.slice().buffer], "anim.webp", { type: "image/webp" });
    const g = globalThis as unknown as { ImageDecoder?: unknown };
    const origDecoder = g.ImageDecoder;
    const origGetCtx = HTMLCanvasElement.prototype.getContext;
    let activeColor = 10;

    g.ImageDecoder = class MockImageDecoder {
      tracks = { ready: Promise.resolve(), selectedTrack: { frameCount: 3 } };
      async decode({ frameIndex }: { frameIndex: number }) {
        const c = (frameIndex + 1) * 50;
        return {
          image: {
            displayWidth: 8,
            displayHeight: 8,
            _color: c,
            close: vi.fn(),
          },
        };
      }
      close() {}
    };
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      drawImage: (vf: { _color?: number }) => {
        activeColor = vf._color ?? 10;
      },
      getImageData: () => {
        const data = new Uint8ClampedArray(8 * 8 * 4);
        for (let i = 0; i < data.length; i += 4) {
          data[i] = activeColor;
          data[i + 1] = 100;
          data[i + 2] = 200;
          data[i + 3] = 255;
        }
        return { data };
      },
    })) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    try {
      const zipOut = (await IMAGE_ENGINES["webp-to-png"]({
        text: "",
        options: { frames: "all" },
        files: [animFile],
      })) as FileOut;
      expect(zipOut.filename).toBe("anim-frames.zip");
      expect(String(zipOut.summary?.summary ?? "")).toBe("3 frames");
      const entries = unzipSync(await fileBytes(zipOut));
      expect(Object.keys(entries).sort()).toEqual([
        "anim-frame-001.png",
        "anim-frame-002.png",
        "anim-frame-003.png",
      ]);
    } finally {
      g.ImageDecoder = origDecoder;
      HTMLCanvasElement.prototype.getContext = origGetCtx;
    }
  });
});
