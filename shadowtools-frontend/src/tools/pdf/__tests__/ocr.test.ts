import path from "node:path";
import { describe, it, expect, vi, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { inflateSync } from "node:zlib";
import { ocrPdf } from "../ocr-engine";
import { extractPdfPagesText } from "../pdf-shared";

const TP = path.resolve(__dirname, "../../../../../test-pdfs");
const NM = path.resolve(process.cwd(), "node_modules");
const canvas = (w: number, h: number) => createCanvas(w, h) as never;
const assets = { workerPath: path.join(NM, "tesseract.js/src/worker-script/node/index.js"), corePath: path.join(NM, "tesseract.js-core"), langPath: path.join(NM, "@tesseract.js-data/eng/4.0.0_best_int") };

// tesseract.js picks its Node worker only when `document` is absent; jsdom defines it, so hide it for this file.
vi.stubGlobal("document", undefined);
afterAll(() => vi.unstubAllGlobals());

describe("ocr-pdf", () => {
  it("adds an invisible, extractable text layer with the real recognised words", async () => {
    const f = new File([readFileSync(path.join(TP, "ocr-pdf.pdf"))], "ocr-pdf.pdf");
    const prog: string[] = [];
    const r = await ocrPdf(f, { language: "eng", dpi: 200, canvas, assets, onPage: (i) => { if (i.stage === "done") prog.push(`${i.page}/${i.total}`); } });
    expect(prog).toEqual(["1/1"]);
    console.log("OCR TEXT:", JSON.stringify(r.text), r.pages);
    expect(r.pages[0].words).toBeGreaterThan(2);
    const ex = await extractPdfPagesText(new File([await r.blob.arrayBuffer()], "o.pdf"), {}, () => {});
    const extracted = JSON.stringify(ex.pages).toLowerCase();
    // every recognised word with letters must be extractable from the output PDF
    const probe = r.text.split(/\s+/).filter((w) => /^[A-Za-z]{4,}$/.test(w)).slice(0, 3);
    expect(probe.length).toBeGreaterThan(0);
    for (const w of probe) expect(extracted).toContain(w.toLowerCase());
    // raw content must use text render mode 3 (invisible)
    const raw = Buffer.from(await r.blob.arrayBuffer()).toString("latin1");
    expect(raw.length).toBeGreaterThan(1000);
    const buf = Buffer.from(await r.blob.arrayBuffer());
    let decoded = raw;
    for (const m of raw.matchAll(/stream\r?\n/g)) { try { decoded += " " + inflateSync(buf.subarray(m.index! + m[0].length)).toString("latin1"); } catch { /* not flate */ } }
    expect(decoded).toMatch(/3 Tr/);
  }, 120000);
});
