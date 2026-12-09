/**
 * Direct coverage for six CLIENT_SIDE PDF tools, run through their real catalog `runBatch` (the code the tool page
 * calls): convert-pdf-to-grayscale, pdf-to-jpg, pdf-to-png, pdf-to-webp, pdf-to-txt and webp-to-pdf.
 *
 * jsdom has no real canvas or image decoding, so only those browser primitives are swapped for @napi-rs/canvas
 * (the same Skia encoders/decoders a browser has): `<canvas>` with getContext / toBlob, `Image` decoding and
 * `URL.createObjectURL`. pdf.js, pdf-lib, the ZIP packaging and every option are the production code paths.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createCanvas, Image as SkiaImage, loadImage } from "@napi-rs/canvas";
import { PDFDocument, StandardFonts, rgb } from "@cantoo/pdf-lib";
import JSZip from "jszip";
import { MIGRATED_PDF_TOOLS, type BatchResultItem } from "../catalog";
import { forEachPageRaster } from "../raster-shared";

const skiaCanvas = (w: number, h: number) => createCanvas(w, h) as never;

// ---------------------------------------------------------------------------------------------- browser primitives
type Mime = "image/png" | "image/jpeg" | "image/webp";
const blobUrls = new Map<string, Blob>();
let urlSeq = 0;
const realCreateElement = document.createElement.bind(document);
const realImage = globalThis.Image;
const realCreateObjectURL = URL.createObjectURL;
const realRevokeObjectURL = URL.revokeObjectURL;

function browserLikeCanvas() {
  const c = createCanvas(1, 1);
  return {
    get width() { return c.width; },
    set width(v: number) { c.width = v; },
    get height() { return c.height; },
    set height(v: number) { c.height = v; },
    getContext: (t: "2d") => c.getContext(t),
    toBlob(cb: (b: Blob | null) => void, mime: Mime = "image/png", quality?: number) {
      const q = quality === undefined ? undefined : Math.round(quality * 100);
      const enc = mime === "image/jpeg" ? c.encode("jpeg", q) : mime === "image/webp" ? c.encode("webp", q) : c.encode("png");
      enc.then((buf) => cb(new Blob([new Uint8Array(buf)], { type: mime })), () => cb(null));
    },
  };
}

/** `new Image(); img.src = blobUrl` decoded by Skia, so it can be drawn on the canvas above. */
function BlobImage(): SkiaImage {
  const img = new SkiaImage();
  const skiaSrc = Object.getOwnPropertyDescriptor(SkiaImage.prototype, "src");
  Object.defineProperty(img, "src", {
    configurable: true,
    get: () => "",
    set: (url: string) => {
      const blob = blobUrls.get(url);
      if (!blob) { queueMicrotask(() => img.onerror?.(new Error("unknown url") as never)); return; }
      blob.arrayBuffer().then((ab) => skiaSrc?.set?.call(img, Buffer.from(ab)));
    },
  });
  return img;
}

beforeAll(() => {
  document.createElement = ((tag: string, opts?: ElementCreationOptions) =>
    tag.toLowerCase() === "canvas" ? (browserLikeCanvas() as unknown as HTMLCanvasElement) : realCreateElement(tag, opts)) as typeof document.createElement;
  (globalThis as unknown as { Image: unknown }).Image = BlobImage;
  URL.createObjectURL = (b: Blob | MediaSource) => { const u = `blob:test/${++urlSeq}`; blobUrls.set(u, b as Blob); return u; };
  URL.revokeObjectURL = (u: string) => { blobUrls.delete(u); };
});

afterAll(() => {
  document.createElement = realCreateElement as typeof document.createElement;
  (globalThis as unknown as { Image: unknown }).Image = realImage;
  URL.createObjectURL = realCreateObjectURL;
  URL.revokeObjectURL = realRevokeObjectURL;
});

// ---------------------------------------------------------------------------------------------- fixtures
const PAGE = 200; // points; at 72 dpi one point is one pixel

/** Three pages: a red square bottom-left, a blue square top-right, and "Page N marker" text. */
async function colourPdf(name = "colour.pdf"): Promise<File> {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) {
    const p = d.addPage([PAGE, PAGE]);
    p.drawRectangle({ x: 10, y: 10, width: 80, height: 80, color: rgb(1, 0, 0) });
    p.drawRectangle({ x: 110, y: 110, width: 80, height: 80, color: rgb(0, 0.4, 1) });
    p.drawText(`Page ${i} marker`, { x: 10, y: 160, size: 12, font, color: rgb(0, 0, 0) });
  }
  return new File([await d.save()], name, { type: "application/pdf" });
}

async function webpFile(name: string, w: number, h: number, colour: string): Promise<File> {
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, w, h);
  return new File([new Uint8Array(await c.encode("webp", 90))], name, { type: "image/webp" });
}

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const ascii = (u: Uint8Array, from: number, to: number) => String.fromCharCode(...u.slice(from, to));

