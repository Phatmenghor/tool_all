import { afterEach, describe, expect, it, vi } from "vitest";

import { officeRenderTool, renderOfficeAsPdf } from "@/tools/office/office-render";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("officeRenderTool", () => {
  it("maps Office files (old binary formats too) to their PDF conversion", () => {
    expect(officeRenderTool("deck.pptx")).toBe("powerpoint-to-pdf");
    expect(officeRenderTool("old.PPT")).toBe("powerpoint-to-pdf");
    expect(officeRenderTool("report.docx")).toBe("word-to-pdf");
    expect(officeRenderTool("old.doc")).toBe("word-to-pdf");
    expect(officeRenderTool("book.xlsx")).toBe("excel-to-pdf");
    expect(officeRenderTool("old.xls")).toBe("excel-to-pdf");
    expect(officeRenderTool("photo.png")).toBeNull();
    expect(officeRenderTool("notes.pptm")).toBeNull();
  });
});

describe("renderOfficeAsPdf", () => {
  it("uploads the file as multipart to the conversion tool, returns the PDF and caches it per file", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/v1/public/jobs")) {
        const form = init!.body as FormData;
        expect(form.get("tool")).toBe("powerpoint-to-pdf");
        expect((form.get("files") as File).name).toBe("deck.pptx");
        return json(200, { success: true, data: { downloadUrl: "/api/v1/public/jobs/j1/download" } });
      }
      return new Response("%PDF-1.7", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const file = new Blob(["pptx bytes"]);
    const pdf = await renderOfficeAsPdf(file, "deck.pptx");
    expect(pdf.type).toBe("application/pdf");
    expect(await pdf.text()).toBe("%PDF-1.7");
    await renderOfficeAsPdf(file, "deck.pptx");
    expect(fetchMock).toHaveBeenCalledTimes(2); // one upload + one download, the second call came from the cache
  });

  it("rejects when the conversion fails, and retries next time", async () => {
    const fetchMock = vi.fn(async () => json(429, { success: false, message: "Too many requests" }));
    vi.stubGlobal("fetch", fetchMock);
    const file = new Blob(["docx bytes"]);
    await expect(renderOfficeAsPdf(file, "report.docx")).rejects.toThrow();
    await expect(renderOfficeAsPdf(file, "report.docx")).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects file types it cannot render", async () => {
    await expect(renderOfficeAsPdf(new Blob(["x"]), "photo.png")).rejects.toThrow();
  });
});
