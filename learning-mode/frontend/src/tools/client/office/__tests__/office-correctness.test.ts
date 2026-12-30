/* Independent known-answer correctness tests for Document & Office engines. */
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { OFFICE_ENGINES } from "../index";
import { FileOut, TextOut } from "../../shared/report";

async function makeDocx(
  filename: string,
  bodyXml: string,
  opts?: { coreXml?: string; appXml?: string; commentsXml?: string },
): Promise<File> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyXml}</w:body></w:document>`,
  );
  if (opts?.coreXml) zip.file("docProps/core.xml", opts.coreXml);
  if (opts?.appXml) zip.file("docProps/app.xml", opts.appXml);
  if (opts?.commentsXml) zip.file("word/comments.xml", opts.commentsXml);
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  return new File([bytes.slice().buffer], filename, {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

async function makeXlsx(filename: string, sheets: Array<{ name: string; rows: Array<Array<string | number>> }>): Promise<File> {
  const wb = new ExcelJS.Workbook();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name);
    for (const r of s.rows) ws.addRow(r);
  }
  const buf = await wb.xlsx.writeBuffer();
  return new File([new Uint8Array(buf).slice().buffer], filename, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

describe("Document & Office engines correctness", () => {
  it("word-to-txt, word-to-html and word-to-markdown convert headings, bold runs, tables and escape HTML safely", async () => {
    const doc = await makeDocx(
      "brief.docx",
      [
        '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Report &lt;script&gt;</w:t></w:r></w:p>',
        "<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Total</w:t></w:r><w:r><w:t xml:space=\"preserve\"> sales</w:t></w:r></w:p>",
        "<w:tbl><w:tr><w:tc><w:p><w:r><w:t>City</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Qty</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Kampot</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>7</w:t></w:r></w:p></w:tc></w:tr></w:tbl>",
      ].join(""),
    );

    const txtWithTable = (await OFFICE_ENGINES["word-to-txt"]({
      text: "",
      options: { includeTables: true, blankLines: true },
      files: [doc],
    })) as TextOut;
    expect(txtWithTable.text).toContain("Report <script>");
    expect(txtWithTable.text).toContain("City\tQty");
    expect(txtWithTable.text).toContain("Kampot\t7");

    const txtNoTable = (await OFFICE_ENGINES["word-to-txt"]({
      text: "",
      options: { includeTables: false, blankLines: true },
      files: [doc],
    })) as TextOut;
    expect(txtNoTable.text).not.toContain("Kampot");

    const htmlOut = (await OFFICE_ENGINES["word-to-html"]({
      text: "",
      options: { fullPage: false, images: "omit" },
      files: [doc],
    })) as FileOut;
    const html = await htmlOut.blob.text();
    expect(html).toContain("<h1>Report &lt;script&gt;</h1>");
    expect(html).toContain("<p><strong>Total</strong> sales</p>");
    expect(html).toContain("<table><tr><th>City</th><th>Qty</th></tr><tr><td>Kampot</td><td>7</td></tr></table>");

    const mdOut = (await OFFICE_ENGINES["word-to-markdown"]({
      text: "",
      options: { images: "omit" },
      files: [doc],
    })) as TextOut;
    expect(mdOut.text).toContain("# Report \\<script\\>");
    expect(mdOut.text).toContain("**Total** sales");
    expect(mdOut.text).toContain("| City | Qty |");
    expect(mdOut.text).toContain("| Kampot | 7 |");
  });

  it("merge-word-documents joins two DOCX files with a page break", async () => {
    const a = await makeDocx("a.docx", "<w:p><w:r><w:t>First doc</w:t></w:r></w:p>");
    const b = await makeDocx("b.docx", "<w:p><w:r><w:t>Second doc</w:t></w:r></w:p>");

    const merged = (await OFFICE_ENGINES["merge-word-documents"]({
      text: "",
      options: { pageBreak: true, font: "Arial", fontSize: 12 },
      files: [a, b],
    })) as FileOut;
    expect(merged.filename).toBe("merged-document.docx");

    const zip = await JSZip.loadAsync(await merged.blob.arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("text");
    expect(xml).toContain("First doc");
    expect(xml).toContain('w:type="page"');
    expect(xml).toContain("Second doc");
  });

  it("merge-excel-workbooks stacks rows with header once and split-excel-sheets splits each sheet into ZIP", async () => {
    const w1 = await makeXlsx("jan.xlsx", [
      {
        name: "Data",
        rows: [
          ["City", "Qty"],
          ["Phnom Penh", 10],
        ],
      },
    ]);
    const w2 = await makeXlsx("feb.xlsx", [
      {
        name: "Data",
        rows: [
          ["City", "Qty"],
          ["Siem Reap", 20],
        ],
      },
    ]);

    const stacked = (await OFFICE_ENGINES["merge-excel-workbooks"]({
      text: "",
      options: { mode: "stack", header: true, addSource: true },
      files: [w1, w2],
    })) as FileOut;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await stacked.blob.arrayBuffer());
    const ws = wb.getWorksheet("Merged")!;
    expect(ws.rowCount).toBe(3);
    const rowVals = (r: number) => [1, 2, 3].map((c) => ws.getRow(r).getCell(c).value);
    expect(rowVals(1)).toEqual(["City", "Qty", "Source file"]);
    expect(rowVals(2)).toEqual(["Phnom Penh", 10, "jan.xlsx"]);
    expect(rowVals(3)).toEqual(["Siem Reap", 20, "feb.xlsx"]);

    const multi = await makeXlsx("multi.xlsx", [
      { name: "First", rows: [["A"], [1]] },
      { name: "Second", rows: [["B"], [2]] },
    ]);
    const split = (await OFFICE_ENGINES["split-excel-sheets"]({
      text: "",
      options: { format: "csv" },
      files: [multi],
    })) as FileOut;
    const zip = await JSZip.loadAsync(await split.blob.arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual(["First.csv", "Second.csv"]);
    expect((await zip.file("First.csv")!.async("text")).replace(/^\ufeff/, "")).toBe("A\n1\n");
  });

  it("remove-office-metadata clears author, company and reviewer names while honouring keepTitle", async () => {
    const doc = await makeDocx("secret.docx", "<w:p><w:r><w:t>Hello</w:t></w:r></w:p>", {
      coreXml:
        '<?xml version="1.0" encoding="UTF-8"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>My Title</dc:title><dc:creator>Sok Dara</dc:creator></cp:coreProperties>',
      appXml:
        '<?xml version="1.0" encoding="UTF-8"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Company>Secret Corp</Company></Properties>',
      commentsXml:
        '<?xml version="1.0" encoding="UTF-8"?><w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:comment w:id="0" w:author="Chan Nary" w:initials="CN"><w:p><w:r><w:t>Note</w:t></w:r></w:p></w:comment></w:comments>',
    });

    const cleaned = (await OFFICE_ENGINES["remove-office-metadata"]({
      text: "",
      options: { keepTitle: true, anonymizeReviewers: true },
      files: [doc],
    })) as FileOut;
    expect(cleaned.filename).toBe("secret-clean.docx");
    expect(String(cleaned.summary?.cleared)).toContain("author");
    expect(String(cleaned.summary?.cleared)).toContain("company");
    expect(String(cleaned.summary?.cleared)).toContain("reviewer names");

    const zip = await JSZip.loadAsync(await cleaned.blob.arrayBuffer());
    const core = await zip.file("docProps/core.xml")!.async("text");
    const app = await zip.file("docProps/app.xml")!.async("text");
    const comments = await zip.file("word/comments.xml")!.async("text");
    expect(core).toContain("<dc:title>My Title</dc:title>");
    expect(core).not.toContain("Sok Dara");
    expect(app).not.toContain("Secret Corp");
    expect(comments).toContain('w:author="Author"');
    expect(comments).not.toContain("Chan Nary");
  });
});
