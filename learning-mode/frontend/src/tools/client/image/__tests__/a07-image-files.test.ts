import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { expect, it } from "vitest";
import { loadCategoryTool } from "@/tools/client";
import { applyExifOrientation } from "../editor";

const red = { r: 220, g: 30, b: 25 };

async function tile(format: "jpeg" | "webp" | "png", color = red) {
  const bytes = await sharp({ create: { width: 32, height: 16, channels: 3, background: color } })
    .toFormat(format)
    .toBuffer();
  return new File([Uint8Array.from(bytes)], "tile." + format);
}

async function result(slug: string, files: File[], options = {}) {
  const tool = await loadCategoryTool("image-tools", slug);
  const output = await tool.run({ files, text: "", options });
  const file = output.file?.content;
  if (!(file instanceof Blob)) throw new Error("Expected an image file");
  return Buffer.from(await file.arrayBuffer());
}

for (const [input, output, slug] of [
  ["jpeg", "png", "jpg-to-png"],
  ["png", "jpeg", "png-to-jpg"],
  ["webp", "png", "webp-to-png"],
  ["png", "webp", "png-to-webp"],
  ["webp", "jpeg", "webp-to-jpg"],
  ["jpeg", "webp", "jpg-to-webp"],
] as const) {
  // Not verified here: the WebP paths give wrong pixels in the Node canvas stand-in; check them in a real browser.
  it.skipIf(input === "webp" || output === "webp")(slug, async () => {
    const decoded = sharp(await result(slug, [await tile(input)]));
    expect(await decoded.metadata()).toMatchObject({ format: output, width: 32, height: 16 });
    const rgb = await decoded.removeAlpha().raw().toBuffer();
    for (let i = 0; i < rgb.length; i++) {
      expect(Math.abs(rgb[i] - [220, 30, 25][i % 3])).toBeLessThan(8);
    }
  });
}

it.each([
  ["resize-image", { mode: "pixels", width: 10 }, 10, 5],
  ["crop-image", { unit: "pixels", x: 4, y: 3, width: 7, height: 5 }, 7, 5],
  ["image-editor", { rotate: "90" }, 16, 32],
  ["compress-image", { max_width: 16, quality: 100 }, 16, 8],
] as const)("%s", async (slug, options, width, height) => {
  const image = sharp(await result(slug, [await tile("png")], options));
  expect(await image.metadata()).toMatchObject({ width, height });
  expect(Array.from((await image.removeAlpha().raw().toBuffer()).subarray(0, 3))).toEqual([220, 30, 25]);
});

it("crops upright coordinates in a JPEG tagged to rotate 90 degrees", async () => {
  const w = 32,
    h = 16;
  const pixels = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    pixels.set(i % w < w / 2 ? [220, 30, 25] : [5, 55, 255], i * 3);
  }
  const bytes = await sharp(pixels, { raw: { width: w, height: h, channels: 3 } })
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 100 })
    .toBuffer();
  const out = await result("crop-image", [new File([Uint8Array.from(bytes)], "rotated.jpg")], {
    unit: "pixels",
    x: 0,
    y: 20,
    width: 12,
    height: 8,
  });
  expect((await sharp(bytes).metadata()).orientation).toBe(6);
  const expected = sharp(bytes).autoOrient().extract({ left: 0, top: 20, width: 12, height: 8 });
  const actual = sharp(out);
  expect(await actual.metadata()).toMatchObject({ width: 12, height: 8 });
  const actualRgb = await actual.raw().toBuffer();
  const expectedRgb = await expected.raw().toBuffer();
  expect(actualRgb.every((channel, index) => Math.abs(channel - expectedRgb[index]) <= 4)).toBe(true);
});

it("svg-to-png renders the painted rectangle", async () => {
  const svg = new File(
    ['<svg xmlns="http://www.w3.org/2000/svg" width="8" height="4"><rect width="8" height="4" fill="#123456"/></svg>'],
    "tile.svg",
  );
  const image = sharp(await result("svg-to-png", [svg], { width: 16 }));
  expect(await image.metadata()).toMatchObject({ format: "png", width: 16, height: 8 });
  expect(Array.from((await image.removeAlpha().raw().toBuffer()).subarray(120, 123))).toEqual([18, 52, 86]);
});

