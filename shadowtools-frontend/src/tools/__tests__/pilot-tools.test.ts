import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import pdfPasswordStrengthChecker from "@/tools/engines/pdf-password-strength-checker";
import { pdfReader, pdfReadingMode, pdfPresentationMode, pdfPageThumbnailViewer } from "@/tools/engines/pdf-local-viewers";
import { CLIENT_ENGINE_CODES, loadClientTool } from "@/tools/registry";

describe("PDF client-side tools & manifest parity", () => {
  it("manifest matches CLIENT_ENGINE_CODES", () => {
    const manifestPath = path.resolve(__dirname, "../client-manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as string[];
    expect([...manifest].sort()).toEqual([...CLIENT_ENGINE_CODES].sort());
  });

  it("loads every registered PDF client engine dynamically", async () => {
    for (const code of CLIENT_ENGINE_CODES) {
      const mod = await loadClientTool(code);
      expect(mod?.engineCode).toBe(code);
    }
    expect(await loadClientTool("non-existent-engine")).toBeNull();
  });

  it("pdf-password-strength-checker scores weak and strong passwords", async () => {
    const weak = await pdfPasswordStrengthChecker.run({ text: "123456", options: {} });
    expect(weak.text).toContain("Rating: Weak");

    const strong = await pdfPasswordStrengthChecker.run({ text: "ShadowTools!2026#Secure", options: {} });
    expect(strong.text).toContain("Very Strong");
    expect(strong.stats).toContainEqual({ label: "Length", value: 23 });
  });

  it("local PDF viewers handle missing and selected files", async () => {
    for (const viewer of [pdfReader, pdfReadingMode, pdfPresentationMode, pdfPageThumbnailViewer]) {
      const emptyRes = await viewer.run({ text: "", options: {}, files: [] });
      expect(emptyRes.text).toContain("Select a local PDF");

      const fakeFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "sample.pdf", { type: "application/pdf" });
      const res = await viewer.run({ text: "", options: {}, files: [fakeFile] });
      expect(res.text).toContain("sample.pdf");
    }
  });
});
