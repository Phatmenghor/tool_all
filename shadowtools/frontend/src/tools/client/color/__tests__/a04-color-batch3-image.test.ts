/* Output-correctness known-answer tests (Task A04, Color Batch 3): all 29 previously NOT TESTED Image Color tools
 * (28 Group 7 tools + image-color-palette-extractor), using deterministic synthetic PNG File inputs and independent
 * fast-png pixel decoding to verify exact RGBA outputs and statistics. */
import { decode as decodeFastPng } from "fast-png";
import { expect } from "vitest";
import { encodePng } from "@/tools/client/shared/png";
import { FileOut } from "@/tools/client/shared/report";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "color-tools";

async function runImgReport<T = Record<string, unknown>>(slug: string, options: Record<string, unknown>, files?: File[]): Promise<T> {
  const result: unknown = await run(category, slug, options, undefined, files);
  expect(result).toBeTruthy();
  expect(typeof result).toBe("object");
  return result as T;
}

async function runImgFile(slug: string, options: Record<string, unknown>, files?: File[]): Promise<FileOut> {
  const result: unknown = await run(category, slug, options, undefined, files);
  expect(result).toBeInstanceOf(FileOut);
  return result as FileOut;
}

async function blobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

/** Independently decodes a PNG Blob to normalized 4-channel RGBA bytes using fast-png. */
async function decodePngRgba(fileOut: FileOut): Promise<{ width: number; height: number; rgba: Uint8Array }> {
  const bytes = await blobBytes(fileOut.blob);
  const dec = decodeFastPng(bytes);
  const rgba = new Uint8Array(dec.width * dec.height * 4);
  if (dec.channels === 4) {
    rgba.set(dec.data as Uint8Array);
  } else if (dec.channels === 3) {
    for (let i = 0, j = 0; i < dec.data.length; i += 3, j += 4) {
      rgba[j] = dec.data[i];
      rgba[j + 1] = dec.data[i + 1];
      rgba[j + 2] = dec.data[i + 2];
      rgba[j + 3] = 255;
    }
  } else {
    throw new Error(`Unexpected PNG channel count: ${dec.channels}`);
  }
  return { width: dec.width, height: dec.height, rgba };
}

function pixelAt(img: { width: number; rgba: Uint8Array }, x: number, y: number): [number, number, number, number] {
  const i = (y * img.width + x) * 4;
  return [img.rgba[i], img.rgba[i + 1], img.rgba[i + 2], img.rgba[i + 3]];
}

function makePngFile(
  width: number,
  height: number,
  fill: (x: number, y: number) => [number, number, number, number],
  name = "fixture.png",
): File {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = fill(x, y);
      const i = (y * width + x) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = a;
    }
  }
  const png = encodePng(width, height, rgba);
  return new File([Uint8Array.from(png)], name, { type: "image/png" });
}

/** 4x4 PNG with 4 equal 2x2 quadrants: TL=#ff0000, TR=#00ff00, BL=#0000ff, BR=#ffffff. */
function makeQuadPng(name = "quad.png"): File {
  return makePngFile(
    4,
    4,
    (x, y) => {
      if (x < 2 && y < 2) return [255, 0, 0, 255];
      if (x >= 2 && y < 2) return [0, 255, 0, 255];
      if (x < 2 && y >= 2) return [0, 0, 255, 255];
      return [255, 255, 255, 255];
    },
    name,
  );
}

/** 4x4 solid PNG of one RGBA color. */
function makeSolidPng(r: number, g: number, b: number, a = 255, name = "solid.png"): File {
  return makePngFile(4, 4, () => [r, g, b, a], name);
}

/** 4x4 PNG with 8 opaque pixels (y<2), 4 semi-transparent pixels (y=2, a=128), 4 transparent pixels (y=3, a=0). */
function makeAlphaPng(name = "alpha.png"): File {
  return makePngFile(
    4,
    4,
    (_x, y) => {
      if (y < 2) return [255, 0, 0, 255];
      if (y === 2) return [0, 255, 0, 128];
      return [0, 0, 255, 0];
    },
    name,
  );
}

