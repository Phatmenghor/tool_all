import ExcelJS from "exceljs";
import JSZip from "jszip";
import { expect, it } from "vitest";
import { loadCategoryTool } from "@/tools/client";

const wordNs = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const paragraph = (xml: string) => `<w:p><w:r>${xml}</w:r></w:p>`;

async function docx(body: string, core?: string) {
  const zip = new JSZip();
  zip.file("word/document.xml", `<w:document xmlns:w="${wordNs}"><w:body>${body}</w:body></w:document>`);
  if (core) zip.file("docProps/core.xml", core);
  return new File([await zip.generateAsync({ type: "arraybuffer" })], "fixture.docx");
}

async function xlsx(name: string, sheets: Record<string, ExcelJS.CellValue[][]>) {
  const book = new ExcelJS.Workbook();
  for (const [title, rows] of Object.entries(sheets)) book.addWorksheet(title).addRows(rows);
  return new File([await book.xlsx.writeBuffer()], name);
}

async function run(slug: string, files: File[], options: Record<string, unknown> = {}) {
  const tool = await loadCategoryTool("document-office-tools", slug);
  const result = await tool.run({ text: "", files, options });
  const content = result.file?.content;
  if (typeof content === "string") return new Blob([content]);
  if (!(content instanceof Blob)) throw new Error(`Missing file output for ${slug}`);
  return content;
}

const heading = '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>សួស្តី &amp; &lt;Q&gt;</w:t></w:r></w:p>';
const bold = paragraph("<w:rPr><w:b/></w:rPr><w:t>East</w:t>");
const lineBreak = paragraph("<w:t>One</w:t><w:br/><w:t>Two</w:t>");

it.each([
  ["word-to-txt", { blankLines: false }, "សួស្តី & <Q>\nEast\nOne\nTwo\n"],
  ["word-to-html", { fullPage: false }, "<h1>សួស្តី &amp; &lt;Q&gt;</h1>\n<p><strong>East</strong></p>\n<p>One<br>Two</p>\n"],
  ["word-to-markdown", {}, "# សួស្តី & \\<Q\\>\n\n**East**\n\nOne  \nTwo\n"],
] as const)("%s matches the complete hand-authored conversion", async (slug, options, expected) => {
  const result = await run(slug, [await docx(heading + bold + lineBreak)], options);
  expect(await result.text()).toBe(expected);
});

it("merge-word-documents preserves order, run formatting and the page boundary", async () => {
  const result = await run("merge-word-documents", [await docx(bold), await docx(paragraph("<w:t>West</w:t>"))], { pageBreak: true });
  const zip = await JSZip.loadAsync(await result.arrayBuffer());
  const xml = new DOMParser().parseFromString(await zip.file("word/document.xml")!.async("string"), "application/xml");
  const paragraphs = Array.from(xml.getElementsByTagNameNS(wordNs, "p"));
  expect(
    paragraphs.map((p) => ({
      text: p.textContent,
      bold: p.getElementsByTagNameNS(wordNs, "b").length > 0,
      breakType: p.getElementsByTagNameNS(wordNs, "br")[0]?.getAttributeNS(wordNs, "type") ?? null,
    })),
  ).toEqual([
    { text: "East", bold: true, breakType: null },
    { text: "", bold: false, breakType: "page" },
    { text: "West", bold: false, breakType: null },
  ]);
});

it("remove-office-metadata retains the requested title and document XML while clearing personal properties", async () => {
  const coreNs = "http://schemas.openxmlformats.org/package/2006/metadata/core-properties";
  const dcNs = "http://purl.org/dc/elements/1.1/";
  const core = `<cp:coreProperties xmlns:cp="${coreNs}" xmlns:dc="${dcNs}"><dc:title>East &amp; West</dc:title><dc:creator>Example Author</dc:creator><cp:lastModifiedBy>Example Editor</cp:lastModifiedBy></cp:coreProperties>`;
  const file = await docx(heading + bold, core);
  const input = await JSZip.loadAsync(await file.arrayBuffer());
  const result = await run("remove-office-metadata", [file], { keepTitle: true });
  const zip = await JSZip.loadAsync(await result.arrayBuffer());
  const props = new DOMParser().parseFromString(await zip.file("docProps/core.xml")!.async("string"), "application/xml");
  expect(props.documentElement.namespaceURI).toBe(coreNs);
  expect(props.getElementsByTagNameNS(dcNs, "title")[0]?.textContent).toBe("East & West");
  expect(props.getElementsByTagNameNS(dcNs, "creator")[0]?.textContent ?? "").toBe("");
  expect(props.getElementsByTagNameNS(coreNs, "lastModifiedBy")[0]?.textContent ?? "").toBe("");
  expect(await zip.file("word/document.xml")!.async("string")).toBe(await input.file("word/document.xml")!.async("string"));
});

it("merge-excel-workbooks keeps the source in one column when rows extend past the header", async () => {
  const east = await xlsx("east.xlsx", {
    Data: [
      ["Item", "Count"],
      ["bolts", 3],
    ],
  });
  const west = await xlsx("west.xlsx", { Data: [["Item", "Count"], ["washers", 0, "spares"], ["nuts"]] });
  const blob = await run("merge-excel-workbooks", [east, west], { mode: "stack", header: true, addSource: true });
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await blob.arrayBuffer());
  expect(book.worksheets.map((sheet) => sheet.name)).toEqual(["Merged"]);
  const [sheet] = book.worksheets;
  expect(sheet.rowCount).toBe(4);
  expect(sheet.columnCount).toBe(4);
  const rows = Array.from({ length: 4 }, (_, r) => Array.from({ length: 4 }, (_, c) => sheet.getCell(r + 1, c + 1).value ?? ""));
  expect(rows).toEqual([
    ["Item", "Count", "", "Source file"],
    ["bolts", 3, "", "east.xlsx"],
    ["washers", 0, "spares", "west.xlsx"],
    ["nuts", "", "", "west.xlsx"],
  ]);
});

it("split-excel-sheets exports complete CSV members with Unicode and RFC 4180 escaping", async () => {
  const file = await xlsx("ledger.xlsx", {
    East: [
      ["Place", "Note"],
      ["កំពត", 'red, "green"'],
    ],
    West: [
      ["Active", "Count"],
      [false, 0],
    ],
  });
  const out = await run("split-excel-sheets", [file], { format: "csv" });
  const zip = await JSZip.loadAsync(await out.arrayBuffer());
  expect(Object.keys(zip.files).sort()).toEqual(["East.csv", "West.csv"]);
  expect((await zip.file("East.csv")!.async("string")).split(/\r?\n/).filter(Boolean)).toEqual([
    "\ufeffPlace,Note",
    'កំពត,"red, ""green"""',
  ]);
  expect((await zip.file("West.csv")!.async("string")).split(/\r?\n/).filter(Boolean)).toEqual(["\ufeffActive,Count", "FALSE,0"]);
});
