import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { MIGRATED_PDF_TOOLS } from "@/tools/pdf";

vi.mock("@/components/shared/common/show-toast", () => ({ showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const DIR = path.resolve(__dirname, "../../../testing/pdfs");
const fx = (n: string, type = "application/pdf") => new File([fs.readFileSync(path.join(DIR, n))], n, { type });

let downloads: { name: string; size: number; type: string; blob?: Blob }[] = [];
beforeEach(() => {
  downloads = [];
  const blobs = new Map<string, Blob>();
  let n = 0;
  URL.createObjectURL = vi.fn((b: Blob) => {
    const u = `blob:t/${++n}`;
    blobs.set(u, b);
    return u;
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    const b = blobs.get(this.href);
    if (this.download) downloads.push({ name: this.download, size: b?.size ?? -1, type: b?.type ?? "", blob: b });
  });
});
afterEach(() => vi.restoreAllMocks());

describe("registered as browser-side batch tools with up to 50 files", () => {
  it.each(["pdf-to-excel", "pdf-to-powerpoint", "merge-pdf", "split-pdf", "rotate-pdf", "sign-pdf"])("%s", (slug) => {
    expect(MIGRATED_PDF_TOOLS[slug]).toBeTruthy();
    expect(MIGRATED_PDF_TOOLS[slug].maxFiles ?? 50).toBeGreaterThanOrEqual(50);
  });
});

describe("pdf-to-excel engine output", () => {
  it("produces a real .xlsx workbook", async () => {
    const [res] = await MIGRATED_PDF_TOOLS["pdf-to-excel"].runBatch({ items: [{ file: fx("pdf-to-excel.pdf") }], values: {} });
    expect(res.kind).toBe("file");
    const blob = (res as unknown as { blob: Blob }).blob;
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(Object.keys(zip.files)).toContain("xl/workbook.xml");
  }, 30_000);
});
