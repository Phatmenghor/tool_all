/* Khmer mode for the office family: labels in messages, the removed-metadata list, generated titles. English unchanged. */
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { afterEach, expect, it } from "vitest";
import { loadCategoryTool } from "@/tools/client";

const KHMER = /[\u1780-\u17ff]/;
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
afterEach(() => setLang("en"));

async function docx(name = "a.docx") {
  const z = new JSZip();
  z.file("word/document.xml", `<w:document xmlns:w="${W}"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p></w:body></w:document>`);
  z.file(
    "docProps/core.xml",
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>T</dc:creator><dc:title>x</dc:title></cp:coreProperties>',
  );
  return new File([await z.generateAsync({ type: "arraybuffer" })], name);
}
async function xlsx(name = "a.xlsx") {
  const b = new ExcelJS.Workbook();
  b.addWorksheet("S").addRows([["id"], ["1"]]);
  return new File([await b.xlsx.writeBuffer()], name);
}
async function run(slug: string, files: File[], options: Record<string, unknown> = {}) {
  const tool = await loadCategoryTool("document-office-tools", slug);
  return tool.run({ text: "", files, options }) as Promise<any>;
}
const err = async (slug: string, files: File[]) =>
  run(slug, files).then(
    () => "",
    (e: Error) => e.message,
  );

it("file-type label in the upload message is Khmer in km and unchanged in English", async () => {
  setLang("en");
  expect(await err("word-to-txt", [])).toContain("Word document");
  setLang("km");
  const m = await err("word-to-txt", []);
  expect(m).toMatch(KHMER);
  expect(m).not.toContain("Word document");
  expect(m).toContain("ឯកសារ Word");
});

it("remove-office-metadata lists the removed groups in Khmer, English list unchanged", async () => {
  setLang("en");
  expect((await run("remove-office-metadata", [await docx()])).json.cleared).toBe("author, title");
  setLang("km");
  const cleared = (await run("remove-office-metadata", [await docx()])).json.cleared as string;
  expect(cleared).toBe("អ្នកនិពន្ធ, ចំណងជើង");
  // nothing to remove keeps the sentinel the panel compares against
  const z = new JSZip();
  z.file("word/document.xml", `<w:document xmlns:w="${W}"><w:body/></w:document>`);
  const bare = new File([await z.generateAsync({ type: "arraybuffer" })], "b.docx");
  expect((await run("remove-office-metadata", [bare])).json.cleared).toBe("nothing to remove");
});

it("generated titles and page language follow the page language", async () => {
  setLang("en");
  const en = await run("word-to-html", [await docx()]);
  expect(await (en.file.content as Blob).text()).toContain('<html lang="en">');
  setLang("km");
  const km = await run("word-to-html", [await docx()]);
  expect(await (km.file.content as Blob).text()).toContain('<html lang="km">');
  const merged = await run("merge-excel-workbooks", [await xlsx(), await xlsx("b.xlsx")], { mode: "stack" });
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await (merged.file.content as Blob).arrayBuffer());
  expect(book.worksheets[0].name).toBe("បានបញ្ចូលគ្នា");
  setLang("en");
  const mergedEn = await run("merge-excel-workbooks", [await xlsx(), await xlsx("b.xlsx")], { mode: "stack" });
  const bookEn = new ExcelJS.Workbook();
  await bookEn.xlsx.load(await (mergedEn.file.content as Blob).arrayBuffer());
  expect(bookEn.worksheets[0].name).toBe("Merged");
});