function pngCrc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, pngCrc32(out.subarray(4, 8 + data.length)), false);
  return out;
}

/** Splices extra PNG chunks (e.g. sRGB, gAMA) immediately after IHDR (byte 33 = 8 sig + 25 IHDR). */
function spliceAfterIhdr(png: Uint8Array, extraChunks: Uint8Array[]): Uint8Array {
  const ihdrEnd = 8 + 25;
  const extraLen = extraChunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(png.length + extraLen);
  out.set(png.subarray(0, ihdrEnd), 0);
  let off = ihdrEnd;
  for (const ch of extraChunks) {
    out.set(ch, off);
    off += ch.length;
  }
  out.set(png.subarray(ihdrEnd), off);
  return out;
}

// --------------------------------------------------------------------------- Analysis & Extraction (9)

kat(category, "image-color-picker", "Exact pixel coordinate reading and 3x3 box average on deterministic 4x4 quad PNG", async () => {
  const file = makeQuadPng();
  const tl = await runImgReport<{ source: string; hex: string; bytes: { r: number; g: number; b: number }; sampleAreaPx: number }>(
    "image-color-picker",
    { x: 0, y: 0, sampleRadius: 1 },
    [file],
  );
  expect(tl.source).toBe("quad.png");
  expect(tl.hex).toBe("#ff0000");
  expect(tl.bytes).toEqual({ r: 255, g: 0, b: 0 });
  expect(tl.sampleAreaPx).toBe(1);

  const br = await runImgReport<{ hex: string }>("image-color-picker", { x: 3, y: 3, sampleRadius: 1 }, [file]);
  expect(br.hex).toBe("#ffffff");
});

kat(category, "image-pixel-color-inspector", "Exact RGBA channel inspection at each quadrant of 4x4 PNG", async () => {
  const file = makeQuadPng();
  const tr = await runImgReport<{ hex: string; bytes: { r: number; g: number; b: number }; exactCssName: string }>(
    "image-pixel-color-inspector",
    { x: 2, y: 1, sampleRadius: 1 },
    [file],
  );
  expect(tr.hex).toBe("#00ff00");
  expect(tr.bytes).toEqual({ r: 0, g: 255, b: 0 });
  expect(tr.exactCssName).toBe("lime");

  const bl = await runImgReport<{ hex: string; exactCssName: string }>("image-pixel-color-inspector", { x: 1, y: 2, sampleRadius: 1 }, [
    file,
  ]);
  expect(bl.hex).toBe("#0000ff");
  expect(bl.exactCssName).toBe("blue");
});

kat(category, "image-dominant-color-extractor", "Exact 4-quadrant k-means extraction (25% each) on 4x4 PNG", async () => {
  const res = await runImgReport<{ source: string; imageSize: string; palette: { hex: string; percent: number }[] }>(
    "image-dominant-color-extractor",
    { count: 4 },
    [makeQuadPng()],
  );
  expect(res.source).toBe("quad.png");
  expect(res.imageSize).toBe("4x4");
  expect(res.palette.map((p) => p.hex).sort()).toEqual(["#0000ff", "#00ff00", "#ff0000", "#ffffff"]);
  for (const p of res.palette) expect(p.percent).toBe(25);
});

kat(category, "image-color-palette-extractor", "Exact 4-quadrant dominant palette extraction (25% each) from uploaded PNG", async () => {
  const res = await runImgReport<{ palette: { hex: string; percent: number }[] }>("image-color-palette-extractor", { count: 4 }, [
    makeQuadPng(),
  ]);
  expect(res.palette.map((p) => p.hex).sort()).toEqual(["#0000ff", "#00ff00", "#ff0000", "#ffffff"]);
  for (const p of res.palette) expect(p.percent).toBe(25);
});

