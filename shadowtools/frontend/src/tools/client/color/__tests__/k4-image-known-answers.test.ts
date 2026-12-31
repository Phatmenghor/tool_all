import { inflateSync } from "node:zlib";
import { expect, vi } from "vitest";
import { kat } from "../../dev/__tests__/w4-harness";
import * as image from "../core/image";
import { COLOR_ENGINES } from "..";
import { FileOut } from "../../shared/report";

const category = "color-tools";
const fromPixels = async (slug: string, pixels: readonly (readonly number[])[], options: Record<string, unknown> = {}) => {
  const stub = vi.spyOn(image, "loadImage").mockResolvedValue({
    img: { width: pixels.length, height: 1, rgba: Uint8Array.from(pixels.flat()) },
    source: "one-row fixture",
  });
  try {
    return await COLOR_ENGINES[slug]({ options, text: "", files: [] });
  } finally {
    stub.mockRestore();
  }
};

async function bytes(blob: Blob) {
  return new Promise<Buffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(Buffer.from(reader.result as ArrayBuffer));
    reader.readAsArrayBuffer(blob);
  });
}

/** Read PNG IHDR/IDAT chunks independently of the application encoder. Test vectors use filter 0 and one RGBA row. */
async function readPngRow(result: unknown, width: number): Promise<number[]> {
  expect(result).toBeInstanceOf(FileOut);
  const png = await bytes((result as FileOut).blob);
  expect(png.subarray(0, 8)).toEqual(Buffer.from("89504e470d0a1a0a", "hex"));
  // Colour type 6 is RGBA; type 2 (RGB) is equally valid when every pixel is opaque.
  expect([png.readUInt32BE(16), png.readUInt32BE(20), png[24]]).toEqual([width, 1, 8]);
  expect([2, 6]).toContain(png[25]);
  const data: Buffer[] = [];
  for (let i = 8; i + 12 <= png.length;) {
    const size = png.readUInt32BE(i);
    if (png.toString("ascii", i + 4, i + 8) === "IDAT") data.push(png.subarray(i + 8, i + 8 + size));
    i += size + 12;
  }
  const row = inflateSync(Buffer.concat(data));
  expect(row[0]).toBe(0);
  const samples = [...row.subarray(1)];
  if (png[25] === 6) return samples;
  return Array.from({ length: width }, (_, i) => [...samples.slice(i * 3, i * 3 + 3), 255]).flat();
}

for (const [slug, pixel, options, expected] of [
  ["image-color-replacement", [17, 34, 51, 179], { fromColor: "#123", toColor: "#abc", tolerance: 0 }, [170, 187, 204, 179]],
  ["image-color-inverter", [0, 1, 255, 137], {}, [255, 254, 0, 137]],
  ["image-color-tint-tool", [10, 20, 30, 201], { color: "#f00000", strength: 50 }, [125, 10, 15, 201]],
  ["image-color-overlay-tool", [130, 55, 77, 203], { color: "#00ff00", strength: 100 }, [0, 55, 0, 203]],
  ["image-color-temperature-adjuster", [177, 86, 5, 204], { kelvin: 6500 }, [177, 86, 5, 204]],
  ["image-color-saturation-adjuster", [255, 0, 0, 159], { amount: -100 }, [76, 76, 76, 159]],
  ["image-color-contrast-adjuster", [120, 130, 191, 170], { amount: 50 }, [116, 131, 223, 170]],
  ["image-color-brightness-adjuster", [0, 30, 250, 160], { amount: 20 }, [51, 81, 255, 160]],
  ["image-grayscale-converter", [0, 255, 0, 171], {}, [182, 182, 182, 171]],
  ["image-sepia-converter", [0, 0, 255, 172], { strength: 100 }, [48, 43, 33, 172]],
  ["image-duotone-generator", [255, 255, 255, 173], { darkColor: "#000", lightColor: "#ad2" }, [170, 221, 34, 173]],
  ["image-tritone-generator", [0, 0, 0, 174], { shadow: "#15f", midtone: "#abc", highlight: "#fff" }, [17, 85, 255, 174]],
  ["image-color-posterization-tool", [61, 128, 193, 175], { levels: 3 }, [0, 128, 255, 175]],
  ["image-color-space-converter", [255, 0, 0, 176], { targetSpace: "grayscale" }, [54, 54, 54, 176]],
  ["image-alpha-channel-viewer", [12, 34, 56, 77], {}, [77, 77, 77, 255]],
] as const) {
  kat(category, slug, "hand-calculated RGBA and PNG scanline read with Node zlib", async () => {
    expect(await readPngRow(await fromPixels(slug, [pixel], options), 1)).toEqual(expected);
  });
}