function run(slug: string, items: { file: File }[], values: Record<string, unknown>): Promise<BatchResultItem[]> {
  const tool = MIGRATED_PDF_TOOLS[slug];
  expect(tool, `${slug} is registered`).toBeTruthy();
  return tool.runBatch({ items, values } as Parameters<typeof tool.runBatch>[0]);
}

function images(item: BatchResultItem) {
  if (item.kind !== "images") throw new Error(`expected images, got ${item.kind}`);
  return item;
}

function pdf(item: BatchResultItem) {
  if (item.kind !== "pdf") throw new Error(`expected pdf, got ${item.kind}`);
  return item;
}

async function pixel(blob: Blob, x: number, y: number): Promise<[number, number, number]> {
  const img = await loadImage(Buffer.from(await blob.arrayBuffer()));
  const c = createCanvas(img.width, img.height);
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(x, y, 1, 1).data;
  return [d[0], d[1], d[2]];
}

// ---------------------------------------------------------------------------------------------- page -> image tools
describe.each([
  { slug: "pdf-to-jpg", ext: "jpg", magic: (u: Uint8Array) => u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff, lossy: true },
  { slug: "pdf-to-png", ext: "png", magic: (u: Uint8Array) => ascii(u, 1, 4) === "PNG", lossy: false },
  { slug: "pdf-to-webp", ext: "webp", magic: (u: Uint8Array) => ascii(u, 0, 4) === "RIFF" && ascii(u, 8, 12) === "WEBP", lossy: true },
])("$slug", ({ slug, ext, magic, lossy }) => {
  it("renders every page at the chosen DPI into real images and a matching ZIP", async () => {
    const [res] = await run(slug, [{ file: await colourPdf("report.pdf") }], { dpi: "72", quality: 90, pages: "" });
    const out = images(res);
    expect(out.outputName).toBe(`report_${ext}.zip`);
    expect(out.images.map((i) => i.pageNumber)).toEqual([1, 2, 3]);
    for (const im of out.images) {
      expect(im.filename).toBe(`report_page-${String(im.pageNumber).padStart(3, "0")}.${ext}`);
      expect([im.width, im.height]).toEqual([PAGE, PAGE]);
      expect(magic(await bytes(im.blob))).toBe(true);
    }
    // the red square (bottom-left in PDF space = bottom-left in the image) really is red
    const [r, g, b] = await pixel(out.images[0].blob, 50, PAGE - 50);
    expect(r).toBeGreaterThan(200);
    expect(g).toBeLessThan(60);
    expect(b).toBeLessThan(60);

    const zip = await JSZip.loadAsync(await out.zipBlob.arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual(out.images.map((i) => i.filename).sort());
    expect(out.sizeBytes).toBe(out.zipBlob.size);
  });

  it("honours the page selection and higher DPI", async () => {
    const [res] = await run(slug, [{ file: await colourPdf() }], { dpi: "150", quality: 90, pages: "2-3" });
    const out = images(res);
    expect(out.images.map((i) => i.pageNumber)).toEqual([2, 3]);
    expect(out.images[0].width).toBe(Math.round((PAGE * 150) / 72));
  });

  if (lossy) {
    it("uses the quality option (lower quality gives a smaller file)", async () => {
      const file = await colourPdf();
      const [lo] = await run(slug, [{ file }], { dpi: "150", quality: 20, pages: "1" });
      const [hi] = await run(slug, [{ file }], { dpi: "150", quality: 100, pages: "1" });
      expect(images(lo).images[0].blob.size).toBeLessThan(images(hi).images[0].blob.size);
    });
  }

  it("processes several PDFs in one batch, one ZIP each", async () => {
    const res = await run(slug, [{ file: await colourPdf("a.pdf") }, { file: await colourPdf("b.pdf") }], { dpi: "72", quality: 90, pages: "1" });
    expect(res.map((r) => r.outputName)).toEqual([`a_${ext}.zip`, `b_${ext}.zip`]);
  });

  it("rejects a file that is not a PDF", async () => {
    await expect(run(slug, [{ file: new File([new Uint8Array([1, 2, 3, 4])], "x.pdf") }], { dpi: "72" })).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------------------------- pdf-to-txt
describe("pdf-to-txt", () => {
  it("extracts each page's text in order, with page markers", async () => {
    const [res] = await run("pdf-to-txt", [{ file: await colourPdf("notes.pdf") }], { pages: "" });
    if (res.kind !== "text") throw new Error(res.kind);
    expect(res.outputName).toBe("notes.txt");
    expect(res.mimeLabel).toBe("TXT");
    const order = [1, 2, 3].map((n) => res.text.indexOf(`Page ${n} marker`));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(res.text).toContain("--- Page 1 ---");
    expect(await res.blob.text()).toBe(res.text);
    expect(res.sizeBytes).toBe(res.blob.size);
  });

  it("honours the page selection", async () => {
    const [res] = await run("pdf-to-txt", [{ file: await colourPdf() }], { pages: "2" });
    if (res.kind !== "text") throw new Error(res.kind);
    expect(res.text).toContain("Page 2 marker");
    expect(res.text).not.toContain("Page 1 marker");
    expect(res.text).not.toContain("Page 3 marker");
  });
});

// ---------------------------------------------------------------------------------------------- grayscale
describe("convert-pdf-to-grayscale", () => {
  it("returns a PDF with the same pages whose every pixel is grey (R = G = B)", async () => {
    const [res] = await run("convert-pdf-to-grayscale", [{ file: await colourPdf("colour.pdf") }], { dpi: "72" });
    const out = pdf(res);
    expect(out.outputName).toBe("colour_grayscale.pdf");
    expect(out.pageCount).toBe(3);
    const doc = await PDFDocument.load(await bytes(out.blob));
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getPage(0).getSize()).toEqual({ width: PAGE, height: PAGE });

    let coloured = 0, dark = 0;
    await forEachPageRaster(new File([out.blob], "g.pdf"), { dpi: 72, canvas: skiaCanvas }, async (r) => {
      for (let p = 0; p < r.data.length; p += 4) {
        if (r.data[p] !== r.data[p + 1] || r.data[p + 1] !== r.data[p + 2]) coloured++;
        if (r.data[p] < 128) dark++;
      }
    });
    expect(coloured).toBe(0);
    expect(dark).toBeGreaterThan(1000); // the squares survive as grey shapes, not a blank page
  });

  it("processes a batch, one grayscale PDF per input", async () => {
    const res = await run("convert-pdf-to-grayscale", [{ file: await colourPdf("a.pdf") }, { file: await colourPdf("b.pdf") }], { dpi: "72" });
    expect(res.map((r) => r.outputName)).toEqual(["a_grayscale.pdf", "b_grayscale.pdf"]);
  });
});

// ---------------------------------------------------------------------------------------------- webp-to-pdf
describe("webp-to-pdf", () => {
  it("combines WebP images into one PDF, one page each, in upload order", async () => {
    const files = [await webpFile("one.webp", 300, 150, "#ff0000"), await webpFile("two.webp", 120, 240, "#0000ff")];
    const res = await run("webp-to-pdf", files.map((file) => ({ file })), { pageSize: "fit", margin: 10, combine: true });
    expect(res).toHaveLength(1);
    const out = pdf(res[0]);
    expect(out.outputName).toBe("images_combined.pdf");
    expect(out.pageCount).toBe(2);
    const doc = await PDFDocument.load(await bytes(out.blob));
    // "fit" = image size plus the margin on each side
    expect(doc.getPage(0).getSize()).toEqual({ width: 320, height: 170 });
    expect(doc.getPage(1).getSize()).toEqual({ width: 140, height: 260 });

    // the pictures are really embedded: page 1 renders red, page 2 blue
    const centres: number[][] = [];
    await forEachPageRaster(new File([out.blob], "w.pdf"), { dpi: 72, canvas: skiaCanvas }, async (r) => {
      const i = (Math.floor(r.height / 2) * r.width + Math.floor(r.width / 2)) * 4;
      centres.push([r.data[i], r.data[i + 1], r.data[i + 2]]);
    });
    expect(centres[0][0]).toBeGreaterThan(200);
    expect(centres[0][2]).toBeLessThan(60);
    expect(centres[1][2]).toBeGreaterThan(200);
    expect(centres[1][0]).toBeLessThan(60);
  });

  it("creates one PDF per image on a standard page size when not combining", async () => {
    const files = [await webpFile("a.webp", 200, 100, "#00ff00"), await webpFile("b.webp", 100, 200, "#00ff00")];
    const sizes = async (orientation: string) => {
      const res = await run("webp-to-pdf", files.map((file) => ({ file })), { pageSize: "A4", orientation, margin: 16, combine: false });
      expect(res.map((r) => r.outputName)).toEqual(["a.pdf", "b.pdf"]);
      return Promise.all(res.map(async (r) => {
        const doc = await PDFDocument.load(await bytes(pdf(r).blob));
        expect(doc.getPageCount()).toBe(1);
        const { width, height } = doc.getPage(0).getSize();
        return [Math.round(width), Math.round(height)];
      }));
    };
    // auto (the default): the wide image gets a wide page, the tall one a tall page
    expect(await sizes("auto")).toEqual([[842, 595], [595, 842]]);
    // portrait: every page stays tall A4
    expect(await sizes("portrait")).toEqual([[595, 842], [595, 842]]);
  });

  it("rejects a file that is not a decodable image", async () => {
    const bad = new File([new Uint8Array([0, 1, 2, 3, 4, 5])], "broken.webp", { type: "image/webp" });
    await expect(run("webp-to-pdf", [{ file: bad }], { pageSize: "A4", margin: 16, combine: true })).rejects.toThrow();
  });
});