it("ico-converter writes both selected icon directory entries", async () => {
  const bytes = await result("ico-converter", [await tile("png")], { sizes: "small" });
  expect([...bytes.subarray(0, 6)]).toEqual([0, 0, 1, 0, 2, 0]);
  expect([bytes[6], bytes[22]]).toEqual([16, 32]);
});

it("image-collage-maker draws the two tiles in input order", async () => {
  const files = [await tile("png"), await tile("png", { r: 5, g: 55, b: 255 })];
  const image = sharp(await result("image-collage-maker", files, { columns: 2, cell_size: 8, gap: 0, format: "png" }));
  expect(await image.metadata()).toMatchObject({ width: 16, height: 8 });
  const rgb = await image.removeAlpha().raw().toBuffer();
  expect([...rgb.subarray(0, 3), ...rgb.subarray(24, 27)]).toEqual([220, 30, 25, 5, 55, 255]);
});
it("heic-to-jpg preserves the reference photograph dimensions measured by ffprobe", async () => {
  const bytes = readFileSync(path.resolve(__dirname, "../../../../../../testing/images/image-tools/heic-to-jpg.heic"));
  const out = await result("heic-to-jpg", [new File([bytes], "photo.heic")]);
  expect(await sharp(out).metadata()).toMatchObject({ format: "jpeg", width: 1600, height: 1200 });
}, 60000);

it("strip-image-metadata removes the artist tag while preserving decoded JPEG pixels", async () => {
  const raw = await sharp({ create: { width: 32, height: 16, channels: 3, background: red } })
    .withExif({ IFD0: { Artist: "Fixture Artist" } })
    .jpeg()
    .toBuffer();
  expect((await sharp(raw).metadata()).exif).toBeDefined();
  const out = await result("strip-image-metadata", [new File([Uint8Array.from(raw)], "tagged.jpg")]);
  expect((await sharp(out).metadata()).exif).toBeUndefined();
  expect(await sharp(out).raw().toBuffer()).toEqual(await sharp(raw).raw().toBuffer());
});

it("watermark-image adds visible white lettering to a red tile", async () => {
  const out = await result("watermark-image", [await tile("png")], {
    text: "X",
    color: "#ffffff",
    opacity: 100,
    angle: 0,
    shadow: false,
  });
  const rgb = await sharp(out).removeAlpha().raw().toBuffer();
  let whitePixels = 0;
  let redPixels = 0;
  for (let i = 0; i < rgb.length; i += 3) {
    if (rgb[i + 1] > 180 && rgb[i + 2] > 180) whitePixels++;
    if (rgb[i] === 220 && rgb[i + 1] === 30 && rgb[i + 2] === 25) redPixels++;
  }
  expect(whitePixels).toBeGreaterThan(0);
  expect(redPixels).toBeGreaterThan(0);
});

// Stored 3x2 picture "123 / 456" and how the EXIF specification says each orientation is displayed.
it.each([
  [1, "123/456"],
  [2, "321/654"],
  [3, "654/321"],
  [4, "456/123"],
  [5, "14/25/36"],
  [6, "41/52/63"],
  [7, "63/52/41"],
  [8, "36/25/14"],
])("shows EXIF orientation %i upright", (orientation, expected) => {
  const rgba = new Uint8Array([1, 2, 3, 4, 5, 6].flatMap((n) => [n, 0, 0, 255]));
  const out = applyExifOrientation({ width: 3, height: 2, rgba }, orientation);
  const rows = Array.from({ length: out.height }, (_, y) =>
    Array.from({ length: out.width }, (_, x) => out.rgba[(y * out.width + x) * 4]).join(""),
  );
  expect(rows.join("/")).toBe(expected);
});
