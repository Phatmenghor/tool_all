/* PowerPoint to Images without a browser: the real pptx-preview lays slides out in jsdom and only the
 * rasteriser (html2canvas) is replaced, so no picture is verified here (tool stays NOT_TESTED). */
import { readFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClientToolError, FileOut } from "../../shared/report";
import { PPTX_HANDLERS } from "../pptx";

const raster = vi.hoisted(() => ({
  calls: [] as { text: string; width: string; height: string; scale: number; mime?: string; quality?: number }[],
  canvases: [] as { width: number; height: number }[],
  fail: "" as "" | "throw" | "nullBlob",
}));
const viewer = vi.hoisted(() => ({ fakeSlides: null as number | null, broken: false, destroyed: 0 }));

vi.mock("html2canvas", () => ({
  default: async (el: HTMLElement, opt: { scale: number }) => {
    if (raster.fail === "throw") throw new Error("canvas exploded");
    const call: (typeof raster.calls)[number] = {
      text: el.textContent ?? "",
      width: el.style.width,
      height: el.style.height,
      scale: opt.scale,
    };
    raster.calls.push(call);
    const index = raster.calls.length;
    const canvas = {
      width: 100,
      height: 100,
      toBlob(done: (b: Blob | null) => void, mime: string, quality: number) {
        Object.assign(call, { mime, quality });
        done(raster.fail === "nullBlob" ? null : new Blob([`picture ${index}`], { type: mime }));
      },
    };
    raster.canvases.push(canvas);
    return canvas;
  },
}));

vi.mock("pptx-preview", async (original) => {
  const real = await original<typeof import("pptx-preview")>();
  return {
    init: (host: HTMLElement, options: Parameters<typeof real.init>[1]) => {
      const made = real.init(host, options);
      const destroy = made.destroy.bind(made);
      made.destroy = () => {
        viewer.destroyed++;
        destroy();
      };
      if (viewer.broken) made.preview = async () => Promise.reject(new Error("bad deck"));
      else if (viewer.fakeSlides !== null)
        made.preview = async () => {
          for (let i = 0; i < viewer.fakeSlides!; i++) {
            const slide = host.appendChild(document.createElement("div"));
            slide.className = "pptx-preview-slide-wrapper";
          }
        };
      return made;
    },
  };
});

const run = PPTX_HANDLERS["powerpoint-to-images"];
const TESTING = path.resolve(__dirname, "../../../../../../testing");
const TWO_SLIDES = "fixtures/office/sample.pptx"; // 2 slides, 9144000 x 6858000 EMU = 10 x 7.5 in
const FOUR_SLIDES = "pdfs/powerpoint-to-pdf-2.pptx"; // 4 slides, 12191695 x 6858000 EMU

const read = (file: string) => new Uint8Array(readFileSync(path.join(TESTING, file)));
const deck = (file: string, name = "deck.pptx") => new File([read(file)], name);

/** First visible text of every slide, read straight from the slide XML in presentation order. */
async function slideTitles(file: string): Promise<string[]> {
  const zip = await JSZip.loadAsync(read(file));
  const count = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length;
  return Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const xml = await zip.file(`ppt/slides/slide${i + 1}.xml`)!.async("string");
      return new DOMParser().parseFromString(xml, "application/xml").getElementsByTagNameNS("*", "t")[0].textContent!;
    }),
  );
}

async function convert(file: File, options: Record<string, unknown> = {}) {
  const out = (await run(options, [file])) as FileOut;
  const zip = await JSZip.loadAsync(await out.blob.arrayBuffer());
  const names = Object.keys(zip.files);
  const bodies = await Promise.all(names.map((n) => zip.file(n)!.async("string")));
  return { out, names, bodies, summary: out.summary as Record<string, unknown> };
}

async function failure(file: File, options: Record<string, unknown> = {}) {
  try {
    await run(options, [file]);
  } catch (e) {
    if (e instanceof ClientToolError) return { code: e.code, message: e.message };
    throw e;
  }
  return { code: "no error", message: "" };
}

beforeEach(() => {
  raster.calls.length = 0;
  raster.canvases.length = 0;
  raster.fail = "";
  viewer.fakeSlides = null;
  viewer.broken = false;
  viewer.destroyed = 0;
});
// nothing may stay behind on the page after any run, good or bad
afterEach(() => expect(document.body.children).toHaveLength(0));