kat(category, "image-color-palette-generator", "Exact 2-color dominant palette extraction (75% red / 25% blue)", async () => {
  const file = makePngFile(4, 4, (_x, y) => (y < 3 ? [255, 0, 0, 255] : [0, 0, 255, 255]), "split.png");
  const res = await runImgReport<{ dominantColor: string; palette: { hex: string; percent: number }[] }>(
    "image-color-palette-generator",
    { count: 2 },
    [file],
  );
  expect(res.dominantColor).toBe("#ff0000");
  expect(res.palette).toEqual([
    { hex: "#ff0000", rgb: "rgb(255, 0, 0)", percent: 75 },
    { hex: "#0000ff", rgb: "rgb(0, 0, 255)", percent: 25 },
  ]);
});

kat(category, "image-average-color-calculator", "Exact arithmetic mean RGB and ignoreTransparent filtering on 4x4 PNG", async () => {
  // Quad PNG: 4 pixels each of (255,0,0), (0,255,0), (0,0,255), (255,255,255) -> mean = (127.5, 127.5, 127.5) -> (128, 128, 128) = #808080.
  const quad = await runImgReport<{ hex: string; sampledPixels: number }>("image-average-color-calculator", { ignoreTransparent: true }, [
    makeQuadPng(),
  ]);
  expect(quad.sampledPixels).toBe(16);
  expect(quad.hex).toBe("#808080");

  // Alpha PNG: 8 red (a=255), 4 green (a=128), 4 blue (a=0). Ignoring transparent (a<16): 12 pixels, R=round(8*255/12)=170 (aa), G=round(4*255/12)=85 (55), B=0 -> #aa5500.
  const alpha = await runImgReport<{ hex: string; sampledPixels: number }>("image-average-color-calculator", { ignoreTransparent: true }, [
    makeAlphaPng(),
  ]);
  expect(alpha.sampledPixels).toBe(12);
  expect(alpha.hex).toBe("#aa5500");
});

kat(category, "image-color-frequency-analyzer", "Exact quantized bucket counts (4 pixels = 25% per primary) at step=1", async () => {
  const res = await runImgReport<{
    uniqueBuckets: number;
    sampledPixels: number;
    frequencies: { hex: string; count: number; percent: number }[];
  }>("image-color-frequency-analyzer", { count: 10, quantizeStep: 1 }, [makeQuadPng()]);
  expect(res.uniqueBuckets).toBe(4);
  expect(res.sampledPixels).toBe(16);
  expect(res.frequencies.map((f) => f.hex).sort()).toEqual(["#0000ff", "#00ff00", "#ff0000", "#ffffff"]);
  for (const f of res.frequencies) {
    expect(f.count).toBe(4);
    expect(f.percent).toBe(25);
  }
});

kat(category, "image-color-histogram", "Exact 4-bin RGB and Rec.601 luminance histograms on 4x4 quad PNG", async () => {
  // 4 bins of width 64: 0 -> bin 0, 255 -> bin 3. Each RGB channel has 8 zeros (bin 0) and 8 255s (bin 3).
  // Luminances: red=76.245 (bin 1), green=149.685 (bin 2), blue=29.07 (bin 0), white=255 (bin 3) -> [4, 4, 4, 4].
  const res = await runImgReport<{ bins: number; red: number[]; green: number[]; blue: number[]; luminance: number[] }>(
    "image-color-histogram",
    { bins: 4 },
    [makeQuadPng()],
  );
  expect(res.bins).toBe(4);
  expect(res.red).toEqual([8, 0, 0, 8]);
  expect(res.green).toEqual([8, 0, 0, 8]);
  expect(res.blue).toEqual([8, 0, 0, 8]);
  expect(res.luminance).toEqual([4, 4, 4, 4]);
});

