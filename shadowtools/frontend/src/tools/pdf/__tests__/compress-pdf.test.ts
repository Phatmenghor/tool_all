import fs from "node:fs";
import path from "node:path";
import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { compressPdf } from "../compress-engine";
import { MIGRATED_PDF_TOOLS } from "../operations";

const fixture = (name: string) => {
  const p = path.resolve(process.cwd(), "..", "testing", "pdfs", name);
  return new File([fs.readFileSync(p)], name, { type: "application/pdf" });
};

describe("compress-pdf (browser)", () => {
  it("returns a valid PDF that is never larger than the input", async () => {
    const f = fixture("compress-pdf.pdf");
    for (const level of ["light", "balanced", "strong"] as const) {
      const out = await compressPdf(f, { level });
      expect(out.blob.size).toBeLessThanOrEqual(f.size);
      const reopened = await PDFDocument.load(await out.blob.arrayBuffer());
      expect(reopened.getPageCount()).toBe(out.pageCount);
      expect(out.summary).toBeTruthy();
    }
  });

  it("is registered as a browser tool with a level select", () => {
    const cfg = MIGRATED_PDF_TOOLS["compress-pdf"];
    expect(cfg.options[0].key).toBe("level");
    expect(cfg.options[0].options?.map((o) => o.value)).toEqual(["light", "balanced", "strong"]);
  });

  it("runs through the batch API", async () => {
    const res = await MIGRATED_PDF_TOOLS["compress-pdf"].runBatch({
      items: [{ file: fixture("compress-pdf.pdf") }],
      values: { level: "balanced" },
    });
    expect(res[0].kind).toBe("pdf");
  });
});

describe("compress-pdf lossless packing", () => {
  it("shrinks the uncompressed-image sample even at the lossless level", async () => {
    const f = fixture("compress-pdf.pdf");
    const out = await compressPdf(f, { level: "light" });
    expect(out.blob.size).toBeLessThan(f.size * 0.5);
    expect(out.summary).toMatch(/−\d+%/);
    expect(out.summary).not.toMatch(/recompressed/); // lossless: no photo is re-encoded
  });
});
