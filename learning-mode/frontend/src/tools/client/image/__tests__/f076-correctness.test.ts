import { createCanvas, Image as CanvasImage, ImageData, loadImage } from "@napi-rs/canvas";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import { loadCategoryTool } from "@/tools/client";
import * as canvasTools from "../../shared/img-canvas";

const red = [216, 28, 40];
const blue = [21, 61, 230];
const black = [0, 0, 0];

async function tile(width: number, height: number, colorAt: (x: number, y: number) => number[], format: "png" | "jpeg" | "webp" = "png") {
  const rgb = Buffer.from(Array.from({ length: width * height }, (_, i) => colorAt(i % width, Math.floor(i / width))).flat());
  const bytes = await sharp(rgb, { raw: { width, height, channels: 3 } })
    .toFormat(format, { quality: 100, chromaSubsampling: "4:4:4", lossless: true, compressionLevel: 0 })
    .toBuffer();
  return new File([Uint8Array.from(bytes)], `tile.${format}`);
}

async function output(slug: string, files: File[], options: Record<string, unknown> = {}) {
  const tool = await loadCategoryTool("image-tools", slug);
  const result = await tool.run({ text: "", files, options });
  if (!(result.file?.content instanceof Blob)) throw new Error(`Missing file output for ${slug}`);
  return Buffer.from(await result.file.content.arrayBuffer());
}

async function assertPixels(
  bytes: Buffer,
  format: string,
  width: number,
  height: number,
  colorAt: (x: number, y: number) => number[],
  tolerance = 0,
) {
  const image = sharp(bytes);
  expect(await image.metadata()).toMatchObject({ format, width, height });
  const rgb = await image.removeAlpha().raw().toBuffer();
  const target = Buffer.from(Array.from({ length: width * height }, (_, i) => colorAt(i % width, Math.floor(i / width))).flat());
  if (tolerance === 0) {
    expect(rgb).toEqual(target);
  } else {
    const error = rgb.reduce((max, value, i) => Math.max(max, Math.abs(value - target[i])), 0);
    expect(error).toBeLessThanOrEqual(tolerance);
  }
}

// Supply only the platform drawing/codec API. The pixels are checked through sharp (libvips).
function useNativeCanvas() {
  vi.stubGlobal("ImageData", ImageData);
  vi.spyOn(canvasTools, "tryCanvas2d").mockImplementation((width, height) => {
    const canvas = createCanvas(width, height);
    return { canvas, ctx: canvas.getContext("2d") } as unknown as NonNullable<ReturnType<typeof canvasTools.tryCanvas2d>>;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ["jpg-to-png", "jpeg", "png", 4],
  ["jpg-to-webp", "jpeg", "webp", 10],
  ["png-to-jpg", "png", "jpeg", 8],
  ["png-to-webp", "png", "webp", 10],
  ["webp-to-jpg", "webp", "jpeg", 8],
  ["webp-to-png", "webp", "png", 0],
] as const)("%s preserves all pixels of a two-color fixture within its codec tolerance", async (slug, from, to, tolerance) => {
  if (from === "webp" || to === "webp") useNativeCanvas();
  if (from === "webp") {
    vi.stubGlobal("createImageBitmap", async (blob: Blob) => {
      const image = await loadImage(Buffer.from(await blob.arrayBuffer()));
      return Object.assign(image, { close() {} });
    });
  }
  const pattern = (x: number) => (x < 16 ? red : blue);
  const file = await tile(32, 16, pattern, from);
  await assertPixels(await output(slug, [file], { quality: 100 }), to, 32, 16, pattern, tolerance);
});

it("crop-image selects and retains exactly the requested nonuniform pixels", async () => {
  const file = await tile(8, 6, (x, y) => [x * 20, y * 30, 19]);
  const bytes = await output("crop-image", [file], { unit: "pixels", x: 3, y: 2, width: 4, height: 3 });
  await assertPixels(bytes, "png", 4, 3, (x, y) => [60 + x * 20, 60 + y * 30, 19]);
});

it("image-editor rotates an asymmetric pixel matrix clockwise", async () => {
  const file = await tile(3, 2, (x, y) => [(y * 3 + x + 1) * 20, 30, 40]);
  const rotated = [
    [80, 20],
    [100, 40],
    [120, 60],
  ];
  await assertPixels(await output("image-editor", [file], { rotate: "90" }), "png", 2, 3, (x, y) => [rotated[y][x], 30, 40]);
});

it.each([
  ["resize-image", { mode: "pixels", width: 16 }],
  ["compress-image", { max_width: 16, quality: 100 }],
] as const)("%s halves dimensions and preserves aligned color blocks", async (slug, options) => {
  const file = await tile(32, 16, (x) => (x < 16 ? red : blue));
  const bytes = await output(slug, [file], options);
  await assertPixels(bytes, "png", 16, 8, (x) => (x < 8 ? red : blue));
  if (slug === "compress-image") expect(bytes.length).toBeLessThan(file.size);
});

it("image-collage-maker centers the fitted tiles and paints the complete gap and padding", async () => {
  const files = [await tile(4, 2, () => red), await tile(4, 2, () => blue)];
  const bytes = await output("image-collage-maker", files, {
    columns: 2,
    cell_size: 4,
    gap: 1,
    mode: "fit",
    format: "png",
    background: "#000000",
  });
  await assertPixels(bytes, "png", 11, 6, (x, y) => {
    if (y < 2 || y > 3) return black;
    if (x >= 1 && x <= 4) return red;
    return x >= 6 && x <= 9 ? blue : black;
  });
});

it("ico-converter writes two contiguous PNG images with matching directory dimensions and colors", async () => {
  const file = await tile(32, 32, (x) => (x < 16 ? red : blue));
  const bytes = await output("ico-converter", [file], { sizes: "small" });
  expect([...bytes.subarray(0, 6)]).toEqual([0, 0, 1, 0, 2, 0]);
  let next = 38;
  for (const [entry, size] of [
    [6, 16],
    [22, 32],
  ]) {
    expect([...bytes.subarray(entry, entry + 2)]).toEqual([size, size]);
    const length = bytes.readUInt32LE(entry + 8);
    const offset = bytes.readUInt32LE(entry + 12);
    expect(offset).toBe(next);
    next = offset + length;
    await assertPixels(bytes.subarray(offset, next), "png", size, size, (x) => (x < size / 2 ? red : blue));
  }
  expect(next).toBe(bytes.length);
});

it("strip-image-metadata removes EXIF and XMP without changing the JPEG pixels", async () => {
  const file = await tile(32, 16, (x) => (x < 16 ? red : blue), "jpeg");
  const tagged = await sharp(Buffer.from(await file.arrayBuffer()))
    .withExif({ IFD0: { Artist: "Fixture Author" } })
    .withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/"><test>Fixture Note</test></x:xmpmeta>')
    .jpeg({ quality: 100 })
    .toBuffer();
  expect((await sharp(tagged).metadata()).exif?.length).toBeGreaterThan(0);
  expect((await sharp(tagged).metadata()).xmp?.length).toBeGreaterThan(0);
  const bytes = await output("strip-image-metadata", [new File([Uint8Array.from(tagged)], "tagged.jpg")]);
  const clean = sharp(bytes);
  expect(await clean.metadata()).toMatchObject({ format: "jpeg", width: 32, height: 16 });
  expect((await clean.metadata()).exif).toBeUndefined();
  expect((await clean.metadata()).xmp).toBeUndefined();
  expect(await clean.raw().toBuffer()).toEqual(await sharp(tagged).raw().toBuffer());
});

it("svg-to-png paints the complete two-rectangle scene at the requested scale", async () => {
  useNativeCanvas();
  let source: Blob;
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL(blob: Blob) {
        source = blob;
        return "blob:fixture";
      }
      static revokeObjectURL() {}
    },
  );
  vi.stubGlobal("Image", function () {
    const image = new CanvasImage();
    const setSource = Object.getOwnPropertyDescriptor(CanvasImage.prototype, "src")!.set!;
    Object.defineProperty(image, "src", {
      set() {
        const onload = image.onload;
        image.onload = () => queueMicrotask(() => onload?.());
        void source.arrayBuffer().then((bytes) => setSource.call(image, Buffer.from(bytes)));
      },
    });
    return image;
  });
  const file = new File(
    [
      '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="4"><rect width="4" height="4" fill="#d81c28"/><rect x="4" width="4" height="4" fill="#153de6"/></svg>',
    ],
    "tile.svg",
  );
  await assertPixels(await output("svg-to-png", [file], { width: 16 }), "png", 16, 8, (x) => (x < 8 ? red : blue));
});