for (const [slug, pixels] of [
  [
    "image-color-quantization-tool",
    [
      [13, 19, 31, 255],
      [13, 19, 31, 128],
      [181, 21, 111, 255],
    ],
  ],
  [
    "image-color-reduction-tool",
    [
      [0, 29, 67, 244],
      [113, 255, 25, 237],
      [113, 255, 25, 232],
    ],
  ],
] as const) {
  kat(category, slug, "two exact RGB clusters and PNG scanline read with Node zlib", async () => {
    expect(await readPngRow(await fromPixels(slug, pixels, { count: 2 }), pixels.length)).toEqual(pixels.flat());
  });
}

for (const [slug, pixel, hex] of [
  ["image-color-palette-extractor", [128, 93, 23, 255], "#805d17"],
  ["image-dominant-color-extractor", [12, 20, 140, 255], "#0c148c"],
  ["image-color-palette-generator", [22, 11, 7, 255], "#160b07"],
] as const) {
  kat(category, slug, "one repeated RGB cluster with a fully transparent outlier", async () => {
    const r = await fromPixels(slug, [pixel, pixel, [255, 255, 255, 0]], { count: 2 });
    expect(r).toMatchObject({ dominantColor: hex, palette: [{ hex, percent: 100 }] });
  });
}

for (const [slug, x, expected] of [
  ["image-color-picker", 0, { hex: "#ae195e", alpha: 1 }],
  ["image-pixel-color-inspector", 100, { hex: "#1f5ce980", alpha: 0.502 }],
] as const) {
  kat(category, slug, "fixture coordinates and RGBA channels", async () => {
    expect(
      await fromPixels(
        slug,
        [
          [174, 25, 94, 255],
          [31, 92, 233, 128],
        ],
        { x, y: 0 },
      ),
    ).toMatchObject(expected);
  });
}

kat(category, "image-average-color-calculator", "hand mean of two nontransparent pixels", async () => {
  const result = await fromPixels("image-average-color-calculator", [
    [50, 70, 90, 255],
    [10, 30, 50, 255],
    [255, 255, 255, 0],
  ]);
  expect(result).toMatchObject({ sampledPixels: 2, bytes: { r: 30, g: 50, b: 70 } });
});

kat(category, "image-transparency-inspector", "hand count of alpha bytes", async () => {
  const result = await fromPixels("image-transparency-inspector", [
    [0, 0, 0, 19],
    [0, 0, 0, 0],
    [0, 0, 0, 255],
    [0, 0, 0, 225],
  ]);
  expect(result).toMatchObject({
    opaquePercent: 25,
    semiTransparentPercent: 50,
    fullyTransparentPercent: 25,
    alphaRange: { min: 0, max: 255 },
  });
});

kat(category, "image-color-histogram", "hand assignment of 8-bit channels to quartiles", async () => {
  const result = await fromPixels(
    "image-color-histogram",
    [
      [10, 180, 220, 255],
      [66, 180, 20, 255],
    ],
    { bins: 4 },
  );
  expect(result).toMatchObject({ red: [1, 1, 0, 0], green: [0, 0, 2, 0], blue: [1, 0, 0, 1] });
});

kat(category, "image-color-frequency-analyzer", "round-to-nearest RGB quantization and hand counts", async () => {
  const result = await fromPixels(
    "image-color-frequency-analyzer",
    [
      [17, 32, 61, 255],
      [15, 33, 59, 255],
      [250, 10, 20, 0],
    ],
    { quantizeStep: 16 },
  );
  expect(result).toMatchObject({ uniqueBuckets: 1, frequencies: [{ hex: "#102040", count: 2, percent: 100 }] });
});

kat(category, "image-color-distribution-analyzer", "hand luminance and chroma classification", async () => {
  const result = await fromPixels("image-color-distribution-analyzer", [
    [10, 10, 10, 255],
    [0, 0, 255, 255],
    [255, 255, 255, 255],
    [128, 128, 128, 255],
  ]);
  expect(result).toMatchObject({
    distributionPercent: { dark: 50, midtone: 25, light: 25, saturated: 25, neutral: 75, warm: 75, cool: 25 },
  });
});

kat(category, "image-color-comparison", "identical CIE Lab colors have zero CIEDE2000 distance", async () => {
  expect(await fromPixels("image-color-comparison", [[11, 122, 244, 255]])).toMatchObject({
    imageA: { dominant: "#0b7af4" },
    imageB: { dominant: "#0b7af4" },
    dominantDeltaE2000: 0,
  });
});