describe("powerpoint-to-images, everything except the drawing", () => {
  it.each([
    ["pdfs/powerpoint-to-pdf.pptx", 1],
    [TWO_SLIDES, 2],
    ["images/document-office-tools/powerpoint-to-images.pptx", 2],
    [FOUR_SLIDES, 4],
  ])("finds every slide of %s in order", async (file, count) => {
    const titles = await slideTitles(file);
    expect(titles).toHaveLength(count);
    const { names, summary } = await convert(deck(file));
    expect(names).toEqual(Array.from({ length: count }, (_, i) => `slide-00${i + 1}.png`));
    expect(summary.slides).toBe(count);
    titles.forEach((title, i) => expect(raster.calls[i].text).toContain(title));
  });

  it("defaults to PNG at 110 DPI and names the ZIP after the deck", async () => {
    const { out, bodies, summary } = await convert(deck(TWO_SLIDES, "Q3 sales (final).PPTX"));
    expect(out.filename).toBe("Q3_sales_final-slides.zip");
    expect(out.blob.type).toBe("application/zip");
    expect(summary).toMatchObject({ dpi: 110, format: "png", imageContentType: "image/png", preview: ["slide-001.png", "slide-002.png"] });
    expect(bodies).toEqual(["picture 1", "picture 2"]);
    // 10 in x 110 DPI = 1100 px from a slide laid out 1280 px wide (4:3, so 960 px high)
    expect(raster.calls[0]).toMatchObject({ width: "1280px", height: "960px", mime: "image/png" });
    expect(raster.calls[0].scale).toBeCloseTo(1100 / 1280, 10);
    expect(raster.canvases.every((c) => c.width === 0 && c.height === 0)).toBe(true);
    expect(viewer.destroyed).toBe(1);
  });

  it("uses the chosen JPG format and DPI with the deck's own width", async () => {
    const { names, summary } = await convert(deck(FOUR_SLIDES), { format: "jpg", dpi: 96, lastSlide: 1 });
    expect(names).toEqual(["slide-001.jpg"]);
    expect(summary).toMatchObject({ slides: 1, dpi: 96, imageContentType: "image/jpeg" });
    expect(raster.calls[0]).toMatchObject({ mime: "image/jpeg", quality: 0.88 });
    expect(parseFloat(raster.calls[0].height)).toBeCloseTo((1280 * 6858000) / 12191695, 6);
    expect(raster.calls[0].scale).toBeCloseTo(((12191695 / 914400) * 96) / 1280, 10);
  });

  it.each([
    [{ firstSlide: 2, lastSlide: 3 }, [2, 3]],
    [{ firstSlide: "3" }, [3, 4]],
    [{ lastSlide: 2 }, [1, 2]],
    [{ firstSlide: 4, lastSlide: 500 }, [4]],
    [{ firstSlide: "", lastSlide: 0 }, [1, 2, 3, 4]],
  ])("takes the slide range %o", async (options, numbers) => {
    const titles = await slideTitles(FOUR_SLIDES);
    const { names } = await convert(deck(FOUR_SLIDES), options);
    expect(names).toEqual(numbers.map((n) => `slide-00${n}.png`));
    numbers.forEach((n, i) => expect(raster.calls[i].text).toContain(titles[n - 1]));
  });

  it.each([{ dpi: 49 }, { dpi: 201 }, { dpi: 96.5 }, { dpi: "abc" }, { firstSlide: 501 }, { lastSlide: -1 }, { lastSlide: 501 }])(
    "refuses %o before drawing",
    async (options) => {
      expect((await failure(deck(TWO_SLIDES), options)).code).toBe("INVALID_NUMBER");
      expect(raster.calls).toHaveLength(0);
    },
  );

  it.each([{ dpi: 50 }, { dpi: 200 }])("accepts the limit %o", async (options) => {
    expect((await convert(deck(TWO_SLIDES), options)).summary.dpi).toBe(options.dpi);
  });

  it("refuses a range that starts after the last slide", async () => {
    for (const options of [{ firstSlide: 3 }, { firstSlide: 2, lastSlide: 1 }]) {
      const error = await failure(deck(TWO_SLIDES), options);
      expect(error.code).toBe("CONVERSION_FAILED");
      expect(error.message).toContain("2");
    }
    expect(raster.calls).toHaveLength(0);
  });

  it("draws at most 100 slides in one run and refuses decks over 500", async () => {
    viewer.fakeSlides = 101;
    expect((await failure(deck(TWO_SLIDES))).message).toContain("100");
    expect(raster.calls).toHaveLength(0);
    const { names, summary } = await convert(deck(TWO_SLIDES), { firstSlide: 2 });
    expect([names.length, names[0], names[99]]).toEqual([100, "slide-002.png", "slide-101.png"]);
    expect(summary.preview).toHaveLength(12);
    viewer.fakeSlides = 501;
    expect((await failure(deck(TWO_SLIDES), { lastSlide: 1 })).message).toContain("500");
  });

  it("refuses a deck with no slides", async () => {
    viewer.fakeSlides = 0;
    expect((await failure(deck(TWO_SLIDES))).code).toBe("CONVERSION_FAILED");
  });

  it.each([
    ["wide", 'cx="28346400" cy="6858000"'], // 31 in x 200 DPI = 6200 px
    ["tall", 'cx="9144000" cy="28346400"'],
  ])("refuses pictures over 6000 px (%s slides)", async (_, size) => {
    const zip = await JSZip.loadAsync(read(TWO_SLIDES));
    const xml = await zip.file("ppt/presentation.xml")!.async("string");
    zip.file("ppt/presentation.xml", xml.replace('cx="9144000" cy="6858000"', size));
    const file = new File([await zip.generateAsync({ type: "arraybuffer" })], "huge.pptx");
    expect((await failure(file, { dpi: 200 })).code).toBe("CONVERSION_FAILED");
    expect(raster.calls).toHaveLength(0);
  });

  it.each(["unreadable deck", "throw", "nullBlob"] as const)("reports and cleans up after a failure: %s", async (kind) => {
    if (kind === "unreadable deck") viewer.broken = true;
    else raster.fail = kind;
    const error = await failure(deck(TWO_SLIDES));
    expect(error.code).toBe("CONVERSION_FAILED");
    expect(error.message).not.toBe("");
    expect(viewer.destroyed).toBe(1);
  });
});
