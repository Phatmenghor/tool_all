import { describe, expect, it } from "vitest";
import { PDFDocument } from "@cantoo/pdf-lib";
import { deletePdfPages, extractPdfPages } from "../organize-engines";
import { parsePageSelection } from "../pdf-shared";

async function sixPagePdf(): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < 6; i++) doc.addPage([200, 200]);
  const bytes = await doc.save();
  return new File([bytes], "six.pdf", { type: "application/pdf" });
}

describe("parsePageSelection accepts multi-page lists", () => {
  it("reads a plain comma list 1,2,3,4 (no spaces) as four pages", () => {
    expect(parsePageSelection("1,2,3,4", 6)).toEqual([0, 1, 2, 3]);
  });
  it("mixes a list and a range, with spaces, and 'last'", () => {
    expect(parsePageSelection("1, 3, 5-6, last", 6)).toEqual([0, 2, 4, 5]);
  });
  it("drops duplicates and keeps first-seen order", () => {
    expect(parsePageSelection("3,1,3,2,1", 6)).toEqual([2, 0, 1]);
  });
});

describe("extract / delete PDF pages with a comma list", () => {
  it("extracts several pages at once (1,3,5 -> 3 pages)", async () => {
    const r = await extractPdfPages(await sixPagePdf(), "1,3,5");
    expect(r.pageCount).toBe(3);
  });
  it("removes several pages at once (1,2,3 -> 3 left)", async () => {
    const r = await deletePdfPages(await sixPagePdf(), "1,2,3");
    expect(r.pageCount).toBe(3);
  });
  it("removing every page is rejected", async () => {
    await expect(deletePdfPages(await sixPagePdf(), "1-6")).rejects.toThrow(/at least 1 page/i);
  });
});
