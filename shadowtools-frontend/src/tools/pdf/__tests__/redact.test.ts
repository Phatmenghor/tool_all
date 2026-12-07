import path from "node:path";
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { redactPdf } from "../redact-engine";
import { extractPdfPagesText } from "../pdf-shared";

const TP = path.resolve(__dirname, "../../../../../test-pdfs");
const wasm = readFileSync(path.resolve(process.cwd(), "node_modules/@embedpdf/pdfium/dist/pdfium.wasm"));
const fixture = () => new File([readFileSync(path.join(TP, "redact-pdf.pdf"))], "redact-pdf.pdf");
const text = async (b: Blob) => JSON.stringify((await extractPdfPagesText(new File([await b.arrayBuffer()], "o.pdf"), {}, () => {})).pages);

describe("redact-pdf (pdfium true removal)", () => {
  it("removes literal terms from the content stream", async () => {
    const r = await redactPdf(fixture(), { terms: "Alice Johnson, 123-45-6789", wasmBinary: wasm });
    const t = await text(r.blob);
    expect(r.redactions).toBeGreaterThanOrEqual(2);
    expect(t).not.toContain("Alice"); expect(t).not.toContain("123-45-6789"); expect(t).not.toContain("Johnson");
    expect(t).toContain("Confidential"); expect(t).toContain("Salary");
    expect(Buffer.from(await r.blob.arrayBuffer()).toString("latin1")).not.toContain("123-45-6789");
  });
  it("all_pii removes emails and phones/ids by regex", async () => {
    const r = await redactPdf(fixture(), { pattern: "all_pii", wasmBinary: wasm });
    const t = await text(r.blob);
    expect(t).not.toContain("alice@example.com");
    expect(t).toContain("Employee");
  });
  it("errors when nothing matches", async () => {
    await expect(redactPdf(fixture(), { terms: "zzzz-not-there", wasmBinary: wasm })).rejects.toThrow(/Nothing matched/);
  });
});
