import { PDFDocument, degrees } from "@cantoo/pdf-lib";
import { expect, it } from "vitest";
import { deletePdfPages, extractPdfPages, mergePdfs, rearrangePdfPages, rotatePdfPages, splitPdf } from "../organize-engines";
import { protectPdfWithPassword, unlockProtectedPdf } from "../security-forms-engines";

async function fixture(widths = [101, 202, 303]) {
  const doc = await PDFDocument.create();
  for (const width of widths) doc.addPage([width, 400]).setRotation(degrees(90));
  return new File([(await doc.save()).slice().buffer], "pages.pdf");
}

async function widths(blob: Blob) {
  const doc = await PDFDocument.load(await blob.arrayBuffer());
  return doc.getPages().map((page) => page.getWidth());
}

it("merge-pdf retains input order", async () => {
  const out = await mergePdfs([{ file: await fixture([45]) }, { file: await fixture() }]);
  expect(await widths(out.blob)).toEqual([45, 101, 202, 303]);
});

it("split-pdf preserves range boundaries and member order", async () => {
  const parts = await splitPdf(await fixture(), { mode: "ranges", ranges: "1-2;3" });
  expect(await Promise.all(parts.map((part) => widths(part.blob)))).toEqual([[101, 202], [303]]);
});

it("delete-pdf-pages retains both neighbours", async () => {
  expect(await widths((await deletePdfPages(await fixture(), "2")).blob)).toEqual([101, 303]);
});

it("extract-pdf-pages selects the two requested pages", async () => {
  expect(await widths((await extractPdfPages(await fixture(), "2-3")).blob)).toEqual([202, 303]);
});

it("rearrange-pdf-pages moves the last page to the front", async () => {
  expect(await widths((await rearrangePdfPages(await fixture(), "3,1,2")).blob)).toEqual([303, 101, 202]);
});

it("rotate-pdf adds to the selected page's existing rotation", async () => {
  const out = await rotatePdfPages(await fixture(), { angle: 270, pages: "2" });
  const doc = await PDFDocument.load(await out.blob.arrayBuffer());
  expect(doc.getPages().map((page) => page.getRotation().angle)).toEqual([90, 0, 90]);
});

it("protect-pdf requires the supplied password and preserves the pages", async () => {
  const out = await protectPdfWithPassword(await fixture(), { userPassword: "fixture-reader" });
  const bytes = await out.blob.arrayBuffer();
  await expect(PDFDocument.load(bytes)).rejects.toThrow();
  const opened = await PDFDocument.load(bytes, { password: "fixture-reader" });
  expect(opened.getPages().map((page) => page.getWidth())).toEqual([101, 202, 303]);
});

it("unlock-pdf exports pages readable without a password after authorized opening", async () => {
  const input = await PDFDocument.load(await (await fixture()).arrayBuffer());
  await input.encrypt({ userPassword: "fixture-reader", ownerPassword: "fixture-owner" });
  const file = new File([(await input.save()).slice().buffer], "protected.pdf");
  const result = await unlockProtectedPdf(file, "fixture-reader");
  expect(await widths(result.blob)).toEqual([101, 202, 303]);
});