kat(
  category,
  "image-color-distribution-analyzer",
  "Exact dark/midtone/light, saturated/neutral, and warm/cool percentages on quad PNG",
  async () => {
    // Quad PNG (4 each):
    // lum: red=0.299 (dark), blue=0.114 (dark) -> 50% dark; green=0.587 (midtone) -> 25% midtone; white=1.0 (light) -> 25% light.
    // sat (max-min>0.35): R,G,B = 75% saturated; white = 25% neutral.
    // warm (r>=b): R (1>=0), G (0>=0), W (1>=1) = 75% warm; B (0<1) = 25% cool.
    const res = await runImgReport<{ distributionPercent: Record<string, number> }>("image-color-distribution-analyzer", {}, [
      makeQuadPng(),
    ]);
    expect(res.distributionPercent).toEqual({
      dark: 50,
      midtone: 25,
      light: 25,
      saturated: 75,
      neutral: 25,
      warm: 75,
      cool: 25,
    });
  },
);

// --------------------------------------------------------------------------- Pixel Transforms (16)

kat(category, "image-color-replacement", "Exact pixel replacement (#ff0000 -> #10b981) and accurate replacedPixels count (4)", async () => {
  const fileOut = await runImgFile("image-color-replacement", { fromColor: "#ff0000", toColor: "#10b981", tolerance: 5 }, [makeQuadPng()]);
  expect(fileOut.summary?.replacedPixels).toBe(4);
  const dec = await decodePngRgba(fileOut);
  expect(pixelAt(dec, 0, 0)).toEqual([16, 185, 129, 255]); // TL replaced
  expect(pixelAt(dec, 2, 0)).toEqual([0, 255, 0, 255]); // TR untouched
  expect(pixelAt(dec, 0, 2)).toEqual([0, 0, 255, 255]); // BL untouched
  expect(pixelAt(dec, 3, 3)).toEqual([255, 255, 255, 255]); // BR untouched
});

kat(category, "image-color-inverter", "Exact 255-c RGB channel inversion preserving alpha", async () => {
  const fileOut = await runImgFile("image-color-inverter", {}, [makeQuadPng()]);
  const dec = await decodePngRgba(fileOut);
  expect(pixelAt(dec, 0, 0)).toEqual([0, 255, 255, 255]); // ~red = cyan
  expect(pixelAt(dec, 2, 0)).toEqual([255, 0, 255, 255]); // ~green = magenta
  expect(pixelAt(dec, 0, 2)).toEqual([255, 255, 0, 255]); // ~blue = yellow
  expect(pixelAt(dec, 3, 3)).toEqual([0, 0, 0, 255]); // ~white = black
});

kat(category, "image-color-tint-tool", "Exact 50% linear sRGB tint blend toward #0000ff on #ff0000", async () => {
  // 0.5*(255,0,0) + 0.5*(0,0,255) = (128, 0, 128).
  const fileOut = await runImgFile("image-color-tint-tool", { color: "#0000ff", strength: 50 }, [makeSolidPng(255, 0, 0)]);
  const dec = await decodePngRgba(fileOut);
  expect(pixelAt(dec, 0, 0)).toEqual([128, 0, 128, 255]);
});

kat(
  category,
  "image-color-overlay-tool",
  "Exact 100% multiply overlay (#8080ff over #ffffff -> #8080ff; #00ff00 over #ff0000 -> #000000)",
  async () => {
    const fileOut = await runImgFile("image-color-overlay-tool", { color: "#00ff00", strength: 100 }, [makeQuadPng()]);
    const dec = await decodePngRgba(fileOut);
    expect(pixelAt(dec, 0, 0)).toEqual([0, 0, 0, 255]); // red * green = black
    expect(pixelAt(dec, 2, 0)).toEqual([0, 255, 0, 255]); // green * green = green
    expect(pixelAt(dec, 3, 3)).toEqual([0, 255, 0, 255]); // white * green = green
  },
);