it("watermark-image centers a horizontal mark and applies half-opacity blending", async () => {
  useNativeCanvas();
  const file = await tile(80, 48, () => black);
  const options = { text: "X", style: "horizontal", color: "#ffffff", size: 35, angle: 0, shadow: false };
  const full = await sharp(await output("watermark-image", [file], { ...options, opacity: 100 }))
    .removeAlpha()
    .raw()
    .toBuffer();
  const half = await sharp(await output("watermark-image", [file], { ...options, opacity: 50 }))
    .removeAlpha()
    .raw()
    .toBuffer();
  expect(full).toHaveLength(80 * 48 * 3);
  expect(half).toHaveLength(full.length);
  expect(full.some((value) => value === 255)).toBe(true);
  let maxBlendError = 0;
  for (let i = 0; i < full.length; i++) {
    const pixel = Math.floor(i / 3);
    const x = pixel % 80;
    const y = Math.floor(pixel / 80);
    if (x < 20 || x >= 60 || y < 8 || y >= 40) expect(full[i]).toBe(0);
    maxBlendError = Math.max(maxBlendError, Math.abs(half[i] - Math.round(full[i] / 2)));
  }
  expect(maxBlendError).toBeLessThanOrEqual(1);
});

it.skipIf(spawnSync("ffmpeg", ["-version"]).status !== 0)(
  "heic-to-jpg matches the independently decoded FFmpeg photograph",
  async () => {
    const sample = path.resolve(__dirname, "../../../../../../testing/images/image-tools/heic-to-jpg.heic");
    const png = execFileSync("ffmpeg", ["-v", "error", "-i", sample, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], {
      maxBuffer: 8 * 1024 * 1024,
    });
    const file = new File([Uint8Array.from(readFileSync(sample))], "photo.heic");
    const actual = sharp(await output("heic-to-jpg", [file], { quality: 100 }));
    expect(await actual.metadata()).toMatchObject({ format: "jpeg", width: 1600, height: 1200 });
    const samplePixels = (image: ReturnType<typeof sharp>) => image.resize(80, 60).removeAlpha().raw().toBuffer();
    const [got, expected] = await Promise.all([samplePixels(actual), samplePixels(sharp(png))]);
    expect(got).toHaveLength(expected.length);
    const meanError = got.reduce((sum, value, i) => sum + Math.abs(value - expected[i]), 0) / got.length;
    expect(meanError).toBeLessThan(8);
  },
  60000,
);
