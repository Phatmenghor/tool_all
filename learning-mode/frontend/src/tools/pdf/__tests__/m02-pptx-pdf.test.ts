/* PowerPoint to PDF without a browser: the real pptx-preview and jsPDF run in jsdom, only the rasteriser is
 * replaced, so no picture is verified here. Also the empty-input refusal of PDF to PowerPoint. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pdfToPptxResult } from "../convert-extra-engines";
import { pptxToPdf } from "../office-to-pdf";

const state = vi.hoisted(() => ({ destroyed: 0, fake: null as number | null, broken: false, throws: false }));
/** A 1x1 white JPEG, standing in for the drawn slide. */
const JPEG =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";

vi.mock("html2canvas", () => ({
  default: async () => {
    if (state.throws) throw new Error("canvas exploded");
    return { toDataURL: () => JPEG };
  },
}));
vi.mock("pptx-preview", async (original) => {
  const real = await original<typeof import("pptx-preview")>();
  return {
    init: (host: HTMLElement, options: Parameters<typeof real.init>[1]) => {
      const made = real.init(host, options);
      const destroy = made.destroy.bind(made);
      made.destroy = () => {
        state.destroyed++;
        destroy();
      };
      if (state.broken) made.preview = async () => Promise.reject(new Error("bad deck"));
      else if (state.fake !== null)
        made.preview = async () => {
          for (let i = 0; i < state.fake!; i++) host.appendChild(document.createElement("div")).className = "pptx-preview-slide-wrapper";
        };
      return made;
    },
  };
});

const deck = readFileSync(path.resolve(__dirname, "../../../../../testing/pdfs/powerpoint-to-pdf-2.pptx"));
const file = () => new File([new Uint8Array(deck)], "deck.pptx");
const size = { offsetWidth: 1280, offsetHeight: 720 };

beforeEach(() => {
  Object.assign(state, { destroyed: 0, fake: null, broken: false, throws: false });
  // jsdom has no layout
  for (const [key, value] of Object.entries(size))
    Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
});
afterEach(() => {
  for (const key of Object.keys(size)) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
  expect(document.body.children).toHaveLength(0);
});

describe("powerpoint-to-pdf, everything except the drawing", () => {
  it("writes one page per slide at the slide's size and destroys the previewer", async () => {
    const out = await pptxToPdf(file(), "Quarter report.pptx");
    expect(out).toMatchObject({ filename: "Quarter report.pdf", pageCount: 4, summary: "4 slides" });
    expect(out.blob.type).toBe("application/pdf");
    const pdf = await out.blob.text();
    expect(pdf.startsWith("%PDF-")).toBe(true);
    const boxes = [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(boxes).toEqual(Array(4).fill([960, 540])); // 1280 x 720 px in points
    expect(state.destroyed).toBe(1);
  });

  it.each(["", "plain text"])("refuses input that is not a .pptx (%j)", async (text) => {
    await expect(pptxToPdf(new File([text], "x.pptx"), "x.pptx")).rejects.toThrow();
    expect(state.destroyed).toBe(0);
  });

  it("takes 80 slides and refuses 81 and none, destroying the previewer each time", async () => {
    state.fake = 80;
    expect((await pptxToPdf(file(), "a.pptx")).pageCount).toBe(80);
    for (const count of [81, 0]) {
      state.fake = count;
      await expect(pptxToPdf(file(), "a.pptx")).rejects.toThrow();
    }
    expect(state.destroyed).toBe(3);
  }, 60_000);

  it.each(["broken", "throws"] as const)("destroys the previewer after a failure (%s)", async (kind) => {
    state[kind] = true;
    await expect(pptxToPdf(file(), "a.pptx")).rejects.toThrow();
    expect(state.destroyed).toBe(1);
  });
});

it("pdf-to-powerpoint refuses a PDF that renders no page", async () => {
  await expect(pdfToPptxResult(new File(["%PDF-1.4"], "x.pdf"), { render: async () => [] })).rejects.toThrow();
});
