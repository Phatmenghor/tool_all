import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { expect, it } from "vitest";
import { MIGRATED_PDF_TOOLS } from "../operations";
import { pdfToPptxResult } from "../convert-extra-engines";
import { encodePng } from "../extract-images-engine";
import { extractPdfPagesText } from "../pdf-shared";

/** Three pages, each with one known line. */
async function fixture(words = ["Alpha ledger", "Bravo ledger", "Charlie ledger"]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const word of words) doc.addPage([300, 400]).drawText(word, { x: 40, y: 300, size: 14, font });
  return new File([(await doc.save()).slice().buffer], "ledger.pdf");
}

async function run(slug: string, file: File, values: Record<string, unknown> = {}) {
  const tool = MIGRATED_PDF_TOOLS[slug];
  const [item] = await tool.runBatch({ items: [{ file }], values } as Parameters<typeof tool.runBatch>[0]);
  return (item as { blob: Blob }).blob;
}

const lines = async (blob: Blob) => (await extractPdfPagesText(blob, {})).pages.map((page) => page.lines);

it("add-page-numbers prints the running number on each selected page", async () => {
  const out = await run("add-page-numbers", await fixture(), {
    position: "bottom-center",
    format: "n",
    startNumber: 7,
    fontSize: 11,
    colorHex: "#000000",
    margin: 24,
    pages: "2-3",
  });
  expect(await lines(out)).toEqual([["Alpha ledger"], ["Bravo ledger", "7"], ["Charlie ledger", "8"]]);
});

it("watermark-pdf stamps the text only on the selected page", async () => {
  const out = await run("watermark-pdf", await fixture(), {
    text: "SECRET",
    style: "diagonal",
    font: "sans",
    fontSize: 30,
    opacity: 40,
    colorHex: "#ff0000",
    rotation: 0,
    shadow: false,
    outline: false,
    pages: "2",
  });
  const pages = await lines(out);
  expect(pages.map((page) => page.join(" ").includes("SECRET"))).toEqual([false, true, false]);
  expect(pages[1].join(" ")).toContain("Bravo ledger");
});

it("compress-pdf keeps every page and its text without growing", async () => {
  const input = await fixture();
  const out = await run("compress-pdf", input, { level: "recommended" });
  expect(out.size).toBeLessThanOrEqual(input.size);
  expect(await lines(out)).toEqual([["Alpha ledger"], ["Bravo ledger"], ["Charlie ledger"]]);
});

it("excel-to-pdf prints every cell of both sheets", async () => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Stock").addRows([
    ["item", "count"],
    ["bolts", 417],
  ]);
  book.addWorksheet("Staff").addRows([["name"], ["Dara"]]);
  const out = await run("excel-to-pdf", new File([await book.xlsx.writeBuffer()], "two.xlsx"));
  const text = (await lines(out)).map((page) => page.join(" "));
  expect(text).toHaveLength(2);
  for (const cell of ["Stock", "item", "count", "bolts", "417"]) expect(text[0]).toContain(cell);
  for (const cell of ["Staff", "name", "Dara"]) expect(text[1]).toContain(cell);
}, 60000);

it("pdf-to-word writes the page lines in order", async () => {
  const zip = await JSZip.loadAsync(await (await run("pdf-to-word", await fixture())).arrayBuffer());
  const xml = new DOMParser().parseFromString(await zip.file("word/document.xml")!.async("string"), "application/xml");
  const text = Array.from(xml.getElementsByTagNameNS("*", "t"), (node) => node.textContent).filter((t) => t?.trim());
  expect(text).toEqual(["Alpha ledger", "Bravo ledger", "Charlie ledger"]);
});

it("pdf-to-excel puts the page text into worksheet cells", async () => {
  const out = await run("pdf-to-excel", await fixture(["Alpha ledger"]));
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await out.arrayBuffer());
  const cells: string[] = [];
  book.eachSheet((sheet) => sheet.eachRow((row) => row.eachCell((cell) => void cells.push(cell.text))));
  expect(cells.join(" ")).toContain("Alpha ledger");
});

it("pdf-to-powerpoint makes one slide per rendered page, sized like the page", async () => {
  const png = await encodePng({ width: 4, height: 6, colorType: 2, bitDepth: 8, data: new Uint8Array(72).fill(200) });
  // page drawing needs a canvas, so two rendered pages of 300x600 px at 150 dpi are supplied
  const render = async () =>
    [1, 2].map((n) => ({
      pageNumber: n,
      filename: `p${n}.png`,
      blob: new Blob([png as BlobPart], { type: "image/png" }),
      width: 300,
      height: 600,
    }));
  const out = await pdfToPptxResult(await fixture(), { render, dpi: 150 });
  const zip = await JSZip.loadAsync(await out.blob.arrayBuffer());
  expect(Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))).toHaveLength(2);
  // 2in x 4in in EMU
  expect(await zip.file("ppt/presentation.xml")!.async("string")).toContain('cx="1828800" cy="3657600"');
});
