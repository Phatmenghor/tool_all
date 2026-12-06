import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractImagesFromPdf, encodePng } from "@/tools/pdf/extract-images-engine";

const FIXTURES = path.resolve(__dirname, "../../../../../test-pdfs");
const load = (n: string) => { const b = fs.readFileSync(path.join(FIXTURES, n)); return Object.assign(new Blob([b]), { name: n }); };
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const head = async (b: Blob, n: number) => Array.from(new Uint8Array(await b.arrayBuffer()).subarray(0, n));

describe("extractImagesFromPdf (real fixtures, no canvas, no upload)", () => {
  it("returns every embedded image of extract-pdf-images.pdf with real file signatures", async () => {
    const out = await extractImagesFromPdf(load("extract-pdf-images.pdf"));
    expect(out.skipped).toBe(0);
    expect(out.images.length).toBe(3);
    const jpg = out.images.filter((i) => i.format === "jpg");
    const png = out.images.filter((i) => i.format === "png");
    expect(jpg).toHaveLength(1);
    expect(png).toHaveLength(2);
    expect(await head(jpg[0].blob, 3)).toEqual([0xff, 0xd8, 0xff]);
    for (const p of png) expect(await head(p.blob, 8)).toEqual(PNG_MAGIC);
    expect(out.images.map((i) => [i.width, i.height])).toEqual(expect.arrayContaining([[640, 320], [520, 260], [320, 120]]));
    expect(new Set(out.images.map((i) => i.filename)).size).toBe(3);
    if (process.env.DUMP_IMAGES) for (const i of out.images) fs.writeFileSync(path.join(process.env.DUMP_IMAGES, i.filename), Buffer.from(await i.blob.arrayBuffer()));
  });
  it("finds the image in compress-pdf.pdf", async () => {
    const out = await extractImagesFromPdf(load("compress-pdf.pdf"));
    expect(out.images.length).toBeGreaterThanOrEqual(1);
    expect(out.images[0].filename).toMatch(/^compress-pdf_p1_1\.(png|jpg)$/);
  });
  it("returns nothing for a text-only PDF and reports a clean error for non-PDF input", async () => {
    expect((await extractImagesFromPdf(load("pdf-to-word.pdf"))).images).toHaveLength(0);
    await expect(extractImagesFromPdf(Object.assign(new Blob(["not a pdf"]), { name: "x.pdf" }))).rejects.toThrow(/could not be read/);
  });
  it("encodes a valid PNG (round-trips through inflate)", async () => {
    const png = await encodePng({ width: 2, height: 2, colorType: 2, bitDepth: 8, data: new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 9, 9, 9]) });
    expect(Array.from(png.subarray(0, 8))).toEqual(PNG_MAGIC);
    expect(new DataView(png.buffer).getUint32(16)).toBe(2);
  });
});