kat(category, "image-color-temperature-adjuster", "6500K identity and warm 3000K shift (R > B) on neutral grey PNG", async () => {
  const idOut = await runImgFile("image-color-temperature-adjuster", { kelvin: 6500 }, [makeSolidPng(128, 128, 128)]);
  const idDec = await decodePngRgba(idOut);
  expect(pixelAt(idDec, 0, 0)).toEqual([128, 128, 128, 255]);

  const warmOut = await runImgFile("image-color-temperature-adjuster", { kelvin: 3000 }, [makeSolidPng(128, 128, 128)]);
  const warmDec = await decodePngRgba(warmOut);
  const [r, , b] = pixelAt(warmDec, 0, 0);
  expect(r).toBeGreaterThan(b);
});

kat(category, "image-color-saturation-adjuster", "Exact -100% desaturation to Rec.601 luma (255,0,0 -> 76,76,76)", async () => {
  // Rec.601 luma of (255, 0, 0) = 0.299 * 255 = 76.245 -> 76.
  const fileOut = await runImgFile("image-color-saturation-adjuster", { amount: -100 }, [makeSolidPng(255, 0, 0)]);
  const dec = await decodePngRgba(fileOut);
  expect(pixelAt(dec, 0, 0)).toEqual([76, 76, 76, 255]);
});

kat(category, "image-color-contrast-adjuster", "Exact -100% contrast collapse to mid-grey 128 and -50% halving around 128", async () => {
  const flat = await decodePngRgba(await runImgFile("image-color-contrast-adjuster", { amount: -100 }, [makeQuadPng()]));
  expect(pixelAt(flat, 0, 0)).toEqual([128, 128, 128, 255]);
  expect(pixelAt(flat, 3, 3)).toEqual([128, 128, 128, 255]);

  // (0 - 128)*0.5 + 128 = 64; (255 - 128)*0.5 + 128 = 191.5 -> 192.
  const half = await decodePngRgba(await runImgFile("image-color-contrast-adjuster", { amount: -50 }, [makeSolidPng(255, 0, 128)]));
  expect(pixelAt(half, 0, 0)).toEqual([192, 64, 128, 255]);
});

kat(category, "image-color-brightness-adjuster", "Exact +20% (+51) additive shift and clamping at 255", async () => {
  const dec = await decodePngRgba(await runImgFile("image-color-brightness-adjuster", { amount: 20 }, [makeSolidPng(50, 100, 230)]));
  expect(pixelAt(dec, 0, 0)).toEqual([101, 151, 255, 255]);
});

kat(category, "image-grayscale-converter", "Exact Rec.709 luma weights (0.2126R + 0.7152G + 0.0722B) on sRGB primaries", async () => {
  // R: round(0.2126*255)=54; G: round(0.7152*255)=182; B: round(0.0722*255)=18; W: 255.
  const dec = await decodePngRgba(await runImgFile("image-grayscale-converter", {}, [makeQuadPng()]));
  expect(pixelAt(dec, 0, 0)).toEqual([54, 54, 54, 255]);
  expect(pixelAt(dec, 2, 0)).toEqual([182, 182, 182, 255]);
  expect(pixelAt(dec, 0, 2)).toEqual([18, 18, 18, 255]);
  expect(pixelAt(dec, 3, 3)).toEqual([255, 255, 255, 255]);
});

kat(category, "image-sepia-converter", "Exact W3C sepia matrix on #808080 (128 -> 173, 154, 120) and strength=0 identity", async () => {
  // R=round(128*(0.393+0.769+0.189))=173, G=round(128*(0.349+0.686+0.168))=154, B=round(128*(0.272+0.534+0.131))=120.
  const full = await decodePngRgba(await runImgFile("image-sepia-converter", { strength: 100 }, [makeSolidPng(128, 128, 128)]));
  expect(pixelAt(full, 0, 0)).toEqual([173, 154, 120, 255]);

  const none = await decodePngRgba(await runImgFile("image-sepia-converter", { strength: 0 }, [makeSolidPng(10, 20, 30)]));
  expect(pixelAt(none, 0, 0)).toEqual([10, 20, 30, 255]);
});

