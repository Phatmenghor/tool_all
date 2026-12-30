/* eslint-disable @typescript-eslint/no-explicit-any -- harness calls untyped tool tables */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { PDFDocument, PDFName, PDFRawStream } from "@cantoo/pdf-lib";
import JSZip from "jszip";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

type Convert = (slug: string, filename: string, input: Buffer, options?: Record<string, unknown>) => Promise<Buffer>;

describe.skipIf(!process.env.TOOLS_CHROME || !process.env.TOOLS_PLAYWRIGHT_CORE)("F010 browser engines", () => {
  let convert: Convert;
  let closeServer: (() => Promise<void>) | undefined;
  let closeBrowser: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    const { chromium } = createRequire(import.meta.url)(process.env.TOOLS_PLAYWRIGHT_CORE!);
    const { createServer } = await import("vite");
    const root = path.resolve(__dirname, "../../../..");
    const server = await createServer({
      root,
      configFile: false,
      logLevel: "error",
      appType: "custom",
      resolve: { alias: { "@": path.join(root, "src") } },
      optimizeDeps: {
        noDiscovery: true,
        include: [
          "jszip",
          "docx-preview",
          "pptx-preview",
          "html2canvas",
          "jspdf",
          "jspdf-autotable",
          "fflate",
          "exceljs",
          "jpeg-js",
          "upng-js",
          "utif2",
          "gifuct-js",
          "gifenc",
          "heic-decode",
          "mammoth",
          "@cantoo/pdf-lib",
          "pdfjs-dist/legacy/build/pdf.mjs",
          "nprogress",
          "iconv-lite",
          "markdown-it",
          "marked",
          "pako",
          "pptxgenjs",
        ],
      },
      server: { host: "127.0.0.1", port: 0, hmr: false },
    });
    closeServer = () => server.close();
    server.middlewares.use("/fixture.html", (_request, response) => {
      response.setHeader("Content-Type", "text/html");
      response.end('<!doctype html><html lang="en"><title>F010 engine fixture</title></html>');
    });
    await server.listen();
    const browser = await chromium.launch({ executablePath: process.env.TOOLS_CHROME });
    closeBrowser = () => browser.close();
    const page = await browser.newPage();
    await page.goto(new URL("fixture.html", server.resolvedUrls!.local[0]).href);
    convert = async (slug, filename, input, options = {}) => {
      const result: number[] = await page.evaluate(
        async ({
          slug,
          filename,
          bytes,
          options,
        }: {
          slug: string;
          filename: string;
          bytes: number[];
          options: Record<string, unknown>;
        }) => {
          const load = new Function("u", "return import(u)") as (url: string) => Promise<any>;
          const file = new File([Uint8Array.from(bytes)], filename);
          let blob: Blob;
          if (slug.endsWith("-to-pdf")) {
            const { MIGRATED_PDF_TOOLS } = await load("/src/tools/pdf/operations.ts");
            const [output] = await MIGRATED_PDF_TOOLS[slug].runBatch({ items: [{ file }], options });
            blob = output.blob;
          } else {
            const engines =
              slug === "powerpoint-to-images"
                ? (await load("/src/tools/client/office/index.ts")).OFFICE_ENGINES
                : (await load("/src/tools/client/image/index.ts")).IMAGE_ENGINES;
            ({ blob } = await engines[slug]({ files: [file], text: "", options }));
          }
          return Array.from(new Uint8Array(await blob.arrayBuffer()));
        },
        { slug, filename, bytes: [...input], options },
      );
      return Buffer.from(result);
    };
  }, 60_000);

  afterAll(async () => {
    try {
      await closeBrowser?.();
    } finally {
      await closeServer?.();
    }
  });

  it.each([
    ["jpg-to-webp", "jpeg", "webp"],
    ["png-to-webp", "png", "webp"],
    ["webp-to-jpg", "webp", "jpeg"],
    ["webp-to-png", "webp", "png"],
  ] as const)("%s preserves the format, dimensions, and both color swatches", async (slug, from, to) => {
    const swatches = [
      [220, 30, 25],
      [10, 65, 220],
    ];
    const pixels = Buffer.alloc(32 * 16 * 3);
    for (let i = 0; i < 32 * 16; i++) pixels.set(swatches[i % 32 < 16 ? 0 : 1], i * 3);
    const fixture = await sharp(pixels, { raw: { width: 32, height: 16, channels: 3 } })
      .toFormat(from)
      .toBuffer();
    const result = sharp(await convert(slug, `swatches.${from}`, fixture, { quality: 95 }));
    expect(await result.metadata()).toMatchObject({ width: 32, height: 16, format: to });
    const decoded = await result.removeAlpha().raw().toBuffer();
    for (const [side, x] of [4, 28].entries()) {
      const sample = decoded.subarray((8 * 32 + x) * 3, (8 * 32 + x) * 3 + 3);
      sample.forEach((channel, i) => expect(Math.abs(channel - swatches[side][i])).toBeLessThan(10));
    }
  });

  const fixture = (filename: string) => readFile(path.resolve(__dirname, "../../../../../testing/pdfs", filename));

  async function expectVisibleInk(image: Buffer | Uint8Array) {
    const gray = await sharp(image).greyscale().toBuffer();
    const { min, max } = (await sharp(gray).stats()).channels[0];
    expect(min).toBeLessThan(100);
    expect(max).toBeGreaterThan(240);
  }

  it("powerpoint-to-images renders one nonblank 10 by 7.5 inch slide at 96 DPI", async () => {
    const filename = "powerpoint-to-pdf.pptx";
    const result = await convert("powerpoint-to-images", filename, await fixture(filename), { dpi: 96, firstSlide: 1, lastSlide: 1 });
    const archive = await JSZip.loadAsync(result);
    const images = Object.values(archive.files).filter((file) => !file.dir);
    expect(images).toHaveLength(1);
    const image = await images[0].async("nodebuffer");
    expect(await sharp(image).metadata()).toMatchObject({ width: 960, height: 720, format: "png" });
    await expectVisibleInk(image);
  });

  it.each([
    ["powerpoint-to-pdf", "powerpoint-to-pdf.pptx", 960, 720],
    ["word-to-pdf", "word-to-pdf.docx", 612, 792],
  ] as const)("%s embeds a nonblank raster onto one correctly sized PDF page", async (slug, filename, width, height) => {
    const result = await convert(slug, filename, await fixture(filename));
    const pdf = await PDFDocument.load(result);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getSize()).toEqual({ width, height });
    const images = pdf.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .filter(
        (object): object is PDFRawStream =>
          object instanceof PDFRawStream && object.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"),
      );
    expect(images).toHaveLength(1);
    await expectVisibleInk(images[0].getContents());
  });
});
