import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import JSZip from "jszip";
import ExcelJS from "exceljs";
import { loadCategoryTool } from "@/tools/client";

async function word(label: string) {
  const zip = new JSZip();
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>' +
      label +
      "</w:t></w:r></w:p></w:body></w:document>",
  );
  zip.file(
    "docProps/core.xml",
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Test Writer</dc:creator></cp:coreProperties>',
  );
  return new File([await zip.generateAsync({ type: "arraybuffer" })], label + ".docx");
}

async function book(sheets: string[]) {
  const workbook = new ExcelJS.Workbook();
  for (const name of sheets) workbook.addWorksheet(name).addRows([["id"], [name + "-item"]]);
  return new File([await workbook.xlsx.writeBuffer()], sheets[0] + ".xlsx");
}

async function output(slug: string, files: File[], options = {}) {
  const tool = await loadCategoryTool("document-office-tools", slug);
  const out = await tool.run({ text: "", options, files });
  const content = out.file?.content;
  if (typeof content === "string") return new Blob([content]);
  if (!(content instanceof Blob)) throw new Error("Expected a downloadable document");
  return content;
}

it.each(["word-to-txt", "word-to-markdown", "word-to-html"])("%s preserves the paragraph", async (slug) => {
  const text = await (await output(slug, [await word("April ledger")], { fullPage: false })).text();
  if (slug === "word-to-html") {
    expect(new DOMParser().parseFromString(text, "text/html").querySelector("p")?.textContent).toBe("April ledger");
  } else {
    expect(text.trim()).toBe("April ledger");
  }
});

it("merge-word-documents keeps paragraph order", async () => {
  const data = await output("merge-word-documents", [await word("East"), await word("West")]);
  const zip = await JSZip.loadAsync(await data.arrayBuffer());
  const xml = new DOMParser().parseFromString(await zip.file("word/document.xml")!.async("string"), "application/xml");
  expect(Array.from(xml.getElementsByTagNameNS("*", "t"), (node) => node.textContent)).toEqual(["East", "West"]);
});

it("remove-office-metadata removes the author and preserves the document", async () => {
  const input = await word("East");
  const src = await JSZip.loadAsync(await input.arrayBuffer());
  const out = await JSZip.loadAsync(await (await output("remove-office-metadata", [input])).arrayBuffer());
  expect(await src.file("docProps/core.xml")!.async("string")).toContain("Test Writer");
  expect(await out.file("docProps/core.xml")!.async("string")).not.toContain("Test Writer");
  expect(await out.file("word/document.xml")!.async("string")).toBe(await src.file("word/document.xml")!.async("string"));
});

it("merge-excel-workbooks appends both values under one header", async () => {
  const out = await output("merge-excel-workbooks", [await book(["East"]), await book(["West"])], { mode: "stack" });
  const result = new ExcelJS.Workbook();
  await result.xlsx.load(await out.arrayBuffer());
  expect(result.worksheets[0].getColumn(1).values.slice(1)).toEqual(["id", "East-item", "West-item"]);
});

it("split-excel-sheets keeps each value in its own CSV", async () => {
  const out = await output("split-excel-sheets", [await book(["East", "West"])], { format: "csv" });
  const zip = await JSZip.loadAsync(await out.arrayBuffer());
  expect(Object.keys(zip.files).sort()).toEqual(["East.csv", "West.csv"]);
  for (const name of ["East", "West"]) {
    expect((await zip.file(name + ".csv")!.async("string")).trim().split(/\r?\n/)).toEqual(["id", name + "-item"]);
  }
});

// Not verified here: the slide renderer needs a real browser.
it.skip("powerpoint-to-images exports only the requested slide at its specified size", async () => {
  const bytes = readFileSync(path.resolve(__dirname, "../../../../../../testing/pdfs/powerpoint-to-pdf.pptx"));
  const src = await JSZip.loadAsync(bytes);
  const xml = new DOMParser().parseFromString(await src.file("ppt/presentation.xml")!.async("string"), "application/xml");
  const size = xml.getElementsByTagNameNS("*", "sldSz")[0];
  const out = await output("powerpoint-to-images", [new File([bytes], "slides.pptx")], { firstSlide: 1, lastSlide: 1, dpi: 96 });
  const archive = await JSZip.loadAsync(await out.arrayBuffer());
  expect(Object.keys(archive.files)).toHaveLength(1);
  const png = Buffer.from(await Object.values(archive.files)[0].async("uint8array"));
  expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(
    ["cx", "cy"].map((key) => Math.round((Number(size.getAttribute(key)) * 96) / 914400)),
  );
});