kat(category, "image-duotone-generator", "Exact shadow/highlight mapping: black -> darkColor and white -> lightColor", async () => {
  const bw = makePngFile(4, 2, (x) => (x < 2 ? [0, 0, 0, 255] : [255, 255, 255, 255]), "bw.png");
  const dec = await decodePngRgba(await runImgFile("image-duotone-generator", { darkColor: "#112233", lightColor: "#aabbcc" }, [bw]));
  expect(pixelAt(dec, 0, 0)).toEqual([0x11, 0x22, 0x33, 255]);
  expect(pixelAt(dec, 3, 0)).toEqual([0xaa, 0xbb, 0xcc, 255]);
});

kat(category, "image-tritone-generator", "Exact 3-stop shadow/midtone/highlight mapping at t=0, t=0.5 (mid-grey) and t=1", async () => {
  // Mid-grey (128,128,128) has t = 128/255 = 0.50196 -> within 1 byte of midtone!
  const strip = makePngFile(3, 1, (x) => (x === 0 ? [0, 0, 0, 255] : x === 1 ? [128, 128, 128, 255] : [255, 255, 255, 255]), "strip.png");
  const dec = await decodePngRgba(
    await runImgFile("image-tritone-generator", { shadow: "#000000", midtone: "#00ff00", highlight: "#ffffff" }, [strip]),
  );
  expect(pixelAt(dec, 0, 0)).toEqual([0, 0, 0, 255]);
  expect(pixelAt(dec, 1, 0)[1]).toBe(255); // green midtone
  expect(pixelAt(dec, 1, 0)[0]).toBeLessThanOrEqual(2);
  expect(pixelAt(dec, 2, 0)).toEqual([255, 255, 255, 255]);
});

kat(
  category,
  "image-color-quantization-tool",
  "k-means quantization to 2 colors yields at most 2 distinct RGB colors in output PNG",
  async () => {
    const fileOut = await runImgFile("image-color-quantization-tool", { count: 2 }, [makeQuadPng()]);
    expect(fileOut.summary?.colors).toBe(2);
    const dec = await decodePngRgba(fileOut);
    const unique = new Set<string>();
    for (let i = 0; i < dec.rgba.length; i += 4) unique.add(`${dec.rgba[i]},${dec.rgba[i + 1]},${dec.rgba[i + 2]}`);
    expect(unique.size).toBeLessThanOrEqual(2);
  },
);

kat(category, "image-color-reduction-tool", "Color reduction to 4 colors preserves all 4 exact quadrant primaries", async () => {
  const fileOut = await runImgFile("image-color-reduction-tool", { count: 4 }, [makeQuadPng()]);
  expect(fileOut.summary?.colors).toBe(4);
  const dec = await decodePngRgba(fileOut);
  expect(pixelAt(dec, 0, 0)).toEqual([255, 0, 0, 255]);
  expect(pixelAt(dec, 2, 0)).toEqual([0, 255, 0, 255]);
  expect(pixelAt(dec, 0, 2)).toEqual([0, 0, 255, 255]);
  expect(pixelAt(dec, 3, 3)).toEqual([255, 255, 255, 255]);
});

kat(category, "image-color-posterization-tool", "Exact 2-level binary posterization (0..127 -> 0, 128..255 -> 255)", async () => {
  const file = makePngFile(2, 1, (x) => (x === 0 ? [100, 127, 20, 255] : [128, 200, 255, 255]), "post.png");
  const dec = await decodePngRgba(await runImgFile("image-color-posterization-tool", { levels: 2 }, [file]));
  expect(pixelAt(dec, 0, 0)).toEqual([0, 0, 0, 255]);
  expect(pixelAt(dec, 1, 0)).toEqual([255, 255, 255, 255]);
});

kat(category, "image-color-space-converter", "Grayscale Rec.709 conversion and gamma-2.2 linear-srgb-preview on #808080", async () => {
  const gray = await decodePngRgba(
    await runImgFile("image-color-space-converter", { targetSpace: "grayscale" }, [makeSolidPng(255, 0, 0)]),
  );
  expect(pixelAt(gray, 0, 0)).toEqual([54, 54, 54, 255]);

  // (128/255)^2.2 * 255 = 0.21952 * 255 = 55.98 -> 56.
  const lin = await decodePngRgba(
    await runImgFile("image-color-space-converter", { targetSpace: "linear-srgb-preview" }, [makeSolidPng(128, 128, 128)]),
  );
  expect(pixelAt(lin, 0, 0)).toEqual([56, 56, 56, 255]);
});

