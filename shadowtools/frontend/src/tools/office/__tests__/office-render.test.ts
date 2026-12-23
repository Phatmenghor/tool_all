import { afterEach, describe, expect, it, vi } from "vitest";

const word = vi.fn();
const pptx = vi.fn();
const excel = vi.fn();
vi.mock("@/tools/pdf/office-to-pdf", () => ({
  wordToPdf: (...a: unknown[]) => word(...a),
  pptxToPdf: (...a: unknown[]) => pptx(...a),
  excelToPdf: (...a: unknown[]) => excel(...a),
}));

import { officeRenderTool, renderOfficeAsPdf } from "@/tools/office/office-render";

afterEach(() => vi.clearAllMocks());

describe("officeRenderTool", () => {
  it("maps Office files to their in-browser PDF conversion", () => {
    expect(officeRenderTool("deck.pptx")).toBe("powerpoint-to-pdf");
    expect(officeRenderTool("old.PPT")).toBe("powerpoint-to-pdf");
    expect(officeRenderTool("report.docx")).toBe("word-to-pdf");
    expect(officeRenderTool("book.xlsx")).toBe("excel-to-pdf");
    expect(officeRenderTool("photo.png")).toBeNull();
    expect(officeRenderTool("notes.pptm")).toBeNull();
  });
});

describe("renderOfficeAsPdf", () => {
  it("converts in the browser, returns a PDF blob and caches it per file", async () => {
    pptx.mockResolvedValue({ filename: "deck.pdf", blob: new Blob(["%PDF-1.7"]), pageCount: 2 });
    const file = new Blob(["pptx bytes"]);
    const pdf = await renderOfficeAsPdf(file, "deck.pptx");
    expect(pdf.type).toBe("application/pdf");
    expect(await pdf.text()).toBe("%PDF-1.7");
    await renderOfficeAsPdf(file, "deck.pptx");
    expect(pptx).toHaveBeenCalledTimes(1);
  });

  it("rejects when the conversion fails, and retries next time", async () => {
    word.mockRejectedValue(new Error("bad file"));
    const file = new Blob(["docx bytes"]);
    await expect(renderOfficeAsPdf(file, "report.docx")).rejects.toThrow("bad file");
    await expect(renderOfficeAsPdf(file, "report.docx")).rejects.toThrow("bad file");
    expect(word).toHaveBeenCalledTimes(2);
  });

  it("rejects file types it cannot render", async () => {
    await expect(renderOfficeAsPdf(new Blob(["x"]), "photo.png")).rejects.toThrow();
  });
});