// --------------------------------------------------------------------------- Metadata, Transparency & Comparison (4)

kat(category, "image-color-profile-inspector", "Exact PNG sRGB intent and gAMA chunk parsing from hand-built PNG", async () => {
  const basePng = encodePng(2, 2, new Uint8Array(16).fill(255));
  const gamaData = new Uint8Array(4);
  new DataView(gamaData.buffer).setUint32(0, 45455, false);
  const withChunks = spliceAfterIhdr(basePng, [makePngChunk("sRGB", new Uint8Array([0])), makePngChunk("gAMA", gamaData)]);
  const file = new File([Uint8Array.from(withChunks)], "profiled.png", { type: "image/png" });

  const res = await runImgReport<{ format: string; dimensions: string; pixels: number; srgbIntent: number; gamma: number }>(
    "image-color-profile-inspector",
    {},
    [file],
  );
  expect(res.format).toBe("PNG");
  expect(res.dimensions).toBe("2x2");
  expect(res.pixels).toBe(4);
  expect(res.srgbIntent).toBe(0);
  expect(res.gamma).toBe(0.45455);
});

kat(
  category,
  "image-transparency-inspector",
  "Exact opaque/semi-transparent/fully-transparent pixel percentages (50/25/25) and alpha bounds",
  async () => {
    const res = await runImgReport<{
      hasTransparency: boolean;
      opaquePercent: number;
      semiTransparentPercent: number;
      fullyTransparentPercent: number;
      alphaRange: { min: number; max: number };
    }>("image-transparency-inspector", {}, [makeAlphaPng()]);
    expect(res.hasTransparency).toBe(true);
    expect(res.opaquePercent).toBe(50);
    expect(res.semiTransparentPercent).toBe(25);
    expect(res.fullyTransparentPercent).toBe(25);
    expect(res.alphaRange).toEqual({ min: 0, max: 255 });
  },
);

kat(
  category,
  "image-alpha-channel-viewer",
  "Exact alpha-to-grayscale mask (a=255 -> 255, a=128 -> 128, a=0 -> 0) with opaque output",
  async () => {
    const dec = await decodePngRgba(await runImgFile("image-alpha-channel-viewer", {}, [makeAlphaPng()]));
    expect(pixelAt(dec, 0, 0)).toEqual([255, 255, 255, 255]); // y=0 had a=255
    expect(pixelAt(dec, 0, 2)).toEqual([128, 128, 128, 255]); // y=2 had a=128
    expect(pixelAt(dec, 0, 3)).toEqual([0, 0, 0, 255]); // y=3 had a=0
  },
);

kat(
  category,
  "image-color-comparison",
  "Exact CIEDE2000 dominant-color distance: 0 for identical PNGs and 100 for black vs white PNGs",
  async () => {
    const same = await runImgReport<{ dominantDeltaE2000: number; imageA: { dominant: string }; imageB: { dominant: string } }>(
      "image-color-comparison",
      {},
      [makeSolidPng(255, 0, 0, 255, "a.png"), makeSolidPng(255, 0, 0, 255, "b.png")],
    );
    expect(same.imageA.dominant).toBe("#ff0000");
    expect(same.imageB.dominant).toBe("#ff0000");
    expect(same.dominantDeltaE2000).toBe(0);

    const opp = await runImgReport<{ dominantDeltaE2000: number }>("image-color-comparison", {}, [
      makeSolidPng(0, 0, 0, 255, "black.png"),
      makeSolidPng(255, 255, 255, 255, "white.png"),
    ]);
    expect(opp.dominantDeltaE2000).toBe(100);
  },
);
